// 环境变量强制配置 + 管理后台（商用模式）校验：
// 服务端设置 AI_BASE_URL / AI_API_KEY / AI_MODEL 时，验证：
//  - 首位注册账号自动成为管理员；管理后台展示只读的「已由平台统一配置」，保存/测试其他接口被拒绝
//  - 普通用户没有任何 AI 配置入口，注册即用平台统一提供的 AI
//  - 注册开关与每日额度在环境变量模式下仍可用，用量统计准确
// 用法：先启动 mock-ai（8787），再用环境变量启动待测服务：
//   DATA_DIR=data/platform-run PORT=3100 AI_BASE_URL=http://127.0.0.1:8787/v1 AI_API_KEY=test-key AI_MODEL=mock npm run start
// 然后运行 node scripts/platform-check.mjs
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const BASE = process.env.E2E_BASE || "http://127.0.0.1:3100";
const MOCK = process.env.MOCK_AI_BASE || "http://127.0.0.1:8787/v1";
const EXPECT_MODEL = process.env.AI_MODEL || "mock";
const EXPECT_API_KEY = process.env.AI_API_KEY || "test-key";
const EXPECT_BASE = process.env.AI_BASE_URL || MOCK;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let passed = 0;
const failures = [];
function check(name, cond, extra) {
  if (cond) {
    passed++;
    console.log(`  ✓ ${name}`);
  } else {
    failures.push(name);
    console.log(`  ✗ ${name}${extra !== undefined ? " → " + String(extra).slice(0, 300) : ""}`);
  }
}

function makeClient() {
  return {
    cookie: "",
    async req(method, p, body) {
      const headers = {};
      if (this.cookie) headers.Cookie = this.cookie;
      if (body !== undefined) headers["Content-Type"] = "application/json";
      const res = await fetch(BASE + p, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), redirect: "manual" });
      const sc = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
      for (const c of sc) {
        const pair = c.split(";")[0];
        if (pair.startsWith("zj_session=")) this.cookie = pair;
      }
      const ct = res.headers.get("content-type") || "";
      const data = ct.includes("application/json") ? await res.json() : await res.text();
      return { status: res.status, data, headers: res.headers };
    },
    get(p) {
      return this.req("GET", p);
    },
    post(p, body) {
      return this.req("POST", p, body === undefined ? {} : body);
    },
    put(p, body) {
      return this.req("PUT", p, body);
    },
  };
}

function pad2(n) {
  return n < 10 ? "0" + n : "" + n;
}
function toStr(d) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

// ---------- 1. 接口检查 ----------
const suffix = Date.now().toString().slice(-6);
const admin = makeClient();
const student = makeClient();
const anon = makeClient();

const reg = await admin.req("POST", "/api/auth/register", {
  username: "lock_" + suffix,
  password: "pass123456",
  role: "student",
  displayName: "平台管理员同学",
  grade: "高二",
});
check("首位注册账号成功（无需配置 AI）", reg.status === 200 && reg.data.ok === true, JSON.stringify(reg.data));
check("首位注册账号自动成为管理员", reg.data.isAdmin === true, JSON.stringify(reg.data));

const g1 = await admin.get("/api/settings/ai");
const cfg = g1.data?.config || {};
check(
  "管理员 GET /api/settings/ai 显示平台已配置（source=env）",
  g1.status === 200 && cfg.configured === true && cfg.source === "env" && cfg.model === EXPECT_MODEL && cfg.baseUrl === EXPECT_BASE,
  JSON.stringify(cfg)
);
check(
  "接口返回的密钥为掩码，不含明文",
  typeof cfg.apiKeyMasked === "string" && cfg.apiKeyMasked.length > 0 && !cfg.apiKeyMasked.includes(EXPECT_API_KEY),
  cfg.apiKeyMasked
);

const put = await admin.put("/api/settings/ai", { baseUrl: "http://127.0.0.1:9/v1", apiKey: "evil-key", model: "evil" });
check("环境变量模式下管理员 PUT 保存也被拒绝（400）", put.status === 400 && String(put.data?.error || "").includes("平台统一配置"), `${put.status} ${JSON.stringify(put.data)}`);

const tst = await admin.post("/api/settings/ai/test", { baseUrl: "http://127.0.0.1:9/v1", apiKey: "evil-key", model: "evil" });
check("环境变量模式下管理员测试其他接口被拒绝（400）", tst.status === 400 && String(tst.data?.error || "").includes("平台统一配置"), `${tst.status} ${JSON.stringify(tst.data)}`);

const g2 = await admin.get("/api/settings/ai");
check(
  "被拒绝后配置仍为环境变量配置",
  g2.data?.config?.source === "env" && g2.data?.config?.baseUrl === EXPECT_BASE && g2.data?.config?.model === EXPECT_MODEL,
  JSON.stringify(g2.data?.config)
);

const reg2 = await student.req("POST", "/api/auth/register", {
  username: "stu2_" + suffix,
  password: "pass123456",
  role: "student",
  displayName: "新同学",
  grade: "高一",
});
check("第二位注册用户成功且不是管理员", reg2.status === 200 && reg2.data.isAdmin === false, JSON.stringify(reg2.data));
const stuMe = await student.get("/api/auth/me");
check("普通用户 auth/me 的 isAdmin=false", stuMe.status === 200 && stuMe.data.user.isAdmin === false, stuMe.data.user?.isAdmin);

const sStatus = await student.get("/api/ai/status");
check(
  "普通用户 /api/ai/status 只返回 configured=true，不泄露地址与密钥",
  sStatus.status === 200 && sStatus.data.configured === true && Object.keys(sStatus.data).length === 1 && !JSON.stringify(sStatus.data).includes("127.0.0.1") && !JSON.stringify(sStatus.data).includes(EXPECT_API_KEY),
  sStatus.data
);
check("普通用户读取 AI 配置被拒绝（403）", (await student.get("/api/settings/ai")).status === 403);
check("普通用户修改 AI 配置被拒绝（403）", (await student.put("/api/settings/ai", { baseUrl: "http://127.0.0.1:9/v1", apiKey: "evil-key", model: "evil" })).status === 403);
check("普通用户测试 AI 配置被拒绝（403）", (await student.post("/api/settings/ai/test", { baseUrl: MOCK, apiKey: "x", model: "mock" })).status === 403);
check("普通用户访问用量总览被拒绝（403）", (await student.get("/api/admin/overview")).status === 403);
check("普通用户修改平台设置被拒绝（403）", (await student.put("/api/admin/settings", { dailyTokenLimit: 0 })).status === 403);
check("普通用户调用内测发号接口被拒绝（403）", (await student.post("/api/admin/users", { username: "evil_" + suffix, password: "pass123456" })).status === 403);
check("未登录调用内测发号接口返回 401", (await anon.post("/api/admin/users", { username: "evil2_" + suffix, password: "pass123456" })).status === 401);
check("未登录访问用量总览返回 401", (await anon.get("/api/admin/overview")).status === 401);
const adminPageStu = await student.get("/admin");
{
  const loc = String(adminPageStu.headers.get("location") || "");
  let locPath = loc;
  try {
    locPath = new URL(loc, BASE).pathname;
  } catch {}
  check(
    "普通用户访问 /admin 被重定向回官网首页",
    adminPageStu.status >= 300 && adminPageStu.status < 400 && locPath === "/",
    `${adminPageStu.status} ${loc}`
  );
}

const ov0 = await admin.get("/api/admin/overview");
check(
  "管理员获取总览：AI 来源为 env、默认注册开关开启、默认额度 50000",
  ov0.status === 200 && ov0.data.ai.source === "env" && ov0.data.ai.model === EXPECT_MODEL && ov0.data.ai.apiKeyMasked === cfg.apiKeyMasked && ov0.data.settings.registrationOpen === true && ov0.data.settings.dailyTokenLimit === 50000 && !JSON.stringify(ov0.data).includes(EXPECT_API_KEY),
  JSON.stringify({ ai: ov0.data?.ai, settings: ov0.data?.settings })
);
check(
  "总览：共 2 位用户，仅首位为管理员",
  ov0.data.totals.users === 2 && ov0.data.users.filter((u) => u.isAdmin).length === 1 && ov0.data.users.find((u) => u.isAdmin)?.username === "lock_" + suffix,
  ov0.data.users.map((u) => [u.username, u.isAdmin])
);

const setLimit = await admin.put("/api/admin/settings", { registrationOpen: true, dailyTokenLimit: 30000 });
check("环境变量模式下管理员仍可调整每日额度", setLimit.status === 200 && setLimit.data.settings.dailyTokenLimit === 30000, JSON.stringify(setLimit.data));
const setBack = await admin.put("/api/admin/settings", { registrationOpen: true, dailyTokenLimit: 50000 });
check("额度恢复为 50000", setBack.status === 200 && setBack.data.settings.dailyTokenLimit === 50000, JSON.stringify(setBack.data));

// 内测模式：关闭公开注册 → 管理员发号 → 新账号可登录 → 重新开放注册
const closeReg = await admin.put("/api/admin/settings", { registrationOpen: false, dailyTokenLimit: 50000 });
check("环境变量模式下管理员可关闭公开注册", closeReg.status === 200 && closeReg.data.settings.registrationOpen === false, JSON.stringify(closeReg.data));
const stranger = makeClient();
const regClosed = await stranger.req("POST", "/api/auth/register", { username: "closed_" + suffix, password: "pass123456", role: "student", displayName: "路人", grade: "高一" });
check("关闭注册后公开注册被拒绝（403 暂未开放注册）", regClosed.status === 403 && String(regClosed.data?.error || "").includes("暂未开放"), `${regClosed.status} ${JSON.stringify(regClosed.data)}`);
const issued = await admin.post("/api/admin/users", { username: "beta_" + suffix, password: "pass123456", role: "student", displayName: "内测学生", grade: "高三" });
check(
  "关闭注册后管理员通过发号接口创建学生账号成功（普通用户，不泄露密码）",
  issued.status === 200 && issued.data.ok === true && issued.data.user?.role === "student" && issued.data.user?.grade === "高三" && issued.data.user?.isAdmin === false && !JSON.stringify(issued.data).includes("pass123456"),
  `${issued.status} ${JSON.stringify(issued.data)}`
);
const beta = makeClient();
const betaLogin = await beta.req("POST", "/api/auth/login", { username: "beta_" + suffix, password: "pass123456" });
check("发号创建的学生账号可直接登录", betaLogin.status === 200 && betaLogin.data?.ok === true && betaLogin.data?.role === "student", `${betaLogin.status} ${JSON.stringify(betaLogin.data)}`);
const issuedMentor = await admin.post("/api/admin/users", { username: "betam_" + suffix, password: "pass654321", role: "mentor", grade: "高三" });
check("发号接口创建家长 / 老师账号（忽略年级且非管理员）", issuedMentor.status === 200 && issuedMentor.data.user?.role === "mentor" && issuedMentor.data.user?.grade === null && issuedMentor.data.user?.isAdmin === false, `${issuedMentor.status} ${JSON.stringify(issuedMentor.data)}`);
const badIssue = await admin.post("/api/admin/users", { username: "x", password: "123" });
check("发号接口校验用户名与密码（400）", badIssue.status === 400, `${badIssue.status} ${JSON.stringify(badIssue.data)}`);
const reopen = await admin.put("/api/admin/settings", { registrationOpen: true, dailyTokenLimit: 50000 });
check("重新开放注册恢复原状", reopen.status === 200 && reopen.data.settings.registrationOpen === true, JSON.stringify(reopen.data));

const today = toStr(new Date());
const target = toStr(new Date(Date.now() + 21 * 86400000));
const prof = await student.put("/api/profile", {
  subjects: ["数学", "物理", "英语"],
  weakSubjects: ["数学"],
  target: "期末提升 20 分",
  targetDate: target,
  dailyMinutes: 120,
  daysPerWeek: 6,
  notes: "",
});
check("普通用户保存学情档案成功", prof.status === 200, `${prof.status} ${JSON.stringify(prof.data)}`);
const gen = await student.post("/api/plans/generate", {});
check(
  "新用户无需任何配置即可用平台环境变量 AI 生成学习计划",
  gen.status === 200 && gen.data?.ok === true && gen.data?.plan?.id > 0,
  `${gen.status} ${JSON.stringify(gen.data && gen.data.error ? gen.data : "ok")}`
);

const ov1 = await admin.get("/api/admin/overview");
const su = ov1.data.users.find((u) => u.username === "stu2_" + suffix);
check("总览：普通用户今日调用与 token 消耗被统计", su && su.todayCalls >= 1 && su.todayTokens > 0 && su.d30Calls >= su.todayCalls, JSON.stringify(su));
const au = ov1.data.users.find((u) => u.username === "lock_" + suffix);
check("总览：管理员本人今日无 AI 调用（0 次）", au && au.todayCalls === 0 && au.todayTokens === 0, JSON.stringify(au));

// ---------- 2. 浏览器检查 ----------
const PORT = Number(process.env.EDGE_DEBUG_PORT || 9224);
const EDGE_CANDIDATES = [
  process.env.EDGE_PATH,
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
].filter(Boolean);
const EDGE = EDGE_CANDIDATES.find((p) => fs.existsSync(p));
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "zj-edge-lock-"));
const edge = spawn(
  EDGE,
  [
    "--headless=new",
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${userDataDir}`,
    "--window-size=1440,1000",
    "--disable-gpu",
    "--hide-scrollbars",
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-extensions",
    "--force-device-scale-factor=1",
    "about:blank",
  ],
  { stdio: "ignore" }
);

let ws = null;
let msgId = 0;
const pending = new Map();
const consoleErrors = [];
const netErrors = [];
let sessionId = null;
function send(method, params = {}, sid = sessionId) {
  return new Promise((resolve, reject) => {
    const id = ++msgId;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params, sessionId: sid || undefined }));
  });
}

try {
  let version = null;
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/json/version`);
      if (r.ok) {
        version = await r.json();
        break;
      }
    } catch {}
    await sleep(250);
  }
  if (!version) throw new Error("Edge 调试端口未就绪");
  ws = new WebSocket(version.webSocketDebuggerUrl);
  await new Promise((res, rej) => {
    ws.addEventListener("open", res, { once: true });
    ws.addEventListener("error", rej, { once: true });
  });
  ws.addEventListener("message", (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const p = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) p.reject(new Error(msg.error.message));
      else p.resolve(msg.result);
      return;
    }
    if (msg.method === "Runtime.exceptionThrown") {
      const d = msg.params.exceptionDetails;
      consoleErrors.push("[exception] " + (d.exception?.description || d.text || "unknown"));
    } else if (msg.method === "Runtime.consoleAPICalled" && msg.params.type === "error") {
      consoleErrors.push("[console.error] " + msg.params.args.map((a) => a.value ?? a.description ?? "").join(" "));
    } else if (msg.method === "Network.responseReceived") {
      const r = msg.params.response;
      if (r.status >= 400) netErrors.push(`${r.status} ${r.url}`);
    } else if (msg.method === "Network.loadingFailed") {
      const p = msg.params;
      if (!p.canceled && !String(p.errorText || "").includes("ERR_ABORTED")) netErrors.push(`FAILED ${p.errorText} ${p.type}`);
    }
  });

  const { targetId } = await send("Target.createTarget", { url: "about:blank" }, null);
  const att = await send("Target.attachToTarget", { targetId, flatten: true }, null);
  sessionId = att.sessionId;
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Network.enable");

  async function evalJS(expression) {
    const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error("eval error: " + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
    return r.result.value;
  }
  async function waitFor(desc, jsExpr, timeout = 15000) {
    const t0 = Date.now();
    while (Date.now() - t0 < timeout) {
      try {
        const v = await evalJS(jsExpr);
        if (v) return v;
      } catch {}
      await sleep(200);
    }
    throw new Error(`等待超时：${desc}`);
  }
  const textIs = (s) => `document.body && document.body.innerText.includes(${JSON.stringify(s)})`;
  async function nav(p) {
    await send("Page.navigate", { url: BASE + p });
    for (let i = 0; i < 80; i++) {
      await sleep(150);
      try {
        if ((await evalJS("document.readyState")) === "complete") {
          await sleep(400);
          return;
        }
      } catch {}
    }
  }
  async function shot(file, { fullPage = false, maxH = 3600 } = {}) {
    let params = { format: "png" };
    if (fullPage) {
      const m = await send("Page.getLayoutMetrics");
      const h = Math.min(maxH, Math.ceil(m.cssContentSize.height));
      params = { format: "png", captureBeyondViewport: true, clip: { x: 0, y: 0, width: 1440, height: h, scale: 1 } };
    }
    const r = await send("Page.captureScreenshot", params);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, Buffer.from(r.data, "base64"));
    console.log("    [截图] " + path.relative(process.cwd(), file));
  }
  async function loginAs(cookieStr) {
    await send("Network.clearBrowserCookies");
    await send("Network.setCookie", { name: "zj_session", value: cookieStr.split("=")[1], url: BASE, httpOnly: true });
  }
  async function setVal(selector, value) {
    const js = `(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return 'not-found';
      const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, ${JSON.stringify(value)});
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return 'ok';
    })()`;
    const r = await evalJS(js);
    if (r !== "ok") throw new Error("设置输入框失败：" + selector);
    await sleep(180);
  }

  // ---------- 2a. 管理员视角：管理后台在环境变量模式下只读锁定 ----------
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
  await loginAs(admin.cookie);
  await nav("/admin");
  await waitFor("管理后台加载（环境变量锁定态）", textIs("已由平台统一配置"), 20000);
  await waitFor("用户与 AI 用量加载完成", `document.querySelectorAll('tbody tr').length >= 2`, 10000);
  await sleep(400);
  const text = await evalJS("document.body.innerText");
  const masked = String(cfg.apiKeyMasked || "");
  check(
    "管理后台显示「已由平台统一配置」提示",
    text.includes(`已由平台统一配置：${EXPECT_MODEL}（密钥 `) && text.includes("），所有用户免费使用，无需个人配置"),
    "未找到提示文案"
  );
  check(
    "管理后台展示只读的接口地址 / 模型 / 掩码密钥且不含明文",
    text.includes("接口地址") && text.includes(EXPECT_BASE) && text.includes("模型") && text.includes(masked) && !text.includes(EXPECT_API_KEY)
  );
  check(
    "管理后台说明环境变量强制指定、后台也不可修改",
    text.includes("当前通过服务器环境变量（AI_BASE_URL、AI_API_KEY、AI_MODEL）强制指定，管理后台也不可修改")
  );
  const forbidden = ["快速填充常用服务商", "测试连接", "保存配置", "输入你的 API Key", "尚未配置 AI 接口"];
  check("环境变量模式下不显示 AI 配置表单与保存 / 测试按钮", forbidden.every((s) => !text.includes(s)), forbidden.filter((s) => text.includes(s)).join("|"));
  check(
    "环境变量模式下不存在 AI 配置输入框（#ad-base/#ad-key/#ad-model）",
    (await evalJS("!!document.querySelector('#ad-base') || !!document.querySelector('#ad-key') || !!document.querySelector('#ad-model')")) === false
  );
  check("管理后台仍展示注册与额度设置（输入框可用）", text.includes("注册与额度") && (await evalJS("document.querySelector('#ad-limit')?.value")) === "50000" && (await evalJS("document.querySelector('#ad-reg-open')?.checked")) === true);
  check("管理后台仍展示用户与 AI 用量并含管理员与普通用户", text.includes("用户与 AI 用量") && text.includes("平台管理员同学") && text.includes("管理员") && text.includes("新同学"));
  const usageRows = await evalJS(`(() => {
    const tr = [...document.querySelectorAll('tbody tr')].find((r) => r.innerText.includes('新同学'));
    if (!tr) return null;
    return [...tr.querySelectorAll('td')].map((td) => td.innerText.trim());
  })()`);
  check(
    "用量表中普通用户一行有今日调用与 token 消耗",
    Array.isArray(usageRows) && Number(String(usageRows[2]).replace(/,/g, "")) >= 1 && Number(String(usageRows[3]).replace(/,/g, "")) > 0,
    JSON.stringify(usageRows)
  );
  const dm = await evalJS("({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth })");
  check("桌面端管理后台无横向溢出", dm.sw - dm.cw <= 1, JSON.stringify(dm));
  await shot("artifacts/ui/31-admin-env-locked.png", { fullPage: true, maxH: 3200 });

  // 内测发号在环境变量锁定模式下同样可用
  check(
    "环境变量锁定模式下仍展示「内测发号」卡片与表单",
    text.includes("内测发号") && text.includes("由管理员在这里手动创建") && (await evalJS("!!document.querySelector('#ad-new-username') && !!document.querySelector('#ad-new-password') && !!document.querySelector('#ad-new-name') && !!document.querySelector('#ad-new-role') && !!document.querySelector('#ad-new-grade')"))
  );
  const lockBeta = "beta_ui_" + suffix;
  await setVal("#ad-new-username", lockBeta);
  await setVal("#ad-new-password", "pass123456");
  await setVal("#ad-new-role", "mentor");
  const gradeHidden = await evalJS("!document.querySelector('#ad-new-grade')");
  await setVal("#ad-new-role", "student");
  await evalJS(`(() => { const b = [...document.querySelectorAll('button')].find((x) => x.innerText.trim() === '创建账号'); if (b) b.click(); return !!b; })()`);
  await waitFor("内测发号成功提示", textIs(`已创建学生账号「${lockBeta}」`), 10000);
  await waitFor("新发账号出现在用户表", `[...document.querySelectorAll('tbody tr')].some((r) => r.innerText.includes('${lockBeta}'))`, 8000);
  const newRow = await evalJS(`(() => {
    const tr = [...document.querySelectorAll('tbody tr')].find((r) => r.innerText.includes('${lockBeta}'));
    return tr ? [...tr.querySelectorAll('td')].map((td) => td.innerText.trim()) : null;
  })()`);
  check(
    "环境变量锁定模式下管理员可在后台「内测发号」创建账号（家长 / 老师隐藏年级，新账号非管理员）",
    gradeHidden && Array.isArray(newRow) && newRow[1] === "学生 · 高一" && !newRow[0].includes("管理员"),
    JSON.stringify(newRow)
  );
  const lockBetaLogin = await makeClient().req("POST", "/api/auth/login", { username: lockBeta, password: "pass123456" });
  check("后台发号创建的账号可直接登录", lockBetaLogin.status === 200 && lockBetaLogin.data?.ok === true && lockBetaLogin.data?.role === "student", `${lockBetaLogin.status} ${JSON.stringify(lockBetaLogin.data)}`);

  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await sleep(900);
  const mb = await evalJS("({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, ok: document.body.innerText.includes('已由平台统一配置') })");
  check("移动端 390px 管理后台无横向溢出且内容完整", mb.ok && mb.sw - mb.cw <= 1, JSON.stringify(mb));
  await shot("artifacts/ui/32-admin-env-locked-mobile.png");
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });

  // ---------- 2b. 普通用户视角：网页端仅展示官网，没有任何 AI 配置或管理后台入口 ----------
  await loginAs(student.cookie);
  await nav("/admin");
  await waitFor(
    "普通用户访问 /admin 被重定向回官网首页",
    `location.pathname === "/" && document.body && document.body.innerText.includes("下载知径 Android 客户端")`,
    20000
  );
  await sleep(400);
  const homeText = await evalJS("document.body.innerText");
  check("普通用户访问 /admin 被重定向回官网首页", (await evalJS("location.pathname")) === "/");
  const banned = ["AI 接口", "API Key", "接口地址", "测试连接", "保存配置", "已由平台统一配置", "大模型", "去设置页配置", "平台 AI 接口"];
  check("官网首页不包含任何 AI 配置 / 平台密钥信息", !banned.some((s) => homeText.includes(s)), banned.filter((s) => homeText.includes(s)).join("|"));
  check(
    "官网首页为普通用户展示下载引导且不出现管理后台入口",
    homeText.includes("下载知径 Android 客户端") && homeText.includes("安装步骤") && !(await evalJS(`!!document.querySelector('a[href="/admin"]')`))
  );
  check(
    "官网首页展示管理员登录入口（指向 /login）",
    await evalJS(`!!document.querySelector('a[href="/login"]')`)
  );
  const dm2 = await evalJS("({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth })");
  check("桌面端官网首页无横向溢出", dm2.sw - dm2.cw <= 1, JSON.stringify(dm2));
  await shot("artifacts/ui/33-landing-user.png", { fullPage: true, maxH: 4200 });

  await nav("/login");
  await waitFor("管理员登录页加载", textIs("管理员登录"), 20000);
  await sleep(300);
  const loginText = await evalJS("document.body.innerText");
  check(
    "普通用户访问 /login 只看到管理员登录页，并提示学生 / 家长 / 老师使用 Android 客户端",
    loginText.includes("管理员登录") && loginText.includes("网页端仅保留产品介绍与管理后台") && loginText.includes("Android 客户端") && (await evalJS("location.pathname")) === "/login"
  );
  await shot("artifacts/ui/34-landing-login.png");

  check("全程无 JS 异常与 console.error", consoleErrors.length === 0, consoleErrors.join(" | "));
  check("全程无 4xx/5xx 网络响应", netErrors.length === 0, netErrors.join(" | "));
} finally {
  try {
    if (ws) ws.close();
  } catch {}
  try {
    edge.kill();
  } catch {}
  await sleep(300);
  try {
    fs.rmSync(userDataDir, { recursive: true, force: true });
  } catch {}
}

console.log(`\n========== 平台统一配置 + 管理后台校验：通过 ${passed} 项，失败 ${failures.length} 项 ==========`);
if (failures.length) process.exit(1);
