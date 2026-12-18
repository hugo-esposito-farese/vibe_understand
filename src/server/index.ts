import express from 'express';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeStreamableHTTPServerTransport } from '@modelcontextprotocol/node';
import { dispatch } from './api.js';
import { Engine } from './engine.js';
import { toPublicError } from './errors.js';
import { createMcpServer } from './mcp.js';
import { seedFixture } from './seed.js';
import { loadFixtureSource } from './sources/fixture.js';
import { GitHubSource } from './sources/github.js';
import { Store } from './store.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const mode = process.env.APP_MODE === 'github' ? 'github' : 'fixture';
const port = Number(process.env.PORT ?? 8787);
const accessKey = process.env.APP_ACCESS_KEY ?? '';

let engine: Engine;
let userId: () => Promise<string>;
if (mode === 'github') {
  const token = process.env.GITHUB_TOKEN;
  if (!token) throw new Error('GITHUB_TOKEN requis en mode github (lecture seule).');
  const allowed = (process.env.ALLOWED_REPOS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  const gh = new GitHubSource(token, allowed);
  engine = new Engine(gh, new Store(process.env.DATA_FILE ?? join(root, 'data', 'github.json')));
  userId = () => gh.userId();
} else {
  const store = new Store(process.env.DATA_FILE ?? join(root, 'data', 'fixture.json'));
  engine = new Engine(loadFixtureSource(join(root, 'fixtures', 'notes-demo')), store, { testGrader: process.env.TEST_GRADER !== '0' });
  userId = async () => 'local';
  await seedFixture(engine, join(root, 'fixtures', 'notes-demo.quizzes.json'), 'local');
}

const html = () => readFileSync(join(root, 'dist', 'ui', 'index.html'), 'utf8');
const app = express();
app.use(express.json({ limit: '1mb' }));

// Accès optionnel par clé partagée (déploiement privé mono-utilisateur).
app.use((req, res, next) => {
  if (!accessKey || req.path === '/healthz') return next();
  const given = req.get('authorization')?.replace(/^Bearer\s+/i, '') ?? (req.query.key as string | undefined) ?? req.get('cookie')?.match(/vu_key=([^;]+)/)?.[1];
  if (given !== accessKey) return res.status(401).send('Accès refusé.');
  if (req.query.key) res.setHeader('set-cookie', `vu_key=${accessKey}; HttpOnly; SameSite=Strict; Path=/`);
  next();
});

app.get('/healthz', (_req, res) => res.json({ ok: true, mode }));
app.get('/', (_req, res) => res.type('html').send(html()));

app.post('/api/:op', async (req, res) => {
  try {
    res.json(await dispatch(engine, await userId(), req.params.op, req.body));
  } catch (e) {
    const p = toPublicError(e);
    if (p.retry) console.error(e);
    res.status(p.status).json({ error: p.error, retry: p.retry });
  }
});

app.post('/mcp', async (req, res) => {
  const server = createMcpServer({ engine, userId, html });
  const transport = new NodeStreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  res.on('close', () => { transport.close(); server.close(); });
  await server.connect(transport);
  await transport.handleRequest(req, res, req.body);
});
app.get('/mcp', (_req, res) => res.status(405).send('POST uniquement.'));

app.listen(port, () => console.log(`Vibe Understand (${mode}) : http://localhost:${port}  MCP : http://localhost:${port}/mcp`));
