import { requireStudent, errResponse } from "@/lib/auth";
import { run } from "@/lib/db";
import { getQuizRow, mapQuizRow } from "@/lib/quizzes";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireStudent();
  if (error) return error;
  const { id } = await params;
  const row = getQuizRow(Number(id), user!.id);
  if (!row) return errResponse("测验不存在", 404);
  const quiz = mapQuizRow(row);
  if (quiz.status === "open") {
    quiz.questions = quiz.questions.map((q) => ({ ...q, answer: "", explanation: "" }));
  }
  return Response.json({ quiz });
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireStudent();
  if (error) return error;
  const { id } = await params;
  const res = run("DELETE FROM quizzes WHERE id = ? AND user_id = ?", Number(id), user!.id);
  if (res.changes === 0) return errResponse("测验不存在", 404);
  return Response.json({ ok: true });
}
