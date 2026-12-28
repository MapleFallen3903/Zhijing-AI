import { all } from "./db";
import { addDays, diffDays, todayStr, weekdayOf, WEEKDAY_CN, toDateStr } from "./dates";
import { getProfile, parseStrArray } from "./profile";
import type { DayStat, StatsOverview, Task } from "./types";

const TASK_SELECT = `SELECT id, plan_id AS planId, date, subject, title, description, duration_min AS durationMin, type, status, completed_at AS completedAt FROM tasks`;

function sum(nums: number[]): number {
  return nums.reduce((a, b) => a + b, 0);
}

export function isoToLocalDate(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso.slice(0, 10);
  return toDateStr(d);
}

export function getTasksInRange(userId: number, from: string, to: string): Task[] {
  return all<Task>(`${TASK_SELECT} WHERE user_id = ? AND date BETWEEN ? AND ? ORDER BY date ASC, id ASC`, userId, from, to);
}

interface MistakeLite {
  id: number;
  subject: string;
  question: string;
  knowledgePoints: string;
  nextReviewAt: string;
  mastered: number;
  createdAt: string;
  lastReviewedAt: string | null;
}

export function getStudentStats(userId: number): StatsOverview {
  const today = todayStr();
  const profile = getProfile(userId);
  const from30 = addDays(today, -29);
  const to14 = addDays(today, 14);
  const tasks = getTasksInRange(userId, from30, to14);

  const byDate = new Map<string, Task[]>();
  for (const t of tasks) {
    const arr = byDate.get(t.date);
    if (arr) arr.push(t);
    else byDate.set(t.date, [t]);
  }

  const todayTasks = byDate.get(today) ?? [];
  const todayDone = todayTasks.filter((t) => t.status === "done");

  const last7: DayStat[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = addDays(today, -i);
    const list = byDate.get(d) ?? [];
    const doneList = list.filter((t) => t.status === "done");
    last7.push({
      date: d,
      label: i === 0 ? "今天" : WEEKDAY_CN[weekdayOf(d)],
      minutes: sum(doneList.map((t) => t.durationMin)),
      done: doneList.length,
      planned: list.length,
    });
  }
  const last7Done = sum(last7.map((d) => d.done));
  const last7Total = sum(last7.map((d) => d.planned));
  const weekCompletion = last7Total ? Math.round((last7Done / last7Total) * 100) : 0;
  const weekMinutes = sum(last7.map((d) => d.minutes));

  const checkins = all<{ date: string; mood: number; note: string }>(
    "SELECT date, mood, note FROM checkins WHERE user_id = ? AND date >= ? AND date <= ?",
    userId,
    addDays(today, -59),
    today
  );
  const active = new Set<string>();
  for (const t of tasks) if (t.status === "done") active.add(t.date);
  for (const c of checkins) active.add(c.date);
  let streak = 0;
  let cursor = active.has(today) ? today : addDays(today, -1);
  while (active.has(cursor)) {
    streak++;
    cursor = addDays(cursor, -1);
  }

  const subjMin7 = new Map<string, number>();
  for (const d of last7) {
    for (const t of byDate.get(d.date) ?? []) {
      if (t.status === "done") subjMin7.set(t.subject, (subjMin7.get(t.subject) ?? 0) + t.durationMin);
    }
  }
  const subjectMinutes7 = [...subjMin7.entries()]
    .map(([subject, minutes]) => ({ subject, minutes }))
    .sort((a, b) => b.minutes - a.minutes);

  const subj30 = new Map<string, { total: number; done: number }>();
  for (const t of tasks) {
    if (t.date > today) continue;
    const s = subj30.get(t.subject) ?? { total: 0, done: 0 };
    s.total++;
    if (t.status === "done") s.done++;
    subj30.set(t.subject, s);
  }
  const subjectStats30 = [...subj30.entries()]
    .map(([subject, v]) => ({ subject, total: v.total, done: v.done, rate: v.total ? Math.round((v.done / v.total) * 100) : 0 }))
    .sort((a, b) => b.total - a.total);

  const mistakes = all<MistakeLite>(
    "SELECT id, subject, question, knowledge_points AS knowledgePoints, next_review_at AS nextReviewAt, mastered, created_at AS createdAt, last_reviewed_at AS lastReviewedAt FROM mistakes WHERE user_id = ?",
    userId
  );
  const due = mistakes
    .filter((m) => !m.mastered && m.nextReviewAt <= today)
    .sort((a, b) => (a.nextReviewAt < b.nextReviewAt ? -1 : a.nextReviewAt > b.nextReviewAt ? 1 : a.id - b.id));
  const misBySubj = new Map<string, number>();
  const kpCount = new Map<string, number>();
  for (const m of mistakes) {
    misBySubj.set(m.subject, (misBySubj.get(m.subject) ?? 0) + 1);
    for (const k of parseStrArray(m.knowledgePoints)) kpCount.set(k, (kpCount.get(k) ?? 0) + 1);
  }

  const quizRows = all<{ id: number; title: string; subject: string; score: number; submittedAt: string }>(
    "SELECT id, title, subject, score, submitted_at AS submittedAt FROM quizzes WHERE user_id = ? AND status = 'submitted' ORDER BY submitted_at DESC",
    userId
  );
  const recentQuizzes = quizRows.slice(0, 5);
  const quizAvg = quizRows.length ? Math.round(sum(quizRows.slice(0, 10).map((q) => q.score)) / Math.min(10, quizRows.length)) : null;
  const recentScores = quizRows
    .slice(0, 6)
    .reverse()
    .map((q) => {
      const d = new Date(q.submittedAt);
      return { label: `${d.getMonth() + 1}/${d.getDate()}`, score: Math.round(q.score) };
    });

  const reports = all<{ id: number; weekStart: string; createdAt: string }>(
    "SELECT id, week_start AS weekStart, created_at AS createdAt FROM reports WHERE user_id = ? ORDER BY week_start DESC LIMIT 8",
    userId
  );

  const cin = checkins.find((c) => c.date === today) ?? null;

  return {
    date: today,
    hasProfile: !!profile,
    profile,
    targetDaysLeft: profile?.targetDate && profile.targetDate >= today ? diffDays(today, profile.targetDate) : null,
    todayTotal: todayTasks.length,
    todayDone: todayDone.length,
    todayMinutesPlanned: sum(todayTasks.map((t) => t.durationMin)),
    todayMinutesDone: sum(todayDone.map((t) => t.durationMin)),
    todayTasks,
    checkin: cin ? { mood: cin.mood, note: cin.note } : null,
    streak,
    last7,
    weekMinutes,
    weekCompletion,
    last7Done,
    last7Total,
    subjectMinutes7,
    subjectStats30,
    mistakesTotal: mistakes.length,
    mistakesDue: due.length,
    mistakesMastered: mistakes.filter((m) => m.mastered).length,
    mistakesBySubject: [...misBySubj.entries()].map(([subject, count]) => ({ subject, count })).sort((a, b) => b.count - a.count),
    topKnowledge: [...kpCount.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count).slice(0, 8),
    dueMistakes: due.slice(0, 5).map((m) => ({
      id: m.id,
      subject: m.subject,
      question: m.question,
      knowledgePoints: parseStrArray(m.knowledgePoints),
    })),
    quizCount: quizRows.length,
    quizAvg,
    recentQuizzes,
    reports,
    recentScores,
  };
}

export interface WeekStats {
  weekStart: string;
  weekEnd: string;
  today: string;
  isCurrentWeek: boolean;
  days: { date: string; weekday: string; planned: number; done: number; minutes: number; checkin: { mood: number; note: string } | null }[];
  totalPlanned: number;
  totalDone: number;
  completionRate: number;
  totalMinutes: number;
  subjects: { subject: string; planned: number; done: number; minutes: number }[];
  quizzes: { title: string; subject: string; score: number; date: string }[];
  mistakesAdded: number;
  mistakesAddedBySubject: { subject: string; count: number }[];
  reviewsDone: number;
  masteredCount: number;
  newKnowledgePoints: string[];
  streak: number;
}

export function getWeekStats(userId: number, weekStart: string): WeekStats {
  const today = todayStr();
  const weekEnd = addDays(weekStart, 6);
  const tasks = getTasksInRange(userId, weekStart, weekEnd);
  const checkinRows = all<{ date: string; mood: number; note: string }>(
    "SELECT date, mood, note FROM checkins WHERE user_id = ? AND date BETWEEN ? AND ?",
    userId,
    weekStart,
    weekEnd
  );
  const cinMap = new Map(checkinRows.map((c) => [c.date, { mood: c.mood, note: c.note }]));

  const days: WeekStats["days"] = [];
  const subjMap = new Map<string, { planned: number; done: number; minutes: number }>();
  let totalPlanned = 0;
  let totalDone = 0;
  let totalMinutes = 0;
  for (let i = 0; i < 7; i++) {
    const d = addDays(weekStart, i);
    const list = tasks.filter((t) => t.date === d);
    const doneList = list.filter((t) => t.status === "done");
    const minutes = sum(doneList.map((t) => t.durationMin));
    days.push({ date: d, weekday: WEEKDAY_CN[i + 1], planned: list.length, done: doneList.length, minutes, checkin: cinMap.get(d) ?? null });
    if (d <= today) {
      totalPlanned += list.length;
      totalDone += doneList.length;
    }
    totalMinutes += minutes;
    for (const t of list) {
      const s = subjMap.get(t.subject) ?? { planned: 0, done: 0, minutes: 0 };
      if (d <= today) s.planned++;
      if (t.status === "done") {
        s.done++;
        s.minutes += t.durationMin;
      }
      subjMap.set(t.subject, s);
    }
  }

  const mistakes = all<MistakeLite>(
    "SELECT id, subject, question, knowledge_points AS knowledgePoints, next_review_at AS nextReviewAt, mastered, created_at AS createdAt, last_reviewed_at AS lastReviewedAt FROM mistakes WHERE user_id = ?",
    userId
  );
  const addedInWeek = mistakes.filter((m) => {
    const d = isoToLocalDate(m.createdAt);
    return d >= weekStart && d <= weekEnd;
  });
  const addedBySubj = new Map<string, number>();
  const kp = new Set<string>();
  for (const m of addedInWeek) {
    addedBySubj.set(m.subject, (addedBySubj.get(m.subject) ?? 0) + 1);
    for (const k of parseStrArray(m.knowledgePoints)) kp.add(k);
  }
  const reviewsDone = mistakes.filter((m) => {
    if (!m.lastReviewedAt) return false;
    const d = isoToLocalDate(m.lastReviewedAt);
    return d >= weekStart && d <= weekEnd;
  }).length;

  const quizzes = all<{ title: string; subject: string; score: number; submittedAt: string }>(
    "SELECT title, subject, score, submitted_at AS submittedAt FROM quizzes WHERE user_id = ? AND status = 'submitted' ORDER BY submitted_at ASC",
    userId
  )
    .filter((q) => {
      const d = isoToLocalDate(q.submittedAt);
      return d >= weekStart && d <= weekEnd;
    })
    .map((q) => ({ title: q.title, subject: q.subject, score: Math.round(q.score), date: isoToLocalDate(q.submittedAt) }));

  const full = getStudentStats(userId);

  return {
    weekStart,
    weekEnd,
    today,
    isCurrentWeek: today >= weekStart && today <= weekEnd,
    days,
    totalPlanned,
    totalDone,
    completionRate: totalPlanned ? Math.round((totalDone / totalPlanned) * 100) : 0,
    totalMinutes,
    subjects: [...subjMap.entries()].map(([subject, v]) => ({ subject, ...v })).sort((a, b) => b.minutes - a.minutes),
    quizzes,
    mistakesAdded: addedInWeek.length,
    mistakesAddedBySubject: [...addedBySubj.entries()].map(([subject, count]) => ({ subject, count })),
    reviewsDone,
    masteredCount: mistakes.filter((m) => m.mastered).length,
    newKnowledgePoints: [...kp].slice(0, 12),
    streak: full.streak,
  };
}
