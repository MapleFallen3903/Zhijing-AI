import { requireStudent, readBody, errResponse } from "@/lib/auth";
import { run } from "@/lib/db";
import { nowISO, todayStr } from "@/lib/dates";

export async function POST(req: Request) {
  const { user, error } = await requireStudent();
  if (error) return error;
  const body = await readBody<{ mood?: number; note?: string }>(req);
  const mood = Number(body.mood);
  if (!Number.isInteger(mood) || mood < 1 || mood > 5) return errResponse("学习状态评分需为 1-5 的整数");
  const note = String(body.note ?? "").trim().slice(0, 500);
  run(
    `INSERT INTO checkins (user_id, date, mood, note, created_at) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(user_id, date) DO UPDATE SET mood = excluded.mood, note = excluded.note`,
    user!.id,
    todayStr(),
    mood,
    note,
    nowISO()
  );
  return Response.json({ ok: true });
}
