import { requireStudent } from "@/lib/auth";
import { getStudentStats } from "@/lib/stats";

export async function GET() {
  const { user, error } = await requireStudent();
  if (error) return error;
  return Response.json({ stats: getStudentStats(user!.id) });
}
