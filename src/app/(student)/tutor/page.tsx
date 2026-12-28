"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ArrowRight, CircleAlert, MessageSquareText, Plus, Sparkles, Trash2 } from "lucide-react";
import { api, timeAgo } from "@/lib/client";
import type { ChatSession } from "@/lib/types";
import { SUBJECTS } from "@/lib/subjects";
import { btnPrimary, btnSecondary, cardCls } from "@/lib/styles";
import { EmptyState, ErrorBanner, LoadingBlock, Modal, PageHeader, Spinner } from "@/components/ui";
import { SubjectBadge } from "@/components/Brand";

const SAMPLE_QUESTIONS: { subject: string | null; text: string }[] = [
  { subject: "数学", text: "帮我梳理函数单调性的判断方法，并各举一个例子" },
  { subject: "英语", text: "定语从句和同位语从句总是搞混，怎么快速区分？" },
  { subject: "物理", text: "物体在斜面上运动时，受力分析应该怎么做？" },
  { subject: "化学", text: "氧化还原反应配平有什么通用技巧？" },
  { subject: null, text: "帮我制定今晚 2 小时的高效复习安排" },
];

export default function TutorPage() {
  const router = useRouter();
  const [sessions, setSessions] = useState<ChatSession[] | null>(null);
  const [config, setConfig] = useState<{ configured: boolean } | null>(null);
  const [error, setError] = useState("");
  const [newOpen, setNewOpen] = useState(false);
  const [newSubject, setNewSubject] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [creatingSample, setCreatingSample] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const load = useCallback(async () => {
    const [c, s] = await Promise.all([api<{ sessions: ChatSession[] }>("/api/chats"), api<{ configured: boolean }>("/api/ai/status")]);
    setSessions(c.sessions);
    setConfig(s);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [c, s] = await Promise.all([api<{ sessions: ChatSession[] }>("/api/chats"), api<{ configured: boolean }>("/api/ai/status")]);
        if (cancelled) return;
        setSessions(c.sessions);
        setConfig(s);
      } catch (e) {
        if (!cancelled) setError((e as Error).message);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function createChat(subject: string | null, firstQuestion?: string) {
    const res = await api<{ ok: boolean; id: number }>("/api/chats", { json: subject ? { subject } : {} });
    const q = firstQuestion ? `?q=${encodeURIComponent(firstQuestion)}` : "";
    router.push(`/tutor/${res.id}${q}`);
  }

  async function createFromModal() {
    setCreating(true);
    setError("");
    try {
      await createChat(newSubject);
    } catch (e) {
      setError((e as Error).message);
      setCreating(false);
    }
  }

  async function createFromSample(i: number, subject: string | null, text: string) {
    setCreatingSample(i);
    setError("");
    try {
      await createChat(subject, text);
    } catch (e) {
      setError((e as Error).message);
      setCreatingSample(null);
    }
  }

  async function removeSession(s: ChatSession) {
    if (!window.confirm(`确定删除对话「${s.title}」吗？删除后无法恢复。`)) return;
    setDeletingId(s.id);
    setError("");
    try {
      await api(`/api/chats/${s.id}`, { method: "DELETE" });
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setDeletingId(null);
    }
  }

  if (!sessions) {
    if (error) {
      return (
        <div className="mx-auto max-w-lg py-16">
          <ErrorBanner message={error} />
        </div>
      );
    }
    return <LoadingBlock label="正在加载对话列表…" />;
  }

  return (
    <div>
      <PageHeader
        title="AI 辅导"
        desc="全科 AI 老师在线答疑：讲思路、给过程、点易错，随时追问"
        action={
          <button type="button" onClick={() => { setNewSubject(null); setNewOpen(true); }} className={btnPrimary}>
            <Plus size={16} />
            新建对话
          </button>
        }
      />

      {config && !config.configured && (
        <div className="mb-5 flex flex-wrap items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <CircleAlert size={17} className="shrink-0" />
          <span>平台 AI 服务暂未就绪，暂时无法开始对话，请稍后再试或联系平台管理员。</span>
        </div>
      )}
      <div className="mb-5">
        <ErrorBanner message={error} />
      </div>

      {/* 示例问题 */}
      <div className={`${cardCls} mb-6 p-5`}>
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <Sparkles size={16} className="text-indigo-600" />
          不知道问什么？试试这些问题
        </div>
        <div className="mt-3.5 flex flex-wrap gap-2">
          {SAMPLE_QUESTIONS.map((q, i) => (
            <button
              key={q.text}
              type="button"
              onClick={() => createFromSample(i, q.subject, q.text)}
              disabled={creatingSample !== null}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-600 transition hover:border-indigo-300 hover:bg-indigo-50/50 hover:text-indigo-700 disabled:opacity-60"
            >
              {creatingSample === i ? <Spinner className="h-3.5 w-3.5" /> : q.subject ? <SubjectBadge subject={q.subject} /> : <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-500">全科</span>}
              {q.text}
            </button>
          ))}
        </div>
      </div>

      {/* 对话列表 */}
      {sessions.length === 0 ? (
        <EmptyState
          icon={<MessageSquareText size={24} />}
          title="还没有对话"
          desc="点击「新建对话」选择科目，或点上面的示例问题，AI 老师马上开始讲解。"
          action={
            <button type="button" onClick={() => setNewOpen(true)} className={btnPrimary}>
              <Plus size={16} />
              新建对话
            </button>
          }
        />
      ) : (
        <div className="space-y-3">
          <h2 className="text-sm font-semibold text-slate-700">历史对话（{sessions.length}）</h2>
          {sessions.map((s) => (
            <div key={s.id} className={`${cardCls} group flex items-center gap-3 p-4 transition hover:border-indigo-200 hover:shadow-md hover:shadow-indigo-50`}>
              <Link href={`/tutor/${s.id}`} className="flex min-w-0 flex-1 items-center gap-3.5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
                  <MessageSquareText size={18} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    {s.subject ? <SubjectBadge subject={s.subject} /> : <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-500">全科</span>}
                    <span className="truncate text-sm font-semibold text-slate-900">{s.title}</span>
                  </div>
                  <div className="mt-1 truncate text-xs text-slate-500">{s.lastMessage || "暂无消息"}</div>
                </div>
              </Link>
              <div className="flex shrink-0 flex-col items-end gap-1.5">
                <span className="text-[11px] text-slate-400">{timeAgo(s.updatedAt)}</span>
                <div className="flex items-center gap-1">
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-500">{s.messageCount ?? 0} 条</span>
                  <button
                    type="button"
                    onClick={() => removeSession(s)}
                    disabled={deletingId === s.id}
                    aria-label="删除对话"
                    className="rounded-lg p-1.5 text-slate-300 transition hover:bg-rose-50 hover:text-rose-500"
                  >
                    {deletingId === s.id ? <Spinner className="h-3.5 w-3.5" /> : <Trash2 size={15} />}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 新建对话弹窗 */}
      <Modal open={newOpen} onClose={() => setNewOpen(false)} title="新建对话">
        <p className="text-sm text-slate-500">选择想请教的科目（也可以选「全科」问任何问题）</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setNewSubject(null)}
            className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-sm transition ${
              newSubject === null ? "border-indigo-500 bg-indigo-50 font-medium text-indigo-700" : "border-slate-200 bg-white text-slate-600 hover:border-indigo-300"
            }`}
          >
            全科
          </button>
          {SUBJECTS.map((s) => (
            <button
              type="button"
              key={s}
              onClick={() => setNewSubject(s)}
              className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-sm transition ${
                newSubject === s ? "border-indigo-500 bg-indigo-50 font-medium text-indigo-700" : "border-slate-200 bg-white text-slate-600 hover:border-indigo-300"
              }`}
            >
              {s}
            </button>
          ))}
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={() => setNewOpen(false)} className={btnSecondary}>
            取消
          </button>
          <button type="button" onClick={createFromModal} disabled={creating} className={btnPrimary}>
            {creating ? <Spinner /> : <ArrowRight size={15} />}
            开始对话
          </button>
        </div>
      </Modal>
    </div>
  );
}
