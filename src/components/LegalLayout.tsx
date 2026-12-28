import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { Brand } from "@/components/Brand";

export default function LegalLayout({
  title,
  desc,
  updatedAt,
  children,
}: {
  title: string;
  desc: string;
  updatedAt: string;
  children: ReactNode;
}) {
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-40 border-b border-slate-200/60 bg-white/75 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-4 sm:px-6">
          <Link href="/" aria-label="返回知径首页">
            <Brand />
          </Link>
          <Link href="/" className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 transition hover:text-indigo-600">
            <ArrowLeft size={15} />
            返回首页
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-10 sm:px-6 sm:py-14">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-white/70 px-3 py-1 text-xs font-medium text-indigo-700">
          <ShieldCheck size={13} />
          知径平台规则
        </span>
        <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">{title}</h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-500 sm:text-base">{desc}</p>
        <p className="mt-3 text-xs text-slate-400">更新日期：{updatedAt} · 生效日期：{updatedAt}</p>

        <article className="mt-8 space-y-8 rounded-3xl border border-slate-200/70 bg-white/85 p-6 shadow-sm shadow-slate-200/40 sm:p-9">{children}</article>

        <footer className="mt-10 flex flex-col items-center justify-between gap-3 text-xs text-slate-400 sm:flex-row">
          <span>© 2026 知径 · 高中 AI 学习规划与辅导平台</span>
          <div className="flex items-center gap-5">
            <Link href="/terms" className="hover:text-indigo-600">
              用户协议
            </Link>
            <Link href="/privacy" className="hover:text-indigo-600">
              隐私政策
            </Link>
            <Link href="/" className="hover:text-indigo-600">
              返回首页
            </Link>
          </div>
        </footer>
      </main>
    </div>
  );
}

export function LegalSection({ index, title, children }: { index: number; title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="flex items-center gap-2.5 text-base font-semibold text-slate-900 sm:text-lg">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-xs font-bold text-indigo-600">{index}</span>
        {title}
      </h2>
      <div className="mt-3 space-y-2.5 text-sm leading-relaxed text-slate-600 sm:pl-[34px]">{children}</div>
    </section>
  );
}
