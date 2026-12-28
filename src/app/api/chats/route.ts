import { requireStudent, readBody, errResponse } from "@/lib/auth";
import { all, run } from "@/lib/db";
import { nowISO } from "@/lib/dates";
import { SUBJECTS } from "@/lib/subjects";
import type { ChatSession } from "@/lib/types";

export async function GET() {
  const { user, error } = await requireStudent();
  if (error) return error;
  const sessions = all<ChatSession>(
    `SELECT s.id, s.title, s.subject, s.created_at AS createdAt, s.updated_at AS updatedAt,
       (SELECT COUNT(*) FROM chat_messages m WHERE m.session_id = s.id) AS messageCount,
       (SELECT content FROM chat_messages m WHERE m.session_id = s.id ORDER BY m.id DESC LIMIT 1) AS lastMessage
     FROM chat_sessions s WHERE s.user_id = ? ORDER BY s.updated_at DESC, s.id DESC`,
    user!.id
  );
  return Response.json({ sessions });
}

export async function POST(req: Request) {
  const { user, error } = await requireStudent();
  if (error) return error;
  const body = await readBody<{ subject?: string }>(req);
  const subject = typeof body.subject === "string" && (SUBJECTS as readonly string[]).includes(body.subject) ? body.subject : null;
  const now = nowISO();
  const res = run(
    "INSERT INTO chat_sessions (user_id, title, subject, created_at, updated_at) VALUES (?, '新对话', ?, ?, ?)",
    user!.id,
    subject,
    now,
    now
  );
  return Response.json({ ok: true, id: res.lastInsertRowid });
}
