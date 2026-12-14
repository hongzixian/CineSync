import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

import {
  startServer, createUser, makeVideo, ffmpegHasLibx264,
} from './helpers.js';

const hasX264 = ffmpegHasLibx264();

test('Firefox WebM 实时流：VP8/Opus、按进度起流、鉴权', {
  timeout: 120_000,
  skip: hasX264 ? false : '当前环境缺少 libx264，WebM 转码测试在容器内运行',
}, async (t) => {
  const srv = await startServer({
    transcodeEnabled: true,
    transcodeMode: 'live',
    hlsMaxHeight: 720,
  });
  t.after(() => srv.stop());

  const user = await createUser(srv.base, { username: 'owner', displayName: '房主', password: 'ownerpass' }, { setup: true });
  makeVideo(path.join(srv.mediaDir, 'webm-demo.mp4'), { width: 1280, height: 720, seconds: 8 });
  const scan = await user.request('/api/media/scan', { method: 'POST' });
  const item = scan.data.items[0];

  const unauthorized = await fetch(`${srv.base}/api/media/${item.id}/live-webm?position=0&height=480`);
  assert.equal(unauthorized.status, 401);

  const controller = new AbortController();
  const res = await fetch(`${srv.base}/api/media/${item.id}/live-webm?position=2&height=480`, {
    headers: { Cookie: user.cookie },
    signal: controller.signal,
  });
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type') || '', /video\/webm/);

  const reader = res.body.getReader();
  const chunks = [];
  let total = 0;
  while (total < 250_000) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(Buffer.from(value));
    total += value.length;
  }
  controller.abort();
  const body = Buffer.concat(chunks);
  assert.ok(body.length > 20_000, `WebM 数据太少：${body.length}`);
  assert.deepEqual([...body.subarray(0, 4)], [0x1a, 0x45, 0xdf, 0xa3], '应是 EBML/WebM');

  const file = path.join(os.tmpdir(), `cinesync-webm-${process.pid}.webm`);
  fs.writeFileSync(file, body);
  t.after(() => fs.rmSync(file, { force: true }));
  const probe = spawnSync('ffprobe', [
    '-v', 'error', '-select_streams', 'v:0',
    '-show_entries', 'stream=codec_name,height',
    '-of', 'json', file,
  ], { encoding: 'utf8' });
  assert.equal(probe.status, 0, probe.stderr);
  const stream = JSON.parse(probe.stdout).streams[0];
  assert.equal(stream.codec_name, 'vp8');
  assert.equal(stream.height, 480);
});
