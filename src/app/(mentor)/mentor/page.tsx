"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowRight, ChevronRight, Flame, NotebookPen, Target, TrendingUp, UserPlus, Users } from "lucide-react";
import { api } from "@/lib/client";
import type { MentorStudentSummary } from "@/lib/types";
import { formatMD } from "@/lib/dates";
import { btnPrimary, cardCls, inputCls, labelCls } from "@/lib/styles";
import { EmptyState, ErrorBanner, LoadingBlock, PageHeader, Spinner, SuccessBanner } from "@/components/ui";

export default function MentorHomePage() {
  const [students, setStudents] = useState<MentorStudentSummary[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [code, setCode] = useState("");
  const [linking, setLinking] = useState(false);
  const [linkError, setLinkError] = useState("");
  const [linkMsg, setLinkMsg] = useState("");

  const load = useCallback(async () => {
    const res = await api<{ students: MentorStudentSummary[] }>("/api/mentor/students");
    setStudents(res.students);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await api<{ students: MentorStudentSummary[] }>("/api/mentor/students");
        if (!cancelled) setStudents(res.students);
      } catch (e) {
        if (!cancelled) setLoadError((e as Error).message);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function link(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = code.trim();
    if (!trimmed) {
      setLinkError("请输入学生提供的邀请码");
      return;
    }
    setLinking(true);
    setLinkError("");
    setLinkMsg("");
    try {
      const res = await api<{ ok: boolean; student: { id: number; displayName: string } }>("/api/mentor/link", { json: { inviteCode: trimmed } });
      setLinkMsg(`已成功绑定学生「${res.student.displayName}」，现在可以查看他 / 她的学情了。`);
      setCode("");
      await load();
    } catch (err) {
      setLinkError((err as Error).message);
    } finally {
      setLinking(false);
    }
  }

  if (!students) {
    if (loadError) {
      return (
        <div className="mx-auto max-w-lg py-16">
          <ErrorBanner message={loadError} />
        </div>
      );
    }
    return <LoadingBlock label="正在加载学生列表…" />;
  }

  return (
    <div>
      <PageHeader title="学生学情" desc="绑定孩子或学生，随时了解学习进度、测验成绩与薄弱点，并获得 AI 生成的辅导建议" />

      {/* 绑定学生 */}
      <div className={`${cardCls} p-5 sm:p-6`}>
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-violet-50 text-violet-600">
            <UserPlus size={19} />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-semibold text-slate-900">绑定学生</h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              请学生打开知径的「设置」页，把「我的邀请码」发给你，在下方输入即可完成绑定。绑定后你只能查看学情（只读），无法修改学生的任何数据。
            </p>
            <form onSubmit={link} className="mt-4 flex max-w-md flex-col gap-2 sm:flex-row sm:items-end">
              <div className="flex-1">
                <label className={labelCls} htmlFor="mt-code">
                  学生邀请码
                </label>
                <input
                  id="mt-code"
                  className={`${inputCls} font-mono uppercase tracking-[0.2em]`}
                  value={code}
                  onChange={(e) => {
                    setCode(e.target.value.toUpperCase());
                    setLinkError("");
                    setLinkMsg("");
                  }}
                  placeholder="输入 6 位邀请码"
                  maxLength={10}
                  autoComplete="off"
                />
              </div>
              <button type="submit" disabled={linking} className={`${btnPrimary} sm:mb-[1px]`}>
                {linking ? <Spinner /> : <UserPlus size={16} />}
                {linking ? "绑定中…" : "绑定"}
              </button>
            </form>
            {linkError && (
              <div className="mt-3 max-w-md">
                <ErrorBanner message={linkError} />
              </div>
            )}
            {linkMsg && (
              <div className="mt-3 max-w-md">
                <SuccessBanner message={linkMsg} />
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 学生列表 */}
      <div className="mt-8">
        <h2 className="mb-3 text-sm font-semibold text-slate-700">已绑定的学生（{students.length}）</h2>
        {students.length === 0 ? (
          <EmptyState
            icon={<Users size={24} />}
            title="还没有绑定学生"
            desc="绑定只需要三步：1. 学生注册并登录知径；2. 学生在「设置」页把 6 位邀请码发给你；3. 在上方输入邀请码完成绑定。"
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {students.map((s) => {
              const st = s.stats;
              return (
                <Link
                  key={s.id}
                  href={`/mentor/students/${s.id}`}
                  className={`${cardCls} group block p-5 transition hover:-translate-y-0.5 hover:border-violet-200 hover:shadow-lg hover:shadow-violet-100`}
                >
                  <div className="flex items-center gap-3">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-indigo-500 text-base font-bold text-white">
                      {s.displayName.slice(0, 1)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-base font-semibold text-slate-900">{s.displayName}</span>
                        {s.grade && <span className="rounded-md bg-violet-50 px-1.5 py-0.5 text-[11px] font-medium text-violet-600">{s.grade}</span>}
                      </div>
                      <div className="mt-0.5 truncate text-xs text-slate-400">
                        {st.profile?.target ? `目标：${st.profile.target}` : "未填写学习目标"} · 绑定于 {formatMD(s.linkedAt.slice(0, 10))}
                      </div>
                    </div>
                    <ChevronRight size={18} className="shrink-0 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-violet-500" />
                  </div>

                  {!st.hasProfile ? (
                    <p className="mt-4 rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs text-slate-500">学生还没有填写学情档案、生成学习计划，暂时没有学习数据。</p>
                  ) : (
                    <>
                      <div className="mt-4 grid grid-cols-4 gap-2">
                        <div className="rounded-xl bg-indigo-50/70 px-2 py-2.5 text-center">
                          <div className="text-sm font-bold text-indigo-700">
                            {st.todayDone}/{st.todayTotal}
                          </div>
                          <div className="mt-0.5 text-[11px] text-indigo-600/70">今日任务</div>
                        </div>
                        <div className="rounded-xl bg-emerald-50/70 px-2 py-2.5 text-center">
                          <div className="text-sm font-bold text-emerald-700">{st.weekCompletion}%</div>
                          <div className="mt-0.5 text-[11px] text-emerald-600/70">近7天完成率</div>
                        </div>
                        <div className="rounded-xl bg-amber-50/70 px-2 py-2.5 text-center">
                          <div className="text-sm font-bold text-amber-700">{st.streak} 天</div>
                          <div className="mt-0.5 text-[11px] text-amber-600/70">连续打卡</div>
                        </div>
                        <div className="rounded-xl bg-rose-50/70 px-2 py-2.5 text-center">
                          <div className="text-sm font-bold text-rose-600">{st.mistakesDue}</div>
                          <div className="mt-0.5 text-[11px] text-rose-500/80">待复习错题</div>
                        </div>
                      </div>
                      <div className="mt-3.5 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-100 pt-3 text-xs text-slate-500">
                        <span className="inline-flex items-center gap-1">
                          <Target size={13} className="text-violet-500" />
                          测验平均分：{st.quizAvg === null ? "暂无" : `${st.quizAvg} 分`}（{st.quizCount} 次）
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <NotebookPen size={13} className="text-rose-400" />
                          错题 {st.mistakesTotal} 道 · 已掌握 {st.mistakesMastered}
                        </span>
                        <span className="ml-auto inline-flex items-center gap-0.5 font-medium text-violet-600">
                          查看学情详情
                          <ArrowRight size={13} />
                        </span>
                      </div>
                    </>
                  )}
                </Link>
              );
            })}
          </div>
        )}
      </div>

      <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <TrendingUp size={13} />
          完成率、学习时长、学科投入
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Flame size={13} />
          打卡与连续性
        </span>
        <span className="inline-flex items-center gap-1.5">
          <NotebookPen size={13} />
          错题、测验与周报
        </span>
      </div>
    </div>
  );
}
