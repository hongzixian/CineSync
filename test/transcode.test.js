import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import {
  startServer, createUser, ffmpegHasLibx264, makeVideo, waitFor,
} from './helpers.js';

const hasX264 = ffmpegHasLibx264();

test('HLS 阶梯转码：480p / 720p 生成、可播放与清理', { timeout: 180_000, skip: hasX264 ? false : '当前环境缺少 libx264，转码测试在容器内运行' }, async (t) => {
  const srv = await startServer({
    transcodeEnabled: true,
    hlsMaxHeight: 720,
    hlsSegmentSeconds: 1,
    transcodePreset: 'ultrafast',
  });
  t.after(() => srv.stop());

  const user = await createUser(srv.base, { username: 'owner', displayName: '房主', password: 'ownerpass' }, { setup: true });
  makeVideo(path.join(srv.mediaDir, 'transcode-demo.mp4'), { width: 1280, height: 720, seconds: 2 });

  const scan = await user.request('/api/media/scan', { method: 'POST' });
  assert.equal(scan.data.items.length, 1);
  const item = scan.data.items[0];
  assert.equal(item.height, 720);
  assert.equal(item.directPlay, true, 'H.264 + AAC 的 MP4 应支持原画直连');

  const started = await user.request(`/api/media/${item.id}/hls/start`, { method: 'POST' });
  assert.equal(started.status, 200);
  assert.deepEqual(started.data.rungs.map((r) => r.height), [480, 720]);

  const finalState = await waitFor(async () => {
    const res = await user.request(`/api/media/${item.id}/hls`);
    const state = res.data;
    if (state.status === 'error' || state.status === 'partial' || state.status === 'done') return state;
    return null;
  }, { timeoutMs: 150_000, intervalMs: 500 });

  assert.equal(finalState.status, 'done', `转码失败：${finalState.error || ''}`);
  assert.deepEqual(finalState.readyHeights, [480, 720]);

  const dir = path.join(srv.dataDir, 'transcodes', item.id);
  for (const height of [480, 720]) {
    const playlist = path.join(dir, String(height), 'index.m3u8');
    assert.ok(fs.existsSync(playlist), `${height}p 播放列表应存在`);
    const text = fs.readFileSync(playlist, 'utf8');
    assert.match(text, /#EXTM3U/);
    assert.match(text, /#EXT-X-ENDLIST/, 'VOD 播放列表应以 ENDLIST 结束');
    assert.ok(fs.existsSync(path.join(dir, String(height), 'seg_00000.ts')));
  }

  const playlistUrl = `/hls/${item.id}/480/index.m3u8`;
  let res = await fetch(`${srv.base}${playlistUrl}`, { headers: { Cookie: user.cookie } });
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type') || '', /mpegurl/);
  assert.match(await res.text(), /#EXTM3U/);

  res = await fetch(`${srv.base}/hls/${item.id}/480/seg_00000.ts`, { headers: { Cookie: user.cookie } });
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type') || '', /mp2t/);

  const segPath = path.join(dir, '480', 'seg_00000.ts');
  const probe = spawnSync('ffprobe', [
    '-v', 'error', '-select_streams', 'v:0',
    '-show_entries', 'stream=width,height',
    '-of', 'json', segPath,
  ], { encoding: 'utf8' });
  assert.equal(probe.status, 0, probe.stderr);
  const info = JSON.parse(probe.stdout);
  assert.equal(info.streams[0].height, 480);
  assert.ok(info.streams[0].width <= 854);

  // 幂等：再次 start 不应重置已完成的任务
  const again = await user.request(`/api/media/${item.id}/hls/start`, { method: 'POST' });
  assert.equal(again.data.status, 'done');

  const removed = await user.request(`/api/media/${item.id}/hls`, { method: 'DELETE' });
  assert.equal(removed.status, 200);
  assert.equal(fs.existsSync(dir), false, '清理后转码目录应被删除');
});

test('转码关闭时优雅降级', { skip: hasX264 ? false : '需要 ffmpeg' }, async (t) => {
  const srv = await startServer({ transcodeEnabled: false });
  t.after(() => srv.stop());
  const user = await createUser(srv.base, { username: 'owner', displayName: '房主', password: 'ownerpass' }, { setup: true });
  makeVideo(path.join(srv.mediaDir, 'no-transcode.mp4'), { width: 640, height: 360, seconds: 1 });
  const scan = await user.request('/api/media/scan', { method: 'POST' });
  const item = scan.data.items[0];
  const res = await user.request(`/api/media/${item.id}/hls/start`, { method: 'POST' });
  assert.equal(res.status, 400);
  assert.match(res.data.error, /关闭/);
});
