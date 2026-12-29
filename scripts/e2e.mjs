// 端到端接口联调脚本（配合 scripts/mock-ai.mjs 使用）
// 用法：先启动 mock-ai（8787）和 Next 服务（默认 http://127.0.0.1:3100），再运行 node scripts/e2e.mjs
const BASE = process.env.E2E_BASE || "http://127.0.0.1:3100";
const MOCK = process.env.MOCK_AI_BASE || "http://127.0.0.1:8787/v1";

let passed = 0;
let failed = 0;
const failures = [];

function check(name, cond, extra) {
  if (cond) {
    passed++;
    console.log(`  ✓ ${name}`);
  } else {
    failed++;
    failures.push(name);
    console.log(`  ✗ ${name}${extra !== undefined ? " → " + (typeof extra === "string" ? extra : JSON.stringify(extra)) : ""}`);
  }
}

function section(t) {
  console.log(`\n== ${t} ==`);
}

class Client {
  constructor() {
    this.cookie = "";
  }
  async req(method, path, body, opts = {}) {
    const headers = {};
    if (this.cookie && !opts.noCookie) headers.Cookie = this.cookie;
    if (opts.bearer) headers.Authorization = `Bearer ${opts.bearer}`;
    if (opts.xff) headers["X-Forwarded-For"] = opts.xff;
    let payload;
    if (body !== undefined) {
      headers["Content-Type"] = "application/json";
      payload = JSON.stringify(body);
    }
    const res = await fetch(BASE + path, { method, headers, body: payload, redirect: "manual" });
    const sc = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
    for (const c of sc) {
      const pair = c.split(";")[0];
      if (pair.startsWith("zj_session=")) this.cookie = pair;
    }
    const ct = res.headers.get("content-type") || "";
    let data = null;
    if (ct.includes("application/json")) data = await res.json();
    else data = await res.text();
    return { status: res.status, data, headers: res.headers };
  }
  get(path) {
    return this.req("GET", path);
  }
  post(path, body) {
    return this.req("POST", path, body === undefined ? {} : body);
  }
  put(path, body) {
    return this.req("PUT", path, body);
  }
  patch(path, body) {
    return this.req("PATCH", path, body);
  }
  del(path) {
    return this.req("DELETE", path);
  }
}

function pad2(n) {
  return n < 10 ? "0" + n : "" + n;
}
function toStr(d) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}
function addDays(s, n) {
  const [y, m, d] = s.split("-").map(Number);
  const dt = new Date(y, m - 1, d + n);
  return toStr(dt);
}
function weekStart(s) {
  const [y, m, d] = s.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  const w = dt.getDay();
  return addDays(s, -(w === 0 ? 6 : w - 1));
}
const today = toStr(new Date());
const suffix = Date.now().toString().slice(-6);

async function ensureAccount(c, username, role, extra = {}) {
  let r = await c.req("POST", "/api/auth/register", { username, password: "pass123456", role, displayName: extra.displayName || username, ...extra });
  if (r.status !== 200) {
    r = await c.post("/api/auth/login", { username, password: "pass123456" });
  }
  return r;
}

async function main() {
  const anon = new Client();
  const stu = new Client();
  const otherStu = new Client();
  const men = new Client();
  const men2 = new Client();

  // ---------- 基础页面 ----------
  section("落地页与未登录访问控制");
  {
    const r = await anon.get("/");
    check("GET / 返回 200", r.status === 200, r.status);
    check("落地页包含品牌名「知径」", typeof r.data === "string" && r.data.includes("知径"));
    check(
      "落地页包含 Android 客户端下载区块与安装步骤",
      typeof r.data === "string" && r.data.includes('id="download"') && r.data.includes("下载知径 Android 客户端") && r.data.includes("安装步骤")
    );
    check(
      "落地页不再包含学生 / 家长注册入口，改为引导下载 App",
      typeof r.data === "string" && !r.data.includes('href="/register') && !r.data.includes("免费注册") && r.data.includes("Android 客户端")
    );
    check("落地页保留管理员登录入口", typeof r.data === "string" && r.data.includes('href="/login"') && r.data.includes("管理员登录"));
    check(
      "落地页包含「申请内测资格」入口（链接到 /apply）且不暴露邮箱明文",
      typeof r.data === "string" &&
        r.data.includes('href="/apply"') &&
        r.data.includes("申请内测资格") &&
        !r.data.includes("peterpotter3903@qq.com") &&
        !r.data.includes("peterpotter")
    );
    const applyPage = await anon.get("/apply");
    check(
      "GET /apply 返回 200（内测资格申请页，含表单字段与隐私提示）",
      applyPage.status === 200 &&
        typeof applyPage.data === "string" &&
        ["申请内测资格", "昵称", "身份", "年级", "希望使用的用户名", "联系方式", "提交申请", "信息保护"].every((k) => applyPage.data.includes(k)),
      applyPage.status
    );
    check(
      "申请页不直接暴露管理员邮箱明文（点击后才拼接显示）",
      typeof applyPage.data === "string" && applyPage.data.includes("显示管理员邮箱") && !applyPage.data.includes("peterpotter")
    );
    const l = await anon.get("/login");
    check("GET /login 返回 200（管理员登录页）", l.status === 200 && typeof l.data === "string" && l.data.includes("管理员登录"), l.status);
    check(
      "/login 说明仅平台管理员可登录，并引导普通用户使用 Android 客户端",
      typeof l.data === "string" && l.data.includes("网页端仅保留产品介绍与管理后台") && l.data.includes("Android 客户端")
    );
    check(
      "/login 含《用户协议》《隐私政策》与同意提示，且不再提供注册表单",
      typeof l.data === "string" && l.data.includes("《用户协议》") && l.data.includes("《隐私政策》") && l.data.includes("即表示你已阅读并同意") && !l.data.includes("创建你的知径账号")
    );
    const rg = await anon.get("/register");
    check("GET /register 已下线（404）", rg.status === 404, rg.status);
    for (const p of ["/dashboard", "/plan", "/tutor", "/mistakes", "/quizzes", "/reports", "/settings", "/onboarding", "/mentor"]) {
      const x = await anon.get(p);
      check(`已下线的学生 / 家长端页面 ${p} 返回 404`, x.status === 404, x.status);
    }
    const adm = await anon.get("/admin");
    check("未登录访问 /admin 重定向到 /login", adm.status >= 300 && adm.status < 400 && String(adm.headers.get("location") || "").includes("/login"), `${adm.status} ${adm.headers.get("location")}`);
    const s = await anon.get("/api/stats");
    check("未登录访问 /api/stats 返回 401", s.status === 401, s.status);
    const p = await anon.post("/api/plans/generate", {});
    check("未登录访问 /api/plans/generate 返回 401", p.status === 401, p.status);

    // 公开的协议与隐私政策页面
    const terms = await anon.get("/terms");
    check("GET /terms 返回 200", terms.status === 200, terms.status);
    check(
      "/terms 包含用户协议关键条款（AI 生成内容说明与免责声明、收费说明、未成年人保护、AI 标识）",
      typeof terms.data === "string" &&
        ["用户协议", "AI 生成内容说明与免责声明", "内容由 AI 生成", "AI 标识", "收费说明", "内测与免费阶段", "未成年人保护", "不得删除、篡改、伪造或隐匿"].every((k) => terms.data.includes(k))
    );
    const privacy = await anon.get("/privacy");
    check("GET /privacy 返回 200", privacy.status === 200, privacy.status);
    check(
      "/privacy 包含隐私政策关键条款（收集范围、AI 共享、未成年人保护、Cookie、用户权利）",
      typeof privacy.data === "string" &&
        ["隐私政策", "我们收集哪些信息", "腾讯混元", "Cookie 与登录会话", "未成年人个人信息保护", "未满 14 周岁", "监护人", "你的权利", "内测申请信息"].every((k) => privacy.data.includes(k))
    );
    check("首页底部含《用户协议》《隐私政策》链接", typeof r.data === "string" && r.data.includes('href="/terms"') && r.data.includes('href="/privacy"'));
  }

  // ---------- 注册登录 ----------
  section("学生注册与登录");
  let studentInvite = "";
  let studentId = 0;
  {
    const username = "stu_" + suffix;
    const r = await stu.post("/api/auth/register", { username, password: "pass123456", role: "student", displayName: "小明", grade: "高二" });
    check("学生注册成功", r.status === 200 && r.data.ok === true, r.data);
    check("首个注册账号自动成为平台管理员", r.data.isAdmin === true, r.data);
    check("注册接口返回 Bearer Token 与用户信息", typeof r.data.token === "string" && /^[a-f0-9]{64}$/.test(r.data.token) && r.data.user?.username === username && r.data.user?.isAdmin === true, { token: typeof r.data.token, user: r.data.user });
    check("注册后下发会话 Cookie", stu.cookie.startsWith("zj_session="), stu.cookie);
    const me = await stu.get("/api/auth/me");
    check("GET /api/auth/me 返回当前学生", me.status === 200 && me.data.user.role === "student" && me.data.user.grade === "高二", me.data);
    check("auth/me 包含管理员标记 isAdmin=true", me.data.user.isAdmin === true, me.data.user.isAdmin);
    check("学生有 6 位邀请码", typeof me.data.user.inviteCode === "string" && me.data.user.inviteCode.length === 6, me.data.user.inviteCode);
    studentInvite = me.data.user.inviteCode;
    studentId = me.data.user.id;

    const bad = await anon.post("/api/auth/register", { username: "x", password: "123", role: "student" });
    check("非法注册参数被拒绝（400）", bad.status === 400, bad.status);
    const login = new Client();
    const lr = await login.post("/api/auth/login", { username, password: "pass123456" });
    check("学生可正常登录", lr.status === 200 && lr.data.role === "student", lr.data);
    const wrong = await new Client().post("/api/auth/login", { username, password: "wrongpass" });
    check("错误密码登录被拒绝", wrong.status === 400 || wrong.status === 401, wrong.status);

    // App 端 Bearer Token 登录流程（使用独立会话，不影响网页端 Cookie 会话）
    const appLogin = await new Client().post("/api/auth/login", { username, password: "pass123456" });
    const appToken = appLogin.data.token;
    check(
      "App 登录返回 64 位 Bearer Token 与用户信息",
      appLogin.status === 200 && typeof appToken === "string" && /^[a-f0-9]{64}$/.test(appToken) && appLogin.data.user?.username === username && appLogin.data.user?.role === "student" && appLogin.data.user?.grade === "高二",
      { status: appLogin.status, hasToken: typeof appToken === "string", user: appLogin.data.user }
    );
    const appClient = new Client();
    const appMe = await appClient.req("GET", "/api/auth/me", undefined, { noCookie: true, bearer: appToken });
    check("App 使用 Authorization: Bearer 获取当前用户", appMe.status === 200 && appMe.data.user.username === username, appMe.data);
    const appProfile = await appClient.req("GET", "/api/profile", undefined, { noCookie: true, bearer: appToken });
    check("App 使用 Bearer Token 访问业务接口（/api/profile）", appProfile.status === 200 && appProfile.data.profile === null, appProfile.data);
    const appBad = await appClient.req("GET", "/api/auth/me", undefined, { noCookie: true, bearer: "0".repeat(64) });
    check("无效 Bearer Token 返回 401 请先登录", appBad.status === 401 && appBad.data.error === "请先登录", appBad.data);
    const appMalformed = await appClient.req("GET", "/api/auth/me", undefined, { noCookie: true, bearer: "not-a-token" });
    check("格式错误的 Authorization 返回 401", appMalformed.status === 401 && appMalformed.data.error === "请先登录", appMalformed.data);
    const appLogout = await appClient.req("POST", "/api/auth/logout", {}, { noCookie: true, bearer: appToken });
    check("App 使用 Bearer Token 退出登录成功", appLogout.status === 200 && appLogout.data.ok === true, appLogout.data);
    const appAfter = await appClient.req("GET", "/api/auth/me", undefined, { noCookie: true, bearer: appToken });
    check("App 退出后 Bearer Token 失效（401）", appAfter.status === 401, appAfter.status);
    const webStill = await login.get("/api/auth/me");
    check("App 退出不影响同一账号在网页端的 Cookie 会话", webStill.status === 200 && webStill.data.user.username === username, webStill.status);
  }

  // ---------- AI 配置（管理后台） ----------
  section("AI 接口配置（管理员在后台指向本地 Mock）");
  {
    const anonStatus = await anon.get("/api/ai/status");
    check("未登录访问 /api/ai/status 返回 401", anonStatus.status === 401, anonStatus.status);
    const s0 = await stu.get("/api/ai/status");
    check("初始 /api/ai/status 未就绪，且只返回 configured 布尔值", s0.status === 200 && s0.data.configured === false && Object.keys(s0.data).length === 1, s0.data);
    const g0 = await stu.get("/api/settings/ai");
    check("初始 AI 未配置", g0.status === 200 && g0.data.config.configured === false && g0.data.config.source === "none", g0.data);
    const t = await stu.post("/api/settings/ai/test", { baseUrl: MOCK, apiKey: "test-key", model: "mock" });
    check("管理员测试连接成功（未保存前即可测试）", t.status === 200 && t.data.ok === true && typeof t.data.reply === "string", t.data);
    const p = await stu.put("/api/settings/ai", { baseUrl: MOCK, apiKey: "test-key", model: "mock" });
    check("管理员保存 AI 配置成功", p.status === 200 && p.data.config.configured === true && p.data.config.source === "db", p.data);
    check("API Key 以掩码返回", p.data.config.apiKeyMasked && !String(p.data.config.apiKeyMasked).includes("test-key"), p.data.config.apiKeyMasked);
    const p2 = await stu.put("/api/settings/ai", { baseUrl: MOCK, model: "mock" });
    check("留空 apiKey 保存时保留原密钥", p2.status === 200 && p2.data.config.configured === true, p2.data);
    const bad = await stu.post("/api/settings/ai/test", { baseUrl: "http://127.0.0.1:9/v1", apiKey: "x", model: "mock" });
    check("不可达地址测试连接返回友好错误", bad.status >= 400, `${bad.status} ${JSON.stringify(bad.data)}`);
    const s1 = await stu.get("/api/ai/status");
    check("配置后 /api/ai/status 返回 configured=true 且不泄露地址与密钥", s1.status === 200 && s1.data.configured === true && !JSON.stringify(s1.data).includes("127.0.0.1") && !JSON.stringify(s1.data).includes("test-key"), s1.data);
  }

  // ---------- 学情档案 ----------
  section("学情档案");
  {
    const empty = await stu.get("/api/profile");
    check("初始档案为空", empty.status === 200 && empty.data.profile === null, empty.data);
    const bad = await stu.put("/api/profile", { subjects: [] });
    check("空科目档案被拒绝", bad.status === 400, bad.status);
    const ok = await stu.put("/api/profile", {
      subjects: ["语文", "数学", "英语", "物理"],
      weakSubjects: ["数学"],
      target: "冲刺一本线",
      targetDate: addDays(today, 30),
      dailyMinutes: 180,
      daysPerWeek: 6,
      notes: "周末上午学习效率高",
    });
    check("保存学情档案成功", ok.status === 200 && ok.data.profile.weakSubjects[0] === "数学", ok.data);
    const g = await stu.get("/api/profile");
    check("读取学情档案一致", g.data.profile && g.data.profile.dailyMinutes === 180 && g.data.profile.target === "冲刺一本线", g.data.profile);
  }

  // ---------- 学习计划 ----------
  section("AI 学习计划生成与排程");
  let planId = 0;
  {
    const cur0 = await stu.get("/api/plans/current");
    check("尚未生成计划时 current 返回 plan=null", cur0.status === 200 && cur0.data.plan === null, cur0.data.plan);
    const gen = await stu.post("/api/plans/generate", {});
    check("生成计划成功", gen.status === 200 && gen.data.ok === true && gen.data.plan && gen.data.plan.id > 0, gen.data && gen.data.error ? gen.data : gen.status);
    if (gen.status === 200) {
      planId = gen.data.plan.id;
      check("计划包含 ≥2 个阶段", Array.isArray(gen.data.phases) && gen.data.phases.length >= 2, gen.data.phases?.length);
      check("计划包含每周模板任务（≤7 天 × 每天）", Array.isArray(gen.data.templates) && gen.data.templates.length > 0, gen.data.templates?.length);
      check("已排定今天起两周内的任务", Array.isArray(gen.data.tasks) && gen.data.tasks.length > 0 && gen.data.tasks.some((t) => t.date === today), gen.data.tasks?.length);
      check("任务的科目均在所选科目内", gen.data.tasks.every((t) => ["语文", "数学", "英语", "物理"].includes(t.subject)));
      check("计划周期为 30 天（到目标日期）", gen.data.plan.endDate === addDays(today, 30), `${gen.data.plan.startDate} ~ ${gen.data.plan.endDate}`);
    }
    const cur = await stu.get("/api/plans/current");
    check("plans/current 返回当前计划", cur.status === 200 && cur.data.plan && cur.data.plan.id === planId, cur.status);
    const ext = await stu.post("/api/plans/extend", {});
    check("plans/extend 成功续排", ext.status === 200 && ext.data.ok === true, ext.data);
  }

  // ---------- 任务与打卡 ----------
  section("任务管理、打卡与统计");
  let taskIdForDelete = 0;
  {
    const list = await stu.get(`/api/tasks?from=${today}&to=${today}`);
    check("查询今日任务", list.status === 200 && Array.isArray(list.data.tasks) && list.data.tasks.length > 0, list.data.tasks?.length);
    const first = list.data.tasks[0];
    const done = await stu.patch(`/api/tasks/${first.id}`, { status: "done" });
    check("勾选任务为已完成", done.status === 200 && done.data.task.status === "done", done.data);
    const undone = await stu.patch(`/api/tasks/${first.id}`, { status: "pending" });
    check("可取消已完成状态", undone.status === 200 && undone.data.task.status === "pending");
    const again = await stu.patch(`/api/tasks/${first.id}`, { status: "done" });
    check("重新标记完成", again.status === 200 && again.data.task.status === "done");

    const add = await stu.post("/api/tasks", { date: today, subject: "英语", title: "手动任务：背 30 个单词", description: "用艾宾浩斯表", durationMin: 25, type: "review" });
    check("手动添加今日任务", add.status === 200 && add.data.task && add.data.task.id > 0, add.data);
    taskIdForDelete = add.data.task.id;
    const addBad = await stu.post("/api/tasks", { date: today, subject: "英语", title: "" });
    check("缺少标题的任务被拒绝", addBad.status === 400, addBad.status);

    // 越权：另一个学生不能修改该任务
    const otherReg = await ensureAccount(otherStu, "other_" + suffix, "student", { displayName: "其他同学", grade: "高一" });
    check("后续注册的账号不是管理员", otherReg.status === 200 && otherReg.data.isAdmin === false, otherReg.data);
    const forbidden = await otherStu.patch(`/api/tasks/${first.id}`, { status: "pending" });
    check("其他学生无法修改本学生任务（404）", forbidden.status === 404, forbidden.status);
    const forbiddenDel = await otherStu.del(`/api/tasks/${add.data.task.id}`);
    check("其他学生无法删除本学生任务（404）", forbiddenDel.status === 404, forbiddenDel.status);

    const ci = await stu.post("/api/checkins", { mood: 4, note: "今天状态不错" });
    check("今日打卡成功", ci.status === 200, ci.data);
    const ci2 = await stu.post("/api/checkins", { mood: 5, note: "更新打卡" });
    check("重复打卡覆盖更新", ci2.status === 200, ci2.data);
    const ciBad = await stu.post("/api/checkins", { mood: 9, note: "" });
    check("非法心情值被拒绝", ciBad.status === 400, ciBad.status);

    const st = await stu.get("/api/stats");
    const stats = st.data.stats;
    check("统计：hasProfile=true", st.status === 200 && stats.hasProfile === true);
    check("统计：今日任务完成数 ≥1 且含手动任务", stats.todayDone >= 1 && stats.todayTotal >= 2, `${stats.todayDone}/${stats.todayTotal}`);
    check("统计：连续打卡 ≥1", stats.streak >= 1, stats.streak);
    check("统计：打卡内容为最新一次", stats.checkin && stats.checkin.mood === 5 && stats.checkin.note === "更新打卡", stats.checkin);
    check("统计：近 7 天学习时长 > 0", stats.weekMinutes > 0 && stats.last7.length === 7, stats.weekMinutes);
    check("统计：学科时长分布包含数学", stats.subjectMinutes7.some((x) => x.subject === "数学" && x.minutes > 0), stats.subjectMinutes7);
  }

  // ---------- AI 辅导 ----------
  section("AI 辅导对话（流式）");
  let chatId = 0;
  {
    const c1 = await stu.post("/api/chats", { subject: "数学" });
    check("创建数学对话", c1.status === 200 && c1.data.id > 0, c1.data);
    chatId = c1.data.id;
    const msg = await stu.post(`/api/chats/${chatId}/messages`, { content: "函数单调性怎么判断？请举个例子" });
    check("发送消息返回 200 文本流", msg.status === 200 && typeof msg.data === "string", msg.status);
    check("流式回复内容完整包含 LaTeX 与标题", typeof msg.data === "string" && msg.data.includes("思路点拨") && msg.data.includes("$f'(x)") && !msg.data.startsWith("[错误]"), (msg.data || "").slice(0, 80));
    const detail = await stu.get(`/api/chats/${chatId}`);
    check("会话保存用户与助手两条消息", detail.status === 200 && detail.data.messages.length === 2 && detail.data.messages[0].role === "user" && detail.data.messages[1].role === "assistant", detail.data.messages?.length);
    check("会话自动生成标题", detail.data.session.title && detail.data.session.title !== "新对话", detail.data.session.title);
    const list = await stu.get("/api/chats");
    check("会话列表包含 messageCount 与 lastMessage", list.status === 200 && list.data.sessions.length >= 1 && list.data.sessions[0].messageCount === 2 && !!list.data.sessions[0].lastMessage, list.data.sessions?.[0]);
    const badMsg = await stu.post(`/api/chats/${chatId}/messages`, { content: "" });
    check("空消息被拒绝", badMsg.status === 400, badMsg.status);

    const c2 = await stu.post("/api/chats", {});
    const c2id = c2.data.id;
    const del2 = await stu.del(`/api/chats/${c2id}`);
    check("可删除对话", del2.status === 200, del2.status);
    const otherRead = await otherStu.get(`/api/chats/${chatId}`);
    check("其他学生无法读取本学生会话（404）", otherRead.status === 404, otherRead.status);
  }

  // ---------- 错题本 ----------
  section("错题本：拍照识别、AI 分析、复习曲线、删除");
  let mistakeId = 0;
  {
    const tinyPng =
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
    const ocr = await stu.post("/api/mistakes/ocr", { image: tinyPng });
    check(
      "拍照识别（OCR）返回科目与题目文字（LaTeX 原样保留）",
      ocr.status === 200 &&
        ocr.data.ok === true &&
        ocr.data.subject === "数学" &&
        typeof ocr.data.question === "string" &&
        ocr.data.question.startsWith("7. 已知函数") &&
        ocr.data.question.includes("\\frac{1}{2}") &&
        !ocr.data.question.includes("科目"),
      ocr.data
    );
    const ocrRaw = await stu.post("/api/mistakes/ocr", { image: tinyPng.split(",")[1] });
    check("OCR 支持不带 data URL 前缀的纯 Base64", ocrRaw.status === 200 && ocrRaw.data.ok === true, ocrRaw.data);
    const ocrNoImg = await stu.post("/api/mistakes/ocr", {});
    check("OCR 缺图片返回 400", ocrNoImg.status === 400 && ocrNoImg.data.error === "请上传题目图片", ocrNoImg.data);
    const ocrGif = await stu.post("/api/mistakes/ocr", { image: "data:image/gif;base64," + tinyPng.split(",")[1] });
    check("OCR 不支持的图片格式返回 400", ocrGif.status === 400 && ocrGif.data.error === "仅支持 JPG、PNG、WebP 格式的图片", ocrGif.data);
    const ocrBad = await stu.post("/api/mistakes/ocr", { image: "not base64 !!!" });
    check("OCR 非法 Base64 返回 400", ocrBad.status === 400 && ocrBad.data.error === "图片数据格式不正确", ocrBad.data);
    const ocrBig = await stu.post("/api/mistakes/ocr", { image: "A".repeat(6 * 1024 * 1024 + 4) });
    check("OCR 图片过大返回 400", ocrBig.status === 400 && ocrBig.data.error === "图片过大，请压缩后再试", ocrBig.data);
    const ocrAnon = await anon.post("/api/mistakes/ocr", { image: tinyPng });
    check("OCR 未登录返回 401", ocrAnon.status === 401, ocrAnon.status);
    const an = await stu.post("/api/mistakes/analyze", { subject: "数学", question: "已知 f(x)=x^2-2x，求单调区间", myAnswer: "递减区间 (1,+∞)", correctAnswer: "递减 (-∞,1)，递增 (1,+∞)" });
    check("AI 分析错题返回结构化结果", an.status === 200 && an.data.result && an.data.result.errorReason && an.data.result.analysis && an.data.result.knowledgePoints.length > 0 && an.data.result.variant && an.data.result.variant.stem, an.data);
    const result = an.data.result;
    const create = await stu.post("/api/mistakes", {
      subject: "数学",
      question: "已知 f(x)=x^2-2x，求单调区间",
      myAnswer: "递减区间 (1,+∞)",
      correctAnswer: "递减 (-∞,1)，递增 (1,+∞)",
      analysis: result.analysis,
      errorReason: result.errorReason,
      knowledgePoints: result.knowledgePoints,
      variant: result.variant,
    });
    check("保存错题成功", create.status === 200 && create.data.mistake && create.data.mistake.id > 0, create.data);
    const m = create.data.mistake;
    mistakeId = m.id;
    check("新错题 nextReviewAt 为今天且 level=0", m.nextReviewAt === today && m.level === 0 && m.mastered === false, { next: m.nextReviewAt, level: m.level });
    const list = await stu.get("/api/mistakes");
    check("错题列表包含 today 与错题", list.status === 200 && list.data.today === today && list.data.mistakes.some((x) => x.id === mistakeId));
    const r1 = await stu.patch(`/api/mistakes/${mistakeId}`, { action: "review_ok" });
    check("review_ok：等级 +1，下次复习为明天", r1.status === 200 && r1.data.mistake.level === 1 && r1.data.mistake.nextReviewAt === addDays(today, 1) && r1.data.mistake.reviewCount === 1, r1.data);
    const r2 = await stu.patch(`/api/mistakes/${mistakeId}`, { action: "review_ok" });
    check("review_ok 第二次：等级 2，间隔 2 天", r2.status === 200 && r2.data.mistake.level === 2 && r2.data.mistake.nextReviewAt === addDays(today, 2), r2.data.mistake && { level: r2.data.mistake.level, next: r2.data.mistake.nextReviewAt });
    const r3 = await stu.patch(`/api/mistakes/${mistakeId}`, { action: "review_fail" });
    check("review_fail：重置为等级 0，明天再复习", r3.status === 200 && r3.data.mistake.level === 0 && r3.data.mistake.nextReviewAt === addDays(today, 1), r3.data.mistake && { level: r3.data.mistake.level, next: r3.data.mistake.nextReviewAt });
    const r4 = await stu.patch(`/api/mistakes/${mistakeId}`, { action: "master" });
    check("master：标记已掌握", r4.status === 200 && r4.data.mistake.mastered === true);
    const r5 = await stu.patch(`/api/mistakes/${mistakeId}`, { action: "unmaster" });
    check("unmaster：取消已掌握", r5.status === 200 && r5.data.mistake.mastered === false);
    const r6 = await stu.patch(`/api/mistakes/${mistakeId}`, { action: "review_ok" });
    check("再次 review_ok：从 0 升到等级 1，明天复习", r6.status === 200 && r6.data.mistake.level === 1 && r6.data.mistake.nextReviewAt === addDays(today, 1), r6.data.mistake && { level: r6.data.mistake.level, next: r6.data.mistake.nextReviewAt });
    const badAct = await stu.patch(`/api/mistakes/${mistakeId}`, { action: "unknown" });
    check("未知操作被拒绝", badAct.status === 400, badAct.status);

    const extra = await stu.post("/api/mistakes", { subject: "物理", question: "斜面受力分析临时错题", errorReason: "思路错误", knowledgePoints: ["受力分析"] });
    check("手动录入错题（无 AI 分析）成功", extra.status === 200 && extra.data.mistake.id > 0, extra.data);
    const del = await stu.del(`/api/mistakes/${extra.data.mistake.id}`);
    check("删除错题成功", del.status === 200, del.status);
    const forbidden = await otherStu.del(`/api/mistakes/${mistakeId}`);
    check("其他学生无法删除本学生错题（404）", forbidden.status === 404, forbidden.status);
  }

  // ---------- 测验测评 ----------
  section("测验：AI 出题、作答、批改、加入错题本");
  let quizId = 0;
  {
    const gen = await stu.post("/api/quizzes/generate", { subject: "数学", scope: "函数单调性", count: 5, difficulty: "混合" });
    check("生成测验成功", gen.status === 200 && gen.data.ok === true && gen.data.id > 0, gen.data);
    quizId = gen.data.id;
    const g = await stu.get(`/api/quizzes/${quizId}`);
    const quiz = g.data.quiz;
    check("测验为作答中且共 5 题", g.status === 200 && quiz.status === "open" && quiz.questions.length === 5, quiz.questions?.length);
    check("未提交的试卷隐藏答案与解析", quiz.questions.every((q) => q.answer === "" && q.explanation === ""), quiz.questions.map((q) => q.answer));
    check("题目包含单选、填空、简答", new Set(quiz.questions.map((q) => q.type)).size === 3, quiz.questions.map((q) => q.type));
    check("单选题选项无 A./B. 前缀", quiz.questions.filter((q) => q.type === "single_choice").every((q) => q.options.length === 4 && !/^[A-D][.、]/.test(q.options[0])));
    const badGen = await stu.post("/api/quizzes/generate", { subject: "不存在的科目" });
    check("非法科目被拒绝", badGen.status === 400, badGen.status);

    // mock 规则：单选偶数题答案循环 B,A,C,D；填空 1；简答任意非空 → AI 批改按 index 奇偶
    const answers = { "0": "A", "1": "1", "2": "C", "3": "定义法：任取 x1<x2，作差变形判断符号即可判断单调性。", "4": "B" };
    const sub = await stu.post(`/api/quizzes/${quizId}/submit`, { answers });
    check("提交试卷并批改成功", sub.status === 200 && sub.data.result && typeof sub.data.result.score === "number", sub.data);
    const res = sub.data.result;
    check("批改结果共 5 题且得分 0-100", res.total === 5 && res.score >= 0 && res.score <= 100, { score: res.score, total: res.total });
    check("包含总评、薄弱点与建议", !!res.overall && Array.isArray(res.weakPoints) && res.weakPoints.length > 0 && Array.isArray(res.suggestions) && res.suggestions.length > 0, res.weakPoints);
    check("每题都有判分结果", Object.keys(res.grades).length === 5, Object.keys(res.grades));
    check("第 0 题判错（A≠B）", res.grades["0"].correct === false, res.grades["0"]);
    check("第 1 题填空判对（1=1）", res.grades["1"].correct === true, res.grades["1"]);
    check("第 3 题主观题由 AI 批改", res.grades["3"] && res.grades["3"].correct === true && !!res.grades["3"].comment, res.grades["3"]);

    const g2 = await stu.get(`/api/quizzes/${quizId}`);
    const q2 = g2.data.quiz;
    check("提交后状态为 submitted 且展示答案与解析", q2.status === "submitted" && q2.questions.every((q) => q.answer && q.explanation), q2.status);
    check("提交后保存学生作答", q2.answers && q2.answers["1"] === "1", q2.answers);
    const reSub = await stu.post(`/api/quizzes/${quizId}/submit`, { answers });
    check("已提交试卷不可重复提交（400）", reSub.status === 400, reSub.status);

    const wrongIdx = [0, 1, 2, 3, 4].filter((i) => res.grades[String(i)].correct !== true);
    const tm = await stu.post(`/api/quizzes/${quizId}/to-mistakes`, { indexes: wrongIdx });
    check("错题加入错题本成功", tm.status === 200 && tm.data.added === wrongIdx.length && tm.data.skipped === 0, tm.data);
    const tm2 = await stu.post(`/api/quizzes/${quizId}/to-mistakes`, { indexes: wrongIdx });
    check("重复加入时去重跳过", tm2.status === 200 && tm2.data.added === 0 && tm2.data.skipped === wrongIdx.length, tm2.data);
    const mlist = await stu.get("/api/mistakes");
    check("错题本数量增加", mlist.data.mistakes.length >= 1 + wrongIdx.length, mlist.data.mistakes.length);

    const ql = await stu.get("/api/quizzes");
    check("测验列表返回题量与分数", ql.status === 200 && ql.data.quizzes.some((q) => q.id === quizId && q.status === "submitted" && q.questionCount === 5 && q.score === res.score), ql.data.quizzes?.find((q) => q.id === quizId));
    const otherDel = await otherStu.del(`/api/quizzes/${quizId}`);
    check("其他学生无法删除本学生测验（404）", otherDel.status === 404, otherDel.status);
  }

  // ---------- 统计与周报 ----------
  section("学情统计与 AI 周报");
  {
    const st = await stu.get("/api/stats");
    const s = st.data.stats;
    check("统计：测验次数 ≥1 且有平均分", s.quizCount >= 1 && s.quizAvg !== null, { quizCount: s.quizCount, quizAvg: s.quizAvg });
    check("统计：错题总数 / 高频知识点", s.mistakesTotal >= 2 && s.topKnowledge.length > 0, { total: s.mistakesTotal, top: s.topKnowledge });
    check("统计：最近测验成绩序列", s.recentQuizzes.length >= 1 && s.recentScores.length >= 1, s.recentScores);
    check("统计：30 天学科任务统计含数学", s.subjectStats30.some((x) => x.subject === "数学" && x.total > 0), s.subjectStats30);

    const rl0 = await stu.get("/api/reports");
    check("初始周报为空", rl0.status === 200 && rl0.data.reports.length === 0, rl0.data.reports?.length);
    const ws = weekStart(today);
    const rg = await stu.post("/api/reports/generate", { weekStart: ws });
    check("生成本周周报成功", rg.status === 200 && rg.data.report && rg.data.report.weekStart === ws && rg.data.report.content.includes("本周概览"), rg.data && rg.data.error ? rg.data : rg.data.report?.weekStart);
    const rg2 = await stu.post("/api/reports/generate", {});
    check("默认生成本周周报并覆盖更新（不新增）", rg2.status === 200 && rg2.data.report.weekStart === ws, rg2.data.report?.weekStart);
    const rl = await stu.get("/api/reports");
    check("周报列表只有 1 条（按周去重）", rl.data.reports.length === 1, rl.data.reports?.length);
    const rgOld = await stu.post("/api/reports/generate", { weekStart: addDays(ws, -7) });
    check("可生成上一周周报", rgOld.status === 200 && rgOld.data.report.weekStart === addDays(ws, -7), rgOld.data.report?.weekStart);
    const rgFuture = await stu.post("/api/reports/generate", { weekStart: addDays(ws, 7) });
    check("未来周报被拒绝", rgFuture.status === 400, rgFuture.status);
  }

  // ---------- 家长 / 老师端 ----------
  section("家长 / 老师端：绑定、只读学情、AI 辅导建议、权限隔离");
  {
    const r = await men.post("/api/auth/register", { username: "men_" + suffix, password: "pass123456", role: "mentor", displayName: "王老师" });
    check("家长/老师注册成功", r.status === 200 && r.data.role === "mentor", r.data);
    check("家长/老师账号不是管理员", r.data.isAdmin === false, r.data);
    const sMenu = await men.get("/api/mentor/students");
    check("初始无绑定学生", sMenu.status === 200 && sMenu.data.students.length === 0, sMenu.data.students?.length);

    const badLink = await men.post("/api/mentor/link", { inviteCode: "ZZZZZZ" });
    check("错误邀请码绑定失败", badLink.status >= 400, badLink.status);
    const selfLink = await stu.post("/api/mentor/link", { inviteCode: studentInvite });
    check("学生端不能调用绑定接口（403）", selfLink.status === 403, selfLink.status);

    const link = await men.post("/api/mentor/link", { inviteCode: studentInvite.toLowerCase() });
    check("使用邀请码绑定学生成功（大小写不敏感）", link.status === 200 && link.data.student && link.data.student.id === studentId, link.data);
    const linkAgain = await men.post("/api/mentor/link", { inviteCode: studentInvite });
    check("重复绑定同一学生给出明确提示（400/409）", (linkAgain.status === 400 || linkAgain.status === 409) && !!linkAgain.data.error, `${linkAgain.status} ${JSON.stringify(linkAgain.data)}`);
    const sList = await men.get("/api/mentor/students");
    check("学生列表包含刚绑定的学生及学情统计", sList.status === 200 && sList.data.students.length === 1 && sList.data.students[0].id === studentId && sList.data.students[0].stats.weekMinutes > 0, sList.data.students?.length);
    if (sList.data.students.length > 1) {
      check("重复绑定不会产生重复记录", sList.data.students.length === 1, sList.data.students.length);
    }

    const det = await men.get(`/api/mentor/students/${studentId}`);
    check("学情详情包含学生信息与统计", det.status === 200 && det.data.student.id === studentId && det.data.stats.hasProfile === true, det.status);
    check("学情详情包含周报与测验记录", det.data.reports.length >= 1 && det.data.quizHistory.length >= 1, { reports: det.data.reports?.length, quizzes: det.data.quizHistory?.length });

    const adv = await men.post(`/api/mentor/students/${studentId}/advice`, {});
    check("AI 生成辅导建议成功", adv.status === 200 && adv.data.note && adv.data.note.content.includes("学情速览"), adv.data && adv.data.error ? adv.data : adv.data.note?.createdAt);
    const adv2 = await men.post(`/api/mentor/students/${studentId}/advice`, {});
    check("可再次生成并累积历史建议", adv2.status === 200 && adv2.data.note.id !== adv.data.note.id, adv2.data.note?.id);
    const det2 = await men.get(`/api/mentor/students/${studentId}`);
    check("详情返回建议历史", det2.data.adviceNotes.length >= 2, det2.data.adviceNotes?.length);

    // 隔离：另一个家长未绑定不能查看
    const r2 = await men2.post("/api/auth/register", { username: "men2_" + suffix, password: "pass123456", role: "mentor", displayName: "李家长" });
    check("第二位家长注册成功", r2.status === 200, r2.status);
    const peek = await men2.get(`/api/mentor/students/${studentId}`);
    check("未绑定的家长无法查看学生详情（403/404）", peek.status === 403 || peek.status === 404, peek.status);
    const peekAdvice = await men2.post(`/api/mentor/students/${studentId}/advice`, {});
    check("未绑定的家长无法生成辅导建议（403/404）", peekAdvice.status === 403 || peekAdvice.status === 404, peekAdvice.status);
    const stuPeek = await stu.get(`/api/mentor/students/${studentId}`);
    check("学生端无法访问家长/老师接口（403）", stuPeek.status === 403, stuPeek.status);

    // 学生不能读取或修改 mentor 专属数据：学生资料接口不回传敏感字段
    const me = await stu.get("/api/auth/me");
    check("auth/me 不返回密码哈希", !JSON.stringify(me.data).includes("password") && !JSON.stringify(me.data).includes("hash"), Object.keys(me.data.user));
  }

  // ---------- 管理后台权限隔离 ----------
  section("管理后台权限隔离（仅管理员可访问）");
  {
    const otherMe = await otherStu.get("/api/auth/me");
    check("普通学生 auth/me 的 isAdmin=false", otherMe.status === 200 && otherMe.data.user.isAdmin === false, otherMe.data.user?.isAdmin);
    const menMe = await men.get("/api/auth/me");
    check("家长/老师 auth/me 的 isAdmin=false", menMe.status === 200 && menMe.data.user.isAdmin === false, menMe.data.user?.isAdmin);

    const o1 = await otherStu.get("/api/settings/ai");
    check("普通学生读取 AI 配置被拒绝（403）", o1.status === 403, o1.status);
    const o2 = await otherStu.put("/api/settings/ai", { baseUrl: "http://127.0.0.1:9/v1", apiKey: "evil-key", model: "evil" });
    check("普通学生修改 AI 配置被拒绝（403）", o2.status === 403, o2.status);
    const o3 = await otherStu.post("/api/settings/ai/test", { baseUrl: MOCK, apiKey: "x", model: "mock" });
    check("普通学生测试 AI 配置被拒绝（403）", o3.status === 403, o3.status);
    const o4 = await otherStu.get("/api/admin/overview");
    check("普通学生访问用量总览被拒绝（403）", o4.status === 403, o4.status);
    const o5 = await otherStu.put("/api/admin/settings", { registrationOpen: true, dailyTokenLimit: 0 });
    check("普通学生修改平台设置被拒绝（403）", o5.status === 403, o5.status);
    const o5b = await otherStu.post("/api/admin/users", { username: "evil_" + suffix, password: "pass123456", role: "student" });
    check("普通学生调用内测发号接口被拒绝（403）", o5b.status === 403, o5b.status);
    const m1 = await men.get("/api/admin/overview");
    check("家长/老师访问用量总览被拒绝（403）", m1.status === 403, m1.status);
    const m2 = await men.put("/api/admin/settings", { dailyTokenLimit: 0 });
    check("家长/老师修改平台设置被拒绝（403）", m2.status === 403, m2.status);
    const m2b = await men.post("/api/admin/users", { username: "evil2_" + suffix, password: "pass123456", role: "student" });
    check("家长/老师调用内测发号接口被拒绝（403）", m2b.status === 403, m2b.status);
    const a0 = await anon.get("/api/admin/overview");
    check("未登录访问用量总览返回 401", a0.status === 401, a0.status);
    const a1 = await anon.put("/api/admin/settings", { dailyTokenLimit: 0 });
    check("未登录修改平台设置返回 401", a1.status === 401, a1.status);
    const a1b = await anon.post("/api/admin/users", { username: "evil3_" + suffix, password: "pass123456", role: "student" });
    check("未登录调用内测发号接口返回 401", a1b.status === 401, a1b.status);
    const stAfter = await stu.get("/api/settings/ai");
    check("普通用户的越权请求未改变 AI 配置", stAfter.data.config.baseUrl === MOCK && stAfter.data.config.model === "mock", stAfter.data.config);

    const pageStu = await stu.get("/admin");
    check("管理员访问 /admin 返回 200", pageStu.status === 200 && typeof pageStu.data === "string" && pageStu.data.includes("管理后台"), pageStu.status);
    const pageOther = await otherStu.get("/admin");
    check("普通学生访问 /admin 被重定向回官网首页", pageOther.status >= 300 && pageOther.status < 400 && String(pageOther.headers.get("location") || "") === "/", `${pageOther.status} ${pageOther.headers.get("location")}`);
    const pageMen = await men.get("/admin");
    check("家长/老师访问 /admin 被重定向回官网首页", pageMen.status >= 300 && pageMen.status < 400 && String(pageMen.headers.get("location") || "") === "/", `${pageMen.status} ${pageMen.headers.get("location")}`);
    const pageAnon = await anon.get("/admin");
    check("未登录访问 /admin 被重定向到 /login", pageAnon.status >= 300 && pageAnon.status < 400 && String(pageAnon.headers.get("location") || "").includes("/login"), `${pageAnon.status} ${pageAnon.headers.get("location")}`);
  }

  // ---------- 管理后台：用量统计、每日 Token 额度、注册开关 ----------
  section("管理后台：用量统计、每日 Token 额度、注册开关");
  let otherId = 0;
  {
    const ov = await stu.get("/api/admin/overview");
    const d = ov.data;
    check("管理员获取总览成功", ov.status === 200 && d && d.settings && Array.isArray(d.users), ov.status);
    check("总览：默认注册开关为开启、默认每日额度 50000", d.settings.registrationOpen === true && d.settings.dailyTokenLimit === 50000, d.settings);
    check("总览：AI 配置状态为 db 且不回传明文密钥", d.ai.configured === true && d.ai.source === "db" && !JSON.stringify(d).includes("test-key"), d.ai);
    check("总览：用户数为 4（两位学生 + 两位家长/老师）", d.totals.users === 4 && d.users.length === 4, d.totals);
    check("总览：只有首位注册账号 isAdmin=true", d.users.filter((u) => u.isAdmin).length === 1 && d.users.find((u) => u.isAdmin)?.id === studentId, d.users.map((u) => [u.username, u.isAdmin]));
    const su = d.users.find((u) => u.id === studentId);
    check("总览：管理员本人今日有调用与 token 消耗", su && su.todayCalls > 0 && su.todayTokens > 0, su);
    check("总览：近 30 天用量覆盖今日用量", su && su.d30Calls >= su.todayCalls && su.d30Tokens >= su.todayTokens, su && { d30Calls: su.d30Calls, todayCalls: su.todayCalls });
    const mu = d.users.find((u) => u.username === "men_" + suffix);
    check("总览：家长/老师的 2 次建议调用被统计", mu && mu.isAdmin === false && mu.todayCalls >= 2 && mu.d30Calls >= 2 && mu.todayTokens > 0, mu);
    check("总览：今日活跃用户数与汇总一致", d.totals.activeToday === d.users.filter((u) => u.todayCalls > 0).length && d.totals.todayCalls === d.users.reduce((a, u) => a + u.todayCalls, 0) && d.totals.todayTokens === d.users.reduce((a, u) => a + u.todayTokens, 0), d.totals);

    const bad1 = await stu.put("/api/admin/settings", { dailyTokenLimit: -1 });
    check("非法额度（负数）被拒绝", bad1.status === 400 && String(bad1.data.error).includes("每日 Token 额度"), bad1.data);
    const bad2 = await stu.put("/api/admin/settings", { dailyTokenLimit: 1.5 });
    check("非法额度（小数）被拒绝", bad2.status === 400, bad2.status);
    const bad3 = await stu.put("/api/admin/settings", { dailyTokenLimit: "abc" });
    check("非法额度（非数字）被拒绝", bad3.status === 400, bad3.status);
    const bad4 = await stu.put("/api/admin/settings", { dailyTokenLimit: null });
    check("非法额度（null）被拒绝", bad4.status === 400, bad4.status);
    const bad5 = await stu.put("/api/admin/settings", { dailyTokenLimit: 100000001 });
    check("非法额度（超过上限）被拒绝", bad5.status === 400, bad5.status);
    const bad6 = await stu.put("/api/admin/settings", { registrationOpen: "yes" });
    check("非法注册开关参数被拒绝", bad6.status === 400, bad6.status);
    const ovBad = await stu.get("/api/admin/overview");
    check("非法设置请求未改动任何配置", ovBad.data.settings.dailyTokenLimit === 50000 && ovBad.data.settings.registrationOpen === true, ovBad.data.settings);

    otherId = (await otherStu.get("/api/auth/me")).data.user.id;
    const prof = await otherStu.put("/api/profile", {
      subjects: ["数学", "英语"],
      weakSubjects: ["数学"],
      target: "期末提升",
      targetDate: addDays(today, 20),
      dailyMinutes: 120,
      daysPerWeek: 5,
      notes: "",
    });
    check("超限测试学生保存学情档案成功", prof.status === 200, prof.status);

    const set1 = await stu.put("/api/admin/settings", { dailyTokenLimit: 1 });
    check("管理员可将每日额度调整为 1", set1.status === 200 && set1.data.settings.dailyTokenLimit === 1, set1.data);

    const od1 = await otherStu.post("/api/plans/generate", {});
    check("额度内首次 AI 调用成功并消耗 tokens", od1.status === 200 && od1.data.ok === true, od1.status);
    const od2 = await otherStu.post("/api/reports/generate", {});
    check("超出每日额度后 AI 周报返回 429 并提示上限（不暴露具体额度）", od2.status === 429 && String(od2.data.error).includes("今日 AI 用量已达上限") && !String(od2.data.error).includes("tokens") && !String(od2.data.error).includes("管理员"), `${od2.status} ${JSON.stringify(od2.data)}`);
    const odChat = await otherStu.post("/api/chats", { subject: "数学" });
    const od3 = await otherStu.post(`/api/chats/${odChat.data.id}/messages`, { content: "超限后的提问" });
    check("超出额度后 AI 辅导对话返回 429 且提示不含额度数值", od3.status === 429 && String(od3.data.error).includes("今日 AI 用量已达上限") && !String(od3.data.error).includes("tokens"), `${od3.status} ${JSON.stringify(od3.data)}`);
    const odDetail = await otherStu.get(`/api/chats/${odChat.data.id}`);
    check("超限被拦截的消息不会写入会话", odDetail.status === 200 && odDetail.data.messages.length === 0, odDetail.data.messages?.length);
    const odQuiz = await otherStu.post("/api/quizzes/generate", { subject: "数学", scope: "函数", count: 3, difficulty: "基础" });
    check("超出额度后 AI 出题返回 429 且提示不含额度数值", odQuiz.status === 429 && String(odQuiz.data.error).includes("今日 AI 用量已达上限") && !String(odQuiz.data.error).includes("tokens"), odQuiz.status);
    const odMistake = await otherStu.post("/api/mistakes/analyze", { subject: "数学", question: "求 x^2 的导数", myAnswer: "x", correctAnswer: "2x" });
    check("超出额度后 AI 错题分析返回 429", odMistake.status === 429, odMistake.status);
    const odStatus = await otherStu.get("/api/ai/status");
    check("超出额度只是限制调用，/api/ai/status 仍为已就绪", odStatus.status === 200 && odStatus.data.configured === true, odStatus.data);

    const ov2 = await stu.get("/api/admin/overview");
    const ou = ov2.data.users.find((u) => u.id === otherId);
    check("总览：超限学生今日只记 1 次调用且 tokens>0", ou && ou.todayCalls === 1 && ou.todayTokens >= 1, ou);
    check("总览：被 429 拦截的调用不计入平台今日调用数", ov2.data.totals.todayCalls === d.totals.todayCalls + 1, { before: d.totals.todayCalls, after: ov2.data.totals.todayCalls });

    const set0 = await stu.put("/api/admin/settings", { dailyTokenLimit: 0 });
    check("额度设为 0 表示不限制", set0.status === 200 && set0.data.settings.dailyTokenLimit === 0, set0.data);
    const od4 = await otherStu.post("/api/mistakes/analyze", { subject: "数学", question: "求 x^2 的导数", myAnswer: "x", correctAnswer: "2x" });
    check("额度为 0 时不受限，AI 调用恢复成功", od4.status === 200 && !!od4.data.result, od4.status);
    const setBack = await stu.put("/api/admin/settings", { dailyTokenLimit: 50000 });
    check("额度恢复为 50000", setBack.status === 200 && setBack.data.settings.dailyTokenLimit === 50000, setBack.data);

    const off = await stu.put("/api/admin/settings", { registrationOpen: false });
    check("管理员关闭注册成功", off.status === 200 && off.data.settings.registrationOpen === false, off.data);
    const rClosed = await new Client().post("/api/auth/register", { username: "closed_" + suffix, password: "pass123456", role: "student" });
    check("关闭注册后新用户注册返回 403", rClosed.status === 403 && String(rClosed.data.error).includes("暂未开放注册"), `${rClosed.status} ${JSON.stringify(rClosed.data)}`);
    const regPage = await anon.get("/login");
    check("网页端登录页不提供注册入口（注册仅在 App 端）", regPage.status === 200 && typeof regPage.data === "string" && !regPage.data.includes("免费注册") && !regPage.data.includes("/register"));
    const loginStill = await new Client().post("/api/auth/login", { username: "other_" + suffix, password: "pass123456" });
    check("关闭注册不影响已有账号登录", loginStill.status === 200, loginStill.status);
    const on = await stu.put("/api/admin/settings", { registrationOpen: true });
    check("管理员重新开放注册成功", on.status === 200 && on.data.settings.registrationOpen === true, on.data);
    const rOpen = await new Client().post("/api/auth/register", { username: "late_" + suffix, password: "pass123456", role: "student", displayName: "后来者", grade: "高三" });
    check("重新开放注册后新用户可注册且不是管理员", rOpen.status === 200 && rOpen.data.isAdmin === false, rOpen.data);
    const ov3 = await stu.get("/api/admin/overview");
    check("总览：新注册用户已出现且默认额度/注册开关正确", ov3.data.totals.users === 5 && ov3.data.settings.registrationOpen === true && ov3.data.settings.dailyTokenLimit === 50000, { totals: ov3.data.totals, settings: ov3.data.settings });
  }

  // ---------- 内测发号（管理后台手动创建账号） ----------
  section("内测发号：关闭公开注册时由管理员手动创建账号");
  {
    const off2 = await stu.put("/api/admin/settings", { registrationOpen: false });
    check("内测模式：管理员关闭公开注册", off2.status === 200 && off2.data.settings.registrationOpen === false, off2.data);
    const rClosed2 = await new Client().post("/api/auth/register", { username: "selfreg_" + suffix, password: "pass123456", role: "student" });
    check("内测模式：公开注册接口返回 403", rClosed2.status === 403 && String(rClosed2.data.error).includes("暂未开放注册"), rClosed2.status);

    const betaStuName = "beta_" + suffix;
    const c1 = await stu.post("/api/admin/users", { username: betaStuName, password: "pass123456", role: "student", displayName: "内测学生", grade: "高二" });
    check(
      "关闭注册时管理员创建学生账号成功（200，非管理员）",
      c1.status === 200 && c1.data.ok === true && c1.data.user.role === "student" && c1.data.user.grade === "高二" && c1.data.user.displayName === "内测学生" && c1.data.user.isAdmin === false,
      c1.data
    );
    check("内测发号响应不回传密码或密码哈希", !JSON.stringify(c1.data).includes("pass123456") && !JSON.stringify(c1.data).includes("password") && !JSON.stringify(c1.data).includes("hash"), Object.keys(c1.data.user || {}));
    const betaStu = new Client();
    const bl1 = await betaStu.post("/api/auth/login", { username: betaStuName, password: "pass123456" });
    check("内测学生可用初始密码直接登录（公开注册仍关闭）", bl1.status === 200 && bl1.data.role === "student", bl1.data);
    const bme = await betaStu.get("/api/auth/me");
    check(
      "内测学生 auth/me：isAdmin=false 且有 6 位邀请码",
      bme.status === 200 && bme.data.user.isAdmin === false && typeof bme.data.user.inviteCode === "string" && bme.data.user.inviteCode.length === 6,
      bme.data.user
    );
    const betaAdm = await betaStu.get("/api/admin/overview");
    check("内测学生无法访问管理后台接口（403）", betaAdm.status === 403, betaAdm.status);

    const betaMenName = "betam_" + suffix;
    const c2 = await stu.post("/api/admin/users", { username: betaMenName, password: "pass654321", role: "mentor" });
    check("管理员创建家长/老师账号成功（昵称默认同用户名、无年级）", c2.status === 200 && c2.data.user.role === "mentor" && c2.data.user.grade === null && c2.data.user.displayName === betaMenName && c2.data.user.isAdmin === false, c2.data);
    const betaMen = new Client();
    const bl2 = await betaMen.post("/api/auth/login", { username: betaMenName, password: "pass654321" });
    check("内测家长/老师可用初始密码登录", bl2.status === 200 && bl2.data.role === "mentor", bl2.data);

    const c3 = await stu.post("/api/admin/users", { username: "beta4_" + suffix, password: "pass123456", role: "admin", grade: "大一" });
    check("内测发号：非法身份不会创建管理员，按学生处理且非法年级回退为高一", c3.status === 200 && c3.data.user.role === "student" && c3.data.user.grade === "高一" && c3.data.user.isAdmin === false, c3.data);

    const b1 = await stu.post("/api/admin/users", { username: "ab", password: "pass123456", role: "student" });
    check("内测发号：非法用户名被拒绝（400）", b1.status === 400 && String(b1.data.error).includes("用户名"), b1.data);
    const b2 = await stu.post("/api/admin/users", { username: "beta2_" + suffix, password: "123", role: "student" });
    check("内测发号：密码过短被拒绝（400）", b2.status === 400 && String(b2.data.error).includes("密码"), b2.data);
    const b3 = await stu.post("/api/admin/users", { username: betaStuName, password: "pass123456", role: "student" });
    check("内测发号：重复用户名被拒绝（400）", b3.status === 400 && String(b3.data.error).includes("已被注册"), b3.data);
    const b4 = await stu.post("/api/admin/users", { username: "beta3_" + suffix, password: "pass123456", role: "student", displayName: "一二三四五六七八九十一二三四五六七八九十一" });
    check("内测发号：昵称过长被拒绝（400）", b4.status === 400 && String(b4.data.error).includes("昵称"), b4.data);

    const ov4 = await stu.get("/api/admin/overview");
    const nu = ov4.data.users.find((u) => u.username === betaStuName);
    check(
      "总览：内测发号创建的账号已出现在用户列表（共 8 位用户）",
      ov4.data.totals.users === 8 && ov4.data.users.length === 8 && nu && nu.role === "student" && nu.grade === "高二" && nu.isAdmin === false && ov4.data.users.some((u) => u.username === betaMenName && u.role === "mentor"),
      { totals: ov4.data.totals, users: ov4.data.users.map((u) => [u.username, u.role, u.isAdmin]) }
    );
    check("总览：内测发号后仍只有首位注册账号是管理员", ov4.data.users.filter((u) => u.isAdmin).length === 1, ov4.data.users.filter((u) => u.isAdmin).map((u) => u.username));

    const on2 = await stu.put("/api/admin/settings", { registrationOpen: true });
    check("内测发号测试结束：重新开放注册", on2.status === 200 && on2.data.settings.registrationOpen === true, on2.data);
  }

  // ---------- 内测资格申请（官网申请 + 管理后台审核） ----------
  section("内测资格申请：官网在线申请，管理员在后台审核处理");
  {
    const appUser = "apply_" + suffix;
    const s0 = await anon.post("/api/beta-applications", { nickname: "小测", role: "student", grade: "高一", username: appUser, contact: "QQ 123456789" });
    check(
      "未登录访客可提交内测申请",
      s0.status === 200 && s0.data.ok === true && typeof s0.data.message === "string" && s0.data.message.includes("管理员"),
      s0.data
    );
    check("提交响应不回显联系方式", !JSON.stringify(s0.data).includes("123456789"), s0.data);

    const e1 = await anon.post("/api/beta-applications", { username: appUser, contact: "x@y.com" });
    check("申请缺昵称返回 400", e1.status === 400 && e1.data.error === "请填写昵称", e1.data);
    const e2 = await anon.post("/api/beta-applications", { nickname: "小明", role: "student", grade: "高一", username: "ab", contact: "x@y.com" });
    check("申请非法用户名返回 400", e2.status === 400 && String(e2.data.error).includes("用户名"), e2.data);
    const e3 = await anon.post("/api/beta-applications", { nickname: "小明", role: "student", grade: "高一", username: "applyx_" + suffix, contact: "" });
    check("申请缺联系方式返回 400", e3.status === 400 && e3.data.error === "请填写联系方式", e3.data);
    const e4 = await anon.post("/api/beta-applications", { nickname: "小明", role: "student", grade: "高一", username: "applyx_" + suffix, contact: "a".repeat(101) });
    check("申请联系方式过长返回 400", e4.status === 400 && String(e4.data.error).includes("联系方式"), e4.data);
    const e5 = await anon.post("/api/beta-applications", { nickname: "小明", role: "student", grade: "高一", username: "stu_" + suffix, contact: "x@y.com" });
    check("申请已注册的用户名返回 400", e5.status === 400 && e5.data.error === "该用户名已被使用，请换一个", e5.data);
    const eRole = await anon.post("/api/beta-applications", { nickname: "小明", username: "applyx_" + suffix, contact: "x@y.com" });
    check("申请缺身份返回 400", eRole.status === 400 && eRole.data.error === "请选择身份", eRole.data);
    const eRole2 = await anon.post("/api/beta-applications", { nickname: "小明", role: "admin", username: "applyx_" + suffix, contact: "x@y.com" });
    check("申请非法身份返回 400", eRole2.status === 400 && eRole2.data.error === "请选择身份", eRole2.data);
    const eGrade1 = await anon.post("/api/beta-applications", { nickname: "小明", role: "student", username: "applyx_" + suffix, contact: "x@y.com" });
    check("学生申请缺年级返回 400", eGrade1.status === 400 && eGrade1.data.error === "请选择年级", eGrade1.data);
    const eGrade2 = await anon.post("/api/beta-applications", { nickname: "小明", role: "student", grade: "初一", username: "applyx_" + suffix, contact: "x@y.com" });
    check("学生申请非法年级返回 400", eGrade2.status === 400 && eGrade2.data.error === "请选择年级", eGrade2.data);
    const mentorUser = "applyt_" + suffix;
    const sm = await anon.post("/api/beta-applications", { nickname: "王老师", role: "mentor", grade: "高一", username: mentorUser, contact: "wechat: wang_teacher" });
    check("家长 / 老师身份可提交内测申请", sm.status === 200 && sm.data.ok === true, sm.data);
    const dup = await anon.post("/api/beta-applications", { nickname: "小测2", role: "student", grade: "高二", username: appUser, contact: "wechat: abc" });
    check("同一用户名待审核时重复申请返回 400", dup.status === 400 && String(dup.data.error).includes("待审核"), dup.data);

    const honeypot = await anon.post("/api/beta-applications", {
      nickname: "机器人",
      username: "bot_" + suffix,
      contact: "bot@example.com",
      website: "http://spam.example",
    });
    check("蜜罐字段被填写时假装成功（不入库）", honeypot.status === 200 && honeypot.data.ok === true, honeypot.data);

    const laAnon = await anon.get("/api/admin/applications");
    check("未登录查看内测申请列表返回 401", laAnon.status === 401, laAnon.status);
    const laStu = await otherStu.get("/api/admin/applications");
    check("普通学生查看内测申请列表返回 403", laStu.status === 403, laStu.status);
    const laMen = await men.get("/api/admin/applications");
    check("家长/老师查看内测申请列表返回 403", laMen.status === 403, laMen.status);
    const paStu = await otherStu.patch("/api/admin/applications", { id: 1, status: "done" });
    check("普通学生修改内测申请返回 403", paStu.status === 403, paStu.status);
    const daAnon = await anon.del("/api/admin/applications?id=1");
    check("未登录删除内测申请返回 401", daAnon.status === 401, daAnon.status);

    const la = await stu.get("/api/admin/applications");
    const appRow = (la.data.applications || []).find((a) => a.username === appUser);
    check(
      "管理员可查看内测申请列表（含昵称、用户名、联系方式、身份年级、待处理状态）",
      la.status === 200 &&
        appRow &&
        appRow.nickname === "小测" &&
        appRow.contact === "QQ 123456789" &&
        appRow.role === "student" &&
        appRow.grade === "高一" &&
        appRow.status === "pending" &&
        typeof appRow.createdAt === "string",
      la.data
    );
    const mentorRow = (la.data.applications || []).find((a) => a.username === mentorUser);
    check(
      "申请列表：家长 / 老师身份的申请不记录年级",
      !!mentorRow && mentorRow.nickname === "王老师" && mentorRow.role === "mentor" && mentorRow.grade === null,
      mentorRow
    );
    check("蜜罐提交未写入申请列表", !(la.data.applications || []).some((a) => a.username === "bot_" + suffix), (la.data.applications || []).map((a) => a.username));

    const appId = appRow.id;
    const p1 = await stu.patch("/api/admin/applications", { id: appId, status: "done" });
    check(
      "管理员可将申请标记为已处理",
      p1.status === 200 && p1.data.ok === true && p1.data.applications.find((a) => a.id === appId)?.status === "done",
      p1.data
    );
    const p2 = await stu.patch("/api/admin/applications", { id: appId, status: "weird" });
    check("非法申请状态返回 400", p2.status === 400 && String(p2.data.error).includes("状态"), p2.data);
    const p3 = await stu.patch("/api/admin/applications", { id: appId, status: "pending" });
    check("管理员可将申请恢复为待处理", p3.status === 200 && p3.data.applications.find((a) => a.id === appId)?.status === "pending", p3.data);
    const p4 = await stu.patch("/api/admin/applications", { id: 999999, status: "done" });
    check("修改不存在的申请返回 404", p4.status === 404, p4.data);

    const delUser = "applydel_" + suffix;
    await anon.post("/api/beta-applications", { nickname: "待删", role: "student", grade: "高三", username: delUser, contact: "tel 13800000000" });
    const la2 = await stu.get("/api/admin/applications");
    const delId = (la2.data.applications || []).find((a) => a.username === delUser)?.id;
    const d1 = await stu.del("/api/admin/applications?id=" + delId);
    check("管理员可删除内测申请", !!delId && d1.status === 200 && d1.data.ok === true, d1.data);
    const d2 = await stu.del("/api/admin/applications?id=" + delId);
    check("重复删除不存在的申请返回 404", d2.status === 404, d2.data);
    const dBad = await stu.del("/api/admin/applications?id=abc");
    check("非法申请编号返回 400", dBad.status === 400, dBad.data);
    const la3 = await stu.get("/api/admin/applications");
    check(
      "已删除的申请不再出现在列表中",
      !(la3.data.applications || []).some((a) => a.id === delId || a.username === delUser),
      (la3.data.applications || []).map((a) => a.id)
    );
    await stu.del("/api/admin/applications?id=" + appId);
    if (mentorRow) await stu.del("/api/admin/applications?id=" + mentorRow.id);

    // 同一 IP 10 分钟内最多成功提交 5 条：前面已成功 3 条（appUser、家长/老师、delUser），再成功 2 条后触发限流
    let rlStatus = 200;
    let rlErr = "";
    const rlIds = [];
    for (let i = 0; i < 5; i++) {
      const u = `applyrl${i}_${suffix}`;
      const r = await anon.post("/api/beta-applications", { nickname: "限流" + i, role: "student", grade: "高一", username: u, contact: `rl${i}@example.com` });
      rlStatus = r.status;
      if (r.status === 200) {
        const l = await stu.get("/api/admin/applications");
        const row = (l.data.applications || []).find((a) => a.username === u);
        if (row) rlIds.push(row.id);
      } else {
        rlErr = String(r.data.error || "");
        break;
      }
    }
    check("同一 IP 短时间内大量提交触发限流（429）", rlStatus === 429 && rlErr.includes("提交过于频繁"), { rlStatus, rlErr });
    for (const id of rlIds) await stu.del("/api/admin/applications?id=" + id);
  }

  // ---------- 页面路由（登录态 SSR） ----------
  section("网页端路由：仅保留管理后台（管理员可访问，普通用户被拒绝）");
  {
    const adm = await stu.get("/admin");
    check("管理员访问 /admin 返回 200", adm.status === 200, adm.status);
    check("管理后台页面包含管理后台外壳与返回官网入口", typeof adm.data === "string" && adm.data.includes("管理后台") && adm.data.includes("返回官网首页") && adm.data.includes("知径"));
    const loginAsAdmin = await stu.get("/login");
    check(
      "已登录管理员访问 /login 被重定向到 /admin",
      loginAsAdmin.status >= 300 && loginAsAdmin.status < 400 && String(loginAsAdmin.headers.get("location") || "").includes("/admin"),
      `${loginAsAdmin.status} ${loginAsAdmin.headers.get("location")}`
    );
    const admHome = await stu.get("/");
    check("管理员访问首页返回 200（不再跳转到已下线的学生端）", admHome.status === 200, admHome.status);
    const admHomeHtml = typeof admHome.data === "string" ? admHome.data : "";
    check("管理员访问首页时展示「进入管理后台」入口", admHomeHtml.includes('href="/admin"') && admHomeHtml.includes("进入管理后台"));
    for (const p of ["/dashboard", "/plan", "/tutor", "/mistakes", "/quizzes", "/reports", "/settings", "/onboarding", `/tutor/${chatId}`, `/quizzes/${quizId}`]) {
      const r = await stu.get(p);
      check(`已下线页面 ${p} 返回 404`, r.status === 404, r.status);
    }
    const toRoot = await men.get("/admin");
    const toRootLoc = String(toRoot.headers.get("location") || "");
    check(
      "普通用户（家长 / 老师）访问 /admin 被重定向回首页",
      toRoot.status >= 300 && toRoot.status < 400 && toRootLoc === "/",
      `${toRoot.status} ${toRootLoc}`
    );
    const stuToRoot = await otherStu.get("/admin");
    const stuToRootLoc = String(stuToRoot.headers.get("location") || "");
    check(
      "普通学生访问 /admin 被重定向回首页",
      stuToRoot.status >= 300 && stuToRoot.status < 400 && stuToRootLoc === "/",
      `${stuToRoot.status} ${stuToRootLoc}`
    );
    const menLogin = await men.get("/login");
    check(
      "已登录普通用户访问 /login 仍停留在管理员登录页（不会被当作管理员放行）",
      menLogin.status === 200 && typeof menLogin.data === "string" && menLogin.data.includes("管理员登录"),
      menLogin.status
    );
    const anonAdmin = await anon.get("/admin");
    check(
      "未登录访问 /admin 被重定向到 /login",
      anonAdmin.status >= 300 && anonAdmin.status < 400 && String(anonAdmin.headers.get("location") || "").includes("/login"),
      `${anonAdmin.status} ${anonAdmin.headers.get("location")}`
    );
  }

  // ---------- 退出登录 ----------
  section("退出登录与个人资料");
  {
    const pn = await stu.patch("/api/auth/me", { displayName: "小明同学" });
    check("修改昵称成功", pn.status === 200 && pn.data.displayName === "小明同学", pn.data);
    const me = await stu.get("/api/auth/me");
    check("昵称已更新", me.data.user.displayName === "小明同学", me.data.user.displayName);
    const out = await stu.post("/api/auth/logout", {});
    check("退出登录成功", out.status === 200, out.status);
    const after = await stu.get("/api/stats");
    check("退出后会话失效（401）", after.status === 401, after.status);
  }

  // ---------- 登录失败限流 ----------
  section("登录失败限流：同一来源对同一账号连续输错密码后暂时锁定");
  {
    const limUser = "stu_" + suffix;
    const limPass = "pass123456";
    const ipA = "203.0.113.77";
    const ipB = "203.0.113.78";
    const ipC = "203.0.113.79";
    const tryLogin = (xff, u, p) => new Client().req("POST", "/api/auth/login", { username: u, password: p }, { xff });

    const f1 = await tryLogin(ipA, limUser, "wrongpass");
    check("输错密码返回 401 与统一提示", f1.status === 401 && f1.data.error === "用户名或密码错误", f1.data);
    for (let i = 0; i < 4; i++) await tryLogin(ipA, limUser, "wrongpass");
    const locked = await tryLogin(ipA, limUser, limPass);
    check(
      "同一 IP 对同一账号连续失败 5 次后被暂时锁定（429，正确密码也被拒）",
      locked.status === 429 && String(locked.data.error).includes("登录失败次数过多"),
      { status: locked.status, data: locked.data }
    );
    const otherIp = await tryLogin(ipB, limUser, limPass);
    check("换一个 IP 仍可用正确密码登录（锁定只针对该来源）", otherIp.status === 200 && otherIp.data.ok === true, otherIp.status);
    const otherUser = await tryLogin(ipA, "other_" + suffix, limPass);
    check("同一 IP 换账号登录不受影响（同网络其他用户不会被连坐）", otherUser.status === 200 && otherUser.data.ok === true, otherUser.status);

    await tryLogin(ipC, limUser, "wrongpass");
    await tryLogin(ipC, limUser, "wrongpass");
    const okC = await tryLogin(ipC, limUser, limPass);
    const afterClear = [];
    for (let i = 0; i < 4; i++) afterClear.push(await tryLogin(ipC, limUser, "wrongpass"));
    check(
      "登录成功后失败计数清零（之后再错 4 次仍未锁定）",
      okC.status === 200 && afterClear.every((r) => r.status === 401),
      { okC: okC.status, after: afterClear.map((r) => r.status) }
    );
  }

  console.log(`\n========== 结果：通过 ${passed} 项，失败 ${failed} 项 ==========`);
  if (failed > 0) {
    console.log("失败项：\n- " + failures.join("\n- "));
    process.exit(1);
  }
}

main().catch((e) => {
  console.error("E2E 脚本异常：", e);
  process.exit(2);
});
