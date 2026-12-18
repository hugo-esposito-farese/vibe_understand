// Carte MCP dans un hôte MCP Apps simulé (AppBridge) + un client MCP qui joue le rôle de Claude.
// Prouve : ressource lue une fois, clic Quiz → demande en attente → message à Claude → contexte →
// publication → question dans la même carte ; puis réponse libre → correction par « Claude » → même carte.
// Lancer le serveur avec TEST_GRADER=0. Usage : node scripts/e2e-mcp.mjs http://localhost:8791 [captures]
import { createRequire } from 'node:module';
import { readFileSync, mkdirSync } from 'node:fs';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
const { chromium } = createRequire(import.meta.url)('playwright');

const base = process.argv[2] ?? 'http://localhost:8791';
const shots = process.argv[3];
if (shots) mkdirSync(shots, { recursive: true });
const assert = (c, m) => { if (!c) throw new Error('ÉCHEC : ' + m); };

// « Claude » : un client MCP qui n'utilise que les outils exposés au modèle.
const claude = new Client({ name: 'claude-stand-in', version: '1.0.0' });
await claude.connect(new StreamableHTTPClientTransport(new URL('/mcp', base)));
const tools = (await claude.listTools()).tools;
const vu = tools.find((t) => t.name === 'vu_call');
assert(vu?._meta?.ui?.visibility?.[0] === 'app', 'vu_call réservé à la carte');
for (const name of ['get_quiz_context', 'submit_quiz', 'submit_grading', 'get_pending_gradings', 'list_pending', 'make_repo_quizzable', 'repo_quiz_status'])
  assert(!tools.find((t) => t.name === name)?._meta?.ui?.resourceUri, `${name} n'ouvre pas de carte`);
const callJson = async (name, args) => {
  const r = await claude.callTool({ name, arguments: args });
  return { error: r.isError, data: r.isError ? r.content[0].text : JSON.parse(r.content[0].text) };
};

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 520, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
// Le client MCP sonde GET /mcp pour un flux SSE ; le serveur sans état répond 405, comme le prévoit le transport.
page.on('console', (m) => m.type() === 'error' && !(m.text().includes('405') && m.location().url.endsWith('/mcp')) && errors.push(m.text()));
await page.route((u) => u.pathname === '/__host', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><body style="margin:24px;background:#fff"><div id="slot"></div><script type="module" src="/__host.js"></script></body>' }));
await page.route((u) => u.pathname === '/__host.js', (r) => r.fulfill({ contentType: 'text/javascript', body: readFileSync('dist/test-host.js', 'utf8') }));
await page.goto(`${base}/__host?repo=demo/notes-demo&w=460`);
await page.waitForFunction(() => document.body.dataset.ready || document.body.dataset.error, null, { timeout: 15000 }).catch(() => { console.log('host pas prêt', errors); });
const hostErr = await page.evaluate(() => document.body.dataset.error);
assert(!hostErr, hostErr);
const card = page.frameLocator('iframe');
const shot = async (name) => shots && page.locator('iframe').screenshot({ path: `${shots}/${name}.png` });
await card.locator('table.tree').waitFor();
await card.locator('[data-row="root:"]').waitFor();
assert(await card.locator('.title').innerText().then((t) => t.includes('notes-demo')), 'carte ouverte sur le repo choisi');
await shot('m01-arborescence');

// Déplier apps puis apps/api : aucune génération au dépliage
await card.locator('button.chev[data-path="apps"]').click();
await card.locator('button.chev[data-path="apps/api"]').click();
await card.locator('[data-row="file:apps/api/http.ts"]').waitFor();
let pending = (await callJson('list_pending', {})).data;
assert(pending.preps.length === 0, 'aucune demande créée par le dépliage');

// Clic Quiz sur un fichier sans quiz → demande en attente, bouton explicite vers Claude
await card.locator('[data-act="quiz"][data-path="apps/api/http.ts"]').click();
await card.locator('[data-act="ask"]').waitFor();
await shot('m02-attente');
await card.locator('[data-act="ask"]').click();
await page.waitForFunction(() => window.__host.messages.length > 0);
const msg = await page.evaluate(() => window.__host.messages[0]);
const requestId = msg.match(/prep_[a-z0-9]+/)[0];
pending = (await callJson('list_pending', {})).data;
assert(pending.preps.some((p) => p.requestId === requestId && p.path === 'apps/api/http.ts'), 'la demande attend Claude');

// « Claude » lit le contexte puis publie (un premier envoi invalide est refusé)
const ctx = (await callJson('get_quiz_context', { requestId })).data;
assert(ctx.files[0].path === 'apps/api/http.ts' && ctx.commitSha === 'fixture-v1', 'contexte épinglé au commit');
const ev = (id, a, b, hl) => ({ id, path: 'apps/api/http.ts', startLine: a, endLine: b, highlight: hl, label: 'observed' });
const quiz = {
  simple: true,
  evidence: [ev('H1', 1, 5, [5, 5]), ev('H2', 3, 4, [4, 4]), { id: 'H3', path: 'apps/api/server.ts', startLine: 11, endLine: 17, highlight: [17, 17], label: 'inference' }],
  questions: [
    { id: 'h1', conceptId: 'forme-erreur', goal: 'what', format: 'single', difficulty: 1, prompt: "Que renvoie `invalid(422, ['text'])` ?",
      options: [{ id: 'nested', text: "`{ status: 422, body: { errors: ['text'] } }`" }, { id: 'flat', text: "`{ status: 422, body: ['text'] }`" }, { id: 'ok', text: "`{ status: 200, body: { errors: ['text'] } }`" }],
      correct: ['nested'],
      correction: { expectedAnswer: "`{ status: 422, body: { errors: ['text'] } }`", explanation: "La ligne 5 range le tableau reçu sous la clé `errors` et garde le statut donné par l'appelant. C'est cette forme que le web lit ensuite dans `response.body.errors`.", mistakes: { flat: "Le tableau n'est pas mis à la racine : il est enveloppé dans `{ errors }`.", ok: "Le statut vient du premier argument, 422 ici ; rien ne le remplace par 200." }, transferNote: "Si tu ajoutes un champ d'erreur, vérifie chaque lecteur de `body.errors`.", evidenceIds: ['H1'] } },
    { id: 'h2', conceptId: 'statut-defaut', goal: 'why', format: 'short', difficulty: 2, prompt: 'Que change le paramètre `status = 201` de `created` pour les routes qui l’appellent ?',
      criteria: [{ id: 'C1', idea: 'Une route peut omettre le statut et obtient 201.' }, { id: 'C2', idea: 'Une route peut toujours passer un autre statut explicitement.' }],
      correction: { expectedAnswer: 'Sans argument, la réponse vaut 201 ; un appelant peut quand même imposer un autre statut.', explanation: 'La valeur par défaut ne s’applique que si l’argument est absent. `createNote` passe 201 explicitement, ce qui ne change rien mais rend l’intention lisible.', mistakes: { default: 'Il manque le cas où la route passe son propre statut.' }, transferNote: 'Avant de changer une valeur par défaut, cherche les appels qui l’omettent.', evidenceIds: ['H2'] } },
    { id: 'h3', conceptId: 'contrat-reply', goal: 'why', format: 'single', difficulty: 2, prompt: 'Si `ok` renvoyait seulement `body` au lieu de `{ status, body }`, qu’est-ce qui casserait en premier ?',
      options: [{ id: 'server', text: 'L’écriture de la réponse dans server.ts, qui lit `reply.status`.' }, { id: 'web', text: 'Le formulaire web, avant tout appel.' }, { id: 'none', text: 'Rien : le corps suffit.' }],
      correct: ['server'],
      correction: { expectedAnswer: 'L’écriture de la réponse dans server.ts.', explanation: '`server.ts` appelle `res.writeHead(reply.status, …)` ligne 17. Sans `status`, la valeur est `undefined` : l’écriture échoue avant que le web ne reçoive quoi que ce soit. C’est déduit du code, pas testé.', mistakes: { web: 'Le web ne voit rien avant que le serveur ait répondu.', none: 'Le serveur a besoin du statut pour écrire la réponse.' }, transferNote: 'Un type partagé comme `Reply` sert de contrat : change-le seulement en relisant chacun de ses lecteurs.', evidenceIds: ['H3', 'H1'] } },
  ],
};
const bad = JSON.parse(JSON.stringify(quiz));
bad.evidence[0].endLine = 50;
const refused = await callJson('submit_quiz', { requestId, quiz: bad });
assert(refused.error && /hors du fichier/.test(refused.data), 'quiz invalide refusé : ' + refused.data);
const ok = await callJson('submit_quiz', { requestId, quiz });
assert(!ok.error, 'quiz publié : ' + ok.data);

// La carte déjà ouverte affiche la question 1 (aucune nouvelle carte, ressource lue une fois)
await card.locator('.prompt').waitFor({ timeout: 10000 });
assert((await card.locator('.progress-head').innerText()).includes('1 / 3'), '1 / 3');
assert((await page.locator('iframe').count()) === 1, 'une seule carte');
assert((await page.evaluate(() => window.__host.resourceReads)) === 1, 'ressource UI lue une fois');
await shot('m03-question');
await card.locator('label.choice').first().click();
await card.locator('[data-act="validate"]').click();
await card.locator('[data-act="next"]').click();

// Réponse libre → correction en attente → « Claude » corrige → même carte
await card.locator('textarea[data-act="text"]').fill('Si la route ne précise rien, elle répond 201.');
await card.locator('[data-act="validate"]').click();
await card.locator('[data-act="ask-grade"]').waitFor();
await card.locator('[data-act="ask-grade"]').click();
await page.waitForFunction(() => window.__host.messages.length > 1);
const gradings = (await callJson('get_pending_gradings', {})).data;
assert(gradings.length === 1 && gradings[0].answer.includes('201'), 'réponse transmise à Claude');
const sneaky = await callJson('submit_grading', { ...pick(gradings[0]), metCriteria: ['C1'], justification: 'x', score: 100 });
assert(sneaky.error, 'un score proposé par le modèle est refusé');
const g = await callJson('submit_grading', { ...pick(gradings[0]), metCriteria: ['C1'], justification: 'Tu as vu la valeur par défaut. Il manque le cas où la route impose un autre statut.', evidenceIds: ['H2'] });
assert(!g.error, 'correction importée');
await card.locator('.verdict.part').waitFor({ timeout: 10000 });
await shot('m04-correction');
const overflow = await card.locator('html').evaluate((el) => el.scrollWidth - el.clientWidth);
assert(overflow <= 0, 'pas de défilement horizontal dans la carte');
assert(await card.locator('[data-act="next"]').isVisible(), 'Question suivante visible');
await card.locator('[data-act="next"]').click();
await card.locator('label.choice').first().click();
await card.locator('[data-act="validate"]').click();
await card.locator('[data-act="next"]').click();
await card.locator('.result-score').waitFor();
const pct = (await card.locator('.pct').innerText()).trim();
assert(pct === '83 %', 'score (1 + 0,5 + 1) / 3 = 83 %, reçu ' + pct);
await shot('m05-resultat');
await card.locator('.result-actions [data-act="back"]').click();
await card.locator('[data-row="file:apps/api/http.ts"]').waitFor();
await page.waitForFunction(() => true);
await card.locator('[data-row="file:apps/api/http.ts"] .score').waitFor({ timeout: 5000 });
assert((await card.locator('[data-row="file:apps/api/http.ts"] td').nth(1).innerText()).includes('83 %'), 'note du fichier au retour');
assert(await card.locator('[data-row="file:apps/api/create-note.ts"]').isVisible(), 'dépliage conservé');
await shot('m06-retour');

// Quiz d'un dossier fermé lancé sans le déplier (quiz de la fixture), puis retour au même endroit
await card.locator('[data-act="quiz"][data-path="docs"]').click();
await card.locator('.state .big').waitFor();
await card.locator('[data-act="back"]').first().click();
await card.locator('[data-row="file:apps/api/http.ts"]').waitFor();
assert(!(await card.locator('[data-row="file:docs/adr/001-shared-validation.md"]').count()), 'docs reste fermé');

// « Rends ce repo quizzable » : un plan d'un coup, sans doublon, que « Claude » traite ensuite
const plan = (await callJson('make_repo_quizzable', { repo: 'demo/notes-demo', maxFolders: 3, maxFiles: 3 })).data;
assert(plan.items[0].kind === 'root' && plan.items[0].status === 'ready', 'racine déjà prête');
const todo = plan.items.filter((i) => i.status === 'pending');
assert(todo.length > 0, 'des quiz à préparer');
await callJson('mark_quiz_not_ready', { requestId: todo[0].requestId, reason: 'Pas assez de matière pour un quiz (test).' });
const st = (await callJson('repo_quiz_status', { repo: 'demo/notes-demo' })).data;
assert(st.notReady.some((n) => n.path === todo[0].path) && todo.slice(1).every((t) => st.pending.some((p) => p.requestId === t.requestId)) && !st.pending.some((p) => p.requestId === todo[0].requestId), 'état du lot à jour');
const replan = (await callJson('make_repo_quizzable', { repo: 'demo/notes-demo', maxFolders: 3, maxFiles: 3 })).data;
assert(replan.items.filter((i) => i.status === 'pending').length === todo.length - 1, 'relancer ne duplique rien');
assert((await page.locator('iframe').count()) === 1, 'le lot n’ouvre pas de carte');

const html = await card.locator('body').innerHTML();
assert(!/goal|\bwhy\b|\bwhat\b|démo|aperçu|preview/i.test(html), 'aucun libellé interne ni chrome de démo');
console.log(errors.length ? 'Erreurs console : ' + errors.join(' | ') : 'OK carte MCP (hôte simulé) et boucle Claude par outils, aucune erreur console');
await browser.close();
await claude.close();
if (errors.length) process.exit(1);

function pick(x) { return { attemptId: x.attemptId, questionId: x.questionId, submissionId: x.submissionId }; }
