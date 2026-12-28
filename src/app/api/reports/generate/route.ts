import { requireStudent, readBody, errResponse } from "@/lib/auth";
import { get, run } from "@/lib/db";
import { addDays, isValidDateStr, nowISO, todayStr, weekStartOf } from "@/lib/dates";
import { getWeekStats } from "@/lib/stats";
import { getProfile } from "@/lib/profile";
import { weeklyReportMessages } from "@/lib/prompts";
import { chatComplete, AIError, aiErrorHttpStatus } from "@/lib/ai";

export async function POST(req: Request) {
  const { user, error } = await requireStudent();
  if (error) return error;
  const body = await readBody<{ weekStart?: string }>(req);
  const today = todayStr();
  const wsRaw = isValidDateStr(body.weekStart) ? body.weekStart : today;
  const weekStart = weekStartOf(wsRaw);
  if (weekStart > weekStartOf(today)) return errResponse("不能为未来的周生成周报");
  if (weekStart < addDays(weekStartOf(today), -7 * 25)) return errResponse("只能为最近 26 周生成周报");

  const weekStats = getWeekStats(user!.id, weekStart);
  const profile = getProfile(user!.id);
  try {
    const content = await chatComplete(
      user!.id,
      weeklyReportMessages({ grade: user!.grade ?? "高中", profile, weekStats }),
      { temperature: 0.6, maxTokens: 3000 }
    );
    const now = nowISO();
    run(
      `INSERT INTO reports (user_id, week_start, content, created_at) VALUES (?, ?, ?, ?)
       ON CONFLICT(user_id, week_start) DO UPDATE SET content = excluded.content, created_at = excluded.created_at`,
      user!.id,
      weekStart,
      content.trim(),
      now
    );
    const report = get<{ id: number; weekStart: string; content: string; createdAt: string }>(
      "SELECT id, week_start AS weekStart, content, created_at AS createdAt FROM reports WHERE user_id = ? AND week_start = ?",
      user!.id,
      weekStart
    );
    return Response.json({ ok: true, report });
  } catch (e) {
    if (e instanceof AIError) return errResponse(e.message, aiErrorHttpStatus(e));
    return errResponse("生成周报失败，请重试", 502);
  }
}
