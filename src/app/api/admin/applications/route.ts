import { requireAdmin, readBody, errResponse } from "@/lib/auth";
import { all, run } from "@/lib/db";

interface ApplicationRow {
  id: number;
  nickname: string;
  username: string;
  contact: string;
  role: string;
  grade: string | null;
  status: string;
  createdAt: string;
}

function listApplications(): ApplicationRow[] {
  return all<ApplicationRow>(
    "SELECT id, nickname, username, contact, role, grade, status, created_at AS createdAt FROM beta_applications ORDER BY CASE status WHEN 'pending' THEN 0 ELSE 1 END, id DESC"
  );
}

export async function GET() {
  const { error } = await requireAdmin();
  if (error) return error;
  return Response.json({ applications: listApplications() });
}

export async function PATCH(req: Request) {
  const { error } = await requireAdmin();
  if (error) return error;
  const body = await readBody<{ id?: unknown; status?: unknown }>(req);
  const id = Number(body.id);
  if (!Number.isInteger(id) || id <= 0) return errResponse("申请编号无效");
  if (body.status !== "pending" && body.status !== "done") return errResponse("状态参数无效");
  const res = run("UPDATE beta_applications SET status = ? WHERE id = ?", body.status, id);
  if (res.changes === 0) return errResponse("申请不存在", 404);
  return Response.json({ ok: true, applications: listApplications() });
}

export async function DELETE(req: Request) {
  const { error } = await requireAdmin();
  if (error) return error;
  const id = Number(new URL(req.url).searchParams.get("id"));
  if (!Number.isInteger(id) || id <= 0) return errResponse("申请编号无效");
  const res = run("DELETE FROM beta_applications WHERE id = ?", id);
  if (res.changes === 0) return errResponse("申请不存在", 404);
  return Response.json({ ok: true });
}
