"use client";

import Link from "next/link";
import { useState } from "react";
import { CheckCircle2, Send } from "lucide-react";
import { api } from "@/lib/client";
import { GRADES } from "@/lib/subjects";
import { btnPrimaryBlock, inputCls, labelCls } from "@/lib/styles";
import { ErrorBanner, Spinner } from "./ui";

export default function ApplyForm() {
  const [nickname, setNickname] = useState("");
  const [role, setRole] = useState<"student" | "mentor">("student");
  const [grade, setGrade] = useState("");
  const [username, setUsername] = useState("");
  const [contact, setContact] = useState("");
  const [website, setWebsite] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!nickname.trim()) {
      setError("请填写昵称");
      return;
    }
    if (role === "student" && !grade) {
      setError("请选择年级");
      return;
    }
    if (!username.trim()) {
      setError("请填写希望使用的用户名");
      return;
    }
    if (!/^[a-zA-Z0-9_\u4e00-\u9fa5]{3,20}$/.test(username.trim())) {
      setError("用户名需为 3-20 位字母、数字、下划线或中文");
      return;
    }
    if (!contact.trim()) {
      setError("请填写联系方式");
      return;
    }
    setLoading(true);
    try {
      const res = await api<{ ok: boolean; message?: string }>("/api/beta-applications", {
        json: {
          nickname: nickname.trim(),
          role,
          grade: role === "student" ? grade : "",
          username: username.trim(),
          contact: contact.trim(),
          website,
        },
      });
      setDone(res.message || "申请已提交！管理员审核后会通过你填写的联系方式与你联系。");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  if (done) {
    return (
      <div className="text-center">
        <CheckCircle2 size={40} className="mx-auto text-emerald-500" />
        <h2 className="mt-4 text-xl font-bold text-slate-900">申请已提交</h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">{done}</p>
        <p className="mt-3 text-xs leading-relaxed text-slate-400">
          审核通过后，管理员会发放知径 Android 客户端安装包与内测账号，请保持联系方式畅通。
        </p>
        <div className="mt-6">
          <Link href="/" className="text-sm font-medium text-brand-600 transition hover:text-brand-700">
            ← 返回首页
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <div>
        <label className={labelCls} htmlFor="apply-nickname">
          昵称
        </label>
        <input
          id="apply-nickname"
          className={inputCls}
          value={nickname}
          onChange={(e) => setNickname(e.target.value)}
          placeholder="怎么称呼你，例如：小明 / 王老师"
          maxLength={20}
          autoComplete="nickname"
        />
      </div>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <div>
          <label className={labelCls} htmlFor="apply-role">
            身份
          </label>
          <select
            id="apply-role"
            className={inputCls}
            value={role}
            onChange={(e) => setRole(e.target.value === "mentor" ? "mentor" : "student")}
          >
            <option value="student">学生</option>
            <option value="mentor">家长 / 老师</option>
          </select>
        </div>
        {role === "student" && (
          <div>
            <label className={labelCls} htmlFor="apply-grade">
              年级
            </label>
            <select id="apply-grade" className={inputCls} value={grade} onChange={(e) => setGrade(e.target.value)}>
              <option value="" disabled>
                请选择年级
              </option>
              {GRADES.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      <div>
        <label className={labelCls} htmlFor="apply-username">
          希望使用的用户名
        </label>
        <input
          id="apply-username"
          className={inputCls}
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          placeholder="3-20 位字母、数字、下划线或中文"
          maxLength={20}
          autoComplete="off"
        />
        <p className="mt-1 text-xs text-slate-400">用于登录知径 Android 客户端；如果已被占用，管理员会和你沟通更换。</p>
      </div>

      <div>
        <label className={labelCls} htmlFor="apply-contact">
          联系方式
        </label>
        <input
          id="apply-contact"
          className={inputCls}
          value={contact}
          onChange={(e) => setContact(e.target.value)}
          placeholder="邮箱 / QQ / 微信 / 手机号，方便管理员联系你"
          maxLength={100}
          autoComplete="email"
        />
        <p className="mt-1 text-xs text-slate-400">仅用于内测资格审核与联系，不会公开展示。</p>
      </div>

      {/* 蜜罐字段：对用户隐藏，防止机器人批量提交 */}
      <div className="pointer-events-none absolute -left-[9999px] h-0 w-0 overflow-hidden opacity-0" aria-hidden="true">
        <label htmlFor="apply-website">网站</label>
        <input id="apply-website" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
      </div>

      <ErrorBanner message={error} />

      <button type="submit" disabled={loading} className={`${btnPrimaryBlock} disabled:cursor-not-allowed disabled:opacity-60`}>
        {loading ? <Spinner /> : <Send size={17} />}
        {loading ? "提交中…" : "提交申请"}
      </button>

      <p className="text-center text-xs leading-relaxed text-slate-400">
        提交即表示你同意我们按
        <Link href="/privacy" className="mx-0.5 text-slate-500 underline underline-offset-2 transition hover:text-brand-600">
          《隐私政策》
        </Link>
        使用上述信息用于内测资格审核与联系。
      </p>
    </form>
  );
}
