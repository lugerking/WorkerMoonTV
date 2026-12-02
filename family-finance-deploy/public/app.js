/* 首页：家庭资产统计 / 资产明细 / 收入统计 / 支出明细 四大区块 */

const state = { me: null, month: '', stats: null, prev: null };
const el = (id) => document.getElementById(id);

function expenseTag(m) {
  if (!m.reported) return '<span class="tag missing">未填写</span>';
  if (m.expense.amount === null) return '<span class="tag">首月</span>';
  if (m.expense.crossMonth) return `<span class="tag">跨月推算 ${m.expense.baseMonth}</span>`;
  return '<span class="tag ok">正常</span>';
}

/** 带符号的差额文案 */
function deltaHtml(cur, prev) {
  if (prev === null || prev === undefined || cur === null || cur === undefined) return '<span class="muted">—</span>';
  const d = cur - prev;
  if (d === 0) return '<span class="muted">持平</span>';
  const cls = d > 0 ? 'up' : 'down';
  const sign = d > 0 ? '+' : '-';
  return `<span class="${cls}">${sign}${yuan(Math.abs(d))}</span>`;
}

async function init() {
  state.me = await mountShell();
  state.month = currentMonthStr();
  el('monthPicker').value = state.month;
  bindMonthNav((m) => {
    state.month = m;
    loadAll();
  });

  window.onChangePassword = () => openPwdModal('self');
  el('btnPwdCancel').onclick = closePwdModal;
  el('btnPwdSave').onclick = savePassword;

  await loadAll();
}

async function loadAll() {
  const prevMonth = prevMonthStr(state.month);
  const [cur, prev] = await Promise.all([
    api.get(`/api/stats/family/${state.month}`),
    api.get(`/api/stats/family/${prevMonth}`).catch(() => null),
  ]);
  state.stats = cur;
  state.prev = prev;
  renderAssetSummary();
  renderAssetTable();
  renderIncome();
  renderExpense();
}

/* ---------- 一、家庭资产统计 ---------- */
function renderAssetSummary() {
  const s = state.stats;
  el('assetMonthLabel').textContent = s.month;

  const net = s.expense.amount === null ? null : s.total_income - s.expense.amount;
  const rate = net !== null && s.total_income ? ((net / s.total_income) * 100).toFixed(1) + '%' : '—';

  el('assetSummary').innerHTML = `
    <div class="stat"><div class="label">家庭总财产</div><div class="value">¥ ${yuan(s.total_assets)}</div></div>
    <div class="stat"><div class="label">家庭月收入</div><div class="value">¥ ${yuan(s.total_income)}</div></div>
    <div class="stat"><div class="label">家庭月支出</div>
      <div class="value">${s.expense.amount === null ? '—' : '¥ ' + yuan(s.expense.amount)}</div>
      <div class="note">${escapeHtml(s.expense.note || '正常口径')}</div></div>
    <div class="stat"><div class="label">家庭月净收入</div>
      <div class="value">${net === null ? '—' : `<span class="${net >= 0 ? 'up' : 'down'}">¥ ${yuan(net)}</span>`}</div>
      <div class="note">收入 − 支出｜储蓄率 ${rate}</div></div>`;
}

/* ---------- 二、资产明细（成员 × 类型 透视表） ---------- */
function renderAssetTable() {
  const s = state.stats;
  const names = [];
  for (const m of s.members) {
    for (const i of m.items || []) {
      const n = i.asset_type_name || '其他';
      if (!names.includes(n)) names.push(n);
    }
  }
  el('assetTable').querySelector('thead').innerHTML =
    `<tr><th>成员</th>${names.map((n) => `<th class="num">${escapeHtml(n)}(元)</th>`).join('')}<th class="num">合计(元)</th></tr>`;

  const tbody = el('assetTable').querySelector('tbody');
  tbody.innerHTML = '';
  for (const m of s.members) {
    const tr = document.createElement('tr');
    const map = {};
    for (const i of m.items || []) {
      const n = i.asset_type_name || '其他';
      map[n] = (map[n] || 0) + i.amount;
    }
    tr.innerHTML =
      `<td><span class="cell-user">${avatarHtml(m, 'sm')}${escapeHtml(m.display_name)}</span></td>` +
      names.map((n) => `<td class="num">${map[n] ? yuan(map[n]) : '—'}</td>`).join('') +
      `<td class="num strong">${m.reported ? yuan(m.assets) : '—'}</td>`;
    tbody.appendChild(tr);
  }
  const foot = document.createElement('tr');
  foot.className = 'sum-row';
  foot.innerHTML =
    `<td>合计</td>` +
    names
      .map((n) => {
        const sum = s.members.reduce(
          (acc, m) => acc + (m.items || []).filter((i) => (i.asset_type_name || '其他') === n).reduce((a, i) => a + i.amount, 0),
          0
        );
        return `<td class="num">${sum ? yuan(sum) : '—'}</td>`;
      })
      .join('') +
    `<td class="num strong">${yuan(s.total_assets)}</td>`;
  tbody.appendChild(foot);
}

/* ---------- 三、收入统计 ---------- */
function renderIncome() {
  const s = state.stats;

  const prevMap = {};
  if (state.prev) for (const m of state.prev.members) prevMap[m.user_id] = m.reported ? m.income : null;

  const tbody = el('incomeTable').querySelector('tbody');
  tbody.innerHTML = '';
  for (const m of s.members) {
    const tr = document.createElement('tr');
    const pct = s.total_income && m.reported ? ((m.income / s.total_income) * 100).toFixed(1) + '%' : '—';
    tr.innerHTML = `<td><span class="cell-user">${avatarHtml(m, 'sm')}${escapeHtml(m.display_name)}</span></td>
      <td class="num strong">${m.reported ? yuan(m.income) : '—'}</td>
      <td class="num">${m.reported ? deltaHtml(m.income, prevMap[m.user_id]) : '—'}</td>
      <td class="num">${pct}</td>
      <td class="muted">${escapeHtml(m.remark || '')}</td>`;
    tbody.appendChild(tr);
  }
  const foot = document.createElement('tr');
  foot.className = 'sum-row';
  foot.innerHTML = `<td>合计</td><td class="num strong">${yuan(s.total_income)}</td><td class="num">—</td><td class="num">100%</td><td></td>`;
  tbody.appendChild(foot);
}

/* ---------- 四、支出明细 ---------- */
function renderExpense() {
  const s = state.stats;
  const tbody = el('expenseTable').querySelector('tbody');
  tbody.innerHTML = '';
  for (const m of s.members) {
    if (!m.reported) continue;
    const tr = document.createElement('tr');
    tr.innerHTML = `<td><span class="cell-user">${avatarHtml(m, 'sm')}${escapeHtml(m.display_name)}</span></td>
      <td class="num strong">${m.expense.amount === null ? '—' : yuan(m.expense.amount)}</td>
      <td class="num">${m.large_total ? yuan(m.large_total) : '—'}</td>
      <td class="num">${m.daily_expense === null ? '—' : yuan(m.daily_expense)}</td>
      <td>${expenseTag(m)}</td>`;
    tbody.appendChild(tr);
  }
  if (!s.members.some((m) => m.reported)) {
    tbody.innerHTML = '<tr><td colspan="5" class="muted">本月暂无账单数据</td></tr>';
  }

  const lt = el('largeExpenseTable').querySelector('tbody');
  lt.innerHTML = '';
  let any = false;
  for (const m of s.members) {
    for (const e of m.large_expenses || []) {
      any = true;
      const tr = document.createElement('tr');
      tr.innerHTML = `<td>${escapeHtml(m.display_name)}</td><td>${escapeHtml(e.name || '')}</td>
        <td class="num">${yuan(e.amount)}</td><td class="muted">${escapeHtml(e.description || '—')}</td>`;
      lt.appendChild(tr);
    }
  }
  if (!any) lt.innerHTML = '<tr><td colspan="4" class="muted">本月无大额支出</td></tr>';
}

/* ---------- 密码修改 ---------- */
let pwdMode = 'self';
let pwdTargetId = null;

function openPwdModal(mode, userId, name) {
  pwdMode = mode;
  pwdTargetId = userId ?? null;
  el('pwdTitle').textContent = mode === 'self' ? '修改我的密码' : `重置「${name}」的密码`;
  el('oldRow').classList.toggle('hidden', mode !== 'self');
  el('oldPwd').value = el('newPwd').value = el('newPwd2').value = '';
  el('pwdTip').className = 'tip hidden';
  el('pwdModal').classList.remove('hidden');
}

function closePwdModal() {
  el('pwdModal').classList.add('hidden');
}

async function savePassword() {
  const oldPw = el('oldPw').value;
  const newPw = el('newPw').value;
  const newPw2 = el('newPwd2').value;
  const t = el('pwdTip');
  const showErr = (m) => {
    t.textContent = m;
    t.className = 'tip error';
  };
  if (newPw.length < 6) return showErr('新密码至少 6 位');
  if (newPw !== newPw2) return showErr('两次输入的新密码不一致');
  if (pwdMode === 'self' && !oldPw) return showErr('请输入原密码');

  el('btnPwdSave').disabled = true;
  try {
    if (pwdMode === 'self') {
      await api.put('/api/auth/password', { old_password: oldPw, new_password: newPw });
    } else {
      await api.put(`/api/users/${pwdTargetId}`, { password: newPw });
    }
    closePwdModal();
    tip(pwdMode === 'self' ? '密码已修改' : '成员密码已重置');
  } catch (e) {
    showErr('失败：' + e.message);
  } finally {
    el('btnPwdSave').disabled = false;
  }
}

init().catch((e) => {
  if (e.message !== '未登录') tip('初始化失败：' + e.message, true);
});
