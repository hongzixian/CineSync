import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { startServer, client, createUser, createApprovedUser } from './helpers.js';

test('初始化：首次进入必须创建管理员账号', async (t) => {
  const srv = await startServer();
  t.after(() => srv.stop());
  const c = client(srv.base);

  let res = await c.request('/api/bootstrap');
  assert.equal(res.status, 200);
  assert.equal(res.data.setupRequired, true);
  assert.equal(res.data.user, null);

  res = await c.request('/api/setup', { method: 'POST', body: { username: 'a', displayName: 'A', password: '123' } });
  assert.equal(res.status, 400, '密码太短应被拒绝');

  res = await c.request('/api/setup', { method: 'POST', body: { username: 'alice', displayName: '爱丽丝', password: 'secret123' } });
  assert.equal(res.status, 201);
  assert.equal(res.data.user.username, 'alice');
  assert.equal(res.data.user.role, 'admin');
  assert.ok(c.cookie.includes('cinesync_sid='), '应下发会话 Cookie');

  res = await c.request('/api/bootstrap');
  assert.equal(res.data.setupRequired, false);
  assert.equal(res.data.user.displayName, '爱丽丝');

  res = await c.request('/api/setup', { method: 'POST', body: { username: 'bob2', displayName: 'B', password: 'secret123' } });
  assert.equal(res.status, 409, '重复初始化应被拒绝');
});

test('注册需管理员审核，审核通过后才能登录', async (t) => {
  const srv = await startServer();
  t.after(() => srv.stop());
  const admin = await createUser(srv.base, { username: 'owner', displayName: '房主', password: 'ownerpass' }, { setup: true });

  const bob = client(srv.base);
  let res = await bob.request('/api/media');
  assert.equal(res.status, 401, '未登录访问受保护接口应 401');

  res = await bob.request('/api/register', { method: 'POST', body: { username: 'bob', displayName: '鲍勃', password: 'bobpass' } });
  assert.equal(res.status, 202);
  assert.equal(res.data.pending, true);
  assert.equal(bob.cookie, '', '注册后不应自动登录');

  res = await bob.request('/api/login', { method: 'POST', body: { username: 'bob', password: 'bobpass' } });
  assert.equal(res.status, 403);
  assert.equal(res.data.code, 'PENDING');

  res = await admin.request('/api/admin/overview');
  assert.equal(res.status, 200);
  assert.equal(res.data.pendingUsers.length, 1);
  assert.equal(res.data.pendingUsers[0].username, 'bob');
  assert.equal(res.data.cache.ttlHours, 168);
  assert.equal(res.data.cache.dirs, 0);
  const pendingId = res.data.pendingUsers[0].id;

  res = await admin.request('/api/admin/cache/sweep', { method: 'POST' });
  assert.equal(res.status, 200);
  assert.equal(res.data.removed, 0);

  // 未审核账号不能访问管理接口
  res = await bob.request('/api/admin/overview');
  assert.equal(res.status, 401);

  res = await admin.request(`/api/admin/users/${pendingId}/approve`, { method: 'POST' });
  assert.equal(res.status, 200);

  res = await bob.request('/api/login', { method: 'POST', body: { username: 'bob', password: 'bobpass' } });
  assert.equal(res.status, 200);

  res = await bob.request('/api/me');
  assert.equal(res.status, 200);
  assert.equal(res.data.user.username, 'bob');
  assert.equal(res.data.user.status, 'active');

  // 普通成员不能访问管理接口
  res = await bob.request('/api/admin/overview');
  assert.equal(res.status, 403);
  res = await bob.request('/api/admin/cache/sweep', { method: 'POST' });
  assert.equal(res.status, 403);

  res = await bob.request('/api/logout', { method: 'POST' });
  assert.equal(res.status, 200);
  res = await bob.request('/api/me');
  assert.equal(res.status, 401);

  // 用户名大小写不敏感 + 不允许重复
  res = await admin.request('/api/register', { method: 'POST', body: { username: 'BOB', displayName: '另一个', password: 'x123456' } });
  assert.equal(res.status, 409);
});

test('房间、分享链接与权限', async (t) => {
  const srv = await startServer();
  t.after(() => srv.stop());
  const owner = await createUser(srv.base, { username: 'owner', displayName: '房主', password: 'ownerpass' }, { setup: true });
  const bob = await createApprovedUser(srv.base, owner, { username: 'bob', displayName: '鲍勃', password: 'bobpass' });

  fs.writeFileSync(path.join(srv.mediaDir, 'demo.mp4'), Buffer.from('fake video bytes'));
  const scan = await owner.request('/api/media/scan', { method: 'POST' });
  assert.equal(scan.status, 200);
  assert.equal(scan.data.items.length, 1);
  const mediaId = scan.data.items[0].id;

  let res = await owner.request('/api/rooms', { method: 'POST', body: { mediaId } });
  assert.equal(res.status, 201);
  const room = res.data.room;
  assert.equal(room.ownerName, '房主');
  assert.ok(room.name.includes('demo') || room.name.length > 0);

  res = await owner.request('/api/rooms');
  assert.equal(res.data.rooms.length, 1);

  res = await owner.request(`/api/rooms/${room.id}/invite`, { method: 'POST' });
  assert.equal(res.status, 200);
  assert.ok(res.data.url.includes('/join/'));
  const token = res.data.url.split('/join/')[1];

  res = await bob.request(`/api/join/${token}`, { method: 'POST' });
  assert.equal(res.status, 200);
  assert.equal(res.data.roomId, room.id);

  res = await bob.request(`/api/join/not-a-token`, { method: 'POST' });
  assert.equal(res.status, 404);

  res = await bob.request(`/api/rooms/${room.id}`, { method: 'DELETE' });
  assert.equal(res.status, 403);

  res = await owner.request(`/api/rooms/${room.id}`, { method: 'DELETE' });
  assert.equal(res.status, 200);

  res = await owner.request(`/api/rooms/${room.id}`);
  assert.equal(res.status, 404);
});
