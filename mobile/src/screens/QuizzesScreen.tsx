import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BookPlus, ClipboardCheck, Sparkles, Trash2 } from "lucide-react";
import { toast } from "@/components/liquid-glass/glass-toast";
import { GlassActionButton, GlassBadge, GlassButton, GlassCard, GlassCounter, GlassSlideToConfirm, GlassTabs } from "@/components/liquid-glass";
import { GlassInput } from "@/components/liquid-glass/glass-input";
import { GlassSelect } from "@/components/liquid-glass/glass-select";
import {
  GlassDropdownMenu,
  GlassDropdownMenuContent,
  GlassDropdownMenuItem,
  GlassDropdownMenuSeparator,
  GlassDropdownMenuTrigger,
} from "@/components/liquid-glass/glass-dropdown-menu";
import {
  GlassAccordion,
  GlassAccordionContent,
  GlassAccordionItem,
  GlassAccordionTrigger,
} from "@/components/liquid-glass/glass-accordion";
import { api } from "@/lib/api";
import { QUIZ_DIFFICULTIES, SUBJECTS } from "@/lib/subjects";
import type { Quiz } from "@/lib/types";
import { ConfirmDialog, EmptyState, Field, LoadingBlock, PageHeader, PANEL, PlainPill, SectionHead, SUBTLE, SubjectTag } from "@/components/ui";
import { Markdown } from "@/components/Markdown";
import { AmbientBackdrop } from "@/components/AmbientBackdrop";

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
  questionCount?: number;
}

type SortKey = "latest" | "score" | "subject";

export function QuizzesScreen({ onOpenQuiz, onBack }: { onOpenQuiz: (id: number) => void; onBack?: () => void }) {
  const [subject, setSubject] = useState<string>("数学");
  const [scope, setScope] = useState("");
  const [count, setCount] = useState("5");
  const [difficulty, setDifficulty] = useState<string>("混合");
  const [genError, setGenError] = useState<string | null>(null);
  const [quizzes, setQuizzes] = useState<QuizSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [sortBy, setSortBy] = useState<SortKey>("latest");
  const createdIdRef = useRef<number | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await api<{ quizzes: QuizSummary[] }>("/api/quizzes");
      setQuizzes(res.quizzes);
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function generate() {
    setGenError(null);
    createdIdRef.current = null;
    try {
      const res = await api<{ ok: boolean; id: number }>("/api/quizzes/generate", {
        method: "POST",
        body: { subject, scope: scope.trim(), count: Number(count), difficulty },
      });
      void load();
      createdIdRef.current = res.id;
    } catch (e) {
      setGenError((e as Error).message);
      throw e;
    }
  }

  const sortedQuizzes = useMemo(() => {
    const arr = [...quizzes];
    if (sortBy === "score") {
      arr.sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
    } else if (sortBy === "subject") {
      arr.sort((a, b) => a.subject.localeCompare(b.subject, "zh-CN"));
    }
    return arr;
  }, [quizzes, sortBy]);

  const sortLabel = sortBy === "latest" ? "最新创建" : sortBy === "score" ? "分数最高" : "按科目";

  return (
    <div className="min-h-dvh">
      <PageHeader title="测验测评" onBack={onBack} />
      <div className="mx-auto max-w-3xl space-y-5 px-4 pt-4 pb-tabbar-safe">
        <AmbientBackdrop variant="aurora" className="rounded-[32px] p-3.5">
          <div className="relative z-10 space-y-4">
            <div className="flex items-center justify-between px-1 pt-0.5">
              <h2 className="font-art text-lg">生成新测验</h2>
              <GlassBadge>AI</GlassBadge>
            </div>

            <GlassSelect
              label="测验科目"
              placeholder="选择科目"
              options={SUBJECTS.map((s) => ({ value: s, label: s }))}
              value={subject}
              onValueChange={(v) => v && setSubject(v)}
              surface="liquid"
              className="w-full"
            />

            <Field label="考查范围（选填）">
              <GlassInput size="lg" className="w-full" placeholder="例如：必修一函数与导数基础" value={scope} onValueChange={setScope} clearLabel="清除" />
            </Field>

            <Field label="题目数量">
              <GlassTabs
                aria-label="题目数量"
                options={[
                  { value: "3", label: "3 题" },
                  { value: "5", label: "5 题" },
                  { value: "8", label: "8 题" },
                ]}
                value={count}
                onValueChange={setCount}
                size="md"
                surface="liquid"
                className="w-full"
              />
            </Field>

            <Field label="难度">
              <GlassTabs
                aria-label="测验难度"
                options={QUIZ_DIFFICULTIES.map((d) => ({ value: d, label: d }))}
                value={difficulty}
                onValueChange={setDifficulty}
                size="md"
                surface="liquid"
                className="w-full"
              />
            </Field>

            {genError && <p className="text-xs text-[#dc2626] dark:text-rose-400">{genError}</p>}

            <div className="flex justify-center pt-1">
              <GlassActionButton
                size="lg"
                material="tinted"
                className="bg-[#3291FF] text-white"
                icon={<Sparkles />}
                pendingLabel="AI 正在出题…"
                successLabel="试卷已生成"
                errorLabel="出题失败，点击重试"
                onAction={generate}
                sweep={{
                  from: "center",
                  colors: ["#0b3fb8", "#0a6cff", "#5aa9ff", "#d6e9ff"],
                  change: () => {
                    if (createdIdRef.current) onOpenQuiz(createdIdRef.current);
                  },
                }}
              >
                生成并进入测验
              </GlassActionButton>
            </div>
          </div>
        </AmbientBackdrop>

        <div>
          <div className="mb-3 flex h-10 items-center justify-between">
            <h2 className="font-art text-lg">测验记录</h2>
            <GlassDropdownMenu over="center">
              <GlassDropdownMenuTrigger>{sortLabel}</GlassDropdownMenuTrigger>
              <GlassDropdownMenuContent align="end">
                <GlassDropdownMenuItem onSelect={() => setSortBy("latest")}>最新创建</GlassDropdownMenuItem>
                <GlassDropdownMenuItem onSelect={() => setSortBy("score")}>分数最高</GlassDropdownMenuItem>
                <GlassDropdownMenuItem onSelect={() => setSortBy("subject")}>按科目</GlassDropdownMenuItem>
                <GlassDropdownMenuSeparator />
                <GlassDropdownMenuItem onSelect={() => void load()}>刷新列表</GlassDropdownMenuItem>
              </GlassDropdownMenuContent>
            </GlassDropdownMenu>
          </div>
          {loading ? (
            <LoadingBlock />
          ) : sortedQuizzes.length === 0 ? (
            <EmptyState icon={<ClipboardCheck className="size-5" />} title="还没有测验记录" description="在上方选择科目和难度，生成第一份专属测验" />
          ) : (
            <div className="space-y-2.5">
              {sortedQuizzes.map((q) => (
                <div key={q.id} className={`${PANEL} flex items-center gap-3 p-4`}>
                  <button type="button" className="min-w-0 flex-1 text-left" onClick={() => onOpenQuiz(q.id)}>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-[15px] font-semibold">{q.title}</span>
                      {q.status === "submitted" ? <PlainPill tone="green">{q.score ?? 0} 分</PlainPill> : <PlainPill tone="blue">待作答</PlainPill>}
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2">
                      <SubjectTag subject={q.subject} small />
                      <span className={`text-xs ${SUBTLE}`}>{q.difficulty}{q.scope ? ` · ${q.scope}` : ""}</span>
                    </div>
                  </button>
                  <GlassButton
                    size="md"
                    icon={<Trash2 />}
                    className="w-10 !px-0"
                    aria-label={`删除测验 ${q.title}`}
                    onClick={() => setDeleteId(q.id)}
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={deleteId !== null}
        onOpenChange={(o) => { if (!o) setDeleteId(null); }}
        title="删除这份测验记录？"
        description="删除后题目与作答记录将移除，已导入错题本的错题不受影响。"
        confirmText="删除"
        danger
        onConfirm={async () => {
          if (deleteId === null) return;
          await api(`/api/quizzes/${deleteId}`, { method: "DELETE" });
          toast.success("测验已删除");
          setDeleteId(null);
          void load();
        }}
      />
    </div>
  );
}

export function QuizDetailScreen({ id, onBack }: { id: number; onBack: () => void }) {
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await api<{ quiz: Quiz }>(`/api/quizzes/${id}`);
      setQuiz(res.quiz);
      setAnswers(res.quiz.answers ?? {});
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  const wrongIndexes = useMemo(() => {
    if (!quiz?.result) return [];
    return quiz.questions.map((_, i) => i).filter((i) => quiz.result?.grades?.[String(i)]?.correct !== true);
  }, [quiz]);

  async function importToMistakes() {
    try {
      const res = await api<{ ok: boolean; added: number; skipped: number }>(`/api/quizzes/${id}/to-mistakes`, {
        method: "POST",
        body: wrongIndexes.length ? { indexes: wrongIndexes } : {},
      });
      toast.success(`已收录 ${res.added} 道错题`, { description: res.skipped ? `${res.skipped} 道重复题目自动跳过` : undefined });
    } catch (e) {
      toast((e as Error).message);
      throw e;
    }
  }

  return (
    <div className="min-h-dvh">
      <PageHeader title={quiz?.title || "测验详情"} onBack={onBack} />
      <div className="mx-auto max-w-3xl space-y-4 px-4 pt-4 pb-tabbar-safe">
        {loading ? (
          <LoadingBlock />
        ) : error || !quiz ? (
          <EmptyState title="无法加载测验" description={error ?? "测验不存在"} />
        ) : quiz.status === "open" ? (
          <>
            <div className={`${PANEL} flex items-center justify-between p-4`}>
              <span className="font-art text-base">{quiz.subject} · 共 {quiz.questions.length} 题</span>
              <PlainPill tone="blue">已答 {Object.values(answers).filter((v) => v.trim()).length}/{quiz.questions.length}</PlainPill>
            </div>

            {quiz.questions.map((q, idx) => {
              const key = String(idx);
              return (
                <div key={key} className={`${PANEL} p-4`}>
                  <div className="mb-2.5 flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#3291FF]">第 {idx + 1} 题 · {q.type === "single_choice" ? "单选题" : q.type === "fill_blank" ? "填空题" : "解答题"}</span>
                    {q.knowledgePoint && <span className={`truncate text-xs ${SUBTLE}`}>{q.knowledgePoint}</span>}
                  </div>
                  <div className="mb-3">
                    <Markdown text={q.stem} />
                  </div>

                  {q.type === "single_choice" && q.options ? (
                    <div className="flex flex-col items-stretch gap-2">
                      {q.options.map((opt, oi) => {
                        const letter = "ABCDEFGH"[oi] ?? String(oi);
                        const val = answers[key] ?? "";
                        const selected = val === letter || val === opt;
                        return (
                          <GlassButton
                            key={oi}
                            size="lg"
                            material="tinted"
                            aria-pressed={selected}
                            onClick={() => setAnswers((prev) => ({ ...prev, [key]: letter }))}
                            icon={
                              <span className={`grid size-6 place-items-center rounded-full text-xs font-bold ${selected ? "bg-white/25 text-white" : "bg-black/[0.06] text-[#3291FF] dark:bg-white/10"}`}>
                                {letter}
                              </span>
                            }
                            className={`h-auto min-h-12 w-full justify-start py-2.5 text-left whitespace-normal ${
                              selected ? "bg-[#3291FF] text-white" : "bg-white/70 dark:bg-white/[0.07]"
                            }`}
                          >
                            <span className="min-w-0 flex-1 text-left leading-relaxed"><Markdown text={opt} /></span>
                          </GlassButton>
                        );
                      })}
                    </div>
                  ) : q.type === "fill_blank" ? (
                    <GlassInput
                      size="lg"
                      className="w-full"
                      placeholder="输入你的答案…"
                      value={answers[key] ?? ""}
                      onValueChange={(v) => setAnswers((prev) => ({ ...prev, [key]: v }))}
                      clearLabel="清除"
                      aria-label={`第 ${idx + 1} 题答案`}
                    />
                  ) : (
                    <textarea
                      rows={3}
                      aria-label={`第 ${idx + 1} 题解答`}
                      placeholder="写出关键解题步骤或答案…"
                      value={answers[key] ?? ""}
                      onChange={(e) => setAnswers((prev) => ({ ...prev, [key]: e.target.value }))}
                      className="w-full rounded-2xl border border-black/10 bg-white px-3.5 py-3 text-[16px] outline-none focus:border-[#3291FF] dark:border-white/12 dark:bg-white/[0.06]"
                    />
                  )}
                </div>
              );
            })}

            <GlassSlideToConfirm
              size="md"
              className="w-full"
              fillClassName="bg-[#3291FF]"
              pendingLabel="AI 正在批改…"
              successLabel="已提交"
              errorLabel="提交失败，请重试"
              onConfirm={async () => {
                await api(`/api/quizzes/${id}/submit`, { method: "POST", body: { answers } });
                await load();
              }}
              onConfirmError={(err) => {
                toast((err as Error)?.message || "提交失败");
              }}
            >
              滑动提交测验
            </GlassSlideToConfirm>
          </>
        ) : (
          <>
            <AmbientBackdrop variant="sky" className="rounded-[32px] p-3">
              <GlassCard live className="relative z-10 rounded-[24px] p-5">
                <div className="flex items-end justify-between">
                  <div>
                    <div className={`text-xs ${SUBTLE}`}>本次测验得分</div>
                    <div className="font-art mt-1 flex items-baseline text-6xl text-[#3291FF]">
                      <GlassCounter value={quiz.score ?? quiz.result?.score ?? 0} />
                      <span className="ml-1 text-base">分</span>
                    </div>
                  </div>
                  <PlainPill tone="blue">答对 {quiz.result?.correctCount ?? 0} / {quiz.result?.total ?? quiz.questions.length}</PlainPill>
                </div>
              </GlassCard>
            </AmbientBackdrop>

            {quiz.result && (
              <div className={`${PANEL} space-y-4 p-4`}>
                {quiz.result.overall && (
                  <div>
                    <div className="mb-2 flex items-center justify-between">
                      <span className="font-art text-base">综合评价</span>
                      <GlassBadge>AI</GlassBadge>
                    </div>
                    <Markdown text={quiz.result.overall} />
                  </div>
                )}
                {quiz.result.weakPoints.length > 0 && (
                  <div>
                    <div className="mb-2 font-art text-base">薄弱知识点</div>
                    <div className="flex flex-wrap gap-2">
                      {quiz.result.weakPoints.map((w) => (
                        <span key={w} className="rounded-full bg-amber-500/12 px-2.5 py-1 text-xs font-medium text-amber-700 dark:text-amber-300">{w}</span>
                      ))}
                    </div>
                  </div>
                )}
                {quiz.result.suggestions.length > 0 && (
                  <div>
                    <div className="mb-2 font-art text-base">改进建议</div>
                    <ul className="space-y-1.5 text-sm leading-relaxed text-[#3f3f46] dark:text-zinc-300">
                      {quiz.result.suggestions.map((s, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <span className="mt-2 size-1.5 shrink-0 rounded-full bg-[#3291FF]" />
                          <span>{s}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            <div className="flex justify-center">
              <GlassActionButton
                size="lg"
                material="tinted"
                className="bg-[#3291FF] text-white"
                icon={<BookPlus />}
                pendingLabel="正在导入错题本…"
                successLabel="已收入错题本"
                errorLabel="导入失败，点击重试"
                resetAfter={2400}
                onAction={importToMistakes}
              >
                {wrongIndexes.length ? `将 ${wrongIndexes.length} 道错题收入错题本` : "将错题收入错题本"}
              </GlassActionButton>
            </div>

            <div className="space-y-3">
              <SectionHead title="逐题解析" right={<GlassBadge>AI</GlassBadge>} />
              <AmbientBackdrop variant="sky" className="rounded-3xl p-3.5">
                <div className="relative z-10">
                  <GlassAccordion variant="tiles" defaultValue={["0"]} className="w-full">
                    {quiz.questions.map((q, i) => {
                      const key = String(i);
                      const grade = quiz.result?.grades?.[key];
                      const userAns = quiz.answers?.[key] ?? "";
                      return (
                        <GlassAccordionItem key={key} value={key} className="w-full">
                          <GlassAccordionTrigger className="font-art text-sm">
                            <span className="flex flex-1 flex-wrap items-center gap-2 pr-2">
                              <span>第 {i + 1} 题</span>
                              {grade?.correct === true ? (
                                <PlainPill tone="green">正确</PlainPill>
                              ) : grade?.correct === false ? (
                                <PlainPill tone="red">错误</PlainPill>
                              ) : (
                                <PlainPill tone="amber">待对照</PlainPill>
                              )}
                            </span>
                          </GlassAccordionTrigger>
                          <GlassAccordionContent>
                            <div className="space-y-3 text-sm leading-relaxed text-[#27272a] dark:text-zinc-200">
                              <Markdown text={q.stem} />
                              {q.type === "single_choice" && q.options && (
                                <ul className={`space-y-1.5 text-xs ${SUBTLE}`}>
                                  {q.options.map((opt, oi) => (
                                    <li key={oi} className="flex items-start gap-1.5">
                                      <span className="shrink-0">{"ABCDEFGH"[oi]}.</span>
                                      <div className="min-w-0 flex-1"><Markdown text={opt} /></div>
                                    </li>
                                  ))}
                                </ul>
                              )}
                              <div className="grid gap-2 sm:grid-cols-2">
                                <div className="rounded-xl bg-black/[0.04] p-2.5 text-xs dark:bg-white/[0.06]">
                                  <span className={`block font-semibold ${SUBTLE}`}>你的答案</span>
                                  <span className="mt-1 block break-words">{userAns || "未作答"}</span>
                                </div>
                                <div className="rounded-xl bg-emerald-500/10 p-2.5 text-xs text-emerald-800 dark:text-emerald-200">
                                  <span className="block font-semibold">参考答案</span>
                                  <div className="mt-1 break-words"><Markdown text={q.answer || "—"} /></div>
                                </div>
                              </div>
                              {grade?.comment && (
                                <div className="rounded-xl bg-[#3291FF]/[0.08] p-2.5 text-xs text-[#1c6dd0] dark:text-[#7abcff]">
                                  AI 评语：{grade.comment}
                                </div>
                              )}
                              {q.explanation && (
                                <div className="border-t border-black/[0.06] pt-2.5 dark:border-white/[0.08]">
                                  <div className="mb-1 text-xs font-semibold">解析</div>
                                  <Markdown text={q.explanation} />
                                </div>
                              )}
                            </div>
                          </GlassAccordionContent>
                        </GlassAccordionItem>
                      );
                    })}
                  </GlassAccordion>
                </div>
              </AmbientBackdrop>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
