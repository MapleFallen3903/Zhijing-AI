import { requireStudent, readBody, errResponse } from "@/lib/auth";
import { all, run } from "@/lib/db";
import { nowISO } from "@/lib/dates";
import { SUBJECTS, QUIZ_DIFFICULTIES } from "@/lib/subjects";
import { quizMessages } from "@/lib/prompts";
import { aiJSON, AIError, aiErrorHttpStatus } from "@/lib/ai";
import { normalizeQuizQuestions } from "@/lib/quiz";
import { getProfile, parseStrArray } from "@/lib/profile";

export async function POST(req: Request) {
  const { user, error } = await requireStudent();
  if (error) return error;
  const body = await readBody<{ subject?: string; scope?: string; count?: number; difficulty?: string }>(req);
  const subject = String(body.subject ?? "");
  if (!(SUBJECTS as readonly string[]).includes(subject)) return errResponse("请选择有效的科目");
  const scope = String(body.scope ?? "").trim().slice(0, 100);
  const count = Math.max(3, Math.min(10, Math.round(Number(body.count) || 5)));
  const difficulty = (QUIZ_DIFFICULTIES as readonly string[]).includes(String(body.difficulty)) ? String(body.difficulty) : "混合";

  const profile = getProfile(user!.id);
  const mistakeKps = all<{ knowledgePoints: string; subject: string }>(
    "SELECT knowledge_points AS knowledgePoints, subject FROM mistakes WHERE user_id = ? AND mastered = 0 ORDER BY created_at DESC LIMIT 20",
    user!.id
  );
  const kpSet = new Set<string>();
  for (const m of mistakeKps) {
    if (m.subject !== subject && profile?.weakSubjects.length) continue;
    for (const k of parseStrArray(m.knowledgePoints)) kpSet.add(k);
  }
  const weakHint = [...kpSet].slice(0, 8).join("、");

  try {
    const raw = await aiJSON<{ title?: unknown; questions?: unknown }>(
      user!.id,
      quizMessages({ subject, grade: user!.grade ?? "高中", scope, weakHint, count, difficulty }),
      { temperature: 0.6, maxTokens: 5000 }
    );
    const questions = normalizeQuizQuestions(raw.questions);
    if (questions.length < 2) return errResponse("AI 生成的题目不足，请重试", 502);
    const title = typeof raw.title === "string" && raw.title.trim() ? raw.title.trim().slice(0, 40) : `${subject}测验`;
    const res = run(
      "INSERT INTO quizzes (user_id, subject, title, scope, difficulty, questions, status, created_at) VALUES (?, ?, ?, ?, ?, ?, 'open', ?)",
      user!.id,
      subject,
      title,
      scope,
      difficulty,
      JSON.stringify(questions),
      nowISO()
    );
    return Response.json({ ok: true, id: res.lastInsertRowid });
  } catch (e) {
    if (e instanceof AIError) return errResponse(e.message, aiErrorHttpStatus(e));
    return errResponse("生成测验失败，请重试", 502);
  }
}
