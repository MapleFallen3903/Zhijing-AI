import { useState, type ReactNode } from "react";
import { ChevronLeft } from "lucide-react";
import { GlassButton } from "@/components/liquid-glass";
import { GlassDialog, GlassDialogContent, GlassDialogDescription, GlassDialogFooter, GlassDialogTitle } from "@/components/liquid-glass/glass-dialog";
import Checkbox from "@/components/liquid-glass/controls/Checkbox";
import { subjectColor } from "@/lib/subjects";
import { useTheme } from "@/lib/theme";

export const CANVAS = "bg-[#fbfbfc] dark:bg-[#08090a]";
export const PANEL = "rounded-2xl border border-black/[0.07] bg-white dark:border-white/10 dark:bg-[#141417]";
export const SUBTLE = "text-[#66666e] dark:text-[#9c9ca6]";
export function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className={`${compact ? "size-8 rounded-[10px]" : "size-10 rounded-[12px]"} grid shrink-0 place-items-center bg-[#3291FF] text-white`}>
        <svg viewBox="0 0 32 32" className={compact ? "size-5" : "size-6"} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          <path d="M8 23L16 13L24 8" />
          <circle cx="8" cy="23" r="3" fill="#3291FF" />
          <circle cx="16" cy="13" r="3.2" fill="#3291FF" />
          <circle cx="24" cy="8" r="2.6" fill="#3291FF" />
        </svg>
      </span>
      <div className="leading-tight">
        <div className={`${compact ? "text-lg" : "text-[26px]"} font-art leading-none text-[#1f2937] dark:text-white`}>知径</div>
      </div>
    </div>
  );
}

export function GlassCheck({
  checked,
  onChange,
  label,
  size = "md",
  disabled = false,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  size?: "sm" | "md" | "lg";
  disabled?: boolean;
}) {
  const theme = useTheme();
  const box = size === "sm" ? 18 : size === "lg" ? 28 : 22;
  return (
    <span className={`glass-check relative inline-flex align-middle ${disabled ? "opacity-40" : ""}`}>
      <Checkbox
        checked={checked}
        onChange={onChange}
        label={label ?? ""}
        size={size}
        theme={theme}
        color="#3291FF"
        disabled={disabled}
      />
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute left-0 top-0 grid place-items-center border transition-colors duration-150 ${
          checked
            ? "border-[#3291FF] bg-[#3291FF] text-white shadow-[0_2px_8px_rgba(50,145,255,0.32)]"
            : "border-black/20 bg-white text-transparent dark:border-white/25 dark:bg-[#1c1c20]"
        }`}
        style={{ width: box, height: box, borderRadius: box * 0.3 }}
      >
        <svg viewBox="0 0 100 100" className="size-[74%]" fill="none" stroke="currentColor" strokeWidth="15" strokeLinecap="round" strokeLinejoin="round">
          <path d="M23 52 42 70 79 30" />
        </svg>
      </span>
    </span>
  );
}

export function PageHeader({ title, onBack, right }: { title: string; onBack?: () => void; right?: ReactNode }) {
  return (
    <header className={`sticky top-0 z-20 border-b border-black/[0.06] bg-[#fbfbfc]/95 dark:border-white/[0.08] dark:bg-[#08090a]/95 ${!onBack ? "backdrop-blur-none" : ""}`}>
      <div className="pt-sat">
        <div className="mx-auto flex h-16 max-w-3xl items-center gap-3 px-4">
          {onBack && (
            <GlassButton
              size="md"
              material="tinted"
              className="w-10 !px-0 bg-black/[0.05] text-[#0b0b0c] dark:bg-white/10 dark:text-white"
              icon={<ChevronLeft />}
              iconPosition="start"
              aria-label="返回"
              onClick={onBack}
            />
          )}
          <div className="min-w-0 flex-1">
            <h1 className="truncate font-art text-[23px] text-[#0b0b0c] dark:text-white">{title}</h1>
          </div>
          {right && <div className="flex shrink-0 items-center gap-2">{right}</div>}
        </div>
      </div>
    </header>
  );
}

export function SectionHead({ title, right }: { title: string; right?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-2">
      <h2 className="text-[17px] font-semibold tracking-[0.01em]">{title}</h2>
      {right}
    </div>
  );
}

export function SubjectTag({ subject, small = false }: { subject: string; small?: boolean }) {
  const c = subjectColor(subject);
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full font-medium ${small ? "px-2 py-0.5 text-xs" : "px-2.5 py-1 text-xs"}`}
      style={{ backgroundColor: `${c}1a`, color: c }}
    >
      <span className="size-1.5 rounded-full" style={{ backgroundColor: c }} />
      {subject}
    </span>
  );
}

export function PlainPill({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "blue" | "green" | "amber" | "red" }) {
  const styles = {
    neutral: "bg-black/[0.05] text-[#55555e] dark:bg-white/10 dark:text-[#c7c7d0]",
    blue: "bg-[#3291FF]/12 text-[#1673d1] dark:text-[#6cb4ff]",
    green: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300",
    amber: "bg-amber-500/14 text-amber-700 dark:text-amber-300",
    red: "bg-rose-500/12 text-rose-600 dark:text-rose-300",
  }[tone];
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${styles}`}>{children}</span>;
}

export function Field({ label, error, children }: { label?: string; error?: string | null; children: ReactNode }) {
  return (
    <div className="space-y-2">
      {label && <div className="text-sm font-semibold text-[#27272a] dark:text-[#e4e4e7]">{label}</div>}
      {children}
      {error && <p className="text-xs text-[#dc2626] dark:text-rose-400">{error}</p>}
    </div>
  );
}

export function Textarea({ value, onChange, placeholder, rows = 3, className = "", ariaLabel }: { value: string; onChange: (v: string) => void; placeholder?: string; rows?: number; className?: string; ariaLabel?: string }) {
  return (
    <textarea
      value={value}
      rows={rows}
      aria-label={ariaLabel}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className={`w-full rounded-2xl border border-black/10 bg-white px-3.5 py-3 text-[16px] leading-relaxed text-[#0b0b0c] outline-none transition placeholder:text-[#66666e]/50 focus:border-[#3291FF] dark:border-white/12 dark:bg-white/[0.06] dark:text-white ${className}`}
    />
  );
}

export function EmptyState({ icon, title, description, action }: { icon?: ReactNode; title: string; description?: string; action?: ReactNode }) {
  return (
    <div className={`${PANEL} flex flex-col items-center justify-center px-6 py-9 text-center`}>
      {icon && <div className={`mb-3 grid size-11 place-items-center rounded-2xl bg-black/[0.04] text-[#66666e] dark:bg-white/[0.07] dark:text-white/60`}>{icon}</div>}
      <div className="text-[15px] font-semibold">{title}</div>
      {description && <p className={`mt-1.5 max-w-xs text-sm leading-relaxed ${SUBTLE}`}>{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function LoadingBlock({ label = "加载中…" }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-10 text-sm text-[#66666e] dark:text-[#9c9ca6]">
      <span className="size-4 animate-spin rounded-full border-2 border-[#3291FF]/25 border-t-[#3291FF]" />
      <span>{label}</span>
    </div>
  );
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmText = "确认",
  danger = false,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmText?: string;
  danger?: boolean;
  onConfirm: () => Promise<void> | void;
}) {
  const [error, setError] = useState<string | null>(null);
  async function runConfirm() {
    setError(null);
    try {
      await onConfirm();
      onOpenChange(false);
    } catch (e) {
      setError((e as Error)?.message || "操作失败，请重试");
    }
  }
  return (
    <GlassDialog alert open={open} onOpenChange={(next: boolean) => onOpenChange(next)}>
      <GlassDialogContent>
        <GlassDialogTitle>{title}</GlassDialogTitle>
        <GlassDialogDescription>{description}</GlassDialogDescription>
        {error && <p className="mt-2 text-xs text-[#dc2626] dark:text-rose-400">{error}</p>}
        <GlassDialogFooter stack={false}>
          <GlassButton size="lg" material="tinted" className="bg-black/[0.07] text-[#0b0b0c] dark:bg-white/12 dark:text-white" onClick={() => onOpenChange(false)}>
            取消
          </GlassButton>
          <GlassButton size="lg" material="tinted" className={danger ? "bg-[#ef4444] text-white" : "bg-[#3291FF] text-white"} onClick={runConfirm}>
            {confirmText}
          </GlassButton>
        </GlassDialogFooter>
      </GlassDialogContent>
    </GlassDialog>
  );
}
