import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { TranscodeCache } from '../src/cache.js';

const HOUR = 3600_000;

function setup({ mediaIds = [], ttlHours = 1, maxGB = 0, active = [], rooms = new Map(), missingMediaDir = false } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cinesync-cache-'));
  const transcodeDir = path.join(root, 'transcodes');
  fs.mkdirSync(transcodeDir, { recursive: true });
  const mediaDir = path.join(root, 'media');
  if (!missingMediaDir) fs.mkdirSync(mediaDir, { recursive: true });
  const cfg = {
    transcodeDir,
    mediaDir,
    cacheTtlHours: ttlHours,
    cacheMaxGB: maxGB,
    cacheSweepMinutes: 0,
    cacheProtectMinutes: 30,
  };
  const media = {
    list: async () => mediaIds.map((id) => ({ id })),
    get: async (id) => (mediaIds.includes(id) ? { id } : null),
  };
  const transcoder = { activeIds: () => new Set(active) };
  const store = {
    findRoomById: (id) => {
      for (const [roomId, room] of rooms) if (roomId === id) return room;
      return null;
    },
  };
  const hub = { rooms: new Map() };
  const cache = new TranscodeCache({
    cfg, media, store, transcoder, hub,
    logger: { log() {}, warn() {} },
  });
  return { root, transcodeDir, cfg, cache, active, rooms, hub };
}

function makeDir(transcodeDir, id, { size = 1024, ageHours = 0 } = {}) {
  const dir = path.join(transcodeDir, id);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'seg_00001.ts'), Buffer.alloc(size));
  const when = new Date(Date.now() - ageHours * HOUR);
  fs.utimesSync(dir, when, when);
  return dir;
}

test('清理孤儿缓存与过期缓存，保留新鲜缓存', async () => {
  const { root, transcodeDir, cache } = setup({ mediaIds: ['oldkeep', 'fresh'], ttlHours: 1 });
  try {
    makeDir(transcodeDir, 'oldkeep', { ageHours: 3 });
    makeDir(transcodeDir, 'fresh', { ageHours: 0 });
    makeDir(transcodeDir, 'orphan', { ageHours: 0 });

    const result = await cache.sweep();
    assert.equal(result.removed, 2);
    assert.equal(result.reasons.ttl, 1);
    assert.equal(result.reasons.orphan, 1);
    assert.ok(result.freedBytes > 0);
    assert.equal(fs.existsSync(path.join(transcodeDir, 'oldkeep')), false);
    assert.equal(fs.existsSync(path.join(transcodeDir, 'orphan')), false);
    assert.equal(fs.existsSync(path.join(transcodeDir, 'fresh')), true);

    const stats = await cache.stats({ refresh: true });
    assert.equal(stats.dirs, 1);
    assert.ok(stats.sizeBytes > 0);
    assert.equal(stats.lastSweepAt, result.at);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('dry run 只统计不删除', async () => {
  const { root, transcodeDir, cache } = setup({ mediaIds: ['keep'], ttlHours: 1 });
  try {
    makeDir(transcodeDir, 'keep', { ageHours: 5 });
    const result = await cache.sweep({ dryRun: true });
    assert.equal(result.removed, 1);
    assert.equal(result.dryRun, true);
    assert.equal(fs.existsSync(path.join(transcodeDir, 'keep')), true);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('超过容量上限时按最后使用时间淘汰最旧缓存', async () => {
  const { root, transcodeDir, cache } = setup({
    mediaIds: ['older', 'newer'], ttlHours: 0, maxGB: 1 / 1024,
  });
  try {
    makeDir(transcodeDir, 'older', { size: 700 * 1024, ageHours: 2 });
    makeDir(transcodeDir, 'newer', { size: 700 * 1024, ageHours: 0 });

    const result = await cache.sweep();
    assert.equal(result.removed, 1);
    assert.equal(result.reasons.quota, 1);
    assert.equal(fs.existsSync(path.join(transcodeDir, 'older')), false);
    assert.equal(fs.existsSync(path.join(transcodeDir, 'newer')), true);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('正在转码、正在观看、刚访问过的缓存不会被清理', async () => {
  const rooms = new Map([['r1', { id: 'r1', mediaId: 'watching' }]]);
  const { root, transcodeDir, cache, hub, active } = setup({
    mediaIds: ['encoding', 'watching', 'touched'], ttlHours: 1, active: ['encoding'], rooms,
  });
  try {
    for (const id of ['encoding', 'watching', 'touched']) makeDir(transcodeDir, id, { ageHours: 3 });
    hub.rooms.set('r1', { viewers: new Map([['s1', { userId: 'u1' }]]) });
    cache.touch('touched');

    const first = await cache.sweep();
    assert.equal(first.removed, 0);

    hub.rooms.get('r1').viewers.clear();
    cache.lastAccess.clear();
    active.length = 0;
    // 清掉转码占用
    const result = await cache.sweep();
    assert.equal(result.removed, 3);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('媒体目录不可读时整轮跳过，避免误删', async () => {
  const { root, transcodeDir, cache } = setup({ mediaIds: [], ttlHours: 1, missingMediaDir: true });
  try {
    makeDir(transcodeDir, 'cached', { ageHours: 3 });
    const result = await cache.sweep();
    assert.equal(result.removed, 0);
    assert.equal(result.skipped, 'media-unavailable');
    assert.equal(fs.existsSync(path.join(transcodeDir, 'cached')), true);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
