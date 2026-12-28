"use client";

import { useEffect, useState } from "react";
import { Check, Loader2, Sparkles } from "lucide-react";

export default function GeneratingOverlay({
  title,
  steps,
  intervalMs = 2400,
}: {
  title: string;
  steps: string[];
  intervalMs?: number;
}) {
  const [idx, setIdx] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setIdx((i) => Math.min(i + 1, steps.length - 1)), intervalMs);
    return () => clearInterval(t);
  }, [steps.length, intervalMs]);

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-3xl bg-white p-7 shadow-2xl">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-lg shadow-indigo-200">
            <Sparkles size={20} />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-slate-900">{title}</h3>
            <p className="text-xs text-slate-500">AI 正在为你工作，通常需要 10-60 秒，请稍候…</p>
          </div>
        </div>
        <div className="mt-6 space-y-2.5">
          {steps.map((s, i) => (
            <div
              key={s}
              className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition ${
                i === idx ? "bg-indigo-50 font-medium text-indigo-700" : i < idx ? "text-slate-600" : "text-slate-400"
              }`}
            >
              {i < idx ? (
                <Check size={16} className="text-emerald-500" />
              ) : i === idx ? (
                <Loader2 size={16} className="animate-spin text-indigo-600" />
              ) : (
                <span className="h-4 w-4 rounded-full border border-slate-200" />
              )}
              {s}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
