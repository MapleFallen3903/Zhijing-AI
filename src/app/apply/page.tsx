import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ClipboardList, ShieldCheck } from "lucide-react";
import { Brand } from "@/components/Brand";
import ApplyForm from "@/components/ApplyForm";
import EmailReveal from "@/components/EmailReveal";
import { cardCls } from "@/lib/styles";

export const metadata: Metadata = {
  title: "申请内测资格",
  description: "填写知径 Android 客户端内测资格申请表：昵称、希望使用的用户名和联系方式，管理员审核后会与你联系。",
};

export default function ApplyPage() {
  return (
    <div className="relative min-h-screen overflow-x-hidden bg-gradient-to-b from-indigo-50/60 via-white to-white">
      <div className="pointer-events-none absolute -left-24 top-24 h-72 w-72 rounded-full bg-violet-300/25 blur-3xl" />
      <div className="pointer-events-none absolute -right-20 top-1/3 h-80 w-80 rounded-full bg-indigo-300/25 blur-3xl" />
      <header className="relative mx-auto flex h-16 max-w-3xl items-center justify-between px-4 sm:px-6">
        <Link href="/">
          <Brand />
        </Link>
        <Link href="/" className="inline-flex items-center gap-1 text-sm text-slate-500 transition hover:text-indigo-600">
          <ArrowLeft size={15} />
          返回首页
        </Link>
      </header>

      <main className="relative mx-auto max-w-3xl px-4 pb-20 pt-6 sm:px-6">
        <div className="mx-auto max-w-xl text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-white/70 px-3 py-1 text-xs font-medium text-indigo-700">
            <ClipboardList size={13} />
            知径 Android 客户端 · 内测资格申请
          </span>
          <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">申请内测资格</h1>
          <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base">
            填写下面的小表格，平台管理员审核后会通过你填写的联系方式与你联系，发放安装包和内测账号。
          </p>
        </div>

        <div className={`${cardCls} mx-auto mt-8 max-w-xl rounded-3xl p-6 sm:p-8`}>
          <ApplyForm />
        </div>

        <div className="mx-auto mt-6 max-w-xl rounded-2xl border border-slate-200/70 bg-white/60 px-4 py-3.5 text-xs leading-relaxed text-slate-500">
          <span className="inline-flex items-center gap-1 font-medium text-slate-600">
            <ShieldCheck size={13} />
            信息保护：
          </span>
          你填写的信息仅用于内测资格审核与联系发放账号，不会公开展示或用于其他用途。也可以直接发邮件联系管理员：
          <EmailReveal label="显示管理员邮箱" />
        </div>
      </main>
    </div>
  );
}
