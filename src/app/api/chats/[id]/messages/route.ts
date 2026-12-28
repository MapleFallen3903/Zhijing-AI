import { requireStudent, readBody, errResponse } from "@/lib/auth";
import { all, get, run } from "@/lib/db";
import { nowISO } from "@/lib/dates";
import { getAIConfig, ensureQuota, streamChat, AIError, type AIMessage } from "@/lib/ai";
import { getProfile } from "@/lib/profile";
import { tutorSystemPrompt } from "@/lib/prompts";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireStudent();
  if (error) return error;
  const { id } = await params;
  const chatId = Number(id);
  const body = await readBody<{ content?: string }>(req);
  const content = String(body.content ?? "").trim();
  if (!content) return errResponse("消息内容不能为空");
  if (content.length > 4000) return errResponse("消息过长，请分段发送");

  const chat = get<{ id: number; title: string; subject: string | null }>(
    "SELECT id, title, subject FROM chat_sessions WHERE id = ? AND user_id = ?",
    chatId,
    user!.id
  );
  if (!chat) return errResponse("对话不存在", 404);
  if (!getAIConfig().cfg) return errResponse("平台 AI 服务暂未就绪，请稍后再试", 503);
  try {
    ensureQuota(user!.id);
  } catch (e) {
    if (e instanceof AIError) return errResponse(e.message, e.status ?? 429);
  }

  const now = nowISO();
  run("INSERT INTO chat_messages (session_id, role, content, created_at) VALUES (?, 'user', ?, ?)", chatId, content, now);
  const newTitle = chat.title === "新对话" ? content.replace(/\s+/g, " ").slice(0, 24) : chat.title;
  run("UPDATE chat_sessions SET title = ?, updated_at = ? WHERE id = ?", newTitle, now, chatId);

  const history = all<{ role: "user" | "assistant"; content: string }>(
    "SELECT role, content FROM chat_messages WHERE session_id = ? ORDER BY id ASC",
    chatId
  ).slice(-20);
  const profile = getProfile(user!.id);
  const sys = tutorSystemPrompt(profile, user!.grade ?? "高中", chat.subject);
  const messages: AIMessage[] = [{ role: "system", content: sys }, ...history];

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let acc = "";
      try {
        for await (const delta of streamChat(user!.id, messages, { temperature: 0.7 })) {
          acc += delta;
          controller.enqueue(encoder.encode(delta));
        }
      } catch (e) {
        const msg = e instanceof AIError ? e.message : "AI 生成失败，请重试";
        controller.enqueue(encoder.encode(acc ? `\n\n> 生成中断：${msg}` : `[错误] ${msg}`));
      }
      if (acc) {
        try {
          run("INSERT INTO chat_messages (session_id, role, content, created_at) VALUES (?, 'assistant', ?, ?)", chatId, acc, nowISO());
          run("UPDATE chat_sessions SET updated_at = ? WHERE id = ?", nowISO(), chatId);
        } catch {
          // 保存失败不影响本次流式输出
        }
      }
      controller.close();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
