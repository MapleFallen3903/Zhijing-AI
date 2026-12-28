import { all, get, run } from "./db";
import { addDays, nowISO, todayStr } from "./dates";
import { parseStrArray } from "./profile";
import type { Mistake, MistakeVariant } from "./types";

export const REVIEW_INTERVALS = [1, 2, 4, 7, 15, 30];
export const MAX_LEVEL = REVIEW_INTERVALS.length;

interface MistakeRow {
  id: number;
  subject: string;
  question: string;
  myAnswer: string;
  correctAnswer: string;
  analysis: string;
  errorReason: string;
  knowledgePoints: string;
  variant: string | null;
  level: number;
  reviewCount: number;
  nextReviewAt: string;
  mastered: number;
  createdAt: string;
}

export const MISTAKE_SELECT = `SELECT id, subject, question, my_answer AS myAnswer, correct_answer AS correctAnswer, analysis, error_reason AS errorReason, knowledge_points AS knowledgePoints, variant, level, review_count AS reviewCount, next_review_at AS nextReviewAt, mastered, created_at AS createdAt FROM mistakes`;

export function mapMistake(row: MistakeRow): Mistake {
  let variant: MistakeVariant | null = null;
  if (row.variant) {
    try {
      const v = JSON.parse(row.variant) as { stem?: unknown; answer?: unknown };
      if (v && typeof v.stem === "string" && v.stem.trim()) {
        variant = { stem: v.stem, answer: typeof v.answer === "string" ? v.answer : "" };
      }
    } catch {
      variant = null;
    }
  }
  return {
    id: row.id,
    subject: row.subject,
    question: row.question,
    myAnswer: row.myAnswer,
    correctAnswer: row.correctAnswer,
    analysis: row.analysis,
    errorReason: row.errorReason,
    knowledgePoints: parseStrArray(row.knowledgePoints),
    variant,
    level: row.level,
    reviewCount: row.reviewCount,
    nextReviewAt: row.nextReviewAt,
    mastered: !!row.mastered,
    createdAt: row.createdAt,
  };
}

export function getMistake(userId: number, id: number): Mistake | null {
  const row = get<MistakeRow>(`${MISTAKE_SELECT} WHERE id = ? AND user_id = ?`, id, userId);
  return row ? mapMistake(row) : null;
}

export function listMistakes(userId: number): Mistake[] {
  return all<MistakeRow>(`${MISTAKE_SELECT} WHERE user_id = ? ORDER BY created_at DESC, id DESC`, userId).map(mapMistake);
}

export interface CreateMistakeInput {
  subject: string;
  question: string;
  myAnswer?: string;
  correctAnswer?: string;
  analysis?: string;
  errorReason?: string;
  knowledgePoints?: string[];
  variant?: MistakeVariant | null;
}

export function createMistake(userId: number, input: CreateMistakeInput): number {
  const res = run(
    `INSERT INTO mistakes (user_id, subject, question, my_answer, correct_answer, analysis, error_reason, knowledge_points, variant, level, review_count, next_review_at, mastered, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, 0, ?)`,
    userId,
    input.subject,
    input.question,
    input.myAnswer ?? "",
    input.correctAnswer ?? "",
    input.analysis ?? "",
    input.errorReason ?? "",
    JSON.stringify(input.knowledgePoints ?? []),
    input.variant ? JSON.stringify(input.variant) : null,
    todayStr(),
    nowISO()
  );
  return res.lastInsertRowid;
}

/** 基于艾宾浩斯遗忘曲线的简化复习调度 */
export function nextReview(level: number, passed: boolean): { level: number; nextReviewAt: string; mastered: boolean } {
  const today = todayStr();
  if (!passed) return { level: 0, nextReviewAt: addDays(today, 1), mastered: false };
  const newLevel = Math.min(level + 1, MAX_LEVEL);
  const days = REVIEW_INTERVALS[Math.min(newLevel - 1, MAX_LEVEL - 1)];
  return { level: newLevel, nextReviewAt: addDays(today, days), mastered: newLevel >= MAX_LEVEL };
}
