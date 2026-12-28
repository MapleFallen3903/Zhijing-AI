import { requireAdmin, readBody, errResponse } from "@/lib/auth";
import { getAIConfigPublic, saveAIConfig, AIError } from "@/lib/ai";

export async function GET() {
  const { error } = await requireAdmin();
  if (error) return error;
  return Response.json({ config: getAIConfigPublic() });
}

export async function PUT(req: Request) {
  const { error } = await requireAdmin();
  if (error) return error;
  const body = await readBody<{ baseUrl?: string; apiKey?: string; model?: string }>(req);
  try {
    const config = saveAIConfig({ baseUrl: body.baseUrl, apiKey: body.apiKey, model: body.model });
    return Response.json({ ok: true, config });
  } catch (e) {
    return errResponse(e instanceof AIError ? e.message : "保存失败");
  }
}
