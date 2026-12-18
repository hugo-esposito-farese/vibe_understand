import { mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import type { QuizInputT, QuestionT } from "../shared/schema.js";
import type { AttemptResult, RepoRecord, RepoView, ScoreEntry, TreeNode } from "../shared/types.js";

/** Normalize a repo-relative path: no leading "./" or "/", no trailing "/". Root is "". */
export function normPath(p: string): string {
  return p.trim().replace(/^\.?\/+/, "").replace(/\/+$/, "");
}

export function slugify(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "repo";
}

/** Build the tree (root, every folder, every file) from a flat file list. */
export function buildTree(files: string[]): TreeNode[] {
  const nodes = new Map<string, TreeNode>();
  nodes.set("", { path: "", name: "", type: "dir" });
  for (const raw of files) {
    const file = normPath(raw);
    if (!file) continue;
    const parts = file.split("/");
    for (let i = 1; i < parts.length; i++) {
      const dir = parts.slice(0, i).join("/");
      if (!nodes.has(dir)) nodes.set(dir, { path: dir, name: parts[i - 1], type: "dir" });
    }
    nodes.set(file, { path: file, name: parts[parts.length - 1], type: "file" });
  }
  return [...nodes.values()].sort((a, b) => a.path.localeCompare(b.path));
}

export class ValidationError extends Error {}

export class Store {
  constructor(private dir: string) {
    mkdirSync(dir, { recursive: true });
  }

  private file(id: string) {
    return join(this.dir, `${slugify(id)}.json`);
  }

  get(id: string): RepoRecord | undefined {
    const f = this.file(id);
    if (!existsSync(f)) return undefined;
    return JSON.parse(readFileSync(f, "utf8")) as RepoRecord;
  }

  private put(repo: RepoRecord) {
    const f = this.file(repo.id);
    writeFileSync(f + ".tmp", JSON.stringify(repo, null, 2));
    renameSync(f + ".tmp", f);
  }

  list(): { id: string; name: string; quizzes: number }[] {
    return readdirSync(this.dir)
      .filter((f) => f.endsWith(".json"))
      .map((f) => this.get(f.replace(/\.json$/, "")))
      .filter((r): r is RepoRecord => !!r)
      .map((r) => ({ id: r.id, name: r.name, quizzes: Object.keys(r.quizzes).length }));
  }

  /** Create or refresh a repo's file list. Existing quizzes and attempts are kept. */
  registerRepo(input: { name: string; commit: string; files: string[]; url?: string }): RepoRecord {
    const id = slugify(input.name);
    const files = [...new Set(input.files.map(normPath).filter(Boolean))].sort();
    if (files.length === 0) throw new ValidationError("The file list is empty.");
    const prev = this.get(id);
    const repo: RepoRecord = {
      id,
      name: input.name,
      url: input.url?.replace(/\.git$/, "") || prev?.url,
      commit: input.commit,
      registeredAt: new Date().toISOString(),
      files,
      quizzes: prev?.quizzes ?? {},
      attempts: prev?.attempts ?? [],
    };
    this.put(repo);
    return repo;
  }

  /** Validate a quiz against the registered tree, then store it (replacing any previous quiz for that path). */
  saveQuiz(input: QuizInputT): { path: string; questions: number } {
    const repo = this.get(input.repo_id);
    if (!repo) throw new ValidationError(`Unknown repo "${input.repo_id}". Call vu_register_repo first.`);
    const known = new Set(buildTree(repo.files).map((n) => n.path));
    const path = normPath(input.path);
    if (!known.has(path)) throw new ValidationError(`"${input.path}" is not in the registered tree.`);

    const errors: string[] = [];
    const questions: QuestionT[] = input.questions.map((q, i) => {
      const id = q.id?.trim() || `q${i + 1}`;
      const ids = q.choices.map((c) => c.id);
      if (new Set(ids).size !== ids.length) errors.push(`${id}: choice ids must be unique.`);
      if (!ids.includes(q.answer)) errors.push(`${id}: answer "${q.answer}" is not one of the choice ids.`);
      for (const e of q.evidence) {
        if (!known.has(normPath(e.path))) errors.push(`${id}: evidence path "${e.path}" is not in the registered tree.`);
      }
      if (q.angle === "what" && q.basis === "inferred") errors.push(`${id}: a "what" question must be provable from the repo, not inferred.`);
      return { ...q, id, evidence: q.evidence.map((e) => ({ ...e, path: normPath(e.path) })) };
    });
    const qids = questions.map((q) => q.id);
    if (new Set(qids).size !== qids.length) errors.push("Question ids must be unique.");
    if (errors.length) throw new ValidationError(errors.join("\n"));

    repo.quizzes[path] = { path, commit: input.commit, title: input.title, questions, savedAt: new Date().toISOString() };
    this.put(repo);
    return { path, questions: questions.length };
  }

  /** The product applies the score rule: compare answers with the stored keys. */
  recordAttempt(repoId: string, rawPath: string, answers: Record<string, string>): AttemptResult {
    const repo = this.get(repoId);
    if (!repo) throw new ValidationError(`Unknown repo "${repoId}".`);
    const path = normPath(rawPath);
    const quiz = repo.quizzes[path];
    if (!quiz) throw new ValidationError(`No quiz for "${rawPath}".`);
    const wrong = quiz.questions.filter((q) => answers[q.id] !== q.answer).map((q) => q.id);
    const result = { path, correct: quiz.questions.length - wrong.length, total: quiz.questions.length, wrong };
    repo.attempts.push({ path, at: new Date().toISOString(), answers, correct: result.correct, total: result.total });
    this.put(repo);
    return result;
  }

  view(repoId: string): RepoView | undefined {
    const repo = this.get(repoId);
    if (!repo) return undefined;
    const scores: Record<string, ScoreEntry> = {};
    for (const a of repo.attempts) scores[a.path] = { correct: a.correct, total: a.total, at: a.at };
    const quizPaths = Object.keys(repo.quizzes);
    return {
      id: repo.id,
      name: repo.name,
      url: repo.url,
      commit: repo.commit,
      nodes: buildTree(repo.files),
      quizzes: repo.quizzes,
      scores,
      overview: { quizzesTotal: quizPaths.length, quizzesTaken: quizPaths.filter((p) => scores[p]).length },
    };
  }

  /** Which folders/files have a quiz, for resuming generation. */
  status(repoId: string) {
    const repo = this.get(repoId);
    if (!repo) return undefined;
    const tree = buildTree(repo.files);
    const dirs = tree.filter((n) => n.type === "dir").map((n) => n.path);
    const done = Object.values(repo.quizzes).map((q) => ({ path: q.path, stale: q.commit !== repo.commit }));
    const donePaths = new Set(done.map((d) => d.path));
    return { commit: repo.commit, done, foldersWithoutQuiz: dirs.filter((d) => !donePaths.has(d)) };
  }
}
