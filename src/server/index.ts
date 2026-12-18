import express from "express";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { NodeStreamableHTTPServerTransport } from "@modelcontextprotocol/node";
import { createMcpServer, readCard } from "./mcp.js";
import { Store, ValidationError } from "./store.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const PORT = Number(process.env.PORT ?? 3000);
const PUBLIC_URL = (process.env.PUBLIC_URL ?? `http://localhost:${PORT}`).replace(/\/$/, "");
const CARD = join(root, "dist", "ui", "index.html");

const store = new Store(process.env.DATA_DIR ?? join(root, "data"));
const app = express();
app.use(express.json({ limit: "5mb" }));

// MCP endpoint (stateless: one server per request; all state lives in the store).
app.post("/mcp", async (req, res) => {
  const server = createMcpServer(store, { cardHtml: readCard(CARD), publicUrl: PUBLIC_URL });
  const transport = new NodeStreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  res.on("close", () => {
    transport.close();
    server.close();
  });
  await server.connect(transport);
  await transport.handleRequest(req, res, req.body);
});

// Website API: same data and same score rule as the card.
app.get("/api/repos", (_req, res) => res.json(store.list()));
app.get("/api/repos/:id", (req, res) => {
  const view = store.view(req.params.id);
  view ? res.json(view) : res.status(404).json({ error: "Unknown repo" });
});
app.post("/api/repos/:id/attempts", (req, res) => {
  try {
    res.json(store.recordAttempt(req.params.id, String(req.body?.path ?? ""), req.body?.answers ?? {}));
  } catch (e) {
    res.status(e instanceof ValidationError ? 400 : 500).json({ error: String((e as Error).message) });
  }
});

// Website: the same single-file UI as the card.
app.get("/", (_req, res) => res.sendFile(CARD));

app.listen(PORT, () => console.log(`Vibe Understand on ${PUBLIC_URL} (MCP: ${PUBLIC_URL}/mcp)`));
