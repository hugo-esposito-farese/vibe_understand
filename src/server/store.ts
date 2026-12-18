import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { AttemptRec, PrepRec, QuizRec, ScoreRec } from '../shared/types.js';

interface Db {
  seq: number;
  quizzes: Record<string, QuizRec>;
  attempts: Record<string, AttemptRec>;
  scores: ScoreRec[]; // historique complet ; l'arbre lit le dernier par nœud + commit
  preps: Record<string, PrepRec>;
}

// Persistance côté produit : un fichier JSON écrit de façon atomique.
// Suffisant pour la V1 mono-instance ; l'interface de l'engine ne dépend que de ces méthodes.
export class Store {
  db: Db = { seq: 0, quizzes: {}, attempts: {}, scores: [], preps: {} };

  constructor(private file?: string) {
    if (file && existsSync(file)) this.db = JSON.parse(readFileSync(file, 'utf8'));
  }

  save() {
    if (!this.file) return;
    mkdirSync(dirname(this.file), { recursive: true });
    const tmp = `${this.file}.tmp`;
    writeFileSync(tmp, JSON.stringify(this.db));
    renameSync(tmp, this.file);
  }

  nextSeq() {
    return ++this.db.seq;
  }
}
