import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { startServer, client, createUser, createApprovedUser } from './helpers.js';

async function setupWorld(t) {
  const srv = await startServer();
  t.after(() => srv.stop());
  const admin = await createUser(srv.base, { username: 'owner', displayName: '房主', password: 'ownerpass' }, { setup: true });
  fs.writeFileSync(path.join(srv.mediaDir, 'feature-demo.mp4'), Buffer.from('fake video bytes'));
  const scan = await admin.request('/api/media/scan', { method: 'POST' });
  const mediaId = scan.data.items[0].id;
  const room = (await admin.request('/api/rooms', { method: 'POST', body: { mediaId, name: '功能测试房' } })).data.room;
  return { srv, admin, mediaId, room };
}

test('分享码可选择使用人数，历史记录可一键清除，删除房间会让相关码失效', async (t) => {
  const { srv, admin, room } = await setupWorld(t);

  let res = await admin.request('/api/admin/codes', {
    method: 'POST',
    body: { roomId: room.id, expiresInDays: 7, maxUses: 3 },
  });
  assert.equal(res.status, 201);
  const code = res.data.code;
  assert.equal(code.maxUses, 3);
  assert.equal(code.usedCount, 0);

  const guests = [];
  for (let i = 0; i < 3; i += 1) {
    const guest = client(srv.base);
    res = await guest.request('/api/share/redeem', { method: 'POST', body: { code: code.displayCode } });
    assert.equal(res.status, 200, `第 ${i + 1} 个访客应能兑换`);
    assert.equal(res.data.mode, 'guest');
    guests.push(guest);
  }
  const fourth = client(srv.base);
  res = await fourth.request('/api/share/redeem', { method: 'POST', body: { code: code.displayCode } });
  assert.equal(res.status, 409, '超过人数后应拒绝');
  assert.match(res.data.error, /名额/);

  const usedCode = (await admin.request('/api/admin/overview')).data.codes.find((c) => c.id === code.id);
  assert.equal(usedCode.status, 'used');
  assert.equal(usedCode.usedCount, 3);
  assert.equal(usedCode.remainingUses, 0);

  // 一个停用码 + 一个可用码，清除历史只删除已结束的码
  const revoked = (await admin.request('/api/admin/codes', { method: 'POST', body: { roomId: room.id } })).data.code;
  await admin.request(`/api/admin/codes/${revoked.id}`, { method: 'DELETE' });
  const available = (await admin.request('/api/admin/codes', { method: 'POST', body: { roomId: room.id } })).data.code;

  res = await admin.request('/api/admin/codes/clear', { method: 'POST', body: { scope: 'history' } });
  assert.equal(res.status, 200);
  assert.equal(res.data.removed, 2);
  const codes = (await admin.request('/api/admin/overview')).data.codes;
  assert.deepEqual(codes.map((c) => c.id), [available.id], '可用码必须保留');

  // 删除房间：可用码自动失效，绑定该房间的访客会话失效
  res = await admin.request(`/api/rooms/${room.id}`, { method: 'DELETE' });
  assert.equal(res.status, 200);
  res = await admin.request('/api/rooms');
  assert.equal(res.status, 200);
  assert.equal(res.data.rooms.length, 0);
  const afterDelete = (await admin.request('/api/admin/overview')).data.codes.find((c) => c.id === available.id);
  assert.equal(afterDelete.status, 'revoked');
  res = await guests[0].request('/api/me');
  assert.equal(res.status, 401, '房间删除后分享码访客应退出');
});

test('同一账号重复兑换不重复占用名额', async (t) => {
  const { srv, admin, room } = await setupWorld(t);
  const bob = await createApprovedUser(srv.base, admin, { username: 'bob', displayName: '鲍勃', password: 'bobpass' });

  const code = (await admin.request('/api/admin/codes', {
    method: 'POST',
    body: { roomId: room.id, maxUses: 2 },
  })).data.code;

  let res = await bob.request('/api/share/redeem', { method: 'POST', body: { code: code.displayCode } });
  assert.equal(res.status, 200);
  res = await bob.request('/api/share/redeem', { method: 'POST', body: { code: code.displayCode } });
  assert.equal(res.status, 200);
  assert.equal(res.data.reused, true);

  res = await admin.request('/api/admin/overview');
  let view = res.data.codes.find((c) => c.id === code.id);
  assert.equal(view.usedCount, 1, '重复兑换不应增加人数');

  const guest = client(srv.base);
  res = await guest.request('/api/share/redeem', { method: 'POST', body: { code: code.displayCode } });
  assert.equal(res.status, 200);
  res = await admin.request('/api/admin/overview');
  view = res.data.codes.find((c) => c.id === code.id);
  assert.equal(view.usedCount, 2);
  assert.equal(view.status, 'used');

  const third = client(srv.base);
  res = await third.request('/api/share/redeem', { method: 'POST', body: { code: code.displayCode } });
  assert.equal(res.status, 409);
});

test('管理员可编辑首页标题与文字', async (t) => {
  const { srv, admin } = await setupWorld(t);

  let res = await admin.request('/api/site');
  assert.equal(res.status, 200);
  assert.equal(res.data.site.siteTitle, 'CineSync');

  res = await admin.request('/api/admin/site', {
    method: 'PUT',
    body: {
      siteTitle: '我的私人影院',
      siteSubtitle: '家庭放映厅',
      heroEyebrow: '今晚放映',
      heroTitle: '第一行\n第二行',
      heroText: '这是自定义的首页说明。',
    },
  });
  assert.equal(res.status, 200);
  assert.equal(res.data.site.siteTitle, '我的私人影院');

  res = await admin.request('/api/site');
  assert.equal(res.data.site.heroTitle, '第一行\n第二行');
  assert.equal(res.data.site.heroText, '这是自定义的首页说明。');

  res = await admin.request('/api/bootstrap');
  assert.equal(res.data.site.siteTitle, '我的私人影院');

  res = await admin.request('/api/admin/site', { method: 'PUT', body: { siteTitle: '', heroTitle: 'x' } });
  assert.equal(res.status, 400);

  const guest = client(srv.base);
  res = await guest.request('/api/admin/site', { method: 'PUT', body: { siteTitle: 'x', heroTitle: 'x' } });
  assert.equal(res.status, 401);
});

test('同一 IP 连续输错 5 次自动封禁，管理员可解锁', async (t) => {
  const srv = await startServer({ trustProxy: true });
  t.after(() => srv.stop());
  const admin = await createUser(srv.base, { username: 'owner', displayName: '房主', password: 'ownerpass' }, { setup: true });
  await createApprovedUser(srv.base, admin, { username: 'bob', displayName: '鲍勃', password: 'bobpass' });

  const attacker = client(srv.base);
  const ipHeaders = { 'X-Forwarded-For': '203.0.113.9' };
  for (let i = 1; i <= 5; i += 1) {
    const res = await attacker.request('/api/login', {
      method: 'POST',
      headers: ipHeaders,
      body: { username: 'bob', password: 'wrong-password' },
    });
    if (i < 5) {
      assert.equal(res.status, 401, `第 ${i} 次失败应为 401`);
      assert.equal(res.data.remaining, 5 - i);
    } else {
      assert.equal(res.status, 403, '第 5 次失败应自动封禁');
      assert.equal(res.data.code, 'IP_BANNED');
    }
  }

  let res = await attacker.request('/api/login', {
    method: 'POST',
    headers: ipHeaders,
    body: { username: 'bob', password: 'bobpass' },
  });
  assert.equal(res.status, 403, '封禁后正确密码也不能登录');
  assert.equal(res.data.code, 'IP_BANNED');

  const overview = await admin.request('/api/admin/overview');
  assert.equal(overview.data.bans.length, 1);
  const ban = overview.data.bans[0];
  assert.equal(ban.ip, '203.0.113.9');
  assert.equal(ban.failures, 5);

  res = await admin.request(`/api/admin/bans/${ban.id}`, { method: 'DELETE' });
  assert.equal(res.status, 200);
  res = await attacker.request('/api/login', {
    method: 'POST',
    headers: ipHeaders,
    body: { username: 'bob', password: 'bobpass' },
  });
  assert.equal(res.status, 200, '解锁后应可正常登录');

  // 管理员被误封时，用正确密码可自动解锁
  const adminIp = { 'X-Forwarded-For': '203.0.113.10' };
  const adminAttempt = client(srv.base);
  for (let i = 0; i < 5; i += 1) {
    await adminAttempt.request('/api/login', {
      method: 'POST',
      headers: adminIp,
      body: { username: 'owner', password: 'wrong' },
    });
  }
  const adminLogin = client(srv.base);
  res = await adminLogin.request('/api/login', {
    method: 'POST',
    headers: adminIp,
    body: { username: 'owner', password: 'ownerpass' },
  });
  assert.equal(res.status, 200, '管理员正确密码应自动解除本机封禁');
  res = await adminLogin.request('/api/admin/overview');
  assert.equal(res.data.bans.length, 0);
});

test('前端包含密码显示、首页删除房间和文案后台入口', async (t) => {
  const { srv } = await setupWorld(t);
  let res = await fetch(`${srv.base}/app.js`);
  const js = await res.text();
  assert.match(js, /data-toggle-password/);
  assert.match(js, /room-card__delete/);
  assert.match(js, /site-form/);
  assert.match(js, /clear-codes/);
  assert.match(js, /data-unban/);
  assert.match(js, /subtitle-nas/);
  assert.match(js, /subtitle-browser/);
  assert.match(js, /subtitles\/import/);
  assert.match(js, /playback-subtitle-check/);
  assert.match(js, /subtitleCheckMs/);
  assert.match(js, /restartSubtitleTimer/);

  res = await fetch(`${srv.base}/styles.css`);
  const css = await res.text();
  assert.match(css, /\.input-reveal__btn/);
  assert.match(css, /\.room-card__delete/);
  assert.match(css, /\.sb-entry/);
});
