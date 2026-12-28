import { useCallback, useEffect, useRef, useState } from "react";
import { CalendarPlus, RefreshCw, Sparkles } from "lucide-react";
import { toast } from "@/components/liquid-glass/glass-toast";
import { GlassActionButton, GlassButton, GlassCounter, GlassTabs } from "@/components/liquid-glass";
import { GlassInput } from "@/components/liquid-glass/glass-input";
import { GlassSelect } from "@/components/liquid-glass/glass-select";
import {
  GlassAccordion,
  GlassAccordionClose,
  GlassAccordionContent,
  GlassAccordionItem,
  GlassAccordionList,
  GlassAccordionNext,
  GlassAccordionPrevious,
  GlassAccordionTrigger,
} from "@/components/liquid-glass/glass-accordion";
import { GlassDateReel } from "@/components/liquid-glass/glass-date-reel";
import RangeSlider from "@/components/liquid-glass/controls/RangeSlider";
import { api } from "@/lib/api";
import { diffDays, formatMD, todayStr, WEEKDAY_CN } from "@/lib/dates";
import { SUBJECTS, taskTypeLabel } from "@/lib/subjects";
import type { Plan, PlanPhase, PlanTemplateTask, StudyProfile, Task } from "@/lib/types";
import { EmptyState, Field, GlassCheck, LoadingBlock, PANEL, PlainPill, SectionHead, SUBTLE, SubjectTag, Textarea } from "@/components/ui";
import { useTheme } from "@/lib/theme";
import { AmbientBackdrop } from "@/components/AmbientBackdrop";

const DEFAULT_PROFILE: StudyProfile = {
  subjects: ["数学", "英语"],
  weakSubjects: [],
  target: "夯实基础，稳步提升薄弱科目",
  targetDate: null,
  dailyMinutes: 120,
  daysPerWeek: 6,
  notes: "",
};

interface Bundle {
  plan: Plan | null;
  phases: PlanPhase[];
  templates: PlanTemplateTask[];
  tasks: Task[];
}

function GlassSlider({
  label,
  min,
  max,
  step,
  value,
  onChange,
  theme,
}: {
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (value: number) => void;
  theme: "light" | "dark";
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ left: 0, top: 0, width: 0, height: 0 });

  useEffect(() => {
    const update = () => {
      const el = wrapRef.current;
      const track = el?.querySelector("canvas")?.parentElement as HTMLElement | undefined;
      if (!el || !track) return;
      const r = track.getBoundingClientRect();
      const wr = el.getBoundingClientRect();
      setBox((prev) => {
        const next = { left: r.left - wr.left, top: r.top - wr.top, width: r.width, height: r.height };
        return prev.left === next.left && prev.top === next.top && prev.width === next.width && prev.height === next.height ? prev : next;
      });
    };
    update();
    const ro = new ResizeObserver(update);
    if (wrapRef.current) ro.observe(wrapRef.current);
    return () => ro.disconnect();
  });

  const unit = 12 / 32;
  const thumbW = 132 * unit;
  const thumbH = 68 * unit;
  const trackH = 12;
  const pct = max > min ? Math.max(0, Math.min(1, (value - min) / (max - min))) : 0;

  return (
    <div ref={wrapRef} className="glass-slider relative">
      <RangeSlider
        label={label}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={onChange}
        theme={theme}
        color="#3291FF"
        showValue
        size="md"
      />
      {box.width > 0 && (
        <div aria-hidden="true" className="pointer-events-none absolute" style={{ left: box.left, top: box.top, width: box.width, height: box.height }}>
          <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 overflow-hidden rounded-full bg-[#d4d4d8] dark:bg-[#34353b]" style={{ height: trackH }}>
            <div className="h-full rounded-full bg-[#3291FF]" style={{ width: `${pct * 100}%` }} />
          </div>
          <div
            className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-black/[0.08] bg-white shadow-[0_2px_8px_rgba(0,0,0,0.12),inset_0_1px_0_rgba(255,255,255,0.9)] dark:border-white/20 dark:bg-[#f4f4f6]"
            style={{ left: `clamp(${thumbW / 2}px, ${pct * 100}%, calc(100% - ${thumbW / 2}px))`, width: thumbW, height: thumbH }}
          />
        </div>
      )}
    </div>
  );
}

export function PlanScreen({ onNavigate: _onNavigate }: { onNavigate: (route: string, params?: Record<string, unknown>) => void }) {
  void _onNavigate;
  const theme = useTheme();
  const [view, setView] = useState<"plan" | "phases" | "profile">("plan");
  const [profile, setProfile] = useState<StudyProfile>(DEFAULT_PROFILE);
  const [bundle, setBundle] = useState<Bundle>({ plan: null, phases: [], templates: [], tasks: [] });
  const [loading, setLoading] = useState(true);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [extending, setExtending] = useState(false);
  const [targetDateInput, setTargetDateInput] = useState("");
  const [weekdayFilter, setWeekdayFilter] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      const [pRes, bRes] = await Promise.all([
        api<{ profile: StudyProfile | null }>("/api/profile"),
        api<Bundle>("/api/plans/current"),
      ]);
      if (pRes.profile) {
        setProfile({ ...DEFAULT_PROFILE, ...pRes.profile });
        setTargetDateInput(pRes.profile.targetDate ?? "");
      }
      setBundle(bRes);
      if (!bRes.plan) setView("profile");
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function toggleSubject(list: "subjects" | "weakSubjects", s: string, checked: boolean) {
    setProfile((prev) => {
      if (list === "subjects") {
        const next = checked ? [...prev.subjects, s] : prev.subjects.filter((x) => x !== s);
        return { ...prev, subjects: next, weakSubjects: prev.weakSubjects.filter((w) => next.includes(w)) };
      }
      const next = checked ? [...prev.weakSubjects, s] : prev.weakSubjects.filter((x) => x !== s);
      return { ...prev, weakSubjects: next };
    });
  }

  async function saveProfileOnly() {
    setProfileError(null);
    if (!profile.subjects.length) {
      setProfileError("请至少选择一门科目");
      return;
    }
    try {
      const body = { ...profile, targetDate: targetDateInput || null };
      await api("/api/profile", { method: "PUT", body });
      toast.success("学习档案已保存");
    } catch (e) {
      setProfileError((e as Error).message);
    }
  }

  async function extendSchedule() {
    setExtending(true);
    try {
      await api("/api/plans/extend", { method: "POST" });
      await load();
      toast.success("后续日程已顺延排期");
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setExtending(false);
    }
  }

  if (loading) {
    return <div className="px-4 pt-6"><LoadingBlock label="正在加载学习计划…" /></div>;
  }

  const { plan, phases, templates, tasks } = bundle;
  const upcomingTasks = [...tasks].filter((t) => t.date >= todayStr()).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 30);
  const weekdaysShown = weekdayFilter ? templates.filter((t) => t.weekday === weekdayFilter) : templates;

  return (
    <div className="space-y-4 px-4 pt-2 pb-6">
      <div className="flex items-center justify-between pt-2">
        <h1 className="font-art text-[28px]">学习计划</h1>
        <GlassButton
          size="md"
          icon={<RefreshCw />}
          className="w-10 !px-0"
          aria-label="刷新计划"
          onClick={() => void load()}
        />
      </div>

      <GlassTabs
        aria-label="计划视图"
        options={[
          { value: "plan", label: "计划总览" },
          { value: "phases", label: "阶段模板" },
          { value: "profile", label: "学习档案" },
        ]}
        value={view}
        onValueChange={setView}
        size="md"
        className="w-full"
      />

      {view === "plan" && (
        <>
          {plan ? (
            <>
              <div className={`${PANEL} p-4`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="font-art text-lg">{plan.title}</h2>
                    <div className={`mt-1 text-xs ${SUBTLE}`}>
                      {formatMD(plan.startDate)} – {formatMD(plan.endDate)} · <GlassCounter value={diffDays(plan.startDate, plan.endDate) + 1} /> 天
                    </div>
                  </div>
                  <PlainPill tone="green">进行中</PlainPill>
                </div>
                {plan.goal && (
                  <div className="mt-3 rounded-xl bg-[#3291FF]/[0.08] px-3.5 py-2.5 text-xs font-medium text-[#1673d1] dark:text-[#6cb4ff]">
                    目标：{plan.goal}
                  </div>
                )}
                {plan.overview && (
                  <p className="mt-3 whitespace-pre-wrap text-[13px] leading-relaxed text-[#3f3f46] dark:text-zinc-200">{plan.overview}</p>
                )}
              </div>

              <div className="flex h-12 items-center gap-2">
                <GlassButton size="lg" className="min-w-0 flex-1" icon={<Sparkles />} onClick={() => setView("profile")}>
                  调整档案
                </GlassButton>
                <GlassButton size="lg" material="tinted" className="bg-[#3291FF] text-white" disabled={extending} onClick={() => void extendSchedule()}>
                  {extending ? "顺延中…" : "顺延排期"}
                </GlassButton>
              </div>

              <div>
                <SectionHead title="近期日程任务" right={<PlainPill>{upcomingTasks.length} 项</PlainPill>} />
                {upcomingTasks.length === 0 ? (
                  <EmptyState
                    icon={<CalendarPlus className="size-5" />}
                    title="近期暂无排期任务"
                    description="点击顺延排期，或在学习档案中调整每周学习天数"
                  />
                ) : (
                  <div className="space-y-3">
                    {Object.entries(
                      upcomingTasks.reduce<Record<string, Task[]>>((acc, t) => {
                        (acc[t.date] ||= []).push(t);
                        return acc;
                      }, {})
                    ).map(([date, list]) => (
                      <div key={date} className={`${PANEL} p-4`}>
                        <div className="mb-2.5 flex items-center justify-between">
                          <span className="text-sm font-semibold">{date}</span>
                          <span className={`text-xs ${SUBTLE}`}>{list.length} 项</span>
                        </div>
                        <div className="space-y-3">
                          {list.map((t) => (
                            <div key={t.id} className="border-t border-black/[0.05] pt-3 first:border-0 first:pt-0 dark:border-white/[0.07]">
                              <div className="text-sm font-medium">{t.title}</div>
                              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                                <SubjectTag subject={t.subject} small />
                                <span className={`text-xs ${SUBTLE}`}>{taskTypeLabel(t.type)} · {t.durationMin} 分钟</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : (
            <EmptyState
              icon={<Sparkles className="size-5" />}
              title="还没有专属学习计划"
              description="填写学习档案，AI 将为你生成阶段目标与每日任务"
              action={
                <GlassButton size="md" material="tinted" className="bg-[#3291FF] text-white" onClick={() => setView("profile")}>
                  填写学习档案
                </GlassButton>
              }
            />
          )}
        </>
      )}

      {view === "phases" && (
        <>
          {phases.length > 0 ? (
            <AmbientBackdrop variant="mint" className="rounded-3xl p-4">
              <GlassAccordion variant="pills" className="relative z-10 flex w-full flex-col items-center gap-4" defaultValue={[String(phases[0].id)]}>
                <GlassAccordionList aria-label="阶段规划" className="w-full items-center">
                  {phases.map((ph) => (
                    <GlassAccordionItem key={ph.id} value={String(ph.id)}>
                      <GlassAccordionTrigger className="font-art text-[15px]">
                        第 {ph.idx} 阶段
                      </GlassAccordionTrigger>
                      <GlassAccordionContent>
                        <div className="w-[min(74vw,19rem)] space-y-2 text-xs leading-relaxed">
                          <div className="font-art text-base text-[#1673d1] dark:text-[#6cb4ff]">{ph.title}</div>
                          <div className="font-semibold text-[#3291FF]">{formatMD(ph.startDate)} – {formatMD(ph.endDate)}</div>
                          {ph.focus && <p>{ph.focus}</p>}
                          {ph.goals.length > 0 && (
                            <ul className="space-y-1.5 pt-1">
                              {ph.goals.map((g, i) => (
                                <li key={i} className="flex items-start gap-1.5">
                                  <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-[#3291FF]" />
                                  <span>{g}</span>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      </GlassAccordionContent>
                    </GlassAccordionItem>
                  ))}
                </GlassAccordionList>
                <div className="flex items-center gap-3">
                  <GlassAccordionPrevious aria-label="上一阶段" />
                  <GlassAccordionNext aria-label="下一阶段" />
                  <GlassAccordionClose aria-label="收起阶段卡片" />
                </div>
              </GlassAccordion>
            </AmbientBackdrop>
          ) : (
            <EmptyState title="暂无阶段规划" description="生成学习计划后会展示分阶段目标" />
          )}

          <div>
            <SectionHead title="每周模板任务" />
            {templates.length > 0 ? (
              <>
                <div className="mb-3">
                  <GlassSelect
                    label="按星期筛选"
                    placeholder="全部星期"
                    options={[
                      { value: "all", label: "全部星期" },
                      ...[1, 2, 3, 4, 5, 6, 7].map((d) => ({ value: String(d), label: WEEKDAY_CN[d] })),
                    ]}
                    value={weekdayFilter ? String(weekdayFilter) : "all"}
                    onValueChange={(v) => setWeekdayFilter(!v || v === "all" ? null : Number(v))}
                    className="w-full"
                  />
                </div>
                <div className={`${PANEL} divide-y divide-black/[0.06] px-4 dark:divide-white/[0.08]`}>
                  {weekdaysShown.map((t) => (
                    <div key={t.id} className="flex items-center justify-between gap-3 py-3">
                      <div className="min-w-0">
                        <div className="text-sm font-medium">{t.title}</div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          <span className={`text-xs ${SUBTLE}`}>{WEEKDAY_CN[t.weekday]}</span>
                          <SubjectTag subject={t.subject} small />
                          <span className={`text-xs ${SUBTLE}`}>{t.durationMin} 分钟</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <p className={`text-xs ${SUBTLE}`}>生成计划后将在这里展示每周模板</p>
            )}
          </div>
        </>
      )}

      {view === "profile" && (
        <div className={`${PANEL} space-y-5 p-4`}>
          <Field label="学习科目">
            <div className="grid grid-cols-3 gap-y-3 rounded-2xl bg-black/[0.03] p-3 dark:bg-white/[0.04]">
              {SUBJECTS.map((s) => (
                <GlassCheck
                  key={s}
                  label={s}
                  size="sm"
                  checked={profile.subjects.includes(s)}
                  onChange={(checked: boolean) => toggleSubject("subjects", s, checked)}
                />
              ))}
            </div>
          </Field>

          {profile.subjects.length > 0 && (
            <Field label="薄弱科目">
              <div className="grid grid-cols-3 gap-y-3 rounded-2xl bg-black/[0.03] p-3 dark:bg-white/[0.04]">
                {profile.subjects.map((s) => (
                  <GlassCheck
                    key={s}
                    label={s}
                    size="sm"
                    checked={profile.weakSubjects.includes(s)}
                    onChange={(checked: boolean) => toggleSubject("weakSubjects", s, checked)}
                  />
                ))}
              </div>
            </Field>
          )}

          <Field label="阶段目标">
            <GlassInput
              size="lg"
              className="w-full"
              placeholder="例如：期末数学提高到 125 分"
              value={profile.target}
              onValueChange={(v) => setProfile((p) => ({ ...p, target: v }))}
              clearLabel="清除"
            />
          </Field>

          <Field label="目标日期">
            <div className="flex justify-center py-1">
              <GlassDateReel
                mode="date"
                locale="zh-CN"
                aria-label="目标日期"
                value={targetDateInput || null}
                onValueChange={(v) => setTargetDateInput(v ?? "")}
                min="2024-01-01"
                max="2035-12-31"
              />
            </div>
          </Field>

          <div>
            <GlassSlider
              label="每日可用学习时长"
              min={30}
              max={720}
              step={15}
              value={profile.dailyMinutes}
              onChange={(v: number) => setProfile((p) => ({ ...p, dailyMinutes: v }))}
              theme={theme}
            />
          </div>

          <Field label="每周学习天数">
            <GlassTabs
              aria-label="每周学习天数"
              options={[1, 2, 3, 4, 5, 6, 7].map((n) => ({ value: String(n), label: `${n}天` }))}
              value={String(profile.daysPerWeek)}
              onValueChange={(v) => setProfile((p) => ({ ...p, daysPerWeek: Number(v) }))}
              size="md"
              className="w-full"
            />
          </Field>

          <Field label="补充说明">
            <Textarea value={profile.notes} onChange={(v) => setProfile((p) => ({ ...p, notes: v }))} rows={3} placeholder="例如：晚自习到 21:30，周末上午整块刷题" />
          </Field>

          {profileError && <p className="text-xs text-[#dc2626] dark:text-rose-400">{profileError}</p>}

          <div className="space-y-2.5 pt-1">
            <div className="flex justify-center">
              <GlassActionButton
                size="lg"
                material="tinted"
                className="bg-[#3291FF] text-white"
                icon={<Sparkles />}
                pendingLabel="AI 正在定制计划…"
                successLabel="学习计划已生成"
                errorLabel="生成失败，点击重试"
                onAction={async () => {
                  setProfileError(null);
                  if (!profile.subjects.length) {
                    const msg = "请至少选择一门科目";
                    setProfileError(msg);
                    throw new Error(msg);
                  }
                  const body = { ...profile, targetDate: targetDateInput || null };
                  const res = await api<Bundle & { ok: boolean }>("/api/plans/generate", { method: "POST", body });
                  setBundle(res);
                }}
                onActionError={(err) => {
                  setProfileError((err as Error)?.message || "生成失败，请重试");
                }}
                sweep={{
                  from: "center",
                  colors: ["#0b3fb8", "#3291ff", "#60a5fa", "#dbeafe"],
                  change: () => setView("plan"),
                }}
              >
                AI 生成学习计划
              </GlassActionButton>
            </div>
            <GlassButton size="lg" className="w-full" onClick={() => void saveProfileOnly()}>
              仅保存档案
            </GlassButton>
          </div>
        </div>
      )}
    </div>
  );
}
