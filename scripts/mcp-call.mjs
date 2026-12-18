// Appelle un outil MCP du serveur, comme le ferait Claude depuis une session.
// Usage : node scripts/mcp-call.mjs http://localhost:8787 <outil> '<arguments JSON>'
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
const [base, name, raw] = process.argv.slice(2);
const client = new Client({ name: 'mcp-call', version: '1.0.0' });
await client.connect(new StreamableHTTPClientTransport(new URL('/mcp', base)));
const r = await client.callTool({ name, arguments: raw ? JSON.parse(raw.startsWith('@') ? (await import('node:fs')).readFileSync(raw.slice(1), 'utf8') : raw) : {} });
for (const c of r.content) console.log(c.text ?? c);
if (r.structuredContent) console.log(JSON.stringify(r.structuredContent).slice(0, 400));
await client.close();
process.exit(r.isError ? 1 : 0);
