"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRight, CircleAlert, ShieldCheck, Sparkles } from "lucide-react";
import { api } from "@/lib/client";
import { btnPrimaryBlock, inputCls, labelCls } from "@/lib/styles";
import { Brand } from "./Brand";
import { ErrorBanner, Spinner } from "./ui";

const PERKS = [
  "统一配置平台 AI 接口（所有用户共用）",
  "开放 / 关闭新用户注册，控制每日 Token 额度",
  "内测发号：手动创建学生 / 家长老师账号",
  "查看全站与每位用户的 AI 调用和 tokens 用量",
];

export default function AuthForm() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!username.trim() || !password) {
      setError("请填写用户名和密码");
      return;
    }
    setLoading(true);
    try {
      const data = await api<{ role: string; isAdmin?: boolean; user?: { isAdmin?: boolean } }>("/api/auth/login", {
        json: { username: username.trim(), password },
      });
      const isAdmin = data.user?.isAdmin ?? data.isAdmin ?? false;
      if (!isAdmin) {
        // 普通用户不能进入网页端：立即注销本次会话，引导使用 Android 客户端
        try {
          await api("/api/auth/logout", { method: "POST" });
        } catch {
          // 忽略退出请求失败
        }
        setError("该账号没有管理后台权限。网页端仅对平台管理员开放，学生 / 家长 / 老师请使用知径 Android 客户端登录。");
        setLoading(false);
        return;
      }
      router.replace("/admin");
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen">
      {/* 左侧品牌区 */}
      <div className="relative hidden w-[44%] flex-col justify-between overflow-hidden bg-gradient-to-br from-[#17153a] via-[#1b1850] to-[#2a1d6b] p-10 text-white lg:flex">
        <div className="pointer-events-none absolute -left-20 top-1/3 h-72 w-72 rounded-full bg-indigo-500/30 blur-3xl" />
        <div className="pointer-events-none absolute -right-16 bottom-10 h-72 w-72 rounded-full bg-fuchsia-500/20 blur-3xl" />
        <Link href="/" className="relative">
          <Brand dark />
        </Link>
        <div className="relative">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs text-indigo-100">
            <Sparkles size={13} />
            知径 · 平台管理后台
          </span>
          <h2 className="mt-5 text-3xl font-bold leading-snug tracking-tight">
            统一管理平台的
            <br />
            AI 服务与账号
          </h2>
          <ul className="mt-8 space-y-3.5">
            {PERKS.map((p) => (
              <li key={p} className="flex items-center gap-2.5 text-sm text-indigo-100">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-white/10">
                  <ArrowRight size={13} />
                </span>
                {p}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-indigo-200/70">© 2026 知径 · AI 学习规划与辅导平台</p>
      </div>

      {/* 右侧表单区 */}
      <div className="flex flex-1 flex-col items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-md">
          <div className="mb-8 flex justify-center lg:hidden">
            <Link href="/">
              <Brand />
            </Link>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">管理员登录</h1>
          <p className="mt-1.5 text-sm text-slate-500">输入平台管理员账号，进入管理后台</p>

          <div className="mt-6 flex items-start gap-3 rounded-2xl border border-indigo-100 bg-indigo-50/70 px-4 py-3.5 text-sm text-indigo-800">
            <CircleAlert size={18} className="mt-0.5 shrink-0" />
            <div>
              网页端仅保留产品介绍与管理后台。
              <div className="mt-1 text-xs leading-relaxed text-indigo-700/80">
                学生 / 家长 / 老师请使用知径 Android 客户端登录学习，网页端不提供学习功能。
              </div>
            </div>
          </div>

          <form onSubmit={submit} className="mt-6 space-y-5">
            <div>
              <label className={labelCls} htmlFor="af-username">
                用户名
              </label>
              <input
                id="af-username"
                className={inputCls}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="请输入管理员用户名"
                autoComplete="username"
              />
            </div>

            <div>
              <label className={labelCls} htmlFor="af-password">
                密码
              </label>
              <input
                id="af-password"
                type="password"
                className={inputCls}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="请输入密码"
                autoComplete="current-password"
              />
            </div>

            <ErrorBanner message={error} />

            <button type="submit" disabled={loading} className={`${btnPrimaryBlock} disabled:cursor-not-allowed disabled:opacity-60`}>
              {loading ? <Spinner /> : <ShieldCheck size={17} />}
              {loading ? "登录中…" : "登录管理后台"}
            </button>
          </form>

          <p className="mt-4 text-center text-xs leading-relaxed text-slate-400">
            登录即表示你已阅读并同意
            <Link href="/terms" className="mx-0.5 text-slate-500 underline underline-offset-2 transition hover:text-indigo-600">
              《用户协议》
            </Link>
            与
            <Link href="/privacy" className="mx-0.5 text-slate-500 underline underline-offset-2 transition hover:text-indigo-600">
              《隐私政策》
            </Link>
          </p>

          <p className="mt-6 text-center text-xs text-slate-400">
            <Link href="/" className="hover:text-slate-600">
              ← 返回首页
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
