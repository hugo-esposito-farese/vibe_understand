import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Store, ValidationError, buildTree } from "./store.js";

const files = ["package.json", "src/server/index.ts", "src/ui/main.ts", "README.md"];
const fresh = () => new Store(mkdtempSync(join(tmpdir(), "vu-")));
const q = (over: Record<string, unknown> = {}) => ({
  angle: "what" as const,
  prompt: "What starts the server?",
  choices: [{ id: "a", text: "src/server/index.ts" }, { id: "b", text: "src/ui/main.ts" }],
  answer: "a",
  explanation: "index.ts calls app.listen.",
  evidence: [{ path: "src/server/index.ts" }],
  basis: "code" as const,
  ...over,
});

test("buildTree includes root, folders and files", () => {
  const paths = buildTree(files).map((n) => `${n.type}:${n.path}`);
  assert.ok(paths.includes("dir:"));
  assert.ok(paths.includes("dir:src"));
  assert.ok(paths.includes("dir:src/server"));
  assert.ok(paths.includes("file:src/ui/main.ts"));
});

test("saveQuiz accepts valid quizzes on root, folders and files", () => {
  const s = fresh();
  const { id } = s.registerRepo({ name: "Demo Repo", commit: "abc1234", files });
  assert.equal(id, "demo-repo");
  for (const path of ["", "src/", "src/server/index.ts"]) {
    s.saveQuiz({ repo_id: id, path, commit: "abc1234", questions: [q()] });
  }
  assert.deepEqual(Object.keys(s.view(id)!.quizzes).sort(), ["", "src", "src/server/index.ts"]);
});

test("saveQuiz rejects unknown paths, bad answers and inferred 'what' questions", () => {
  const s = fresh();
  const { id } = s.registerRepo({ name: "r", commit: "c", files });
  assert.throws(() => s.saveQuiz({ repo_id: id, path: "nope", commit: "c", questions: [q()] }), ValidationError);
  assert.throws(() => s.saveQuiz({ repo_id: id, path: "", commit: "c", questions: [q({ answer: "z" })] }), /not one of the choice ids/);
  assert.throws(() => s.saveQuiz({ repo_id: id, path: "", commit: "c", questions: [q({ evidence: [{ path: "ghost.ts" }] })] }), /evidence path/);
  assert.throws(() => s.saveQuiz({ repo_id: id, path: "", commit: "c", questions: [q({ basis: "inferred" })] }), /must be provable/);
});

test("the server computes the score and lists wrong answers", () => {
  const s = fresh();
  const { id } = s.registerRepo({ name: "r", commit: "c", files });
  s.saveQuiz({ repo_id: id, path: "", commit: "c", questions: [q(), q({ prompt: "second" })] });
  const r = s.recordAttempt(id, "", { q1: "a", q2: "b" });
  assert.deepEqual(r, { path: "", correct: 1, total: 2, wrong: ["q2"] });
  const v = s.view(id)!;
  assert.deepEqual(v.scores[""], { correct: 1, total: 2, at: v.scores[""].at });
  assert.deepEqual(v.overview, { quizzesTotal: 1, quizzesTaken: 1 });
});

test("re-registering keeps quizzes and attempts; status flags quizzes from an older commit", () => {
  const s = fresh();
  const { id } = s.registerRepo({ name: "r", commit: "old", files });
  s.saveQuiz({ repo_id: id, path: "src", commit: "old", questions: [q()] });
  s.recordAttempt(id, "src", { q1: "a" });
  s.registerRepo({ name: "r", commit: "new", files });
  const st = s.status(id)!;
  assert.deepEqual(st.done, [{ path: "src", stale: true }]);
  assert.ok(st.foldersWithoutQuiz.includes(""));
  assert.equal(s.view(id)!.scores["src"].correct, 1);
});
