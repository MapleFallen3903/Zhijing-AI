"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ChartColumn, CircleAlert, Clock, Flame, Sparkles, Target, TrendingUp } from "lucide-react";
import { api } from "@/lib/client";
import type { Report, StatsOverview } from "@/lib/types";
import { subjectColor } from "@/lib/subjects";
import { addDays, formatMD, fmtMinutes, todayStr, weekStartOf } from "@/lib/dates";
import { btnPrimary, btnSecondary, cardCls } from "@/lib/styles";
import { AIGeneratedNote, ErrorBanner, LoadingBlock, PageHeader, Spinner } from "@/components/ui";
import { MinutesBarChart, ScoreLineChart, SubjectDonut } from "@/components/Charts";
import GeneratingOverlay from "@/components/GeneratingOverlay";
import Markdown from "@/components/Markdown";

const REPORT_STEPS = [
  "正在汇总本周学习数据…",
  "正在分析各科投入与完成情况…",
  "正在总结亮点与问题…",
  "正在撰写下周行动建议…",
];

export default function ReportsPage() {
  const [stats, setStats] = useState<StatsOverview | null>(null);
  const [reports, setReports] = useState<Report[]>([]);
  const [config, setConfig] = useState<{ configured: boolean } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const today = todayStr();
  const currentWeek = weekStartOf(today);
  const [selectedWeek, setSelectedWeek] = useState(currentWeek);
  const [generating, setGenerating] = useState(false);

  const weekOptions = useMemo(
    () => [
      { weekStart: currentWeek, label: "本周" },
      { weekStart: addDays(currentWeek, -7), label: "上周" },
      { weekStart: addDays(currentWeek, -14), label: "2 周前" },
      { weekStart: addDays(currentWeek, -21), label: "3 周前" },
    ],
    [currentWeek]
  );

  const loadReports = useCallback(async () => {
    const r = await api<{ reports: Report[] }>("/api/reports");
    setReports(r.reports);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [s, r, c] = await Promise.all([
          api<{ stats: StatsOverview }>("/api/stats"),
          api<{ reports: Report[] }>("/api/reports"),
          api<{ configured: boolean }>("/api/ai/status"),
        ]);
        if (cancelled) return;
        setStats(s.stats);
        setReports(r.reports);
        setConfig(c);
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

  async function generateReport() {
    setGenerating(true);
    setError("");
    try {
      const res = await api<{ ok: boolean; report: Report }>("/api/reports/generate", { json: { weekStart: selectedWeek } });
      const rep = res.report;
      setReports((prev) => {
        const rest = prev.filter((r) => r.weekStart !== rep.weekStart);
        return [rep, ...rest];
      });
      await loadReports();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setGenerating(false);
    }
  }

  if (loading) return <LoadingBlock label="正在加载学情报告…" />;

  if (!stats) {
    return (
      <div className="mx-auto max-w-lg py-16">
        <ErrorBanner message={error || "加载失败"} />
      </div>
    );
  }

  const selectedReport = reports.find((r) => r.weekStart === selectedWeek) ?? null;
  const rangeStart = selectedWeek;
  const rangeEnd = addDays(selectedWeek, 6);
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
      sub: stats.quizCount > 0 ? `共完成 ${stats.quizCount} 次测验` : "还没有完成过测验",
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
      sub: stats.streak > 0 ? "继续保持节奏" : "完成任务或打卡即可开始",
      tone: "bg-amber-50 text-amber-600",
    },
  ];

  return (
    <div>
      {generating && <GeneratingOverlay title="AI 正在生成学情周报" steps={REPORT_STEPS} />}

      <PageHeader title="学情报告" desc="用数据看懂自己的学习状态：时长、完成率、学科投入与测验趋势，AI 每周生成复盘与行动建议" />

      {error && (
        <div className="mb-5">
          <ErrorBanner message={error} />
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

      {/* 图表区 */}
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
            <p className="mt-4 rounded-xl bg-slate-50 px-4 py-10 text-center text-sm text-slate-400">最近 7 天还没有完成的任务记录，完成任务后这里会展示每日学习时长。</p>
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
                    <span className="font-medium text-slate-600">{donutTotal > 0 ? Math.round((d.minutes / donutTotal) * 100) : 0}%</span>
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
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">错题高频知识点</h2>
              <p className="mt-0.5 text-xs text-slate-400">错题本中最常出现的知识点，优先攻克它们</p>
            </div>
            <Link href="/mistakes" className="text-xs font-medium text-indigo-600 hover:text-indigo-700">
              错题本 →
            </Link>
          </div>
          {stats.topKnowledge.length === 0 ? (
            <p className="mt-4 rounded-xl bg-slate-50 px-4 py-8 text-center text-sm text-slate-400">还没有错题记录，继续保持！</p>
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

      {/* 测验成绩趋势 */}
      {stats.recentScores.length >= 2 && (
        <div className={`${cardCls} mt-6 p-5`}>
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">测验成绩趋势</h2>
              <p className="mt-0.5 text-xs text-slate-400">最近 {stats.recentScores.length} 次测验得分（满分 100）</p>
            </div>
            <Link href="/quizzes" className="text-xs font-medium text-indigo-600 hover:text-indigo-700">
              测验记录 →
            </Link>
          </div>
          <div className="mt-4">
            <ScoreLineChart data={stats.recentScores} />
          </div>
        </div>
      )}

      {/* AI 周报 */}
      <section className="mt-8">
        <div className={`${cardCls} p-5 sm:p-6`}>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-md shadow-indigo-200">
                <ChartColumn size={18} />
              </span>
              <div>
                <h2 className="text-base font-semibold text-slate-900">AI 学情周报</h2>
                <p className="mt-0.5 text-xs text-slate-400">汇总一周学习数据，给出亮点、问题与下周行动建议；周报内容由 AI 生成，仅供参考</p>
              </div>
            </div>
            <div className="inline-flex w-fit rounded-2xl border border-slate-200 bg-slate-50 p-1">
              {weekOptions.map((w) => (
                <button
                  key={w.weekStart}
                  type="button"
                  onClick={() => setSelectedWeek(w.weekStart)}
                  className={`cursor-pointer rounded-xl px-3 py-1.5 text-xs font-medium transition ${
                    selectedWeek === w.weekStart ? "bg-white text-indigo-700 shadow-sm" : "text-slate-500 hover:text-slate-700"
                  }`}
                >
                  {w.label}
                  {reports.some((r) => r.weekStart === w.weekStart) && <span className="ml-1 inline-block h-1.5 w-1.5 rounded-full bg-emerald-500 align-middle" />}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400">
            <span>
              统计周期：{formatMD(rangeStart)} – {formatMD(rangeEnd)}
            </span>
            {selectedWeek === currentWeek && <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-600">本周尚未结束，生成的是阶段性周报</span>}
          </div>

          {config && !config.configured && (
            <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
              <CircleAlert size={16} className="shrink-0" />
              <span>平台 AI 服务暂未就绪，暂时无法生成周报，请稍后再试或联系平台管理员。</span>
            </div>
          )}

          {selectedReport ? (
            <div className="mt-5">
              <div className="rounded-2xl border border-slate-200/80 bg-slate-50/40 px-5 py-4 sm:px-6">
                <Markdown>{selectedReport.content}</Markdown>
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="text-xs text-slate-400">生成于 {selectedReport.createdAt.slice(0, 10)}</span>
                  <AIGeneratedNote />
                </div>
                <button type="button" onClick={generateReport} disabled={generating || !aiReady} className={btnSecondary}>
                  {generating ? <Spinner className="h-4 w-4" /> : <Sparkles size={15} />}
                  {generating ? "生成中…" : "重新生成本周周报"}
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-5 rounded-2xl border border-dashed border-slate-200 px-5 py-10 text-center">
              <p className="text-sm font-medium text-slate-700">
                {selectedWeek === currentWeek ? "本周周报还没有生成" : "这一周还没有生成周报"}
              </p>
              <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-slate-400">
                AI 会根据这一周的任务完成情况、学习时长、学科投入、错题与测验数据，生成一份约 500 字的复盘报告，包含本周概览、亮点与进步、需要关注的问题和下周行动建议。
              </p>
              <button type="button" onClick={generateReport} disabled={generating || !aiReady} className={`${btnPrimary} mt-5`}>
                {generating ? <Spinner /> : <Sparkles size={16} />}
                {generating ? "生成中…" : selectedWeek === currentWeek ? "生成本周周报" : "生成这一周的周报"}
              </button>
              {!aiReady && config && <p className="mt-2 text-xs text-amber-600">AI 服务就绪后即可生成</p>}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
