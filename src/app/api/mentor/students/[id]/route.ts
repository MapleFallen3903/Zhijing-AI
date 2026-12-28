import { requireMentor, errResponse } from "@/lib/auth";
import { all, get } from "@/lib/db";
import { isLinked } from "@/lib/mentor";
import { getStudentStats } from "@/lib/stats";
import type { MentorNote, MentorStudentDetail, Report } from "@/lib/types";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireMentor();
  if (error) return error;
  const { id } = await params;
  const studentId = Number(id);
  if (!isLinked(user!.id, studentId)) return errResponse("你没有绑定该学生", 403);
  const student = get<{ id: number; displayName: string; grade: string | null; username: string }>(
    "SELECT id, display_name AS displayName, grade, username FROM users WHERE id = ? AND role = 'student'",
    studentId
  );
  if (!student) return errResponse("学生不存在", 404);

  const stats = getStudentStats(studentId);
  const reports = all<Report>(
    "SELECT id, week_start AS weekStart, content, created_at AS createdAt FROM reports WHERE user_id = ? ORDER BY week_start DESC LIMIT 4",
    studentId
  );
  const quizHistory = all<{ id: number; title: string; subject: string; score: number; submittedAt: string }>(
    "SELECT id, title, subject, score, submitted_at AS submittedAt FROM quizzes WHERE user_id = ? AND status = 'submitted' ORDER BY submitted_at DESC LIMIT 8",
    studentId
  );
  const adviceNotes = all<MentorNote>(
    "SELECT id, content, created_at AS createdAt FROM mentor_notes WHERE mentor_id = ? AND student_id = ? ORDER BY created_at DESC, id DESC LIMIT 6",
    user!.id,
    studentId
  );

  const detail: MentorStudentDetail = { student, stats, reports, quizHistory, adviceNotes };
  return Response.json(detail);
}
