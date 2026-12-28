"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, CircleAlert, Sparkles, Target } from "lucide-react";
import { api } from "@/lib/client";
import type { StudyProfile } from "@/lib/types";
import { btnPrimary, btnSecondary, cardCls, chipCls, chipActiveCls, chipWeakCls } from "@/lib/styles";
import { fmtMinutes, todayStr } from "@/lib/dates";
import { PageHeader, ErrorBanner, LoadingBlock, Spinner } from "@/components/ui";
import GeneratingOverlay from "@/components/GeneratingOverlay";
import { ProfileFields, DEFAULT_PROFILE, type ProfileDraft } from "@/components/ProfileFields";

const PLAN_STEPS = [
  "正在分析你的学情档案与目标…",
  "正在制定分阶段学习路线…",
  "正在安排每周学习节奏…",
  "正在生成每日任务清单…",
  "马上就好，正在保存计划…",
];

// 草稿暂存在本地，离开页面再回来时不丢已填写的内容
const DRAFT_KEY = "zj_onboarding_draft";

function loadDraft(): ProfileDraft | null {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as Partial<ProfileDraft>;
    return {
      ...DEFAULT_PROFILE,
      ...v,
      subjects: Array.isArray(v.subjects) ? v.subjects : DEFAULT_PROFILE.subjects,
      weakSubjects: Array.isArray(v.weakSubjects) ? v.weakSubjects : [],
      targetDate: typeof v.targetDate === "string" ? v.targetDate : null,
    };
  } catch {
    return null;
  }
}

export default function OnboardingPage() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<ProfileDraft>(DEFAULT_PROFILE);
  const [loading, setLoading] = useState(true);
  const [config, setConfig] = useState<{ configured: boolean } | null>(null);
  const [error, setError] = useState("");
  const [generating, setGenerating] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [p, c] = await Promise.all([
          api<{ profile: StudyProfile | null }>("/api/profile"),
          api<{ configured: boolean }>("/api/ai/status"),
        ]);
        if (cancelled) return;
        setConfig(c);
        if (p.profile) {
          setDraft({
            subjects: p.profile.subjects ?? [],
            weakSubjects: p.profile.weakSubjects ?? [],
            target: p.profile.target ?? "",
            targetDate: p.profile.targetDate ?? null,
            dailyMinutes: p.profile.dailyMinutes || 180,
            daysPerWeek: p.profile.daysPerWeek || 6,
            notes: p.profile.notes ?? "",
          });
        } else {
          const saved = loadDraft();
          if (saved) setDraft(saved);
        }
      } catch (e) {
        if (!cancelled) setError((e as Error).message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  function update(patch: Partial<ProfileDraft>) {
    setDraft((d) => {
      const next = { ...d, ...patch };
      try {
        localStorage.setItem(DRAFT_KEY, JSON.stringify(next));
      } catch {
        // 本地存储不可用时忽略，仅影响草稿保留
      }
      return next;
    });
  }

  function next() {
    setError("");
    if (draft.subjects.length === 0) {
      setError("请至少选择一门正在学习的科目");
      return;
    }
    setStep(1);
  }

  async function generate() {
    setError("");
    setGenerating(true);
    try {
      await api("/api/plans/generate", { json: { ...draft } });
      try {
        localStorage.removeItem(DRAFT_KEY);
      } catch {
        // 忽略
      }
      router.replace("/plan");
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
      setGenerating(false);
    }
  }

  if (loading) return <LoadingBlock label="正在读取你的学情档案…" />;

  const weeklyDays = [1, 2, 3, 4, 5, 6, 7];
  // 展示一周中预计安排学习的天数（简单取前 N 天示意）
  const activeWeekdays = new Set(weeklyDays.slice(0, draft.daysPerWeek));

  return (
    <div className="mx-auto max-w-3xl">
      {generating && <GeneratingOverlay title="AI 正在为你生成学习计划" steps={PLAN_STEPS} />}

      <PageHeader title="定制你的专属学习计划" desc="告诉 AI 你的年级、目标、薄弱科目和可用时间，它会为你拆解全程规划与每日任务。" />

      {/* 步骤条 */}
      <div className="mb-6 flex items-center gap-3">
        {[
          { n: 1, label: "填写学情档案" },
          { n: 2, label: "确认并生成计划" },
        ].map((s, i) => (
          <div key={s.n} className="flex flex-1 items-center gap-3">
            <div className="flex items-center gap-2.5">
              <span
                className={`flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold transition ${
                  step >= i ? "bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-md shadow-indigo-200" : "bg-slate-200 text-slate-500"
                }`}
              >
                {s.n}
              </span>
              <span className={`text-sm font-medium ${step >= i ? "text-slate-900" : "text-slate-400"}`}>{s.label}</span>
            </div>
            {i === 0 && <div className={`h-px flex-1 ${step > 0 ? "bg-indigo-300" : "bg-slate-200"}`} />}
          </div>
        ))}
      </div>

      {step === 0 && (
        <>
          <div className={`${cardCls} p-5 sm:p-7`}>
            <ProfileFields value={draft} onChange={update} />
          </div>
          <div className="mt-5">
            <ErrorBanner message={error} />
          </div>
          <div className="mt-5 flex items-center justify-end gap-3">
            <Link href="/tutor" className="text-sm text-slate-500 hover:text-slate-700">
              先去问问 AI 老师
            </Link>
            <button type="button" onClick={next} className={btnPrimary}>
              下一步：确认生成
              <ArrowRight size={16} />
            </button>
          </div>
        </>
      )}

      {step === 1 && (
        <>
          {config && !config.configured && (
            <div className="mb-5 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3.5 text-sm text-amber-800">
              <CircleAlert size={18} className="mt-0.5 shrink-0" />
              <div>
                平台 AI 服务暂未就绪，暂时无法生成学习计划。
                <div className="mt-1 text-xs text-amber-700">你可以先点「下一步：确认生成」保存档案，待服务恢复后再回来点击「生成学习计划」。</div>
              </div>
            </div>
          )}

          <div className={`${cardCls} p-5 sm:p-7`}>
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Target size={17} className="text-indigo-600" />
              学情摘要
            </div>
            <dl className="mt-5 grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2">
              <div>
                <dt className="text-xs text-slate-400">学习目标</dt>
                <dd className="mt-1 text-sm font-medium text-slate-800">{draft.target.trim() || "未填写（AI 将按常规同步提升规划）"}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-400">目标日期</dt>
                <dd className="mt-1 text-sm font-medium text-slate-800">{draft.targetDate ? `${draft.targetDate}（距今 ${Math.max(0, Math.round((new Date(draft.targetDate + "T00:00:00").getTime() - new Date(todayStr() + "T00:00:00").getTime()) / 86400000))} 天）` : "未设置（默认规划 4 周）"}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs text-slate-400">学习科目</dt>
                <dd className="mt-2 flex flex-wrap gap-1.5">
                  {draft.subjects.map((s) => (
                    <span key={s} className={draft.weakSubjects.includes(s) ? chipWeakCls : chipCls}>
                      {s}
                      {draft.weakSubjects.includes(s) && <span className="ml-1 text-[11px]">薄弱</span>}
                    </span>
                  ))}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-400">每天可用时间</dt>
                <dd className="mt-1 text-sm font-medium text-slate-800">{fmtMinutes(draft.dailyMinutes)}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-400">每周学习天数</dt>
                <dd className="mt-1 flex items-center gap-1.5 text-sm font-medium text-slate-800">
                  {weeklyDays.map((d) => (
                    <span
                      key={d}
                      className={`rounded-md px-1.5 py-0.5 text-[11px] ${activeWeekdays.has(d) ? "bg-indigo-100 font-semibold text-indigo-700" : "bg-slate-100 text-slate-400"}`}
                    >
                      {["一", "二", "三", "四", "五", "六", "日"][d - 1]}
                    </span>
                  ))}
                  <span className="ml-1 text-xs text-slate-500">共 {draft.daysPerWeek} 天 · 每周约 {fmtMinutes(draft.dailyMinutes * draft.daysPerWeek)}</span>
                </dd>
              </div>
              {draft.notes.trim() && (
                <div className="sm:col-span-2">
                  <dt className="text-xs text-slate-400">补充说明</dt>
                  <dd className="mt-1 whitespace-pre-wrap text-sm text-slate-700">{draft.notes}</dd>
                </div>
              )}
            </dl>
            <div className="mt-6 flex items-start gap-2.5 rounded-2xl bg-indigo-50/70 px-4 py-3 text-xs leading-relaxed text-indigo-700">
              <Sparkles size={15} className="mt-0.5 shrink-0" />
              AI 会先把目标拆解为若干阶段，再生成每周的固定学习节奏，并自动排好今天起两周内的每日任务。之后每周都会自动续排，你也可以随时调整档案后重新生成。
            </div>
          </div>

          <div className="mt-5">
            <ErrorBanner message={error} />
          </div>

          <div className="mt-5 flex items-center justify-between gap-3">
            <button type="button" onClick={() => setStep(0)} className={btnSecondary} disabled={generating}>
              <ArrowLeft size={16} />
              返回修改
            </button>
            <button type="button" onClick={generate} className={btnPrimary} disabled={generating}>
              {generating ? <Spinner /> : <Sparkles size={16} />}
              {generating ? "AI 生成中…" : error ? "重新生成学习计划" : "生成学习计划"}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
