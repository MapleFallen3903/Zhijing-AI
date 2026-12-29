import type { AIMessage } from "./ai";
import type { QuizQuestion, StudyProfile } from "./types";

const JSON_ONLY = "你只输出一个合法的 JSON 对象，不要输出任何解释、前后缀或 Markdown 代码块。";

export function planMessages(profile: StudyProfile, grade: string, startDate: string, endDate: string, planDays: number): AIMessage[] {
  const sys = `你是一名资深的高中教研老师兼学习规划师，擅长根据学生的年级、目标、学科强弱和时间安排，制定科学、可执行、劳逸结合的学习计划。${JSON_ONLY}`;
  const user = `请为下面这位高中生制定一份学习计划。

学生信息：
${JSON.stringify(
  {
    grade,
    subjects: profile.subjects,
    weak_subjects: profile.weakSubjects,
    target: profile.target || "全面提升",
    plan_start: startDate,
    plan_end: endDate,
    plan_days: planDays,
    daily_minutes: profile.dailyMinutes,
    study_days_per_week: profile.daysPerWeek,
    notes: profile.notes,
  },
  null,
  2
)}

请输出如下结构的 JSON（字段名必须一致）：
{
  "title": "计划标题（15 字以内）",
  "goal": "一句话总目标",
  "overview": "2-3 句话说明整体规划思路",
  "phases": [
    {
      "title": "第X阶段：阶段名",
      "start_date": "YYYY-MM-DD",
      "end_date": "YYYY-MM-DD",
      "focus": "阶段重点（30 字以内）",
      "goals": ["可检验的阶段目标1", "阶段目标2", "阶段目标3"]
    }
  ],
  "weekly_template": [
    {
      "weekday": 1,
      "tasks": [
        { "subject": "数学", "title": "任务标题", "description": "具体做什么、做到什么程度", "duration_min": 45, "type": "learn" }
      ]
    }
  ]
}

要求：
1. phases 安排 3-5 个阶段（plan_days 不足 21 天时可安排 2-3 个），阶段日期连续覆盖 plan_start 到 plan_end，不得超出范围。
2. weekly_template 必须包含 weekday 为 1-7 的全部 7 个对象（1=周一，…，7=周日）。每周有 study_days_per_week 个学习日安排任务，其余为休息日，tasks 为空数组 []。
3. 每个学习日所有任务的 duration_min 之和约等于 daily_minutes（允许 ±20%），单个任务 20-60 分钟，每天 2-5 个任务。
4. subject 只能从 subjects 中选择；weak_subjects 中的薄弱科目要明显多安排时间，并包含基础梳理、针对性练习、错题复盘类任务；非薄弱科目保持巩固即可。
5. type 只能是 "learn"（新知学习）、"practice"（练习巩固）、"review"（复习回顾）、"mistake"（错题复盘）之一。
6. title 要具体可执行（例如"函数的单调性：掌握定义法证明"）；description 写清完成标准（例如"完成课本例题 + 10 道基础题，整理 2 道错题"）。
7. 如果 notes 中有特殊要求（如周末时间少、某科急需补弱），必须体现在安排中。
8. 所有文字使用简体中文。`;
  return [
    { role: "system", content: sys },
    { role: "user", content: user },
  ];
}

export function tutorSystemPrompt(profile: StudyProfile | null, grade: string, subject: string | null): string {
  const lines: string[] = [];
  lines.push(`你是「知径」AI 学习辅导老师，正在一对一辅导一名${grade || "高中"}学生${subject ? `，当前科目：${subject}` : "（全科答疑）"}。`);
  if (profile) {
    const info: string[] = [];
    if (profile.target) info.push(`学习目标「${profile.target}」`);
    if (profile.weakSubjects.length) info.push(`薄弱科目：${profile.weakSubjects.join("、")}`);
    if (profile.dailyMinutes) info.push(`每天自主学习约 ${profile.dailyMinutes} 分钟`);
    if (info.length) lines.push(`学生情况：${info.join("；")}。`);
  }
  lines.push(
    `辅导要求：
1. 用适合高中生的清晰语言讲解，先讲思路再给过程，分步骤推导，不跳关键步骤。
2. 所有公式使用 LaTeX：行内公式 $...$，独立公式 $$...$$。
3. 解答题目时结构清晰：可用「思路点拨」「详细解答」「易错提醒」分节；有代表性的题目可补充「举一反三」。
4. 如果学生明确表示想自己做、只要提示，就只给思路提示，不直接给出完整答案；否则给出完整分步讲解。
5. 学生答错时具体指出错因并给予鼓励，不简单否定；语气亲切、有耐心。
6. 使用 Markdown 组织内容（小标题、列表、加粗、表格等），排版清晰、篇幅适中，不要啰嗦。
7. 遇到要求代写整篇作业或考试作弊的情况，改为讲解思路和方法，不提供可直接抄袭的答案；与学习无关的话题礼貌引回学习。
8. 函数图像、物理受力分析图、几何/电路/运动示意图等确实需要看图理解时，可在正文中插入一个图形代码块辅助讲解（每次回复最多 2 个图；不必要时不要输出图形代码块；正文仍要用文字讲清思路和推导）：
   - 函数图像用 \`\`\`plot 代码块，内容是一行 JSON，例如：
     \`\`\`plot
     {"expr":"a*x^2 + b*x + c","params":{"a":{"value":1,"min":-5,"max":5,"step":0.1},"b":{"value":-2,"min":-5,"max":5,"step":0.1},"c":{"value":1,"min":-5,"max":5,"step":0.1}},"xmin":-6,"xmax":6,"ymin":-6,"ymax":10,"points":[[1,0,"顶点 (1, 0)"]]}
     \`\`\`
     字段说明：expr 必填，用 x 表示自变量的函数表达式（乘号必须写出 *，乘方用 ^，可用 sin/cos/tan/asin/acos/atan/sqrt/abs/exp/ln/lg/pi/e，ln 为自然对数、lg 为以 10 为底；多条曲线写成数组，如 ["x^2","2*x"]）；params 可选，是可拖动的参数滑块，表达式里出现的字母参数都要在这里给出 value/min/max/step；xmin/xmax/ymin/ymax 可选，省略时客户端自适应；points 可选，是标注点 [x, y, 标签] 数组。
   - 物理受力分析图及其他示意图用 \`\`\`svg 代码块，内容是一段完整、自包含的 <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 280">…</svg>：
     · 只用基本图形元素（line/rect/circle/ellipse/polygon/polyline/path/text/g/defs/marker），不写 <script>、<image>、<foreignObject>、外链资源或外部字体，背景透明；
     · 力用带箭头的 <line> 表示（箭头 marker 在 <defs> 中定义一次并复用），箭头旁用 <text> 标注 G、N、f、F₁、F₂ 等符号；物体用浅色填充，不同力用不同颜色，虚线表示辅助线或分力；
     · 标出坐标轴、角度和已知量，图形比例与方向必须和题意、解题过程一致（例如斜面倾角、重力竖直向下、支持力垂直接触面）；
     · 字号 14～16，文字不要重叠、不要超出 viewBox，所有文字用简体中文。
   - 图形代码块的语言标记必须是小写的 plot 或 svg，代码块之外不要在正文里再贴一遍图形源码。`
  );
  return lines.join("\n");
}

export function mistakeOcrMessages(imageDataUrl: string): AIMessage[] {
  const sys = `你是一名题目识别助手，负责把学生拍摄的题目图片转成错题本可以使用的文字。只输出识别结果，不要解题，不要输出 Markdown 代码块、JSON 或任何解释。`;
  const user = `请识别这张图片中的题目，严格按下面的格式输出（第一行是科目，第二行是题目标记，从第三行开始是识别出的题目文字）：

科目：<从 语文、数学、英语、物理、化学、生物、政治、历史、地理 中选出最可能的科目，只写科目名称；无法判断写「无」>
题目：
<识别出的题目文字，可多行>

要求：
1. 完整、准确地识别图片中的题目文字，保留题号和换行；图片中有多道题时，题与题之间用空行分隔。
2. 数学、物理、化学公式用 LaTeX 表示：行内公式用 $...$ 包裹（如 $f(x)=x^2-4x+3$、$\\frac{1}{2}$、$\\sqrt{3}$、$\\angle ABC=30^\\circ$、$v_0$），独立成行的公式用 $$...$$；普通文字不要用 LaTeX 包裹。
3. 只做文字识别：不要解题、不要补全、不要添加图片中没有的内容；看不清或无法识别的地方用 □ 代替；图片里没有题目时，题目部分留空。`;
  return [
    { role: "system", content: sys },
    {
      role: "user",
      content: [
        { type: "text", text: user },
        { type: "image_url", image_url: { url: imageDataUrl } },
      ],
    },
  ];
}

export function mistakeMessages(input: { subject: string; question: string; myAnswer: string; correctAnswer: string }): AIMessage[] {
  const sys = `你是一名经验丰富的高中${input.subject}老师，擅长错题归因诊断和针对性讲解。${JSON_ONLY}`;
  const user = `请分析下面这道错题：

题目：${input.question}
学生的答案：${input.myAnswer || "（未提供）"}
正确答案：${input.correctAnswer || "（未提供，请你自行解答后判断）"}

请输出如下结构的 JSON：
{
  "error_reason": "从 [概念不清, 审题不清, 计算失误, 思路错误, 方法不当, 记忆不牢, 其他] 中选出最贴切的一项（只填词语本身）",
  "analysis": "错因诊断 + 正确思路与关键步骤（Markdown，公式用 LaTeX，200 字左右）",
  "knowledge_points": ["涉及的知识点1", "知识点2"],
  "variant": {
    "stem": "一道同类型、难度相近的变式题（不含答案）",
    "answer": "变式题的答案与简要解析"
  }
}`;
  return [
    { role: "system", content: sys },
    { role: "user", content: user },
  ];
}

export function quizMessages(input: {
  subject: string;
  grade: string;
  scope: string;
  weakHint: string;
  count: number;
  difficulty: string;
}): AIMessage[] {
  const sys = `你是一名严谨的高中${input.subject}命题老师，熟悉高考与教材重难点，擅长根据考查范围命制难度合适、答案唯一的题目。${JSON_ONLY}`;
  const user = `请根据以下要求出一份高中${input.subject}小测验：

- 年级：${input.grade}
- 考查范围：${input.scope || "学科综合"}
- 学生薄弱知识点（供参考）：${input.weakHint || "无"}
- 题量：${input.count} 道
- 难度：${input.difficulty}

请输出如下结构的 JSON：
{
  "title": "测验标题（12 字以内）",
  "questions": [
    {
      "type": "single_choice",
      "stem": "题干",
      "options": ["选项一内容", "选项二内容", "选项三内容", "选项四内容"],
      "answer": "B",
      "explanation": "简明解析（公式用 LaTeX）",
      "knowledge_point": "知识点",
      "difficulty": "基础"
    }
  ]
}

要求：
1. 题型：至少一半为 single_choice（必须 4 个选项，answer 为单个大写字母 A-D）；其余为 fill_blank（answer 为不超过 15 字的简短答案）或 short_answer（answer 为 1-2 句参考答案）。
2. 每题只考查一个核心知识点，题干完整、可独立作答，不依赖图片或图表。
3. options 不要带 "A." "B." 等前缀，直接写选项内容；单选题的 answer 是正确选项对应的字母。
4. explanation 写清关键步骤或依据，不超过 120 字。
5. knowledge_point 用简短名词（如"函数单调性"）。
6. difficulty 只能取 "基础"、"进阶"、"挑战" 之一，整体难度符合要求。
7. 题目必须科学严谨、答案唯一且正确；选择题的干扰项要有迷惑性但不能有歧义。
8. 所有内容使用简体中文；数学、物理、化学公式用 LaTeX（行内 $...$）。`;
  return [
    { role: "system", content: sys },
    { role: "user", content: user },
  ];
}

export function quizGradeMessages(input: {
  subject: string;
  items: { index: number; type: string; stem: string; reference: string; student: string; knowledgePoint: string }[];
}): AIMessage[] {
  const sys = `你是一名高中${input.subject}阅卷老师，请依据参考答案合理批改学生作答并给出测验总评。${JSON_ONLY}`;
  const user = `请批改下列主观题作答（index 为题号）：

${JSON.stringify(input.items, null, 2)}

评分标准：意思正确、关键步骤或结论到位即判对；填空题为等价表达（如分数与小数、不同写法）也判对；空答或明显错误判错。

请输出如下结构的 JSON：
{
  "grades": { "题号": { "correct": true 或 false, "comment": "简短批改说明（30 字以内）" } },
  "overall": "测验总评（80-150 字，先肯定再指出问题）",
  "weak_points": ["需要加强的知识点1", "知识点2"],
  "suggestions": ["具体可执行的改进建议1", "建议2", "建议3"]
}`;
  return [
    { role: "system", content: sys },
    { role: "user", content: user },
  ];
}

export function weeklyReportMessages(input: {
  grade: string;
  profile: StudyProfile | null;
  weekStats: unknown;
}): AIMessage[] {
  const sys = `你是一名高中学习分析师，擅长根据学习数据写出客观、具体、有温度的学习周报。请用简体中文输出 Markdown 正文，不要输出 JSON 或额外解释。`;
  const user = `请根据以下数据为学生撰写一份学习周报。

学生情况：
${JSON.stringify(
  {
    grade: input.grade,
    target: input.profile?.target || "未填写",
    weak_subjects: input.profile?.weakSubjects ?? [],
    daily_minutes_plan: input.profile?.dailyMinutes ?? null,
  },
  null,
  2
)}

本周数据：
${JSON.stringify(input.weekStats, null, 2)}

周报结构（使用 Markdown 二级标题）：
## 本周概览
## 亮点与进步
## 需要关注的问题
## 下周行动建议

要求：
1. 全文 450-700 字；所有结论必须基于数据并引用具体数字（完成率、时长、科目、测验分数等），数据不足时如实说明，不要编造。
2. 建议要具体可执行（例如"每天晚饭后用 20 分钟复盘 3 道数学错题"），结合薄弱科目与错题知识点。
3. 语气积极、鼓励为主，指出问题时同时给出改进办法。
4. 若 isCurrentWeek 为 true，说明"本周尚未结束，统计截至今天"。
5. 直接输出周报正文（从第一个标题开始），不要任何开场白。`;
  return [
    { role: "system", content: sys },
    { role: "user", content: user },
  ];
}

export function mentorAdviceMessages(input: {
  student: { grade: string | null; profile: StudyProfile | null };
  stats: unknown;
  latestReport: string | null;
}): AIMessage[] {
  const sys = `你是一名资深高中班主任兼学习指导专家，擅长帮助家长和老师读懂学生学情，并给出高质量的陪伴与辅导建议。请用简体中文输出 Markdown 正文，不要输出 JSON 或额外解释。`;
  const user = `请基于以下学生数据，为家长或老师撰写一份学情分析与辅导建议。

学生信息：
${JSON.stringify(
  {
    grade: input.student.grade || "高中",
    target: input.student.profile?.target || "未填写",
    subjects: input.student.profile?.subjects ?? [],
    weak_subjects: input.student.profile?.weakSubjects ?? [],
    daily_minutes: input.student.profile?.dailyMinutes ?? null,
    notes: input.student.profile?.notes ?? "",
  },
  null,
  2
)}

近期学习数据：
${JSON.stringify(input.stats, null, 2)}
${input.latestReport ? `\n学生最近一份周报节选：\n${input.latestReport.slice(0, 1500)}\n` : ""}

请按以下结构输出（Markdown 二级标题，全文 500-800 字）：
## 学情速览
## 值得肯定的地方
## 需要重点关注
## 给家长/老师的行动建议

要求：
1. 结论基于数据并引用具体数字；不要编造数据之外的信息，数据不足时如实说明。
2. 行动建议 4-6 条，具体可执行、尊重学生，避免单纯施压或说教。
3. 直接输出正文（从第一个标题开始），不要任何开场白。`;
  return [
    { role: "system", content: sys },
    { role: "user", content: user },
  ];
}
