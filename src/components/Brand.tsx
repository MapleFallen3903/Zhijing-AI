export function LogoMark({ className = "h-9 w-9" }: { className?: string }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-[28%] bg-[#3291FF] text-white shadow-md shadow-blue-500/25 ${className}`}
    >
      <svg viewBox="0 0 32 32" className="h-full w-full" fill="none" aria-hidden="true">
        <path d="M8.1 22.9L15.9 13.55L23.5 7.8" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="8.1" cy="22.9" r="2.45" fill="currentColor" />
        <circle cx="15.9" cy="13.55" r="3" fill="currentColor" />
        <circle cx="23.5" cy="7.8" r="2.45" fill="currentColor" />
      </svg>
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
