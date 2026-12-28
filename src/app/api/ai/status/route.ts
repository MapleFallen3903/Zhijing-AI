import { requireUser } from "@/lib/auth";
import { getAIConfig } from "@/lib/ai";

export async function GET() {
  const { error } = await requireUser();
  if (error) return error;
  return Response.json({ configured: !!getAIConfig().cfg });
}
