import { useCallback, useEffect, useState } from "react";
import { BarChart3, FileText, Sparkles } from "lucide-react";
import { toast } from "@/components/liquid-glass/glass-toast";
import { GlassActionButton, GlassBadge, GlassCard, GlassCounter } from "@/components/liquid-glass";
import { api } from "@/lib/api";
import type { Report, StatsOverview } from "@/lib/types";
import { EmptyState, LoadingBlock, PageHeader, PANEL, PlainPill, SectionHead, SUBTLE } from "@/components/ui";
import { SubjectMinutesBars, WeekBarChart, ScoreLineChart } from "@/components/Charts";
import { Markdown } from "@/components/Markdown";
import { AmbientBackdrop } from "@/components/AmbientBackdrop";

export function ReportsScreen({ onBack }: { onBack?: () => void }) {
  const [stats, setStats] = useState<StatsOverview | null>(null);
  const [reports, setReports] = useState<Report[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [s, r] = await Promise.all([
        api<{ stats: StatsOverview }>("/api/stats"),
        api<{ reports: Report[] }>("/api/reports"),
      ]);
      setStats(s.stats);
      setReports(r.reports);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const masteryPct = stats?.mistakesTotal ? Math.round(((stats.mistakesMastered ?? 0) / stats.mistakesTotal) * 100) : 0;

  return (
    <div className="min-h-dvh">
      <PageHeader title="学情报告" onBack={onBack} />
      <div className="mx-auto max-w-3xl space-y-4 px-4 pt-4 pb-tabbar-safe">
        {loading ? (
          <LoadingBlock label="正在汇总学习数据…" />
        ) : (
          <>
            {error && (
              <div className="rounded-2xl bg-rose-500/10 p-3.5 text-xs text-rose-600">
                {error}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div className={`${PANEL} p-4`}>
                <div className={`text-xs ${SUBTLE}`}>本周累计学习</div>
                <div className="font-art mt-1.5 flex items-baseline text-3xl text-[#3291FF]">
                  <GlassCounter value={Math.round(((stats?.weekMinutes ?? 0) / 60) * 10) / 10} />
                  <span className="ml-1 text-xs">小时</span>
                </div>
              </div>
              <div className={`${PANEL} p-4`}>
                <div className={`text-xs ${SUBTLE}`}>任务完成率</div>
                <div className="font-art mt-1.5 flex items-baseline text-3xl">
                  <GlassCounter value={stats?.weekCompletion ?? 0} />%
                </div>
              </div>
              <div className={`${PANEL} p-4`}>
                <div className={`text-xs ${SUBTLE}`}>连续学习天数</div>
                <div className="font-art mt-1.5 flex items-baseline text-3xl">
                  <GlassCounter value={stats?.streak ?? 0} />
                  <span className="ml-1 text-xs">天</span>
                </div>
              </div>
              <div className={`${PANEL} p-4`}>
                <div className={`text-xs ${SUBTLE}`}>错题掌握进度</div>
                <div className="font-art mt-1.5 flex items-baseline text-3xl text-emerald-600 dark:text-emerald-400">
                  <GlassCounter value={masteryPct} />%
                </div>
              </div>
            </div>

            <div className={`${PANEL} p-4`}>
              <SectionHead title="近 7 天学习时长" />
              <WeekBarChart data={stats?.last7 ?? []} />
            </div>

            <div className={`${PANEL} p-4`}>
              <SectionHead title="科目时间分布（近 7 天）" />
              <SubjectMinutesBars items={stats?.subjectMinutes7 ?? []} />
            </div>

            <div className={`${PANEL} p-4`}>
              <SectionHead
                title="近期测验成绩"
                right={
                  <PlainPill tone="blue">
                    {stats?.quizCount ?? 0} 次{stats?.quizAvg != null ? ` · 均分 ${Math.round(stats.quizAvg)}` : ""}
                  </PlainPill>
                }
              />
              <ScoreLineChart points={stats?.recentScores ?? []} />
            </div>

            {stats?.topKnowledge && stats.topKnowledge.length > 0 && (
              <div className={`${PANEL} p-4`}>
                <SectionHead title="高频错题知识点" />
                <div className="flex flex-wrap gap-2">
                  {stats.topKnowledge.slice(0, 8).map((item) => (
                    <span key={item.name} className="rounded-full bg-black/[0.05] px-3 py-1.5 text-xs dark:bg-white/10">
                      {item.name} · {item.count}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <AmbientBackdrop variant="aurora" className="rounded-[32px] p-3">
              <GlassCard live className="relative z-10 flex flex-col items-center gap-4 rounded-[24px] p-5">
                <div className="flex w-full items-center justify-between">
                  <span className="font-art text-lg">AI 学情周报</span>
                  <GlassBadge>AI</GlassBadge>
                </div>
                <GlassActionButton
                  size="lg"
                  material="tinted"
                  className="bg-[#3291FF] text-white"
                  icon={<Sparkles />}
                  pendingLabel="AI 正在撰写周报…"
                  successLabel="本周周报已生成"
                  errorLabel="生成失败，点击重试"
                  resetAfter={2500}
                  onAction={async () => {
                    const res = await api<{ ok: boolean; report: Report }>("/api/reports/generate", { method: "POST", body: {} });
                    setReports((prev) => [res.report, ...prev.filter((r) => r.id !== res.report.id)]);
                    const r = await api<{ reports: Report[] }>("/api/reports");
                    setReports(r.reports);
                    toast.success("学情周报已生成");
                  }}
                  onActionError={(e) => toast((e as Error)?.message || "周报生成失败")}
                >
                  生成本周学情周报
                </GlassActionButton>
              </GlassCard>
            </AmbientBackdrop>

            <div>
              <SectionHead title="历史周报" right={<PlainPill>{reports.length} 份</PlainPill>} />
              {reports.length === 0 ? (
                <EmptyState icon={<BarChart3 className="size-5" />} title="还没有生成过周报" description="点击上方按钮生成第一份 AI 学情周报" />
              ) : (
                <div className="space-y-3">
                  {reports.map((r) => (
                    <div key={r.id} className={`${PANEL} p-4`}>
                      <div className="font-art mb-3 flex items-center gap-2 border-b border-black/[0.06] pb-3 text-base dark:border-white/[0.08]">
                        <FileText className="size-4 text-[#3291FF]" />
                        周报 · {r.weekStart} 起
                      </div>
                      <Markdown text={r.content} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
