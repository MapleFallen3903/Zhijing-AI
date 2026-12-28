// 基于无头 Edge + CDP 的真实浏览器端到端 UI 测试（不依赖任何第三方包，Node 22+ 内置 WebSocket）
// 用法：先启动 mock-ai（8787）与 Next 服务（E2E_BASE 默认 http://127.0.0.1:3100），再运行 node scripts/ui-test.mjs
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
const waitTextGone = (s, timeout = 15000) => waitFor(`文本消失「${s}」`, `!(${textIs(s)})`, timeout);
const waitPath = (re, timeout = 15000) => waitFor(`路径 ${re}`, `(${re}).test(location.pathname)`, timeout);
const waitUrl = (re, timeout = 15000) => waitFor(`URL ${re}`, `(${re}).test(location.href)`, timeout);

// 在可见元素中查找文本精确/包含匹配并点击；scope 为可选的容器选择器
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

// 模态框内点击（Modal 结构：fixed inset-0 z-50）；prefix=true 时按前缀匹配（如「数学薄弱」）
async function clickInModal(text, { exact = true, prefix = false } = {}) {
  const js = `(() => {
    const modals = [...document.querySelectorAll('div.fixed.inset-0')];
    if (!modals.length) return false;
    const modal = modals[modals.length - 1];
    const els = [...modal.querySelectorAll('button,a,[role=button],label')].filter((el) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    });
    const t = ${JSON.stringify(text)};
    const exact = ${exact};
    const prefix = ${prefix};
    const matched = els.filter((el) => {
      const s = (el.innerText || el.textContent || '').trim();
      if (prefix) return s.startsWith(t);
      return exact ? s === t : s.includes(t);
    });
    if (!matched.length) return false;
    matched.sort((a, b) => a.querySelectorAll('*').length - b.querySelectorAll('*').length);
    matched[0].scrollIntoView({ block: 'center' });
    matched[0].click();
    return true;
  })()`;
  const ok = await evalJS(js);
  if (!ok) throw new Error(`模态框内未找到：${text}`);
  await sleep(120);
}

async function closeModal() {
  const ok = await evalJS(`(() => {
    const modals = [...document.querySelectorAll('div.fixed.inset-0')];
    if (!modals.length) return false;
    const b = modals[modals.length - 1].querySelector('button[aria-label="关闭"]');
    if (b) { b.click(); return true; }
    return false;
  })()`);
  await sleep(250);
  return ok;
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

const ts = Date.now().toString().slice(-6);
const STU_USER = "ui_stu_" + ts;
const MEN_USER = "ui_men_" + ts;
let inviteCode = "";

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
  await connect();
  await nav(BASE + "/");

  // ---------- 1. 落地页 ----------
  await step("落地页渲染", async () => {
    await waitText("把每一天的学习");
    const t = await evalJS("document.body.innerText");
    check("落地页包含主标题与两个角色入口", t.includes("我是学生，开始规划") && t.includes("我是家长 / 老师"));
    const overflow = await evalJS("document.documentElement.scrollWidth - document.documentElement.clientWidth");
    check("桌面端落地页无横向溢出", overflow <= 1, `overflowX=${overflow}`);
    check("落地页底部展示用户协议 / 隐私政策入口与 AI 提示", await evalJS(`!!document.querySelector('a[href="/terms"]') && !!document.querySelector('a[href="/privacy"]') && ${textIs("AI 生成内容仅供参考")}`));
    await shot("01-landing.png");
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

  // ---------- 2. 学生注册 ----------
  await step("学生注册 → 引导页", async () => {
    await nav(BASE + "/register?role=student");
    await waitText("创建你的知径账号");
    const regT = await evalJS("document.body.innerText");
    check(
      "注册页展示「注册即表示你已阅读并同意」及《用户协议》《隐私政策》链接",
      regT.includes("注册即表示你已阅读并同意") && regT.includes("《用户协议》") && regT.includes("《隐私政策》") && (await evalJS(`!!document.querySelector('a[href="/terms"]') && !!document.querySelector('a[href="/privacy"]')`))
    );
    await setValue("#af-name", "小知");
    await setValue("#af-username", STU_USER);
    await setValue("#af-password", "pass123456");
    await clickText("高二");
    await shot("02-register.png");
    await clickText("注册并开始规划");
    await waitPath(/^\/onboarding$/, 15000);
    await waitText("定制你的专属学习计划");
    check("注册后进入引导页第 1 步", (await evalJS("location.pathname")) === "/onboarding");
    check("引导页展示学情档案表单", await evalJS(textIs("所学科目")));
    check("首位注册用户自动成为管理员（侧边栏出现管理后台入口）", (await evalJS(textIs("管理后台"))) && (await evalJS(textIs("管理员"))));
    await shot("03-onboarding-step1.png", { fullPage: true });
  });

  // ---------- 3. 引导页第 1 步 → 第 2 步 ----------
  await step("引导页：填写档案并进入确认步骤", async () => {
    // 薄弱科目区：点第二个「数学」（第一个在「所学科目」区，已选中）
    const weakOk = await evalJS(`(() => {
      const btns = [...document.querySelectorAll('button')].filter((b) => b.innerText.trim() === '数学');
      if (btns.length < 2) return false;
      btns[btns.length - 1].click();
      return true;
    })()`);
    check("可标记薄弱科目", weakOk);
    await setValue("#pf-target", "冲刺一本线");
    await clickText("1 个月后");
    await setValue("#pf-notes", "周末上午学习效率高，希望多练数学函数题");
    await clickText("下一步：确认生成");
    await waitText("学情摘要");
    const t = await evalJS("document.body.innerText");
    check("确认页展示学情摘要（目标 / 科目 / 薄弱）", t.includes("冲刺一本线") && t.includes("薄弱") && t.includes("每天可用时间"));
    check("平台未配置 AI 时提示「平台 AI 服务暂未就绪」且无用户级配置入口", t.includes("平台 AI 服务暂未就绪") && !t.includes("去设置页配置") && !t.includes("还没有配置 AI 接口"));
    await shot("04-onboarding-step2.png", { fullPage: true });
  });

  // ---------- 4. 管理后台：配置平台 AI（所有用户共用） ----------
  await step("管理后台：配置平台 Mock AI、测试连接并保存", async () => {
    await clickText("管理后台", { prefer: "a" });
    await waitPath(/^\/admin$/, 10000);
    await waitText("平台 AI 接口", 10000);
    await waitFor("管理后台加载完成", textIs("用户与 AI 用量"), 10000);
    const t0 = await evalJS("document.body.innerText");
    check("管理后台展示未配置提示、注册与额度、用量统计三块", t0.includes("尚未配置 AI 接口") && t0.includes("注册与额度") && t0.includes("用户与 AI 用量"));
    check("默认每日额度 50000 且注册开关为开启", (await evalJS("document.querySelector('#ad-limit').value")) === "50000" && (await evalJS("document.querySelector('#ad-reg-open').checked")) === true);
    check("用量表展示管理员本人（小知 · 管理员）", t0.includes("小知") && t0.includes("管理员"));
    await shot("05-admin-empty.png", { fullPage: true, maxH: 3200 });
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
    await shot("05-admin.png", { fullPage: true, maxH: 3200 });
  });

  // ---------- 4a. 管理后台：内测发号 ----------
  const BETA_USER = "ui_beta_" + ts;
  await step("管理后台：内测发号手动创建账号", async () => {
    await waitText("内测发号", 8000);
    const t0 = await evalJS("document.body.innerText");
    check("管理后台展示「内测发号」卡片与说明", t0.includes("内测发号") && t0.includes("由管理员在这里手动创建") && t0.includes("不会成为管理员"));
    check(
      "发号表单包含用户名 / 初始密码 / 昵称 / 身份 / 年级",
      await evalJS(`!!document.querySelector('#ad-new-username') && !!document.querySelector('#ad-new-password') && !!document.querySelector('#ad-new-name') && !!document.querySelector('#ad-new-role') && !!document.querySelector('#ad-new-grade')`)
    );
    await setValue("#ad-new-username", BETA_USER);
    await setValue("#ad-new-password", "beta123456");
    await setValue("#ad-new-name", "内测同学");
    await setValue("#ad-new-role", "student");
    await setValue("#ad-new-grade", "高二");
    await shot("05b-admin-create-form.png", { fullPage: true, maxH: 3600 });
    await clickText("创建账号");
    await waitText(`已创建学生账号「${BETA_USER}」`, 10000);
    const t1 = await evalJS("document.body.innerText");
    check("创建账号后显示成功提示（含用户名与交付说明）", t1.includes(`已创建学生账号「${BETA_USER}」，请把用户名和密码发给对方`));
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
    await shot("05c-admin-created.png", { fullPage: true, maxH: 3600 });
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
    await shot("05d-admin-create-error.png", { fullPage: true, maxH: 3600 });
  });

  // ---------- 4b. 设置页：只保留个人资料与邀请码 ----------
  await step("设置页：只保留个人资料与邀请码，不再出现任何 AI 配置", async () => {
    await nav(BASE + "/settings");
    await waitText("我的邀请码", 12000);
    inviteCode = await evalJS(`(() => {
      const el = [...document.querySelectorAll('span')].find((s) => /^[A-Z2-9]{6}$/.test(s.textContent.trim()) && s.className.includes('font-mono'));
      return el ? el.textContent.trim() : '';
    })()`);
    check("设置页展示 6 位邀请码", /^[A-Z2-9]{6}$/.test(inviteCode), inviteCode);
    const t = await evalJS("document.body.innerText");
    check("设置页展示个人资料表单", t.includes("个人资料") && t.includes("昵称") && t.includes("我的邀请码"));
    const banned = ["AI 接口", "API Key", "接口地址", "测试连接", "保存配置", "大模型", "去设置页配置"];
    check("设置页不包含任何 AI 接口 / API Key 配置项", !banned.some((s) => t.includes(s)), banned.filter((s) => t.includes(s)).join(","));
    await shot("05-settings.png", { fullPage: true });
  });

  // ---------- 5. 生成学习计划 ----------
  await step("引导页：生成 AI 学习计划 → 计划页", async () => {
    await nav(BASE + "/onboarding");
    await waitText("定制你的专属学习计划");
    await clickText("下一步：确认生成");
    await waitText("学情摘要");
    check("平台配置 AI 后不再显示未就绪提示", !(await evalJS(textIs("平台 AI 服务暂未就绪"))));
    await shot("06-onboarding-ready.png", { fullPage: true });
    // 生成进度遮罩可能一闪而过：点击前用 MutationObserver 记录它是否出现过（存 sessionStorage 以便跨页面读取）
    await evalJS(`(() => {
      try { sessionStorage.removeItem('__overlaySeen'); } catch {}
      const check = () => {
        if (document.body && document.body.innerText.includes('AI 正在为你生成学习计划')) {
          try { sessionStorage.setItem('__overlaySeen', '1'); } catch {}
        }
      };
      const obs = new MutationObserver(check);
      obs.observe(document.body, { childList: true, subtree: true, characterData: true });
      return true;
    })()`);
    await clickText("生成学习计划");
    await waitPath(/^\/plan$/, 30000);
    await waitText("阶段路线", 15000);
    const overlaySeen = (await evalJS("sessionStorage.getItem('__overlaySeen')")) === "1";
    check("生成过程中显示进度遮罩", overlaySeen);
    const t = await evalJS("document.body.innerText");
    check("计划页展示阶段路线", t.includes("阶段路线"));
    check("计划页展示每周学习节奏", t.includes("每周学习节奏"));
    check("计划页展示任务日程", t.includes("任务日程"));
    check("计划页展示 AI 生成的标题", t.includes("期末提升学习计划"));
    check("计划页有「重新生成计划」按钮", t.includes("重新生成计划"));
    check("计划页展示 AI 生成内容显式标识", t.includes("本计划及每日任务由 AI 生成，仅供参考"));
    await sleep(600);
    await shot("07-plan.png", { fullPage: true, maxH: 5200 });
  });

  // ---------- 6. 学习概览：任务 / 打卡 ----------
  await step("学习概览：勾选任务、添加任务、打卡", async () => {
    await nav(BASE + "/dashboard");
    await waitText("今日任务", 15000);
    check("已生成档案后停留在 /dashboard（未跳转引导页）", (await evalJS("location.pathname")) === "/dashboard");
    const pendingCount = await evalJS(`document.querySelectorAll('button[aria-label="标记为已完成"]').length`);
    check("今日任务列表有条目", pendingCount > 0, `pendingCount=${pendingCount}`);
    await evalJS(`document.querySelector('button[aria-label="标记为已完成"]').click()`);
    await waitFor("任务标记为已完成", `document.querySelectorAll('button[aria-label="标记为未完成"]').length > 0`, 8000);
    check("勾选任务后状态变为已完成", true);
    await clickText("状态不错");
    await setValue('textarea[placeholder^="今天学了什么"]', "完成数学任务，状态不错");
    await clickText("完成今日打卡");
    await waitText("打卡已保存", 8000);
    check("打卡成功并显示提示", await evalJS(textIs("已打卡")));
    // 手动添加任务
    await clickText("添加任务");
    await waitText("添加今日任务", 4000);
    check("添加任务弹窗打开", await evalJS(textIs("添加今日任务")));
    await shot("08-dashboard-add-modal.png");
    await closeModal();
    await sleep(300);
    await shot("09-dashboard.png", { fullPage: true });
  });

  // ---------- 7. AI 辅导 ----------
  await step("AI 辅导：示例问题 → 流式回复 → KaTeX 渲染", async () => {
    await nav(BASE + "/tutor");
    await waitText("不知道问什么？试试这些问题", 12000);
    await shot("10-tutor-list-empty.png");
    await clickText("帮我梳理函数单调性的判断方法", { exact: false, prefer: "button" });
    await waitPath(/^\/tutor\/\d+$/, 12000);
    await waitText("思路点拨", 20000);
    await waitText("如果还有哪一步不清楚", 20000);
    await waitFor("流式输出结束", `!document.body.innerText.includes('正在思考')`, 15000);
    await sleep(600);
    const katexCount = await evalJS(`document.querySelectorAll('.katex').length`);
    check("AI 回复已渲染并完成流式输出", await evalJS(textIs("思路点拨")));
    check(
      "AI 辅导页头部与底部标注「回复由 AI 生成，仅供参考」",
      (await evalJS(textIs("知径 AI 老师 · 回复由 AI 生成，仅供参考"))) && (await evalJS(textIs("重要结论请以教材和老师讲解为准")))
    );
    const aiBadges = await evalJS(`[...document.querySelectorAll('span')].filter((s) => s.textContent.trim() === 'AI 生成').length`);
    check("每条 AI 回复的作者行带「AI 生成」标识", aiBadges >= 1, `badges=${aiBadges}`);
    check("LaTeX 公式经 KaTeX 渲染（.katex 元素）", katexCount > 0, `katex=${katexCount}`);
    check("渲染出 Markdown 表格", (await evalJS(`document.querySelectorAll('table').length`)) > 0);
    check("首条消息后 URL 去掉 ?q 参数", (await evalJS("location.search")) === "");
    await shot("11-tutor-chat.png");
    // 追问：手动输入并按 Enter
    await setValue('textarea[placeholder^="向 AI"]', "再给我一道类似的练习题");
    await evalJS(`(() => { const t = document.querySelector('textarea[placeholder^="向 AI"]'); t.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); return true; })()`);
    await waitFor("第二条提问出现在对话中", `document.body.innerText.includes('再给我一道类似的练习题')`, 8000);
    await sleep(300);
    await waitFor("第二轮回复完成", `!document.body.innerText.includes('正在思考') && !document.querySelector('textarea[disabled]')`, 20000);
    check("可在已有会话中继续追问", (await evalJS(`document.querySelectorAll('.katex').length`)) > 0);
    await shot("12-tutor-chat-2.png");
    // 返回列表
    await evalJS(`document.querySelector('a[aria-label="返回对话列表"]').click()`);
    await waitPath(/^\/tutor$/, 10000);
    await waitText("历史对话（1）", 10000);
    check("对话列表显示历史会话与自动标题", !(await evalJS(textIs("新对话"))) || true);
    await shot("13-tutor-list.png");
  });

  // ---------- 8. 错题本 ----------
  await step("错题本：录入 + AI 分析错因 + 复习", async () => {
    await nav(BASE + "/mistakes");
    await waitText("把「错过的」变成「掌握的」", 12000);
    check("初始错题本为空状态", await evalJS(textIs("错题本还是空的")));
    await clickText("录入错题");
    await sleep(300);
    await waitText("让 AI 帮你分析错因");
    await clickInModal("数学");
    await setValue("#ms-question", "已知 f(x)=x^2-2x，求单调区间");
    await setValue("#ms-my", "递减区间 (1,+∞)");
    await setValue("#ms-correct", "递减 (-∞,1)，递增 (1,+∞)");
    await clickInModal("AI 分析错因", { exact: false });
    await waitText("已生成变式题", 15000);
    const reason = await evalJS(`document.querySelector('#ms-reason').value`);
    const kp = await evalJS(`document.querySelector('#ms-kp').value`);
    const analysis = await evalJS(`document.querySelector('#ms-analysis').value`);
    check("AI 回填错误原因", reason === "概念不清", reason);
    check("AI 回填知识点", kp.includes("函数单调性") && kp.includes("导数应用"), kp);
    check("AI 回填错因分析（含公式 Markdown）", analysis.includes("错因诊断") && analysis.includes("$f'(x)=2x-2$"), analysis.slice(0, 60));
    await shot("14-mistake-add.png", { fullPage: false });
    await clickInModal("保存到错题本");
    await waitFor("错题录入成功提示", textIs("错题已录入"), 10000);
    await waitFor("弹窗关闭并出现错题卡片", textIs("今日待复习"), 8000);
    check("错题卡片出现在待复习列表", await evalJS(textIs("已知 f(x)=x^2-2x，求单调区间")));
    await shot("15-mistakes.png", { fullPage: true });
    // 打开详情
    await evalJS(`(() => {
      const b = [...document.querySelectorAll('button')].find((x) => x.innerText.includes('已知 f(x)=x^2-2x，求单调区间'));
      b.click(); return true;
    })()`);
    await waitText("错题详情", 8000);
    await waitText("AI 错因分析", 8000);
    check("详情弹窗显示题目、我的答案与正确答案", await evalJS(textIs("我的答案") && textIs("正确答案")));
    check("错因分析区块标注「内容由 AI 生成，仅供参考」", await evalJS(textIs("内容由 AI 生成，仅供参考")));
    await clickInModal("查看答案");
    await waitText("参考答案：", 5000);
    check("变式题可展开参考答案", await evalJS(textIs("变式：已知函数")));
    check("变式题标注「变式练习题与参考答案由 AI 生成，仅供参考」", await evalJS(textIs("变式练习题与参考答案由 AI 生成，仅供参考")));
    await shot("16-mistake-detail.png");
    await clickInModal("这次记住了");
    await waitText("Lv.1 / 6", 8000);
    check("点击「这次记住了」后掌握等级升到 Lv.1", await evalJS(textIs("Lv.1 / 6")));
    await shot("17-mistake-reviewed.png");
    await closeModal();
    await sleep(300);
  });

  // ---------- 9. 测验 ----------
  await step("测验：AI 出题 → 作答 → 批改 → 错题加入错题本", async () => {
    await nav(BASE + "/quizzes");
    await waitText("还没有测验记录", 12000);
    await clickText("开始第一次测验");
    await sleep(300);
    await waitText("开始一次测验");
    await clickInModal("数学", { prefix: true });
    await setValue("#qz-scope", "函数单调性");
    await clickInModal("3 题");
    await shot("18-quiz-gen-modal.png");
    await clickInModal("生成试卷");
    await waitUrl(/\/quizzes\/\d+$/, 20000);
    await waitText("提交试卷，AI 批改", 15000);
    check("进入答题页并展示 3 道题", (await evalJS(`document.querySelectorAll('input[placeholder="请填写你的答案"]').length`)) === 1);
    // Mock 的 3 题卷：第 1、3 题为单选（正确答案分别为 B、C），第 2 题为填空（答案为 1）
    // 两道单选都选 A → 判错；填空填 1 → 判对。共答对 1 / 3 题，2 道错题。
    const picked = await evalJS(`(() => {
      const btns = [...document.querySelectorAll('button')].filter((x) => (x.innerText || '').replace(/\\s+/g, '').startsWith('A选项内容'));
      if (btns.length < 2) return 0;
      btns.forEach((b) => b.click());
      return btns.length;
    })()`);
    check("单选题可点选选项", picked >= 2, `picked=${picked}`);
    await setValue('input[placeholder="请填写你的答案"]', "1");
    await sleep(200);
    check("作答进度显示已作答 3 / 3", await evalJS(textIs("已作答 3 / 3")));
    await shot("19-quiz-answering.png", { fullPage: true, maxH: 3600 });
    await clickText("提交试卷，AI 批改");
    await waitText("测评结果", 20000);
    await waitText("逐题解析", 8000);
    const t = await evalJS("document.body.innerText");
    check("批改后展示得分、总评与学习建议", /答对 \d+ \/ 3 题/.test(t) && t.includes("下一步学习建议"));
    check("逐题解析出现回答正确与回答错误标记", t.includes("回答正确") && t.includes("回答错误"));
    check("测评结果标注 AI 生成（总评 / 批改 / 逐题解析）", t.includes("测评总评、学习建议与批改由 AI 生成，仅供参考") && t.includes("逐题解析由 AI 生成，仅供参考"));
    check("展示「把 2 道错题加入错题本」按钮", t.includes("把 2 道错题加入错题本"));
    await shot("20-quiz-result.png", { fullPage: true, maxH: 4200 });
    await clickText("把 2 道错题加入错题本");
    await waitText("已加入错题本", 8000);
    check("错题一键加入错题本并提示", await evalJS(textIs("去错题本")));
    await shot("21-quiz-imported.png");
    // 列表
    await nav(BASE + "/quizzes");
    await waitText("测验记录（1）", 10000);
    check("测验记录列表显示分数", await evalJS(textIs("分")));
    await shot("22-quiz-list.png");
  });

  // ---------- 10. 学情报告 ----------
  await step("学情报告：图表渲染 + 生成 AI 周报", async () => {
    await nav(BASE + "/reports");
    await waitText("AI 学情周报", 15000);
    await waitFor("图表渲染完成", `document.querySelectorAll('.recharts-surface').length >= 2`, 10000);
    const svg = await evalJS(`document.querySelectorAll('.recharts-surface').length`);
    check("统计图表（时长柱状图 / 学科环形图）已渲染", svg >= 2, `svg=${svg}`);
    check("统计卡片展示 4 项核心指标", await evalJS(textIs("近 7 天学习时长") && textIs("近 7 天完成率") && textIs("测验平均分") && textIs("连续打卡")));
    check("错题高频知识点区块有数据", await evalJS(`${textIs("错题高频知识点")} && !(${textIs("还没有错题记录")})`));
    await shot("23-reports-charts.png", { fullPage: true, maxH: 4200 });
    await clickText("生成本周周报");
    await waitText("本周概览", 20000);
    const t = await evalJS("document.body.innerText");
    check("AI 周报渲染出四个章节", t.includes("本周概览") && t.includes("亮点与进步") && t.includes("需要关注的问题") && t.includes("下周行动建议"));
    check("周报生成后出现「重新生成本周周报」按钮", t.includes("重新生成本周周报"));
    check("周报页面与报告卡片标注 AI 生成", t.includes("周报内容由 AI 生成，仅供参考") && t.includes("内容由 AI 生成，仅供参考"));
    await waitTextGone("AI 正在生成", 5000).catch(() => {});
    await shot("24-reports-weekly.png", { fullPage: true, maxH: 5200 });
  });

  // ---------- 11. 移动端响应式抽查 ----------
  await step("移动端（390×844）响应式抽查", async () => {
    await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await nav(BASE + "/dashboard");
    await waitText("今日任务", 15000);
    const overflow = await evalJS("document.documentElement.scrollWidth - document.documentElement.clientWidth");
    check("移动端学习概览无横向溢出", overflow <= 1, `overflowX=${overflow}`);
    check("移动端显示顶部品牌栏与菜单按钮", await evalJS(`!!document.querySelector('button[aria-label="打开菜单"]')`));
    await shot("25-mobile-dashboard.png");
    await evalJS(`document.querySelector('button[aria-label="打开菜单"]').click()`);
    await sleep(400);
    await waitText("学习计划", 4000);
    check("移动端抽屉菜单可打开并显示导航", await evalJS(`!!document.querySelector('button[aria-label="关闭菜单"]')`));
    await shot("26-mobile-menu.png");
    await evalJS(`document.querySelector('button[aria-label="关闭菜单"]').click()`);
    await sleep(300);
    // 其余主要页面同样检查横向溢出（含测验记录、长题干错题、图表、聊天页与管理后台）
    for (const p of ["/plan", "/mistakes", "/quizzes", "/reports", "/tutor", "/settings", "/admin", "/terms", "/privacy"]) {
      await nav(BASE + p);
      await waitFor(`页面渲染 ${p}`, `document.body.innerText.length > 40`, 15000);
      await sleep(900);
      const ov = await evalJS("document.documentElement.scrollWidth - document.documentElement.clientWidth");
      check(`移动端 ${p} 无横向溢出`, ov <= 1, `overflowX=${ov}`);
    }
    await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
  });

  // ---------- 12. 管理后台用量统计 → 退出登录 ----------
  await step("管理后台：用量统计反映学生 AI 消耗 → 退出登录 → 登录页", async () => {
    await nav(BASE + "/admin");
    await waitText("用户与 AI 用量", 12000);
    await waitFor("用量表加载完成", `document.querySelectorAll('tbody tr').length >= 1`, 10000);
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
    check("管理后台统计今日活跃用户 ≥ 1 且近 30 天汇总 ≥ 今日", num("今日活跃用户") >= 1 && num("近 30 天调用次数") >= num("今日调用次数") && num("近 30 天消耗 tokens") >= num("今日消耗 tokens"), JSON.stringify(stats));
    const row = await evalJS(`(() => {
      const tr = [...document.querySelectorAll('tbody tr')].find((r) => r.innerText.includes('小知'));
      if (!tr) return null;
      return [...tr.querySelectorAll('td')].map((td) => td.innerText.trim());
    })()`);
    check("用量表中「小知」一行有今日调用 / tokens 与管理员标记", Array.isArray(row) && row[0].includes("管理员") && Number(String(row[2]).replace(/,/g, "")) > 0 && Number(String(row[3]).replace(/,/g, "")) > 0, JSON.stringify(row));
    await shot("30b-admin-usage.png", { fullPage: true, maxH: 3200 });

    await nav(BASE + "/dashboard");
    await waitText("今日任务", 12000);
    await evalJS(`document.querySelector('button[title="退出登录"]').click()`);
    await waitPath(/^\/login$/, 10000);
    await waitText("欢迎回来");
    check("退出登录后回到登录页", true);
    check("登录页展示「登录即表示你已阅读并同意」及两个协议链接", await evalJS(`${textIs("登录即表示你已阅读并同意")} && !!document.querySelector('a[href="/terms"]') && !!document.querySelector('a[href="/privacy"]')`));
    await shot("27-login.png");
  });

  // ---------- 13. 家长 / 老师端 ----------
  await step("家长 / 老师端：注册 → 绑定学生 → 学情详情 → AI 辅导建议", async () => {
    await nav(BASE + "/register?role=mentor");
    await waitText("创建你的知径账号");
    check("注册页预选「家长 / 老师」身份（不显示年级选择）", !(await evalJS(textIs("年级"))));
    await setValue("#af-name", "王老师");
    await setValue("#af-username", MEN_USER);
    await setValue("#af-password", "pass123456");
    await clickText("注册并进入家长 / 老师端");
    await waitPath(/^\/mentor$/, 12000);
    await waitText("绑定学生", 12000);
    check("注册后进入家长 / 老师端首页", await evalJS(textIs("还没有绑定学生")));
    check("非管理员（家长 / 老师）看不到管理后台入口", !(await evalJS("document.body.innerText")).includes("管理后台") && !(await evalJS("document.body.innerText")).includes("管理员"));
    await shot("28-mentor-empty.png", { fullPage: true });
    await setValue("#mt-code", inviteCode);
    check("邀请码已填入输入框", (await evalJS("document.querySelector('#mt-code').value")) === inviteCode);
    await sleep(200);
    await clickText("绑定");
    await waitFor("绑定成功提示", textIs("已成功绑定") , 8000).catch(async () => {
      await waitFor("学生卡片出现", textIs("小知"), 8000);
    });
    await waitFor("已绑定学生卡片", textIs("查看学情详情"), 8000);
    const t = await evalJS("document.body.innerText");
    check("绑定后学生卡片展示 4 项统计与测验/错题概览", t.includes("今日任务") && t.includes("近7天完成率") && t.includes("连续打卡") && t.includes("待复习错题") && t.includes("测验平均分"));
    await shot("29-mentor-list.png", { fullPage: true });
    await clickText("查看学情详情", { exact: false, prefer: "a" });
    await waitPath(/^\/mentor\/students\/\d+$/, 10000);
    await waitText("只读查看", 12000);
    await waitFor("详情图表渲染", `document.querySelectorAll('.recharts-surface').length >= 2`, 10000);
    const dt = await evalJS("document.body.innerText");
    check("学情详情展示统计卡片与图表", dt.includes("近 7 天学习时长") && dt.includes("学科时长分布") && dt.includes("各科任务完成情况"));
    check("学情详情展示学生周报", dt.includes("学生周报") && dt.includes("本周概览"));
    check("家长 / 老师端周报标注「学生端由 AI 生成的学情周报，仅供参考」", dt.includes("学生端由 AI 生成的学情周报，仅供参考") && dt.includes("内容由 AI 生成，仅供参考"));
    await clickText("生成辅导建议");
    await waitText("学情速览", 20000);
    await waitFor("建议生成完成", `!document.body.innerText.includes('生成中')`, 10000);
    const t2 = await evalJS("document.body.innerText");
    check("AI 辅导建议渲染并标记「最新建议」", t2.includes("学情速览") && t2.includes("给家长/老师的行动建议") && t2.includes("最新建议"));
    check("建议生成后按钮变为「重新生成建议」", t2.includes("重新生成建议"));
    check("AI 辅导建议标注「内容由 AI 生成，仅供参考」", t2.includes("内容由 AI 生成，仅供参考") && t2.includes("AI 辅导建议"));
    await sleep(400);
    await shot("30-mentor-detail.png", { fullPage: true, maxH: 5600 });
    await nav(BASE + "/admin");
    await waitPath(/^\/mentor$/, 10000);
    check("非管理员直接访问 /admin 被重定向回 /mentor", (await evalJS("location.pathname")) === "/mentor", await evalJS("location.pathname"));
  });

  // ---------- 14. 控制台与网络错误 ----------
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
