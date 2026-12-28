// 基于无头 Edge + CDP 的真实浏览器端到端 UI 测试（不依赖任何第三方包，Node 22+ 内置 WebSocket）
// 覆盖网页端改造后的界面：官网落地页（产品介绍 + Android 下载引导）、协议 / 隐私页、
// 管理员登录（普通账号被拒绝）、管理后台（平台 AI 配置、内测发号、用量统计）、移动端响应式。
// 用法：先启动 mock-ai（8787）与一个使用全新 DATA_DIR 的 Next 服务（E2E_BASE 默认 http://127.0.0.1:3100），再运行 node scripts/ui-test.mjs
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const BASE = process.env.E2E_BASE || "http://127.0.0.1:3100";
const PORT = Number(process.env.EDGE_DEBUG_PORT || 9223);
const SHOT_DIR = path.join(ROOT, "artifacts", "ui");
const EDGE_CANDIDATES = [
  process.env.EDGE_PATH,
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
].filter(Boolean);
const EDGE = EDGE_CANDIDATES.find((p) => fs.existsSync(p));
if (!EDGE) {
  console.error("未找到 Edge/Chrome 浏览器");
  process.exit(2);
}
fs.mkdirSync(SHOT_DIR, { recursive: true });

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

const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "zj-edge-"));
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

async function connect() {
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
      if (msg.error) p.reject(new Error(msg.error.message + " " + JSON.stringify(msg.error.data || "")));
      else p.resolve(msg.result);
      return;
    }
    if (msg.method === "Runtime.exceptionThrown") {
      const d = msg.params.exceptionDetails;
      consoleErrors.push("[exception] " + (d.exception?.description || d.text || "unknown"));
    } else if (msg.method === "Runtime.consoleAPICalled" && msg.params.type === "error") {
      consoleErrors.push("[console.error] " + msg.params.args.map((a) => a.value ?? a.description ?? "").join(" "));
    } else if (msg.method === "Log.entryAdded" && msg.params.entry.level === "error") {
      const e = msg.params.entry;
      consoleErrors.push(`[log] ${e.text} ${e.url || ""}`);
    } else if (msg.method === "Network.responseReceived") {
      const r = msg.params.response;
      if (r.status >= 400) netErrors.push(`${r.status} ${r.url}`);
    } else if (msg.method === "Network.loadingFailed") {
      const p = msg.params;
      if (!p.canceled && !String(p.errorText || "").includes("ERR_ABORTED")) netErrors.push(`FAILED ${p.errorText} ${p.type}`);
    } else if (msg.method === "Page.javascriptDialogOpening") {
      send("Page.handleJavaScriptDialog", { accept: true }).catch(() => {});
    }
  });

  const { targetId } = await send("Target.createTarget", { url: "about:blank" }, null);
  const att = await send("Target.attachToTarget", { targetId, flatten: true }, null);
  sessionId = att.sessionId;
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Network.enable");
  await send("Log.enable");
  await send("Page.addScriptToEvaluateOnNewDocument", {
    source: `
      window.__nextErrors = [];
      window.addEventListener('error', (e) => window.__nextErrors.push(String(e.message)));
      window.addEventListener('unhandledrejection', (e) => window.__nextErrors.push('unhandledrejection: ' + String(e.reason)));
    `,
  });
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
}

async function evalJS(expression) {
  const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error("eval error: " + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
  return r.result.value;
}

async function nav(url) {
  await send("Page.navigate", { url });
  // 等待文档加载完成
  for (let i = 0; i < 80; i++) {
    await sleep(150);
    try {
      const ready = await evalJS("document.readyState");
      const loc = await evalJS("location.href");
      if (ready === "complete" && loc !== "about:blank") return;
    } catch {}
  }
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
const waitText = (s, timeout = 15000) => waitFor(`文本「${s}」`, textIs(s), timeout);
const waitPath = (re, timeout = 15000) => waitFor(`路径 ${re}`, `(${re}).test(location.pathname)`, timeout);

// 在可见元素中查找文本精确/包含匹配并点击
async function clickText(text, { exact = true, prefer = "button,a,[role=button],label" } = {}) {
  const js = `(() => {
    const pick = ${JSON.stringify(prefer)}.split(',').join(',');
    const els = [...document.querySelectorAll(pick)].filter((el) => {
      const r = el.getBoundingClientRect();
      const st = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && st.visibility !== 'hidden' && st.display !== 'none';
    });
    const t = ${JSON.stringify(text)};
    const exact = ${exact};
    // 优先最深的匹配元素
    const matched = els.filter((el) => {
      const s = (el.innerText || el.textContent || '').trim();
      return exact ? s === t : s.includes(t);
    });
    if (!matched.length) return false;
    matched.sort((a, b) => a.querySelectorAll('*').length - b.querySelectorAll('*').length);
    matched[0].scrollIntoView({ block: 'center' });
    matched[0].click();
    return true;
  })()`;
  const ok = await evalJS(js);
  if (!ok) throw new Error(`未找到可点击元素：${text}`);
  await sleep(120);
}

async function setValue(selector, value) {
  const js = `(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return 'not-found';
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
    setter.call(el, ${JSON.stringify(value)});
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return 'ok';
  })()`;
  const r = await evalJS(js);
  if (r !== "ok") throw new Error(`设置输入框失败：${selector}`);
  await sleep(200);
}

async function shot(name, { fullPage = false, maxH = 4200 } = {}) {
  let params = { format: "png" };
  if (fullPage) {
    const m = await send("Page.getLayoutMetrics");
    const h = Math.min(maxH, Math.ceil(m.cssContentSize.height));
    params = { format: "png", captureBeyondViewport: true, clip: { x: 0, y: 0, width: 1440, height: h, scale: 1 } };
  }
  const { data } = await send("Page.captureScreenshot", params);
  const file = path.join(SHOT_DIR, name);
  fs.writeFileSync(file, Buffer.from(data, "base64"));
  console.log(`    [截图] ${name}`);
}

async function apiCall(method, p, body, token) {
  const headers = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(BASE + p, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const ct = res.headers.get("content-type") || "";
  const data = ct.includes("application/json") ? await res.json() : await res.text();
  return { status: res.status, data };
}

const ts = Date.now().toString().slice(-6);
const ADMIN_USER = "ui_adm_" + ts;
const STUDENT_USER = "ui_stu_" + ts;
const BETA_USER = "ui_beta_" + ts;
let studentToken = "";

async function step(name, fn) {
  console.log(`\n== ${name} ==`);
  try {
    await fn();
  } catch (e) {
    failures.push(`${name}：${e.message}`);
    console.log(`  ✗ 步骤异常：${e.message}`);
    try {
      console.log("    当前 URL：", await evalJS("location.href"));
      console.log("    页面片段：", (await evalJS("document.body.innerText")).slice(0, 400).replace(/\n+/g, " | "));
      await shot(`error-${Date.now()}.png`);
    } catch {}
  }
}

async function main() {
  // 通过接口准备账号：首位注册用户自动成为平台管理员；再注册一位普通学生（用于验证普通账号不能登录网页端 + 模拟 App 产生 AI 用量）
  const adminReg = await apiCall("POST", "/api/auth/register", {
    username: ADMIN_USER,
    password: "pass123456",
    role: "student",
    displayName: "站长",
    grade: "高三",
  });
  check("（准备）首位注册账号自动成为平台管理员", adminReg.status === 200 && adminReg.data.isAdmin === true && adminReg.data.user?.isAdmin === true, JSON.stringify(adminReg.data));
  const stuReg = await apiCall("POST", "/api/auth/register", {
    username: STUDENT_USER,
    password: "pass123456",
    role: "student",
    displayName: "小知",
    grade: "高二",
  });
  studentToken = stuReg.data?.token || "";
  check(
    "（准备）注册普通学生账号（非管理员，返回 Bearer Token）",
    stuReg.status === 200 && stuReg.data.isAdmin === false && /^[a-f0-9]{64}$/.test(studentToken),
    JSON.stringify({ status: stuReg.status, isAdmin: stuReg.data?.isAdmin })
  );

  await connect();
  await nav(BASE + "/");

  // ---------- 1. 官网落地页（产品介绍 + Android 下载引导） ----------
  await step("官网落地页渲染与下载引导", async () => {
    await waitText("把每一天的学习");
    const t = await evalJS("document.body.innerText");
    check("落地页包含主标题与 Android 客户端下载 CTA", t.includes("下载 Android 客户端") && (await evalJS(`document.querySelectorAll('a[href="#download"]').length >= 2`)));
    check("落地页包含下载区块、安装步骤与版本信息", await evalJS(`!!document.querySelector("section#download")`) && t.includes("下载知径 Android 客户端") && t.includes("安装步骤") && t.includes("当前版本：v1.0.0 内测版"));
    check("未配置安装包地址时显示「安装包即将发布」内测提示（无死链）", t.includes("安装包即将发布") && t.includes("Android 版正在内测中") && !(await evalJS(`!!document.querySelector('a[href=""], a[download]')`)));
    check("下载引导说明允许未知来源安装与账号发放方式", t.includes("允许安装未知应用") && t.includes("使用平台管理员发放的用户名和初始密码登录"));
    check("落地页展示四大核心功能与双端协同（学生 / 家长老师均在 Android 客户端使用）", t.includes("四位一体的 AI 学习闭环") && t.includes("学生专注学，家长老师看得懂") && (await evalJS(`[...document.querySelectorAll('a[href="#download"]')].filter((a) => a.innerText.includes('在 Android 客户端使用')).length === 2`)));
    check("落地页不再出现注册入口与已下线的学生端链接", !t.includes("免费注册") && !(await evalJS(`!!document.querySelector('a[href^="/register"]') || !!document.querySelector('a[href="/dashboard"]') || !!document.querySelector('a[href="/settings"]')`)));
    check(
      "未登录时落地页提供「管理员登录」入口且不显示管理后台入口",
      t.includes("管理员登录") && (await evalJS(`!!document.querySelector('a[href="/login"]') && !document.querySelector('a[href="/admin"]')`))
    );
    const overflow = await evalJS("document.documentElement.scrollWidth - document.documentElement.clientWidth");
    check("桌面端落地页无横向溢出", overflow <= 1, `overflowX=${overflow}`);
    check("落地页底部展示用户协议 / 隐私政策入口与 AI 提示", await evalJS(`!!document.querySelector('a[href="/terms"]') && !!document.querySelector('a[href="/privacy"]') && ${textIs("AI 生成内容仅供参考")}`));
    await shot("01-landing.png", { fullPage: true, maxH: 6400 });

    // 公开的法律页面：用户协议 & 隐私政策
    await nav(BASE + "/terms");
    await waitText("用户协议", 12000);
    const terms = await evalJS("document.body.innerText");
    check(
      "用户协议页可公开访问且包含 AI 标识 / 免责声明 / 收费说明 / 未成年人保护",
      terms.includes("AI 生成内容说明与免责声明") && terms.includes("AI 标识") && terms.includes("收费说明") && terms.includes("未成年人保护") && terms.includes("不得删除、篡改、伪造或隐匿")
    );
    check("用户协议页标题与更新日期正确", (await evalJS("document.title")).includes("用户协议 · 知径") && terms.includes("更新日期") && terms.includes("生效日期"));
    await shot("01b-terms.png", { fullPage: true, maxH: 6000 });
    await nav(BASE + "/privacy");
    await waitText("隐私政策", 12000);
    const priv = await evalJS("document.body.innerText");
    check(
      "隐私政策页可公开访问且包含收集范围 / 第三方 AI / 未成年人 / 用户权利",
      priv.includes("我们收集哪些信息") && priv.includes("腾讯混元") && priv.includes("Cookie 与登录会话") && priv.includes("未成年人个人信息保护") && priv.includes("未满 14 周岁") && priv.includes("你的权利")
    );
    check("隐私政策页标题正确", (await evalJS("document.title")).includes("隐私政策 · 知径"));
    await shot("01c-privacy.png", { fullPage: true, maxH: 6000 });
    await nav(BASE + "/");
    await waitText("把每一天的学习");
  });

  // ---------- 2. 管理员登录页 ----------
  await step("管理员登录页：仅对平台管理员开放", async () => {
    await nav(BASE + "/login");
    await waitText("管理员登录");
    const t = await evalJS("document.body.innerText");
    check("登录页标题为「管理员登录」并说明网页端仅保留介绍与管理后台", t.includes("管理员登录") && t.includes("网页端仅保留产品介绍与管理后台"));
    check("登录页引导学生 / 家长 / 老师使用 Android 客户端", t.includes("知径 Android 客户端") && t.includes("网页端不提供学习功能"));
    check("登录页仅包含用户名与密码输入框，无注册表单", (await evalJS(`!!document.querySelector('#af-username') && !!document.querySelector('#af-password')`)) && !(await evalJS(`!!document.querySelector('#af-name') || !!document.querySelector('#af-new-grade')`)) && !t.includes("创建你的知径账号"));
    check("登录页展示「登录即表示你已阅读并同意」及两个协议链接", t.includes("登录即表示你已阅读并同意") && (await evalJS(`!!document.querySelector('a[href="/terms"]') && !!document.querySelector('a[href="/privacy"]')`)));
    const overflow = await evalJS("document.documentElement.scrollWidth - document.documentElement.clientWidth");
    check("桌面端登录页无横向溢出", overflow <= 1, `overflowX=${overflow}`);
    await shot("02-login.png");
  });

  // ---------- 3. 普通账号无法登录网页端 ----------
  await step("普通学生账号登录网页端被拒绝并提示使用 Android 客户端", async () => {
    await waitText("管理员登录");
    await setValue("#af-username", STUDENT_USER);
    await setValue("#af-password", "pass123456");
    await clickText("登录管理后台");
    await waitText("没有管理后台权限", 12000);
    const t = await evalJS("document.body.innerText");
    check("普通账号登录后停留在 /login 并显示无管理后台权限提示", (await evalJS("location.pathname")) === "/login" && t.includes("没有管理后台权限"));
    check("提示文案说明网页端仅对平台管理员开放并引导使用 Android 客户端", t.includes("网页端仅对平台管理员开放") && t.includes("学生 / 家长 / 老师请使用知径 Android 客户端登录"));
    await shot("03-login-denied.png");
    await nav(BASE + "/admin");
    await waitPath(/^\/login$/, 10000);
    check("普通账号的网页端会话已立即注销（再访问 /admin 仍被要求登录）", (await evalJS("location.pathname")) === "/login");
  });

  // ---------- 4. 管理员登录 → 管理后台：配置平台 Mock AI ----------
  await step("管理员登录 → 管理后台：配置平台 Mock AI、测试连接并保存", async () => {
    await waitText("管理员登录");
    await setValue("#af-username", ADMIN_USER);
    await setValue("#af-password", "pass123456");
    await clickText("登录管理后台");
    await waitPath(/^\/admin$/, 15000);
    await waitText("平台 AI 接口", 15000);
    await waitFor("管理后台加载完成", textIs("用户与 AI 用量"), 15000);
    check("管理员登录后进入 /admin 管理后台", (await evalJS("location.pathname")) === "/admin");
    const t0 = await evalJS("document.body.innerText");
    check("管理后台侧边栏为管理员专用外壳（显示站长 / 平台管理员 / 返回官网首页）", t0.includes("站长") && t0.includes("平台管理员") && t0.includes("返回官网首页"));
    check("管理后台侧边栏不再包含已下线的学生端 / 设置页导航", !(await evalJS(`!!document.querySelector('a[href="/dashboard"]') || !!document.querySelector('a[href="/settings"]') || !!document.querySelector('a[href="/tutor"]')`)));
    check("管理后台展示未配置提示、注册与额度、用量统计三块", t0.includes("尚未配置 AI 接口") && t0.includes("注册与额度") && t0.includes("用户与 AI 用量"));
    check("默认每日额度 50000 且注册开关为开启", (await evalJS("document.querySelector('#ad-limit').value")) === "50000" && (await evalJS("document.querySelector('#ad-reg-open').checked")) === true);
    check("注册与额度说明注册在 Android 客户端进行", t0.includes("当前任何人都可以在 Android 客户端注册学生 / 家长 / 老师账号"));
    check("用量表展示管理员本人（站长 · 管理员）与已注册的普通学生（小知）", t0.includes("站长") && t0.includes("管理员") && t0.includes(`@${ADMIN_USER}`) && t0.includes("小知") && t0.includes(`@${STUDENT_USER}`));
    await shot("04-admin-empty.png", { fullPage: true, maxH: 3400 });
    await setValue("#ad-base", "http://127.0.0.1:8787/v1");
    await setValue("#ad-key", "test-key");
    await setValue("#ad-model", "mock");
    await clickText("测试连接");
    await waitText("连接成功", 12000);
    check("管理后台 AI 测试连接成功提示显示在页面", (await evalJS("document.body.innerText")).includes("连接成功（模型：mock）"));
    await clickText("保存配置");
    await waitText("AI 接口配置已保存", 10000);
    const t1 = await evalJS("document.body.innerText");
    check("保存 AI 配置成功提示显示且状态变为已配置", t1.includes("AI 接口配置已保存，所有用户现在都可以使用 AI 功能了。") && t1.includes("已配置 AI 接口：mock") && t1.includes("所有用户可直接使用"));
    await clickText("保存设置");
    await waitText("平台设置已保存", 8000);
    check("平台设置保存成功提示显示", await evalJS(textIs("平台设置已保存")));
    await clickText("刷新");
    await waitFor("刷新后仍为已配置", textIs("已配置 AI 接口：mock"), 8000);
    const t2 = await evalJS("document.body.innerText");
    check("刷新后台后仍显示已配置且密钥不回显明文", t2.includes("已配置 AI 接口：mock（密钥 ") && !t2.includes("test-key"), t2.slice(t2.indexOf("已配置 AI 接口"), t2.indexOf("已配置 AI 接口") + 60));
    await shot("05-admin.png", { fullPage: true, maxH: 3400 });
  });

  // ---------- 5. 管理后台：内测发号 ----------
  await step("管理后台：内测发号手动创建账号（引导在 Android 客户端登录）", async () => {
    await waitText("内测发号", 8000);
    const t0 = await evalJS("document.body.innerText");
    check("管理后台展示「内测发号」卡片与说明", t0.includes("内测发号") && t0.includes("由管理员在这里手动创建") && t0.includes("在知径 Android 客户端登录后即可直接使用"));
    check(
      "发号表单包含用户名 / 初始密码 / 昵称 / 身份 / 年级",
      await evalJS(`!!document.querySelector('#ad-new-username') && !!document.querySelector('#ad-new-password') && !!document.querySelector('#ad-new-name') && !!document.querySelector('#ad-new-role') && !!document.querySelector('#ad-new-grade')`)
    );
    await setValue("#ad-new-username", BETA_USER);
    await setValue("#ad-new-password", "beta123456");
    await setValue("#ad-new-name", "内测同学");
    await setValue("#ad-new-role", "student");
    await setValue("#ad-new-grade", "高二");
    await shot("05b-admin-create-form.png", { fullPage: true, maxH: 3800 });
    await clickText("创建账号");
    await waitText(`已创建学生账号「${BETA_USER}」`, 10000);
    const t1 = await evalJS("document.body.innerText");
    check(
      "创建账号后显示成功提示（含用户名与 Android 客户端登录说明）",
      t1.includes(`已创建学生账号「${BETA_USER}」，请把用户名和密码发给对方`) && t1.includes("在知径 Android 客户端登录即可使用")
    );
    check(
      "创建成功后清空用户名与初始密码输入框",
      (await evalJS(`document.querySelector('#ad-new-username').value`)) === "" && (await evalJS(`document.querySelector('#ad-new-password').value`)) === ""
    );
    await waitFor("新账号出现在用户与 AI 用量表", `[...document.querySelectorAll('tbody tr')].some((r) => r.innerText.includes('${BETA_USER}'))`, 8000);
    const betaRow = await evalJS(`(() => {
      const tr = [...document.querySelectorAll('tbody tr')].find((r) => r.innerText.includes('${BETA_USER}'));
      return tr ? [...tr.querySelectorAll('td')].map((td) => td.innerText.trim()) : null;
    })()`);
    check(
      "用量表出现新创建的学生账号（昵称 / 高二 / 非管理员）",
      Array.isArray(betaRow) && betaRow[0].includes("内测同学") && betaRow[0].includes("@" + BETA_USER) && !betaRow[0].includes("管理员") && betaRow[1] === "学生 · 高二",
      JSON.stringify(betaRow)
    );
    await shot("05c-admin-created.png", { fullPage: true, maxH: 3800 });
    // 身份切为家长 / 老师时隐藏年级选择
    await setValue("#ad-new-role", "mentor");
    await waitFor("切换为家长 / 老师后隐藏年级", `!document.querySelector('#ad-new-grade')`, 4000);
    check("身份为家长 / 老师时不显示年级选择", true);
    await setValue("#ad-new-role", "student");
    await waitFor("切回学生后恢复年级选择", `!!document.querySelector('#ad-new-grade')`, 4000);
    // 校验失败提示（客户端校验，不发起请求，保证全程无 4xx）
    await clickText("创建账号");
    await waitText("请填写用户名和密码", 8000);
    check("未填写用户名或密码时在表单下方显示错误提示", await evalJS(textIs("请填写用户名和密码")));
    await shot("05d-admin-create-error.png", { fullPage: true, maxH: 3800 });
  });

  // ---------- 6. 模拟 Android 客户端调用接口产生 AI 用量 ----------
  await step("模拟 Android 客户端（Bearer Token）：保存学情档案并生成 AI 学习计划", async () => {
    const target = new Date(Date.now() + 21 * 86400000).toISOString().slice(0, 10);
    const prof = await apiCall(
      "PUT",
      "/api/profile",
      { subjects: ["数学", "物理", "英语"], weakSubjects: ["数学"], target: "期末提升 20 分", targetDate: target, dailyMinutes: 120, daysPerWeek: 6, notes: "" },
      studentToken
    );
    check("Bearer Token 保存学情档案成功（无 Cookie）", prof.status === 200, `${prof.status} ${JSON.stringify(prof.data)}`);
    const gen = await apiCall("POST", "/api/plans/generate", {}, studentToken);
    check("Bearer Token 生成 AI 学习计划成功（消耗平台 AI 用量）", gen.status === 200 && gen.data?.ok === true && gen.data?.plan?.id > 0, `${gen.status} ${JSON.stringify(gen.data?.error || "ok")}`);
  });

  // ---------- 7. 管理后台用量统计 ----------
  await step("管理后台：用量统计反映学生 AI 消耗", async () => {
    await nav(BASE + "/admin");
    await waitText("用户与 AI 用量", 12000);
    await waitFor("用量表加载完成", `document.querySelectorAll('tbody tr').length >= 3`, 10000);
    await sleep(500);
    const stats = await evalJS(`(() => {
      const out = {};
      [...document.querySelectorAll('div.rounded-2xl.bg-slate-50')].forEach((d) => {
        const l = d.querySelector('div.text-xs');
        const v = d.querySelector('div.tabular-nums');
        if (l && v) out[l.innerText.trim()] = v.innerText.trim();
      });
      return out;
    })()`);
    const num = (k) => Number(String(stats[k] || "0").replace(/,/g, ""));
    check("管理后台统计今日调用次数与 token 消耗 > 0", num("今日调用次数") > 0 && num("今日消耗 tokens") > 0, JSON.stringify(stats));
    check(
      "管理后台统计今日活跃用户 ≥ 1 且近 30 天汇总 ≥ 今日",
      num("今日活跃用户") >= 1 && num("近 30 天调用次数") >= num("今日调用次数") && num("近 30 天消耗 tokens") >= num("今日消耗 tokens"),
      JSON.stringify(stats)
    );
    const row = await evalJS(`(() => {
      const tr = [...document.querySelectorAll('tbody tr')].find((r) => r.innerText.includes('@${STUDENT_USER}'));
      return tr ? [...tr.querySelectorAll('td')].map((td) => td.innerText.trim()) : null;
    })()`);
    check(
      "用量表中普通学生「小知」一行有今日调用 / tokens 且不带管理员标记",
      Array.isArray(row) && row[0].includes("小知") && !row[0].includes("管理员") && Number(String(row[2]).replace(/,/g, "")) > 0 && Number(String(row[3]).replace(/,/g, "")) > 0,
      JSON.stringify(row)
    );
    const adminRow = await evalJS(`(() => {
      const tr = [...document.querySelectorAll('tbody tr')].find((r) => r.innerText.includes('@${ADMIN_USER}'));
      return tr ? [...tr.querySelectorAll('td')].map((td) => td.innerText.trim()) : null;
    })()`);
    check(
      "用量表中管理员「站长」一行带管理员标记且今日无 AI 调用",
      Array.isArray(adminRow) && adminRow[0].includes("管理员") && Number(String(adminRow[2]).replace(/,/g, "")) === 0,
      JSON.stringify(adminRow)
    );
    await shot("06-admin-usage.png", { fullPage: true, maxH: 3400 });
  });

  // ---------- 8. 退出登录 ----------
  await step("管理后台：退出登录 → 回到管理员登录页", async () => {
    await evalJS(`document.querySelector('button[title="退出登录"]').click()`);
    await waitPath(/^\/login$/, 10000);
    await waitText("管理员登录");
    check("退出登录后回到管理员登录页", (await evalJS("location.pathname")) === "/login");
    await nav(BASE + "/admin");
    await waitPath(/^\/login$/, 10000);
    check("退出后访问 /admin 被重定向回 /login", (await evalJS("location.pathname")) === "/login");
  });

  // ---------- 9. 移动端（390×844）响应式抽查 ----------
  await step("移动端（390×844）响应式抽查", async () => {
    await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await nav(BASE + "/");
    await waitText("把每一天的学习", 15000);
    const landText = await evalJS("document.body.innerText");
    let overflow = await evalJS("document.documentElement.scrollWidth - document.documentElement.clientWidth");
    check("移动端落地页无横向溢出且包含下载引导", overflow <= 1 && landText.includes("下载知径 Android 客户端") && landText.includes("管理员登录"), `overflowX=${overflow}`);
    await shot("07-mobile-landing.png");

    await nav(BASE + "/login");
    await waitText("管理员登录", 15000);
    overflow = await evalJS("document.documentElement.scrollWidth - document.documentElement.clientWidth");
    check("移动端管理员登录页无横向溢出", overflow <= 1, `overflowX=${overflow}`);
    await shot("08-mobile-login.png");

    await setValue("#af-username", ADMIN_USER);
    await setValue("#af-password", "pass123456");
    await clickText("登录管理后台");
    await waitPath(/^\/admin$/, 15000);
    await waitText("用户与 AI 用量", 15000);
    await waitFor("移动端用量表加载完成", `document.querySelectorAll('tbody tr').length >= 1`, 10000);
    overflow = await evalJS("document.documentElement.scrollWidth - document.documentElement.clientWidth");
    check("移动端管理后台无横向溢出且显示顶部品牌栏与菜单按钮", overflow <= 1 && (await evalJS(`!!document.querySelector('button[aria-label="打开菜单"]')`)), `overflowX=${overflow}`);
    await shot("09-mobile-admin.png");
    await evalJS(`document.querySelector('button[aria-label="打开菜单"]').click()`);
    await sleep(400);
    await waitText("返回官网首页", 4000);
    check("移动端抽屉菜单可打开并显示管理后台与返回官网导航", (await evalJS(`!!document.querySelector('button[aria-label="关闭菜单"]')`)) && (await evalJS(textIs("管理后台"))));
    await shot("10-mobile-menu.png");
    await evalJS(`document.querySelector('button[aria-label="关闭菜单"]').click()`);
    await sleep(300);

    for (const p of ["/terms", "/privacy"]) {
      await nav(BASE + p);
      await waitFor(`页面渲染 ${p}`, `document.body.innerText.length > 200`, 15000);
      await sleep(600);
      const ov = await evalJS("document.documentElement.scrollWidth - document.documentElement.clientWidth");
      check(`移动端 ${p} 无横向溢出`, ov <= 1, `overflowX=${ov}`);
    }
    await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
  });

  // ---------- 10. 控制台与网络错误 ----------
  await step("浏览器控制台与网络错误检查", async () => {
    const realConsole = consoleErrors.filter((e) => !e.includes("favicon"));
    const realNet = netErrors.filter((e) => !e.includes("favicon"));
    console.log("    console errors:", realConsole.length, realConsole.slice(0, 8));
    console.log("    network errors:", realNet.length, realNet.slice(0, 8));
    check("全程无未捕获的 JS 异常 / console.error", realConsole.length === 0, realConsole.slice(0, 3).join(" || "));
    check("全程无 4xx/5xx 网络响应或加载失败", realNet.length === 0, realNet.slice(0, 3).join(" || "));
  });

  console.log(`\n========== UI 测试结果：通过 ${passed} 项，失败 ${failures.length} 项 ==========`);
  if (failures.length) console.log("失败项：\n- " + failures.join("\n- "));
}

main()
  .catch((e) => {
    console.error("UI 测试脚本异常：", e);
    failures.push("脚本异常：" + e.message);
  })
  .finally(async () => {
    try {
      ws?.close();
    } catch {}
    try {
      edge.kill();
    } catch {}
    await sleep(500);
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true });
    } catch {}
    process.exit(failures.length ? 1 : 0);
  });
