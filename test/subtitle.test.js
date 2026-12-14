import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { startServer, client, createUser, createApprovedUser } from './helpers.js';

const SRT = `1\n00:00:01,000 --> 00:00:03,500\n你好，世界\n\n2\n00:00:04,000 --> 00:00:06,000\n第二句\n`;
const ASS = `[Script Info]\nTitle: demo\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\nDialogue: 0,0:00:02.50,0:00:05.00,Default,,0,0,0,,{\\an8}ASS 字幕\\N第二行\n`;

test('字幕：上传 SRT/ASS、列表、读取、侧车扫描与删除', async (t) => {
  const srv = await startServer();
  t.after(() => srv.stop());
  const admin = await createUser(srv.base, { username: 'owner', displayName: '房主', password: 'ownerpass' }, { setup: true });
  fs.writeFileSync(path.join(srv.mediaDir, 'subtitle-demo.mp4'), Buffer.alloc(2048));
  const scan = await admin.request('/api/media/scan', { method: 'POST' });
  assert.equal(scan.status, 200);
  const item = scan.data.items[0];

  let res = await admin.putRaw(`/api/media/${item.id}/subtitles?filename=movie.zh.srt`, Buffer.from(SRT));
  assert.equal(res.status, 201, JSON.stringify(res.data));
  assert.equal(res.data.subtitle.lang, 'zh');
  assert.equal(res.data.subtitle.format, 'srt');
  const srtId = res.data.subtitle.id;

  res = await admin.request(`/api/media/${item.id}/subtitles`);
  assert.equal(res.status, 200);
  assert.equal(res.data.items.length, 1);
  assert.equal(res.data.items[0].label, '中文');

  res = await admin.request(`/api/subtitles/${srtId}/file`);
  assert.equal(res.status, 200);
  assert.match(res.data, /^WEBVTT/);
  assert.match(res.data, /00:00:01\.000 --> 00:00:03\.500/);
  assert.match(res.data, /你好，世界/);

  res = await admin.putRaw(`/api/media/${item.id}/subtitles?filename=movie.ass`, Buffer.from(ASS));
  assert.equal(res.status, 201);
  assert.equal(res.data.subtitle.format, 'ass');
  const assId = res.data.subtitle.id;
  res = await admin.request(`/api/subtitles/${assId}/file`);
  assert.match(res.data, /00:00:02\.500 --> 00:00:05\.000/);
  assert.match(res.data, /ASS 字幕\n第二行/);

  // 侧车字幕扫描（与视频同目录）
  fs.writeFileSync(path.join(srv.mediaDir, 'subtitle-demo.en.srt'), SRT.replace('你好，世界', 'hello'));
  res = await admin.request(`/api/media/${item.id}/subtitles/scan`, { method: 'POST' });
  assert.equal(res.status, 200);
  assert.equal(res.data.imported.length, 1);
  assert.equal(res.data.imported[0].lang, 'en');
  assert.equal(res.data.imported[0].source, 'file');

  // 再次扫描不重复导入
  res = await admin.request(`/api/media/${item.id}/subtitles/scan`, { method: 'POST' });
  assert.equal(res.data.imported.length, 0);

  res = await admin.request(`/api/media/${item.id}/subtitles`);
  assert.equal(res.data.items.length, 3);

  // 非上传者 / 访客权限
  const other = await createApprovedUser(srv.base, admin, { username: 'viewer', displayName: '观众', password: 'viewerpass' });
  res = await other.request(`/api/subtitles/${srtId}`, { method: 'DELETE' });
  assert.equal(res.status, 403);
  res = await admin.request(`/api/subtitles/${srtId}`, { method: 'DELETE' });
  assert.equal(res.status, 200);
  res = await admin.request(`/api/subtitles/${srtId}/file`);
  assert.equal(res.status, 404);

  // 非法格式
  res = await admin.putRaw(`/api/media/${item.id}/subtitles?filename=bad.txt`, Buffer.from('x'));
  assert.equal(res.status, 400);

  // 未登录
  const anon = client(srv.base);
  res = await anon.request(`/api/media/${item.id}/subtitles`);
  assert.equal(res.status, 401);
});

test('字幕：从 NAS 媒体目录浏览并导入', async (t) => {
  const srv = await startServer();
  t.after(() => srv.stop());
  const admin = await createUser(srv.base, { username: 'owner', displayName: '房主', password: 'ownerpass' }, { setup: true });

  const movieDir = path.join(srv.mediaDir, 'films');
  const subDir = path.join(movieDir, 'subs');
  fs.mkdirSync(subDir, { recursive: true });
  fs.writeFileSync(path.join(movieDir, 'movie.mp4'), Buffer.alloc(2048));
  fs.writeFileSync(path.join(movieDir, 'movie.zh.srt'), SRT);
  fs.writeFileSync(path.join(subDir, 'other.en.srt'), SRT.replace('你好，世界', 'hello'));
  fs.writeFileSync(path.join(srv.tmp, 'outside.srt'), SRT);

  const scan = await admin.request('/api/media/scan', { method: 'POST' });
  const item = (scan.data.items || []).find((row) => row.relPath === 'films/movie.mp4');
  assert.ok(item, '应扫描到子目录影片');

  let res = await admin.request(`/api/media/${item.id}/subtitles/browse`);
  assert.equal(res.status, 200);
  assert.equal(res.data.path, 'films', '默认从影片目录开始');
  assert.ok(res.data.entries.some((e) => e.type === 'dir' && e.path === 'films/subs'));
  assert.ok(res.data.entries.some((e) => e.type === 'file' && e.path === 'films/movie.zh.srt'));

  res = await admin.request(`/api/media/${item.id}/subtitles/browse?path=films/subs`);
  assert.equal(res.status, 200);
  assert.equal(res.data.parent, 'films');
  assert.deepEqual(res.data.entries.map((e) => e.name), ['other.en.srt']);

  res = await admin.request(`/api/media/${item.id}/subtitles/import`, {
    method: 'POST',
    body: { path: 'films/subs/other.en.srt' },
  });
  assert.equal(res.status, 201, JSON.stringify(res.data));
  assert.equal(res.data.subtitle.source, 'nas');
  assert.equal(res.data.subtitle.lang, 'en');

  res = await admin.request(`/api/media/${item.id}/subtitles/import`, {
    method: 'POST',
    body: { path: 'films/subs/other.en.srt' },
  });
  assert.equal(res.status, 200);
  assert.equal(res.data.reused, true);

  res = await admin.request(`/api/media/${item.id}/subtitles`);
  assert.equal(res.data.items.length, 1);

  res = await admin.request(`/api/media/${item.id}/subtitles/browse?path=../outside.srt`);
  assert.equal(res.status, 403, '不能越出媒体目录');

  res = await admin.request(`/api/media/${item.id}/subtitles/import`, {
    method: 'POST',
    body: { path: 'films/movie.mp4' },
  });
  assert.equal(res.status, 400, '不能导入非字幕文件');

  const anon = client(srv.base);
  res = await anon.request(`/api/media/${item.id}/subtitles/browse`);
  assert.equal(res.status, 401);
});

test('分享码访客可为绑定放映室选择/上传字幕，但不能越权操作其他影片', async (t) => {
  const srv = await startServer();
  t.after(() => srv.stop());
  const admin = await createUser(srv.base, { username: 'owner', displayName: '房主', password: 'ownerpass' }, { setup: true });
  fs.writeFileSync(path.join(srv.mediaDir, 'guest-sub.mp4'), Buffer.alloc(2048));
  fs.writeFileSync(path.join(srv.mediaDir, 'other-sub.mp4'), Buffer.alloc(2048));
  fs.writeFileSync(path.join(srv.mediaDir, 'guest-sub.zh.srt'), Buffer.from(SRT));
  fs.writeFileSync(path.join(srv.mediaDir, 'other-sub.zh.srt'), Buffer.from(SRT));
  const scan = await admin.request('/api/media/scan', { method: 'POST' });
  const item = scan.data.items.find((row) => row.relPath === 'guest-sub.mp4');
  const other = scan.data.items.find((row) => row.relPath === 'other-sub.mp4');
  const room = (await admin.request('/api/rooms', { method: 'POST', body: { mediaId: item.id, name: '访客字幕房' } })).data.room;
  const code = (await admin.request('/api/admin/codes', { method: 'POST', body: { roomId: room.id } })).data.code;

  const guest = client(srv.base);
  let res = await guest.request('/api/share/redeem', { method: 'POST', body: { code: code.displayCode } });
  assert.equal(res.status, 200);

  // 访客上传本地字幕
  res = await guest.putRaw(`/api/media/${item.id}/subtitles?filename=guest.zh.srt`, Buffer.from(SRT));
  assert.equal(res.status, 201, JSON.stringify(res.data));
  const guestSubId = res.data.subtitle.id;
  assert.equal(res.data.subtitle.uploadedBy, (await guest.request('/api/me')).data.user.id);

  // 访客能浏览当前影片目录，但不能看到同目录下其他影片的字幕
  res = await guest.request(`/api/media/${item.id}/subtitles/browse`);
  assert.equal(res.status, 200);
  assert.equal(res.data.parent, null);
  assert.ok(res.data.entries.some((entry) => entry.name === 'guest-sub.zh.srt'));
  assert.ok(!res.data.entries.some((entry) => entry.name === 'other-sub.zh.srt'));
  assert.ok(!res.data.entries.some((entry) => entry.type === 'dir'));

  res = await guest.request(`/api/media/${item.id}/subtitles/import`, {
    method: 'POST',
    body: { path: 'other-sub.zh.srt' },
  });
  assert.equal(res.status, 403, '访客不能导入其他影片的同目录字幕');

  res = await guest.request(`/api/media/${item.id}/subtitles/import`, {
    method: 'POST',
    body: { path: 'guest-sub.zh.srt' },
  });
  assert.equal(res.status, 201, JSON.stringify(res.data));
  res = await guest.request(`/api/media/${item.id}/subtitles`);
  assert.equal(res.status, 200);
  assert.ok(res.data.items.some((row) => row.id === guestSubId));

  // 访客可以删除自己上传的字幕
  res = await guest.request(`/api/subtitles/${guestSubId}`, { method: 'DELETE' });
  assert.equal(res.status, 200);

  // 管理员上传的字幕，访客不能删除
  res = await admin.putRaw(`/api/media/${item.id}/subtitles?filename=admin.srt`, Buffer.from(SRT));
  assert.equal(res.status, 201);
  const adminSubId = res.data.subtitle.id;
  res = await guest.request(`/api/subtitles/${adminSubId}`, { method: 'DELETE' });
  assert.equal(res.status, 403);

  // 访客可以停止自己的实时流（音轨切换会重建会话）
  res = await guest.request(`/api/media/${item.id}/live`, { method: 'DELETE' });
  assert.equal(res.status, 200);

  // 不能操作其他影片
  res = await guest.putRaw(`/api/media/${other.id}/subtitles?filename=evil.srt`, Buffer.from(SRT));
  assert.equal(res.status, 403);
  res = await guest.request(`/api/media/${other.id}/subtitles/browse`);
  assert.equal(res.status, 403);
});
