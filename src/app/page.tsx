import Link from "next/link";
import {
  ArrowRight,
  Brain,
  CalendarRange,
  ChartColumn,
  Check,
  ClipboardCheck,
  Download,
  GraduationCap,
  Lightbulb,
  MessageSquareText,
  NotebookPen,
  ShieldCheck,
  Smartphone,
  Sparkles,
  TrendingUp,
  UserPlus,
  Users,
} from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { ANDROID_APP } from "@/lib/appDownload";
import { Brand } from "@/components/Brand";
import EmailReveal from "@/components/EmailReveal";
import { btnPrimaryLg, btnPrimarySm, btnSecondaryLg, cardCls } from "@/lib/styles";

const FEATURES = [
  {
    icon: CalendarRange,
    color: "bg-indigo-50 text-indigo-600",
    title: "AI 学习计划生成",
    desc: "输入年级、目标、薄弱科目与可用时间，AI 生成可落地的全程学习计划。",
    points: ["阶段规划 → 每周节奏 → 每日任务", "薄弱科目自动多分配时间", "支持随时重新生成"],
  },
  {
    icon: MessageSquareText,
    color: "bg-sky-50 text-sky-600",
    title: "每日学习辅导",
    desc: "全科 AI 老师随时在线，先讲思路再给过程，像随身家教一样耐心。",
    points: ["分步讲解 + 易错提醒", "数学公式 LaTeX 清晰渲染", "多会话管理，记住上下文"],
  },
  {
    icon: NotebookPen,
    color: "bg-amber-50 text-amber-600",
    title: "错题本与测验测评",
    desc: "错题 AI 归因诊断，按遗忘曲线安排复习；AI 按薄弱点出题并自动批改。",
    points: ["错因诊断 + 举一反三变式题", "智能复习提醒，不再反复错", "测验自动批改 + 测评报告"],
  },
  {
    icon: ChartColumn,
    color: "bg-emerald-50 text-emerald-600",
    title: "学情追踪与报告",
    desc: "打卡、完成率、学科投入、测验趋势一目了然，AI 每周生成学习报告。",
    points: ["连续打卡与完成率统计", "学科时长与掌握度分析", "AI 周报 + 下周行动建议"],
  },
];

const STEPS = [
  { title: "下载安装，填写学情档案", desc: "下载知径 Android 客户端，用平台发放的账号登录，一分钟填好目标与薄弱科目。" },
  { title: "AI 生成全程计划", desc: "自动拆解阶段目标、每周节奏与每日任务清单。" },
  { title: "每日学习 + AI 辅导", desc: "打卡完成任务，遇到问题随时问 AI 老师，错题自动进入错题本。" },
  { title: "周报复盘持续优化", desc: "学情数据可视化，AI 周报给出下一周的具体行动建议。" },
];

const MOCK_TASKS = [
  { subject: "数学", color: "#6366f1", title: "函数单调性：掌握定义法证明", min: 45, done: true },
  { subject: "英语", color: "#0ea5e9", title: "阅读理解 2 篇 + 生词整理", min: 30, done: true },
  { subject: "物理", color: "#8b5cf6", title: "牛顿运动定律错题复盘", min: 25, done: false },
];

const DOWNLOAD_POINTS = [
  "专为高中生设计的轻量应用，碎片时间也能学",
  "AI 能力由平台统一提供，无需配置任何参数",
  "内测资格可在线申请，审核后由管理员发放账号，登录即用",
];

const DOWNLOAD_STEPS = [
  { title: "下载安装包", desc: "点击下载按钮，获取知径 Android 安装包（APK 文件）。" },
  { title: "安装到手机", desc: "下载完成后点击安装；如手机提示「未知来源应用」或「允许安装未知应用」，按提示开启即可。" },
  { title: "登录账号", desc: "打开知径，使用平台管理员发放的用户名和初始密码登录。" },
  { title: "开始规划学习", desc: "首次登录后填写学情档案，AI 会立即生成你的专属学习计划与今日任务。" },
];

export default async function LandingPage() {
  const user = await getCurrentUser();
  const isAdmin = !!user?.isAdmin;
  const hasDownload = !!ANDROID_APP.downloadUrl;
  const versionText = `当前版本：${ANDROID_APP.version}${ANDROID_APP.size ? ` · ${ANDROID_APP.size}` : ""}${
    ANDROID_APP.updatedAt ? ` · 更新于 ${ANDROID_APP.updatedAt}` : ""
  }`;

  return (
    <div className="min-h-screen overflow-x-hidden">
      {/* 顶部导航 */}
      <header className="sticky top-0 z-40 border-b border-slate-200/60 bg-white/75 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/">
            <Brand />
          </Link>
          <nav className="hidden items-center gap-7 text-sm text-slate-600 md:flex">
            <a href="#download" className="transition hover:text-indigo-600">下载 App</a>
            <Link href="/apply" className="transition hover:text-indigo-600">申请内测</Link>
            <a href="#features" className="transition hover:text-indigo-600">核心功能</a>
            <a href="#how" className="transition hover:text-indigo-600">使用流程</a>
            <a href="#roles" className="transition hover:text-indigo-600">双端协同</a>
          </nav>
          <div className="flex items-center gap-2">
            {isAdmin ? (
              <Link href="/admin" className={btnPrimarySm}>
                <ShieldCheck size={14} />
                进入管理后台
              </Link>
            ) : (
              <Link href="/login" className="rounded-xl px-3.5 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900">
                管理员登录
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative">
        <div className="pointer-events-none absolute -left-32 top-10 h-80 w-80 rounded-full bg-violet-300/30 blur-3xl" />
        <div className="pointer-events-none absolute -right-24 top-40 h-96 w-96 rounded-full bg-indigo-300/30 blur-3xl" />
        <div className="relative mx-auto grid max-w-6xl grid-cols-1 items-center gap-14 px-4 pb-20 pt-14 sm:px-6 lg:grid-cols-[1.05fr_0.95fr] lg:pb-28 lg:pt-24">
          <div className="animate-fade-up">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-white/70 px-3 py-1 text-xs font-medium text-indigo-700">
              <Sparkles size={13} />
              专为高中生打造的 AI 学习伙伴
            </span>
            <h1 className="mt-5 text-4xl font-bold leading-[1.18] tracking-tight text-slate-900 sm:text-5xl lg:text-[54px]">
              把每一天的学习，
              <br />
              <span className="bg-gradient-to-r from-indigo-600 via-violet-600 to-indigo-500 bg-clip-text text-transparent">
                规划得明明白白
              </span>
            </h1>
            <p className="mt-6 max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg">
              知径根据你的年级、目标和薄弱科目，用 AI 生成全程学习计划，并在每一天陪你答疑、复盘错题、追踪学情——像一位 24 小时在线的私人教研团队。
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
              <a href="#download" className={btnPrimaryLg}>
                <Download size={18} />
                下载 Android 客户端
                <ArrowRight size={17} />
              </a>
              <Link href="/apply" className={btnSecondaryLg}>
                <UserPlus size={17} />
                申请内测资格
              </Link>
              <a href="#how" className="inline-flex items-center gap-1 px-1 py-2 text-sm font-medium text-slate-600 transition hover:text-indigo-600">
                <Smartphone size={16} />
                了解使用流程
              </a>
            </div>
            <p className="mt-5 text-sm text-slate-500">
              {hasDownload ? "Android 版已发布" : "Android 版内测中，可在线申请内测资格"} · AI 能力由平台统一接入，安装后登录即用，无需任何配置
            </p>
          </div>

          {/* 右侧产品示意 */}
          <div className="relative mx-auto w-full max-w-md lg:max-w-none">
            <div className="pointer-events-none absolute -inset-6 -z-10 rounded-[2.5rem] bg-gradient-to-br from-indigo-200/50 via-violet-200/40 to-transparent blur-2xl" />
            <div className={`${cardCls} relative rounded-3xl p-5 shadow-xl shadow-indigo-200/40`}>
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm font-semibold text-slate-900">今日任务</div>
                  <div className="mt-0.5 text-xs text-slate-400">12月28日 周日 · 已规划 100 分钟</div>
                </div>
                <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-600">2 / 3 完成</span>
              </div>
              <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-100">
                <div className="h-full w-2/3 rounded-full bg-gradient-to-r from-indigo-500 to-violet-500" />
              </div>
              <div className="mt-4 space-y-2.5">
                {MOCK_TASKS.map((t) => (
                  <div key={t.title} className="flex items-center gap-3 rounded-2xl border border-slate-100 bg-slate-50/60 px-3 py-2.5">
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                        t.done ? "border-emerald-500 bg-emerald-500 text-white" : "border-slate-300 bg-white"
                      }`}
                    >
                      {t.done && <Check size={12} strokeWidth={3} />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="rounded-md px-1.5 py-0.5 text-[11px] font-medium" style={{ color: t.color, backgroundColor: `${t.color}1a` }}>
                          {t.subject}
                        </span>
                        <span className="text-[11px] text-slate-400">{t.min} 分钟</span>
                      </div>
                      <div className={`mt-1 truncate text-sm ${t.done ? "text-slate-400 line-through" : "font-medium text-slate-800"}`}>
                        {t.title}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-4 flex items-center gap-2 rounded-2xl bg-indigo-50/70 px-3.5 py-3 text-xs text-indigo-700">
                <Lightbulb size={15} className="shrink-0" />
                今日提示：先攻克最难的数学任务，效率最高。
              </div>
            </div>

            <div className="animate-floaty absolute -right-3 -top-6 hidden rounded-2xl border border-slate-100 bg-white px-4 py-3 shadow-lg sm:flex sm:items-center sm:gap-2.5 lg:-right-6">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                <TrendingUp size={16} />
              </span>
              <div>
                <div className="text-[11px] text-slate-400">本周完成率</div>
                <div className="text-sm font-bold text-slate-900">92%</div>
              </div>
            </div>

            <div className="animate-floaty absolute -bottom-8 -left-2 hidden w-72 rounded-2xl bg-[#17153a] p-4 text-white shadow-xl sm:block lg:-left-8" style={{ animationDelay: "-2.5s" }}>
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-400 to-violet-500">
                  <Sparkles size={14} />
                </span>
                <span className="text-xs font-medium text-indigo-200">知径 AI 老师</span>
              </div>
              <p className="mt-2.5 text-xs leading-relaxed text-slate-300">
                这道题先做受力分析：物体沿斜面下滑时，摩擦力方向沿斜面向上，大小 f = μN，再结合牛顿第二定律列方程……
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 下载 Android 客户端 */}
      <section id="download" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-10 sm:px-6 lg:py-16">
        <div className="overflow-hidden rounded-3xl border border-indigo-100 bg-gradient-to-br from-white via-indigo-50/50 to-violet-50/60 shadow-xl shadow-indigo-100/60">
          <div className="grid grid-cols-1 items-center gap-10 p-6 sm:p-10 lg:grid-cols-[1.05fr_0.95fr] lg:gap-12 lg:p-12">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-white px-3 py-1 text-xs font-semibold text-indigo-700">
                <Smartphone size={13} />
                Android 客户端
              </span>
              <h2 className="mt-4 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">下载知径 Android 客户端</h2>
              <p className="mt-4 leading-relaxed text-slate-600">
                知径的学习功能已全面迁移至 Android 客户端：AI 学习计划、每日辅导、错题本、测验测评与学情报告都在手机里完成，打开即学。
              </p>
              <ul className="mt-5 space-y-2.5 text-sm text-slate-600">
                {DOWNLOAD_POINTS.map((p) => (
                  <li key={p} className="flex items-start gap-2">
                    <Check size={16} className="mt-0.5 shrink-0 text-indigo-500" />
                    {p}
                  </li>
                ))}
              </ul>
              <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
                {hasDownload ? (
                  <a href={ANDROID_APP.downloadUrl} target="_blank" rel="noreferrer" className={btnPrimaryLg}>
                    <Download size={18} />
                    立即下载安装包（APK）
                  </a>
                ) : (
                  <span className={`${btnPrimaryLg} cursor-not-allowed opacity-60`} aria-disabled="true">
                    <Download size={18} />
                    安装包即将发布
                  </span>
                )}
                <Link href="/apply" className={btnSecondaryLg}>
                  <UserPlus size={17} />
                  申请内测资格
                </Link>
              </div>
              <p className="mt-2 text-xs text-slate-400">{versionText}</p>
              <p className="mt-4 text-sm leading-relaxed text-slate-500">
                {hasDownload
                  ? "下载遇到问题？请确认手机已允许浏览器安装应用，或在线提交内测申请，管理员审核后会与你联系。"
                  : "Android 版正在内测中，安装包即将发布；点击「申请内测资格」填写简单信息，管理员审核后会通过你填写的联系方式发放安装包与账号。"}
              </p>
              <p className="mt-2 text-xs text-slate-400">网页端仅保留产品介绍与管理后台，学习功能请使用知径 Android 客户端。</p>
            </div>

            <div className={`${cardCls} rounded-2xl p-5 sm:p-6`}>
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                  <ClipboardCheck size={16} />
                </span>
                <h3 className="text-base font-semibold text-slate-900">安装步骤</h3>
              </div>
              <ol className="mt-5 space-y-4">
                {DOWNLOAD_STEPS.map((s, i) => (
                  <li key={s.title} className="flex gap-3">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-xs font-bold text-white shadow-sm shadow-indigo-200">
                      {i + 1}
                    </span>
                    <div>
                      <div className="text-sm font-medium text-slate-800">{s.title}</div>
                      <div className="mt-0.5 text-xs leading-relaxed text-slate-500">{s.desc}</div>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      </section>

      {/* 功能特性 */}
      <section id="features" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-16 sm:px-6 lg:py-24">
        <div className="mx-auto max-w-2xl text-center">
          <span className="text-xs font-semibold uppercase tracking-widest text-indigo-600">核心功能</span>
          <h2 className="mt-3 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">四位一体的 AI 学习闭环</h2>
          <p className="mt-4 text-slate-600">
            从「制定计划」到「每日辅导」，再到「错题复盘」与「学情报告」，覆盖高中生学习全流程。
          </p>
        </div>
        <div className="mt-12 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((f) => {
            const Icon = f.icon;
            return (
              <div key={f.title} className={`${cardCls} group p-6 transition duration-300 hover:-translate-y-1 hover:shadow-lg hover:shadow-indigo-100`}>
                <span className={`flex h-11 w-11 items-center justify-center rounded-2xl ${f.color}`}>
                  <Icon size={21} />
                </span>
                <h3 className="mt-4 text-base font-semibold text-slate-900">{f.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-500">{f.desc}</p>
                <ul className="mt-4 space-y-2">
                  {f.points.map((p) => (
                    <li key={p} className="flex items-start gap-1.5 text-[13px] text-slate-600">
                      <Check size={15} className="mt-0.5 shrink-0 text-indigo-500" />
                      {p}
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </section>

      {/* 使用流程 */}
      <section id="how" className="scroll-mt-20 border-y border-slate-200/60 bg-white/50 py-16 lg:py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="mx-auto max-w-2xl text-center">
            <span className="text-xs font-semibold uppercase tracking-widest text-indigo-600">使用流程</span>
            <h2 className="mt-3 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">四步开启 AI 陪伴式学习</h2>
          </div>
          <div className="mt-12 grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((s, i) => (
              <div key={s.title} className="relative">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 text-sm font-bold text-white shadow-md shadow-indigo-200">
                  {i + 1}
                </div>
                <h3 className="mt-4 text-base font-semibold text-slate-900">{s.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-500">{s.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 双端角色 */}
      <section id="roles" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-16 sm:px-6 lg:py-24">
        <div className="mx-auto max-w-2xl text-center">
          <span className="text-xs font-semibold uppercase tracking-widest text-indigo-600">双端协同</span>
          <h2 className="mt-3 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">学生专注学，家长老师看得懂</h2>
          <p className="mt-4 text-slate-600">通过邀请码一键绑定，家长和老师可以只读查看学情，并获得 AI 生成的沟通与辅导建议。</p>
        </div>
        <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-2">
          <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-600 via-indigo-600 to-violet-600 p-8 text-white shadow-xl shadow-indigo-200">
            <div className="pointer-events-none absolute -right-10 -top-10 h-44 w-44 rounded-full bg-white/10 blur-2xl" />
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15">
              <GraduationCap size={23} />
            </span>
            <h3 className="mt-5 text-xl font-bold">学生端</h3>
            <p className="mt-2 text-sm leading-relaxed text-indigo-100">把「今天学什么、怎么学」交给 AI 规划，自己专注执行与提问。</p>
            <ul className="mt-5 space-y-2.5 text-sm">
              {["专属学习计划与每日任务清单", "全科 AI 一对一辅导答疑", "错题本 + AI 出题测验", "学情曲线与每周学习报告"].map((t) => (
                <li key={t} className="flex items-center gap-2">
                  <Check size={16} className="shrink-0 text-indigo-200" />
                  {t}
                </li>
              ))}
            </ul>
            <a href="#download" className="mt-7 inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-50">
              在 Android 客户端使用
              <ArrowRight size={16} />
            </a>
          </div>
          <div className={`${cardCls} p-8`}>
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-50 text-violet-600">
              <Users size={23} />
            </span>
            <h3 className="mt-5 text-xl font-bold text-slate-900">家长 / 老师端</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-500">不必盯着写作业，也能清楚知道孩子的学习状态和下一步怎么帮。</p>
            <ul className="mt-5 space-y-2.5 text-sm text-slate-600">
              {["输入邀请码一键绑定学生", "查看任务完成率、学习时长与打卡", "查看测验成绩、错题与薄弱知识点", "AI 生成学情简报与辅导建议"].map((t) => (
                <li key={t} className="flex items-center gap-2">
                  <Check size={16} className="shrink-0 text-violet-500" />
                  {t}
                </li>
              ))}
            </ul>
            <a
              href="#download"
              className="mt-7 inline-flex items-center justify-center gap-1.5 rounded-xl border border-violet-200 bg-white px-4 py-2.5 text-sm font-medium text-violet-700 transition hover:bg-violet-50"
            >
              在 Android 客户端使用
              <ArrowRight size={16} />
            </a>
          </div>
        </div>
      </section>

      {/* 底部 CTA */}
      <section className="mx-auto max-w-6xl px-4 pb-20 sm:px-6">
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-indigo-600 via-violet-600 to-indigo-700 px-6 py-14 text-center text-white shadow-2xl shadow-indigo-200 sm:px-12">
          <div className="pointer-events-none absolute -left-16 -top-16 h-56 w-56 rounded-full bg-white/10 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-20 -right-10 h-64 w-64 rounded-full bg-fuchsia-400/20 blur-3xl" />
          <Brain size={32} className="mx-auto text-indigo-200" />
          <h2 className="mt-4 text-2xl font-bold tracking-tight sm:text-3xl">把知径装进口袋，让每一天的学习都有规划</h2>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-indigo-100 sm:text-base">
            下载知径 Android 客户端，用平台发放的账号登录，一分钟填写学情档案，AI 会为你拆解阶段目标、每周节奏和今天的任务清单。
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <a href="#download" className="inline-flex items-center gap-1.5 rounded-xl bg-white px-6 py-3 text-sm font-semibold text-indigo-700 shadow-lg transition hover:bg-indigo-50">
              <Download size={17} />
              下载知径 Android 客户端
            </a>
            {isAdmin ? (
              <Link href="/admin" className="inline-flex items-center gap-1.5 rounded-xl border border-white/30 px-6 py-3 text-sm font-medium text-white transition hover:bg-white/10">
                <ShieldCheck size={17} />
                进入管理后台
              </Link>
            ) : (
              <Link href="/login" className="inline-flex items-center gap-1.5 rounded-xl border border-white/30 px-6 py-3 text-sm font-medium text-white transition hover:bg-white/10">
                管理员登录
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-200/70 bg-white/50">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-8 text-sm text-slate-500 sm:flex-row sm:px-6">
          <div className="flex items-center gap-2.5">
            <ClipboardCheck size={17} className="text-indigo-500" />
            <span>© 2026 知径 · 高中 AI 学习规划与辅导平台</span>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-slate-400">
            <a href="#download" className="transition hover:text-indigo-600">
              下载 App
            </a>
            <Link href="/apply" className="transition hover:text-indigo-600">
              申请内测
            </Link>
            <Link href="/terms" className="transition hover:text-indigo-600">
              用户协议
            </Link>
            <Link href="/privacy" className="transition hover:text-indigo-600">
              隐私政策
            </Link>
            <EmailReveal label="联系管理员" />
            {isAdmin ? (
              <Link href="/admin" className="transition hover:text-indigo-600">
                管理后台
              </Link>
            ) : (
              <Link href="/login" className="transition hover:text-indigo-600">
                管理员登录
              </Link>
            )}
            <span>AI 生成内容仅供参考</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
