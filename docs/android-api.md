# 知径 Android 客户端接口文档

> 适用对象：Android 客户端开发
> 后端：Next.js（与网页端共用同一套 `/api/*` 接口，数据存储在服务器端 SQLite）
> 认证方式：**Bearer Token**（登录 / 注册接口返回 `token`，之后每个请求带 `Authorization: Bearer <token>`）
> 更新日期：2026-12-28

---

## 目录

1. [快速开始](#1-快速开始)
2. [基础约定](#2-基础约定)
3. [常量与枚举](#3-常量与枚举)
4. [数据模型](#4-数据模型)
5. [认证接口](#5-认证接口)
6. [学生端接口](#6-学生端接口)
   - [6.1 全局状态与学情总览](#61-全局状态与学情总览)
   - [6.2 学情档案](#62-学情档案)
   - [6.3 学习计划](#63-学习计划)
   - [6.4 学习任务](#64-学习任务)
   - [6.5 每日打卡](#65-每日打卡)
   - [6.6 AI 辅导（流式对话）](#66-ai-辅导流式对话)
   - [6.7 错题本](#67-错题本)
   - [6.8 AI 测验](#68-ai-测验)
   - [6.9 学情报告（AI 周报）](#69-学情报告ai-周报)
7. [家长 / 老师端接口（如 App 需要该角色）](#7-家长--老师端接口如-app-需要该角色)
8. [管理后台接口（App 不需要，仅站长 Web 后台使用）](#8-管理后台接口app-不需要仅站长-web-后台使用)
9. [Android 接入建议（OkHttp / Retrofit）](#9-android-接入建议okhttp--retrofit)
10. [典型用户流程与示例](#10-典型用户流程与示例)
11. [合规与展示要求](#11-合规与展示要求)

---

## 1. 快速开始

- 所有接口路径以 `/api` 开头，完整地址 = `BASE_URL + /api/...`。
- **BASE_URL**
  - 生产环境：部署后的域名（上线后由站长提供，例如 `https://zhijing.example.com`，正式版必须走 HTTPS）。
  - 本地联调（电脑上已运行 `npm run dev` 或 `npm run start`，默认端口 3000）：
    - Android 模拟器访问宿主机：`http://10.0.2.2:3000`
    - 真机与电脑同一 Wi-Fi：`http://<电脑局域网 IP>:3000`（例如 `http://192.168.1.5:3000`）
    - 本地调试允许明文 HTTP，仅限调试阶段；上线必须 HTTPS。
- **登录拿 token**

```http
POST /api/auth/login
Content-Type: application/json

{ "username": "xiaoming", "password": "pass123456" }
```

```json
{
  "ok": true,
  "role": "student",
  "token": "3f9c1a...（64 位小写十六进制）",
  "user": {
    "id": 2,
    "username": "xiaoming",
    "displayName": "小明",
    "role": "student",
    "grade": "高二",
    "inviteCode": "K7M2QX",
    "isAdmin": false
  }
}
```

- **之后每个请求都带**

```http
Authorization: Bearer 3f9c1a...（64 位）
```

- **失败统一返回** `{"error": "中文提示"}`，可以直接展示给用户。

---

## 2. 基础约定

### 2.1 请求格式

| 项目 | 约定 |
| --- | --- |
| 请求体 | JSON，`Content-Type: application/json`；GET / DELETE 无请求体；POST / PATCH / PUT 若无参数传 `{}` |
| 响应体 | JSON（AI 辅导流式接口除外，返回 `text/plain` 纯文本流） |
| 日期字段 | `YYYY-MM-DD` 字符串，按服务器本地日期（北京时间）计算"今天" |
| 时间戳字段 | ISO 8601 UTC 字符串，例如 `2026-12-28T09:30:00.000Z`，展示时转本地时区 |
| 字符编码 | UTF-8 |

### 2.2 认证（Bearer Token）

- `token` 为 64 位小写十六进制字符串，**自登录 / 注册起 30 天有效**。
- App 把 `token` 存到 `EncryptedSharedPreferences` 或 DataStore，不要写入日志。
- 每个接口（包括流式聊天、退出登录）都带 `Authorization: Bearer <token>`。
- 任何接口返回 **401**（`{"error":"请先登录"}`）说明 token 无效或过期：清掉本地 token，跳回登录页重新登录。
- `POST /api/auth/logout` 会删除当前 token 对应的会话；退出后该 token 立即失效。
- 服务端同一账号支持多端同时在线（每次登录生成独立 token / 会话）；App 退出登录不会影响同一账号的网页端会话，反之亦然。
- 后端同时兼容网页端 Cookie（`zj_session`），App **不需要**处理 Cookie / Set-Cookie，也不要依赖 Cookie。

### 2.3 状态码与错误处理

| 状态码 | 含义 | 常见场景 | App 处理建议 |
| --- | --- | --- | --- |
| 200 | 成功 | — | 解析 JSON |
| 400 | 参数校验 / 业务规则不满足 | 用户名格式错误、密码太短、任务标题为空、测验已提交 | 展示 `error` 文案 |
| 401 | 未登录 / token 无效或过期 | `请先登录` | 清 token，跳登录页 |
| 403 | 无权限 / 功能未开放 | 角色不符（`仅学生账号可使用此功能` / `仅家长或老师账号可使用此功能`）、注册关闭（`平台暂未开放注册，请稍后再试`） | 展示 `error` 文案 |
| 404 | 资源不存在 | `对话不存在`、`错题不存在`、`测验不存在`、`任务不存在` | 展示 `error`，返回列表刷新 |
| 429 | AI 每日用量达上限 | `今日 AI 用量已达上限，明天 0 点后自动恢复` | 展示后端返回的提示文案，**不要**展示任何具体额度数字 |
| 502 | AI 上游错误 / 生成失败 | `生成计划失败，请重试`、`AI 生成的题目不足，请重试`、`AI 接口请求过于频繁或额度不足（429），请稍后重试` 等 | 展示 `error`，可提供"重试" |
| 503 | 平台 AI 服务暂未就绪 | `平台 AI 服务暂未就绪，请稍后再试` | 展示 `error`，稍后再试 |

> **重要（商业形态要求）**：普通学生 / 家长端的一切界面**不得展示** AI 配置、接口地址、模型名称、API Key、额度数字、Token 用量等信息。后端对普通用户只提供 `GET /api/ai/status` 的 `{ "configured": boolean }`，其余 AI 配置接口均为管理员专属（普通用户调用返回 403）。

### 2.4 角色限制

- 标注「学生」的接口：仅 `role = "student"` 可调用，否则 403 `仅学生账号可使用此功能`。
- 标注「家长/老师」的接口：仅 `role = "mentor"` 可调用，否则 403 `仅家长或老师账号可使用此功能`。
- 标注「任意已登录」的接口：学生、家长/老师均可调用。
- 角色不匹配时 App 应根据登录返回的 `role` 进入对应界面，一般不会触发 403。

---

## 3. 常量与枚举

App 端可直接内置为枚举 / 常量表（与服务端保持一致）：

### 3.1 科目 `SUBJECTS`（9 门）

```json
["语文", "数学", "英语", "物理", "化学", "生物", "政治", "历史", "地理"]
```

### 3.2 年级 `GRADES`

```json
["高一", "高二", "高三"]
```

### 3.3 错因 `ERROR_REASONS`

```json
["概念不清", "审题不清", "计算失误", "思路错误", "方法不当", "记忆不牢", "其他"]
```

### 3.4 测验难度 `QUIZ_DIFFICULTIES`

```json
["基础", "进阶", "挑战", "混合"]
```

### 3.5 任务类型 `task.type`

| 值 | 中文 | 建议颜色（与网页端一致，可选） |
| --- | --- | --- |
| `learn` | 新知学习 | `#6366f1` |
| `practice` | 练习巩固 | `#0ea5e9` |
| `review` | 复习回顾 | `#10b981` |
| `mistake` | 错题复盘 | `#f59e0b` |

### 3.6 打卡状态 `MOODS`（1–5）

| value | label |
| --- | --- |
| 5 | 状态极佳 |
| 4 | 状态不错 |
| 3 | 状态一般 |
| 2 | 有些疲惫 |
| 1 | 状态很差 |

### 3.7 测验题型 `QuizQuestion.type`

| 值 | 含义 | 作答方式 |
| --- | --- | --- |
| `single_choice` | 单选 | 提交选项字母 `"A"` / `"B"` / `"C"` / `"D"`（`options` 数组按 A、B、C、D 顺序对应） |
| `fill_blank` | 填空 | 提交文本答案 |
| `short_answer` | 简答 | 提交文本答案 |

### 3.8 科目颜色（可选，与网页端一致）

| 科目 | 颜色 |
| --- | --- |
| 语文 | `#f97316` |
| 数学 | `#6366f1` |
| 英语 | `#0ea5e9` |
| 物理 | `#8b5cf6` |
| 化学 | `#10b981` |
| 生物 | `#84cc16` |
| 政治 | `#ef4444` |
| 历史 | `#d97706` |
| 地理 | `#14b8a6` |

---

## 4. 数据模型

以下 TypeScript 定义与接口返回的 JSON 字段一一对应，可直接改写为 Kotlin `data class`（注意可空字段）。

### 4.1 User（`SessionUser`）

```ts
interface User {
  id: number;
  username: string;
  displayName: string;
  role: "student" | "mentor";
  grade: string | null;      // 学生："高一" | "高二" | "高三"；家长/老师：null
  inviteCode: string | null; // 6 位邀请码（学生展示给家长/老师绑定用）
  isAdmin: boolean;          // 是否平台管理员（普通用户恒为 false）
}
```

### 4.2 StudyProfile（学情档案）

```ts
interface StudyProfile {
  subjects: string[];       // 已选科目（SUBJECTS 子集，非空）
  weakSubjects: string[];   // 薄弱科目（subjects 的子集）
  target: string;           // 目标（≤200 字）
  targetDate: string | null;// 目标日期 YYYY-MM-DD，可空
  dailyMinutes: number;     // 每日学习时长（分钟），30–720，默认 180
  daysPerWeek: number;      // 每周学习天数，1–7，默认 6
  notes: string;            // 备注（≤1000 字）
}
```

### 4.3 Plan / PlanPhase / PlanTemplateTask

```ts
interface Plan {
  id: number;
  title: string;
  goal: string;
  overview: string;
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
  status: string;    // "active"
  createdAt: string; // ISO 时间
}

interface PlanPhase {
  id: number;
  idx: number;       // 阶段序号，从 0 开始
  title: string;
  startDate: string;
  endDate: string;
  focus: string;     // 阶段重点
  goals: string[];   // 阶段目标
}

interface PlanTemplateTask {
  id: number;
  weekday: number;      // 1=周一 … 7=周日
  subject: string;
  title: string;
  description: string;
  durationMin: number;
  type: string;         // learn | practice | review | mistake
}
```

### 4.4 Task（学习任务）

```ts
interface Task {
  id: number;
  planId: number | null;          // 计划自动排程的任务有值；手动添加的为 null
  date: string;                   // YYYY-MM-DD
  subject: string;
  title: string;
  description: string;
  durationMin: number;            // 5–300
  type: string;                   // learn | practice | review | mistake
  status: "pending" | "done";
  completedAt: string | null;     // 完成时间 ISO，未完成 null
}
```

### 4.5 ChatSession / ChatMessage

```ts
interface ChatSession {
  id: number;
  title: string;             // 默认"新对话"，发出首条消息后自动改为该消息前 24 个字
  subject: string | null;    // 可选：绑定科目
  createdAt: string;
  updatedAt: string;
  lastMessage?: string;      // 仅列表接口返回：最后一条消息内容
  messageCount?: number;     // 仅列表接口返回：消息条数
}

interface ChatMessage {
  id: number;
  role: "user" | "assistant";
  content: string;           // 可能包含 Markdown、LaTeX 公式（$...$ / $$...$$）及 plot / svg 图形代码块（见 6.6）
  createdAt: string;
}
```

### 4.6 Mistake（错题）

```ts
interface MistakeVariant {
  stem: string;    // 变式题题干
  answer: string;  // 变式题参考答案
}

interface Mistake {
  id: number;
  subject: string;
  question: string;         // 题目（≤4000 字）
  myAnswer: string;         // 我的错误答案（≤2000 字）
  correctAnswer: string;    // 正确答案（≤2000 字）
  analysis: string;         // 解析（≤6000 字）
  errorReason: string;      // ERROR_REASONS 之一，可为 ""
  knowledgePoints: string[];// 知识点（≤8 个）
  variant: MistakeVariant | null;
  level: number;            // 复习等级 0–6
  reviewCount: number;      // 已复习次数
  nextReviewAt: string;     // 下次复习日期 YYYY-MM-DD
  mastered: boolean;        // 是否已掌握
  createdAt: string;
}
```

**复习调度规则**（服务端 `nextReview`）：

- 复习间隔 `REVIEW_INTERVALS = [1, 2, 4, 7, 15, 30]`（天），`MAX_LEVEL = 6`。
- `review_ok`：`level + 1`（上限 6），`nextReviewAt = 今天 + REVIEW_INTERVALS[level-1]`，`level` 到 6 时 `mastered = true`。
- `review_fail`：`level = 0`，`nextReviewAt = 明天`，`mastered = false`。
- 到期错题 = `!mastered && nextReviewAt <= 今天`（`GET /api/mistakes` 的 `today` 字段即服务端"今天"）。

### 4.7 Quiz（测验）

```ts
interface QuizQuestion {
  type: "single_choice" | "fill_blank" | "short_answer";
  stem: string;
  options?: string[];      // 仅 single_choice，按 A/B/C/D 顺序
  answer: string;          // 未提交的测验中会被清空为 ""
  explanation: string;     // 未提交的测验中会被清空为 ""
  knowledgePoint: string;
  difficulty?: string;
}

interface QuizGrade {
  correct: boolean | null; // true 正确 / false 错误 / null 主观题未能自动批改（对照参考答案自评）
  comment?: string;        // 批改评语（主观题）
}

interface QuizResult {
  score: number;           // 0–100 整数（= round(correctCount / total * 100)）
  total: number;           // 题目总数
  correctCount: number;    // 判为正确的题数
  overall: string;         // 总评（AI 或模板生成）
  weakPoints: string[];    // 薄弱知识点（≤6）
  suggestions: string[];   // 学习建议（≤6）
  grades: Record<string, QuizGrade>; // key 为题号下标字符串 "0"…"n-1"
}

interface Quiz {
  id: number;
  subject: string;
  title: string;
  scope: string;           // 考察范围（用户填写，可为 ""）
  difficulty: string;      // 基础 | 进阶 | 挑战 | 混合
  questions: QuizQuestion[];
  status: "open" | "submitted";
  answers: Record<string, string> | null; // 提交后为各题作答，提交前 null
  result: QuizResult | null;
  score: number | null;
  createdAt: string;
  submittedAt: string | null;
}
```

### 4.8 Report（周报）

```ts
interface Report {
  id: number;
  weekStart: string; // 周一日期 YYYY-MM-DD
  content: string;   // Markdown 文本
  createdAt: string;
}
```

### 4.9 StatsOverview（学情总览，`GET /api/stats`）

```ts
interface DayStat {
  date: string;    // YYYY-MM-DD
  label: string;   // "今天" 或 "周一"…"周日"
  minutes: number; // 当天已完成任务总时长
  done: number;    // 当天已完成任务数
  planned: number; // 当天任务总数
}

interface StatsOverview {
  date: string;                    // 服务端今天 YYYY-MM-DD
  hasProfile: boolean;             // 是否已填写学情档案
  profile: StudyProfile | null;
  targetDaysLeft: number | null;   // 距目标日期天数（已过或未设置为 null）
  todayTotal: number;              // 今日任务总数
  todayDone: number;               // 今日已完成数
  todayMinutesPlanned: number;     // 今日计划总时长
  todayMinutesDone: number;        // 今日已完成时长
  todayTasks: Task[];              // 今日任务列表
  checkin: { mood: number; note: string } | null; // 今日打卡
  streak: number;                  // 连续学习天数（当天或昨天有打卡/完成任务即连续）
  last7: DayStat[];                // 最近 7 天（含今天，按时间正序）
  weekMinutes: number;             // 近 7 天已完成总时长（分钟）
  weekCompletion: number;          // 近 7 天完成率百分比整数 0–100
  last7Done: number;               // 近 7 天完成任务数
  last7Total: number;              // 近 7 天任务总数
  subjectMinutes7: { subject: string; minutes: number }[]; // 近 7 天各科已完成时长（降序）
  subjectStats30: { subject: string; total: number; done: number; rate: number }[]; // 近 30 天各科任务 {总数, 完成数, 完成率%}
  mistakesTotal: number;           // 错题总数
  mistakesDue: number;             // 今日到期需复习数
  mistakesMastered: number;        // 已掌握数
  mistakesBySubject: { subject: string; count: number }[]; // 各科错题数（降序）
  topKnowledge: { name: string; count: number }[];          // 高频知识点 Top8
  dueMistakes: { id: number; subject: string; question: string; knowledgePoints: string[] }[]; // 今日到期错题（最多 5 条）
  quizCount: number;               // 已提交测验数
  quizAvg: number | null;          // 最近 10 次测验平均分（0–100 整数），无则 null
  recentQuizzes: { id: number; title: string; subject: string; score: number; submittedAt: string }[]; // 最近 5 次（倒序）
  reports: { id: number; weekStart: string; createdAt: string }[]; // 最近 8 份周报（按 weekStart 倒序）
  recentScores: { label: string; score: number }[]; // 最近 6 次测验趋势（按时间正序，label 如 "12/28"）
}
```

### 4.10 MentorStudentSummary / MentorStudentDetail

```ts
interface MentorNote {
  id: number;
  content: string;
  createdAt: string;
}

interface MentorStudentSummary {
  id: number;
  displayName: string;
  grade: string | null;
  linkedAt: string;
  stats: StatsOverview;
}

interface MentorStudentDetail {
  student: { id: number; displayName: string; grade: string | null; username: string };
  stats: StatsOverview;
  reports: Report[];       // 最近 4 份周报
  quizHistory: { id: number; title: string; subject: string; score: number; submittedAt: string }[]; // 最近 8 次已提交测验
  adviceNotes: MentorNote[]; // 最近 6 条辅导建议
}
```

---

## 5. 认证接口

### 5.1 登录 `POST /api/auth/login`

无需认证。

**请求体**

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `username` | string | 是 | 用户名 |
| `password` | string | 是 | 密码 |

```json
{ "username": "xiaoming", "password": "pass123456" }
```

**成功响应 200**

```json
{
  "ok": true,
  "role": "student",
  "token": "3f9c1a2b...（64 位小写十六进制）",
  "user": {
    "id": 2,
    "username": "xiaoming",
    "displayName": "小明",
    "role": "student",
    "grade": "高二",
    "inviteCode": "K7M2QX",
    "isAdmin": false
  }
}
```

- `token`：保存到本地，后续请求放 `Authorization: Bearer <token>`。有效期 30 天。
- `user`：当前登录用户信息，可直接用于首页展示。
- 响应同时会带 `Set-Cookie: zj_session=...`（供网页端使用），App 忽略即可。

**错误**

| 状态码 | error |
| --- | --- |
| 400 | `请输入用户名和密码` |
| 401 | `用户名或密码错误` |
| 429 | `登录失败次数过多，请 N 分钟后再试` |

- 失败限流：同一 IP 对同一账号 15 分钟内连续输错 5 次后暂时锁定（期间正确密码也返回 429），等待窗口过期或登录成功后计数清零；同一网络下的其他账号不受影响。App 收到 429 时直接展示 `error` 文案即可。

### 5.2 注册 `POST /api/auth/register`

无需认证。**注意：平台可能关闭公开注册（内测模式），关闭时返回 403 `平台暂未开放注册，请稍后再试`；内测账号由站长在后台统一发放（用户名 + 初始密码）。** App 注册页应能友好展示该 403 提示（例如提示"当前仅支持内测账号登录"）。

**请求体**

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `username` | string | 是 | 3–20 位字母、数字、下划线或中文 |
| `password` | string | 是 | 6–100 位 |
| `role` | string | 否 | `"student"`（默认）或 `"mentor"` |
| `displayName` | string | 否 | 昵称，≤20 字，默认同用户名 |
| `grade` | string | 否 | `GRADES` 之一，默认 `"高一"`；仅学生有效，家长/老师会被置为 null |

```json
{ "username": "xiaohong", "password": "pass123456", "role": "student", "displayName": "小红", "grade": "高二" }
```

**成功响应 200**

```json
{
  "ok": true,
  "role": "student",
  "isAdmin": false,
  "token": "8d2e...（64 位小写十六进制）",
  "user": {
    "id": 5,
    "username": "xiaohong",
    "displayName": "小红",
    "role": "student",
    "grade": "高二",
    "inviteCode": "W3K9PA",
    "isAdmin": false
  }
}
```

- 注册成功即已登录，直接保存 `token` 使用；`isAdmin` 仅表示是否为平台首位管理员（普通注册恒为 false，App 忽略即可）。

**错误**

| 状态码 | error |
| --- | --- |
| 403 | `平台暂未开放注册，请稍后再试` |
| 400 | `用户名需为 3-20 位字母、数字、下划线或中文` / `密码至少需要 6 位` / `密码过长` / `昵称不能超过 20 个字` / `该用户名已被注册` |

### 5.3 获取当前用户 `GET /api/auth/me`

任意已登录。

**成功响应 200**

```json
{
  "user": {
    "id": 2,
    "username": "xiaoming",
    "displayName": "小明",
    "role": "student",
    "grade": "高二",
    "inviteCode": "K7M2QX",
    "isAdmin": false
  }
}
```

- 可用于 App 启动时校验本地 token 是否仍有效：200 → 直接进主页；401 → 重新登录。

### 5.4 修改昵称 `PATCH /api/auth/me`

任意已登录。

**请求体**：`{ "displayName": "小明同学" }`（1–20 字）

**成功响应 200**：`{ "ok": true, "displayName": "小明同学" }`

**错误**：400 `昵称需为 1-20 个字`

### 5.5 退出登录 `POST /api/auth/logout`

任意已登录（请求体传 `{}` 或空）。

**成功响应 200**：`{ "ok": true }` — 服务端删除当前 Bearer token 对应会话，之后该 token 再请求会返回 401。App 同时清掉本地 token 与用户信息。

---

## 6. 学生端接口

> 以下接口除特别说明外均要求 **学生** 账号（`role = "student"`），请求需带 Bearer Token。未登录返回 401 `请先登录`，非学生返回 403 `仅学生账号可使用此功能`。

### 6.1 全局状态与学情总览

#### `GET /api/ai/status` — 平台 AI 服务是否就绪

任意已登录（学生 / 家长 / 老师均可）。

**成功响应 200**

```json
{ "configured": true }
```

- 只返回布尔值，不泄露任何配置。`configured = false` 时，App 可将 AI 相关入口置灰并提示"平台 AI 服务暂未就绪，请稍后再试"；即使不处理，各 AI 接口也会返回 503 及同样文案。

#### `GET /api/stats` — 学情总览（首页一次拿全）

**成功响应 200**：`{ "stats": StatsOverview }`（字段见 [4.9](#49-statsoverview学情总览get-apistats)）。

- 首页（学习概览）所需数据全部来自此接口：今日任务、打卡、连续天数、近 7 天、学科分布、错题提醒、测验成绩、周报列表等。
- 新用户无档案时 `hasProfile = false`、`profile = null`，App 可引导去填写学情档案。

### 6.2 学情档案

#### `GET /api/profile` — 读取学情档案

**成功响应 200**：`{ "profile": StudyProfile | null }`（未填写时 `null`）。

#### `PUT /api/profile` — 保存学情档案

**注意：整体替换**，未传字段会按默认值处理（`dailyMinutes` 默认 180、`daysPerWeek` 默认 6 等），建议每次提交完整档案对象。

**请求体**（`StudyProfile`）

```json
{
  "subjects": ["语文", "数学", "英语", "物理"],
  "weakSubjects": ["数学"],
  "target": "冲刺一本线",
  "targetDate": "2027-06-07",
  "dailyMinutes": 180,
  "daysPerWeek": 6,
  "notes": "周末上午学习效率高"
}
```

服务端归一化规则：

| 字段 | 规则 |
| --- | --- |
| `subjects` | 仅保留 `SUBJECTS` 中存在的值并去重；**不能为空** |
| `weakSubjects` | 仅保留同时出现在 `subjects` 中的值并去重 |
| `target` | trim，≤200 字 |
| `targetDate` | 合法 `YYYY-MM-DD` 才保留，否则 `null` |
| `dailyMinutes` | 取整并限制在 30–720；缺省 / 0 按 180 |
| `daysPerWeek` | 取整并限制在 1–7；缺省 / 0 按 6 |
| `notes` | trim，≤1000 字 |

**成功响应 200**：`{ "ok": true, "profile": StudyProfile }`（返回归一化后的档案）

**错误**：400 `请至少选择一门科目`

### 6.3 学习计划

#### `GET /api/plans/current` — 当前计划（含未来 14 天已排程任务）

**成功响应 200**（无计划时）：

```json
{ "plan": null, "phases": [], "templates": [], "tasks": [] }
```

**成功响应 200**（有计划时）：

```json
{
  "plan": {
    "id": 1,
    "title": "高二期末冲刺计划",
    "goal": "冲刺一本线",
    "overview": "…",
    "startDate": "2026-12-28",
    "endDate": "2027-01-24",
    "status": "active",
    "createdAt": "2026-12-28T09:30:00.000Z"
  },
  "phases": [
    {
      "id": 1,
      "idx": 0,
      "title": "夯实基础",
      "startDate": "2026-12-28",
      "endDate": "2027-01-10",
      "focus": "梳理核心概念",
      "goals": ["完成数学函数专题", "英语词汇过一遍"]
    }
  ],
  "templates": [
    {
      "id": 1,
      "weekday": 1,
      "subject": "数学",
      "title": "函数单调性练习",
      "description": "…",
      "durationMin": 40,
      "type": "practice"
    }
  ],
  "tasks": [ /* 今天起 14 天内的已排程任务 Task[] */ ]
}
```

- 服务端会按「每周模板」自动把任务排到今天起 13 天内（`ensurePlanMaterialized`），`tasks` 为今天 ~ min(今天+13 天, 计划结束日) 的任务。

#### `POST /api/plans/generate` — 生成 / 重新生成学习计划（AI，耗时约 10–60 秒）

- 若请求体传了 `subjects` 数组，则先把请求体合并进已保存档案并保存；否则直接使用已保存档案。
- AI 生成后保存为新计划并重新排程（**不影响手动添加的任务**，手动任务 `planId = null` 保留）。
- **建议客户端读超时 ≥ 180 秒**；期间展示生成中动画。

**请求体**：`{}`（使用已有档案），或完整/部分档案字段（会先保存档案）：

```json
{
  "subjects": ["语文", "数学", "英语", "物理"],
  "weakSubjects": ["数学"],
  "target": "冲刺一本线",
  "targetDate": "2027-06-07",
  "dailyMinutes": 180,
  "daysPerWeek": 6,
  "notes": ""
}
```

**成功响应 200**：`{ "ok": true, "plan": Plan, "phases": PlanPhase[], "templates": PlanTemplateTask[], "tasks": Task[] }`

**错误**

| 状态码 | error |
| --- | --- |
| 400 | `请至少选择一门科目`（传了空 subjects）或 `请先完善学习档案（至少选择一门科目）`（没档案且未传 subjects） |
| 429 | `今日 AI 用量已达上限，明天 0 点后自动恢复` |
| 503 | `平台 AI 服务暂未就绪，请稍后再试` |
| 502 | AI 失败：`AI 服务响应超时，请稍后重试` / `AI 返回内容不是有效的 JSON，请重试` / `生成计划失败，请重试` 等（直接展示 `error`） |

#### `POST /api/plans/extend` — 补充排程（把计划任务继续往后排到 14 天内）

**请求体**：`{}`（无参数）

**成功响应 200**

```json
{ "ok": true, "materializedUntil": "2027-01-10" }
```

无计划时：`{ "ok": false, "materializedUntil": null }`

- 当用户浏览计划页超过已排程日期、或计划页下拉刷新时可调用，确保任务已生成。

### 6.4 学习任务

#### `GET /api/tasks?from=YYYY-MM-DD&to=YYYY-MM-DD` — 按日期范围查询任务

| 查询参数 | 必填 | 说明 |
| --- | --- | --- |
| `from` | 否 | 开始日期，默认今天 |
| `to` | 否 | 结束日期，默认等于 `from`；若早于 `from` 则按 `from` 处理 |

**成功响应 200**：`{ "tasks": Task[] }`（按 `date` 升序、`id` 升序）

- 例：`GET /api/tasks?from=2026-12-28&to=2027-01-03` 取一周任务。

#### `POST /api/tasks` — 手动添加任务

**请求体**

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `subject` | string | 是 | `SUBJECTS` 之一 |
| `title` | string | 是 | 标题，≤80 字 |
| `date` | string | 否 | `YYYY-MM-DD`，缺省 / 非法为今天 |
| `description` | string | 否 | 描述，≤300 字，默认 `""` |
| `durationMin` | number | 否 | 5–300，默认 30（越界自动截断） |
| `type` | string | 否 | `learn` / `practice` / `review` / `mistake`，默认 `learn` |

```json
{ "date": "2026-12-29", "subject": "数学", "title": "错题复盘：三角函数", "description": "", "durationMin": 45, "type": "mistake" }
```

**成功响应 200**：`{ "ok": true, "task": Task }`

**错误**：400 `请选择有效的科目` / `请填写任务标题`

#### `PATCH /api/tasks/{id}` — 更新任务（标记完成 / 修改内容）

**请求体**（可只传要改的字段，至少传一个）：

| 字段 | 说明 |
| --- | --- |
| `status` | `"done"`（完成，写入 `completedAt`）或 `"pending"`（取消完成，`completedAt` 置 null） |
| `title` | 新标题（非空） |
| `description` | 新描述 |
| `durationMin` | 5–300 |
| `date` | 新日期 `YYYY-MM-DD` |
| `subject` | `SUBJECTS` 之一 |
| `type` | `learn` / `practice` / `review` / `mistake` |

```json
{ "status": "done" }
```

**成功响应 200**：`{ "ok": true, "task": Task }`

**错误**：404 `任务不存在`；400 `没有需要更新的内容`

#### `DELETE /api/tasks/{id}` — 删除任务

**成功响应 200**：`{ "ok": true }`

**错误**：404 `任务不存在`

### 6.5 每日打卡

#### `POST /api/checkins` — 提交 / 更新今日打卡

同一用户同一天只保留一条，重复提交会覆盖（upsert）。

**请求体**

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `mood` | number | 是 | 1–5 的整数（见 `MOODS`） |
| `note` | string | 否 | 备注，≤500 字，默认 `""` |

```json
{ "mood": 4, "note": "今天效率不错，数学函数基本搞懂了" }
```

**成功响应 200**：`{ "ok": true }`

**错误**：400 `学习状态评分需为 1-5 的整数`

- 打卡后重新拉 `GET /api/stats`，其中 `checkin` 字段即为今日打卡记录。

### 6.6 AI 辅导（流式对话）

#### `GET /api/chats` — 会话列表

**成功响应 200**

```json
{
  "sessions": [
    {
      "id": 12,
      "title": "怎么理解函数单调性",
      "subject": "数学",
      "createdAt": "2026-12-28T09:00:00.000Z",
      "updatedAt": "2026-12-28T09:05:00.000Z",
      "messageCount": 4,
      "lastMessage": "可以从导数符号来判断……"
    }
  ]
}
```

- 按 `updatedAt` 倒序；`lastMessage` / `messageCount` 可能为 `null` / `0`（空会话）。

#### `POST /api/chats` — 新建会话

**请求体**：`{ "subject": "数学" }`（`subject` 可选，非 `SUBJECTS` 则忽略为 `null`）

**成功响应 200**：`{ "ok": true, "id": 12 }`

#### `GET /api/chats/{id}` — 会话详情与消息

**成功响应 200**

```json
{
  "session": { "id": 12, "title": "怎么理解函数单调性", "subject": "数学", "createdAt": "…", "updatedAt": "…" },
  "messages": [
    { "id": 1, "role": "user", "content": "怎么理解函数单调性？", "createdAt": "…" },
    { "id": 2, "role": "assistant", "content": "函数单调性可以这样理解……", "createdAt": "…" }
  ]
}
```

- `messages` 按时间正序。**错误**：404 `对话不存在`

#### `DELETE /api/chats/{id}` — 删除会话（连同消息）

**成功响应 200**：`{ "ok": true }`；**错误**：404 `对话不存在`

#### `POST /api/chats/{id}/messages` — 发送消息并获取 AI 回复（流式）

**请求体**：`{ "content": "今天学函数单调性，有点懵" }`（trim 后非空，≤4000 字）

**成功时**：返回 `200`，响应头：

```
Content-Type: text/plain; charset=utf-8
Cache-Control: no-cache, no-transform
X-Accel-Buffering: no
```

响应体是 **HTTP chunked 纯文本流**（不是 JSON、不是 SSE）：AI 每生成一段就推送一段原始文本（UTF-8），客户端把收到的所有文本按顺序拼接即为完整回复。回复内容可能包含 Markdown 语法和 LaTeX 公式（`$...$`、`$$...$$`），建议用 Markdown + 公式渲染组件展示；部分回复还会包含 `plot`（函数图像）和 `svg`（受力分析图等示意图）图形代码块，格式与渲染方式见下文「[辅导回复中的图形代码块（plot / svg）](#辅导回复中的图形代码块plot--svg)」。

**流式请求的行为细节（请在 App 端按此处理）：**

1. **流开始前的错误**（返回非 200 + JSON `{"error": "..."}`，正常按状态码处理）：
   - 404 `对话不存在`
   - 400 `消息内容不能为空` / `消息过长，请分段发送`
   - 503 `平台 AI 服务暂未就绪，请稍后再试`
   - 429 `今日 AI 用量已达上限，明天 0 点后自动恢复`
2. 用户消息在开始生成**之前**就写入数据库；助手回复在流结束后**整体**写入数据库（只有成功生成的内容才会入库）。
3. 会话标题：若当前标题仍为 `"新对话"`，服务端自动改为本条消息前 24 个字（压缩空白），所以发送首条消息后请刷新会话列表 / 更新标题。
4. 上下文：服务端自动带上该会话最近 20 条消息 + 学生学情档案（年级、科目、薄弱科目等），客户端无需拼接历史。
5. **流中途出错**（HTTP 状态已经是 200，AI 生成一半失败）时，服务端会在流末尾追加提示文本：
   - 还没有任何内容时：`[错误] <原因>`（例如 `[错误] AI 服务响应超时，请稍后重试`）
   - 已有部分内容时：`\n\n> 生成中断：<原因>`
   - App 可以原样展示（Markdown 引用块会显示为提示），或检测 `生成中断：` / `[错误]` 做提示。
6. 超时建议：流式接口 OkHttp `readTimeout` 设 ≥ 120 秒（按分片到达间隔计时），`callTimeout` 不设或 ≥ 300 秒；配置普通请求超时 15 秒左右即可（生成类接口见各节说明）。

**Kotlin（OkHttp）流式读取示例**

```kotlin
val body = """{"content":"${content.replace("\\", "\\\\").replace("\"", "\\\"")}"}"""
    .toRequestBody("application/json".toMediaType())
val req = Request.Builder()
    .url("$BASE_URL/api/chats/$chatId/messages")
    .header("Authorization", "Bearer $token")
    .post(body)
    .build()

client.newCall(req).enqueue(object : Callback {
    override fun onFailure(call: Call, e: IOException) {
        // 网络异常：提示重试
    }
    override fun onResponse(call: Call, response: Response) {
        if (!response.isSuccessful) {
            val errJson = response.body?.string().orEmpty()
            // 解析 {"error":"..."} 并展示（401/403/404/429/503 等）
            return
        }
        response.body?.source()?.use { source ->
            val buf = Buffer()
            while (true) {
                val read = source.read(buf, 8192) // 阻塞等待下一个数据分片
                if (read == -1L) break
                val delta = buf.readUtf8()       // 新增文本，直接追加到 UI
                runOnUiThread { appendToReply(delta) }
            }
        }
    }
})
```

#### 辅导回复中的图形代码块（plot / svg）

AI 辅导回复除 Markdown 与 LaTeX 外，还可能出现两类**图形代码块**：系统提示词约定 AI 在讲解函数图像、受力分析、几何/电路/运动示意图等确实需要看图的内容时生成，不是每条回复都有，每次回复最多约 2 个。服务端不做转换——代码块原样存在于流式文本、数据库和历史消息（`GET /api/chats/{id}`）中，由 App 解析并渲染成图。

**1. `plot` —— 数学函数图像（可交互）**

````markdown
```plot
{"expr":"a*x^2 + b*x + c","params":{"a":{"value":1,"min":-5,"max":5,"step":0.1},"b":{"value":-2,"min":-5,"max":5,"step":0.1},"c":{"value":1,"min":-5,"max":5,"step":0.1}},"xmin":-6,"xmax":6,"ymin":-6,"ymax":10,"points":[[1,0,"顶点 (1, 0)"]]}
```
````

代码块内容是**单行 JSON 对象**，字段如下（未知字段请忽略）：

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `expr` | string \| string[] | 是 | 函数表达式，自变量为 `x`。多条曲线时为字符串数组，如 `["x^2","2*x"]`，客户端统一按数组处理。运算：`+ - * / ^` 与括号；函数：`sin cos tan asin acos atan sqrt abs exp ln lg`（`ln` 为自然对数，`lg` 为以 10 为底）；常数：`pi`、`e`。AI 会显式写出乘号（`2*x` 而非 `2x`）。 |
| `params` | object | 否 | 可调参数（滑块）。键名与 `expr` 中的字母一致，值为 `{ "value": 初值, "min": 最小, "max": 最大, "step": 步长 }`。有 `params` 时建议显示滑块，拖动时实时重算并重绘。 |
| `xmin` / `xmax` | number | 否 | x 轴显示范围；缺省按 `-10`～`10`。 |
| `ymin` / `ymax` | number | 否 | y 轴显示范围；缺省时客户端按采样结果自适应。 |
| `points` | array | 否 | 标注点列表，每项 `[x, y, 标签?]`，如 `[[1,0,"顶点 (1, 0)"]]`，在图上画点并标文字。 |

渲染建议：

- 用 WebView + 现成绘图库（如 JSXGraph、function-plot）或 Canvas 自绘；至少画出坐标轴、刻度与网格。
- 多条曲线用不同颜色；采样时遇到无定义点（除零、负数开方等，结果为 NaN / Infinity）要断开不连线。
- 交互（推荐）：拖动平移、双指缩放；`params` 滑块变化时曲线与 `points` 同步重绘，适合讲"参数对图像的影响"这类题。
- 解析失败（JSON 非法等）时退回按普通代码文本展示，不要崩溃或丢弃内容。

**2. `svg` —— 物理受力分析图及其他示意图（静态）**

````markdown
```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 280">
  <defs>
    <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto">
      <path d="M0,0 L10,5 L0,10 z" fill="#dc2626"/>
    </marker>
  </defs>
  <!-- 物体、受力箭头、标注文字等 -->
  <line x1="200" y1="150" x2="200" y2="60" stroke="#dc2626" stroke-width="2" marker-end="url(#arrow)"/>
  <text x="208" y="72" font-size="15" fill="#dc2626">N</text>
</svg>
```
````

- 代码块内容是一段**完整、自包含**的 `<svg xmlns="http://www.w3.org/2000/svg" viewBox="…">…</svg>`，只用基本图形元素（`line` `rect` `circle` `ellipse` `polygon` `polyline` `path` `text` `g` `defs` `marker`）；系统提示词已要求不出现 `<script>`、`<image>`、`<foreignObject>`、外链资源或外部字体。
- 渲染：在 WebView 里套一层 HTML 显示即可，例如 `webView.loadDataWithBaseURL(null, "<html><body style='margin:0;background:#fff'>" + svg + "</body></html>", "text/html", "utf-8", null)`，并给 `svg` 加样式 `svg{width:100%;height:auto;display:block}`；**建议关闭 WebView 的 JavaScript 和网络加载**（静态 SVG 不需要）。
- 浅色背景可避免深色模式下描边/文字看不清；SVG 自带 `viewBox`，宽度跟随容器即可自适应高度。
- 受力图里的字母（`G`、`N`、`f`、`F₁` 等）就在 SVG 的 `<text>` 中，App 无需解析物理含义。

**解析与流式处理：**

1. 按 Markdown 围栏代码块解析：语言标记为小写 `plot` / `svg` 的代码块交给图形组件渲染；其他语言标记的代码块照常按代码展示。
2. 流式输出时代码块是逐字到达的：闭合的 ```` ``` ```` 出现前不要渲染半截图形（可先按普通文本显示代码，闭合后替换为图形）；已闭合的代码块在后续增量到达时保持不变。
3. 历史消息（`GET /api/chats/{id}`）里是最终完整文本，用同一套解析逻辑；没有这两类代码块的旧消息照常按 Markdown + LaTeX 渲染。
4. 回复中途出错（末尾追加 `生成中断：…` 或 `[错误] …`）时，未闭合的图形代码块按普通文本展示即可。

### 6.7 错题本

#### `GET /api/mistakes` — 错题列表

**成功响应 200**

```json
{ "mistakes": [ /* Mistake[]，按创建时间倒序 */ ], "today": "2026-12-28" }
```

- `today` 为服务端"今天"，用于判断哪些错题到期（`!mastered && nextReviewAt <= today`）。

#### `POST /api/mistakes/ocr` — 拍照 / 图库识别题目（OCR，生成错题）

把学生拍摄或从相册选择的题目图片识别成文字，用于在「添加错题」时自动生成题目内容。

- **不会写库**：识别结果由客户端填入新增错题表单，用户核对、修改后调用 `POST /api/mistakes` 保存；拿到 `question` 后也可以接着调用 `POST /api/mistakes/analyze` 补全错因、解析、知识点和变式题。
- 走平台统一 AI 服务，计入用户每日 AI 用量；429 / 503 同 AI 通用错误（见 2.3）。
- 正常 2～5 秒返回（服务端等待 AI 最长约 180 秒）；请求体比普通接口大，客户端读超时建议 ≥ 60 秒。

**请求体**

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `image` | string | 是 | 题目图片的 Base64。可带 `data:image/jpeg;base64,` 前缀，不带前缀时按 `image/jpeg` 处理。支持 JPG / JPEG / PNG / WebP；Base64 长度 ≤ 6,000,000 字符（解码后约 4.5MB），超出见下表错误码 |

- **客户端压缩建议**：拍完 / 选完图后先压缩再上传——长边缩放到 ≤ 1280 像素、JPEG 质量 80（通常 100～400KB）：题目仍清晰，上传快、识别快、AI 消耗也更少。Base64 用标准编码（Android `Base64.NO_WRAP`）。
- 识别使用平台已配置的混元模型（本身支持图片输入），客户端不需要也不应该配置任何 AI 参数。

```json
{
  "image": "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD..."
}
```

**成功响应 200**

```json
{
  "ok": true,
  "subject": "数学",
  "question": "7. 已知函数 $f(x)=x^2-4x+3$，求 $f(x)$ 在区间 $[0,3]$ 上的最大值和最小值。"
}
```

- `question`：识别出的题目文字（≤4000 字），公式用 LaTeX（`$...$` / `$$...$$`，与聊天回复一致，可直接交给 Markdown + LaTeX 渲染）；图片里有多道题时以空行分隔，保留题号。
- `subject`：AI 推测的科目（`SUBJECTS` 之一，用于预选科目选择器）；判断不了时为 `""`，客户端应让用户自行选择。
- 只做文字识别，不解题；看不清的字以 `□` 占位；图片里没有题目时返回 400 `未能识别出题目文字，请换一张更清晰的图片重试`。

**错误**

| HTTP | `error` | 说明 |
| --- | --- | --- |
| 400 | `请上传题目图片` | `image` 为空 |
| 400 | `仅支持 JPG、PNG、WebP 格式的图片` | 不支持的图片格式 |
| 400 | `图片数据格式不正确` | 不是合法的 Base64 |
| 400 | `图片过大，请压缩后再试` | 超过大小上限 |
| 400 | `未能识别出题目文字，请换一张更清晰的图片重试` | 图片里没有识别到题目 |
| 401 / 403 | 同通用错误 | 未登录 / 非学生账号 |
| 429 / 503 | 同 AI 通用错误 | 含 `今日 AI 用量已达上限，明天 0 点后自动恢复` |
| 502 | `AI 识别失败，请重试` 等 | AI 调用异常兜底 |

**「添加错题」页客户端建议（拍照 / 图库）**

- 入口：在「添加错题」页题目输入框上方放「拍照识别」「从相册选择」两个按钮。
- 拍照：`ActivityResultContracts.TakePicture`（拍照到 FileProvider 临时文件，清晰度比缩略图高）；相册：`ActivityResultContracts.PickVisualMedia`（系统照片选择器，Android 13+ 无需存储权限；低版本可退回 `GetContent`）。
- 流程：选图 → 压缩（长边 ≤ 1280、JPEG 80）→ 显示图片预览与"识别中…"加载态（按钮防抖，避免重复上传消耗用量）→ `POST /api/mistakes/ocr` → 把 `question` 填入题目输入框、`subject` 预选到科目选择器 → 用户核对、修改后正常保存（`POST /api/mistakes`，可先点「AI 分析」走 `POST /api/mistakes/analyze`）。
- 失败处理：保留原图，提示错误文案并允许「重新拍照 / 重新选图」或直接手动输入；不要因为识别失败丢掉用户已填的其他字段。
- 图片只随本次请求发送，服务端不保存；预览展示本地压缩后的图片即可。

#### `POST /api/mistakes` — 手动新增错题

**请求体**

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `subject` | string | 是 | `SUBJECTS` 之一 |
| `question` | string | 是 | 题目，≤4000 字 |
| `myAnswer` | string | 否 | 我的答案，≤2000 字 |
| `correctAnswer` | string | 否 | 正确答案，≤2000 字 |
| `analysis` | string | 否 | 解析，≤6000 字 |
| `errorReason` | string | 否 | `ERROR_REASONS` 之一，非法 / 缺省为 `""` |
| `knowledgePoints` | string[] | 否 | 知识点，自动 trim 去空，最多取前 8 个 |
| `variant` | object \| null | 否 | `{ "stem": "变式题题干", "answer": "参考答案" }`；`stem` 非空才生效 |

```json
{
  "subject": "数学",
  "question": "已知 f(x)=x²-4x+3，求 f(x) 在 [0,3] 上的最大值。",
  "myAnswer": "3",
  "correctAnswer": "4",
  "analysis": "配方得 f(x)=(x-2)²-1，在 x=0 时取最大值 3……注意区间端点。",
  "errorReason": "计算失误",
  "knowledgePoints": ["二次函数最值", "闭区间最值"],
  "variant": { "stem": "求 f(x)=x²-4x+3 在 [-1,2] 上的最小值。", "answer": "-1" }
}
```

**成功响应 200**：`{ "ok": true, "mistake": Mistake }`（新错题 `level=0`、`reviewCount=0`、`nextReviewAt=今天`、`mastered=false`，即立即进入待复习）

**错误**：400 `请选择有效的科目` / `请填写题目内容`

#### `POST /api/mistakes/analyze` — AI 分析错题（错因、解析、知识点、变式题）

- AI 调用，**建议客户端读超时 ≥ 180 秒**。
- 不会写库；返回结果后由客户端填入表单，由用户确认后调用 `POST /api/mistakes` 保存（也可直接用返回的 `variant` 等字段）。

**请求体**

```json
{
  "subject": "数学",
  "question": "已知 f(x)=x²-4x+3，求 f(x) 在 [0,3] 上的最大值。",
  "myAnswer": "3",
  "correctAnswer": "4"
}
```

**成功响应 200**

```json
{
  "ok": true,
  "result": {
    "errorReason": "计算失误",
    "analysis": "配方得 f(x)=(x-2)²-1……",
    "knowledgePoints": ["二次函数最值", "闭区间最值"],
    "variant": { "stem": "求 f(x)=x²-4x+3 在 [-1,2] 上的最小值。", "answer": "-1" }
  }
}
```

- `errorReason` 为 `ERROR_REASONS` 之一（AI 没给出时为 `"其他"`）；`variant` 可能为 `null`。

**错误**：400 `请选择有效的科目` / `请先填写题目内容`；429 / 503 / 502 同 AI 通用错误；AI 失败兜底 502 `AI 分析失败，请重试`

#### `PATCH /api/mistakes/{id}` — 错题操作

**请求体**：`{ "action": "review_ok" | "review_fail" | "master" | "unmaster" }`

| action | 含义 | 效果 |
| --- | --- | --- |
| `review_ok` | 复习通过 | 按遗忘曲线升一级，`nextReviewAt` 后移，升满 6 级自动 `mastered=true` |
| `review_fail` | 复习未通过 | 回到 0 级，`nextReviewAt=明天`，`mastered=false` |
| `master` | 手动标记已掌握 | `mastered=true`（等级、下次复习日不变） |
| `unmaster` | 取消已掌握 | `mastered=false`，`level=0`，`nextReviewAt=今天`（重新进入待复习） |

**成功响应 200**：`{ "ok": true, "mistake": Mistake }`（更新后的错题）

**错误**：404 `错题不存在`；400 `不支持的操作`

#### `DELETE /api/mistakes/{id}` — 删除错题

**成功响应 200**：`{ "ok": true }`；**错误**：404 `错题不存在`

### 6.8 AI 测验

#### `GET /api/quizzes` — 测验列表

**成功响应 200**

```json
{
  "quizzes": [
    {
      "id": 7,
      "subject": "数学",
      "title": "二次函数专项测验",
      "scope": "二次函数图像与最值",
      "difficulty": "进阶",
      "status": "submitted",
      "score": 80,
      "createdAt": "2026-12-28T08:00:00.000Z",
      "submittedAt": "2026-12-28T08:20:00.000Z",
      "questionCount": 5
    }
  ]
}
```

- 按创建时间倒序；`status="open"` 时 `score` / `submittedAt` 为 `null`。

#### `POST /api/quizzes/generate` — AI 生成测验（耗时约 10–60 秒，建议读超时 ≥ 180 秒）

**请求体**

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `subject` | string | 是 | `SUBJECTS` 之一 |
| `scope` | string | 否 | 考察范围，≤100 字，可为 `""` |
| `count` | number | 否 | 题量 3–10，默认 5（越界自动截断） |
| `difficulty` | string | 否 | `QUIZ_DIFFICULTIES` 之一，默认 `"混合"` |

```json
{ "subject": "数学", "scope": "二次函数图像与最值", "count": 5, "difficulty": "进阶" }
```

**成功响应 200**：`{ "ok": true, "id": 7 }` — 之后调用 `GET /api/quizzes/7` 获取题目。

**错误**：400 `请选择有效的科目`；502 `AI 生成的题目不足，请重试` / `生成测验失败，请重试`；429 / 503 同 AI 通用错误

#### `GET /api/quizzes/{id}` — 测验详情

**成功响应 200**：`{ "quiz": Quiz }`

- **未提交（`status="open"`）时，服务端会把每道题的 `answer` 与 `explanation` 置为空字符串 `""`**（防作弊）；提交后再次获取会返回完整题目、答案、解析以及 `answers`、`result`、`score`、`submittedAt`。
- `single_choice` 题的 `options` 按 `A`、`B`、`C`、`D` 顺序对应。

**错误**：404 `测验不存在`

#### `POST /api/quizzes/{id}/submit` — 提交并批改（可能调用 AI，建议读超时 ≥ 180 秒）

**请求体**

```json
{
  "answers": {
    "0": "B",
    "1": "4",
    "2": "因为对称轴是 x=2，所以……",
    "3": ""
  }
}
```

- `answers` 的 key 为题号下标字符串 `"0"` … `"n-1"`；未作答的题可不传或传 `""`（按错误计）。
- `single_choice` 传选项字母（`"A"`–`"D"`，取首字母大写比较）；`fill_blank` 传文本（服务端做去空白、全半角、标点归一化后比较，支持 `/` 或 `或` 分隔的多个答案）；`short_answer` 及不确定的填空由 AI 批改。

**成功响应 200**

```json
{
  "ok": true,
  "result": {
    "score": 67,
    "total": 3,
    "correctCount": 2,
    "overall": "本次测验共 3 题，答对 2 题，另有 1 题请对照参考答案自评。",
    "weakPoints": ["二次函数最值"],
    "suggestions": ["对照解析逐题订正，把错题加入错题本并按时复习", "……"],
    "grades": {
      "0": { "correct": true },
      "1": { "correct": true },
      "2": { "correct": null, "comment": "参考答案见解析，请自行对照" }
    }
  }
}
```

- `grades[i].correct`：`true` 正确 / `false` 错误 / `null` 表示主观题 AI 未判定（提示用户对照参考答案自评；当平台 AI 不可用或批改失败时也会是 `null` 并带 `comment`）。
- `score = round(correctCount / total * 100)`，`null` 的题不计入 `correctCount`。
- 提交后测验状态变为 `submitted`，重复提交返回 400。

**错误**：404 `测验不存在`；400 `该测验已提交，不能重复提交` / `测验题目损坏，请重新生成`；429 / 503 同 AI 通用错误

#### `POST /api/quizzes/{id}/to-mistakes` — 把测验错题加入错题本

**请求体**

- `{}`：默认把所有"未答对"（`correct !== true`）的题加入错题本；
- `{ "indexes": [0, 2] }`：只加入指定下标的题（越界下标会被忽略）。

```json
{ "indexes": [2] }
```

**成功响应 200**：`{ "ok": true, "added": 1, "skipped": 0 }`

- `added` 新加入数量；`skipped` 因"同题干已存在"而跳过的数量（服务端按题干去重）。

**错误**：404 `测验不存在`；400 `请先提交测验` / `测验数据异常`

#### `DELETE /api/quizzes/{id}` — 删除测验

**成功响应 200**：`{ "ok": true }`；**错误**：404 `测验不存在`

### 6.9 学情报告（AI 周报）

#### `GET /api/reports` — 周报列表

**成功响应 200**

```json
{
  "reports": [
    { "id": 3, "weekStart": "2026-12-21", "content": "## 本周亮点\n……", "createdAt": "2026-12-27T12:00:00.000Z" }
  ]
}
```

- 按 `weekStart` 倒序（最新在前）；`content` 为 Markdown 文本。

#### `POST /api/reports/generate` — 生成 / 重新生成某周周报（AI，耗时约 10–60 秒，建议读超时 ≥ 240 秒）

**请求体**：`{ "weekStart": "2026-12-21" }`（可传该周任意一天或周一；不传默认今天所在周）

- 服务端会把日期归一到该周周一；同一周重复生成会覆盖旧内容（upsert）。
- 只能为**最近 26 周**（含本周）生成，不能为未来的周生成。

**成功响应 200**

```json
{
  "ok": true,
  "report": { "id": 3, "weekStart": "2026-12-21", "content": "## 本周亮点\n……", "createdAt": "2026-12-28T10:00:00.000Z" }
}
```

**错误**

| 状态码 | error |
| --- | --- |
| 400 | `不能为未来的周生成周报` / `只能为最近 26 周生成周报` |
| 429 / 503 | 同 AI 通用错误 |
| 502 | `生成周报失败，请重试` 等 |

---

## 7. 家长 / 老师端接口（如 App 需要该角色）

> 以下接口要求 `role = "mentor"`（注册时 `role:"mentor"` 或站长发号时指定 `role:"mentor"`），否则 403 `仅家长或老师账号可使用此功能`。

### `POST /api/mentor/link` — 用学生邀请码绑定学生

**请求体**：`{ "inviteCode": "K7M2QX" }`（不区分大小写、忽略空格）

**成功响应 200**：`{ "ok": true, "student": { "id": 2, "displayName": "小明" } }`

**错误**：400 `请输入学生的邀请码`；404 `邀请码无效，请确认学生端「设置」页面显示的邀请码`；400 `你已经绑定过这位学生`

- 学生邀请码来源：学生登录后 `GET /api/auth/me` 返回的 `user.inviteCode`（6 位，学生端"设置"页展示）。

### `GET /api/mentor/students` — 已绑定学生列表（含每人学情总览）

**成功响应 200**：`{ "students": MentorStudentSummary[] }`（按绑定时间倒序，每人带完整 `stats: StatsOverview`）

### `GET /api/mentor/students/{id}` — 单个学生学情详情

这里的 `{id}` 是**学生用户 id**（`MentorStudentSummary.id`）。

**成功响应 200**：直接返回 `MentorStudentDetail` 对象（**不在外层包 `student` 键**，即顶层就是 `{ student, stats, reports, quizHistory, adviceNotes }`）。

**错误**：403 `你没有绑定该学生`；404 `学生不存在`

### `POST /api/mentor/students/{id}/advice` — 生成 AI 辅导建议（耗时约 10–60 秒，建议读超时 ≥ 300 秒）

**请求体**：`{}`（无参数，服务端根据该学生学情自动生成并保存）

**成功响应 200**：`{ "ok": true, "note": { "id": 1, "content": "……", "createdAt": "…" } }`

- 生成后保存为一条辅导建议，会出现在学生详情的 `adviceNotes` 顶部（最多展示最近 6 条）。

**错误**：403 `你没有绑定该学生`；404 `学生不存在`；429 / 503 / 502 `生成辅导建议失败，请重试` 等

---

## 8. 管理后台接口（App 不需要，仅站长 Web 后台使用）

以下接口均为**管理员**专属（`isAdmin === true`），普通学生 / 家长调用返回 403 `仅平台管理员可执行此操作`。Android 客户端**不需要**接入，列出仅供了解后端全貌：

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/settings/ai` | 查看平台 AI 配置（密钥掩码） |
| PUT | `/api/settings/ai` | 保存 AI 配置（`baseUrl`、`apiKey`、`model`）；环境变量模式下拒绝（400） |
| POST | `/api/settings/ai/test` | 测试 AI 连接 |
| GET | `/api/admin/overview` | 全站用量总览（用户列表、今日/30 天调用次数与 tokens、注册开关、每日额度） |
| PUT | `/api/admin/settings` | 修改注册开关 `registrationOpen`、每日 Token 额度 `dailyTokenLimit` |
| POST | `/api/admin/users` | 内测发号：创建学生 / 家长账号（`username`、`password`、`role`、`displayName`、`grade`） |

> 再次强调：以上配置与用量信息**严禁**出现在普通学生 / 家长的任何界面中。App 端只需要 `GET /api/ai/status` 的 `{configured}` 布尔值。

---

## 9. Android 接入建议（OkHttp / Retrofit）

### 9.1 统一拦截器

```kotlin
class AuthInterceptor(private val tokenProvider: () -> String?) : Interceptor {
    override fun intercept(chain: Interceptor.Chain): Response {
        val token = tokenProvider()
        val req = if (token.isNullOrEmpty()) chain.request()
        else chain.request().newBuilder()
            .header("Authorization", "Bearer $token")
            .build()
        return chain.proceed(req)
    }
}
```

- 401 统一处理：在拦截器或统一错误处理中判断 `code == 401` → 清除本地 token → 跳转登录页（注意避免多个并发请求同时触发多次跳转）。
- 所有请求体用 UTF-8 JSON；不要忘记 `Content-Type: application/json`。

### 9.2 超时设置

| 请求类型 | 建议超时 |
| --- | --- |
| 普通接口（列表、详情、提交任务、打卡等） | `connectTimeout 15s`、`readTimeout 20s` |
| AI 生成类：`plans/generate`、`mistakes/analyze`、`quizzes/generate`、`quizzes/{id}/submit` | `readTimeout ≥ 180s`（服务端最长等待 AI 约 180s） |
| 错题 OCR：`mistakes/ocr` | `readTimeout ≥ 60s`（正常 2～5 秒，服务端最多等待 AI 约 180s） |
| AI 生成类：`reports/generate`、`mentor/.../advice` | `readTimeout ≥ 300s`（服务端最长等待 AI 约 300s） |
| 流式聊天 `chats/{id}/messages` | `readTimeout ≥ 120s`（按分片间隔计时）、`callTimeout` 不设或 ≥ 300s |

建议为生成类接口单独创建一个 `OkHttpClient`（或 Retrofit 实例）设置较长超时，并配"生成中…"的加载态，按钮防抖避免重复调用消耗额度。

### 9.3 错误处理建议

- 解析失败响应：`{"error": "..."}` 中的 `error` 原样展示（后端文案已是面向学生的中文）。
- 网络异常 / 超时：提示"网络请求失败，请检查连接后重试"。
- 429 必须展示后端文案 `今日 AI 用量已达上限，明天 0 点后自动恢复`，**不要**展示任何配额数字、剩余次数。
- `GET /api/ai/status` 返回 `configured=false` 或收到 503 时，提示"平台 AI 服务暂未就绪，请稍后再试"。

### 9.4 渲染与展示

- AI 辅导回复、周报内容、计划概览、辅导建议等为 **Markdown**，且可能含 LaTeX 公式（`$...$` 行内、`$$...$$` 块级）。建议：Markdown 渲染库（如 Markwon）+ 数学公式渲染（如 Markwon ext-latex / 或 WebView + KaTeX）；若暂不支持公式，至少保留 `$...$` 原文，不要丢弃文本。
- AI 辅导回复还可能出现 `plot`（函数图像 JSON 规格）和 `svg`（受力分析图等示意图）两类图形代码块，见 [6.6 辅导回复中的图形代码块](#辅导回复中的图形代码块plot--svg)；请交给图形组件渲染，暂不支持时按普通代码文本展示即可，不要丢弃。
- 日期：服务端"今天"是服务器本地日期（北京时间）。`last7` 等由服务端计算好并带 `label`（"今天" / "周一"…），可直接展示；时间戳用 `createdAt` 等转本地时区格式化。
- 测验未提交时题干里 `answer` / `explanation` 为空是正常的（服务端防作弊），提交后再展示解析。
- 图片上传目前只有错题 OCR 接口（`POST /api/mistakes/ocr`，Base64 随请求发送，服务端不保存图片）；没有头像等其他上传能力（无用户头像字段）。

### 9.5 明文 HTTP 调试（仅调试）

Android 9+ 默认禁止明文 HTTP。本地联调时可在 `AndroidManifest.xml` 的 `<application>` 上加 `android:usesCleartextTraffic="true"`（或配置 `network_security_config.xml` 只放行 `10.0.2.2` / 局域网 IP）。正式发布请移除并改用 HTTPS 域名。

### 9.6 会话与状态

- App 启动：读本地 token → 若有则调 `GET /api/auth/me`（或 `GET /api/stats`）验证；200 直接进主页（按 `user.role` 分流学生端 / 家长端）；401 清 token 去登录页。
- 登录 / 注册成功：保存 `token` 与 `user`。
- 退出：先调 `POST /api/auth/logout`（失败也继续），再清本地 token / 用户信息，跳登录页。

---

## 10. 典型用户流程与示例

### 10.1 学生首次使用

1. `POST /api/auth/login`（内测账号为站长后台发放；开放注册时也可 `POST /api/auth/register`）→ 存 `token`。
2. `GET /api/stats` → `hasProfile=false` → 引导去"学情档案"。
3. 填写档案：`PUT /api/profile`。
4. `POST /api/plans/generate`（body `{}`）→ 得到 `plan / phases / templates / tasks`（显示"生成中"，超时 ≥ 180s）。
5. 回到首页 `GET /api/stats` 展示今日任务、打卡、连续天数等。

### 10.2 首页日常

- 打开 App → `GET /api/stats`（今日任务、打卡状态、streak、到期错题、最近测验、周报摘要）。
- 勾选任务完成 → `PATCH /api/tasks/{id}` `{"status":"done"}` → 重新 `GET /api/stats`。
- 打卡 → `POST /api/checkins` `{"mood":4,"note":"..."}` → 重新 `GET /api/stats`。

### 10.3 curl 示例（本地调试）

```bash
# 登录拿 token
curl -s -X POST http://127.0.0.1:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d "{\"username\":\"xiaoming\",\"password\":\"pass123456\"}"

# 之后带上 Bearer token（把 <TOKEN> 换成上面返回的 token）
curl -s http://127.0.0.1:3000/api/auth/me -H "Authorization: Bearer <TOKEN>"
curl -s http://127.0.0.1:3000/api/stats -H "Authorization: Bearer <TOKEN>"
curl -s -X POST http://127.0.0.1:3000/api/checkins \
  -H "Authorization: Bearer <TOKEN>" -H "Content-Type: application/json" \
  -d "{\"mood\":4,\"note\":\"今天状态不错\"}"

# 流式聊天（-N 关闭缓冲，可以看到逐段输出）
curl -sN -X POST http://127.0.0.1:3000/api/chats/1/messages \
  -H "Authorization: Bearer <TOKEN>" -H "Content-Type: application/json" \
  -d "{\"content\":\"怎么理解函数的单调性？\"}"

# 退出
curl -s -X POST http://127.0.0.1:3000/api/auth/logout -H "Authorization: Bearer <TOKEN>"
```

### 10.4 常见错误响应示例

```json
{ "error": "请先登录" }
```

```json
{ "error": "今日 AI 用量已达上限，明天 0 点后自动恢复" }
```

```json
{ "error": "平台暂未开放注册，请稍后再试" }
```

```json
{ "error": "平台 AI 服务暂未就绪，请稍后再试" }
```

---

## 11. 合规与展示要求

1. **AI 生成内容标识**：以下内容由 AI 生成，App 端界面需显著标注"内容由 AI 生成，仅供参考"（或等价文案），且不得删除、篡改：
   - 学习计划 / 计划概览 / 模板任务（`plans/generate`、`plans/current` 的 plan 区域）
   - AI 辅导回复（`chats/{id}/messages` 的 assistant 消息）
   - 错因分析、变式题（`mistakes/analyze` 的结果、错题中的 `variant`）
   - 测验题目、批改结果、总评与解析（`quizzes/generate`、`quizzes/{id}`、`quizzes/{id}/submit`）
   - 周报（`reports`）
   - 家长 / 老师端辅导建议（`adviceNotes`、`advice` 接口）
2. **不得展示管理信息**：普通用户界面不得出现 AI 接口地址、模型名、API Key（含掩码）、每日 Token 额度、已用额度、调用次数等；管理员功能（`/api/settings/ai`、`/api/admin/*`）只保留在站长 Web 后台，App 不提供入口。
3. **额度提示**：AI 用量达到上限时只展示统一文案"今日 AI 用量已达上限，明天 0 点后自动恢复"，不显示剩余额度。
4. 登录页 / 注册页建议附《用户协议》《隐私政策》入口（网页端地址：`/terms`、`/privacy`，由站长部署后提供完整地址，App 可用 WebView 打开）。

---

*文档基于当前后端实现（`src/app/api/**`、`src/lib/**`）整理；若后端接口有变动会同步更新本文件。*
