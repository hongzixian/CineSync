import crypto from 'node:crypto';

import {
  hashPassword,
  verifyPassword,
  validateUsername,
  validateDisplayName,
  validatePassword,
} from './auth.js';

/**
 * Parse USER_ADMIN_STATUS. Anything other than "0" means the admin account is
 * in its normal active state. The value "0" puts the admin account into the
 * forgot-password / reset-required state.
 */
export function normalizeAdminStatus(value) {
  return String(value ?? '').trim() === '0' ? '0' : '1';
}

function validateEnvCredentials(cfg, warn) {
  const rawUsername = String(cfg?.adminUsername ?? '').trim();
  const rawPassword = String(cfg?.adminPassword ?? '');
  const rawDisplayName = String(cfg?.adminDisplayName ?? '').trim();
  let username = null;
  let password = null;
  let displayName = null;

  if (rawUsername) {
    const result = validateUsername(rawUsername);
    if (result.ok) username = result.value;
    else warn(`USER_ADMIN_USERNAME 无效：${result.error}`);
  }
  if (rawPassword) {
    const result = validatePassword(rawPassword);
    if (result.ok) password = result.value;
    else warn(`USER_ADMIN_PASSWORD 无效：${result.error}`);
  }
  if (rawDisplayName) {
    const result = validateDisplayName(rawDisplayName);
    if (result.ok) displayName = result.value;
    else warn(`USER_ADMIN_DISPLAY_NAME 无效：${result.error}`);
  }
  return {
    rawUsername,
    rawPassword,
    rawDisplayName,
    username,
    password,
    displayName,
  };
}

/**
 * Sync the single admin account from deployment environment variables.
 *
 * USER_ADMIN_STATUS=1:
 *   - Creates an admin when none exists and both username & password are valid.
 *   - Updates an existing admin's username / display name / password from the
 *     environment and makes sure the account is active.
 *
 * USER_ADMIN_STATUS=0:
 *   - Puts the admin account into `reset_required` so nobody can log in with
 *     the forgotten password; the web UI then collects a new account/password.
 *   - Once the reset has been completed (`envResetDone`), restarting the
 *     container with the same status=0 keeps the reset account active instead
 *     of locking it again.
 */
export async function syncEnvAdmin({ store, cfg, logger = console } = {}) {
  const status = normalizeAdminStatus(cfg?.adminStatus);
  const warnings = [];
  const warn = (message) => {
    warnings.push(message);
    logger?.warn?.(`[admin-env] ${message}`);
  };
  const info = (message) => logger?.log?.(`[admin-env] ${message}`);

  let admin = store.users.find((row) => row.role === 'admin') || null;
  let changed = false;
  let created = false;
  let updated = false;
  let locked = false;

  const captureEnvBaseline = async (target, creds) => {
    if (!creds.username && !creds.password && !creds.displayName) return false;
    const next = { ...(target.envBaseline || {}) };
    if (creds.username) next.username = creds.username;
    if (creds.displayName) next.displayName = creds.displayName;
    if (creds.password) {
      const sameBaseline = next.passwordHash
        ? await verifyPassword(creds.password, next.passwordHash)
        : false;
      if (!sameBaseline) {
        const sameCurrent = target.passwordHash
          ? await verifyPassword(creds.password, target.passwordHash)
          : false;
        next.passwordHash = sameCurrent ? target.passwordHash : await hashPassword(creds.password);
      }
    }
    if (JSON.stringify(next) === JSON.stringify(target.envBaseline || null)) return false;
    target.envBaseline = next;
    return true;
  };

  if (status === '0') {
    if (admin) {
      if (admin.envResetDone === true) {
        if (admin.status !== 'active') {
          admin.status = 'active';
          store.save();
          changed = true;
        }
        return { status, adminId: admin.id, changed, created, updated, locked, warnings };
      }
      let touched = false;
      if (admin.status !== 'reset_required') {
        admin.status = 'reset_required';
        admin.resetRequestedAt = new Date().toISOString();
        touched = true;
        locked = true;
      }
      const creds = validateEnvCredentials(cfg, warn);
      if (await captureEnvBaseline(admin, creds)) touched = true;
      if (touched) {
        changed = true;
        store.save();
      }
      if (locked) {
        info('管理员账号已进入忘记密码状态（USER_ADMIN_STATUS=0），请通过页面重新设置账号与密码');
      }
      return { status, adminId: admin.id, changed, created, updated, locked, warnings };
    }

    const creds = validateEnvCredentials(cfg, warn);
    if (creds.username && creds.password) {
      const conflict = store.findUserByUsername(creds.username);
      if (conflict) {
        warn(`USER_ADMIN_USERNAME 与已有账号冲突，无法创建管理员账号 ${creds.username}`);
      } else {
        const now = new Date().toISOString();
        const passwordHash = await hashPassword(creds.password);
        const displayName = creds.displayName || creds.username;
        admin = {
          id: crypto.randomUUID(),
          username: creds.username,
          displayName,
          passwordHash,
          role: 'admin',
          status: 'reset_required',
          envResetDone: false,
          envBaseline: {
            username: creds.username,
            displayName,
            passwordHash,
          },
          resetRequestedAt: now,
          createdAt: now,
        };
        store.addUser(admin);
        changed = true;
        created = true;
        locked = true;
        info('已根据环境变量创建管理员账号并进入重置密码状态');
      }
    } else if (creds.rawUsername || creds.rawPassword) {
      warn('USER_ADMIN_STATUS=0 且未同时提供有效的管理员账号与密码，保持首次初始化向导');
    }
    return { status, adminId: admin?.id || null, changed, created, updated, locked, warnings };
  }

  // status === '1'
  if (admin) {
    let touched = false;
    if (admin.envResetDone) {
      delete admin.envResetDone;
      touched = true;
    }
    if (admin.resetRequestedAt) {
      delete admin.resetRequestedAt;
      touched = true;
    }
    if (admin.status !== 'active') {
      admin.status = 'active';
      touched = true;
    }

    const creds = validateEnvCredentials(cfg, warn);
    const baseline = admin.envBaseline || null;
    const envUsernameChanged = Boolean(
      creds.username && (!baseline?.username || baseline.username !== creds.username),
    );
    const envDisplayChanged = Boolean(
      creds.displayName && (!baseline?.displayName || baseline.displayName !== creds.displayName),
    );
    const envPasswordChanged = creds.password
      ? (!baseline?.passwordHash || !(await verifyPassword(creds.password, baseline.passwordHash)))
      : false;
    const preserveReset = admin.envResetOverride === true;

    if ((!preserveReset || envUsernameChanged) && creds.username && creds.username !== admin.username) {
      const conflict = store.users.find((row) => (
        row !== admin && row.username.toLowerCase() === creds.username.toLowerCase()
      ));
      if (conflict) warn(`USER_ADMIN_USERNAME 与已有账号冲突，保留原管理员账号 ${admin.username}`);
      else {
        admin.username = creds.username;
        touched = true;
        updated = true;
      }
    }
    if ((!preserveReset || envDisplayChanged) && creds.displayName && creds.displayName !== admin.displayName) {
      admin.displayName = creds.displayName;
      touched = true;
      updated = true;
    }
    if ((!preserveReset || envPasswordChanged) && creds.password) {
      const same = await verifyPassword(creds.password, admin.passwordHash);
      if (!same) {
        admin.passwordHash = await hashPassword(creds.password);
        touched = true;
        updated = true;
      }
    }
    if (await captureEnvBaseline(admin, creds)) {
      touched = true;
      updated = true;
    }
    if (preserveReset && (envUsernameChanged || envDisplayChanged || envPasswordChanged)) {
      delete admin.envResetOverride;
      touched = true;
      updated = true;
    }
    if (touched) {
      store.save();
      changed = true;
      info('已应用环境变量中的管理员账号设置');
    }
    return { status, adminId: admin.id, changed, created, updated, locked, warnings };
  }

  const creds = validateEnvCredentials(cfg, warn);
  if (creds.username && creds.password) {
    const conflict = store.findUserByUsername(creds.username);
    if (conflict) {
      warn(`USER_ADMIN_USERNAME 与已有账号冲突，无法创建管理员账号 ${creds.username}`);
    } else {
      const now = new Date().toISOString();
      const passwordHash = await hashPassword(creds.password);
      const displayName = creds.displayName || creds.username;
      admin = {
        id: crypto.randomUUID(),
        username: creds.username,
        displayName,
        passwordHash,
        role: 'admin',
        status: 'active',
        envBaseline: {
          username: creds.username,
          displayName,
          passwordHash,
        },
        approvedAt: now,
        createdAt: now,
      };
      store.addUser(admin);
      changed = true;
      created = true;
      info('已根据环境变量创建管理员账号');
    }
  } else if (creds.rawUsername || creds.rawPassword) {
    warn('需同时提供有效的 USER_ADMIN_USERNAME 与 USER_ADMIN_PASSWORD 才能自动创建管理员，保持首次初始化向导');
  }
  return { status, adminId: admin?.id || null, changed, created, updated, locked, warnings };
}
