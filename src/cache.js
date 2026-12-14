import fsp from 'node:fs/promises';
import path from 'node:path';

const MB = 1024 * 1024;

async function pathSize(target) {
  let total = 0;
  const stack = [target];
  while (stack.length) {
    const current = stack.pop();
    let entries;
    try {
      entries = await fsp.readdir(current, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) {
        stack.push(full);
      } else if (entry.isFile()) {
        try {
          total += (await fsp.stat(full)).size;
        } catch {
          /* 文件可能刚被删除，忽略 */
        }
      }
    }
  }
  return total;
}

function timeOf(value) {
  const parsed = Date.parse(value || '');
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * HLS 转码缓存清理器。
 *
 * 缓存目录结构为 <data>/transcodes/<mediaId>/<height>/seg_*.ts。清理策略：
 *  - 影片已从媒体库消失：立即删除（孤儿缓存）；
 *  - 超过 TTL 未被使用：删除；
 *  - 缓存总量超过上限：按最后使用时间从旧到新删除；
 *  - 正在转码 / 有人在放映室观看 / 最近请求过 HLS：跳过。
 *
 * 定时器由 start() 启动，每小时执行一次，进程退出时 stop()。
 */
export class TranscodeCache {
  constructor({ cfg, media, store, transcoder, hub, logger = console }) {
    this.cfg = cfg;
    this.media = media;
    this.store = store;
    this.transcoder = transcoder;
    this.hub = hub;
    this.logger = logger;
    this.timer = null;
    this.initialTimer = null;
    this.sweeping = null;
    this.lastAccess = new Map();
    this.lastStats = null;
    this.lastResult = null;
    this.lastSweepAt = null;
  }

  /** 记录某个影片的 HLS 目录刚被访问，避免播放中被清理。 */
  touch(mediaId) {
    if (mediaId) this.lastAccess.set(String(mediaId), Date.now());
  }

  #protectedIds() {
    const ids = new Set(this.transcoder?.activeIds?.() || []);
    if (this.hub && this.store) {
      for (const [roomId, live] of this.hub.rooms) {
        if (!live?.viewers || live.viewers.size === 0) continue;
        const room = this.store.findRoomById(roomId);
        if (room?.mediaId) ids.add(room.mediaId);
      }
    }
    for (const [mediaId, at] of this.lastAccess) {
      if (Date.now() - at < (this.cfg.cacheProtectMinutes || 30) * 60_000) ids.add(mediaId);
    }
    return ids;
  }

  /** 扫描缓存目录，返回每个 mediaId 的体积和最后使用时间。 */
  async scan() {
    let entries;
    try {
      entries = await fsp.readdir(this.cfg.transcodeDir, { withFileTypes: true });
    } catch {
      return [];
    }
    const rows = [];
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const dir = path.join(this.cfg.transcodeDir, entry.name);
      let stat;
      try {
        stat = await fsp.stat(dir);
      } catch {
        continue;
      }
      let state = null;
      try {
        state = JSON.parse(await fsp.readFile(path.join(dir, 'state.json'), 'utf8'));
      } catch {
        state = null;
      }
      const lastActive = Math.max(
        Number(this.lastAccess.get(entry.name)) || 0,
        timeOf(state?.completedAt),
        timeOf(state?.updatedAt),
        Number(stat.mtimeMs) || 0,
      );
      rows.push({
        id: entry.name,
        dir,
        state,
        size: await pathSize(dir),
        lastActive,
      });
    }
    return rows;
  }

  async stats({ refresh = false } = {}) {
    if (!refresh && this.lastStats && Date.now() - this.lastStats.at < 15_000) {
      return this.#publicStats(this.lastStats.rows);
    }
    const rows = await this.scan();
    const stats = { at: Date.now(), rows };
    this.lastStats = stats;
    return this.#publicStats(rows);
  }

  #publicStats(rows) {
    const sizeBytes = rows.reduce((sum, row) => sum + row.size, 0);
    return {
      dirs: rows.length,
      sizeBytes,
      sizeMB: Math.round((sizeBytes / MB) * 10) / 10,
      ttlHours: this.cfg.cacheTtlHours,
      maxGB: this.cfg.cacheMaxGB,
      sweepMinutes: this.cfg.cacheSweepMinutes,
      lastSweepAt: this.lastSweepAt,
      lastResult: this.lastResult,
      busy: Boolean(this.sweeping),
    };
  }

  sweep(options = {}) {
    if (this.sweeping) return this.sweeping;
    this.sweeping = this.#sweep(options).finally(() => {
      this.sweeping = null;
    });
    return this.sweeping;
  }

  async #sweep({ dryRun = false } = {}) {
    const startedAt = Date.now();
    const rows = await this.scan();
    let libraryOk = true;
    if (this.cfg.mediaDir) {
      try {
        await fsp.access(this.cfg.mediaDir);
      } catch {
        libraryOk = false;
      }
    }
    let mediaIds = new Set();
    if (libraryOk) {
      try {
        const items = await this.media.list();
        mediaIds = new Set(items.map((item) => item.id));
      } catch (err) {
        libraryOk = false;
        this.logger.warn?.(`[cache] 媒体扫描失败：${err.message}`);
      }
    }
    if (!libraryOk) {
      // 媒体盘不可读时整轮跳过，避免把可用缓存全部当孤儿删掉
      const skipped = {
        removed: 0,
        freedBytes: 0,
        freedMB: 0,
        remainingBytes: rows.reduce((sum, row) => sum + row.size, 0),
        remainingMB: Math.round((rows.reduce((sum, row) => sum + row.size, 0) / MB) * 10) / 10,
        scanned: rows.length,
        skipped: 'media-unavailable',
        dryRun,
        reasons: {},
        tookMs: Date.now() - startedAt,
        at: new Date().toISOString(),
      };
      this.lastResult = skipped;
      this.lastSweepAt = skipped.at;
      this.logger.warn?.('[cache] 媒体目录不可读，跳过本轮清理');
      return skipped;
    }

    const protectedIds = this.#protectedIds();
    const ttlMs = Math.max(0, Number(this.cfg.cacheTtlHours) || 0) * 3600_000;
    const maxBytes = Math.max(0, Number(this.cfg.cacheMaxGB) || 0) * 1024 * MB;
    const now = Date.now();

    const victims = new Map();
    const kept = [];
    for (const row of rows) {
      if (protectedIds.has(row.id)) {
        kept.push(row);
        continue;
      }
      if (!mediaIds.has(row.id)) {
        victims.set(row.id, { ...row, reason: 'orphan' });
      } else if (ttlMs > 0 && now - row.lastActive > ttlMs) {
        victims.set(row.id, { ...row, reason: 'ttl' });
      } else {
        kept.push(row);
      }
    }

    let total = kept.reduce((sum, row) => sum + row.size, 0);
    if (maxBytes > 0 && total > maxBytes) {
      const byAge = kept.slice().sort((a, b) => a.lastActive - b.lastActive);
      for (const row of byAge) {
        if (total <= maxBytes) break;
        victims.set(row.id, { ...row, reason: 'quota' });
        total -= row.size;
      }
    }

    let freedBytes = 0;
    for (const victim of victims.values()) {
      if (!dryRun) {
        try {
          await fsp.rm(victim.dir, { recursive: true, force: true });
          this.lastAccess.delete(victim.id);
          freedBytes += victim.size;
        } catch (err) {
          this.logger.warn?.(`[cache] 删除 ${victim.id} 失败：${err.message}`);
        }
      } else {
        freedBytes += victim.size;
      }
    }

    const result = {
      removed: victims.size,
      freedBytes,
      freedMB: Math.round((freedBytes / MB) * 10) / 10,
      remainingBytes: Math.max(0, rows.reduce((sum, row) => sum + row.size, 0) - freedBytes),
      remainingMB: Math.round((Math.max(0, rows.reduce((sum, row) => sum + row.size, 0) - freedBytes) / MB) * 10) / 10,
      scanned: rows.length,
      dryRun,
      reasons: [...victims.values()].reduce((acc, victim) => {
        acc[victim.reason] = (acc[victim.reason] || 0) + 1;
        return acc;
      }, {}),
      tookMs: Date.now() - startedAt,
      at: new Date().toISOString(),
    };
    this.lastResult = result;
    this.lastSweepAt = result.at;
    if (this.lastStats) this.lastStats.at = 0;
    if (victims.size > 0) {
      this.logger.log?.(`[cache] 清理 ${result.removed} 个转码缓存，释放 ${result.freedMB} MB，剩余 ${result.remainingMB} MB`);
    }
    return result;
  }

  start() {
    const minutes = Math.max(0, Number(this.cfg.cacheSweepMinutes) || 0);
    if (this.timer || minutes <= 0) return;
    const run = () => {
      this.sweep().catch((err) => this.logger.warn?.(`[cache] 自动清理失败：${err.message}`));
    };
    // 启动后延迟一分钟再跑，避开媒体库首次扫描与转码预热
    this.initialTimer = setTimeout(run, Math.min(60_000, minutes * 60_000));
    this.initialTimer.unref?.();
    this.timer = setInterval(run, minutes * 60_000);
    this.timer.unref?.();
  }

  stop() {
    if (this.initialTimer) clearTimeout(this.initialTimer);
    if (this.timer) clearInterval(this.timer);
    this.initialTimer = null;
    this.timer = null;
  }
}
