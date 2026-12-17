# How to learn a codebase fast: research and output design

> Research for Vibe Understand, December 2026.
> Question: **which formats help a vibe coder understand their own AI-built codebase well enough to manage the AI that builds it?**

---

## 1. Summary

1. **A vibe coder doesn't need to write code. They need to read it, judge it, and steer it.** Most CS teaching trains writing, which is the wrong target for us. Our outputs should train **reading, predicting, judging, and deciding**.
2. **AI-only explanations lose the most valuable part, the "why".** In the LACY study (FSE 2026), learners who took code tours with expert input scored **83%** on a comprehension quiz. Learners who took AI-only tours scored **57%**. Experts added design rationale and context, which code alone doesn't contain.
   → **Our moat: get the "why" back from the vibe coder's own history.** That means their AI chat transcripts, prompts, commits and PRs. For a vibe coder, *the AI session is the expert who knew the reasoning*.
3. **Passive reading doesn't work. Retrieval and self-explanation do.** Testing and spacing are some of the strongest effects in learning science (meta-analyses: g ≈ 0.5–0.74). Self-explanation beats reading worked examples.
4. **How someone uses AI decides whether they learn.** Anthropic's 2026 RCT found that people who delegated everything to AI scored under 40%. People who generated code and then asked questions to understand it scored 65% or more. The biggest gap was in **debugging**. The product should make the "generate, then understand" loop happen automatically.
5. **Thea's generic quiz/flashcard approach is not enough for code.** A course is linear text. A codebase is a **graph** (modules, data flow, dependencies) that also **changes every day**. The formats have to reflect both of those facts.

---

## 2. What the research says

### 2.1 Program comprehension (how developers understand code)
- Developers spend about **58% of their time** understanding code, not writing it ([Code Compass, 2024](https://arxiv.org/abs/2405.06271)).
- Understanding works as a loop: **search → relate → collect facts**. Novices fail because they don't know which cues matter. There are too many cues and the artifacts are unfamiliar ([Code Compass](https://arxiv.org/html/2405.06271v1), [LaToza et al. fact finding](https://www.cs.cmu.edu/~marmalade/fact-finding.html)).
  → *Implication:* we should **pick the important cues for them**: entry points, core data model, critical paths.
- **Schulte's Block Model** describes understanding on two axes:
  - **Levels:** atoms (a line) → blocks → relations → macro (the whole program)
  - **Dimensions:** text, execution, purpose
  ([KSU summary](https://textbooks.cs.ksu.edu/tlcs/4-designing-cs-lessons/06-the-block-model), [Raspberry Pi summary](https://static.raspberrypi.org/files/curriculum/quickreads/12-Pedagogy_Summary_Block_Model_V3_2023.pdf)).
  → *Implication:* **vibe coders need the upper-right of this grid** (relations and macro, execution and purpose). They don't need line-level syntax. This is our main scoping rule.
- **"Explain in Plain English" (EiPE)** questions graded with SOLO reward **relational** answers, which say what a piece of code is *for*, over line-by-line paraphrase ([Lister et al. / EiPE work](https://arxiv.org/html/2503.12207v1)). LLMs can now grade these answers ([arXiv 2503.12207](https://arxiv.org/html/2503.12207v1)).
  → *Implication:* free-text "explain it back" questions, graded by an LLM against the real code, are now practical. This is one of our strongest formats.
- Tracing (mentally running the code) helps people explain code they couldn't explain before ([EiPE think-aloud findings](https://par.nsf.gov/servlets/purl/10434209)).

### 2.2 Learning science (what makes knowledge stick)
- **Testing effect:** retrieving information beats re-reading it. g ≈ 0.50 ([Rowland 2014](https://pmc.ncbi.nlm.nih.gov/articles/PMC10409703)) to 0.70 (Adesope et al. 2017).
- **Spacing:** spaced retrieval beats massed retrieval, g = 0.74 ([Educ. Psych. Review 2020](https://link.springer.com/10.1007/s10648-020-09572-8)).
- **Self-explanation:** prompting learners to explain worked examples beats passive reading. Socratic prompting gave about twice the gains of free explanation in one intro-programming study ([GSU](https://scholarworks.gsu.edu/server/api/core/bitstreams/6eae90cc-3245-48aa-b8c6-e562678bdcb8/content), [NSF PAR](https://par.nsf.gov/servlets/purl/10379929)). Learners rarely self-explain unless something prompts them.
- **PRIMM (Predict → Run → Investigate → Modify → Make):** students in a 493-student, 13-school study did better than a control group ([Sentance et al. 2019](https://core.ac.uk/download/201007016.pdf)). **Prediction before observation** is the key step.
- **Parsons problems** (put shuffled code blocks back in order) carry less cognitive load than writing code and help as scaffolding. Evidence is positive but needs replication ([Ericson et al. SLR](https://arxiv.org/abs/2311.18115)).
- **Debugging exercises** ("find the bug") build localization skill, which is the hard part. Students who did optional debugging exercises spent less time debugging later. LLM-generated debugging exercises worked about as well as instructor-made ones ([BugSpotter](https://arxiv.org/pdf/2411.14303), [Illinois](https://www.ideals.illinois.edu/items/13069/bitstreams/47320/data.pdf)).

### 2.3 AI and comprehension debt (the problem we solve)
- **Comprehension debt** is the gap between what a codebase requires you to understand and what you actually understand. It builds up without anyone deciding to take it on, unlike technical debt ([O'Reilly](https://www.oreilly.com/radar/comprehension-debt-the-hidden-cost-of-ai-generated-code/), [Addy Osmani](https://addyosmani.com/blog/comprehension-debt/), [arXiv 2604.13277](https://arxiv.org/html/2604.13277)).
- **Anthropic RCT, Jan 2026** ([page](https://www.anthropic.com/research/AI-assistance-coding-skills), [arXiv 2601.20245](https://www.arxiv.org/pdf/2601.20245)):
  - Setup: 52 engineers learning an unfamiliar library.
  - Result: the AI group scored **50% vs 67%** on the comprehension quiz. The biggest gap was in **debugging**.
  - Low scorers (<40%): *full delegation*, *progressive reliance*, *using AI to debug instead of to understand*.
  - High scorers (≥65%): *generation-then-comprehension*, *code + explanation*, *conceptual questions only*.
  - Quiz types used: debugging, code reading, code writing, conceptual. This is a useful template.
- Teams using coding agents often **put off understanding** under delivery pressure ([arXiv 2607.10856](https://arxiv.org/pdf/2607.10856)).

### 2.4 Existing tools and where they fall short
| Tool | What it does | Gap for us |
|---|---|---|
| **Thea** ([thea.study](https://theastudy.com/home)) | Course material → flashcards, MCQs, study guides | Treats input as linear text. No graph, no execution, no change over time. Reviewers say it is weaker for practical skills. |
| **DeepWiki** ([guide](https://codersera.com/blog/deepwiki-complete-guide-2026)) | Repo → wiki, Mermaid diagrams, Q&A | Passive reading. No retrieval practice, no measurement of what you know. |
| **Code tours** (CodeTour, [LACY](https://arxiv.org/abs/2603.25391)) | Guided walk through files | AI-only tours lack rationale (57% vs 83%). |
| Cursor / Sourcegraph / Greptile | Chat and search over code | You only learn if you already know what to ask. |

**Nobody combines: (a) the codebase graph + (b) the reasoning behind decisions + (c) active retrieval + (d) learning that follows each new change.** That combination is the product.

---

## 3. Design principles for our outputs

1. **Target reading, judging and steering, not writing.** Use the upper-right of the Block Model.
2. **Use the learner's own code.** Every question should point at real files, functions and commits. Avoid generic CS trivia.
3. **Always include the "why".** Mine AI transcripts, prompts, commit messages, PRs and `CLAUDE.md` files for rationale. If there is no rationale, ask the user, or present the reasoning as a *hypothesis* ("The AI probably chose X because…") and say so.
4. **Predict before you reveal.** Every reveal should be earned by a guess (PRIMM / testing effect).
5. **Explain it back.** Free-text answers graded by an LLM against the code (EiPE + self-explanation).
6. **Follow the diff.** After each AI session or merge, generate a short quiz on *what just changed*. Learning happens while building, which is the vision.
7. **Space it out.** Bring back concepts the user got wrong, on a schedule.
8. **Measure understanding per area.** Track coverage like test coverage: "You understand 70% of `payments/`, 20% of `auth/`."
9. **Train AI-management skills directly:** reviewing a diff, comparing two AI proposals, writing a precise prompt, predicting the blast radius of a change.

---

## 4. The output catalogue

Ordered along a **"Map → Flow → Why → Judge → Steer"** ladder. Each format lists its research basis and what it trains.

### Level 1: MAP (what exists)
| # | Format | How it works | Basis |
|---|---|---|---|
| 1 | **Interactive architecture graph** | Modules, services, DB and external APIs as nodes. Click to see a summary. Size or color shows how well *you* understand each part. | Cue selection, Block Model macro |
| 2 | **"Place it on the map"** | Show a file or function and ask which box it belongs to and what it talks to. | Retrieval + relations |
| 3 | **Guided tour (with rationale)** | 5–10 stops through the critical path. Each stop ends with a question. | LACY code tours |
| 4 | **Glossary of the domain** | The project's own concepts (`Order`, `Workspace`, `Credit`) linked to where they live in the code. | Cue selection |

### Level 2: FLOW (how it runs)
| # | Format | How it works | Basis |
|---|---|---|---|
| 5 | **Trace the request** | "A user clicks *Pay*. Order these 6 steps." A Parsons problem at **file/function level**, not line level. | Parsons + tracing |
| 6 | **Predict the output / behavior** | "If the Stripe webhook arrives twice, what happens?" Pick or type an answer, then see the real code path. | PRIMM predict |
| 7 | **Data lifecycle** | Follow one piece of data (e.g. user email) from form → API → DB → email service. | Block Model execution |

### Level 3: WHY (decisions), our signature level
| # | Format | How it works | Basis |
|---|---|---|---|
| 8 | **Decision cards** | Auto-generated short ADRs: *context → choice → alternatives → consequences*, mined from transcripts and commits. | ADRs, LACY rationale gap |
| 9 | **"Why not X?"** | "The AI chose Postgres + Prisma. Why not Firebase? Pick the best reason." Distractors are plausible trade-offs. | Conceptual questions (Anthropic quiz type) |
| 10 | **Explain it to your investor / CTO** | Free-text: "Explain in 3 sentences how auth works." LLM grades it against the code with SOLO (relational vs line-by-line) and gives feedback. | EiPE + self-explanation |

### Level 4: JUDGE (can you evaluate the AI's work?)
| # | Format | How it works | Basis |
|---|---|---|---|
| 11 | **Spot the bug** | We inject a realistic bug into *their* code (a mutation: off-by-one, missing auth check, race condition). User finds it. | Debugging exercises; debugging was the largest gap in the Anthropic RCT |
| 12 | **Review this diff** | Show a real or synthetic AI-generated PR. "Approve, or request changes? What's the risk?" | Code reading + judgment |
| 13 | **Which AI answer is better?** | Two AI proposals for the same feature. Choose and justify. Trains taste. | Comparative judgment |
| 14 | **Security & cost smell test** | "Is this endpoint safe to expose?" "Will this query scale to 100k users?" | Vibe-coder-specific risk areas |

### Level 5: STEER (can you direct the AI?)
| # | Format | How it works | Basis |
|---|---|---|---|
| 15 | **Blast radius** | "If we change the `User` table to support teams, which files break?" Click on the graph, then compare with the real dependency analysis. | Relations level, impact analysis |
| 16 | **Write the prompt** | "Write the instruction you'd give the AI to add rate limiting." Graded on precision: does it name the right files, constraints and edge cases? | Anthropic "conceptual inquiry" pattern |
| 17 | **Fix it without the AI (lite)** | Small, scoped change done by hand or with hints only. Builds the confidence that keeps the user in control. | Generation effect, productive struggle |

### Cross-cutting
- **Diff digest (daily/after a session):** "The AI changed 14 files today. Here are 3 questions to make sure you know what happened." This is the core habit loop.
- **Spaced review deck:** missed questions come back over time.
- **Understanding score per module:** a heatmap on the graph, so the user can see where comprehension debt sits.

---

## 5. Which formats to build first (MVP)

Ranked by *value to a vibe coder × feasibility × how hard it is for competitors to copy*:

1. **Interactive architecture graph + understanding heatmap** (#1): the "wow" entry point and the home screen.
2. **Diff digest quiz** (cross-cutting): the daily habit, and it delivers "learn while you build".
3. **Decision cards + "Why not X?"** (#8, #9): our moat. Needs transcript/commit ingestion.
4. **Trace the request** (#5) and **Predict the behavior** (#6): high learning value, easy to generate.
5. **Spot the bug** (#11): directly addresses the largest skill gap the research found.
6. **Explain it back** (#10): LLM grading makes it possible now, and it's the best single measure of real understanding.

Later: diff review, compare AI answers, blast radius, write the prompt.

**Avoid as primary formats:** line-level fill-in-the-blank code, syntax trivia, generic language quizzes. They train writing, which the user delegates to the AI.

---

## 6. Open questions to validate with users
- Will vibe coders connect AI transcripts (Claude Code `~/.claude/projects`, Cursor history)? That is the richest source of "why".
- What session length works: 3-minute daily digest, or 20-minute deep dives?
- Is the main motivation **fear** (can't explain to investors/clients/CTO hires) or **ambition** (want to steer better)? This shapes messaging.
- How do we validate that the formats work? Proposal: pre/post "explain your architecture" test, graded the same way, plus time-to-fix on injected bugs.

## Caveats
Several cited studies are small (n = 10–500). Some sources are blogs or vendor pages. Effect sizes come from general or CS-education settings, not from vibe coders specifically. Treat them as direction, not proof.
