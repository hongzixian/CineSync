import crypto from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(crypto.scrypt);

export const COOKIE_NAME = 'cinesync_sid';
const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const KEY_LEN = 64;

export function parseCookies(header = '') {
  const out = {};
  for (const part of String(header).split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (!key) continue;
    const raw = part.slice(idx + 1).trim();
    try {
      out[key] = decodeURIComponent(raw);
    } catch {
      out[key] = raw;
    }
  }
  return out;
}

export async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(String(password), salt, KEY_LEN, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
    maxmem: 128 * SCRYPT_N * SCRYPT_R * 2,
  });
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt.toString('base64')}$${key.toString('base64')}`;
}

export async function verifyPassword(password, stored) {
  try {
    const [algo, n, r, p, saltB64, keyB64] = String(stored).split('$');
    if (algo !== 'scrypt') return false;
    const salt = Buffer.from(saltB64, 'base64');
    const expected = Buffer.from(keyB64, 'base64');
    const actual = await scrypt(String(password), salt, expected.length, {
      N: Number(n),
      r: Number(r),
      p: Number(p),
      maxmem: 128 * Number(n) * Number(r) * 2,
    });
    return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

export function validateUsername(value) {
  const username = String(value || '').trim();
  if (!/^[\p{L}\p{N}_.-]{2,24}$/u.test(username)) {
    return { ok: false, error: '用户名需为 2-24 位字母、数字、下划线、点或短横线' };
  }
  return { ok: true, value: username };
}

export function validateDisplayName(value) {
  const name = String(value || '').trim();
  if (name.length < 1 || name.length > 24) {
    return { ok: false, error: '昵称长度需为 1-24 个字符' };
  }
  return { ok: true, value: name };
}

export function validatePassword(value) {
  const password = String(value || '');
  if (password.length < 6 || password.length > 128) {
    return { ok: false, error: '密码长度需为 6-128 位' };
  }
  return { ok: true, value: password };
}

/**
 * In-memory session table. Restarting the container logs everyone out,
 * which is an acceptable trade-off for a zero-dependency auth layer.
 */
export class Sessions {
  constructor(ttlMs) {
    this.ttlMs = ttlMs;
    this.map = new Map();
    this.timer = setInterval(() => this.sweep(), 10 * 60_000);
    this.timer.unref?.();
  }

  create(userId, ttlMs = this.ttlMs) {
    const sid = crypto.randomBytes(32).toString('base64url');
    this.map.set(sid, { userId, createdAt: Date.now(), expiresAt: Date.now() + ttlMs });
    return sid;
  }

  get(sid) {
    if (!sid) return null;
    const row = this.map.get(sid);
    if (!row) return null;
    if (row.expiresAt < Date.now()) {
      this.map.delete(sid);
      return null;
    }
    row.expiresAt = Date.now() + this.ttlMs; // sliding expiry
    return row;
  }

  destroy(sid) {
    if (sid) this.map.delete(sid);
  }

  destroyForUser(userId) {
    for (const [sid, row] of this.map) {
      if (row.userId === userId) this.map.delete(sid);
    }
  }

  sweep() {
    const now = Date.now();
    for (const [sid, row] of this.map) {
      if (row.expiresAt < now) this.map.delete(sid);
    }
  }
}

export function setSessionCookie(res, sid, cfg) {
  const parts = [
    `${COOKIE_NAME}=${encodeURIComponent(sid)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${Math.floor(cfg.sessionTtlMs / 1000)}`,
  ];
  if (cfg.secureCookies) parts.push('Secure');
  res.append('Set-Cookie', parts.join('; '));
}

export function clearSessionCookie(res, cfg) {
  const parts = [`${COOKIE_NAME}=`, 'Path=/', 'HttpOnly', 'SameSite=Lax', 'Max-Age=0'];
  if (cfg.secureCookies) parts.push('Secure');
  res.append('Set-Cookie', parts.join('; '));
}

export function createLoginLimiter({ max = 10, windowMs = 5 * 60_000 } = {}) {
  const hits = new Map();
  return {
    check(ip) {
      const now = Date.now();
      const row = hits.get(ip);
      if (!row || row.resetAt < now) {
        hits.set(ip, { count: 1, resetAt: now + windowMs });
        return { allowed: true };
      }
      row.count += 1;
      if (row.count > max) {
        return { allowed: false, retryAfter: Math.ceil((row.resetAt - now) / 1000) };
      }
      return { allowed: true };
    },
    reset(ip) {
      hits.delete(ip);
    },
  };
}
