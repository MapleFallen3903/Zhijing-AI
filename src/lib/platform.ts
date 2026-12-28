import { get, run } from "./db";

export const DEFAULT_DAILY_TOKEN_LIMIT = 50000;

function getSetting(key: string): string | null {
  const row = get<{ value: string }>("SELECT value FROM settings WHERE key = ?", key);
  return row ? row.value : null;
}

function setSetting(key: string, value: string): void {
  run(
    "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    key,
    value
  );
}

export function isRegistrationOpen(): boolean {
  return getSetting("registration_open") !== "0";
}

export function setRegistrationOpen(open: boolean): void {
  setSetting("registration_open", open ? "1" : "0");
}

// 0 表示不限制
export function getDailyTokenLimit(): number {
  const raw = getSetting("ai_daily_token_limit");
  if (raw === null) return DEFAULT_DAILY_TOKEN_LIMIT;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : DEFAULT_DAILY_TOKEN_LIMIT;
}

export function setDailyTokenLimit(limit: number): void {
  setSetting("ai_daily_token_limit", String(Math.max(0, Math.floor(limit))));
}
