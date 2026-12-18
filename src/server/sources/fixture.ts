import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { MemorySource } from './memory.js';

export const FIXTURE_REPO_ID = 'fixture:notes-demo';
export const FIXTURE_SHA = 'fixture-v1';

// Matérialise la fixture `notes-demo@fixture-v1` (un seul instantané) depuis le disque.
export function loadFixtureSource(dir: string): MemorySource {
  const files: Record<string, string> = {};
  const walk = (d: string) => {
    for (const name of readdirSync(d)) {
      const full = join(d, name);
      if (statSync(full).isDirectory()) walk(full);
      else files[relative(dir, full).split('\\').join('/')] = readFileSync(full, 'utf8');
    }
  };
  walk(dir);
  return new MemorySource([
    {
      repo: { repoId: FIXTURE_REPO_ID, owner: 'demo', name: 'notes-demo', defaultBranch: 'main' },
      users: '*',
      branch: 'main',
      head: FIXTURE_SHA,
      snapshots: { [FIXTURE_SHA]: files },
    },
  ]);
}
