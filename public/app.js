/* CineSync · 前端应用（无构建步骤，原生 ESM） */

const app = document.getElementById('app');

/* -------------------------------- icons -------------------------------- */
const I = {
  play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.4v13.2L19 12 8 5.4Z"/></svg>',
  pause: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>',
  logo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="m10 9.5 4.5 2.5L10 14.5v-5Z" fill="currentColor" stroke="none"/></svg>',
  share: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="2.6"/><circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="19" r="2.6"/><path d="m8.3 10.7 7.4-4.3M8.3 13.3l7.4 4.3"/></svg>',
  link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M10.5 13.5a3.5 3.5 0 0 0 5 0l3-3a3.5 3.5 0 0 0-5-5l-1.5 1.5"/><path d="M13.5 10.5a3.5 3.5 0 0 0-5 0l-3 3a3.5 3.5 0 0 0 5 5L12 17"/></svg>',
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
  logout: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3"/><path d="M10 8l-4 4 4 4M6 12h9"/></svg>',
  upload: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16V4m0 0L7.5 8.5M12 4l4.5 4.5"/><path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  film: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4"/></svg>',
  users: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3.2"/><path d="M3.5 19a5.5 5.5 0 0 1 11 0"/><circle cx="17" cy="9" r="2.4"/><path d="M16 14.2a4.6 4.6 0 0 1 4.5 4.8"/></svg>',
  fullscreen: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3H3v5M16 3h5v5M8 21H3v-5M16 21h5v-5"/></svg>',
  volume: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4v-5Z" fill="currentColor" stroke="none"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/></svg>',
  muted: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4v-5Z" fill="currentColor" stroke="none"/><path d="m16 10 4 4M20 10l-4 4"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m5 13 4 4L19 7"/></svg>',
  refresh: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M20 11a8 8 0 1 0-2.3 6.2"/><path d="M20 5v6h-6"/></svg>',
  spark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/><circle cx="12" cy="12" r="3.2"/></svg>',
  eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z"/><circle cx="12" cy="12" r="2.8"/></svg>',
  eyeOff: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3l18 18"/><path d="M10.6 6.2A10.8 10.8 0 0 1 12 6c6 0 9.5 6 9.5 6a17 17 0 0 1-3.2 3.6M6.1 7.6C3.9 9.2 2.5 12 2.5 12s3.5 6 9.5 6c1.4 0 2.7-.3 3.9-.8"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>',
  folder: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z"/></svg>',
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></svg>',
  download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12m0 0 4-4m-4 4-4-4"/><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/></svg>',
  file: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h8l4 4v14H6V3Z"/><path d="M14 3v5h5M9 13h6M9 17h6"/></svg>',
};

/* ------------------------------- helpers ------------------------------- */
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]
));

function fmtTime(seconds) {
  const s = Math.max(0, Math.floor(Number(seconds) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  return `${m}:${String(sec).padStart(2, '0')}`;
}

function fmtSize(bytes) {
  const n = Number(bytes) || 0;
  if (n >= 1024 ** 3) return `${(n / 1024 ** 3).toFixed(1)} GB`;
  if (n >= 1024 ** 2) return `${(n / 1024 ** 2).toFixed(0)} MB`;
  if (n >= 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${n} B`;
}

function resLabel(height) {
  if (height >= 2000) return '4K';
  if (height >= 1000) return '1080p';
  if (height >= 700) return '720p';
  if (height >= 400) return '480p';
  return `${height}p`;
}

function initials(name) {
  const text = String(name || '?').trim();
  return [...text].slice(0, 2).join('').toUpperCase();
}

const PALETTE = ['#d8b26a', '#a7bfae', '#cf987c', '#b6a9c9', '#caab7d', '#93b1a2', '#b3ada2', '#d2b98f'];
function colorFor(seed) {
  let hash = 0;
  for (const ch of String(seed || '')) hash = (hash * 31 + ch.codePointAt(0)) % 999983;
  return PALETTE[hash % PALETTE.length];
}
function avatarStyle(seed) {
  const c = colorFor(seed);
  return `background:linear-gradient(135deg, ${c}, color-mix(in srgb, ${c} 55%, #0a0c12))`;
}
const POSTERS = [
  ['#2c2318', '#caa468'], ['#241d2d', '#9c8bb8'], ['#17251f', '#7ea896'],
  ['#34250f', '#d8a845'], ['#2c1a18', '#c17b64'], ['#1f2519', '#9caf6a'],
];
function posterStyle(seed) {
  let hash = 0;
  for (const ch of String(seed || '')) hash = (hash * 131 + ch.codePointAt(0)) % 999983;
  const [a, b] = POSTERS[hash % POSTERS.length];
  return `--poster: radial-gradient(90% 120% at 15% 0%, ${a} 0%, #0c0a08 78%), linear-gradient(135deg, ${b}33, transparent)`;
}

const SITE_DEFAULTS = {
  siteTitle: 'CineSync',
  siteSubtitle: '同屏影院',
  theme: 'champagne',
  heroEyebrow: 'CineSync · 同步放映',
  heroTitle: '把「一起看」\n变成真的同步',
  heroText: '两个人，同一部电影，同一秒。任意一方暂停、拖动进度，另一边的画面会立刻跟上。',
};

const THEMES = {
  champagne: { label: '香槟金', bg: '#0b0a08' },
  midnight: { label: '午夜蓝', bg: '#080a10' },
  forest: { label: '森林绿', bg: '#090d0a' },
  rose: { label: '玫瑰红', bg: '#100a0b' },
};

function applyTheme() {
  const theme = THEMES[state.site?.theme] ? state.site.theme : 'champagne';
  document.documentElement.dataset.theme = theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = THEMES[theme].bg;
}

const state = {
  boot: null,
  site: { ...SITE_DEFAULTS },
  playback: { toleranceSeconds: 2, subtitleCheckMs: 200 },
  user: null,
  cfg: {},
  media: [],
  rooms: [],
  socket: null,
  next: null,
  posterRounds: 0,
  posterLoading: false,
};

/* --------------------------------- api --------------------------------- */
async function api(path, { method = 'GET', body, headers = {} } = {}) {
  const opts = { method, credentials: 'same-origin', headers: { ...headers } };
  if (body !== undefined) {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }
  const res = await fetch(path, opts);
  let data = {};
  try { data = await res.json(); } catch { /* ignore */ }
  if (!res.ok) {
    const err = new Error(data.error || `请求失败（${res.status}）`);
    err.status = res.status;
    throw err;
  }
  return data;
}

/* -------------------------------- toast -------------------------------- */
function toast(message, type = 'info') {
  const root = document.getElementById('toast-root');
  const node = document.createElement('div');
  node.className = `toast${type === 'error' ? ' toast--error' : ''}`;
  node.textContent = message;
  root.appendChild(node);
  setTimeout(() => {
    node.classList.add('is-out');
    setTimeout(() => node.remove(), 300);
  }, 2800);
}

/* -------------------------------- modal -------------------------------- */
let modalCloser = null;
function openModal(html, onMount) {
  const root = document.createElement('div');
  root.className = 'modal-root is-open';
  root.innerHTML = `<div class="modal" role="dialog" aria-modal="true">${html}</div>`;
  document.body.appendChild(root);

  const close = () => {
    root.remove();
    document.removeEventListener('keydown', onKey);
    modalCloser = null;
  };
  const onKey = (event) => { if (event.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  root.addEventListener('click', (event) => { if (event.target === root) close(); });
  root.querySelectorAll('[data-close]').forEach((btn) => { btn.onclick = close; });
  modalCloser = close;
  onMount?.(root, close);
  return { root, close };
}

function bindAuthShare() {
  const input = document.getElementById('share-url');
  const button = document.getElementById('copy-share-url');
  if (!input || !button) return;
  input.value = `${location.origin}/`;
  input.onfocus = () => input.select();
  input.onclick = () => input.select();
  button.onclick = () => copyText(input.value);
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast('链接已复制');
    return;
  } catch { /* fall through */ }
  const input = document.createElement('textarea');
  input.value = text;
  input.style.position = 'fixed';
  input.style.opacity = '0';
  document.body.appendChild(input);
  input.select();
  try {
    document.execCommand('copy');
    toast('链接已复制');
  } catch {
    window.prompt('复制下面的链接：', text);
  }
  input.remove();
}

/* -------------------------------- topbar ------------------------------- */
function topbar({ showNav = true } = {}) {
  const user = state.user;
  const site = { ...SITE_DEFAULTS, ...(state.site || {}) };
  const pending = state.boot?.pendingApprovals || 0;
  const adminNav = user?.role === 'admin'
    ? `<a class="nav-link admin-link" href="/admin">管理${pending ? `<span class="nav-badge" id="pending-badge">${pending}</span>` : ''}</a>`
    : '';
  return `
  <header class="topbar">
    <a class="brand" href="/">
      <span class="brand__mark">${I.logo}</span>
      <span>${esc(site.siteTitle)}<small>${esc(site.siteSubtitle)}</small></span>
    </a>
    <div class="topbar__spacer"></div>
    ${showNav ? '<nav class="topbar__nav"><a class="nav-link" href="/">影片库</a></nav>' : ''}
    ${adminNav}
    ${user ? `
      <div class="user-chip">
        <span class="avatar" style="${avatarStyle(user.id)}">${esc(initials(user.displayName))}</span>
        <span class="user-chip__name">${esc(user.displayName)}</span>
      </div>
      <button class="icon-btn" id="logout-btn" title="退出登录" aria-label="退出登录">${I.logout}</button>
    ` : ''}
  </header>`;
}

function bindTopbar() {
  const btn = document.getElementById('logout-btn');
  if (!btn) return;
  btn.onclick = async () => {
    try { await api('/api/logout', { method: 'POST' }); } catch { /* ignore */ }
    location.href = '/';
  };
}

/* -------------------------------- boot --------------------------------- */
async function boot() {
  try {
    state.boot = await api('/api/bootstrap');
  } catch (err) {
    app.innerHTML = `<div class="auth-wrap"><div class="auth-card"><h1>服务不可用</h1><p class="sub">${esc(err.message)}</p><button class="btn btn--primary" onclick="location.reload()">重试</button></div></div>`;
    return;
  }
  state.user = state.boot.user;
  state.cfg = state.boot.config || {};
  state.site = { ...SITE_DEFAULTS, ...(state.boot.site || {}) };
  state.playback = { toleranceSeconds: 2, subtitleCheckMs: 200, ...(state.boot.playback || {}) };
  document.title = state.site.siteTitle || SITE_DEFAULTS.siteTitle;
  applyTheme();
  await route();
}

async function route() {
  if (state.boot?.adminResetRequired) {
    renderAdminReset();
    return;
  }
  const path = location.pathname;
  if (path.startsWith('/room/')) {
    const roomId = decodeURIComponent(path.split('/')[2] || '');
    if (!roomId) { location.href = '/'; return; }
    if (!state.user) { renderAuth(path); return; }
    renderRoomPage(roomId);
    return;
  }
  if (path.startsWith('/join/')) {
    const token = decodeURIComponent(path.split('/')[2] || '');
    await handleJoin(token);
    return;
  }
  if (path === '/admin') {
    if (!state.user) { renderAuth('/admin'); return; }
    if (state.user.role !== 'admin') { location.href = '/'; return; }
    renderAdmin();
    return;
  }
  if (path === '/login') {
    if (state.user) { location.href = '/'; return; }
    renderAuth();
    return;
  }
  if (state.boot?.setupRequired) { renderSetup(state.next); return; }
  if (!state.user) { renderAuth(); return; }
  if (state.user.role === 'guest') { renderGuestHome(); return; }
  renderHome();
}

/* ------------------------------- setup --------------------------------- */
function renderSetup(nextPath) {
  if (nextPath) state.next = nextPath;
  app.innerHTML = `
    <div class="auth-wrap">
      <div class="auth-card">
        <div class="auth-card__logo">
          <span class="brand__mark">${I.logo}</span>
        </div>
        <p class="auth-kicker">FIRST RUN · 初始化</p>
        <h1>初始化你的放映厅</h1>
        <p class="sub">第一次使用，请设置账号与密码。<br>这个账号将作为放映厅的管理员。</p>
        <div class="form-error" id="form-error"></div>
        <form id="setup-form" autocomplete="off">
          <div class="field">
            <label for="displayName">昵称</label>
            <input class="input" id="displayName" name="displayName" placeholder="对方看到的名字" maxlength="24" required autofocus />
          </div>
          <div class="field">
            <label for="username">账号</label>
            <input class="input" id="username" name="username" placeholder="2-24 位，字母 / 数字 / 中文" maxlength="24" required />
          </div>
          <div class="field">
            <label for="password">密码</label>
            <input class="input" id="password" name="password" type="password" placeholder="至少 6 位" minlength="6" required />
          </div>
          <div class="field">
            <label for="confirm">确认密码</label>
            <input class="input" id="confirm" name="confirm" type="password" placeholder="再输入一次" minlength="6" required />
          </div>
          <button class="btn btn--primary" type="submit" id="setup-submit" style="width:100%">创建管理员账号</button>
        </form>
        <div class="auth-share">
          <label class="auth-share__label" for="share-url">主页链接</label>
          <div class="auth-share__row">
            <input class="input mono" id="share-url" readonly />
            <button class="btn btn--sm" type="button" id="copy-share-url">复制</button>
          </div>
          <p class="help">把上面的地址发给朋友，对方打开后即可注册或登录。</p>
        </div>
        <p class="auth-foot">账号信息仅保存在你自己的服务器上<br>部署于 Docker，数据不会离开局域网</p>
      </div>
    </div>`;

  bindAuthShare();
  const form = document.getElementById('setup-form');
  const errorBox = document.getElementById('form-error');
  const showError = (msg) => { errorBox.textContent = msg; errorBox.classList.add('is-visible'); };

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    errorBox.classList.remove('is-visible');
    const data = Object.fromEntries(new FormData(form));
    if (data.password !== data.confirm) return showError('两次输入的密码不一致');
    const btn = document.getElementById('setup-submit');
    btn.disabled = true;
    btn.textContent = '创建中…';
    try {
      const { user } = await api('/api/setup', { method: 'POST', body: data });
      state.user = user;
      toast('初始化完成，欢迎！');
      location.href = state.next && state.next.startsWith('/') ? state.next : '/';
    } catch (err) {
      showError(err.message);
      btn.disabled = false;
      btn.textContent = '创建管理员账号';
    }
  return null;
  });
}

/* --------------------------- admin password reset ---------------------- */
function renderAdminReset() {
  const info = state.boot?.adminReset || {};
  app.innerHTML = `
    <div class="auth-wrap">
      <div class="auth-card">
        <div class="auth-card__logo">
          <span class="brand__mark">${I.logo}</span>
        </div>
        <p class="auth-kicker">ADMIN RECOVERY · 找回管理员</p>
        <h1>重新设置管理员账号</h1>
        <p class="sub">管理员账号已进入忘记密码状态。<br>请重新设置登录账号与密码，完成后即可恢复正常登录。</p>
        <div class="form-error" id="form-error"></div>
        <form id="admin-reset-form" autocomplete="off">
          <div class="field">
            <label for="reset-displayName">昵称</label>
            <input class="input" id="reset-displayName" name="displayName" placeholder="对方看到的名字" maxlength="24" value="${esc(info.displayName || '')}" required autofocus />
          </div>
          <div class="field">
            <label for="reset-username">管理员账号</label>
            <input class="input" id="reset-username" name="username" placeholder="2-24 位，字母 / 数字 / 中文" maxlength="24" value="${esc(info.username || '')}" required />
          </div>
          <div class="field">
            <label for="reset-password">新密码</label>
            <input class="input" id="reset-password" name="password" type="password" placeholder="至少 6 位" minlength="6" required />
          </div>
          <div class="field">
            <label for="reset-confirm">确认新密码</label>
            <input class="input" id="reset-confirm" name="confirm" type="password" placeholder="再输入一次" minlength="6" required />
          </div>
          <button class="btn btn--primary" type="submit" id="reset-submit" style="width:100%">保存并进入放映厅</button>
        </form>
        <p class="auth-foot">重置完成后，请记得将环境变量 USER_ADMIN_STATUS 调整回 1<br>新的账号密码会保存在服务器数据目录中</p>
      </div>
    </div>`;

  const form = document.getElementById('admin-reset-form');
  const errorBox = document.getElementById('form-error');
  const showError = (msg) => { errorBox.textContent = msg; errorBox.classList.add('is-visible'); };

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    errorBox.classList.remove('is-visible');
    const data = Object.fromEntries(new FormData(form));
    if (data.password !== data.confirm) return showError('两次输入的密码不一致');
    const btn = document.getElementById('reset-submit');
    btn.disabled = true;
    btn.textContent = '保存中…';
    try {
      const { user } = await api('/api/admin/reset', { method: 'POST', body: data });
      state.user = user;
      if (state.boot) {
        state.boot.adminResetRequired = false;
        state.boot.adminReset = null;
      }
      toast('管理员账号已重置，欢迎回来！');
      location.href = state.next && state.next.startsWith('/') ? state.next : '/';
    } catch (err) {
      showError(err.message);
      btn.disabled = false;
      btn.textContent = '保存并进入放映厅';
    }
    return null;
  });
}

/* -------------------------------- auth --------------------------------- */
function renderAuth(nextPath) {
  if (nextPath) state.next = nextPath;
  if (state.boot?.adminResetRequired) { renderAdminReset(); return; }
  if (state.boot?.setupRequired) { renderSetup(state.next); return; }

  app.innerHTML = `
    <div class="auth-wrap">
      <div class="auth-card">
        <div class="auth-card__logo">
          <span class="brand__mark">${I.logo}</span>
        </div>
        <p class="auth-kicker">PRIVATE SCREENING · 私人放映</p>
        <h1>欢迎回来</h1>
        <p class="sub">登录后即可创建或加入放映室</p>
        <div class="auth-tabs" role="tablist">
          <button class="is-active" data-tab="share" role="tab">分享码</button>
          <button data-tab="login" role="tab">登录</button>
          <button data-tab="register" role="tab">注册</button>
        </div>
        <div class="form-error" id="form-error"></div>

        <form id="login-form" autocomplete="on" class="is-hidden">
          <div class="field">
            <label for="login-username">账号</label>
            <input class="input" id="login-username" name="username" autocomplete="username" required />
          </div>
          <div class="field">
            <label for="login-password">密码</label>
            <div class="input-reveal">
              <input class="input" id="login-password" name="password" type="password" autocomplete="current-password" required />
              <button class="input-reveal__btn" type="button" data-toggle-password="login-password" aria-label="显示密码" title="显示密码">${I.eye}</button>
            </div>
          </div>
          <button class="btn btn--primary" type="submit" style="width:100%">登录</button>
        </form>

        <form id="register-form" class="is-hidden" autocomplete="off">
          <div class="field">
            <label for="reg-displayName">昵称</label>
            <input class="input" id="reg-displayName" name="displayName" placeholder="对方看到的名字" maxlength="24" required />
          </div>
          <div class="field">
            <label for="reg-username">账号</label>
            <input class="input" id="reg-username" name="username" placeholder="2-24 位" maxlength="24" required />
          </div>
          <div class="field">
            <label for="reg-password">密码</label>
            <input class="input" id="reg-password" name="password" type="password" placeholder="至少 6 位" minlength="6" required />
          </div>
          <button class="btn btn--primary" type="submit" style="width:100%">提交注册申请</button>
          <p class="help center" style="margin:10px 0 0">注册后需要管理员审核通过才能登录</p>
        </form>

        <form id="share-form" autocomplete="off">
          <div class="field">
            <label for="share-code">分享码</label>
            <input class="input" id="share-code" name="code" placeholder="例如 48291" maxlength="5" inputmode="numeric" pattern="[0-9]{5}" autocomplete="one-time-code" required autofocus />
          </div>
          <button class="btn btn--primary" type="submit" style="width:100%">使用分享码观看</button>
          <p class="help center" style="margin:10px 0 0">分享码由管理员创建，可用人数由管理员设置</p>
        </form>

        <div class="auth-share">
          <label class="auth-share__label" for="share-url">主页链接</label>
          <div class="auth-share__row">
            <input class="input mono" id="share-url" readonly />
            <button class="btn btn--sm" type="button" id="copy-share-url">复制</button>
          </div>
          <p class="help">把上面的地址发给朋友，对方打开后登录、注册或输入分享码。</p>
        </div>

        <p class="auth-foot">同一局域网 / 公网均可访问<br>建议通过反向代理开启 HTTPS</p>
      </div>
    </div>`;

  bindAuthShare();
  document.querySelectorAll('[data-toggle-password]').forEach((btn) => {
    btn.onclick = () => {
      const input = document.getElementById(btn.dataset.togglePassword);
      if (!input) return;
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      btn.innerHTML = show ? I.eyeOff : I.eye;
      btn.setAttribute('aria-label', show ? '隐藏密码' : '显示密码');
      btn.title = show ? '隐藏密码' : '显示密码';
    };
  });
  const errorBox = document.getElementById('form-error');
  const showError = (msg) => { errorBox.textContent = msg; errorBox.classList.add('is-visible'); };
  const loginForm = document.getElementById('login-form');
  const registerForm = document.getElementById('register-form');
  const shareForm = document.getElementById('share-form');
  const forms = { login: loginForm, register: registerForm, share: shareForm };

  document.querySelectorAll('.auth-tabs button').forEach((tab) => {
    tab.onclick = () => {
      document.querySelectorAll('.auth-tabs button').forEach((b) => b.classList.toggle('is-active', b === tab));
      errorBox.classList.remove('is-visible');
      for (const [key, form] of Object.entries(forms)) {
        form.classList.toggle('is-hidden', key !== tab.dataset.tab);
      }
      const focusMap = { login: 'login-username', register: 'reg-displayName', share: 'share-code' };
      document.getElementById(focusMap[tab.dataset.tab])?.focus();
    };
  });

  const redirectAfterAuth = () => {
    const target = state.next && state.next.startsWith('/') ? state.next : '/';
    location.href = target;
  };

  loginForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    errorBox.classList.remove('is-visible');
    const button = loginForm.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
      const { user } = await api('/api/login', { method: 'POST', body: Object.fromEntries(new FormData(loginForm)) });
      state.user = user;
      redirectAfterAuth();
    } catch (err) {
      showError(err.message);
      button.disabled = false;
    }
  });

  registerForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    errorBox.classList.remove('is-visible');
    const button = registerForm.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
      const result = await api('/api/register', { method: 'POST', body: Object.fromEntries(new FormData(registerForm)) });
      if (result.pending) {
        showPendingReview(result.message);
        return;
      }
      state.user = result.user;
      redirectAfterAuth();
    } catch (err) {
      showError(err.message);
      button.disabled = false;
    }
  });

  shareForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    errorBox.classList.remove('is-visible');
    const button = shareForm.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
      const result = await api('/api/share/redeem', { method: 'POST', body: Object.fromEntries(new FormData(shareForm)) });
      location.href = `/room/${result.roomId}`;
    } catch (err) {
      showError(err.message);
      button.disabled = false;
    }
  });
}

function showPendingReview(message) {
  const card = document.querySelector('.auth-card');
  if (!card) return;
  card.innerHTML = `
    <div class="auth-card__logo">
      <span class="brand__mark">${I.logo}</span>
    </div>
    <h1>申请已提交</h1>
    <p class="sub">${esc(message || '请等待管理员审核通过后再登录')}</p>
    <div class="pending-box">
      <strong>等待管理员审核</strong>
      <p class="help">管理员在「管理 → 用户审核」中通过后，你的账号才能登录。若已有分享码，也可以直接使用分享码观看。</p>
    </div>
    <button class="btn btn--primary" style="width:100%;margin-top:14px" id="back-login">返回登录</button>
    <button class="btn btn--ghost" style="width:100%;margin-top:8px" id="use-code">${I.link} 使用分享码观看</button>`;
  document.getElementById('back-login').onclick = () => { location.href = '/login'; };
  document.getElementById('use-code').onclick = () => {
    renderAuth();
    document.querySelector('.auth-tabs [data-tab="share"]')?.click();
  };
}

/* -------------------------------- join --------------------------------- */
async function handleJoin(token) {
  if (!token) { location.href = '/'; return; }
  if (!state.user) { renderAuth(`/join/${token}`); return; }
  try {
    const { roomId } = await api(`/api/join/${encodeURIComponent(token)}`, { method: 'POST' });
    location.href = `/room/${roomId}`;
  } catch (err) {
    toast(err.message, 'error');
    setTimeout(() => { location.href = '/'; }, 1200);
  }
}


/* ------------------------------ guest home ----------------------------- */
async function renderGuestHome() {
  app.innerHTML = `${topbar({ showNav: false })}
    <div class="page">
      <div id="guest-content"><p class="help center" style="padding:40px 0">正在读取分享码信息…</p></div>
    </div>`;
  bindTopbar();
  const container = document.getElementById('guest-content');
  try {
    const { rooms } = await api('/api/rooms');
    const room = rooms[0];
    if (!room) {
      container.innerHTML = `<div class="empty"><h3>分享码对应的放映室已不存在</h3><p>请联系管理员重新生成分享码。</p><div style="margin-top:16px"><a class="btn btn--primary" href="/login">返回登录</a></div></div>`;
      return;
    }
    container.innerHTML = `
      <section class="hero guest-hero">
        <div class="hero__eyebrow">${I.spark} 分享码访客</div>
        <h1>你正在观看<br><em>${esc(room.name)}</em></h1>
        <p>你已通过分享码获得该放映室的观看资格，当前会话会一直保留到退出或分享码被停用。</p>
        <div class="hero__actions">
          <a class="btn btn--primary" href="/room/${room.id}">${I.play} 进入放映室</a>
        </div>
        <p class="help" style="margin-top:14px">如需创建自己的放映室，请联系管理员申请账号。</p>
      </section>`;
  } catch (err) {
    container.innerHTML = `<div class="empty"><h3>无法加载</h3><p>${esc(err.message)}</p></div>`;
  }
}

/* -------------------------------- admin -------------------------------- */
const CODE_STATUS_LABELS = { available: '可用', used: '已用完', expired: '已过期', revoked: '已停用' };

async function renderAdmin() {
  app.innerHTML = `${topbar({ showNav: false })}
    <div class="page">
      <header class="admin-head">
        <div>
          <p class="kicker">CONTROL ROOM · 管理</p>
          <h2>管理后台</h2>
        </div>
        <p class="admin-head__meta">审核注册申请 · 分享码 · 首页文案 · 播放同步 · 登录封禁</p>
      </header>
      <div id="admin-content"><p class="help center" style="padding:30px 0">正在加载…</p></div>
    </div>`;
  bindTopbar();
  await loadAdmin();
}

async function loadAdmin() {
  const container = document.getElementById('admin-content');
  if (!container) return;
  let data;
  try {
    data = await api('/api/admin/overview');
  } catch (err) {
    container.innerHTML = `<div class="empty"><h3>无法加载管理数据</h3><p>${esc(err.message)}</p></div>`;
    return;
  }
  state.adminData = data;
  state.boot.pendingApprovals = data.stats.pending;
  const badge = document.getElementById('pending-badge');
  if (badge) badge.textContent = String(data.stats.pending);

  const pending = data.pendingUsers || [];
  const rooms = data.rooms || [];
  const codes = data.codes || [];
  const bans = data.bans || [];
  if (data.site) state.site = { ...SITE_DEFAULTS, ...data.site };
  applyTheme();
  if (data.playback) state.playback = { ...(state.playback || {}), ...data.playback };
  const playback = { toleranceSeconds: 2, subtitleCheckMs: 200, ...(state.playback || {}) };
  const cache = data.cache || {};
  const loginMax = Number(state.cfg.loginMaxFailures) || 5;
  const banRows = bans.length
    ? bans.map((row) => `
        <div class="admin-row" data-ban="${esc(row.id)}">
          <span class="avatar" style="background:rgba(251,113,133,.16);color:#ffb3bd">!</span>
          <div class="admin-row__main">
            <strong class="mono">${esc(row.ip)}</strong>
            <span>连续失败 ${row.failures} 次 · 最近 ${esc(new Date(row.lastFailureAt || row.bannedAt).toLocaleString('zh-CN'))} · 账号 ${esc(row.lastUsername || '—')}</span>
          </div>
          <div class="admin-row__actions">
            <button class="btn btn--sm" data-unban="${esc(row.id)}">解锁</button>
          </div>
        </div>`).join('')
    : '<p class="help">暂无被封禁的 IP</p>';
  const site = { ...SITE_DEFAULTS, ...(state.site || {}) };
  const cacheTtl = cache.ttlHours > 0 ? `${cache.ttlHours} 小时` : '不限';
  const cacheMax = cache.maxGB > 0 ? `${cache.maxGB} GB` : '不限';
  const cacheSweep = cache.sweepMinutes > 0 ? `每 ${cache.sweepMinutes} 分钟` : '已关闭';

  const pendingHtml = pending.length
    ? pending.map((user) => `
        <div class="admin-row" data-user="${esc(user.id)}">
          <span class="avatar" style="${avatarStyle(user.id)}">${esc(initials(user.displayName))}</span>
          <div class="admin-row__main">
            <strong>${esc(user.displayName)}</strong>
            <span>@${esc(user.username)} · 申请于 ${esc(new Date(user.createdAt).toLocaleString('zh-CN'))}</span>
          </div>
          <div class="admin-row__actions">
            <button class="btn btn--sm btn--primary" data-approve="${esc(user.id)}">${I.check} 通过</button>
            <button class="btn btn--sm btn--danger" data-reject="${esc(user.id)}">拒绝</button>
          </div>
        </div>`).join('')
    : `<div class="admin-empty">
        <span class="admin-empty__mark">${I.check}</span>
        <strong>暂无待审核申请</strong>
        <span>新的注册申请会出现在这里</span>
      </div>`;

  const roomOptions = rooms.length
    ? rooms.map((room) => `<option value="${esc(room.id)}">${esc(room.name)}</option>`).join('')
    : '<option value="">请先创建放映室</option>';

  const codeRows = codes.length
    ? codes.map((code) => {
        const status = CODE_STATUS_LABELS[code.status] || code.status;
        const names = (code.usedByNames || []).filter(Boolean);
        const used = names.length ? ` · 使用者：${names.map((n) => esc(n)).join('、')}` : '';
        const quota = ` · 已用 ${code.usedCount || 0}/${code.maxUses || 1}`;
        const expiry = code.expiresAt ? ` · 有效期至 ${new Date(code.expiresAt).toLocaleDateString('zh-CN')}` : '';
        return `
          <div class="code-row" data-code="${esc(code.id)}">
            <div class="code-row__main">
              <span class="code-row__value mono">${esc(code.displayCode)}</span>
              <span class="code-row__meta">${esc(code.roomName)} · <span class="code-status code-status--${esc(code.status)}">${esc(status)}</span>${quota}${used}${expiry}</span>
            </div>
            <div class="code-row__actions">
              ${code.status === 'available' ? `<button class="btn btn--sm" data-copy="${esc(code.displayCode)}">复制</button>` : ''}
              ${code.status !== 'revoked' ? `<button class="btn btn--sm btn--danger" data-revoke="${esc(code.id)}">停用</button>` : ''}
            </div>
          </div>`;
      }).join('')
    : '<p class="help">还没有分享码</p>';

  container.innerHTML = `
    <div class="admin-board">
      <section class="panel admin-panel admin-panel--users">
        <h3>用户审核 <span class="count">${pending.length}</span></h3>
        <div class="admin-list">${pendingHtml}</div>
        <p class="tip">注册申请默认不可登录，管理员通过后立即生效。</p>
      </section>
      <section class="panel admin-panel site-panel admin-panel--site">
          <h3>站点与主题</h3>
          <form id="site-form" class="site-form">
            <div class="field">
              <label for="site-theme">界面主题</label>
              <select class="input" id="site-theme" name="theme">
                ${Object.entries(THEMES).map(([id, theme]) => `<option value="${id}" ${site.theme === id ? 'selected' : ''}>${theme.label}</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label for="site-title">站点标题</label>
              <input class="input" id="site-title" name="siteTitle" maxlength="40" value="${esc(site.siteTitle)}" required />
            </div>
            <div class="field">
              <label for="site-subtitle">站点副标题</label>
              <input class="input" id="site-subtitle" name="siteSubtitle" maxlength="40" value="${esc(site.siteSubtitle)}" />
            </div>
            <div class="field">
              <label for="site-eyebrow">首页小标题</label>
              <input class="input" id="site-eyebrow" name="heroEyebrow" maxlength="60" value="${esc(site.heroEyebrow)}" />
            </div>
            <div class="field">
              <label for="site-hero">首页主标题（可用换行）</label>
              <textarea class="input" id="site-hero" name="heroTitle" rows="2" maxlength="120" required>${esc(site.heroTitle)}</textarea>
            </div>
            <div class="field">
              <label for="site-text">首页说明文字</label>
              <textarea class="input" id="site-text" name="heroText" rows="3" maxlength="300">${esc(site.heroText)}</textarea>
            </div>
            <button class="btn btn--primary" type="submit" id="site-save">保存站点设置</button>
            <p class="tip">主题、标题与首页标语保存后立即生效；主标题中的换行会保留。</p>
          </form>
        </section>
      <section class="panel admin-panel admin-panel--codes">
        <div class="panel-head">
          <h3>分享码 <span class="count">${codes.filter((c) => c.status === 'available').length} 个可用</span></h3>
          <button class="btn btn--sm btn--ghost" id="clear-codes">${I.refresh} 清除历史</button>
        </div>
        <form id="code-form" class="code-form">
          <select class="input" name="roomId" required>${roomOptions}</select>
          <select class="input" name="expiresInDays">
            <option value="1">1 天有效</option>
            <option value="7" selected>7 天有效</option>
            <option value="30">30 天有效</option>
          </select>
          <label class="code-uses-field">
            <span>人数</span>
            <input class="input code-uses" name="maxUses" type="number" min="1" max="100" value="1" title="可用人数" aria-label="可用人数" required />
          </label>
          <button class="btn btn--primary" type="submit">生成分享码</button>
        </form>
        <div id="code-result"></div>
        <div class="code-list">${codeRows}</div>
        <p class="tip">「可用人数」决定这个分享码能绑定几个人；默认 1 人。新建分享码时，若总数超过 20 条，会自动清理最旧的已用完 / 过期 / 停用码，可用码不会自动删除。</p>
      </section>
      <section class="panel admin-panel admin-panel--playback">
        <h3>播放同步</h3>
        <form id="playback-form" class="site-form">
          <div class="field">
            <label for="playback-tolerance">允许时差（秒）</label>
            <input class="input" id="playback-tolerance" name="toleranceSeconds" type="number" min="0" max="600" step="0.5" value="${esc(playback.toleranceSeconds)}" required />
          </div>
          <div class="field">
            <label for="playback-subtitle-check">字幕检查间隔（毫秒）</label>
            <input class="input" id="playback-subtitle-check" name="subtitleCheckMs" type="number" min="50" max="2000" step="10" value="${esc(playback.subtitleCheckMs)}" required />
          </div>
          <button class="btn btn--primary" type="submit" id="playback-save">保存同步设置</button>
          <p class="tip">时差填 60 表示允许 ±1 分钟，只有超出才自动校准；字幕检查间隔默认 200 毫秒，改小更跟手，改大更省电。手机端会同步生效。</p>
        </form>
      </section>
      <section class="panel admin-panel admin-panel--bans">
        <h3>登录封禁 <span class="count">${bans.length}</span></h3>
        <div class="admin-list">${banRows}</div>
        <p class="tip">同一 IP 连续输错 ${loginMax} 次密码会自动封禁；这里可以手动解锁。管理员用正确密码登录时会自动解除本机封禁。</p>
      </section>
    </div>
    <section class="panel admin-panel cache-panel">
      <div class="cache-panel__head">
        <div>
          <h3>转码缓存</h3>
          <p class="help">自动清理 HLS 转码切片，避免占满存储空间。</p>
        </div>
        <button class="btn btn--sm" id="cache-sweep">${I.refresh} 立即清理</button>
      </div>
      <div class="cache-stats">
        <div class="cache-stat"><strong>${fmtSize(cache.sizeBytes || 0)}</strong><span>当前占用</span></div>
        <div class="cache-stat"><strong>${cache.dirs || 0}</strong><span>缓存影片</span></div>
        <div class="cache-stat"><strong>${esc(cacheTtl)}</strong><span>未使用保留</span></div>
        <div class="cache-stat"><strong>${esc(cacheMax)}</strong><span>容量上限</span></div>
        <div class="cache-stat"><strong>${esc(cacheSweep)}</strong><span>自动清理</span></div>
      </div>
      <p class="tip" id="cache-last">${cache.lastSweepAt ? `上次清理：${esc(new Date(cache.lastSweepAt).toLocaleString('zh-CN'))}${cache.lastResult ? `，释放 ${fmtSize(cache.lastResult.freedBytes || 0)}` : ''}` : '尚未执行过清理'} · 正在转码或有人观看的缓存会自动跳过。</p>
    </section>`;

  container.querySelectorAll('[data-approve]').forEach((btn) => {
    btn.onclick = async () => {
      btn.disabled = true;
      try {
        await api(`/api/admin/users/${btn.dataset.approve}/approve`, { method: 'POST' });
        toast('已通过注册申请');
        await loadAdmin();
      } catch (err) {
        toast(err.message, 'error');
        btn.disabled = false;
      }
    };
  });
  container.querySelectorAll('[data-reject]').forEach((btn) => {
    btn.onclick = async () => {
      btn.disabled = true;
      try {
        await api(`/api/admin/users/${btn.dataset.reject}/reject`, { method: 'POST' });
        toast('已拒绝该申请');
        await loadAdmin();
      } catch (err) {
        toast(err.message, 'error');
        btn.disabled = false;
      }
    };
  });
  container.querySelectorAll('[data-copy]').forEach((btn) => {
    btn.onclick = () => copyText(btn.dataset.copy);
  });
  container.querySelectorAll('[data-revoke]').forEach((btn) => {
    btn.onclick = () => {
      openModal(`
        <div class="modal__head">
          <div><h2>停用分享码？</h2><p>停用后该码无法再使用；若已被访客使用，会同时结束对方的观看会话。</p></div>
          <button class="icon-btn modal__close" data-close aria-label="关闭">${I.close}</button>
        </div>
        <div class="modal__actions">
          <button class="btn" data-close>取消</button>
          <button class="btn btn--danger" id="confirm-revoke">停用</button>
        </div>`, (root, close) => {
        root.querySelector('#confirm-revoke').onclick = async () => {
          try {
            await api(`/api/admin/codes/${btn.dataset.revoke}`, { method: 'DELETE' });
            close();
            toast('分享码已停用');
            await loadAdmin();
          } catch (err) {
            toast(err.message, 'error');
          }
        };
      });
    };
  });

  container.querySelectorAll('[data-unban]').forEach((btn) => {
    btn.onclick = async () => {
      btn.disabled = true;
      try {
        await api(`/api/admin/bans/${btn.dataset.unban}`, { method: 'DELETE' });
        toast('该 IP 已解锁');
        await loadAdmin();
      } catch (err) {
        toast(err.message, 'error');
        btn.disabled = false;
      }
    };
  });

  const clearCodesButton = document.getElementById('clear-codes');
  if (clearCodesButton) {
    clearCodesButton.onclick = () => {
      const historyCount = codes.filter((code) => code.status !== 'available').length;
      if (!historyCount) {
        toast('没有可清除的历史记录');
        return;
      }
      openModal(`
        <div class="modal__head">
          <div><h2>清除分享码历史？</h2><p>将删除 ${historyCount} 条已用完、已过期或已停用的分享码。未使用的分享码会保留。</p></div>
          <button class="icon-btn modal__close" data-close aria-label="关闭">${I.close}</button>
        </div>
        <div class="modal__actions">
          <button class="btn" data-close>取消</button>
          <button class="btn btn--danger" id="confirm-clear-codes">清除历史</button>
        </div>`, (root, close) => {
        root.querySelector('#confirm-clear-codes').onclick = async () => {
          try {
            const result = await api('/api/admin/codes/clear', { method: 'POST', body: { scope: 'history' } });
            close();
            state.lastCreatedCode = null;
            toast(`已清除 ${result.removed || 0} 条历史分享码`);
            await loadAdmin();
          } catch (err) {
            toast(err.message, 'error');
          }
        };
      });
    };
  }

  const siteForm = document.getElementById('site-form');
  if (siteForm) {
    const previousTheme = state.site.theme;
    const themeSelect = document.getElementById('site-theme');
    if (themeSelect) {
      themeSelect.onchange = () => {
        state.site = { ...state.site, theme: themeSelect.value };
        applyTheme();
      };
    }
    siteForm.onsubmit = async (event) => {
      event.preventDefault();
      const button = document.getElementById('site-save');
      button.disabled = true;
      try {
        const data = Object.fromEntries(new FormData(siteForm));
        const result = await api('/api/admin/site', { method: 'PUT', body: data });
        state.site = { ...SITE_DEFAULTS, ...(result.site || {}) };
        document.title = state.site.siteTitle;
        applyTheme();
        toast('站点设置已保存');
        await renderAdmin();
      } catch (err) {
        state.site = { ...state.site, theme: previousTheme || 'champagne' };
        applyTheme();
        toast(err.message, 'error');
        button.disabled = false;
      }
    };
  }

  const playbackForm = document.getElementById('playback-form');
  if (playbackForm) {
    playbackForm.onsubmit = async (event) => {
      event.preventDefault();
      const button = document.getElementById('playback-save');
      button.disabled = true;
      try {
        const data = Object.fromEntries(new FormData(playbackForm));
        const result = await api('/api/admin/playback', {
          method: 'PUT',
          body: {
            toleranceSeconds: Number(data.toleranceSeconds),
            subtitleCheckMs: Number(data.subtitleCheckMs),
          },
        });
        state.playback = { ...(state.playback || {}), ...(result.playback || {}) };
        restartSubtitleTimer();
        toast(`同步设置已更新：时差 ±${state.playback.toleranceSeconds} 秒 · 字幕 ${state.playback.subtitleCheckMs} ms`);
        await loadAdmin();
      } catch (err) {
        toast(err.message, 'error');
        button.disabled = false;
      }
    };
  }

  const cacheButton = document.getElementById('cache-sweep');
  if (cacheButton) {
    cacheButton.onclick = async () => {
      cacheButton.disabled = true;
      cacheButton.textContent = '清理中…';
      try {
        const result = await api('/api/admin/cache/sweep', { method: 'POST' });
        toast(`清理完成：删除 ${result.removed} 个，释放 ${fmtSize(result.freedBytes || 0)}`);
        await loadAdmin();
      } catch (err) {
        toast(err.message, 'error');
        cacheButton.disabled = false;
        cacheButton.innerHTML = `${I.refresh} 立即清理`;
      }
    };
  }

  const codeForm = document.getElementById('code-form');
  codeForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = codeForm.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
      const data = Object.fromEntries(new FormData(codeForm));
      const { code, pruned } = await api('/api/admin/codes', { method: 'POST', body: data });
      await loadAdmin();
      showCreatedCode(code);
      if (pruned) toast(`已自动清理 ${pruned} 条旧的分享码历史`);
    } catch (err) {
      toast(err.message, 'error');
      button.disabled = false;
    }
  });

  if (state.lastCreatedCode) showCreatedCode(state.lastCreatedCode);
}

function showCreatedCode(code) {
  state.lastCreatedCode = code;
  const box = document.getElementById('code-result');
  if (!box) return;
  const maxUses = Number(code.maxUses) || 1;
  box.innerHTML = `
    <div class="code-created">
      <span>新分享码（可用 ${maxUses} 人）</span>
      <strong class="mono">${esc(code.displayCode)}</strong>
      <button class="btn btn--sm btn--primary" id="copy-created">${I.link} 复制</button>
      <p class="help">发给对方，在登录页「分享码」中输入即可观看《${esc(code.roomName)}》。${maxUses > 1 ? `最多可绑定 ${maxUses} 人。` : ''}</p>
    </div>`;
  document.getElementById('copy-created').onclick = () => copyText(code.displayCode);
}

/* -------------------------------- home --------------------------------- */
async function renderHome() {
  state.posterRounds = 0;
  const site = { ...SITE_DEFAULTS, ...(state.site || {}) };
  const heroTitle = esc(site.heroTitle).replace(/\n/g, '<br>');
  app.innerHTML = `${topbar()}
    <div class="page">
      <section class="hero">
        <div class="hero__eyebrow">${esc(site.heroEyebrow)}</div>
        <h1>${heroTitle}</h1>
        <p>${esc(site.heroText)}</p>
        <div class="hero__actions">
          <button class="btn btn--primary" id="create-room">${I.plus} 创建放映室</button>
          <button class="btn" id="upload-btn">${I.upload} 上传影片</button>
          <button class="btn btn--ghost" id="scan-btn">${I.refresh} 刷新媒体库</button>
        </div>
        <div class="hero__stats">
          <div class="stat"><strong id="stat-media">–</strong><span>部影片</span></div>
          <div class="stat"><strong id="stat-live">–</strong><span>个放映中</span></div>
          <div class="stat"><strong id="stat-viewers">–</strong><span>人在线观看</span></div>
        </div>
      </section>
      <div id="home-content"><p class="help center">正在载入…</p></div>
    </div>
    <input type="file" id="file-input" accept="video/*" class="sr-only" />`;
  bindTopbar();

  const fileInput = document.getElementById('file-input');
  fileInput.addEventListener('change', () => {
    const file = fileInput.files?.[0];
    if (file) uploadFile(file);
    fileInput.value = '';
  });

  document.getElementById('upload-btn').onclick = () => fileInput.click();
  document.getElementById('create-room').onclick = () => openCreateRoom();
  document.getElementById('scan-btn').onclick = async (event) => {
    const btn = event.currentTarget;
    btn.disabled = true;
    try {
      const { count } = await api('/api/media/scan', { method: 'POST' });
      toast(`已扫描到 ${count} 部影片`);
      state.posterRounds = 0;
      await loadHomeData();
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      btn.disabled = false;
    }
  };

  await loadHomeData();
}

async function loadHomeData() {
  try {
    const [mediaRes, roomsRes] = await Promise.all([api('/api/media'), api('/api/rooms')]);
    state.media = mediaRes.items || [];
    state.rooms = roomsRes.rooms || [];
  } catch (err) {
    if (err.status === 401) { renderAuth(); return; }
    toast(err.message, 'error');
    return;
  }
  renderHomeContent();
  refreshPosters();
}

function refreshPosters() {
  if (state.posterLoading || state.posterRounds >= 2) return;
  if (!state.media.some((item) => !item.posterUrl)) return;
  state.posterLoading = true;
  state.posterRounds += 1;
  api('/api/media/posters', { method: 'POST' })
    .then((result) => {
      if (result?.updated) return loadHomeData();
      return null;
    })
    .catch(() => {})
    .finally(() => { state.posterLoading = false; });
}

function renderHomeContent() {
  const container = document.getElementById('home-content');
  if (!container) return;
  const liveRooms = state.rooms.filter((room) => room.viewers > 0);
  const viewers = state.rooms.reduce((sum, room) => sum + (room.viewers || 0), 0);
  document.getElementById('stat-media').textContent = state.media.length;
  document.getElementById('stat-live').textContent = liveRooms.length;
  document.getElementById('stat-viewers').textContent = viewers;

  const roomsHtml = state.rooms.length
    ? `<div class="section-head"><h2>放映室 <span class="count">${state.rooms.length}</span></h2></div>
       <div class="room-list">
         ${state.rooms.map((room) => {
           const canDelete = state.user?.role === 'admin' || room.ownerId === state.user?.id;
           return `
           <div class="room-card" data-room="${esc(room.id)}" role="button" tabindex="0">
             <span class="room-card__icon">${I.film}</span>
             <span class="room-card__meta">
               <span class="room-card__name">${esc(room.name)}</span>
               <span class="room-card__sub">
                 <span class="live-dot ${room.viewers ? '' : 'is-idle'}"></span>
                 ${room.viewers ? `${room.viewers} 人观看中` : '等待加入'} · 房主 ${esc(room.ownerName)}
               </span>
             </span>
             ${canDelete ? `<button class="room-card__delete" data-delete-room="${esc(room.id)}" aria-label="删除放映室" title="删除放映室">${I.close}</button>` : ''}
           </div>`;
         }).join('')}
       </div>`
    : '';

  const mediaHtml = state.media.length
    ? `<div class="media-grid">
         ${state.media.map((item) => mediaCard(item)).join('')}
       </div>`
    : `<div class="empty">
         <h3>影片库还是空的</h3>
         <p>把电影放进宿主机的 <code>media/</code> 目录（容器内为 <code>/media</code>），或点击下方按钮上传；然后刷新媒体库。</p>
         <div style="margin-top:18px"><button class="btn btn--primary" id="empty-upload">${I.upload} 上传第一部影片</button></div>
       </div>`;

  container.innerHTML = `${roomsHtml}
    <div class="section-head">
      <h2>影片库 <span class="count">${state.media.length}</span></h2>
      <span class="help">支持 MP4 / MKV / MOV / WebM · 480p – 4K</span>
    </div>
    ${mediaHtml}`;

  container.querySelectorAll('[data-room]').forEach((node) => {
    const open = () => { location.href = `/room/${node.dataset.room}`; };
    node.onclick = open;
    node.onkeydown = (event) => {
      if (event.target !== node) return;
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        open();
      }
    };
    const del = node.querySelector('[data-delete-room]');
    if (del) {
      del.onclick = (event) => {
        event.stopPropagation();
        confirmDeleteRoom(node.dataset.room);
      };
    }
  });
  container.querySelectorAll('[data-media]').forEach((node) => {
    node.onclick = () => openCreateRoom(node.dataset.media);
  });
  const emptyUpload = document.getElementById('empty-upload');
  if (emptyUpload) emptyUpload.onclick = () => document.getElementById('file-input')?.click();
  document.getElementById('stat-media').textContent = state.media.length;
  document.getElementById('stat-live').textContent = liveRooms.length;
  document.getElementById('stat-viewers').textContent = viewers;
}

function mediaCard(item) {
  const height = item.height || 0;
  const res = height ? resLabel(height) : '未知画质';
  const meta = [
    item.duration ? fmtTime(item.duration) : '--:--',
    fmtSize(item.size),
    item.videoCodec ? item.videoCodec.toUpperCase() : '未知编码',
  ];
  return `
    <button class="media-card" data-media="${esc(item.id)}" style="animation-delay:${Math.min(180, (item.id.charCodeAt(0) % 6) * 30)}ms">
      <div class="media-card__poster" style="${posterStyle(item.id)}">
        ${item.posterUrl ? `<img class="media-card__poster-img" src="${esc(item.posterUrl)}" alt="" loading="lazy" onerror="this.remove()" />` : ''}
        <span class="media-card__initials">${esc(initials(item.title))}</span>
        <span class="badge badge--ok">${esc(res)}</span>
        ${item.directPlay ? '<span class="badge">直连</span>' : ''}
        <span class="media-card__play">${I.play}</span>
      </div>
      <div class="media-card__body">
        <div class="media-card__title">${esc(item.title)}</div>
        <div class="media-card__meta">${meta.map((m) => `<span>${esc(m)}</span>`).join('<span class="dot"></span>')}</div>
      </div>
    </button>`;
}

function confirmDeleteRoom(roomId) {
  const room = state.rooms.find((row) => row.id === roomId);
  if (!room) return;
  openModal(`
    <div class="modal__head">
      <div><h2>删除放映室？</h2><p>「${esc(room.name)}」会被永久删除，正在观看的人会离开，相关分享码也会失效。</p></div>
      <button class="icon-btn modal__close" data-close aria-label="关闭">${I.close}</button>
    </div>
    <div class="modal__actions">
      <button class="btn" data-close>取消</button>
      <button class="btn btn--danger" id="confirm-delete-room">删除放映室</button>
    </div>`, (root, close) => {
    root.querySelector('#confirm-delete-room').onclick = async () => {
      try {
        await api(`/api/rooms/${roomId}`, { method: 'DELETE' });
        close();
        toast('放映室已删除');
        await loadHomeData();
      } catch (err) {
        toast(err.message, 'error');
      }
    };
  });
}

function openCreateRoom(preselect) {
  if (!state.media.length) {
    toast('请先上传影片，或把影片放入 media 目录后刷新', 'error');
    return;
  }
  const options = state.media.map((item) => `
    <option value="${esc(item.id)}" ${item.id === preselect ? 'selected' : ''}>
      ${esc(item.title)}（${item.height ? resLabel(item.height) : '未知'} · ${item.duration ? fmtTime(item.duration) : '--:--'}）
    </option>`).join('');

  openModal(`
    <div class="modal__head">
      <div>
        <h2>创建放映室</h2>
        <p>创建后把链接发给对方，即可同步观影。</p>
      </div>
      <button class="icon-btn modal__close" data-close aria-label="关闭">${I.close}</button>
    </div>
    <form id="room-form">
      <div class="field">
        <label for="room-media">选择影片</label>
        <select class="input" id="room-media" name="mediaId" required>${options}</select>
      </div>
      <div class="field">
        <label for="room-name">房间名称（可选）</label>
        <input class="input" id="room-name" name="name" maxlength="40" placeholder="例如：周五电影夜" />
      </div>
      <div class="modal__actions">
        <button class="btn" type="button" data-close>取消</button>
        <button class="btn btn--primary" type="submit" id="room-submit">${I.play} 创建并进入</button>
      </div>
    </form>`, (root, close) => {
    const form = root.querySelector('#room-form');
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const btn = root.querySelector('#room-submit');
      btn.disabled = true;
      try {
        const data = Object.fromEntries(new FormData(form));
        const { room } = await api('/api/rooms', { method: 'POST', body: data });
        close();
        location.href = `/room/${room.id}`;
      } catch (err) {
        toast(err.message, 'error');
        btn.disabled = false;
      }
    });
  });
}

/* ------------------------------- upload -------------------------------- */
function uploadFile(file) {
  if (!/^video\//.test(file.type) && !/\.(mp4|m4v|mkv|mov|webm|avi|ts|m2ts|flv|wmv|mpg|mpeg)$/i.test(file.name)) {
    toast('请选择视频文件', 'error');
    return;
  }
  const maxBytes = (state.cfg.maxUploadMB || 8192) * 1024 * 1024;
  if (file.size > maxBytes) {
    toast(`文件超过 ${state.cfg.maxUploadMB} MB 上限`, 'error');
    return;
  }

  const panel = document.createElement('div');
  panel.className = 'upload-panel is-open';
  panel.innerHTML = `
    <div class="upload-panel__head">${I.upload} 正在上传 <span id="upload-name">${esc(file.name)}</span></div>
    <div class="progress"><div class="progress__bar" id="upload-bar"></div></div>
    <p class="tip" id="upload-tip">0%</p>`;
  document.body.appendChild(panel);

  const xhr = new XMLHttpRequest();
  xhr.open('PUT', `/api/media/upload?filename=${encodeURIComponent(file.name)}`);
  xhr.upload.onprogress = (event) => {
    if (!event.lengthComputable) return;
    const pct = Math.round((event.loaded / event.total) * 100);
    panel.querySelector('#upload-bar').style.width = `${pct}%`;
    panel.querySelector('#upload-tip').textContent = `${pct}% · ${fmtSize(event.loaded)} / ${fmtSize(event.total)}`;
  };
  xhr.onload = () => {
    if (xhr.status >= 200 && xhr.status < 300) {
      panel.querySelector('#upload-bar').style.width = '100%';
      panel.querySelector('#upload-tip').textContent = '完成';
      toast('上传完成，正在刷新媒体库');
      setTimeout(async () => {
        panel.remove();
        state.posterRounds = 0;
        await loadHomeData();
      }, 500);
    } else {
      let message = '上传失败';
      try { message = JSON.parse(xhr.responseText).error || message; } catch { /* ignore */ }
      toast(message, 'error');
      panel.remove();
    }
  };
  xhr.onerror = () => { toast('网络中断，上传失败', 'error'); panel.remove(); };
  xhr.send(file);
}

/* -------------------------------- room --------------------------------- */
const P = {
  video: null,
  hls: null,
  roomId: null,
  joined: false,
  media: null,
  hlsState: null,
  mode: null,
  quality: null,
  switching: false,
  suppressUntil: 0,
  scrubbing: false,
  autoplayBlocked: false,
  lastServerPosition: 0,
  serverPaused: true,
  wantQuality: null,
  transcodeRequested: false,
  everLoaded: false,
  liveInfo: null,
  live: null,
  liveToken: 0,
  liveStarting: false,
  audioTracks: [],
  audioIndex: null,
  subtitleTracks: [],
  embeddedSubtitleIndex: null,
  subtitles: [],
  subtitleId: null,
  subCues: [],
  subtitleOffset: 0,
  subTimer: null,
  subTextKey: '',
};

function renderRoomPage(roomId) {
  app.innerHTML = `${topbar({ showNav: false })}
    <div class="room-page">
      <div class="room-head">
        <button class="icon-btn" id="back-btn" title="返回">${I.back}</button>
        <div class="room-head__title">
          <h1 id="room-title">正在进入放映室…</h1>
          <p id="room-sub">同步准备中</p>
        </div>
        <div class="room-head__actions">
          <button class="btn btn--sm" id="share-btn">${I.share} 分享</button>
          <button class="btn btn--sm btn--danger is-hidden" id="close-room-btn">关闭房间</button>
        </div>
      </div>
      <div class="room-layout">
        <div class="stage-wrap">
          <div class="stage" id="stage">
            <video id="video" playsinline webkit-playsinline preload="metadata"></video>
            <div class="subtitle-layer" id="subtitle-layer" aria-live="polite"></div>
            <div class="stage__overlay" id="stage-overlay">
              <div class="overlay__inner">
                <div class="spinner" id="ov-spinner"></div>
                <div class="overlay__title" id="ov-title">正在载入…</div>
                <p class="overlay__sub" id="ov-sub"></p>
                <div class="progress is-hidden" id="ov-progress"><div class="progress__bar" id="ov-bar"></div></div>
                <button class="big-play is-hidden" id="ov-play" aria-label="播放">${I.play}</button>
              </div>
            </div>
            <div class="controls" id="controls">
              <input class="seek" id="seek" type="range" min="0" max="100" step="0.1" value="0" aria-label="进度" />
              <div class="controls__row">
                <button class="icon-btn controls__btn" id="play-btn" aria-label="播放/暂停">${I.play}</button>
                <button class="btn btn--sm btn--ghost" id="back10">-10s</button>
                <button class="btn btn--sm btn--ghost" id="fwd10">+10s</button>
                <span class="controls__time mono" id="time-label">0:00 / 0:00</span>
                <span class="controls__spacer"></span>
                <button class="icon-btn controls__btn" id="mute-btn" aria-label="静音">${I.volume}</button>
                <input class="volume" id="volume" type="range" min="0" max="1" step="0.05" value="1" aria-label="音量" />
                <button class="icon-btn controls__btn controls__btn--fullscreen" id="fullscreen-btn" aria-label="全屏" title="全屏">
                  ${I.fullscreen}<span class="fs-text">全屏</span>
                </button>
              </div>
            </div>
            <button class="fs-exit" id="fs-exit" aria-label="退出全屏" title="退出全屏">${I.close}</button>
          </div>
          <div class="stage-bar">
            <span class="sync-pill" id="sync-pill"><span class="pulse"></span>连接中…</span>
            <button class="btn btn--sm btn--ghost" id="resync-btn" title="对齐到服务器进度">${I.refresh} 对齐</button>
            <div class="quality">
              <button class="btn btn--sm" id="quality-btn">画质 · <span id="quality-label">自动</span></button>
              <div class="quality__menu" id="quality-menu"></div>
            </div>
          </div>
        </div>
        <aside class="side">
          <section class="panel">
            <h3>在线观众</h3>
            <div class="viewers-row">
              <div class="avatar-stack" id="avatar-stack"></div>
              <div><strong id="viewer-count">0</strong><span> 人同步观看</span></div>
            </div>
            <div class="tip" id="viewer-names">等待其他人加入…</div>
          </section>
          <section class="panel">
            <h3>播放状态</h3>
            <div class="panel-row"><span>房主</span><strong id="owner-name">—</strong></div>
            <div class="panel-row"><span>状态</span><strong id="play-state">暂停</strong></div>
            <div class="panel-row"><span>进度</span><strong class="mono" id="position-label">0:00</strong></div>
            <div class="panel-row"><span>画质</span><strong id="quality-stat">—</strong></div>
          </section>
          <section class="panel" id="track-panel">
            <h3>音轨 / 内嵌字幕</h3>
            <div class="field field--compact" id="audio-track-field">
              <label for="audio-track-select">音轨</label>
              <select class="input" id="audio-track-select"></select>
            </div>
            <div class="field field--compact" id="embedded-sub-field">
              <label for="embedded-sub-select">内嵌字幕</label>
              <select class="input" id="embedded-sub-select">
                <option value="">关闭内嵌字幕</option>
              </select>
            </div>
            <p class="tip" id="track-tip">切换音轨会从当前进度重新起流；内嵌字幕会先提取为可同步文本。</p>
          </section>
          <section class="panel">
            <h3>画质生成</h3>
            <div class="quality-list" id="quality-list"><p class="help">加载中…</p></div>
            <p class="tip" id="transcode-tip">转码在服务端进行，完成后可随时切换画质。</p>
          </section>
          <section class="panel" id="subtitle-panel">
            <h3>字幕</h3>
            <select class="input subtitle-select" id="subtitle-select">
              <option value="">关闭字幕</option>
            </select>
            <div class="subtitle-actions">
              <label class="btn btn--sm" id="subtitle-upload" for="subtitle-file" role="button" tabindex="0">上传本地字幕</label>
              <input type="file" id="subtitle-file" accept=".srt,.ass,.ssa,.vtt" class="sr-only" />
              <button class="btn btn--sm btn--ghost" id="subtitle-nas">从 NAS 选择</button>
              <button class="btn btn--sm btn--ghost" id="subtitle-online">${I.search} 在线搜索</button>
              <button class="btn btn--sm btn--ghost" id="subtitle-scan">扫描同目录</button>
              <button class="btn btn--sm btn--danger is-hidden" id="subtitle-delete">删除</button>
            </div>
            <div class="subtitle-offset">
              <button class="btn btn--sm btn--ghost" data-sub-offset="-0.5">-0.5s</button>
              <span id="subtitle-offset-label">延迟 0.0s</span>
              <button class="btn btn--sm btn--ghost" data-sub-offset="0.5">+0.5s</button>
            </div>
            <p class="tip" id="subtitle-tip">支持 SRT / ASS / SSA / VTT，自动转 WebVTT，并与播放进度同步。</p>
          </section>
          <section class="panel">
            <h3>分享给朋友</h3>
            <p class="tip" style="margin-top:0">对方登录后打开链接，就会自动进入这个放映室。</p>
            <button class="btn btn--sm" id="share-inline" style="width:100%;margin-top:10px">${I.link} 生成分享链接</button>
          </section>
        </aside>
      </div>
    </div>`;

  bindTopbar();
  bindSubtitleControls();
  if (state.cfg?.subtitlesOnline === false) {
    document.getElementById('subtitle-online')?.classList.add('is-hidden');
  }
  if (state.user?.role === 'guest') {
    const tip = document.getElementById('subtitle-tip');
    if (tip) tip.textContent = '可上传本地字幕、从 NAS 选择或在线搜索，也可切换房间内已有字幕。分享码访客只能操作当前放映室的影片。';
  }
  if (state.user?.role === 'guest') {
    document.getElementById('share-btn')?.classList.add('is-hidden');
    document.getElementById('share-inline')?.closest('section')?.classList.add('is-hidden');
  }
  document.getElementById('back-btn').onclick = () => { location.href = '/'; };
  document.getElementById('share-btn').onclick = openShare;
  document.getElementById('share-inline').onclick = openShare;
  document.getElementById('close-room-btn').onclick = closeRoom;
  document.getElementById('resync-btn').onclick = () => {
    const video = P.video;
    if (!video) return;
    P.suppressUntil = Date.now() + 1200;
    seekAbsolute(P.lastServerPosition || 0, { forceRestart: true, autoplay: !P.serverPaused });
    toast('已对齐到服务器进度');
  };

  P.roomId = roomId;
  initRoom(roomId);
}

async function initRoom(roomId) {
  let info;
  try {
    info = await api(`/api/rooms/${roomId}`);
  } catch (err) {
    if (err.status === 401) { renderAuth(`/room/${roomId}`); return; }
    toast(err.message, 'error');
    setTimeout(() => { location.href = '/'; }, 900);
    return;
  }

  state.roomInfo = info;
  P.media = info.media;
  P.hlsState = info.hls;
  P.liveInfo = info.live || null;
  P.subtitles = [];
  P.subtitleId = null;
  P.subCues = [];
  P.subTextKey = '';

  document.getElementById('room-title').textContent = info.room.name;
  document.getElementById('owner-name').textContent = info.room.ownerName;
  if (state.user?.id === info.room.ownerId || state.user?.role === 'admin') {
    document.getElementById('close-room-btn').classList.remove('is-hidden');
  }
  renderViewers(info.viewers || []);
  renderQualityMenu();
  renderTranscodePanel();
  updateRoomMeta(info.media);

  if (!info.media) {
    showOverlay({ title: '影片文件不在了', sub: '请联系房主重新选择影片。', spinner: false });
    return;
  }

  bindPlayer(info.media);
  loadSubtitles();
  connectSocket(roomId);
}

function updateRoomMeta(media) {
  const el = document.getElementById('room-sub');
  if (!el) return;
  if (!media) { el.textContent = '影片信息缺失'; return; }
  const bits = [
    media.height ? resLabel(media.height) : null,
    media.duration ? fmtTime(media.duration) : null,
    media.videoCodec ? media.videoCodec.toUpperCase() : null,
    fmtSize(media.size),
  ].filter(Boolean);
  el.textContent = bits.join(' · ');
}

function connectSocket(roomId) {
  if (!window.io) { toast('实时同步脚本未加载，请刷新页面', 'error'); return; }
  const socket = window.io({ withCredentials: true });
  state.socket = socket;

  socket.on('connect', () => {
    setSyncPill('live', '已同步');
    if (P.joined) joinRoomAgain(roomId);
  });
  socket.on('disconnect', () => setSyncPill('warn', '连接断开，重连中…'));
  socket.on('connect_error', (err) => {
    setSyncPill('warn', err?.message === 'unauthorized' ? '登录失效' : '连接中…');
  });

  socket.on('sync:state', onRemoteState);
  socket.on('sync:clock', onServerClock);
  socket.on('viewers', (payload) => renderViewers(payload.viewers || []));
  socket.on('hls:progress', onHlsProgress);
  socket.on('subtitles:changed', (payload) => {
    if (payload?.mediaId && payload.mediaId === P.media?.id) loadSubtitles();
  });
  socket.on('playback:settings', (payload) => {
    const previousTolerance = Number(state.playback?.toleranceSeconds);
    const previousSubtitle = Number(state.playback?.subtitleCheckMs);
    const next = { ...(state.playback || {}) };
    let changed = false;
    const seconds = Number(payload?.toleranceSeconds);
    if (Number.isFinite(seconds)) {
      next.toleranceSeconds = seconds;
      if (seconds !== previousTolerance) changed = true;
    }
    const subtitleMs = Math.round(Number(payload?.subtitleCheckMs));
    if (Number.isFinite(subtitleMs) && subtitleMs >= 50 && subtitleMs <= 2000) {
      next.subtitleCheckMs = subtitleMs;
      if (subtitleMs !== previousSubtitle) changed = true;
    }
    state.playback = next;
    restartSubtitleTimer();
    if (P.roomId && changed) {
      const parts = [];
      if (next.toleranceSeconds !== previousTolerance) parts.push(`时差 ±${next.toleranceSeconds} 秒`);
      if (next.subtitleCheckMs !== previousSubtitle) parts.push(`字幕 ${next.subtitleCheckMs} ms`);
      if (parts.length) toast(`同步设置已更新：${parts.join(' · ')}`);
    }
  });
  socket.on('room:closed', () => {
    toast('房主已关闭放映室');
    setTimeout(() => { location.href = '/'; }, 900);
  });

  joinRoom(roomId);
}

function joinRoom(roomId, { rejoin = false } = {}) {
  state.socket.emit('room:join', { roomId }, (res) => {
    if (!res?.ok) {
      toast(res?.error || '无法进入放映室', 'error');
      setTimeout(() => { location.href = '/'; }, 900);
      return;
    }
    P.joined = true;
    P.media = res.snapshot.media;
    P.hlsState = res.snapshot.hls;
    P.liveInfo = res.snapshot.live || P.liveInfo;
    P.serverPaused = res.snapshot.playback.paused;
    P.lastServerPosition = res.snapshot.playback.position;
    renderViewers(res.snapshot.viewers || []);
    renderQualityMenu();

    if (rejoin) {
      applyPlayback(res.snapshot.playback, { force: true });
      return;
    }
    startPlayback(res.snapshot.playback);
  });
}

function joinRoomAgain(roomId) {
  joinRoom(roomId, { rejoin: true });
}

/* ------------------------------- player -------------------------------- */
function liveMode() {
  return state.cfg?.transcodeMode === 'live';
}

function mediaDuration() {
  const fromMedia = Number(P.media?.duration);
  if (fromMedia > 0) return fromMedia;
  const fromVideo = Number(P.video?.duration);
  return Number.isFinite(fromVideo) && fromVideo > 0 ? fromVideo : 0;
}

function currentPosition() {
  const video = P.video;
  if (!video) return 0;
  const local = Number(video.currentTime) || 0;
  return (P.mode === 'live' || P.mode === 'webm') && P.live ? (Number(P.live.base) || 0) + local : local;
}

function liveHeights() {
  return Array.isArray(P.liveInfo?.heights) ? P.liveInfo.heights : [];
}

function liveDefaultHeight() {
  return Number(P.liveInfo?.defaultHeight) || 720;
}

function seekAbsolute(position, { forceRestart = false, autoplay } = {}) {
  const video = P.video;
  if (!video) return;
  const duration = mediaDuration();
  let target = Number(position);
  if (!Number.isFinite(target)) target = 0;
  target = Math.max(0, duration ? Math.min(target, duration) : target);

  if ((P.mode === 'live' || P.mode === 'webm') && P.live) {
    if (P.mode === 'webm' || forceRestart) {
      restartLive(target, { autoplay });
      return;
    }
    const rel = target - (Number(P.live.base) || 0);
    const ranges = video.seekable;
    let within = false;
    for (let i = 0; i < ranges.length; i += 1) {
      if (rel >= ranges.start(i) - 0.2 && rel <= ranges.end(i) - 0.35) {
        within = true;
        break;
      }
    }
    if (!within) {
      restartLive(target, { autoplay });
      return;
    }
    try { video.currentTime = rel; } catch { /* ignore */ }
    return;
  }
  try { video.currentTime = target; } catch { /* ignore */ }
}

const TRACK_LANGS = {
  zh: '中文', zho: '中文', chi: '中文', 'zh-Hant': '繁体中文', 'zh-Hans': '简体中文',
  en: '英语', eng: '英语', ja: '日语', jpn: '日语', ko: '韩语', kor: '韩语',
  fr: '法语', fre: '法语', de: '德语', ger: '德语', es: '西班牙语', spa: '西班牙语', und: '未知',
};

function trackLangLabel(code) {
  const key = String(code || '').toLowerCase();
  if (TRACK_LANGS[key]) return TRACK_LANGS[key];
  if (key.startsWith('zh')) return '中文';
  if (key.startsWith('en')) return '英语';
  return code || '';
}

function defaultAudioTrack() {
  return P.audioTracks.find((track) => track.default) || P.audioTracks[0] || null;
}

function audioTrackLabel(track) {
  const bits = [`音轨 ${(track.ordinal ?? 0) + 1}`];
  const lang = trackLangLabel(track.language);
  if (lang) bits.push(lang);
  if (track.title) bits.push(track.title);
  if (track.codec) bits.push(String(track.codec).toUpperCase());
  if (track.channels === 2) bits.push('立体声');
  else if (track.channels > 2) bits.push(`${track.channels} 声道`);
  if (track.default) bits.push('默认');
  return bits.join(' · ');
}

function embeddedTrackLabel(track) {
  const bits = [`内嵌 ${(track.ordinal ?? 0) + 1}`];
  const lang = trackLangLabel(track.language);
  if (lang) bits.push(lang);
  if (track.title) bits.push(track.title);
  if (track.codec) bits.push(String(track.codec).toUpperCase());
  if (!track.text) bits.push('图片字幕，暂不支持');
  if (track.default) bits.push('默认');
  return bits.join(' · ');
}

function renderTrackPanel() {
  const panel = document.getElementById('track-panel');
  if (!panel) return;
  const audioSelect = document.getElementById('audio-track-select');
  const subSelect = document.getElementById('embedded-sub-select');
  const audioField = document.getElementById('audio-track-field');
  const subField = document.getElementById('embedded-sub-field');
  const tip = document.getElementById('track-tip');
  const hasAudio = P.audioTracks.length > 0;
  const hasSubs = P.subtitleTracks.length > 0;
  panel.classList.toggle('is-hidden', !hasAudio && !hasSubs);
  audioField?.classList.toggle('is-hidden', !hasAudio);
  subField?.classList.toggle('is-hidden', !hasSubs);

  if (audioSelect) {
    audioSelect.innerHTML = P.audioTracks.map((track) => `
      <option value="${track.index}">${esc(audioTrackLabel(track))}</option>`).join('');
    audioSelect.value = P.audioIndex !== null ? String(P.audioIndex) : '';
    audioSelect.onchange = () => selectAudioTrack(Number(audioSelect.value));
  }
  if (subSelect) {
    subSelect.innerHTML = ['<option value="">关闭内嵌字幕</option>', ...P.subtitleTracks.map((track) => {
      const existing = P.subtitles.find((row) => row.source === 'embedded' && row.embeddedIndex === track.index);
      return `<option value="${track.index}">${esc(embeddedTrackLabel(track))}${existing ? ' · 已导入' : ''}</option>`;
    })].join('');
    subSelect.value = P.embeddedSubtitleIndex !== null ? String(P.embeddedSubtitleIndex) : '';
    subSelect.onchange = () => selectEmbeddedSubtitle(subSelect.value);
  }
  if (tip) {
    const guestNote = state.user?.role === 'guest' ? '分享码访客也可以切换音轨，只影响自己的播放。' : '';
    tip.textContent = liveMode()
      ? `切换音轨会从当前进度重新起流；内嵌字幕会提取为可同步文本。${guestNote}`
      : '当前为预转码模式，音轨切换不可用；内嵌字幕可提取为可同步文本。';
  }
}

function selectAudioTrack(index) {
  const track = P.audioTracks.find((row) => row.index === index);
  if (!track) return;
  if (!liveMode()) {
    toast('当前为预转码模式，无法切换内嵌音轨', 'error');
    renderTrackPanel();
    return;
  }
  P.audioIndex = index;
  renderTrackPanel();
  const video = P.video;
  if (!video) return;
  const position = currentPosition();
  const playing = !video.paused;
  if (P.mode === 'webm') {
    startWebmLive(position, { height: P.live?.height, autoplay: playing, audioIndex: index });
    return;
  }
  if (P.mode === 'live') {
    startLive(position, {
      height: P.live?.height,
      autoplay: playing,
      copy: Boolean(P.live?.copy),
      audioIndex: index,
    });
    return;
  }
  if (P.mode === 'direct') {
    const preferred = defaultAudioTrack();
    if (preferred && preferred.index === index) {
      toast(`已切换到${trackLangLabel(track.language) || '默认'}音轨`);
      return;
    }
    startLive(position, {
      autoplay: playing,
      copy: Boolean(P.liveInfo?.copy),
      audioIndex: index,
    });
    return;
  }
  // 还没开始播放：只记住选择，起播后会使用它。
  P.audioIndex = index;
}

async function selectEmbeddedSubtitle(value) {
  if (!value) {
    const current = P.subtitles.find((row) => row.id === P.subtitleId);
    P.embeddedSubtitleIndex = null;
    if (current?.source === 'embedded') await selectSubtitle('');
    renderTrackPanel();
    return;
  }
  const index = Number(value);
  const track = P.subtitleTracks.find((row) => row.index === index);
  if (!track) return;
  if (!track.text) {
    toast('这是一个图片字幕轨，暂不支持转为文本', 'error');
    renderTrackPanel();
    return;
  }
  const select = document.getElementById('embedded-sub-select');
  if (select) select.disabled = true;
  try {
    toast('正在提取内嵌字幕…');
    const result = await api(`/api/media/${P.media.id}/subtitles/embedded`, {
      method: 'POST',
      body: { streamIndex: index },
    });
    P.embeddedSubtitleIndex = index;
    await loadSubtitles({ selectId: result.subtitle.id });
    toast(result.reused ? '该内嵌字幕已导入' : '内嵌字幕已提取并启用');
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    if (select) select.disabled = false;
    renderTrackPanel();
  }
}

function bindPlayer(media) {
  const video = document.getElementById('video');
  P.video = video;
  P.audioTracks = Array.isArray(media.audioTracks) ? media.audioTracks : [];
  P.subtitleTracks = Array.isArray(media.subtitleTracks) ? media.subtitleTracks : [];
  P.subtitles = [];
  P.audioIndex = defaultAudioTrack()?.index ?? null;
  P.embeddedSubtitleIndex = null;
  renderTrackPanel();
  video.volume = Number(localStorage.getItem('cinesync-volume') ?? '1');
  video.muted = localStorage.getItem('cinesync-muted') === '1';

  const playBtn = document.getElementById('play-btn');
  const seek = document.getElementById('seek');
  const timeLabel = document.getElementById('time-label');
  const muteBtn = document.getElementById('mute-btn');
  const volume = document.getElementById('volume');
  volume.value = String(video.muted ? 0 : video.volume);

  video.addEventListener('play', () => {
    playBtn.innerHTML = I.pause;
    setPlayStateLabel(true);
    if (P.suppressUntil > Date.now()) return;
    emitSync('play', currentPosition());
  });
  video.addEventListener('pause', () => {
    playBtn.innerHTML = I.play;
    setPlayStateLabel(false);
    if (video.ended || P.suppressUntil > Date.now()) return;
    emitSync('pause', currentPosition());
  });
  video.addEventListener('seeked', () => {
    if (P.scrubbing || P.suppressUntil > Date.now()) return;
    emitSync('seek', currentPosition());
  });
  video.addEventListener('timeupdate', () => {
    const duration = mediaDuration();
    if (!duration) return;
    const position = currentPosition();
    const pct = (position / duration) * 100;
    if (!P.scrubbing) {
      seek.value = String(position);
      seek.style.setProperty('--p', `${pct}%`);
    }
    timeLabel.textContent = `${fmtTime(position)} / ${fmtTime(duration)}`;
    const pos = document.getElementById('position-label');
    if (pos) pos.textContent = fmtTime(position);
  });
  video.addEventListener('loadedmetadata', () => {
    seek.max = String(mediaDuration() || 0);
    timeLabel.textContent = `0:00 / ${fmtTime(mediaDuration())}`;
  });
  video.addEventListener('volumechange', () => {
    localStorage.setItem('cinesync-volume', String(video.volume));
    localStorage.setItem('cinesync-muted', video.muted ? '1' : '0');
    muteBtn.innerHTML = video.muted || video.volume === 0 ? I.muted : I.volume;
    volume.value = String(video.muted ? 0 : video.volume);
  });
  video.addEventListener('ended', () => {
    playBtn.innerHTML = I.play;
    setPlayStateLabel(false);
    if (!P.switching) emitSync('pause', mediaDuration() || currentPosition());
    showOverlay({ title: '播放结束', sub: '可以拖动进度条重播，或等待对方操作。', spinner: false });
  });
  video.addEventListener('error', () => {
    if (P.switching || !P.media) return;
    const err = video.error;
    if (!err) return;
    if (P.mode === 'webm') {
      const now = Date.now();
      P.webmRetries = (P.webmRetries || 0) + 1;
      if (P.webmRetries > 3) {
        showOverlay({ title: 'WebM 播放失败', sub: '请切换 480p 或刷新页面重试。', spinner: false });
        return;
      }
      if (now - (P.webmRetryAt || 0) > 3000) {
        P.webmRetryAt = now;
        toast('WebM 实时流中断，正在重新起流');
        restartLive(currentPosition(), { autoplay: true });
      }
      return;
    }
    if (P.mode === 'direct') {
      P.h264Broken = true;
      toast('原画解码失败，已切换到 WebM 兼容流');
      startWebmLive(currentPosition(), { autoplay: true });
    }
  });
  video.addEventListener('waiting', () => {
    if (P.everLoaded) document.getElementById('stage').classList.add('is-buffering');
  });
  video.addEventListener('playing', () => {
    P.everLoaded = true;
    P.webmRetries = 0;
    hideOverlay();
    document.getElementById('stage').classList.remove('is-buffering');
  });

  restartSubtitleTimer();
  video.addEventListener('seeked', () => updateSubtitleLayer(true));

  playBtn.onclick = togglePlay;
  muteBtn.onclick = () => { video.muted = !video.muted; };
  volume.oninput = () => { video.volume = Number(volume.value); video.muted = video.volume === 0; };
  document.getElementById('back10').onclick = () => { seekAbsolute(currentPosition() - 10); };
  document.getElementById('fwd10').onclick = () => { seekAbsolute(currentPosition() + 10); };
  document.getElementById('fullscreen-btn').onclick = toggleFullscreen;
  document.getElementById('fs-exit').onclick = exitPseudoFullscreen;
  window.addEventListener('resize', () => {
    if (document.getElementById('stage')?.classList.contains('is-pseudo-fullscreen')) {
      syncFullscreenViewport();
    }
  });
  window.visualViewport?.addEventListener('resize', () => {
    if (document.getElementById('stage')?.classList.contains('is-pseudo-fullscreen')) {
      syncFullscreenViewport();
    }
  });
  document.getElementById('ov-play').onclick = () => {
    hideOverlay();
    P.autoplayBlocked = false;
    if (Number.isFinite(P.lastServerPosition) && Math.abs(currentPosition() - P.lastServerPosition) > 1) {
      P.suppressUntil = Date.now() + 1000;
      seekAbsolute(P.lastServerPosition, { forceRestart: true, autoplay: true });
    }
    safePlay();
  };

  seek.addEventListener('input', () => {
    P.scrubbing = true;
    const value = Number(seek.value);
    const duration = mediaDuration();
    seek.style.setProperty('--p', `${duration ? (value / duration) * 100 : 0}%`);
    timeLabel.textContent = `${fmtTime(value)} / ${fmtTime(duration)}`;
    P.suppressUntil = Date.now() + 800;
    if (P.mode === 'live') {
      const rel = value - (Number(P.live?.base) || 0);
      const ranges = video.seekable;
      for (let i = 0; i < ranges.length; i += 1) {
        if (rel >= ranges.start(i) - 0.2 && rel <= ranges.end(i) - 0.35) {
          try { video.currentTime = rel; } catch { /* ignore */ }
          break;
        }
      }
    } else {
      video.currentTime = value;
    }
  });
  seek.addEventListener('change', () => {
    P.scrubbing = false;
    P.suppressUntil = Date.now() + 600;
    const value = Number(seek.value);
    emitSync('seek', value);
    seekAbsolute(value);
  });

  const stage = document.getElementById('stage');
  const showControls = () => {
    stage.classList.add('is-active');
    clearTimeout(P.controlsTimer);
    if (!video.paused) P.controlsTimer = setTimeout(() => stage.classList.remove('is-active'), 2600);
  };
  stage.addEventListener('mousemove', showControls);
  stage.addEventListener('touchstart', showControls, { passive: true });
  stage.addEventListener('mouseleave', () => { if (!video.paused) stage.classList.remove('is-active'); });
  stage.classList.add('is-active');

  document.getElementById('quality-btn').onclick = (event) => {
    event.stopPropagation();
    document.getElementById('quality-menu').classList.toggle('is-open');
  };
  document.addEventListener('click', (event) => {
    if (!event.target.closest('.quality')) document.getElementById('quality-menu').classList.remove('is-open');
  });
  document.addEventListener('keydown', (event) => {
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    if (event.code === 'Space') { event.preventDefault(); togglePlay(); }
    if (event.code === 'ArrowRight') { event.preventDefault(); seekAbsolute(currentPosition() + 5); }
    if (event.code === 'ArrowLeft') { event.preventDefault(); seekAbsolute(currentPosition() - 5); }
    if (event.key === 'f') toggleFullscreen();
  });
}

function togglePlay() {
  const video = P.video;
  if (!video) return;
  if (video.paused) safePlay();
  else video.pause();
}

function safePlay() {
  const video = P.video;
  if (!video) return;
  const promise = video.play();
  if (promise?.catch) {
    promise.catch((err) => {
      if (err?.name === 'NotAllowedError') {
        P.autoplayBlocked = true;
        showOverlay({
          title: '点击继续同步播放',
          sub: '浏览器限制自动播放，点一下即可继续。',
          spinner: false,
          play: true,
        });
      }
    });
  }
}

function isIOSDevice() {
  const ua = navigator.userAgent || '';
  return /iPad|iPhone|iPod/.test(ua)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

let pseudoScrollY = 0;

function syncFullscreenViewport() {
  const vv = window.visualViewport;
  const root = document.documentElement;
  if (!vv) {
    root.style.removeProperty('--fs-h');
    root.style.removeProperty('--fs-top');
    return;
  }
  root.style.setProperty('--fs-h', `${Math.round(vv.height)}px`);
  root.style.setProperty('--fs-top', `${Math.round(vv.offsetTop)}px`);
}

function exitPseudoFullscreen() {
  const stage = document.getElementById('stage');
  if (!stage) return;
  const wasFullscreen = stage.classList.contains('is-pseudo-fullscreen');
  stage.classList.remove('is-pseudo-fullscreen');
  document.documentElement.classList.remove('has-fullscreen');
  document.body.classList.remove('has-fullscreen');
  if (wasFullscreen) {
    try { window.scrollTo(0, pseudoScrollY); } catch { /* ignore */ }
  }
}

function enterPseudoFullscreen() {
  const stage = document.getElementById('stage');
  if (!stage) return;
  pseudoScrollY = window.scrollY || 0;
  stage.classList.add('is-pseudo-fullscreen', 'is-active');
  document.documentElement.classList.add('has-fullscreen');
  document.body.classList.add('has-fullscreen');
  syncFullscreenViewport();
  // iOS 上让地址栏收起后，visualViewport 会变化，需要重新贴合。
  window.setTimeout(syncFullscreenViewport, 320);
}

function attemptNativeVideoFullscreen(video) {
  let entered = false;
  let timer = null;
  const hadPlaysinline = video.hasAttribute('playsinline');
  const hadWebkitPlaysinline = video.hasAttribute('webkit-playsinline');

  const restoreAttrs = () => {
    if (hadPlaysinline) video.setAttribute('playsinline', '');
    if (hadWebkitPlaysinline) video.setAttribute('webkit-playsinline', '');
  };
  const cleanup = () => {
    clearTimeout(timer);
    video.removeEventListener('webkitbeginfullscreen', onBegin);
    video.removeEventListener('webkitendfullscreen', onEnd);
    document.removeEventListener('webkitfullscreenchange', onChange);
  };
  function onBegin() {
    if (entered) return;
    entered = true;
    clearTimeout(timer);
    document.body.classList.add('has-native-fullscreen');
  }
  function onEnd() {
    cleanup();
    restoreAttrs();
    document.body.classList.remove('has-native-fullscreen');
  }
  function onChange() {
    if (video.webkitDisplayingFullscreen) onBegin();
    else if (entered) onEnd();
  }
  function fallback() {
    if (entered || video.webkitDisplayingFullscreen) return;
    cleanup();
    restoreAttrs();
    enterPseudoFullscreen();
  }

  video.addEventListener('webkitbeginfullscreen', onBegin);
  video.addEventListener('webkitendfullscreen', onEnd);
  document.addEventListener('webkitfullscreenchange', onChange);

  try {
    // iOS 17+ 在 playsinline 已生效时，直接调用 webkitEnterFullscreen 可能被忽略。
    // 必须在同一个用户手势调用栈里同步移除并调用，不能放进 setTimeout/await。
    if (hadPlaysinline) video.removeAttribute('playsinline');
    if (hadWebkitPlaysinline) video.removeAttribute('webkit-playsinline');
    if (typeof video.webkitEnterFullscreen !== 'function') {
      fallback();
      return;
    }
    video.webkitEnterFullscreen();
    timer = setTimeout(fallback, 1200);
  } catch {
    fallback();
  }
}

function toggleFullscreen() {
  const stage = document.getElementById('stage');
  const video = P.video;
  if (!stage) return;

  if (document.fullscreenElement) {
    document.exitFullscreen?.();
    return;
  }
  if (stage.classList.contains('is-pseudo-fullscreen')) {
    exitPseudoFullscreen();
    return;
  }

  // iPhone / iPad：原生 video 全屏是唯一能隐藏 Safari 地址栏的方式。
  // 开字幕时原生播放器不显示自定义字幕层，因此用伪全屏保留字幕；
  // 原生全屏失败时也会在 1.2 秒内自动回退到伪全屏。
  if (isIOSDevice()) {
    if (video && typeof video.webkitEnterFullscreen === 'function' && !P.subtitleId) {
      attemptNativeVideoFullscreen(video);
      return;
    }
    enterPseudoFullscreen();
    return;
  }

  if (stage.requestFullscreen) {
    try {
      const result = stage.requestFullscreen();
      if (result?.catch) result.catch(() => enterPseudoFullscreen());
      return;
    } catch {
      enterPseudoFullscreen();
      return;
    }
  }
  if (video?.webkitEnterFullscreen) {
    try { video.webkitEnterFullscreen(); return; } catch { /* fall through */ }
  }
  enterPseudoFullscreen();
}

/* ---------------------------- source handling --------------------------- */
function canPlayNativeHls() {
  const video = P.video || document.createElement('video');
  return video.canPlayType('application/vnd.apple.mpegurl') !== '';
}

function canPlayH264() {
  const video = P.video || document.createElement('video');
  return video.canPlayType('video/mp4; codecs="avc1.42E01E,mp4a.40.2"') !== '';
}

function isFirefox() {
  const ua = navigator.userAgent || '';
  return /Firefox/i.test(ua) && !/FxiOS|iPhone|iPad|iPod/i.test(ua);
}

function shouldUseWebm() {
  return liveMode() && (P.h264Broken || !canPlayH264());
}

function canDirectPlay() {
  if (!P.media?.directPlay) return false;
  if (P.media.videoCodec === 'h264' && (P.h264Broken || !canPlayH264())) return false;
  // 浏览器直连无法可靠切换容器音轨；多音轨统一走 HLS。
  if (P.audioTracks.length > 1) return false;
  return true;
}

/**
 * 只有 Safari / iOS 才优先用系统 HLS。Chrome 158+ 的 canPlayType 会返回
 * "maybe"，但并不能播放我们的 MPEG-TS EVENT 列表，必须走 hls.js。
 */
function preferNativeHls() {
  const ua = navigator.userAgent || '';
  const iOS = /iPad|iPhone|iPod/.test(ua)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const safari = /Safari/.test(ua)
    && !/Chrome|CriOS|Chromium|Edg|OPR|Firefox|FxiOS/i.test(ua);
  return iOS || safari;
}

function rungUrl(mediaId, height) {
  return `/hls/${mediaId}/${height}/index.m3u8`;
}

function pickInitialSource() {
  const media = P.media;
  if (!media) return null;
  if (media.directPlay) return { mode: 'direct', url: media.streamUrl, label: '原画' };
  const ready = P.hlsState?.readyHeights || [];
  if (ready.length) {
    const height = ready[ready.length - 1];
    return { mode: 'hls', height, url: rungUrl(media.id, height), label: `${height}p` };
  }
  return null;
}

function startPlayback(playback) {
  P.serverPaused = playback.paused;
  P.lastServerPosition = playback.position;
  if (canDirectPlay()) {
    loadSource(
      { mode: 'direct', url: P.media.streamUrl, label: '原画' },
      { position: playback.position, autoplay: !playback.paused },
    );
    return;
  }
  if (liveMode()) {
    startLive(playback.position, {
      autoplay: !playback.paused,
      copy: Boolean(P.liveInfo?.copy),
    });
    return;
  }
  const source = pickInitialSource();
  if (!source) {
    renderTranscodePanel();
    showOverlay({
      title: '正在准备可播放画质',
      sub: P.media?.directPlay === false ? '源文件需要服务端转码，正在生成 480p 起步的播放流…' : '加载中…',
      progress: 0,
      spinner: true,
    });
    startTranscode();
    return;
  }
  loadSource(source, { position: playback.position, autoplay: !playback.paused });
}

function loadSource(source, { position = 0, autoplay = false } = {}) {
  const video = P.video;
  if (!video) return;
  P.switching = true;
  P.suppressUntil = Date.now() + 5000;
  P.mode = source.mode;
  if (source.mode !== 'live' && source.mode !== 'webm') P.live = null;
  P.quality = source.height || null;
  P.wantQuality = null;

  if (P.hls) {
    try { P.hls.destroy(); } catch { /* ignore */ }
    P.hls = null;
  }
  try { video.pause(); } catch { /* ignore */ }
  video.removeAttribute('src');
  video.load();

  const begin = () => {
    // WebM 是实时管道，不能 seek；设置 currentTime 会让 Firefox 重连并卡住
    if (source.mode !== 'webm') {
      if (position > 0.05) {
        try { video.currentTime = Math.min(position, video.duration || position); } catch { /* ignore */ }
      } else if (video.paused) {
        try { video.currentTime = 0.05; } catch { /* ignore */ }
      }
    }
    P.switching = false;
    P.suppressUntil = Date.now() + 900;
    P.everLoaded = true;
    hideOverlay();
    updateQualityLabel();
    if (autoplay) safePlay();
    updatePlayButton();
  };

  if ((source.mode === 'live' || source.mode === 'webm') && P.live) {
    const liveRef = P.live;
    const calibrate = () => {
      if (P.mode !== 'live' || P.live !== liveRef || liveRef.calibrated) return;
      if (video.readyState < 2) return;
      const local = Number(video.currentTime) || 0;
      liveRef.base = (Number(liveRef.requested) || 0) - local;
      liveRef.calibrated = true;
    };
    video.addEventListener('seeked', calibrate, { once: true });
    video.addEventListener('playing', calibrate, { once: true });
    video.addEventListener('timeupdate', calibrate, { once: true });
  }

  const wantsHls = source.mode === 'hls' || source.mode === 'live';
  const useHlsJs = wantsHls && !preferNativeHls() && Boolean(window.Hls?.isSupported?.());
  if (wantsHls && !useHlsJs && !canPlayNativeHls()) {
    showOverlay({ title: '当前浏览器不支持 HLS 播放', sub: '请使用 Chrome / Edge / Safari 最新版本。', spinner: false });
    return;
  }
  if (useHlsJs) {
    const hls = new window.Hls({
      enableWorker: true,
      backBufferLength: 120,
      maxBufferLength: source.mode === 'live' ? 30 : 40,
      maxMaxBufferLength: 120,
      ...(source.mode === 'live'
        ? { startPosition: 0, liveSyncDurationCount: 1, maxLiveSyncPlaybackRate: 1 }
        : {}),
    });
    P.hls = hls;
    hls.on(window.Hls.Events.MANIFEST_PARSED, begin);
    hls.on(window.Hls.Events.ERROR, onHlsError);
    hls.loadSource(source.url);
    hls.attachMedia(video);
  } else {
    const onMeta = () => {
      video.removeEventListener('loadedmetadata', onMeta);
      begin();
    };
    video.addEventListener('loadedmetadata', onMeta);
    video.src = source.url;
    video.load();
  }
  updateQualityLabel();
  updateQualityStat();
}

function startWebmLive(position, { height, autoplay = true, audioIndex = P.audioIndex } = {}) {
  const media = P.media;
  if (!media) return;
  P.liveToken += 1;
  P.liveStarting = false;
  const chosen = height || P.live?.height || liveDefaultHeight();
  P.live = {
    base: position,
    requested: position,
    height: chosen,
    format: 'webm',
    audioIndex,
    calibrated: false,
  };
  P.liveInfo = P.liveInfo || liveInfoFallback(media);
  P.hlsState = null;
  const url = `/api/media/${media.id}/live-webm?position=${encodeURIComponent(position)}&height=${encodeURIComponent(chosen)}&audioIndex=${encodeURIComponent(audioIndex ?? '')}`;
  showOverlay({
    title: '正在实时转码（WebM）',
    sub: '当前浏览器不支持 H.264，使用 Firefox 兼容的 WebM/VP8 起流…',
    spinner: true,
  });
  loadSource(
    { mode: 'webm', url, height: chosen, label: `${chosen}p WebM` },
    { position: 0, autoplay },
  );
  renderQualityMenu();
  renderTranscodePanel();
}

function liveInfoFallback(media) {
  const max = Math.min(Number(media.height) || 1080, Number(state.cfg?.hlsMaxHeight) || 1080);
  const heights = [480, 720, 1080, 1440, 2160].filter((h) => h <= max);
  if (!heights.length) heights.push(Math.max(2, Math.round((Number(media.height) || 480) / 2) * 2));
  return { heights, defaultHeight: heights.includes(720) ? 720 : heights[heights.length - 1] };
}

async function startLive(position, { height, autoplay = true, copy = false, audioIndex = P.audioIndex } = {}) {
  const media = P.media;
  if (!media) return;
  if (shouldUseWebm()) {
    startWebmLive(position, { height, autoplay, audioIndex });
    return;
  }
  const token = ++P.liveToken;
  P.liveStarting = true;
  showOverlay({
    title: '正在实时转码',
    sub: '从当前进度起流，首片生成后立即播放…',
    spinner: true,
  });
  try {
    const res = await api(`/api/media/${media.id}/live`, {
      method: 'POST',
      body: {
        position,
        height: height || P.live?.height || liveDefaultHeight(),
        copy: Boolean(copy) && Boolean(P.liveInfo?.copy),
        audioIndex,
      },
    });
    if (token !== P.liveToken) return;
    P.live = {
      sessionId: res.sessionId,
      base: res.base,
      requested: res.base,
      height: res.height,
      copy: Boolean(res.copy),
      audioIndex: res.audioIndex ?? audioIndex,
      format: 'hls',
      calibrated: false,
    };
    P.liveInfo = res.live || P.liveInfo;
    P.audioIndex = res.audioIndex ?? audioIndex;
    P.hlsState = null;
    loadSource(
      { mode: 'live', url: res.url, height: res.height, label: `${res.height}p` },
      { position: 0, autoplay },
    );
    renderQualityMenu();
    renderTranscodePanel();
  } catch (err) {
    if (token !== P.liveToken) return;
    if (copy) {
      toast('原画直接封装失败，已改用实时转码');
      startLive(position, { height: liveDefaultHeight(), autoplay, copy: false, audioIndex });
      return;
    }
    showOverlay({ title: '实时转码失败', sub: err.message, spinner: false });
    toast(err.message, 'error');
  } finally {
    if (token === P.liveToken) {
      P.liveStarting = false;
      const pending = P.pendingLivePosition;
      P.pendingLivePosition = null;
      if (pending !== null && pending !== undefined && Math.abs(pending - position) > 0.5) {
        startLive(pending, { autoplay: true, height: P.live?.height, copy: Boolean(P.live?.copy), audioIndex: P.audioIndex });
      }
    }
  }
}

function restartLive(position, { autoplay = true } = {}) {
  if (P.liveStarting) {
    P.pendingLivePosition = position;
    return;
  }
  startLive(position, {
    autoplay,
    height: P.live?.height,
    copy: Boolean(P.live?.copy),
    audioIndex: P.audioIndex,
  });
}

function onHlsError(_event, data) {
  if (!data?.fatal) return;
  const hls = P.hls;
  if (!hls) return;
  if (P.mode === 'live' && (data.response?.code === 404 || data.response?.code === 410)) {
    restartLive(currentPosition(), { autoplay: true });
    return;
  }
  if (P.mode === 'live' && data.type === window.Hls.ErrorTypes.MEDIA_ERROR && !P.h264Broken) {
    P.h264Broken = true;
    toast('H.264 解码失败，已切换到 WebM 兼容流');
    startWebmLive(currentPosition(), { autoplay: true });
    return;
  }
  if (data.type === window.Hls.ErrorTypes.NETWORK_ERROR) {
    toast('网络波动，正在重试…');
    hls.startLoad();
  } else if (data.type === window.Hls.ErrorTypes.MEDIA_ERROR) {
    hls.recoverMediaError();
  } else {
    toast('播放出错，请尝试切换画质', 'error');
  }
}

function chooseQuality(key) {
  document.getElementById('quality-menu').classList.remove('is-open');
  const video = P.video;
  if (!video) return;
  const position = currentPosition();
  const playing = !video.paused;

  if (key === 'direct') {
    if (!canDirectPlay()) { toast('当前浏览器无法解码原画，请选择下方转码画质', 'error'); return; }
    loadSource({ mode: 'direct', url: P.media.streamUrl, label: '原画' }, { position, autoplay: playing });
    return;
  }

  if (key === 'copy') {
    if (!P.liveInfo?.copy) { toast('该片源不支持原画直接封装', 'error'); return; }
    startLive(position, { copy: true, autoplay: playing });
    return;
  }

  const height = Number(key);
  if (liveMode()) {
    startLive(position, { height, autoplay: playing });
    return;
  }
  const rung = P.hlsState?.rungs?.find((r) => r.height === height);
  if (!rung) return;
  if (rung.status === 'done') {
    loadSource({ mode: 'hls', height, url: rungUrl(P.media.id, height), label: `${height}p` }, { position, autoplay: playing });
    return;
  }
  P.wantQuality = height;
  if (rung.status === 'error') P.transcodeRequested = false;
  startTranscode();
  toast(`正在生成 ${height}p，完成后会自动切换`);
  renderQualityMenu();
  renderTranscodePanel();
}

async function startTranscode() {
  if (liveMode()) {
    startLive(currentPosition(), { autoplay: !P.serverPaused });
    return;
  }
  if (P.transcodeRequested || !P.media) return;
  P.transcodeRequested = true;
  try {
    const hlsState = await api(`/api/media/${P.media.id}/hls/start`, { method: 'POST' });
    if (hlsState?.status === 'disabled') {
      showOverlay({
        title: '无法播放该影片',
        sub: '服务端转码已关闭，且该文件不支持原画直连（仅 MP4/H.264 或 WebM 可直连）。',
        spinner: false,
      });
      return;
    }
    if (hlsState?.rungs) P.hlsState = { ...P.hlsState, ...hlsState };
    renderQualityMenu();
    renderTranscodePanel();
    maybeSwitchToReady();
  } catch (err) {
    P.transcodeRequested = false;
    toast(err.message, 'error');
    showOverlay({ title: '无法生成播放流', sub: err.message, spinner: false });
  }
}

function maybeSwitchToReady() {
  if (liveMode()) return;
  const ready = P.hlsState?.readyHeights || [];
  if (!ready.length) return;
  if (P.wantQuality && ready.includes(P.wantQuality)) {
    const height = P.wantQuality;
    const video = P.video;
    loadSource({ mode: 'hls', height, url: rungUrl(P.media.id, height), label: `${height}p` }, {
      position: video?.currentTime || P.lastServerPosition || 0,
      autoplay: !P.serverPaused,
    });
    P.wantQuality = null;
    return;
  }
  if (!P.mode) {
    const height = ready[ready.length - 1];
    loadSource({ mode: 'hls', height, url: rungUrl(P.media.id, height), label: `${height}p` }, {
      position: P.lastServerPosition || 0,
      autoplay: !P.serverPaused,
    });
  }
}

/* -------------------------------- sync --------------------------------- */
function emitSync(action, position) {
  if (!state.socket || !P.joined || !P.roomId) return;
  state.socket.emit(`sync:${action}`, { roomId: P.roomId, position });
}

const ACTION_TEXT = { pause: '暂停了', play: '继续播放', seek: '调整了进度' };

function onRemoteState(payload) {
  if (!payload || payload.by?.id === state.user?.id) return;
  P.serverPaused = payload.paused;
  P.lastServerPosition = payload.position;
  flashSync(`${payload.by?.name || '对方'} ${ACTION_TEXT[payload.action] || '同步了进度'}`);
  applyPlayback(payload);
}

function applyPlayback(playback, { force = false } = {}) {
  const video = P.video;
  if (!video) return;
  if (!P.mode && !force) return;
  P.suppressUntil = Date.now() + 1500;
  const target = Math.max(0, Number(playback.position) || 0);
  if (!P.switching) {
    if (P.mode === 'webm' && P.live) {
      if (!P.liveStarting && Math.abs(currentPosition() - target) > 0.8) {
        restartLive(target, { autoplay: !playback.paused });
      }
    } else if (P.mode === 'live' && P.live) {
      const rel = target - (Number(P.live.base) || 0);
      const ranges = video.seekable;
      let within = false;
      for (let i = 0; i < ranges.length; i += 1) {
        if (rel >= ranges.start(i) - 0.2 && rel <= ranges.end(i) - 0.35) {
          within = true;
          break;
        }
      }
      if (within) {
        if (Math.abs(video.currentTime - rel) > 0.4) {
          try { video.currentTime = rel; } catch { /* ignore */ }
        }
      } else if (!P.liveStarting && Math.abs(currentPosition() - target) > 0.8) {
        restartLive(target, { autoplay: !playback.paused });
      }
    } else if (Math.abs(video.currentTime - target) > 0.4) {
      try { video.currentTime = target; } catch { /* ignore */ }
    }
  }
  if (playback.paused) {
    if (!video.paused) video.pause();
  } else if (video.paused && !P.autoplayBlocked) {
    safePlay();
  }
}

function onServerClock(payload) {
  if (!payload) return;
  P.serverPaused = payload.paused;
  P.lastServerPosition = payload.position;
  const video = P.video;
  if (!video || P.switching || P.scrubbing || P.autoplayBlocked) return;
  if (Date.now() < P.suppressUntil || video.readyState < 2) return;

  if (payload.paused) {
    if (!video.paused && Math.abs(currentPosition() - payload.position) > 0.8) {
      P.suppressUntil = Date.now() + 1000;
      video.pause();
    }
    return;
  }
  const toleranceSeconds = Math.max(1.2, Number(state.playback?.toleranceSeconds ?? 2) || 0);
  if (!video.paused && Math.abs(currentPosition() - payload.position) > toleranceSeconds) {
    P.suppressUntil = Date.now() + 1500;
    seekAbsolute(payload.position, { autoplay: true });
  }
}

let syncFlashTimer = null;
function flashSync(message) {
  const pill = document.getElementById('sync-pill');
  if (!pill) return;
  pill.classList.add('is-live');
  pill.innerHTML = `<span class="pulse"></span>${esc(message)}`;
  clearTimeout(syncFlashTimer);
  syncFlashTimer = setTimeout(() => setSyncPill('live', '已同步'), 2600);
}

function setSyncPill(kind, text) {
  const pill = document.getElementById('sync-pill');
  if (!pill) return;
  pill.classList.remove('is-live', 'is-warn');
  pill.classList.add(kind === 'live' ? 'is-live' : 'is-warn');
  pill.innerHTML = `<span class="pulse"></span>${esc(text)}`;
}

/* ------------------------------- overlays ------------------------------- */
function showOverlay({ title, sub = '', progress = null, spinner = true, play = false }) {
  const overlay = document.getElementById('stage-overlay');
  if (!overlay) return;
  overlay.classList.add('is-visible');
  document.getElementById('ov-title').textContent = title || '';
  document.getElementById('ov-sub').textContent = sub || '';
  document.getElementById('ov-spinner').classList.toggle('is-hidden', !spinner);
  document.getElementById('ov-play').classList.toggle('is-hidden', !play);
  const bar = document.getElementById('ov-progress');
  if (progress === null) {
    bar.classList.add('is-hidden');
  } else {
    bar.classList.remove('is-hidden');
    document.getElementById('ov-bar').style.width = `${Math.round(progress * 100)}%`;
  }
}

function hideOverlay() {
  document.getElementById('stage-overlay')?.classList.remove('is-visible');
}

function setPlayStateLabel(playing) {
  const el = document.getElementById('play-state');
  if (el) el.textContent = playing ? '播放中' : '暂停';
}

function updatePlayButton() {
  const btn = document.getElementById('play-btn');
  if (!btn || !P.video) return;
  btn.innerHTML = P.video.paused ? I.play : I.pause;
}

/* ------------------------------- viewers -------------------------------- */
function renderViewers(viewers) {
  const stack = document.getElementById('avatar-stack');
  const count = document.getElementById('viewer-count');
  const names = document.getElementById('viewer-names');
  if (!stack) return;
  count.textContent = String(viewers.length);
  stack.innerHTML = viewers.map((v) => `
    <span class="avatar" title="${esc(v.name)}" style="${avatarStyle(v.id)}">${esc(initials(v.name))}</span>`).join('');
  names.textContent = viewers.length > 1
    ? viewers.map((v) => v.name).join('、')
    : (viewers.length === 1 ? '只有你在看，分享给朋友吧' : '等待其他人加入…');
}


/* ------------------------------- subtitles ------------------------------ */
function subtitleStorageKey() {
  return P.media ? `cinesync-subtitle:${P.media.id}` : 'cinesync-subtitle';
}

function subtitleOffsetKey() {
  return P.media ? `cinesync-subtitle-offset:${P.media.id}` : 'cinesync-subtitle-offset';
}

function canDeleteSubtitle(subtitle) {
  if (!subtitle || !state.user) return false;
  return state.user.role === 'admin' || subtitle.uploadedBy === state.user.id;
}

function bindSubtitleControls() {
  const select = document.getElementById('subtitle-select');
  if (!select) return;
  select.onchange = () => selectSubtitle(select.value);
  const upload = document.getElementById('subtitle-upload');
  const fileInput = document.getElementById('subtitle-file');
  upload?.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      fileInput?.click();
    }
  });
  fileInput?.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    fileInput.value = '';
    if (file) await uploadSubtitleFile(file);
  });
  document.getElementById('subtitle-nas')?.addEventListener('click', openSubtitleBrowser);
  document.getElementById('subtitle-online')?.addEventListener('click', openOnlineSubtitles);
  document.getElementById('subtitle-scan')?.addEventListener('click', scanSubtitles);
  document.getElementById('subtitle-delete')?.addEventListener('click', deleteSubtitle);
  document.querySelectorAll('[data-sub-offset]').forEach((btn) => {
    btn.onclick = () => {
      const delta = Number(btn.dataset.subOffset) || 0;
      P.subtitleOffset = Math.max(-30, Math.min(30, (Number(P.subtitleOffset) || 0) + delta));
      localStorage.setItem(subtitleOffsetKey(), String(P.subtitleOffset));
      updateSubtitleOffsetLabel();
      updateSubtitleLayer(true);
    };
  });
}

async function loadSubtitles({ selectId = null } = {}) {
  if (!P.media) return;
  P.subtitleOffset = Number(localStorage.getItem(subtitleOffsetKey()) || '0') || 0;
  updateSubtitleOffsetLabel();
  try {
    const data = await api(`/api/media/${P.media.id}/subtitles`);
    P.subtitles = data.items || [];
  } catch (err) {
    P.subtitles = [];
    console.warn('[subtitle] 加载失败', err.message);
  }
  const exists = (id) => P.subtitles.some((s) => s.id === id);
  const saved = localStorage.getItem(subtitleStorageKey());
  let wanted = selectId || P.subtitleId || saved;
  if (!wanted || !exists(wanted)) wanted = null;
  if (wanted) {
    await selectSubtitle(wanted, { silent: true });
  } else {
    P.subtitleId = null;
    P.embeddedSubtitleIndex = null;
    P.subCues = [];
    P.subTextKey = '';
    localStorage.removeItem(subtitleStorageKey());
    renderSubtitleOptions();
    updateSubtitleLayer(true);
    renderTrackPanel();
  }
}

function renderSubtitleOptions() {
  const select = document.getElementById('subtitle-select');
  if (!select) return;
  const options = ['<option value="">关闭字幕</option>'];
  for (const subtitle of P.subtitles) {
    const meta = subtitle.source === 'embedded'
      ? `内嵌 · ${subtitle.lang || subtitle.format.toUpperCase()}`
      : subtitle.source === 'online'
        ? `在线 · ${subtitle.lang || subtitle.format.toUpperCase()}`
        : (subtitle.lang || subtitle.format.toUpperCase());
    options.push(`<option value="${esc(subtitle.id)}">${esc(subtitle.label)}${meta ? ` · ${esc(meta)}` : ''}</option>`);
  }
  select.innerHTML = options.join('');
  select.value = P.subtitleId || '';

  const selected = P.subtitles.find((s) => s.id === P.subtitleId);
  const remove = document.getElementById('subtitle-delete');
  if (remove) remove.classList.toggle('is-hidden', !selected || !canDeleteSubtitle(selected));
  const tip = document.getElementById('subtitle-tip');
  if (tip) {
    const guest = state.user?.role === 'guest';
    tip.textContent = P.subtitles.length
      ? `已有 ${P.subtitles.length} 条字幕。SRT / ASS / SSA / VTT 会自动转 WebVTT，并与双方进度同步。${guest ? '分享码访客只能选择当前影片目录中的同名字幕，也可继续上传或使用在线字幕。' : ''}`
      : (guest
        ? '还没有字幕。分享码访客可上传本地/在线字幕，或扫描当前影片目录中的同名字幕。'
        : '还没有字幕。可上传本地 SRT / ASS / SSA / VTT，或从 NAS 媒体目录选择、扫描影片同目录的侧车字幕。');
  }
}

function parseVttTime(value) {
  const match = /^(?:(\d+):)?(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?$/.exec(String(value || '').trim());
  if (!match) return null;
  return Number(match[1] || 0) * 3600 + Number(match[2]) * 60 + Number(match[3])
    + Number((match[4] || '0').padEnd(3, '0')) / 1000;
}

function parseVtt(text) {
  const cues = [];
  const blocks = String(text || '').replace(/\r/g, '').replace(/^\uFEFF/, '').split(/\n{2,}/);
  for (const block of blocks) {
    const lines = block.split('\n');
    const arrow = lines.findIndex((line) => line.includes('-->'));
    if (arrow === -1) continue;
    const [from, to] = lines[arrow].split('-->');
    const start = parseVttTime(from);
    const end = parseVttTime(String(to || '').trim().split(/\s+/)[0]);
    if (start === null || end === null || end <= start) continue;
    const body = lines.slice(arrow + 1).join('\n')
      .replace(/<[^>]*>/g, '')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&quot;/gi, '"')
      .trim();
    if (body) cues.push({ start, end, text: body });
  }
  return cues.sort((a, b) => a.start - b.start || a.end - b.end).slice(0, 5000);
}

async function selectSubtitle(id, { silent = false } = {}) {
  const select = document.getElementById('subtitle-select');
  if (!id) {
    P.subtitleId = null;
    P.subCues = [];
    P.subTextKey = '';
    localStorage.removeItem(subtitleStorageKey());
    if (select) select.value = '';
    renderSubtitleOptions();
    updateSubtitleLayer(true);
    return;
  }
  const subtitle = P.subtitles.find((s) => s.id === id);
  if (!subtitle) return;
  try {
    const res = await fetch(`/api/subtitles/${id}/file`, { credentials: 'same-origin' });
    if (!res.ok) throw new Error(`字幕加载失败（${res.status}）`);
    const text = await res.text();
    P.subCues = parseVtt(text);
    P.subtitleId = id;
    P.embeddedSubtitleIndex = subtitle.source === 'embedded' && subtitle.embeddedIndex !== null
      ? Number(subtitle.embeddedIndex)
      : null;
    localStorage.setItem(subtitleStorageKey(), id);
    renderSubtitleOptions();
    updateSubtitleLayer(true);
    renderTrackPanel();
    if (!silent) toast(`已启用字幕：${subtitle.label}`);
  } catch (err) {
    toast(err.message, 'error');
  }
}

function updateSubtitleOffsetLabel() {
  const el = document.getElementById('subtitle-offset-label');
  if (!el) return;
  const value = Number(P.subtitleOffset) || 0;
  el.textContent = `延迟 ${value >= 0 ? '+' : ''}${value.toFixed(1)}s`;
}

function subtitleCheckInterval() {
  const ms = Number(state.playback?.subtitleCheckMs);
  return Number.isFinite(ms) ? Math.min(2000, Math.max(50, Math.round(ms))) : 200;
}

function restartSubtitleTimer() {
  if (!P.video) return;
  clearInterval(P.subTimer);
  P.subTimer = setInterval(() => updateSubtitleLayer(), subtitleCheckInterval());
}

function updateSubtitleLayer(force = false) {
  const layer = document.getElementById('subtitle-layer');
  if (!layer) return;
  if (!P.subCues.length || !P.video || !P.media) {
    if (P.subTextKey || force) {
      layer.replaceChildren();
      layer.classList.add('is-empty');
      P.subTextKey = '';
    }
    return;
  }
  const position = currentPosition() + (Number(P.subtitleOffset) || 0);
  const active = P.subCues.filter((cue) => position >= cue.start && position < cue.end);
  const key = active.map((cue) => cue.text).join('\u0001');
  if (!force && key === P.subTextKey) return;
  P.subTextKey = key;
  layer.replaceChildren();
  for (const cue of active) {
    const line = document.createElement('div');
    line.className = 'subtitle-line';
    line.textContent = cue.text;
    layer.appendChild(line);
  }
  layer.classList.toggle('is-empty', active.length === 0);
}

function subtitleStartDir() {
  const rel = String(P.media?.relPath || '').replace(/\\/g, '/');
  const index = rel.lastIndexOf('/');
  return index === -1 ? '' : rel.slice(0, index);
}

function openSubtitleBrowser() {
  if (!P.media) return;
  openModal(`
    <div class="modal__head">
      <div>
        <h2>从 NAS 选择字幕</h2>
        <p>浏览媒体库目录，选择 SRT / ASS / SSA / VTT 文件。</p>
      </div>
      <button class="icon-btn modal__close" data-close aria-label="关闭">${I.close}</button>
    </div>
    <div class="subtitle-browser">
      <div class="subtitle-browser__bar">
        <button class="btn btn--sm btn--ghost" id="sb-up" title="上一级">${I.back} 上一级</button>
        <div class="subtitle-browser__crumbs" id="sb-crumbs"></div>
      </div>
      <div class="subtitle-browser__list" id="sb-list"><p class="help">正在读取目录…</p></div>
    </div>
    <div class="modal__actions">
      <button class="btn" data-close>取消</button>
    </div>`, (modalRoot, close) => {
    const list = modalRoot.querySelector('#sb-list');
    const crumbs = modalRoot.querySelector('#sb-crumbs');
    const up = modalRoot.querySelector('#sb-up');
    let current = '';
    let parent = null;

    const renderCrumbs = (dir) => {
      const parts = String(dir || '').split('/').filter(Boolean);
      crumbs.innerHTML = [
        `<button class="sb-crumb${parts.length ? '' : ' is-current'}" data-crumb="">${I.folder}<span>媒体库</span></button>`,
        ...parts.map((part, index) => {
          const target = parts.slice(0, index + 1).join('/');
          const currentCls = index === parts.length - 1 ? ' is-current' : '';
          return `<span class="sb-sep">/</span><button class="sb-crumb${currentCls}" data-crumb="${esc(target)}">${esc(part)}</button>`;
        }),
      ].join('');
      crumbs.querySelectorAll('[data-crumb]').forEach((btn) => {
        btn.onclick = () => load(btn.dataset.crumb);
      });
    };

    const load = async (dir) => {
      list.innerHTML = '<p class="help">正在读取目录…</p>';
      try {
        const data = await api(`/api/media/${P.media.id}/subtitles/browse?path=${encodeURIComponent(dir || '')}`);
        current = data.path || '';
        parent = data.parent;
        renderCrumbs(current);
        up.disabled = parent === null;
        const entries = data.entries || [];
        list.innerHTML = entries.length
          ? entries.map((entry) => {
              if (entry.type === 'dir') {
                return `<button class="sb-entry sb-entry--dir" data-dir="${esc(entry.path)}">
                  <span class="sb-entry__icon">${I.folder}</span>
                  <span class="sb-entry__name">${esc(entry.name)}</span>
                  <span class="sb-entry__meta">目录</span>
                </button>`;
              }
              const meta = [String(entry.ext || '').toUpperCase(), fmtSize(entry.size), entry.lang].filter(Boolean).join(' · ');
              return `<button class="sb-entry" data-file="${esc(entry.path)}">
                <span class="sb-entry__icon">${I.file}</span>
                <span class="sb-entry__name">${esc(entry.name)}</span>
                <span class="sb-entry__meta">${esc(meta)}</span>
              </button>`;
            }).join('')
          : '<div class="sb-empty">当前目录没有字幕文件，可以进入其他文件夹继续查找。</div>';
        list.querySelectorAll('[data-dir]').forEach((btn) => {
          btn.onclick = () => load(btn.dataset.dir);
        });
        list.querySelectorAll('[data-file]').forEach((btn) => {
          btn.onclick = async () => {
            btn.disabled = true;
            try {
              const result = await api(`/api/media/${P.media.id}/subtitles/import`, {
                method: 'POST',
                body: { path: btn.dataset.file },
              });
              close();
              toast(result.reused ? '该字幕已在列表中' : '已从 NAS 导入字幕');
              await loadSubtitles({ selectId: result.subtitle.id });
            } catch (err) {
              toast(err.message, 'error');
              btn.disabled = false;
            }
          };
        });
      } catch (err) {
        current = dir || '';
        parent = current ? (current.includes('/') ? current.slice(0, current.lastIndexOf('/')) : '') : null;
        renderCrumbs(current);
        up.disabled = parent === null;
        list.innerHTML = `<div class="sb-empty">${esc(err.message)}</div>`;
      }
    };

    up.onclick = () => { if (parent !== null) load(parent); };
    load(subtitleStartDir());
  });
}

const ONLINE_LANGUAGES = {
  zh: '中文', zt: '繁體中文', en: 'English', ja: '日本語', ko: '한국어', any: '全部语言',
};

function onlineLangLabel(code) {
  return ONLINE_LANGUAGES[code] || String(code || '').toUpperCase();
}

function openOnlineSubtitles() {
  if (!P.media) return;
  const suggested = P.media.title || P.media.filename || '';
  openModal(`
    <div class="modal__head">
      <div>
        <h2>在线搜索字幕</h2>
        <p>按片名或发布名搜索网络字幕，下载后自动导入并启用。</p>
      </div>
      <button class="icon-btn modal__close" data-close aria-label="关闭">${I.close}</button>
    </div>
    <form id="online-form" class="online-form">
      <input class="input" id="online-query" name="q" value="${esc(suggested)}" placeholder="片名 / 发布名" maxlength="200" />
      <select class="input" id="online-lang" aria-label="字幕语言">
        <option value="zh" selected>中文</option>
        <option value="zt">繁體中文</option>
        <option value="en">English</option>
        <option value="ja">日本語</option>
        <option value="ko">한국어</option>
        <option value="any">全部语言</option>
      </select>
      <button class="btn btn--primary" type="submit" id="online-search-btn">${I.search} 搜索</button>
    </form>
    <p class="help online-status" id="online-status">正在按文件名搜索…</p>
    <div class="online-results" id="online-results"></div>
    <p class="online-provider">字幕资源来自 TheSubtitleDB 公共接口；搜索会发送片名/发布名，下载内容为第三方字幕，请自行确认版权与准确性。</p>
    <div class="modal__actions">
      <button class="btn" data-close>关闭</button>
    </div>`, (root, close) => {
    const form = root.querySelector('#online-form');
    const input = root.querySelector('#online-query');
    const langSelect = root.querySelector('#online-lang');
    const status = root.querySelector('#online-status');
    const list = root.querySelector('#online-results');

    const download = async (item, button) => {
      if (!item) return;
      if (button) button.disabled = true;
      try {
        const result = await api(`/api/media/${P.media.id}/subtitles/online`, {
          method: 'POST',
          body: { id: item.id, language: item.language, releaseName: item.releaseName },
        });
        close();
        toast(result.reused ? '该在线字幕已经导入过' : '在线字幕已下载并启用');
        await loadSubtitles({ selectId: result.subtitle.id });
      } catch (err) {
        toast(err.message, 'error');
        if (button) button.disabled = false;
      }
    };

    const render = (data) => {
      const items = data.items || [];
      if (!items.length) {
        status.textContent = '没有找到匹配字幕，可以换一个片名或切换语言再试。';
        list.innerHTML = '';
        return;
      }
      const title = data.title?.name ? `${data.title.name}${data.title.year ? ` (${data.title.year})` : ''}` : '匹配影片';
      status.textContent = `${title} · 找到 ${items.length} 条${onlineLangLabel(data.language)}字幕`;
      const best = items[0];
      list.innerHTML = `
        <button class="online-best" id="online-best">
          <span class="online-best__icon">${I.download || I.link}</span>
          <span class="online-best__main">
            <strong>下载最佳匹配</strong>
            <small>${esc(onlineLangLabel(best.language))} · ${esc(String(best.format).toUpperCase())} · ${esc(best.releaseName)}</small>
          </span>
        </button>
        <div class="online-list">
          ${items.map((item) => `
            <div class="online-result">
              <span class="online-badge">${esc(onlineLangLabel(item.language))}</span>
              <div class="online-result__main">
                <strong>${esc(item.releaseName || '未命名发布')}</strong>
                <span>${esc(String(item.format).toUpperCase())} · ${item.cues || 0} 行 · ${fmtSize(item.bytes)}${item.hearingImpaired ? ' · 听障' : ''}</span>
              </div>
              <button class="btn btn--sm" data-online-id="${item.id}">下载</button>
            </div>`).join('')}
        </div>`;
      root.querySelector('#online-best').onclick = (event) => download(best, event.currentTarget);
      list.querySelectorAll('[data-online-id]').forEach((btn) => {
        const item = items.find((row) => String(row.id) === btn.dataset.onlineId);
        btn.onclick = () => download(item, btn);
      });
    };

    const search = async (q) => {
      status.textContent = '正在搜索在线字幕…';
      list.innerHTML = '';
      const button = root.querySelector('#online-search-btn');
      if (button) button.disabled = true;
      try {
        const params = new URLSearchParams({
          q: String(q || '').trim(),
          lang: langSelect.value,
          limit: '20',
        });
        const data = await api(`/api/media/${P.media.id}/subtitles/search?${params}`);
        render(data);
      } catch (err) {
        status.textContent = err.message;
      } finally {
        if (button) button.disabled = false;
      }
    };

    form.onsubmit = (event) => {
      event.preventDefault();
      search(input.value);
    };
    langSelect.onchange = () => search(input.value);
    // 首次打开按文件名/发布名精确搜索，避免片名里的中文前缀干扰匹配。
    search('');
  });
}

async function uploadSubtitleFile(file) {
  if (!P.media) return;
  if (file.size > 5 * 1024 * 1024) {
    toast('字幕文件不能超过 5 MB', 'error');
    return;
  }
  try {
    toast('正在上传字幕…');
    const res = await fetch(`/api/media/${P.media.id}/subtitles?filename=${encodeURIComponent(file.name)}`, {
      method: 'PUT',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: file,
    });
    let data = {};
    try { data = await res.json(); } catch { /* ignore */ }
    if (!res.ok) throw new Error(data.error || `上传失败（${res.status}）`);
    toast('字幕上传成功');
    await loadSubtitles({ selectId: data.subtitle?.id });
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function scanSubtitles() {
  if (!P.media) return;
  try {
    const result = await api(`/api/media/${P.media.id}/subtitles/scan`, { method: 'POST' });
    const count = result.imported?.length || 0;
    if (count) {
      toast(`扫描完成：新增 ${count} 条字幕`);
      await loadSubtitles({ selectId: result.imported[0].id });
    } else {
      toast('没有发现新的同目录字幕');
    }
    if (result.errors?.length) console.warn('[subtitle] 部分字幕导入失败', result.errors);
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function deleteSubtitle() {
  const subtitle = P.subtitles.find((s) => s.id === P.subtitleId);
  if (!subtitle) return;
  if (!window.confirm(`删除字幕「${subtitle.label}」？`)) return;
  try {
    await api(`/api/subtitles/${subtitle.id}`, { method: 'DELETE' });
    P.subtitleId = null;
    P.subCues = [];
    P.subTextKey = '';
    localStorage.removeItem(subtitleStorageKey());
    toast('字幕已删除');
    await loadSubtitles();
  } catch (err) {
    toast(err.message, 'error');
  }
}

/* ------------------------------- quality -------------------------------- */
function qualityOptions() {
  const rows = [];
  if (canDirectPlay()) {
    rows.push({
      key: 'direct',
      label: '原画直连',
      hint: `${P.media.height ? resLabel(P.media.height) : '原始画质'} · 不占 CPU`,
      active: P.mode === 'direct',
      ready: true,
    });
  }
  if (liveMode()) {
    if (P.liveInfo?.copy && canPlayH264()) {
      rows.push({
        key: 'copy',
        label: '原画（直接封装）',
        hint: 'H.264 复制 · 几乎不占 CPU',
        active: P.mode === 'live' && Boolean(P.live?.copy),
        ready: true,
        status: 'done',
      });
    }
    for (const height of liveHeights()) {
      rows.push({
        key: String(height),
        label: `${height}p`,
        hint: P.live?.format === 'webm' ? 'WebM 实时' : '实时转码',
        active: (P.mode === 'live' || P.mode === 'webm') && P.live?.height === height,
        ready: true,
        status: 'done',
      });
    }
    return rows;
  }
  for (const rung of P.hlsState?.rungs || []) {
    rows.push({
      key: String(rung.height),
      label: `${rung.height}p`,
      hint: rung.status === 'done' ? `${(rung.bitrate / 1_000_000).toFixed(1)} Mbps` : (rung.status === 'running' ? `${Math.round((rung.progress || 0) * 100)}%` : (rung.status === 'error' ? '生成失败' : '未生成')),
      active: P.mode === 'hls' && P.quality === rung.height,
      ready: rung.status === 'done',
      status: rung.status,
      progress: rung.progress,
    });
  }
  return rows;
}

function renderQualityMenu() {
  const menu = document.getElementById('quality-menu');
  if (!menu) return;
  const rows = qualityOptions();
  if (!rows.length) {
    menu.innerHTML = '<p class="tip" style="margin:8px">暂无可用画质</p>';
    return;
  }
  menu.innerHTML = rows.map((row) => `
    <button class="quality__item ${row.active ? 'is-active' : ''}" data-q="${esc(row.key)}" ${row.status === 'running' ? 'disabled' : ''}>
      <span>${esc(row.label)}</span>
      <small>
        ${row.ready ? `<span class="quality__dot"></span> ${esc(row.hint)}` : (row.status === 'running' ? `${Math.round((row.progress || 0) * 100)}%` : esc(row.hint))}
      </small>
    </button>`).join('');
  menu.querySelectorAll('[data-q]').forEach((btn) => {
    btn.onclick = () => chooseQuality(btn.dataset.q);
  });
  updateQualityLabel();
}

function updateQualityLabel() {
  const label = document.getElementById('quality-label');
  if (!label) return;
  if (P.mode === 'direct') label.textContent = '原画';
  else if (P.mode === 'live' && P.live?.copy) label.textContent = '原画 · 复制';
  else if (P.mode === 'webm' && P.live) label.textContent = `${P.live.height}p WebM`;
  else if (P.mode === 'live' && P.live) label.textContent = `${P.live.height}p 实时`;
  else if (P.quality) label.textContent = `${P.quality}p`;
  else label.textContent = '自动';
  updateQualityStat();
}

function updateQualityStat() {
  const el = document.getElementById('quality-stat');
  if (!el) return;
  if (P.mode === 'direct') el.textContent = '原画直连';
  else if (P.mode === 'live' && P.live?.copy) el.textContent = `原画复制 ${P.live.height}p`;
  else if (P.mode === 'webm' && P.live) el.textContent = `WebM ${P.live.height}p`;
  else if (P.mode === 'live' && P.live) el.textContent = `实时 ${P.live.height}p`;
  else if (P.quality) el.textContent = `${P.quality}p`;
  else el.textContent = '待生成';
}

function renderTranscodePanel() {
  const list = document.getElementById('quality-list');
  const tip = document.getElementById('transcode-tip');
  if (!list) return;
  if (liveMode()) {
    const heights = liveHeights();
    if (!heights.length) {
      list.innerHTML = '<p class="help">该影片暂无可用的实时画质。</p>';
      return;
    }
    const copyRow = P.liveInfo?.copy && canPlayH264()
      ? `<div class="quality-row"><span class="quality-row__name">原画</span><span class="progress"><span class="progress__bar" style="width:${P.live?.copy ? 100 : 0}%"></span></span><span class="quality-row__pct">${P.live?.copy ? '复制中' : '可切换'}</span></div>`
      : '';
    list.innerHTML = copyRow + heights.map((height) => `
      <div class="quality-row">
        <span class="quality-row__name">${height}p</span>
        <span class="progress"><span class="progress__bar" style="width:${P.live?.height === height ? 100 : 0}%"></span></span>
        <span class="quality-row__pct">${P.live?.height === height ? '播放中' : '可切换'}</span>
      </div>`).join('');
    if (tip) tip.textContent = P.live?.copy
      ? '原画直接封装：视频/音频流复制，不重新编码，几乎不占 CPU；拖动会从新位置重新封装。'
      : (P.live?.format === 'webm'
        ? 'Firefox 兼容模式：使用 WebM/VP8 实时转码；拖动或切画质会从新位置重新起流。'
        : '实时转码：从当前播放位置起流，拖动进度或切换画质会从新位置重新起流（约 1–3 秒）。');
    return;
  }
  const rungs = P.hlsState?.rungs || [];
  if (!rungs.length) {
    list.innerHTML = '<p class="help">该影片暂无可生成的画质信息。</p>';
    return;
  }
  list.innerHTML = rungs.map((rung) => {
    const pct = rung.status === 'done' ? 100 : Math.round((rung.progress || 0) * 100);
    const label = rung.status === 'done' ? '就绪' : (rung.status === 'running' ? `${pct}%` : (rung.status === 'error' ? '失败' : '待生成'));
    return `
      <div class="quality-row">
        <span class="quality-row__name">${rung.height}p</span>
        <span class="progress"><span class="progress__bar" style="width:${pct}%"></span></span>
        <span class="quality-row__pct">${esc(label)}</span>
      </div>`;
  }).join('');
  if (!tip) return;

  const failed = rungs.some((rung) => rung.status === 'error') || P.hlsState?.status === 'error';
  if (failed) {
    const message = String(P.hlsState?.error || '转码失败，请检查源文件或服务器性能。')
      .replace(/\s+/g, ' ')
      .slice(0, 220);
    tip.innerHTML = `
      <span class="tip-error">${esc(message)}</span>
      <button class="btn btn--sm btn--ghost" id="retry-hls">${I.refresh} 重试转码</button>
      ${P.media?.directPlay ? '<p class="tip">原画直连不受影响，可继续观看。</p>' : ''}`;
    const retry = document.getElementById('retry-hls');
    if (retry) {
      retry.onclick = async () => {
        retry.disabled = true;
        try {
          await api(`/api/media/${P.media.id}/hls`, { method: 'DELETE' });
          P.hlsState = null;
          P.hlsState = await api(`/api/media/${P.media.id}/hls`);
          P.transcodeRequested = false;
          renderQualityMenu();
          renderTranscodePanel();
          startTranscode();
          toast('已重新开始转码');
        } catch (err) {
          toast(err.message, 'error');
          retry.disabled = false;
        }
      };
    }
    return;
  }

  if (P.hlsState?.status === 'done') {
    tip.textContent = '所有画质已生成完毕，可随时切换。';
  } else if (P.hlsState?.status === 'running' || P.hlsState?.status === 'queued') {
    tip.textContent = '转码在服务端进行，低画质先生成，随后可切换更高画质。';
  } else {
    tip.textContent = '转码在服务端进行，低画质先生成，随后可切换更高画质。';
  }
}

function onHlsProgress(payload) {
  if (liveMode()) return;
  if (!payload || payload.mediaId !== P.media?.id) return;
  const previousReady = new Set(P.hlsState?.readyHeights || []);
  P.hlsState = { ...(P.hlsState || {}), ...payload };
  renderQualityMenu();
  renderTranscodePanel();

  // 等待首个画质时，把转码进度实时画到播放器遮罩上
  const overlay = document.getElementById('stage-overlay');
  if (!P.mode && overlay?.classList.contains('is-visible')) {
    if (payload.status === 'error') {
      showOverlay({ title: '转码失败', sub: payload.error || '请检查源文件，或联系房主更换影片。', spinner: false });
    } else {
      const rungs = payload.rungs || [];
      const pct = rungs.length
        ? rungs.reduce((sum, r) => sum + (r.status === 'done' ? 1 : (r.progress || 0)), 0) / rungs.length
        : 0;
      document.getElementById('ov-progress').classList.remove('is-hidden');
      document.getElementById('ov-bar').style.width = `${Math.round(pct * 100)}%`;
      document.getElementById('ov-sub').textContent = `服务端转码中 · ${Math.round(pct * 100)}% · 低画质优先生成`;
    }
  }
  const nowReady = (payload.rungs || []).filter((r) => r.status === 'done').map((r) => r.height);
  P.hlsState.readyHeights = nowReady;

  if (P.wantQuality && nowReady.includes(P.wantQuality)) {
    const height = P.wantQuality;
    const video = P.video;
    loadSource({ mode: 'hls', height, url: rungUrl(P.media.id, height), label: `${height}p` }, {
      position: video?.currentTime || P.lastServerPosition || 0,
      autoplay: !P.serverPaused,
    });
    P.wantQuality = null;
    return;
  }

  if (!P.mode && nowReady.length) {
    const overlay = document.getElementById('stage-overlay');
    if (overlay?.classList.contains('is-visible')) {
      const height = nowReady[nowReady.length - 1];
      loadSource({ mode: 'hls', height, url: rungUrl(P.media.id, height), label: `${height}p` }, {
        position: P.lastServerPosition || 0,
        autoplay: !P.serverPaused,
      });
    }
    return;
  }

  const fresh = nowReady.filter((h) => !previousReady.has(h));
  if (fresh.length && P.mode !== 'direct') {
    toast(`${fresh.map((h) => `${h}p`).join(' / ')} 已就绪`);
  }
}

/* -------------------------------- share -------------------------------- */
async function openShare() {
  if (state.user?.role === 'guest') {
    toast('分享码访客不能创建分享链接', 'error');
    return;
  }
  try {
    const { url, expiresAt } = await api(`/api/rooms/${P.roomId}/invite`, { method: 'POST' });
    const expires = new Date(expiresAt).toLocaleDateString('zh-CN');
    openModal(`
      <div class="modal__head">
        <div>
          <h2>分享放映室</h2>
          <p>对方登录后打开链接即可自动加入。</p>
        </div>
        <button class="icon-btn modal__close" data-close aria-label="关闭">${I.close}</button>
      </div>
      <div class="share-link">
        <input class="input" id="share-url" readonly value="${esc(url)}" />
        <button class="btn btn--primary" id="copy-url">复制</button>
      </div>
      <p class="qr-note">链接有效期至 ${esc(expires)}。同一个局域网可直接访问；外网访问请配置反向代理。</p>
      <div class="modal__actions">
        <button class="btn" data-close>完成</button>
      </div>`, (root) => {
      const input = root.querySelector('#share-url');
      input.addEventListener('focus', () => input.select());
      root.querySelector('#copy-url').onclick = () => copyText(url);
    });
  } catch (err) {
    toast(err.message, 'error');
  }
}

function closeRoom() {
  openModal(`
    <div class="modal__head">
      <div>
        <h2>关闭放映室？</h2>
        <p>房间内的所有人都会离开，房间本身会被删除。</p>
      </div>
      <button class="icon-btn modal__close" data-close aria-label="关闭">${I.close}</button>
    </div>
    <div class="modal__actions">
      <button class="btn" data-close>取消</button>
      <button class="btn btn--danger" id="confirm-close">关闭房间</button>
    </div>`, (root, close) => {
    root.querySelector('#confirm-close').onclick = async () => {
      try {
        await api(`/api/rooms/${P.roomId}`, { method: 'DELETE' });
        close();
        location.href = '/';
      } catch (err) {
        toast(err.message, 'error');
      }
    };
  });
}

await boot();
