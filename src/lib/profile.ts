import { get, run } from "./db";
import { isValidDateStr, nowISO } from "./dates";
import { SUBJECTS } from "./subjects";
import type { StudyProfile } from "./types";

interface ProfileRow {
  user_id: number;
  subjects: string;
  weak_subjects: string;
  target: string;
  target_date: string | null;
  daily_minutes: number;
  days_per_week: number;
  notes: string;
}

export function parseStrArray(s: string | null | undefined): string[] {
  if (!s) return [];
  try {
    const v = JSON.parse(s);
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function getProfile(userId: number): StudyProfile | null {
  const row = get<ProfileRow>("SELECT * FROM profiles WHERE user_id = ?", userId);
  if (!row) return null;
  return {
    subjects: parseStrArray(row.subjects),
    weakSubjects: parseStrArray(row.weak_subjects),
    target: row.target,
    targetDate: row.target_date,
    dailyMinutes: row.daily_minutes,
    daysPerWeek: row.days_per_week,
    notes: row.notes,
  };
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}

export function normalizeProfileInput(input: Partial<StudyProfile>): StudyProfile {
  const rawSubjects = Array.isArray(input.subjects) ? input.subjects : [];
  const subjects = [
    ...new Set(rawSubjects.filter((s): s is string => typeof s === "string" && (SUBJECTS as readonly string[]).includes(s))),
  ];
  const rawWeak = Array.isArray(input.weakSubjects) ? input.weakSubjects : [];
  const weakSubjects = [...new Set(rawWeak.filter((s): s is string => typeof s === "string" && subjects.includes(s)))];
  return {
    subjects,
    weakSubjects,
    target: String(input.target ?? "").trim().slice(0, 200),
    targetDate: isValidDateStr(input.targetDate) ? input.targetDate : null,
    dailyMinutes: clamp(Math.round(Number(input.dailyMinutes) || 180), 30, 720),
    daysPerWeek: clamp(Math.round(Number(input.daysPerWeek) || 6), 1, 7),
    notes: String(input.notes ?? "").trim().slice(0, 1000),
  };
}

export function saveProfile(userId: number, p: StudyProfile): void {
  run(
    `INSERT INTO profiles (user_id, subjects, weak_subjects, target, target_date, daily_minutes, days_per_week, notes, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET
       subjects = excluded.subjects, weak_subjects = excluded.weak_subjects, target = excluded.target,
       target_date = excluded.target_date, daily_minutes = excluded.daily_minutes,
       days_per_week = excluded.days_per_week, notes = excluded.notes, updated_at = excluded.updated_at`,
    userId,
    JSON.stringify(p.subjects),
    JSON.stringify(p.weakSubjects),
    p.target,
    p.targetDate,
    p.dailyMinutes,
    p.daysPerWeek,
    p.notes,
    nowISO()
  );
}
