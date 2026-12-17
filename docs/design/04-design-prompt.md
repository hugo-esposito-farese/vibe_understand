# Design prompt: Vibe Understand card system

> Copy everything below the line into the design AI. It is self-contained.
> Source of truth for logic: [`03-card-system.md`](03-card-system.md). If you change that file, update this prompt.

---

You are designing the complete UI card system for **Vibe Understand**. Design every card, every state, and the shared design system. A developer will then implement your designs directly, so follow the data contracts exactly.

## 1. The product in 30 seconds

Vibe Understand helps **vibe coders** (founders and makers who build real products with AI coding agents like Claude and barely write code) **understand their own codebase**. Then they can explain the technical choices, spot when the AI is wrong, and steer it better.

It runs **inside Claude as MCP Apps**: interactive HTML widgets that appear directly in the Claude chat. Claude reads the user's repository and generates the content (questions, explanations, maps). Our widgets render it and make it interactive. Every card is also saved and **replayable on our website**, so the same components must work in both places.

The user is smart and motivated but **not a trained engineer**. They should feel: *"I finally get what my app does, and I can hold my own with the AI and with technical people."* They should never feel: *"This is a CS exam and I'm dumb."*

## 2. Where the cards live (hard constraints)

1. **Inside the Claude chat (main surface).** Rendered in a sandboxed iframe.
   - **Inline width: fluid, 360px–760px.** Design for 680px, verify at 380px (mobile) and 760px.
   - **Height grows with content.** No fixed-height scroll containers except code blocks and the map.
   - **Fullscreen mode** is available (the map uses it). Also **picture-in-picture** (small floating panel ~360×480) for the Tour.
   - **Light and dark themes**, following the host. Use CSS custom properties for every color so we can map them to the host's theme variables.
   - **No external resources** (no Google Fonts, no CDN, no remote images). System font stack for UI, system monospace for code. All icons inline SVG.
   - It must sit comfortably inside Claude's chat UI: calm, not shouty, generous whitespace, rounded but not bubbly. It should feel like a premium native part of the conversation, not an ad.
2. **On the website.** The same card components in a page layout (max content width ~760px for cards, full width for the map and dashboard).

## 3. Design principles

- **Plain language, real code.** Questions are in everyday words. Code is shown as evidence, not as the main thing.
- **Challenge first, explanation after.** Feedback is the most important moment. Design it with as much care as the question.
- **Every answer teaches.** After submitting, the user always sees *why* the right answer is right, *why their choice was wrong*, and *where in their code* that is true.
- **Honest about uncertainty.** Content inferred by the AI (not recorded from a real decision) must look clearly different: dashed outline, "Hypothesis" label.
- **Calm motivation.** Light progress cues (progress dots, mastery labels, a small streak). No confetti storms, no coins, no cartoon mascots.
- **Accessible.** WCAG AA contrast in both themes, full keyboard operation (including drag interactions, which need a keyboard alternative), visible focus rings, color never the only signal (pair with icon/text), `prefers-reduced-motion` respected.

## 4. Design system to deliver

### Tokens (CSS custom properties)
- Neutrals (bg, surface, surface-raised, border, text, text-muted)
- Accent
- Semantic: correct, incorrect, partial, warning, info
- **Level colors (5):** MAP, FLOW, WHY, JUDGE, STEER. They must be distinct, work in both themes, and each pair with an icon.
- **Heatmap scale (5 steps)** for comprehension: New → Seen → Shaky → Solid → Mastered. It must read as a progression and be color-blind safe.
- Code syntax palette (light + dark)
- Spacing scale, radius scale, type scale (UI + mono), elevation, motion durations/easings

### Shared atoms (design each with all states)
1. **Level badge**: MAP · FLOW · WHY · JUDGE · STEER (icon + label)
2. **Module chip**: module name, tinted by comprehension
3. **Code ref chip**: `src/app/api/bookings/route.ts:42–58`. Collapsed and expanded (shows the snippet inline)
4. **Code block**: syntax highlight, line numbers, highlighted lines, clickable-line mode (hover, selected, correct, wrong), collapsible when >15 lines, horizontal scroll
5. **Diff block**: file header, +/- lines, line flagging mode
6. **Concept tag** (small pill)
7. **Source badge**: `Captured from build session` / `From commit a1b2c3` / `Added by you` / `Inferred · hypothesis` (inferred is visually distinct)
8. **Confidence picker**: segmented: `Sure` · `Think so` · `Guessing`
9. **Feedback panel**: variants: correct / incorrect / partially correct (with score) / **confident error** ("You were sure, and that's the best moment to learn: here's what's actually going on") / grading in progress (waiting for Claude) / graded by Claude (rubric checklist)
10. **Mastery indicator**: 5-step label + mini bar/ring
11. **Progress strip**: "3 of 8" + dots colored by result (unanswered, correct, wrong, partial, skipped)
12. **Action bar**: secondary "Ask Claude to go deeper", secondary "Open on web", primary "Next →"
13. **Streaming skeleton**: what a card looks like while Claude is still writing it (the card's header appears first, body shimmers). Must look intentional and alive.
14. **Stale banner**: "Your code changed since this card was made" + "Regenerate in Claude"
15. **Buttons, inputs, text area with word counter, segmented control, tooltip, toast**

## 5. Card anatomy (common to all cards)

```
HEADER   [type icon] Card type · [LEVEL badge]          [module chip]   3/8
BODY     Prompt / title
         Context (code block, scenario, mini-map, diff)
         Interaction zone
FOOTER   Confidence picker (question cards)    [Check]     Skip · Hint
──────── after submit ────────
FEEDBACK Result line · Why (2–4 sentences) · Your choice (why it's wrong)
         Evidence (code ref chips) · Source badge (for "why" content)
ACTIONS  Ask Claude to go deeper · Open on web · Next →
```

Universal states for every card: **streaming → ready → answering → submitted (correct / incorrect / partial / confident error) → [waiting for Claude → graded] → reviewed (read-only replay) · skipped · stale · error**.

## 6. Example project (use this content in every mock)

**"Tablebook"**: a restaurant reservation SaaS built by a solo founder with Claude.
Stack: Next.js (App Router), Supabase (Postgres + Auth + Row Level Security), Stripe (deposits), Resend (emails), Vercel cron jobs.
Modules (map nodes):
| id | label | kind | purpose |
|---|---|---|---|
| web | Booking pages | ui | Pages where diners pick a date, time and party size |
| dash | Restaurant dashboard | ui | Where restaurant owners see and manage bookings |
| api_bookings | Bookings API | api | Creates, changes and cancels reservations |
| api_stripe | Stripe webhook | api | Receives payment events from Stripe |
| auth | Auth & permissions | service | Login, and which owner can see which restaurant (RLS) |
| db | Database | db | Tables: restaurants, tables, bookings, users |
| stripe | Stripe | external | Takes the deposit |
| resend | Resend | external | Sends confirmation emails |
| cron | Reminder job | job | Sends reminders 24h before each booking |

Edges: web→api_bookings (calls), dash→api_bookings (calls), api_bookings→db (writes), api_bookings→stripe (calls), stripe→api_stripe (calls), api_stripe→db (writes), api_stripe→resend (calls), cron→db (reads), cron→resend (calls), auth→db (reads), dash→auth (calls).

## 7. The cards to design

For each card, design: the **ready** state, the **answering** state, **every feedback state**, **streaming**, and **reviewed**. Inline at 680px and mobile at 380px, light and dark.

### Hub & summary

**H1. Project Overview ("Your codebase at a glance")**: entry point of every session.
Content: project name + one-line purpose, stack chips, small architecture thumbnail (clickable → fullscreen map), overall comprehension (e.g. "You understand 42% of Tablebook"), module list with heatmap color + mastery label, "4 reviews due", "12 files changed since your last session", three session buttons: **Daily digest (3 min)**, **Deep dive**, **Review**.

**H2. Session Results**: end of a session.
Content: score 6/8, time 7 min, mastery changes per concept ("Stripe webhook idempotency: Shaky → Solid"), a highlighted **"You were sure but wrong"** section (1–2 items, each linking to its explanation), module heatmap before/after, "Next review: Thursday", small streak, buttons "Continue on web" and "One more round".

### Learn cards (show and explain)

**L1. Architecture Map**: the signature visual.
- Inline preview (~680×420) + **fullscreen** explorer.
- Nodes by kind (ui, api, service, db, external, job): distinct shapes or icons. Edges labeled by relation (calls, reads, writes).
- **Heatmap overlay toggle**: node fill shows comprehension.
- Click a node → side panel (bottom sheet on mobile): purpose, key files (code ref chips), concepts with mastery, linked decisions, "Quiz me on this" button.
- Path highlight mode: "Show the booking flow" animates a path across nodes in order.
- Must stay readable with 6–20 nodes. Show how you handle 20.

**L2. Tour Stop**: guided walk ("What happens when a diner books a table", 5 stops).
Stop N/M, mini-map with the current node highlighted, code ref + short snippet, explanation ≤80 words, a "Why it's built this way" line with source badge, and an **embedded check question** (mini Pick One) that unlocks Next. Also design the **PiP** version (~360×480).

**L3. Decision Card**: e.g. "Supabase Row Level Security instead of checking permissions in API routes".
Sections: Context, Decision, Alternatives considered (each with a one-line trade-off), Consequences (+/−), "Revisit if…", source badge, related modules/code refs. Actions: "Test me on this", "Add context / disagree". Show one **captured** and one **inferred** variant side by side.

**L4. Concept Card**: e.g. "Webhook".
Term, plain definition, "In Tablebook" (where it lives + code ref), optional analogy ("like a doorbell Stripe rings when a payment succeeds"), related concepts, mastery. Compact. Often appears between questions.

**L5. Diff Digest**: "What changed since Tuesday".
Commit range + time span, 3-bullet summary, mini-map with changed nodes pulsing, list of changes with **risk tags** (`touches auth`, `DB schema change`, `new dependency`, `deleted code`, `no tests`), each expandable to a diff block, then "Quiz me on these changes (3 questions)".

### Test cards (attempt → graded → feedback)

**T1. Pick One**: "When a diner cancels, where is the deposit refunded?" 4 options, optional code snippet. Feedback shows the rationale for the picked option + the correct one.

**T2. Order the Flow**: "A diner clicks **Book table**. Put these steps in order." 5–6 draggable steps, each with a plain label + small file chip. Optional extra step that doesn't belong ("drag it out"). Keyboard reorder. Feedback: correct order revealed **and replayed as an animated path on a mini-map**; misplaced steps marked.

**T3. Predict the Outcome**: "Stripe sends the same *payment succeeded* event twice. What happens?" Scenario + code snippet + options (choice mode) **or** a text box (free mode). Feedback highlights the exact lines that decide the outcome. If the outcome is a real bug: a callout "This is a real bug in your app. Ask Claude to fix it →".

**T4. Spot the Bug**: a modified copy of the bookings API with a missing ownership check. Step 1: click the buggy line(s) in the code block. Step 2: choose the bug type (4 options: *Missing permission check*, *Missing await*, *Wrong variable*, *No error handling*). Clear label: "Modified copy for practice: your real code is fine" (and a red variant: "Heads up: this bug is in your real code"). Feedback: correct lines marked, explanation, the fix as a small diff.

**T5. Place on the Map**: "Where does the 'send reminder 24h before' logic live?" Drag the item chip onto the right node (or tap item → tap node). Feedback: correct node pulses + its purpose.

**T6. Connect the Map**: map with 3 edges missing. The user draws connections node → node and picks the relation type. Feedback draws the missing edges.

**T7. Blast Radius**: "Tablebook will support restaurant groups: `restaurants` gets a `group_id`. Which parts must change?" Multi-select nodes on the map. Feedback: hits (correct), misses ("you missed this: …"), false alarms ("not affected because…"), and a score like "Caught 4 of 5".

**T8. Why Not X**: "Tablebook uses Supabase Row Level Security for permissions. Why not just check permissions in each API route?" 3–4 trade-off options. Source badge visible. Feedback links to the Decision Card.

**T9. Explain It Back**: the most important open card. "Explain to your investor in 3 sentences how Tablebook makes sure a restaurant owner only sees their own bookings." Audience persona (small avatar + name + role: Investor / New developer / Client / Future CTO). Text area with word counter (max 80). Then:
- **In Claude:** "Waiting for Claude to grade…" state → graded state with a **rubric checklist** (✓ covered / ✗ missing for 3–5 points), a level indicator ("Listed steps" vs "Connected the ideas"), and an **improved version of the user's own answer** (diff-style highlights of what was added).
- **On web:** self-check state: rubric points + exemplar answer revealed, the user ticks what they covered, plus a "Grade with Claude" button.

**T10. Review the Diff**: a 25-line AI-written diff adding a "cancel booking" endpoint with 2 planted issues. The user flags lines (choose issue type per flag) and picks a verdict: **Approve** / **Request changes**. Feedback: found vs missed issues on the diff, verdict correctness.

**T11. Better AI Answer**: "Two AIs proposed how to send booking reminders. Which is better?" Side-by-side A/B (stacked on mobile), code or short plan. Pick one, optionally tag criteria (security, simplicity, cost, maintainability). Feedback: per-criterion verdict table.

**T12. Write the Prompt**: "Write the instruction you'd give Claude to add rate limiting to the bookings API." Text area. Graded like T9 with a checklist (names the right file/module, states constraints, covers edge cases, defines done, avoids scope creep). Exemplar prompt revealed. Extra primary action after grading: **"Use this prompt now"**.

**T13. Match Up**: 4 terms ↔ 4 places ("RLS policy ↔ Database", "Webhook ↔ Stripe webhook", …). Tap-to-pair. Fast, playful but restrained.

### Session container
A single widget plays a **sequence of cards**: progress strip on top, one card visible at a time, smooth transition between cards, cards still being generated show the skeleton. Show the transition between card 2 (feedback) → card 3 (streaming in).

## 8. Data contracts (bind your components to these props exactly)

```ts
type Level = "map" | "flow" | "why" | "judge" | "steer";
type Source = "captured" | "commit" | "inferred" | "user";
type Mastery = "new" | "seen" | "shaky" | "solid" | "mastered";
interface CodeRef { path: string; start_line?: number; end_line?: number; commit?: string; symbol?: string }
interface CodeSnippet { ref: CodeRef; language: string; code: string; highlight_lines?: number[] }
interface Option { id: string; text: string; is_correct: boolean; rationale: string }
interface RubricItem { id: string; point: string; weight: number }
interface MapData {
  nodes: { id: string; label: string; kind: "ui"|"api"|"service"|"db"|"external"|"job"|"config"; purpose: string; key_files: string[]; comprehension?: number /*0..1*/ }[];
  edges: { id: string; from: string; to: string; relation: "calls"|"reads"|"writes"|"subscribes"|"renders"|"imports" }[];
}
interface CardBase { id?: string; type: string; level: Level; module_id?: string; concept_ids: string[]; difficulty?: 1|2|3; refs: CodeRef[]; explanation?: string; source?: Source; confidence_enabled?: boolean }

// test cards
interface PickOne extends CardBase { type: "pick_one"; question: string; code?: CodeSnippet; options: Option[] }
interface OrderFlow extends CardBase { type: "order_flow"; scenario: string; steps: { id: string; label: string; ref?: CodeRef }[]; correct_order: string[]; distractor_step_ids?: string[] }
interface Predict extends CardBase { type: "predict"; scenario: string; code?: CodeSnippet; mode: "choice"|"free"; options?: Option[]; rubric?: RubricItem[]; exemplar?: string; outcome_lines?: CodeRef[]; is_real_bug?: boolean }
interface SpotBug extends CardBase { type: "spot_bug"; code: CodeSnippet; bug_lines: number[]; bug_type: string; type_options: string[]; fix_diff: string; is_real_bug: boolean }
interface PlaceOnMap extends CardBase { type: "place_on_map"; map: MapData; item: { label: string; ref?: CodeRef }; correct_node_id: string }
interface ConnectMap extends CardBase { type: "connect_map"; map: MapData; hidden_edge_ids: string[] }
interface BlastRadius extends CardBase { type: "blast_radius"; change: string; map: MapData; affected: { node_id: string; why: string }[]; not_affected_notes?: { node_id: string; why: string }[] }
interface WhyNot extends CardBase { type: "why_not"; decision_id?: string; question: string; options: Option[] }
interface ExplainBack extends CardBase { type: "explain_back"; prompt: string; audience: "investor"|"new_developer"|"client"|"cto"; max_words: number; rubric: RubricItem[]; exemplar: string }
interface ReviewDiff extends CardBase { type: "review_diff"; diff: string; planted_issues: { file: string; line: number; issue_type: string; explanation: string }[]; expected_verdict: "approve"|"request_changes" }
interface BetterAnswer extends CardBase { type: "better_answer"; task: string; a: string; b: string; better: "a"|"b"; criteria: { name: string; winner: "a"|"b"|"tie"; note: string }[] }
interface WritePrompt extends CardBase { type: "write_prompt"; task: string; rubric: RubricItem[]; exemplar: string }
interface MatchUp extends CardBase { type: "match_up"; pairs: { left: string; right: string }[] }

// grading result for open cards (from Claude)
interface OpenGrade { scores: { rubric_id: string; covered: boolean; note?: string }[]; level: "listed_steps"|"connected_ideas"; improved_answer: string; summary: string }

// learn & hub cards
interface ProjectOverview { type: "project_overview"; name: string; purpose: string; stack: string[]; map: MapData; comprehension: number; modules: { id: string; label: string; mastery: Mastery; comprehension: number }[]; reviews_due: number; files_changed: number }
interface TourStop { type: "tour_stop"; tour_title: string; index: number; total: number; node_id: string; map: MapData; title: string; snippet: CodeSnippet; explanation: string; why?: { text: string; source: Source }; check: PickOne }
interface DecisionCard { type: "decision"; title: string; context: string; decision: string; alternatives: { name: string; tradeoff: string }[]; consequences: { positive: string[]; negative: string[] }; revisit_if: string; source: Source; source_detail?: string; date?: string; module_ids: string[]; refs: CodeRef[] }
interface ConceptCard { type: "concept"; term: string; definition: string; in_project: string; ref?: CodeRef; analogy?: string; related: string[]; mastery: Mastery }
interface DiffDigest { type: "diff_digest"; range: { from: string; to: string; since_label: string }; summary: string[]; changed_node_ids: string[]; map: MapData; changes: { title: string; risk_tags: string[]; diff: string; refs: CodeRef[] }[]; quiz_count: number }
interface SessionResults { type: "session_results"; score: number; total: number; minutes: number; concept_changes: { concept: string; from: Mastery; to: Mastery }[]; confident_errors: { concept: string; card_id: string }[]; module_deltas: { id: string; label: string; before: number; after: number }[]; next_review: string; streak_days: number; web_url: string }
```

## 9. What to deliver back

1. **Design system:** the token sheet (CSS variables for light + dark) and the atom gallery with all states.
2. **Every card above**, in every state listed, at 680px and 380px, light and dark. H1/H2/L1/T7 also in web layout. L1 in fullscreen. L2 in PiP.
3. **Implementation-ready code:** React + TypeScript components (one per card + shared atoms), styled with **plain CSS / CSS Modules using the tokens**. No Tailwind CDN, no external fonts, no external icon libraries (inline SVG). Props must match the contracts in section 8. Include a **gallery page** that renders every card in every state with the Tablebook sample data (export the sample data as JSON fixtures).
4. **Interaction specs:** for drag (T2, T5, T6), click-line (T4, T10), map (L1, T5–T7) and transitions, describe the behavior, keyboard alternatives, and motion timings.
5. **A short rationale** for key decisions (level colors, heatmap scale, how feedback is made encouraging, how "inferred" is distinguished).

Quality bar: this should feel like a well-crafted product from a top design team, as clear as Linear, as calm as Notion, as engaging as Brilliant. Every card should be obvious to use within 2 seconds without instructions.
