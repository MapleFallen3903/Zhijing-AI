import { requireStudent, readBody, errResponse } from "@/lib/auth";
import { run } from "@/lib/db";
import { nowISO } from "@/lib/dates";
import { getAIConfig, aiJSON } from "@/lib/ai";
import { quizGradeMessages } from "@/lib/prompts";
import { judgeObjective, formatReferenceAnswer } from "@/lib/quiz";
import { getQuizRow } from "@/lib/quizzes";
import type { QuizGrade, QuizQuestion, QuizResult } from "@/lib/types";

interface RawGradeResponse {
  grades?: Record<string, { correct?: unknown; comment?: unknown }>;
  overall?: unknown;
  weak_points?: unknown;
  suggestions?: unknown;
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireStudent();
  if (error) return error;
  const { id } = await params;
  const row = getQuizRow(Number(id), user!.id);
  if (!row) return errResponse("测验不存在", 404);
  if (row.status === "submitted") return errResponse("该测验已提交，不能重复提交");

  const body = await readBody<{ answers?: Record<string, string> }>(req);
  const answersIn = body.answers && typeof body.answers === "object" ? body.answers : {};
  let questions: QuizQuestion[] = [];
  try {
    const parsed = JSON.parse(row.questions);
    if (Array.isArray(parsed)) questions = parsed as QuizQuestion[];
  } catch {
    questions = [];
  }
  if (questions.length === 0) return errResponse("测验题目损坏，请重新生成", 400);

  const answers: Record<string, string> = {};
  questions.forEach((_, i) => {
    answers[String(i)] = String(answersIn[String(i)] ?? "").trim().slice(0, 2000);
  });

  const grades: Record<string, QuizGrade> = {};
  const aiItems: { index: number; type: string; stem: string; reference: string; student: string; knowledgePoint: string }[] = [];
  questions.forEach((q, i) => {
    const ans = answers[String(i)];
    const j = judgeObjective(q, ans);
    if (j === "correct") grades[String(i)] = { correct: true };
    else if (j === "wrong") grades[String(i)] = { correct: false };
    else if (!ans) grades[String(i)] = { correct: false };
    else {
      aiItems.push({
        index: i,
        type: q.type,
        stem: q.stem,
        reference: formatReferenceAnswer(q),
        student: ans,
        knowledgePoint: q.knowledgePoint || "",
      });
    }
  });

  let overall = "";
  let weakPoints: string[] = [];
  let suggestions: string[] = [];

  if (aiItems.length > 0 && getAIConfig().cfg) {
    try {
      const raw = await aiJSON<RawGradeResponse>(user!.id, quizGradeMessages({ subject: row.subject, items: aiItems }), {
        temperature: 0.3,
        maxTokens: 2000,
      });
      for (const item of aiItems) {
        const g = raw.grades?.[String(item.index)];
        if (g && typeof g.correct === "boolean") {
          grades[String(item.index)] = { correct: g.correct, comment: typeof g.comment === "string" ? g.comment : undefined };
        } else {
          grades[String(item.index)] = { correct: null, comment: "参考答案见解析，请自行对照" };
        }
      }
      overall = typeof raw.overall === "string" ? raw.overall.trim() : "";
      weakPoints = Array.isArray(raw.weak_points) ? raw.weak_points.map((x) => String(x)).filter(Boolean).slice(0, 6) : [];
      suggestions = Array.isArray(raw.suggestions) ? raw.suggestions.map((x) => String(x)).filter(Boolean).slice(0, 6) : [];
    } catch {
      for (const item of aiItems) grades[String(item.index)] = { correct: null, comment: "参考答案见解析，请自行对照" };
    }
  } else {
    for (const item of aiItems) grades[String(item.index)] = { correct: null, comment: "参考答案见解析，请自行对照" };
  }

  for (let i = 0; i < questions.length; i++) {
    if (!grades[String(i)]) grades[String(i)] = { correct: false };
  }
  const total = questions.length;
  const correctCount = Object.values(grades).filter((g) => g.correct === true).length;
  const pendingCount = Object.values(grades).filter((g) => g.correct === null).length;
  const score = Math.round((correctCount / total) * 100);

  if (!overall) {
    overall = `本次测验共 ${total} 题，答对 ${correctCount} 题${
      pendingCount ? `，另有 ${pendingCount} 题请对照参考答案自评` : ""
    }。${pendingCount ? "AI 批改暂不可用，主观题请对照参考答案自评。" : ""}`;
  }
  if (weakPoints.length === 0) {
    const set = new Set<string>();
    questions.forEach((q, i) => {
      if (grades[String(i)].correct !== true && q.knowledgePoint) set.add(q.knowledgePoint);
    });
    weakPoints = [...set].slice(0, 6);
  }
  if (suggestions.length === 0) {
    suggestions = [
      "对照解析逐题订正，把错题加入错题本并按时复习",
      "针对薄弱知识点回归课本梳理概念，再做 5-10 道同类题巩固",
      "把本次测验中的易错点记在错题本上，两天后回看一次",
    ];
  }

  const result: QuizResult = { score, total, correctCount, overall, weakPoints, suggestions, grades };
  run(
    "UPDATE quizzes SET status = 'submitted', answers = ?, result = ?, score = ?, submitted_at = ? WHERE id = ? AND user_id = ?",
    JSON.stringify(answers),
    JSON.stringify(result),
    score,
    nowISO(),
    row.id,
    user!.id
  );
  return Response.json({ ok: true, result });
}
