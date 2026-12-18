import { z } from 'zod';
import type { Engine } from './engine.js';

// Opérations de la vue, identiques pour le web (/api/:op) et la carte MCP (outil vu_call).
// Chaque opération revérifie l'utilisateur et ses droits dans l'engine.
const kind = z.enum(['root', 'directory', 'file']);
export const OPS = {
  repos: z.object({}),
  tree: z.object({ repoId: z.string(), expanded: z.array(z.string()).max(500).default([]) }),
  start: z.object({ repoId: z.string(), kind, path: z.string() }),
  prepState: z.object({ prepId: z.string() }),
  state: z.object({ attemptId: z.string() }),
  submit: z.object({ attemptId: z.string(), questionId: z.string(), submissionId: z.string(), submission: z.unknown() }),
  skip: z.object({ attemptId: z.string(), questionId: z.string(), submissionId: z.string() }),
  next: z.object({ attemptId: z.string(), fromIndex: z.number().int() }),
  retry: z.object({ attemptId: z.string() }),
} as const;
export type Op = keyof typeof OPS;

export async function dispatch(engine: Engine, userId: string, op: string, rawArgs: unknown): Promise<unknown> {
  if (!(op in OPS)) throw new Error('Opération inconnue.');
  const args = OPS[op as Op].parse(rawArgs ?? {}) as any;
  switch (op as Op) {
    case 'repos': return { repos: await engine.repos(userId) };
    case 'tree': return engine.tree(userId, args.repoId, args.expanded);
    case 'start': return engine.start(userId, args.repoId, args.kind, args.path);
    case 'prepState': return engine.prepState(userId, args.prepId);
    case 'state': return engine.state(userId, args.attemptId);
    case 'submit': return engine.submit(userId, args.attemptId, args.questionId, args.submissionId, args.submission ?? undefined);
    case 'skip': return engine.submit(userId, args.attemptId, args.questionId, args.submissionId, null);
    case 'next': return engine.next(userId, args.attemptId, args.fromIndex);
    case 'retry': return engine.retry(userId, args.attemptId);
  }
}
