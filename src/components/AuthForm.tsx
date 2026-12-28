"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRight, CircleAlert, GraduationCap, Sparkles, Users } from "lucide-react";
import { api } from "@/lib/client";
import { btnPrimaryBlock, inputCls, labelCls } from "@/lib/styles";
import { GRADES } from "@/lib/subjects";
import { Brand } from "./Brand";
import { ErrorBanner, Spinner } from "./ui";

const PERKS = ["AI 全程学习计划：阶段 → 每周 → 每日任务", "全科 AI 辅导老师，分步讲解", "错题本 + AI 出题测验 + 自动批改", "学情报告与周报，家长老师也能看"];

export default function AuthForm({
  mode,
  initialRole = "student",
  registrationOpen = true,
}: {
  mode: "login" | "register";
  initialRole?: "student" | "mentor";
  registrationOpen?: boolean;
}) {
  const router = useRouter();
  const isLogin = mode === "login";
  const closed = !isLogin && !registrationOpen;
  const [role, setRole] = useState<"student" | "mentor">(initialRole);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [grade, setGrade] = useState("高一");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (closed) {
      setError("平台暂未开放注册，请稍后再试");
      return;
    }
    if (!username.trim() || !password) {
      setError("请填写用户名和密码");
      return;
    }
    setLoading(true);
    try {
      if (isLogin) {
        const data = await api<{ role: string }>("/api/auth/login", { json: { username: username.trim(), password } });
        router.replace(data.role === "student" ? "/dashboard" : "/mentor");
      } else {
        const data = await api<{ role: string }>("/api/auth/register", {
          json: { username: username.trim(), password, role, displayName: displayName.trim() || username.trim(), grade: role === "student" ? grade : undefined },
        });
        router.replace(data.role === "student" ? "/onboarding" : "/mentor");
      }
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
            高中生的 AI 学习伙伴
          </span>
          <h2 className="mt-5 text-3xl font-bold leading-snug tracking-tight">
            把每一天的学习，
            <br />
            规划得明明白白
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
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">{isLogin ? "欢迎回来" : "创建你的知径账号"}</h1>
          <p className="mt-1.5 text-sm text-slate-500">
            {isLogin ? "登录后继续你的学习计划与辅导" : "一分钟注册，立即让 AI 为你生成学习计划"}
          </p>

          {closed && (
            <div className="mt-6 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3.5 text-sm text-amber-800">
              <CircleAlert size={18} className="mt-0.5 shrink-0" />
              <div>
                平台暂未开放注册，请稍后再试。
                <div className="mt-1 text-xs text-amber-700">已有账号可直接登录；如你是受邀用户，请联系平台管理员。</div>
              </div>
            </div>
          )}

          <form onSubmit={submit} className="mt-7 space-y-5">
            {!isLogin && (
              <div>
                <label className={labelCls}>选择身份</label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setRole("student")}
                    className={`flex cursor-pointer flex-col items-start gap-1.5 rounded-2xl border p-3.5 text-left transition ${
                      role === "student" ? "border-indigo-500 bg-indigo-50/70 ring-4 ring-indigo-100" : "border-slate-200 bg-white hover:border-slate-300"
                    }`}
                  >
                    <GraduationCap size={20} className={role === "student" ? "text-indigo-600" : "text-slate-400"} />
                    <span className="text-sm font-semibold text-slate-900">我是学生</span>
                    <span className="text-xs text-slate-500">生成计划、辅导答疑、错题测验</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRole("mentor")}
                    className={`flex cursor-pointer flex-col items-start gap-1.5 rounded-2xl border p-3.5 text-left transition ${
                      role === "mentor" ? "border-violet-500 bg-violet-50/70 ring-4 ring-violet-100" : "border-slate-200 bg-white hover:border-slate-300"
                    }`}
                  >
                    <Users size={20} className={role === "mentor" ? "text-violet-600" : "text-slate-400"} />
                    <span className="text-sm font-semibold text-slate-900">家长 / 老师</span>
                    <span className="text-xs text-slate-500">绑定学生，查看学情与辅导建议</span>
                  </button>
                </div>
              </div>
            )}

            {!isLogin && (
              <div>
                <label className={labelCls} htmlFor="af-name">
                  昵称 <span className="font-normal text-slate-400">（选填）</span>
                </label>
                <input id="af-name" className={inputCls} value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="怎么称呼你？" maxLength={20} />
              </div>
            )}

            <div>
              <label className={labelCls} htmlFor="af-username">
                用户名
              </label>
              <input
                id="af-username"
                className={inputCls}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="3-20 位字母、数字、下划线或中文"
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
                placeholder={isLogin ? "请输入密码" : "至少 6 位"}
                autoComplete={isLogin ? "current-password" : "new-password"}
              />
            </div>

            {!isLogin && role === "student" && (
              <div>
                <label className={labelCls}>年级</label>
                <div className="grid grid-cols-3 gap-2">
                  {GRADES.map((g) => (
                    <button
                      type="button"
                      key={g}
                      onClick={() => setGrade(g)}
                      className={`cursor-pointer rounded-xl border px-3 py-2.5 text-sm transition ${
                        grade === g ? "border-indigo-500 bg-indigo-50 font-medium text-indigo-700" : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                      }`}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <ErrorBanner message={error} />

            <button type="submit" disabled={loading || closed} className={`${btnPrimaryBlock} disabled:cursor-not-allowed disabled:opacity-60`}>
              {loading && <Spinner />}
              {isLogin ? "登录" : closed ? "暂未开放注册" : role === "student" ? "注册并开始规划" : "注册并进入家长 / 老师端"}
            </button>
          </form>

          <p className="mt-4 text-center text-xs leading-relaxed text-slate-400">
            {isLogin ? "登录" : "注册"}即表示你已阅读并同意
            <Link href="/terms" className="mx-0.5 text-slate-500 underline underline-offset-2 transition hover:text-indigo-600">
              《用户协议》
            </Link>
            与
            <Link href="/privacy" className="mx-0.5 text-slate-500 underline underline-offset-2 transition hover:text-indigo-600">
              《隐私政策》
            </Link>
          </p>

          <p className="mt-6 text-center text-sm text-slate-500">
            {isLogin ? (
              <>
                还没有账号？{" "}
                <Link href="/register" className="font-medium text-indigo-600 hover:text-indigo-700">
                  免费注册
                </Link>
              </>
            ) : (
              <>
                已有账号？{" "}
                <Link href="/login" className="font-medium text-indigo-600 hover:text-indigo-700">
                  直接登录
                </Link>
              </>
            )}
          </p>
          <p className="mt-2 text-center text-xs text-slate-400">
            <Link href="/" className="hover:text-slate-600">
              ← 返回首页
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
