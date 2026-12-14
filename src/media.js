import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';

const VIDEO_EXTS = new Set([
  '.mp4', '.m4v', '.mkv', '.webm', '.mov', '.avi', '.ts', '.m2ts', '.mpg', '.mpeg', '.flv', '.wmv',
]);

const MIME_BY_EXT = {
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.webm': 'video/webm',
  '.mkv': 'video/x-matroska',
  '.mov': 'video/quicktime',
  '.avi': 'video/x-msvideo',
  '.ts': 'video/mp2t',
  '.m2ts': 'video/mp2t',
  '.mpg': 'video/mpeg',
  '.mpeg': 'video/mpeg',
};

const AUDIO_OK = new Set(['aac', 'mp3', 'opus', 'vorbis', 'none', null, undefined]);
const VIDEO_OK = new Set(['h264', 'vp8', 'vp9', 'av1']);
const TEXT_SUB_CODECS = new Set(['subrip', 'srt', 'ass', 'ssa', 'webvtt', 'vtt', 'mov_text', 'text', 'microdvd', 'subviewer', 'sami', 'realtext']);

export function mediaIdFor(relPath) {
  return crypto.createHash('sha1').update(relPath).digest('hex').slice(0, 12);
}

export function prettyTitle(filename) {
  const base = path.basename(filename, path.extname(filename));
  return base
    .replace(/[._]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .slice(0, 120) || '未命名影片';
}

function runProbe(bin, file, timeoutMs = 20_000) {
  return new Promise((resolve) => {
    let stdout = '';
    let stderr = '';
    let child;
    try {
      child = spawn(bin, [
        '-v', 'error',
        '-print_format', 'json',
        '-show_format',
        '-show_streams',
        '-i', file,
      ], { stdio: ['ignore', 'pipe', 'pipe'] });
    } catch {
      resolve(null);
      return;
    }
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
    }, timeoutMs);
    child.stdout.on('data', (d) => { stdout += d; });
    child.stderr.on('data', (d) => { stderr += d; });
    child.on('error', () => { clearTimeout(timer); resolve(null); });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code !== 0 || !stdout.trim()) {
        resolve(null);
        return;
      }
      try {
        resolve(JSON.parse(stdout));
      } catch {
        resolve(null);
      }
    });
  });
}

export class MediaLibrary {
  constructor(cfg) {
    this.cfg = cfg;
    this.probeCache = this.#loadProbeCache();
    this.cache = { at: 0, items: [] };
    this.inFlight = null;
    this.warnedMissingFfprobe = false;
  }

  #loadProbeCache() {
    try {
      return JSON.parse(fs.readFileSync(this.cfg.probeCacheFile, 'utf8'));
    } catch {
      return {};
    }
  }

  #saveProbeCache() {
    try {
      fs.mkdirSync(path.dirname(this.cfg.probeCacheFile), { recursive: true });
      const tmp = `${this.cfg.probeCacheFile}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.probeCache));
      fs.renameSync(tmp, this.cfg.probeCacheFile);
    } catch (err) {
      console.warn(`[media] 写入探测缓存失败：${err.message}`);
    }
  }

  invalidate() {
    this.cache = { at: 0, items: [] };
    this.inFlight = null;
  }

  async list({ force = false } = {}) {
    if (!force && Date.now() - this.cache.at < 5_000) return this.cache.items;
    if (this.inFlight) return this.inFlight;
    this.inFlight = this.#scan()
      .then((items) => {
        this.cache = { at: Date.now(), items };
        return items;
      })
      .finally(() => { this.inFlight = null; });
    return this.inFlight;
  }

  async get(id) {
    const items = await this.list();
    return items.find((item) => item.id === id) || null;
  }

  async #scan() {
    const files = await this.#walk(this.cfg.mediaDir, 0);
    const items = [];
    let cursor = 0;
    const workers = Array.from({ length: Math.min(4, files.length || 1) }, async () => {
      while (cursor < files.length) {
        const file = files[cursor++];
        const item = await this.#describe(file);
        if (item) items.push(item);
      }
    });
    await Promise.all(workers);
    items.sort((a, b) => (b.mtimeMs || 0) - (a.mtimeMs || 0));
    return items;
  }

  async #walk(dir, depth) {
    if (depth > 3) return [];
    let entries;
    try {
      entries = await fsp.readdir(dir, { withFileTypes: true });
    } catch {
      return [];
    }
    const out = [];
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        out.push(...await this.#walk(full, depth + 1));
      } else if (entry.isFile() && VIDEO_EXTS.has(path.extname(entry.name).toLowerCase())) {
        out.push(full);
      }
    }
    return out;
  }

  async #describe(file) {
    const rel = path.relative(this.cfg.mediaDir, file);
    const id = mediaIdFor(rel);
    let stat;
    try {
      stat = await fsp.stat(file);
    } catch {
      return null;
    }
    const cacheKey = `${rel}|${stat.size}|${Math.round(stat.mtimeMs)}`;
    let probe = this.probeCache[cacheKey];
    // 旧缓存没有音轨/内嵌字幕信息，重新探测一次。
    if (probe && !Array.isArray(probe.audioTracks)) probe = null;

    if (!probe) {
      const raw = await runProbe(this.cfg.ffprobePath, file);
      if (!raw) {
        if (!this.warnedMissingFfprobe) {
          this.warnedMissingFfprobe = true;
          console.warn('[media] ffprobe 不可用，媒体信息将缺失（容器内已预装 ffmpeg）');
        }
        probe = { unknown: true };
      } else {
        const streams = raw.streams || [];
        const video = streams.find((s) => s.codec_type === 'video' && s.disposition?.attached_pic !== 1)
          || streams.find((s) => s.codec_type === 'video');
        const audioStreams = streams.filter((s) => s.codec_type === 'audio');
        const subtitleStreams = streams.filter((s) => s.codec_type === 'subtitle');
        const duration = Number(raw.format?.duration ?? video?.duration ?? 0) || 0;
        probe = {
          duration,
          width: video?.width || 0,
          height: video?.height || 0,
          videoCodec: video?.codec_name || null,
          audioCodec: audioStreams[0]?.codec_name || null,
          pixFmt: video?.pix_fmt || null,
          container: (raw.format?.format_name || '').split(',')[0] || null,
          bitRate: Number(raw.format?.bit_rate || 0) || 0,
          hasAudio: audioStreams.length > 0,
          audioTracks: audioStreams.map((stream, ordinal) => ({
            index: stream.index,
            ordinal,
            codec: stream.codec_name || '',
            language: stream.tags?.language || '',
            title: stream.tags?.title || '',
            channels: Number(stream.channels) || 0,
            channelLayout: stream.channel_layout || '',
            default: stream.disposition?.default === 1,
          })),
          subtitleTracks: subtitleStreams.map((stream, ordinal) => {
            const codec = stream.codec_name || '';
            return {
              index: stream.index,
              ordinal,
              codec,
              language: stream.tags?.language || '',
              title: stream.tags?.title || '',
              default: stream.disposition?.default === 1,
              forced: stream.disposition?.forced === 1,
              text: TEXT_SUB_CODECS.has(codec),
            };
          }),
        };
      }
      this.probeCache[cacheKey] = probe;
      this.#saveProbeCache();
    }

    const ext = path.extname(file).toLowerCase();
    return {
      id,
      title: prettyTitle(file),
      filename: path.basename(file),
      relPath: rel,
      size: stat.size,
      mtimeMs: stat.mtimeMs,
      ext,
      duration: probe.duration || 0,
      width: probe.width || 0,
      height: probe.height || 0,
      videoCodec: probe.videoCodec || null,
      audioCodec: probe.audioCodec || null,
      audioTracks: probe.audioTracks || [],
      subtitleTracks: probe.subtitleTracks || [],
      pixFmt: probe.pixFmt || null,
      container: probe.container || null,
      bitRate: probe.bitRate || 0,
      directPlay: this.#isDirectPlayable({ ext, videoCodec: probe.videoCodec, audioCodec: probe.audioCodec }),
      streamUrl: `/api/media/${id}/stream`,
    };
  }

  #isDirectPlayable({ ext, videoCodec, audioCodec }) {
    if (!videoCodec) return false;
    if (!VIDEO_OK.has(videoCodec)) return false;
    if (!AUDIO_OK.has(audioCodec)) return false;
    if (ext === '.mp4' || ext === '.m4v' || ext === '.mov') {
      return videoCodec === 'h264' && ['aac', 'mp3'].includes(audioCodec || 'none');
    }
    if (ext === '.webm') return ['vp8', 'vp9', 'av1'].includes(videoCodec);
    return false;
  }

  mimeFor(file) {
    return MIME_BY_EXT[path.extname(file).toLowerCase()] || 'application/octet-stream';
  }

  /** Range-aware progressive streaming used for zero-cost "原画直连" playback. */
  stream(req, res, file) {
    let stat;
    try {
      stat = fs.statSync(file);
    } catch {
      res.status(404).json({ error: '文件不存在' });
      return;
    }
    const mime = this.mimeFor(file);
    const range = req.headers.range;
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Content-Type', mime);
    res.setHeader('Cache-Control', 'private, max-age=0, must-revalidate');

    if (!range) {
      res.setHeader('Content-Length', stat.size);
      if (req.method === 'HEAD') { res.end(); return; }
      fs.createReadStream(file).pipe(res);
      return;
    }

    const match = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
    if (!match) {
      res.status(416).setHeader('Content-Range', `bytes */${stat.size}`);
      res.end();
      return;
    }
    let start = match[1] === '' ? null : Number(match[1]);
    let end = match[2] === '' ? null : Number(match[2]);
    if (start === null && end === null) {
      res.status(416).setHeader('Content-Range', `bytes */${stat.size}`);
      res.end();
      return;
    }
    if (start === null) { // suffix range: bytes=-N
      start = Math.max(0, stat.size - end);
      end = stat.size - 1;
    } else if (end === null || end >= stat.size) {
      end = stat.size - 1;
    }
    if (start > end || start >= stat.size) {
      res.status(416).setHeader('Content-Range', `bytes */${stat.size}`);
      res.end();
      return;
    }
    res.status(206);
    res.setHeader('Content-Range', `bytes ${start}-${end}/${stat.size}`);
    res.setHeader('Content-Length', end - start + 1);
    if (req.method === 'HEAD') { res.end(); return; }
    fs.createReadStream(file, { start, end }).pipe(res);
  }

  async saveUpload(stream, rawFilename, maxBytes) {
    const filename = path.basename(String(rawFilename || '').replace(/\\/g, '/')).replace(/[^\p{L}\p{N}._\- ()[\]]/gu, '_');
    const ext = path.extname(filename).toLowerCase();
    if (!VIDEO_EXTS.has(ext)) {
      const err = new Error('仅支持视频文件（mp4 / mkv / mov / webm 等）');
      err.status = 400;
      throw err;
    }
    await fsp.mkdir(this.cfg.uploadsDir, { recursive: true });
    let target = path.join(this.cfg.uploadsDir, filename);
    if (fs.existsSync(target)) {
      const stem = path.basename(filename, ext);
      target = path.join(this.cfg.uploadsDir, `${stem}-${Date.now()}${ext}`);
    }
    const part = `${target}.part`;
    const handle = await fsp.open(part, 'w');
    let received = 0;
    try {
      for await (const chunk of stream) {
        received += chunk.length;
        if (received > maxBytes) {
          const err = new Error(`文件超过上限 ${Math.round(maxBytes / 1024 / 1024)} MB`);
          err.status = 413;
          throw err;
        }
        await handle.write(chunk);
      }
      await handle.close();
      await fsp.rename(part, target);
    } catch (err) {
      await handle.close().catch(() => {});
      await fsp.rm(part, { force: true }).catch(() => {});
      throw err;
    }
    this.invalidate();
    const items = await this.list({ force: true });
    return items.find((item) => item.relPath === path.relative(this.cfg.mediaDir, target)) || null;
  }
}
