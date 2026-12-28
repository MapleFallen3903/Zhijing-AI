import { requireMentor } from "@/lib/auth";
import { all } from "@/lib/db";
import { getStudentStats } from "@/lib/stats";
import type { MentorStudentSummary } from "@/lib/types";

export async function GET() {
  const { user, error } = await requireMentor();
  if (error) return error;
  const rows = all<{ id: number; displayName: string; grade: string | null; linkedAt: string }>(
    `SELECT u.id, u.display_name AS displayName, u.grade, ms.created_at AS linkedAt
     FROM mentor_students ms JOIN users u ON u.id = ms.student_id
     WHERE ms.mentor_id = ? ORDER BY ms.created_at DESC`,
    user!.id
  );
  const students: MentorStudentSummary[] = rows.map((r) => ({
    id: r.id,
    displayName: r.displayName,
    grade: r.grade,
    linkedAt: r.linkedAt,
    stats: getStudentStats(r.id),
  }));
  return Response.json({ students });
}
