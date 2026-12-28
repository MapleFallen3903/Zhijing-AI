"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  ChartColumn,
  CircleAlert,
  Clock,
  Flame,
  NotebookPen,
  Sparkles,
  Target,
  TrendingUp,
} from "lucide-react";
import { api } from "@/lib/client";
import type { MentorStudentDetail } from "@/lib/types";
import { subjectColor } from "@/lib/subjects";
import { formatMD, fmtMinutes } from "@/lib/dates";
import { btnPrimary, btnSecondary, cardCls } from "@/lib/styles";
import { AIGeneratedNote, ErrorBanner, LoadingBlock, Spinner } from "@/components/ui";
import { MinutesBarChart, SubjectDonut } from "@/components/Charts";
import { SubjectBadge } from "@/components/Brand";
import GeneratingOverlay from "@/components/GeneratingOverlay";
import Markdown from "@/components/Markdown";

const ADVICE_STEPS = [
  "正在综合分析学生学情…",
  "正在梳理值得肯定的地方…",
  "正在提炼需要关注的问题…",
  "正在撰写给家长 / 老师的建议…",
];

function scorePill(score: number): string {
  if (score >= 80) return "bg-emerald-50 text-emerald-600";
  if (score >= 60) return "bg-amber-50 text-amber-600";
  return "bg-rose-50 text-rose-600";
}

export default function MentorStudentDetailPage() {
  const params = useParams<{ id: string }>();
  const rawId = params.id;
  const id = Array.isArray(rawId) ? rawId[0] : rawId;

  const [detail, setDetail] = useState<MentorStudentDetail | null>(null);
  const [config, setConfig] = useState<{ configured: boolean } | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [reportId, setReportId] = useState<number | null>(null);
  const [generatingAdvice, setGeneratingAdvice] = useState(false);

  const load = useCallback(async () => {
    const d = await api<MentorStudentDetail>(`/api/mentor/students/${id}`);
    setDetail(d);
    return d;
  }, [id]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [d, c] = await Promise.all([
          api<MentorStudentDetail>(`/api/mentor/students/${id}`),
          api<{ configured: boolean }>("/api/ai/status"),
        ]);
        if (cancelled) return;
        setDetail(d);
        setConfig(c);
      } catch (e) {
        if (!cancelled) setLoadError((e as Error).message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id]);

  async function generateAdvice() {
    setGeneratingAdvice(true);
    setError("");
    try {
      await api(`/api/mentor/students/${id}/advice`, { method: "POST" });
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setGeneratingAdvice(false);
    }
  }

  if (loading) return <LoadingBlock label="正在加载学生学情…" />;

  if (loadError || !detail) {
    return (
      <div className="mx-auto max-w-lg py-16">
        <ErrorBanner message={loadError || "加载失败"} />
        <div className="mt-4 text-center">
          <Link href="/mentor" className="text-sm font-medium text-violet-600 hover:text-violet-700">
            ← 返回学生列表
          </Link>
        </div>
      </div>
    );
  }

  const { student, stats, reports, quizHistory, adviceNotes } = detail;
  const selectedReport = reports.find((r) => r.id === reportId) ?? reports[0] ?? null;
  const donutTotal = stats.subjectMinutes7.reduce((a, d) => a + d.minutes, 0);
  const aiReady = !!config?.configured;

  const cards = [
    {
      icon: <Clock size={16} />,
      label: "近 7 天学习时长",
      value: fmtMinutes(stats.weekMinutes),
      sub: "按已完成任务估算",
      tone: "bg-indigo-50 text-indigo-600",
    },
    {
      icon: <TrendingUp size={16} />,
      label: "近 7 天完成率",
      value: (
        <>
          {stats.weekCompletion}
          <span className="ml-0.5 text-base font-medium text-slate-400">%</span>
        </>
      ),
      sub: `已完成 ${stats.last7Done} / ${stats.last7Total} 项任务`,
      tone: "bg-emerald-50 text-emerald-600",
    },
    {
      icon: <Target size={16} />,
      label: "测验平均分",
      value: stats.quizAvg === null ? "—" : stats.quizAvg,
      sub: stats.quizCount > 0 ? `共完成 ${stats.quizCount} 次测验` : "暂无已完成测验",
      tone: "bg-violet-50 text-violet-600",
    },
    {
      icon: <Flame size={16} />,
      label: "连续打卡",
      value: (
        <>
          {stats.streak}
          <span className="ml-1 text-base font-medium text-slate-400">天</span>
        </>
      ),
      sub: `今日任务 ${stats.todayDone}/${stats.todayTotal} · 待复习错题 ${stats.mistakesDue}`,
      tone: "bg-amber-50 text-amber-600",
    },
  ];

  return (
    <div>
      {generatingAdvice && <GeneratingOverlay title="AI 正在生成辅导建议" steps={ADVICE_STEPS} />}

      <div className="mb-6">
        <Link href="/mentor" className="inline-flex items-center gap-1.5 text-sm text-slate-500 transition hover:text-violet-600">
          <ArrowLeft size={15} />
          返回学生列表
        </Link>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 to-indigo-500 text-lg font-bold text-white shadow-md shadow-violet-200">
            {student.displayName.slice(0, 1)}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">{student.displayName}</h1>
              {student.grade && <span className="rounded-md bg-violet-50 px-2 py-0.5 text-xs font-medium text-violet-600">{student.grade}</span>}
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-500">只读查看</span>
            </div>
            <p className="mt-1 text-sm text-slate-500">
              {stats.profile?.target ? `学习目标：${stats.profile.target}` : "学生尚未填写学习目标"}
              {stats.targetDaysLeft !== null ? ` · 距目标还有 ${stats.targetDaysLeft} 天` : ""}
            </p>
          </div>
        </div>
      </div>

      {error && (
        <div className="mb-5">
          <ErrorBanner message={error} />
        </div>
      )}

      {!stats.hasProfile && (
        <div className="mb-5 flex items-start gap-2.5 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3.5 text-sm text-slate-600">
          <CircleAlert size={17} className="mt-0.5 shrink-0 text-slate-400" />
          学生还没有填写学情档案、生成学习计划，下面的数据可能不完整。
        </div>
      )}

      {/* 统计卡片 */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {cards.map((c) => (
          <div key={c.label} className={`${cardCls} p-4 sm:p-5`}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">{c.label}</span>
              <span className={`flex h-8 w-8 items-center justify-center rounded-xl ${c.tone}`}>{c.icon}</span>
            </div>
            <div className="mt-3 text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">{c.value}</div>
            <div className="mt-1 text-xs text-slate-400">{c.sub}</div>
          </div>
        ))}
      </div>

      {/* 图表 */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className={`${cardCls} p-5 lg:col-span-2`}>
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">近 7 天学习时长</h2>
            <span className="text-xs text-slate-400">单位：分钟</span>
          </div>
          {stats.weekMinutes > 0 ? (
            <div className="mt-4">
              <MinutesBarChart data={stats.last7.map((d) => ({ label: d.label, minutes: d.minutes }))} />
            </div>
          ) : (
            <p className="mt-4 rounded-xl bg-slate-50 px-4 py-10 text-center text-sm text-slate-400">最近 7 天还没有完成的任务记录。</p>
          )}
        </div>

        <div className={`${cardCls} p-5`}>
          <h2 className="text-base font-semibold text-slate-900">学科时长分布</h2>
          <p className="mt-0.5 text-xs text-slate-400">近 7 天已完成任务时长</p>
          {donutTotal > 0 ? (
            <>
              <div className="mt-2">
                <SubjectDonut data={stats.subjectMinutes7} />
              </div>
              <ul className="mt-2 space-y-1.5">
                {stats.subjectMinutes7.map((d) => (
                  <li key={d.subject} className="flex items-center gap-2 text-xs">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: subjectColor(d.subject) }} />
                    <span className="w-10 text-slate-700">{d.subject}</span>
                    <span className="flex-1 text-slate-400">{fmtMinutes(d.minutes)}</span>
                    <span className="font-medium text-slate-600">{Math.round((d.minutes / donutTotal) * 100)}%</span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="mt-4 rounded-xl bg-slate-50 px-4 py-10 text-center text-sm text-slate-400">暂无数据</p>
          )}
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* 各科任务完成情况 */}
        <div className={`${cardCls} p-5`}>
          <h2 className="text-base font-semibold text-slate-900">各科任务完成情况</h2>
          <p className="mt-0.5 text-xs text-slate-400">近 30 天各科计划任务的完成率</p>
          {stats.subjectStats30.length === 0 ? (
            <p className="mt-4 rounded-xl bg-slate-50 px-4 py-8 text-center text-sm text-slate-400">暂无任务数据</p>
          ) : (
            <ul className="mt-4 space-y-3.5">
              {stats.subjectStats30.map((s) => (
                <li key={s.subject}>
                  <div className="flex items-center justify-between text-sm">
                    <span className="flex items-center gap-2 font-medium text-slate-700">
                      <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: subjectColor(s.subject) }} />
                      {s.subject}
                    </span>
                    <span className="text-xs text-slate-400">
                      {s.done} / {s.total} 项 ·{" "}
                      <span className={`font-semibold ${s.rate >= 80 ? "text-emerald-600" : s.rate >= 50 ? "text-amber-600" : "text-rose-500"}`}>{s.rate}%</span>
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full rounded-full" style={{ width: `${s.rate}%`, backgroundColor: subjectColor(s.subject) }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* 错题高频知识点 */}
        <div className={`${cardCls} p-5`}>
          <h2 className="text-base font-semibold text-slate-900">错题高频知识点</h2>
          <p className="mt-0.5 text-xs text-slate-400">错题本中最常出现的知识点，可作为沟通与辅导的切入点</p>
          {stats.topKnowledge.length === 0 ? (
            <p className="mt-4 rounded-xl bg-slate-50 px-4 py-8 text-center text-sm text-slate-400">还没有错题记录</p>
          ) : (
            <div className="mt-4 flex flex-wrap gap-2">
              {stats.topKnowledge.map((k, i) => (
                <span
                  key={k.name}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm ${
                    i === 0 ? "bg-rose-50 font-medium text-rose-700" : i < 3 ? "bg-amber-50 text-amber-700" : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {k.name}
                  <span className="rounded-full bg-white/70 px-1.5 text-[11px] font-semibold">{k.count}</span>
                </span>
              ))}
            </div>
          )}
          <div className="mt-4 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-slate-50 px-2 py-3">
              <div className="text-lg font-bold text-slate-900">{stats.mistakesTotal}</div>
              <div className="text-[11px] text-slate-400">错题总数</div>
            </div>
            <div className="rounded-xl bg-amber-50/70 px-2 py-3">
              <div className="text-lg font-bold text-amber-600">{stats.mistakesDue}</div>
              <div className="text-[11px] text-amber-600/80">待复习</div>
            </div>
            <div className="rounded-xl bg-emerald-50/70 px-2 py-3">
              <div className="text-lg font-bold text-emerald-600">{stats.mistakesMastered}</div>
              <div className="text-[11px] text-emerald-600/80">已掌握</div>
            </div>
          </div>
        </div>
      </div>

      {/* 测验记录 */}
      <div className={`${cardCls} mt-6 p-5`}>
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">测验记录</h2>
          <span className="text-xs text-slate-400">共 {quizHistory.length} 次已完成测验</span>
        </div>
        {quizHistory.length === 0 ? (
          <p className="mt-4 rounded-xl bg-slate-50 px-4 py-8 text-center text-sm text-slate-400">学生还没有完成过测验</p>
        ) : (
          <ul className="mt-3 divide-y divide-slate-100">
            {quizHistory.map((q) => (
              <li key={q.id} className="flex items-center gap-3 py-3">
                <SubjectBadge subject={q.subject} />
                <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-800">{q.title}</span>
                <span className="shrink-0 text-xs text-slate-400">{q.submittedAt ? formatMD(q.submittedAt.slice(0, 10)) : ""}</span>
                <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${scorePill(q.score)}`}>{q.score} 分</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* 学生周报 */}
      <div className={`${cardCls} mt-6 p-5 sm:p-6`}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
              <ChartColumn size={18} />
            </span>
            <div>
              <h2 className="text-base font-semibold text-slate-900">学生周报</h2>
              <p className="mt-0.5 text-xs text-slate-400">学生端由 AI 生成的学情周报，仅供参考</p>
            </div>
          </div>
          {reports.length > 1 && (
            <div className="flex flex-wrap gap-1.5">
              {reports.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setReportId(r.id)}
                  className={`cursor-pointer rounded-full border px-3 py-1.5 text-xs transition ${
                    selectedReport?.id === r.id ? "border-indigo-500 bg-indigo-50 font-medium text-indigo-700" : "border-slate-200 bg-white text-slate-500 hover:border-indigo-300"
                  }`}
                >
                  {formatMD(r.weekStart)} 周
                </button>
              ))}
            </div>
          )}
        </div>
        {selectedReport ? (
          <>
            <div className="mt-4 rounded-2xl border border-slate-200/80 bg-slate-50/40 px-5 py-4 sm:px-6">
              <Markdown>{selectedReport.content}</Markdown>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
              <span>
                统计周起始 {formatMD(selectedReport.weekStart)} · 生成于 {selectedReport.createdAt.slice(0, 10)}
              </span>
              <AIGeneratedNote />
            </div>
          </>
        ) : (
          <p className="mt-4 rounded-xl bg-slate-50 px-4 py-8 text-center text-sm text-slate-400">学生还没有生成过学情周报。</p>
        )}
      </div>

      {/* AI 辅导建议 */}
      <div className={`${cardCls} mt-6 p-5 sm:p-6`}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 to-indigo-500 text-white shadow-md shadow-violet-200">
              <Sparkles size={18} />
            </span>
            <div>
              <h2 className="text-base font-semibold text-slate-900">AI 辅导建议</h2>
              <p className="mt-0.5 text-xs text-slate-400">结合学情数据与最新周报，为家长 / 老师生成沟通与辅导建议</p>
              <div className="mt-1">
                <AIGeneratedNote />
              </div>
            </div>
          </div>
          <button type="button" onClick={generateAdvice} disabled={generatingAdvice || !aiReady} className={btnPrimary}>
            {generatingAdvice ? <Spinner /> : <Sparkles size={16} />}
            {generatingAdvice ? "生成中…" : adviceNotes.length > 0 ? "重新生成建议" : "生成辅导建议"}
          </button>
        </div>

        {config && !config.configured && (
          <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            <CircleAlert size={16} className="shrink-0" />
            <span>平台 AI 服务暂未就绪，暂时无法生成辅导建议，请稍后再试或联系平台管理员。</span>
          </div>
        )}

        {adviceNotes.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-dashed border-slate-200 px-5 py-8 text-center">
            <p className="text-sm text-slate-600">还没有生成过辅导建议</p>
            <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-slate-400">
              点击右上角「生成辅导建议」，AI 会从「值得肯定的地方」「需要重点关注」「给家长 / 老师的行动建议」三个方面给出具体、可执行的建议。
            </p>
          </div>
        ) : (
          <div className="mt-5 space-y-5">
            {adviceNotes.map((n, i) => (
              <div key={n.id}>
                <div className="mb-2 flex items-center gap-2">
                  {i === 0 ? (
                    <span className="rounded-full bg-violet-600 px-2 py-0.5 text-[11px] font-medium text-white">最新建议</span>
                  ) : (
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-500">历史建议</span>
                  )}
                  <span className="text-xs text-slate-400">{n.createdAt.slice(0, 10)}</span>
                </div>
                <div className={`rounded-2xl border px-5 py-4 sm:px-6 ${i === 0 ? "border-violet-200 bg-violet-50/40" : "border-slate-200/80 bg-slate-50/40"}`}>
                  <Markdown>{n.content}</Markdown>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="mt-8 flex flex-wrap items-center gap-2 text-xs text-slate-400">
        <NotebookPen size={13} />
        以上数据由学生在知径中的学习行为自动统计，仅供家长 / 老师参考，请结合实际情况与学生沟通。
        <Link href="/mentor" className={`${btnSecondary} ml-auto`}>
          <ArrowLeft size={15} />
          返回学生列表
        </Link>
      </div>
    </div>
  );
}
