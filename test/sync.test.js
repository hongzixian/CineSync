import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  startServer, createUser, createApprovedUser, connect, waitEvent, waitConnect, emitAck,
} from './helpers.js';

test('双人同步：暂停 / 拖动 / 在线人数 / 分享链接 / 关闭房间', async (t) => {
  const srv = await startServer();
  t.after(() => srv.stop());

  const owner = await createUser(srv.base, { username: 'owner', displayName: '房主', password: 'ownerpass' }, { setup: true });
  const bob = await createApprovedUser(srv.base, owner, { username: 'bob', displayName: '鲍勃', password: 'bobpass' });

  fs.writeFileSync(path.join(srv.mediaDir, 'sync-demo.mp4'), Buffer.from('fake video bytes'));
  const scan = await owner.request('/api/media/scan', { method: 'POST' });
  const mediaId = scan.data.items[0].id;
  const created = await owner.request('/api/rooms', { method: 'POST', body: { mediaId, name: '周五电影夜' } });
  assert.equal(created.status, 201);
  const roomId = created.data.room.id;

  const socketA = connect(srv.base, owner.cookie);
  const socketB = connect(srv.base, bob.cookie);
  t.after(() => { socketA.disconnect(); socketB.disconnect(); });
  await Promise.all([waitConnect(socketA), waitConnect(socketB)]);

  const ackA = await emitAck(socketA, 'room:join', { roomId });
  assert.equal(ackA.ok, true);
  assert.equal(ackA.snapshot.playback.paused, true);
  assert.equal(ackA.snapshot.viewers.length, 1);
  assert.equal(ackA.snapshot.room.name, '周五电影夜');
  assert.ok(ackA.snapshot.hls.rungs.length >= 1);

  const viewersOnA = waitEvent(socketA, 'viewers');
  const ackB = await emitAck(socketB, 'room:join', { roomId });
  assert.equal(ackB.ok, true);
  const viewerPayload = await viewersOnA;
  assert.equal(viewerPayload.count, 2);
  assert.deepEqual(viewerPayload.viewers.map((v) => v.name).sort(), ['房主', '鲍勃'].sort());

  const stateOnB = waitEvent(socketB, 'sync:state');
  socketA.emit('sync:play', { roomId, position: 42.5 });
  const played = await stateOnB;
  assert.equal(played.paused, false);
  assert.equal(played.action, 'play');
  assert.equal(played.position, 42.5);
  assert.equal(played.by.name, '房主');

  const stateOnA = waitEvent(socketA, 'sync:state');
  socketB.emit('sync:seek', { roomId, position: 123.456 });
  const seeked = await stateOnA;
  assert.equal(seeked.action, 'seek');
  assert.equal(seeked.position, 123.456);
  assert.equal(seeked.paused, false, '拖动进度不应改变播放状态');

  const pauseOnA = waitEvent(socketA, 'sync:state');
  socketB.emit('sync:pause', { roomId, position: 200 });
  const paused = await pauseOnA;
  assert.equal(paused.paused, true);
  assert.equal(paused.action, 'pause');
  assert.equal(paused.position, 200);

  // 分享链接：第二个账号通过 token 兑换出同一个房间
  const invite = await owner.request(`/api/rooms/${roomId}/invite`, { method: 'POST' });
  const token = invite.data.url.split('/join/')[1];
  const redeemed = await bob.request(`/api/join/${token}`, { method: 'POST' });
  assert.equal(redeemed.data.roomId, roomId);

  // 离开后在线人数实时下降
  const viewersAfterLeave = waitEvent(socketA, 'viewers');
  socketB.disconnect();
  const afterLeave = await viewersAfterLeave;
  assert.equal(afterLeave.count, 1);

  // 重新加入并验证关闭房间广播
  const socketB2 = connect(srv.base, bob.cookie);
  t.after(() => socketB2.disconnect());
  await waitConnect(socketB2);
  await emitAck(socketB2, 'room:join', { roomId });
  const closed = waitEvent(socketB2, 'room:closed');
  await owner.request(`/api/rooms/${roomId}`, { method: 'DELETE' });
  await closed;
});

test('房间人数上限与非法操作保护', async (t) => {
  const srv = await startServer({ roomMaxViewers: 1 });
  t.after(() => srv.stop());

  const owner = await createUser(srv.base, { username: 'owner', displayName: '房主', password: 'ownerpass' }, { setup: true });
  const bob = await createApprovedUser(srv.base, owner, { username: 'bob', displayName: '鲍勃', password: 'bobpass' });
  fs.writeFileSync(path.join(srv.mediaDir, 'limit.mp4'), Buffer.from('x'));
  const scan = await owner.request('/api/media/scan', { method: 'POST' });
  const created = await owner.request('/api/rooms', { method: 'POST', body: { mediaId: scan.data.items[0].id } });
  const roomId = created.data.room.id;

  const socketA = connect(srv.base, owner.cookie);
  const socketB = connect(srv.base, bob.cookie);
  t.after(() => { socketA.disconnect(); socketB.disconnect(); });
  await Promise.all([waitConnect(socketA), waitConnect(socketB)]);
  await emitAck(socketA, 'room:join', { roomId });

  const denied = await emitAck(socketB, 'room:join', { roomId });
  assert.equal(denied.ok, false);
  assert.match(denied.error, /人数已满/);

  // 未加入房间的 socket 发送同步事件应被忽略且不报错
  socketB.emit('sync:seek', { roomId, position: 10 });
  await new Promise((resolve) => setTimeout(resolve, 150));
});
