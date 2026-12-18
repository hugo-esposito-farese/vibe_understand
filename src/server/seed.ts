import { readFileSync } from 'node:fs';
import type { Engine } from './engine.js';
import { FIXTURE_REPO_ID, FIXTURE_SHA } from './sources/fixture.js';
import type { NodeKind } from '../shared/types.js';

interface FixtureFile {
  quizzes: { kind: NodeKind; path: string; quiz: unknown }[];
  notReady: { kind: NodeKind; path: string; reason: string }[];
}

// Charge les quiz de la fixture en passant par la même validation que l'import de Claude.
export async function seedFixture(engine: Engine, file: string, userId: string) {
  const data = JSON.parse(readFileSync(file, 'utf8')) as FixtureFile;
  const db = engine.store.db;
  for (const { kind, path, quiz } of data.quizzes) {
    const scope = { repoId: FIXTURE_REPO_ID, commitSha: FIXTURE_SHA, kind, path };
    if (engine.findQuiz(userId, scope)) continue;
    const rec = await engine.buildQuiz(userId, scope, quiz, 'fixture');
    db.quizzes[rec.id] = rec;
  }
  for (const { kind, path, reason } of data.notReady) {
    const id = `prep_fixture_${kind}_${path.replace(/[^A-Za-z0-9]/g, '_')}`;
    db.preps[id] ??= { id, userId, scope: { repoId: FIXTURE_REPO_ID, commitSha: FIXTURE_SHA, kind, path }, status: 'not_ready', reason, createdAt: new Date().toISOString() };
  }
  engine.store.save();
}
