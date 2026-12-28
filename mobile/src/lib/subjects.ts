export const SUBJECTS = ["语文", "数学", "英语", "物理", "化学", "生物", "政治", "历史", "地理"] as const;
export type Subject = (typeof SUBJECTS)[number];

export const GRADES = ["高一", "高二", "高三"] as const;
export const ERROR_REASONS = ["概念不清", "审题不清", "计算失误", "思路错误", "方法不当", "记忆不牢", "其他"] as const;
export const QUIZ_DIFFICULTIES = ["基础", "进阶", "挑战", "混合"] as const;

export const SUBJECT_COLORS: Record<string, string> = {
  语文: "#f97316",
  数学: "#6366f1",
  英语: "#0ea5e9",
  物理: "#8b5cf6",
  化学: "#10b981",
  生物: "#84cc16",
  政治: "#ef4444",
  历史: "#d97706",
  地理: "#14b8a6",
};

export function subjectColor(subject: string): string {
  return SUBJECT_COLORS[subject] ?? "#64748b";
}

export const TASK_TYPE_INFO: Record<string, { label: string; color: string }> = {
  learn: { label: "新知学习", color: "#6366f1" },
  practice: { label: "练习巩固", color: "#0ea5e9" },
  review: { label: "复习回顾", color: "#10b981" },
  mistake: { label: "错题复盘", color: "#f59e0b" },
};

export function taskTypeLabel(type: string): string {
  return TASK_TYPE_INFO[type]?.label ?? "学习任务";
}

export const MOODS = [
  { value: 5, label: "状态极佳" },
  { value: 4, label: "状态不错" },
  { value: 3, label: "状态一般" },
  { value: 2, label: "有些疲惫" },
  { value: 1, label: "状态很差" },
] as const;
