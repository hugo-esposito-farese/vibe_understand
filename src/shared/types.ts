// Types partagés. Deux familles bien séparées :
// - les enregistrements internes (Quiz, Question, Evidence, Attempt) restent côté serveur ;
// - les modèles de vue (…View) sont les seules données envoyées au web et à la carte MCP.
// Aucun modèle de vue ne porte `goal`, la couverture, la clé ou le barème interne.

export type NodeKind = 'root' | 'directory' | 'file';
export type Format = 'single' | 'multi' | 'order' | 'match' | 'short';
export type EvidenceLabel = 'observed' | 'documented_rationale' | 'inference' | 'counterfactual';

export interface Scope {
  repoId: string;
  commitSha: string;
  kind: NodeKind;
  path: string; // '' pour la racine
}

// ---------- Interne ----------

export interface EvidenceRec {
  id: string;
  path: string;
  startLine: number;
  endLine: number;
  highlight?: [number, number];
  label: EvidenceLabel;
  lines: string[]; // extrait résolu par le serveur à la révision du quiz
}

export interface Choice { id: string; text: string }

export interface Criterion {
  id: string;
  idea: string;
  accept?: string[];
  reject?: string[];
  testPatterns?: string[]; // uniquement pour le correcteur de test de la fixture
}

export interface CorrectionRec {
  expectedAnswer: string;
  explanation: string;
  reasoningSteps?: string[];
  mistakes?: Record<string, string>; // optionId / itemId / 'default' → pourquoi c'est faux
  transferTitle?: string;
  transferNote: string;
  evidenceIds: string[]; // preuves montrées, la première est la preuve principale
}

export interface QuestionRec {
  id: string;
  conceptId: string;
  goal: 'what' | 'why';
  format: Format;
  difficulty: 1 | 2 | 3;
  prompt: string;
  instructions?: string;
  options?: Choice[]; // single, multi
  correct?: string[]; // single (1 id), multi (ensemble exact)
  items?: Choice[]; // order
  sequences?: string[][]; // order : séquences acceptées
  left?: Choice[]; // match
  right?: Choice[];
  pairs?: Record<string, string>;
  criteria?: Criterion[]; // short
  correction: CorrectionRec;
}

export interface QuizRec {
  id: string;
  userId: string;
  scope: Scope;
  quizVersion: number;
  simple: boolean;
  createdAt: string;
  source: 'claude' | 'fixture' | 'test';
  questions: QuestionRec[];
  evidence: EvidenceRec[];
}

export type Submission =
  | { format: 'single'; optionId: string }
  | { format: 'multi'; optionIds: string[] }
  | { format: 'order'; itemIds: string[] }
  | { format: 'match'; pairs: Record<string, string> }
  | { format: 'short'; text: string };

export interface AnswerRec {
  questionId: string;
  submissionId: string;
  submission: Submission | null; // null = saut confirmé
  skipped: boolean;
  status: 'graded' | 'pending';
  points?: number; // 0..1, jamais arrondi
  metCriteria?: string[];
  graderNote?: string;
  gradedBy?: 'rules' | 'claude' | 'test';
  submittedAt: string;
  gradedAt?: string;
}

export interface AttemptRec {
  id: string;
  userId: string;
  quizId: string;
  quizVersion: number;
  scope: Scope;
  kind: 'full' | 'targeted';
  questionIds: string[];
  presented: Record<string, string[]>; // ordre présenté des items (remise en ordre)
  index: number;
  phase: 'question' | 'feedback' | 'result';
  answers: Record<string, AnswerRec>;
  repeated: boolean;
  createdAt: string;
  finishedAt?: string;
  score?: number;
  correctCount?: number;
}

export interface ScoreRec {
  userId: string;
  repoId: string;
  kind: NodeKind;
  path: string;
  commitSha: string;
  score: number;
  attemptId: string;
  seq: number;
  finishedAt: string;
}

export interface PrepRec {
  id: string;
  userId: string;
  scope: Scope;
  status: 'pending' | 'ready' | 'not_ready';
  reason?: string;
  quizId?: string;
  createdAt: string;
}

// ---------- Vues ----------

export interface RepoView {
  repoId: string;
  owner: string;
  name: string;
  defaultBranch: string;
}

export type ScoreStatus =
  | { status: 'unassessed' }
  | { status: 'current'; value: number }
  | { status: 'previous_revision'; value: number };

export interface TreeRow {
  kind: NodeKind;
  path: string;
  name: string;
  depth: number;
  hasChildren: boolean;
  score: ScoreStatus;
  resumable: boolean;
}

export interface TreeView {
  repo: RepoView;
  branch: string;
  commitSha: string;
  rows: TreeRow[]; // racine + enfants des dossiers demandés
  partial: boolean;
}

export interface QuestionPublic {
  id: string;
  format: Format;
  prompt: string;
  instructions?: string;
  options?: Choice[];
  items?: Choice[];
  left?: Choice[];
  right?: Choice[];
}

export interface EvidenceView {
  path: string;
  startLine: number;
  endLine: number;
  highlight?: [number, number];
  lines: string[];
  url?: string;
  basis: 'code' | 'doc' | 'reasoning';
}

export interface FeedbackPublic {
  verdict: 'correct' | 'incorrect' | 'partial' | 'skipped';
  submission: Submission | null;
  givenText: string; // réponse donnée, lisible
  expectedText: string;
  explanation: string;
  reasoningSteps: string[];
  mistake?: string; // pourquoi la réponse donnée ne marche pas
  otherMistakes: { label: string; text: string }[];
  criteria?: { idea: string; met: boolean }[];
  metCount?: number;
  criteriaTotal?: number;
  graderNote?: string;
  transferTitle: string;
  transferNote: string;
  evidence: EvidenceView[];
}

export type AttemptView =
  | {
      screen: 'question' | 'grading' | 'feedback';
      attemptId: string;
      scope: { kind: NodeKind; path: string };
      index: number;
      total: number;
      notice?: string;
      question: QuestionPublic;
      draft?: Submission;
      feedback?: FeedbackPublic;
      isLast: boolean;
    }
  | {
      screen: 'result';
      attemptId: string;
      scope: { kind: NodeKind; path: string };
      score: number;
      correctCount?: number;
      total: number;
    };

export type StartView =
  | { screen: 'preparing'; prepId: string; scope: { kind: NodeKind; path: string }; status: 'pending' | 'not_ready'; reason?: string; ask: string; stale?: boolean }
  | AttemptView;
