"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import {
  LayoutDashboard,
  CalendarRange,
  MessageSquareText,
  NotebookPen,
  ClipboardCheck,
  ChartColumn,
  Settings,
  Users,
  ShieldCheck,
  LogOut,
  Menu,
  X,
} from "lucide-react";
import type { SessionUser } from "@/lib/types";
import { api } from "@/lib/client";
import { Brand } from "./Brand";

const STUDENT_NAV = [
  { href: "/dashboard", label: "学习概览", icon: LayoutDashboard },
  { href: "/plan", label: "学习计划", icon: CalendarRange },
  { href: "/tutor", label: "AI 辅导", icon: MessageSquareText },
  { href: "/mistakes", label: "错题本", icon: NotebookPen },
  { href: "/quizzes", label: "测验测评", icon: ClipboardCheck },
  { href: "/reports", label: "学情报告", icon: ChartColumn },
];

const MENTOR_NAV = [{ href: "/mentor", label: "学生学情", icon: Users }];

export default function AppShell({ user, children }: { user: SessionUser; children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const items = [
    ...(user.role === "student" ? STUDENT_NAV : MENTOR_NAV),
    ...(user.isAdmin ? [{ href: "/admin", label: "管理后台", icon: ShieldCheck }] : []),
    { href: "/settings", label: "设置", icon: Settings },
  ];
  const isActive = (href: string) => pathname === href || pathname.startsWith(href + "/");
  const homeHref = user.role === "student" ? "/dashboard" : "/mentor";

  async function logout() {
    setLoggingOut(true);
    try {
      await api("/api/auth/logout", { method: "POST" });
    } catch {
      // 忽略退出请求失败
    }
    router.replace("/login");
    router.refresh();
  }

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="px-5 pb-6 pt-6">
        <Link href={homeHref} onClick={() => setOpen(false)}>
          <Brand dark />
        </Link>
      </div>
      <nav className="flex-1 space-y-1 px-3">
        {items.map((it) => {
          const Icon = it.icon;
          const active = isActive(it.href);
          return (
            <Link
              key={it.href}
              href={it.href}
              onClick={() => setOpen(false)}
              className={`group flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm transition ${
                active ? "bg-white/10 font-medium text-white" : "text-slate-400 hover:bg-white/5 hover:text-slate-200"
              }`}
            >
              <Icon size={18} className={active ? "text-indigo-300" : "text-slate-500 group-hover:text-slate-300"} />
              {it.label}
              {active && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-indigo-400" />}
            </Link>
          );
        })}
      </nav>
      <div className="m-3 rounded-2xl bg-white/5 p-3">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-indigo-400 to-violet-500 text-sm font-semibold text-white">
            {user.displayName.slice(0, 1)}
          </span>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-medium text-white">{user.displayName}</div>
            <div className="truncate text-xs text-slate-400">
              {user.role === "student" ? `${user.grade ?? ""}学生` : "家长 / 老师"}
              {user.isAdmin ? " · 管理员" : ""}
            </div>
          </div>
          <button
            onClick={logout}
            disabled={loggingOut}
            title="退出登录"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
          >
            <LogOut size={16} />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200/70 bg-white/85 px-4 py-3 backdrop-blur lg:hidden">
        <Link href={homeHref}>
          <Brand />
        </Link>
        <button
          onClick={() => setOpen(true)}
          className="rounded-lg p-2 text-slate-600 transition hover:bg-slate-100"
          aria-label="打开菜单"
        >
          <Menu size={20} />
        </button>
      </header>

      <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 bg-gradient-to-b from-[#17153a] via-[#131129] to-[#0f1226] lg:block">
        {sidebar}
      </aside>

      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-64 max-w-[80vw] bg-gradient-to-b from-[#17153a] via-[#131129] to-[#0f1226] shadow-2xl">
            <button
              onClick={() => setOpen(false)}
              className="absolute right-3 top-4 z-10 rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
              aria-label="关闭菜单"
            >
              <X size={18} />
            </button>
            {sidebar}
          </aside>
        </div>
      )}

      <main className="lg:pl-60">
        <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</div>
      </main>
    </div>
  );
}
