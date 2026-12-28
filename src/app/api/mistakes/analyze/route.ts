import { requireStudent, readBody, errResponse } from "@/lib/auth";
import { SUBJECTS, ERROR_REASONS } from "@/lib/subjects";
import { mistakeMessages } from "@/lib/prompts";
import { aiJSON, AIError, aiErrorHttpStatus } from "@/lib/ai";

interface RawAnalysis {
  error_reason?: unknown;
  analysis?: unknown;
  knowledge_points?: unknown;
  variant?: unknown;
}

function normalizeReason(raw: unknown): string {
  const s = typeof raw === "string" ? raw.trim() : "";
  if ((ERROR_REASONS as readonly string[]).includes(s)) return s;
  const hit = ERROR_REASONS.find((r) => s.includes(r));
  if (hit) return hit;
  if (s.includes("计算")) return "计算失误";
  if (s.includes("审题") || s.includes("粗心")) return "审题不清";
  if (s.includes("概念")) return "概念不清";
  if (s.includes("记忆") || s.includes("遗忘")) return "记忆不牢";
  if (s.includes("思路")) return "思路错误";
  return s ? "其他" : "";
}

export async function POST(req: Request) {
  const { user, error } = await requireStudent();
  if (error) return error;
  const body = await readBody<{ subject?: string; question?: string; myAnswer?: string; correctAnswer?: string }>(req);
  const subject = String(body.subject ?? "");
  if (!(SUBJECTS as readonly string[]).includes(subject)) return errResponse("请选择有效的科目");
  const question = String(body.question ?? "").trim();
  if (!question) return errResponse("请先填写题目内容");

  try {
    const raw = await aiJSON<RawAnalysis>(
      user!.id,
      mistakeMessages({
        subject,
        question,
        myAnswer: String(body.myAnswer ?? "").trim(),
        correctAnswer: String(body.correctAnswer ?? "").trim(),
      }),
      { temperature: 0.4, maxTokens: 2000 }
    );
    const knowledgePoints = Array.isArray(raw.knowledge_points)
      ? raw.knowledge_points.map((k) => String(k).trim()).filter(Boolean).slice(0, 6)
      : [];
    let variant: { stem: string; answer: string } | null = null;
    if (raw.variant && typeof raw.variant === "object") {
      const v = raw.variant as { stem?: unknown; answer?: unknown };
      if (typeof v.stem === "string" && v.stem.trim()) {
        variant = { stem: v.stem.trim(), answer: typeof v.answer === "string" ? v.answer.trim() : "" };
      }
    }
    return Response.json({
      ok: true,
      result: {
        errorReason: normalizeReason(raw.error_reason) || "其他",
        analysis: typeof raw.analysis === "string" ? raw.analysis.trim() : "",
        knowledgePoints,
        variant,
      },
    });
  } catch (e) {
    if (e instanceof AIError) return errResponse(e.message, aiErrorHttpStatus(e));
    return errResponse("AI 分析失败，请重试", 502);
  }
}
