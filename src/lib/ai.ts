import { get, run } from "./db";
import { todayStr } from "./dates";
import { getDailyTokenLimit } from "./platform";
import type { AIConfigPublic } from "./types";

export type AIContentPart =
  | { type: "text"; text: string }
  | { type: "image_url"; image_url: { url: string } };

export interface AIMessage {
  role: "system" | "user" | "assistant";
  content: string | AIContentPart[];
}

export interface AIConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
}

export class AIError extends Error {
  status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.name = "AIError";
    this.status = status;
  }
}

// 把 AIError 映射为返回给客户端的 HTTP 状态码：自身业务错误（400/429/503）原样返回，上游接口错误统一 502
export function aiErrorHttpStatus(e: AIError): number {
  if (e.status && e.status >= 400 && e.status < 500) return e.status;
  if (e.status === 503) return 503;
  return 502;
}

function envConfig(): AIConfig | null {
  const baseUrl = process.env.AI_BASE_URL?.trim().replace(/\/+$/, "");
  const apiKey = process.env.AI_API_KEY?.trim();
  const model = process.env.AI_MODEL?.trim();
  if (baseUrl && apiKey && model) return { baseUrl, apiKey, model };
  return null;
}

export function getAIConfig(): { cfg: AIConfig | null; source: "db" | "env" | "none" } {
  // 环境变量优先：运维级强制覆盖，管理后台也不可改
  const e = envConfig();
  if (e) return { cfg: e, source: "env" };
  const row = get<{ value: string }>("SELECT value FROM settings WHERE key = ?", "ai_config");
  if (row) {
    try {
      const c = JSON.parse(row.value) as Partial<AIConfig>;
      if (c.baseUrl && c.apiKey && c.model) {
        return {
          cfg: { baseUrl: c.baseUrl.trim(), apiKey: c.apiKey.trim(), model: c.model.trim() },
          source: "db",
        };
      }
    } catch {
      // ignore broken config
    }
  }
  return { cfg: null, source: "none" };
}

function maskKey(key: string): string {
  if (!key) return "";
  if (key.length <= 8) return "*".repeat(key.length);
  return `${key.slice(0, 3)}****${key.slice(-4)}`;
}

export function getAIConfigPublic(): AIConfigPublic {
  const { cfg, source } = getAIConfig();
  if (!cfg) return { configured: false, baseUrl: "", model: "", apiKeyMasked: "", source: "none" };
  return { configured: true, baseUrl: cfg.baseUrl, model: cfg.model, apiKeyMasked: maskKey(cfg.apiKey), source };
}

export function saveAIConfig(input: { baseUrl?: string; apiKey?: string; model?: string }): AIConfigPublic {
  if (envConfig()) throw new AIError("AI 接口已由平台统一配置（服务器环境变量），不能在后台修改");
  const current = getAIConfig().cfg;
  const baseUrl = (input.baseUrl ?? current?.baseUrl ?? "").trim().replace(/\/+$/, "");
  const apiKey = (input.apiKey ?? "").trim() || current?.apiKey || "";
  const model = (input.model ?? current?.model ?? "").trim();
  if (!baseUrl || !apiKey || !model) throw new AIError("接口地址、API Key 和模型名称均不能为空");
  run(
    "INSERT INTO settings (key, value) VALUES ('ai_config', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    JSON.stringify({ baseUrl, apiKey, model })
  );
  return getAIConfigPublic();
}

export function clearAIConfig(): void {
  run("DELETE FROM settings WHERE key = 'ai_config'");
}

// ---------- 每人每日 Token 用量与额度 ----------

export interface AIUsageToday {
  calls: number;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  limit: number;
}

export function getTodayUsage(userId: number): AIUsageToday {
  const row = get<{ calls: number; promptTokens: number; completionTokens: number; totalTokens: number }>(
    `SELECT calls, prompt_tokens AS promptTokens, completion_tokens AS completionTokens, total_tokens AS totalTokens
     FROM ai_usage WHERE user_id = ? AND day = ?`,
    userId,
    todayStr()
  );
  return {
    calls: row?.calls ?? 0,
    promptTokens: row?.promptTokens ?? 0,
    completionTokens: row?.completionTokens ?? 0,
    totalTokens: row?.totalTokens ?? 0,
    limit: getDailyTokenLimit(),
  };
}

export function ensureQuota(userId: number): void {
  const limit = getDailyTokenLimit();
  if (limit <= 0) return; // 0 表示不限制
  const used = getTodayUsage(userId).totalTokens;
  if (used >= limit) {
    throw new AIError("今日 AI 用量已达上限，明天 0 点后自动恢复", 429);
  }
}

function recordUsage(userId: number, promptTokens: number, completionTokens: number): void {
  const prompt = Math.max(0, Math.round(promptTokens));
  const completion = Math.max(0, Math.round(completionTokens));
  const total = prompt + completion;
  if (total <= 0) return;
  run(
    `INSERT INTO ai_usage (user_id, day, calls, prompt_tokens, completion_tokens, total_tokens, updated_at)
     VALUES (?, ?, 1, ?, ?, ?, ?)
     ON CONFLICT(user_id, day) DO UPDATE SET
       calls = calls + 1,
       prompt_tokens = prompt_tokens + excluded.prompt_tokens,
       completion_tokens = completion_tokens + excluded.completion_tokens,
       total_tokens = total_tokens + excluded.total_tokens,
       updated_at = excluded.updated_at`,
    userId,
    todayStr(),
    prompt,
    completion,
    total,
    new Date().toISOString()
  );
}

// 流式响应拿不到精确 usage 时的估算：中文按 1 字 1 token，英文按 4 字符 1 token（偏保守）
function estimateTokens(text: string): number {
  if (!text) return 0;
  let ascii = 0;
  let nonAscii = 0;
  for (const ch of text) {
    if (ch.charCodeAt(0) < 128) ascii++;
    else nonAscii++;
  }
  return Math.ceil(nonAscii + ascii / 4);
}

function estimateMessages(messages: AIMessage[]): number {
  let n = 0;
  for (const m of messages) {
    if (typeof m.content === "string") {
      n += 4 + estimateTokens(m.content);
      continue;
    }
    let text = "";
    let images = 0;
    for (const part of m.content) {
      if (part.type === "text") text += part.text;
      else images++;
    }
    n += 4 + estimateTokens(text) + images * 800;
  }
  return n;
}

function usageOf(
  usage: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number } | undefined,
  messages: AIMessage[],
  completion: string
): { prompt: number; completion: number } {
  if (usage && typeof usage.total_tokens === "number" && usage.total_tokens > 0) {
    const prompt = typeof usage.prompt_tokens === "number" ? usage.prompt_tokens : Math.max(0, usage.total_tokens - (usage.completion_tokens ?? 0));
    const comp = typeof usage.completion_tokens === "number" ? usage.completion_tokens : Math.max(0, usage.total_tokens - prompt);
    return { prompt, completion: comp };
  }
  return { prompt: estimateMessages(messages), completion: estimateTokens(completion) };
}

function friendlyHttpError(status: number, body: string): string {
  const snippet = body.replace(/\s+/g, " ").slice(0, 200);
  if (status === 401 || status === 403) return "AI 接口鉴权失败，请联系平台管理员检查 API Key 是否正确";
  if (status === 404) return "AI 接口地址有误，或该模型不存在（404）";
  if (status === 429) return "AI 接口请求过于频繁或额度不足（429），请稍后重试";
  return `AI 服务返回错误（${status}）${snippet ? "：" + snippet : ""}`;
}

function requireCfg(): AIConfig {
  const { cfg } = getAIConfig();
  if (!cfg) throw new AIError("平台 AI 服务暂未就绪，请稍后再试", 503);
  return cfg;
}

function endpoint(baseUrl: string): string {
  const base = baseUrl.replace(/\/+$/, "");
  return base.endsWith("/chat/completions") ? base : `${base}/chat/completions`;
}

// 混元 hy4-flash 等推理模型的思考 token 计入 max_tokens，不关闭思考时结构化任务容易把额度全花在思考上、正文为空
function thinkingOff(cfg: AIConfig): { thinking?: { type: "disabled" } } {
  return /hunyuan|tencentmaas/i.test(cfg.baseUrl) || /^hy\d/i.test(cfg.model) ? { thinking: { type: "disabled" } } : {};
}

export async function chatComplete(
  userId: number,
  messages: AIMessage[],
  opts: { temperature?: number; maxTokens?: number; timeoutMs?: number } = {}
): Promise<string> {
  const cfg = requireCfg();
  ensureQuota(userId);
  let res: Response;
  try {
    res = await fetch(endpoint(cfg.baseUrl), {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${cfg.apiKey}` },
      body: JSON.stringify({
        model: cfg.model,
        messages,
        temperature: opts.temperature ?? 0.6,
        max_tokens: opts.maxTokens ?? 4096,
        stream: false,
        ...thinkingOff(cfg),
      }),
      signal: AbortSignal.timeout(opts.timeoutMs ?? 180000),
    });
  } catch (e) {
    const name = (e as Error)?.name;
    if (name === "TimeoutError" || name === "AbortError") throw new AIError("AI 服务响应超时，请稍后重试");
    throw new AIError("无法连接到 AI 服务，请稍后重试或联系平台管理员");
  }
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new AIError(friendlyHttpError(res.status, text), res.status);
  }
  let data: { choices?: { message?: { content?: string } }[]; usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number } };
  try {
    data = (await res.json()) as typeof data;
  } catch {
    throw new AIError("AI 服务返回了非 JSON 响应，请稍后重试");
  }
  const content = data.choices?.[0]?.message?.content;
  const used = usageOf(data.usage, messages, typeof content === "string" ? content : "");
  recordUsage(userId, used.prompt, used.completion);
  if (typeof content !== "string" || !content.trim()) throw new AIError("AI 返回了空内容，请重试");
  return content;
}

export async function* streamChat(
  userId: number,
  messages: AIMessage[],
  opts: { temperature?: number; timeoutMs?: number } = {}
): AsyncGenerator<string> {
  const cfg = requireCfg();
  ensureQuota(userId);
  let res: Response;
  try {
    res = await fetch(endpoint(cfg.baseUrl), {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${cfg.apiKey}` },
      body: JSON.stringify({
        model: cfg.model,
        messages,
        temperature: opts.temperature ?? 0.7,
        stream: true,
      }),
      signal: AbortSignal.timeout(opts.timeoutMs ?? 300000),
    });
  } catch (e) {
    const name = (e as Error)?.name;
    if (name === "TimeoutError" || name === "AbortError") throw new AIError("AI 服务响应超时，请稍后重试");
    throw new AIError("无法连接到 AI 服务，请稍后重试或联系平台管理员");
  }
  if (!res.ok || !res.body) {
    const text = await res.text().catch(() => "");
    throw new AIError(friendlyHttpError(res.status, text), res.status);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  let acc = "";
  let recorded = false;
  const flush = () => {
    if (recorded) return;
    recorded = true;
    recordUsage(userId, estimateMessages(messages), estimateTokens(acc));
  };
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      let nl: number;
      while ((nl = buf.indexOf("\n")) !== -1) {
        const line = buf.slice(0, nl).trim();
        buf = buf.slice(nl + 1);
        if (!line.startsWith("data:")) continue;
        const payload = line.slice(5).trim();
        if (payload === "[DONE]") return;
        try {
          const j = JSON.parse(payload) as { choices?: { delta?: { content?: string } }[] };
          const delta = j.choices?.[0]?.delta?.content;
          if (typeof delta === "string" && delta) {
            acc += delta;
            yield delta;
          }
        } catch {
          // skip malformed chunks
        }
      }
    }
  } finally {
    flush();
    try {
      reader.releaseLock();
    } catch {
      // already released
    }
  }
}

export function extractJSON<T = unknown>(text: string): T {
  let s = text.trim();
  const fence = s.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fence) s = fence[1].trim();
  const start = s.indexOf("{");
  const end = s.lastIndexOf("}");
  if (start === -1 || end === -1 || end < start) throw new AIError("AI 返回内容不是有效的 JSON，请重试");
  const candidate = s.slice(start, end + 1);
  try {
    return JSON.parse(candidate) as T;
  } catch {
    const fixed = candidate.replace(/,\s*([}\]])/g, "$1");
    try {
      return JSON.parse(fixed) as T;
    } catch {
      throw new AIError("AI 返回的 JSON 无法解析，请重试");
    }
  }
}

export async function aiJSON<T = unknown>(
  userId: number,
  messages: AIMessage[],
  opts: { temperature?: number; maxTokens?: number } = {}
): Promise<T> {
  const text = await chatComplete(userId, messages, opts);
  return extractJSON<T>(text);
}

export async function testAIConnection(input: { baseUrl?: string; apiKey?: string; model?: string }): Promise<{ reply: string; model: string }> {
  if (envConfig()) throw new AIError("AI 接口已由平台统一配置（服务器环境变量），不能测试其他接口");
  const cur = getAIConfig().cfg;
  const cfg: AIConfig = {
    baseUrl: (input.baseUrl ?? cur?.baseUrl ?? "").trim().replace(/\/+$/, ""),
    apiKey: (input.apiKey ?? "").trim() || cur?.apiKey || "",
    model: (input.model ?? cur?.model ?? "").trim(),
  };
  if (!cfg.baseUrl || !cfg.apiKey || !cfg.model) throw new AIError("请先填写接口地址、API Key 和模型名称");
  let res: Response;
  try {
    res = await fetch(endpoint(cfg.baseUrl), {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${cfg.apiKey}` },
      body: JSON.stringify({
        model: cfg.model,
        messages: [{ role: "user", content: "请只回复四个字：连接成功" }],
        max_tokens: 100,
        stream: false,
        ...thinkingOff(cfg),
      }),
      signal: AbortSignal.timeout(30000),
    });
  } catch (e) {
    const name = (e as Error)?.name;
    if (name === "TimeoutError" || name === "AbortError") throw new AIError("AI 服务响应超时，请检查接口地址和网络");
    throw new AIError("无法连接到 AI 服务，请检查接口地址和网络连接");
  }
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new AIError(friendlyHttpError(res.status, text), res.status);
  }
  const data = (await res.json().catch(() => null)) as { choices?: { message?: { content?: string } }[] } | null;
  const reply = data?.choices?.[0]?.message?.content ?? "";
  return { reply: String(reply).trim().slice(0, 100), model: cfg.model };
}
