import { useCallback, useEffect, useState } from "react";
import { BarChart3, CheckCircle2, ChevronRight, ClipboardCheck, Flame, NotebookPen, Plus, Sparkles, Wand2 } from "lucide-react";
import { toast } from "@/components/liquid-glass/glass-toast";
import { GlassBadge, GlassButton, GlassCard, GlassTabs } from "@/components/liquid-glass";
import { GlassActionButton } from "@/components/liquid-glass/glass-action-button";
import { GlassCounter } from "@/components/liquid-glass/glass-counter";
import { GlassDateReel } from "@/components/liquid-glass/glass-date-reel";
import { GlassInput } from "@/components/liquid-glass/glass-input";
import { GlassSelect } from "@/components/liquid-glass/glass-select";
import { GlassDialog, GlassDialogContent, GlassDialogFooter, GlassDialogTitle } from "@/components/liquid-glass/glass-dialog";
import {
  GlassPopover,
  GlassPopoverClose,
  GlassPopoverContent,
  GlassPopoverDescription,
  GlassPopoverTitle,
  GlassPopoverTrigger,
} from "@/components/liquid-glass/glass-popover";
import { api } from "@/lib/api";
import { addDays, dayLabel, formatFullCN, fmtMinutes, todayStr } from "@/lib/dates";
import { MOODS, SUBJECTS } from "@/lib/subjects";
import type { SessionUser, StatsOverview, Task } from "@/lib/types";
import { ConfirmDialog, EmptyState, Field, LoadingBlock, PANEL, PlainPill, SectionHead, SUBTLE, Textarea } from "@/components/ui";
import { TaskRow } from "@/components/TaskRow";
import { CheckinPet } from "@/components/CheckinPet";
import { AmbientBackdrop } from "@/components/AmbientBackdrop";

type RangeKey = "today" | "tomorrow" | "dayAfter" | "week";

const MOOD_TABS = [
  { value: "5", label: "极佳" },
  { value: "4", label: "不错" },
  { value: "3", label: "一般" },
  { value: "2", label: "疲惫" },
  { value: "1", label: "低落" },
];

export function DashboardScreen({
  user,
  onNavigate,
}: {
  user: SessionUser;
  onNavigate: (route: string, params?: Record<string, unknown>) => void;
}) {
  const [stats, setStats] = useState<StatsOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [range, setRange] = useState<RangeKey>("today");
  const [tasks, setTasks] = useState<Task[]>([]);
  const [tasksLoading, setTasksLoading] = useState(false);

  const [addOpen, setAddOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Task | null>(null);

  const [mood, setMood] = useState<number>(4);
  const [checkinNote, setCheckinNote] = useState("");
  const [checkinError, setCheckinError] = useState<string | null>(null);
  const [celebrateToken, setCelebrateToken] = useState(0);
  const [patToken, setPatToken] = useState(0);

  const today = todayStr();

  const loadStats = useCallback(async () => {
    try {
      const res = await api<{ stats: StatsOverview }>("/api/stats");
      setStats(res.stats);
      if (res.stats.checkin) {
        setMood(res.stats.checkin.mood);
        setCheckinNote(res.stats.checkin.note || "");
      }
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadTasks = useCallback(async (r: RangeKey) => {
    setTasksLoading(true);
    try {
      const from = r === "today" || r === "week" ? today : addDays(today, r === "tomorrow" ? 1 : 2);
      const to = r === "week" ? addDays(today, 6) : from;
      const res = await api<{ tasks: Task[] }>(`/api/tasks?from=${from}&to=${to}`);
      setTasks(res.tasks);
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setTasksLoading(false);
    }
  }, [today]);

  useEffect(() => {
    void loadStats();
  }, [loadStats]);

  useEffect(() => {
    void loadTasks(range);
  }, [range, loadTasks]);

  async function toggleTask(task: Task) {
    try {
      const next = task.status === "done" ? "pending" : "done";
      await api(`/api/tasks/${task.id}`, { method: "PATCH", body: { status: next } });
      setTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, status: next } : t)));
      void loadStats();
    } catch (e) {
      toast((e as Error).message);
    }
  }

  async function submitCheckin() {
    setCheckinError(null);
    try {
      await api("/api/checkins", { method: "POST", body: { mood, note: checkinNote.trim() || undefined } });
      toast.success("今日打卡已完成", { description: MOODS.find((m) => m.value === mood)?.label });
      await loadStats();
      setCelebrateToken((n) => n + 1);
    } catch (e) {
      setCheckinError((e as Error).message);
      throw e;
    }
  }

  if (loading) {
    return (
      <div className="px-4 pt-4">
        <LoadingBlock label="正在加载…" />
      </div>
    );
  }

  const total = stats?.todayTotal ?? 0;
  const done = stats?.todayDone ?? 0;
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;
  const streak = stats?.streak ?? 0;

  return (
    <div className="space-y-5 px-4 pt-2 pb-6">
      <div className="pt-2">
        <div className={`text-xs font-semibold ${SUBTLE}`}>{formatFullCN(today)}</div>
        <h1 className="mt-1 font-art text-[30px] leading-tight text-[#1e1b4b] dark:text-white">{user.displayName}，你好呀</h1>
      </div>

      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
          {error} <button type="button" className="ml-2 font-semibold underline" onClick={() => void loadStats()}>重试</button>
        </div>
      )}

      {/* 首页打卡区：动态精灵桌宠 + Live 液态玻璃 + 心情透镜 */}
      <AmbientBackdrop variant="aurora" className="rounded-[32px] p-3.5 shadow-[0_18px_44px_rgba(99,102,241,0.12)]">
        <div className="relative z-10 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <h2 className="font-art text-[24px] text-[#312e81] dark:text-white">今日打卡</h2>
              <GlassBadge>New</GlassBadge>
            </div>
            <GlassPopover from="bottom">
              <GlassPopoverTrigger aria-label="精灵互动提示" className="w-12 px-0">
                <Wand2 />
              </GlassPopoverTrigger>
              <GlassPopoverContent side="bottom" align="end">
                <GlassPopoverTitle>和桌宠「小径」一起玩</GlassPopoverTitle>
                <GlassPopoverDescription>点点小径的脸颊或头顶可以摸头互动，连续摸几下它会害羞哦。</GlassPopoverDescription>
                <div className="mt-2 flex flex-col gap-1.5">
                  <GlassPopoverClose variant="solid" className="justify-center" onClick={() => setPatToken((n) => n + 1)}>
                    让它给我打个气
                  </GlassPopoverClose>
                </div>
              </GlassPopoverContent>
            </GlassPopover>
          </div>

          <div className="flex items-center gap-2">
            <div className="w-[196px] shrink-0">
              <CheckinPet
                mood={mood}
                checkedIn={!!stats?.checkin}
                streak={streak}
                celebrateToken={celebrateToken}
                patToken={patToken}
              />
            </div>
            <div className="min-w-0 flex-1 space-y-2.5">
              <GlassCard live surface="liquid" className="rounded-[24px] p-3.5">
                <div className="flex items-center gap-1 text-xs font-semibold text-[#9a3412] dark:text-orange-200">
                  <Flame className="size-3.5 text-orange-500" />
                  连续打卡
                </div>
                <div className="mt-1 flex items-baseline gap-1">
                  <GlassCounter value={streak} className="font-art text-[42px] leading-none text-[#c2410c] dark:text-amber-300" />
                  <span className="font-art text-lg text-[#c2410c] dark:text-amber-200">天</span>
                </div>
                <div className="mt-2">
                  {stats?.checkin ? <PlainPill tone="green">今日已点亮</PlainPill> : <PlainPill tone="blue">等你点亮</PlainPill>}
                </div>
              </GlassCard>
            </div>
          </div>

          <GlassTabs
            aria-label="今天的心情状态"
            options={MOOD_TABS}
            value={String(mood)}
            onValueChange={(v) => setMood(Number(v))}
            size="md"
            surface="liquid"
            className="w-full"
          />

          <GlassInput
            size="lg"
            surface="liquid"
            className="w-full"
            placeholder="写一句今天的心情吧…"
            value={checkinNote}
            onValueChange={setCheckinNote}
            clearLabel="清除"
            aria-label="打卡心情备注"
          />

          <div className="flex justify-center pt-0.5">
            <GlassActionButton
              size="lg"
              material="tinted"
              className="bg-[#3291FF] text-white"
              icon={<Sparkles />}
              pendingLabel="点亮中…"
              successLabel="打卡成功"
              errorLabel="没打上，再试一次"
              resetAfter={2600}
              onAction={submitCheckin}
            >
              {stats?.checkin ? "更新今日打卡" : "记录今天 · 立即打卡"}
            </GlassActionButton>
          </div>
          {checkinError && <p className="text-center text-xs font-medium text-rose-600 dark:text-rose-300">{checkinError}</p>}
        </div>
      </AmbientBackdrop>

      {/* 学习进度 */}
      <AmbientBackdrop variant="sky" className="rounded-[28px] p-3">
        <GlassCard className="relative z-10 rounded-[22px] p-5">
          <div className="flex items-center justify-between">
            <span className="font-art text-xl">今日学习进度</span>
            <GlassBadge>AI</GlassBadge>
          </div>
          <div className="mt-3 flex items-end justify-between gap-3">
            <div className="flex items-baseline">
              <GlassCounter value={pct} className="font-art text-5xl leading-none text-[#1d4ed8] dark:text-sky-300" />
              <span className="font-art text-2xl text-[#1d4ed8] dark:text-sky-300">%</span>
            </div>
            <div className={`text-xs font-medium ${SUBTLE}`}>
              {done}/{total} 项 · {fmtMinutes(stats?.todayMinutesDone ?? 0)}
            </div>
          </div>
          <div className="mt-4 h-2 overflow-hidden rounded-full bg-black/[0.07] dark:bg-white/15">
            <div className="h-full rounded-full bg-gradient-to-r from-[#3291FF] to-[#8b5cf6] transition-all duration-500" style={{ width: `${pct}%` }} />
          </div>
        </GlassCard>
      </AmbientBackdrop>

      <div>
        <SectionHead
          title="学习任务"
          right={
            <GlassButton
              size="md"
              icon={<Plus />}
              aria-label="新建任务"
              material="tinted"
              className="w-10 !px-0 bg-[#3291FF] text-white"
              onClick={() => {
                setEditingTask(null);
                setAddOpen(true);
              }}
            />
          }
        />
        <div className="mb-3">
          <GlassTabs
            aria-label="任务日期范围"
            options={[
              { value: "today", label: "今天" },
              { value: "tomorrow", label: "明天" },
              { value: "dayAfter", label: "后天" },
              { value: "week", label: "近7天" },
            ]}
            value={range}
            onValueChange={(v) => setRange(v as RangeKey)}
            size="md"
            className="w-full"
          />
        </div>

        {tasksLoading ? (
          <div className={`${PANEL} p-6 text-center text-sm ${SUBTLE}`}>加载中…</div>
        ) : tasks.length === 0 ? (
          <EmptyState
            icon={<CheckCircle2 className="size-5" />}
            title={`${dayLabel(range === "today" ? today : range === "tomorrow" ? addDays(today, 1) : addDays(today, 2), today)}暂无任务`}
            action={
              !stats?.hasProfile ? (
                <GlassButton size="md" material="tinted" className="bg-[#3291FF] text-white" icon={<Sparkles />} onClick={() => onNavigate("plan")}>
                  制定学习计划
                </GlassButton>
              ) : undefined
            }
          />
        ) : (
          <div className={`${PANEL} divide-y divide-black/[0.06] px-4 dark:divide-white/[0.08]`}>
            {tasks.map((t) => (
              <div key={t.id} className="py-1">
                {range === "week" && (
                  <div className="pt-2">
                    <PlainPill tone="blue">{dayLabel(t.date, today)}</PlainPill>
                  </div>
                )}
                <TaskRow
                  task={t}
                  onToggle={(task) => void toggleTask(task)}
                  onEdit={(task) => {
                    setEditingTask(task);
                    setAddOpen(true);
                  }}
                  onDelete={(task) => setDeleteTarget(task)}
                />
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="grid grid-cols-3 gap-3">
        <div className={`${PANEL} p-3.5`}>
          <div className={`text-xs font-semibold ${SUBTLE}`}>本周学习</div>
          <div className="mt-1.5 flex items-baseline">
            <GlassCounter value={Math.round(((stats?.weekMinutes ?? 0) / 60) * 10) / 10} format={{ maximumFractionDigits: 1 }} className="font-art text-2xl" />
            <span className="ml-0.5 text-xs">h</span>
          </div>
        </div>
        <div className={`${PANEL} p-3.5`}>
          <div className={`text-xs font-semibold ${SUBTLE}`}>测验均分</div>
          <div className="mt-1.5 font-art text-2xl">
            {stats?.quizAvg !== null && stats?.quizAvg !== undefined ? <GlassCounter value={Math.round(stats.quizAvg)} /> : "—"}
          </div>
        </div>
        <div className={`${PANEL} p-3.5`}>
          <div className={`text-xs font-semibold ${SUBTLE}`}>待复习</div>
          <div className="mt-1.5 font-art text-2xl text-[#3291FF]">
            <GlassCounter value={stats?.mistakesDue ?? 0} />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <GlassButton size="lg" material="tinted" className="w-full justify-start bg-white dark:bg-[#141417]" icon={<ClipboardCheck />} onClick={() => onNavigate("quizzes")}>
          测验测评
        </GlassButton>
        <GlassButton size="lg" material="tinted" className="w-full justify-start bg-white dark:bg-[#141417]" icon={<BarChart3 />} onClick={() => onNavigate("reports")}>
          学情报告
        </GlassButton>
      </div>

      {(stats?.mistakesDue ?? 0) > 0 && (
        <GlassButton size="lg" material="tinted" className="w-full justify-between bg-amber-500/10 text-amber-800 dark:bg-amber-500/15 dark:text-amber-200" icon={<NotebookPen />} iconPosition="start" onClick={() => onNavigate("mistakes")}>
          <span className="flex-1 text-left">{stats?.mistakesDue} 道错题待复习</span>
          <ChevronRight />
        </GlassButton>
      )}

      <AddOrEditTaskDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        task={editingTask}
        defaultDate={today}
        onSaved={() => {
          void loadTasks(range);
          void loadStats();
        }}
      />

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(o) => { if (!o) setDeleteTarget(null); }}
        title="删除这条任务？"
        description={deleteTarget ? `「${deleteTarget.title}」` : ""}
        confirmText="删除"
        danger
        onConfirm={async () => {
          if (!deleteTarget) return;
          await api(`/api/tasks/${deleteTarget.id}`, { method: "DELETE" });
          toast.success("任务已删除");
          setDeleteTarget(null);
          void loadTasks(range);
          void loadStats();
        }}
      />
    </div>
  );
}

export function AddOrEditTaskDialog({
  open,
  onOpenChange,
  task,
  defaultDate,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  task?: Task | null;
  defaultDate: string;
  onSaved: () => void;
}) {
  const [title, setTitle] = useState("");
  const [subject, setSubject] = useState<string>("数学");
  const [type, setType] = useState<string>("learn");
  const [duration, setDuration] = useState("40");
  const [date, setDate] = useState(defaultDate);
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setTitle(task?.title ?? "");
      setSubject(task?.subject ?? "数学");
      setType(task?.type ?? "learn");
      setDuration(String(task?.durationMin ?? 40));
      setDate(task?.date ?? defaultDate);
      setDescription(task?.description ?? "");
      setError(null);
    }
  }, [open, task, defaultDate]);

  async function save() {
    setError(null);
    if (!title.trim()) {
      setError("请填写任务标题");
      return;
    }
    const dur = Number(duration);
    if (!Number.isFinite(dur) || dur < 5 || dur > 300) {
      setError("时长需为 5–300 分钟");
      return;
    }
    try {
      if (task) {
        await api(`/api/tasks/${task.id}`, {
          method: "PATCH",
          body: { title: title.trim(), subject, type, durationMin: dur, date: date || defaultDate, description: description.trim() },
        });
        toast.success("任务已更新");
      } else {
        await api("/api/tasks", {
          method: "POST",
          body: { title: title.trim(), subject, type, durationMin: dur, date: date || defaultDate, description: description.trim() },
        });
        toast.success("已添加学习任务");
      }
      onOpenChange(false);
      onSaved();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <GlassDialog open={open} onOpenChange={onOpenChange}>
      <GlassDialogContent className="max-w-[24rem]">
        <div className="flex min-h-0 flex-col gap-3.5">
          <GlassDialogTitle>{task ? "编辑任务" : "新建学习任务"}</GlassDialogTitle>
          <div className="min-h-0 space-y-3.5 overflow-y-auto pr-1">
            <Field label="任务标题" error={error && !title.trim() ? error : null}>
              <GlassInput size="md" className="w-full" value={title} onValueChange={setTitle} placeholder="例如：完成导数专题练习 10 题" clearLabel="清除" />
            </Field>
            <GlassSelect
              label="科目"
              options={SUBJECTS.map((s) => ({ value: s, label: s }))}
              value={subject}
              onValueChange={(v) => v && setSubject(v)}
              className="w-full"
            />
            <Field label="任务类型">
              <GlassTabs
                aria-label="任务类型"
                options={[
                  { value: "learn", label: "新知" },
                  { value: "practice", label: "练习" },
                  { value: "review", label: "复习" },
                  { value: "mistake", label: "错题" },
                ]}
                value={type}
                onValueChange={setType}
                size="md"
                className="w-full"
              />
            </Field>
            <Field label="日期">
              <div className="flex justify-center rounded-2xl bg-black/[0.02] py-1 dark:bg-white/[0.03]">
                <GlassDateReel
                  mode="date"
                  locale="zh-CN"
                  value={date || defaultDate}
                  onValueChange={(v) => v && setDate(v)}
                  min={addDays(defaultDate, -365)}
                  max={addDays(defaultDate, 730)}
                  aria-label="任务日期"
                />
              </div>
            </Field>
            <Field label="时长（分钟）" error={error && title.trim() ? error : null}>
              <GlassInput size="md" className="w-full" type="number" inputMode="numeric" value={duration} onValueChange={setDuration} clearLabel="清除" />
            </Field>
            <Field label="备注">
              <Textarea value={description} onChange={setDescription} rows={2} placeholder="补充具体要求（选填）…" />
            </Field>
          </div>
        </div>
        <GlassDialogFooter stack={false}>
          <GlassButton size="lg" material="tinted" className="bg-black/[0.07] text-[#0b0b0c] dark:bg-white/12 dark:text-white" onClick={() => onOpenChange(false)}>
            取消
          </GlassButton>
          <GlassButton size="lg" material="tinted" className="bg-[#3291FF] text-white" onClick={save}>
            保存
          </GlassButton>
        </GlassDialogFooter>
      </GlassDialogContent>
    </GlassDialog>
  );
}
