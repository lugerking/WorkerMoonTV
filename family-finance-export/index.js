var __defProp = Object.defineProperty;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });
var __esm = (fn, res, err) => function __init() {
  if (err) throw err[0];
  try {
    return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
  } catch (e) {
    throw err = [e], e;
  }
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// src/month.ts
function isValidMonth(m) {
  return typeof m === "string" && RE.test(m);
}
function currentMonth() {
  const now = new Date(Date.now() + 8 * 3600 * 1e3);
  return now.toISOString().slice(0, 7);
}
function toNum(m) {
  const [y, mo] = m.split("-").map(Number);
  return y * 12 + (mo - 1);
}
function fromNum(n) {
  const y = Math.floor(n / 12);
  const mo = n % 12 + 1;
  return `${String(y).padStart(4, "0")}-${String(mo).padStart(2, "0")}`;
}
function addMonths(m, delta) {
  return fromNum(toNum(m) + delta);
}
function nextMonth(m) {
  return addMonths(m, 1);
}
function prevMonth(m) {
  return addMonths(m, -1);
}
function monthRange(from, to) {
  const out = [];
  for (let n = toNum(from); n <= toNum(to); n++) out.push(fromNum(n));
  return out;
}
var RE;
var init_month = __esm({
  "src/month.ts"() {
    "use strict";
    RE = /^\d{4}-(0[1-9]|1[0-2])$/;
    __name(isValidMonth, "isValidMonth");
    __name(currentMonth, "currentMonth");
    __name(toNum, "toNum");
    __name(fromNum, "fromNum");
    __name(addMonths, "addMonths");
    __name(nextMonth, "nextMonth");
    __name(prevMonth, "prevMonth");
    __name(monthRange, "monthRange");
  }
});

// src/kv.ts
async function getStatsFamily(env, month) {
  const raw = await env.KV.get(key.statsFamily(month));
  return raw ? JSON.parse(raw) : null;
}
async function setStatsFamily(env, month, data) {
  await env.KV.put(key.statsFamily(month), JSON.stringify(data), { expirationTtl: STATS_TTL });
}
async function getStatsUser(env, uid, month) {
  const raw = await env.KV.get(key.statsUser(uid, month));
  return raw ? JSON.parse(raw) : null;
}
async function setStatsUser(env, uid, month, data) {
  await env.KV.put(key.statsUser(uid, month), JSON.stringify(data), { expirationTtl: STATS_TTL });
}
async function getAssetTypesCache(env) {
  const raw = await env.KV.get(key.assetTypes());
  return raw ? JSON.parse(raw) : null;
}
async function setAssetTypesCache(env, data) {
  await env.KV.put(key.assetTypes(), JSON.stringify(data), { expirationTtl: 7 * 24 * 3600 });
}
async function invalidateAfterReport(env, month, userId) {
  const nm = nextMonth(month);
  const keys = [
    key.statsFamily(month),
    key.statsUser(userId, month),
    key.statsFamily(nm),
    key.statsUser(userId, nm)
  ];
  await Promise.all(keys.map((k) => env.KV.delete(k)));
}
async function invalidateAssetTypes(env) {
  await env.KV.delete(key.assetTypes());
  await invalidateAllStats(env);
}
async function invalidateAllStats(env) {
  let cursor;
  for (let i = 0; i < 20; i++) {
    const page = await env.KV.list({ prefix: "stats:", cursor });
    await Promise.all(page.keys.map((k) => env.KV.delete(k.name)));
    if (page.list_complete || !page.cursor) break;
    cursor = page.cursor;
  }
}
async function invalidateAfterUserChange(env, month, userIds) {
  const keys = [key.statsFamily(month)];
  for (const uid of userIds) keys.push(key.statsUser(uid, month));
  await Promise.all(keys.map((k) => env.KV.delete(k)));
}
var STATS_TTL, key;
var init_kv = __esm({
  "src/kv.ts"() {
    "use strict";
    init_month();
    STATS_TTL = 3600;
    key = {
      statsFamily: /* @__PURE__ */ __name((m) => `stats:v2:family:${m}`, "statsFamily"),
      statsUser: /* @__PURE__ */ __name((uid, m) => `stats:v2:user:${uid}:${m}`, "statsUser"),
      assetTypes: /* @__PURE__ */ __name(() => "config:asset_types", "assetTypes")
    };
    __name(getStatsFamily, "getStatsFamily");
    __name(setStatsFamily, "setStatsFamily");
    __name(getStatsUser, "getStatsUser");
    __name(setStatsUser, "setStatsUser");
    __name(getAssetTypesCache, "getAssetTypesCache");
    __name(setAssetTypesCache, "setAssetTypesCache");
    __name(invalidateAfterReport, "invalidateAfterReport");
    __name(invalidateAssetTypes, "invalidateAssetTypes");
    __name(invalidateAllStats, "invalidateAllStats");
    __name(invalidateAfterUserChange, "invalidateAfterUserChange");
  }
});

// src/db.ts
var db_exports = {};
__export(db_exports, {
  countUsers: () => countUsers,
  createAssetType: () => createAssetType,
  createUser: () => createUser,
  deleteAssetType: () => deleteAssetType,
  deleteReport: () => deleteReport,
  getAssetTypeById: () => getAssetTypeById,
  getAssetTypeByName: () => getAssetTypeByName,
  getAssetTypes: () => getAssetTypes,
  getFirstReportMonth: () => getFirstReportMonth,
  getMonthReports: () => getMonthReports,
  getPrevReport: () => getPrevReport,
  getPrevReportTemplate: () => getPrevReportTemplate,
  getReport: () => getReport,
  getReportExpenses: () => getReportExpenses,
  getReportItems: () => getReportItems,
  getUserById: () => getUserById,
  getUserByUsername: () => getUserByUsername,
  listActiveUsers: () => listActiveUsers,
  listAllUsers: () => listAllUsers,
  listAssetTypesManage: () => listAssetTypesManage,
  moveAssetType: () => moveAssetType,
  purgeUser: () => purgeUser,
  restoreAssetType: () => restoreAssetType,
  softDeleteUser: () => softDeleteUser,
  updateAssetType: () => updateAssetType,
  updateUser: () => updateUser,
  upsertReport: () => upsertReport
});
async function getUserByUsername(env, username) {
  return await env.DB.prepare("SELECT * FROM users WHERE username = ?").bind(username).first() ?? null;
}
async function getUserById(env, id) {
  return await env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(id).first() ?? null;
}
async function listActiveUsers(env) {
  const res = await env.DB.prepare("SELECT * FROM users WHERE deleted_at IS NULL ORDER BY id").all();
  return res.results ?? [];
}
async function listAllUsers(env) {
  const res = await env.DB.prepare("SELECT * FROM users ORDER BY id").all();
  return res.results ?? [];
}
async function countUsers(env) {
  const row = await env.DB.prepare("SELECT COUNT(*) AS c FROM users").first();
  return row?.c ?? 0;
}
async function createUser(env, data) {
  const res = await env.DB.prepare(
    "INSERT INTO users (username, password_hash, display_name, role, avatar, created_at) VALUES (?, ?, ?, ?, ?, ?)"
  ).bind(data.username, data.password_hash, data.display_name, data.role, data.avatar ?? "", Date.now()).run();
  const row = await env.DB.prepare("SELECT id FROM users WHERE username = ?").bind(data.username).first();
  return row?.id ?? Number(res.meta.last_row_id ?? 0);
}
async function updateUser(env, id, patch) {
  const sets = [];
  const binds = [];
  if (patch.display_name !== void 0) {
    sets.push("display_name = ?");
    binds.push(patch.display_name);
  }
  if (patch.role !== void 0) {
    sets.push("role = ?");
    binds.push(patch.role);
  }
  if (patch.password_hash !== void 0) {
    sets.push("password_hash = ?");
    binds.push(patch.password_hash);
  }
  if (patch.avatar !== void 0) {
    sets.push("avatar = ?");
    binds.push(patch.avatar);
  }
  if (!sets.length) return;
  binds.push(String(id));
  await env.DB.prepare(`UPDATE users SET ${sets.join(", ")} WHERE id = ?`).bind(...binds).run();
}
async function softDeleteUser(env, id) {
  await env.DB.prepare("UPDATE users SET deleted_at = ? WHERE id = ?").bind(Date.now(), id).run();
}
async function purgeUser(env, id) {
  const whereReports = "report_id IN (SELECT id FROM monthly_reports WHERE user_id = ?)";
  const cnt = /* @__PURE__ */ __name(async (sql) => (await env.DB.prepare(sql).bind(id).first())?.c ?? 0, "cnt");
  const reports = await cnt("SELECT COUNT(*) AS c FROM monthly_reports WHERE user_id = ?");
  const items = await cnt(`SELECT COUNT(*) AS c FROM asset_items WHERE ${whereReports}`);
  const expenses = await cnt(`SELECT COUNT(*) AS c FROM large_expenses WHERE ${whereReports}`);
  await env.DB.batch([
    env.DB.prepare(`DELETE FROM asset_items WHERE ${whereReports}`).bind(id),
    env.DB.prepare(`DELETE FROM large_expenses WHERE ${whereReports}`).bind(id),
    env.DB.prepare("DELETE FROM monthly_reports WHERE user_id = ?").bind(id),
    env.DB.prepare("DELETE FROM users WHERE id = ?").bind(id)
  ]);
  return { reports, items, expenses };
}
async function getAssetTypes(env) {
  const cached = await getAssetTypesCache(env);
  if (cached) return cached;
  const res = await env.DB.prepare("SELECT * FROM asset_types WHERE deleted_at IS NULL ORDER BY sort_order, id").all();
  const list = res.results ?? [];
  await setAssetTypesCache(env, list);
  return list;
}
async function listAssetTypesManage(env) {
  const res = await env.DB.prepare(
    `SELECT at.*,
            (SELECT COUNT(*) FROM asset_items ai WHERE ai.asset_type_id = at.id) AS ref_count
     FROM asset_types at
     ORDER BY (at.deleted_at IS NOT NULL), at.sort_order, at.id`
  ).all();
  return res.results ?? [];
}
async function getAssetTypeById(env, id) {
  return await env.DB.prepare("SELECT * FROM asset_types WHERE id = ?").bind(id).first() ?? null;
}
async function getAssetTypeByName(env, name) {
  return await env.DB.prepare("SELECT * FROM asset_types WHERE name = ?").bind(name).first() ?? null;
}
async function createAssetType(env, name, sortOrder) {
  const dup = await getAssetTypeByName(env, name);
  if (dup) {
    if (dup.deleted_at === null) return null;
    await env.DB.prepare("UPDATE asset_types SET deleted_at = NULL, sort_order = ? WHERE id = ?").bind(sortOrder, dup.id).run();
    return { id: dup.id, revived: true };
  }
  const res = await env.DB.prepare("INSERT INTO asset_types (name, sort_order) VALUES (?, ?)").bind(name, sortOrder).run();
  const id = Number(res.meta.last_row_id ?? 0);
  return { id, revived: false };
}
async function updateAssetType(env, id, patch) {
  const sets = [];
  const binds = [];
  if (patch.name !== void 0) {
    sets.push("name = ?");
    binds.push(patch.name);
  }
  if (patch.sort_order !== void 0) {
    sets.push("sort_order = ?");
    binds.push(patch.sort_order);
  }
  if (!sets.length) return;
  binds.push(id);
  await env.DB.prepare(`UPDATE asset_types SET ${sets.join(", ")} WHERE id = ?`).bind(...binds).run();
}
async function restoreAssetType(env, id) {
  await env.DB.prepare("UPDATE asset_types SET deleted_at = NULL WHERE id = ?").bind(id).run();
}
async function deleteAssetType(env, id) {
  const row = await getAssetTypeById(env, id);
  if (!row) return null;
  const cnt = await env.DB.prepare("SELECT COUNT(*) AS c FROM asset_items WHERE asset_type_id = ?").bind(id).first();
  if ((cnt?.c ?? 0) > 0) {
    await env.DB.prepare("UPDATE asset_types SET deleted_at = ? WHERE id = ?").bind(Date.now(), id).run();
    return "soft";
  }
  await env.DB.prepare("DELETE FROM asset_types WHERE id = ?").bind(id).run();
  return "hard";
}
async function moveAssetType(env, id, direction) {
  const res = await env.DB.prepare(
    "SELECT id, sort_order FROM asset_types ORDER BY (deleted_at IS NOT NULL), sort_order, id"
  ).all();
  const list = res.results ?? [];
  const idx = list.findIndex((r) => r.id === id);
  if (idx < 0) return null;
  const j = direction === "up" ? idx - 1 : idx + 1;
  if (j < 0 || j >= list.length) return "boundary";
  list.forEach((r, i) => r.sort_order = i + 1);
  const tmp = list[idx].sort_order;
  list[idx].sort_order = list[j].sort_order;
  list[j].sort_order = tmp;
  await env.DB.batch(
    list.map(
      (r) => env.DB.prepare("UPDATE asset_types SET sort_order = ? WHERE id = ?").bind(r.sort_order, r.id)
    )
  );
  return "moved";
}
async function getReport(env, userId, month) {
  return await env.DB.prepare("SELECT * FROM monthly_reports WHERE user_id = ? AND report_month = ?").bind(userId, month).first() ?? null;
}
async function getReportItems(env, reportId) {
  const res = await env.DB.prepare(
    `SELECT ai.*, at.name AS asset_type_name
     FROM asset_items ai JOIN asset_types at ON at.id = ai.asset_type_id
     WHERE ai.report_id = ? ORDER BY at.sort_order, ai.id`
  ).bind(reportId).all();
  return res.results ?? [];
}
async function getReportExpenses(env, reportId) {
  const res = await env.DB.prepare(
    `SELECT le.* FROM large_expenses le WHERE le.report_id = ? ORDER BY le.id`
  ).bind(reportId).all();
  return res.results ?? [];
}
async function getMonthReports(env, month) {
  const res = await env.DB.prepare(
    `SELECT mr.*, u.display_name
     FROM monthly_reports mr JOIN users u ON u.id = mr.user_id
     WHERE mr.report_month = ? AND u.deleted_at IS NULL
     ORDER BY u.id`
  ).bind(month).all();
  return res.results ?? [];
}
async function upsertReport(env, userId, month, income, remark, items, expenses = []) {
  const now = Date.now();
  const totalAssets = items.reduce((s, i) => s + i.amount, 0);
  const existing = await getReport(env, userId, month);
  const build = /* @__PURE__ */ __name((reportId) => [
    ...items.map(
      (it) => env.DB.prepare("INSERT INTO asset_items (report_id, asset_type_id, amount, remark) VALUES (?, ?, ?, ?)").bind(reportId, it.asset_type_id, it.amount, it.remark)
    ),
    ...expenses.map(
      (ex) => env.DB.prepare(
        "INSERT INTO large_expenses (report_id, name, amount, description) VALUES (?, ?, ?, ?)"
      ).bind(reportId, ex.name, ex.amount, ex.description)
    )
  ], "build");
  if (existing) {
    const stmts2 = [
      env.DB.prepare("DELETE FROM asset_items WHERE report_id = ?").bind(existing.id),
      env.DB.prepare("DELETE FROM large_expenses WHERE report_id = ?").bind(existing.id),
      env.DB.prepare("UPDATE monthly_reports SET income = ?, total_assets = ?, remark = ?, updated_at = ? WHERE id = ?").bind(income, totalAssets, remark, now, existing.id),
      ...build(existing.id)
    ];
    await env.DB.batch(stmts2);
    return;
  }
  await env.DB.prepare(
    "INSERT INTO monthly_reports (user_id, report_month, income, total_assets, remark, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
  ).bind(userId, month, income, totalAssets, remark, now, now).run();
  const created = await getReport(env, userId, month);
  if (!created) throw new Error("\u521B\u5EFA\u8D26\u5355\u5931\u8D25");
  const stmts = build(created.id);
  if (stmts.length) await env.DB.batch(stmts);
  await env.DB.prepare("UPDATE monthly_reports SET total_assets = ? WHERE id = ?").bind(totalAssets, created.id).run();
}
async function deleteReport(env, userId, month) {
  const report = await getReport(env, userId, month);
  if (!report) return false;
  await env.DB.batch([
    env.DB.prepare("DELETE FROM asset_items WHERE report_id = ?").bind(report.id),
    env.DB.prepare("DELETE FROM large_expenses WHERE report_id = ?").bind(report.id),
    env.DB.prepare("DELETE FROM monthly_reports WHERE id = ?").bind(report.id)
  ]);
  return true;
}
async function getPrevReport(env, userId, month) {
  return await env.DB.prepare(
    "SELECT report_month, total_assets FROM monthly_reports WHERE user_id = ? AND report_month < ? ORDER BY report_month DESC LIMIT 1"
  ).bind(userId, month).first() ?? null;
}
async function getPrevReportTemplate(env, userId, month) {
  const prev = await getPrevReport(env, userId, month);
  if (!prev) return null;
  const report = await getReport(env, userId, prev.report_month);
  if (!report) return null;
  const items = await getReportItems(env, report.id);
  return {
    month: prev.report_month,
    items: items.map((i) => ({
      asset_type_id: i.asset_type_id,
      asset_type_name: i.asset_type_name ?? "",
      amount: i.amount,
      remark: i.remark
    }))
  };
}
async function getFirstReportMonth(env, userId) {
  const row = await env.DB.prepare(
    "SELECT report_month FROM monthly_reports WHERE user_id = ? ORDER BY report_month ASC LIMIT 1"
  ).bind(userId).first();
  return row?.report_month ?? null;
}
var init_db = __esm({
  "src/db.ts"() {
    "use strict";
    init_kv();
    __name(getUserByUsername, "getUserByUsername");
    __name(getUserById, "getUserById");
    __name(listActiveUsers, "listActiveUsers");
    __name(listAllUsers, "listAllUsers");
    __name(countUsers, "countUsers");
    __name(createUser, "createUser");
    __name(updateUser, "updateUser");
    __name(softDeleteUser, "softDeleteUser");
    __name(purgeUser, "purgeUser");
    __name(getAssetTypes, "getAssetTypes");
    __name(listAssetTypesManage, "listAssetTypesManage");
    __name(getAssetTypeById, "getAssetTypeById");
    __name(getAssetTypeByName, "getAssetTypeByName");
    __name(createAssetType, "createAssetType");
    __name(updateAssetType, "updateAssetType");
    __name(restoreAssetType, "restoreAssetType");
    __name(deleteAssetType, "deleteAssetType");
    __name(moveAssetType, "moveAssetType");
    __name(getReport, "getReport");
    __name(getReportItems, "getReportItems");
    __name(getReportExpenses, "getReportExpenses");
    __name(getMonthReports, "getMonthReports");
    __name(upsertReport, "upsertReport");
    __name(deleteReport, "deleteReport");
    __name(getPrevReport, "getPrevReport");
    __name(getPrevReportTemplate, "getPrevReportTemplate");
    __name(getFirstReportMonth, "getFirstReportMonth");
  }
});

// src/http.ts
function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", ...headers }
  });
}
__name(json, "json");
function ok(data) {
  return json({ code: 0, data });
}
__name(ok, "ok");
function fail(code, message, opts = {}) {
  const status = opts.status ?? Math.floor(code / 100);
  const body = { code, message };
  if (opts.details !== void 0) body.details = opts.details;
  return json(body, status, opts.headers);
}
__name(fail, "fail");
var Err = {
  badRequest: /* @__PURE__ */ __name((m = "\u8BF7\u6C42\u53C2\u6570\u9519\u8BEF", d) => fail(4e4, m, { details: d }), "badRequest"),
  unauthorized: /* @__PURE__ */ __name((m = "\u672A\u767B\u5F55\u6216\u767B\u5F55\u5DF2\u5931\u6548") => fail(40100, m, { status: 401 }), "unauthorized"),
  forbidden: /* @__PURE__ */ __name((m = "\u6743\u9650\u4E0D\u8DB3") => fail(40300, m, { status: 403 }), "forbidden"),
  notFound: /* @__PURE__ */ __name((m = "\u8D44\u6E90\u4E0D\u5B58\u5728") => fail(40400, m, { status: 404 }), "notFound"),
  conflict: /* @__PURE__ */ __name((m = "\u8D44\u6E90\u51B2\u7A81", d) => fail(40900, m, { status: 409, details: d }), "conflict"),
  tooMany: /* @__PURE__ */ __name((m = "\u64CD\u4F5C\u8FC7\u4E8E\u9891\u7E41\uFF0C\u8BF7\u7A0D\u540E\u518D\u8BD5") => fail(42900, m, { status: 429 }), "tooMany"),
  internal: /* @__PURE__ */ __name((m = "\u670D\u52A1\u7AEF\u9519\u8BEF") => fail(5e4, m, { status: 500 }), "internal")
};
async function readJson(request) {
  try {
    const text = await request.text();
    if (!text) return null;
    return JSON.parse(text);
  } catch {
    return null;
  }
}
__name(readJson, "readJson");

// src/auth.ts
var PBKDF2_ITERATIONS = 1e5;
var KEY_LEN_BITS = 256;
var SESSION_TTL_SECONDS = 7 * 24 * 3600;
var COOKIE_NAME = "ff_session";
function bytesToB64(bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s);
}
__name(bytesToB64, "bytesToB64");
function b64ToBytes(b64) {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}
__name(b64ToBytes, "b64ToBytes");
async function derive(password, salt, iterations) {
  const key2 = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations, hash: "SHA-256" },
    key2,
    KEY_LEN_BITS
  );
  return new Uint8Array(bits);
}
__name(derive, "derive");
async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await derive(password, salt, PBKDF2_ITERATIONS);
  return `pbkdf2$${PBKDF2_ITERATIONS}$${bytesToB64(salt)}$${bytesToB64(hash)}`;
}
__name(hashPassword, "hashPassword");
function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
__name(timingSafeEqual, "timingSafeEqual");
async function verifyPassword(password, stored) {
  const parts = String(stored || "").split("$");
  if (parts.length !== 4 || parts[0] !== "pbkdf2") return false;
  const iterations = Number(parts[1]);
  if (!Number.isInteger(iterations) || iterations <= 0) return false;
  try {
    const salt = b64ToBytes(parts[2]);
    const expected = parts[3];
    const actual = bytesToB64(await derive(password, salt, iterations));
    return timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}
__name(verifyPassword, "verifyPassword");
function randomToken(bytes = 32) {
  const buf = crypto.getRandomValues(new Uint8Array(bytes));
  return bytesToB64(buf).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
__name(randomToken, "randomToken");
function sessionCookie(token, secure) {
  const parts = [
    `${COOKIE_NAME}=${token}`,
    "Path=/",
    `Max-Age=${SESSION_TTL_SECONDS}`,
    "HttpOnly",
    "SameSite=Lax"
  ];
  if (secure) parts.push("Secure");
  return parts.join("; ");
}
__name(sessionCookie, "sessionCookie");
function clearCookie(secure) {
  const parts = [`${COOKIE_NAME}=`, "Path=/", "Max-Age=0", "HttpOnly", "SameSite=Lax"];
  if (secure) parts.push("Secure");
  return parts.join("; ");
}
__name(clearCookie, "clearCookie");
function parseCookie(request, name) {
  const header = request.headers.get("cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx < 0) continue;
    if (part.slice(0, idx).trim() === name) return decodeURIComponent(part.slice(idx + 1).trim());
  }
  return null;
}
__name(parseCookie, "parseCookie");
async function createSession(env, user) {
  const token = randomToken(32);
  await env.KV.put(
    `session:${token}`,
    JSON.stringify({ ...user, expire: Date.now() + SESSION_TTL_SECONDS * 1e3 }),
    { expirationTtl: SESSION_TTL_SECONDS }
  );
  return token;
}
__name(createSession, "createSession");
async function destroySession(env, token) {
  await env.KV.delete(`session:${token}`);
}
__name(destroySession, "destroySession");
async function getSessionUser(env, request) {
  const token = parseCookie(request, COOKIE_NAME);
  if (!token) return null;
  const raw = await env.KV.get(`session:${token}`);
  if (!raw) return null;
  try {
    const data = JSON.parse(raw);
    if (data.expire && data.expire < Date.now()) {
      await env.KV.delete(`session:${token}`);
      return null;
    }
    return {
      id: data.id,
      username: data.username,
      display_name: data.display_name,
      role: data.role,
      avatar: data.avatar ?? ""
    };
  } catch {
    return null;
  }
}
__name(getSessionUser, "getSessionUser");
var RL_MAX_FAIL = 5;
var RL_TTL_SECONDS = 600;
async function loginFailCount(env, username) {
  const raw = await env.KV.get(`ratelimit:login:${username}`);
  return raw ? Number(raw) || 0 : 0;
}
__name(loginFailCount, "loginFailCount");
async function bumpLoginFail(env, username) {
  const n = await loginFailCount(env, username) + 1;
  await env.KV.put(`ratelimit:login:${username}`, String(n), { expirationTtl: RL_TTL_SECONDS });
}
__name(bumpLoginFail, "bumpLoginFail");
async function clearLoginFail(env, username) {
  await env.KV.delete(`ratelimit:login:${username}`);
}
__name(clearLoginFail, "clearLoginFail");
async function isLoginBlocked(env, username) {
  return await loginFailCount(env, username) >= RL_MAX_FAIL;
}
__name(isLoginBlocked, "isLoginBlocked");
function isRole(v) {
  return v === "admin" || v === "member";
}
__name(isRole, "isRole");

// src/handlers/auth.ts
init_db();
function isSecureRequest(url) {
  return url.startsWith("https://");
}
__name(isSecureRequest, "isSecureRequest");
async function login(request, env, url) {
  const body = await readJson(request);
  const username = String(body?.username ?? "").trim();
  const password = String(body?.password ?? "");
  if (!username || !password) return Err.badRequest("\u8D26\u53F7\u4E0E\u5BC6\u7801\u4E0D\u80FD\u4E3A\u7A7A");
  if (await isLoginBlocked(env, username)) {
    return Err.tooMany("\u8FDE\u7EED\u767B\u5F55\u5931\u8D25\u6B21\u6570\u8FC7\u591A\uFF0C\u8BF7 10 \u5206\u949F\u540E\u91CD\u8BD5");
  }
  const user = await getUserByUsername(env, username);
  if (!user || user.deleted_at !== null) {
    await bumpLoginFail(env, username);
    return Err.unauthorized("\u8D26\u53F7\u6216\u5BC6\u7801\u9519\u8BEF");
  }
  const valid = await verifyPassword(password, user.password_hash);
  if (!valid) {
    await bumpLoginFail(env, username);
    return Err.unauthorized("\u8D26\u53F7\u6216\u5BC6\u7801\u9519\u8BEF");
  }
  await clearLoginFail(env, username);
  const session = {
    id: user.id,
    username: user.username,
    display_name: user.display_name,
    role: user.role,
    avatar: user.avatar ?? ""
  };
  const token = await createSession(env, session);
  return new Response(JSON.stringify({ code: 0, data: { user: session } }), {
    status: 200,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "set-cookie": sessionCookie(token, isSecureRequest(url.href))
    }
  });
}
__name(login, "login");
async function logout(request, env, url) {
  const token = parseCookie(request, "ff_session");
  if (token) await destroySession(env, token);
  return new Response(JSON.stringify({ code: 0, data: { ok: true } }), {
    status: 200,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "set-cookie": clearCookie(isSecureRequest(url.href))
    }
  });
}
__name(logout, "logout");
async function me(request, env) {
  const user = await getSessionUser(env, request);
  if (!user) return Err.unauthorized();
  return ok({ user });
}
__name(me, "me");
async function changePassword(request, env) {
  const user = await getSessionUser(env, request);
  if (!user) return Err.unauthorized();
  const body = await readJson(request);
  const oldPw = String(body?.old_password ?? "");
  const newPw = String(body?.new_password ?? "");
  if (!oldPw || !newPw) return Err.badRequest("\u539F\u5BC6\u7801\u4E0E\u65B0\u5BC6\u7801\u4E0D\u80FD\u4E3A\u7A7A");
  if (newPw.length < 6) return Err.badRequest("\u65B0\u5BC6\u7801\u81F3\u5C11 6 \u4F4D");
  const row = await getUserByUsername(env, user.username);
  if (!row || !await verifyPassword(oldPw, row.password_hash)) {
    return Err.badRequest("\u539F\u5BC6\u7801\u4E0D\u6B63\u786E");
  }
  const hash = await hashPassword(newPw);
  await env.DB.prepare("UPDATE users SET password_hash = ? WHERE id = ?").bind(hash, user.id).run();
  return ok({ ok: true });
}
__name(changePassword, "changePassword");
async function init(request, env) {
  const total = await countUsers(env);
  if (total > 0) return Err.forbidden("\u7CFB\u7EDF\u5DF2\u521D\u59CB\u5316\uFF0C\u8BE5\u63A5\u53E3\u5DF2\u505C\u7528");
  const body = await readJson(request);
  const username = String(body?.username ?? "").trim();
  const password = String(body?.password ?? "");
  const displayName = String(body?.display_name ?? "\u7BA1\u7406\u5458").trim() || "\u7BA1\u7406\u5458";
  const avatar = String(body?.avatar ?? "\u{1F464}").trim().slice(0, 8) || "\u{1F464}";
  if (!username || password.length < 6) return Err.badRequest("\u8BF7\u63D0\u4F9B\u8D26\u53F7\u53CA\u81F3\u5C11 6 \u4F4D\u5BC6\u7801");
  const hash = await hashPassword(password);
  const id = await createUser(env, {
    username,
    password_hash: hash,
    display_name: displayName,
    role: "admin",
    avatar
  });
  return ok({ id, username, role: "admin", avatar });
}
__name(init, "init");
async function requireAuth(request, env) {
  const user = await getSessionUser(env, request);
  if (!user) return Err.unauthorized();
  const row = await getUserById(env, user.id);
  if (!row || row.deleted_at !== null) return Err.unauthorized("\u8D26\u53F7\u5DF2\u505C\u7528");
  return user;
}
__name(requireAuth, "requireAuth");

// src/handlers/users.ts
init_db();
init_kv();
init_month();
function publicUser(u) {
  return {
    id: u.id,
    username: u.username,
    display_name: u.display_name,
    role: u.role,
    avatar: u.avatar ?? "",
    deleted: u.deleted_at !== null,
    created_at: u.created_at
  };
}
__name(publicUser, "publicUser");
function normalizeAvatar(v) {
  if (v === void 0 || v === null) return "";
  const s = String(v).trim();
  if (s.length > 8) return null;
  return s;
}
__name(normalizeAvatar, "normalizeAvatar");
async function listUsers(_request, env, _url, _user) {
  const users = await listAllUsers(env);
  return ok({ users: users.map(publicUser) });
}
__name(listUsers, "listUsers");
async function createMember(request, env, _url, _user) {
  const body = await readJson(request);
  const username = String(body?.username ?? "").trim();
  const password = String(body?.password ?? "");
  const displayName = String(body?.display_name ?? "").trim();
  const role = body?.role ?? "member";
  const avatar = normalizeAvatar(body?.avatar);
  if (!username || !displayName) return Err.badRequest("\u8D26\u53F7\u4E0E\u663E\u793A\u540D\u79F0\u4E0D\u80FD\u4E3A\u7A7A");
  if (avatar === null) return Err.badRequest("\u5934\u50CF\u8FC7\u957F\uFF08\u6700\u591A 8 \u4E2A\u5B57\u7B26\uFF09");
  if (password.length < 6) return Err.badRequest("\u5BC6\u7801\u81F3\u5C11 6 \u4F4D");
  if (!isRole(role)) return Err.badRequest("\u89D2\u8272\u975E\u6CD5");
  if (!/^[a-zA-Z0-9_.-]{3,32}$/.test(username)) return Err.badRequest("\u8D26\u53F7\u4EC5\u652F\u6301 3-32 \u4F4D\u5B57\u6BCD\u6570\u5B57\u53CA _ . -");
  if (await getUserByUsername(env, username)) return Err.conflict("\u8D26\u53F7\u5DF2\u5B58\u5728");
  const hash = await hashPassword(password);
  const id = await createUser(env, {
    username,
    password_hash: hash,
    display_name: displayName,
    role,
    avatar: avatar || ""
  });
  await invalidateAfterUserChange(env, currentMonth(), (await listActiveUsers(env)).map((u) => u.id));
  return ok({ id, username, display_name: displayName, role, avatar });
}
__name(createMember, "createMember");
async function updateMember(request, env, _url, _user, id) {
  const target = await getUserById(env, id);
  if (!target) return Err.notFound("\u6210\u5458\u4E0D\u5B58\u5728");
  const body = await readJson(request);
  const patch = {};
  if (body?.display_name !== void 0) {
    const name = String(body.display_name).trim();
    if (!name) return Err.badRequest("\u663E\u793A\u540D\u79F0\u4E0D\u80FD\u4E3A\u7A7A");
    patch.display_name = name;
  }
  if (body?.role !== void 0) {
    if (!isRole(body.role)) return Err.badRequest("\u89D2\u8272\u975E\u6CD5");
    patch.role = body.role;
  }
  if (body?.password !== void 0) {
    const pw = String(body.password);
    if (pw.length < 6) return Err.badRequest("\u5BC6\u7801\u81F3\u5C11 6 \u4F4D");
    patch.password_hash = await hashPassword(pw);
  }
  if (body?.avatar !== void 0) {
    const av = normalizeAvatar(body.avatar);
    if (av === null) return Err.badRequest("\u5934\u50CF\u8FC7\u957F\uFF08\u6700\u591A 8 \u4E2A\u5B57\u7B26\uFF09");
    patch.avatar = av;
  }
  await updateUser(env, id, patch);
  await invalidateAfterUserChange(env, currentMonth(), (await listActiveUsers(env)).map((u) => u.id));
  return ok({ id, ...patch, password_hash: void 0 });
}
__name(updateMember, "updateMember");
async function deleteMember(_request, env, _url, user, id) {
  if (id === user.id) return Err.badRequest("\u4E0D\u80FD\u5220\u9664\u5F53\u524D\u767B\u5F55\u8D26\u53F7");
  const target = await getUserById(env, id);
  if (!target) return Err.notFound("\u6210\u5458\u4E0D\u5B58\u5728");
  await softDeleteUser(env, id);
  await invalidateAfterUserChange(env, currentMonth(), (await listActiveUsers(env)).map((u) => u.id));
  return ok({ id, deleted: true });
}
__name(deleteMember, "deleteMember");
async function purgeMember(_request, env, _url, user, id) {
  if (id === user.id) return Err.badRequest("\u4E0D\u80FD\u5220\u9664\u5F53\u524D\u767B\u5F55\u8D26\u53F7");
  const target = await getUserById(env, id);
  if (!target) return Err.notFound("\u6210\u5458\u4E0D\u5B58\u5728");
  const removed = await purgeUser(env, id);
  await invalidateAllStats(env);
  return ok({ id, purged: true, ...removed });
}
__name(purgeMember, "purgeMember");

// src/handlers/reports.ts
init_db();
init_kv();

// src/money.ts
var MAX_CENTS = 1e9;
function toCents(input) {
  const n = typeof input === "number" ? input : typeof input === "string" ? Number(input.trim()) : NaN;
  if (!Number.isFinite(n)) return null;
  const cents = Math.round(n * 100);
  if (!Number.isSafeInteger(cents)) return null;
  if (Math.abs(cents) > MAX_CENTS) return null;
  return cents;
}
__name(toCents, "toCents");
function assertIncomeCents(v) {
  if (v === void 0 || v === null || v === "") return 0;
  return toCents(v);
}
__name(assertIncomeCents, "assertIncomeCents");

// src/handlers/reports.ts
init_month();

// src/stats.ts
init_db();
init_kv();
init_month();
function expenseFields(expenses, derived) {
  const largeTotal = expenses.reduce((s, e) => s + e.amount, 0);
  return {
    large_expenses: expenses.map((e) => ({
      name: e.name ?? "",
      amount: e.amount,
      description: e.description ?? ""
    })),
    large_total: largeTotal,
    daily_expense: derived === null ? null : derived - largeTotal
  };
}
__name(expenseFields, "expenseFields");
async function computeExpense(env, userId, month, assets, income) {
  const first = await getFirstReportMonth(env, userId);
  if (first === null || first === month) {
    return { amount: null, baseMonth: null, crossMonth: false };
  }
  const prev = await getPrevReport(env, userId, month);
  if (!prev) {
    return { amount: null, baseMonth: null, crossMonth: false };
  }
  const amount = prev.total_assets + income - assets;
  return { amount, baseMonth: prev.report_month, crossMonth: prev.report_month !== prevMonth(month) };
}
__name(computeExpense, "computeExpense");
async function computeUserStats(env, userId, month, opts = {}) {
  const useCache = opts.useCache !== false;
  if (useCache) {
    const cached = await getStatsUser(env, userId, month);
    if (cached) return cached;
  }
  const user = await getUserMeta(env, userId, opts.displayName);
  const report = await getReport(env, userId, month);
  const items = report ? await getReportItems(env, report.id) : [];
  const expenses = report ? await getReportExpenses(env, report.id) : [];
  const assets = report?.total_assets ?? 0;
  const income = report?.income ?? 0;
  const expense = report ? await computeExpense(env, userId, month, assets, income) : { amount: null, baseMonth: null, crossMonth: false };
  const fields = expenseFields(expenses, expense.amount);
  const stats = {
    user_id: userId,
    display_name: user,
    month,
    reported: !!report,
    income,
    assets,
    expense,
    ...fields,
    items: items.map((i) => ({
      asset_type_id: i.asset_type_id,
      asset_type_name: i.asset_type_name ?? "",
      amount: i.amount,
      remark: i.remark ?? ""
    })),
    remark: report?.remark ?? ""
  };
  if (useCache) await setStatsUser(env, userId, month, stats);
  return stats;
}
__name(computeUserStats, "computeUserStats");
async function getUserMeta(env, userId, fallback) {
  if (fallback) return fallback;
  const { getUserById: getUserById2 } = await Promise.resolve().then(() => (init_db(), db_exports));
  const u = await getUserById2(env, userId);
  return u?.display_name ?? `#${userId}`;
}
__name(getUserMeta, "getUserMeta");
async function computeFamilyStats(env, month, useCache = true) {
  if (useCache) {
    const cached = await getStatsFamily(env, month);
    if (cached) return cached;
  }
  const users = await listActiveUsers(env);
  const reports = await getMonthReports(env, month);
  const reportedIds = new Set(reports.map((r) => r.user_id));
  const members = [];
  for (const u of users) {
    const rep = reports.find((r) => r.user_id === u.id) ?? null;
    let stats2;
    if (rep) {
      const items = await getReportItems(env, rep.id);
      const expenses = await getReportExpenses(env, rep.id);
      const expense = await computeExpense(env, u.id, month, rep.total_assets, rep.income);
      stats2 = {
        user_id: u.id,
        display_name: u.display_name,
        month,
        reported: true,
        income: rep.income,
        assets: rep.total_assets,
        expense,
        ...expenseFields(expenses, expense.amount),
        items: items.map((i) => ({
          asset_type_id: i.asset_type_id,
          asset_type_name: i.asset_type_name ?? "",
          amount: i.amount,
          remark: i.remark ?? ""
        })),
        remark: rep.remark ?? ""
      };
    } else {
      stats2 = await computeUserStats(env, u.id, month, { useCache: false, displayName: u.display_name });
    }
    members.push(stats2);
  }
  const total_income = members.reduce((s, m) => s + (m.reported ? m.income : 0), 0);
  const total_assets = members.reduce((s, m) => s + (m.reported ? m.assets : 0), 0);
  const validExpenses = members.filter((m) => m.reported && m.expense.amount !== null);
  const expenseAmount = validExpenses.length ? validExpenses.reduce((s, m) => s + (m.expense.amount ?? 0), 0) : null;
  const crossMonths = validExpenses.filter((m) => m.expense.crossMonth).map((m) => m.display_name);
  const notes = [];
  if (crossMonths.length) notes.push(`\u8DE8\u6708\u63A8\u7B97\uFF1A${crossMonths.join("\u3001")}`);
  if (validExpenses.length < members.filter((m) => m.reported).length) {
    notes.push("\u90E8\u5206\u6210\u5458\u4E3A\u9996\u6708\u8D26\u5355\uFF0C\u672A\u8BA1\u5165\u652F\u51FA");
  }
  const largeTotal = members.reduce((s, m) => s + (m.reported ? m.large_total ?? 0 : 0), 0);
  const stats = {
    month,
    total_income,
    total_assets,
    expense: {
      amount: expenseAmount,
      baseMonth: null,
      crossMonth: crossMonths.length > 0,
      note: notes.length ? notes.join("\uFF1B") : void 0
    },
    large_total: largeTotal,
    daily_expense: expenseAmount === null ? null : expenseAmount - largeTotal,
    members,
    missing: members.filter((m) => !m.reported && reportedIds.has(m.user_id) === false).map((m) => ({ user_id: m.user_id, display_name: m.display_name }))
  };
  if (useCache) await setStatsFamily(env, month, stats);
  return stats;
}
__name(computeFamilyStats, "computeFamilyStats");

// src/handlers/reports.ts
async function resolveOwner(env, url, user) {
  const raw = url.searchParams.get("userId");
  if (!raw) return { id: user.id, display_name: user.display_name };
  const id = Number(raw);
  if (!Number.isInteger(id)) return Err.badRequest("userId \u975E\u6CD5");
  if (id === user.id) return { id: user.id, display_name: user.display_name };
  if (user.role !== "admin") return Err.forbidden("\u53EA\u6709\u7BA1\u7406\u5458\u53EF\u4EE5\u4EE3\u586B\u4ED6\u4EBA\u8D26\u5355");
  const target = await getUserById(env, id);
  if (!target || target.deleted_at !== null) return Err.notFound("\u6210\u5458\u4E0D\u5B58\u5728\u6216\u5DF2\u505C\u7528");
  return { id: target.id, display_name: target.display_name };
}
__name(resolveOwner, "resolveOwner");
async function getMyReport(request, env, url, user, month) {
  if (!isValidMonth(month)) return Err.badRequest("\u6708\u4EFD\u683C\u5F0F\u5E94\u4E3A YYYY-MM");
  const owner = await resolveOwner(env, url, user);
  if (owner instanceof Response) return owner;
  const report = await getReport(env, owner.id, month);
  const items = report ? await getReportItems(env, report.id) : [];
  const expenses = report ? await getReportExpenses(env, report.id) : [];
  const stats = await computeUserStats(env, owner.id, month, { useCache: false, displayName: owner.display_name });
  const template = report ? null : await getPrevReportTemplate(env, owner.id, month);
  return ok({
    owner: { id: owner.id, display_name: owner.display_name },
    report: report ? {
      id: report.id,
      report_month: report.report_month,
      income: report.income,
      total_assets: report.total_assets,
      remark: report.remark,
      updated_at: report.updated_at,
      items: items.map((i) => ({
        id: i.id,
        asset_type_id: i.asset_type_id,
        asset_type_name: i.asset_type_name,
        amount: i.amount,
        remark: i.remark
      })),
      expenses: expenses.map((e) => ({
        id: e.id,
        name: e.name,
        amount: e.amount,
        description: e.description
      }))
    } : null,
    template: template ? {
      month: template.month,
      items: template.items.map((i) => ({
        asset_type_id: i.asset_type_id,
        asset_type_name: i.asset_type_name,
        amount: i.amount,
        remark: i.remark
      }))
    } : null,
    stats
  });
}
__name(getMyReport, "getMyReport");
async function putMyReport(request, env, url, user, month) {
  if (!isValidMonth(month)) return Err.badRequest("\u6708\u4EFD\u683C\u5F0F\u5E94\u4E3A YYYY-MM");
  if (month > currentMonth()) return Err.badRequest("\u4E0D\u5141\u8BB8\u586B\u62A5\u672A\u6765\u6708\u4EFD");
  const owner = await resolveOwner(env, url, user);
  if (owner instanceof Response) return owner;
  const body = await readJson(request);
  if (!body) return Err.badRequest("\u8BF7\u6C42\u4F53\u4E3A\u7A7A");
  const income = assertIncomeCents(body.income);
  if (income === null) return Err.badRequest("\u6536\u5165\u683C\u5F0F\u9519\u8BEF\u6216\u8D85\u51FA\u8303\u56F4", { field: "income" });
  const remark = String(body.remark ?? "").slice(0, 500);
  const rawItems = Array.isArray(body.items) ? body.items : [];
  const types = await getAssetTypes(env);
  const typeIds = new Set(types.map((t) => t.id));
  const existing = await getReport(env, owner.id, month);
  if (existing) {
    for (const it of await getReportItems(env, existing.id)) typeIds.add(it.asset_type_id);
  }
  const items = [];
  for (const it of rawItems) {
    const typeId = Number(it?.asset_type_id);
    if (!Number.isInteger(typeId) || !typeIds.has(typeId)) {
      return Err.badRequest("\u8D44\u4EA7\u7C7B\u578B\u975E\u6CD5", { field: "asset_type_id", value: it?.asset_type_id });
    }
    const cents = toCents(it?.amount);
    if (cents === null || cents === 0) {
      return Err.badRequest("\u660E\u7EC6\u91D1\u989D\u4E0D\u80FD\u4E3A 0", { field: "amount", value: it?.amount });
    }
    items.push({ asset_type_id: typeId, amount: cents, remark: String(it?.remark ?? "").slice(0, 200) });
  }
  const expenses = [];
  for (const ex of Array.isArray(body.expenses) ? body.expenses : []) {
    const name = String(ex?.name ?? "").trim();
    if (!name) {
      return Err.badRequest("\u5927\u989D\u652F\u51FA\u540D\u79F0\u4E0D\u80FD\u4E3A\u7A7A", { field: "name" });
    }
    if (name.length > 64) {
      return Err.badRequest("\u5927\u989D\u652F\u51FA\u540D\u79F0\u8FC7\u957F\uFF08\u226464 \u5B57\uFF09", { field: "name" });
    }
    const cents = toCents(ex?.amount);
    if (cents === null || cents <= 0) {
      return Err.badRequest("\u5927\u989D\u652F\u51FA\u91D1\u989D\u5FC5\u987B\u5927\u4E8E 0", { field: "amount", value: ex?.amount });
    }
    expenses.push({
      name,
      amount: cents,
      description: String(ex?.description ?? "").trim().slice(0, 200)
    });
  }
  await upsertReport(env, owner.id, month, income, remark, items, expenses);
  await invalidateAfterReport(env, month, owner.id);
  const stats = await computeUserStats(env, owner.id, month, { useCache: false, displayName: owner.display_name });
  return ok({ month, saved: true, owner: { id: owner.id, display_name: owner.display_name }, stats });
}
__name(putMyReport, "putMyReport");
async function deleteMyReport(_request, env, url, user, month) {
  if (!isValidMonth(month)) return Err.badRequest("\u6708\u4EFD\u683C\u5F0F\u5E94\u4E3A YYYY-MM");
  const owner = await resolveOwner(env, url, user);
  if (owner instanceof Response) return owner;
  const removed = await deleteReport(env, owner.id, month);
  if (!removed) return Err.notFound("\u8BE5\u6708\u6682\u65E0\u8D26\u5355\u6570\u636E");
  await invalidateAfterReport(env, month, owner.id);
  const stats = await computeUserStats(env, owner.id, month, { useCache: false, displayName: owner.display_name });
  return ok({ month, deleted: true, owner: { id: owner.id, display_name: owner.display_name }, stats });
}
__name(deleteMyReport, "deleteMyReport");
async function listFamilyReports(request, env, url, user) {
  const month = url.searchParams.get("month") ?? currentMonth();
  if (!isValidMonth(month)) return Err.badRequest("\u6708\u4EFD\u683C\u5F0F\u5E94\u4E3A YYYY-MM");
  const reports = await getMonthReports(env, month);
  const result = [];
  for (const r of reports) {
    const items = await getReportItems(env, r.id);
    const expenses = await getReportExpenses(env, r.id);
    result.push({
      user_id: r.user_id,
      display_name: r.display_name,
      report_month: r.report_month,
      income: r.income,
      total_assets: r.total_assets,
      remark: r.remark,
      items: items.map((i) => ({
        asset_type_id: i.asset_type_id,
        asset_type_name: i.asset_type_name,
        amount: i.amount,
        remark: i.remark
      })),
      expenses: expenses.map((e) => ({
        name: e.name,
        amount: e.amount,
        description: e.description
      }))
    });
  }
  return ok({ month, reports: result });
}
__name(listFamilyReports, "listFamilyReports");

// src/handlers/stats.ts
init_month();
var MAX_SUMMARY_MONTHS = 24;
async function familyStats(_r, env, _u, _user, month) {
  if (!isValidMonth(month)) return Err.badRequest("\u6708\u4EFD\u683C\u5F0F\u5E94\u4E3A YYYY-MM");
  const stats = await computeFamilyStats(env, month);
  return ok(stats);
}
__name(familyStats, "familyStats");
async function userStats(_r, env, _u, user, userId, month) {
  if (!isValidMonth(month)) return Err.badRequest("\u6708\u4EFD\u683C\u5F0F\u5E94\u4E3A YYYY-MM");
  if (user.role !== "admin" && user.id !== userId) return Err.forbidden("\u53EA\u80FD\u67E5\u770B\u672C\u4EBA\u7EDF\u8BA1");
  const stats = await computeUserStats(env, userId, month);
  return ok(stats);
}
__name(userStats, "userStats");
async function summaryStats(_r, env, url, _user) {
  const to = url.searchParams.get("to") ?? currentMonth();
  const from = url.searchParams.get("from") ?? to;
  if (!isValidMonth(from) || !isValidMonth(to)) return Err.badRequest("\u6708\u4EFD\u683C\u5F0F\u5E94\u4E3A YYYY-MM");
  if (from > to) return Err.badRequest("\u8D77\u59CB\u6708\u4EFD\u4E0D\u80FD\u665A\u4E8E\u7ED3\u675F\u6708\u4EFD");
  const months = monthRange(from, to);
  if (months.length > MAX_SUMMARY_MONTHS) {
    return Err.badRequest(`\u6C47\u603B\u533A\u95F4\u6700\u591A ${MAX_SUMMARY_MONTHS} \u4E2A\u6708`, { months: months.length });
  }
  const monthly = await Promise.all(months.map((m) => computeFamilyStats(env, m)));
  const base = await computeFamilyStats(env, prevMonth(from));
  const rows = monthly.map((s, i) => {
    const prev = i === 0 ? base : monthly[i - 1];
    return {
      month: s.month,
      income: s.total_income,
      assets: s.total_assets,
      // 净收入口径：当月家庭总资产 − 上月家庭总资产；上月无账单时为 null（避免把期初财产当成净收入）
      prev_assets: prev.total_assets,
      prev_has_data: prev.members.some((m) => m.reported),
      expense: s.expense.amount,
      large_total: s.large_total,
      daily_expense: s.daily_expense,
      reported_count: s.members.filter((m) => m.reported).length,
      member_count: s.members.length,
      cross_month: s.expense.crossMonth,
      note: s.expense.note,
      missing: s.missing.map((x) => x.display_name),
      // 当月各成员资产总额（未填报为 null），供月度汇总表逐成员列展示
      member_assets: Object.fromEntries(
        s.members.map((m) => [m.user_id, m.reported ? m.assets : null])
      )
    };
  });
  const sumBy = /* @__PURE__ */ __name((pick) => rows.reduce((acc, r) => acc + (pick(r) ?? 0), 0), "sumBy");
  const expenseSum = rows.some((r) => r.expense !== null) ? sumBy((r) => r.expense) : null;
  const largeSum = sumBy((r) => r.large_total);
  const total = {
    months: months.length,
    income: sumBy((r) => r.income),
    expense: expenseSum,
    large_total: largeSum,
    daily_expense: expenseSum === null ? null : expenseSum - largeSum,
    start_assets: base.total_assets,
    end_assets: rows.length ? rows[rows.length - 1].assets : 0
  };
  const membersMap = /* @__PURE__ */ new Map();
  for (const s of monthly) {
    for (const m of s.members) {
      let row = membersMap.get(m.user_id);
      if (!row) {
        row = { user_id: m.user_id, display_name: m.display_name, cells: [], income: 0, expense: null, large_total: 0, end_assets: 0 };
        membersMap.set(m.user_id, row);
      }
      row.cells.push({
        month: s.month,
        reported: m.reported,
        income: m.reported ? m.income : 0,
        expense: m.reported ? m.expense.amount : null,
        assets: m.reported ? m.assets : 0,
        large_total: m.reported ? m.large_total ?? 0 : 0
      });
    }
  }
  const members = [...membersMap.values()].map((m) => {
    const income = m.cells.reduce((s, c) => s + c.income, 0);
    const hasExpense = m.cells.some((c) => c.expense !== null);
    const expense = hasExpense ? m.cells.reduce((s, c) => s + (c.expense ?? 0), 0) : null;
    const large_total = m.cells.reduce((s, c) => s + c.large_total, 0);
    const last = m.cells[m.cells.length - 1];
    return { user_id: m.user_id, display_name: m.display_name, cells: m.cells, income, expense, large_total, end_assets: last?.assets ?? 0 };
  }).sort((a, b) => a.user_id - b.user_id);
  const assetCols = [];
  const colIndex = /* @__PURE__ */ new Map();
  for (const s of monthly) {
    for (const m of s.members) {
      for (const i of m.items ?? []) {
        const name = i.asset_type_name || "\u5176\u4ED6";
        const key2 = `${m.user_id}\0${name}`;
        if (colIndex.has(key2)) continue;
        colIndex.set(key2, assetCols.length);
        assetCols.push({ user_id: m.user_id, display_name: m.display_name, name });
      }
    }
  }
  assetCols.sort((a, b) => a.user_id - b.user_id);
  const assetRows = monthly.map((s) => {
    const byUser = new Map(s.members.map((m) => [m.user_id, m]));
    const values = assetCols.map((c) => {
      const m = byUser.get(c.user_id);
      if (!m || !m.reported) return null;
      let sum = 0;
      let hit = false;
      for (const i of m.items ?? []) {
        if ((i.asset_type_name || "\u5176\u4ED6") !== c.name) continue;
        sum += i.amount;
        hit = true;
      }
      return hit ? sum : null;
    });
    return { month: s.month, values, total: s.total_assets };
  });
  const asset_matrix = { columns: assetCols, rows: assetRows };
  const incomeCols = members.map((m) => ({ user_id: m.user_id, display_name: m.display_name }));
  const incomeRows = monthly.map((s) => {
    const byUser = new Map(s.members.map((m) => [m.user_id, m]));
    const values = incomeCols.map((c) => {
      const m = byUser.get(c.user_id);
      return m && m.reported ? m.income : null;
    });
    return { month: s.month, values, total: s.total_income };
  });
  const income_matrix = { columns: incomeCols, rows: incomeRows };
  return ok({ from, to, months, rows, total, members, asset_matrix, income_matrix });
}
__name(summaryStats, "summaryStats");

// src/handlers/assetTypes.ts
init_db();
init_kv();
function publicType(t) {
  return {
    id: t.id,
    name: t.name,
    sort_order: t.sort_order,
    ref_count: t.ref_count ?? 0,
    deleted: t.deleted_at !== null
  };
}
__name(publicType, "publicType");
async function listManage(_request, env, _url, _user) {
  const types = await listAssetTypesManage(env);
  return ok({ types: types.map(publicType) });
}
__name(listManage, "listManage");
async function create(request, env, _url, _user) {
  const body = await readJson(request);
  const name = String(body?.name ?? "").trim();
  if (!name) return Err.badRequest("\u8D44\u4EA7\u9879\u540D\u79F0\u4E0D\u80FD\u4E3A\u7A7A");
  if (name.length > 16) return Err.badRequest("\u8D44\u4EA7\u9879\u540D\u79F0\u6700\u591A 16 \u4E2A\u5B57\u7B26");
  const sortOrder = Number.isInteger(body?.sort_order) ? body.sort_order : await nextSortOrder(env);
  const res = await createAssetType(env, name, sortOrder);
  if (res === null) return Err.conflict("\u540C\u540D\u8D44\u4EA7\u9879\u5DF2\u5B58\u5728");
  await invalidateAssetTypes(env);
  return ok({ id: res.id, name, sort_order: sortOrder, revived: res.revived });
}
__name(create, "create");
async function update(request, env, _url, _user, id) {
  const target = await getAssetTypeById(env, id);
  if (!target) return Err.notFound("\u8D44\u4EA7\u9879\u4E0D\u5B58\u5728");
  const body = await readJson(request);
  const patch = {};
  if (body?.restore === true) {
    await restoreAssetType(env, id);
    await invalidateAssetTypes(env);
    return ok({ id, restored: true });
  }
  if (body?.name !== void 0) {
    const name = String(body.name).trim();
    if (!name) return Err.badRequest("\u8D44\u4EA7\u9879\u540D\u79F0\u4E0D\u80FD\u4E3A\u7A7A");
    if (name.length > 16) return Err.badRequest("\u8D44\u4EA7\u9879\u540D\u79F0\u6700\u591A 16 \u4E2A\u5B57\u7B26");
    const dup = await getAssetTypeByName(env, name);
    if (dup && dup.id !== id) return Err.conflict("\u540C\u540D\u8D44\u4EA7\u9879\u5DF2\u5B58\u5728");
    patch.name = name;
  }
  if (body?.sort_order !== void 0) {
    const so = Number(body.sort_order);
    if (!Number.isInteger(so) || so < 0) return Err.badRequest("\u6392\u5E8F\u503C\u975E\u6CD5");
    patch.sort_order = so;
  }
  if (!Object.keys(patch).length) return Err.badRequest("\u65E0\u53EF\u66F4\u65B0\u5B57\u6BB5");
  await updateAssetType(env, id, patch);
  await invalidateAssetTypes(env);
  return ok({ id, ...patch });
}
__name(update, "update");
async function remove(_request, env, _url, _user, id) {
  const mode = await deleteAssetType(env, id);
  if (mode === null) return Err.notFound("\u8D44\u4EA7\u9879\u4E0D\u5B58\u5728");
  await invalidateAssetTypes(env);
  return ok({
    id,
    deleted: true,
    mode,
    message: mode === "soft" ? "\u8BE5\u8D44\u4EA7\u9879\u5DF2\u6709\u5386\u53F2\u8D26\u5355\uFF0C\u5DF2\u505C\u7528\uFF08\u5386\u53F2\u6570\u636E\u4FDD\u7559\uFF09" : "\u5DF2\u5220\u9664"
  });
}
__name(remove, "remove");
async function nextSortOrder(env) {
  const row = await env.DB.prepare("SELECT MAX(sort_order) AS m FROM asset_types").first();
  return (row?.m ?? 0) + 1;
}
__name(nextSortOrder, "nextSortOrder");
async function move(_request, env, _url, _user, id) {
  const body = await readJson(_request);
  const direction = body?.direction;
  if (direction !== "up" && direction !== "down") return Err.badRequest("direction \u5FC5\u987B\u4E3A up \u6216 down");
  const res = await moveAssetType(env, id, direction);
  if (res === null) return Err.notFound("\u8D44\u4EA7\u9879\u4E0D\u5B58\u5728");
  if (res === "boundary") return ok({ id, moved: false, boundary: true });
  await invalidateAssetTypes(env);
  return ok({ id, moved: true });
}
__name(move, "move");

// src/index.ts
init_db();
async function authed(request, env, url, handler, args = [], adminOnly = false) {
  const auth = await requireAuth(request, env);
  if (auth instanceof Response) return auth;
  if (adminOnly && auth.role !== "admin") return Err.forbidden("\u9700\u8981\u7BA1\u7406\u5458\u6743\u9650");
  return handler(request, env, url, auth, ...args);
}
__name(authed, "authed");
var index_default = {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    if (!path.startsWith("/api/")) {
      try {
        return await env.ASSETS.fetch(request);
      } catch {
        return new Response("Not Found", { status: 404 });
      }
    }
    const seg = path.split("/").filter(Boolean);
    const [_, group, a, b] = seg;
    const method = request.method.toUpperCase();
    try {
      if (group === "auth") {
        if (a === "login" && method === "POST") return login(request, env, url);
        if (a === "logout" && method === "POST") return logout(request, env, url);
        if (a === "me" && method === "GET") return me(request, env);
        if (a === "password" && method === "PUT")
          return authed(request, env, url, async () => changePassword(request, env));
      }
      if (group === "init" && method === "POST") return init(request, env);
      if (group === "asset-types" && a === "manage" && method === "GET") {
        return authed(request, env, url, listManage, [], true);
      }
      if (group === "asset-types" && method === "GET") {
        return authed(request, env, url, async (_r, e) => ok({ types: await getAssetTypes(e) }));
      }
      if (group === "asset-types") {
        if (!a && method === "POST") return authed(request, env, url, create, [], true);
        const tid = Number(a);
        if (a && !Number.isInteger(tid)) return Err.badRequest("\u8D44\u4EA7\u9879 ID \u975E\u6CD5");
        if (b === "move" && method === "POST")
          return authed(request, env, url, (rq, e, u, ur) => move(rq, e, u, ur, tid), [], true);
        if (a && method === "PUT")
          return authed(request, env, url, (rq, e, u, ur) => update(rq, e, u, ur, tid), [], true);
        if (a && method === "DELETE")
          return authed(request, env, url, (rq, e, u, ur) => remove(rq, e, u, ur, tid), [], true);
      }
      if (group === "users") {
        if (!a && method === "GET") return authed(request, env, url, listUsers, [], true);
        if (!a && method === "POST") return authed(request, env, url, createMember, [], true);
        const id = Number(a);
        if (a && !Number.isInteger(id)) return Err.badRequest("\u6210\u5458 ID \u975E\u6CD5");
        if (a && method === "PUT")
          return authed(request, env, url, (rq, e, u, ur) => updateMember(rq, e, u, ur, id), [], true);
        if (b === "purge" && method === "DELETE")
          return authed(request, env, url, (rq, e, u, ur) => purgeMember(rq, e, u, ur, id), [], true);
        if (a && method === "DELETE")
          return authed(request, env, url, (rq, e, u, ur) => deleteMember(rq, e, u, ur, id), [], true);
      }
      if (group === "reports") {
        if (a && method === "GET") return authed(request, env, url, getMyReport, [a]);
        if (a && method === "PUT") return authed(request, env, url, putMyReport, [a]);
        if (a && method === "DELETE") return authed(request, env, url, deleteMyReport, [a]);
        if (!a && method === "GET") return authed(request, env, url, listFamilyReports);
      }
      if (group === "stats") {
        if (a === "summary") return authed(request, env, url, summaryStats);
        if (a === "family" && b) return authed(request, env, url, familyStats, [b]);
        if (a === "user" && b && seg[4]) {
          const userId = Number(b);
          if (!Number.isInteger(userId)) return Err.badRequest("userId \u975E\u6CD5");
          return authed(request, env, url, (rq, e, u, ur) => userStats(rq, e, u, ur, userId, seg[4]));
        }
      }
      return Err.notFound("\u63A5\u53E3\u4E0D\u5B58\u5728");
    } catch (err) {
      console.error("unhandled error", err);
      return Err.internal(err instanceof Error ? err.message : "\u670D\u52A1\u7AEF\u9519\u8BEF");
    }
  }
};
export {
  index_default as default
};
//# sourceMappingURL=index.js.map