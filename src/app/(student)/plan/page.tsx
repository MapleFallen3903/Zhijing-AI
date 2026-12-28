"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CalendarRange,
  Check,
  CircleAlert,
  Clock,
  RefreshCw,
  Sparkles,
  Target,
  UserPen,
} from "lucide-react";
import { api } from "@/lib/client";
import type { Plan, PlanPhase, PlanTemplateTask, StudyProfile } from "@/lib/types";
import { taskTypeLabel } from "@/lib/subjects";
import { WEEKDAY_CN, dayLabel, diffDays, formatMD, fmtMinutes, todayStr } from "@/lib/dates";
import { btnPrimary, btnSecondary, cardCls } from "@/lib/styles";
import { AIGeneratedNote, EmptyState, ErrorBanner, LoadingBlock, Modal, PageHeader, Spinner, SuccessBanner } from "@/components/ui";
import { SubjectBadge } from "@/components/Brand";
import GeneratingOverlay from "@/components/GeneratingOverlay";
import { ProfileFields, DEFAULT_PROFILE, type ProfileDraft } from "@/components/ProfileFields";

interface PlanBundle {
  plan: Plan | null;
  phases: PlanPhase[];
  templates: PlanTemplateTask[];
  tasks: import("@/lib/types").Task[];
}

const PLAN_STEPS = [
  "正在分析你的学情档案与目标…",
  "正在制定分阶段学习路线…",
  "正在安排每周学习节奏…",
  "正在生成每日任务清单…",
  "马上就好，正在保存计划…",
];

export default function PlanPage() {
  const [bundle, setBundle] = useState<PlanBundle | null>(null);
  const [profile, setProfile] = useState<StudyProfile | null>(null);
  const [config, setConfig] = useState<{ configured: boolean } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [regenerating, setRegenerating] = useState(false);

  const [profileOpen, setProfileOpen] = useState(false);
  const [profileDraft, setProfileDraft] = useState<ProfileDraft>(DEFAULT_PROFILE);
  const [profileError, setProfileError] = useState("");
  const [profileSaving, setProfileSaving] = useState(false);

  const load = useCallback(async () => {
    const b = await api<PlanBundle>("/api/plans/current");
    setBundle(b);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [b, p, c] = await Promise.all([
          api<PlanBundle>("/api/plans/current"),
          api<{ profile: StudyProfile | null }>("/api/profile"),
          api<{ configured: boolean }>("/api/ai/status"),
        ]);
        if (cancelled) return;
        setBundle(b);
        setProfile(p.profile);
        setConfig(c);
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

  function openProfileModal() {
    if (profile) {
      setProfileDraft({
        subjects: profile.subjects ?? [],
        weakSubjects: profile.weakSubjects ?? [],
        target: profile.target ?? "",
        targetDate: profile.targetDate ?? null,
        dailyMinutes: profile.dailyMinutes || 180,
        daysPerWeek: profile.daysPerWeek || 6,
        notes: profile.notes ?? "",
      });
    } else {
      setProfileDraft(DEFAULT_PROFILE);
    }
    setProfileError("");
    setProfileOpen(true);
  }

  async function saveProfile() {
    if (profileDraft.subjects.length === 0) {
      setProfileError("请至少选择一门正在学习的科目");
      return;
    }
    setProfileSaving(true);
    setProfileError("");
    try {
      const res = await api<{ profile: StudyProfile }>("/api/profile", { method: "PUT", json: profileDraft });
      setProfile(res.profile);
      setProfileOpen(false);
      setMsg("学情档案已更新。点击右上方「重新生成计划」，AI 会按新档案重新规划。");
    } catch (e) {
      setProfileError((e as Error).message);
    } finally {
      setProfileSaving(false);
    }
  }

  async function regenerate() {
    const ok = window.confirm(
      bundle?.plan
        ? "重新生成会替换当前计划，并重新安排今天起两周内由计划生成的任务（你手动添加的任务不受影响）。确定继续吗？"
        : "将根据你的学情档案生成学习计划，确定继续吗？"
    );
    if (!ok) return;
    setError("");
    setMsg("");
    setRegenerating(true);
    try {
      const body = profile ? { ...profile } : {};
      await api("/api/plans/generate", { json: body });
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setRegenerating(false);
    }
  }

  const today = todayStr();

  const tasksByDate = useMemo(() => {
    const map = new Map<string, import("@/lib/types").Task[]>();
    for (const t of bundle?.tasks ?? []) {
      const arr = map.get(t.date) ?? [];
      arr.push(t);
      map.set(t.date, arr);
    }
    return map;
  }, [bundle]);

  if (loading) return <LoadingBlock label="正在加载学习计划…" />;

  if (!bundle) {
    return (
      <div className="mx-auto max-w-lg py-16">
        <ErrorBanner message={error || "加载失败"} />
      </div>
    );
  }

  if (!bundle.plan) {
    return (
      <div>
        <PageHeader title="学习计划" desc="AI 根据你的学情档案生成的全程学习规划" />
        <ErrorBanner message={error} />
        <EmptyState
          icon={<CalendarRange size={24} />}
          title="还没有学习计划"
          desc="填写学情档案（年级、目标、薄弱科目与可用时间），AI 会在几十秒内为你生成分阶段规划、每周节奏和每日任务。"
          action={
            <Link href="/onboarding" className={btnPrimary}>
              <Sparkles size={16} />
              去生成学习计划
            </Link>
          }
        />
      </div>
    );
  }

  const { plan, phases, templates, tasks } = bundle;
  const totalDays = Math.max(1, diffDays(plan.startDate, plan.endDate) + 1);
  const elapsed = Math.max(0, Math.min(totalDays, diffDays(plan.startDate, today) + 1));
  const elapsedPct = Math.round((elapsed / totalDays) * 100);
  const activePhase = phases.find((p) => p.startDate <= today && today <= p.endDate);
  const taskDates = Array.from(tasksByDate.keys()).sort();

  const templatesByDay = new Map<number, PlanTemplateTask[]>();
  for (let d = 1; d <= 7; d++) templatesByDay.set(d, []);
  for (const t of templates) {
    if (t.weekday >= 1 && t.weekday <= 7) templatesByDay.get(t.weekday)!.push(t);
  }

  return (
    <div>
      {regenerating && <GeneratingOverlay title="AI 正在重新生成学习计划" steps={PLAN_STEPS} />}

      <PageHeader
        title="学习计划"
        desc="AI 根据你的学情档案生成的全程学习规划"
        action={
          <>
            <button type="button" onClick={openProfileModal} className={btnSecondary}>
              <UserPen size={15} />
              调整学情档案
            </button>
            <button type="button" onClick={regenerate} disabled={regenerating} className={btnPrimary}>
              {regenerating ? <Spinner /> : <RefreshCw size={15} />}
              重新生成计划
            </button>
          </>
        }
      />

      {error && (
        <div className="mb-4">
          <ErrorBanner message={error} />
          {config && !config.configured && (
            <p className="mt-2 text-sm text-slate-500">平台 AI 服务暂未就绪，请稍后再试或联系平台管理员。</p>
          )}
        </div>
      )}
      {msg && (
        <div className="mb-4">
          <SuccessBanner message={msg} />
        </div>
      )}

      {/* 计划总览 */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-600 via-indigo-600 to-violet-600 p-6 text-white shadow-xl shadow-indigo-200/60 sm:p-7">
        <div className="pointer-events-none absolute -right-12 -top-16 h-56 w-56 rounded-full bg-white/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-20 left-1/3 h-56 w-56 rounded-full bg-fuchsia-400/20 blur-3xl" />
        <div className="relative">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-xs font-medium text-indigo-50">
              <Target size={13} />
              {plan.goal || "学习目标"}
            </span>
            <span className="rounded-full bg-white/10 px-2.5 py-1 text-xs text-indigo-100">进行中</span>
          </div>
          <h2 className="mt-3 text-2xl font-bold tracking-tight sm:text-[26px]">{plan.title}</h2>
          <p className="mt-3 max-w-3xl whitespace-pre-wrap text-sm leading-relaxed text-indigo-50/95">{plan.overview}</p>
          <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-indigo-100">
            <span>
              计划周期：{formatMD(plan.startDate)} – {formatMD(plan.endDate)}（共 {totalDays} 天）
            </span>
            <span>
              当前进度：第 {elapsed} 天 / 已过 {elapsedPct}%
            </span>
          </div>
          <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-white/20">
            <div className="h-full rounded-full bg-white/90" style={{ width: `${elapsedPct}%` }} />
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-indigo-100">
            <AIGeneratedNote text="本计划及每日任务由 AI 生成，仅供参考，请结合老师教学进度调整" className="text-indigo-100/90" />
          </div>
        </div>
      </div>

      {/* 阶段路线 */}
      <section className="mt-8">
        <h2 className="text-base font-semibold text-slate-900">阶段路线</h2>
        <p className="mt-1 text-xs text-slate-400">共 {phases.length} 个阶段，每个阶段都有明确的重心与目标</p>
        <div className="mt-4 space-y-3">
          {phases.map((p) => {
            const isActive = p.id === activePhase?.id || p.startDate <= today && today <= p.endDate;
            const isPast = p.endDate < today;
            return (
              <div
                key={p.id}
                className={`${cardCls} relative p-5 transition ${
                  isActive ? "border-indigo-300 bg-indigo-50/40 ring-4 ring-indigo-100/70" : ""
                }`}
              >
                <div className="flex items-start gap-4">
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm font-bold ${
                      isActive
                        ? "bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-md shadow-indigo-200"
                        : isPast
                          ? "bg-emerald-100 text-emerald-600"
                          : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    {isPast && !isActive ? <Check size={16} strokeWidth={3} /> : p.idx + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-slate-900 sm:text-base">{p.title}</h3>
                      {isActive && (
                        <span className="rounded-full bg-indigo-600 px-2 py-0.5 text-[11px] font-medium text-white">当前阶段</span>
                      )}
                      {isPast && !isActive && (
                        <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-600">已结束</span>
                      )}
                    </div>
                    <div className="mt-1 text-xs text-slate-400">
                      {formatMD(p.startDate)} – {formatMD(p.endDate)} · {Math.max(1, diffDays(p.startDate, p.endDate) + 1)} 天
                    </div>
                    {p.focus && <p className="mt-2 text-sm leading-relaxed text-slate-600">{p.focus}</p>}
                    {p.goals.length > 0 && (
                      <ul className="mt-3 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                        {p.goals.map((g, i) => (
                          <li key={i} className="flex items-start gap-1.5 text-[13px] text-slate-600">
                            <Check size={14} className="mt-0.5 shrink-0 text-indigo-500" />
                            {g}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 每周学习节奏 */}
      <section className="mt-8">
        <h2 className="text-base font-semibold text-slate-900">每周学习节奏</h2>
        <p className="mt-1 text-xs text-slate-400">AI 为你设计的固定周节奏，每天的任务会按它自动排入日程</p>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-7">
          {[1, 2, 3, 4, 5, 6, 7].map((d) => {
            const list = templatesByDay.get(d) ?? [];
            const isToday = (new Date().getDay() || 7) === d;
            return (
              <div
                key={d}
                className={`rounded-2xl border p-3 ${
                  isToday ? "border-indigo-300 bg-indigo-50/40" : "border-slate-200/70 bg-white"
                }`}
              >
                <div className="flex items-center justify-between px-0.5">
                  <span className={`text-xs font-semibold ${isToday ? "text-indigo-700" : "text-slate-700"}`}>
                    {WEEKDAY_CN[d]}
                  </span>
                  {isToday && <span className="rounded-full bg-indigo-600 px-1.5 py-0.5 text-[10px] font-medium text-white">今天</span>}
                </div>
                {list.length === 0 ? (
                  <p className="mt-3 rounded-xl border border-dashed border-slate-200 px-2 py-4 text-center text-[11px] text-slate-400">
                    休息 / 自主安排
                  </p>
                ) : (
                  <ul className="mt-2.5 space-y-2">
                    {list.map((t) => (
                      <li key={t.id} className="rounded-xl bg-slate-50/80 p-2.5">
                        <div className="flex flex-wrap items-center gap-1">
                          <SubjectBadge subject={t.subject} />
                          <span className="text-[10px] text-slate-400">{taskTypeLabel(t.type)}</span>
                        </div>
                        <div className="mt-1.5 text-xs font-medium leading-snug text-slate-800">{t.title}</div>
                        {t.description && <p className="mt-1 text-[11px] leading-relaxed text-slate-500">{t.description}</p>}
                        <div className="mt-1.5 inline-flex items-center gap-1 text-[11px] text-slate-400">
                          <Clock size={11} />
                          {t.durationMin} 分钟
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
        <p className="mt-3 text-xs text-slate-400">
          每天安排约 {fmtMinutes(Array.from(templatesByDay.values()).filter((l) => l.length > 0).reduce((sum, l) => sum + l.reduce((a, t) => a + t.durationMin, 0), 0))}
          {profile ? ` · 你填写的每日可用时间为 ${fmtMinutes(profile.dailyMinutes)}、每周 ${profile.daysPerWeek} 天` : ""}
        </p>
      </section>

      {/* 未来两周任务 */}
      <section className="mt-8">
        <h2 className="text-base font-semibold text-slate-900">任务日程</h2>
        <p className="mt-1 text-xs text-slate-400">已为你排好今天起两周内的每日任务；之后会按周自动续排。完成情况可在「学习概览」中勾选</p>
        {taskDates.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-dashed border-slate-200 bg-white/60 px-4 py-8 text-center text-sm text-slate-500">
            暂时没有排定的任务，可以点击上方「重新生成计划」
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            {taskDates.map((date) => {
              const list = tasksByDate.get(date)!;
              const doneCount = list.filter((t) => t.status === "done").length;
              return (
                <div key={date} className={`${cardCls} p-4`}>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className={`text-sm font-semibold ${date === today ? "text-indigo-700" : "text-slate-800"}`}>
                        {dayLabel(date)}
                      </span>
                      <span className="text-xs text-slate-400">
                        {formatMD(date)} {WEEKDAY_CN[(new Date(date + "T00:00:00").getDay() || 7)]}
                      </span>
                      {date === today && <span className="rounded-full bg-indigo-600 px-2 py-0.5 text-[10px] font-medium text-white">今天</span>}
                    </div>
                    <span className="text-xs text-slate-400">
                      {doneCount}/{list.length} 完成
                    </span>
                  </div>
                  <ul className="mt-3 divide-y divide-slate-100">
                    {list.map((t) => {
                      const done = t.status === "done";
                      return (
                        <li key={t.id} className="flex items-center gap-3 py-2.5">
                          <span
                            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                              done ? "border-emerald-500 bg-emerald-500 text-white" : "border-slate-300 bg-white"
                            }`}
                          >
                            {done && <Check size={12} strokeWidth={3} />}
                          </span>
                          <SubjectBadge subject={t.subject} />
                          <span className={`min-w-0 flex-1 truncate text-sm ${done ? "text-slate-400 line-through" : "text-slate-700"}`}>
                            {t.title}
                          </span>
                          <span className="hidden shrink-0 text-[11px] text-slate-400 sm:inline">{taskTypeLabel(t.type)}</span>
                          <span className="shrink-0 text-xs text-slate-400">{t.durationMin} 分钟</span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 调整学情档案弹窗 */}
      <Modal open={profileOpen} onClose={() => setProfileOpen(false)} title="调整学情档案" wide>
        <ProfileFields value={profileDraft} onChange={setProfileDraft} />
        <div className="mt-5">
          <ErrorBanner message={profileError} />
        </div>
        <div className="mt-4 flex items-start gap-2 rounded-xl bg-amber-50 px-3.5 py-2.5 text-xs text-amber-700">
          <CircleAlert size={14} className="mt-0.5 shrink-0" />
          保存档案不会自动改变当前计划；如需按新档案重新规划，请在保存后点击「重新生成计划」。
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={() => setProfileOpen(false)} className={btnSecondary}>
            取消
          </button>
          <button type="button" onClick={saveProfile} disabled={profileSaving} className={btnPrimary}>
            {profileSaving && <Spinner />}
            保存学情档案
          </button>
        </div>
      </Modal>

    </div>
  );
}
