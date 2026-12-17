# CLAUDE.md: Vibe Understand

## Vision
**Help vibe coders understand the codebase they built with AI, so they can manage the AI instead of being managed by it.**

People now build real products (SaaS, internal tools, enterprise software) with AI agents and barely write code themselves. The risk: they can't explain the technical choices the AI made, can't judge the AI's output, and can't steer it when things go wrong. This is **comprehension debt**.

We don't think the fix is "go take a C course on Coursera". **People learn by building.** Vibe Understand connects to the user's own repository and turns it into learning material (maps, quizzes, exercises, evaluations) so they understand their project *while* they build it.

## Core product decision: MCP Apps first
**Vibe Understand runs inside the user's own Claude, through MCP Apps.** The user's Claude subscription generates all content (questions, explanations, decision cards). **Our server never calls an LLM.** No credits, no paying twice for AI.
- **Claude** reads the repo, generates the material, grades open answers.
- **Our MCP server** provides the interactive widgets (graph, quiz, tour, cards, diff digest), the learning method (MCP prompts + strict tool schemas), the learner memory (mastery, spaced repetition), deterministic checks, and a static dependency graph.
- **Claude Code** (while building) records the "why" via `vu_capture_rationale`.
- **The website** replays what Claude created: every card is saved with a permanent URL ("Open on web"), and reviews, progress and the full map work there without AI (open answers use rubric self-check). It must never become the place where AI generation happens.
- Every tool must return a usable text fallback for hosts without MCP Apps.
Architecture, tool surface and spec details: [`docs/research/02-mcp-apps-first.md`](docs/research/02-mcp-apps-first.md).

## Who it's for
- Founders and makers who ship with AI coding agents and have little or no traditional engineering training.
- Their goal is to explain, judge and direct, not to write code: explain the architecture to an investor, client or future CTO hire; spot when the AI is wrong; give better instructions.

## What makes us different (do not lose this)
Generic quiz generators (e.g. Thea for course notes) treat input as linear text. **A codebase is a graph that changes every day, and its most important knowledge, the *why*, isn't in the code.** Our outputs must:
1. **Use the user's real code.** Every question points to real files, functions and commits. No generic CS trivia.
2. **Recover the "why"** from AI transcripts, prompts, commits, PRs and docs. AI-only explanations miss rationale (LACY study: 57% vs 83% with rationale).
3. **Train reading, judging and steering, not writing.** Target the architecture/flow/purpose level, not syntax.
4. **Be active.** Predict before reveal, explain it back, find the bug. No passive summaries as the end product.
5. **Follow the diff.** After each AI session, a short quiz on what just changed.
6. **Measure understanding per module** (a "comprehension coverage" map) and use spaced repetition on weak spots.

## The Atlas (core surface)
A zoomable, top-down tree of the codebase: **Z0 Story → Z1 System → Z2 Flows (user actions) → Z3 Call tree → Z4 Annotated code**. Overview first, zoom for detail, short explanations *next to* each node (never walls of text). It comes from the founder's own experience: chat answers about the repo failed, and hand-drawn call trees, page by page, worked. It's backed by elaboration theory, Shneiderman's mantra and Mayer's contiguity principle. Learning is built into the exploration: predict before you zoom, checkpoint on zoom out, fog of war = progress. Call edges come from static analysis; Claude writes the words. Spec: [`docs/design/05-the-atlas.md`](docs/design/05-the-atlas.md).

## Output ladder (cards attached to Atlas nodes)
`MAP → FLOW → WHY → JUDGE → STEER`
- **Map:** interactive architecture graph, place-it-on-the-map, guided tours, domain glossary.
- **Flow:** trace the request (file-level Parsons), predict the behavior, data lifecycle.
- **Why:** decision cards (auto-ADRs), "Why not X?", explain-it-back (LLM-graded).
- **Judge:** spot the injected bug, review this diff, which AI answer is better, security/cost smell test.
- **Steer:** blast radius, write the prompt, small fixes by hand.

MVP priority: **Atlas (Z0–Z3) with predict + checkpoints** → diff digest → decision cards → trace/predict → spot the bug → explain-it-back.
Card system (every card, states, grading, sessions, data contracts, web sync): [`docs/design/03-card-system.md`](docs/design/03-card-system.md). Handoff prompt for the design AI: [`docs/design/04-design-prompt.md`](docs/design/04-design-prompt.md). Keep both in sync.
Learning research, sources and the format catalogue: [`docs/research/01-how-to-learn-a-codebase.md`](docs/research/01-how-to-learn-a-codebase.md).

## Anti-goals
- Line-level fill-in-the-blank or syntax quizzes as a primary format.
- Generic programming courses disconnected from the user's repo.
- Passive wikis or summaries with no retrieval practice (that's DeepWiki, not us).
- Walls of text, or detail before overview. If the product feels like reading Claude's chat answers, it has failed.
- Server-side LLM calls or usage-based AI credits.
- Presenting guessed rationale as fact. If the "why" is inferred, label it as a hypothesis.

## Repository status
Early stage: research and vision only. Leaning toward a TypeScript MCP server using `@modelcontextprotocol/ext-apps`, but nothing is built yet. Update this file when the stack, structure and commands exist (build, test, run).

## Working conventions
- Product and docs language: English.
- Put research and product thinking in `docs/`. Number files across `docs/research/` and `docs/design/` (`NN-topic.md`).
- When adding a new output format, document it in the research doc's catalogue first: what it trains, its evidence basis, how it's generated from the repo, and which widget/tool renders it.
- Tool naming: `vu_*`. Widget-only tools use `visibility: ["app"]`. Answer keys and UI data go in `structuredContent`; model-facing text goes in `content`.
