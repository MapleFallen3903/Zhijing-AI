import { Compass } from "lucide-react";
import { subjectColor } from "@/lib/subjects";

export function LogoMark({ className = "h-9 w-9", iconSize = 18 }: { className?: string; iconSize?: number }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-md shadow-indigo-500/25 ${className}`}
    >
      <Compass size={iconSize} strokeWidth={2.2} />
    </span>
  );
}

export function Brand({ dark = false, sub = true }: { dark?: boolean; sub?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      <LogoMark />
      <span className="leading-tight">
        <span className={`block text-lg font-bold tracking-tight ${dark ? "text-white" : "text-slate-900"}`}>知径</span>
        {sub && (
          <span className={`block text-[11px] tracking-wide ${dark ? "text-slate-400" : "text-slate-400"}`}>
            AI 学习规划与辅导
          </span>
        )}
      </span>
    </span>
  );
}

export function SubjectBadge({ subject, className = "" }: { subject: string; className?: string }) {
  const c = subjectColor(subject);
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium ${className}`}
      style={{ color: c, backgroundColor: `${c}1a` }}
    >
      <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: c }} />
      {subject}
    </span>
  );
}
