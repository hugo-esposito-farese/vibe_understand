import type { RepoView } from '../../shared/types.js';

// sha : identité du contenu du fichier à cette révision (blob GitHub, empreinte en mémoire).
export interface TreeEntry { path: string; type: 'dir' | 'file'; size?: number; sha?: string }

// Accès en lecture seule à un fournisseur de repos. Chaque méthode reçoit l'utilisateur
// et doit refuser un repo qu'il n'a pas autorisé.
export interface RepoSource {
  listRepos(userId: string): Promise<RepoView[]>;
  getRepo(userId: string, repoId: string): Promise<RepoView | null>;
  head(userId: string, repoId: string): Promise<{ branch: string; commitSha: string }>;
  tree(userId: string, repoId: string, commitSha: string): Promise<{ entries: TreeEntry[]; partial: boolean }>;
  readFile(userId: string, repoId: string, commitSha: string, path: string): Promise<string | null>;
  blobUrl(repo: RepoView, commitSha: string, path: string, start?: number, end?: number): string | undefined;
}

export class AccessError extends Error {
  constructor(message = 'Accès refusé à ce repo.') {
    super(message);
  }
}
