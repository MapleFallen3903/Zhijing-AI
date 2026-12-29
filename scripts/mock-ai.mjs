// 本地 Mock OpenAI 兼容服务，仅用于开发与端到端联调测试（不调用任何真实大模型）。
// 启动：node scripts/mock-ai.mjs   默认监听 http://127.0.0.1:8787/v1
// 在知径「管理后台」把接口地址填为 http://127.0.0.1:8787/v1，API Key 任意填写，模型名填 mock 即可。
import http from "node:http";

const PORT = Number(process.env.MOCK_AI_PORT || 8787);
const HOST = "127.0.0.1";

function addDays(dateStr, n) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(y, m - 1, d + n);
  const p = (x) => (x < 10 ? "0" + x : "" + x);
  return `${dt.getFullYear()}-${p(dt.getMonth() + 1)}-${p(dt.getDate())}`;
}

function diffDays(a, b) {
  const [y1, m1, d1] = a.split("-").map(Number);
  const [y2, m2, d2] = b.split("-").map(Number);
  return Math.round((new Date(y2, m2 - 1, d2) - new Date(y1, m1 - 1, d1)) / 86400000);
}

function buildPlan(text) {
  const start = (text.match(/"plan_start":\s*"(\d{4}-\d{2}-\d{2})"/) || [])[1] || "2026-01-05";
  const end = (text.match(/"plan_end":\s*"(\d{4}-\d{2}-\d{2})"/) || [])[1] || addDays(start, 27);
  let subjects = ["数学", "语文", "英语"];
  try {
    const block = text.match(/"subjects":\s*(\[[^\]]*\])/);
    if (block) subjects = JSON.parse(block[1]);
  } catch {}
  let weak = [];
  try {
    const block = text.match(/"weak_subjects":\s*(\[[^\]]*\])/);
    if (block) weak = JSON.parse(block[1]);
  } catch {}
  const daysPerWeek = Math.max(1, Math.min(7, Number((text.match(/"study_days_per_week":\s*(\d+)/) || [])[1] || 6)));
  const dailyMinutes = Math.max(30, Number((text.match(/"daily_minutes":\s*(\d+)/) || [])[1] || 180));
  const target = (text.match(/"target":\s*"([^"]*)"/) || [])[1] || "全面提升";
  if (!subjects.length) subjects = ["数学"];

  const total = Math.max(1, diffDays(start, end) + 1);
  const phaseCount = total < 21 ? 2 : 3;
  const phaseLen = Math.ceil(total / phaseCount);
  const focusPool = [
    ["梳理基础概念与公式，建立知识框架", "回归课本，补齐薄弱科目的基础漏洞"],
    ["专题突破高频考点与典型题型", "薄弱科目集中训练，建立错题复盘习惯"],
    ["综合训练与限时模拟，查漏补缺", "稳定心态，形成考试节奏"],
  ];
  const phases = [];
  for (let i = 0; i < phaseCount; i++) {
    const s = addDays(start, i * phaseLen);
    const eIdx = Math.min(total - 1, (i + 1) * phaseLen - 1);
    const e = addDays(start, eIdx);
    if (s > end) break;
    phases.push({
      title: `第${i + 1}阶段：${["夯实基础", "专题提升", "综合冲刺"][i] || "巩固提升"}`,
      start_date: s,
      end_date: e > end ? end : e,
      focus: focusPool[i]?.[0] || "巩固提升",
      goals: [
        `完成${(weak[0] || subjects[0])}基础梳理并整理错题`,
        "每周完成一次自我检测并复盘",
        i === phaseCount - 1 ? "形成稳定的答题节奏" : "保持每日学习节奏不断档",
      ],
    });
  }

  const priority = [...weak, ...subjects.filter((s) => !weak.includes(s))];
  const typeCycle = ["learn", "practice", "review", "mistake"];
  const topicPool = [
    ["核心概念梳理：回顾课本定义与例题", "掌握定义法判断与证明"],
    ["典型例题精讲与变式训练", "完成 8 道典型题并整理错题"],
    ["错题复盘与专项巩固", "重做本周错题并总结方法"],
    ["限时小测与查漏补缺", "完成一组限时练习并订正"],
  ];
  const weekly = [];
  for (let wd = 1; wd <= 7; wd++) {
    const tasks = [];
    if (wd <= daysPerWeek) {
      const n = Math.max(2, Math.min(4, Math.round(dailyMinutes / 45)));
      const per = Math.max(15, Math.round(dailyMinutes / n / 5) * 5);
      for (let k = 0; k < n; k++) {
        const subject = k === 0 ? priority[0] : priority[(wd + k) % priority.length];
        const tp = typeCycle[(wd + k) % typeCycle.length];
        const topic = topicPool[(wd + k) % topicPool.length];
        tasks.push({
          subject,
          title: `${subject}·${topic[0]}`,
          description: `${topic[1]}（约 ${per} 分钟）`,
          duration_min: per,
          type: tp,
        });
      }
    }
    weekly.push({ weekday: wd, tasks });
  }

  return JSON.stringify({
    title: "期末提升学习计划",
    goal: target,
    overview: `围绕「${target}」，先夯实基础、再专题突破、最后综合冲刺。薄弱科目（${weak.join("、") || "暂无"}）每周安排更多时间，每周学习 ${daysPerWeek} 天，每天约 ${dailyMinutes} 分钟。`,
    phases,
    weekly_template: weekly,
  });
}

function buildMistakeAnalysis(text) {
  const qMatch = text.match(/题目：([\s\S]*?)\n学生的答案：/);
  const q = (qMatch ? qMatch[1] : "该题").slice(0, 40).replace(/\s+/g, " ");
  return JSON.stringify({
    error_reason: "概念不清",
    analysis: `**错因诊断**：对「${q}」涉及的核心概念理解不牢，直接套用结论导致出错。\n\n**正确思路**：\n1. 先明确题目条件与所求，写出相关定义或公式；\n2. 按步骤推导，例如本题关键是 $f'(x)=2x-2$，令 $f'(x)=0$ 得 $x=1$；\n3. 检验端点与单调区间，得到最终结论。\n\n**易错提醒**：注意定义域以及等号能否取到。`,
    knowledge_points: ["函数单调性", "导数应用"],
    variant: {
      stem: "变式：已知函数 $g(x)=x^2-4x+3$，求 $g(x)$ 在区间 $[0,3]$ 上的单调区间与最小值。",
      answer: "对称轴为 $x=2$，在 $[0,2]$ 上单调递减，在 $[2,3]$ 上单调递增；最小值为 $g(2)=-1$。",
    },
  });
}

function buildQuiz(text) {
  const count = Math.max(3, Math.min(10, Number((text.match(/题量：(\d+) 道/) || [])[1] || 5)));
  const subject = (text.match(/高中(.+?)小测验/) || [])[1] || "数学";
  const scope = ((text.match(/考查范围：(.+)/) || [])[1] || "学科综合").trim();
  const questions = [];
  for (let i = 0; i < count; i++) {
    if (i % 2 === 0) {
      const ans = ["B", "A", "C", "D"][i % 4];
      const labelMap = { A: "选项内容：$1$", B: "选项内容：$2$", C: "选项内容：$0$", D: "选项内容：$-1$" };
      const opts2 = ["A", "B", "C", "D"].map((l) => labelMap[l]);
      questions.push({
        type: "single_choice",
        stem: `【${subject}·${scope}】第 ${i + 1} 题：已知函数 $f(x)=x^2-2x+3$，则 $f(x)$ 的最小值为（　　）`,
        options: opts2,
        answer: ans,
        explanation: `配方得 $f(x)=(x-1)^2+2$，当 $x=1$ 时取最小值 $2$，故选 ${ans}。`,
        knowledge_point: "二次函数最值",
        difficulty: "基础",
      });
    } else if (i % 4 === 1) {
      questions.push({
        type: "fill_blank",
        stem: `第 ${i + 1} 题：计算 $\\lim_{x\\to 0}\\frac{\\sin x}{x}=$ ______。`,
        answer: "1",
        explanation: "这是重要极限，$\\lim_{x\\to 0}\\frac{\\sin x}{x}=1$。",
        knowledge_point: "重要极限",
        difficulty: "基础",
      });
    } else {
      questions.push({
        type: "short_answer",
        stem: `第 ${i + 1} 题：简述判断函数单调性的定义法步骤，并举例说明。`,
        answer: "任取 x1<x2，作差 f(x1)-f(x2) 并变形判断符号，若小于 0 则单调递增，大于 0 则单调递减。",
        explanation: "定义法关键在作差变形后判断符号，注意 x1、x2 取自定义域。",
        knowledge_point: "函数单调性",
        difficulty: "进阶",
      });
    }
  }
  return JSON.stringify({ title: `${subject}·${scope.slice(0, 6)}小测`, questions });
}

function buildGrades(text) {
  const grades = {};
  const re = /"index":\s*(\d+)/g;
  let m;
  const seen = new Set();
  while ((m = re.exec(text))) {
    const idx = Number(m[1]);
    if (seen.has(idx)) continue;
    seen.add(idx);
    const ok = idx % 2 === 1;
    grades[String(idx)] = {
      correct: ok,
      comment: ok ? "思路清晰，关键步骤完整，继续保持。" : "结论有误，注意审题并补全关键推导步骤。",
    };
  }
  return JSON.stringify({
    grades,
    overall: "整体完成度不错，基础题掌握较稳，主观题的书写规范还有提升空间。建议订正错题后隔天再做一遍同类题，巩固方法。",
    weak_points: ["函数单调性", "重要极限"],
    suggestions: ["每天用 15 分钟复盘当天的错题，写清错因", "做简答题时先列关键步骤再写结论", "周末做一次 20 分钟限时小测检验掌握情况"],
  });
}

function buildWeeklyReport() {
  return `## 本周概览
本周共完成 5 项计划任务，任务完成率 83%，累计学习约 210 分钟，连续打卡 3 天。整体节奏比较稳定，数学与英语投入时间最多。

## 亮点与进步
- 数学完成了「函数单调性」相关任务，说明薄弱科目已经开始重点突破。
- 测验平均分达到 76 分，客观题正确率较高。
- 本周有 3 天坚持完成了当日全部任务，执行力值得肯定。

## 需要关注的问题
- 物理还有 2 道错题到期未复习，拖延复习会降低记忆效果。
- 周末任务完成率偏低，时间安排可以更均衡。
- 「导数应用」相关知识点在错题中反复出现，需要专项巩固。

## 下周行动建议
1. 每天晚饭后用 20 分钟复盘 2 道数学错题，优先处理到期的物理错题。
2. 周六上午安排一次 30 分钟的限时小测，检验本周复习效果。
3. 把「导数应用」拆成两个小专题，分别安排在周二和周四完成。`;
}

function buildMentorAdvice() {
  return `## 学情速览
学生近 7 天任务完成率 83%，累计学习约 210 分钟，连续打卡 3 天，已形成初步的学习节奏。测验平均分 76 分，错题本累计 5 道，其中 2 道待复习。

## 值得肯定的地方
- 每天能坚持完成大部分计划任务，执行力较好。
- 愿意主动录入错题并使用错题本，说明有复盘意识。
- 数学、英语投入时间最多，与薄弱科目安排一致。

## 需要重点关注
- 错题复习有积压（2 道到期），建议提醒孩子当天消化。
- 「导数应用」相关错题较多，是当前的主要薄弱点。
- 周末完成率偏低，可能与作息安排有关，而非态度问题。

## 给家长/老师的行动建议
1. 每周固定一次 15 分钟的轻松交流，先肯定完成情况，再一起看薄弱点。
2. 提醒孩子当天完成到期的错题复习，但避免代劳或直接检查对错。
3. 协助孩子在周末留出一段不被打扰的整块学习时间。
4. 关注测验后的错题订正质量，鼓励孩子讲给你听解题思路。
5. 避免只盯分数，多肯定坚持打卡和复盘的过程。`;
}

function buildTutorReply(text) {
  return `### 思路点拨

这是一道很典型的问题，我们先把核心方法想清楚，再一步步推导。

**核心公式**：对于二次函数 $f(x)=ax^2+bx+c$，其导数为：

$$f'(x) = 2ax + b$$

**第一步**：求导并令导数为零，找到临界点 $x_0$。

**第二步**：列表判断 $f'(x)$ 在临界点两侧的正负：

| 区间 | $f'(x)$ 符号 | 单调性 |
| --- | --- | --- |
| $x < x_0$ | 负 | 单调递减 |
| $x > x_0$ | 正 | 单调递增 |

**第三步**：结合定义域与区间端点，写出最终的单调区间和极值。

> **易错提醒**：单调区间之间用「，」或「和」连接，不要用并集符号；写区间前一定先看定义域。

### 举一反三

你可以试着用同样的方法分析 $f(x)=x^2-4x+3$：对称轴为 $x=2$，所以它在 $[0,2]$ 上单调递减、在 $[2,3]$ 上单调递增，最小值为 $f(2)=-1$。

如果还有哪一步不清楚，可以继续问我～`;
}

function classify(messages) {
  const text = messages.map((m) => (typeof m.content === "string" ? m.content : JSON.stringify(m.content))).join("\n");
  if (text.includes("题目识别助手")) {
    return {
      kind: "ocr",
      content: "科目：数学\n题目：\n7. 已知函数 $f(x)=x^2-4x+3$，求 $f(x)$ 在区间 $[0,3]$ 上的最大值和最小值，并求 $\\frac{1}{2}$ 的值。",
    };
  }
  if (text.includes("weekly_template")) return { kind: "plan", content: buildPlan(text) };
  if (text.includes('"error_reason"')) return { kind: "mistake", content: buildMistakeAnalysis(text) };
  if (text.includes("single_choice") && text.includes('"questions"')) return { kind: "quiz", content: buildQuiz(text) };
  if (text.includes('"grades"') && text.includes("评分标准")) return { kind: "grade", content: buildGrades(text) };
  // 辅导建议的提示词里内嵌了学生周报（含「## 本周概览」），必须先判断「## 学情速览」
  if (text.includes("## 学情速览")) return { kind: "mentor-advice", content: buildMentorAdvice() };
  if (text.includes("## 本周概览")) return { kind: "weekly-report", content: buildWeeklyReport() };
  return { kind: "tutor", content: buildTutorReply(text) };
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}"));
      } catch (e) {
        reject(e);
      }
    });
    req.on("error", reject);
  });
}

function sse(res, obj) {
  res.write(`data: ${JSON.stringify(obj)}\n\n`);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${HOST}:${PORT}`);
    if (req.method === "GET" && url.pathname.endsWith("/models")) {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ object: "list", data: [{ id: "mock", object: "model" }] }));
      return;
    }
    if (req.method !== "POST" || !url.pathname.endsWith("/chat/completions")) {
      res.writeHead(404, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: { message: "Not found" } }));
      return;
    }
    const body = await readBody(req);
    const messages = Array.isArray(body.messages) ? body.messages : [];
    const { kind, content } = classify(messages);
    const model = body.model || "mock";
    console.log(`[mock-ai] ${kind} stream=${!!body.stream} messages=${messages.length}`);

    if (body.stream) {
      res.writeHead(200, {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      });
      const id = "chatcmpl-mock-" + Date.now();
      const created = Math.floor(Date.now() / 1000);
      sse(res, { id, object: "chat.completion.chunk", created, model, choices: [{ index: 0, delta: { role: "assistant", content: "" }, finish_reason: null }] });
      const size = kind === "tutor" ? 10 : 40;
      for (let i = 0; i < content.length; i += size) {
        sse(res, { id, object: "chat.completion.chunk", created, model, choices: [{ index: 0, delta: { content: content.slice(i, i + size) }, finish_reason: null }] });
        await sleep(kind === "tutor" ? 12 : 2);
      }
      sse(res, { id, object: "chat.completion.chunk", created, model, choices: [{ index: 0, delta: {}, finish_reason: "stop" }] });
      res.write("data: [DONE]\n\n");
      res.end();
      return;
    }

    await sleep(kind === "plan" ? 120 : 40);
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(
      JSON.stringify({
        id: "chatcmpl-mock-" + Date.now(),
        object: "chat.completion",
        created: Math.floor(Date.now() / 1000),
        model,
        choices: [{ index: 0, message: { role: "assistant", content }, finish_reason: "stop" }],
        usage: { prompt_tokens: 100, completion_tokens: content.length, total_tokens: 100 + content.length },
      })
    );
  } catch (e) {
    console.error("[mock-ai] error:", e);
    res.writeHead(500, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: { message: String(e) } }));
  }
});

server.listen(PORT, HOST, () => {
  console.log(`[mock-ai] OpenAI-compatible mock server listening on http://${HOST}:${PORT}/v1`);
});
