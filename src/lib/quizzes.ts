import { get } from "./db";
import type { Quiz, QuizQuestion, QuizResult } from "./types";

export interface QuizRow {
  id: number;
  subject: string;
  title: string;
  scope: string;
  difficulty: string;
  questions: string;
  status: "open" | "submitted";
  answers: string | null;
  result: string | null;
  score: number | null;
  createdAt: string;
  submittedAt: string | null;
}

const QUIZ_SELECT = `SELECT id, subject, title, scope, difficulty, questions, status, answers, result, score, created_at AS createdAt, submitted_at AS submittedAt FROM quizzes`;

export function getQuizRow(id: number, userId: number): QuizRow | null {
  return get<QuizRow>(`${QUIZ_SELECT} WHERE id = ? AND user_id = ?`, id, userId) ?? null;
}

export function mapQuizRow(row: QuizRow): Quiz {
  let questions: QuizQuestion[] = [];
  let answers: Record<string, string> | null = null;
  let result: QuizResult | null = null;
  try {
    const q = JSON.parse(row.questions);
    if (Array.isArray(q)) questions = q as QuizQuestion[];
  } catch {
    questions = [];
  }
  if (row.answers) {
    try {
      answers = JSON.parse(row.answers) as Record<string, string>;
    } catch {
      answers = null;
    }
  }
  if (row.result) {
    try {
      result = JSON.parse(row.result) as QuizResult;
    } catch {
      result = null;
    }
  }
  return {
    id: row.id,
    subject: row.subject,
    title: row.title,
    scope: row.scope,
    difficulty: row.difficulty,
    questions,
    status: row.status,
    answers,
    result,
    score: row.score,
    createdAt: row.createdAt,
    submittedAt: row.submittedAt,
  };
}
