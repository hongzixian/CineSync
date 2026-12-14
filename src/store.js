import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const DEFAULT_SITE = {
  siteTitle: 'CineSync',
  siteSubtitle: '同屏影院',
  theme: 'champagne',
  heroEyebrow: 'CineSync · 同步放映',
  heroTitle: '把「一起看」\n变成真的同步',
  heroText: '两个人，同一部电影，同一秒。任意一方暂停、拖动进度，另一边的画面会立刻跟上。',
};

const DEFAULT_DATA = {
  version: 1,
  users: [],
  rooms: [],
  invites: [],
  shareCodes: [],
  subtitles: [],
  site: { ...DEFAULT_SITE },
  playback: { toleranceSeconds: 2, subtitleCheckMs: 200 },
  ipAttempts: [],
  createdAt: new Date().toISOString(),
};

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

/**
 * Tiny synchronous JSON store. The dataset is intentionally small
 * (accounts, rooms, invite tokens) so an atomic rewrite is the simplest
 * durable option and keeps the image dependency-free.
 */
export class Store {
  constructor(file) {
    this.file = file;
    this.data = this.#load();
    this.#migrate();
  }

  /** 兼容旧数据：补 status 字段，补齐 shareCodes 集合 */
  #migrate() {
    let changed = false;
    if (!Array.isArray(this.data.shareCodes)) {
      this.data.shareCodes = [];
      changed = true;
    }
    if (!Array.isArray(this.data.subtitles)) {
      this.data.subtitles = [];
      changed = true;
    }
    if (!this.data.site || typeof this.data.site !== 'object') {
      this.data.site = { ...DEFAULT_SITE };
      changed = true;
    } else {
      for (const [key, value] of Object.entries(DEFAULT_SITE)) {
        if (typeof this.data.site[key] !== 'string') {
          this.data.site[key] = value;
          changed = true;
        }
      }
    }
    if (!Array.isArray(this.data.ipAttempts)) {
      this.data.ipAttempts = [];
      changed = true;
    }
    if (!this.data.playback || typeof this.data.playback !== 'object') {
      this.data.playback = { toleranceSeconds: 2, subtitleCheckMs: 200 };
      changed = true;
    } else {
      if (!Number.isFinite(Number(this.data.playback.toleranceSeconds))) {
        this.data.playback.toleranceSeconds = 2;
        changed = true;
      }
      const subtitleCheckMs = Number(this.data.playback.subtitleCheckMs);
      if (!Number.isFinite(subtitleCheckMs) || subtitleCheckMs < 50 || subtitleCheckMs > 2000) {
        this.data.playback.subtitleCheckMs = 200;
        changed = true;
      }
    }
    for (const code of this.data.shareCodes) {
      if (!Number.isFinite(code.maxUses)) {
        code.maxUses = 1;
        changed = true;
      }
      if (!Number.isFinite(code.usedCount)) {
        code.usedCount = code.usedAt ? 1 : 0;
        changed = true;
      }
      if (!Array.isArray(code.redemptions)) {
        code.redemptions = code.usedBy
          ? [{ userId: code.usedBy, userName: code.usedByName || '', at: code.usedAt || code.createdAt }]
          : [];
        changed = true;
      }
    }
    for (const user of this.data.users) {
      if (!user.status) {
        user.status = 'active';
        changed = true;
      }
    }
    if (changed) this.save();
  }

  #load() {
    try {
      const raw = fs.readFileSync(this.file, 'utf8');
      const parsed = JSON.parse(raw);
      return { ...clone(DEFAULT_DATA), ...parsed };
    } catch (err) {
      if (err.code !== 'ENOENT') {
        console.warn(`[store] 读取 ${this.file} 失败，使用空数据：${err.message}`);
      }
      return clone(DEFAULT_DATA);
    }
  }

  save() {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const tmp = `${this.file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2));
    fs.renameSync(tmp, this.file);
  }

  get users() {
    return this.data.users;
  }

  get rooms() {
    return this.data.rooms;
  }

  get invites() {
    return this.data.invites;
  }

  get shareCodes() {
    return this.data.shareCodes;
  }

  get subtitles() {
    return this.data.subtitles;
  }

  get site() {
    return this.data.site;
  }

  updateSite(patch) {
    this.data.site = { ...this.data.site, ...patch };
    this.save();
    return this.data.site;
  }

  get playback() {
    return this.data.playback;
  }

  updatePlayback(patch) {
    this.data.playback = { ...this.data.playback, ...patch };
    this.save();
    return this.data.playback;
  }

  findIpAttempt(ip) {
    return this.data.ipAttempts.find((row) => row.ip === ip) || null;
  }

  recordLoginFailure(ip, { maxFailures = 5, username = '' } = {}) {
    const now = new Date().toISOString();
    // 防止大量伪造 IP 把封禁记录表撑爆；优先清理最早的未封禁记录。
    if (this.data.ipAttempts.length >= 5000) {
      const candidates = this.data.ipAttempts
        .slice()
        .sort((a, b) => Number(Boolean(a.bannedAt)) - Number(Boolean(b.bannedAt))
          || String(a.lastFailureAt).localeCompare(String(b.lastFailureAt)));
      this.data.ipAttempts = this.data.ipAttempts.filter((row) => row !== candidates[0]);
    }
    let row = this.findIpAttempt(ip);
    if (!row) {
      row = {
        id: crypto.randomUUID(),
        ip,
        failures: 0,
        firstFailureAt: now,
        lastFailureAt: now,
        bannedAt: null,
        lastUsername: '',
      };
      this.data.ipAttempts.push(row);
    }
    row.failures += 1;
    row.lastFailureAt = now;
    row.lastUsername = String(username || '').slice(0, 80);
    if (!row.bannedAt && row.failures >= maxFailures) row.bannedAt = now;
    this.save();
    return row;
  }

  clearLoginFailures(ip) {
    const before = this.data.ipAttempts.length;
    this.data.ipAttempts = this.data.ipAttempts.filter((row) => row.ip !== ip);
    if (this.data.ipAttempts.length !== before) this.save();
  }

  listIpBans() {
    return this.data.ipAttempts
      .filter((row) => row.bannedAt)
      .sort((a, b) => String(b.bannedAt).localeCompare(String(a.bannedAt)));
  }

  removeIpAttempt(id) {
    const before = this.data.ipAttempts.length;
    this.data.ipAttempts = this.data.ipAttempts.filter((row) => row.id !== id);
    if (this.data.ipAttempts.length !== before) this.save();
  }

  subtitlesForMedia(mediaId) {
    return this.data.subtitles.filter((s) => s.mediaId === mediaId);
  }

  findSubtitleById(id) {
    return this.data.subtitles.find((s) => s.id === id) || null;
  }

  addSubtitle(subtitle) {
    this.data.subtitles.push(subtitle);
    this.save();
    return subtitle;
  }

  removeSubtitle(id) {
    const before = this.data.subtitles.length;
    this.data.subtitles = this.data.subtitles.filter((s) => s.id !== id);
    if (this.data.subtitles.length !== before) this.save();
  }

  findUserByUsername(username) {
    const needle = String(username || '').trim().toLowerCase();
    return this.data.users.find((u) => u.username.toLowerCase() === needle) || null;
  }

  findUserById(id) {
    return this.data.users.find((u) => u.id === id) || null;
  }

  findRoomById(id) {
    return this.data.rooms.find((r) => r.id === id) || null;
  }

  findShareCode(code) {
    const needle = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    return this.data.shareCodes.find((c) => c.code === needle) || null;
  }

  findShareCodeById(id) {
    return this.data.shareCodes.find((c) => c.id === id) || null;
  }

  addShareCode(item) {
    this.data.shareCodes.push(item);
    this.save();
    return item;
  }

  removeShareCode(id) {
    const before = this.data.shareCodes.length;
    this.data.shareCodes = this.data.shareCodes.filter((c) => c.id !== id);
    if (this.data.shareCodes.length !== before) this.save();
  }

  removeShareCodes(ids) {
    const wanted = new Set(ids);
    if (!wanted.size) return 0;
    const before = this.data.shareCodes.length;
    this.data.shareCodes = this.data.shareCodes.filter((c) => !wanted.has(c.id));
    const removed = before - this.data.shareCodes.length;
    if (removed) this.save();
    return removed;
  }

  addUser(user) {
    this.data.users.push(user);
    this.save();
    return user;
  }

  addRoom(room) {
    this.data.rooms.push(room);
    this.save();
    return room;
  }

  removeRoom(id) {
    const before = this.data.rooms.length;
    this.data.rooms = this.data.rooms.filter((r) => r.id !== id);
    this.data.invites = this.data.invites.filter((i) => i.roomId !== id);
    if (this.data.rooms.length !== before) this.save();
  }

  addInvite(invite) {
    this.data.invites.push(invite);
    this.save();
    return invite;
  }

  findInvite(token) {
    const invite = this.data.invites.find((i) => i.token === token);
    if (!invite) return null;
    if (invite.expiresAt && Date.parse(invite.expiresAt) < Date.now()) return null;
    return invite;
  }

  pruneInvites() {
    const now = Date.now();
    const before = this.data.invites.length;
    this.data.invites = this.data.invites.filter(
      (i) => !i.expiresAt || Date.parse(i.expiresAt) > now,
    );
    if (this.data.invites.length !== before) this.save();
  }
}
