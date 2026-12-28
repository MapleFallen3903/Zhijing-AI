"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  CalendarRange,
  Check,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Flame,
  MessageSquareText,
  NotebookPen,
  Plus,
  Sparkles,
  Target,
  Trash2,
  TrendingUp,
} from "lucide-react";
import { api } from "@/lib/client";
import type { SessionUser, StatsOverview, Task } from "@/lib/types";
import { MOODS, SUBJECTS, TASK_TYPE_INFO, taskTypeLabel } from "@/lib/subjects";
import { formatFullCN, fmtMinutes } from "@/lib/dates";
import { btnPrimary, btnPrimarySm, btnSecondary, btnSecondarySm, cardCls, inputCls, labelCls } from "@/lib/styles";
import { ErrorBanner, LoadingBlock, Modal, Spinner } from "@/components/ui";
import { SubjectBadge } from "@/components/Brand";

function greeting(hour: number): string {
  if (hour < 5) return "夜深了";
  if (hour < 9) return "早上好";
  if (hour < 12) return "上午好";
  if (hour < 14) return "中午好";
  if (hour < 18) return "下午好";
  return "晚上好";
}

function StatCard({
  icon,
  label,
  value,
  sub,
  tone,
}: {
  icon: React.ReactNode;
  label: string;
  value: React.ReactNode;
  sub: string;
  tone: string;
}) {
  return (
    <div className={`${cardCls} p-4 sm:p-5`}>
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-slate-500">{label}</span>
        <span className={`flex h-8 w-8 items-center justify-center rounded-xl ${tone}`}>{icon}</span>
      </div>
      <div className="mt-3 text-2xl font-bold tracking-tight text-slate-900">{value}</div>
      <div className="mt-1 text-xs text-slate-400">{sub}</div>
    </div>
  );
}

interface AddTaskDraft {
  subject: string;
  title: string;
  description: string;
  durationMin: number;
  type: string;
}

export default function DashboardPage() {
  const router = useRouter();
  const [stats, setStats] = useState<StatsOverview | null>(null);
  const [user, setUser] = useState<SessionUser | null>(null);
  const [error, setError] = useState("");
  const [busyTaskId, setBusyTaskId] = useState<number | null>(null);

  // 打卡状态
  const [mood, setMood] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const [checkinTouched, setCheckinTouched] = useState(false);
  const [savingCheckin, setSavingCheckin] = useState(false);
  const [checkinMsg, setCheckinMsg] = useState("");

  // 添加任务弹窗
  const [addOpen, setAddOpen] = useState(false);
  const [draft, setDraft] = useState<AddTaskDraft>({ subject: "数学", title: "", description: "", durationMin: 30, type: "learn" });
  const [addError, setAddError] = useState("");
  const [addSaving, setAddSaving] = useState(false);

  const load = useCallback(async () => {
    const s = await api<{ stats: StatsOverview }>("/api/stats");
    if (!s.stats.hasProfile) {
      router.replace("/onboarding");
      return;
    }
    setStats(s.stats);
  }, [router]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [s, me] = await Promise.all([api<{ stats: StatsOverview }>("/api/stats"), api<{ user: SessionUser }>("/api/auth/me")]);
        if (cancelled) return;
        if (!s.stats.hasProfile) {
          router.replace("/onboarding");
          return;
        }
        setStats(s.stats);
        setUser(me.user);
      } catch (e) {
        if (!cancelled) setError((e as Error).message);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [router]);

  useEffect(() => {
    if (stats && !checkinTouched) {
      setMood(stats.checkin?.mood ?? null);
      setNote(stats.checkin?.note ?? "");
    }
  }, [stats, checkinTouched]);

  const subjectOptions = useMemo(() => {
    const subs = stats?.profile?.subjects?.length ? stats.profile.subjects : [...SUBJECTS];
    return subs;
  }, [stats]);

  function openAddModal() {
    setDraft({ subject: subjectOptions[0] ?? "数学", title: "", description: "", durationMin: 30, type: "learn" });
    setAddError("");
    setAddOpen(true);
  }

  async function toggleTask(task: Task) {
    setBusyTaskId(task.id);
    setError("");
    try {
      await api(`/api/tasks/${task.id}`, { method: "PATCH", json: { status: task.status === "done" ? "pending" : "done" } });
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusyTaskId(null);
    }
  }

  async function removeTask(task: Task) {
    if (!window.confirm(`确定删除任务「${task.title}」吗？`)) return;
    setBusyTaskId(task.id);
    setError("");
    try {
      await api(`/api/tasks/${task.id}`, { method: "DELETE" });
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusyTaskId(null);
    }
  }

  async function saveAddTask(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.title.trim()) {
      setAddError("请填写任务标题");
      return;
    }
    if (!stats) return;
    setAddSaving(true);
    setAddError("");
    try {
      await api("/api/tasks", {
        json: {
          date: stats.date,
          subject: draft.subject,
          title: draft.title.trim(),
          description: draft.description.trim(),
          durationMin: Math.max(5, Math.min(300, Number(draft.durationMin) || 30)),
          type: draft.type,
        },
      });
      setAddOpen(false);
      await load();
    } catch (err) {
      setAddError((err as Error).message);
    } finally {
      setAddSaving(false);
    }
  }

  async function saveCheckin() {
    if (mood === null) {
      setError("请先选择一个今天的学习状态");
      return;
    }
    setSavingCheckin(true);
    setError("");
    setCheckinMsg("");
    try {
      await api("/api/checkins", { json: { mood, note: note.trim() } });
      setCheckinTouched(false);
      await load();
      setCheckinMsg("打卡已保存，坚持每一天！");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSavingCheckin(false);
    }
  }

  if (!stats) {
    if (error) {
      return (
        <div className="mx-auto max-w-lg py-16">
          <ErrorBanner message={error} />
        </div>
      );
    }
    return <LoadingBlock label="正在加载学习概览…" />;
  }

  const hour = new Date().getHours();
  const name = user?.displayName ?? "";
  const todayRate = stats.todayTotal > 0 ? Math.round((stats.todayDone / stats.todayTotal) * 100) : 0;
  const profile = stats.profile;

  return (
    <div>
      {/* 问候语 */}
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-[28px]">
            {greeting(hour)}，{name}
          </h1>
          <p className="mt-1.5 text-sm text-slate-500">
            {formatFullCN(stats.date)}
            {profile?.target ? ` · 当前目标：${profile.target}` : ""}
          </p>
        </div>
        {stats.targetDaysLeft !== null && (
          <div className="inline-flex w-fit items-center gap-2 rounded-2xl border border-indigo-100 bg-white px-4 py-2.5 shadow-sm">
            <Target size={16} className="text-indigo-600" />
            <span className="text-sm text-slate-600">
              距离目标还有 <span className="font-bold text-indigo-600">{stats.targetDaysLeft}</span> 天
            </span>
          </div>
        )}
      </div>

      <div className="mb-5">
        <ErrorBanner message={error} />
      </div>

      {/* 统计卡片 */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          icon={<ClipboardCheck size={16} />}
          label="今日任务"
          value={
            <>
              {stats.todayDone}
              <span className="text-base font-medium text-slate-400"> / {stats.todayTotal}</span>
            </>
          }
          sub={stats.todayTotal > 0 ? `已完成 ${todayRate}%` : "今天还没有任务"}
          tone="bg-indigo-50 text-indigo-600"
        />
        <StatCard
          icon={<Flame size={16} />}
          label="连续打卡"
          value={
            <>
              {stats.streak}
              <span className="ml-1 text-base font-medium text-slate-400">天</span>
            </>
          }
          sub={stats.streak > 0 ? "保持节奏，别断掉" : "完成任务或打卡即可开始"}
          tone="bg-amber-50 text-amber-600"
        />
        <StatCard
          icon={<TrendingUp size={16} />}
          label="近 7 天完成率"
          value={
            <>
              {stats.weekCompletion}
              <span className="ml-0.5 text-base font-medium text-slate-400">%</span>
            </>
          }
          sub={`已完成 ${stats.last7Done} / ${stats.last7Total} 项`}
          tone="bg-emerald-50 text-emerald-600"
        />
        <StatCard
          icon={<NotebookPen size={16} />}
          label="待复习错题"
          value={stats.mistakesDue}
          sub={`错题本共 ${stats.mistakesTotal} 题 · 已掌握 ${stats.mistakesMastered}`}
          tone="bg-rose-50 text-rose-500"
        />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* 今日任务 */}
        <div className="space-y-6 lg:col-span-2">
          <div className={`${cardCls} p-5`}>
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">今日任务</h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  计划 {fmtMinutes(stats.todayMinutesPlanned)} · 已完成 {fmtMinutes(stats.todayMinutesDone)}
                </p>
              </div>
              <button type="button" onClick={openAddModal} className={btnSecondarySm}>
                <Plus size={14} />
                添加任务
              </button>
            </div>
            <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-500 transition-all"
                style={{ width: `${todayRate}%` }}
              />
            </div>

            {stats.todayTasks.length === 0 ? (
              <div className="mt-5 rounded-2xl border border-dashed border-slate-200 px-4 py-8 text-center">
                <p className="text-sm text-slate-600">今天还没有安排任务</p>
                <p className="mt-1 text-xs text-slate-400">可以手动添加一个任务，或去「学习计划」查看整体安排</p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  <button type="button" onClick={openAddModal} className={btnPrimarySm}>
                    <Plus size={14} />
                    添加任务
                  </button>
                  <Link href="/plan" className={btnSecondarySm}>
                    <CalendarRange size={14} />
                    查看学习计划
                  </Link>
                </div>
              </div>
            ) : (
              <ul className="mt-4 space-y-2.5">
                {stats.todayTasks.map((t) => {
                  const done = t.status === "done";
                  return (
                    <li
                      key={t.id}
                      className={`group flex items-start gap-3 rounded-2xl border px-3.5 py-3 transition ${
                        done ? "border-slate-100 bg-slate-50/70" : "border-slate-200/80 bg-white hover:border-indigo-200"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => toggleTask(t)}
                        disabled={busyTaskId === t.id}
                        aria-label={done ? "标记为未完成" : "标记为已完成"}
                        className={`mt-0.5 flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full border transition ${
                          done
                            ? "border-emerald-500 bg-emerald-500 text-white"
                            : "border-slate-300 bg-white text-transparent hover:border-indigo-500 hover:text-indigo-300"
                        }`}
                      >
                        {busyTaskId === t.id ? <Spinner className="h-3.5 w-3.5 text-slate-400" /> : <Check size={14} strokeWidth={3} />}
                      </button>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <SubjectBadge subject={t.subject} />
                          <span
                            className="rounded-md px-1.5 py-0.5 text-[11px] font-medium"
                            style={{
                              color: TASK_TYPE_INFO[t.type]?.color ?? "#64748b",
                              backgroundColor: `${TASK_TYPE_INFO[t.type]?.color ?? "#64748b"}1a`,
                            }}
                          >
                            {taskTypeLabel(t.type)}
                          </span>
                          <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                            <Clock size={11} />
                            {t.durationMin} 分钟
                          </span>
                        </div>
                        <div className={`mt-1.5 text-sm font-medium ${done ? "text-slate-400 line-through" : "text-slate-800"}`}>{t.title}</div>
                        {t.description && <p className="mt-1 text-xs leading-relaxed text-slate-500">{t.description}</p>}
                      </div>
                      <button
                        type="button"
                        onClick={() => removeTask(t)}
                        disabled={busyTaskId === t.id}
                        aria-label="删除任务"
                        className="rounded-lg p-1.5 text-slate-300 opacity-100 transition hover:bg-rose-50 hover:text-rose-500 sm:opacity-0 sm:group-hover:opacity-100"
                      >
                        <Trash2 size={15} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* 待复习错题 */}
          <div className={`${cardCls} p-5`}>
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-base font-semibold text-slate-900">
                待复习错题
                {stats.mistakesDue > 0 && (
                  <span className="ml-2 rounded-full bg-rose-50 px-2 py-0.5 text-xs font-semibold text-rose-600">{stats.mistakesDue}</span>
                )}
              </h2>
              <Link href="/mistakes" className="inline-flex items-center gap-0.5 text-xs font-medium text-indigo-600 hover:text-indigo-700">
                去错题本
                <ChevronRight size={14} />
              </Link>
            </div>
            {stats.dueMistakes.length === 0 ? (
              <p className="mt-4 rounded-xl bg-emerald-50/70 px-4 py-3 text-sm text-emerald-700">
                {stats.mistakesTotal === 0 ? "错题本还是空的，做错的题记得收进来，AI 会帮你按遗忘曲线安排复习。" : "今天没有到期需要复习的错题，保持得很好！"}
              </p>
            ) : (
              <ul className="mt-4 space-y-2">
                {stats.dueMistakes.map((m) => (
                  <li key={m.id}>
                    <Link
                      href="/mistakes"
                      className="flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/60 px-3.5 py-2.5 transition hover:border-indigo-200 hover:bg-indigo-50/40"
                    >
                      <SubjectBadge subject={m.subject} />
                      <span className="min-w-0 flex-1 truncate text-sm text-slate-700">{m.question}</span>
                      {m.knowledgePoints.length > 0 && (
                        <span className="hidden shrink-0 rounded-md bg-white px-2 py-0.5 text-[11px] text-slate-500 sm:inline">
                          {m.knowledgePoints[0]}
                        </span>
                      )}
                      <ArrowRight size={14} className="shrink-0 text-slate-300" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* 右侧栏 */}
        <div className="space-y-6">
          {/* 今日打卡 */}
          <div className={`${cardCls} p-5`}>
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">今日打卡</h2>
              {stats.checkin && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-600">
                  <Check size={12} strokeWidth={3} />
                  已打卡
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-slate-400">记录今天的学习状态，帮你观察自己的节奏</p>
            <div className="mt-4 flex flex-wrap gap-2">
              {MOODS.map((m) => (
                <button
                  key={m.value}
                  type="button"
                  onClick={() => {
                    setMood(m.value);
                    setCheckinTouched(true);
                    setCheckinMsg("");
                  }}
                  className={`cursor-pointer rounded-xl border px-2.5 py-2 text-xs transition ${
                    mood === m.value
                      ? "border-indigo-500 bg-indigo-50 font-medium text-indigo-700"
                      : "border-slate-200 bg-white text-slate-600 hover:border-indigo-300"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
            <textarea
              rows={3}
              className={`${inputCls} mt-3`}
              placeholder="今天学了什么、感觉怎么样？写一句话记录一下…"
              maxLength={300}
              value={note}
              onChange={(e) => {
                setNote(e.target.value);
                setCheckinTouched(true);
                setCheckinMsg("");
              }}
            />
            <button type="button" onClick={saveCheckin} disabled={savingCheckin} className={`${btnPrimary} mt-3 w-full`}>
              {savingCheckin && <Spinner />}
              {stats.checkin ? "更新今日打卡" : "完成今日打卡"}
            </button>
            {checkinMsg && <p className="mt-2 text-center text-xs font-medium text-emerald-600">{checkinMsg}</p>}
          </div>

          {/* 快捷入口 */}
          <div className={`${cardCls} p-5`}>
            <h2 className="text-base font-semibold text-slate-900">遇到问题？</h2>
            <div className="mt-4 space-y-2.5">
              <Link
                href="/tutor"
                className="flex items-center gap-3 rounded-2xl bg-gradient-to-r from-indigo-600 to-violet-600 p-3.5 text-white shadow-md shadow-indigo-200 transition hover:from-indigo-500 hover:to-violet-500"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15">
                  <MessageSquareText size={17} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">问 AI 老师</span>
                  <span className="block text-xs text-indigo-100">不会的题、不懂的概念，随时问</span>
                </span>
                <ArrowRight size={16} className="shrink-0 text-indigo-200" />
              </Link>
              <Link
                href="/quizzes"
                className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 transition hover:border-indigo-200 hover:bg-indigo-50/40"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
                  <Sparkles size={17} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-slate-800">来一组测验</span>
                  <span className="block text-xs text-slate-500">AI 按你的薄弱点出题并自动批改</span>
                </span>
                <ArrowRight size={16} className="shrink-0 text-slate-300" />
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* 添加任务弹窗 */}
      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="添加今日任务">
        <form onSubmit={saveAddTask} className="space-y-4">
          <div>
            <label className={labelCls}>科目</label>
            <div className="flex flex-wrap gap-2">
              {subjectOptions.map((s) => (
                <button
                  type="button"
                  key={s}
                  onClick={() => setDraft((d) => ({ ...d, subject: s }))}
                  className={`cursor-pointer rounded-full border px-3 py-1.5 text-sm transition ${
                    draft.subject === s ? "border-indigo-500 bg-indigo-50 font-medium text-indigo-700" : "border-slate-200 bg-white text-slate-600 hover:border-indigo-300"
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className={labelCls} htmlFor="dt-title">
              任务标题
            </label>
            <input
              id="dt-title"
              className={inputCls}
              value={draft.title}
              onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))}
              placeholder="例如：复习函数单调性 + 做 10 道题"
              maxLength={80}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={labelCls} htmlFor="dt-type">
                任务类型
              </label>
              <select id="dt-type" className={inputCls} value={draft.type} onChange={(e) => setDraft((d) => ({ ...d, type: e.target.value }))}>
                {Object.entries(TASK_TYPE_INFO).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls} htmlFor="dt-min">
                预计时长（分钟）
              </label>
              <input
                id="dt-min"
                type="number"
                min={5}
                max={300}
                step={5}
                className={inputCls}
                value={draft.durationMin}
                onChange={(e) => setDraft((d) => ({ ...d, durationMin: Number(e.target.value) }))}
              />
            </div>
          </div>
          <div>
            <label className={labelCls} htmlFor="dt-desc">
              备注 <span className="font-normal text-slate-400">（选填）</span>
            </label>
            <textarea
              id="dt-desc"
              rows={2}
              className={inputCls}
              value={draft.description}
              onChange={(e) => setDraft((d) => ({ ...d, description: e.target.value }))}
              placeholder="具体要完成什么？"
              maxLength={200}
            />
          </div>
          {addError && <ErrorBanner message={addError} />}
          <div className="flex justify-end gap-2 pt-1">
            <button type="button" onClick={() => setAddOpen(false)} className={btnSecondary}>
              取消
            </button>
            <button type="submit" disabled={addSaving} className={btnPrimary}>
              {addSaving && <Spinner />}
              添加到今日
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
