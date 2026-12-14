import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';

const MAX_BYTES = 5 * 1024 * 1024;
const MAX_SUBTITLES_PER_MEDIA = 100;
const SUBTITLE_EXTS = new Set(['.srt', '.ass', '.ssa', '.vtt']);
const LANG_LABELS = {
  zh: '中文',
  zt: '繁體中文',
  'zh-Hant': '繁體中文',
  en: 'English',
  ja: '日本語',
  ko: '한국어',
};

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

export function decodeSubtitle(buffer) {
  const buf = Buffer.from(buffer || []);
  if (!buf.length) throw httpError(400, '字幕文件为空');
  if (buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
    return new TextDecoder('utf-8').decode(buf.subarray(3));
  }
  if (buf[0] === 0xff && buf[1] === 0xfe) {
    return new TextDecoder('utf-16le').decode(buf.subarray(2));
  }
  if (buf[0] === 0xfe && buf[1] === 0xff) {
    const swapped = Buffer.from(buf.subarray(2));
    swapped.swap16();
    return new TextDecoder('utf-16le').decode(swapped);
  }
  for (const enc of ['utf-8', 'gb18030', 'big5']) {
    try {
      return new TextDecoder(enc, { fatal: true }).decode(buf);
    } catch {
      /* try next encoding */
    }
  }
  return new TextDecoder('utf-8').decode(buf);
}

function normalizeText(text) {
  return String(text || '')
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .replace(/\u0000/g, '');
}

function cleanCueText(text) {
  return String(text || '')
    .replace(/\{[^}]*\}/g, '')
    .replace(/\\[Nn]/g, '\n')
    .replace(/\\h/g, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function parseClock(value, ass = false) {
  const raw = String(value || '').trim().replace(',', '.');
  const match = /^(?:(\d+):)?(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?$/.exec(raw);
  if (!match) return null;
  const hours = Number(match[1] || 0);
  const minutes = Number(match[2]);
  const seconds = Number(match[3]);
  const fraction = Number((match[4] || '0').padEnd(3, '0'));
  if (ass) {
    // ASS time is H:MM:SS.cc; treat the fraction as a decimal fraction.
    return hours * 3600 + minutes * 60 + seconds + Number(`0.${match[4] || '0'}`);
  }
  return hours * 3600 + minutes * 60 + seconds + fraction / 1000;
}

function formatClock(totalSeconds) {
  const totalMs = Math.round(Math.max(0, Number(totalSeconds) || 0) * 1000);
  const hours = Math.floor(totalMs / 3600_000);
  const minutes = Math.floor((totalMs % 3600_000) / 60_000);
  const seconds = Math.floor((totalMs % 60_000) / 1000);
  const millis = totalMs % 1000;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

function parseSrt(text) {
  const cues = [];
  const blocks = normalizeText(text).split(/\n{2,}/);
  for (const block of blocks) {
    const lines = block.split('\n').map((line) => line.trimEnd());
    const arrow = lines.findIndex((line) => line.includes('-->'));
    if (arrow === -1) continue;
    const [from, to] = lines[arrow].split('-->');
    const start = parseClock(from);
    const end = parseClock(String(to || '').trim().split(/\s+/)[0]);
    if (start === null || end === null || end <= start) continue;
    const body = cleanCueText(lines.slice(arrow + 1).join('\n'));
    if (!body) continue;
    cues.push({ start, end, text: body });
  }
  return cues;
}

function splitFields(line, count) {
  const values = [];
  let rest = line;
  for (let i = 0; i < count - 1; i += 1) {
    const index = rest.indexOf(',');
    if (index === -1) break;
    values.push(rest.slice(0, index));
    rest = rest.slice(index + 1);
  }
  values.push(rest);
  return values;
}

function parseAss(text) {
  const cues = [];
  let inEvents = false;
  let format = null;
  for (const rawLine of normalizeText(text).split('\n')) {
    const line = rawLine.trim();
    if (!line) continue;
    if (line.startsWith('[')) {
      inEvents = /^\[events\]$/i.test(line);
      continue;
    }
    if (!inEvents) continue;
    if (/^format\s*:/i.test(line)) {
      format = line.slice(line.indexOf(':') + 1).split(',').map((part) => part.trim());
      continue;
    }
    if (!/^dialogue\s*:/i.test(line)) continue;
    const fields = format && format.length >= 10
      ? format
      : ['Layer', 'Start', 'End', 'Style', 'Name', 'MarginL', 'MarginR', 'MarginV', 'Effect', 'Text'];
    const values = splitFields(line.slice(line.indexOf(':') + 1).trim(), fields.length);
    const get = (name) => values[fields.findIndex((f) => f.toLowerCase() === name.toLowerCase())];
    const start = parseClock(get('Start'), true);
    const end = parseClock(get('End'), true);
    if (start === null || end === null || end <= start) continue;
    const body = cleanCueText(get('Text') || values[values.length - 1] || '');
    if (!body) continue;
    cues.push({ start, end, text: body });
  }
  return cues;
}

function formatVtt(cues) {
  const unique = [];
  const seen = new Set();
  for (const cue of cues.sort((a, b) => a.start - b.start || a.end - b.end)) {
    const key = `${cue.start}|${cue.end}|${cue.text}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(cue);
  }
  if (!unique.length) throw httpError(400, '没有解析到字幕内容');
  return `WEBVTT\n\n${unique.map((cue) => `${formatClock(cue.start)} --> ${formatClock(cue.end)}\n${cue.text}`).join('\n\n')}\n`;
}

export function toWebVtt(text, ext) {
  const normalized = normalizeText(text);
  if (ext === '.vtt') {
    if (!/^WEBVTT\b/i.test(normalized.trim())) {
      return `WEBVTT\n\n${normalized.trim()}\n`;
    }
    return `${normalized.trim()}\n`;
  }
  if (ext === '.ass' || ext === '.ssa') return formatVtt(parseAss(normalized));
  return formatVtt(parseSrt(normalized));
}

export function inferLang(filename) {
  const name = String(filename || '').toLowerCase();
  if (/(\.|_)(zh[-_.]?hant|cht|tc|繁|繁体)/.test(name)) return 'zh-Hant';
  if (/(\.|_)(zh|chs|sc|cn|简|中文|chi)/.test(name)) return 'zh';
  if (/(\.|_)(en|eng|english)/.test(name)) return 'en';
  if (/(\.|_)(ja|jp|jpn|日)/.test(name)) return 'ja';
  if (/(\.|_)(ko|kor|韩)/.test(name)) return 'ko';
  return '';
}

function sidecarNameMatches(name, prefix) {
  const lower = String(name || '').toLowerCase();
  const stem = String(prefix || '').toLowerCase();
  if (!stem) return true;
  return lower.startsWith(`${stem}.`);
}

function runFfmpegText(bin, source, streamIndex, timeoutMs = 30_000) {
  return new Promise((resolve, reject) => {
    let child;
    try {
      child = spawn(bin, [
        '-hide_banner', '-nostdin', '-loglevel', 'error',
        '-i', source,
        '-map', `0:${streamIndex}`,
        '-c:s', 'webvtt',
        '-f', 'webvtt',
        '-',
      ], { stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (err) {
      reject(httpError(500, `无法启动 ffmpeg：${err.message}`));
      return;
    }
    const chunks = [];
    let size = 0;
    let stderr = '';
    let settled = false;
    const finish = (fn, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      fn(value);
    };
    const timer = setTimeout(() => {
      if (child.exitCode === null) child.kill('SIGKILL');
      finish(reject, httpError(504, '内嵌字幕提取超时'));
    }, timeoutMs);
    timer.unref?.();
    child.stdout.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BYTES) {
        if (child.exitCode === null) child.kill('SIGKILL');
        finish(reject, httpError(413, '内嵌字幕超过 5 MB，无法导入'));
        return;
      }
      chunks.push(chunk);
    });
    child.stderr.on('data', (chunk) => {
      stderr = (stderr + chunk.toString()).slice(-2000);
    });
    child.on('error', (err) => finish(reject, httpError(500, `ffmpeg 启动失败：${err.message}`)));
    child.on('close', (code) => {
      if (code !== 0) {
        const tail = stderr.split('\n').filter(Boolean).slice(-2).join(' | ');
        finish(reject, httpError(400, `该字幕轨无法转为文本${tail ? `：${tail}` : ''}`));
        return;
      }
      const buffer = Buffer.concat(chunks);
      if (!buffer.length) {
        finish(reject, httpError(400, '该字幕轨没有可提取的文本'));
        return;
      }
      finish(resolve, buffer);
    });
  });
}

function safeLabel(value, fallback = '字幕') {
  const label = String(value || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 60);
  return label || fallback;
}

export function subtitleView(subtitle) {
  return {
    id: subtitle.id,
    mediaId: subtitle.mediaId,
    label: subtitle.label,
    lang: subtitle.lang || '',
    format: subtitle.format,
    size: subtitle.size,
    source: subtitle.source,
    embeddedIndex: subtitle.embeddedIndex ?? null,
    uploadedBy: subtitle.uploadedBy || null,
    createdAt: subtitle.createdAt,
  };
}

export class SubtitleLibrary {
  constructor({ cfg, store }) {
    this.cfg = cfg;
    this.store = store;
  }

  list(mediaId) {
    return this.store.subtitlesForMedia(mediaId)
      .slice()
      .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)))
      .map(subtitleView);
  }

  find(id) {
    return this.store.findSubtitleById(id);
  }

  filePath(subtitle) {
    return path.join(this.cfg.subtitleDir, subtitle.mediaId, `${subtitle.id}.vtt`);
  }

  async read(subtitle) {
    return fsp.readFile(this.filePath(subtitle), 'utf8');
  }

  async importBuffer({ mediaId, filename, label, buffer, uploadedBy = null, source = 'upload', sourcePath = null, embeddedIndex = null, lang = null }) {
    const ext = path.extname(String(filename || '')).toLowerCase();
    if (!SUBTITLE_EXTS.has(ext)) throw httpError(400, '仅支持 .srt / .ass / .ssa / .vtt 字幕');
    if (!buffer || !buffer.length) throw httpError(400, '字幕文件为空');
    if (buffer.length > MAX_BYTES) throw httpError(413, '字幕文件不能超过 5 MB');
    if (this.store.subtitlesForMedia(mediaId).length >= MAX_SUBTITLES_PER_MEDIA) {
      throw httpError(429, `单部影片最多保留 ${MAX_SUBTITLES_PER_MEDIA} 条字幕，请先删除旧字幕`);
    }
    const text = decodeSubtitle(buffer);
    const vtt = toWebVtt(text, ext);
    const id = crypto.randomBytes(8).toString('base64url');
    const dir = path.join(this.cfg.subtitleDir, mediaId);
    await fsp.mkdir(dir, { recursive: true });
    const file = path.join(dir, `${id}.vtt`);
    await fsp.writeFile(file, vtt, { mode: 0o600 });
    const detectedLang = lang || inferLang(filename);
    const base = path.basename(String(filename || ''), ext).replace(/[._-]+/g, ' ').trim();
    const subtitle = {
      id,
      mediaId,
      label: safeLabel(label, detectedLang ? (LANG_LABELS[detectedLang] || base || '字幕') : (base || '字幕')),
      lang: detectedLang,
      format: ext.slice(1),
      size: Buffer.byteLength(vtt),
      source,
      sourcePath,
      embeddedIndex,
      uploadedBy,
      createdAt: new Date().toISOString(),
    };
    this.store.addSubtitle(subtitle);
    return subtitleView(subtitle);
  }

  async resolveMediaPath(requested = '', { allowedRoot = null } = {}) {
    const root = path.resolve(this.cfg.mediaDir);
    const rel = String(requested || '').replace(/\\/g, '/').replace(/^\/+/, '');
    if (rel.includes('\u0000')) throw httpError(400, '路径无效');
    const target = path.resolve(root, rel || '.');
    let realRoot;
    let realTarget;
    try {
      realRoot = await fsp.realpath(root);
      realTarget = await fsp.realpath(target);
    } catch {
      throw httpError(404, '目录不存在');
    }
    if (realTarget !== realRoot && !realTarget.startsWith(`${realRoot}${path.sep}`)) {
      throw httpError(403, '只能浏览媒体库目录');
    }
    let realAllowed = null;
    if (allowedRoot) {
      try {
        realAllowed = await fsp.realpath(path.resolve(String(allowedRoot)));
      } catch {
        throw httpError(404, '目录不存在');
      }
      if (realAllowed !== realRoot && !realAllowed.startsWith(`${realRoot}${path.sep}`)) {
        throw httpError(403, '只能访问当前影片目录');
      }
      if (realTarget !== realAllowed && !realTarget.startsWith(`${realAllowed}${path.sep}`)) {
        throw httpError(403, '只能访问当前影片目录');
      }
    }
    return { root, rel, target, realRoot, realTarget, realAllowed };
  }

  async browse(requested = '', { allowedRoot = null, filenamePrefix = null } = {}) {
    const resolved = await this.resolveMediaPath(requested, { allowedRoot });
    const stat = await fsp.lstat(resolved.realTarget).catch(() => null);
    if (!stat || !stat.isDirectory()) throw httpError(400, '不是有效目录');
    const dirEntries = await fsp.readdir(resolved.realTarget, { withFileTypes: true }).catch(() => {
      throw httpError(403, '目录不可读');
    });
    const dirRel = path.relative(resolved.root, resolved.realTarget).split(path.sep).join('/');
    const entries = [];
    for (const entry of dirEntries) {
      if (entries.length >= 500) break;
      if (entry.name.startsWith('.')) continue;
      const childRel = dirRel ? `${dirRel}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        if (!filenamePrefix) entries.push({ name: entry.name, path: childRel, type: 'dir' });
        continue;
      }
      if (!entry.isFile()) continue;
      const ext = path.extname(entry.name).toLowerCase();
      if (!SUBTITLE_EXTS.has(ext)) continue;
      if (filenamePrefix && !sidecarNameMatches(entry.name, filenamePrefix)) continue;
      let size = 0;
      try {
        size = (await fsp.stat(path.join(resolved.realTarget, entry.name))).size;
      } catch {
        continue;
      }
      entries.push({
        name: entry.name,
        path: childRel,
        type: 'file',
        ext: ext.slice(1),
        size,
        lang: inferLang(entry.name),
      });
    }
    entries.sort((a, b) => {
      if (a.type !== b.type) return a.type === 'dir' ? -1 : 1;
      return a.name.localeCompare(b.name, 'zh-CN');
    });
    const parent = filenamePrefix
      ? null
      : (dirRel ? path.posix.dirname(dirRel).replace(/^\.$/, '') : null);
    return {
      path: dirRel,
      parent,
      entries,
      rootLabel: filenamePrefix ? '当前影片目录' : '媒体库',
    };
  }

  async importFromPath({ mediaId, requested, uploadedBy = null, allowedRoot = null, filenamePrefix = null }) {
    const resolved = await this.resolveMediaPath(requested, { allowedRoot });
    const stat = await fsp.lstat(resolved.realTarget).catch(() => null);
    if (!stat || !stat.isFile()) throw httpError(400, '请选择字幕文件');
    const ext = path.extname(resolved.realTarget).toLowerCase();
    if (!SUBTITLE_EXTS.has(ext)) throw httpError(400, '仅支持 .srt / .ass / .ssa / .vtt 字幕');
    if (stat.size > MAX_BYTES) throw httpError(413, '字幕文件不能超过 5 MB');
    if (filenamePrefix) {
      if (path.dirname(resolved.realTarget) !== resolved.realAllowed
        || !sidecarNameMatches(path.basename(resolved.realTarget), filenamePrefix)) {
        throw httpError(403, '只能导入当前影片目录中的同名字幕');
      }
    }
    const rel = path.relative(resolved.root, resolved.realTarget).split(path.sep).join('/');
    const existing = this.store.subtitlesForMedia(mediaId)
      .find((subtitle) => subtitle.sourcePath === rel);
    if (existing) return { subtitle: subtitleView(existing), reused: true };
    const buffer = await fsp.readFile(resolved.realTarget);
    const subtitle = await this.importBuffer({
      mediaId,
      filename: path.basename(resolved.realTarget),
      buffer,
      uploadedBy,
      source: 'nas',
      sourcePath: rel,
    });
    return { subtitle, reused: false };
  }

  async extractEmbedded({ item, track, uploadedBy = null }) {
    if (!item?.relPath) throw httpError(404, '影片不存在');
    if (!track || track.index === undefined) throw httpError(400, '字幕轨不存在');
    if (!track.text) throw httpError(400, '图片字幕暂不支持转为文本');
    const sourcePath = `embedded:${track.index}`;
    const existing = this.store.subtitlesForMedia(item.id)
      .find((row) => row.embeddedIndex === track.index || row.sourcePath === sourcePath);
    if (existing) {
      try {
        await fsp.access(this.filePath(existing));
        return { subtitle: subtitleView(existing), reused: true };
      } catch {
        await this.remove(existing);
      }
    }
    const source = path.join(this.cfg.mediaDir, item.relPath);
    const buffer = await runFfmpegText(this.cfg.ffmpegPath, source, track.index);
    const lang = track.language || '';
    const label = safeLabel(
      track.title || LANG_LABELS[lang] || `内嵌字幕 ${(track.ordinal ?? 0) + 1}`,
      `内嵌字幕 ${(track.ordinal ?? 0) + 1}`,
    );
    const subtitle = await this.importBuffer({
      mediaId: item.id,
      filename: `embedded-${track.index}.${lang || 'und'}.vtt`,
      label,
      buffer,
      uploadedBy,
      source: 'embedded',
      sourcePath,
      embeddedIndex: track.index,
    });
    return { subtitle, reused: false };
  }

  async scanSidecar(item) {
    if (!item?.relPath) throw httpError(404, '影片不存在');
    const videoPath = path.join(this.cfg.mediaDir, item.relPath);
    const dir = path.dirname(videoPath);
    const videoExt = path.extname(videoPath);
    const stem = path.basename(videoPath, videoExt);
    let entries;
    try {
      entries = await fsp.readdir(dir, { withFileTypes: true });
    } catch {
      throw httpError(404, '影片目录不可读');
    }
    const existing = new Set(
      this.store.subtitlesForMedia(item.id).map((s) => s.sourcePath).filter(Boolean),
    );
    const imported = [];
    const errors = [];
    for (const entry of entries) {
      if (imported.length >= 30) break;
      if (!entry.isFile()) continue;
      const ext = path.extname(entry.name).toLowerCase();
      if (!SUBTITLE_EXTS.has(ext)) continue;
      const lower = entry.name.toLowerCase();
      const stemLower = stem.toLowerCase();
      if (lower !== `${stemLower}${ext}` && !lower.startsWith(`${stemLower}.`)) continue;
      const full = path.join(dir, entry.name);
      const rel = path.relative(this.cfg.mediaDir, full);
      if (existing.has(rel)) continue;
      try {
        const stat = await fsp.stat(full);
        if (stat.size > MAX_BYTES) {
          errors.push({ file: entry.name, error: '超过 5 MB' });
          continue;
        }
        const buffer = await fsp.readFile(full);
        const suffix = entry.name.slice(stem.length, -ext.length).replace(/^\./, '').replace(/[._-]+/g, ' ').trim();
        const lang = inferLang(entry.name);
        const label = suffix ? (LANG_LABELS[lang] || suffix) : '字幕';
        const subtitle = await this.importBuffer({
          mediaId: item.id,
          filename: entry.name,
          label,
          buffer,
          uploadedBy: null,
          source: 'file',
          sourcePath: rel,
        });
        imported.push(subtitle);
        existing.add(rel);
      } catch (err) {
        errors.push({ file: entry.name, error: err.message });
      }
    }
    return { imported, errors };
  }

  async remove(subtitle) {
    await fsp.rm(this.filePath(subtitle), { force: true }).catch(() => {});
    this.store.removeSubtitle(subtitle.id);
    const dir = path.join(this.cfg.subtitleDir, subtitle.mediaId);
    await fsp.rmdir(dir).catch(() => {});
  }
}
