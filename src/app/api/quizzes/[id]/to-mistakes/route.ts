import { requireStudent, readBody, errResponse } from "@/lib/auth";
import { get } from "@/lib/db";
import { getQuizRow } from "@/lib/quizzes";
import { createMistake } from "@/lib/mistakes";
import { formatReferenceAnswer, formatStudentChoice } from "@/lib/quiz";
import type { QuizQuestion } from "@/lib/types";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireStudent();
  if (error) return error;
  const { id } = await params;
  const row = getQuizRow(Number(id), user!.id);
  if (!row) return errResponse("测验不存在", 404);
  if (row.status !== "submitted") return errResponse("请先提交测验", 400);

  let questions: QuizQuestion[] = [];
  let answers: Record<string, string> = {};
  try {
    questions = JSON.parse(row.questions) as QuizQuestion[];
    answers = row.answers ? (JSON.parse(row.answers) as Record<string, string>) : {};
  } catch {
    return errResponse("测验数据异常", 400);
  }
  const body = await readBody<{ indexes?: unknown }>(req);
  let indexes: number[];
  if (Array.isArray(body.indexes)) {
    indexes = body.indexes
      .map((n) => Number(n))
      .filter((n) => Number.isInteger(n) && n >= 0 && n < questions.length);
  } else {
    let result: { grades?: Record<string, { correct?: boolean | null }> } | null = null;
    try {
      result = row.result ? JSON.parse(row.result) : null;
    } catch {
      result = null;
    }
    indexes = questions.map((_, i) => i).filter((i) => result?.grades?.[String(i)]?.correct !== true);
  }

  let added = 0;
  let skipped = 0;
  for (const i of [...new Set(indexes)]) {
    const q = questions[i];
    const questionText =
      q.stem + (q.options && q.options.length ? "\n" + q.options.map((o, k) => `${"ABCD"[k]}. ${o}`).join("\n") : "");
    const dup = get<{ id: number }>("SELECT id FROM mistakes WHERE user_id = ? AND question = ?", user!.id, questionText);
    if (dup) {
      skipped++;
      continue;
    }
    const rawAns = answers[String(i)] ?? "";
    createMistake(user!.id, {
      subject: row.subject,
      question: questionText,
      myAnswer: q.type === "single_choice" ? formatStudentChoice(q, rawAns) : rawAns,
      correctAnswer: formatReferenceAnswer(q),
      analysis: q.explanation,
      errorReason: "",
      knowledgePoints: q.knowledgePoint ? [q.knowledgePoint] : [],
      variant: null,
    });
    added++;
  }
  return Response.json({ ok: true, added, skipped });
}
