import path from 'node:path';

const MAX_BYTES = 5 * 1024 * 1024;
const PROVIDER = 'TheSubtitleDB';
const DEFAULT_BASE = 'https://api.thesubtitledb.org';
const FORMAT_BY_MIME = {
  'application/x-subrip': 'srt',
  'text/x-subrip': 'srt',
  'text/srt': 'srt',
  'application/srt': 'srt',
  'text/vtt': 'vtt',
  'text/x-vtt': 'vtt',
  'text/x-ssa': 'ssa',
  'text/x-ass': 'ass',
};

function onlineError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function safeLanguage(value) {
  const lang = String(value || '').toLowerCase().replace(/[^a-z-]/g, '').slice(0, 12);
  return lang || 'zh';
}

function cleanQuery(value) {
  return String(value || '').replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200);
}

const QUALITY_TOKENS = /\b(?:2160p|1080p|720p|480p|4k|uhd|web[- ]?dl|webrip|bluray|blu-ray|brrip|bdrip|hdtv|remux|x264|x265|h264|h265|hevc|avc|aac|ac3|eac3|ddp?|dts|truehd|atmos|10bit|8bit|hdr|dv|sdr|repack|proper|internal)\b/gi;

function searchTitle(value) {
  return cleanQuery(value)
    .replace(/\[[^\]]*\]|\([^)]*\)/g, ' ')
    .replace(/[._]+/g, ' ')
    .replace(QUALITY_TOKENS, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[-\s]+|[-\s]+$/g, '')
    .slice(0, 160);
}

function releaseTokens(value) {
  return new Set(String(value || '')
    .toLowerCase()
    .replace(/\[[^\]]*\]|\([^)]*\)/g, ' ')
    .replace(/[._-]+/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length > 1));
}

function releaseScore(release, item) {
  const base = releaseTokens(release);
  const name = releaseTokens(item.releaseName);
  let overlap = 0;
  for (const token of name) if (base.has(token)) overlap += 1;
  const exact = releaseTokens(item.releaseName.replace(/\.[a-z0-9]{2,4}$/i, ''));
  let score = overlap * 3;
  if (exact.size && [...exact].every((token) => base.has(token))) score += 6;
  if (item.format === 'srt' || item.format === 'vtt') score += 0.5;
  return score;
}

function releaseStem(value) {
  const text = cleanQuery(value);
  return text.replace(/\.(mkv|mp4|m4v|mov|avi|webm|ts|m2ts|flv|wmv|mpg|mpeg)$/i, '');
}

function latinTitle(value) {
  const text = cleanQuery(value).replace(/[._]+/g, ' ');
  const groups = text.match(/[A-Za-z][A-Za-z0-9:'&!-]*(?:\s+[A-Za-z0-9:'&!-]+)+/g) || [];
  return groups.sort((a, b) => b.length - a.length)[0] || '';
}

function normalizeItem(row) {
  const id = Number(row?.id);
  if (!Number.isFinite(id) || id <= 0) return null;
  const format = String(row.format || 'srt').toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!['srt', 'ass', 'ssa', 'vtt'].includes(format)) return null;
  return {
    id,
    language: String(row.language || '').toLowerCase().slice(0, 12),
    format,
    releaseName: String(row.release_name || '').slice(0, 240),
    cues: Number(row.cues) || 0,
    duration: Number(row.duration_s) || 0,
    bytes: Number(row.bytes) || 0,
    hearingImpaired: Boolean(row.hearing_impaired),
    fps: Number(row.fps) || null,
    addedAt: row.added_at || null,
  };
}

export class OnlineSubtitleProvider {
  constructor({ base = DEFAULT_BASE, fetchImpl = globalThis.fetch } = {}) {
    this.base = String(base || DEFAULT_BASE).replace(/\/+$/, '');
    this.fetchImpl = fetchImpl;
  }

  get label() {
    return PROVIDER;
  }

  async #getJson(url) {
    let res;
    try {
      res = await this.fetchImpl(url, {
        headers: {
          accept: 'application/json',
          'user-agent': 'CineSync/1.4.3 (+https://github.com/cinesync)',
        },
        signal: AbortSignal.timeout(12_000),
      });
    } catch (err) {
      throw onlineError(502, `在线字幕服务连接失败：${err.message}`);
    }
    if (res.status === 404) return null;
    if (!res.ok) throw onlineError(502, `在线字幕服务返回 ${res.status}`);
    try {
      return await res.json();
    } catch {
      throw onlineError(502, '在线字幕服务返回了无效数据');
    }
  }

  async #lookup(pathname, params) {
    const url = new URL(`${this.base}${pathname}`);
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, String(value));
    }
    url.searchParams.set('client', 'cinesync');
    return this.#getJson(url.toString());
  }

  async search({ release = '', title = '', query = '', language = 'zh', limit = 20 } = {}) {
    const stem = releaseStem(release);
    const q = searchTitle(query || '');
    const lang = safeLanguage(language);
    const requested = Math.min(30, Math.max(1, Number(limit) || 20));
    const attempts = [];
    if (q) {
      attempts.push(['/v1/by-title', { q, lang, limit: requested }]);
    } else if (stem) {
      // 多取一些再按发布名相似度排序，避免精确匹配被 API 的默认顺序挤出前 N 条。
      attempts.push(['/v1/by-releasename', { release: stem, lang, limit: Math.min(100, Math.max(requested, 50)) }]);
    }
    const fallbackTitle = q || latinTitle(stem) || cleanQuery(title) || stem;
    const seenTitles = new Set(attempts
      .filter(([pathname]) => pathname === '/v1/by-title')
      .map(([, params]) => params.q));
    if (fallbackTitle && !seenTitles.has(fallbackTitle)) {
      attempts.push(['/v1/by-title', { q: fallbackTitle, lang, limit: requested }]);
    }
    if (q && /\./.test(q) && !stem) {
      attempts.push(['/v1/by-releasename', { release: q, lang, limit: requested }]);
    }

    let last = null;
    for (const [pathname, params] of attempts) {
      last = await this.#lookup(pathname, params);
      const items = last?.subtitles?.items || [];
      if (items.length) break;
    }
    if (!last) return { provider: PROVIDER, title: null, total: 0, items: [], language: lang };
    const titleInfo = last.title || last.match || null;
    let items = (last.subtitles?.items || [])
      .filter((row) => lang === 'any' || String(row.language || '').toLowerCase() === lang)
      .map(normalizeItem)
      .filter(Boolean);
    if (!q && stem) {
      items.sort((a, b) => releaseScore(stem, b) - releaseScore(stem, a));
    }
    items = items.slice(0, requested);
    return {
      provider: PROVIDER,
      title: titleInfo ? {
        name: titleInfo.name || '',
        year: titleInfo.year || null,
        imdb: titleInfo.imdb || null,
      } : null,
      total: Number(last.subtitles?.total) || items.length,
      items,
      language: lang,
    };
  }

  async download(id) {
    const subId = String(id || '').replace(/\D/g, '');
    if (!subId || subId.length > 14) throw onlineError(400, '字幕 ID 无效');
    let res;
    try {
      res = await this.fetchImpl(`${this.base}/get/${subId}`, {
        headers: { 'user-agent': 'CineSync/1.4.3 (+https://github.com/cinesync)' },
        redirect: 'follow',
        signal: AbortSignal.timeout(30_000),
      });
    } catch (err) {
      throw onlineError(502, `字幕下载失败：${err.message}`);
    }
    if (!res.ok) throw onlineError(502, `字幕下载失败（${res.status}）`);
    const declared = Number(res.headers.get('content-length'));
    if (declared > MAX_BYTES) throw onlineError(413, '在线字幕超过 5 MB，无法导入');
    let buffer;
    try {
      buffer = Buffer.from(await res.arrayBuffer());
    } catch (err) {
      throw onlineError(502, `字幕内容读取失败：${err.message}`);
    }
    if (!buffer.length) throw onlineError(502, '字幕文件为空');
    if (buffer.length > MAX_BYTES) throw onlineError(413, '在线字幕超过 5 MB，无法导入');
    const mime = String(res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    let format = FORMAT_BY_MIME[mime];
    if (!format) {
      const head = buffer.subarray(0, 200).toString('utf8').replace(/^\uFEFF/, '').trimStart();
      if (/^WEBVTT\b/i.test(head)) format = 'vtt';
      else if (/^\[Script Info\]/i.test(head)) format = 'ass';
      else format = 'srt';
    }
    return { id: subId, buffer, format, mime };
  }
}

export function onlineSubtitleFilename({ title, language, format }) {
  const stem = String(title || 'subtitle').replace(/[\\/:*?"<>|]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'subtitle';
  const lang = safeLanguage(language);
  const ext = ['srt', 'ass', 'ssa', 'vtt'].includes(format) ? format : 'srt';
  return path.basename(`${stem}.${lang}.${ext}`);
}
