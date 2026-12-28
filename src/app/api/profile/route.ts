import { requireStudent, readBody, errResponse } from "@/lib/auth";
import { getProfile, normalizeProfileInput, saveProfile } from "@/lib/profile";
import type { StudyProfile } from "@/lib/types";

export async function GET() {
  const { user, error } = await requireStudent();
  if (error) return error;
  return Response.json({ profile: getProfile(user!.id) });
}

export async function PUT(req: Request) {
  const { user, error } = await requireStudent();
  if (error) return error;
  const body = await readBody<Partial<StudyProfile>>(req);
  const profile = normalizeProfileInput(body);
  if (profile.subjects.length === 0) return errResponse("请至少选择一门科目");
  saveProfile(user!.id, profile);
  return Response.json({ ok: true, profile });
}
