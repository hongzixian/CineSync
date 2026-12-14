import test from 'node:test';
import assert from 'node:assert/strict';
import { io as ioClient } from 'socket.io-client';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

import { LiveTranscoder } from '../src/live.js';

import { startServer, client, createUser, createApprovedUser } from './helpers.js';

test('状态变更请求校验 Origin，API 禁止缓存', async (t) => {
  const srv = await startServer();
  t.after(() => srv.stop());
  const admin = await createUser(srv.base, { username: 'owner', displayName: '房主', password: 'ownerpass' }, { setup: true });

  let res = await admin.request('/api/logout', {
    method: 'POST',
    headers: { Origin: 'http://evil.example', 'Content-Type': 'application/json' },
    body: {},
  });
  assert.equal(res.status, 403, '跨站 POST 必须被拒绝');

  res = await admin.request('/api/logout', {
    method: 'POST',
    headers: { Origin: srv.base },
  });
  assert.equal(res.status, 200, '同源 POST 应允许');

  res = await admin.request('/api/health');
  assert.equal(res.headers.get('cache-control'), 'no-store');
});

test('跨站 WebSocket 连接被拒绝，同源连接正常', async (t) => {
  const srv = await startServer();
  t.after(() => srv.stop());
  const admin = await createUser(srv.base, { username: 'owner', displayName: '房主', password: 'ownerpass' }, { setup: true });

  const bad = ioClient(srv.base, {
    transports: ['websocket'],
    extraHeaders: { Cookie: admin.cookie, Origin: 'http://evil.example' },
    reconnection: false,
    timeout: 4000,
  });
  t.after(() => bad.disconnect());
  const badError = await new Promise((resolve) => {
    const timer = setTimeout(() => resolve(new Error('timeout')), 5000);
    bad.once('connect_error', (err) => { clearTimeout(timer); resolve(err); });
    bad.once('connect', () => { clearTimeout(timer); resolve(null); });
  });
  assert.ok(badError, '跨站 WebSocket 不应连接成功');
  assert.match(badError.message, /forbidden|unauthorized/i);

  const good = ioClient(srv.base, {
    transports: ['websocket'],
    extraHeaders: { Cookie: admin.cookie, Origin: srv.base },
    reconnection: false,
    timeout: 4000,
  });
  t.after(() => good.disconnect());
  const goodError = await new Promise((resolve) => {
    const timer = setTimeout(() => resolve(new Error('timeout')), 5000);
    good.once('connect', () => { clearTimeout(timer); resolve(null); });
    good.once('connect_error', (err) => { clearTimeout(timer); resolve(err); });
  });
  assert.equal(goodError, null, '同源 WebSocket 应连接成功');
});

test('初始化接口并发时只能成功一次', async (t) => {
  const srv = await startServer();
  t.after(() => srv.stop());
  const a = client(srv.base);
  const b = client(srv.base);
  const payload = (username) => ({ username, displayName: username, password: 'secret123' });
  const [ra, rb] = await Promise.all([
    a.request('/api/setup', { method: 'POST', body: payload('alpha') }),
    b.request('/api/setup', { method: 'POST', body: payload('bravo') }),
  ]);
  assert.deepEqual([ra.status, rb.status].sort(), [201, 409]);
});

test('同名注册并发时只能成功一个', async (t) => {
  const srv = await startServer();
  t.after(() => srv.stop());
  await createUser(srv.base, { username: 'owner', displayName: '房主', password: 'ownerpass' }, { setup: true });
  const a = client(srv.base);
  const b = client(srv.base);
  const payload = { username: 'sameuser', displayName: '同名', password: 'secret123' };
  const [ra, rb] = await Promise.all([
    a.request('/api/register', { method: 'POST', body: payload }),
    b.request('/api/register', { method: 'POST', body: payload }),
  ]);
  assert.deepEqual([ra.status, rb.status].sort(), [202, 409]);
});

test('封禁后的管理员解锁尝试也会限速', async (t) => {
  const srv = await startServer({ trustProxy: true });
  t.after(() => srv.stop());
  const admin = await createUser(srv.base, { username: 'owner', displayName: '房主', password: 'ownerpass' }, { setup: true });
  await createApprovedUser(srv.base, admin, { username: 'bob', displayName: '鲍勃', password: 'bobpass' });

  const ip = { 'X-Forwarded-For': '203.0.113.77' };
  const attacker = client(srv.base);
  for (let i = 0; i < 5; i += 1) {
    await attacker.request('/api/login', {
      method: 'POST',
      headers: ip,
      body: { username: 'bob', password: 'wrong' },
    });
  }
  let limited = false;
  for (let i = 0; i < 7; i += 1) {
    const res = await attacker.request('/api/login', {
      method: 'POST',
      headers: ip,
      body: { username: 'owner', password: 'wrong-admin' },
    });
    if (res.status === 429) { limited = true; break; }
  }
  assert.equal(limited, true, '封禁后的连续尝试必须触发 429');
});

test('管理员可设置播放时差与字幕检查间隔，并对所有客户端广播', async (t) => {
  const srv = await startServer();
  t.after(() => srv.stop());
  const admin = await createUser(srv.base, { username: 'owner', displayName: '房主', password: 'ownerpass' }, { setup: true });

  let res = await admin.request('/api/bootstrap');
  assert.equal(res.data.playback.toleranceSeconds, 2);
  assert.equal(res.data.playback.subtitleCheckMs, 200);

  res = await admin.request('/api/admin/playback', {
    method: 'PUT',
    body: { toleranceSeconds: 60, subtitleCheckMs: 450 },
  });
  assert.equal(res.status, 200);
  assert.equal(res.data.playback.toleranceSeconds, 60);
  assert.equal(res.data.playback.subtitleCheckMs, 450);

  res = await admin.request('/api/bootstrap');
  assert.equal(res.data.playback.toleranceSeconds, 60);
  assert.equal(res.data.playback.subtitleCheckMs, 450);

  res = await admin.request('/api/admin/playback', {
    method: 'PUT',
    body: { toleranceSeconds: 601 },
  });
  assert.equal(res.status, 400);

  res = await admin.request('/api/admin/playback', {
    method: 'PUT',
    body: { subtitleCheckMs: 20 },
  });
  assert.equal(res.status, 400);

  res = await admin.request('/api/admin/playback', {
    method: 'PUT',
    body: {},
  });
  assert.equal(res.status, 400);

  const socket = ioClient(srv.base, {
    transports: ['polling'],
    extraHeaders: { Cookie: admin.cookie },
    reconnection: false,
    timeout: 5000,
  });
  t.after(() => socket.disconnect());
  const payload = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('等待设置超时')), 6000);
    socket.once('playback:settings', (value) => { clearTimeout(timer); resolve(value); });
    socket.once('connect_error', (err) => { clearTimeout(timer); reject(err); });
  });
  assert.equal(payload.toleranceSeconds, 60);
  assert.equal(payload.subtitleCheckMs, 450);
});


function rawGet(port, urlPath, cookie) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path: urlPath, headers: { Cookie: cookie } }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => { body += chunk; });
      res.on('end', () => resolve({ status: res.statusCode, body, headers: res.headers }));
    });
    req.on('error', reject);
    req.end();
  });
}

test('访客 HLS 只能访问绑定媒体，路径穿越被拒绝', async (t) => {
  const srv = await startServer();
  t.after(() => srv.stop());
  const admin = await createUser(srv.base, { username: 'owner', displayName: '房主', password: 'ownerpass' }, { setup: true });
  fs.writeFileSync(path.join(srv.mediaDir, 'hls-a.mp4'), Buffer.alloc(2048));
  fs.writeFileSync(path.join(srv.mediaDir, 'hls-b.mp4'), Buffer.alloc(2048));
  const scan = await admin.request('/api/media/scan', { method: 'POST' });
  const a = scan.data.items.find((item) => item.relPath === 'hls-a.mp4');
  const b = scan.data.items.find((item) => item.relPath === 'hls-b.mp4');
  assert.ok(a && b);

  const room = (await admin.request('/api/rooms', { method: 'POST', body: { mediaId: a.id, name: 'HLS 房间' } })).data.room;
  const code = (await admin.request('/api/admin/codes', { method: 'POST', body: { roomId: room.id } })).data.code;
  const guest = client(srv.base);
  let res = await guest.request('/api/share/redeem', { method: 'POST', body: { code: code.displayCode } });
  assert.equal(res.status, 200);

  for (const [media, marker] of [[a, 'ALLOWED-A'], [b, 'BLOCKED-B']]) {
    const dir = path.join(srv.cfg.transcodeDir, media.id, '720');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'index.m3u8'), `#EXTM3U\n#${marker}\n`);
  }

  res = await rawGet(srv.port, `/hls/${a.id}/720/index.m3u8`, guest.cookie);
  assert.equal(res.status, 200);
  assert.match(res.body, /ALLOWED-A/);

  res = await rawGet(srv.port, `/hls/${b.id}/720/index.m3u8`, guest.cookie);
  assert.equal(res.status, 403, '不能直接访问未绑定的媒体');

  for (const urlPath of [
    `/hls/${a.id}/../${b.id}/720/index.m3u8`,
    `/hls/${a.id}/%2e%2e/${b.id}/720/index.m3u8`,
    `/hls/${a.id}/..%2f${b.id}/720/index.m3u8`,
    `/hls/${a.id}/%2e%2e%2f${b.id}/720/index.m3u8`,
    `/hls/${a.id}/%252e%252e/${b.id}/720/index.m3u8`,
  ]) {
    res = await rawGet(srv.port, urlPath, guest.cookie);
    assert.equal(res.status, 403, `路径穿越必须被拒绝: ${urlPath}`);
    assert.doesNotMatch(res.body, /BLOCKED-B/);
  }
});

test('WebM 并发门限按用户和全局生效', async () => {
  const live = new LiveTranscoder({
    cfg: { liveMaxSessions: 2 },
    media: {},
    logger: { warn() {}, log() {} },
  });
  const releaseA = live.reserveWebm({ id: 'user-a' });
  assert.equal(typeof releaseA, 'function');
  assert.equal(live.reserveWebm({ id: 'user-a' }), null, '同一用户只能开一条 WebM 流');
  const releaseB = live.reserveWebm({ id: 'user-b' });
  assert.equal(typeof releaseB, 'function');
  assert.equal(live.reserveWebm({ id: 'user-c' }), null, '全局并发达到上限必须拒绝');
  releaseA();
  const releaseA2 = live.reserveWebm({ id: 'user-a' });
  assert.equal(typeof releaseA2, 'function', '释放后可以重新占用');
  releaseA2();
  releaseB();
  assert.equal(live.webmStreams.size, 0);
});
