# The Atlas: zoomable top-down understanding (core of the product)

> Status: **core product surface.** Everything else (quizzes, decision cards, digests) attaches to it.
> Sources: founder's own experience + research below. Cards: [`03-card-system.md`](03-card-system.md). Design handoff: [`04-design-prompt.md`](04-design-prompt.md).

---

## 1. The founder's experience (our first user)

**What failed:**
- Asking Claude questions about the repo produced **walls of text**. Hours of reading, writing, and going down into syntax, and at the end of the day **still no clear picture** and no mastery.
- Without a map, the user went **too deep too early** (syntax, details) before understanding the whole.

**What worked (done by hand, in a notebook):**
1. Draw the **whole architecture as a simple tree first**: the top level, explained simply "like to a kid". Understand the big picture, not the details.
2. Pick a function: write what it calls as a **subtree** with the names of the called functions.
3. **Open a new page** for one of those functions, draw *its* subtree, and so on.
4. Go **deeper step by step**, only when the level above is clear.

**The problem:** doing it by hand took a lot of time.
**The product opportunity:** generate that notebook automatically, keep it interactive, keep it correct, and turn it into learning.

---

## 2. What the research says about this method

It isn't just one person's preference. It matches several well-established findings:

| Principle | Evidence | What it says about the founder's method |
|---|---|---|
| **Elaboration theory: the "zoom lens"** (Reigeluth) | Teaching should go from general to detailed. The first lesson gives an *epitome* of everything that follows, then the learner zooms in ([summary](https://edutechwiki.unige.ch/en/Elaboration_theory), [Reigeluth & Stein](https://link.springer.com/content/pdf/10.1007/BF00177327.pdf)) | "See the whole simply first, then zoom in" is exactly this model |
| **Overview first, zoom and filter, details on demand** (Shneiderman) | The core rule for designing information-exploration interfaces ([paper](https://webspace.science.uu.nl/~telea001/uploads/VACourse/Shneiderman96.pdf), [guide](https://data.europa.eu/apps/data-visualisation-guide/the-information-seeking-mantra)) | The tree is the overview. Opening a node is the zoom. Code is the details on demand |
| **Top-down comprehension** (Brooks) | Programmers understand code by forming hypotheses about the purpose from the top, then checking them lower down using "beacons" such as function names ([von Mayrhauser & Vans](https://www.cs.kent.edu/~jmaletic/cs69995-PC/papers/von_mayrhauser-1995.pdf), [beacons](https://tobiasduerschmid.github.io/SEBook/development_practices/beacons.html)) | Good function names on tree nodes act as beacons. The user can understand a level without reading its code |
| **Call-graph exploration helps** | Developers using call-graph tools succeeded more often on maintenance tasks and finished faster. Developers navigate by finding an **anchor**, then following paths from it ([Blaze](https://almeida.informatik.rwth-aachen.de/publications/kraemer2012a.pdf), [Stacksplorer](https://almeida.informatik.rwth-aachen.de/publications/karrer2011b.pdf)) | "This function calls these functions" is the right structure. The anchor should be a **user action** |
| **Text next to the picture** (Mayer) | Spatial contiguity (words placed next to the graphic) d≈0.82. Signaling (highlighting what matters) ≈0.86. Coherence (cutting extra material) ≈0.86 ([UNH summary](https://www.unh.edu/teaching-learning-resource-hub/sites/default/files/media/2023-06/itow-research-based-principles-for-designing-multimedia-instruction-mayer.pdf), [Cambridge handbook](https://cambridge.org/core/books/cambridge-handbook-of-multimedia-learning/principles-for-reducing-extraneous-processing-in-multimedia-learning/F29A19FCD34C542806F736E0661C05F5)) | Explaining in a chat wall *separate* from any picture is the worst layout. The explanation must sit **on or next to the node** and be short |
| **Advance organizers** (Ausubel) | Giving a high-level structure before the details helps people take in new material (evidence is mixed in places) ([overview](https://edutechwiki.unige.ch/en/Advance_Organizer)) | The top-level tree is the organizer that everything else attaches to |
| **Building beats viewing** (concept maps) | Constructing g=0.72 vs studying g=0.43 ([Schroeder et al. 2018](https://link.springer.com/doi/10.1007/s10648-017-9403-9)) | The founder *built* the tree, which is part of why it worked. Keep a light "predict the subtree" step so the user still builds, without the hours of manual work |
| **Retrieval practice** | See doc 01 | Short checkpoints while moving through the tree, so the understanding sticks |

**Conclusion:** the founder's method is a hand-made version of the best-supported approach. We keep its structure (top-down tree, zoom page by page, simple first) and remove its cost (manual writing). We also add what a notebook can't do: correctness from static analysis, layered explanations, memory of what you know, and staying up to date when the AI changes the code.

---

## 3. Why this beats "just ask Claude about my repo"

If the product were only "Claude answers questions about your code", it would be useless, since Claude already does that. The Atlas adds what chat can't:

| Chat with Claude | The Atlas |
|---|---|
| Text scrolls away, so there's no picture to come back to | A **persistent map** you return to and that grows |
| Claude chooses the depth, often too deep and too long | **You choose the depth.** Each level is short, and you zoom when ready |
| Explanation separate from the structure | Explanation **next to each node** (contiguity) |
| Call relations can be invented | Calls come from **static analysis**, so edges are exact. Claude only writes the words |
| No memory of what you understood | **Fog of war:** explored, checked, and shaky areas are visible |
| Becomes outdated silently | Nodes the AI changed since your last visit **glow**. "What changed" starts from the map |
| Passive reading | Short **predict → reveal** and checkpoints built into the exploration |

---

## 4. Zoom levels

Vibe coders think in **what the app does for people**, not in folders. So the main way in is the **user action (flow)**, not the file system.

| Zoom | Name | Shows | Explanation style | Example (Tablebook) |
|---|---|---|---|---|
| **Z0** | **The Story** | The app in one sentence + 3–6 big blocks | "Like to a kid": analogy allowed | "Tablebook is a waiting list in the cloud: diners ask for a table, the app checks, takes a deposit, and reminds them." Blocks: *Website · Brain (server) · Memory (database) · Helpers (Stripe, Resend)* |
| **Z1** | **The System** | The main parts and how they connect | Plain words, one technical term in parentheses | Booking pages, Restaurant dashboard, Bookings API, Stripe webhook, Database, Reminder job |
| **Z2** | **The Flows** | User actions/events, each as an entry point | "When X happens, Y" | *Diner books a table* · *Diner pays deposit* · *Owner cancels* · *Reminder 24h before* |
| **Z3** | **The Call Tree** | For one flow: function → what it calls → subtree (the notebook pages) | One line per node + short paragraph on open | `createBooking` → `checkAvailability` → `createDepositIntent` → `saveBooking` → `sendConfirmation` |
| **Z4** | **The Code** | The actual lines of one function, **annotated** in the margin in plain language | Margin notes per block of lines | `if (!session) return 401` ← "Stops anyone who isn't logged in" |

Two kinds of tree, with one switch between them:
- **Flow / call tree** (primary): what calls what, in order. This is the founder's notebook.
- **Structure tree** (secondary): what contains what (folders → files → functions). Useful for "where does this live?".

---

## 5. A node in the Atlas

Every node shows its information in layers. The user only sees more when they ask for it.

1. **Title**: a human name ("Check the table is free"), with the real function name as a small code label (`checkAvailability`).
2. **One-liner** (≤ 12 words), always visible on the node.
3. **In simple words** (≤ 50 words), shown when the node is selected, next to the tree.
4. **How it works** (≤ 80 words, technical terms explained), one click more.
5. **Why it's like this** (optional, with source badge: captured / commit / inferred).
6. **Show me the code** opens Z4: annotated code.

Node markers:
- **Kind:** user action, function, data read/write, external service, background job, event ("later, when Stripe calls back").
- **Order** of calls (1, 2, 3…) and **conditions** ("only if the restaurant requires a deposit").
- **Shared:** a helper called from many places shows a "used in 5 places" badge. It is **linked, not duplicated**, so the tree doesn't explode.
- **External / library:** a leaf (e.g. "Stripe SDK"). We don't go inside libraries.
- **Async / event edges:** a dashed line meaning "happens later, triggered by…" (webhooks, cron, queues). This is a big source of confusion for beginners.
- **Your understanding:** `fog` (not explored) · `seen` · `checked` (passed a checkpoint) · `shaky` (failed or confidently wrong).
- **Changed:** glows if the AI modified it since your last visit.

### Navigation (the "new notebook page")
- Click a node → **zoom into it**. Its subtree becomes the page, and the parent stays visible as a faint context strip (focus + context).
- **Breadcrumb** always visible: `Story › Diner books a table › createBooking › checkAvailability`. Click any crumb to zoom out.
- **Depth is limited per page:** show 1 level of children, 2 at most. Deeper requires a zoom. This rule keeps every page simple.
- **Back / forward**, and a **"where am I" mini-map** of the whole Atlas with the current position and fog of war.
- Keyboard: arrows move between siblings and parent/child, Enter zooms, Esc zooms out.

---

## 6. Learning built into the exploration

Quizzes don't run in a separate quiz mode by default. They happen **as the user explores**:

1. **Predict before you zoom** (optional, quick, on by default for Z2→Z3): before showing a function's subtree: "What do you think `createBooking` needs to do? Pick 3." Then reveal. The user builds the tree a little, without hours of writing.
2. **Checkpoint when zooming out**: leaving a subtree triggers one quick question about it (order the steps, what happens if X fails, which child sends the email). Passing turns its nodes from `seen` to `checked`.
3. **Explain this level** (at Z0/Z1/Z2 milestones): "Explain the booking flow in 3 sentences to your investor." Graded by Claude, rubric-based.
4. **Fog of war = progress.** The map literally lights up as you understand. The project comprehension score is the share of important nodes that are `checked`, weighted by importance.
5. **Spaced review comes back on the map:** "3 nodes are getting fuzzy", shown as fading nodes you can tap to re-check.

The other cards from [`03-card-system.md`](03-card-system.md) attach to nodes:
- Spot the Bug on a Z4 function
- Blast Radius starting from a data node
- Why Not X on a decision linked to a node
- Diff Digest starting from the glowing nodes

---

## 7. How the Atlas gets built (no server-side AI)

| Part | Who builds it | When |
|---|---|---|
| Call graph, call order, file/line refs, shared-helper detection | **Our server, static analysis** (tree-sitter; JS/TS first, then Python) via GitHub App, or uploaded by Claude Code | On connect + on every push |
| Flow entry points (Z2) | Static (routes, API handlers, cron, webhooks, UI event handlers) + **Claude** names and groups them | Atlas build |
| Titles, one-liners, simple/technical explanations, Z4 margin notes, Z0 story | **Claude** (user's subscription) | **Atlas build** in Claude Code (`/vu-build-atlas`: full repo access, runs once, then updates nodes changed since the last build) + **lazily** in Claude chat when the user zooms into a node that isn't written yet |
| "Why" | Captured during build sessions (`vu_capture_rationale`) or inferred | Ongoing |
| Understanding state (fog, checked, shaky) | **Our server** | Every attempt |

Everything is stored, so the **website shows the full Atlas without AI**. Nodes not yet written show "Explain this in Claude" (deep link).
Incremental: after each AI coding session, only changed nodes are re-explained, so the token cost stays small.

---

## 8. Data contract

```ts
type Zoom = 0 | 1 | 2 | 3 | 4;
type NodeKind = "story" | "system_part" | "flow" | "function" | "data" | "external" | "job" | "event";
type Understanding = "fog" | "seen" | "checked" | "shaky";

interface AtlasNode {
  id: string;
  zoom: Zoom;
  kind: NodeKind;
  title: string;                 // human name
  code_name?: string;            // e.g. "checkAvailability"
  one_liner: string;             // ≤ 12 words
  simple?: string;               // ≤ 50 words
  technical?: string;            // ≤ 80 words
  why?: { text: string; source: "captured" | "commit" | "inferred" | "user" };
  ref?: CodeRef;
  children: AtlasEdge[];         // ordered
  shared_count?: number;         // >1 = shared helper, rendered as link
  understanding: Understanding;  // per user
  changed_since_visit?: boolean;
  checkpoint_card_id?: string;
  predict?: { prompt: string; candidates: { label: string; is_child: boolean; rationale: string }[] };
}

interface AtlasEdge {
  to: string;
  relation: "calls" | "awaits" | "triggers_later" | "reads" | "writes" | "renders";
  order?: number;
  condition?: string;            // "only if a deposit is required"
}

interface AnnotatedCode {        // Z4
  node_id: string;
  snippet: CodeSnippet;
  notes: { start_line: number; end_line: number; text: string; kind?: "guard" | "data" | "call" | "error" | "side_effect" }[];
}
```

---

## 9. Open questions
- Is "flow first" right for every repo? Libraries and CLIs have no user actions. Fallback: entry points = exported functions / commands.
- How deep should the default Atlas build go? Proposal: Z0–Z2 for everything, Z3 for the 5 most important flows, Z4 only on demand.
- Very large repos: cap at the ~30 most important flows, ranked by how central they are in the graph and how often they change.
- Should "predict before you zoom" be on by default? Test both. It adds learning but slows exploration.
