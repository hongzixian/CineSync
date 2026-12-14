import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';

const CANDIDATE_HEIGHTS = [480, 720, 1080, 1440, 2160];
const AUDIO_BITRATE = '128k';

function even(value) {
  const n = Math.max(2, Math.round(Number(value) || 2));
  return n % 2 === 0 ? n : n - 1;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

/**
 * Build the quality ladder for a source file. Heights above the source
 * resolution are never generated (no pointless upscaling), and the
 * configured ceiling keeps weak NAS CPUs from being asked for 4K.
 */
export function buildLadder(item, cfg) {
  const srcH = Number(item.height) || 1080;
  const srcW = Number(item.width) || Math.round(srcH * (16 / 9));
  const ceiling = Math.min(cfg.hlsMaxHeight || 2160, srcH);
  let heights = CANDIDATE_HEIGHTS.filter((h) => h <= ceiling);
  if (heights.length === 0) heights = [even(ceiling)];
  if (heights[heights.length - 1] < ceiling && ceiling >= 480) {
    const top = even(ceiling);
    if (!heights.includes(top)) heights.push(top);
  }
  return heights.map((height) => {
    const width = even((srcW * height) / srcH);
    const bitrateKbps = clamp(Math.round((width * height * 24 * 0.1) / 1000), 400, 20_000);
    return {
      height,
      width,
      bitrateKbps,
      bitrate: bitrateKbps * 1000,
      playlist: `${height}/index.m3u8`,
    };
  });
}

function stateFileName(dir) {
  return path.join(dir, 'state.json');
}

export class Transcoder {
  constructor({ cfg, media, io }) {
    this.cfg = cfg;
    this.media = media;
    this.io = io;
    this.states = new Map();
    this.queue = [];
    this.running = false;
    this.children = new Map();
    this.lastEmit = new Map();
    this.cancelled = new Set();
  }

  #dir(mediaId) {
    return path.join(this.cfg.transcodeDir, mediaId);
  }

  #statePath(mediaId) {
    return stateFileName(this.#dir(mediaId));
  }

  /** Load persisted state and reconcile it with what is actually on disk. */
  async getState(item) {
    if (this.states.has(item.id)) {
      const cached = this.states.get(item.id);
      if (cached.source.mtimeMs === Math.round(item.mtimeMs) && cached.source.size === item.size) {
        return cached;
      }
    }
    let state = null;
    try {
      state = JSON.parse(await fsp.readFile(this.#statePath(item.id), 'utf8'));
    } catch {
      state = null;
    }
    const ladder = buildLadder(item, this.cfg);
    if (!state || state.source?.mtimeMs !== Math.round(item.mtimeMs) || state.source?.size !== item.size) {
      state = {
        mediaId: item.id,
        source: {
          relPath: item.relPath,
          size: item.size,
          mtimeMs: Math.round(item.mtimeMs),
          duration: item.duration,
          width: item.width,
          height: item.height,
        },
        rungs: ladder.map((rung) => ({ ...rung, status: 'idle', progress: 0, error: null })),
        status: 'idle',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
    } else {
      // Keep the ladder in sync with configuration/source changes.
      for (const rung of ladder) {
        if (!state.rungs.some((r) => r.height === rung.height)) {
          state.rungs.push({ ...rung, status: 'idle', progress: 0, error: null });
        }
      }
      state.rungs = state.rungs.filter((r) => ladder.some((l) => l.height === r.height));
      state.rungs.sort((a, b) => a.height - b.height);
    }

    // Reconcile with disk: a "done" rung must have a finished playlist.
    let allDone = true;
    for (const rung of state.rungs) {
      const playlist = path.join(this.#dir(item.id), String(rung.height), 'index.m3u8');
      const exists = fs.existsSync(playlist);
      if (rung.status === 'done' && !exists) {
        rung.status = 'idle';
        rung.progress = 0;
      }
      if (rung.status === 'running') {
        rung.status = 'idle';
        rung.progress = 0;
      }
      if (rung.status !== 'done') allDone = false;
    }
    if (allDone && state.rungs.length > 0) state.status = 'done';
    else if (state.status === 'done') state.status = 'idle';
    state.updatedAt = new Date().toISOString();
    this.states.set(item.id, state);
    return state;
  }

  serialize(item, state) {
    const rungs = state.rungs.map((rung) => ({
      height: rung.height,
      width: rung.width,
      bitrate: rung.bitrate,
      status: rung.status,
      progress: rung.progress,
      error: rung.error,
      url: `/hls/${item.id}/${rung.height}/index.m3u8`,
    }));
    const ready = rungs.filter((r) => r.status === 'done');
    return {
      mediaId: item.id,
      status: state.status,
      duration: state.source.duration,
      rungs,
      readyHeights: ready.map((r) => r.height),
      bestReady: ready.length ? ready[ready.length - 1].height : null,
      progress: rungs.length
        ? rungs.reduce((sum, r) => sum + (r.status === 'done' ? 1 : r.progress), 0) / rungs.length
        : 0,
      error: rungs.find((r) => r.error)?.error || null,
    };
  }

  async ensure(item, { force = false } = {}) {
    this.cancelled.delete(item.id);
    const state = await this.getState(item);
    if (!this.cfg.transcodeEnabled) {
      state.status = 'disabled';
      return this.serialize(item, state);
    }
    if (state.rungs.length === 0) {
      return this.serialize(item, state);
    }
    const pending = state.rungs.some((r) => r.status !== 'done');
    if (!pending) {
      state.status = 'done';
      return this.serialize(item, state);
    }
    if (force) {
      for (const rung of state.rungs) {
        rung.status = 'idle';
        rung.progress = 0;
        rung.error = null;
      }
      await fsp.rm(this.#dir(item.id), { recursive: true, force: true });
    }
    if (state.status !== 'running') {
      state.status = 'queued';
      this.#enqueue(item);
    }
    return this.serialize(item, state);
  }

  #enqueue(item) {
    if (this.queue.some((entry) => entry.item.id === item.id)) return;
    if (this.children.has(item.id)) return;
    this.queue.push({ item });
    this.#pump();
  }

  async #pump() {
    if (this.running) return;
    const job = this.queue.shift();
    if (!job) return;
    this.running = true;
    try {
      await this.#runJob(job.item);
    } catch (err) {
      console.error('[transcode] 任务异常', err);
    } finally {
      this.running = false;
      if (this.queue.length) this.#pump();
    }
  }

  async #runJob(item) {
    if (this.cancelled.has(item.id)) return;
    const state = await this.getState(item);
    if (state.status === 'done') return;
    const dir = this.#dir(item.id);
    await fsp.mkdir(dir, { recursive: true });
    state.status = 'running';
    await this.#persist(state);

    for (const rung of state.rungs) {
      if (this.cancelled.has(item.id)) break;
      if (rung.status === 'done') continue;
      rung.status = 'running';
      rung.progress = 0;
      rung.error = null;
      await this.#persist(state);
      this.#emit(item.id, state, true);
      try {
        await this.#runRung(item, state, rung);
        rung.status = 'done';
        rung.progress = 1;
      } catch (err) {
        rung.status = 'error';
        rung.error = err.message || String(err);
        console.error(`[transcode] ${item.relPath} ${rung.height}p 失败：${rung.error}`);
      }
      await this.#persist(state);
      this.#emit(item.id, state, true);
    }

    if (this.cancelled.has(item.id)) {
      state.status = 'cancelled';
      await this.#persist(state);
      return;
    }
    const failed = state.rungs.filter((r) => r.status === 'error');
    state.status = failed.length ? (failed.length === state.rungs.length ? 'error' : 'partial') : 'done';
    if (state.status === 'done' && state.rungs.length && state.rungs.every((r) => r.status === 'done')) {
      state.completedAt = new Date().toISOString();
    }
    await this.#persist(state);
    this.#emit(item.id, state, true);
  }

  #runRung(item, state, rung) {
    return new Promise((resolve, reject) => {
      const outDir = path.join(this.#dir(item.id), String(rung.height));
      const source = path.join(this.cfg.mediaDir, item.relPath);
      fs.mkdirSync(outDir, { recursive: true });
      const vaapi = this.cfg.hwaccel === 'vaapi' && this.cfg.h264Encoder === 'h264_vaapi';
      const args = [
        '-hide_banner', '-nostdin', '-y',
        '-progress', 'pipe:1', '-nostats',
        ...(vaapi
          ? ['-hwaccel', 'vaapi', '-hwaccel_device', this.cfg.vaapiDevice, '-hwaccel_output_format', 'vaapi']
          : []),
        '-i', source,
        '-map', '0:v:0', '-map', '0:a:0?',
        ...(vaapi ? ['-vf', `scale_vaapi=w=-2:h=${rung.height}`] : ['-vf', `scale=-2:${rung.height}:flags=lanczos`]),
        '-c:v', vaapi ? 'h264_vaapi' : this.cfg.h264Encoder,
        ...(vaapi
          ? ['-qp', String(this.cfg.transcodeCrf), '-g', String(Math.max(2, Math.round(this.cfg.hlsSegmentSeconds * 30)))]
          : [
            ...(this.cfg.h264Encoder === 'libx264'
              ? ['-preset', this.cfg.transcodePreset, '-profile:v', 'high']
              : []),
            '-crf', String(this.cfg.transcodeCrf),
            '-maxrate', `${rung.bitrateKbps}k`,
            '-bufsize', `${rung.bitrateKbps * 2}k`,
            '-force_key_frames', `expr:gte(t,n_forced*${this.cfg.hlsSegmentSeconds})`,
            '-pix_fmt', 'yuv420p',
          ]),
        '-sn', '-dn',
        '-c:a', 'aac',
        '-b:a', AUDIO_BITRATE,
        '-ac', '2',
        '-ar', '48000',
        '-max_muxing_queue_size', '4096',
        '-f', 'hls',
        '-hls_time', String(this.cfg.hlsSegmentSeconds),
        '-hls_playlist_type', 'vod',
        '-hls_flags', 'independent_segments',
        '-hls_segment_filename', path.join(outDir, 'seg_%05d.ts'),
        path.join(outDir, 'index.m3u8'),
      ];
      if (this.cfg.transcodeThreads > 0) args.splice(1, 0, '-threads', String(this.cfg.transcodeThreads));

      let child;
      try {
        child = spawn(this.cfg.ffmpegPath, args, { stdio: ['ignore', 'pipe', 'pipe'] });
      } catch (err) {
        reject(new Error(`无法启动 ffmpeg：${err.message}`));
        return;
      }
      this.children.set(item.id, child);
      let stderrTail = '';
      let buf = '';
      const duration = Number(state.source.duration) || 0;
      let lastProgressEmit = 0;
      let lastPersist = 0;

      child.stdout.on('data', (chunk) => {
        buf += chunk.toString();
        let idx;
        while ((idx = buf.indexOf('\n')) !== -1) {
          const line = buf.slice(0, idx).trim();
          buf = buf.slice(idx + 1);
          const eq = line.indexOf('=');
          if (eq === -1) continue;
          const key = line.slice(0, eq);
          const value = line.slice(eq + 1);
          if (key === 'out_time_us' || key === 'out_time_ms') {
            const seconds = Number(value) / 1_000_000;
            if (duration > 0 && Number.isFinite(seconds)) {
              rung.progress = clamp(seconds / duration, 0, 0.999);
              const now = Date.now();
              if (now - lastProgressEmit > 800) {
                lastProgressEmit = now;
                this.#emit(item.id, state, false);
              }
              if (now - lastPersist > 5000) {
                lastPersist = now;
                this.#persist(state).catch(() => {});
              }
            }
          }
        }
      });
      child.stderr.on('data', (chunk) => {
        stderrTail = (stderrTail + chunk.toString()).slice(-4000);
      });
      child.on('error', (err) => {
        this.children.delete(item.id);
        reject(new Error(`ffmpeg 启动失败：${err.message}（请确认镜像内已安装 ffmpeg）`));
      });
      child.on('close', (code, signal) => {
        this.children.delete(item.id);
        if (code === 0) {
          resolve();
          return;
        }
        const hint = stderrTail.split('\n').filter(Boolean).slice(-3).join(' | ');
        reject(new Error(`ffmpeg 退出码 ${code}${signal ? ` (${signal})` : ''}：${hint || '未知错误'}`));
      });
    });
  }

  async #persist(state) {
    const dir = this.#dir(state.mediaId);
    try {
      await fsp.mkdir(dir, { recursive: true });
      state.updatedAt = new Date().toISOString();
      const tmp = this.#statePath(state.mediaId) + '.tmp';
      await fsp.writeFile(tmp, JSON.stringify(state, null, 2));
      await fsp.rename(tmp, this.#statePath(state.mediaId));
    } catch (err) {
      console.warn(`[transcode] 写入状态失败：${err.message}`);
    }
  }

  #emit(mediaId, state, force) {
    if (!this.io) return;
    const now = Date.now();
    if (!force && now - (this.lastEmit.get(mediaId) || 0) < 800) return;
    this.lastEmit.set(mediaId, now);
    const item = { id: mediaId };
    this.io.to(`media:${mediaId}`).emit('hls:progress', {
      mediaId,
      status: state.status,
      rungs: state.rungs.map((r) => ({
        height: r.height,
        status: r.status,
        progress: r.progress,
        error: r.error,
        url: `/hls/${mediaId}/${r.height}/index.m3u8`,
      })),
      error: state.rungs.find((r) => r.status === 'error')?.error || null,
      updatedAt: state.updatedAt,
    });
  }

  /** 正在转码或排队中的影片 ID，供缓存清理避开。 */
  activeIds() {
    const ids = new Set([...this.children.keys(), ...this.queue.map((job) => job.item.id)]);
    for (const [mediaId, state] of this.states) {
      if (state.status === 'running') ids.add(mediaId);
    }
    return ids;
  }

  async cancel(mediaId) {
    this.cancelled.add(mediaId);
    const child = this.children.get(mediaId);
    if (child) {
      child.kill('SIGKILL');
      this.children.delete(mediaId);
    }
    const state = this.states.get(mediaId);
    if (state) {
      state.status = 'cancelled';
      for (const rung of state.rungs) {
        if (rung.status === 'running') rung.status = 'idle';
      }
      await this.#persist(state);
      this.#emit(mediaId, state, true);
    }
  }

  async remove(mediaId) {
    await this.cancel(mediaId);
    this.states.delete(mediaId);
    this.queue = this.queue.filter((job) => job.item.id !== mediaId);
    await fsp.rm(this.#dir(mediaId), { recursive: true, force: true });
  }

  async shutdown() {
    for (const child of this.children.values()) child.kill('SIGTERM');
    this.children.clear();
  }
}
