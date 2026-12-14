import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { startServer, client } from './helpers.js';
import { Store } from '../src/store.js';
import { syncEnvAdmin } from '../src/admin-env.js';
import { hashPassword, verifyPassword } from '../src/auth.js';

const silentLogger = { log() {}, warn() {}, error() {} };

function tempStore() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cinesync-admin-env-'));
  return {
    dir,
    store: new Store(path.join(dir, 'store.json')),
    cleanup: () => fs.rmSync(dir, { recursive: true, force: true }),
  };
}

test('环境变量管理员：自动创建、可正常登录并跳过首次初始化', async (t) => {
  const srv = await startServer({
    adminUsername: 'envadmin',
    adminPassword: 'envpass123',
    adminDisplayName: '环境管理员',
    adminStatus: '1',
  });
  t.after(() => srv.stop());
  const c = client(srv.base);

  let res = await c.request('/api/bootstrap');
  assert.equal(res.status, 200);
  assert.equal(res.data.setupRequired, false);
  assert.equal(res.data.adminResetRequired, false);
  assert.equal(res.data.adminReset, null);

  res = await c.request('/api/setup', {
    method: 'POST',
    body: { username: 'other', displayName: 'Other', password: 'secret123' },
  });
  assert.equal(res.status, 409, '已有环境变量管理员时不应重复初始化');

  res = await c.request('/api/login', {
    method: 'POST',
    body: { username: 'envadmin', password: 'envpass123' },
  });
  assert.equal(res.status, 200);
  assert.equal(res.data.user.role, 'admin');
  assert.equal(res.data.user.displayName, '环境管理员');
  assert.equal(res.data.user.status, 'active');

  res = await c.request('/api/admin/overview');
  assert.equal(res.status, 200);
});

test('环境变量管理员：启动时可更新账号、昵称与密码并恢复 active', async () => {
  const tmp = tempStore();
  try {
    await syncEnvAdmin({
      store: tmp.store,
      cfg: {
        adminUsername: 'alpha',
        adminPassword: 'oldpass123',
        adminDisplayName: '旧昵称',
        adminStatus: '1',
      },
      logger: silentLogger,
    });
    let admin = tmp.store.users.find((u) => u.role === 'admin');
    assert.equal(admin.username, 'alpha');
    assert.equal(admin.displayName, '旧昵称');
    assert.ok(await verifyPassword('oldpass123', admin.passwordHash));

    admin.status = 'reset_required';
    admin.envResetDone = true;
    tmp.store.save();

    await syncEnvAdmin({
      store: tmp.store,
      cfg: {
        adminUsername: 'beta',
        adminPassword: 'newpass456',
        adminDisplayName: '新昵称',
        adminStatus: '1',
      },
      logger: silentLogger,
    });
    admin = tmp.store.users.find((u) => u.role === 'admin');
    assert.equal(tmp.store.users.filter((u) => u.role === 'admin').length, 1);
    assert.equal(admin.username, 'beta');
    assert.equal(admin.displayName, '新昵称');
    assert.equal(admin.status, 'active');
    assert.equal(admin.envResetDone, undefined);
    assert.equal(await verifyPassword('oldpass123', admin.passwordHash), false);
    assert.ok(await verifyPassword('newpass456', admin.passwordHash));
  } finally {
    tmp.cleanup();
  }
});

test('USER_ADMIN_STATUS=0：管理员锁定登录，可通过页面重置账号密码', async (t) => {
  const srv = await startServer({
    adminUsername: 'envadmin',
    adminPassword: 'oldpass123',
    adminDisplayName: '原管理员',
    adminStatus: '0',
  });
  t.after(() => srv.stop());
  const c = client(srv.base);

  let res = await c.request('/api/bootstrap');
  assert.equal(res.status, 200);
  assert.equal(res.data.setupRequired, false);
  assert.equal(res.data.adminResetRequired, true);
  assert.deepEqual(res.data.adminReset, { username: 'envadmin', displayName: '原管理员' });

  res = await c.request('/api/login', {
    method: 'POST',
    body: { username: 'envadmin', password: 'oldpass123' },
  });
  assert.equal(res.status, 403);
  assert.equal(res.data.code, 'ADMIN_RESET_REQUIRED');

  res = await c.request('/api/setup', {
    method: 'POST',
    body: { username: 'x2', displayName: 'X', password: 'secret123' },
  });
  assert.equal(res.status, 409);

  res = await c.request('/api/admin/reset', {
    method: 'POST',
    body: { username: 'newadmin', displayName: '新管理员', password: '123' },
  });
  assert.equal(res.status, 400, '新密码过短应被拒绝');

  // 并发重置只允许一次成功
  const a = client(srv.base);
  const b = client(srv.base);
  const [ra, rb] = await Promise.all([
    a.request('/api/admin/reset', {
      method: 'POST',
      body: { username: 'newadmin', displayName: '新管理员', password: 'newpass123' },
    }),
    b.request('/api/admin/reset', {
      method: 'POST',
      body: { username: 'other', displayName: 'Other', password: 'newpass123' },
    }),
  ]);
  assert.deepEqual([ra.status, rb.status].sort(), [200, 409]);
  const winner = ra.status === 200 ? a : b;
  const winnerData = ra.status === 200 ? ra.data : rb.data;
  assert.equal(winnerData.user.role, 'admin');
  assert.equal(winnerData.user.status, 'active');
  assert.equal(winnerData.user.username, 'newadmin');
  assert.ok(winner.cookie.includes('cinesync_sid='), '重置后应自动登录');

  res = await winner.request('/api/bootstrap');
  assert.equal(res.data.adminResetRequired, false);
  assert.equal(res.data.user.username, 'newadmin');

  res = await winner.request('/api/admin/overview');
  assert.equal(res.status, 200);

  const fresh = client(srv.base);
  res = await fresh.request('/api/login', {
    method: 'POST',
    body: { username: 'newadmin', password: 'newpass123' },
  });
  assert.equal(res.status, 200);
  res = await fresh.request('/api/login', {
    method: 'POST',
    body: { username: 'envadmin', password: 'oldpass123' },
  });
  assert.equal(res.status, 401);

  res = await fresh.request('/api/admin/reset', {
    method: 'POST',
    body: { username: 'hack', displayName: 'Hack', password: 'hackpass' },
  });
  assert.equal(res.status, 409, '重置完成后接口应拒绝再次重置');

  const stored = srv.store.users.find((u) => u.role === 'admin');
  assert.equal(stored.status, 'active');
  assert.equal(stored.envResetDone, true);
});

test('USER_ADMIN_STATUS=0：页面重置后同配置重启不会再次锁定', async () => {
  const tmp = tempStore();
  try {
    let result = await syncEnvAdmin({
      store: tmp.store,
      cfg: {
        adminUsername: 'envadmin',
        adminPassword: 'oldpass123',
        adminStatus: '0',
      },
      logger: silentLogger,
    });
    let admin = tmp.store.users.find((u) => u.role === 'admin');
    assert.equal(result.locked, true);
    assert.equal(admin.status, 'reset_required');
    assert.equal(admin.envResetDone, false);

    admin.username = 'freshadmin';
    admin.displayName = '新管理员';
    admin.passwordHash = await hashPassword('freshpass123');
    admin.status = 'active';
    admin.envResetDone = true;
    admin.envResetOverride = true;
    tmp.store.save();

    result = await syncEnvAdmin({
      store: tmp.store,
      cfg: {
        adminUsername: 'envadmin',
        adminPassword: 'oldpass123',
        adminStatus: '0',
      },
      logger: silentLogger,
    });
    admin = tmp.store.users.find((u) => u.role === 'admin');
    assert.equal(result.locked, false);
    assert.equal(admin.status, 'active');
    assert.equal(admin.username, 'freshadmin');
    assert.ok(await verifyPassword('freshpass123', admin.passwordHash));

    // 切回状态 1：未变化的环境变量旧凭据不会覆盖页面刚重置的新密码
    await syncEnvAdmin({
      store: tmp.store,
      cfg: {
        adminUsername: 'envadmin',
        adminPassword: 'oldpass123',
        adminStatus: '1',
      },
      logger: silentLogger,
    });
    admin = tmp.store.users.find((u) => u.role === 'admin');
    assert.equal(admin.envResetDone, undefined);
    assert.equal(admin.status, 'active');
    assert.equal(admin.username, 'freshadmin');
    assert.ok(await verifyPassword('freshpass123', admin.passwordHash));

    // 修改环境变量中的账号密码后再启动，才会用新环境变量接管
    await syncEnvAdmin({
      store: tmp.store,
      cfg: {
        adminUsername: 'envadmin2',
        adminPassword: 'newpass789',
        adminStatus: '1',
      },
      logger: silentLogger,
    });
    admin = tmp.store.users.find((u) => u.role === 'admin');
    assert.equal(admin.username, 'envadmin2');
    assert.ok(await verifyPassword('newpass789', admin.passwordHash));
    assert.equal(admin.envResetOverride, undefined);
  } finally {
    tmp.cleanup();
  }
});
