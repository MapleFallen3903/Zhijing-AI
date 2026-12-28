import { Capacitor, registerPlugin, type Plugin } from "@capacitor/core";

export const DEFAULT_SERVER = "http://8.140.252.186";
const SERVER_KEY = "zj_server_url";

type StreamEvent = {
  streamId: string;
  type: "start" | "chunk" | "end" | "httpError" | "networkError" | "cancelled";
  status?: number;
  data?: string;
  message?: string;
};

interface ZhijingHttpPlugin extends Plugin {
  request(opts: { url: string; method: string; headers?: Record<string, string>; body?: string | null }): Promise<{
    status: number;
    body: string;
    headers: Record<string, string>;
  }>;
  streamRequest(opts: { streamId: string; url: string; method: string; headers?: Record<string, string>; body?: string | null }): Promise<void>;
  cancelStream(opts: { streamId: string }): Promise<void>;
  clearCookies(): Promise<void>;
}

const NativeHttp = Capacitor.isNativePlatform() ? registerPlugin<ZhijingHttpPlugin>("ZhijingHttp") : null;

export function isNative(): boolean {
  return Capacitor.isNativePlatform();
}

export function normalizeServerUrl(raw: string): string {
  const v = raw.trim();
  if (!v) return "";
  const withScheme = /^https?:\/\//i.test(v) ? v : `http://${v}`;
  return withScheme.replace(/\/+$/, "");
}

export function getServerUrl(): string {
  const saved = localStorage.getItem(SERVER_KEY);
  if (saved !== null && saved !== "https://c26d12350a9258.app.lhr.life") return saved;
  return isNative() ? DEFAULT_SERVER : "";
}

export function getDisplayServerUrl(): string {
  return getServerUrl() || DEFAULT_SERVER;
}

export function setServerUrl(url: string): void {
  const normalized = normalizeServerUrl(url);
  if (isNative() && !normalized) {
    localStorage.setItem(SERVER_KEY, DEFAULT_SERVER);
  } else {
    localStorage.setItem(SERVER_KEY, normalized);
  }
}

function fullUrl(path: string): string {
  const base = getServerUrl();
  if (path.startsWith("http://") || path.startsWith("https://")) return path;
  return `${base}${path}`;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

let onUnauthorized: (() => void) | null = null;
export function setUnauthorizedHandler(fn: (() => void) | null): void {
  onUnauthorized = fn;
}

function extractError(text: string, status: number): ApiError {
  try {
    const j = JSON.parse(text) as { error?: unknown; message?: unknown };
    const msg = typeof j.error === "string" ? j.error : typeof j.message === "string" ? j.message : "";
    if (msg) return new ApiError(msg, status);
  } catch {
    // non-json body
  }
  const short = text.trim().slice(0, 120);
  return new ApiError(short && status < 500 ? short : `请求失败（HTTP ${status}）`, status);
}

export type ApiOptions = {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  signal?: AbortSignal;
};

export async function api<T = Record<string, unknown>>(path: string, opts: ApiOptions = {}): Promise<T> {
  const method = opts.method ?? "GET";
  const hasBody = opts.body !== undefined;
  const headers: Record<string, string> = { Accept: "application/json" };
  if (hasBody) headers["Content-Type"] = "application/json";
  const url = fullUrl(path);

  let status = 0;
  let text = "";

  if (NativeHttp) {
    if (opts.signal?.aborted) throw new DOMException("Aborted", "AbortError");
    try {
      const res = await NativeHttp.request({
        url,
        method,
        headers,
        body: hasBody ? JSON.stringify(opts.body) : null,
      });
      status = res.status;
      text = res.body || "";
    } catch (e) {
      if (opts.signal?.aborted) throw new DOMException("Aborted", "AbortError");
      throw new ApiError(`无法连接到服务器：${(e as Error)?.message || "请检查网络或服务器地址"}`, 0);
    }
  } else {
    try {
      const res = await fetch(url, {
        method,
        headers,
        body: hasBody ? JSON.stringify(opts.body) : undefined,
        credentials: "include",
        signal: opts.signal,
      });
      status = res.status;
      text = await res.text();
    } catch (e) {
      if ((e as Error)?.name === "AbortError") throw e;
      throw new ApiError("无法连接到服务器，请检查网络或服务器地址", 0);
    }
  }

  if (status < 200 || status >= 300) {
    if (status === 401 && !path.includes("/api/auth/")) {
      onUnauthorized?.();
    }
    throw extractError(text, status);
  }

  if (!text) return {} as T;
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new ApiError("服务器返回格式异常", status);
  }
}

export async function clearSessionCookies(): Promise<void> {
  try {
    if (NativeHttp) await NativeHttp.clearCookies();
  } catch {
    // ignore
  }
}

export type StreamHandlers = {
  onDelta: (delta: string, full: string) => void;
  signal?: AbortSignal;
};

export async function streamChatMessage(sessionId: number, content: string, handlers: StreamHandlers): Promise<string> {
  const path = `/api/chats/${sessionId}/messages`;
  const body = JSON.stringify({ content });

  if (NativeHttp) {
    const streamId = `st_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    let full = "";
    let settled = false;

    const handle = await NativeHttp.addListener("streamEvent", (ev: unknown) => {
      const e = ev as StreamEvent;
      if (!e || e.streamId !== streamId || settled) return;
      if (e.type === "chunk" && e.data) {
        full += e.data;
        handlers.onDelta(e.data, full);
      } else if (e.type === "end") {
        settled = true;
        void handle.remove();
        resolveDone(full);
      } else if (e.type === "httpError") {
        settled = true;
        void handle.remove();
        const err = extractError(e.data || "", e.status ?? 500);
        rejectDone(err);
      } else if (e.type === "cancelled") {
        settled = true;
        void handle.remove();
        rejectDone(new DOMException("Aborted", "AbortError"));
      } else if (e.type === "networkError") {
        settled = true;
        void handle.remove();
        rejectDone(new ApiError(`连接中断：${e.message || "网络异常"}`, 0));
      }
    });

    let resolveDone!: (v: string) => void;
    let rejectDone!: (e: unknown) => void;
    const done = new Promise<string>((resolve, reject) => {
      resolveDone = resolve;
      rejectDone = reject;
    });

    const onAbort = () => {
      void NativeHttp.cancelStream({ streamId });
    };
    if (handlers.signal?.aborted) onAbort();
    else handlers.signal?.addEventListener("abort", onAbort, { once: true });

    try {
      await NativeHttp.streamRequest({
        streamId,
        url: fullUrl(path),
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "text/plain, application/json" },
        body,
      });
    } catch (e) {
      settled = true;
      void handle.remove();
      throw new ApiError(`无法发送消息：${(e as Error)?.message || "网络异常"}`, 0);
    }

    try {
      return await done;
    } finally {
      handlers.signal?.removeEventListener("abort", onAbort);
      void handle.remove();
    }
  }

  let full = "";
  try {
    const res = await fetch(fullUrl(path), {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "text/plain, application/json" },
      body,
      credentials: "include",
      signal: handlers.signal,
    });
    if (!res.ok) {
      const text = await res.text();
      throw extractError(text, res.status);
    }
    const reader = res.body?.getReader();
    if (!reader) {
      full = await res.text();
      handlers.onDelta(full, full);
      return full;
    }
    const decoder = new TextDecoder();
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value) {
        const delta = decoder.decode(value, { stream: true });
        if (delta) {
          full += delta;
          handlers.onDelta(delta, full);
        }
      }
    }
    const tail = decoder.decode();
    if (tail) {
      full += tail;
      handlers.onDelta(tail, full);
    }
    return full;
  } catch (e) {
    if ((e as Error)?.name === "AbortError") throw e;
    if (e instanceof ApiError) throw e;
    throw new ApiError("连接中断，请检查网络后重试", 0);
  }
}
