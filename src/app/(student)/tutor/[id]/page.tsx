"use client";

import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Loader2, Send } from "lucide-react";
import { api } from "@/lib/client";
import type { ChatMessage } from "@/lib/types";
import { btnPrimaryIcon } from "@/lib/styles";
import { ErrorBanner, LoadingBlock, Spinner } from "@/components/ui";
import { LogoMark, SubjectBadge } from "@/components/Brand";
import Markdown from "@/components/Markdown";

interface ChatSessionInfo {
  id: number;
  title: string;
  subject: string | null;
  createdAt: string;
  updatedAt: string;
}

const SUBJECT_SUGGESTIONS: Record<string, string[]> = {
  数学: ["函数单调性怎么判断？", "帮我讲讲这道数列题", "解三角形的常用方法有哪些？"],
  英语: ["定语从句和同位语从句怎么区分？", "帮我批改这篇英语作文", "虚拟语气的用法总结一下"],
  物理: ["斜面上的受力分析怎么做？", "动量守恒和能量守恒怎么选？", "带电粒子在磁场中的运动怎么分析？"],
  化学: ["氧化还原反应怎么配平？", "化学平衡移动怎么判断？", "有机物的官能团反应总结一下"],
  生物: ["光合作用的过程帮我梳理一下", "遗传题的概率计算有什么技巧？", "细胞呼吸和光合作用的联系是什么？"],
  语文: ["帮我分析这首诗的意象和情感", "议论文的论证结构怎么搭建？", "文言文实词怎么高效积累？"],
  政治: ["如何用矛盾分析法分析材料题？", "帮我梳理经济生活的主观题答题框架"],
  历史: ["帮我梳理中国近代史的时间线", "历史材料题怎么提取有效信息？"],
  地理: ["洋流对地理环境的影响有哪些？", "气候类型的判断方法总结一下"],
};

const GENERAL_SUGGESTIONS = ["帮我梳理某一章的核心知识点", "这道题我没有思路，帮我一步步分析", "帮我制定今晚 2 小时的复习安排", "帮我总结这类题的通用解题方法"];

function suggestionsFor(subject: string | null): string[] {
  if (subject && SUBJECT_SUGGESTIONS[subject]) return SUBJECT_SUGGESTIONS[subject];
  return GENERAL_SUGGESTIONS;
}

function ReadableTime({ iso }: { iso: string }) {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return null;
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return <span>{`${hh}:${mm}`}</span>;
}

function ChatInner() {
  const params = useParams<{ id: string }>();
  const rawId = params.id;
  const id = Array.isArray(rawId) ? rawId[0] : rawId;
  const router = useRouter();
  const searchParams = useSearchParams();
  const qParam = searchParams.get("q");

  const [session, setSession] = useState<ChatSessionInfo | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [streamingText, setStreamingText] = useState<string | null>(null);

  const taRef = useRef<HTMLTextAreaElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const didAutoSend = useRef(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await api<{ session: ChatSessionInfo; messages: ChatMessage[] }>(`/api/chats/${id}`);
        if (cancelled) return;
        setSession(data.session);
        setMessages(data.messages);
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

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, streamingText]);

  const send = useCallback(
    async (raw: string) => {
      const content = raw.trim();
      if (!content || sending) return;
      setSending(true);
      setError("");
      setInput("");
      if (taRef.current) taRef.current.style.height = "auto";

      const tempId = -Date.now();
      setMessages((prev) => [...prev, { id: tempId, role: "user", content, createdAt: new Date().toISOString() }]);
      setStreamingText("");

      const rollback = () => {
        setMessages((prev) => prev.filter((m) => m.id !== tempId));
        setInput(content);
        setStreamingText(null);
        setSending(false);
      };

      try {
        const res = await fetch(`/api/chats/${id}/messages`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ content }),
        });

        if (!res.ok || !res.body) {
          let msg = `请求失败（${res.status}）`;
          try {
            const data = (await res.json()) as { error?: string };
            if (data?.error) msg = data.error;
          } catch {
            // 响应不是 JSON 时使用默认提示
          }
          setError(msg);
          rollback();
          return;
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let acc = "";
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          acc += decoder.decode(value, { stream: true });
          if (!acc.startsWith("[错误]")) setStreamingText(acc);
        }
        acc += decoder.decode();

        if (acc.trim().startsWith("[错误]")) {
          setError(acc.trim().replace(/^\[错误\]\s*/, "") || "AI 回复失败，请稍后重试");
          rollback();
          return;
        }

        const data = await api<{ session: ChatSessionInfo; messages: ChatMessage[] }>(`/api/chats/${id}`);
        setSession(data.session);
        setMessages(data.messages);
        setStreamingText(null);
        setSending(false);
      } catch (e) {
        setStreamingText(null);
        setError((e as Error).message || "发送失败，请检查网络后重试");
        try {
          const data = await api<{ session: ChatSessionInfo; messages: ChatMessage[] }>(`/api/chats/${id}`);
          setSession(data.session);
          setMessages(data.messages);
        } catch {
          rollback();
          return;
        }
        setSending(false);
      }
    },
    [id, sending]
  );

  // 从示例问题进入时自动发送
  useEffect(() => {
    if (loading || loadError || didAutoSend.current) return;
    didAutoSend.current = true;
    if (qParam && messages.length === 0 && !sending) {
      router.replace(`/tutor/${id}`);
      void send(qParam);
    }
  }, [loading, loadError, qParam, messages.length, sending, router, id, send]);

  function handleInput(e: React.ChangeEvent<HTMLTextAreaElement>) {
    setInput(e.target.value);
    const el = e.target;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void send(input);
    }
  }

  if (loading) return <LoadingBlock label="正在打开对话…" />;

  if (loadError) {
    return (
      <div className="mx-auto max-w-lg py-16">
        <ErrorBanner message={loadError} />
        <div className="mt-4 text-center">
          <Link href="/tutor" className="text-sm font-medium text-indigo-600 hover:text-indigo-700">
            ← 返回对话列表
          </Link>
        </div>
      </div>
    );
  }

  const suggestions = suggestionsFor(session?.subject ?? null);
  const showWelcome = messages.length === 0 && streamingText === null;

  return (
    <div className="flex h-[calc(100dvh-8rem)] min-h-[460px] flex-col lg:h-[calc(100vh-4rem)]">
      {/* 顶部栏 */}
      <div className="flex shrink-0 items-center gap-3 border-b border-slate-200/70 pb-3">
        <Link
          href="/tutor"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 transition hover:border-slate-300 hover:text-slate-800"
          aria-label="返回对话列表"
        >
          <ArrowLeft size={17} />
        </Link>
        <LogoMark className="h-9 w-9" iconSize={17} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h1 className="truncate text-sm font-semibold text-slate-900 sm:text-base">{session?.title || "AI 辅导"}</h1>
            {session?.subject ? (
              <SubjectBadge subject={session.subject} />
            ) : (
              <span className="shrink-0 rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-500">全科</span>
            )}
          </div>
          <p className="mt-0.5 text-[11px] text-slate-400">知径 AI 老师 · 回复由 AI 生成，仅供参考</p>
        </div>
      </div>

      {/* 消息区 */}
      <div className="scroll-thin flex-1 overflow-y-auto px-0.5 py-5">
        {showWelcome ? (
          <div className="mx-auto flex h-full max-w-xl flex-col items-center justify-center text-center">
            <LogoMark className="h-14 w-14 rounded-2xl" iconSize={26} />
            <h2 className="mt-4 text-lg font-bold text-slate-900">我是你的 AI 老师，想问点什么？</h2>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-slate-500">
              {session?.subject ? `可以问我任何${session.subject}问题：概念不理解、题目没思路、想对答案、想做专项提升都可以。` : "可以问我任何学科的问题：概念不理解、题目没思路、想对答案、想制定复习安排都可以。"}
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-2">
              {suggestions.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => void send(s)}
                  className="cursor-pointer rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-sm text-slate-600 transition hover:border-indigo-300 hover:bg-indigo-50/60 hover:text-indigo-700"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="mx-auto max-w-3xl space-y-6">
            {messages.map((m) =>
              m.role === "user" ? (
                <div key={m.id} className="flex justify-end">
                  <div className="max-w-[88%] sm:max-w-[80%]">
                    <div className="whitespace-pre-wrap rounded-2xl rounded-br-md bg-gradient-to-br from-indigo-600 to-violet-600 px-4 py-2.5 text-sm leading-relaxed text-white shadow-sm shadow-indigo-200">
                      {m.content}
                    </div>
                    <div className="mt-1 pr-1 text-right text-[11px] text-slate-400">
                      <ReadableTime iso={m.createdAt} />
                    </div>
                  </div>
                </div>
              ) : (
                <div key={m.id} className="flex gap-3">
                  <LogoMark className="mt-0.5 h-8 w-8 shrink-0" iconSize={15} />
                  <div className="min-w-0 flex-1">
                    <div className="mb-1 flex items-center gap-1.5 text-xs font-medium text-slate-500">
                      知径 AI 老师
                      <span className="rounded-md bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-500">AI 生成</span>
                    </div>
                    <div className="rounded-2xl rounded-tl-md border border-slate-200/70 bg-white px-4 py-3 shadow-sm shadow-slate-200/50">
                      <Markdown>{m.content}</Markdown>
                    </div>
                  </div>
                </div>
              )
            )}

            {streamingText !== null && (
              <div className="flex gap-3">
                <LogoMark className="mt-0.5 h-8 w-8 shrink-0" iconSize={15} />
                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex items-center gap-1.5 text-xs font-medium text-slate-500">
                    知径 AI 老师
                    <span className="rounded-md bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-500">AI 生成</span>
                  </div>
                  <div className="rounded-2xl rounded-tl-md border border-slate-200/70 bg-white px-4 py-3 shadow-sm shadow-slate-200/50">
                    {streamingText.length === 0 ? (
                      <div className="flex items-center gap-2 py-1 text-sm text-slate-400">
                        <Loader2 size={15} className="animate-spin text-indigo-500" />
                        正在思考…
                      </div>
                    ) : (
                      <>
                        <Markdown>{streamingText}</Markdown>
                        <span className="ml-0.5 inline-block h-4 w-1.5 animate-pulse rounded-sm bg-indigo-500 align-text-bottom" />
                      </>
                    )}
                  </div>
                </div>
              </div>
            )}
            <div ref={endRef} />
          </div>
        )}
      </div>

      {/* 输入区 */}
      <div className="shrink-0 pt-2">
        {error && (
          <div className="mb-2">
            <ErrorBanner message={error} />
          </div>
        )}
        <div className="rounded-2xl border border-slate-200 bg-white p-2 shadow-lg shadow-slate-200/60 transition focus-within:border-indigo-300 focus-within:ring-4 focus-within:ring-indigo-100">
          <div className="flex items-end gap-2">
            <textarea
              ref={taRef}
              rows={1}
              value={input}
              onChange={handleInput}
              onKeyDown={handleKeyDown}
              disabled={sending}
              placeholder={session?.subject ? `向 AI ${session.subject}老师提问…` : "输入你的问题，例如：这道数学题第二步为什么这样变形？"}
              className="scroll-thin max-h-40 min-h-[40px] flex-1 resize-none bg-transparent px-3 py-2 text-sm leading-relaxed text-slate-900 outline-none placeholder:text-slate-400 disabled:opacity-60"
            />
            <button
              type="button"
              onClick={() => void send(input)}
              disabled={sending || !input.trim()}
              aria-label="发送"
              className={btnPrimaryIcon}
            >
              {sending ? <Spinner /> : <Send size={17} />}
            </button>
          </div>
        </div>
        <p className="mt-2 text-center text-[11px] text-slate-400">
          Enter 发送，Shift + Enter 换行 · 回复由 AI 生成，仅供参考，重要结论请以教材和老师讲解为准
        </p>
      </div>
    </div>
  );
}

export default function TutorChatPage() {
  return (
    <Suspense fallback={<LoadingBlock label="正在打开对话…" />}>
      <ChatInner />
    </Suspense>
  );
}
