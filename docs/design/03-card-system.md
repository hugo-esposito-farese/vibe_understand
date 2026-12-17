# The Vibe Understand card system

> Source of truth for every card: what it is for, what data it takes, how it behaves, how it's graded, and how it moves between Claude (MCP Apps) and the website.
> Builds on [`01-how-to-learn-a-codebase.md`](../research/01-how-to-learn-a-codebase.md) (what to teach) and [`02-mcp-apps-first.md`](../research/02-mcp-apps-first.md) (where it runs).
> The handoff prompt for the design AI is [`04-design-prompt.md`](04-design-prompt.md).
>
> **Update: the [Atlas](05-the-atlas.md) is the core surface.** It's a zoomable, top-down tree of the codebase (Story → System → Flows → Call tree → Annotated code). The cards below are **attached to Atlas nodes**: checkpoints, predictions, deeper tests. They are not a separate quiz product. Read doc 05 first.

---

## 0. Extra research behind the card design

| Finding | Evidence | Rule it creates |
|---|---|---|
| **Elaborated feedback** (explaining why) beats "correct/incorrect" and beats just showing the right answer | Van der Kleij et al. 2015 meta-analysis: EF g=0.49, show-correct-answer 0.32, right/wrong only 0.05 ([Leiden](https://scholarlypublications.universiteitleiden.nl/access/item%3A2983255/view)). Zeng et al. 2024: EF and answer-until-correct are the most effective ([Springer](https://link.springer.com/article/10.1007/s10984-024-09501-4)) | Every question card shows **why**: why the answer is right, why the user's choice was wrong (**a written rationale for every distractor**), and a link to the code that proves it |
| **Hypercorrection:** mistakes made with high confidence get corrected *more* after feedback | Butterfield & Metcalfe 2001, replicated in classrooms ([PubMed](https://pubmed.ncbi.nlm.nih.gov/29781391/)). These errors can come back after a week ([PubMed](https://pubmed.ncbi.nlm.nih.gov/21989771/)) | An optional **confidence step** ("Sure / Think so / Guessing"). Confident errors get highlighted in feedback and **scheduled for review sooner** |
| **Building a concept map** beats studying a ready-made one | Schroeder et al. 2018: constructing g=0.72 vs studying g=0.43 ([Springer](https://link.springer.com/doi/10.1007/s10648-017-9403-9)) | The graph is not only something to look at. Add **Build the Map** and **Place on the Map** cards where the user creates the structure |
| **Distractors** should come from real misconceptions, be plausible, have parallel form, and avoid "all of the above" | Haladyna, Downing & Rodriguez 2002 ([summary](https://www.schreyerinstitute.psu.edu/pdf/Multiple_Choice_Item_Writing_Rules.pdf)) | Rules in the generation prompts. 3–4 options, each wrong option based on a believable misunderstanding |
| **Spaced repetition** works best with a memory model | FSRS (stability / difficulty / retrievability), open source, used in Anki ([FSRS](https://www.github.com/open-spaced-repetition/free-spaced-repetition-scheduler), [Anki docs](https://docs.ankiweb.net/faqs/what-spaced-repetition-algorithm.md)) | Schedule reviews **per concept** with FSRS (`ts-fsrs`). Cards are just ways of testing a concept |
| **Challenge first, with feedback while reasoning is fresh** | Brilliant's approach ([Brilliant](https://brilliant.org/help/why-brilliant/)) + PRIMM (predict first) | A session opens with a question, not a lecture. Explanation cards come *after* an attempt or between attempts |

---

## 1. Core concepts

```
Project ─┬─ Module (graph node: folder/service/file group)
         │     └─ Concept (atomic thing to understand: "Stripe webhook verifies signature")
         ├─ Decision (why X was chosen: captured | commit | inferred)
         ├─ Card (a way to learn or test one or more Concepts)
         ├─ Session (ordered list of Cards, one study sitting)
         └─ Attempt (user × Card → result, confidence, time)  ──► updates Concept mastery + FSRS schedule
```

- **Concept** is the unit of knowledge. Mastery and spaced repetition are tracked per concept, never per card. So the same concept can be tested by different cards next time, and the user can't just memorize one question.
- **Module comprehension** = weighted mean of the mastery of its concepts × coverage (concepts seen / concepts known). This drives the **heatmap**.
- **Project comprehension score** = weighted by module importance (centrality in the graph + how often it changes).

### Concept mastery
- Each concept has an FSRS state (`stability`, `difficulty`, `due`, `last_review`) and a `mastery` from 0 to 1 that we show in the UI. Mastery is computed from current retrievability and how hard the passed formats were. A pass on a JUDGE/STEER card counts more than a pass on a MAP card.
- Mapping an attempt to an FSRS rating:
  - wrong → `Again`
  - correct with "Guessing" → `Hard`
  - correct with "Think so" → `Good`
  - correct with "Sure" and fast → `Easy`
  - wrong with "Sure" → `Again` + a flag `confident_error`, with the next review capped at 1 day.
- Partial credit (multi-select, ordering, explain-back) maps to Hard/Good based on score thresholds (<0.5 Again, <0.8 Hard, else Good).

### Mastery labels shown to the user (no raw numbers on cards)
`New` → `Seen` → `Shaky` → `Solid` → `Mastered` (≥0.85 and stability > 21 days).

---

## 2. Anatomy shared by every card

```
┌──────────────────────────────────────────────────────────┐
│ [icon] CARD TYPE · LEVEL badge         module chip  1/7  │  header
├──────────────────────────────────────────────────────────┤
│ Prompt (the question or the title)                       │  body
│ Context: code block / diagram / scenario                 │
│ Interaction zone (options, drag, click lines, text)      │
├──────────────────────────────────────────────────────────┤
│ Confidence: ( Sure ) ( Think so ) ( Guessing )  [optional]│
│ [ Check ]                                   Skip · Hint  │  footer
└──────────────────────────────────────────────────────────┘
        ▼ after submit
┌──────────────────────────────────────────────────────────┐
│ ✓ Correct / ✗ Not quite / ◐ Partly right   (+ confident-error callout)│
│ Why: explanation (2–4 sentences, plain language)         │
│ Your choice: why it is wrong (distractor rationale)      │
│ Evidence: code ref chips → open file at lines            │
│ Source badge (for "why" content): Captured / Commit / Inferred │
│ [ Ask Claude to go deeper ]  [ Open on web ]  [ Next → ] │
└──────────────────────────────────────────────────────────┘
```

### Shared atoms (the design system must define these)
| Atom | Purpose |
|---|---|
| **Level badge** | MAP · FLOW · WHY · JUDGE · STEER. Each has its own color and icon, used everywhere |
| **Module chip** | Name of the module, colored by its comprehension (heatmap scale) |
| **Code ref chip** | `src/app/api/stripe/route.ts:42–58`. Click to expand an inline snippet. On web, also link to GitHub |
| **Code block** | Syntax-highlighted, line numbers, optional highlighted lines, clickable lines (Spot the Bug), collapsible long blocks |
| **Diff block** | Unified diff with +/- lines, file header |
| **Concept tag** | Small pill naming the concept being tested |
| **Source badge** | `Captured from build session` · `From commit a1b2c3` · `Inferred by Claude`. Inferred must look clearly different (dashed outline + "hypothesis" wording) |
| **Confidence picker** | 3 segmented options. Optional per card, on by default for question cards |
| **Feedback panel** | Correct / incorrect / partial, explanation, distractor rationale, evidence, confident-error callout |
| **Mastery indicator** | 5-step label + small ring/bar |
| **Progress strip** | Card N of M in the session, dots colored by result |
| **Action bar** | Ask Claude · Open on web · Next |
| **Streaming skeleton** | Placeholder shapes shown while Claude is still writing the card (see §5) |
| **Empty / error state** | e.g. "This file no longer exists at this line" (a reference that failed validation) |

### Universal card states
`streaming` → `ready` → `answering` → `submitted` → (`grading_by_claude` → `graded`) → `reviewed` (read-only replay).
Plus `skipped`, `stale` (code changed since the card was generated, shown with a warning and a "regenerate in Claude" action), `text_fallback` (hosts without MCP Apps; Markdown version from `content`).

---

## 3. The card catalogue

Two families: **Learn cards** (show and explain, little or no grading) and **Test cards** (an attempt that gets graded and updates mastery). Plus **Hub/Summary cards**.

### 3.1 Hub & summary cards

#### H1. Project Overview ("Your codebase at a glance")
- **Purpose:** the home screen and entry point. Answers "what is this thing and how well do I know it?"
- **Content:** project name, one-sentence purpose, stack chips (Next.js, Supabase, Stripe…), mini architecture thumbnail, project comprehension score, module heatmap list, due reviews count, "changed since last session" count, recommended next session (3 buttons: Daily digest · Deep dive · Review).
- **Interactions:** click a module → Deep dive in that module (sends `ui/message` to Claude). Click a recommended session → starts it. Open the map fullscreen.
- **Opened by:** `vu_start_session` (also the `global` entrypoint).

#### H2. Session Results
- **Purpose:** close the loop. Show progress, celebrate, and say what comes next.
- **Content:** score (x/y), time, mastery changes per concept (Shaky → Solid), **"You were sure but wrong"** list (confident errors, linked to their explanation), module heatmap delta, next review date, streak (light, not gamified heavily), CTA "Continue on web" / "One more round".
- **Grading:** none. Data from the server.

### 3.2 Learn cards

#### L1. Architecture Map (explore mode)
> Superseded as the main surface by **the Atlas** ([05](05-the-atlas.md)). The Atlas's Z1 "System" level *is* this map. What follows still describes the Z1 view and the map used inside T5–T7.
- **Level:** MAP. **Display:** inline preview + fullscreen.
- **Purpose:** a spatial mental model. Which boxes exist, how they connect, where data flows.
- **Content:** nodes = modules (type: `ui`, `api`, `service`, `db`, `external`, `job`, `config`), edges = relations (`calls`, `reads`, `writes`, `subscribes`, `renders`), each node with a one-line purpose + key files + comprehension color. Edges come from **static analysis** (exact). Purposes and grouping come from Claude.
- **Interactions:** pan/zoom, click a node → side panel (purpose, key files, concepts with mastery, decisions linked, "Quiz me on this" button). Toggle the heatmap overlay. Highlight a path ("show the checkout flow"). Filter by layer.
- **Variants:** `full`, `focus(module)` (1-hop neighborhood), `flow(path)` (highlights a sequence, used by Tour and Order the Flow feedback).

#### L2. Tour Stop
- **Level:** MAP/FLOW. **Display:** inline or PiP.
- **Purpose:** a guided walk along a critical path ("What happens when a customer books a table").
- **Content:** stop N/M, title, mini-map with the current node highlighted, code ref + short snippet, explanation (≤80 words), a **"why it's built this way"** line with source badge, and a **check question** (a mini Pick One) required before Next.
- **Interactions:** next/prev (next locked until the check question is answered), jump on the mini-map.

#### L3. Decision Card (auto-ADR)
- **Level:** WHY.
- **Purpose:** make the AI's technical choices explicit and explainable.
- **Content:** title ("Supabase Auth instead of NextAuth"), context (the problem), decision, alternatives considered (each with 1-line trade-off), consequences (+ / −), "what would make us revisit this", source badge (captured / commit / inferred), date, related modules and code refs.
- **Interactions:** flip or expand to "Test me" → generates a Why Not X card. "Disagree / add context" → the user corrects it, stored as `source: user`.

#### L4. Concept Card
- **Level:** MAP.
- **Purpose:** glossary of the project's own domain and technical terms ("Webhook", "RLS policy", "Booking", "Edge function").
- **Content:** term, plain-language definition, **"in your project"** (where it lives, with code ref), analogy (optional), related concepts, mastery.
- **Interactions:** none (expand/collapse). Used as micro-explanations between test cards.

#### L5. Diff Digest
- **Level:** FLOW/JUDGE.
- **Purpose:** the daily habit. "What did the AI change since you last looked?"
- **Content:** commit range + time span, summary (3 bullets max), changed modules on a mini-map (pulse effect), list of notable changes with risk tags (`new dependency`, `touches auth`, `DB schema change`, `deleted code`, `no tests`), then 3–5 test cards on these changes (embedded session).
- **Interactions:** expand a change → see the diff block. Start quiz.

### 3.3 Test cards

Every test card has: `concept_ids`, `refs`, `level`, `difficulty (1–3)`, `explanation`, `evidence refs`, and optional confidence. **Closed** cards are graded locally (instantly, no tokens). **Open** cards are graded by Claude (in Claude) or by a self-check against a rubric (on the web).

| # | Card | Level | Interaction | Grading |
|---|---|---|---|---|
| T1 | Pick One | any | choose 1 of 3–4 | closed |
| T2 | Order the Flow | FLOW | drag to reorder 4–7 steps | closed, partial |
| T3 | Predict the Outcome | FLOW | read scenario + code → choose (or type) | closed / open |
| T4 | Spot the Bug | JUDGE | click the buggy line(s), then pick the bug type | closed, partial |
| T5 | Place on the Map | MAP | drop an item onto the right node | closed |
| T6 | Connect the Map | MAP | draw the missing edges between nodes | closed, partial |
| T7 | Blast Radius | STEER | select all nodes affected by a change | closed, partial (precision/recall) |
| T8 | Why Not X | WHY | choose the best reason among trade-offs | closed |
| T9 | Explain It Back | WHY | free text (with an audience) | open, rubric |
| T10 | Review the Diff | JUDGE | approve / request changes + flag issues on lines | closed + open comment |
| T11 | Better AI Answer | JUDGE | pick A or B + reason | closed + optional open |
| T12 | Write the Prompt | STEER | free text instruction to an AI | open, rubric checklist |
| T13 | Match Up | MAP | match 4 terms ↔ 4 files/roles | closed, partial |

#### T1. Pick One
- **Use:** quick concept checks, "what does this module do", "where does X happen".
- **Data:** `question`, optional `code`, `options[3–4]` each with `text` + `is_correct` + `rationale`.
- **Feedback:** correct answer + the rationale for the option the user picked. Answer-until-correct mode is optional (for warm-ups).

#### T2. Order the Flow (file-level Parsons)
- **Use:** "A customer clicks **Book table**. Put these steps in order."
- **Data:** `scenario`, `steps[4–7]` each with `label` (plain language), `ref` (file/function), correct order. Optional `distractor_steps` (1 step that doesn't belong, to be dragged out).
- **Interactions:** drag handles, plus keyboard up/down for accessibility. Each step shows a small file chip.
- **Grading:** score = longest correct subsequence / n. Feedback replays the correct order **on the mini-map as an animated path** (L1 `flow` variant).

#### T3. Predict the Outcome
- **Use:** "What happens if the Stripe webhook arrives twice?" / "What does the user see if Supabase is down?"
- **Data:** `scenario`, `code` (relevant snippet), mode `choice` (options with rationale) or `free` (rubric + exemplar answer).
- **Feedback:** the real code path, highlighted lines that decide the outcome. If the real behavior is a bug, offer: "Want Claude to fix it?" (`ui/message`). Learning turns into building.

#### T4. Spot the Bug
- **Use:** train the most important skill for overseeing AI (the biggest gap in the Anthropic RCT).
- **Data:** `code` (a **realistic mutation** of the user's real code: missing auth check, missing `await`, off-by-one, wrong env var, unescaped input, no error handling, race condition, N+1 query), `bug_lines[]`, `bug_type` (from a fixed list), `explanation`, `fix` (diff). Clearly labeled "This is a modified copy of your code. Your real code is fine" (or "…and your real code has this bug!" if Claude found a real one).
- **Interactions:** step 1 click line(s) → step 2 pick the bug type (4 options) → reveal.
- **Grading:** line hit (0.6) + type (0.4).

#### T5. Place on the Map
- **Data:** the map (focus variant) + `item` (a file, function, or responsibility like "sends confirmation email") + `correct_node_id`.
- **Interactions:** drag the item card onto a node, or tap item then tap node.
- **Feedback:** the correct node pulses, plus a 1-line purpose of that node.

#### T6. Connect the Map
- **Data:** map with 2–4 **edges hidden**. The user draws them (node → node, choose the relation type).
- **Grading:** per edge. Feedback draws the missing edges with labels.

#### T7. Blast Radius
- **Use:** "We're adding team accounts: the `users` table gets an `org_id`. Which parts must change?"
- **Data:** `change_description`, map, `affected_node_ids` (from the static dependency graph + Claude), `explanations_per_node`.
- **Interactions:** multi-select nodes, then Submit.
- **Grading:** F1 score. Feedback shows hits (green), misses (orange, "you missed"), false alarms (grey, "not affected because…").

#### T8. Why Not X
- **Use:** explain technical choices. "Your app uses Supabase Row Level Security for permissions. Why not just check permissions in the API routes?"
- **Data:** `decision_id`, `question`, `options` (trade-off statements with rationales), source badge.
- **Feedback:** links to the full Decision Card.

#### T9. Explain It Back
- **Use:** the strongest test of real understanding (EiPE + self-explanation).
- **Data:** `prompt`, `audience` (`investor` | `new developer` | `non-technical client` | `future CTO`), `max_words`, `rubric[]` (3–5 key points each with weight), `exemplar_answer`, `solo_target: relational`.
- **Interactions:** text area with word counter, audience persona shown as a small avatar ("Explain to your investor, Sarah, in 3 sentences").
- **Grading in Claude:** the widget sends `ui/message` ("Grade my explanation for card X: …"). Claude grades against the rubric and the real code, then calls `vu_grade_open(card_id, scores, feedback)`, which updates the card. The card shows a rubric checklist (✓ covered / ✗ missing), a SOLO level ("You listed steps, now connect them: *why* does it matter?"), and an improved version of *their* answer.
- **Grading on web:** self-check. Show the rubric points + exemplar; the user ticks what they covered (honest self-assessment), or clicks "Grade with Claude" (deep link / copy prompt).

#### T10. Review the Diff
- **Use:** practice being the reviewer of AI work.
- **Data:** `diff` (real recent commit or synthetic), `planted_issues[]` (line, type, explanation), `verdict_expected` (`approve` | `request_changes`).
- **Interactions:** click lines to flag (pick issue type), choose verdict, optional comment.
- **Grading:** issues found (recall) + verdict. Comment optionally graded by Claude.

#### T11. Better AI Answer
- **Use:** build taste. Compare two AI proposals for the same task.
- **Data:** `task`, `answer_a`, `answer_b` (code or plan), `better`, `criteria` (security, simplicity, cost, maintainability) with per-criterion verdicts, `explanation`.
- **Interactions:** pick A/B, then optionally tag which criteria made the difference.

#### T12. Write the Prompt
- **Use:** steering. "Write the instruction you'd give Claude to add rate limiting to the booking API."
- **Data:** `task`, `rubric_checklist` (mentions the right file/module, states constraints, mentions edge cases, defines done/tests, avoids over-scoping), `exemplar_prompt`.
- **Grading:** in Claude via `ui/message` → `vu_grade_open`. On web, self-check against the checklist. Bonus action: **"Use this prompt now"** sends it to Claude for real.

#### T13. Match Up
- **Use:** fast warm-up, low effort. 4 terms ↔ 4 places/roles.
- **Grading:** per pair.

---

## 4. Sessions: how cards are put together

Claude assembles sessions following our method (MCP prompts). The server returns a **plan** in `vu_start_session` (due concepts, weak modules, recent changes), and Claude fills it with content.

| Session type | Length | Recipe |
|---|---|---|
| **Explore** (default) | open-ended | Atlas: Z0 story → pick a flow → zoom level by level. Predict before zoom, checkpoint on zoom out, Explain-this-level at milestones |
| **First Look** (new project) | 12–15 min | Atlas Z0 → Z1 → Z2 with 1 flow taken down to Z3 (predict + checkpoints) → L3 ×2 → T8 → T9 → H2 |
| **Daily Digest** | 3–5 min | L5 → 3 test cards on the changes (≥1 JUDGE) → H2 mini |
| **Deep Dive** (one module) | 8–10 min | L1 focus → L4 ×1–2 → T1 → T3 → T4 → L3 → T9 → H2 |
| **Review** (spaced) | 3–6 min | due concepts, **different card type than last time**, interleaved across modules → H2 |
| **Pitch Prep** ("explain my tech to an investor/client") | 6–8 min | H1 → L3 top decisions → T8 ×2 → T9 (audience=investor) ×2 → H2 |
| **Before You Prompt** (steer) | 4–6 min | T7 blast radius → T12 write the prompt → "Use this prompt now" |

Composition rules:
0. **Overview before detail** (elaboration theory). Never show Z3/Z4 content about an area whose Z1/Z2 the user hasn't seen. Questions about an area come after it has been explored on the Atlas.
1. **Start with a question** (challenge first), unless it's Explore or First Look.
2. **Interleave** modules and levels. Never 3 cards of the same type in a row.
3. **Climb the ladder** within a session: MAP/FLOW → WHY → JUDGE/STEER.
4. Each session has **≥1 open card** (T9 or T12) when the session is longer than 5 min.
5. **Confident errors** from the last session come back first.
6. Learn cards (L2–L4) appear **after a failed attempt** on that concept, or as a short intro. Never more than 2 learn cards in a row.

---

## 5. Lifecycle inside Claude (MCP Apps)

1. User: "Help me understand my codebase" (or `/vu-start`).
2. Claude calls `vu_start_session` → H1 widget plus a text plan for Claude.
3. Claude reads the repo and calls `vu_session(cards[])` (one widget playing a sequence of cards) or a single-card tool.
4. **Streaming:** `tool-input-partial` arrives. The widget shows the progress strip immediately and renders each card **as soon as its JSON object is complete**. Cards still streaming show the skeleton. The user can start card 1 while Claude writes card 5.
5. The widget calls app-only `vu_register_cards` → the server validates refs (file exists, lines in range), stores cards, returns stable `card_id`s + **web URLs**.
6. Closed answers → `vu_record_attempt` (app-only) → server updates FSRS/mastery → feedback shown locally.
7. Open answers → `ui/message` to Claude → Claude calls `vu_grade_open` → the widget receives the result and updates the card.
8. After each card, `ui/update-model-context` silently tells Claude the result ("user missed concept X with high confidence"), so Claude can adapt if the user keeps chatting.
9. End → H2 Session Results with "Continue on web".

---

## 6. Claude ↔ website sync

**Rule: Claude creates, the website replays.** Generation needs AI, so it happens in Claude. Practice, review and progress don't, so they also work on the web.

- Every card generated in Claude is **saved on our server** with a stable ID and a permanent URL: `app.vibeunderstand.com/p/{project}/s/{session}` and `/c/{card}`. Each card has an **"Open on web"** action. The session results card has **"Continue on web"**.
- To make cards playable on the web **without AI**, Claude generates everything needed at creation time: answer keys, distractor rationales, explanations, **rubric + exemplar answer** for open cards. Open cards on the web use **self-check against the rubric**, with an optional "Grade with Claude" button that deep-links back (or copies a ready prompt).
- **Spaced reviews on the web** replay stored cards for due concepts. Mix it up by shuffling options, using another stored card for the same concept, or a "Generate fresh questions in Claude" button when the pool is exhausted.
- **The web adds:** full-page map, progress dashboard (heatmap over time, mastery per concept, decision library, history of sessions), review queue, sharing a read-only "architecture explainer" (decision cards + map) with a co-founder/investor.
- **One component library** renders cards in both places. The MCP App HTML bundles the same components. Only the "shell" differs (iframe inline vs web page).
- Progress is the same everywhere: an answer on the web updates the same FSRS state that Claude reads at the next `vu_start_session`.

---

## 7. Data contracts (draft)

```ts
type Level = "map" | "flow" | "why" | "judge" | "steer";
type Source = "captured" | "commit" | "inferred" | "user";

interface CodeRef { path: string; start_line?: number; end_line?: number; commit?: string; symbol?: string }
interface CodeSnippet { ref: CodeRef; language: string; code: string; highlight_lines?: number[] }

interface CardBase {
  id?: string;                    // assigned by server
  type: CardType;
  level: Level;
  module_id?: string;
  concept_ids: string[];          // required for test cards
  difficulty?: 1 | 2 | 3;
  refs: CodeRef[];                // evidence, validated server-side
  explanation?: string;           // elaborated feedback, plain language
  source?: Source;                // for why-content
  confidence_enabled?: boolean;   // default true for test cards
}

interface Option { id: string; text: string; is_correct: boolean; rationale: string }

interface PickOne extends CardBase { type: "pick_one"; question: string; code?: CodeSnippet; options: Option[] }
interface OrderFlow extends CardBase { type: "order_flow"; scenario: string; steps: { id: string; label: string; ref?: CodeRef }[]; correct_order: string[]; distractor_step_ids?: string[] }
interface Predict extends CardBase { type: "predict"; scenario: string; code?: CodeSnippet; mode: "choice" | "free"; options?: Option[]; rubric?: RubricItem[]; exemplar?: string; outcome_lines?: CodeRef[] }
interface SpotBug extends CardBase { type: "spot_bug"; code: CodeSnippet; bug_lines: number[]; bug_type: BugType; type_options: BugType[]; fix_diff: string; is_real_bug: boolean }
interface PlaceOnMap extends CardBase { type: "place_on_map"; map: MapData; item: { label: string; ref?: CodeRef }; correct_node_id: string }
interface ConnectMap extends CardBase { type: "connect_map"; map: MapData; hidden_edge_ids: string[] }
interface BlastRadius extends CardBase { type: "blast_radius"; change: string; map: MapData; affected: { node_id: string; why: string }[]; not_affected_notes?: { node_id: string; why: string }[] }
interface WhyNot extends CardBase { type: "why_not"; decision_id?: string; question: string; options: Option[] }
interface ExplainBack extends CardBase { type: "explain_back"; prompt: string; audience: "investor" | "new_developer" | "client" | "cto"; max_words: number; rubric: RubricItem[]; exemplar: string }
interface ReviewDiff extends CardBase { type: "review_diff"; diff: string; planted_issues: { file: string; line: number; issue_type: string; explanation: string }[]; expected_verdict: "approve" | "request_changes" }
interface BetterAnswer extends CardBase { type: "better_answer"; task: string; a: string; b: string; better: "a" | "b"; criteria: { name: string; winner: "a" | "b" | "tie"; note: string }[] }
interface WritePrompt extends CardBase { type: "write_prompt"; task: string; rubric: RubricItem[]; exemplar: string }
interface MatchUp extends CardBase { type: "match_up"; pairs: { left: string; right: string }[] }

interface RubricItem { id: string; point: string; weight: number }
interface MapData { nodes: { id: string; label: string; kind: "ui"|"api"|"service"|"db"|"external"|"job"|"config"; purpose: string; key_files: string[]; comprehension?: number }[];
                    edges: { id: string; from: string; to: string; relation: "calls"|"reads"|"writes"|"subscribes"|"renders"|"imports" }[] }

interface Attempt { card_id: string; answer: unknown; score: number; confidence?: "sure"|"think"|"guess"; ms: number; graded_by: "local"|"claude"|"self" }
```

---

## 8. Rules for generation (go into MCP prompts)
1. Every test card cites ≥1 real `CodeRef`. No card is about code that isn't in the repo.
2. Plain language first. Technical term second, in parentheses ("a webhook (a message Stripe sends your server)").
3. Distractors = believable misunderstandings of *this* codebase, parallel in length/form, no "all of the above", no trick questions.
4. Every option has a rationale. Every card has an explanation ≤ 80 words.
5. "Why" content without a captured source → `source: "inferred"` and hedged wording ("Likely because…").
6. Spot the Bug mutations must be realistic AI mistakes, never contrived syntax errors.
7. Prefer JUDGE/STEER cards on code that changed recently or touches auth, payments, data deletion, or secrets.
8. Difficulty adapts: two correct answers in a row → step up a level on the ladder. A confident error → a learn card + an easier card on the same concept.
