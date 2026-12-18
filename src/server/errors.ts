import { ZodError } from 'zod';
import { InputError, NotFoundError } from './engine.js';
import { AccessError } from './sources/types.js';

// Erreurs présentées à la vue : un message court, et `retry` pour une erreur technique
// (l'action peut être relancée au même endroit, sans pénalité).
export function toPublicError(e: unknown): { status: number; error: string; retry: boolean } {
  if (e instanceof AccessError) return { status: 403, error: e.message, retry: false };
  if (e instanceof NotFoundError) return { status: 404, error: e.message, retry: false };
  if (e instanceof InputError) return { status: 400, error: e.message, retry: false };
  if (e instanceof ZodError) return { status: 400, error: 'Requête invalide.', retry: false };
  return { status: 503, error: 'Erreur technique. Réessaie.', retry: true };
}
