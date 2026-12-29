import { cookies } from "next/headers";
import { get } from "@/lib/db";
import { verifyPassword, createSession, userById, SESSION_COOKIE, errResponse, readBody } from "@/lib/auth";

const MAX_FAILS = 5;
const FAIL_WINDOW_MS = 15 * 60 * 1000;
// 按「来源 IP + 用户名」统计失败次数：同一网络下的其他账号不受影响
const failsByKey = new Map<string, number[]>();

function clientIp(req: Request): string {
  const xff = req.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim() || "local";
  return req.headers.get("x-real-ip")?.trim() || "local";
}

function recentFails(key: string, now: number): number[] {
  const list = (failsByKey.get(key) || []).filter((t) => now - t < FAIL_WINDOW_MS);
  if (list.length) failsByKey.set(key, list);
  else failsByKey.delete(key);
  return list;
}

export async function POST(req: Request) {
  const body = await readBody<{ username?: string; password?: string }>(req);
  const username = String(body.username ?? "").trim();
  const password = String(body.password ?? "");
  if (!username || !password) return errResponse("请输入用户名和密码");

  const key = `${clientIp(req)}|${username.toLowerCase()}`;
  const now = Date.now();
  const fails = recentFails(key, now);
  if (fails.length >= MAX_FAILS) {
    const waitMin = Math.max(1, Math.ceil((FAIL_WINDOW_MS - (now - fails[0])) / 60000));
    return errResponse(`登录失败次数过多，请 ${waitMin} 分钟后再试`, 429);
  }

  const row = get<{ id: number; password_hash: string; role: string }>(
    "SELECT id, password_hash, role FROM users WHERE username = ?",
    username
  );
  if (!row || !verifyPassword(password, row.password_hash)) {
    fails.push(now);
    failsByKey.set(key, fails);
    return errResponse("用户名或密码错误", 401);
  }

  failsByKey.delete(key);
  const token = createSession(row.id);
  const store = await cookies();
  store.set(SESSION_COOKIE, token, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 30 * 86400 });
  return Response.json({ ok: true, role: row.role, token, user: userById(row.id) });
}
