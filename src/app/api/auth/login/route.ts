import { cookies } from "next/headers";
import { get } from "@/lib/db";
import { verifyPassword, createSession, userById, SESSION_COOKIE, errResponse, readBody } from "@/lib/auth";

export async function POST(req: Request) {
  const body = await readBody<{ username?: string; password?: string }>(req);
  const username = String(body.username ?? "").trim();
  const password = String(body.password ?? "");
  if (!username || !password) return errResponse("请输入用户名和密码");

  const row = get<{ id: number; password_hash: string; role: string }>(
    "SELECT id, password_hash, role FROM users WHERE username = ?",
    username
  );
  if (!row || !verifyPassword(password, row.password_hash)) return errResponse("用户名或密码错误", 401);

  const token = createSession(row.id);
  const store = await cookies();
  store.set(SESSION_COOKIE, token, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 30 * 86400 });
  return Response.json({ ok: true, role: row.role, token, user: userById(row.id) });
}
