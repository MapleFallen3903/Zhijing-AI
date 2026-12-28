"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, UserRound } from "lucide-react";
import { api } from "@/lib/client";
import type { SessionUser } from "@/lib/types";
import { btnSecondary, cardCls, inputCls, labelCls } from "@/lib/styles";
import { ErrorBanner, LoadingBlock, PageHeader, Spinner } from "@/components/ui";

export default function SettingsPage() {
  const router = useRouter();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // 个人资料
  const [name, setName] = useState("");
  const [nameSaving, setNameSaving] = useState(false);
  const [nameMsg, setNameMsg] = useState("");
  const [nameErr, setNameErr] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const me = await api<{ user: SessionUser }>("/api/auth/me");
        if (cancelled) return;
        setUser(me.user);
        setName(me.user.displayName);
      } catch (e) {
        if (!cancelled) setError((e as Error).message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function saveName(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setNameErr("昵称不能为空");
      return;
    }
    setNameSaving(true);
    setNameMsg("");
    setNameErr("");
    try {
      const res = await api<{ ok: boolean; displayName: string }>("/api/auth/me", { method: "PATCH", json: { displayName: name.trim() } });
      setName(res.displayName);
      setUser((u) => (u ? { ...u, displayName: res.displayName } : u));
      setNameMsg("昵称已更新");
      router.refresh();
    } catch (err) {
      setNameErr((err as Error).message);
    } finally {
      setNameSaving(false);
    }
  }

  async function copyInvite() {
    if (!user?.inviteCode) return;
    try {
      await navigator.clipboard.writeText(user.inviteCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  if (loading) return <LoadingBlock label="正在加载设置…" />;

  if (!user) {
    return (
      <div className="mx-auto max-w-lg py-16">
        <ErrorBanner message={error || "加载失败"} />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="设置" desc="个人资料与邀请码" />

      {error && (
        <div className="mb-5">
          <ErrorBanner message={error} />
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* 个人资料 */}
        <div className={`${cardCls} p-5 sm:p-6`}>
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
              <UserRound size={17} />
            </span>
            <h2 className="text-base font-semibold text-slate-900">个人资料</h2>
          </div>

          <dl className="mt-4 space-y-2.5 text-sm">
            <div className="flex items-center justify-between">
              <dt className="text-slate-400">用户名</dt>
              <dd className="font-medium text-slate-800">{user.username}</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-slate-400">身份</dt>
              <dd className="font-medium text-slate-800">{user.role === "student" ? `学生${user.grade ? ` · ${user.grade}` : ""}` : "家长 / 老师"}</dd>
            </div>
          </dl>

          <form onSubmit={saveName} className="mt-4">
            <label className={labelCls} htmlFor="st-name">
              昵称
            </label>
            <div className="flex gap-2">
              <input
                id="st-name"
                className={`${inputCls} min-w-0`}
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setNameMsg("");
                  setNameErr("");
                }}
                maxLength={20}
                placeholder="1-20 个字"
              />
              <button type="submit" disabled={nameSaving} className={`${btnSecondary} shrink-0 whitespace-nowrap`}>
                {nameSaving ? <Spinner /> : "保存"}
              </button>
            </div>
            {nameMsg && <p className="mt-2 text-xs font-medium text-emerald-600">{nameMsg}</p>}
            {nameErr && (
              <div className="mt-2">
                <ErrorBanner message={nameErr} />
              </div>
            )}
          </form>
        </div>

        {user.role === "student" && user.inviteCode && (
          <div className={`${cardCls} p-5 sm:p-6`}>
            <h2 className="text-base font-semibold text-slate-900">我的邀请码</h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              把邀请码发给家长或老师，他们在自己的账号中输入后即可绑定查看你的学情数据（只读，不能修改你的任何内容）。
            </p>
            <div className="mt-4 flex items-center justify-between gap-2 rounded-2xl border border-dashed border-indigo-300 bg-indigo-50/60 px-4 py-3.5">
              <span className="font-mono text-2xl font-bold tracking-[0.3em] text-indigo-700">{user.inviteCode}</span>
              <button
                type="button"
                onClick={copyInvite}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs font-medium text-indigo-700 transition hover:bg-indigo-50"
              >
                {copied ? <Check size={14} /> : <Copy size={14} />}
                {copied ? "已复制" : "复制"}
              </button>
            </div>
          </div>
        )}

        {user.role === "mentor" && (
          <div className={`${cardCls} p-5 sm:p-6`}>
            <h2 className="text-base font-semibold text-slate-900">如何绑定学生？</h2>
            <p className="mt-2 text-xs leading-relaxed text-slate-500">
              请向学生索取他 / 她的「邀请码」（学生可在自己的「设置」页看到），然后到「学生学情」页面输入邀请码即可完成绑定，查看学习数据与 AI 辅导建议。
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
