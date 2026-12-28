import { requireMentor, readBody, errResponse } from "@/lib/auth";
import { get, run } from "@/lib/db";
import { nowISO } from "@/lib/dates";
import { isLinked, normalizeInviteCode } from "@/lib/mentor";

export async function POST(req: Request) {
  const { user, error } = await requireMentor();
  if (error) return error;
  const body = await readBody<{ inviteCode?: string }>(req);
  const code = normalizeInviteCode(body.inviteCode);
  if (!code) return errResponse("请输入学生的邀请码");
  const student = get<{ id: number; displayName: string }>(
    "SELECT id, display_name AS displayName FROM users WHERE invite_code = ? AND role = 'student'",
    code
  );
  if (!student) return errResponse("邀请码无效，请确认学生端「设置」页面显示的邀请码", 404);
  if (isLinked(user!.id, student.id)) return errResponse("你已经绑定过这位学生");
  run("INSERT INTO mentor_students (mentor_id, student_id, created_at) VALUES (?, ?, ?)", user!.id, student.id, nowISO());
  return Response.json({ ok: true, student });
}
