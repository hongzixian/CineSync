import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(here, '..');

function bool(value, fallback = true) {
  if (value === undefined || value === null || value === '') return fallback;
  return !['0', 'false', 'no', 'off'].includes(String(value).toLowerCase());
}

function num(value, fallback) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

/**
 * Runtime configuration. Everything is env-driven so the same image can be
 * dropped into fnOS / NAS environments without rebuilding.
 */
export function loadConfig(overrides = {}) {
  const root = overrides.rootDir || projectRoot;
  const cfg = {
    version: '1.4.17',
    rootDir: root,
    publicDir: path.join(root, 'public'),
    port: num(process.env.PORT, 8080),
    host: process.env.HOST || '0.0.0.0',
    dataDir: path.resolve(root, process.env.DATA_DIR || 'data'),
    mediaDir: path.resolve(root, process.env.MEDIA_DIR || 'media'),
    maxUploadMB: num(process.env.MAX_UPLOAD_MB, 8192),
    sessionTtlMs: num(process.env.SESSION_TTL_DAYS, 30) * 86400_000,
    roomMaxViewers: num(process.env.ROOM_MAX_VIEWERS, 8),
    subtitlesOnline: bool(process.env.SUBTITLE_ONLINE, true),
    onlineSubtitleBase: process.env.SUBTITLE_ONLINE_BASE || 'https://api.thesubtitledb.org',
    loginMaxFailures: num(process.env.LOGIN_MAX_FAILURES, 5),
    adminUsername: process.env.USER_ADMIN_USERNAME || '',
    adminPassword: process.env.USER_ADMIN_PASSWORD || '',
    adminDisplayName: process.env.USER_ADMIN_DISPLAY_NAME || '',
    adminStatus: process.env.USER_ADMIN_STATUS ?? '1',
    hlsMaxHeight: num(process.env.HLS_MAX_HEIGHT, 2160),
    hlsSegmentSeconds: num(process.env.HLS_SEGMENT_SECONDS, 4),
    transcodePreset: process.env.TRANSCODE_PRESET || 'veryfast',
    transcodeCrf: num(process.env.TRANSCODE_CRF, 21),
    transcodeThreads: num(process.env.TRANSCODE_THREADS, 0),
    h264Encoder: process.env.H264_ENCODER || 'libx264',
    hwaccel: process.env.HWACCEL || '',
    vaapiDevice: process.env.VAAPI_DEVICE || '/dev/dri/renderD128',
    autoTranscode: bool(process.env.AUTO_TRANSCODE, true),
    cacheTtlHours: num(process.env.TRANSCODE_CACHE_TTL_HOURS, 168),
    cacheMaxGB: num(process.env.TRANSCODE_CACHE_MAX_GB, 20),
    cacheSweepMinutes: num(process.env.TRANSCODE_CACHE_SWEEP_MINUTES, 60),
    cacheProtectMinutes: num(process.env.TRANSCODE_CACHE_PROTECT_MINUTES, 30),
    transcodeEnabled: bool(process.env.TRANSCODE_ENABLED, true),
    transcodeMode: ['live', 'vod'].includes(String(process.env.TRANSCODE_MODE || '').toLowerCase())
      ? String(process.env.TRANSCODE_MODE).toLowerCase()
      : 'vod',
    liveSegmentSeconds: num(process.env.LIVE_SEGMENT_SECONDS, 2),
    liveMaxSessions: num(process.env.LIVE_MAX_SESSIONS, 4),
    liveIdleMinutes: num(process.env.LIVE_IDLE_MINUTES, 10),
    liveStartTimeoutSeconds: num(process.env.LIVE_START_TIMEOUT_SECONDS, 30),
    ffmpegPath: process.env.FFMPEG_PATH || 'ffmpeg',
    ffprobePath: process.env.FFPROBE_PATH || 'ffprobe',
    trustProxy: bool(process.env.TRUST_PROXY, false),
    logRequests: bool(process.env.LOG_REQUESTS, false),
    secureCookies: bool(process.env.SECURE_COOKIES, false),
    ...overrides,
  };

  cfg.dataDir = path.resolve(root, cfg.dataDir);
  cfg.mediaDir = path.resolve(root, cfg.mediaDir);
  cfg.uploadsDir = path.join(cfg.mediaDir, 'uploads');
  cfg.transcodeDir = path.join(cfg.dataDir, 'transcodes');
  cfg.liveDir = path.join(cfg.dataDir, 'live');
  cfg.subtitleDir = path.join(cfg.dataDir, 'subtitles');
  cfg.storeFile = path.join(cfg.dataDir, 'store.json');
  cfg.probeCacheFile = path.join(cfg.dataDir, 'probe-cache.json');

  return cfg;
}

export function ensureDirs(cfg) {
  for (const dir of [cfg.dataDir, cfg.mediaDir, cfg.uploadsDir, cfg.transcodeDir, cfg.liveDir, cfg.subtitleDir]) {
    fs.mkdirSync(dir, { recursive: true });
  }
}
