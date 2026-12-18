import { App } from '@modelcontextprotocol/ext-apps';
import type {
  AttemptView, EvidenceView, FeedbackPublic, NodeKind, QuestionPublic, RepoView, StartView, Submission, TreeRow, TreeView,
} from '../shared/types';

// Une seule interface pour le web et la carte MCP. Seul le transport change :
// fetch('/api/:op') sur le web, outil `vu_call` dans l'hôte MCP Apps.

const inHost = window.parent !== window;
let app: App | null = null;

class ApiError extends Error {
  constructor(message: string, public retry: boolean) { super(message); }
}

async function call<T>(op: string, args: Record<string, unknown> = {}): Promise<T> {
  if (app) {
    const r = await app.callServerTool({ name: 'vu_call', arguments: { op, args } });
    const sc = r.structuredContent as { ok: boolean; result?: T; error?: string; retry?: boolean } | undefined;
    if (!sc) throw new ApiError('Erreur technique. Réessaie.', true);
    if (!sc.ok) throw new ApiError(sc.error ?? 'Erreur.', !!sc.retry);
    return sc.result as T;
  }
  let res: Response;
  try {
    res = await fetch(`api/${op}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(args) });
  } catch {
    throw new ApiError('Connexion impossible. Réessaie.', true);
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(body.error ?? 'Erreur technique. Réessaie.', body.retry ?? res.status >= 500);
  return body as T;
}

// ---------------- État de navigation ----------------

interface Nav {
  screen: 'loading' | 'repos' | 'tree' | 'quiz';
  repoId?: string;
  expanded: string[];
  selected: { kind: NodeKind; path: string } | null;
  scrollY: number;
  attemptId?: string;
  prepId?: string;
}

const KEY = 'vu-nav';
let nav: Nav = { screen: 'loading', expanded: [], selected: null, scrollY: 0 };
let repos: RepoView[] = [];
let tree: TreeView | null = null;
let view: StartView | null = null;
let error: { message: string; retry?: () => void } | null = null;
let busy = false;
let token = 0; // invalide les réponses tardives d'un écran quitté
let pollTimer: number | undefined;
let draft: Submission | null = null;
let confirmSkip = false;

function save() {
  if (inHost) return;
  const { screen, repoId, expanded, selected, scrollY, attemptId, prepId } = nav;
  sessionStorage.setItem(KEY, JSON.stringify({ screen, repoId, expanded, selected, scrollY, attemptId, prepId }));
}

// ---------------- Petits utilitaires ----------------

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
function rich(s: string) {
  return esc(s)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
}
const ICONS = {
  code: '<path d="m11.28 3.22 4.25 4.25a.75.75 0 0 1 0 1.06l-4.25 4.25a.749.749 0 0 1-1.06-1.06L13.94 8l-3.72-3.72a.749.749 0 0 1 1.06-1.06Zm-6.56 0a.75.75 0 0 1 0 1.06L1.06 8l3.66 3.72a.749.749 0 1 1-1.06 1.06L-.59 8.53a.75.75 0 0 1 0-1.06l4.25-4.25a.75.75 0 0 1 1.06 0Z" transform="translate(.6 0)"/>',
  repo: '<path d="M3 2.75C3 1.78 3.78 1 4.75 1h7.5c.97 0 1.75.78 1.75 1.75v10.5A.75.75 0 0 1 13.25 14H11v1.25a.5.5 0 0 1-.8.4L9 14.75l-1.2.9a.5.5 0 0 1-.8-.4V14H4.75A1.75 1.75 0 0 1 3 12.25Zm1.5 0v7.8c.08-.03.16-.05.25-.05h7.75V2.75a.25.25 0 0 0-.25-.25h-7.5a.25.25 0 0 0-.25.25Zm.25 9.25a.25.25 0 0 0 0 .5H7V12Zm6.25.5h1.5V12H11Z"/>',
  dir: '<path d="M1.75 1A1.75 1.75 0 0 0 0 2.75v10.5C0 14.22.78 15 1.75 15h12.5A1.75 1.75 0 0 0 16 13.25v-8.5A1.75 1.75 0 0 0 14.25 3H7.5a.25.25 0 0 1-.2-.1l-.9-1.2C6.07 1.26 5.55 1 5 1H1.75Z"/>',
  file: '<path d="M2 1.75C2 .78 2.78 0 3.75 0h6.59c.46 0 .9.18 1.23.51l2.92 2.92c.33.33.51.77.51 1.23v9.59A1.75 1.75 0 0 1 13.25 16h-9.5A1.75 1.75 0 0 1 2 14.25Zm1.75-.25a.25.25 0 0 0-.25.25v12.5c0 .14.11.25.25.25h9.5a.25.25 0 0 0 .25-.25V6h-2.75A1.75 1.75 0 0 1 9 4.25V1.5Zm6.75.06V4.25c0 .14.11.25.25.25h2.69Z"/>',
  right: '<path d="M6.22 3.22a.75.75 0 0 1 1.06 0l4.25 4.25a.75.75 0 0 1 0 1.06l-4.25 4.25a.751.751 0 0 1-1.06-1.06L9.94 8 6.22 4.28a.75.75 0 0 1 0-1.06Z"/>',
  down: '<path d="M12.78 6.22a.75.75 0 0 1 0 1.06l-4.25 4.25a.75.75 0 0 1-1.06 0L3.22 7.28a.751.751 0 0 1 1.06-1.06L8 9.94l3.72-3.72a.75.75 0 0 1 1.06 0Z"/>',
  branch: '<path d="M9.5 3.25a2.25 2.25 0 1 1 3 2.12V6A2.5 2.5 0 0 1 10 8.5H6a1 1 0 0 0-1 1v1.13a2.25 2.25 0 1 1-1.5 0V5.37a2.25 2.25 0 1 1 1.5 0v1.84c.31-.14.65-.21 1-.21h4a1 1 0 0 0 1-1v-.63a2.25 2.25 0 0 1-1.5-2.12ZM4.25 12a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5ZM3.5 3.25a.75.75 0 1 0 1.5 0 .75.75 0 0 0-1.5 0Zm7.5 0a.75.75 0 1 0 1.5 0 .75.75 0 0 0-1.5 0Z"/>',
  question: '<path d="M0 8a8 8 0 1 1 16 0A8 8 0 0 1 0 8Zm8-6.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13ZM6.92 6.08c.08-.43.47-.83 1.08-.83.68 0 1.12.47 1.12.94 0 .23-.07.38-.24.56-.2.2-.47.36-.84.6-.4.26-.79.6-.79 1.27a.75.75 0 0 0 1.5 0c0-.06.03-.1.13-.18.13-.1.29-.2.53-.36.28-.18.62-.42.88-.74.29-.35.33-.75.33-1.15 0-1.4-1.23-2.44-2.62-2.44-1.33 0-2.36.93-2.56 2.1a.75.75 0 1 0 1.48.25ZM9 11a1 1 0 1 1-2 0 1 1 0 0 1 2 0Z"/>',
  check: '<path d="M13.78 4.22a.75.75 0 0 1 0 1.06l-7.25 7.25a.75.75 0 0 1-1.06 0L2.22 9.28a.751.751 0 0 1 1.06-1.06L6 10.94l6.72-6.72a.75.75 0 0 1 1.06 0Z"/>',
  x: '<path d="M3.72 3.72a.75.75 0 0 1 1.06 0L8 6.94l3.22-3.22a.749.749 0 0 1 1.06 1.06L9.06 8l3.22 3.22a.749.749 0 0 1-1.06 1.06L8 9.06l-3.22 3.22a.749.749 0 0 1-1.06-1.06L6.94 8 3.72 4.78a.75.75 0 0 1 0-1.06Z"/>',
  minus: '<path d="M2.75 7.25h10.5a.75.75 0 0 1 0 1.5H2.75a.75.75 0 0 1 0-1.5Z"/>',
  left: '<path d="M7.78 12.53a.75.75 0 0 1-1.06 0L2.47 8.28a.75.75 0 0 1 0-1.06l4.25-4.25a.751.751 0 0 1 1.06 1.06L4.81 7h7.44a.75.75 0 0 1 0 1.5H4.81l2.97 2.97a.75.75 0 0 1 0 1.06Z"/>',
  arrow: '<path d="M8.22 2.97a.75.75 0 0 1 1.06 0l4.25 4.25a.75.75 0 0 1 0 1.06l-4.25 4.25a.751.751 0 0 1-1.06-1.06l2.97-2.97H3.75a.75.75 0 0 1 0-1.5h7.44L8.22 4.03a.75.75 0 0 1 0-1.06Z"/>',
};
const icon = (name: keyof typeof ICONS, cls = '') => `<svg class="i ${cls}" viewBox="0 0 16 16" aria-hidden="true">${ICONS[name]}</svg>`;
const band = (v: number) => (v >= 80 ? 'high' : v >= 50 ? 'mid' : 'low');
const newSubmissionId = () => `s_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
const repo = () => repos.find((r) => r.repoId === nav.repoId) ?? tree?.repo;

// ---------------- Rendu ----------------

const root = document.getElementById('app')!;

function render() {
  const scroll = window.scrollY;
  root.innerHTML = `<div class="frame">${header()}${body()}</div>`;
  if (nav.screen !== 'tree') window.scrollTo(0, Math.min(scroll, window.scrollY));
}

function header() {
  const r = nav.screen === 'repos' || nav.screen === 'loading' ? null : repo();
  if (!r) return `<div class="header flat"><div class="title"><span class="logo">${icon('code')}</span><strong>Repos</strong></div></div>`;
  return `<div class="header"><div class="title"><span class="repo-badge">${icon('repo')}</span>
    <button class="crumb" data-act="repos">Repos</button><span class="sep">/</span><span>${esc(r.owner)}</span><span class="sep">/</span><strong>${esc(r.name)}</strong></div>
    <nav class="tabs"><span class="tab">${icon('code')}Code</span></nav></div>`;
}

function body() {
  const err = error ? `<div class="err" role="alert"><span>${esc(error.message)}</span>${error.retry ? `<button class="btn" data-act="retry-error">Réessayer</button>` : ''}</div>` : '';
  if (nav.screen === 'loading') return `<div class="main narrow">${err}<p><span class="spinner"></span>Chargement…</p></div>`;
  if (nav.screen === 'repos') return `<div class="main narrow">${err}${reposScreen()}</div>`;
  if (nav.screen === 'tree') return `<div class="main">${err}${treeScreen()}</div>`;
  return `<div class="main">${quizScreen(err)}</div>`;
}

function reposScreen() {
  const items = repos.map(
    (r, i) => `<div class="item">${icon('repo', 'ico-root')}<div class="grow"><a href="#" class="name" data-act="open" data-repo="${esc(r.repoId)}">${esc(r.name)}</a><div class="owner">${esc(r.owner)}</div></div>
      <button class="btn ${i === 0 ? 'primary' : ''}" data-act="open" data-repo="${esc(r.repoId)}">Ouvrir</button></div>`,
  );
  const empty = `<div class="empty">Aucun repo autorisé. Connecte GitHub en lecture et autorise au moins un repo.</div>`;
  return `<div class="box repos"><div class="box-head">Repo</div>${items.join('') || empty}</div>`;
}

function crumbs(path: string, clickable: boolean) {
  const parts = path ? path.split('/') : [];
  const segs = parts.map((p, i) => {
    const sub = parts.slice(0, i + 1).join('/');
    const last = i === parts.length - 1;
    return last ? `<strong>${esc(p)}</strong>` : clickable ? `<button class="seg" data-act="crumb" data-path="${esc(sub)}">${esc(p)}</button>` : `<span>${esc(p)}</span>`;
  });
  return segs.join('<span>/</span>');
}

function treeScreen() {
  if (!tree) return `<p><span class="spinner"></span>Chargement de l’arbre…</p>`;
  const sel = nav.selected;
  const path = sel?.path ?? '';
  const crumbBar = `<div class="pathbar"><span class="btn" title="${esc(tree.commitSha.slice(0, 7))}">${icon('branch')}${esc(tree.branch)}</span>
    <div class="path">${path ? `<button class="seg" data-act="crumb" data-path="">Arborescence</button><span>/</span>${crumbs(path, true)}` : '<strong>Arborescence</strong>'}</div></div>`;
  const rows = tree.rows.map((r) => treeRow(r)).join('');
  return `${crumbBar}<div class="tree-wrap"><table class="tree"><colgroup><col /><col class="c-score" /><col class="c-act" /></colgroup>
    <thead><tr><th>Nom</th><th>Score du quiz</th><th><span hidden>Action</span></th></tr></thead><tbody>${rows}</tbody></table>
    ${tree.partial ? '<div class="partial-note">Arbre partiel : GitHub n’a pas renvoyé tous les fichiers de ce repo.</div>' : ''}</div>`;
}

function scoreCell(r: TreeRow) {
  if (r.score.status === 'unassessed') return `<span class="unassessed">Non évalué</span>`;
  if (r.score.status === 'previous_revision') return `<span class="score prev"><span class="dot"></span>${r.score.value} % <span class="rev">· Révision précédente</span></span>`;
  return `<span class="score ${band(r.score.value)}"><span class="dot"></span>${r.score.value} %</span>`;
}

function treeRow(r: TreeRow) {
  const active = nav.selected && nav.selected.kind === r.kind && nav.selected.path === r.path;
  const open = r.kind === 'directory' && nav.expanded.includes(r.path);
  const guides = Array.from({ length: r.depth }, (_, i) => `<span class="guide ${i === r.depth - 1 ? 'elbow' : ''}"></span>`).join('');
  const chev = r.kind === 'directory' && r.hasChildren
    ? `<button class="chev" data-act="toggle" data-path="${esc(r.path)}" aria-expanded="${open}" aria-label="${open ? 'Replier' : 'Déplier'} ${esc(r.name)}">${icon(open ? 'down' : 'right')}</button>`
    : `<span class="chev-space"></span>`;
  const ico = r.kind === 'root' ? icon('repo', 'ico-root') : r.kind === 'directory' ? icon('dir', 'ico-dir') : icon('file', 'ico-file');
  const label = r.kind === 'root' ? 'la racine' : r.kind === 'directory' ? `le dossier ${r.path}` : `le fichier ${r.path}`;
  return `<tr class="${active ? 'active' : ''}" data-row="${esc(r.kind)}:${esc(r.path)}">
    <td><div class="cell-name">${guides}${chev}${ico}<button class="row-name" data-act="select" data-kind="${r.kind}" data-path="${esc(r.path)}" title="${esc(r.path || r.name)}">${esc(r.name)}</button></div></td>
    <td>${scoreCell(r)}</td>
    <td class="act"><button class="btn quiz ${active ? 'active' : ''}" data-act="quiz" data-kind="${r.kind}" data-path="${esc(r.path)}" aria-label="Quiz sur ${esc(label)}">Quiz</button></td></tr>`;
}

const quizTitle = (k: NodeKind) => (k === 'root' ? 'Quiz du repo' : k === 'directory' ? 'Quiz du dossier' : 'Quiz du fichier');

function quizScreen(err: string) {
  const v = view;
  const scope = v?.scope ?? nav.selected ?? { kind: 'root' as NodeKind, path: '' };
  const where = scope.path ? crumbs(scope.path, false) : `<strong>${esc(repo()?.name ?? 'Racine du repo')}</strong>`;
  if (v?.screen === 'result') {
    return `<div class="result-box"><div class="pathbar"><div class="path">${where}</div></div>${err}
      <div class="box"><div class="box-head">${icon('check')}Résultat du quiz</div><div class="box-body">
      <div class="result-score"><span class="pct ${band(v.score)}">${v.score} %</span>${v.correctCount !== undefined ? `<span class="count">${v.correctCount} bonne${v.correctCount > 1 ? 's' : ''} réponse${v.correctCount > 1 ? 's' : ''} sur ${v.total}</span>` : ''}</div>
      <div class="result-actions"><button class="btn lg" data-act="redo" ${busy ? 'disabled' : ''}>Refaire le quiz</button>
      <button class="btn lg primary" data-act="back">${icon('left')}Retour à l’arborescence</button></div></div></div></div>`;
  }
  const bar = `<div class="pathbar"><button class="btn" data-act="back">${icon('left')}Arborescence</button><div class="path">${where}</div></div>`;
  const head = `<div class="box-head">${icon('question')}${quizTitle(scope.kind)}</div>`;
  if (!v || v.screen === 'preparing') {
    return `${bar}${err}<div class="box">${head}<div class="box-body">${preparing(v)}</div></div>`;
  }
  const pct = Math.round(((v.screen === 'question' ? v.index - 1 : v.index) / v.total) * 100);
  const label = v.screen === 'feedback' ? 'Correction' : 'Question';
  const progress = `<div class="progress-head"><span>${label}</span><b>${v.index} / ${v.total}</b></div><div class="bar" role="progressbar" aria-valuenow="${v.index}" aria-valuemin="1" aria-valuemax="${v.total}"><span style="width:${Math.max(pct, 2)}%"></span></div>`;
  const prompt = `<h2 class="prompt">${rich(v.question.prompt)}</h2>`;
  let inner = '';
  if (v.screen === 'question') inner = questionForm(v.question, v.notice);
  else if (v.screen === 'grading') inner = grading(v);
  else inner = feedback(v.question, v.feedback!, v.isLast);
  return `${bar}${err}<div class="box">${head}<div class="box-body">${progress}${prompt}${inner}</div></div>`;
}

function preparing(v: StartView | null) {
  if (!v || v.screen !== 'preparing') return `<div class="state"><span><span class="spinner"></span>Préparation du quiz…</span></div>`;
  if (v.status === 'not_ready') {
    return `<div class="state"><span class="big">${v.scope.kind === 'file' && /mati[eè]re/i.test(v.reason ?? '') ? 'Pas assez de matière pour un quiz' : 'Quiz pas prêt'}</span>
      <span>${esc(v.reason ?? 'Les preuves nécessaires ne sont pas disponibles.')}</span>
      <button class="btn" data-act="back">${icon('left')}Retour à l’arborescence</button></div>`;
  }
  const askBtn = app
    ? `<button class="btn primary" data-act="ask" ${busy ? 'disabled' : ''}>Demander à Claude de le préparer</button>`
    : `<button class="btn" data-act="copy-ask">Copier la demande</button>`;
  const lead = v.stale
    ? 'Le code cité par le dernier quiz a changé depuis : il faut le mettre à jour pour cette partie.'
    : 'Ce quiz n’a pas encore été préparé.';
  return `<div class="state"><span class="big">${v.stale ? 'Quiz à mettre à jour' : 'Quiz pas prêt'}</span>
    <span>${lead} ${app ? 'Claude le prépare dans cette conversation ; la carte se met à jour dès qu’il est publié.' : 'Demande-le à Claude avec le connecteur ; cette page se met à jour dès qu’il est publié.'}</span>
    <div class="ask">${esc(v.ask)}</div>${askBtn}<span class="hint"><span class="spinner"></span>En attente du quiz…</span></div>`;
}

function grading(v: Extract<AttemptView, { screen: 'grading' }> | AttemptView) {
  const a = v as Extract<AttemptView, { screen: 'question' | 'grading' | 'feedback' }>;
  const text = a.draft?.format === 'short' ? a.draft.text : '';
  const ask = `Corrige ma réponse en attente (tentative ${a.attemptId}).`;
  return `<textarea disabled aria-label="Ta réponse">${esc(text)}</textarea>
    <div class="state"><span class="big">Correction en attente</span>
    <span>Ta réponse est enregistrée. ${app ? 'Claude la corrige dans cette conversation à partir des critères fixés avant ta réponse.' : 'Elle sera corrigée par Claude avec le connecteur ; aucune note n’est donnée avant.'}</span>
    ${app ? `<button class="btn primary" data-act="ask-grade" data-text="${esc(ask)}" ${busy ? 'disabled' : ''}>Demander la correction à Claude</button>` : `<div class="ask">${esc(ask)}</div>`}
    <span class="hint"><span class="spinner"></span>En attente de la correction…</span></div>`;
}

function questionForm(q: QuestionPublic, notice?: string) {
  const top = `${notice ? `<div class="notice">${esc(notice)}</div>` : ''}${q.instructions ? `<p class="hint">${esc(q.instructions)}</p>` : ''}`;
  let control = '';
  if (q.format === 'single' || q.format === 'multi') {
    const type = q.format === 'single' ? 'radio' : 'checkbox';
    const chosen = draft?.format === 'single' ? [draft.optionId] : draft?.format === 'multi' ? draft.optionIds : [];
    control = `<div class="choices" role="${type === 'radio' ? 'radiogroup' : 'group'}">${q.options!.map(
      (o) => `<label class="choice ${chosen.includes(o.id) ? 'sel' : ''}"><input type="${type}" name="opt" value="${esc(o.id)}" ${chosen.includes(o.id) ? 'checked' : ''} data-act="pick" /><span>${rich(o.text)}</span></label>`,
    ).join('')}</div>`;
  } else if (q.format === 'order') {
    const ids = draft?.format === 'order' ? draft.itemIds : q.items!.map((i) => i.id);
    control = `<div class="choices">${ids.map((id, i) => {
      const it = q.items!.find((x) => x.id === id)!;
      return `<div class="order-item"><span class="n">${i + 1}.</span><span class="t">${rich(it.text)}</span><span class="mv">
        <button class="btn" data-act="move" data-i="${i}" data-d="-1" ${i === 0 ? 'disabled' : ''} aria-label="Monter « ${esc(it.text)} »">↑</button>
        <button class="btn" data-act="move" data-i="${i}" data-d="1" ${i === ids.length - 1 ? 'disabled' : ''} aria-label="Descendre « ${esc(it.text)} »">↓</button></span></div>`;
    }).join('')}</div>`;
  } else if (q.format === 'match') {
    const pairs = draft?.format === 'match' ? draft.pairs : {};
    control = `<div class="choices">${q.left!.map(
      (l) => `<div class="match-row"><span>${rich(l.text)}</span><select data-act="pair" data-left="${esc(l.id)}" aria-label="Rôle de ${esc(l.text)}"><option value="">Choisir…</option>${q.right!.map(
        (r) => `<option value="${esc(r.id)}" ${pairs[l.id] === r.id ? 'selected' : ''}>${esc(r.text)}</option>`,
      ).join('')}</select></div>`,
    ).join('')}</div>`;
  } else {
    const text = draft?.format === 'short' ? draft.text : '';
    control = `<textarea data-act="text" aria-label="Ta réponse" placeholder="Ta réponse">${esc(text)}</textarea>`;
  }
  const skip = confirmSkip
    ? `<span class="confirm">Passer cette question compte 0 point.<button class="btn" data-act="skip-yes" ${busy ? 'disabled' : ''}>Passer</button><button class="btn link" data-act="skip-no">Annuler</button></span>`
    : `<button class="btn link" data-act="skip">Passer la question</button>`;
  return `${top}${control}<div class="actions">${skip}<span class="spacer"></span><button class="btn lg primary" data-act="validate" ${ready(q) && !busy ? '' : 'disabled'}>Valider</button></div>`;
}

function ready(q: QuestionPublic): boolean {
  if (q.format === 'order') return true;
  if (!draft || draft.format !== q.format) return false;
  if (draft.format === 'single') return !!draft.optionId;
  if (draft.format === 'multi') return draft.optionIds.length > 0;
  if (draft.format === 'match') return q.left!.every((l) => !!draft && draft.format === 'match' && !!draft.pairs[l.id]);
  if (draft.format === 'short') return draft.text.trim().length > 0;
  return false;
}

function evidenceBlock(e: EvidenceView) {
  const [h1, h2] = e.highlight ?? [0, -1];
  const lines = e.lines.map((l, i) => {
    const n = e.startLine + i;
    return `<span class="ln ${n >= h1 && n <= h2 ? 'hl' : ''}"><span class="no">${n}</span>${esc(l) || ' '}</span>`;
  }).join('');
  const file = e.url ? `<button class="file" data-act="link" data-url="${esc(e.url)}">${esc(e.path)}</button>` : `<span class="file">${esc(e.path)}</span>`;
  return `<div class="code"><div class="code-head">${file}<span class="lines">Lignes ${e.startLine} à ${e.endLine}</span></div><pre>${lines}</pre></div>`;
}

function feedback(q: QuestionPublic, f: FeedbackPublic, isLast: boolean) {
  const vic = (k: 'check' | 'x' | 'minus') => `<span class="vic">${icon(k)}</span>`;
  const expected = `<div class="verdict good">${vic('check')}<span class="txt">${rich(f.expectedText)}</span><span class="tag">Bonne réponse</span></div>`;
  let given = '';
  if (f.verdict === 'correct') given = `<div class="verdict good">${vic('check')}<span class="txt">${rich(f.givenText)}</span><span class="tag">Ta réponse</span></div>`;
  else if (f.verdict === 'incorrect') given = `<div class="verdict bad">${vic('x')}<span class="txt">${rich(f.givenText)}</span><span class="tag">Ta réponse</span></div>`;
  else if (f.verdict === 'partial') given = `<div class="verdict part">${vic('minus')}<span class="txt">${rich(f.givenText)}</span><span class="tag">Ta réponse · ${f.metCount} critère${f.metCount! > 1 ? 's' : ''} sur ${f.criteriaTotal}</span></div>`;
  else given = `<div class="verdict skip">${vic('minus')}<span class="txt">Question passée.</span><span class="tag">0 point</span></div>`;
  const boxes = f.verdict === 'correct' && q.format !== 'short' ? given.replace('Ta réponse', 'Ta réponse · Bonne réponse') : expected + given;
  const [main, ...more] = f.evidence;
  const parts: string[] = [];
  if (f.graderNote) parts.push(`<p>${rich(f.graderNote)}</p>`);
  if (f.criteria) parts.push(`<ul class="criteria">${f.criteria.map((c) => `<li><span class="${c.met ? 'ok' : 'ko'}">${c.met ? '✓' : '✗'}</span><span>${rich(c.idea)}</span></li>`).join('')}</ul>`);
  parts.push(`<p>${rich(f.explanation)}</p>`);
  if (f.reasoningSteps.length) parts.push(`<ol>${f.reasoningSteps.map((s) => `<li>${rich(s)}</li>`).join('')}</ol>`);
  if (main) parts.push(evidenceBlock(main));
  if (more.length) parts.push(`<details><summary>Autres preuves (${more.length})</summary>${more.map(evidenceBlock).join('')}</details>`);
  if (f.mistake) parts.push(`<p><strong>Pourquoi ta réponse ne marche pas.</strong> ${rich(f.mistake)}</p>`);
  if (f.otherMistakes.length) parts.push(`<details><summary>Voir les autres réponses</summary>${f.otherMistakes.map((m) => `<p><strong>${rich(m.label)}</strong> ${rich(m.text)}</p>`).join('')}</details>`);
  parts.push(`<p><strong>${rich(f.transferTitle)}</strong> ${rich(f.transferNote)}</p>`);
  return `${boxes}<div class="explain">${parts.join('')}</div>
    <div class="actions"><button class="btn lg primary" data-act="next" ${busy ? 'disabled' : ''}>${isLast ? `${icon('check')}Voir le résultat` : `${icon('arrow')}Question suivante`}</button></div>`;
}

// ---------------- Actions ----------------

async function guarded(fn: (t: number) => Promise<void>, again?: () => void) {
  if (busy) return;
  busy = true;
  error = null;
  const t = ++token;
  render();
  try {
    await fn(t);
  } catch (e) {
    if (t === token) {
      const err = e instanceof ApiError ? e : new ApiError('Erreur technique. Réessaie.', true);
      error = { message: err.message, retry: err.retry ? again : undefined };
    }
  } finally {
    busy = false;
    if (t === token || error) render();
  }
}

function stopPoll() {
  if (pollTimer) clearTimeout(pollTimer);
  pollTimer = undefined;
}

function schedulePoll() {
  stopPoll();
  const v = view;
  const waiting = (v?.screen === 'preparing' && v.status === 'pending') || v?.screen === 'grading';
  if (!waiting || nav.screen !== 'quiz') return;
  const t = token;
  pollTimer = window.setTimeout(async () => {
    try {
      const next = v!.screen === 'preparing' ? await call<StartView>('prepState', { prepId: v!.prepId }) : await call<AttemptView>('state', { attemptId: (v as AttemptView).attemptId });
      if (t !== token || nav.screen !== 'quiz') return; // réponse tardive d'un autre écran : ignorée
      if (JSON.stringify(next) !== JSON.stringify(view)) setView(next);
    } catch { /* nouvel essai au prochain tour */ }
    if (t === token) schedulePoll();
  }, 2500);
}

function setView(v: StartView) {
  const prevQ = view && 'question' in view ? `${view.attemptId}:${view.question.id}` : '';
  view = v;
  const nextQ = 'question' in v ? `${v.attemptId}:${v.question.id}` : '';
  if (prevQ !== nextQ) { draft = null; confirmSkip = false; }
  if (v.screen === 'question' && !draft && v.question.format === 'order') draft = { format: 'order', itemIds: v.question.items!.map((i) => i.id) };
  if ('attemptId' in v) { nav.attemptId = v.attemptId; nav.prepId = undefined; }
  if (v.screen === 'preparing') { nav.prepId = v.prepId; nav.attemptId = undefined; }
  save();
  render();
  schedulePoll();
}

async function loadRepos() {
  nav = { ...nav, screen: 'repos' };
  save();
  await guarded(async (t) => {
    const r = await call<{ repos: RepoView[] }>('repos');
    if (t === token) repos = r.repos;
  }, loadRepos);
}

async function openRepo(repoId: string, keepPlace = false) {
  stopPoll();
  if (!keepPlace || nav.repoId !== repoId) nav = { screen: 'tree', repoId, expanded: [], selected: { kind: 'root', path: '' }, scrollY: 0 };
  nav.screen = 'tree';
  if (!inHost) {
    const url = new URL(location.href);
    url.searchParams.set('repo', repoId);
    history.replaceState(null, '', url);
  }
  save();
  await refreshTree();
}

async function refreshTree() {
  const restoreY = nav.scrollY;
  await guarded(async (t) => {
    const tv = await call<TreeView>('tree', { repoId: nav.repoId, expanded: nav.expanded });
    if (t !== token) return;
    tree = tv;
    if (!repos.some((r) => r.repoId === tv.repo.repoId)) repos.push(tv.repo);
  }, refreshTree);
  if (nav.screen === 'tree' && !inHost) requestAnimationFrame(() => window.scrollTo(0, restoreY));
}

async function startQuiz(kind: NodeKind, path: string) {
  nav.selected = { kind, path };
  nav.scrollY = window.scrollY;
  nav.screen = 'quiz';
  view = null;
  draft = null;
  save();
  const go = () => guarded(async (t) => {
    const v = await call<StartView>('start', { repoId: nav.repoId, kind, path });
    if (t === token) setView(v);
  }, go);
  await go();
  window.scrollTo(0, 0);
}

async function backToTree() {
  stopPoll();
  token++;
  view = null;
  nav.screen = 'tree';
  save();
  render();
  await refreshTree(); // rafraîchit la note du nœud évalué ; dépliage et position conservés
}

function submitAnswer() {
  const v = view;
  if (!v || v.screen !== 'question' || !draft) return;
  const args = { attemptId: v.attemptId, questionId: v.question.id, submissionId: newSubmissionId(), submission: draft };
  const go = () => guarded(async (t) => {
    const next = await call<AttemptView>('submit', args); // même submissionId en cas de nouvel essai
    if (t === token) setView(next);
  }, go);
  return go();
}

function skipQuestion() {
  const v = view;
  if (!v || v.screen !== 'question') return;
  const args = { attemptId: v.attemptId, questionId: v.question.id, submissionId: newSubmissionId() };
  const go = () => guarded(async (t) => {
    const next = await call<AttemptView>('skip', args);
    if (t === token) setView(next);
  }, go);
  return go();
}

function nextQuestion() {
  const v = view;
  if (!v || v.screen !== 'feedback') return;
  const args = { attemptId: v.attemptId, fromIndex: v.index - 1 };
  const go = () => guarded(async (t) => {
    const next = await call<AttemptView>('next', args);
    if (t === token) { setView(next); window.scrollTo(0, 0); }
  }, go);
  return go();
}

function redo() {
  const v = view;
  if (!v || v.screen !== 'result') return;
  const go = () => guarded(async (t) => {
    const next = await call<StartView>('retry', { attemptId: v.attemptId });
    if (t === token) setView(next);
  }, go);
  return go();
}

async function sendToClaude(text: string) {
  if (!app) return;
  await guarded(async () => {
    await app!.sendMessage({ role: 'user', content: [{ type: 'text', text }] });
  });
  schedulePoll();
}

root.addEventListener('click', (ev) => {
  const el = (ev.target as HTMLElement).closest<HTMLElement>('[data-act]');
  if (!el) return;
  const act = el.dataset.act!;
  if (act === 'pick' || act === 'pair' || act === 'text') return;
  ev.preventDefault();
  switch (act) {
    case 'repos': stopPoll(); token++; tree = null; view = null; void loadRepos(); break;
    case 'open': void openRepo(el.dataset.repo!); break;
    case 'toggle': {
      const p = el.dataset.path!;
      nav.expanded = nav.expanded.includes(p) ? nav.expanded.filter((x) => x !== p && !x.startsWith(p + '/')) : [...nav.expanded, p];
      save();
      void refreshTree();
      break;
    }
    case 'select': {
      const kind = el.dataset.kind as NodeKind;
      const p = el.dataset.path!;
      nav.selected = { kind, path: p };
      if (kind === 'directory') nav.expanded = nav.expanded.includes(p) ? nav.expanded.filter((x) => x !== p && !x.startsWith(p + '/')) : [...nav.expanded, p];
      save();
      if (kind === 'directory') void refreshTree(); else render();
      break;
    }
    case 'crumb': {
      const p = el.dataset.path!;
      if (!p) nav.selected = { kind: 'root', path: '' };
      else {
        nav.selected = { kind: 'directory', path: p };
        const parts = p.split('/');
        for (let i = 1; i <= parts.length; i++) { const sub = parts.slice(0, i).join('/'); if (!nav.expanded.includes(sub)) nav.expanded.push(sub); }
      }
      save();
      void refreshTree();
      break;
    }
    case 'quiz': void startQuiz(el.dataset.kind as NodeKind, el.dataset.path!); break;
    case 'back': void backToTree(); break;
    case 'validate': void submitAnswer(); break;
    case 'skip': confirmSkip = true; render(); break;
    case 'skip-no': confirmSkip = false; render(); break;
    case 'skip-yes': void skipQuestion(); break;
    case 'next': void nextQuestion(); break;
    case 'redo': void redo(); break;
    case 'move': {
      if (draft?.format !== 'order') break;
      const i = Number(el.dataset.i);
      const j = i + Number(el.dataset.d);
      const ids = [...draft.itemIds];
      [ids[i], ids[j]] = [ids[j], ids[i]];
      draft = { format: 'order', itemIds: ids };
      render();
      root.querySelectorAll<HTMLButtonElement>('[data-act="move"]')[Math.max(0, j) * 2 + (Number(el.dataset.d) > 0 ? 1 : 0)]?.focus();
      break;
    }
    case 'ask': if (view?.screen === 'preparing') void sendToClaude(view.ask); break;
    case 'ask-grade': void sendToClaude(el.dataset.text!); break;
    case 'copy-ask': if (view?.screen === 'preparing') void navigator.clipboard?.writeText(view.ask); break;
    case 'link': {
      const url = el.dataset.url!;
      if (app) void app.openLink({ url }); else window.open(url, '_blank', 'noopener');
      break;
    }
    case 'retry-error': { const r = error?.retry; error = null; r?.(); break; }
  }
});

root.addEventListener('change', (ev) => {
  const el = ev.target as HTMLInputElement | HTMLSelectElement;
  const v = view;
  if (!v || v.screen !== 'question') return;
  const q = v.question;
  if (el.dataset.act === 'pick') {
    if (q.format === 'single') draft = { format: 'single', optionId: el.value };
    else {
      const ids = [...root.querySelectorAll<HTMLInputElement>('input[name="opt"]:checked')].map((i) => i.value);
      draft = ids.length ? { format: 'multi', optionIds: ids } : null;
    }
    render();
    root.querySelector<HTMLInputElement>(`input[value="${CSS.escape(el.value)}"]`)?.focus();
  } else if (el.dataset.act === 'pair') {
    const pairs = { ...(draft?.format === 'match' ? draft.pairs : {}) };
    if (el.value) pairs[el.dataset.left!] = el.value; else delete pairs[el.dataset.left!];
    draft = { format: 'match', pairs };
    render();
    root.querySelector<HTMLSelectElement>(`select[data-left="${CSS.escape(el.dataset.left!)}"]`)?.focus();
  }
});

root.addEventListener('input', (ev) => {
  const el = ev.target as HTMLTextAreaElement;
  if (el.dataset.act !== 'text') return;
  draft = { format: 'short', text: el.value };
  const btn = root.querySelector<HTMLButtonElement>('[data-act="validate"]');
  if (btn) btn.disabled = busy || el.value.trim().length === 0;
});

window.addEventListener('scroll', () => { if (nav.screen === 'tree') { nav.scrollY = window.scrollY; save(); } }, { passive: true });

// ---------------- Démarrage ----------------

async function bootWeb() {
  const saved = sessionStorage.getItem(KEY);
  const fromUrl = new URL(location.href).searchParams.get('repo');
  if (saved) nav = { ...nav, ...JSON.parse(saved) };
  if (fromUrl && fromUrl !== nav.repoId) nav = { screen: 'tree', repoId: fromUrl, expanded: [], selected: { kind: 'root', path: '' }, scrollY: 0 };
  if (!fromUrl) nav.screen = 'repos';
  await call<{ repos: RepoView[] }>('repos').then((r) => (repos = r.repos)).catch(() => {});
  if (nav.screen === 'repos') return loadRepos();
  if (nav.screen === 'quiz' && (nav.attemptId || nav.prepId)) {
    await refreshTree();
    nav.screen = 'quiz';
    const go = () => guarded(async (t) => {
      const v = nav.attemptId ? await call<StartView>('state', { attemptId: nav.attemptId }) : await call<StartView>('prepState', { prepId: nav.prepId });
      if (t === token) setView(v);
    }, go);
    return go();
  }
  nav.screen = 'tree';
  return openRepo(nav.repoId!, true);
}

async function bootHost() {
  document.documentElement.classList.add('mcp');
  render();
  app = new App({ name: 'vibe-understand', version: '0.1.0' });
  let booted = false;
  app.ontoolresult = (r) => {
    if (booted) return; // la carte n'est initialisée qu'une fois
    const sc = r.structuredContent as { screen: 'repos'; repos: RepoView[] } | { screen: 'tree'; repoId: string } | undefined;
    if (!sc) return;
    booted = true;
    if (sc.screen === 'tree') void openRepo(sc.repoId);
    else { repos = sc.repos; nav.screen = 'repos'; render(); }
  };
  await app.connect();
}

render();
if (inHost) void bootHost(); else void bootWeb();
