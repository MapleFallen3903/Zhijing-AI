import { requireStudent, readBody, errResponse } from "@/lib/auth";
import { get, run } from "@/lib/db";
import { isValidDateStr, nowISO } from "@/lib/dates";
import { SUBJECTS } from "@/lib/subjects";
import type { Task } from "@/lib/types";

const TASK_SELECT = `SELECT id, plan_id AS planId, date, subject, title, description, duration_min AS durationMin, type, status, completed_at AS completedAt FROM tasks`;

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireStudent();
  if (error) return error;
  const { id } = await params;
  const taskId = Number(id);
  const existing = get<Task>(`${TASK_SELECT} WHERE id = ? AND user_id = ?`, taskId, user!.id);
  if (!existing) return errResponse("任务不存在", 404);

  const body = await readBody<{ status?: string; title?: string; description?: string; durationMin?: number; date?: string; subject?: string; type?: string }>(req);
  const sets: string[] = [];
  const args: unknown[] = [];
  if (body.status === "done" || body.status === "pending") {
    sets.push("status = ?", "completed_at = ?");
    args.push(body.status, body.status === "done" ? nowISO() : null);
  }
  if (typeof body.title === "string" && body.title.trim()) {
    sets.push("title = ?");
    args.push(body.title.trim().slice(0, 80));
  }
  if (typeof body.description === "string") {
    sets.push("description = ?");
    args.push(body.description.trim().slice(0, 300));
  }
  if (body.durationMin != null && isFinite(Number(body.durationMin))) {
    sets.push("duration_min = ?");
    args.push(Math.max(5, Math.min(300, Math.round(Number(body.durationMin)))));
  }
  if (isValidDateStr(body.date)) {
    sets.push("date = ?");
    args.push(body.date);
  }
  if (typeof body.subject === "string" && (SUBJECTS as readonly string[]).includes(body.subject)) {
    sets.push("subject = ?");
    args.push(body.subject);
  }
  if (typeof body.type === "string" && ["learn", "practice", "review", "mistake"].includes(body.type)) {
    sets.push("type = ?");
    args.push(body.type);
  }
  if (sets.length === 0) return errResponse("没有需要更新的内容");
  run(`UPDATE tasks SET ${sets.join(", ")} WHERE id = ? AND user_id = ?`, ...args, taskId, user!.id);
  const task = get<Task>(`${TASK_SELECT} WHERE id = ?`, taskId);
  return Response.json({ ok: true, task });
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireStudent();
  if (error) return error;
  const { id } = await params;
  const res = run("DELETE FROM tasks WHERE id = ? AND user_id = ?", Number(id), user!.id);
  if (res.changes === 0) return errResponse("任务不存在", 404);
  return Response.json({ ok: true });
}
