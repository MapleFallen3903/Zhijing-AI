import { requireStudent } from "@/lib/auth";
import { getPlanBundle } from "@/lib/plan";

export async function GET() {
  const { user, error } = await requireStudent();
  if (error) return error;
  const bundle = getPlanBundle(user!.id);
  if (!bundle) {
    return Response.json({ plan: null, phases: [], templates: [], tasks: [] });
  }
  return Response.json(bundle);
}
