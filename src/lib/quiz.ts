import type { QuizQuestion, QuizQuestionType } from "./types";

function cleanOption(s: string): string {
  return s
    .replace(/^\s*[A-DＡ-Ｄa-d][.．、:：)）]\s*/u, "")
    .trim();
}

const CHOICE_LETTERS = "ABCD";

export function normalizeQuizQuestions(raw: unknown): QuizQuestion[] {
  const arr = Array.isArray(raw) ? raw : [];
  const out: QuizQuestion[] = [];
  for (const item of arr) {
    if (!item || typeof item !== "object") continue;
    const q = item as Record<string, unknown>;
    const stem = typeof q.stem === "string" ? q.stem.trim() : typeof q.question === "string" ? q.question.trim() : "";
    if (!stem) continue;
    const explanation =
      typeof q.explanation === "string" ? q.explanation.trim() : typeof q.analysis === "string" ? q.analysis.trim() : "";
    const knowledgePoint =
      typeof q.knowledge_point === "string"
        ? q.knowledge_point.trim()
        : typeof q.knowledgePoint === "string"
        ? q.knowledgePoint.trim()
        : "";
    const difficulty = typeof q.difficulty === "string" ? q.difficulty.trim() : "";

    const typeRaw = String(q.type ?? "").toLowerCase();
    let type: QuizQuestionType =
      typeRaw.includes("choice") || typeRaw.includes("single") || typeRaw.includes("选择")
        ? "single_choice"
        : typeRaw.includes("fill") || typeRaw.includes("blank") || typeRaw.includes("填空")
        ? "fill_blank"
        : "short_answer";

    let options: string[] = [];
    if (Array.isArray(q.options)) {
      options = q.options.map((o) => cleanOption(String(o ?? ""))).filter(Boolean);
    }
    let answer = q.answer == null ? "" : String(q.answer).trim();

    if (type === "single_choice") {
      const letterMatch = answer.match(/^[A-Da-d]/);
      if (options.length >= 2 && letterMatch) {
        answer = answer[0].toUpperCase();
      } else if (options.length >= 2) {
        const idx = options.findIndex((o) => o === answer || (answer && (answer.includes(o) || o.includes(answer))));
        if (idx >= 0) answer = CHOICE_LETTERS[idx];
        else type = "short_answer";
      }
      if (options.length < 2 || !/^[A-D]$/.test(answer) || CHOICE_LETTERS.indexOf(answer) >= options.length) {
        type = "short_answer";
      }
    }
    if (!answer) continue;
    out.push({
      type,
      stem,
      ...(type === "single_choice" ? { options } : {}),
      answer,
      explanation,
      knowledgePoint,
      difficulty,
    });
  }
  return out.slice(0, 12);
}

export function normalizeAnswerText(s: string): string {
  return s
    .trim()
    .toLowerCase()
    .replace(/[\uFF01-\uFF5E]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
    .replace(/\s+/g, "")
    .replace(/[，。；：、,.;:!?！？"'“”‘’（）()【】\[\]{}<>《》]/g, "");
}

export function formatChoiceAnswer(question: QuizQuestion, letter: string): string {
  const up = letter.trim().toUpperCase().slice(0, 1);
  const idx = CHOICE_LETTERS.indexOf(up);
  if (idx < 0 || !question.options?.[idx]) return letter;
  return `${up}. ${question.options[idx]}`;
}

/** 客观题自动判定：correct=确定正确，wrong=确定错误，ai=需要 AI 判分 */
export function judgeObjective(question: QuizQuestion, studentAnswer: string): "correct" | "wrong" | "ai" {
  const ans = (studentAnswer ?? "").trim();
  if (!ans) return "wrong";
  if (question.type === "single_choice") {
    return ans.toUpperCase().slice(0, 1) === question.answer.toUpperCase() ? "correct" : "wrong";
  }
  if (question.type === "fill_blank") {
    const n = normalizeAnswerText(ans);
    const ref = normalizeAnswerText(question.answer);
    if (n === ref) return "correct";
    const alts = question.answer
      .split(/[\/／]|或/)
      .map((x) => normalizeAnswerText(x))
      .filter(Boolean);
    if (alts.includes(n)) return "correct";
    return "ai";
  }
  return "ai";
}

export function formatStudentChoice(question: QuizQuestion, studentAnswer: string): string {
  const up = (studentAnswer ?? "").trim().toUpperCase().slice(0, 1);
  if (question.type === "single_choice" && CHOICE_LETTERS.includes(up)) return formatChoiceAnswer(question, up);
  return studentAnswer;
}

export function formatReferenceAnswer(question: QuizQuestion): string {
  if (question.type === "single_choice") return formatChoiceAnswer(question, question.answer);
  return question.answer;
}
