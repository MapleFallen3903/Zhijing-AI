import { get } from "./db";

export function isLinked(mentorId: number, studentId: number): boolean {
  return !!get<{ x: number }>("SELECT 1 AS x FROM mentor_students WHERE mentor_id = ? AND student_id = ?", mentorId, studentId);
}

export function normalizeInviteCode(raw: unknown): string {
  return String(raw ?? "").trim().toUpperCase().replace(/\s+/g, "");
}
