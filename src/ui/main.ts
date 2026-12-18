import { App } from "@modelcontextprotocol/ext-apps";
import type { QuestionT } from "../shared/schema.js";
import type { AttemptResult, Quiz, RepoView, TreeNode } from "../shared/types.js";

/* ---------- Backend: the same UI runs as the website and as the Claude card ---------- */

interface Backend {
  reload(): Promise<RepoView>;
  submit(path: string, answers: Record<string, string>): Promise<AttemptResult>;
  openLink(url: string): void;
}

const inHost = window.parent !== window;
let mcp: App | undefined;

function webBackend(repoId: string): Backend {
  return {
    async reload() {
      const r = await fetch(`/api/repos/${encodeURIComponent(repoId)}`);
      if (!r.ok) throw new Error("Repo introuvable.");
      return r.json();
    },
    async submit(path, answers) {
      const r = await fetch(`/api/repos/${encodeURIComponent(repoId)}/attempts`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ path, answers }),
      });
      if (!r.ok) throw new Error((await r.json()).error ?? "Erreur");
      return r.json();
    },
    openLink: (url) => window.open(url, "_blank", "noopener"),
  };
}

function mcpBackend(app: App, repoId: string): Backend {
  const call = async (name: string, args: Record<string, unknown>) => {
    const res = await app.callServerTool({ name, arguments: args });
    if (res.isError) throw new Error(res.content?.map((c) => ("text" in c ? c.text : "")).join(" ") || "Erreur");
    return res.structuredContent as Record<string, unknown>;
  };
  return {
    reload: async () => (await call("vu_get_view", { repo_id: repoId })).view as RepoView,
    submit: async (path, answers) => (await call("vu_record_attempt", { repo_id: repoId, path, answers })).result as AttemptResult,
    openLink: (url) => void app.openLink({ url }),
  };
}

/* ---------- State ---------- */

type Screen =
  | { kind: "loading"; message?: string }
  | { kind: "error"; message: string }
  | { kind: "pick"; repos: { id: string; name: string; quizzes: number }[] }
  | { kind: "explore" }
  | { kind: "quiz"; path: string; index: number; answers: Record<string, string>; checked: boolean }
  | { kind: "result"; path: string; result: AttemptResult; answers: Record<string, string> };

let backend: Backend | undefined;
let view: RepoView | undefined;
let cwd = ""; // folder currently open in the tree
let screen: Screen = { kind: "loading" };
const root = document.getElementById("app")!;

function go(next: Screen) {
  screen = next;
  render();
}

/* ---------- Helpers ---------- */

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const label = (path: string) => (path === "" ? `${view!.name}/` : path);
const node = (path: string) => view!.nodes.find((n) => n.path === path);
const children = (dir: string) =>
  view!.nodes
    .filter((n) => n.path !== "" && parent(n.path) === dir)
    .sort((a, b) => (a.type === b.type ? a.name.localeCompare(b.name) : a.type === "dir" ? -1 : 1));
function parent(path: string) {
  const i = path.lastIndexOf("/");
  return i < 0 ? "" : path.slice(0, i);
}

function scoreHtml(path: string) {
  const s = view!.scores[path];
  if (!view!.quizzes[path]) return `<span class="score none">—</span>`;
  if (!s) return `<span class="score none">Non évalué</span>`;
  return `<span class="score">${Math.round((100 * s.correct) / s.total)} % (${s.correct}/${s.total})</span>`;
}

function staleHtml(quiz?: Quiz) {
  return quiz && quiz.commit !== view!.commit ? ` <span class="badge stale" title="Quiz écrit sur un commit plus ancien">${esc(quiz.commit.slice(0, 7))}</span>` : "";
}

function evidenceUrl(quiz: Quiz, path: string, lines?: string) {
  if (!view!.url) return undefined;
  const anchor = lines ? `#L${lines.replace(/\s/g, "").replace("-", "-L")}` : "";
  return `${view!.url}/${path && node(path)?.type === "dir" ? "tree" : "blob"}/${quiz.commit}/${path}${anchor}`;
}

function evidenceHtml(quiz: Quiz, q: QuestionT) {
  return q.evidence
    .map((e) => {
      const text = esc((e.path || `${view!.name}/`) + (e.lines ? `:${e.lines}` : ""));
      const url = evidenceUrl(quiz, e.path, e.lines);
      return url ? `<button class="link evidence" data-link="${esc(url)}">${text}</button>` : `<span class="evidence">${text}</span>`;
    })
    .join(", ");
}

const BASIS: Record<QuestionT["basis"], string> = {
  code: "Vérifiable dans le code.",
  documented: "Motif documenté dans le repo.",
  inferred: "Motif déduit : le repo ne l'établit pas.",
};

/* ---------- Screens ---------- */

function render() {
  switch (screen.kind) {
    case "loading":
      root.innerHTML = `<p class="muted">${esc(screen.message ?? "Chargement…")}</p>`;
      return;
    case "error":
      root.innerHTML = `<p>${esc(screen.message)}</p>`;
      return;
    case "pick":
      root.innerHTML = renderPick(screen.repos);
      return;
    case "explore":
      root.innerHTML = renderHeader() + renderTree();
      return;
    case "quiz":
      root.innerHTML = renderHeader() + renderQuiz(screen);
      return;
    case "result":
      root.innerHTML = renderHeader() + renderResult(screen);
      return;
  }
}

function renderPick(repos: { id: string; name: string; quizzes: number }[]) {
  if (!repos.length) return `<h1>Vibe Understand</h1><p class="muted">Aucun repo pour l'instant. Dans Claude Code, lance le prompt <b>make_quizzable</b>.</p>`;
  return `<h1>Vibe Understand</h1><ul class="repos">${repos
    .map((r) => `<li><a href="?repo=${encodeURIComponent(r.id)}">${esc(r.name)}</a> <span class="muted small">${r.quizzes} quiz</span></li>`)
    .join("")}</ul>`;
}

function renderHeader() {
  const o = view!.overview;
  return `<div class="head row spread">
    <div><h1>${esc(view!.name)}</h1><span class="muted small">commit ${esc(view!.commit.slice(0, 7))}</span></div>
    <span class="small" title="Couverture : quiz faits sur quiz disponibles">Quiz faits : <b>${o.quizzesTaken}/${o.quizzesTotal}</b></span>
  </div>`;
}

function itemHtml(n: TreeNode, prefix: string, isCwd: boolean) {
  const quiz = view!.quizzes[n.path];
  const name = n.path === "" ? `${view!.name}/` : n.type === "dir" ? `${n.name}/` : n.name;
  const open = n.type === "dir" && !isCwd ? `<button data-open="${esc(n.path)}">Ouvrir</button>` : "";
  const quizBtn = quiz
    ? `<button data-quiz="${esc(n.path)}">${n.path === "" ? "Quiz du repo" : "Quiz"}</button>`
    : n.type === "dir"
      ? `<button disabled title="Pas de quiz pour cet élément">Quiz</button>`
      : "";
  return `<div class="item"><span class="name"><span class="glyph">${prefix}</span>${isCwd ? `<b>${esc(name)}</b>` : esc(name)}${staleHtml(quiz)}</span>
    <span class="actions">${open}${quizBtn}</span>${scoreHtml(n.path)}</div>`;
}

function renderTree() {
  const parts = cwd ? cwd.split("/") : [];
  const crumbs = [`<button class="link" data-open="">${esc(view!.name)}</button>`]
    .concat(parts.map((p, i) => `<button class="link" data-open="${esc(parts.slice(0, i + 1).join("/"))}">${esc(p)}</button>`))
    .join(" / ");
  const kids = children(cwd);
  const up = cwd ? `<button class="link small" data-open="${esc(parent(cwd))}">↑ Remonter</button>` : "";
  return `<div class="crumbs row spread"><span>${crumbs}</span>${up}</div>
    <div class="tree">${itemHtml(node(cwd)!, "", true)}${kids
      .map((n, i) => itemHtml(n, i === kids.length - 1 ? "└── " : "├── ", false))
      .join("")}</div>`;
}

function renderQuiz(s: Extract<Screen, { kind: "quiz" }>) {
  const quiz = view!.quizzes[s.path];
  const q = quiz.questions[s.index];
  const picked = s.answers[q.id];
  const choices = q.choices
    .map((c) => {
      let cls = "choice";
      if (s.checked && c.id === q.answer) cls += " right";
      else if (s.checked && c.id === picked) cls += " wrong";
      else if (!s.checked && c.id === picked) cls += " picked";
      return `<button class="${cls}" data-pick="${esc(c.id)}" ${s.checked ? "disabled" : ""}>${esc(c.text)}</button>`;
    })
    .join("");
  const ok = picked === q.answer;
  const feedback = s.checked
    ? `<div class="feedback ${ok ? "ok" : "ko"}"><b>${ok ? "Juste." : "Pas tout à fait."}</b> ${esc(q.explanation)}
        <div class="small" style="margin-top:6px">À vérifier dans : ${evidenceHtml(quiz, q)}</div>
        <div class="basis ${q.basis}">${BASIS[q.basis]}</div></div>`
    : "";
  const last = s.index === quiz.questions.length - 1;
  const action = !s.checked
    ? `<button class="primary" data-check ${picked ? "" : "disabled"}>Valider</button>`
    : `<button class="primary" data-next>${last ? "Voir le résultat" : "Question suivante"}</button>`;
  return `<div class="row spread"><span class="small">Quiz · <b class="evidence">${esc(label(s.path))}</b>${staleHtml(quiz)}</span>
      <span class="muted small">Question ${s.index + 1}/${quiz.questions.length}</span></div>
    <div class="row" style="margin-top:8px"><span class="badge ${q.angle}">${q.angle === "what" ? "Quoi" : "Pourquoi"}</span></div>
    <div class="prompt">${esc(q.prompt)}</div>
    <div class="choices">${choices}</div>${feedback}
    <div class="footer"><button data-back>Retour à l'arbre</button>${action}</div>`;
}

function renderResult(s: Extract<Screen, { kind: "result" }>) {
  const quiz = view!.quizzes[s.path];
  const wrong = quiz.questions.filter((q) => s.result.wrong.includes(q.id));
  const review = wrong.length
    ? `<h2 style="margin-top:16px">À revoir</h2>${wrong
        .map((q) => {
          const right = q.choices.find((c) => c.id === q.answer)?.text ?? "";
          return `<div class="review"><div><b>${esc(q.prompt)}</b></div>
            <div class="small">Bonne réponse : ${esc(right)}</div>
            <div class="small muted">${esc(q.explanation)}</div>
            <div class="small">À vérifier dans : ${evidenceHtml(quiz, q)}</div></div>`;
        })
        .join("")}`
    : `<p>Tout est juste sur ce quiz.</p>`;
  return `<div class="small">Résultat · <b class="evidence">${esc(label(s.path))}</b></div>
    <div class="bigscore">${s.result.correct}/${s.result.total}</div>${review}
    <div class="footer"><button data-back>Retour à l'arbre</button><button class="primary" data-quiz="${esc(s.path)}">Refaire ce quiz</button></div>`;
}

/* ---------- Events ---------- */

root.addEventListener("click", async (ev) => {
  const t = (ev.target as HTMLElement).closest("button");
  if (!t || t.disabled) return;
  const d = t.dataset;
  if (d.link !== undefined) return backend?.openLink(d.link);
  if (d.open !== undefined) {
    cwd = d.open;
    return go({ kind: "explore" });
  }
  if (d.quiz !== undefined) return go({ kind: "quiz", path: d.quiz, index: 0, answers: {}, checked: false });
  if (d.back !== undefined) return go({ kind: "explore" });
  if (screen.kind !== "quiz") return;
  const s = screen;
  const q = view!.quizzes[s.path].questions[s.index];
  if (d.pick !== undefined) return go({ ...s, answers: { ...s.answers, [q.id]: d.pick } });
  if (d.check !== undefined) return go({ ...s, checked: true });
  if (d.next !== undefined) {
    if (s.index < view!.quizzes[s.path].questions.length - 1) return go({ ...s, index: s.index + 1, checked: false });
    go({ kind: "loading", message: "Calcul du score…" });
    try {
      const result = await backend!.submit(s.path, s.answers);
      view = await backend!.reload();
      go({ kind: "result", path: s.path, result, answers: s.answers });
    } catch (e) {
      go({ kind: "error", message: `Le score n'a pas pu être enregistré : ${(e as Error).message}` });
    }
  }
});

/* ---------- Boot ---------- */

function show(v: RepoView) {
  view = v;
  if (!node(cwd)) cwd = "";
  go({ kind: "explore" });
}

async function boot() {
  if (inHost) {
    mcp = new App({ name: "vibe-understand-card", version: "0.1.0" });
    mcp.ontoolresult = (params) => {
      const v = (params.structuredContent as { view?: RepoView } | undefined)?.view;
      if (!v) return go({ kind: "error", message: "Aucun repo à afficher." });
      backend = mcpBackend(mcp!, v.id);
      show(v);
    };
    mcp.onhostcontextchanged = (ctx) => {
      if (ctx.theme) document.documentElement.dataset.theme = ctx.theme;
    };
    await mcp.connect();
    const theme = mcp.getHostContext()?.theme;
    if (theme) document.documentElement.dataset.theme = theme;
    return;
  }
  const repoId = new URLSearchParams(location.search).get("repo");
  if (!repoId) {
    const repos = await (await fetch("/api/repos")).json();
    return go({ kind: "pick", repos });
  }
  backend = webBackend(repoId);
  try {
    show(await backend.reload());
  } catch (e) {
    go({ kind: "error", message: (e as Error).message });
  }
}

boot();
