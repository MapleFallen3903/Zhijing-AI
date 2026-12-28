import { run } from "@/lib/db";
import { requireUser, readBody, errResponse } from "@/lib/auth";

export async function GET() {
  const { user, error } = await requireUser();
  if (error) return error;
  return Response.json({ user });
}

export async function PATCH(req: Request) {
  const { user, error } = await requireUser();
  if (error) return error;
  const body = await readBody<{ displayName?: string }>(req);
  const name = String(body.displayName ?? "").trim();
  if (!name || name.length > 20) return errResponse("昵称需为 1-20 个字");
  run("UPDATE users SET display_name = ? WHERE id = ?", name, user!.id);
  return Response.json({ ok: true, displayName: name });
}
