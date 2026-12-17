# MCP Apps first: how Vibe Understand runs inside the user's Claude

> Research and product architecture, December 2026.
> Decision: **Vibe Understand is used inside Claude through MCP Apps.** The user's own Claude subscription generates every study session. Our server **never calls an LLM**. The website is secondary: onboarding, account, progress dashboard.

---

## 1. Why this matters

- Vibe coders already pay for Claude. A website that resells LLM calls as credits makes them pay twice and adds a step for no reason.
- Claude already has what's needed to generate good material: it can read the repo, it knows the conversation, and it can reason about the code. We supply **what Claude lacks**: interactive UIs, a learning method, and a memory of what the user knows.
- Business effect: **our marginal cost per study session is close to zero** (no tokens, only DB writes). We can price on value (progress, team features), not on usage.

**Our product = learning method + interactive widgets + learner memory. Claude = the content engine.**

---

## 2. What MCP Apps make possible

MCP Apps (SEP-1865) became an official MCP extension on 2026-01-26 (`io.modelcontextprotocol/ui`). Claude web and desktop supported it from launch. ChatGPT, VS Code Copilot, Goose and Microsoft 365 Copilot followed ([MCP blog](https://blog.modelcontextprotocol.io/posts/2026-01-26-mcp-apps/), [overview](https://modelcontextprotocol.io/extensions/apps/overview), [spec](https://github.com/modelcontextprotocol/ext-apps/blob/main/specification/draft/apps.mdx), [SDK](https://github.com/modelcontextprotocol/ext-apps)).

The capabilities that matter for us:

| Capability | Spec mechanism | What we use it for |
|---|---|---|
| A tool opens an interactive HTML view | Tool `_meta.ui.resourceUri` → `ui://…` resource (`text/html;profile=mcp-app`) | Every format: graph, quiz, tour, cards |
| Claude passes generated content to the view | `ui/notifications/tool-input` (full args) + `tool-result` (`structuredContent` for UI, `content` for the model) | Claude writes the questions; the widget renders them |
| **Live rendering while Claude writes** | `ui/notifications/tool-input-partial` (streamed args) | The quiz or graph builds up while Claude generates it, so the user doesn't wait on a blank screen |
| View calls our server directly | `tools/call` from the view; tools with `visibility: ["app"]` are hidden from the model | Save answers, update mastery, fetch progress, check answers deterministically |
| View talks back to Claude | `ui/message` (posts to the chat and triggers a reply) | "Grade my explanation", "Explain this node", "Give me a harder one" |
| View updates Claude's context silently | `ui/update-model-context` | Tell Claude what the user just got wrong, so the next question adapts |
| Fullscreen / picture-in-picture | `ui/request-display-mode` (`inline`, `fullscreen`, `pip`) | Fullscreen for the architecture graph; PiP for the tour while the user chats |
| Open in host UI | `_meta.ui.entrypoints` (`global`, `thread`) | A "My codebase" entry the user opens without prompting |
| Local view state | `ui/set-view-state` (≥64 KB, not seen by the model or the server) | UI state only (scroll, open node). **Learning data goes to our server, not here.** |
| Sampling from the view | `sampling/createMessage` (host decides, may require approval) | **Don't depend on it.** Use `ui/message` instead. |

Constraints:
- The view runs in a sandboxed iframe. Network access only to domains declared in `_meta.ui.csp.connectDomains`. Bundle all JS/CSS into the HTML.
- `structuredContent` is **not** added to the model's context, and `content` is. Put the answer key in `structuredContent` so Claude doesn't see the answers in the transcript.
- Hosts without MCP Apps get text only. Every tool must return a usable text version (the quiz as Markdown).

---

## 3. Architecture

```
            ┌──────────────── User's Claude (subscription) ─────────────────┐
            │                                                               │
  Repo ───► │ reads code (GitHub connector / local files / Claude Code)     │
            │ reasons, generates content ──► calls vu_* tools with content  │
            │            ▲                                │                 │
            │   ui/message│ (grade this, explain that)    ▼                 │
            │      ┌──────┴────────────────────────────────────────┐        │
            │      │  Vibe Understand widgets (MCP App iframes)    │        │
            │      │  graph · quiz · tour · cards · digest         │        │
            │      └──────┬────────────────────────────────────────┘        │
            └─────────────┼─────────────────────────────────────────────────┘
                          │ tools/call (app-only tools)
                          ▼
            ┌──────────── Vibe Understand MCP server (no LLM) ─────────────┐
            │ learner model: concepts, mastery, spaced repetition queue    │
            │ project model: modules graph, decision cards, sessions       │
            │ deterministic checks: answer keys, reference validation      │
            │ optional: GitHub App → static dependency graph (tree-sitter) │
            └──────────────────────────────────────────────────────────────┘
                          │
                    Website (secondary): sign-up, connect repo, progress dashboard
```

### Who does what
| Job | Done by | Why |
|---|---|---|
| Read and understand code, write questions, explanations, decision cards | **Claude** (user's tokens) | Best at it, and free to us |
| Grade open answers (explain-it-back, write-the-prompt) | **Claude**, triggered by the widget via `ui/message` | Needs reasoning and repo context |
| Grade closed answers (MCQ, ordering, click-on-graph) | **Widget/server**, deterministic | Instant, and doesn't spend the user's tokens |
| Remember what the user knows, schedule reviews | **Our server** | Claude has no memory across chats. This is our core asset |
| Dependency graph (imports, calls) | **Our server**, static analysis, no LLM | Exact, cheap, and keeps Claude from inventing edges |
| Check that references (file:line) exist | **Our server** | Stops hallucinated questions |
| Capture the "why" | **Claude Code** while building (see §5) | The reasoning sits in the build transcript |

---

## 4. Tool surface (first draft)

**Model-visible tools.** Claude calls them with generated content, and each one opens a widget.

| Tool | Opens | Claude provides |
|---|---|---|
| `vu_start_session(project, goal?)` | Session hub | Text-only result: learner state, due reviews, weak modules. Claude reads this first and decides what to generate. |
| `vu_show_map(project, nodes, edges, summaries)` | Architecture graph + understanding heatmap | Semantic layer (purpose, layer, summary) on top of our static graph |
| `vu_quiz(project, items[])` | Quiz player | Typed items: `mcq`, `order_steps`, `predict`, `spot_bug`, `explain_back`, `why_not`, `blast_radius`, `write_prompt`. Each item has `refs: [{path, lines}]`, `concept_ids`, and an answer key |
| `vu_tour(project, stops[])` | Step-by-step tour (PiP-friendly) | Stops with code refs, explanation, a check question each |
| `vu_decision_cards(project, cards[])` | Decision deck | Context, choice, alternatives, consequences, `source` (transcript/commit/inferred) |
| `vu_diff_digest(project, range, changes[], items[])` | "What changed" recap | Summary of a commit range + 3–5 questions |
| `vu_capture_rationale(project, decisions[])` | (no UI) | Called from Claude Code at the end of a build session |

**App-only tools.** Only widgets call these (`visibility: ["app"]`).
`vu_record_attempt`, `vu_get_progress`, `vu_get_due_reviews`, `vu_check_answer`, `vu_get_static_graph`, `vu_validate_refs`.

**MCP prompts** (show up as slash commands in Claude): `/vu-map`, `/vu-quiz`, `/vu-digest`, `/vu-why`, `/vu-review`. Each prompt carries our **learning method**: which formats to use, how to write distractors, the Block Model target level, and the rule to label inferred rationale. This is how we make Claude's output good and consistent.

---

## 5. Capturing the "why"

Research doc 01 showed that rationale is what separates good onboarding from AI-only onboarding (83% vs 57%). MCP-first gives us a clean way to collect it:

- **While building (Claude Code / any agent):** at the end of a session, the agent calls `vu_capture_rationale` with the decisions made and the alternatives considered. It has the full transcript in context, so the information is exact, not guessed. We ship this as a skill or a one-line `CLAUDE.md` rule for the user's project ("after each feature, record decisions with vu_capture_rationale"). A hook is possible later.
- **While studying (Claude Desktop/web):** decision cards and "Why not X?" questions read those stored decisions. Where nothing was captured, Claude infers and the card is marked **`source: inferred`**.

Learning happens during building, and nobody has to write documentation.

---

## 6. How each format maps to MCP Apps

| Format (doc 01) | Widget | Grading | Feasibility |
|---|---|---|---|
| Architecture graph + heatmap | `vu_show_map`, fullscreen | — | High. Static graph from server, semantics from Claude |
| Place it on the map | graph in quiz mode | deterministic | High |
| Guided tour | `vu_tour`, PiP | check questions deterministic | High |
| Trace the request (order steps) | quiz `order_steps` | deterministic | High |
| Predict the behavior | quiz `predict` | MCQ deterministic, free-text via Claude | High |
| Decision cards / Why not X | `vu_decision_cards`, quiz `why_not` | deterministic | High. Better when rationale was captured |
| Explain it back | quiz `explain_back` | **Claude**, via `ui/message` → Claude replies with feedback using a rubric (SOLO: relational vs line-by-line) | High |
| Spot the bug | quiz `spot_bug`: Claude writes a mutated snippet of real code; user clicks the line | deterministic (line key) | High |
| Review this diff | diff viewer | Claude | Medium |
| Blast radius | graph click mode | deterministic vs static dependency graph | Medium. Needs our static analysis |
| Write the prompt | text box | Claude | High |
| Diff digest | `vu_diff_digest` | mixed | High. Claude reads git log / PR |
| Spaced review | quiz from `vu_get_due_reviews` | mixed | High. Server keeps the schedule |

---

## 7. Risks and open questions

1. **Repo access differs by host.** Claude Code has full local access. Claude web/desktop rely on the GitHub connector or a local folder, which can be partial on large repos. *Mitigation:* our server can serve the static graph and file index (GitHub App), so Claude knows where to look.
2. **Claude Code may not render MCP Apps** (not confirmed). The split "Claude Code to build and capture rationale, Claude Desktop/web to study" works either way, and every tool has a text fallback.
3. **Output quality depends on Claude following our method.** Use MCP prompts and strict tool schemas (required `refs`, `concept_ids`, typed items), plus server-side reference checks.
4. **Hidden answers.** Answer keys go in tool *arguments*, which the model writes, so Claude knows them. That's fine, because Claude is the tutor, not the student. Don't echo them in `content`.
5. **Token use for the user.** Generating a quiz costs subscription usage. Keep deterministic grading local and reuse stored content (decision cards, graph) across sessions.
6. **The spec is young.** Some fields are draft (`viewState`, `entrypoints`). Use the official SDK (`@modelcontextprotocol/ext-apps`) and design for graceful degradation.
7. **Multi-host:** the same server works in ChatGPT, VS Code Copilot and Goose. That's a distribution advantage, but test with Claude first.

## 8. Suggested first build
1. MCP server (TypeScript + `@modelcontextprotocol/ext-apps`) with OAuth, a project model and a learner model.
2. `vu_quiz` widget supporting `mcq`, `order_steps`, `spot_bug`, `explain_back`, with streaming rendering.
3. `vu_show_map` with the static graph (start with JS/TS import graph) + Claude semantics + heatmap.
4. `/vu-quiz` and `/vu-map` prompts that encode the method.
5. `vu_capture_rationale` + decision cards.
6. Website: sign-in, connect GitHub, install instructions for the connector, read-only progress view.
