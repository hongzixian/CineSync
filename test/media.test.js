import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { startServer, client, createUser } from './helpers.js';

test('媒体库：扫描、直连流（Range）、上传', async (t) => {
  const srv = await startServer();
  t.after(() => srv.stop());
  const user = await createUser(srv.base, { username: 'owner', displayName: '房主', password: 'ownerpass' }, { setup: true });

  let res = await client(srv.base).request('/api/media');
  assert.equal(res.status, 401);

  const payload = Buffer.from('0123456789abcdef');
  fs.writeFileSync(path.join(srv.mediaDir, 'range-test.mp4'), payload);
  fs.mkdirSync(path.join(srv.mediaDir, 'movies'), { recursive: true });
  fs.writeFileSync(path.join(srv.mediaDir, 'movies', 'deep.mkv'), Buffer.from('mkv-bytes'));

  res = await user.request('/api/media/scan', { method: 'POST' });
  assert.equal(res.status, 200);
  assert.equal(res.data.items.length, 2);
  const item = res.data.items.find((i) => i.filename === 'range-test.mp4');
  assert.ok(item);
  assert.equal(item.size, payload.length);
  assert.equal(item.directPlay, false, '无法探测的假文件不应判定为可直连');

  res = await fetch(`${srv.base}/api/media/${item.id}/stream`, {
    headers: { Cookie: user.cookie, Range: 'bytes=2-5' },
  });
  assert.equal(res.status, 206);
  assert.equal(res.headers.get('content-range'), `bytes 2-5/${payload.length}`);
  assert.equal(Buffer.from(await res.arrayBuffer()).toString(), '2345');

  res = await fetch(`${srv.base}/api/media/${item.id}/stream`, {
    headers: { Cookie: user.cookie, Range: 'bytes=999-1000' },
  });
  assert.equal(res.status, 416);

  const upload = await user.putRaw(
    '/api/media/upload?filename=uploaded.mp4',
    Buffer.from('uploaded-bytes'),
  );
  assert.equal(upload.status, 201);
  assert.equal(upload.data.item.filename, 'uploaded.mp4');

  res = await user.request('/api/media');
  assert.equal(res.data.items.length, 3);

  res = await user.request(`/api/media/${item.id}/hls`);
  assert.equal(res.status, 200);
  assert.ok(Array.isArray(res.data.rungs));
  assert.equal(res.data.status, 'idle');
  assert.ok(res.data.rungs.every((rung) => rung.status === 'idle'));
});

test('SPA 页面与静态资源', async (t) => {
  const srv = await startServer();
  t.after(() => srv.stop());

  let res = await fetch(`${srv.base}/`);
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.match(html, /CineSync/);
  assert.match(html, /\/app\.js/);
  assert.match(html, /\/vendor\/hls\.min\.js/, '必须引入本地 hls.js');

  res = await fetch(`${srv.base}/app.js`);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type') || '', /javascript/);
  const client = await res.text();
  assert.match(client, /controls__btn--fullscreen/, '手机端必须保留可见的全屏按钮');
  assert.match(client, /fs-exit/, '伪全屏必须有退出按钮');

  res = await fetch(`${srv.base}/styles.css`);
  assert.equal(res.status, 200);
  const css = await res.text();
  assert.match(css, /@media \(hover: none\)[\s\S]*controls__btn--fullscreen/, '触屏设备需显示全屏文字');
  assert.match(css, /@media \(max-width: 360px\)[\s\S]*#back10, #fwd10/, '窄屏需隐藏 ±10 秒按钮避免挤压全屏键');

  res = await fetch(`${srv.base}/vendor/hls.min.js`);
  assert.equal(res.status, 200);
  assert.ok(Number(res.headers.get('content-length') || 0) > 100_000);

  res = await fetch(`${srv.base}/api/not-exists`);
  assert.equal(res.status, 404);

  res = await fetch(`${srv.base}/hls/whatever/index.m3u8`);
  assert.equal(res.status, 401, 'HLS 资源必须登录后访问');
});
