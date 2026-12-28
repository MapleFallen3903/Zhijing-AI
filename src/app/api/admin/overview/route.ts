import { requireAdmin } from "@/lib/auth";
import { all } from "@/lib/db";
import { addDays, todayStr } from "@/lib/dates";
import { getAIConfigPublic } from "@/lib/ai";
import { getDailyTokenLimit, isRegistrationOpen } from "@/lib/platform";

interface UserRow {
  id: number;
  username: string;
  displayName: string;
  role: string;
  grade: string | null;
  isAdmin: number;
  createdAt: string;
}

interface AggRow {
  userId: number;
  calls: number;
  tokens: number;
}

export async function GET() {
  const { error } = await requireAdmin();
  if (error) return error;

  const today = todayStr();
  const since = addDays(today, -29);
  const users = all<UserRow>(
    "SELECT id, username, display_name AS displayName, role, grade, is_admin AS isAdmin, created_at AS createdAt FROM users ORDER BY id ASC"
  );
  const todayAgg = all<AggRow>(
    "SELECT user_id AS userId, SUM(calls) AS calls, SUM(total_tokens) AS tokens FROM ai_usage WHERE day = ? GROUP BY user_id",
    today
  );
  const d30Agg = all<AggRow>(
    "SELECT user_id AS userId, SUM(calls) AS calls, SUM(total_tokens) AS tokens FROM ai_usage WHERE day >= ? AND day <= ? GROUP BY user_id",
    since,
    today
  );
  const todayMap = new Map(todayAgg.map((r) => [r.userId, r]));
  const d30Map = new Map(d30Agg.map((r) => [r.userId, r]));

  const rows = users.map((u) => ({
    id: u.id,
    username: u.username,
    displayName: u.displayName,
    role: u.role,
    grade: u.grade,
    isAdmin: !!u.isAdmin,
    createdAt: u.createdAt,
    todayCalls: todayMap.get(u.id)?.calls ?? 0,
    todayTokens: todayMap.get(u.id)?.tokens ?? 0,
    d30Calls: d30Map.get(u.id)?.calls ?? 0,
    d30Tokens: d30Map.get(u.id)?.tokens ?? 0,
  }));

  const totals = {
    users: rows.length,
    activeToday: rows.filter((r) => r.todayCalls > 0).length,
    todayCalls: rows.reduce((a, r) => a + r.todayCalls, 0),
    todayTokens: rows.reduce((a, r) => a + r.todayTokens, 0),
    d30Calls: rows.reduce((a, r) => a + r.d30Calls, 0),
    d30Tokens: rows.reduce((a, r) => a + r.d30Tokens, 0),
  };

  return Response.json({
    today,
    settings: { registrationOpen: isRegistrationOpen(), dailyTokenLimit: getDailyTokenLimit() },
    ai: getAIConfigPublic(),
    totals,
    users: rows,
  });
}
