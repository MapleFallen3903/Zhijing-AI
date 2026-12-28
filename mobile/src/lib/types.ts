export type Role = "student" | "mentor";

export interface SessionUser {
  id: number;
  username: string;
  displayName: string;
  role: Role;
  grade: string | null;
  inviteCode: string | null;
  isAdmin: boolean;
}

export interface StudyProfile {
  subjects: string[];
  weakSubjects: string[];
  target: string;
  targetDate: string | null;
  dailyMinutes: number;
  daysPerWeek: number;
  notes: string;
}

export interface PlanPhase {
  id: number;
  idx: number;
  title: string;
  startDate: string;
  endDate: string;
  focus: string;
  goals: string[];
}

export interface PlanTemplateTask {
  id: number;
  weekday: number;
  subject: string;
  title: string;
  description: string;
  durationMin: number;
  type: string;
}

export interface Plan {
  id: number;
  title: string;
  goal: string;
  overview: string;
  startDate: string;
  endDate: string;
  status: string;
  createdAt: string;
}

export interface Task {
  id: number;
  planId: number | null;
  date: string;
  subject: string;
  title: string;
  description: string;
  durationMin: number;
  type: string;
  status: "pending" | "done";
  completedAt: string | null;
}

export interface ChatSession {
  id: number;
  title: string;
  subject: string | null;
  createdAt: string;
  updatedAt: string;
  lastMessage?: string;
  messageCount?: number;
}

export interface ChatMessage {
  id: number;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
}

export interface MistakeVariant {
  stem: string;
  answer: string;
}

export interface Mistake {
  id: number;
  subject: string;
  question: string;
  myAnswer: string;
  correctAnswer: string;
  analysis: string;
  errorReason: string;
  knowledgePoints: string[];
  variant: MistakeVariant | null;
  level: number;
  reviewCount: number;
  nextReviewAt: string;
  mastered: boolean;
  createdAt: string;
}

export type QuizQuestionType = "single_choice" | "fill_blank" | "short_answer";

export interface QuizQuestion {
  type: QuizQuestionType;
  stem: string;
  options?: string[];
  answer: string;
  explanation: string;
  knowledgePoint: string;
  difficulty?: string;
}

export interface QuizGrade {
  correct: boolean | null;
  comment?: string;
}

export interface QuizResult {
  score: number;
  total: number;
  correctCount: number;
  overall: string;
  weakPoints: string[];
  suggestions: string[];
  grades: Record<string, QuizGrade>;
}

export interface Quiz {
  id: number;
  subject: string;
  title: string;
  scope: string;
  difficulty: string;
  questions: QuizQuestion[];
  status: "open" | "submitted";
  answers: Record<string, string> | null;
  result: QuizResult | null;
  score: number | null;
  createdAt: string;
  submittedAt: string | null;
}

export interface Report {
  id: number;
  weekStart: string;
  content: string;
  createdAt: string;
}

export interface MentorNote {
  id: number;
  content: string;
  createdAt: string;
}

export interface DayStat {
  date: string;
  label: string;
  minutes: number;
  done: number;
  planned: number;
}

export interface StatsOverview {
  date: string;
  hasProfile: boolean;
  profile: StudyProfile | null;
  targetDaysLeft: number | null;
  todayTotal: number;
  todayDone: number;
  todayMinutesPlanned: number;
  todayMinutesDone: number;
  todayTasks: Task[];
  checkin: { mood: number; note: string } | null;
  streak: number;
  last7: DayStat[];
  weekMinutes: number;
  weekCompletion: number;
  last7Done: number;
  last7Total: number;
  subjectMinutes7: { subject: string; minutes: number }[];
  subjectStats30: { subject: string; total: number; done: number; rate: number }[];
  mistakesTotal: number;
  mistakesDue: number;
  mistakesMastered: number;
  mistakesBySubject: { subject: string; count: number }[];
  topKnowledge: { name: string; count: number }[];
  dueMistakes: { id: number; subject: string; question: string; knowledgePoints: string[] }[];
  quizCount: number;
  quizAvg: number | null;
  recentQuizzes: { id: number; title: string; subject: string; score: number; submittedAt: string }[];
  reports: { id: number; weekStart: string; createdAt: string }[];
  recentScores: { label: string; score: number }[];
}

export interface MentorStudentSummary {
  id: number;
  displayName: string;
  grade: string | null;
  linkedAt: string;
  stats: StatsOverview;
}

export interface MentorStudentDetail {
  student: { id: number; displayName: string; grade: string | null; username: string };
  stats: StatsOverview;
  reports: Report[];
  quizHistory: { id: number; title: string; subject: string; score: number; submittedAt: string }[];
  adviceNotes: MentorNote[];
}

export interface AIConfigPublic {
  configured: boolean;
  baseUrl: string;
  model: string;
  apiKeyMasked: string;
  source: "db" | "env" | "none";
}
