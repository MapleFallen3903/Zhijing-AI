import { requireStudent, errResponse } from "@/lib/auth";
import { all, get, run } from "@/lib/db";
import type { ChatMessage } from "@/lib/types";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireStudent();
  if (error) return error;
  const { id } = await params;
  const chatId = Number(id);
  const session = get<{ id: number; title: string; subject: string | null; createdAt: string; updatedAt: string }>(
    "SELECT id, title, subject, created_at AS createdAt, updated_at AS updatedAt FROM chat_sessions WHERE id = ? AND user_id = ?",
    chatId,
    user!.id
  );
  if (!session) return errResponse("对话不存在", 404);
  const messages = all<ChatMessage>(
    "SELECT id, role, content, created_at AS createdAt FROM chat_messages WHERE session_id = ? ORDER BY id ASC",
    chatId
  );
  return Response.json({ session, messages });
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireStudent();
  if (error) return error;
  const { id } = await params;
  const res = run("DELETE FROM chat_sessions WHERE id = ? AND user_id = ?", Number(id), user!.id);
  if (res.changes === 0) return errResponse("对话不存在", 404);
  return Response.json({ ok: true });
}
