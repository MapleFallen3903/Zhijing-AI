import { requireMentor, errResponse } from "@/lib/auth";
import { get, run } from "@/lib/db";
import { nowISO } from "@/lib/dates";
import { isLinked } from "@/lib/mentor";
import { getStudentStats } from "@/lib/stats";
import { getProfile } from "@/lib/profile";
import { mentorAdviceMessages } from "@/lib/prompts";
import { chatComplete, AIError, aiErrorHttpStatus } from "@/lib/ai";

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireMentor();
  if (error) return error;
  const { id } = await params;
  const studentId = Number(id);
  if (!isLinked(user!.id, studentId)) return errResponse("你没有绑定该学生", 403);
  const student = get<{ id: number; grade: string | null }>("SELECT id, grade FROM users WHERE id = ? AND role = 'student'", studentId);
  if (!student) return errResponse("学生不存在", 404);

  const s = getStudentStats(studentId);
  const profile = getProfile(studentId);
  const latestReport =
    get<{ content: string }>("SELECT content FROM reports WHERE user_id = ? ORDER BY week_start DESC LIMIT 1", studentId)?.content ?? null;
  const statsForAI = {
    streak: s.streak,
    today: { done: s.todayDone, total: s.todayTotal },
    weekCompletion: s.weekCompletion,
    weekMinutes: s.weekMinutes,
    last7: s.last7.map((d) => ({ date: d.date, done: d.done, planned: d.planned, minutes: d.minutes })),
    subjectMinutes7: s.subjectMinutes7,
    subjectStats30: s.subjectStats30,
    mistakes: {
      total: s.mistakesTotal,
      due: s.mistakesDue,
      mastered: s.mistakesMastered,
      bySubject: s.mistakesBySubject,
      topKnowledge: s.topKnowledge,
    },
    quizzes: { count: s.quizCount, avg: s.quizAvg, recent: s.recentQuizzes },
  };

  try {
    const content = await chatComplete(
      user!.id,
      mentorAdviceMessages({ student: { grade: student.grade, profile }, stats: statsForAI, latestReport }),
      { temperature: 0.6, maxTokens: 3000 }
    );
    const res = run(
      "INSERT INTO mentor_notes (mentor_id, student_id, content, created_at) VALUES (?, ?, ?, ?)",
      user!.id,
      studentId,
      content.trim(),
      nowISO()
    );
    const note = get<{ id: number; content: string; createdAt: string }>(
      "SELECT id, content, created_at AS createdAt FROM mentor_notes WHERE id = ?",
      res.lastInsertRowid
    );
    return Response.json({ ok: true, note });
  } catch (e) {
    if (e instanceof AIError) return errResponse(e.message, aiErrorHttpStatus(e));
    return errResponse("生成辅导建议失败，请重试", 502);
  }
}
