import { all, get, run } from "./db";
import { addDays, diffDays, isValidDateStr, nowISO, todayStr, weekdayOf } from "./dates";
import type { Plan, PlanPhase, PlanTemplateTask, StudyProfile, Task } from "./types";

export function minDate(a: string, b: string): string {
  return a <= b ? a : b;
}
export function maxDate(a: string, b: string): string {
  return a >= b ? a : b;
}

function str(v: unknown, fallback = ""): string {
  return typeof v === "string" ? v.trim() : fallback;
}

function asRecord(v: unknown): Record<string, unknown> {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}

function normalizeSubject(raw: string, allowed: string[]): string {
  const s = raw.trim();
  if (allowed.includes(s)) return s;
  const hit = allowed.find((a) => s && (s.includes(a) || a.includes(s)));
  return hit ?? allowed[0];
}

const TYPE_ALIASES: Record<string, string> = {
  learn: "learn", new: "learn", study: "learn", 新知: "learn", 新知学习: "learn", 学习: "learn",
  practice: "practice", exercise: "practice", 练习: "practice", 练习巩固: "practice", 刷题: "practice",
  review: "review", 复习: "review", 复习回顾: "review", 回顾: "review",
  mistake: "mistake", 错题: "mistake", 错题复盘: "mistake", 复盘: "mistake",
};

function normalizeType(raw: string): string | null {
  const t = raw.trim().toLowerCase();
  if (!t) return "learn";
  if (t.includes("rest") || t.includes("休息") || t.includes("break")) return null;
  return TYPE_ALIASES[t] ?? TYPE_ALIASES[t.replace(/\s+/g, "")] ?? "learn";
}

export interface NormalizedTemplateTask {
  subject: string;
  title: string;
  description: string;
  durationMin: number;
  type: string;
}

export interface NormalizedPlan {
  title: string;
  goal: string;
  overview: string;
  phases: { title: string; startDate: string; endDate: string; focus: string; goals: string[] }[];
  templates: Record<number, NormalizedTemplateTask[]>;
}

export function normalizePlan(raw: Record<string, unknown>, profile: StudyProfile, startDate: string, endDate: string): NormalizedPlan {
  const title = str(raw.title, "我的专属学习计划").slice(0, 80) || "我的专属学习计划";
  const goal = str(raw.goal, profile.target).slice(0, 200);
  const overview = str(raw.overview).slice(0, 600);

  const rawPhases = Array.isArray(raw.phases) ? raw.phases : [];
  const phases: NormalizedPlan["phases"] = [];
  for (const item of rawPhases) {
    const p = asRecord(item);
    let s = str(p.start_date ?? p.startDate);
    let e = str(p.end_date ?? p.endDate);
    if (!isValidDateStr(s) || !isValidDateStr(e)) continue;
    if (s < startDate) s = startDate;
    if (e > endDate) e = endDate;
    if (s > e) continue;
    const goalsRaw = Array.isArray(p.goals) ? p.goals : [];
    const goals = goalsRaw.map((g) => str(g)).filter(Boolean).slice(0, 6);
    phases.push({
      title: str(p.title, `第 ${phases.length + 1} 阶段`).slice(0, 60),
      startDate: s,
      endDate: e,
      focus: str(p.focus).slice(0, 300),
      goals,
    });
    if (phases.length >= 8) break;
  }
  phases.sort((a, b) => (a.startDate < b.startDate ? -1 : a.startDate > b.startDate ? 1 : 0));
  if (phases.length === 0) {
    phases.push({
      title: "全程学习计划",
      startDate,
      endDate,
      focus: "夯实基础，查漏补缺，稳步提升",
      goals: ["按计划完成每日学习任务", "坚持错题复盘与阶段总结"],
    });
  }

  const allowed = profile.subjects.length ? profile.subjects : ["数学"];
  const templates: Record<number, NormalizedTemplateTask[]> = { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [], 7: [] };
  const rawTpl = raw.weekly_template ?? raw.weeklyTemplate;
  const pushDay = (weekday: number, tasksRaw: unknown) => {
    if (!Number.isInteger(weekday) || weekday < 1 || weekday > 7) return;
    if (!Array.isArray(tasksRaw)) return;
    for (const item of tasksRaw) {
      if (templates[weekday].length >= 8) break;
      const t = asRecord(item);
      const type = normalizeType(str(t.type, "learn"));
      if (type === null) continue;
      const subject = normalizeSubject(str(t.subject), allowed);
      const duration = Math.round(Number(t.duration_min ?? t.durationMin ?? t.duration) || 30);
      templates[weekday].push({
        subject,
        title: str(t.title).slice(0, 80) || `${subject}学习任务`,
        description: str(t.description).slice(0, 300),
        durationMin: Math.max(10, Math.min(180, duration)),
        type,
      });
    }
  };
  if (Array.isArray(rawTpl)) {
    for (const day of rawTpl) {
      const d = asRecord(day);
      pushDay(Number(d.weekday ?? d.day), d.tasks);
    }
  } else if (rawTpl && typeof rawTpl === "object") {
    for (const [k, v] of Object.entries(rawTpl as Record<string, unknown>)) {
      pushDay(Number(k), v);
    }
  }

  const totalTasks = Object.values(templates).reduce((n, arr) => n + arr.length, 0);
  if (totalTasks === 0) {
    throw new Error("AI 生成的计划缺少每周任务安排，请重试");
  }

  return { title, goal, overview, phases, templates };
}

export function materializePlanTasks(planId: number, fromDate: string, toDate: string): number {
  const plan = get<{ id: number; userId: number; startDate: string; endDate: string }>(
    "SELECT id, user_id AS userId, start_date AS startDate, end_date AS endDate FROM plans WHERE id = ?",
    planId
  );
  if (!plan) return 0;
  let cursor = maxDate(fromDate, plan.startDate);
  const last = minDate(toDate, plan.endDate);
  if (cursor > last) return 0;
  const tpl = all<NormalizedTemplateTask & { weekday: number }>(
    "SELECT weekday, subject, title, description, duration_min AS durationMin, type FROM plan_templates WHERE plan_id = ? ORDER BY id",
    planId
  );
  const byDay = new Map<number, NormalizedTemplateTask[]>();
  for (const t of tpl) {
    const arr = byDay.get(t.weekday);
    if (arr) arr.push(t);
    else byDay.set(t.weekday, [t]);
  }
  let inserted = 0;
  while (cursor <= last) {
    const existing = get<{ c: number }>("SELECT COUNT(*) AS c FROM tasks WHERE plan_id = ? AND date = ?", planId, cursor);
    if (!existing || existing.c === 0) {
      const list = byDay.get(weekdayOf(cursor)) ?? [];
      for (const t of list) {
        run(
          "INSERT INTO tasks (user_id, plan_id, date, subject, title, description, duration_min, type, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)",
          plan.userId,
          planId,
          cursor,
          t.subject,
          t.title,
          t.description,
          t.durationMin,
          t.type,
          nowISO()
        );
        inserted++;
      }
    }
    cursor = addDays(cursor, 1);
  }
  return inserted;
}

interface PlanRow {
  id: number;
  userId: number;
  title: string;
  goal: string;
  overview: string;
  startDate: string;
  endDate: string;
  status: string;
  createdAt: string;
}

const PLAN_SELECT = `SELECT id, user_id AS userId, title, goal, overview, start_date AS startDate, end_date AS endDate, status, created_at AS createdAt FROM plans`;

export function stripUserId(p: PlanRow): Plan {
  return { id: p.id, title: p.title, goal: p.goal, overview: p.overview, startDate: p.startDate, endDate: p.endDate, status: p.status, createdAt: p.createdAt };
}

export function planPeriod(profile: StudyProfile, today = todayStr()): { startDate: string; endDate: string } {
  const startDate = today;
  let endDate: string;
  if (profile.targetDate && isValidDateStr(profile.targetDate) && diffDays(today, profile.targetDate) >= 6) {
    endDate = profile.targetDate;
  } else {
    endDate = addDays(today, 27);
  }
  if (diffDays(today, endDate) > 400) endDate = addDays(today, 400);
  return { startDate, endDate };
}

export function saveGeneratedPlan(userId: number, raw: Record<string, unknown>, profile: StudyProfile): number {
  const today = todayStr();
  const { endDate: end } = planPeriod(profile, today);

  const norm = normalizePlan(raw, profile, today, end);

  run("UPDATE plans SET status = 'archived' WHERE user_id = ? AND status = 'active'", userId);
  const planId = run(
    "INSERT INTO plans (user_id, title, goal, overview, start_date, end_date, status, created_at) VALUES (?, ?, ?, ?, ?, ?, 'active', ?)",
    userId,
    norm.title,
    norm.goal || profile.target || "阶段学习目标",
    norm.overview,
    today,
    end,
    nowISO()
  ).lastInsertRowid;

  norm.phases.forEach((p, i) => {
    run(
      "INSERT INTO plan_phases (plan_id, idx, title, start_date, end_date, focus, goals) VALUES (?, ?, ?, ?, ?, ?, ?)",
      planId,
      i + 1,
      p.title,
      p.startDate,
      p.endDate,
      p.focus,
      JSON.stringify(p.goals)
    );
  });
  for (const [wd, list] of Object.entries(norm.templates)) {
    for (const t of list) {
      run(
        "INSERT INTO plan_templates (plan_id, weekday, subject, title, description, duration_min, type) VALUES (?, ?, ?, ?, ?, ?, ?)",
        planId,
        Number(wd),
        t.subject,
        t.title,
        t.description,
        t.durationMin,
        t.type
      );
    }
  }
  materializePlanTasks(planId, today, minDate(addDays(today, 13), end));
  return planId;
}

export function getActivePlan(userId: number): Plan | null {
  const row = get<PlanRow>(`${PLAN_SELECT} WHERE user_id = ? AND status = 'active' ORDER BY id DESC LIMIT 1`, userId);
  return row ? stripUserId(row) : null;
}

/** 保证活跃计划的任务已生成到今天起 14 天内 */
export function ensurePlanMaterialized(userId: number): Plan | null {
  const plan = getActivePlan(userId);
  if (!plan) return null;
  const today = todayStr();
  if (today > plan.endDate) return plan;
  const targetEnd = minDate(addDays(today, 13), plan.endDate);
  const lastRow = get<{ last: string | null }>("SELECT MAX(date) AS last FROM tasks WHERE plan_id = ?", plan.id);
  const from = lastRow?.last ? addDays(lastRow.last, 1) : maxDate(today, plan.startDate);
  if (from <= targetEnd) materializePlanTasks(plan.id, from, targetEnd);
  return plan;
}

interface PhaseRow {
  id: number;
  idx: number;
  title: string;
  startDate: string;
  endDate: string;
  focus: string;
  goals: string;
}

export function getPlanPhases(planId: number): PlanPhase[] {
  const rows = all<PhaseRow>(
    "SELECT id, idx, title, start_date AS startDate, end_date AS endDate, focus, goals FROM plan_phases WHERE plan_id = ? ORDER BY idx ASC, id ASC",
    planId
  );
  return rows.map((p) => {
    let goals: string[] = [];
    try {
      const parsed = JSON.parse(p.goals);
      if (Array.isArray(parsed)) goals = parsed.filter((g): g is string => typeof g === "string");
    } catch {
      goals = [];
    }
    return { id: p.id, idx: p.idx, title: p.title, startDate: p.startDate, endDate: p.endDate, focus: p.focus, goals };
  });
}

export function getPlanTemplates(planId: number): PlanTemplateTask[] {
  return all<PlanTemplateTask>(
    "SELECT id, weekday, subject, title, description, duration_min AS durationMin, type FROM plan_templates WHERE plan_id = ? ORDER BY weekday ASC, id ASC",
    planId
  );
}

export interface PlanBundle {
  plan: Plan;
  phases: PlanPhase[];
  templates: PlanTemplateTask[];
  tasks: Task[];
}

export function getPlanBundle(userId: number): PlanBundle | null {
  const plan = ensurePlanMaterialized(userId);
  if (!plan) return null;
  const today = todayStr();
  const from = today;
  const to = minDate(addDays(today, 13), plan.endDate);
  const tasks = all<Task>(
    `SELECT id, plan_id AS planId, date, subject, title, description, duration_min AS durationMin, type, status, completed_at AS completedAt
     FROM tasks WHERE user_id = ? AND date BETWEEN ? AND ? ORDER BY date ASC, id ASC`,
    userId,
    from,
    to
  );
  return { plan, phases: getPlanPhases(plan.id), templates: getPlanTemplates(plan.id), tasks };
}
