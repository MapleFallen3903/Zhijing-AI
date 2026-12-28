import { cookies } from "next/headers";
import { get, run } from "@/lib/db";
import { hashPassword, genInviteCode, createSession, userById, SESSION_COOKIE, errResponse, readBody } from "@/lib/auth";
import { nowISO } from "@/lib/dates";
import { isRegistrationOpen } from "@/lib/platform";
import { GRADES } from "@/lib/subjects";

export async function POST(req: Request) {
  if (!isRegistrationOpen()) return errResponse("平台暂未开放注册，请稍后再试", 403);
  const body = await readBody<{ username?: string; password?: string; role?: string; displayName?: string; grade?: string }>(req);
  const username = String(body.username ?? "").trim();
  const password = String(body.password ?? "");
  const role = body.role === "mentor" ? "mentor" : "student";
  const displayName = String(body.displayName ?? "").trim() || username;
  const grade = role === "student" ? ((GRADES as readonly string[]).includes(String(body.grade)) ? String(body.grade) : "高一") : null;

  if (!/^[a-zA-Z0-9_\u4e00-\u9fa5]{3,20}$/.test(username)) return errResponse("用户名需为 3-20 位字母、数字、下划线或中文");
  if (password.length < 6) return errResponse("密码至少需要 6 位");
  if (password.length > 100) return errResponse("密码过长");
  if (displayName.length > 20) return errResponse("昵称不能超过 20 个字");

  const exists = get<{ id: number }>("SELECT id FROM users WHERE username = ?", username);
  if (exists) return errResponse("该用户名已被注册");

  let inviteCode = genInviteCode();
  while (get<{ id: number }>("SELECT id FROM users WHERE invite_code = ?", inviteCode)) inviteCode = genInviteCode();

  // 第一个注册的账号自动成为平台管理员
  const userCount = Number(get<{ n: number }>("SELECT COUNT(*) AS n FROM users")?.n ?? 0);
  const isAdmin = userCount === 0;
  const res = run(
    "INSERT INTO users (username, password_hash, role, display_name, grade, invite_code, created_at, is_admin) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    username,
    hashPassword(password),
    role,
    displayName,
    grade,
    inviteCode,
    nowISO(),
    isAdmin ? 1 : 0
  );
  const userId = Number(res.lastInsertRowid);
  const token = createSession(userId);
  const store = await cookies();
  store.set(SESSION_COOKIE, token, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 30 * 86400 });
  return Response.json({ ok: true, role, isAdmin, token, user: userById(userId) });
}
