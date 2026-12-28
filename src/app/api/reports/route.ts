import { requireStudent } from "@/lib/auth";
import { all } from "@/lib/db";

export async function GET() {
  const { user, error } = await requireStudent();
  if (error) return error;
  const reports = all<{ id: number; weekStart: string; content: string; createdAt: string }>(
    "SELECT id, week_start AS weekStart, content, created_at AS createdAt FROM reports WHERE user_id = ? ORDER BY week_start DESC",
    user!.id
  );
  return Response.json({ reports });
}
