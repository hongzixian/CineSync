import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import crypto from 'node:crypto';
import dns from 'node:dns';
import express from 'express';
import { Server as SocketServer } from 'socket.io';

import { loadConfig, ensureDirs } from './config.js';
import { Store } from './store.js';
import {
  Sessions, COOKIE_NAME, parseCookies, hashPassword, verifyPassword,
  validateUsername, validateDisplayName, validatePassword,
  setSessionCookie, clearSessionCookie, createLoginLimiter,
} from './auth.js';
import { MediaLibrary } from './media.js';
import { Transcoder } from './transcode.js';
import { TranscodeCache } from './cache.js';
import { LiveTranscoder } from './live.js';
import { SubtitleLibrary } from './subtitles.js';
import { OnlineSubtitleProvider, onlineSubtitleFilename } from './online-subtitles.js';
import { PosterLibrary } from './posters.js';
import { RoomHub } from './hub.js';
import { syncEnvAdmin, normalizeAdminStatus } from './admin-env.js';

// 容器同时有 IPv6 时，豆瓣的 IPv6 边缘会返回空搜索结果（wget/IPv4 正常）。
// 统一优先 IPv4，避免封面和在线字幕请求被解析到空响应边缘。
dns.setDefaultResultOrder('ipv4first');

const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function publicUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    role: user.role,
    status: user.status || 'active',
    guestRoomId: user.guestRoomId || null,
    createdAt: user.createdAt,
  };
}

function shortId(bytes = 8) {
  return crypto.randomBytes(bytes).toString('base64url');
}

function normalizeIp(value) {
  const ip = String(value || 'unknown').trim();
  return ip.startsWith('::ffff:') ? ip.slice(7) : ip;
}

function expectedOrigin(headers = {}, encrypted = false, trustProxy = false) {
  const forwardedProto = String(headers['x-forwarded-proto'] || '').split(',')[0].trim();
  const forwardedHost = String(headers['x-forwarded-host'] || '').split(',')[0].trim();
  const proto = (trustProxy && forwardedProto) || (encrypted ? 'https' : 'http');
  const host = (trustProxy && forwardedHost) || String(headers.host || '').trim();
  return host ? `${proto}://${host}` : null;
}

function originMatches(origin, expected) {
  if (!origin) return true; // 非浏览器客户端（curl、脚本）没有 Origin
  if (!expected || origin === 'null') return false;
  try {
    return new URL(origin).origin === new URL(expected).origin;
  } catch {
    return false;
  }
}

function decodePathRepeated(value, passes = 3) {
  let current = String(value || '');
  for (let i = 0; i < passes; i += 1) {
    let next;
    try {
      next = decodeURIComponent(current);
    } catch {
      return null;
    }
    if (next === current) break;
    current = next;
  }
  return current;
}

const SITE_DEFAULTS = {
  siteTitle: 'CineSync',
  siteSubtitle: '同屏影院',
  heroEyebrow: 'CineSync · 同步放映',
  heroTitle: '把「一起看」\n变成真的同步',
  heroText: '两个人，同一部电影，同一秒。任意一方暂停、拖动进度，另一边的画面会立刻跟上。',
};

export async function createApp(overrides = {}) {
  const cfg = loadConfig(overrides);
  ensureDirs(cfg);

  const store = new Store(cfg.storeFile);
  store.pruneInvites();
  const sessions = new Sessions(cfg.sessionTtlMs);
  const envAdmin = await syncEnvAdmin({ store, cfg });
  if (envAdmin.locked) {
    for (const user of store.users) {
      if (user.role === 'admin' && user.status === 'reset_required') {
        sessions.destroyForUser(user.id);
      }
    }
  }
  const media = new MediaLibrary(cfg);
  const posters = new PosterLibrary(cfg);
  const app = express();
  const server = http.createServer(app);
  const io = new SocketServer(server, { maxHttpBufferSize: 1_000_000 });
  const transcoder = new Transcoder({ cfg, media, io });
  const live = new LiveTranscoder({ cfg, media });
  live.startTimer();
  const subtitles = new SubtitleLibrary({ cfg, store });
  const onlineSubtitles = new OnlineSubtitleProvider({ base: cfg.onlineSubtitleBase });
  const hub = new RoomHub({ io, store, cfg, media, transcoder, live });
  const cache = new TranscodeCache({ cfg, media, store, transcoder, hub });
  cache.start();

  if (cfg.trustProxy) app.set('trust proxy', true);
  app.disable('x-powered-by');
  const bannedLoginLimiter = createLoginLimiter({ max: 5, windowMs: 5 * 60_000 });
  let setupInProgress = false;
  let adminResetInProgress = false;
  const pendingRegistrations = new Set();
  const findAdmin = () => store.users.find((u) => u.role === 'admin') || null;

  if (cfg.logRequests) {
    app.use((req, res, next) => {
      const startedAt = Date.now();
      res.on('finish', () => {
        console.log(`[http] ${req.method} ${req.originalUrl} ${res.statusCode} ${Date.now() - startedAt}ms`);
      });
      next();
    });
  }

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    next();
  });

  // 状态变更请求做 Origin 校验，配合 SameSite=Lax 防止跨站提交。
  app.use((req, res, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
    const origin = req.get('origin');
    if (!origin) return next();
    const expected = expectedOrigin(req.headers, Boolean(req.socket?.encrypted), cfg.trustProxy);
    if (!originMatches(origin, expected)) {
      return res.status(403).json({ error: '跨站请求被拒绝' });
    }
    return next();
  });

  app.use('/api', (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Pragma', 'no-cache');
    next();
  });

  app.use(express.json({ limit: '256kb' }));

  app.use((req, res, next) => {
    const sid = parseCookies(req.headers.cookie)[COOKIE_NAME];
    const row = sessions.get(sid);
    const user = row ? store.findUserById(row.userId) : null;
    req.user = user && user.status !== 'reset_required' ? user : null;
    next();
  });

  const requireAuth = (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: '请先登录' });
    return next();
  };

  const requireAdmin = (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: '请先登录' });
    if (req.user.role !== 'admin') return res.status(403).json({ error: '需要管理员权限' });
    return next();
  };

  // 分享码访客只能看自己绑定的那个放映室
  const denyGuest = (req, res, next) => {
    if (req.user?.role === 'guest') {
      return res.status(403).json({ error: '分享码访客仅可观看指定放映室' });
    }
    return next();
  };

  const guestCanUseMedia = (user, mediaId) => {
    if (!user || user.role !== 'guest') return true;
    const room = store.findRoomById(user.guestRoomId);
    return Boolean(room && room.mediaId === mediaId);
  };

  const shareCodeStatus = (code) => {
    if (!code) return 'unknown';
    if (code.revokedAt) return 'revoked';
    const maxUses = Math.max(1, Number(code.maxUses) || 1);
    const usedCount = Number(code.usedCount) || (code.usedAt ? 1 : 0);
    if (usedCount >= maxUses) return 'used';
    if (code.expiresAt && Date.parse(code.expiresAt) <= Date.now()) return 'expired';
    return 'available';
  };

  const SHARE_CODE_HISTORY_LIMIT = 20;
  const pruneShareCodeHistory = () => {
    if (store.shareCodes.length <= SHARE_CODE_HISTORY_LIMIT) return 0;
    const history = store.shareCodes
      .filter((code) => shareCodeStatus(code) !== 'available')
      .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
    let excess = store.shareCodes.length - SHARE_CODE_HISTORY_LIMIT;
    const ids = [];
    for (const code of history) {
      if (excess <= 0) break;
      ids.push(code.id);
      excess -= 1;
    }
    return store.removeShareCodes(ids);
  };

  const generateShareCode = () => {
    // 5 位纯数字（可含前导 0），共 10 万种组合；尽量避开已使用的码。
    for (let attempt = 0; attempt < 200; attempt += 1) {
      const code = String(crypto.randomInt(100_000)).padStart(5, '0');
      if (!store.findShareCode(code)) return code;
    }
    throw new Error('分享码空间已用尽，无法生成新码');
  };

  const shareCodeView = (code) => {
    const room = store.findRoomById(code.roomId);
    return {
      id: code.id,
      code: code.code,
      displayCode: code.code,
      roomId: code.roomId,
      roomName: room?.name || '放映室已删除',
      status: shareCodeStatus(code),
      createdAt: code.createdAt,
      expiresAt: code.expiresAt || null,
      usedAt: code.usedAt || null,
      usedByName: code.usedByName || null,
      maxUses: Math.max(1, Number(code.maxUses) || 1),
      usedCount: Math.max(0, Number(code.usedCount) || (code.usedAt ? 1 : 0)),
      remainingUses: Math.max(0, (Number(code.maxUses) || 1) - (Number(code.usedCount) || (code.usedAt ? 1 : 0))),
      usedByNames: (code.redemptions || []).map((row) => row.userName).filter(Boolean),
      revokedAt: code.revokedAt || null,
    };
  };

  /* ------------------------------- auth --------------------------------- */

  app.get('/api/health', (req, res) => {
    res.json({ ok: true, uptime: Math.round(process.uptime()), version: cfg.version });
  });

  app.get('/api/site', (req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.json({ site: store.site });
  });

  app.get('/api/bootstrap', (req, res) => {
    const admin = findAdmin();
    const adminResetRequired = Boolean(admin && admin.status === 'reset_required');
    res.json({
      setupRequired: store.users.length === 0,
      adminResetRequired,
      adminReset: adminResetRequired
        ? { username: admin.username, displayName: admin.displayName }
        : null,
      user: publicUser(req.user),
      pendingApprovals: req.user?.role === 'admin'
        ? store.users.filter((u) => u.status === 'pending' && u.role !== 'guest').length
        : 0,
      site: store.site,
      playback: store.playback,
      config: {
        maxUploadMB: cfg.maxUploadMB,
        hlsMaxHeight: cfg.hlsMaxHeight,
        roomMaxViewers: cfg.roomMaxViewers,
        loginMaxFailures: cfg.loginMaxFailures,
        subtitlesOnline: cfg.subtitlesOnline,
        transcodeEnabled: cfg.transcodeEnabled,
        transcodeMode: cfg.transcodeMode,
      },
      version: cfg.version,
    });
  });

  app.post('/api/setup', async (req, res, next) => {
    if (setupInProgress) return res.status(409).json({ error: '初始化正在进行，请稍后重试' });
    setupInProgress = true;
    try {
      if (store.users.length > 0) return res.status(409).json({ error: '已完成初始化' });
      const { username, displayName, password } = req.body || {};
      const u = validateUsername(username);
      const d = validateDisplayName(displayName);
      const p = validatePassword(password);
      if (!u.ok) return res.status(400).json({ error: u.error });
      if (!d.ok) return res.status(400).json({ error: d.error });
      if (!p.ok) return res.status(400).json({ error: p.error });

      const user = {
        id: crypto.randomUUID(),
        username: u.value,
        displayName: d.value,
        passwordHash: await hashPassword(p.value),
        role: 'admin',
        status: 'active',
        approvedAt: new Date().toISOString(),
        createdAt: new Date().toISOString(),
      };
      if (normalizeAdminStatus(cfg.adminStatus) === '0') user.envResetDone = true;
      store.addUser(user);
      const sid = sessions.create(user.id);
      setSessionCookie(res, sid, cfg);
      return res.status(201).json({ user: publicUser(user) });
    } catch (err) {
      return next(err);
    } finally {
      setupInProgress = false;
    }
  });

  app.post('/api/register', async (req, res, next) => {
    try {
      if (store.users.length === 0) return res.status(409).json({ error: '请先完成站点初始化' });
      const { username, displayName, password } = req.body || {};
      const u = validateUsername(username);
      const d = validateDisplayName(displayName);
      const p = validatePassword(password);
      if (!u.ok) return res.status(400).json({ error: u.error });
      if (!d.ok) return res.status(400).json({ error: d.error });
      if (!p.ok) return res.status(400).json({ error: p.error });
      const key = u.value.toLowerCase();
      if (pendingRegistrations.has(key)) return res.status(409).json({ error: '该用户名正在注册' });
      pendingRegistrations.add(key);
      try {
        if (store.findUserByUsername(u.value)) return res.status(409).json({ error: '用户名已被占用' });
        const user = {
          id: crypto.randomUUID(),
          username: u.value,
          displayName: d.value,
          passwordHash: await hashPassword(p.value),
          role: 'member',
          status: 'pending',
          createdAt: new Date().toISOString(),
        };
        store.addUser(user);
        // 注册不再自动登录：必须等待管理员审核
        return res.status(202).json({
          pending: true,
          message: '注册申请已提交，请等待管理员审核通过后再登录',
          user: publicUser(user),
        });
      } finally {
        pendingRegistrations.delete(key);
      }
    } catch (err) {
      return next(err);
    }
  });

  app.post('/api/login', async (req, res, next) => {
    try {
      const ip = normalizeIp(req.ip || req.socket?.remoteAddress);
      const { username, password } = req.body || {};
      const user = store.findUserByUsername(username);
      if (user?.status === 'reset_required') {
        return res.status(403).json({
          error: '管理员账号需要重新设置密码，请在页面完成重置后再登录',
          code: 'ADMIN_RESET_REQUIRED',
        });
      }
      const existing = store.findIpAttempt(ip);

      if (existing?.bannedAt) {
        // 封禁后的管理员自解锁也限速，避免变成无限次管理员密码爆破入口。
        const limit = bannedLoginLimiter.check(ip);
        if (!limit.allowed) {
          res.setHeader('Retry-After', String(limit.retryAfter));
          return res.status(429).json({
            error: `该 IP 已被封禁，解锁尝试过于频繁，请 ${limit.retryAfter} 秒后再试`,
            code: 'IP_BANNED',
          });
        }
        const adminBypass = user?.role === 'admin' && user.status === 'active'
          && await verifyPassword(password, user.passwordHash);
        if (!adminBypass) {
          return res.status(403).json({
            error: '该 IP 因密码错误次数过多已被封禁，请联系管理员解锁',
            code: 'IP_BANNED',
          });
        }
        bannedLoginLimiter.reset(ip);
        store.clearLoginFailures(ip);
      }

      const ok = user ? await verifyPassword(password, user.passwordHash) : false;
      if (!ok) {
        const row = store.recordLoginFailure(ip, {
          maxFailures: cfg.loginMaxFailures,
          username,
        });
        if (row.bannedAt) {
          return res.status(403).json({
            error: `密码连续错误 ${cfg.loginMaxFailures} 次，该 IP 已被自动封禁，请联系管理员解锁`,
            code: 'IP_BANNED',
          });
        }
        const remaining = Math.max(0, cfg.loginMaxFailures - row.failures);
        return res.status(401).json({
          error: `用户名或密码错误，还可尝试 ${remaining} 次`,
          code: 'BAD_CREDENTIALS',
          remaining,
        });
      }
      store.clearLoginFailures(ip);
      bannedLoginLimiter.reset(ip);
      if (user.status === 'pending') {
        return res.status(403).json({ error: '账号正在等待管理员审核，审核通过后即可登录', code: 'PENDING' });
      }
      if (user.status === 'rejected') {
        return res.status(403).json({ error: '账号申请未通过审核，请联系管理员', code: 'REJECTED' });
      }
      const sid = sessions.create(user.id);
      setSessionCookie(res, sid, cfg);
      return res.json({ user: publicUser(user) });
    } catch (err) {
      return next(err);
    }
  });

  app.post('/api/logout', (req, res) => {
    const sid = parseCookies(req.headers.cookie)[COOKIE_NAME];
    sessions.destroy(sid);
    clearSessionCookie(res, cfg);
    res.json({ ok: true });
  });

  app.get('/api/me', (req, res) => {
    if (!req.user) return res.status(401).json({ error: '未登录' });
    return res.json({ user: publicUser(req.user) });
  });

  // 公开接口：仅当管理员因 USER_ADMIN_STATUS=0 进入 reset_required 时可重置。
  app.post('/api/admin/reset', async (req, res, next) => {
    if (adminResetInProgress) return res.status(409).json({ error: '管理员重置正在进行，请稍后重试' });
    adminResetInProgress = true;
    try {
      const admin = findAdmin();
      if (!admin || admin.status !== 'reset_required' || normalizeAdminStatus(cfg.adminStatus) !== '0') {
        return res.status(409).json({ error: '管理员账号当前无需重置' });
      }
      const { username, displayName, password } = req.body || {};
      const u = validateUsername(username);
      const d = validateDisplayName(displayName);
      const p = validatePassword(password);
      if (!u.ok) return res.status(400).json({ error: u.error });
      if (!d.ok) return res.status(400).json({ error: d.error });
      if (!p.ok) return res.status(400).json({ error: p.error });
      const conflict = store.users.find((row) => (
        row !== admin && row.username.toLowerCase() === u.value.toLowerCase()
      ));
      if (conflict) return res.status(409).json({ error: '用户名已被占用' });

      admin.username = u.value;
      admin.displayName = d.value;
      admin.passwordHash = await hashPassword(p.value);
      admin.status = 'active';
      admin.envResetDone = true;
      admin.envResetOverride = true;
      admin.resetCompletedAt = new Date().toISOString();
      delete admin.resetRequestedAt;
      store.save();
      sessions.destroyForUser(admin.id);
      const sid = sessions.create(admin.id);
      setSessionCookie(res, sid, cfg);
      return res.json({ ok: true, user: publicUser(admin) });
    } catch (err) {
      return next(err);
    } finally {
      adminResetInProgress = false;
    }
  });

  /* ------------------------------- media -------------------------------- */

  app.get('/api/media', requireAuth, denyGuest, async (req, res, next) => {
    try {
      const items = await media.list({ force: req.query.force === '1' });
      res.json({ items: posters.attach(items) });
    } catch (err) {
      next(err);
    }
  });

  // 豆瓣封面按需抓取：串行、限时、落盘缓存，失败者 6 小时内不重试。
  app.post('/api/media/posters', requireAuth, denyGuest, async (req, res, next) => {
    try {
      const items = await media.list();
      const result = await posters.refresh(items, { limit: 6, deadlineMs: 12_000 });
      res.json({ ...result, items: posters.attach(items) });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/media/:id/poster', requireAuth, async (req, res, next) => {
    try {
      const item = await media.get(req.params.id);
      if (!item) return res.status(404).end();
      if (!guestCanUseMedia(req.user, item.id)) return res.status(403).end();
      const file = posters.fileFor(item.id);
      if (!file || !fs.existsSync(file)) return res.status(404).end();
      res.setHeader('Cache-Control', 'private, max-age=86400');
      return res.sendFile(file);
    } catch (err) {
      return next(err);
    }
  });

  app.post('/api/media/scan', requireAuth, denyGuest, async (req, res, next) => {
    try {
      const items = await media.list({ force: true });
      res.json({ items, count: items.length });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/media/:id', requireAuth, denyGuest, async (req, res, next) => {
    try {
      const item = await media.get(req.params.id);
      if (!item) return res.status(404).json({ error: '影片不存在' });
      const state = await transcoder.getState(item);
      return res.json({ item: posters.attach([item])[0], hls: transcoder.serialize(item, state) });
    } catch (err) {
      return next(err);
    }
  });

  app.get('/api/media/:id/stream', requireAuth, async (req, res, next) => {
    try {
      const item = await media.get(req.params.id);
      if (!item) return res.status(404).json({ error: '影片不存在' });
      if (!guestCanUseMedia(req.user, item.id)) {
        return res.status(403).json({ error: '分享码访客仅可观看指定放映室' });
      }
      return media.stream(req, res, path.join(cfg.mediaDir, item.relPath));
    } catch (err) {
      return next(err);
    }
  });

  app.get('/api/media/:id/hls', requireAuth, async (req, res, next) => {
    try {
      const item = await media.get(req.params.id);
      if (!item) return res.status(404).json({ error: '影片不存在' });
      if (!guestCanUseMedia(req.user, item.id)) {
        return res.status(403).json({ error: '分享码访客仅可观看指定放映室' });
      }
      const state = await transcoder.getState(item);
      return res.json(transcoder.serialize(item, state));
    } catch (err) {
      return next(err);
    }
  });

  app.post('/api/media/:id/hls/start', requireAuth, async (req, res, next) => {
    try {
      if (!cfg.transcodeEnabled) return res.status(400).json({ error: '服务端转码已关闭' });
      if (cfg.transcodeMode === 'live') {
        return res.status(400).json({ error: '当前为实时转码模式，请从实时流播放' });
      }
      const item = await media.get(req.params.id);
      if (!item) return res.status(404).json({ error: '影片不存在' });
      if (!guestCanUseMedia(req.user, item.id)) {
        return res.status(403).json({ error: '分享码访客仅可观看指定放映室' });
      }
      const state = await transcoder.ensure(item, { force: req.body?.force === true });
      return res.json(state);
    } catch (err) {
      return next(err);
    }
  });

  app.post('/api/media/:id/live', requireAuth, async (req, res, next) => {
    try {
      if (!cfg.transcodeEnabled) return res.status(400).json({ error: '服务端转码已关闭' });
      if (cfg.transcodeMode !== 'live') return res.status(400).json({ error: '当前不是实时转码模式' });
      const item = await media.get(req.params.id);
      if (!item) return res.status(404).json({ error: '影片不存在' });
      if (!guestCanUseMedia(req.user, item.id)) {
        return res.status(403).json({ error: '分享码访客仅可观看指定放映室' });
      }
      const session = await live.startSession({
        user: req.user,
        item,
        height: req.body?.height,
        position: req.body?.position,
        copy: req.body?.copy === true,
        audioIndex: req.body?.audioIndex,
      });
      return res.status(201).json(session);
    } catch (err) {
      return res.status(503).json({ error: err.message || '实时转码启动失败' });
    }
  });

  app.get('/api/media/:id/live-webm', requireAuth, async (req, res, next) => {
    try {
      if (!cfg.transcodeEnabled) return res.status(400).json({ error: '服务端转码已关闭' });
      if (cfg.transcodeMode !== 'live') return res.status(400).json({ error: '当前不是实时转码模式' });
      const item = await media.get(req.params.id);
      if (!item) return res.status(404).json({ error: '影片不存在' });
      if (!guestCanUseMedia(req.user, item.id)) {
        return res.status(403).json({ error: '分享码访客仅可观看指定放映室' });
      }
      const releaseWebm = live.reserveWebm(req.user);
      if (!releaseWebm) {
        res.setHeader('Retry-After', '5');
        return res.status(429).json({ error: 'WebM 实时流并发已达上限，请稍后再试' });
      }
      res.on('close', releaseWebm);
      res.on('finish', releaseWebm);
      res.status(200);
      res.setHeader('Content-Type', 'video/webm');
      res.setHeader('Cache-Control', 'no-store');
      try {
        live.streamWebm({
          item,
          height: req.query.height,
          position: req.query.position,
          audioIndex: req.query.audioIndex,
          req,
          res,
        });
      } catch (err) {
        releaseWebm();
        throw err;
      }
    } catch (err) {
      if (!res.headersSent) return next(err);
      res.end();
    }
  });

  app.delete('/api/media/:id/live', requireAuth, async (req, res, next) => {
    try {
      const item = await media.get(req.params.id);
      if (!item) return res.status(404).json({ error: '影片不存在' });
      if (!guestCanUseMedia(req.user, item.id)) {
        return res.status(403).json({ error: '分享码访客仅可观看指定放映室' });
      }
      await live.stopForUser(req.user.id, req.params.id);
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  app.delete('/api/media/:id/hls', requireAuth, denyGuest, async (req, res, next) => {
    try {
      await transcoder.remove(req.params.id);
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  app.put('/api/media/upload', requireAuth, denyGuest, async (req, res) => {
    try {
      const filename = String(req.query.filename || '');
      if (!filename) return res.status(400).json({ error: '缺少文件名' });
      const item = await media.saveUpload(req, filename, cfg.maxUploadMB * 1024 * 1024);
      if (!item) return res.status(500).json({ error: '上传后未能读取文件信息' });
      return res.status(201).json({ item });
    } catch (err) {
      req.destroy();
      return res.status(err.status || 500).json({ error: err.message || '上传失败' });
    }
  });

  /* ------------------------------ subtitles ----------------------------- */

  const onlineHits = { search: new Map(), download: new Map() };
  const onlineRateLimit = (bucket, max, windowMs) => (req, res, next) => {
    const key = req.user?.id || req.ip || 'unknown';
    const now = Date.now();
    const map = onlineHits[bucket];
    const recent = (map.get(key) || []).filter((at) => now - at < windowMs);
    if (recent.length >= max) {
      return res.status(429).json({ error: '在线字幕操作过于频繁，请稍后再试' });
    }
    recent.push(now);
    map.set(key, recent);
    if (map.size > 1000) {
      for (const [id, times] of map) {
        if (!times.some((at) => now - at < windowMs)) map.delete(id);
      }
    }
    return next();
  };

  app.get('/api/media/:id/subtitles/search', requireAuth, onlineRateLimit('search', 30, 60_000), async (req, res, next) => {
    try {
      if (!cfg.subtitlesOnline) return res.status(503).json({ error: '在线字幕搜索已关闭' });
      const item = await media.get(req.params.id);
      if (!item) return res.status(404).json({ error: '影片不存在' });
      if (!guestCanUseMedia(req.user, item.id)) return res.status(403).json({ error: '分享码访客仅可观看指定放映室' });
      const query = String(req.query.q || '').trim().slice(0, 200);
      const language = String(req.query.lang || 'zh').toLowerCase().replace(/[^a-z-]/g, '').slice(0, 12) || 'zh';
      const limit = Math.min(30, Math.max(1, Number(req.query.limit) || 20));
      const result = await onlineSubtitles.search({
        release: item.filename,
        title: item.title,
        query,
        language,
        limit,
      });
      res.setHeader('Cache-Control', 'no-store');
      return res.json({ ...result, query: query || item.filename });
    } catch (err) {
      return next(err);
    }
  });

  app.post('/api/media/:id/subtitles/online', requireAuth, onlineRateLimit('download', 12, 60_000), async (req, res, next) => {
    try {
      if (!cfg.subtitlesOnline) return res.status(503).json({ error: '在线字幕下载已关闭' });
      const item = await media.get(req.params.id);
      if (!item) return res.status(404).json({ error: '影片不存在' });
      if (!guestCanUseMedia(req.user, item.id)) return res.status(403).json({ error: '分享码访客仅可观看指定放映室' });
      const downloaded = await onlineSubtitles.download(req.body?.id);
      const sourcePath = `online:subtitledb:${downloaded.id}`;
      const existing = store.subtitlesForMedia(item.id).find((row) => row.sourcePath === sourcePath);
      if (existing) {
        if (fs.existsSync(subtitles.filePath(existing))) {
          return res.json({ subtitle: { ...existing, embeddedIndex: existing.embeddedIndex ?? null }, reused: true });
        }
        await subtitles.remove(existing);
      }
      const language = String(req.body?.language || '').toLowerCase().replace(/[^a-z-]/g, '').slice(0, 12) || 'und';
      const releaseName = String(req.body?.releaseName || '').slice(0, 240);
      const filename = onlineSubtitleFilename({ title: item.title, language, format: downloaded.format });
      const subtitle = await subtitles.importBuffer({
        mediaId: item.id,
        filename,
        label: releaseName || `${language.toUpperCase()} 在线字幕`,
        buffer: downloaded.buffer,
        uploadedBy: req.user.id,
        source: 'online',
        sourcePath,
        lang: language === 'und' ? null : language,
      });
      io.emit('subtitles:changed', { mediaId: item.id });
      return res.status(201).json({ subtitle, reused: false });
    } catch (err) {
      return next(err);
    }
  });

  app.get('/api/media/:id/subtitles', requireAuth, async (req, res, next) => {
    try {
      const item = await media.get(req.params.id);
      if (!item) return res.status(404).json({ error: '影片不存在' });
      if (!guestCanUseMedia(req.user, item.id)) {
        return res.status(403).json({ error: '分享码访客仅可观看指定放映室' });
      }
      return res.json({ items: subtitles.list(item.id) });
    } catch (err) {
      return next(err);
    }
  });

  app.get('/api/media/:id/subtitles/browse', requireAuth, async (req, res, next) => {
    try {
      const item = await media.get(req.params.id);
      if (!item) return res.status(404).json({ error: '影片不存在' });
      if (!guestCanUseMedia(req.user, item.id)) return res.status(403).json({ error: '分享码访客仅可观看指定放映室' });
      const dirName = path.posix.dirname(String(item.relPath || '').replace(/\\/g, '/'));
      const defaultDir = dirName === '.' ? '' : dirName;
      const guest = req.user.role === 'guest';
      const requested = guest
        ? defaultDir
        : (req.query.path === undefined ? defaultDir : String(req.query.path || ''));
      const listing = await subtitles.browse(requested, guest ? {
        allowedRoot: path.resolve(cfg.mediaDir, defaultDir),
        filenamePrefix: path.basename(item.relPath, path.extname(item.relPath)),
      } : {});
      return res.json({ ...listing, mediaId: item.id });
    } catch (err) {
      return next(err);
    }
  });

  app.post('/api/media/:id/subtitles/embedded', requireAuth, async (req, res, next) => {
    try {
      const item = await media.get(req.params.id);
      if (!item) return res.status(404).json({ error: '影片不存在' });
      if (!guestCanUseMedia(req.user, item.id)) return res.status(403).json({ error: '分享码访客仅可观看指定放映室' });
      const streamIndex = Number(req.body?.streamIndex);
      const track = (item.subtitleTracks || []).find((row) => row.index === streamIndex);
      if (!track) return res.status(404).json({ error: '内嵌字幕轨不存在' });
      if (!track.text) return res.status(400).json({ error: '图片字幕暂不支持转为文本' });
      const result = await subtitles.extractEmbedded({
        item,
        track,
        uploadedBy: req.user.id,
      });
      if (!result.reused) io.emit('subtitles:changed', { mediaId: item.id });
      return res.status(result.reused ? 200 : 201).json(result);
    } catch (err) {
      return next(err);
    }
  });

  app.post('/api/media/:id/subtitles/import', requireAuth, async (req, res, next) => {
    try {
      const item = await media.get(req.params.id);
      if (!item) return res.status(404).json({ error: '影片不存在' });
      if (!guestCanUseMedia(req.user, item.id)) return res.status(403).json({ error: '分享码访客仅可观看指定放映室' });
      const dirName = path.posix.dirname(String(item.relPath || '').replace(/\\/g, '/'));
      const defaultDir = dirName === '.' ? '' : dirName;
      const guest = req.user.role === 'guest';
      const result = await subtitles.importFromPath({
        mediaId: item.id,
        requested: req.body?.path,
        uploadedBy: req.user.id,
        ...(guest ? {
          allowedRoot: path.resolve(cfg.mediaDir, defaultDir),
          filenamePrefix: path.basename(item.relPath, path.extname(item.relPath)),
        } : {}),
      });
      if (!result.reused) io.emit('subtitles:changed', { mediaId: item.id });
      return res.status(result.reused ? 200 : 201).json(result);
    } catch (err) {
      return next(err);
    }
  });

  app.put('/api/media/:id/subtitles', requireAuth, express.raw({ type: '*/*', limit: '6mb' }), async (req, res, next) => {
    try {
      const item = await media.get(req.params.id);
      if (!item) return res.status(404).json({ error: '影片不存在' });
      if (!guestCanUseMedia(req.user, item.id)) return res.status(403).json({ error: '分享码访客仅可观看指定放映室' });
      const filename = String(req.query.filename || 'subtitle.srt');
      const saved = await subtitles.importBuffer({
        mediaId: item.id,
        filename,
        label: req.query.label,
        buffer: req.body,
        uploadedBy: req.user.id,
        source: 'upload',
      });
      io.emit('subtitles:changed', { mediaId: item.id });
      return res.status(201).json({ subtitle: saved });
    } catch (err) {
      return next(err);
    }
  });

  app.post('/api/media/:id/subtitles/scan', requireAuth, async (req, res, next) => {
    try {
      const item = await media.get(req.params.id);
      if (!item) return res.status(404).json({ error: '影片不存在' });
      if (!guestCanUseMedia(req.user, item.id)) return res.status(403).json({ error: '分享码访客仅可观看指定放映室' });
      const result = await subtitles.scanSidecar(item);
      if (result.imported.length) io.emit('subtitles:changed', { mediaId: item.id });
      return res.json(result);
    } catch (err) {
      return next(err);
    }
  });

  app.get('/api/subtitles/:id/file', requireAuth, async (req, res, next) => {
    try {
      const subtitle = subtitles.find(req.params.id);
      if (!subtitle) return res.status(404).json({ error: '字幕不存在' });
      if (!guestCanUseMedia(req.user, subtitle.mediaId)) {
        return res.status(403).json({ error: '分享码访客仅可观看指定放映室' });
      }
      const text = await subtitles.read(subtitle);
      res.setHeader('Content-Type', 'text/vtt; charset=utf-8');
      res.setHeader('Cache-Control', 'private, max-age=0, must-revalidate');
      return res.send(text);
    } catch (err) {
      if (err.code === 'ENOENT') return res.status(404).json({ error: '字幕文件不存在' });
      return next(err);
    }
  });

  app.delete('/api/subtitles/:id', requireAuth, async (req, res, next) => {
    try {
      const subtitle = subtitles.find(req.params.id);
      if (!subtitle) return res.status(404).json({ error: '字幕不存在' });
      if (!guestCanUseMedia(req.user, subtitle.mediaId)) {
        return res.status(403).json({ error: '分享码访客仅可观看指定放映室' });
      }
      if (req.user.role !== 'admin' && subtitle.uploadedBy !== req.user.id) {
        return res.status(403).json({ error: '只有上传者或管理员可以删除字幕' });
      }
      await subtitles.remove(subtitle);
      io.emit('subtitles:changed', { mediaId: subtitle.mediaId });
      return res.json({ ok: true });
    } catch (err) {
      return next(err);
    }
  });

  /* ------------------------------ streaming ----------------------------- */

  app.use('/hls', requireAuth, (req, res, next) => {
    // 先解码并规范化，再判断媒体权限；不能把路径解析交给 express.static 兜底。
    const decodedPath = decodePathRepeated(req.path);
    if (decodedPath === null) return res.status(400).end();
    if (/[\\\u0000]/.test(decodedPath)
      || /(?:^|\/)\.\.(?:\/|$)/.test(decodedPath)
      || /%2e|%2f|%5c/i.test(decodedPath)) {
      return res.status(403).end();
    }
    const segments = decodedPath.split('/').filter(Boolean);
    const mediaId = segments[0];
    if (!mediaId || !/^[a-f0-9]{12}$/i.test(mediaId)) return res.status(403).end();
    if (segments.some((part) => part.toLowerCase() === 'state.json')) return res.status(404).end();
    const mediaRoot = path.resolve(cfg.transcodeDir, mediaId);
    const target = path.resolve(cfg.transcodeDir, decodedPath.replace(/^\/+/, ''));
    if (target !== mediaRoot && !target.startsWith(`${mediaRoot}${path.sep}`)) {
      return res.status(403).end();
    }
    if (!guestCanUseMedia(req.user, mediaId)) {
      return res.status(403).end();
    }
    cache.touch(mediaId);
    return next();
  }, express.static(cfg.transcodeDir, {
    fallthrough: false,
    index: false,
    setHeaders(res, filePath) {
      if (filePath.endsWith('.m3u8')) {
        res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
        res.setHeader('Cache-Control', 'no-cache');
      } else if (filePath.endsWith('.ts')) {
        res.setHeader('Content-Type', 'video/mp2t');
        res.setHeader('Cache-Control', 'public, max-age=60');
      }
    },
  }));

  app.use('/live', requireAuth, (req, res, next) => {
    const sessionId = req.path.split('/').filter(Boolean)[0];
    const session = live.get(sessionId);
    if (!session) return res.status(404).end();
    if (req.user.role !== 'admin' && session.userId !== req.user.id) {
      return res.status(403).end();
    }
    if (!guestCanUseMedia(req.user, session.mediaId)) {
      return res.status(403).end();
    }
    live.touch(sessionId);
    return next();
  }, express.static(cfg.liveDir, {
    fallthrough: false,
    index: false,
    setHeaders(res, filePath) {
      if (filePath.endsWith('.m3u8')) {
        res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
        res.setHeader('Cache-Control', 'no-cache');
      } else if (filePath.endsWith('.ts')) {
        res.setHeader('Content-Type', 'video/mp2t');
        res.setHeader('Cache-Control', 'public, max-age=60');
      }
    },
  }));

  /* ------------------------------- rooms -------------------------------- */

  const withRoomInfo = (room) => {
    const owner = store.findUserById(room.ownerId);
    return {
      id: room.id,
      name: room.name,
      mediaId: room.mediaId,
      ownerId: room.ownerId,
      ownerName: owner?.displayName || '未知用户',
      createdAt: room.createdAt,
      viewers: hub.viewerList(room.id).length,
    };
  };

  app.get('/api/rooms', requireAuth, (req, res) => {
    const rooms = req.user.role === 'guest'
      ? store.rooms.filter((room) => room.id === req.user.guestRoomId)
      : store.rooms;
    res.json({ rooms: rooms.map(withRoomInfo) });
  });

  app.post('/api/rooms', requireAuth, denyGuest, async (req, res, next) => {
    try {
      const { mediaId } = req.body || {};
      const item = await media.get(mediaId);
      if (!item) return res.status(404).json({ error: '请选择一部影片' });
      let name = String(req.body?.name || '').trim();
      if (!name) name = `一起看《${item.title}》`;
      if (name.length > 40) return res.status(400).json({ error: '房间名称过长' });

      const room = {
        id: shortId(6),
        name,
        mediaId: item.id,
        ownerId: req.user.id,
        createdAt: new Date().toISOString(),
      };
      store.addRoom(room);

      if (cfg.transcodeEnabled && cfg.transcodeMode === 'vod' && !item.directPlay) {
        transcoder.ensure(item).catch((err) => console.warn('[hls] 预热失败', err.message));
      }
      return res.status(201).json({ room: withRoomInfo(room) });
    } catch (err) {
      return next(err);
    }
  });

  app.get('/api/rooms/:id', requireAuth, async (req, res, next) => {
    try {
      const room = store.findRoomById(req.params.id);
      if (!room) return res.status(404).json({ error: '房间不存在' });
      if (req.user.role === 'guest' && req.user.guestRoomId !== room.id) {
        return res.status(403).json({ error: '分享码访客仅可观看指定放映室' });
      }
      const item = await media.get(room.mediaId);
      const state = item && cfg.transcodeMode === 'vod' ? await transcoder.getState(item) : null;
      return res.json({
        room: withRoomInfo(room),
        media: item,
        hls: item && state ? transcoder.serialize(item, state) : null,
        live: item && cfg.transcodeMode === 'live' ? live.info(item) : null,
        playback: hub.playbackSnapshot(room.id),
        viewers: hub.viewerList(room.id),
      });
    } catch (err) {
      return next(err);
    }
  });

  app.post('/api/rooms/:id/invite', requireAuth, denyGuest, (req, res) => {
    const room = store.findRoomById(req.params.id);
    if (!room) return res.status(404).json({ error: '房间不存在' });
    const token = crypto.randomBytes(24).toString('base64url');
    const expiresAt = new Date(Date.now() + INVITE_TTL_MS).toISOString();
    store.addInvite({ token, roomId: room.id, createdBy: req.user.id, createdAt: new Date().toISOString(), expiresAt });
    const proto = (cfg.trustProxy && req.get('x-forwarded-proto')) || req.protocol;
    const host = (cfg.trustProxy && req.get('x-forwarded-host')) || req.get('host');
    res.json({ token, url: `${proto}://${host}/join/${token}`, expiresAt });
  });

  app.post('/api/join/:token', requireAuth, denyGuest, (req, res) => {
    const invite = store.findInvite(req.params.token);
    if (!invite) return res.status(404).json({ error: '邀请链接无效或已过期' });
    const room = store.findRoomById(invite.roomId);
    if (!room) return res.status(404).json({ error: '房间已关闭' });
    res.json({ roomId: room.id, room: withRoomInfo(room) });
  });

  app.delete('/api/rooms/:id', requireAuth, (req, res) => {
    const room = store.findRoomById(req.params.id);
    if (!room) return res.status(404).json({ error: '房间不存在' });
    if (room.ownerId !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ error: '只有房主可以关闭房间' });
    }
    store.removeRoom(room.id);
    const now = new Date().toISOString();
    for (const code of store.shareCodes) {
      if (code.roomId === room.id && !code.revokedAt) code.revokedAt = now;
    }
    for (const user of store.users) {
      if (user.role === 'guest' && user.guestRoomId === room.id) {
        sessions.destroyForUser(user.id);
        user.status = 'rejected';
        user.revokedAt = now;
      }
    }
    store.save();
    hub.closeRoom(room.id);
    res.json({ ok: true });
  });


  /* -------------------------------- admin -------------------------------- */

  app.get('/api/admin/overview', requireAdmin, async (req, res, next) => {
    try {
      const codes = store.shareCodes
        .slice()
        .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
      const cacheStats = await cache.stats();
      res.json({
      pendingUsers: store.users
        .filter((u) => u.status === 'pending' && u.role !== 'guest')
        .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)))
        .map((u) => ({
          id: u.id,
          username: u.username,
          displayName: u.displayName,
          createdAt: u.createdAt,
        })),
      users: store.users
        .filter((u) => u.role !== 'guest')
        .map((u) => ({
          id: u.id,
          username: u.username,
          displayName: u.displayName,
          role: u.role,
          status: u.status || 'active',
          createdAt: u.createdAt,
          approvedAt: u.approvedAt || null,
        })),
      rooms: store.rooms.map(withRoomInfo),
      codes: codes.map(shareCodeView),
      bans: store.listIpBans(),
      site: store.site,
      playback: store.playback,
      stats: {
        pending: store.users.filter((u) => u.status === 'pending' && u.role !== 'guest').length,
        users: store.users.filter((u) => u.role !== 'guest').length,
        availableCodes: codes.filter((c) => shareCodeStatus(c) === 'available').length,
        bannedIps: store.listIpBans().length,
      },
      cache: cacheStats,
      });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/admin/cache/sweep', requireAdmin, async (req, res, next) => {
    try {
      const result = await cache.sweep();
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/admin/users/:id/approve', requireAdmin, (req, res) => {
    const user = store.findUserById(req.params.id);
    if (!user) return res.status(404).json({ error: '用户不存在' });
    if (user.role === 'admin' || user.role === 'guest') {
      return res.status(400).json({ error: '该账号无需审核' });
    }
    if (user.status !== 'pending') return res.status(409).json({ error: '该账号不在待审核状态' });
    user.status = 'active';
    user.approvedAt = new Date().toISOString();
    user.approvedBy = req.user.id;
    store.save();
    return res.json({ ok: true, user: publicUser(user) });
  });

  app.post('/api/admin/users/:id/reject', requireAdmin, (req, res) => {
    const user = store.findUserById(req.params.id);
    if (!user) return res.status(404).json({ error: '用户不存在' });
    if (user.role === 'admin' || user.role === 'guest') {
      return res.status(400).json({ error: '该账号无需审核' });
    }
    if (user.status !== 'pending') return res.status(409).json({ error: '该账号不在待审核状态' });
    user.status = 'rejected';
    user.rejectedAt = new Date().toISOString();
    user.rejectedBy = req.user.id;
    store.save();
    return res.json({ ok: true });
  });

  app.post('/api/admin/codes', requireAdmin, (req, res) => {
    const room = store.findRoomById(req.body?.roomId);
    if (!room) return res.status(400).json({ error: '请选择要分享的放映室' });
    const days = Math.min(90, Math.max(1, Number(req.body?.expiresInDays) || 7));
    const maxUses = Math.min(100, Math.max(1, Math.round(Number(req.body?.maxUses) || 1)));
    const now = new Date();
    const code = {
      id: crypto.randomUUID(),
      code: generateShareCode(),
      roomId: room.id,
      createdBy: req.user.id,
      createdByName: req.user.displayName,
      createdAt: now.toISOString(),
      expiresAt: new Date(now.getTime() + days * 86400_000).toISOString(),
      maxUses,
      usedCount: 0,
      redemptions: [],
    };
    store.addShareCode(code);
    const pruned = pruneShareCodeHistory();
    return res.status(201).json({ code: shareCodeView(code), pruned });
  });

  app.delete('/api/admin/codes/:id', requireAdmin, (req, res) => {
    const code = store.findShareCodeById(req.params.id);
    if (!code) return res.status(404).json({ error: '分享码不存在' });
    code.revokedAt = new Date().toISOString();
    const users = new Set((code.redemptions || []).map((row) => row.userId).filter(Boolean));
    if (code.usedBy) users.add(code.usedBy);
    for (const userId of users) {
      const user = store.findUserById(userId);
      if (user?.role === 'guest') {
        sessions.destroyForUser(user.id);
        user.status = 'rejected';
        user.revokedAt = new Date().toISOString();
      }
    }
    store.save();
    return res.json({ ok: true });
  });

  app.post('/api/admin/codes/clear', requireAdmin, (req, res) => {
    const scope = req.body?.scope === 'all' ? 'all' : 'history';
    const targets = store.shareCodes.filter((code) => (
      scope === 'all' ? true : shareCodeStatus(code) !== 'available'
    ));
    const removed = store.removeShareCodes(targets.map((code) => code.id));
    return res.json({ ok: true, removed, scope });
  });

  app.delete('/api/admin/bans/:id', requireAdmin, (req, res) => {
    const row = store.listIpBans().find((item) => item.id === req.params.id);
    if (!row) return res.status(404).json({ error: '封禁记录不存在' });
    store.removeIpAttempt(row.id);
    return res.json({ ok: true });
  });

  app.put('/api/admin/playback', requireAdmin, (req, res) => {
    const patch = {};
    if (req.body?.toleranceSeconds !== undefined) {
      const seconds = Number(req.body.toleranceSeconds);
      if (!Number.isFinite(seconds) || seconds < 0 || seconds > 600) {
        return res.status(400).json({ error: '播放时差容许需在 0-600 秒之间' });
      }
      patch.toleranceSeconds = Math.round(seconds * 10) / 10;
    }
    if (req.body?.subtitleCheckMs !== undefined) {
      const interval = Number(req.body.subtitleCheckMs);
      if (!Number.isFinite(interval) || interval < 50 || interval > 2000) {
        return res.status(400).json({ error: '字幕检查间隔需在 50-2000 毫秒之间' });
      }
      patch.subtitleCheckMs = Math.round(interval);
    }
    if (!Object.keys(patch).length) {
      return res.status(400).json({ error: '没有可保存的同步设置' });
    }
    const playback = store.updatePlayback(patch);
    const settings = {
      toleranceSeconds: playback.toleranceSeconds,
      subtitleCheckMs: playback.subtitleCheckMs,
    };
    io.emit('playback:settings', settings);
    return res.json({ ok: true, playback });
  });

  app.put('/api/admin/site', requireAdmin, (req, res) => {
    const text = (value, max, fallback = '') => {
      const raw = String(value ?? '').replace(/\r\n/g, '\n').trim();
      return (raw || fallback).slice(0, max);
    };
    const siteTitle = text(req.body?.siteTitle, 40);
    const heroTitle = text(req.body?.heroTitle, 120);
    if (!siteTitle) return res.status(400).json({ error: '站点标题不能为空' });
    if (!heroTitle) return res.status(400).json({ error: '首页主标题不能为空' });
    const themes = new Set(['champagne', 'midnight', 'forest', 'rose']);
    const theme = themes.has(String(req.body?.theme)) ? String(req.body.theme) : (store.site.theme || 'champagne');
    const site = store.updateSite({
      siteTitle,
      siteSubtitle: text(req.body?.siteSubtitle, 40),
      heroEyebrow: text(req.body?.heroEyebrow, 60),
      heroTitle,
      heroText: text(req.body?.heroText, 300),
      theme,
    });
    return res.json({ ok: true, site });
  });

  /* ---------------------------- share codes ------------------------------ */

  // 5 位数字码空间较小，给兑换接口加简单的 IP 限流，避免暴力枚举。
  const shareAttempts = new Map();
  const shareFailures = new Map();
  const SHARE_FAIL_WINDOW_MS = 10 * 60_000;
  const SHARE_FAIL_BLOCK_MS = 10 * 60_000;
  const shareBlockRemaining = (ip) => {
    const row = shareFailures.get(ip);
    if (!row) return 0;
    if (row.blockedUntil > Date.now()) return Math.ceil((row.blockedUntil - Date.now()) / 1000);
    if (row.firstAt < Date.now() - SHARE_FAIL_WINDOW_MS) shareFailures.delete(ip);
    return 0;
  };
  const noteShareFailure = (ip) => {
    const now = Date.now();
    let row = shareFailures.get(ip);
    if (!row || row.firstAt < now - SHARE_FAIL_WINDOW_MS) {
      row = { count: 0, firstAt: now, blockedUntil: 0 };
      shareFailures.set(ip, row);
    }
    row.count += 1;
    if (row.count >= 10) row.blockedUntil = now + SHARE_FAIL_BLOCK_MS;
    if (shareFailures.size > 1000) {
      for (const [key, value] of shareFailures) {
        if (value.firstAt < now - SHARE_FAIL_WINDOW_MS && value.blockedUntil < now) shareFailures.delete(key);
      }
    }
  };
  const clearShareFailures = (ip) => shareFailures.delete(ip);
  const shareRateLimit = (req, res, next) => {
    const key = normalizeIp(req.ip || req.socket?.remoteAddress || 'unknown');
    const now = Date.now();
    const blockedFor = shareBlockRemaining(key);
    if (blockedFor > 0) {
      res.setHeader('Retry-After', String(blockedFor));
      return res.status(429).json({ error: `分享码尝试失败过多，请 ${blockedFor} 秒后再试` });
    }
    const recent = (shareAttempts.get(key) || []).filter((at) => now - at < 60_000);
    if (recent.length >= 10) {
      res.setHeader('Retry-After', '60');
      return res.status(429).json({ error: '尝试过于频繁，请稍后再试' });
    }
    recent.push(now);
    shareAttempts.set(key, recent);
    if (shareAttempts.size > 500) {
      for (const [ip, times] of shareAttempts) {
        if (!times.some((at) => now - at < 60_000)) shareAttempts.delete(ip);
      }
    }
    return next();
  };

  // 公开接口：访客凭分享码换取观看资格，名额由管理员创建时指定
  app.post('/api/share/redeem', shareRateLimit, async (req, res, next) => {
    try {
      const ip = normalizeIp(req.ip || req.socket?.remoteAddress || 'unknown');
      const raw = String(req.body?.code || '').replace(/\D/g, '');
      if (raw.length !== 5) {
        noteShareFailure(ip);
        return res.status(400).json({ error: '分享码应为 5 位数字' });
      }
      const code = store.findShareCode(raw);
      if (!code) {
        noteShareFailure(ip);
        return res.status(404).json({ error: '分享码不存在' });
      }

      const maxUses = Math.max(1, Number(code.maxUses) || 1);
      const redemptions = Array.isArray(code.redemptions) ? code.redemptions : [];
      const already = req.user
        ? redemptions.find((row) => row.userId === req.user.id)
        : null;
      if (already) {
        clearShareFailures(ip);
        const room = store.findRoomById(code.roomId);
        if (!room) return res.status(404).json({ error: '对应的放映室已不存在' });
        return res.json({ ok: true, mode: 'user', roomId: room.id, reused: true });
      }

      const status = shareCodeStatus(code);
      if (status === 'used') {
        noteShareFailure(ip);
        return res.status(409).json({ error: `该分享码的 ${maxUses} 个名额已用完` });
      }
      if (status === 'revoked') {
        noteShareFailure(ip);
        return res.status(410).json({ error: '该分享码已被管理员停用' });
      }
      if (status === 'expired') {
        noteShareFailure(ip);
        return res.status(410).json({ error: '该分享码已过期' });
      }

      const room = store.findRoomById(code.roomId);
      if (!room) {
        noteShareFailure(ip);
        return res.status(404).json({ error: '对应的放映室已不存在' });
      }

      if (req.user?.role === 'guest') {
        return res.status(400).json({ error: '你正在使用分享码观看，无需重复兑换' });
      }

      const now = new Date();
      const consume = (userId, userName) => {
        code.usedCount = (Number(code.usedCount) || 0) + 1;
        code.redemptions = redemptions;
        code.redemptions.push({ userId, userName, at: now.toISOString() });
        code.usedAt = now.toISOString();
        code.usedBy = userId;
        code.usedByName = userName;
        store.save();
      };

      if (req.user) {
        if (req.user.status !== 'active') {
          return res.status(403).json({ error: '账号状态异常，无法兑换分享码' });
        }
        consume(req.user.id, req.user.displayName);
        clearShareFailures(ip);
        return res.json({ ok: true, mode: 'user', roomId: room.id });
      }

      const seq = (Number(code.usedCount) || 0) + 1;
      const guest = {
        id: crypto.randomUUID(),
        username: `guest_${raw}_${shortId(4).toLowerCase()}`,
        displayName: seq > 1 ? `访客${raw}-${seq}` : `访客${raw}`,
        passwordHash: null,
        role: 'guest',
        status: 'active',
        guestRoomId: room.id,
        createdAt: now.toISOString(),
      };
      store.addUser(guest);
      consume(guest.id, guest.displayName);

      clearShareFailures(ip);
      const sid = sessions.create(guest.id, Math.min(cfg.sessionTtlMs, 24 * 3600 * 1000));
      setSessionCookie(res, sid, cfg);
      return res.json({ ok: true, mode: 'guest', roomId: room.id, user: publicUser(guest) });
    } catch (err) {
      return next(err);
    }
  });

  /* -------------------------------- SPA --------------------------------- */

  app.get(['/', '/login', '/join/:token', '/room/:id'], (req, res) => {
    res.sendFile(path.join(cfg.publicDir, 'index.html'));
  });

  app.use((req, res, next) => {
    if (/\.(?:bak|tmp|swp|log)(?:-\d+)?$/i.test(req.path) || req.path.endsWith('~')) {
      return res.status(404).end();
    }
    return next();
  });

  app.use(express.static(cfg.publicDir, {
    index: false,
    maxAge: '1h',
    setHeaders(res) {
      res.setHeader('Cache-Control', 'no-cache');
    },
  }));

  app.use('/api', (req, res) => {
    res.status(404).json({ error: '接口不存在' });
  });

  app.use((req, res) => {
    res.status(404).sendFile(path.join(cfg.publicDir, 'index.html'));
  });

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    console.error('[http]', err);
    if (res.headersSent) return;
    const status = err.status || 500;
    res.status(status).json({ error: status === 500 ? '服务器内部错误' : err.message });
  });

  /* ------------------------------- socket ------------------------------- */

  io.use((socket, next) => {
    const expected = expectedOrigin(
      socket.request.headers,
      Boolean(socket.request.socket?.encrypted),
      cfg.trustProxy,
    );
    if (!originMatches(socket.request.headers.origin, expected)) {
      return next(new Error('forbidden'));
    }
    const sid = parseCookies(socket.request.headers.cookie)[COOKIE_NAME];
    const row = sessions.get(sid);
    const user = row ? store.findUserById(row.userId) : null;
    if (!user || user.status === 'reset_required') return next(new Error('unauthorized'));
    socket.data.user = publicUser(user);
    return next();
  });

  io.on('connection', (socket) => {
    socket.emit('playback:settings', {
      toleranceSeconds: store.playback.toleranceSeconds,
      subtitleCheckMs: store.playback.subtitleCheckMs,
    });
    socket.on('room:join', async (payload, ack) => {
      const reply = typeof ack === 'function' ? ack : () => {};
      try {
        const room = store.findRoomById(payload?.roomId);
        if (!room) return reply({ ok: false, error: '房间不存在' });
        if (socket.data.user.role === 'guest' && socket.data.user.guestRoomId !== room.id) {
          return reply({ ok: false, error: '分享码访客仅可观看指定放映室' });
        }
        if (socket.data.roomId) hub.leave(socket);

        const item = await media.get(room.mediaId);
        const result = await hub.join(socket, room, item?.duration || 0);
        if (!result.ok) return reply(result);
        if (item) {
          if (socket.data.mediaId && socket.data.mediaId !== item.id) {
            socket.leave(`media:${socket.data.mediaId}`);
          }
          socket.data.mediaId = item.id;
          socket.join(`media:${item.id}`);
        }
        return reply(result);
      } catch (err) {
        console.error('[socket] join 失败', err);
        return reply({ ok: false, error: '加入房间失败' });
      }
    });

    socket.on('room:leave', () => {
      if (socket.data.roomId) {
        const roomId = socket.data.roomId;
        hub.leave(socket);
        socket.data.roomId = null;
        if (socket.data.mediaId) {
          socket.leave(`media:${socket.data.mediaId}`);
          socket.data.mediaId = null;
        }
        hub.broadcastViewers(roomId);
      }
    });

    for (const action of ['seek', 'play', 'pause']) {
      socket.on(`sync:${action}`, (payload) => {
        const roomId = socket.data.roomId;
        if (!roomId) return;
        if (payload?.roomId && payload.roomId !== roomId) return;
        hub.update(socket, roomId, action, payload?.position);
      });
    }

    socket.on('disconnect', () => {
      hub.leave(socket);
      if (socket.data.mediaId) socket.leave(`media:${socket.data.mediaId}`);
    });
  });

  const clockTimer = setInterval(() => {
    for (const [roomId, state] of hub.rooms) {
      if (state.viewers.size > 0) hub.clock(roomId);
    }
  }, 5000);
  clockTimer.unref?.();

  const close = async () => {
    clearInterval(clockTimer);
    cache.stop();
    await live.shutdown();
    await transcoder.shutdown();
    await new Promise((resolve) => io.close(resolve));
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(resolve));
  };

  return { app, server, io, cfg, store, sessions, media, transcoder, cache, live, subtitles, hub, close };
}
