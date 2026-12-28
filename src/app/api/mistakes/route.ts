import { requireStudent, readBody, errResponse } from "@/lib/auth";
import { SUBJECTS, ERROR_REASONS } from "@/lib/subjects";
import { createMistake, getMistake, listMistakes } from "@/lib/mistakes";
import { todayStr } from "@/lib/dates";
import type { MistakeVariant } from "@/lib/types";

export async function GET() {
  const { user, error } = await requireStudent();
  if (error) return error;
  return Response.json({ mistakes: listMistakes(user!.id), today: todayStr() });
}

export async function POST(req: Request) {
  const { user, error } = await requireStudent();
  if (error) return error;
  const body = await readBody<{
    subject?: string;
    question?: string;
    myAnswer?: string;
    correctAnswer?: string;
    analysis?: string;
    errorReason?: string;
    knowledgePoints?: unknown;
    variant?: unknown;
  }>(req);
  const subject = String(body.subject ?? "");
  if (!(SUBJECTS as readonly string[]).includes(subject)) return errResponse("请选择有效的科目");
  const question = String(body.question ?? "").trim();
  if (!question) return errResponse("请填写题目内容");
  const errorReason = (ERROR_REASONS as readonly string[]).includes(String(body.errorReason)) ? String(body.errorReason) : "";
  const knowledgePoints = Array.isArray(body.knowledgePoints)
    ? body.knowledgePoints.map((k) => String(k).trim()).filter(Boolean).slice(0, 8)
    : [];
  let variant: MistakeVariant | null = null;
  if (body.variant && typeof body.variant === "object") {
    const v = body.variant as { stem?: unknown; answer?: unknown };
    if (typeof v.stem === "string" && v.stem.trim()) {
      variant = { stem: v.stem.trim(), answer: typeof v.answer === "string" ? v.answer.trim() : "" };
    }
  }
  const id = createMistake(user!.id, {
    subject,
    question: question.slice(0, 4000),
    myAnswer: String(body.myAnswer ?? "").trim().slice(0, 2000),
    correctAnswer: String(body.correctAnswer ?? "").trim().slice(0, 2000),
    analysis: String(body.analysis ?? "").trim().slice(0, 6000),
    errorReason,
    knowledgePoints,
    variant,
  });
  return Response.json({ ok: true, mistake: getMistake(user!.id, id) });
}
