import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  startServer, client, createUser, createApprovedUser,
  connect, waitConnect, emitAck,
} from './helpers.js';

async function setupWorld(t) {
  const srv = await startServer();
  t.after(() => srv.stop());
  const admin = await createUser(srv.base, { username: 'owner', displayName: '房主', password: 'ownerpass' }, { setup: true });
  fs.writeFileSync(path.join(srv.mediaDir, 'share-demo.mp4'), Buffer.from('fake video bytes'));
  const scan = await admin.request('/api/media/scan', { method: 'POST' });
  const mediaId = scan.data.items[0].id;
  const roomA = (await admin.request('/api/rooms', { method: 'POST', body: { mediaId, name: '分享码放映室' } })).data.room;
  const roomB = (await admin.request('/api/rooms', { method: 'POST', body: { mediaId, name: '其他房间' } })).data.room;
  return { srv, admin, mediaId, roomA, roomB };
}

test('管理员创建分享码，默认一人观看', async (t) => {
  const { srv, admin, roomA, roomB } = await setupWorld(t);

  let res = await admin.request('/api/admin/codes', { method: 'POST', body: { roomId: roomA.id, expiresInDays: 7 } });
  assert.equal(res.status, 201);
  const code = res.data.code;
  assert.match(code.displayCode, /^\d{5}$/);

  // 必须是 5 位数字
  let bad = await admin.request('/api/share/redeem', { method: 'POST', body: { code: '1234' } });
  assert.equal(bad.status, 400);
  bad = await admin.request('/api/share/redeem', { method: 'POST', body: { code: 'ABCDE' } });
  assert.equal(bad.status, 400);

  // 非管理员不能创建分享码
  const bob = await createApprovedUser(srv.base, admin, { username: 'bob', displayName: '鲍勃', password: 'bobpass' });
  res = await bob.request('/api/admin/codes', { method: 'POST', body: { roomId: roomA.id } });
  assert.equal(res.status, 403);

  // 访客凭码兑换：获得 guest 会话
  const guest = client(srv.base);
  res = await guest.request('/api/share/redeem', { method: 'POST', body: { code: code.displayCode } });
  assert.equal(res.status, 200);
  assert.equal(res.data.mode, 'guest');
  assert.equal(res.data.roomId, roomA.id);
  assert.ok(guest.cookie.includes('cinesync_sid='));

  res = await guest.request('/api/me');
  assert.equal(res.status, 200);
  assert.equal(res.data.user.role, 'guest');
  assert.equal(res.data.user.guestRoomId, roomA.id);

  // 访客只能看绑定房间
  res = await guest.request('/api/rooms');
  assert.equal(res.status, 200);
  assert.deepEqual(res.data.rooms.map((r) => r.id), [roomA.id]);

  res = await guest.request(`/api/rooms/${roomA.id}`);
  assert.equal(res.status, 200);

  res = await guest.request(`/api/rooms/${roomB.id}`);
  assert.equal(res.status, 403);

  res = await guest.request('/api/media');
  assert.equal(res.status, 403, '访客不能浏览媒体库');

  res = await guest.request('/api/rooms', { method: 'POST', body: { mediaId: 'x', name: 'x' } });
  assert.equal(res.status, 403);

  res = await guest.request(`/api/rooms/${roomA.id}/invite`, { method: 'POST' });
  assert.equal(res.status, 403);

  // 访客 socket 只能进入绑定房间
  const guestSocket = connect(srv.base, guest.cookie);
  t.after(() => guestSocket.disconnect());
  await waitConnect(guestSocket);
  const joinA = await emitAck(guestSocket, 'room:join', { roomId: roomA.id });
  assert.equal(joinA.ok, true);
  const joinB = await emitAck(guestSocket, 'room:join', { roomId: roomB.id });
  assert.equal(joinB.ok, false);
  assert.match(joinB.error, /分享码/);

  // 同一个码不能给第二个人
  const guest2 = client(srv.base);
  res = await guest2.request('/api/share/redeem', { method: 'POST', body: { code: code.displayCode } });
  assert.equal(res.status, 409);

  // 已登录的已审核账号也可以兑换，绑定到账号
  const code2 = (await admin.request('/api/admin/codes', { method: 'POST', body: { roomId: roomA.id } })).data.code;
  res = await bob.request('/api/share/redeem', { method: 'POST', body: { code: code2.code } });
  assert.equal(res.status, 200);
  assert.equal(res.data.mode, 'user');
  res = await bob.request(`/api/rooms/${roomA.id}`);
  assert.equal(res.status, 200);

  // 已使用的码不能再次兑换
  res = await guest2.request('/api/share/redeem', { method: 'POST', body: { code: code2.code } });
  assert.equal(res.status, 409);

  // 管理员停用已使用分享码 -> 访客会话失效
  res = await admin.request(`/api/admin/codes/${code.id}`, { method: 'DELETE' });
  assert.equal(res.status, 200);
  res = await guest.request('/api/me');
  assert.equal(res.status, 401, '停用后访客会话应失效');
});

test('未使用/过期分享码与权限边界', async (t) => {
  const { srv, admin, roomA } = await setupWorld(t);

  // 停用未使用的码
  const created = (await admin.request('/api/admin/codes', { method: 'POST', body: { roomId: roomA.id } })).data.code;
  let res = await admin.request(`/api/admin/codes/${created.id}`, { method: 'DELETE' });
  assert.equal(res.status, 200);
  const guest = client(srv.base);
  res = await guest.request('/api/share/redeem', { method: 'POST', body: { code: created.displayCode } });
  assert.equal(res.status, 410);

  // 无效码
  res = await guest.request('/api/share/redeem', { method: 'POST', body: { code: '99999' } });
  assert.equal(res.status, 404);

  // 未登录访问管理接口
  res = await guest.request('/api/admin/overview');
  assert.equal(res.status, 401);

  // 房间不存在时不能创建分享码
  res = await admin.request('/api/admin/codes', { method: 'POST', body: { roomId: 'nope' } });
  assert.equal(res.status, 400);
});

test('分享码超过 20 条时自动清理最旧历史，可用码保留', async (t) => {
  const { admin, roomA } = await setupWorld(t);
  const created = [];
  for (let i = 0; i < 21; i += 1) {
    const res = await admin.request('/api/admin/codes', {
      method: 'POST',
      body: { roomId: roomA.id, expiresInDays: 7, maxUses: 1 },
    });
    assert.equal(res.status, 201);
    created.push(res.data.code);
  }

  // 21 条全可用：没有历史可清理，不删除任何可用码
  const allAvailable = await admin.request('/api/admin/overview');
  assert.equal(allAvailable.data.codes.length, 21);

  // 停用最早的 5 条，制造历史记录
  for (const code of created.slice(0, 5)) {
    const res = await admin.request(`/api/admin/codes/${code.id}`, { method: 'DELETE' });
    assert.equal(res.status, 200);
  }

  // 再创建 1 条：总数 22，自动删除最旧的 2 条历史，保留全部可用码
  const res = await admin.request('/api/admin/codes', {
    method: 'POST',
    body: { roomId: roomA.id, expiresInDays: 7, maxUses: 1 },
  });
  assert.equal(res.status, 201);
  assert.equal(res.data.pruned, 2);

  const overview = await admin.request('/api/admin/overview');
  const ids = overview.data.codes.map((code) => code.id);
  assert.equal(ids.length, 20);
  assert.ok(!ids.includes(created[0].id));
  assert.ok(!ids.includes(created[1].id));
  assert.ok(ids.includes(created[2].id));
  assert.ok(ids.includes(res.data.code.id));
  assert.equal(overview.data.codes.filter((code) => code.status === 'available').length, 17);
});
