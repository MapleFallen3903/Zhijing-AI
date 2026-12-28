import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BookOpen, Layers, MessageSquarePlus, Send, Sparkles, Square, Trash2 } from "lucide-react";
import { toast } from "@/components/liquid-glass/glass-toast";
import { GlassBadge, GlassButton, GlassTabs } from "@/components/liquid-glass";
import { GlassInput } from "@/components/liquid-glass/glass-input";
import { GlassSelect } from "@/components/liquid-glass/glass-select";
import { GlassSearch } from "@/components/liquid-glass/glass-search";
import { GlassDialog, GlassDialogContent, GlassDialogFooter, GlassDialogTitle } from "@/components/liquid-glass/glass-dialog";
import { api, streamChatMessage } from "@/lib/api";
import { SUBJECTS } from "@/lib/subjects";
import type { ChatMessage, ChatSession } from "@/lib/types";
import { ConfirmDialog, EmptyState, LoadingBlock, PageHeader, PANEL, SUBTLE, SubjectTag } from "@/components/ui";
import { Markdown } from "@/components/Markdown";

export function TutorScreen({ onNavigate }: { onNavigate: (route: string, params?: Record<string, unknown>) => void }) {
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"all" | "subject">("all");
  const [quickSubject, setQuickSubject] = useState<"general" | "math" | "english">("general");
  const [newOpen, setNewOpen] = useState(false);
  const [newSubject, setNewSubject] = useState<string>("通用");
  const [creating, setCreating] = useState(false);
  const [deleteId, setDeleteId] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await api<{ sessions: ChatSession[] }>("/api/chats");
      setSessions(res.sessions);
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
    const toItems = (list: ChatSession[]) =>
      list.map((s) => ({
        value: String(s.id),
        label: s.title,
        description: s.subject ? `${s.subject} · ${(s.lastMessage || "").slice(0, 24)}` : (s.lastMessage || "").slice(0, 30),
        keywords: [s.subject || "通用"],
      }));
    const subjects = Array.from(new Set(sessions.map((s) => s.subject).filter((x): x is string => Boolean(x)))).slice(0, 3);
    return [
      { value: "all", label: "全部", icon: <Layers />, items: toItems(sessions) },
      ...subjects.map((sub) => ({
        value: sub,
        label: sub,
        icon: <BookOpen />,
        items: toItems(sessions.filter((s) => s.subject === sub)),
      })),
    ];
  }, [sessions]);

  async function createSession(subject: string | null, openImmediately = true) {
    setCreating(true);
    try {
      const res = await api<{ ok: boolean; id: number }>("/api/chats", { method: "POST", body: { subject: subject || null } });
      setNewOpen(false);
      void load();
      if (openImmediately) onNavigate("tutorChat", { id: res.id });
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setCreating(false);
    }
  }

  const visible = filter === "all" ? sessions : sessions.filter((s) => s.subject);

  return (
    <div className="space-y-4 px-4 pt-2 pb-6">
      <div className="flex items-center justify-between pt-2">
        <h1 className="font-art text-[28px]">AI 一对一辅导</h1>
        <GlassBadge>AI</GlassBadge>
      </div>

      <div className="rounded-3xl border border-black/[0.06] bg-[linear-gradient(135deg,rgba(50,145,255,0.14),rgba(129,140,248,0.14),rgba(52,211,153,0.12))] p-3 dark:border-white/10 dark:bg-[linear-gradient(135deg,rgba(50,145,255,0.22),rgba(129,140,248,0.2),rgba(16,185,129,0.16))]">
        <div className={`${PANEL} border-0 bg-white/88 p-4 dark:bg-[#141417]/88`}>
          <div className="mb-3 flex items-center gap-2 text-sm font-semibold">
            <Sparkles className="size-4 text-[#3291FF]" />
            开启一次新的答疑
          </div>
          <GlassTabs
            aria-label="新对话类型"
            options={[
              { value: "general", label: "全科综合" },
              { value: "math", label: "数学专项" },
              { value: "english", label: "英语专项" },
            ]}
            value={quickSubject}
            onValueChange={setQuickSubject}
            size="md"
            className="w-full"
          />
          <div className="mt-3 flex h-12 items-center gap-2">
            <GlassButton
              size="lg"
              material="tinted"
              className="min-w-0 flex-1 bg-[#3291FF] text-white"
              icon={<MessageSquarePlus />}
              iconPosition="start"
              disabled={creating}
              onClick={() => void createSession(quickSubject === "general" ? null : quickSubject === "math" ? "数学" : "英语")}
            >
              {creating ? "正在创建…" : "开始新对话"}
            </GlassButton>
            <GlassButton size="lg" onClick={() => setNewOpen(true)}>自选科目</GlassButton>
          </div>
        </div>
      </div>

      {sessions.length > 0 && (
        <div className="fine-grid rounded-3xl bg-[linear-gradient(120deg,rgba(56,150,255,0.16),rgba(167,139,250,0.18),rgba(52,211,153,0.16))] p-2.5 dark:bg-[linear-gradient(120deg,rgba(56,150,255,0.24),rgba(167,139,250,0.24),rgba(52,211,153,0.2))]">
          <GlassSearch
            label="搜索对话"
            placeholder="搜索历史对话或知识点…"
            layers={searchLayers}
            surface="liquid"
            layersAfter={1200}
            empty="没有找到相关对话"
            onAction={(item) => onNavigate("tutorChat", { id: Number(item.value) })}
            className="w-full"
          />
        </div>
      )}

      <div>
        <div className="mb-3 flex h-10 items-center justify-between">
          <h2 className="font-art text-lg">最近对话</h2>
          <div className="w-40">
            <GlassTabs
              aria-label="对话筛选"
              options={[
                { value: "all", label: "全部" },
                { value: "subject", label: "分科" },
              ]}
              value={filter}
              onValueChange={setFilter}
              size="md"
              className="w-full"
            />
          </div>
        </div>

        {loading ? (
          <LoadingBlock />
        ) : visible.length === 0 ? (
          <EmptyState
            icon={<MessageSquarePlus className="size-5" />}
            title="还没有对话记录"
            description="选择上方任一答疑模式，向 AI 老师提出你的第一个问题"
          />
        ) : (
          <div className="space-y-2.5">
            {visible.map((s) => (
              <div key={s.id} className={`${PANEL} flex items-center gap-3 p-4`}>
                <button
                  type="button"
                  className="min-w-0 flex-1 text-left"
                  onClick={() => onNavigate("tutorChat", { id: s.id })}
                >
                  <div className="flex items-center gap-2">
                    <span className="truncate text-[15px] font-semibold">{s.title}</span>
                    {s.subject && <SubjectTag subject={s.subject} small />}
                  </div>
                  {s.lastMessage && <p className={`mt-1.5 line-clamp-1 text-xs ${SUBTLE}`}>{s.lastMessage}</p>}
                </button>
                <GlassButton
                  size="md"
                  icon={<Trash2 />}
                  className="w-10 !px-0"
                  aria-label={`删除对话 ${s.title}`}
                  onClick={() => setDeleteId(s.id)}
                />
              </div>
            ))}
          </div>
        )}
      </div>

      <GlassDialog open={newOpen} onOpenChange={setNewOpen}>
        <GlassDialogContent>
          <GlassDialogTitle>新建答疑对话</GlassDialogTitle>
          <div className="space-y-4">
            <GlassSelect
              label="选择辅导科目"
              options={[{ value: "通用", label: "全科综合" }, ...SUBJECTS.map((s) => ({ value: s, label: s }))]}
              value={newSubject}
              onValueChange={(v) => v && setNewSubject(v)}
              className="w-full"
            />
          </div>
          <GlassDialogFooter stack={false}>
            <GlassButton size="lg" material="tinted" className="bg-black/[0.07] text-[#0b0b0c] dark:bg-white/12 dark:text-white" onClick={() => setNewOpen(false)}>
              取消
            </GlassButton>
            <GlassButton size="lg" material="tinted" className="bg-[#3291FF] text-white" disabled={creating} onClick={() => void createSession(newSubject === "通用" ? null : newSubject)}>
              开始对话
            </GlassButton>
          </GlassDialogFooter>
        </GlassDialogContent>
      </GlassDialog>

      <ConfirmDialog
        open={deleteId !== null}
        onOpenChange={(o) => { if (!o) setDeleteId(null); }}
        title="删除这段对话？"
        description="删除后聊天记录不可恢复。"
        confirmText="删除"
        danger
        onConfirm={async () => {
          if (deleteId === null) return;
          await api(`/api/chats/${deleteId}`, { method: "DELETE" });
          toast.success("对话已删除");
          setDeleteId(null);
          void load();
        }}
      />
    </div>
  );
}

export function TutorChatScreen({ id, onBack }: { id: number; onBack: () => void }) {
  const [title, setTitle] = useState("AI 辅导");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [loading, setLoading] = useState(true);
  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const suggested = [
    "帮我梳理一下导数单调性的判断方法",
    "给我出一道英语定语从句的例题并讲解",
    "牛顿第二定律受力分析容易错在哪里？",
  ];

  const refresh = useCallback(async () => {
    try {
      const res = await api<{ session: ChatSession; messages: ChatMessage[] }>(`/api/chats/${id}`);
      setTitle(res.session.title || "AI 辅导");
      setMessages(res.messages);
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void refresh();
    return () => abortRef.current?.abort();
  }, [refresh]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages]);

  async function send(text?: string) {
    const content = (text ?? input).trim();
    if (!content || streaming) return;
    setInput("");
    setStreaming(true);
    const tempId = -Date.now();
    setMessages((prev) => [
      ...prev,
      { id: tempId, role: "user", content, createdAt: new Date().toISOString() },
      { id: tempId - 1, role: "assistant", content: "", createdAt: new Date().toISOString() },
    ]);
    const ac = new AbortController();
    abortRef.current = ac;
    try {
      await streamChatMessage(id, content, {
        signal: ac.signal,
        onDelta: (_delta, full) => {
          setMessages((prev) => prev.map((m) => (m.id === tempId - 1 ? { ...m, content: full } : m)));
        },
      });
      await refresh();
    } catch (e) {
      if ((e as Error)?.name !== "AbortError") {
        toast((e as Error).message || "发送失败");
      }
      await refresh();
    } finally {
      setStreaming(false);
      abortRef.current = null;
    }
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <PageHeader title={title} onBack={onBack} right={<GlassBadge>AI</GlassBadge>} />
      <div className="mx-auto w-full max-w-3xl flex-1 space-y-3 px-4 pt-4 pb-36">
        {loading ? (
          <LoadingBlock label="正在载入对话…" />
        ) : (
          <>
            {messages.length === 0 && (
              <div className={`${PANEL} p-4`}>
                <div className="font-art text-base">今天想弄懂哪道题或哪个知识点？</div>
                <div className="mt-3 flex flex-col items-stretch gap-2">
                  {suggested.map((s) => (
                    <GlassButton key={s} size="md" material="tinted" className="w-full justify-start text-left" onClick={() => void send(s)}>
                      {s}
                    </GlassButton>
                  ))}
                </div>
              </div>
            )}
            {messages.map((m, idx) =>
              m.role === "user" ? (
                <div key={m.id} className="flex justify-end">
                  <div className="max-w-[85%] rounded-3xl rounded-br-lg bg-[#3291FF] px-4 py-2.5 text-[15px] leading-relaxed text-white">
                    <p className="whitespace-pre-wrap break-words">{m.content}</p>
                  </div>
                </div>
              ) : (
                <div key={m.id} className="flex justify-start">
                  <div className={`w-full max-w-[94%] ${PANEL} rounded-3xl rounded-bl-lg px-4 py-3`}>
                    {m.content ? (
                      <Markdown text={m.content} />
                    ) : streaming && idx === messages.length - 1 ? (
                      <div className={`flex items-center gap-2 py-1 text-xs ${SUBTLE}`}>
                        <span className="size-3.5 animate-spin rounded-full border-2 border-[#3291FF]/25 border-t-[#3291FF]" />
                        AI 老师正在思考…
                      </div>
                    ) : null}
                  </div>
                </div>
              )
            )}
          </>
        )}
        <div ref={bottomRef} />
      </div>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-black/[0.07] bg-[#fbfbfc] px-3 pt-2.5 pb-chatbar-safe dark:border-white/10 dark:bg-[#08090a]">
        <div className="mx-auto flex h-12 max-w-3xl items-center gap-2">
          <div className="min-w-0 flex-1">
            <GlassInput
              size="lg"
              className="w-full"
              placeholder="输入你的问题…"
              value={input}
              onValueChange={setInput}
              clearLabel="清除"
              aria-label="输入问题"
              onKeyDown={(e) => {
                if (e.key === "Enter") void send();
              }}
            />
          </div>
          {streaming ? (
            <GlassButton
              size="lg"
              material="tinted"
              className="w-12 !px-0 bg-[#ef4444] text-white"
              icon={<Square />}
              aria-label="停止生成"
              onClick={() => abortRef.current?.abort()}
            />
          ) : (
            <GlassButton
              size="lg"
              material="tinted"
              className="w-12 !px-0 bg-[#3291FF] text-white"
              icon={<Send />}
              aria-label="发送问题"
              disabled={!input.trim()}
              onClick={() => void send()}
            />
          )}
        </div>
      </div>
    </div>
  );
}
