export async function api<T = unknown>(
  url: string,
  opts?: { method?: string; json?: unknown; signal?: AbortSignal }
): Promise<T> {
  const method = opts?.method ?? (opts?.json !== undefined ? "POST" : "GET");
  const init: RequestInit = { method, signal: opts?.signal, headers: {} };
  if (opts?.json !== undefined) {
    init.headers = { "Content-Type": "application/json" };
    init.body = JSON.stringify(opts.json);
  }
  let res: Response;
  try {
    res = await fetch(url, init);
  } catch {
    throw new Error("网络请求失败，请检查连接后重试");
  }
  let data: unknown = null;
  const ct = res.headers.get("content-type") || "";
  if (ct.includes("application/json")) {
    try {
      data = await res.json();
    } catch {
      data = null;
    }
  }
  if (!res.ok) {
    const msg = (data as { error?: string } | null)?.error || `请求失败（${res.status}）`;
    throw new Error(msg);
  }
  return data as T;
}

export function timeAgo(iso: string): string {
  const t = new Date(iso).getTime();
  if (isNaN(t)) return "";
  const diff = Math.max(0, Date.now() - t);
  const min = Math.floor(diff / 60000);
  if (min < 1) return "刚刚";
  if (min < 60) return `${min} 分钟前`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} 小时前`;
  const d = new Date(t);
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}
