import type { RepoView } from '../../shared/types.js';
import { AccessError, type RepoSource, type TreeEntry } from './types.js';

// Lecture seule : ce module ne fait que des requêtes GET. Le jeton reste côté serveur.
export class GitHubSource implements RepoSource {
  private trees = new Map<string, { entries: TreeEntry[]; partial: boolean }>();
  private repos: RepoView[] | null = null;
  private login: string | null = null;

  constructor(private token: string, private allowed: string[] = [], private api = 'https://api.github.com') {}

  private async get(path: string, accept = 'application/vnd.github+json'): Promise<Response> {
    const res = await fetch(this.api + path, {
      method: 'GET',
      headers: { authorization: `Bearer ${this.token}`, accept, 'x-github-api-version': '2022-11-28', 'user-agent': 'vibe-understand' },
    });
    if (res.status === 401 || res.status === 403 || res.status === 404) throw new AccessError();
    if (!res.ok) throw new Error(`GitHub ${res.status}`);
    return res;
  }

  async userId(): Promise<string> {
    if (this.login) return this.login;
    try {
      const u = (await (await this.get('/user')).json()) as { login: string };
      this.login = `gh:${u.login}`;
    } catch {
      this.login = 'gh:token'; // jeton d'installation sans utilisateur
    }
    return this.login;
  }

  private async all(): Promise<RepoView[]> {
    if (this.repos) return this.repos;
    type R = { id: number; name: string; owner: { login: string }; default_branch: string; full_name: string };
    let list: R[] = [];
    if (this.allowed.length) {
      for (const full of this.allowed) list.push((await (await this.get(`/repos/${full}`)).json()) as R);
    } else {
      for (let page = 1; page <= 5; page++) {
        const batch = (await (await this.get(`/user/repos?per_page=100&page=${page}&sort=pushed`)).json()) as R[];
        list.push(...batch);
        if (batch.length < 100) break;
      }
    }
    this.repos = list.map((r) => ({ repoId: `gh:${r.id}`, owner: r.owner.login, name: r.name, defaultBranch: r.default_branch }));
    return this.repos;
  }

  private async find(userId: string, repoId: string): Promise<RepoView> {
    if (userId !== (await this.userId())) throw new AccessError();
    const r = (await this.all()).find((x) => x.repoId === repoId);
    if (!r) throw new AccessError();
    return r;
  }

  async listRepos(userId: string) {
    if (userId !== (await this.userId())) return [];
    return this.all();
  }
  async getRepo(userId: string, repoId: string) {
    try { return await this.find(userId, repoId); } catch { return null; }
  }
  async head(userId: string, repoId: string) {
    const r = await this.find(userId, repoId);
    const b = (await (await this.get(`/repos/${r.owner}/${r.name}/branches/${encodeURIComponent(r.defaultBranch)}`)).json()) as { commit: { sha: string } };
    return { branch: r.defaultBranch, commitSha: b.commit.sha };
  }
  async tree(userId: string, repoId: string, sha: string) {
    const r = await this.find(userId, repoId);
    if (!/^[0-9a-f]{40}$/.test(sha)) throw new AccessError('Révision invalide.');
    const key = `${repoId}@${sha}`;
    const hit = this.trees.get(key);
    if (hit) return hit;
    const t = (await (await this.get(`/repos/${r.owner}/${r.name}/git/trees/${sha}?recursive=1`)).json()) as {
      tree: { path: string; type: string; size?: number; sha?: string }[];
      truncated: boolean;
    };
    const out = {
      entries: t.tree.filter((e) => e.type === 'tree' || e.type === 'blob').map((e) => ({ path: e.path, type: e.type === 'tree' ? ('dir' as const) : ('file' as const), size: e.size, sha: e.type === 'blob' ? e.sha : undefined })),
      partial: t.truncated,
    };
    this.trees.set(key, out);
    return out;
  }
  async readFile(userId: string, repoId: string, sha: string, path: string) {
    const r = await this.find(userId, repoId);
    if (!/^[0-9a-f]{40}$/.test(sha)) throw new AccessError('Révision invalide.');
    const enc = path.split('/').map(encodeURIComponent).join('/');
    try {
      const res = await this.get(`/repos/${r.owner}/${r.name}/contents/${enc}?ref=${sha}`, 'application/vnd.github.raw+json');
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length > 400_000 || buf.includes(0)) return null; // trop gros ou binaire
      return buf.toString('utf8');
    } catch (e) {
      if (e instanceof AccessError) return null;
      throw e;
    }
  }
  blobUrl(repo: RepoView, sha: string, path: string, start?: number, end?: number) {
    const enc = path.split('/').map(encodeURIComponent).join('/');
    const anchor = start ? `#L${start}${end && end !== start ? `-L${end}` : ''}` : '';
    return `https://github.com/${repo.owner}/${repo.name}/blob/${sha}/${enc}${anchor}`;
  }
}
