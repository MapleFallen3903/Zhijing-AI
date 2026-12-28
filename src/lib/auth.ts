import { cookies, headers } from "next/headers";
import crypto from "node:crypto";
import { get, run } from "./db";
import { nowISO } from "./dates";
import type { SessionUser } from "./types";

export const SESSION_COOKIE = "zj_session";
const SESSION_DAYS = 30;

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const calc = crypto.scryptSync(password, salt, 64);
  const orig = Buffer.from(hash, "hex");
  return orig.length === calc.length && crypto.timingSafeEqual(orig, calc);
}

export function genInviteCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = "";
  for (const b of crypto.randomBytes(6)) s += alphabet[b % alphabet.length];
  return s;
}

export function genToken(): string {
  return crypto.randomBytes(32).toString("hex");
}

export function createSession(userId: number): string {
  const token = genToken();
  const now = new Date();
  const expires = new Date(now.getTime() + SESSION_DAYS * 86400000).toISOString();
  run("INSERT INTO sessions (token, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)", token, userId, expires, nowISO());
  return token;
}

export function deleteSession(token: string): void {
  run("DELETE FROM sessions WHERE token = ?", token);
}

type UserRow = {
  id: number;
  username: string;
  displayName: string;
  role: SessionUser["role"];
  grade: string | null;
  inviteCode: string | null;
  isAdmin: number;
};

function toSessionUser(row: UserRow): SessionUser {
  // node:sqlite 返回 null 原型对象，转成普通对象后才能作为 props 传给客户端组件
  return { id: row.id, username: row.username, displayName: row.displayName, role: row.role, grade: row.grade, inviteCode: row.inviteCode, isAdmin: !!row.isAdmin };
}

export function userFromToken(token: string): SessionUser | null {
  const row = get<UserRow>(
    `SELECT u.id, u.username, u.display_name AS displayName, u.role, u.grade, u.invite_code AS inviteCode, u.is_admin AS isAdmin
     FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token = ? AND s.expires_at > ?`,
    token,
    nowISO()
  );
  return row ? toSessionUser(row) : null;
}

// 优先读取 App 使用的 Authorization: Bearer <token>，没有该请求头时回退到网页端 Cookie
export async function getAuthToken(): Promise<{ token: string | null; source: "bearer" | "cookie" | null }> {
  const h = await headers();
  const auth = (h.get("authorization") || "").trim();
  if (auth) {
    const m = /^Bearer\s+([A-Fa-f0-9]{16,128})$/.exec(auth);
    return m ? { token: m[1], source: "bearer" } : { token: null, source: null };
  }
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value || null;
  return { token, source: token ? "cookie" : null };
}

export async function getCurrentUser(): Promise<SessionUser | null> {
  const { token } = await getAuthToken();
  if (!token) return null;
  return userFromToken(token);
}

export function userById(id: number): SessionUser | null {
  const row = get<UserRow>(
    `SELECT id, username, display_name AS displayName, role, grade, invite_code AS inviteCode, is_admin AS isAdmin FROM users WHERE id = ?`,
    id
  );
  return row ? toSessionUser(row) : null;
}

export function errResponse(message: string, status = 400): Response {
  return Response.json({ error: message }, { status });
}

export async function requireUser(): Promise<{ user: SessionUser | null; error: Response | null }> {
  const user = await getCurrentUser();
  if (!user) return { user: null, error: errResponse("请先登录", 401) };
  return { user, error: null };
}

export async function requireStudent(): Promise<{ user: SessionUser | null; error: Response | null }> {
  const { user, error } = await requireUser();
  if (error) return { user: null, error };
  if (user!.role !== "student") return { user: null, error: errResponse("仅学生账号可使用此功能", 403) };
  return { user, error: null };
}

export async function requireMentor(): Promise<{ user: SessionUser | null; error: Response | null }> {
  const { user, error } = await requireUser();
  if (error) return { user: null, error };
  if (user!.role !== "mentor") return { user: null, error: errResponse("仅家长或老师账号可使用此功能", 403) };
  return { user, error: null };
}

export async function requireAdmin(): Promise<{ user: SessionUser | null; error: Response | null }> {
  const { user, error } = await requireUser();
  if (error) return { user: null, error };
  if (!user!.isAdmin) return { user: null, error: errResponse("仅平台管理员可执行此操作", 403) };
  return { user, error: null };
}

export async function readBody<T = Record<string, unknown>>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    return {} as T;
  }
}
