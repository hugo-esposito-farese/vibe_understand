import type { QuestionT } from "./schema.js";

export type NodeType = "dir" | "file";

export interface TreeNode {
  path: string; // "" = root
  name: string;
  type: NodeType;
}

export interface Quiz {
  path: string;
  commit: string;
  title?: string;
  questions: QuestionT[];
  savedAt: string;
}

export interface Attempt {
  path: string;
  at: string;
  answers: Record<string, string>;
  correct: number;
  total: number;
}

export interface RepoRecord {
  id: string;
  name: string;
  url?: string; // e.g. https://github.com/owner/repo
  commit: string;
  registeredAt: string;
  files: string[];
  quizzes: Record<string, Quiz>;
  attempts: Attempt[];
}

/** Latest attempt per quiz path. Paths without an attempt are "Non évalué". */
export interface ScoreEntry {
  correct: number;
  total: number;
  at: string;
}

export interface RepoView {
  id: string;
  name: string;
  url?: string;
  commit: string;
  nodes: TreeNode[];
  quizzes: Record<string, Quiz>;
  scores: Record<string, ScoreEntry>;
  /** Kept separate from the root quiz score on purpose (see CLAUDE.md). */
  overview: { quizzesTotal: number; quizzesTaken: number };
}

export interface AttemptResult {
  path: string;
  correct: number;
  total: number;
  wrong: string[]; // question ids to review
}
