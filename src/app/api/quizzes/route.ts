import { requireStudent } from "@/lib/auth";
import { all } from "@/lib/db";

interface QuizListRow {
  id: number;
  subject: string;
  title: string;
  scope: string;
  difficulty: string;
  status: string;
  score: number | null;
  createdAt: string;
  submittedAt: string | null;
  questions: string;
}

export async function GET() {
  const { user, error } = await requireStudent();
  if (error) return error;
  const rows = all<QuizListRow>(
    "SELECT id, subject, title, scope, difficulty, status, score, created_at AS createdAt, submitted_at AS submittedAt, questions FROM quizzes WHERE user_id = ? ORDER BY created_at DESC, id DESC",
    user!.id
  );
  const quizzes = rows.map((r) => {
    let questionCount = 0;
    try {
      const q = JSON.parse(r.questions);
      if (Array.isArray(q)) questionCount = q.length;
    } catch {
      questionCount = 0;
    }
    return {
      id: r.id,
      subject: r.subject,
      title: r.title,
      scope: r.scope,
      difficulty: r.difficulty,
      status: r.status,
      score: r.score,
      createdAt: r.createdAt,
      submittedAt: r.submittedAt,
      questionCount,
    };
  });
  return Response.json({ quizzes });
}
