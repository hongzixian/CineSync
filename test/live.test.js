import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

import {
  startServer, client, createUser, createApprovedUser, makeVideo, waitFor, ffmpegHasLibx264,
} from './helpers.js';

const hasX264 = ffmpegHasLibx264();

test('实时转码：从指定进度起流、EVENT 播放列表、权限与停止', {
  timeout: 180_000,
  skip: hasX264 ? false : '当前环境缺少 libx264，实时转码测试在容器内运行',
}, async (t) => {
  const srv = await startServer({
    transcodeEnabled: true,
    transcodeMode: 'live',
    hlsMaxHeight: 720,
    liveSegmentSeconds: 1,
    transcodePreset: 'ultrafast',
    transcodeCrf: 30,
  });
  t.after(() => srv.stop());

  const admin = await createUser(srv.base, { username: 'owner', displayName: '房主', password: 'ownerpass' }, { setup: true });
  const other = await createApprovedUser(srv.base, admin, { username: 'viewer', displayName: '观众', password: 'viewerpass' });
  makeVideo(path.join(srv.mediaDir, 'live-demo.mp4'), { width: 1280, height: 720, seconds: 6 });

  const scan = await admin.request('/api/media/scan', { method: 'POST' });
  assert.equal(scan.data.items.length, 1);
  const item = scan.data.items[0];

  const vodStart = await admin.request(`/api/media/${item.id}/hls/start`, { method: 'POST' });
  assert.equal(vodStart.status, 400, 'live 模式应拒绝整片预转码');

  const started = await admin.request(`/api/media/${item.id}/live`, {
    method: 'POST',
    body: { position: 1.5, height: 480 },
  });
  assert.equal(started.status, 201, JSON.stringify(started.data));
  assert.equal(started.data.base, 1.5);
  assert.equal(started.data.height, 480);
  assert.deepEqual(started.data.live.heights, [480, 720]);
  assert.equal(started.data.live.defaultHeight, 720);
  const url = started.data.url;
  const sessionId = started.data.sessionId;

  const playlist = await waitFor(async () => {
    const res = await admin.request(url);
    return res.status === 200 && /#EXTM3U/.test(res.data) ? res.data : null;
  }, { timeoutMs: 30_000, intervalMs: 200 });
  assert.match(playlist, /#EXT-X-PLAYLIST-TYPE:EVENT/);
  assert.match(playlist, /\.ts/);

  const firstSeg = playlist.split('\n').find((line) => line.trim().endsWith('.ts'));
  assert.ok(firstSeg, '播放列表里应有切片');
  const segRes = await fetch(`${srv.base}/live/${sessionId}/${firstSeg.trim()}`, {
    headers: { Cookie: admin.cookie },
  });
  assert.equal(segRes.status, 200);
  const segPath = path.join(srv.dataDir, 'live', sessionId, firstSeg.trim());
  assert.ok(fs.existsSync(segPath));
  const probe = spawnSync('ffprobe', [
    '-v', 'error', '-select_streams', 'v:0',
    '-show_entries', 'stream=height',
    '-of', 'json', segPath,
  ], { encoding: 'utf8' });
  assert.equal(probe.status, 0, probe.stderr);
  assert.equal(JSON.parse(probe.stdout).streams[0].height, 480);

  // 其他账户不能偷看别人的实时流
  const forbidden = await other.request(`/live/${sessionId}/index.m3u8`);
  assert.equal(forbidden.status, 403);

  // 同一个用户重新起流会替换旧会话
  const restarted = await admin.request(`/api/media/${item.id}/live`, {
    method: 'POST',
    body: { position: 2, height: 720 },
  });
  assert.equal(restarted.status, 201);
  assert.notEqual(restarted.data.sessionId, sessionId);
  assert.equal(restarted.data.height, 720);
  const oldPlaylist = await admin.request(url);
  assert.equal(oldPlaylist.status, 404);

  const removed = await admin.request(`/api/media/${item.id}/live`, { method: 'DELETE' });
  assert.equal(removed.status, 200);
  const gone = await admin.request(restarted.data.url);
  assert.equal(gone.status, 404);

  // 房间不会因为切到 live 模式而偷偷预转码
  const room = await admin.request('/api/rooms', { method: 'POST', body: { mediaId: item.id } });
  assert.equal(room.status, 201);
  await new Promise((resolve) => setTimeout(resolve, 300));
  assert.equal(fs.existsSync(path.join(srv.dataDir, 'transcodes', item.id)), false, 'live 模式不应预转码');
  const roomInfo = await admin.request(`/api/rooms/${room.data.room.id}`);
  assert.deepEqual(roomInfo.data.live.heights, [480, 720]);
  assert.equal(roomInfo.data.hls, null);
});

test('H.264/AAC 原画直接封装：不重新编码、播放列表可用', {
  timeout: 120_000,
  skip: hasX264 ? false : '当前环境缺少 libx264，复制封装测试在容器内运行',
}, async (t) => {
  const srv = await startServer({
    transcodeEnabled: true,
    transcodeMode: 'live',
    hlsMaxHeight: 720,
    liveSegmentSeconds: 1,
    transcodePreset: 'ultrafast',
  });
  t.after(() => srv.stop());
  const user = await createUser(srv.base, { username: 'owner', displayName: '房主', password: 'ownerpass' }, { setup: true });
  makeVideo(path.join(srv.mediaDir, 'copy-demo.mp4'), { width: 1280, height: 720, seconds: 6 });
  const scan = await user.request('/api/media/scan', { method: 'POST' });
  const item = scan.data.items[0];
  assert.equal(item.videoCodec, 'h264');
  assert.equal(item.audioCodec, 'aac');

  const started = await user.request(`/api/media/${item.id}/live`, {
    method: 'POST',
    body: { position: 1, height: 720, copy: true },
  });
  assert.equal(started.status, 201, JSON.stringify(started.data));
  assert.equal(started.data.copy, true);
  assert.equal(started.data.height, 720);
  const playlist = await waitFor(async () => {
    const res = await user.request(started.data.url);
    return res.status === 200 && /#EXTM3U/.test(res.data) ? res.data : null;
  }, { timeoutMs: 20_000, intervalMs: 200 });
  assert.match(playlist, /\.ts/);
  await user.request(`/api/media/${item.id}/live`, { method: 'DELETE' });
});
