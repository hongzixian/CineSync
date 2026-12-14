import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { io as ioClient } from 'socket.io-client';
import { createApp } from '../src/app.js';

const projectRoot = path.resolve(import.meta.dirname, '..');

export async function startServer(overrides = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cinesync-test-'));
  const dataDir = path.join(tmp, 'data');
  const mediaDir = path.join(tmp, 'media');
  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(mediaDir, { recursive: true });

  const instance = await createApp({
    rootDir: projectRoot,
    dataDir,
    mediaDir,
    transcodeEnabled: false,
    ...overrides,
  });

  await new Promise((resolve, reject) => {
    instance.server.listen(0, '127.0.0.1', resolve).on('error', reject);
  });
  const port = instance.server.address().port;
  const base = `http://127.0.0.1:${port}`;

  return {
    ...instance,
    tmp,
    dataDir,
    mediaDir,
    base,
    port,
    async stop() {
      await instance.close();
      fs.rmSync(tmp, { recursive: true, force: true });
    },
  };
}

export function client(base) {
  let cookie = '';
  async function request(urlPath, { method = 'GET', body, headers = {} } = {}) {
    const init = { method, headers: { ...headers }, redirect: 'manual' };
    if (body !== undefined) {
      init.headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(body);
    }
    if (cookie) init.headers.Cookie = cookie;
    const res = await fetch(base + urlPath, init);
    const setCookies = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [];
    if (setCookies.length) cookie = setCookies.map((c) => c.split(';')[0]).join('; ');
    const text = await res.text();
    let data;
    try { data = JSON.parse(text); } catch { data = text; }
    return { status: res.status, data, headers: res.headers };
  }

  async function putRaw(urlPath, buffer) {
    const res = await fetch(base + urlPath, {
      method: 'PUT',
      headers: { Cookie: cookie, 'Content-Type': 'application/octet-stream' },
      body: buffer,
    });
    const text = await res.text();
    let data;
    try { data = JSON.parse(text); } catch { data = text; }
    return { status: res.status, data, headers: res.headers };
  }

  return {
    request,
    putRaw,
    get cookie() { return cookie; },
  };
}

export async function createUser(base, { username, displayName, password }, { setup = false } = {}) {
  const c = client(base);
  const endpoint = setup ? '/api/setup' : '/api/register';
  const res = await c.request(endpoint, { method: 'POST', body: { username, displayName, password } });
  if (res.status !== 201 && res.status !== 202) {
    throw new Error(`创建用户失败：${JSON.stringify(res.data)}`);
  }
  return c;
}

export async function approveUser(adminClient, username) {
  const overview = await adminClient.request('/api/admin/overview');
  const pending = (overview.data.pendingUsers || []).find((u) => u.username === username);
  if (!pending) throw new Error(`待审核用户不存在：${username}`);
  const res = await adminClient.request(`/api/admin/users/${pending.id}/approve`, { method: 'POST' });
  if (res.status !== 200) throw new Error(`审核失败：${JSON.stringify(res.data)}`);
  return res.data.user;
}

export async function createApprovedUser(base, adminClient, { username, displayName, password }) {
  const c = client(base);
  const reg = await c.request('/api/register', { method: 'POST', body: { username, displayName, password } });
  if (reg.status !== 202) throw new Error(`注册申请失败：${JSON.stringify(reg.data)}`);
  await approveUser(adminClient, username);
  const login = await c.request('/api/login', { method: 'POST', body: { username, password } });
  if (login.status !== 200) throw new Error(`审核后登录失败：${JSON.stringify(login.data)}`);
  return c;
}

export function connect(base, cookie) {
  const socket = ioClient(base, {
    transports: ['polling'],
    extraHeaders: { Cookie: cookie },
    reconnection: false,
    timeout: 5000,
  });
  return socket;
}

export function waitEvent(socket, event, timeoutMs = 6000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, handler);
      reject(new Error(`等待事件 ${event} 超时`));
    }, timeoutMs);
    const handler = (payload) => {
      clearTimeout(timer);
      socket.off(event, handler);
      resolve(payload);
    };
    socket.on(event, handler);
  });
}

export function waitConnect(socket, timeoutMs = 5000) {
  if (socket.connected) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('socket 连接超时')), timeoutMs);
    socket.once('connect', () => { clearTimeout(timer); resolve(); });
    socket.once('connect_error', (err) => { clearTimeout(timer); reject(err); });
  });
}

export function emitAck(socket, event, payload, timeoutMs = 6000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${event} 应答超时`)), timeoutMs);
    socket.emit(event, payload, (reply) => {
      clearTimeout(timer);
      resolve(reply);
    });
  });
}

export function ffmpegHasLibx264() {
  const result = spawnSync('ffmpeg', ['-hide_banner', '-encoders'], { encoding: 'utf8', timeout: 15_000 });
  return /libx264/.test(result.stdout || '');
}

export function makeVideo(file, { width = 1280, height = 720, seconds = 2, encoder = 'libx264' } = {}) {
  const args = [
    '-y', '-hide_banner', '-loglevel', 'error',
    '-f', 'lavfi', '-i', `testsrc2=size=${width}x${height}:rate=24`,
    '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000',
    '-t', String(seconds),
    '-c:v', encoder, '-pix_fmt', 'yuv420p',
    '-preset', 'ultrafast', '-crf', '26',
    '-c:a', 'aac', '-b:a', '96k',
    file,
  ];
  const result = spawnSync('ffmpeg', args, { encoding: 'utf8', timeout: 180_000 });
  if (result.status !== 0) {
    throw new Error(`生成测试视频失败：${(result.stderr || '').slice(-600)}`);
  }
  return file;
}

export async function waitFor(predicate, { timeoutMs = 120_000, intervalMs = 500 } = {}) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const value = await predicate();
    if (value) return value;
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
  throw new Error('等待条件超时');
}
