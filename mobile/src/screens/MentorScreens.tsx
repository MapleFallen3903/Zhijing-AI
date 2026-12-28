import { useCallback, useEffect, useState } from "react";
import { ChevronRight, Link2, Sparkles, UserCheck, Users } from "lucide-react";
import { toast } from "@/components/liquid-glass/glass-toast";
import { GlassActionButton, GlassBadge, GlassButton, GlassCounter } from "@/components/liquid-glass";
import { GlassInput } from "@/components/liquid-glass/glass-input";
import { api } from "@/lib/api";
import type { MentorNote, MentorStudentSummary } from "@/lib/types";
import { EmptyState, LoadingBlock, PageHeader, PANEL, PlainPill, SectionHead, SUBTLE, SubjectTag } from "@/components/ui";
import { SubjectMinutesBars, WeekBarChart } from "@/components/Charts";
import { Markdown } from "@/components/Markdown";
import { AmbientBackdrop } from "@/components/AmbientBackdrop";

export function MentorStudentsScreen({ onOpenStudent }: { onOpenStudent: (id: number) => void }) {
  const [students, setStudents] = useState<MentorStudentSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [code, setCode] = useState("");
  const [linkError, setLinkError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await api<{ students: MentorStudentSummary[] }>("/api/mentor/students");
      setStudents(res.students);
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function bindStudent() {
    setLinkError(null);
    if (!code.trim()) {
      setLinkError("请输入学生提供的邀请码");
      throw new Error("请输入学生提供的邀请码");
    }
    try {
      await api("/api/mentor/link", { method: "POST", body: { inviteCode: code.trim() } });
      setCode("");
      toast.success("学生绑定成功");
      void load();
    } catch (e) {
      setLinkError((e as Error).message);
      throw e;
    }
  }

  return (
    <div className="space-y-4 px-4 pt-2 pb-6">
      <div className="pt-2">
        <h1 className="font-art text-[28px]">我的学生</h1>
      </div>

      <AmbientBackdrop variant="sunset" className="rounded-3xl p-3">
        <div className={`${PANEL} relative z-10 space-y-3 rounded-[20px] p-4`}>
          <div className="flex items-center gap-2 font-art text-base">
            <Link2 className="size-4 text-[#3291FF]" />
            绑定学生账号
          </div>
          <div className="flex h-12 items-center gap-2">
            <div className="min-w-0 flex-1">
              <GlassInput size="lg" className="w-full" value={code} onValueChange={setCode} placeholder="输入 6 位邀请码" clearLabel="清除" autoCapitalize="characters" aria-label="邀请码" />
            </div>
            <GlassActionButton
              size="lg"
              material="tinted"
              className="bg-[#3291FF] text-white"
              pendingLabel="绑定中…"
              successLabel="已绑定"
              errorLabel="绑定失败"
              resetAfter={2200}
              onAction={bindStudent}
            >
              绑定
            </GlassActionButton>
          </div>
          {linkError && <p className="text-xs text-[#dc2626]">{linkError}</p>}
        </div>
      </AmbientBackdrop>

      {loading ? (
        <LoadingBlock />
      ) : students.length === 0 ? (
        <EmptyState icon={<Users className="size-5" />} title="还没有绑定学生" description="向学生获取其在「我的」页面展示的邀请码" />
      ) : (
        <div className="space-y-3">
          {students.map((s) => {
            const st = s.stats;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => onOpenStudent(s.id)}
                className={`${PANEL} block w-full p-4 text-left active:scale-[0.99] transition`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <span className="font-art grid size-11 place-items-center rounded-xl bg-[#3291FF]/12 text-lg text-[#3291FF]">
                      {s.displayName.slice(0, 1)}
                    </span>
                    <div>
                      <div className="font-art text-base">{s.displayName}</div>
                      <div className={`text-xs ${SUBTLE}`}>{s.grade || "高中"}</div>
                    </div>
                  </div>
                  <ChevronRight className={`size-4 ${SUBTLE}`} />
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2 border-t border-black/[0.06] pt-3 text-center dark:border-white/[0.08]">
                  <div>
                    <div className={`text-xs ${SUBTLE}`}>今日完成</div>
                    <div className="font-art mt-1 text-lg">{st.todayDone}/{st.todayTotal}</div>
                  </div>
                  <div>
                    <div className={`text-xs ${SUBTLE}`}>本周时长</div>
                    <div className="font-art mt-1 text-lg">{Math.round((st.weekMinutes / 60) * 10) / 10}h</div>
                  </div>
                  <div>
                    <div className={`text-xs ${SUBTLE}`}>待复习错题</div>
                    <div className="font-art mt-1 text-lg text-[#3291FF]"><GlassCounter value={st.mistakesDue} /></div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

interface StudentDetailShape {
  student: { id: number; displayName: string; grade: string | null; username: string };
  stats: MentorStudentSummary["stats"];
  reports: { id: number; weekStart: string; content: string; createdAt: string }[];
  quizHistory: { id: number; title: string; subject: string; score: number; submittedAt: string }[];
  adviceNotes: MentorNote[];
}

export function MentorStudentScreen({ id, onBack }: { id: number; onBack: () => void }) {
  const [detail, setDetail] = useState<StudentDetailShape | null>(null);
  const [loading, setLoading] = useState(true);
  const [adviceError, setAdviceError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await api<StudentDetailShape>(`/api/mentor/students/${id}`);
      setDetail(res);
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="min-h-dvh">
      <PageHeader
        title={detail?.student.displayName || "学生学情"}
        onBack={onBack}
        right={detail?.student.grade ? <PlainPill tone="blue">{detail.student.grade}</PlainPill> : undefined}
      />
      <div className="mx-auto max-w-3xl space-y-4 px-4 pt-4 pb-tabbar-safe">
        {loading || !detail ? (
          <LoadingBlock />
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3">
              <div className={`${PANEL} p-4`}>
                <div className={`text-xs ${SUBTLE}`}>今日完成</div>
                <div className="font-art mt-1 text-2xl">{detail.stats.todayDone} / {detail.stats.todayTotal}</div>
              </div>
              <div className={`${PANEL} p-4`}>
                <div className={`text-xs ${SUBTLE}`}>连续学习</div>
                <div className="font-art mt-1 text-2xl"><GlassCounter value={detail.stats.streak} /> 天</div>
              </div>
              <div className={`${PANEL} p-4`}>
                <div className={`text-xs ${SUBTLE}`}>本周任务完成率</div>
                <div className="font-art mt-1 text-2xl"><GlassCounter value={detail.stats.weekCompletion} />%</div>
              </div>
              <div className={`${PANEL} p-4`}>
                <div className={`text-xs ${SUBTLE}`}>测验均分</div>
                <div className="font-art mt-1 text-2xl">{detail.stats.quizAvg != null ? <GlassCounter value={Math.round(detail.stats.quizAvg)} /> : "—"}</div>
              </div>
            </div>

            <div className={`${PANEL} p-4`}>
              <SectionHead title="近 7 天学习时长" />
              <WeekBarChart data={detail.stats.last7} />
            </div>

            <div className={`${PANEL} p-4`}>
              <SectionHead title="近 7 天科目分布" />
              <SubjectMinutesBars items={detail.stats.subjectMinutes7} />
            </div>

            <AmbientBackdrop variant="sunset" className="rounded-[30px] p-3">
              <div className={`${PANEL} relative z-10 space-y-3 rounded-[22px] p-4`}>
                <div className="flex items-center justify-between">
                  <span className="font-art flex items-center gap-2 text-base">
                    <UserCheck className="size-4 text-[#3291FF]" />
                    AI 辅导建议
                  </span>
                  <GlassBadge>AI</GlassBadge>
                </div>
                {adviceError && <p className="text-xs text-[#dc2626]">{adviceError}</p>}
                <div className="flex justify-center">
                  <GlassActionButton
                    size="lg"
                    material="tinted"
                    className="bg-[#3291FF] text-white"
                    icon={<Sparkles />}
                    pendingLabel="正在分析学情并生成建议…"
                    successLabel="辅导建议已生成"
                    errorLabel="生成失败，点击重试"
                    resetAfter={2400}
                    onAction={async () => {
                      setAdviceError(null);
                      try {
                        const res = await api<{ ok: boolean; note: MentorNote }>(`/api/mentor/students/${id}/advice`, { method: "POST" });
                        setDetail((prev) => (prev ? { ...prev, adviceNotes: [res.note, ...prev.adviceNotes] } : prev));
                      } catch (e) {
                        setAdviceError((e as Error)?.message || "生成失败，请重试");
                        throw e;
                      }
                    }}
                  >
                    生成最新辅导建议
                  </GlassActionButton>
                </div>

                {detail.adviceNotes.length === 0 ? (
                  <p className={`py-2 text-center text-xs ${SUBTLE}`}>暂无辅导建议</p>
                ) : (
                  <div className="space-y-3 pt-1">
                    {detail.adviceNotes.map((note) => (
                      <div key={note.id} className="rounded-2xl bg-black/[0.03] p-3.5 dark:bg-white/[0.05]">
                        <div className={`mb-2 text-xs ${SUBTLE}`}>{note.createdAt?.slice(0, 16).replace("T", " ")}</div>
                        <Markdown text={note.content} />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </AmbientBackdrop>

            {detail.quizHistory.length > 0 && (
              <div className={`${PANEL} p-4`}>
                <SectionHead title="近期测验成绩" />
                <div className="space-y-2.5">
                  {detail.quizHistory.map((q) => (
                    <div key={q.id} className="flex items-center justify-between text-sm">
                      <div className="min-w-0">
                        <div className="truncate font-medium">{q.title}</div>
                        <div className="mt-1"><SubjectTag subject={q.subject} small /></div>
                      </div>
                      <PlainPill tone="blue">{q.score} 分</PlainPill>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {detail.reports.length > 0 && (
              <div className="space-y-3">
                <SectionHead title="学生周报" />
                {detail.reports.map((r) => (
                  <div key={r.id} className={`${PANEL} p-4`}>
                    <div className="font-art mb-2 text-sm">{r.weekStart} 起</div>
                    <Markdown text={r.content} />
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
