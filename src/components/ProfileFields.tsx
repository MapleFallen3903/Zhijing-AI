"use client";

import { SUBJECTS } from "@/lib/subjects";
import { chipCls, chipActiveCls, inputCls, labelCls } from "@/lib/styles";
import { addDays, fmtMinutes, todayStr } from "@/lib/dates";
import type { StudyProfile } from "@/lib/types";

export type ProfileDraft = StudyProfile;

export const DEFAULT_PROFILE: ProfileDraft = {
  subjects: ["语文", "数学", "英语"],
  weakSubjects: [],
  target: "",
  targetDate: null,
  dailyMinutes: 180,
  daysPerWeek: 6,
  notes: "",
};

const TARGET_SUGGESTIONS = ["夯实基础，养成习惯", "冲刺一本线", "数学提升 20 分", "期末考进年级前 100", "全力备战高考"];

export function ProfileFields({ value, onChange }: { value: ProfileDraft; onChange: (v: ProfileDraft) => void }) {
  const set = (patch: Partial<ProfileDraft>) => onChange({ ...value, ...patch });

  const toggleSubject = (s: string) => {
    const has = value.subjects.includes(s);
    const next = has ? value.subjects.filter((x) => x !== s) : [...value.subjects, s];
    const ordered = SUBJECTS.filter((x) => next.includes(x));
    set({ subjects: [...ordered], weakSubjects: value.weakSubjects.filter((x) => next.includes(x)) });
  };

  const toggleWeak = (s: string) => {
    const has = value.weakSubjects.includes(s);
    set({ weakSubjects: has ? value.weakSubjects.filter((x) => x !== s) : [...value.weakSubjects, s] });
  };

  const today = todayStr();

  return (
    <div className="space-y-6">
      <div>
        <label className={labelCls}>
          所学科目 <span className="font-normal text-slate-400">（必选，可多选）</span>
        </label>
        <div className="flex flex-wrap gap-2">
          {SUBJECTS.map((s) => {
            const active = value.subjects.includes(s);
            return (
              <button type="button" key={s} onClick={() => toggleSubject(s)} className={active ? chipActiveCls : chipCls}>
                {s}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <label className={labelCls}>
          薄弱科目 <span className="font-normal text-slate-400">（选填，计划会为薄弱科目分配更多时间）</span>
        </label>
        {value.subjects.length === 0 ? (
          <p className="text-sm text-slate-400">请先选择所学科目</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {value.subjects.map((s) => {
              const active = value.weakSubjects.includes(s);
              return (
                <button
                  type="button"
                  key={s}
                  onClick={() => toggleWeak(s)}
                  className={
                    active
                      ? "inline-flex cursor-pointer select-none items-center gap-1 rounded-full border border-rose-400 bg-rose-50 px-3 py-1.5 text-sm font-medium text-rose-600 transition"
                      : chipCls
                  }
                >
                  {s}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div>
        <label className={labelCls} htmlFor="pf-target">
          学习目标
        </label>
        <input
          id="pf-target"
          className={inputCls}
          value={value.target}
          onChange={(e) => set({ target: e.target.value })}
          placeholder="例如：数学提升 20 分，期末进年级前 100"
          maxLength={100}
        />
        <div className="mt-2 flex flex-wrap gap-2">
          {TARGET_SUGGESTIONS.map((t) => (
            <button
              type="button"
              key={t}
              onClick={() => set({ target: t })}
              className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-500 transition hover:bg-indigo-50 hover:text-indigo-600"
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      <div>
        <label className={labelCls} htmlFor="pf-date">
          目标日期 <span className="font-normal text-slate-400">（选填，如期末考、高考；留空默认规划 4 周）</span>
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <input
            id="pf-date"
            type="date"
            className={`${inputCls} w-auto`}
            min={addDays(today, 1)}
            value={value.targetDate ?? ""}
            onChange={(e) => set({ targetDate: e.target.value || null })}
          />
          {[
            { label: "1 个月后", days: 30 },
            { label: "3 个月后", days: 90 },
            { label: "6 个月后", days: 180 },
          ].map((o) => (
            <button
              type="button"
              key={o.days}
              onClick={() => set({ targetDate: addDays(today, o.days) })}
              className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-500 transition hover:bg-indigo-50 hover:text-indigo-600"
            >
              {o.label}
            </button>
          ))}
          {value.targetDate && (
            <button type="button" onClick={() => set({ targetDate: null })} className="text-xs text-slate-400 hover:text-slate-600">
              清除
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
        <div>
          <label className={labelCls}>
            每日可支配学习时间：<span className="text-indigo-600">{fmtMinutes(value.dailyMinutes)}</span>
          </label>
          <input
            type="range"
            min={60}
            max={480}
            step={15}
            value={value.dailyMinutes}
            onChange={(e) => set({ dailyMinutes: Number(e.target.value) })}
            className="w-full accent-indigo-600"
          />
          <div className="mt-1 flex justify-between text-[11px] text-slate-400">
            <span>1 小时</span>
            <span>8 小时</span>
          </div>
        </div>
        <div>
          <label className={labelCls}>
            每周学习天数：<span className="text-indigo-600">{value.daysPerWeek} 天</span>
          </label>
          <input
            type="range"
            min={1}
            max={7}
            step={1}
            value={value.daysPerWeek}
            onChange={(e) => set({ daysPerWeek: Number(e.target.value) })}
            className="w-full accent-indigo-600"
          />
          <div className="mt-1 flex justify-between text-[11px] text-slate-400">
            <span>1 天</span>
            <span>7 天</span>
          </div>
        </div>
      </div>

      <div>
        <label className={labelCls} htmlFor="pf-notes">
          补充说明 <span className="font-normal text-slate-400">（选填）</span>
        </label>
        <textarea
          id="pf-notes"
          rows={3}
          className={inputCls}
          value={value.notes}
          onChange={(e) => set({ notes: e.target.value })}
          placeholder="例如：周末只有上午有空；数学函数部分基础薄弱；希望每天留 20 分钟背英语单词……"
          maxLength={600}
        />
      </div>
    </div>
  );
}
