import { requireStudent, readBody, errResponse } from "@/lib/auth";
import { run } from "@/lib/db";
import { nowISO, todayStr } from "@/lib/dates";
import { getMistake, nextReview } from "@/lib/mistakes";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireStudent();
  if (error) return error;
  const { id } = await params;
  const mistake = getMistake(user!.id, Number(id));
  if (!mistake) return errResponse("错题不存在", 404);
  const body = await readBody<{ action?: string }>(req);

  if (body.action === "review_ok" || body.action === "review_fail") {
    const result = nextReview(mistake.level, body.action === "review_ok");
    run(
      "UPDATE mistakes SET level = ?, next_review_at = ?, mastered = ?, review_count = review_count + 1, last_reviewed_at = ? WHERE id = ? AND user_id = ?",
      result.level,
      result.nextReviewAt,
      result.mastered ? 1 : 0,
      nowISO(),
      mistake.id,
      user!.id
    );
  } else if (body.action === "master") {
    run("UPDATE mistakes SET mastered = 1 WHERE id = ? AND user_id = ?", mistake.id, user!.id);
  } else if (body.action === "unmaster") {
    run("UPDATE mistakes SET mastered = 0, level = 0, next_review_at = ? WHERE id = ? AND user_id = ?", todayStr(), mistake.id, user!.id);
  } else {
    return errResponse("不支持的操作");
  }
  return Response.json({ ok: true, mistake: getMistake(user!.id, mistake.id) });
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireStudent();
  if (error) return error;
  const { id } = await params;
  const res = run("DELETE FROM mistakes WHERE id = ? AND user_id = ?", Number(id), user!.id);
  if (res.changes === 0) return errResponse("错题不存在", 404);
  return Response.json({ ok: true });
}
