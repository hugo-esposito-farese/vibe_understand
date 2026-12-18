// Hôte MCP Apps de test : se connecte au serveur MCP, appelle l'outil d'ouverture,
// lit la ressource ui:// et rend la carte dans un iframe isolé, via AppBridge.
// Ce n'est pas Claude : il simule ce que fait un hôte compatible, pour tester la carte.
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { AppBridge, PostMessageTransport } from '@modelcontextprotocol/ext-apps/app-bridge';

declare global { interface Window { __host: any } }
const log = { resourceReads: 0, messages: [] as string[], links: [] as string[], toolCalls: [] as string[] };
window.__host = log;

async function main() {
  const params = new URL(location.href).searchParams;
  const width = Number(params.get('w') ?? 460);
  const client = new Client({ name: 'test-host', version: '1.0.0' });
  await client.connect(new StreamableHTTPClientTransport(new URL('/mcp', location.origin)));
  const tools = await client.listTools();
  const open = tools.tools.find((t) => t.name === 'open_repo_quiz')!;
  const uri = (open._meta as any).ui.resourceUri as string;
  const args = { repo: params.get('repo') ?? undefined };
  const result = await client.callTool({ name: 'open_repo_quiz', arguments: args });
  const res = await client.readResource({ uri });
  log.resourceReads++;
  const html = (res.contents[0] as { text: string }).text;

  const iframe = document.createElement('iframe');
  iframe.setAttribute('sandbox', 'allow-scripts allow-same-origin');
  iframe.style.cssText = `width:${width}px;height:400px;border:0;display:block`;
  iframe.srcdoc = html;
  document.getElementById('slot')!.appendChild(iframe);
  await new Promise((r) => iframe.addEventListener('load', r, { once: true }));

  const bridge = new AppBridge(client, { name: 'test-host', version: '1.0.0' }, { openLinks: {}, serverTools: {}, message: {} } as any, {
    hostContext: { theme: 'light', displayMode: 'inline', containerDimensions: { maxWidth: width } } as any,
  });
  bridge.onsizechange = ({ height }) => { if (height) iframe.style.height = `${Math.ceil(height)}px`; };
  bridge.onmessage = async (p) => { log.messages.push((p.content as any[]).map((c) => c.text).join('')); return {}; };
  bridge.onopenlink = async (p) => { log.links.push(p.url); return {}; };
  const forward = bridge.oncalltool;
  bridge.oncalltool = async (p, extra) => {
    log.toolCalls.push(String((p.arguments as any)?.op ?? p.name));
    return forward ? forward(p, extra) : client.callTool(p) as any;
  };
  bridge.oninitialized = async () => {
    await bridge.sendToolInput({ arguments: args });
    await bridge.sendToolResult(result as any);
  };
  await bridge.connect(new PostMessageTransport(iframe.contentWindow!, iframe.contentWindow!));
  document.body.dataset.ready = '1';
}
main().catch((e) => { document.body.dataset.error = String(e?.stack ?? e); });
