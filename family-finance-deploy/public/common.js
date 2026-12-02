/* 公共模块：API 封装、金额格式化、头像渲染、月份工具 */

const api = {
  async req(path, options) {
    const res = await fetch(path, {
      headers: { 'content-type': 'application/json' },
      ...options,
    });
    if (res.status === 401) {
      location.href = '/login.html';
      throw new Error('未登录');
    }
    const data = await res.json();
    if (data.code !== 0) throw new Error(data.message || '请求失败');
    return data.data;
  },
  get: (p) => api.req(p),
  post: (p, body) => api.req(p, { method: 'POST', body: JSON.stringify(body) }),
  put: (p, body) => api.req(p, { method: 'PUT', body: JSON.stringify(body) }),
  del: (p) => api.req(p, { method: 'DELETE' }),
};

/* ---------- 金额：后端存「分」，前端展示「元」 ---------- */
function yuan(fen) {
  if (fen === null || fen === undefined) return '—';
  const sign = fen < 0 ? '-' : '';
  const abs = Math.abs(Math.round(fen));
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
}

/* ---------- 工具 ---------- */
function currentMonthStr() {
  const d = new Date(Date.now() + 8 * 3600 * 1000);
  return d.toISOString().slice(0, 7);
}

function prevMonthStr(m) {
  const [y, mo] = m.split('-').map(Number);
  const n = y * 12 + (mo - 1) - 1;
  return `${String(Math.floor(n / 12)).padStart(4, '0')}-${String((n % 12) + 1).padStart(2, '0')}`;
}

function nextMonthStr(m) {
  const [y, mo] = m.split('-').map(Number);
  const n = y * 12 + (mo - 1) + 1;
  return `${String(Math.floor(n / 12)).padStart(4, '0')}-${String((n % 12) + 1).padStart(2, '0')}`;
}

/**
 * 绑定月份控件：输入框 change + 上个月 / 下个月按钮。
 * 不允许跳到未来月份（到下月按钮自动禁用）。
 * @param {(month: string) => void} onChange 月份变化回调，页面自行刷新数据
 */
function bindMonthNav(onChange) {
  const input = document.getElementById('monthPicker');
  if (!input) return;
  const prev = document.getElementById('btnPrevMonth');
  const next = document.getElementById('btnNextMonth');
  const now = currentMonthStr();

  const sync = () => {
    if (next) next.disabled = !!input.value && input.value >= now;
  };
  input.addEventListener('change', () => {
    sync();
    onChange(input.value);
  });
  if (prev) {
    prev.onclick = () => {
      input.value = prevMonthStr(input.value || now);
      sync();
      onChange(input.value);
    };
  }
  if (next) {
    next.onclick = () => {
      const m = nextMonthStr(input.value || now);
      if (m > now) return;
      input.value = m;
      sync();
      onChange(input.value);
    };
  }
  sync();
}

function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/* ---------- 头像 ---------- */
const AVATAR_COLORS = ['#ea580c', '#d97706', '#dc2626', '#c2410c', '#db2777', '#9a3412', '#ca8a04', '#e11d48'];
const AVATAR_PRESETS = ['👨', '👩', '👦', '👧', '🧓', '👴', '👵', '🧑', '👶', '🐱', '🐶', '🌟', '🍀', '🎈', '💰', '🏠'];

function avatarBg(id) {
  return AVATAR_COLORS[(Number(id) || 0) % AVATAR_COLORS.length];
}

/** 头像字符：优先用户设置的头像，否则回退为显示名首字符 */
function avatarText(u) {
  const av = String(u?.avatar ?? '').trim();
  if (av) return escapeHtml(av.slice(0, 2));
  const name = String(u?.display_name ?? '').trim();
  return escapeHtml(name ? name.charAt(0) : '?');
}

/** 头像 HTML（圆形色底 + 字符） */
function avatarHtml(u, cls = '') {
  return `<span class="avatar ${cls}" style="background:${avatarBg(u?.id)}">${avatarText(u)}</span>`;
}

/* ---------- 页面框架：顶栏用户信息 + 导航选中态 ---------- */

/**
 * 首页加载时校验登录：直接 fetch 而非走 api.req（后者遇 401 会立即跳转登录页）。
 * KV 会话写入为最终一致，新边缘可能短暂读不到，故 401 时重试最多 3 次（间隔 500ms），
 * 避免「刚登录就被误踢回登录页」。仍失败才视为未登录。
 */
async function checkMe() {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch('/api/auth/me');
      if (r.ok) return (await r.json()).data.user;
      if (r.status === 401 && i < 2) {
        await new Promise((res) => setTimeout(res, 500));
        continue;
      }
    } catch {
      if (i < 2) {
        await new Promise((res) => setTimeout(res, 500));
        continue;
      }
    }
    return null;
  }
  return null;
}

async function mountShell() {
  const me = await checkMe();
  if (!me) {
    location.href = '/login.html';
    return;
  }
  const box = document.getElementById('userBox');
  if (box) {
    box.innerHTML = `${avatarHtml(me)}<span id="myName">${escapeHtml(me.display_name)}</span><span class="caret">▾</span>
      <div class="dropdown hidden" id="userMenu">
        <a href="/admin.html" id="menuAdmin">管理员</a>
        <button id="btnChangePwd">修改密码</button>
        <button id="btnLogout">登出</button>
      </div>`;
    const menu = document.getElementById('userMenu');
    document.getElementById('userBox').onclick = (e) => {
      if (e.target.tagName === 'BUTTON' || e.target.tagName === 'A') return;
      menu.classList.toggle('hidden');
    };
    document.addEventListener('click', (e) => {
      if (!document.getElementById('userBox').contains(e.target)) menu.classList.add('hidden');
    });
    document.getElementById('btnLogout').onclick = async () => {
      await api.post('/api/auth/logout');
      location.href = '/login.html';
    };
    if (me.role !== 'admin') {
      document.getElementById('menuAdmin')?.classList.add('hidden');
      document.getElementById('navAdmin')?.classList.add('hidden');
    }
    if (typeof window.onChangePassword === 'function') {
      document.getElementById('btnChangePwd').onclick = () => window.onChangePassword(me);
    } else {
      document.getElementById('btnChangePwd').onclick = () => (location.href = '/admin.html');
    }
  }

  // 导航选中态
  const here = location.pathname.replace(/\.html$/, '');
  document.querySelectorAll('.navbar a').forEach((a) => {
    const target = a.getAttribute('href').replace(/\.html$/, '');
    a.classList.toggle('active', (here === '' && target === '/') || here === target);
  });
  return me;
}

function tip(msg, isError) {
  const t = document.getElementById('tip');
  if (!t) return;
  t.textContent = msg;
  t.className = 'tip ' + (isError ? 'error' : 'ok');
  if (msg) setTimeout(() => (t.className = 'tip hidden'), 4000);
}
