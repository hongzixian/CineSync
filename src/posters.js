import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const SUGGEST_URL = 'https://movie.douban.com/j/subject_suggest?q=';
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const RETRY_AFTER_MS = 15 * 60 * 1000;
const DOUBAN_BID = crypto.randomBytes(8).toString('hex');

const NOISE = new Set([
  '2160p', '1080p', '1080i', '720p', '480p', '4k', 'uhd', 'bluray', 'blu-ray', 'webdl', 'web-dl',
  'webrip', 'hdtv', 'remux', 'bdrip', 'dvdrip', 'hdrip', 'x264', 'x265', 'h264', 'h.264', 'h265',
  'h.265', 'hevc', 'avc', 'aac', 'ac3', 'eac3', 'dts', 'ddp', 'ddp5', 'truehd', 'atmos', 'hdr',
  'hdr10', 'dovi', 'sdr', '10bit', '8bit', 'chs', 'cht', 'gb', 'big5', '国语', '粤语', '中字',
  '中英', '双语', '简繁', '内嵌', '字幕', '完整版', '导演剪辑版', '加长版', '高清', '蓝光', '电影天堂',
]);

const SEPARATOR_RE = /[._]+/g;
const BRACKET_RE = /\[[^\]]*\]|【[^】]*】|\([^)]*\)|（[^）]*）/g;
const SITE_HINT_RE = /(?:www|\.com|\.org|\.net|电影天堂|btmyth|dytt|nowys|he ?yufei)/i;
const CJK_TAG_RE = /(?:[A-Za-z0-9.]+)?(?:中字|中英|双语|简体|繁体|字幕)+$/i;
const YEAR_RE = /^(19|20)\d{2}$/;

/** Strip release tags so "Dune.2021.1080p.BluRay.x264" becomes "Dune". */
export function cleanSearchTitle(raw) {
  let text = String(raw ?? '').trim();
  // 站点标签整个丢掉；影片自己的 []/【】 保留内容，避免把中文片名一起删光。
  text = text.replace(/[【\[]([^】\]]*)[】\]]/g, (match, inner) => (
    SITE_HINT_RE.test(inner) ? ' ' : ` ${inner} `
  ));
  text = text.replace(BRACKET_RE, ' ').replace(SEPARATOR_RE, ' ').replace(/\s+/g, ' ').trim();
  text = text.replace(CJK_TAG_RE, ' ').replace(/\s+/g, ' ').trim();
  const tokens = text.split(' ').filter(Boolean);
  const kept = [];
  let year = null;
  for (const token of tokens) {
    const plain = token.toLowerCase().replace(/^[-–—]+|[-–—]+$/g, '');
    if (YEAR_RE.test(plain)) { year = plain; break; }
    const normalized = plain.replace(/[^a-z0-9\u4e00-\u9fa5]/g, '');
    if (NOISE.has(plain) || NOISE.has(normalized)) break;
    kept.push(token);
  }
  let query = kept.join(' ').replace(/[-–—]+$/g, '').trim();
  if (!query) query = text.split(' ')[0] || String(raw ?? '').trim();
  // 中英混合标题优先用中文段搜索；豆瓣对纯中文片名的命中率更高。
  const cjk = query.match(/[\u4e00-\u9fff]+/g)?.join(' ').trim();
  if (cjk && cjk.length >= 2) query = cjk;
  return { query: query.slice(0, 80), year };
}

function normalize(value) {
  return String(value ?? '').toLowerCase().replace(/[\s\p{P}\p{S}]/gu, '');
}

export function pickBestMatch(query, year, results) {
  const target = normalize(query);
  if (!target) return null;
  let best = null;
  for (const item of results || []) {
    if (!item || !item.img || !item.title) continue;
    const titles = [item.title, item.sub_title].filter(Boolean).map(normalize);
    let score = 0;
    for (const title of titles) {
      if (!title) continue;
      if (title === target) score = Math.max(score, 100);
      else if (title.startsWith(target)) score = Math.max(score, 78);
      else if (target.startsWith(title) && title.length >= 2) score = Math.max(score, 62);
      else if (title.includes(target) && target.length >= 2) score = Math.max(score, 50);
      else if (target.includes(title) && title.length >= 3) score = Math.max(score, 42);
    }
    if (!score) continue;
    if (year && item.year) {
      if (String(item.year) === String(year)) score += 15;
      else if (Math.abs(Number(item.year) - Number(year)) > 1) score -= 20;
    }
    if (!best || score > best.score) best = { ...item, score };
  }
  return best && best.score >= 40 ? best : null;
}

function withTimeout(ms) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  return { signal: controller.signal, done: () => clearTimeout(timer) };
}

export async function searchDouban(query) {
  const { signal, done } = withTimeout(7000);
  try {
    const res = await fetch(`${SUGGEST_URL}${encodeURIComponent(query)}`, {
      signal,
      headers: {
        'User-Agent': UA,
        Accept: 'application/json, text/plain, */*',
        'Accept-Language': 'zh-CN,zh;q=0.9',
        Referer: 'https://movie.douban.com/',
        // 豆瓣对无 bid cookie 的请求可能返回空数组，即使 IP 正常。
        Cookie: `bid=${DOUBAN_BID}`,
      },
    });
    if (!res.ok) throw new Error(`豆瓣搜索返回 ${res.status}`);
    const data = await res.json();
    return Array.isArray(data) ? data : [];
  } finally {
    done();
  }
}

async function downloadPoster(url, targetFile) {
  const { signal, done } = withTimeout(12_000);
  try {
    const res = await fetch(url, {
      signal,
      headers: {
        'User-Agent': UA,
        Accept: 'image/avif,image/webp,image/jpeg,image/png,*/*',
        Referer: 'https://movie.douban.com/',
      },
    });
    if (!res.ok) throw new Error(`封面下载失败 ${res.status}`);
    const type = res.headers.get('content-type') || '';
    if (!/^image\//.test(type)) throw new Error('封面不是图片');
    const length = Number(res.headers.get('content-length') || 0);
    if (length > MAX_IMAGE_BYTES) throw new Error('封面文件过大');
    const buffer = Buffer.from(await res.arrayBuffer());
    if (!buffer.length || buffer.length > MAX_IMAGE_BYTES) throw new Error('封面文件为空');
    await fsp.mkdir(path.dirname(targetFile), { recursive: true });
    const temp = `${targetFile}.tmp`;
    await fsp.writeFile(temp, buffer);
    await fsp.rename(temp, targetFile);
  } finally {
    done();
  }
}

/**
 * Douban poster lookup with an on-disk cache keyed by media id.
 * Failures are remembered in memory only, so a restart retries once.
 */
export class PosterLibrary {
  constructor(cfg) {
    this.cfg = cfg;
    this.dir = path.join(cfg.dataDir, 'posters');
    fs.mkdirSync(this.dir, { recursive: true });
    this.failures = new Map();
    this.running = null;
  }

  fileFor(mediaId) {
    const id = String(mediaId || '').replace(/[^a-z0-9]/gi, '');
    return id ? path.join(this.dir, `${id}.jpg`) : null;
  }

  has(mediaId) {
    const file = this.fileFor(mediaId);
    return Boolean(file && fs.existsSync(file));
  }

  urlFor(mediaId) {
    return this.has(mediaId) ? `/api/media/${mediaId}/poster` : null;
  }

  attach(items) {
    return (items || []).map((item) => ({ ...item, posterUrl: this.urlFor(item.id) }));
  }

  /** Fetch missing posters sequentially; safe to call concurrently. */
  refresh(items, { limit = 3, deadlineMs = 14_000 } = {}) {
    if (this.running) return this.running;
    this.running = this.#run(items, limit, deadlineMs).finally(() => { this.running = null; });
    return this.running;
  }

  async #run(items, limit, deadlineMs) {
    const started = Date.now();
    let attempted = 0;
    let updated = 0;
    const list = items || [];
    const dirCounts = new Map();
    for (const item of list) {
      if (!item?.relPath) continue;
      const rel = String(item.relPath).replace(/\\/g, '/');
      const dir = path.posix.dirname(rel);
      dirCounts.set(dir, (dirCounts.get(dir) || 0) + 1);
    }
    // 本地 poster/folder/cover 图片优先，完全离线，也不受豆瓣限流影响。
    for (const item of list) {
      if (!item?.id || this.has(item.id)) continue;
      const rel = String(item.relPath || '').replace(/\\/g, '/');
      const dir = path.posix.dirname(rel);
      if (this.#copyLocal(item, dirCounts.get(dir) === 1)) updated += 1;
    }
    for (const item of list) {
      if (attempted >= limit || Date.now() - started > deadlineMs) break;
      if (!item?.id || this.has(item.id)) continue;
      const failedAt = this.failures.get(item.id) || 0;
      if (Date.now() - failedAt < RETRY_AFTER_MS) continue;
      attempted += 1;
      try {
        const ok = await this.#fetchOne(item);
        if (ok) updated += 1;
        else this.failures.set(item.id, Date.now());
      } catch (err) {
        this.failures.set(item.id, Date.now());
        console.warn(`[poster] ${item.title || item.id}: ${err.message}`);
      }
      // Douban 对高频请求敏感，串行之间留一点间隔。
      if (attempted < limit) {
        // 豆瓣对短时间连续查询很敏感；放慢节奏，避免整批封面被限流。
        await new Promise((resolve) => setTimeout(resolve, 1800 + Math.floor(Math.random() * 700)));
      }
    }
    return { attempted, updated, missing: (items || []).filter((item) => item?.id && !this.has(item.id)).length };
  }

  #copyLocal(item, allowFolder) {
    const full = path.join(this.cfg.mediaDir, item.relPath || '');
    const dir = path.dirname(full);
    const stem = path.basename(full, path.extname(full));
    const names = [
      `${stem}.jpg`, `${stem}.jpeg`,
      `${stem}-poster.jpg`, `${stem}.poster.jpg`, `${stem}_poster.jpg`,
      `${stem}-cover.jpg`, `${stem}.cover.jpg`,
    ];
    if (allowFolder) {
      names.push('poster.jpg', 'folder.jpg', 'cover.jpg', 'poster.jpeg', 'folder.jpeg', 'cover.jpeg');
      try {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          if (!entry.isFile() || !/\.(jpe?g)$/i.test(entry.name)) continue;
          if (/poster|folder|cover|海报|封面/i.test(entry.name)) names.push(entry.name);
        }
      } catch {
        /* 目录不可读时只尝试文件名候选 */
      }
    }
    const target = this.fileFor(item.id);
    if (!target) return false;
    for (const name of names) {
      const source = path.join(dir, name);
      try {
        const stat = fs.statSync(source);
        if (!stat.isFile() || stat.size > MAX_IMAGE_BYTES) continue;
        const head = Buffer.alloc(3);
        const fd = fs.openSync(source, 'r');
        try { fs.readSync(fd, head, 0, 3, 0); } finally { fs.closeSync(fd); }
        if (head[0] !== 0xff || head[1] !== 0xd8 || head[2] !== 0xff) continue;
        fs.copyFileSync(source, target);
        return true;
      } catch {
        /* 尝试下一个候选 */
      }
    }
    return false;
  }

  async #fetchOne(item) {
    const { query, year } = cleanSearchTitle(item.title || item.filename || '');
    if (!query) return false;
    const results = await searchDouban(query);
    const match = pickBestMatch(query, year, results);
    if (!match) return false;
    const target = this.fileFor(item.id);
    if (!target) return false;
    const large = String(match.img).replace(/\/s_ratio_poster\//, '/l_ratio_poster/');
    try {
      await downloadPoster(large, target);
    } catch {
      await downloadPoster(match.img, target);
    }
    return this.has(item.id);
  }
}
