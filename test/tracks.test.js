import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

import { startServer, createUser } from './helpers.js';
import { LiveTranscoder } from '../src/live.js';

const hasFfmpeg = spawnSync('ffmpeg', ['-version'], { encoding: 'utf8', timeout: 10_000 }).status === 0;

function makeMultiTrack(file, workDir) {
  const zh = path.join(workDir, 'zh.srt');
  const en = path.join(workDir, 'en.srt');
  fs.writeFileSync(zh, '1\n00:00:00,500 --> 00:00:02,000\n你好\n');
  fs.writeFileSync(en, '1\n00:00:00,500 --> 00:00:02,000\nhello\n');
  const args = [
    '-y', '-hide_banner', '-loglevel', 'error',
    '-f', 'lavfi', '-i', 'testsrc2=size=320x180:rate=24',
    '-f', 'lavfi', '-i', 'sine=frequency=440',
    '-f', 'lavfi', '-i', 'sine=frequency=880',
    '-i', zh, '-i', en,
    '-t', '3',
    '-map', '0:v', '-map', '1:a', '-map', '2:a', '-map', '3:s', '-map', '4:s',
    '-c:v', 'mpeg4', '-q:v', '5', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '64k',
    '-c:s', 'srt',
    '-metadata:s:a:0', 'language=chi', '-metadata:s:a:0', 'title=国语',
    '-metadata:s:a:1', 'language=eng', '-metadata:s:a:1', 'title=English',
    '-metadata:s:s:0', 'language=chi', '-metadata:s:s:0', 'title=中文字幕',
    '-metadata:s:s:1', 'language=eng',
    file,
  ];
  const result = spawnSync('ffmpeg', args, { encoding: 'utf8', timeout: 120_000 });
  if (result.status !== 0) throw new Error((result.stderr || '').slice(-800));
}

test('解析内嵌音轨/字幕轨并提取为可同步字幕', { skip: !hasFfmpeg && '需要 ffmpeg' }, async (t) => {
  const srv = await startServer();
  t.after(() => srv.stop());
  const admin = await createUser(srv.base, { username: 'owner', displayName: '房主', password: 'ownerpass' }, { setup: true });
  const dir = path.join(srv.mediaDir, 'multi');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'multi.mkv');
  makeMultiTrack(file, dir);

  const scan = await admin.request('/api/media/scan', { method: 'POST' });
  const item = (scan.data.items || []).find((row) => row.relPath === 'multi/multi.mkv');
  assert.ok(item, '应扫描到多轨影片');
  assert.equal(item.audioTracks.length, 2);
  assert.equal(item.audioTracks[0].language, 'chi');
  assert.equal(item.audioTracks[1].title, 'English');
  assert.equal(item.subtitleTracks.length, 2);
  assert.equal(item.subtitleTracks[0].codec, 'subrip');
  assert.equal(item.subtitleTracks[0].text, true);
  assert.equal(item.subtitleTracks[0].title, '中文字幕');

  let res = await admin.request(`/api/media/${item.id}/subtitles/embedded`, {
    method: 'POST',
    body: { streamIndex: item.subtitleTracks[0].index },
  });
  assert.equal(res.status, 201, JSON.stringify(res.data));
  assert.equal(res.data.subtitle.source, 'embedded');
  assert.equal(res.data.subtitle.embeddedIndex, item.subtitleTracks[0].index);
  assert.equal(res.data.subtitle.label, '中文字幕');

  res = await admin.request(`/api/subtitles/${res.data.subtitle.id}/file`);
  assert.equal(res.status, 200);
  assert.match(res.data, /^WEBVTT/);
  assert.match(res.data, /你好/);

  res = await admin.request(`/api/media/${item.id}/subtitles/embedded`, {
    method: 'POST',
    body: { streamIndex: item.subtitleTracks[0].index },
  });
  assert.equal(res.status, 200);
  assert.equal(res.data.reused, true);

  // 图片字幕/非法轨拒绝
  res = await admin.request(`/api/media/${item.id}/subtitles/embedded`, {
    method: 'POST',
    body: { streamIndex: 999 },
  });
  assert.equal(res.status, 404);
});

test('多音轨映射：H.264 视频即使音频不是 AAC 也允许原画封装', () => {
  const live = new LiveTranscoder({ cfg: {}, media: {} });
  assert.equal(live.canCopy({ videoCodec: 'h264', pixFmt: 'yuv420p', audioCodec: 'dts' }), true);
  const track = live.chooseAudioTrack({
    audioTracks: [
      { index: 1, codec: 'aac', default: false },
      { index: 4, codec: 'dts', default: true },
    ],
  }, 1);
  assert.equal(track.index, 1);
});
