import { requireAdmin, readBody, errResponse } from "@/lib/auth";
import { testAIConnection, AIError } from "@/lib/ai";

export async function POST(req: Request) {
  const { error } = await requireAdmin();
  if (error) return error;
  const body = await readBody<{ baseUrl?: string; apiKey?: string; model?: string }>(req);
  try {
    const result = await testAIConnection(body);
    return Response.json({ ok: true, ...result });
  } catch (e) {
    return errResponse(e instanceof AIError ? e.message : "连接测试失败");
  }
}
