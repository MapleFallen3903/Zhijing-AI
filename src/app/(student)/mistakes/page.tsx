"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Check,
  ChevronRight,
  Clock,
  NotebookPen,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import { api } from "@/lib/client";
import type { Mistake, MistakeVariant } from "@/lib/types";
import { ERROR_REASONS, SUBJECTS } from "@/lib/subjects";
import { diffDays, formatMD, todayStr } from "@/lib/dates";
import { btnDanger, btnPrimary, btnSecondary, btnSoft, cardCls, inputCls, labelCls } from "@/lib/styles";
import { AIGeneratedNote, EmptyState, ErrorBanner, LoadingBlock, Modal, PageHeader, Spinner, SuccessBanner } from "@/components/ui";
import { SubjectBadge } from "@/components/Brand";
import Markdown from "@/components/Markdown";

type Tab = "due" | "all" | "mastered";

interface AddDraft {
  subject: string;
  question: string;
  myAnswer: string;
  correctAnswer: string;
  errorReason: string;
  analysis: string;
  knowledgePoints: string;
  variant: MistakeVariant | null;
}

const EMPTY_DRAFT: AddDraft = {
  subject: "数学",
  question: "",
  myAnswer: "",
  correctAnswer: "",
  errorReason: "",
  analysis: "",
  knowledgePoints: "",
  variant: null,
};

function isDue(m: Mistake, today: string): boolean {
  return !m.mastered && m.nextReviewAt <= today;
}

function reviewLabel(m: Mistake, today: string): string {
  if (m.mastered) return "已掌握";
  const d = diffDays(today, m.nextReviewAt);
  if (d <= 0) return "今天复习";
  if (d === 1) return "明天复习";
  return `${formatMD(m.nextReviewAt)} 复习`;
}

function parseKPs(raw: string): string[] {
  return raw
    .split(/[,，、;；\n]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 10);
}

function LevelPips({ level, mastered }: { level: number; mastered: boolean }) {
  return (
    <span className="inline-flex items-center gap-1">
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <span
          key={i}
          className={`h-1.5 w-4 rounded-full ${i < Math.min(level, 6) ? (mastered ? "bg-emerald-500" : "bg-indigo-500") : "bg-slate-200"}`}
        />
      ))}
    </span>
  );
}

export default function MistakesPage() {
  const [mistakes, setMistakes] = useState<Mistake[] | null>(null);
  const [today, setToday] = useState(todayStr());
  const [tab, setTab] = useState<Tab>("due");
  const [subjectFilter, setSubjectFilter] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");

  const [detailId, setDetailId] = useState<number | null>(null);
  const [detailMsg, setDetailMsg] = useState("");
  const [acting, setActing] = useState<string | null>(null);
  const [showVariant, setShowVariant] = useState(false);

  const [addOpen, setAddOpen] = useState(false);
  const [draft, setDraft] = useState<AddDraft>(EMPTY_DRAFT);
  const [addError, setAddError] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const data = await api<{ mistakes: Mistake[]; today: string }>("/api/mistakes");
    setMistakes(data.mistakes);
    setToday(data.today);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await api<{ mistakes: Mistake[]; today: string }>("/api/mistakes");
        if (cancelled) return;
        setMistakes(data.mistakes);
        setToday(data.today);
      } catch (e) {
        if (!cancelled) setError((e as Error).message);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const detail = useMemo(() => (detailId === null ? null : mistakes?.find((m) => m.id === detailId) ?? null), [detailId, mistakes]);

  const all = mistakes ?? [];
  const dueList = all.filter((m) => isDue(m, today));
  const masteredList = all.filter((m) => m.mastered);
  const subjectsPresent = useMemo(() => {
    const set = new Set(all.map((m) => m.subject));
    return SUBJECTS.filter((s) => set.has(s));
  }, [all]);

  // 某个错题被掌握后，若正停留在「待复习」详情里仍可查看
  const baseList = tab === "due" ? dueList : tab === "mastered" ? masteredList : all;
  const shown = subjectFilter ? baseList.filter((m) => m.subject === subjectFilter) : baseList;

  function openDetail(m: Mistake) {
    setDetailId(m.id);
    setDetailMsg("");
    setShowVariant(false);
  }

  async function act(m: Mistake, action: "review_ok" | "review_fail" | "master" | "unmaster") {
    setActing(action);
    setError("");
    setDetailMsg("");
    try {
      const res = await api<{ ok: boolean; mistake: Mistake }>(`/api/mistakes/${m.id}`, { method: "PATCH", json: { action } });
      setMistakes((prev) => (prev ? prev.map((x) => (x.id === m.id ? res.mistake : x)) : prev));
      if (action === "review_ok") {
        setDetailMsg(res.mistake.mastered ? "太棒了，这道题已掌握！" : `已记录：这次记住了，下次复习安排在「${reviewLabel(res.mistake, today)}」。`);
      } else if (action === "review_fail") {
        setDetailMsg(`没关系，已重新安排复习：${reviewLabel(res.mistake, today)}。`);
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setActing(null);
    }
  }

  async function removeMistake(m: Mistake) {
    if (!window.confirm("确定删除这道错题吗？删除后无法恢复。")) return;
    setActing("delete");
    setError("");
    try {
      await api(`/api/mistakes/${m.id}`, { method: "DELETE" });
      setDetailId(null);
      await load();
      setMsg("错题已删除");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setActing(null);
    }
  }

  function openAdd() {
    setDraft({ ...EMPTY_DRAFT, subject: subjectsPresent[0] ?? "数学" });
    setAddError("");
    setAddOpen(true);
  }

  async function analyze() {
    if (!draft.question.trim()) {
      setAddError("请先填写题目内容");
      return;
    }
    setAnalyzing(true);
    setAddError("");
    try {
      const res = await api<{
        ok: boolean;
        result: { errorReason: string; analysis: string; knowledgePoints: string[]; variant: MistakeVariant | null };
      }>("/api/mistakes/analyze", {
        json: {
          subject: draft.subject,
          question: draft.question.trim(),
          myAnswer: draft.myAnswer.trim(),
          correctAnswer: draft.correctAnswer.trim(),
        },
      });
      const r = res.result;
      setDraft((d) => ({
        ...d,
        errorReason: ERROR_REASONS.includes(r.errorReason as (typeof ERROR_REASONS)[number]) ? r.errorReason : d.errorReason || "其他",
        analysis: r.analysis || d.analysis,
        knowledgePoints: r.knowledgePoints?.length ? r.knowledgePoints.join("、") : d.knowledgePoints,
        variant: r.variant ?? d.variant,
      }));
    } catch (e) {
      setAddError((e as Error).message);
    } finally {
      setAnalyzing(false);
    }
  }

  async function saveMistake(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.question.trim()) {
      setAddError("请填写题目内容");
      return;
    }
    setSaving(true);
    setAddError("");
    try {
      await api("/api/mistakes", {
        json: {
          subject: draft.subject,
          question: draft.question.trim(),
          myAnswer: draft.myAnswer.trim(),
          correctAnswer: draft.correctAnswer.trim(),
          analysis: draft.analysis.trim(),
          errorReason: draft.errorReason,
          knowledgePoints: parseKPs(draft.knowledgePoints),
          variant: draft.variant,
        },
      });
      setAddOpen(false);
      await load();
      setMsg("错题已录入，建议今天就完成第一次复习。");
      setTab("all");
    } catch (err) {
      setAddError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  if (!mistakes) {
    if (error) {
      return (
        <div className="mx-auto max-w-lg py-16">
          <ErrorBanner message={error} />
        </div>
      );
    }
    return <LoadingBlock label="正在加载错题本…" />;
  }

  const tabs: { key: Tab; label: string; count: number }[] = [
    { key: "due", label: "待复习", count: dueList.length },
    { key: "all", label: "全部", count: all.length },
    { key: "mastered", label: "已掌握", count: masteredList.length },
  ];

  return (
    <div>
      <PageHeader
        title="错题本"
        desc="AI 帮你诊断错因、生成变式题，并按遗忘曲线安排复习，把「错过的」变成「掌握的」"
        action={
          <button type="button" onClick={openAdd} className={btnPrimary}>
            <Plus size={16} />
            录入错题
          </button>
        }
      />

      {msg && (
        <div className="mb-4">
          <SuccessBanner message={msg} />
        </div>
      )}
      {error && (
        <div className="mb-4">
          <ErrorBanner message={error} />
        </div>
      )}

      {/* 筛选 */}
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex w-fit rounded-2xl border border-slate-200 bg-white p-1 shadow-sm">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`cursor-pointer rounded-xl px-3.5 py-1.5 text-sm transition ${
                tab === t.key ? "bg-indigo-600 font-medium text-white shadow-sm" : "text-slate-600 hover:text-indigo-600"
              }`}
            >
              {t.label}
              <span className={`ml-1.5 text-xs ${tab === t.key ? "text-indigo-100" : "text-slate-400"}`}>{t.count}</span>
            </button>
          ))}
        </div>
        {subjectsPresent.length > 1 && (
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setSubjectFilter(null)}
              className={`cursor-pointer rounded-full px-2.5 py-1 text-xs transition ${
                subjectFilter === null ? "bg-indigo-50 font-medium text-indigo-700" : "bg-white text-slate-500 hover:text-indigo-600"
              }`}
            >
              全部科目
            </button>
            {subjectsPresent.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSubjectFilter(s)}
                className={`cursor-pointer rounded-full px-2.5 py-1 text-xs transition ${
                  subjectFilter === s ? "bg-indigo-50 font-medium text-indigo-700" : "bg-white text-slate-500 hover:text-indigo-600"
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* 列表 */}
      {shown.length === 0 ? (
        <EmptyState
          icon={<NotebookPen size={24} />}
          title={
            tab === "due"
              ? all.length === 0
                ? "错题本还是空的"
                : "今天没有需要复习的错题"
              : tab === "mastered"
                ? "还没有已掌握的错题"
                : "暂无错题"
          }
          desc={
            tab === "due"
              ? all.length === 0
                ? "把做错的题录进来，AI 会自动分析错因、总结知识点并生成一道变式题，之后按遗忘曲线提醒你复习。"
                : "去「全部」里看看其他错题，或者做一组测验检验一下最近的学习成果。"
              : "坚持复习，让每一道错题都变成已掌握。"
          }
          action={
            tab !== "due" || all.length === 0 ? (
              <button type="button" onClick={openAdd} className={btnPrimary}>
                <Plus size={16} />
                录入错题
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {shown.map((m) => {
            const due = isDue(m, today);
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => openDetail(m)}
                className={`${cardCls} group cursor-pointer p-4 text-left transition hover:-translate-y-0.5 hover:border-indigo-200 hover:shadow-md hover:shadow-indigo-50`}
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <SubjectBadge subject={m.subject} />
                  {m.errorReason && (
                    <span className="rounded-md bg-rose-50 px-1.5 py-0.5 text-[11px] font-medium text-rose-600">{m.errorReason}</span>
                  )}
                  {m.mastered ? (
                    <span className="inline-flex items-center gap-0.5 rounded-md bg-emerald-50 px-1.5 py-0.5 text-[11px] font-medium text-emerald-600">
                      <Check size={11} strokeWidth={3} />
                      已掌握
                    </span>
                  ) : due ? (
                    <span className="rounded-md bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-600">今日待复习</span>
                  ) : null}
                  <ChevronRight size={16} className="ml-auto text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-indigo-500" />
                </div>
                <p className="mt-2.5 line-clamp-2 text-sm font-medium leading-relaxed text-slate-800">{m.question}</p>
                {m.knowledgePoints.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {m.knowledgePoints.slice(0, 3).map((kp) => (
                      <span key={kp} className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-500">
                        {kp}
                      </span>
                    ))}
                  </div>
                )}
                <div className="mt-3.5 flex items-center justify-between border-t border-slate-100 pt-3 text-[11px] text-slate-400">
                  <span className="inline-flex items-center gap-1.5">
                    <LevelPips level={m.level} mastered={m.mastered} />
                    <span>复习 {m.reviewCount} 次</span>
                  </span>
                  <span className={`inline-flex items-center gap-1 ${due ? "font-medium text-amber-600" : ""}`}>
                    <Clock size={11} />
                    {reviewLabel(m, today)}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* 错题详情弹窗 */}
      <Modal open={!!detail} onClose={() => setDetailId(null)} title="错题详情" wide>
        {detail && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              <SubjectBadge subject={detail.subject} />
              {detail.errorReason && <span className="rounded-md bg-rose-50 px-2 py-0.5 text-xs font-medium text-rose-600">{detail.errorReason}</span>}
              {detail.mastered ? (
                <span className="inline-flex items-center gap-0.5 rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-600">
                  <Check size={12} strokeWidth={3} />
                  已掌握
                </span>
              ) : isDue(detail, today) ? (
                <span className="rounded-md bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-600">今日待复习</span>
              ) : null}
              <span className="ml-auto text-xs text-slate-400">录入于 {formatMD(detail.createdAt.slice(0, 10))}</span>
            </div>

            <div>
              <div className="mb-1.5 text-xs font-semibold text-slate-400">题目</div>
              <div className="whitespace-pre-wrap text-sm font-medium leading-relaxed text-slate-900">{detail.question}</div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-rose-200 bg-rose-50/70 px-3.5 py-3">
                <div className="text-xs font-semibold text-rose-500">我的答案</div>
                <div className="mt-1 whitespace-pre-wrap text-sm text-rose-800">{detail.myAnswer || "（未填写）"}</div>
              </div>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-3">
                <div className="text-xs font-semibold text-emerald-600">正确答案</div>
                <div className="mt-1 whitespace-pre-wrap text-sm text-emerald-800">{detail.correctAnswer || "（未填写）"}</div>
              </div>
            </div>

            {detail.analysis && (
              <div>
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-slate-400">AI 错因分析</div>
                  <AIGeneratedNote />
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-3">
                  <Markdown>{detail.analysis}</Markdown>
                </div>
              </div>
            )}

            {detail.knowledgePoints.length > 0 && (
              <div>
                <div className="mb-1.5 text-xs font-semibold text-slate-400">涉及知识点</div>
                <div className="flex flex-wrap gap-1.5">
                  {detail.knowledgePoints.map((kp) => (
                    <span key={kp} className="rounded-full border border-indigo-100 bg-indigo-50/70 px-2.5 py-1 text-xs font-medium text-indigo-700">
                      {kp}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {detail.variant && (
              <div className="rounded-2xl border border-violet-200 bg-violet-50/50 p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-violet-700">
                    <Sparkles size={14} />
                    变式练习题（举一反三）
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowVariant((v) => !v)}
                    className="cursor-pointer text-xs font-medium text-violet-600 hover:text-violet-800"
                  >
                    {showVariant ? "隐藏答案" : "查看答案"}
                  </button>
                </div>
                <div className="mt-2.5 whitespace-pre-wrap text-sm leading-relaxed text-slate-800">{detail.variant.stem}</div>
                {showVariant && (
                  <div className="mt-3 rounded-xl border border-violet-200 bg-white px-3.5 py-3 text-sm text-slate-700">
                    <span className="font-semibold text-violet-700">参考答案：</span>
                    <span className="whitespace-pre-wrap">{detail.variant.answer}</span>
                  </div>
                )}
                <div className="mt-3">
                  <AIGeneratedNote text="变式练习题与参考答案由 AI 生成，仅供参考" className="text-violet-500/80" />
                </div>
              </div>
            )}

            <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="text-xs font-medium text-slate-500">掌握程度</span>
                  <LevelPips level={detail.level} mastered={detail.mastered} />
                  <span className="text-xs text-slate-400">Lv.{Math.min(detail.level, 6)} / 6</span>
                </div>
                <span className={`text-xs ${isDue(detail, today) ? "font-medium text-amber-600" : "text-slate-500"}`}>
                  累计复习 {detail.reviewCount} 次 · {reviewLabel(detail, today)}
                </span>
              </div>
              <p className="mt-2 text-[11px] leading-relaxed text-slate-400">
                复习间隔会随掌握程度逐步拉长（1 → 2 → 4 → 7 → 15 → 30 天），连续记住 6 次即可标记为已掌握。
              </p>
            </div>

            {detailMsg && (
              <div className="rounded-xl border border-indigo-100 bg-indigo-50/70 px-4 py-2.5 text-sm text-indigo-700">{detailMsg}</div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
              <button type="button" onClick={() => removeMistake(detail)} disabled={acting !== null} className={btnDanger}>
                {acting === "delete" ? <Spinner className="h-3.5 w-3.5" /> : <Trash2 size={15} />}
                删除
              </button>
              <div className="flex flex-wrap gap-2">
                {detail.mastered ? (
                  <button type="button" onClick={() => act(detail, "unmaster")} disabled={acting !== null} className={btnSecondary}>
                    {acting === "unmaster" && <Spinner className="h-3.5 w-3.5" />}
                    取消已掌握
                  </button>
                ) : (
                  <>
                    <button type="button" onClick={() => act(detail, "review_fail")} disabled={acting !== null} className={btnSecondary}>
                      {acting === "review_fail" && <Spinner className="h-3.5 w-3.5" />}
                      还没掌握
                    </button>
                    <button type="button" onClick={() => act(detail, "review_ok")} disabled={acting !== null} className={btnPrimary}>
                      {acting === "review_ok" ? <Spinner /> : <Check size={16} />}
                      这次记住了
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* 录入错题弹窗 */}
      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="录入错题" wide>
        <form onSubmit={saveMistake} className="space-y-5">
          <div>
            <label className={labelCls}>科目</label>
            <div className="flex flex-wrap gap-2">
              {SUBJECTS.map((s) => (
                <button
                  type="button"
                  key={s}
                  onClick={() => setDraft((d) => ({ ...d, subject: s }))}
                  className={`cursor-pointer rounded-full border px-3 py-1.5 text-sm transition ${
                    draft.subject === s ? "border-indigo-500 bg-indigo-50 font-medium text-indigo-700" : "border-slate-200 bg-white text-slate-600 hover:border-indigo-300"
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className={labelCls} htmlFor="ms-question">
              题目内容 <span className="text-rose-500">*</span>
            </label>
            <textarea
              id="ms-question"
              rows={3}
              className={inputCls}
              value={draft.question}
              onChange={(e) => setDraft((d) => ({ ...d, question: e.target.value }))}
              placeholder="把做错的题目抄写或粘贴到这里，支持输入 LaTeX 公式，如 $f(x)=x^2-2x$"
              maxLength={2000}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className={labelCls} htmlFor="ms-my">
                我的错误答案 <span className="font-normal text-slate-400">（选填）</span>
              </label>
              <textarea
                id="ms-my"
                rows={2}
                className={inputCls}
                value={draft.myAnswer}
                onChange={(e) => setDraft((d) => ({ ...d, myAnswer: e.target.value }))}
                placeholder="当时是怎么答的？"
                maxLength={500}
              />
            </div>
            <div>
              <label className={labelCls} htmlFor="ms-correct">
                正确答案 <span className="font-normal text-slate-400">（选填）</span>
              </label>
              <textarea
                id="ms-correct"
                rows={2}
                className={inputCls}
                value={draft.correctAnswer}
                onChange={(e) => setDraft((d) => ({ ...d, correctAnswer: e.target.value }))}
                placeholder="正确答案或关键步骤"
                maxLength={500}
              />
            </div>
          </div>

          <div className="rounded-2xl border border-indigo-100 bg-indigo-50/50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-sm font-semibold text-slate-800">让 AI 帮你分析错因</div>
                <div className="mt-0.5 text-xs text-slate-500">自动判断错因、讲解正确思路、提炼知识点，并生成一道同类变式题</div>
              </div>
              <button type="button" onClick={analyze} disabled={analyzing || !draft.question.trim()} className={btnSoft}>
                {analyzing ? <Spinner /> : <Sparkles size={15} />}
                {analyzing ? "AI 分析中…" : draft.analysis ? "重新分析" : "AI 分析错因"}
              </button>
            </div>
            {draft.variant && (
              <div className="mt-3 rounded-xl border border-violet-200 bg-white px-3.5 py-2.5 text-xs text-violet-700">
                已生成变式题：{draft.variant.stem.length > 60 ? draft.variant.stem.slice(0, 60) + "…" : draft.variant.stem}
                <span className="text-slate-400">（保存后可在详情中查看答案）</span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className={labelCls} htmlFor="ms-reason">
                错误原因
              </label>
              <select
                id="ms-reason"
                className={inputCls}
                value={draft.errorReason}
                onChange={(e) => setDraft((d) => ({ ...d, errorReason: e.target.value }))}
              >
                <option value="">未选择</option>
                {ERROR_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls} htmlFor="ms-kp">
                知识点 <span className="font-normal text-slate-400">（用顿号或逗号分隔）</span>
              </label>
              <input
                id="ms-kp"
                className={inputCls}
                value={draft.knowledgePoints}
                onChange={(e) => setDraft((d) => ({ ...d, knowledgePoints: e.target.value }))}
                placeholder="例如：函数单调性、导数应用"
                maxLength={200}
              />
            </div>
          </div>

          <div>
            <label className={labelCls} htmlFor="ms-analysis">
              错因分析 / 正确思路 <span className="font-normal text-slate-400">（选填，可点击上方让 AI 生成）</span>
            </label>
            <textarea
              id="ms-analysis"
              rows={4}
              className={inputCls}
              value={draft.analysis}
              onChange={(e) => setDraft((d) => ({ ...d, analysis: e.target.value }))}
              placeholder="这道题为什么错？正确的思路是什么？支持 Markdown 与 LaTeX 公式"
              maxLength={3000}
            />
          </div>

          {addError && <ErrorBanner message={addError} />}

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setAddOpen(false)} className={btnSecondary}>
              取消
            </button>
            <button type="submit" disabled={saving} className={btnPrimary}>
              {saving && <Spinner />}
              保存到错题本
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
