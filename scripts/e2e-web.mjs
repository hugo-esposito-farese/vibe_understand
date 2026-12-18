// Parcours web complet sur la fixture : liste → arbre → quiz racine (81 %) → retour → quiz dossier fermé → fichier → pas de matière.
// Usage : node scripts/e2e-web.mjs http://localhost:8790 [dossier-captures]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { mkdirSync } from 'node:fs';

const base = process.argv[2] ?? 'http://localhost:8790';
const shots = process.argv[3];
if (shots) mkdirSync(shots, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
const shot = async (name) => shots && page.screenshot({ path: `${shots}/${name}.png`, fullPage: true });
const assert = (c, m) => { if (!c) throw new Error('ÉCHEC : ' + m); };

// Réponses de la démo (spec §5) : Q4 et Q10 fausses, Q8 partielle → 81 %.
const ANSWERS = {
  'Quel parcours': { pick: ['Créer une note puis la retrouver'] },
  'Associe chaque brique': { match: { "L'interface web": 'Afficher le formulaire', "L'API": 'Recevoir la requête', 'Le paquet commun': 'Définir ce', 'Le stockage': 'Retenir' } },
  'Pour un POST valide': { order: ['envoie POST', 'valide le texte', 'insère', 'répond 201', 'recharge'] },
  'variante où': { pick: ['Valider la note avant'] },
  'uniquement d’espaces': { pick: ['Une réponse 422', 'Aucune insertion'] },
  'Pourquoi conserver la validation': { text: "Un client peut appeler POST /notes directement, sans passer par le formulaire ; l'API rejette alors le texte invalide avant l'insertion." },
  '140 caractères utiles, avec': { pick: ['Acceptée.'] },
  'deux copies': { text: "Le formulaire laisse envoyer la note, mais l'API la rejette parce qu'elle est toujours limitée à 140." },
  'Que lit `GET': { pick: ["Le même module de stockage"] },
  'liste en mémoire du processus': { pick: ['Garantie de retrouver', 'Perte des notes'] },
  'stockage persistant': { pick: ['Aucun changement nécessaire'] },
  'tests actuels au vert': { text: "Le test API ne vérifie pas ce que l'interface affiche ; un test web vérifierait que la 422 affiche l'erreur sans recharger la liste." },
};

async function answer(spec) {
  if (spec.pick) for (const t of spec.pick) await page.locator('label.choice', { hasText: t }).first().click();
  if (spec.text) await page.fill('textarea[data-act="text"]', spec.text);
  if (spec.match) for (const [l, r] of Object.entries(spec.match)) {
    const row = page.locator('.match-row', { hasText: l }).first();
    const sel = row.locator('select');
    const value = await sel.locator('option', { hasText: r }).first().getAttribute('value');
    await sel.selectOption(value);
  }
  if (spec.order) {
    for (let target = 0; target < spec.order.length; target++) {
      for (let guard = 0; guard < 10; guard++) {
        const texts = await page.locator('.order-item .t').allTextContents();
        const at = texts.findIndex((t) => t.includes(spec.order[target]));
        if (at === target) break;
        await page.locator('.order-item').nth(at).locator('[data-d="-1"]').click();
      }
    }
  }
}

async function playQuiz(answers, shotPrefix) {
  for (let i = 0; i < 25; i++) {
    await page.waitForSelector('[data-act="validate"], .result-score');
    if (await page.locator('.result-score').count()) return;
    const prompt = await page.locator('.prompt').innerText();
    const key = Object.keys(answers).find((k) => prompt.includes(k.replace(/`/g, '')));
    if (!key) throw new Error('Pas de réponse prévue pour : ' + prompt);
    assert(await page.locator('[data-act="validate"]').isDisabled() || answers[key].order, 'Valider doit être désactivé avant saisie');
    await answer(answers[key]);
    if (shotPrefix && i === 3) await shot(`${shotPrefix}-question`);
    // Double clic : un seul effet attendu côté serveur
    await page.locator('[data-act="validate"]').dblclick();
    await page.waitForSelector('[data-act="next"]');
    if (shotPrefix && i === 3) await shot(`${shotPrefix}-correction`);
    if (shotPrefix && i === 7) await shot(`${shotPrefix}-correction-partielle`);
    await page.click('[data-act="next"]');
  }
}

await page.goto(base);
await page.waitForSelector('.repos .item');
await shot('01-repos');
await page.click('button[data-act="open"]');
await page.waitForSelector('table.tree');
const texts = await page.locator('table.tree').innerText();
assert(texts.includes('Racine du repo') && texts.includes('Non évalué') && !texts.includes('%'), 'arbre neuf sans score');
// Déplier apps puis apps/api ; position conservée au retour
await page.click('button.chev[data-path="apps"]');
await page.waitForSelector('button.chev[data-path="apps/api"]');
await page.click('button.chev[data-path="apps/api"]');
await page.waitForSelector('[data-row="file:apps/api/create-note.ts"]');
await shot('02-arborescence');

// Quiz racine
await page.click('[data-act="quiz"][data-kind="root"]');
await page.waitForSelector('.prompt');
assert((await page.locator('.box-head').innerText()).includes('Quiz du repo'), 'titre Quiz du repo');
const html = await page.content();
assert(!/goal|what|why|testPatterns|criteria|correct"/i.test(await page.evaluate(() => JSON.stringify(window.__vu_last ?? ''))), 'pas de fuite');
await playQuiz(ANSWERS, '03');
await page.waitForSelector('.result-score');
const pct = await page.locator('.pct').innerText();
assert(pct.trim() === '81 %', 'score 81 % attendu, reçu ' + pct);
assert(!(await page.locator('.count').count()), 'pas de décompte binaire avec des réponses libres');
await shot('05-resultat');
await page.click('[data-act="back"]');
await page.waitForSelector('[data-row="file:apps/api/create-note.ts"]');
await page.waitForFunction(() => document.querySelector('[data-row="root:"]')?.textContent?.includes('%'), null, { timeout: 5000 }).catch(() => {});
const rootScore = await page.locator('[data-row="root:"] td').nth(1).innerText();
assert(rootScore.includes('81 %'), 'racine à 81 % au retour');
const apiScore = await page.locator('[data-row="directory:apps/api"] td').nth(1).innerText();
assert(apiScore.includes('Non évalué'), 'le dossier n’hérite pas de la note');
await shot('06-retour');

// Quiz du dossier packages (fermé, sans quiz préparé) → Quiz pas prêt, pas de score
await page.click('[data-act="quiz"][data-path="packages"]');
await page.waitForSelector('.state .big');
assert((await page.locator('.state .big').innerText()).includes('Quiz pas prêt'), 'quiz pas prêt');
await shot('07-pas-pret');
await page.click('[data-act="back"]');
await page.waitForSelector('[data-row="file:apps/api/create-note.ts"]');

// Fichier sans matière
await page.click('button.chev[data-path="apps/web"]');
await page.waitForSelector('[data-row="file:apps/web/render.ts"]');
await page.click('[data-act="quiz"][data-path="apps/web/render.ts"]');
await page.waitForSelector('.state .big');
assert((await page.locator('.state .big').innerText()).includes('Pas assez de matière'), 'pas assez de matière');
await page.click('[data-act="back"]');

// Refaire le quiz racine puis l'interrompre : le score 81 % reste
await page.click('[data-act="quiz"][data-kind="root"]');
await page.waitForSelector('.prompt');
assert(await page.locator('.notice').count(), 'signale la répétition');
await page.click('[data-act="back"]');
await page.waitForSelector('[data-row="root:"]');
assert((await page.locator('[data-row="root:"] td').nth(1).innerText()).includes('81 %'), 'tentative interrompue sans effet sur la note');

console.log(errors.length ? 'Erreurs console : ' + errors.join(' | ') : 'OK parcours web, aucune erreur console');
await browser.close();
if (errors.length) process.exit(1);
