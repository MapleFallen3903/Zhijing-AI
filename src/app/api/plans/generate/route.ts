import { requireStudent, readBody, errResponse } from "@/lib/auth";
import { getProfile, normalizeProfileInput, saveProfile } from "@/lib/profile";
import { planPeriod, saveGeneratedPlan, getPlanBundle } from "@/lib/plan";
import { planMessages } from "@/lib/prompts";
import { aiJSON, AIError, aiErrorHttpStatus } from "@/lib/ai";
import { diffDays, todayStr } from "@/lib/dates";
import type { StudyProfile } from "@/lib/types";

export async function POST(req: Request) {
  const { user, error } = await requireStudent();
  if (error) return error;

  const body = await readBody<Partial<StudyProfile>>(req);
  let profile = getProfile(user!.id);
  if (body && typeof body === "object" && Array.isArray(body.subjects)) {
    profile = normalizeProfileInput({ ...(profile ?? {}), ...body });
    if (profile.subjects.length === 0) return errResponse("请至少选择一门科目");
    saveProfile(user!.id, profile);
  }
  if (!profile || profile.subjects.length === 0) return errResponse("请先完善学习档案（至少选择一门科目）");

  const today = todayStr();
  const { startDate, endDate } = planPeriod(profile, today);
  const messages = planMessages(profile, user!.grade ?? "高中", startDate, endDate, diffDays(startDate, endDate) + 1);

  try {
    const raw = await aiJSON<Record<string, unknown>>(user!.id, messages, { temperature: 0.7, maxTokens: 6000 });
    saveGeneratedPlan(user!.id, raw, profile);
    const bundle = getPlanBundle(user!.id);
    return Response.json({ ok: true, ...bundle });
  } catch (e) {
    if (e instanceof AIError) return errResponse(e.message, aiErrorHttpStatus(e));
    return errResponse((e as Error).message || "生成计划失败，请重试", 502);
  }
}
