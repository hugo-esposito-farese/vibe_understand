import { createHash } from 'node:crypto';
import type { RepoView } from '../../shared/types.js';
import { AccessError, type RepoSource, type TreeEntry } from './types.js';

// Source en mémoire : fixture matérialisée et tests. Plusieurs révisions possibles
// pour tester un déplacement de HEAD ; accès par utilisateur explicite.
export interface MemoryRepo {
  repo: RepoView;
  users: string[] | '*';
  branch: string;
  head: string;
  snapshots: Record<string, Record<string, string>>; // sha → path → contenu
}

export class MemorySource implements RepoSource {
  constructor(public repos: MemoryRepo[]) {}

  private find(userId: string, repoId: string): MemoryRepo {
    const r = this.repos.find((x) => x.repo.repoId === repoId);
    if (!r || (r.users !== '*' && !r.users.includes(userId))) throw new AccessError();
    return r;
  }
  async listRepos(userId: string) {
    return this.repos.filter((r) => r.users === '*' || r.users.includes(userId)).map((r) => r.repo);
  }
  async getRepo(userId: string, repoId: string) {
    try { return this.find(userId, repoId).repo; } catch { return null; }
  }
  async head(userId: string, repoId: string) {
    const r = this.find(userId, repoId);
    return { branch: r.branch, commitSha: r.head };
  }
  async tree(userId: string, repoId: string, sha: string) {
    const snap = this.find(userId, repoId).snapshots[sha];
    if (!snap) throw new AccessError('Révision introuvable.');
    const dirs = new Set<string>();
    for (const p of Object.keys(snap)) {
      const parts = p.split('/');
      for (let i = 1; i < parts.length; i++) dirs.add(parts.slice(0, i).join('/'));
    }
    const entries: TreeEntry[] = [
      ...[...dirs].map((path) => ({ path, type: 'dir' as const })),
      ...Object.entries(snap).map(([path, text]) => ({ path, type: 'file' as const, size: Buffer.byteLength(text), sha: createHash('sha1').update(text).digest('hex') })),
    ];
    return { entries, partial: false };
  }
  async readFile(userId: string, repoId: string, sha: string, path: string) {
    const snap = this.find(userId, repoId).snapshots[sha];
    if (!snap) throw new AccessError('Révision introuvable.');
    return snap[path] ?? null;
  }
  blobUrl() { return undefined; }
}
