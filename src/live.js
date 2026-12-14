import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';

import { buildLadder } from './transcode.js';

function sleep(ms) {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    timer.unref?.();
  });
}

function clampPosition(value, duration) {
  const max = Math.max(0, (Number(duration) || 0) - 1);
  const pos = Number(value);
  if (!Number.isFinite(pos)) return 0;
  return Math.round(Math.min(Math.max(0, pos), max) * 1000) / 1000;
}

/**
 * 实时（边转边看）HLS：每个观众从当前进度单独起一路 ffmpeg，
 * 只生成当前选中的一档画质。播放列表使用 EVENT，首片生成即可播放；
 * 拖动 / 切画质时由客户端重新请求，从新位置起流。
 *
 * 这样不需要等待整片转码，但每个活跃观众会占用一个 ffmpeg 进程。
 */
export class LiveTranscoder {
  constructor({ cfg, media, logger = console }) {
    this.cfg = cfg;
    this.media = media;
    this.logger = logger;
    this.sessions = new Map();
    this.byKey = new Map();
    this.webmStreams = new Map();
    this.timer = null;
  }

  heights(item) {
    const ladder = buildLadder(item, this.cfg);
    const list = ladder.map((r) => r.height);
    return [...new Set(list)].sort((a, b) => a - b);
  }

  canCopy(item) {
    if (item.videoCodec !== 'h264') return false;
    return ['yuv420p', 'yuvj420p', null, undefined].includes(item.pixFmt);
  }

  chooseAudioTrack(item, requested) {
    const tracks = Array.isArray(item.audioTracks) ? item.audioTracks : [];
    const wanted = Number(requested);
    if (requested !== null && requested !== undefined && requested !== '' && Number.isFinite(wanted)) {
      const exact = tracks.find((track) => track.index === wanted);
      if (exact) return exact;
    }
    return tracks.find((track) => track.default) || tracks[0] || null;
  }

  #audioMap(session) {
    return session.audioIndex === null || session.audioIndex === undefined
      ? '0:a:0?'
      : `0:${session.audioIndex}`;
  }

  info(item) {
    const heights = this.heights(item);
    const preferred = heights.includes(720) ? 720 : heights[heights.length - 1] || 480;
    return {
      heights,
      defaultHeight: preferred,
      copy: this.canCopy(item),
      sourceHeight: item.height || null,
    };
  }

  chooseHeight(item, requested) {
    const heights = this.heights(item);
    const wanted = Number(requested);
    if (heights.includes(wanted)) return wanted;
    return this.info(item).defaultHeight;
  }

  get(sessionId) {
    return this.sessions.get(sessionId) || null;
  }

  touch(sessionId) {
    const session = this.sessions.get(sessionId);
    if (session) session.lastAccess = Date.now();
  }

  async startSession({ user, item, height, position, copy = false, audioIndex = null }) {
    const audioTrack = this.chooseAudioTrack(item, audioIndex);
    const key = `${user.id}:${item.id}`;
    const previous = this.byKey.get(key);
    if (previous) await this.stop(previous);
    if (this.sessions.size >= Math.max(1, Number(this.cfg.liveMaxSessions) || 4)) {
      const oldest = [...this.sessions.values()].sort((a, b) => a.lastAccess - b.lastAccess)[0];
      if (oldest) await this.stop(oldest.id);
    }

    const shouldCopy = Boolean(copy) && this.canCopy(item);
    const chosen = shouldCopy
      ? (item.height || this.chooseHeight(item, height))
      : this.chooseHeight(item, height);
    const base = clampPosition(position, item.duration);
    const id = crypto.randomBytes(9).toString('base64url');
    const dir = path.join(this.cfg.liveDir, id);
    await fsp.mkdir(dir, { recursive: true });
    const session = {
      id,
      key,
      userId: user.id,
      mediaId: item.id,
      height: chosen,
      copy: shouldCopy,
      audioIndex: audioTrack ? audioTrack.index : null,
      audioCodec: audioTrack?.codec || item.audioCodec || null,
      audioTrack,
      base,
      dir,
      playlist: path.join(dir, 'index.m3u8'),
      status: 'starting',
      error: null,
      createdAt: Date.now(),
      lastAccess: Date.now(),
      child: null,
      stopped: false,
      stderr: '',
    };
    this.sessions.set(id, session);
    this.byKey.set(key, id);

    try {
      if (shouldCopy) this.#spawnCopy(session, item);
      else this.#spawn(session, item);
      await this.#waitForPlaylist(session);
    } catch (err) {
      session.status = 'error';
      session.error = err.message;
      await this.stop(id, { keepError: true });
      throw err;
    }

    return {
      sessionId: id,
      url: `/live/${id}/index.m3u8`,
      base: session.base,
      height: session.height,
      copy: shouldCopy,
      audioIndex: session.audioIndex,
      audioCodec: session.audioCodec,
      live: this.info(item),
    };
  }

  #spawn(session, item) {
    const source = path.join(this.cfg.mediaDir, item.relPath);
    const rung = buildLadder(item, this.cfg).find((r) => r.height === session.height)
      || { bitrateKbps: 2500 };
    const out = path.join(session.dir, 'seg_%05d.ts');
    const segment = Math.max(1, Number(this.cfg.liveSegmentSeconds) || 2);
    const vaapi = this.cfg.hwaccel === 'vaapi' && this.cfg.h264Encoder === 'h264_vaapi';
    const hwaccelArgs = vaapi
      ? ['-hwaccel', 'vaapi', '-hwaccel_device', this.cfg.vaapiDevice, '-hwaccel_output_format', 'vaapi']
      : [];
    const args = [
      '-hide_banner', '-nostdin', '-y',
      ...hwaccelArgs,
      '-ss', String(session.base),
      '-i', source,
      '-map', '0:v:0', '-map', this.#audioMap(session),
      ...(vaapi ? ['-vf', `scale_vaapi=w=-2:h=${session.height}`] : ['-vf', `scale=-2:${session.height}:flags=lanczos`]),
      '-c:v', vaapi ? 'h264_vaapi' : this.cfg.h264Encoder,
      ...(vaapi
        ? ['-qp', String(this.cfg.transcodeCrf), '-g', String(Math.max(2, Math.round(segment * 30)))]
        : [
          ...(this.cfg.h264Encoder === 'libx264'
            ? ['-preset', this.cfg.transcodePreset || 'veryfast', '-tune', 'zerolatency', '-profile:v', 'high']
            : []),
          '-crf', String(this.cfg.transcodeCrf),
          '-maxrate', `${rung.bitrateKbps}k`,
          '-bufsize', `${rung.bitrateKbps * 2}k`,
          '-g', String(Math.max(2, Math.round(segment * 30))),
          '-sc_threshold', '0',
          '-force_key_frames', `expr:gte(t,n_forced*${segment})`,
          '-pix_fmt', 'yuv420p',
        ]),
      '-sn', '-dn',
      '-c:a', 'aac',
      '-b:a', '128k',
      '-ac', '2',
      '-ar', '48000',
      '-max_muxing_queue_size', '4096',
      '-f', 'hls',
      '-hls_time', String(segment),
      '-hls_list_size', '0',
      '-hls_playlist_type', 'event',
      '-hls_flags', 'independent_segments+temp_file',
      '-hls_segment_filename', out,
      session.playlist,
    ];
    if (this.cfg.transcodeThreads > 0) args.splice(1, 0, '-threads', String(this.cfg.transcodeThreads));

    let child;
    try {
      child = spawn(this.cfg.ffmpegPath, args, { stdio: ['ignore', 'ignore', 'pipe'] });
    } catch (err) {
      throw new Error(`无法启动 ffmpeg：${err.message}`);
    }
    session.child = child;
    child.stderr.on('data', (chunk) => {
      session.stderr = (session.stderr + chunk.toString()).slice(-4000);
    });
    child.on('error', (err) => {
      session.status = 'error';
      session.error = `ffmpeg 启动失败：${err.message}`;
    });
    child.on('close', (code, signal) => {
      session.child = null;
      if (session.stopped) return;
      if (code === 0) {
        session.status = 'done';
        return;
      }
      session.status = 'error';
      const tail = session.stderr.split('\n').filter(Boolean).slice(-3).join(' | ');
      session.error = `ffmpeg 退出码 ${code}${signal ? ` (${signal})` : ''}：${tail || '未知错误'}`;
      this.logger.warn?.(`[live] ${item.relPath} ${session.height}p 失败：${session.error}`);
    });
  }

  #spawnCopy(session, item) {
    const source = path.join(this.cfg.mediaDir, item.relPath);
    const out = path.join(session.dir, 'seg_%05d.ts');
    const segment = Math.max(1, Number(this.cfg.liveSegmentSeconds) || 2);
    const audioCopy = !session.audioCodec || ['aac', 'mp3'].includes(session.audioCodec);
    const args = [
      '-hide_banner', '-nostdin', '-y',
      '-ss', String(session.base),
      '-i', source,
      '-map', '0:v:0', '-map', this.#audioMap(session),
      '-c:v', 'copy',
      ...(audioCopy ? ['-c:a', 'copy'] : ['-c:a', 'aac', '-b:a', '128k', '-ac', '2', '-ar', '48000']),
      '-sn', '-dn',
      '-max_muxing_queue_size', '4096',
      '-f', 'hls',
      '-hls_time', String(segment),
      '-hls_list_size', '0',
      '-hls_playlist_type', 'event',
      '-hls_flags', 'independent_segments+temp_file',
      '-hls_segment_filename', out,
      session.playlist,
    ];
    let child;
    try {
      child = spawn(this.cfg.ffmpegPath, args, { stdio: ['ignore', 'ignore', 'pipe'] });
    } catch (err) {
      throw new Error(`无法启动 ffmpeg：${err.message}`);
    }
    session.child = child;
    child.stderr.on('data', (chunk) => {
      session.stderr = (session.stderr + chunk.toString()).slice(-4000);
    });
    child.on('error', (err) => {
      session.status = 'error';
      session.error = `ffmpeg 启动失败：${err.message}`;
    });
    child.on('close', (code, signal) => {
      session.child = null;
      if (session.stopped) return;
      if (code === 0) {
        session.status = 'done';
        return;
      }
      session.status = 'error';
      const tail = session.stderr.split('\n').filter(Boolean).slice(-3).join(' | ');
      session.error = `ffmpeg 退出码 ${code}${signal ? ` (${signal})` : ''}：${tail || '未知错误'}`;
      this.logger.warn?.(`[live:copy] ${item.relPath} 失败：${session.error}`);
    });
  }

  async #waitForPlaylist(session) {
    const deadline = Date.now() + Math.max(10_000, Number(this.cfg.liveStartTimeoutSeconds || 30) * 1000);
    while (Date.now() < deadline) {
      if (fs.existsSync(session.playlist)) {
        session.status = 'running';
        return;
      }
      if (session.status === 'error') throw new Error(session.error || '实时转码启动失败');
      await sleep(150);
    }
    throw new Error('实时转码启动超时，请检查服务器 CPU 或源文件');
  }

  async stop(sessionId, { keepError = false } = {}) {
    const session = this.sessions.get(sessionId);
    if (!session) return;
    session.stopped = true;
    this.sessions.delete(sessionId);
    if (this.byKey.get(session.key) === sessionId) this.byKey.delete(session.key);

    const child = session.child;
    if (child && child.exitCode === null) {
      await new Promise((resolve) => {
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          resolve();
        };
        child.once('close', finish);
        child.kill('SIGTERM');
        const timer = setTimeout(() => {
          if (!done) child.kill('SIGKILL');
          finish();
        }, 1200);
        timer.unref?.();
      });
    }
    await fsp.rm(session.dir, { recursive: true, force: true }).catch(() => {});
    if (!keepError) session.error = null;
  }


  /**
   * WebM 是长连接 + 每请求一个 ffmpeg。必须先占坑再 spawn，
   * 否则一个账号可以并发开无限条 libvpx 把 NAS CPU 打满。
   */
  reserveWebm(user) {
    const limit = Math.max(1, Number(this.cfg.liveMaxSessions) || 4);
    if (this.webmStreams.size >= limit) return null;
    const userId = String(user?.id || 'anonymous');
    for (const row of this.webmStreams.values()) {
      if (row.userId === userId) return null;
    }
    const token = crypto.randomBytes(8).toString('base64url');
    this.webmStreams.set(token, { userId, startedAt: Date.now() });
    return () => { this.webmStreams.delete(token); };
  }

  /**
   * Firefox（无 H.264 解码器）兼容通道：VP8 + Opus 的 WebM 流。
   * 直接管道输出，浏览器用原生 <video> 播放；拖动 / 切画质时重新请求。
   */
  streamWebm({ item, height, position, req, res, audioIndex = null }) {
    const chosen = this.chooseHeight(item, height);
    const audioTrack = this.chooseAudioTrack(item, audioIndex);
    const base = clampPosition(position, item.duration);
    const source = path.join(this.cfg.mediaDir, item.relPath);
    const rung = buildLadder(item, this.cfg).find((r) => r.height === chosen)
      || { bitrateKbps: 1500 };
    const args = [
      '-hide_banner', '-nostdin', '-loglevel', 'error',
      '-ss', String(base),
      '-i', source,
      '-map', '0:v:0', '-map', audioTrack ? `0:${audioTrack.index}` : '0:a:0?',
      '-vf', `scale=-2:${chosen}:flags=bicubic`,
      '-c:v', 'libvpx',
      '-deadline', 'realtime',
      '-cpu-used', '5',
      '-b:v', `${rung.bitrateKbps}k`,
      '-maxrate', `${rung.bitrateKbps}k`,
      '-bufsize', `${rung.bitrateKbps * 2}k`,
      '-g', '48',
      '-pix_fmt', 'yuv420p',
      '-sn', '-dn',
      '-c:a', 'libopus',
      '-b:a', '96k',
      '-ac', '2',
      '-ar', '48000',
      '-f', 'webm',
      '-live', '1',
      '-cluster_time_limit', '1000',
      '-cluster_size_limit', '2000000',
      '-',
    ];
    if (this.cfg.transcodeThreads > 0) args.splice(1, 0, '-threads', String(this.cfg.transcodeThreads));

    const child = spawn(this.cfg.ffmpegPath, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let stderr = '';
    let finished = false;
    const kill = () => {
      if (finished) return;
      finished = true;
      if (child.exitCode === null) child.kill('SIGKILL');
    };
    // 注意：GET 的 req 'close' 在请求体读完时就会触发，不能用来判断客户端断开
    res.on('close', kill);
    child.stderr.on('data', (chunk) => {
      stderr = (stderr + chunk.toString()).slice(-2000);
    });
    child.on('error', (err) => {
      this.logger.warn?.(`[live:webm] 启动失败：${err.message}`);
      if (!res.writableEnded) res.end();
    });
    child.on('close', (code, signal) => {
      finished = true;
      if (code !== 0 && code !== null && !res.writableEnded) {
        const tail = stderr.split('\n').filter(Boolean).slice(-2).join(' | ');
        this.logger.warn?.(`[live:webm] ffmpeg 退出码 ${code}${signal ? ` (${signal})` : ''}：${tail}`);
      }
      if (!res.writableEnded) res.end();
    });

    res.flushHeaders?.();
    child.stdout.pipe(res);
    return { height: chosen, position: base, audioIndex: audioTrack ? audioTrack.index : null };
  }

  async stopForUser(userId, mediaId) {
    for (const session of [...this.sessions.values()]) {
      if (session.userId === userId && (!mediaId || session.mediaId === mediaId)) {
        await this.stop(session.id);
      }
    }
  }

  async cleanupOrphans() {
    let entries;
    try {
      entries = await fsp.readdir(this.cfg.liveDir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (!entry.isDirectory() || this.sessions.has(entry.name)) continue;
      await fsp.rm(path.join(this.cfg.liveDir, entry.name), { recursive: true, force: true }).catch(() => {});
    }
  }

  startTimer() {
    if (this.timer) return;
    this.cleanupOrphans().catch(() => {});
    this.timer = setInterval(() => {
      const now = Date.now();
      const idleMs = Math.max(1, Number(this.cfg.liveIdleMinutes) || 10) * 60_000;
      for (const session of [...this.sessions.values()]) {
        if (session.status === 'starting') continue;
        if (now - session.lastAccess > idleMs) {
          this.logger.log?.(`[live] 回收空闲会话 ${session.id}（${session.height}p）`);
          this.stop(session.id).catch(() => {});
        }
      }
    }, 60_000);
    this.timer.unref?.();
  }

  stopTimer() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  async shutdown() {
    this.stopTimer();
    await Promise.all([...this.sessions.keys()].map((id) => this.stop(id)));
  }
}
