"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ChevronRight, CircleAlert, ClipboardCheck, Clock, Plus, Sparkles, Trash2 } from "lucide-react";
import { api } from "@/lib/client";
import type { StatsOverview } from "@/lib/types";
import { QUIZ_DIFFICULTIES, SUBJECTS } from "@/lib/subjects";
import { formatMD } from "@/lib/dates";
import { btnPrimary, btnSecondary, cardCls, inputCls, labelCls } from "@/lib/styles";
import { EmptyState, ErrorBanner, LoadingBlock, Modal, PageHeader, Spinner } from "@/components/ui";
import { SubjectBadge } from "@/components/Brand";
import GeneratingOverlay from "@/components/GeneratingOverlay";

interface QuizSummary {
  id: number;
  subject: string;
  title: string;
  scope: string;
  difficulty: string;
  status: "open" | "submitted";
  score: number | null;
  createdAt: string;
  submittedAt: string | null;
  questionCount: number;
}

const GEN_STEPS = [
  "正在分析你的薄弱知识点…",
  "正在结合学情精心命制题目…",
  "正在核对答案与解析…",
  "马上就好，正在生成试卷…",
];

function scorePill(score: number): string {
  if (score >= 80) return "bg-emerald-50 text-emerald-600";
  if (score >= 60) return "bg-amber-50 text-amber-600";
  return "bg-rose-50 text-rose-600";
}

export default function QuizzesPage() {
  const router = useRouter();
  const [quizzes, setQuizzes] = useState<QuizSummary[] | null>(null);
  const [stats, setStats] = useState<StatsOverview | null>(null);
  const [config, setConfig] = useState<{ configured: boolean } | null>(null);
  const [error, setError] = useState("");
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const [genOpen, setGenOpen] = useState(false);
  const [subject, setSubject] = useState("数学");
  const [scope, setScope] = useState("");
  const [count, setCount] = useState(5);
  const [difficulty, setDifficulty] = useState("混合");
  const [genError, setGenError] = useState("");
  const [generating, setGenerating] = useState(false);

  const load = useCallback(async () => {
    const res = await api<{ quizzes: QuizSummary[] }>("/api/quizzes");
    setQuizzes(res.quizzes);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [q, s, c] = await Promise.all([
          api<{ quizzes: QuizSummary[] }>("/api/quizzes"),
          api<{ stats: StatsOverview }>("/api/stats"),
          api<{ configured: boolean }>("/api/ai/status"),
        ]);
        if (cancelled) return;
        setQuizzes(q.quizzes);
        setStats(s.stats);
        setConfig(c);
      } catch (e) {
        if (!cancelled) setError((e as Error).message);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  function openGen() {
    const weak = stats?.profile?.weakSubjects?.[0];
    setSubject(weak || "数学");
    setScope("");
    setCount(5);
    setDifficulty("混合");
    setGenError("");
    setGenOpen(true);
  }

  async function generate(e: React.FormEvent) {
    e.preventDefault();
    setGenerating(true);
    setGenError("");
    try {
      const res = await api<{ ok: boolean; id: number }>("/api/quizzes/generate", {
        json: { subject, scope: scope.trim(), count, difficulty },
      });
      router.push(`/quizzes/${res.id}`);
    } catch (err) {
      setGenError((err as Error).message);
      setGenerating(false);
    }
  }

  async function removeQuiz(q: QuizSummary) {
    if (!window.confirm(`确定删除测验「${q.title}」吗？删除后无法恢复。`)) return;
    setDeletingId(q.id);
    setError("");
    try {
      await api(`/api/quizzes/${q.id}`, { method: "DELETE" });
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setDeletingId(null);
    }
  }

  if (!quizzes) {
    if (error) {
      return (
        <div className="mx-auto max-w-lg py-16">
          <ErrorBanner message={error} />
        </div>
      );
    }
    return <LoadingBlock label="正在加载测验记录…" />;
  }

  const kpSuggestions = (stats?.topKnowledge ?? []).slice(0, 5).map((k) => k.name);
  const weakSubjects = stats?.profile?.weakSubjects ?? [];

  return (
    <div>
      {generating && <GeneratingOverlay title="AI 正在为你出题" steps={GEN_STEPS} />}

      <PageHeader
        title="测验测评"
        desc="AI 根据你的薄弱知识点与错题出题，提交后自动批改并生成测评报告"
        action={
          <button type="button" onClick={openGen} className={btnPrimary}>
            <Sparkles size={16} />
            开始测验
          </button>
        }
      />

      {config && !config.configured && (
        <div className="mb-5 flex flex-wrap items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <CircleAlert size={17} className="shrink-0" />
          <span>平台 AI 服务暂未就绪，暂时无法生成测验与批改，请稍后再试或联系平台管理员。</span>
        </div>
      )}
      {error && (
        <div className="mb-5">
          <ErrorBanner message={error} />
        </div>
      )}

      {quizzes.length === 0 ? (
        <EmptyState
          icon={<ClipboardCheck size={24} />}
          title="还没有测验记录"
          desc="选择科目和范围，AI 会按你的薄弱点出一套小测验（3-8 题）。提交后自动批改、讲解错题，还能一键把错题加入错题本。"
          action={
            <button type="button" onClick={openGen} className={btnPrimary}>
              <Sparkles size={16} />
              开始第一次测验
            </button>
          }
        />
      ) : (
        <div className="space-y-3">
          <h2 className="text-sm font-semibold text-slate-700">测验记录（{quizzes.length}）</h2>
          {quizzes.map((q) => (
            <div key={q.id} className={`${cardCls} group flex items-center gap-3 p-4 transition hover:border-indigo-200 hover:shadow-md hover:shadow-indigo-50`}>
              <Link href={`/quizzes/${q.id}`} className="flex min-w-0 flex-1 items-center gap-3.5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
                  <ClipboardCheck size={18} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <SubjectBadge subject={q.subject} />
                    <span className="truncate text-sm font-semibold text-slate-900">{q.title}</span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                    <span>{q.questionCount} 道题</span>
                    {q.difficulty && <span>难度：{q.difficulty}</span>}
                    {q.scope && <span className="truncate">范围：{q.scope}</span>}
                    <span className="inline-flex items-center gap-1 text-slate-400">
                      <Clock size={11} />
                      {formatMD((q.submittedAt ?? q.createdAt).slice(0, 10))}
                    </span>
                  </div>
                </div>
              </Link>
              <div className="flex shrink-0 items-center gap-2">
                {q.status === "submitted" && q.score !== null ? (
                  <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${scorePill(q.score)}`}>{q.score} 分</span>
                ) : (
                  <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-600">未完成</span>
                )}
                <ChevronRight size={16} className="text-slate-300 transition group-hover:text-indigo-500" />
                <button
                  type="button"
                  onClick={() => removeQuiz(q)}
                  disabled={deletingId === q.id}
                  aria-label="删除测验"
                  className="rounded-lg p-1.5 text-slate-300 transition hover:bg-rose-50 hover:text-rose-500"
                >
                  {deletingId === q.id ? <Spinner className="h-3.5 w-3.5" /> : <Trash2 size={15} />}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 生成测验弹窗 */}
      <Modal open={genOpen} onClose={() => !generating && setGenOpen(false)} title="开始一次测验">
        <form onSubmit={generate} className="space-y-5">
          <div>
            <label className={labelCls}>科目</label>
            <div className="flex flex-wrap gap-2">
              {SUBJECTS.map((s) => (
                <button
                  type="button"
                  key={s}
                  onClick={() => setSubject(s)}
                  className={`cursor-pointer rounded-full border px-3 py-1.5 text-sm transition ${
                    subject === s ? "border-indigo-500 bg-indigo-50 font-medium text-indigo-700" : "border-slate-200 bg-white text-slate-600 hover:border-indigo-300"
                  }`}
                >
                  {s}
                  {weakSubjects.includes(s) && <span className="ml-1 text-[10px] text-rose-500">薄弱</span>}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className={labelCls} htmlFor="qz-scope">
              考查范围 / 知识点 <span className="font-normal text-slate-400">（选填，留空则由 AI 根据学情综合出题）</span>
            </label>
            <input
              id="qz-scope"
              className={inputCls}
              value={scope}
              onChange={(e) => setScope(e.target.value)}
              placeholder="例如：函数单调性与导数、数列求通项"
              maxLength={120}
            />
            {(kpSuggestions.length > 0 || weakSubjects.length > 0) && (
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-slate-400">推荐：</span>
                {weakSubjects.map((s) => (
                  <button
                    key={"w-" + s}
                    type="button"
                    onClick={() => setSubject(s)}
                    className="cursor-pointer rounded-full bg-rose-50 px-2.5 py-1 text-xs text-rose-600 transition hover:bg-rose-100"
                  >
                    {s}（薄弱科目）
                  </button>
                ))}
                {kpSuggestions.map((kp) => (
                  <button
                    key={kp}
                    type="button"
                    onClick={() => setScope((v) => (v.trim() ? `${v.trim()}、${kp}` : kp))}
                    className="cursor-pointer rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-600 transition hover:bg-indigo-50 hover:text-indigo-600"
                  >
                    + {kp}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div>
              <label className={labelCls}>题量</label>
              <div className="grid grid-cols-3 gap-2">
                {[3, 5, 8].map((n) => (
                  <button
                    type="button"
                    key={n}
                    onClick={() => setCount(n)}
                    className={`cursor-pointer rounded-xl border px-3 py-2 text-sm transition ${
                      count === n ? "border-indigo-500 bg-indigo-50 font-medium text-indigo-700" : "border-slate-200 bg-white text-slate-600 hover:border-indigo-300"
                    }`}
                  >
                    {n} 题
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className={labelCls}>难度</label>
              <div className="grid grid-cols-4 gap-1.5">
                {QUIZ_DIFFICULTIES.map((d) => (
                  <button
                    type="button"
                    key={d}
                    onClick={() => setDifficulty(d)}
                    className={`cursor-pointer rounded-xl border px-2 py-2 text-xs transition ${
                      difficulty === d ? "border-indigo-500 bg-indigo-50 font-medium text-indigo-700" : "border-slate-200 bg-white text-slate-600 hover:border-indigo-300"
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs leading-relaxed text-slate-500">
            适合 10-20 分钟的小测：包含单选、填空与简答题。提交后客观题自动判分，主观题由 AI 批改并给出讲解。
          </div>

          {genError && <ErrorBanner message={genError} />}

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setGenOpen(false)} disabled={generating} className={btnSecondary}>
              取消
            </button>
            <button type="submit" disabled={generating} className={btnPrimary}>
              {generating ? <Spinner /> : <Plus size={15} />}
              {generating ? "出题中…" : "生成试卷"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
