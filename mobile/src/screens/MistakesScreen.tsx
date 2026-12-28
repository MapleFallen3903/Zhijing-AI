import { useCallback, useEffect, useMemo, useState } from "react";
import { BookOpen, Layers, NotebookPen, Plus, Sparkles, Trash2 } from "lucide-react";
import { toast } from "@/components/liquid-glass/glass-toast";
import { GlassActionButton, GlassBadge, GlassButton, GlassCounter, GlassTabs } from "@/components/liquid-glass";
import { GlassInput } from "@/components/liquid-glass/glass-input";
import { GlassSelect } from "@/components/liquid-glass/glass-select";
import { GlassSearch } from "@/components/liquid-glass/glass-search";
import { api } from "@/lib/api";
import { todayStr } from "@/lib/dates";
import { ERROR_REASONS, SUBJECTS } from "@/lib/subjects";
import type { Mistake } from "@/lib/types";
import { ConfirmDialog, EmptyState, Field, LoadingBlock, PageHeader, PANEL, PlainPill, SectionHead, SUBTLE, SubjectTag, Textarea } from "@/components/ui";
import { Markdown } from "@/components/Markdown";

export function MistakesScreen({ onNavigate }: { onNavigate: (route: string, params?: Record<string, unknown>) => void }) {
  const [mistakes, setMistakes] = useState<Mistake[]>([]);
  const [today, setToday] = useState(todayStr());
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"due" | "all" | "mastered">("due");

  const load = useCallback(async () => {
    try {
      const res = await api<{ mistakes: Mistake[]; today: string }>("/api/mistakes");
      setMistakes(res.mistakes);
      setToday(res.today);
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const searchLayers = useMemo(() => {
    const toItems = (list: Mistake[]) =>
      list.map((m) => ({
        value: String(m.id),
        label: m.knowledgePoints.slice(0, 2).join("、") || m.subject,
        description: m.question.replace(/\s+/g, " ").slice(0, 36),
        keywords: [...m.knowledgePoints, m.subject, m.errorReason || ""],
      }));
    const subjects = Array.from(new Set(mistakes.map((m) => m.subject))).slice(0, 3);
    return [
      { value: "all", label: "全部", icon: <Layers />, items: toItems(mistakes) },
      ...subjects.map((sub) => ({
        value: sub,
        label: sub,
        icon: <BookOpen />,
        items: toItems(mistakes.filter((m) => m.subject === sub)),
      })),
    ];
  }, [mistakes]);

  const dueList = mistakes.filter((m) => !m.mastered && m.nextReviewAt <= today);
  const masteredList = mistakes.filter((m) => m.mastered);
  const list = tab === "due" ? dueList : tab === "mastered" ? masteredList : mistakes;

  return (
    <div className="space-y-4 px-4 pt-2 pb-6">
      <div className="flex items-center justify-between pt-2">
        <h1 className="font-art text-[28px]">错题本</h1>
        <GlassButton
          size="md"
          icon={<Plus />}
          aria-label="录入错题"
          material="tinted"
          className="w-10 !px-0 bg-[#3291FF] text-white"
          onClick={() => onNavigate("mistakeNew")}
        />
      </div>

      <div className="grid grid-cols-3 gap-3">
        <div className={`${PANEL} p-3.5`}>
          <div className={`text-xs ${SUBTLE}`}>今日待复习</div>
          <div className="font-art mt-1 text-3xl text-[#3291FF]"><GlassCounter value={dueList.length} /></div>
        </div>
        <div className={`${PANEL} p-3.5`}>
          <div className={`text-xs ${SUBTLE}`}>累计收录</div>
          <div className="font-art mt-1 text-3xl"><GlassCounter value={mistakes.length} /></div>
        </div>
        <div className={`${PANEL} p-3.5`}>
          <div className={`text-xs ${SUBTLE}`}>已掌握</div>
          <div className="font-art mt-1 text-3xl text-emerald-600 dark:text-emerald-400"><GlassCounter value={masteredList.length} /></div>
        </div>
      </div>

      {mistakes.length > 0 && (
        <div className="fine-grid rounded-3xl bg-[linear-gradient(120deg,rgba(52,211,153,0.18),rgba(56,189,248,0.16),rgba(167,139,250,0.18))] p-2.5 dark:bg-[linear-gradient(120deg,rgba(16,185,129,0.26),rgba(56,189,248,0.22),rgba(139,92,246,0.24))]">
          <GlassSearch
            label="搜索错题"
            placeholder="搜索题目或知识点…"
            layers={searchLayers}
            surface="liquid"
            layersAfter={1200}
            empty="没有找到相关错题"
            onAction={(item) => onNavigate("mistakeDetail", { id: Number(item.value) })}
            className="w-full"
          />
        </div>
      )}

      <GlassTabs
        aria-label="错题筛选"
        options={[
          { value: "due", label: "待复习" },
          { value: "all", label: "全部" },
          { value: "mastered", label: "已掌握" },
        ]}
        value={tab}
        onValueChange={setTab}
        size="md"
        className="w-full"
      />

      {loading ? (
        <LoadingBlock />
      ) : list.length === 0 ? (
        <EmptyState
          icon={<NotebookPen className="size-5" />}
          title={tab === "due" ? "今天没有待复习的错题" : tab === "mastered" ? "还没有标记掌握的错题" : "错题本还是空的"}
          description="录入错题后可使用 AI 分析错因、生成变式练习，并按记忆曲线复习"
          action={
            <GlassButton size="md" material="tinted" className="bg-[#3291FF] text-white" icon={<Plus />} onClick={() => onNavigate("mistakeNew")}>
              录入第一道错题
            </GlassButton>
          }
        />
      ) : (
        <div className="space-y-2.5">
          {list.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => onNavigate("mistakeDetail", { id: m.id })}
              className={`${PANEL} block w-full p-4 text-left active:scale-[0.99] transition`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <SubjectTag subject={m.subject} small />
                  {m.errorReason && <span className={`text-xs ${SUBTLE}`}>{m.errorReason}</span>}
                </div>
                {m.mastered ? <PlainPill tone="green">已掌握</PlainPill> : m.nextReviewAt <= today ? <PlainPill tone="amber">今日复习</PlainPill> : <PlainPill>{m.nextReviewAt.slice(5)} 复习</PlainPill>}
              </div>
              <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-[#27272a] dark:text-zinc-100">{m.question}</p>
              {m.knowledgePoints.length > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {m.knowledgePoints.slice(0, 4).map((kp) => (
                    <span key={kp} className="rounded-md bg-black/[0.04] px-2 py-0.5 text-xs dark:bg-white/[0.07]">{kp}</span>
                  ))}
                </div>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function MistakeDetailScreen({ id, initial, onBack }: { id: number; initial?: Mistake; onBack: () => void }) {
  const [mistake, setMistake] = useState<Mistake | null>(initial ?? null);
  const [loading, setLoading] = useState(!initial);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [variantAnswerOpen, setVariantAnswerOpen] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const res = await api<{ mistakes: Mistake[]; today: string }>("/api/mistakes");
      const found = res.mistakes.find((m) => m.id === id) ?? null;
      setMistake(found);
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function act(action: "review_ok" | "review_fail" | "master" | "unmaster") {
    setBusy(true);
    try {
      const res = await api<{ ok: boolean; mistake: Mistake }>(`/api/mistakes/${id}`, { method: "PATCH", body: { action } });
      setMistake(res.mistake);
      toast.success(action === "review_ok" ? "已完成一次复习" : action === "review_fail" ? "已安排稍后重练" : action === "master" ? "已标记为掌握" : "已重新加入复习队列");
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-dvh">
      <PageHeader
        title="错题详情"
        onBack={onBack}
        right={
          <GlassButton
            size="md"
            icon={<Trash2 />}
            className="w-10 !px-0"
            aria-label="删除错题"
            onClick={() => setDeleteOpen(true)}
          />
        }
      />
      <div className="mx-auto max-w-3xl space-y-4 px-4 pt-4 pb-detail-safe">
        {loading || !mistake ? (
          <LoadingBlock />
        ) : (
          <>
            <div className={`${PANEL} p-4`}>
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <SubjectTag subject={mistake.subject} />
                {mistake.errorReason && <PlainPill tone="amber">{mistake.errorReason}</PlainPill>}
                {mistake.mastered ? <PlainPill tone="green">已掌握</PlainPill> : <PlainPill tone="blue">记忆等级 L{mistake.level}</PlainPill>}
              </div>
              <div className="text-xs font-semibold text-[#66666e] dark:text-zinc-400">题目</div>
              <div className="mt-1.5"><Markdown text={mistake.question} /></div>

              {mistake.myAnswer && (
                <div className="mt-4 rounded-xl bg-rose-500/[0.07] p-3">
                  <div className="text-xs font-semibold text-rose-600 dark:text-rose-300">我的答案</div>
                  <div className="mt-1 text-sm"><Markdown text={mistake.myAnswer} /></div>
                </div>
              )}
              {mistake.correctAnswer && (
                <div className="mt-3 rounded-xl bg-emerald-500/[0.08] p-3">
                  <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">正确答案</div>
                  <div className="mt-1 text-sm"><Markdown text={mistake.correctAnswer} /></div>
                </div>
              )}

              {mistake.analysis && (
                <div className="mt-4 border-t border-black/[0.06] pt-4 dark:border-white/[0.08]">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="font-art text-sm">解析与思路</span>
                    <GlassBadge>AI</GlassBadge>
                  </div>
                  <Markdown text={mistake.analysis} />
                </div>
              )}

              {mistake.knowledgePoints.length > 0 && (
                <div className="mt-4 flex flex-wrap items-center gap-1.5">
                  {mistake.knowledgePoints.map((kp) => (
                    <span key={kp} className="rounded-md bg-black/[0.05] px-2 py-1 text-xs dark:bg-white/10">{kp}</span>
                  ))}
                </div>
              )}
            </div>

            {mistake.variant && (
              <div className={`${PANEL} p-4`}>
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-art text-base">举一反三 · 变式练习</span>
                  <GlassBadge>New</GlassBadge>
                </div>
                <Markdown text={mistake.variant.stem} />
                {mistake.variant.answer && (
                  <div className="mt-3">
                    {variantAnswerOpen ? (
                      <div className="rounded-xl bg-black/[0.04] p-3 text-xs dark:bg-white/[0.06]">
                        <Markdown text={mistake.variant.answer} />
                      </div>
                    ) : (
                      <GlassButton size="md" className="w-full" onClick={() => setVariantAnswerOpen(true)}>查看变式题答案</GlassButton>
                    )}
                  </div>
                )}
              </div>
            )}

            <div className={`${PANEL} space-y-3 p-4`}>
              <SectionHead title="复习反馈" right={<PlainPill tone="blue">下次 {mistake.nextReviewAt.slice(5)}</PlainPill>} />
              {!mistake.mastered ? (
                <>
                  <div className="flex h-12 items-center gap-2">
                    <GlassButton size="lg" className="min-w-0 flex-1" disabled={busy} onClick={() => void act("review_fail")}>还不会</GlassButton>
                    <GlassButton size="lg" material="tinted" className="min-w-0 flex-1 bg-[#3291FF] text-white" disabled={busy} onClick={() => void act("review_ok")}>掌握了</GlassButton>
                  </div>
                  <GlassButton size="lg" className="w-full" disabled={busy} onClick={() => void act("master")}>直接标记为已掌握</GlassButton>
                </>
              ) : (
                <GlassButton size="lg" className="w-full" disabled={busy} onClick={() => void act("unmaster")}>重新加入复习队列</GlassButton>
              )}
            </div>
          </>
        )}
      </div>

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="删除这道错题？"
        description="删除后错题及其复习进度将一并移除。"
        confirmText="删除"
        danger
        onConfirm={async () => {
          await api(`/api/mistakes/${id}`, { method: "DELETE" });
          toast.success("错题已删除");
          onBack();
        }}
      />
    </div>
  );
}

export function MistakeNewScreen({ onBack }: { onBack: () => void }) {
  const [subject, setSubject] = useState<string>("数学");
  const [question, setQuestion] = useState("");
  const [myAnswer, setMyAnswer] = useState("");
  const [correctAnswer, setCorrectAnswer] = useState("");
  const [analysis, setAnalysis] = useState("");
  const [errorReason, setErrorReason] = useState("");
  const [kpText, setKpText] = useState("");
  const [variantStem, setVariantStem] = useState("");
  const [variantAnswer, setVariantAnswer] = useState("");
  const [saving, setSaving] = useState(false);
  const [aiFilled, setAiFilled] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function analyze() {
    setError(null);
    if (!question.trim()) {
      setError("请先填写题目内容，再进行 AI 分析");
      throw new Error("请先填写题目内容");
    }
    try {
      const res = await api<{
        ok: boolean;
        result: { errorReason: string; analysis: string; knowledgePoints: string[]; variant: { stem: string; answer: string } | null };
      }>("/api/mistakes/analyze", {
        method: "POST",
        body: { subject, question: question.trim(), myAnswer: myAnswer.trim(), correctAnswer: correctAnswer.trim() },
      });
      setAnalysis(res.result.analysis);
      setErrorReason(res.result.errorReason);
      setKpText(res.result.knowledgePoints.join("、"));
      if (res.result.variant) {
        setVariantStem(res.result.variant.stem);
        setVariantAnswer(res.result.variant.answer);
      }
      setAiFilled(true);
      toast.success("AI 分析已完成，可继续修改后保存");
    } catch (e) {
      setError((e as Error).message);
      throw e;
    }
  }

  async function save() {
    setError(null);
    if (!question.trim()) {
      setError("请填写题目内容");
      return;
    }
    setSaving(true);
    try {
      const kps = kpText.split(/[,，、\n]+/).map((s) => s.trim()).filter(Boolean);
      await api("/api/mistakes", {
        method: "POST",
        body: {
          subject,
          question: question.trim(),
          myAnswer: myAnswer.trim(),
          correctAnswer: correctAnswer.trim(),
          analysis: analysis.trim(),
          errorReason,
          knowledgePoints: kps,
          variant: variantStem.trim() ? { stem: variantStem.trim(), answer: variantAnswer.trim() } : null,
        },
      });
      toast.success("错题已收录");
      onBack();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-dvh">
      <PageHeader title="录入错题" onBack={onBack} />
      <div className="mx-auto max-w-3xl space-y-4 px-4 pt-4 pb-detail-safe">
        <div className={`${PANEL} space-y-4 p-4`}>
          <GlassSelect
            label="科目"
            options={SUBJECTS.map((s) => ({ value: s, label: s }))}
            value={subject}
            onValueChange={(v) => v && setSubject(v)}
            className="w-full"
          />

          <Field label="题目内容">
            <Textarea value={question} onChange={setQuestion} rows={4} placeholder="输入题干文字，支持 LaTeX 公式（如 $x^2$）…" ariaLabel="题目内容" />
          </Field>

          <Field label="我的答案（选填）">
            <Textarea value={myAnswer} onChange={setMyAnswer} rows={2} placeholder="你当时的作答或错误思路…" ariaLabel="我的答案" />
          </Field>

          <Field label="正确答案（选填）">
            <Textarea value={correctAnswer} onChange={setCorrectAnswer} rows={2} placeholder="参考答案，可留空让 AI 推导…" ariaLabel="正确答案" />
          </Field>

          <div className="flex justify-center pt-1">
            <GlassActionButton
              size="lg"
              material="tinted"
              className="bg-[#3291FF] text-white"
              icon={<Sparkles />}
              pendingLabel="AI 正在分析题目…"
              successLabel="已填入分析"
              errorLabel="分析失败，再试一次"
              resetAfter={2400}
              onAction={analyze}
            >
              AI 分析错因并填入
            </GlassActionButton>
          </div>

          {aiFilled && (
            <div className="flex items-center justify-between rounded-xl bg-[#3291FF]/10 px-3 py-2 text-xs text-[#1673d1] dark:text-[#6cb4ff]">
              <span>AI 已填入，可直接修改</span>
              <GlassBadge>AI</GlassBadge>
            </div>
          )}

          <GlassSelect
            label="错因归类"
            options={[{ value: "none", label: "暂不归类" }, ...ERROR_REASONS.map((r) => ({ value: r, label: r }))]}
            value={errorReason || "none"}
            onValueChange={(v) => setErrorReason(!v || v === "none" ? "" : v)}
            className="w-full"
          />

          <Field label="知识点">
            <GlassInput size="lg" className="w-full" value={kpText} onValueChange={setKpText} placeholder="用顿号分隔，例如：导数单调性、分类讨论" clearLabel="清除" />
          </Field>

          <Field label="解析与思路">
            <Textarea value={analysis} onChange={setAnalysis} rows={4} placeholder="详细解析步骤…" ariaLabel="解析" />
          </Field>

          <Field label="变式练习题（选填）">
            <Textarea value={variantStem} onChange={setVariantStem} rows={3} placeholder="举一反三的变式题目…" ariaLabel="变式题" />
          </Field>

          {variantStem.trim() && (
            <Field label="变式题答案">
              <Textarea value={variantAnswer} onChange={setVariantAnswer} rows={3} placeholder="变式题参考解答…" ariaLabel="变式题答案" />
            </Field>
          )}

          {error && <p className="text-xs text-[#dc2626] dark:text-rose-400">{error}</p>}

          <GlassButton size="lg" material="tinted" className="w-full bg-[#3291FF] text-white" disabled={saving} onClick={() => void save()}>
            {saving ? "正在保存…" : "加入错题本"}
          </GlassButton>
        </div>
      </div>
    </div>
  );
}
