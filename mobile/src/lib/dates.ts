export const WEEKDAY_CN = ["", "周一", "周二", "周三", "周四", "周五", "周六", "周日"];

export function pad2(n: number): string {
  return n < 10 ? "0" + n : "" + n;
}

export function toDateStr(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function parseDate(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function todayStr(): string {
  return toDateStr(new Date());
}

export function addDays(s: string, n: number): string {
  const d = parseDate(s);
  d.setDate(d.getDate() + n);
  return toDateStr(d);
}

export function diffDays(a: string, b: string): number {
  return Math.round((parseDate(b).getTime() - parseDate(a).getTime()) / 86400000);
}

/** 1 = 周一 ... 7 = 周日 */
export function weekdayOf(s: string): number {
  const w = parseDate(s).getDay();
  return w === 0 ? 7 : w;
}

export function weekStartOf(s: string): string {
  return addDays(s, -(weekdayOf(s) - 1));
}

export function isValidDateStr(s: unknown): s is string {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = parseDate(s);
  return !isNaN(d.getTime()) && toDateStr(d) === s;
}

export function formatMD(s: string): string {
  const d = parseDate(s);
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}

export function formatFullCN(s: string): string {
  return `${formatMD(s)} ${WEEKDAY_CN[weekdayOf(s)]}`;
}

export function dayLabel(s: string, today = todayStr()): string {
  const diff = diffDays(today, s);
  if (diff === 0) return "今天";
  if (diff === 1) return "明天";
  if (diff === 2) return "后天";
  if (diff === -1) return "昨天";
  if (diff < 0) return formatMD(s);
  return `${formatMD(s)} ${WEEKDAY_CN[weekdayOf(s)]}`;
}

export function nowISO(): string {
  return new Date().toISOString();
}

export function fmtMinutes(min: number): string {
  if (min < 60) return `${min} 分钟`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m === 0 ? `${h} 小时` : `${h} 小时 ${m} 分钟`;
}
