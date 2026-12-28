import { requireStudent, readBody, errResponse } from "@/lib/auth";
import { all, get, run } from "@/lib/db";
import { isValidDateStr, nowISO, todayStr } from "@/lib/dates";
import { SUBJECTS } from "@/lib/subjects";
import type { Task } from "@/lib/types";

const TASK_SELECT = `SELECT id, plan_id AS planId, date, subject, title, description, duration_min AS durationMin, type, status, completed_at AS completedAt FROM tasks`;

export async function GET(req: Request) {
  const { user, error } = await requireStudent();
  if (error) return error;
  const url = new URL(req.url);
  const today = todayStr();
  const from = isValidDateStr(url.searchParams.get("from")) ? (url.searchParams.get("from") as string) : today;
  const toRaw = isValidDateStr(url.searchParams.get("to")) ? (url.searchParams.get("to") as string) : from;
  const to = toRaw > from ? toRaw : from;
  const tasks = all<Task>(`${TASK_SELECT} WHERE user_id = ? AND date BETWEEN ? AND ? ORDER BY date ASC, id ASC`, user!.id, from, to);
  return Response.json({ tasks });
}

export async function POST(req: Request) {
  const { user, error } = await requireStudent();
  if (error) return error;
  const body = await readBody<{ date?: string; subject?: string; title?: string; description?: string; durationMin?: number; type?: string }>(req);
  const date = isValidDateStr(body.date) ? body.date : todayStr();
  const subject = String(body.subject ?? "");
  if (!(SUBJECTS as readonly string[]).includes(subject)) return errResponse("请选择有效的科目");
  const title = String(body.title ?? "").trim();
  if (!title) return errResponse("请填写任务标题");
  const durationMin = Math.max(5, Math.min(300, Math.round(Number(body.durationMin) || 30)));
  const type = ["learn", "practice", "review", "mistake"].includes(String(body.type)) ? String(body.type) : "learn";
  const description = String(body.description ?? "").trim().slice(0, 300);
  const res = run(
    "INSERT INTO tasks (user_id, plan_id, date, subject, title, description, duration_min, type, status, created_at) VALUES (?, NULL, ?, ?, ?, ?, ?, ?, 'pending', ?)",
    user!.id,
    date,
    subject,
    title.slice(0, 80),
    description,
    durationMin,
    type,
    nowISO()
  );
  const task = get<Task>(`${TASK_SELECT} WHERE id = ?`, res.lastInsertRowid);
  return Response.json({ ok: true, task });
}
