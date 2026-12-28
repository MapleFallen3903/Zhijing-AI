"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  CircleAlert,
  NotebookPen,
  RefreshCw,
  Sparkles,
  XCircle,
} from "lucide-react";
import { api } from "@/lib/client";
import type { Quiz, QuizQuestion } from "@/lib/types";
import { formatStudentChoice, formatReferenceAnswer } from "@/lib/quiz";
import { btnPrimary, btnSecondary, cardCls, inputCls } from "@/lib/styles";
import { AIGeneratedNote, ErrorBanner, LoadingBlock, Spinner } from "@/components/ui";
import { SubjectBadge } from "@/components/Brand";
import Markdown from "@/components/Markdown";
import GeneratingOverlay from "@/components/GeneratingOverlay";

const LETTERS = ["A", "B", "C", "D"];
const TYPE_LABEL: Record<string, string> = { single_choice: "单选题", fill_blank: "填空题", short_answer: "简答题" };
const GRADE_STEPS = ["正在核对客观题答案…", "正在逐题批改主观题…", "正在分析薄弱知识点…", "正在生成测评报告…"];

function gradeLabel(score: number): { text: string; cls: string; ring: string } {
  if (score >= 85) return { text: "优秀", cls: "bg-emerald-50 text-emerald-600", ring: "#10b981" };
  if (score >= 70) return { text: "良好", cls: "bg-sky-50 text-sky-600", ring: "#0ea5e9" };
  if (score >= 60) return { text: "及格", cls: "bg-amber-50 text-amber-600", ring: "#f59e0b" };
  return { text: "需要加强", cls: "bg-rose-50 text-rose-600", ring: "#f43f5e" };
}

function MetaChips({ q }: { q: QuizQuestion }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">{TYPE_LABEL[q.type] ?? "题目"}</span>
      {q.knowledgePoint && (
        <span className="rounded-md bg-indigo-50 px-1.5 py-0.5 text-[11px] font-medium text-indigo-600">{q.knowledgePoint}</span>
      )}
      {q.difficulty && <span className="rounded-md bg-slate-50 px-1.5 py-0.5 text-[11px] text-slate-400">{q.difficulty}</span>}
    </div>
  );
}

export default function QuizDetailPage() {
  const params = useParams<{ id: string }>();
  const rawId = params.id;
  const id = Array.isArray(rawId) ? rawId[0] : rawId;

  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const [importing, setImporting] = useState(false);
  const [importMsg, setImportMsg] = useState("");
  const [imported, setImported] = useState(false);

  const load = useCallback(async () => {
    const res = await api<{ quiz: Quiz }>(`/api/quizzes/${id}`);
    setQuiz(res.quiz);
    if (res.quiz.answers) setAnswers(res.quiz.answers);
    return res.quiz;
  }, [id]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await api<{ quiz: Quiz }>(`/api/quizzes/${id}`);
        if (cancelled) return;
        setQuiz(res.quiz);
        if (res.quiz.answers) setAnswers(res.quiz.answers);
      } catch (e) {
        if (!cancelled) setLoadError((e as Error).message);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id]);

  function setAnswer(idx: number, value: string) {
    setAnswers((prev) => ({ ...prev, [String(idx)]: value }));
  }

  async function submit() {
    if (!quiz || submitting) return;
    const unanswered = quiz.questions.filter((_, i) => !(answers[String(i)] ?? "").trim()).length;
    if (unanswered > 0) {
      const ok = window.confirm(`还有 ${unanswered} 道题未作答，确定提交吗？未作答的题目将按错误计分。`);
      if (!ok) return;
    }
    setSubmitting(true);
    setError("");
    try {
      const payload: Record<string, string> = {};
      quiz.questions.forEach((_, i) => {
        payload[String(i)] = answers[String(i)] ?? "";
      });
      await api<{ ok: boolean; result: unknown }>(`/api/quizzes/${id}/submit`, { json: { answers: payload } });
      await load();
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  async function addWrongToMistakes() {
    if (!quiz || !quiz.result) return;
    const indexes = quiz.questions
      .map((_, i) => i)
      .filter((i) => quiz.result!.grades[String(i)]?.correct !== true);
    if (indexes.length === 0) return;
    setImporting(true);
    setError("");
    try {
      const res = await api<{ ok: boolean; added: number; skipped: number }>(`/api/quizzes/${id}/to-mistakes`, { json: { indexes } });
      setImported(true);
      setImportMsg(
        res.added > 0
          ? `已加入错题本 ${res.added} 道${res.skipped > 0 ? `，另有 ${res.skipped} 道已存在被跳过` : ""}。去错题本按遗忘曲线复习吧。`
          : `这些错题已经在错题本里了（跳过 ${res.skipped} 道），无需重复添加。`
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setImporting(false);
    }
  }

  if (loadError) {
    return (
      <div className="mx-auto max-w-lg py-16">
        <ErrorBanner message={loadError} />
        <div className="mt-4 text-center">
          <Link href="/quizzes" className="text-sm font-medium text-indigo-600 hover:text-indigo-700">
            ← 返回测验列表
          </Link>
        </div>
      </div>
    );
  }

  if (!quiz) return <LoadingBlock label="正在加载试卷…" />;

  const answeredCount = quiz.questions.filter((_, i) => (answers[String(i)] ?? "").trim() !== "").length;
  const progress = quiz.questions.length > 0 ? Math.round((answeredCount / quiz.questions.length) * 100) : 0;
  const result = quiz.result;
  const submitted = quiz.status === "submitted" && !!result;
  const wrongIndexes = submitted && result
    ? quiz.questions.map((_, i) => i).filter((i) => result.grades[String(i)]?.correct !== true)
    : [];

  return (
    <div>
      {submitting && <GeneratingOverlay title="AI 正在批改试卷" steps={GRADE_STEPS} />}

      {/* 顶部 */}
      <div className="mb-6">
        <Link href="/quizzes" className="inline-flex items-center gap-1.5 text-sm text-slate-500 transition hover:text-indigo-600">
          <ArrowLeft size={15} />
          返回测验列表
        </Link>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <SubjectBadge subject={quiz.subject} />
          <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">{quiz.title}</h1>
          {submitted ? (
            <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-600">已完成</span>
          ) : (
            <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-600">作答中</span>
          )}
        </div>
        <p className="mt-1.5 text-xs text-slate-400">
          共 {quiz.questions.length} 道题
          {quiz.scope ? ` · 范围：${quiz.scope}` : ""}
          {quiz.difficulty ? ` · 难度：${quiz.difficulty}` : ""}
        </p>
      </div>

      {error && (
        <div className="mb-5">
          <ErrorBanner message={error} />
        </div>
      )}

      {/* 答题模式 */}
      {!submitted && (
        <>
          <div className={`${cardCls} mb-5 flex flex-wrap items-center justify-between gap-3 px-4 py-3`}>
            <div className="flex items-center gap-3">
              <span className="text-sm font-medium text-slate-700">
                已作答 <span className="font-bold text-indigo-600">{answeredCount}</span> / {quiz.questions.length}
              </span>
              <span className="text-xs text-slate-400">认真作答，不会的题可以先写思路</span>
            </div>
            <div className="h-2 w-32 overflow-hidden rounded-full bg-slate-100 sm:w-48">
              <div className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-500 transition-all" style={{ width: `${progress}%` }} />
            </div>
          </div>

          <div className="space-y-5">
            {quiz.questions.map((q, i) => {
              const key = String(i);
              const val = answers[key] ?? "";
              return (
                <div key={i} className={`${cardCls} p-5`}>
                  <div className="flex flex-wrap items-start gap-2">
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-600 to-violet-600 text-xs font-bold text-white">
                      {i + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <MetaChips q={q} />
                        {val.trim() && (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-600">
                            <Check size={11} strokeWidth={3} />
                            已作答
                          </span>
                        )}
                      </div>
                      <div className="mt-2.5">
                        <Markdown>{q.stem}</Markdown>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 pl-0 sm:pl-9">
                    {q.type === "single_choice" && q.options && (
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {q.options.map((opt, j) => {
                          const letter = LETTERS[j];
                          const active = val.toUpperCase() === letter;
                          return (
                            <button
                              key={letter}
                              type="button"
                              onClick={() => setAnswer(i, letter)}
                              className={`flex cursor-pointer items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-left text-sm transition ${
                                active
                                  ? "border-indigo-500 bg-indigo-50/70 text-indigo-900 ring-2 ring-indigo-100"
                                  : "border-slate-200 bg-white text-slate-700 hover:border-indigo-300 hover:bg-indigo-50/30"
                              }`}
                            >
                              <span
                                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-bold ${
                                  active ? "border-indigo-600 bg-indigo-600 text-white" : "border-slate-300 bg-white text-slate-500"
                                }`}
                              >
                                {letter}
                              </span>
                              <span className="pt-0.5 leading-relaxed">{opt}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {q.type === "fill_blank" && (
                      <input
                        className={inputCls}
                        value={val}
                        onChange={(e) => setAnswer(i, e.target.value)}
                        placeholder="请填写你的答案"
                        maxLength={200}
                      />
                    )}

                    {q.type === "short_answer" && (
                      <textarea
                        rows={4}
                        className={inputCls}
                        value={val}
                        onChange={(e) => setAnswer(i, e.target.value)}
                        placeholder="写出你的解答过程与最终答案…"
                        maxLength={2000}
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* 提交栏 */}
          <div className="sticky bottom-4 z-10 mt-6">
            <div className={`${cardCls} flex flex-wrap items-center justify-between gap-3 border-indigo-100 bg-white/95 px-4 py-3 shadow-lg shadow-indigo-100/60 backdrop-blur`}>
              <span className="text-sm text-slate-600">
                已作答 <span className="font-bold text-indigo-600">{answeredCount}</span> / {quiz.questions.length} 题
                {answeredCount < quiz.questions.length && <span className="ml-2 text-xs text-slate-400">还有 {quiz.questions.length - answeredCount} 题未答</span>}
              </span>
              <button type="button" onClick={submit} disabled={submitting} className={btnPrimary}>
                {submitting ? <Spinner /> : <Check size={16} />}
                {submitting ? "AI 批改中…" : "提交试卷，AI 批改"}
              </button>
            </div>
          </div>
        </>
      )}

      {/* 结果模式 */}
      {submitted && result && (
        <>
          {/* 总评 */}
          <div className={`${cardCls} p-6`}>
            <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-start">
              <div
                className="flex h-32 w-32 shrink-0 items-center justify-center rounded-full"
                style={{
                  background: `conic-gradient(${gradeLabel(result.score).ring} ${Math.max(0, Math.min(100, result.score)) * 3.6}deg, #e2e8f0 0deg)`,
                }}
              >
                <div className="flex h-[7rem] w-[7rem] flex-col items-center justify-center rounded-full bg-white">
                  <span className="text-4xl font-bold tracking-tight text-slate-900">{result.score}</span>
                  <span className="text-xs text-slate-400">分</span>
                </div>
              </div>
              <div className="min-w-0 flex-1 text-center sm:text-left">
                <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                  <h2 className="text-lg font-bold text-slate-900">测评结果</h2>
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${gradeLabel(result.score).cls}`}>{gradeLabel(result.score).text}</span>
                  <span className="text-sm text-slate-500">
                    答对 <span className="font-bold text-slate-800">{result.correctCount}</span> / {result.total} 题
                  </span>
                  <AIGeneratedNote text="测评总评、学习建议与批改由 AI 生成，仅供参考" />
                </div>
                {result.overall && <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-slate-600">{result.overall}</p>}

                {result.weakPoints.length > 0 && (
                  <div className="mt-4 flex flex-wrap items-center justify-center gap-1.5 sm:justify-start">
                    <span className="text-xs font-medium text-slate-500">需要加强：</span>
                    {result.weakPoints.map((w) => (
                      <span key={w} className="rounded-full bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-600">
                        {w}
                      </span>
                    ))}
                  </div>
                )}

                {result.suggestions.length > 0 && (
                  <div className="mt-4 rounded-2xl bg-indigo-50/70 px-4 py-3.5 text-left">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-indigo-700">
                      <Sparkles size={14} />
                      下一步学习建议
                    </div>
                    <ol className="mt-2 list-decimal space-y-1.5 pl-4 text-sm leading-relaxed text-indigo-900/90">
                      {result.suggestions.map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ol>
                  </div>
                )}
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5">
              <div className="flex flex-wrap items-center gap-2">
                {wrongIndexes.length > 0 && (
                  <button type="button" onClick={addWrongToMistakes} disabled={importing || imported} className={btnPrimary}>
                    {importing ? <Spinner /> : <NotebookPen size={16} />}
                    {imported ? "已加入错题本" : `把 ${wrongIndexes.length} 道错题加入错题本`}
                  </button>
                )}
                <Link href="/quizzes" className={btnSecondary}>
                  <RefreshCw size={15} />
                  再测一次
                </Link>
              </div>
            </div>
            {importMsg && (
              <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-700">
                {importMsg}
                <Link href="/mistakes" className="ml-2 font-semibold underline underline-offset-2">
                  去错题本 →
                </Link>
              </div>
            )}
          </div>

          {/* 逐题解析 */}
          <div className="mb-3 mt-8 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900">逐题解析</h2>
            <AIGeneratedNote text="逐题解析由 AI 生成，仅供参考" />
          </div>
          <div className="space-y-5">
            {quiz.questions.map((q, i) => {
              const key = String(i);
              const g = result.grades[key];
              const myAns = quiz.answers?.[key] ?? "";
              const status: "correct" | "wrong" | "pending" = g?.correct === true ? "correct" : g?.correct === false ? "wrong" : "pending";
              const myLetter = myAns.trim().toUpperCase().slice(0, 1);
              return (
                <div key={i} className={`${cardCls} overflow-hidden`}>
                  <div
                    className={`flex flex-wrap items-center gap-2 border-b px-5 py-3 ${
                      status === "correct"
                        ? "border-emerald-100 bg-emerald-50/60"
                        : status === "wrong"
                          ? "border-rose-100 bg-rose-50/60"
                          : "border-amber-100 bg-amber-50/60"
                    }`}
                  >
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white text-xs font-bold text-slate-700 shadow-sm">
                      {i + 1}
                    </span>
                    <MetaChips q={q} />
                    <span
                      className={`ml-auto inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        status === "correct"
                          ? "bg-emerald-100 text-emerald-700"
                          : status === "wrong"
                            ? "bg-rose-100 text-rose-700"
                            : "bg-amber-100 text-amber-700"
                      }`}
                    >
                      {status === "correct" ? (
                        <>
                          <CheckCircle2 size={13} />
                          回答正确
                        </>
                      ) : status === "wrong" ? (
                        <>
                          <XCircle size={13} />
                          回答错误
                        </>
                      ) : (
                        <>
                          <CircleAlert size={13} />
                          待自评
                        </>
                      )}
                    </span>
                  </div>

                  <div className="px-5 py-4">
                    <Markdown>{q.stem}</Markdown>

                    {q.type === "single_choice" && q.options && (
                      <div className="mt-3 space-y-2">
                        {q.options.map((opt, j) => {
                          const letter = LETTERS[j];
                          const isAnswer = letter === q.answer.toUpperCase();
                          const isMine = letter === myLetter;
                          const wrongMine = isMine && !isAnswer;
                          return (
                            <div
                              key={letter}
                              className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm ${
                                isAnswer
                                  ? "border-emerald-400 bg-emerald-50/70 text-emerald-900"
                                  : wrongMine
                                    ? "border-rose-400 bg-rose-50/70 text-rose-900"
                                    : "border-slate-200 bg-white text-slate-600"
                              }`}
                            >
                              <span
                                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-bold ${
                                  isAnswer
                                    ? "border-emerald-500 bg-emerald-500 text-white"
                                    : wrongMine
                                      ? "border-rose-500 bg-rose-500 text-white"
                                      : "border-slate-300 bg-white text-slate-500"
                                }`}
                              >
                                {letter}
                              </span>
                              <span className="flex-1 pt-0.5 leading-relaxed">{opt}</span>
                              {isAnswer && <span className="shrink-0 rounded-md bg-emerald-100 px-1.5 py-0.5 text-[11px] font-medium text-emerald-700">正确答案</span>}
                              {wrongMine && <span className="shrink-0 rounded-md bg-rose-100 px-1.5 py-0.5 text-[11px] font-medium text-rose-700">你的选择</span>}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {q.type !== "single_choice" && (
                      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-3">
                          <div className="text-xs font-semibold text-slate-400">你的答案</div>
                          <div className="mt-1 whitespace-pre-wrap text-sm text-slate-800">{myAns.trim() ? formatStudentChoice(q, myAns) : "（未作答）"}</div>
                        </div>
                        <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 px-3.5 py-3">
                          <div className="text-xs font-semibold text-emerald-600">参考答案</div>
                          <div className="mt-1 whitespace-pre-wrap text-sm text-emerald-900">{formatReferenceAnswer(q)}</div>
                        </div>
                      </div>
                    )}

                    {q.type === "single_choice" && (
                      <div className="mt-3 flex flex-wrap gap-2 text-xs">
                        <span className={`rounded-lg px-2.5 py-1.5 font-medium ${status === "correct" ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}>
                          你的答案：{myAns.trim() ? formatStudentChoice(q, myAns) : "未作答"}
                        </span>
                        <span className="rounded-lg bg-emerald-50 px-2.5 py-1.5 font-medium text-emerald-700">正确答案：{formatReferenceAnswer(q)}</span>
                      </div>
                    )}

                    {g?.comment && (
                      <div className="mt-4 rounded-xl border border-indigo-100 bg-indigo-50/60 px-4 py-3">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-indigo-700">
                          <Sparkles size={13} />
                          AI 点评
                        </div>
                        <div className="mt-1.5 text-sm leading-relaxed text-slate-700">
                          <Markdown>{g.comment}</Markdown>
                        </div>
                      </div>
                    )}

                    {q.explanation && (
                      <div className="mt-4 rounded-xl bg-slate-50 px-4 py-3">
                        <div className="text-xs font-semibold text-slate-500">解析</div>
                        <div className="mt-1.5">
                          <Markdown>{q.explanation}</Markdown>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link href="/quizzes" className={btnSecondary}>
              <ArrowLeft size={15} />
              返回测验列表
            </Link>
            <Link href="/mistakes" className={btnSecondary}>
              <NotebookPen size={15} />
              去错题本复习
            </Link>
          </div>
        </>
      )}
    </div>
  );
}
