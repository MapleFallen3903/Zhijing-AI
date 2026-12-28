import { requireStudent } from "@/lib/auth";
import { getPlanBundle } from "@/lib/plan";
import { addDays, todayStr } from "@/lib/dates";
import { minDate } from "@/lib/plan";

export async function POST() {
  const { user, error } = await requireStudent();
  if (error) return error;
  const bundle = getPlanBundle(user!.id);
  if (!bundle) return Response.json({ ok: false, materializedUntil: null });
  const target = minDate(addDays(todayStr(), 13), bundle.plan.endDate);
  const last = bundle.tasks.length ? bundle.tasks[bundle.tasks.length - 1].date : target;
  return Response.json({ ok: true, materializedUntil: last > target ? last : target });
}
