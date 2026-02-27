# Feature Research

**Domain:** DSPy-powered LLM prompt optimization web interface (side-project)
**Researched:** 2026-02-27
**Confidence:** MEDIUM — external search tools unavailable; based on training knowledge of DSPy, comparable tools (Agenta, PromptLayer, LangSmith, Promptfoo), and LLM tooling UX patterns. Findings flagged by confidence level.

---

## Feature Landscape

### Table Stakes (Users Expect These)

Features a user of any prompt-optimization tool expects to exist. Missing these = product feels broken or pointless.

| Feature | Why Expected | Complexity | Notes |
|---------|--------------|------------|-------|
| Intention input field | Core user action — without it, nothing works | LOW | Single textarea; the primary entry point |
| Generated prompt display | Core output — without it, no value is delivered | LOW | Read-only output area; monospace font helps readability |
| Submit / generate button | Explicit trigger; streaming responses need a clear "start" action | LOW | Should show loading state during DSPy pipeline execution |
| Loading / progress indicator | DSPy optimization pipelines can take 5–30+ seconds; silence = broken | LOW | Spinner or progress bar; critical for perceived reliability |
| Error state display | API failures, bad inputs, model timeouts must surface to user | LOW | Inline error message near the output area |
| Copy-to-clipboard on output | Users will paste the prompt elsewhere immediately | LOW | Single button; native Clipboard API; zero backend dependency |
| Basic responsive layout | Web-first product must work on desktop browsers of typical dev users | LOW | Astro makes this straightforward; no mobile-native needed |

### Differentiators (Competitive Advantage)

Features that go beyond the minimum and align with the core value: "iterate on agent prompts without needing Jupyter."

| Feature | Value Proposition | Complexity | Notes |
|---------|-------------------|------------|-------|
| Session history (in-memory or localStorage) | Users iterate — seeing previous intention → prompt pairs saves re-running | LOW-MEDIUM | localStorage is zero-backend; store last N (e.g. 10) pairs; no auth needed |
| Side-by-side diff view (old vs new prompt) | When iterating, users want to see what changed between runs | MEDIUM | Requires storing prior output; a simple text diff library (e.g. `diff` npm package) |
| Model/parameter selector | DSPy supports multiple LLM backends (OpenAI, Anthropic, etc.); exposing this lets users experiment | MEDIUM | Requires FastAPI to accept model config; adds API surface area |
| Export as text/markdown | Users want to take the output into their actual agent config files | LOW | Download button using Blob API; zero backend; markdown wrapping is trivial |
| Prompt metadata display | Show DSPy-internal info: which optimizer ran, how many iterations, token count estimate | MEDIUM | Requires FastAPI to return metadata alongside the prompt; adds response schema complexity |
| Notebook-sync status indicator | Since the notebook is source of truth, showing "notebook version: X, last synced: Y" helps users know if web is stale | LOW | Static config file read at startup; purely informational |

### Anti-Features (Commonly Requested, Often Problematic)

Features that seem natural for this domain but should be explicitly rejected for a small side-project.

| Feature | Why Requested | Why Problematic | Alternative |
|---------|---------------|-----------------|-------------|
| User authentication / accounts | "Multiple users might want to save their prompts" | Massive scope expansion: sessions, password hashing, email flows, token management — all for a single-user side-project | Keep it single-user; no auth for v1 per PROJECT.md |
| Database-backed history | "Persist prompt history across sessions" | Adds a database dependency, migration management, and backup concerns for marginal value over localStorage | localStorage covers 95% of the value at zero infra cost; if persistence truly matters, export to file |
| Real-time collaborative editing | "Two people working on the same prompt" | WebSocket complexity, conflict resolution, state sync — not justified | Single-user tool per PROJECT.md constraints |
| A/B testing / batch evaluation | "Run the same intention with different models and compare" | Requires a job queue, batch runner, result storage, comparison UI — this is a separate product (Promptfoo) | Note the use case; defer to v2 or link to Promptfoo for evaluation |
| Prompt versioning / branching | "Git-style history for prompts" | Version graph UX, conflict resolution, diff between branches — enormous scope | Session history with export covers the core need |
| Built-in agent execution / testing | "Run the generated prompt against a task immediately" | Requires an agent runner, tool calling, safety sandboxing — the product is a prompt generator, not an agent runner | Output the prompt; let the user test it in their own environment |
| Streaming output token-by-token | "Show output as it generates for responsiveness" | DSPy optimization pipelines are not simply streaming completions — the optimizer runs multiple internal calls; streaming the final output adds complexity without meaningfully reducing perceived wait time | Show a progress indicator instead; deliver the full result when ready |
| Fine-tuning / training workflows | "Improve the model on my prompts" | Completely different product (MLOps); far outside scope | DSPy's compile step is the optimization analog; expose that, not model training |

---

## Feature Dependencies

```
[Intention Input]
    └──requires──> [Submit Button]
                       └──requires──> [Loading Indicator]
                       └──requires──> [Error State Display]
                       └──produces──> [Generated Prompt Display]
                                          └──enables──> [Copy to Clipboard]
                                          └──enables──> [Export as Text/Markdown]
                                          └──enables──> [Session History]
                                                             └──enables──> [Side-by-Side Diff]

[Model/Parameter Selector] ──enhances──> [Submit Button]
[Prompt Metadata Display] ──enhances──> [Generated Prompt Display]
[Notebook-Sync Status] ──informs──> [Intention Input] (user knows if logic is current)
```

### Dependency Notes

- **Generated Prompt Display requires Submit Button + Loading + Error:** These form an atomic interaction unit — you cannot have the output without the trigger, wait, and failure states.
- **Session History requires Generated Prompt Display:** History is just persisted instances of the output + its input. Build output display first, then wrap it in history storage.
- **Side-by-Side Diff requires Session History:** Diff only makes sense when there are two versions to compare. Session history must exist first.
- **Export requires Generated Prompt Display:** Export is a secondary action on the output; the output must exist.
- **Model Selector enhances Submit:** It's additive — the pipeline runs with or without it; it adds configuration depth when present.

---

## MVP Definition

### Launch With (v1)

Minimum viable product — what's needed to validate the core concept (intention in → optimized prompt out via web).

- [ ] **Intention input field** — without this, there is no product
- [ ] **Submit / generate button** — without this, nothing runs
- [ ] **Loading / progress indicator** — pipeline takes time; silence destroys trust
- [ ] **Generated prompt display** — without this, the output is invisible
- [ ] **Error state display** — API failures will happen; users must know what went wrong
- [ ] **Copy to clipboard** — the first thing every user does after getting a result

### Add After Validation (v1.x)

Features to add once the core loop (intention → prompt → copy) is confirmed working.

- [ ] **Session history (localStorage)** — add when users report frustration with re-running the same intentions
- [ ] **Export as markdown/text** — add when users ask how to save prompts; trivial to implement
- [ ] **Notebook-sync status indicator** — add when the notebook evolves and users get confused about which version is running
- [ ] **Model/parameter selector** — add when there is a concrete need to compare outputs across models

### Future Consideration (v2+)

Features to defer until the core product is validated and genuinely used.

- [ ] **Side-by-side diff view** — valuable for iteration-heavy workflows but needs session history first
- [ ] **Prompt metadata display** — interesting power-user feature; requires API schema changes
- [ ] **Batch evaluation / A/B testing** — different product scope; revisit if single-run workflow proves insufficient

---

## Feature Prioritization Matrix

| Feature | User Value | Implementation Cost | Priority |
|---------|------------|---------------------|----------|
| Intention input field | HIGH | LOW | P1 |
| Submit button + loading state | HIGH | LOW | P1 |
| Generated prompt display | HIGH | LOW | P1 |
| Error state display | HIGH | LOW | P1 |
| Copy to clipboard | HIGH | LOW | P1 |
| Session history (localStorage) | MEDIUM | LOW | P2 |
| Export as text/markdown | MEDIUM | LOW | P2 |
| Notebook-sync status indicator | LOW | LOW | P2 |
| Model/parameter selector | MEDIUM | MEDIUM | P2 |
| Side-by-side diff view | MEDIUM | MEDIUM | P3 |
| Prompt metadata display | LOW | MEDIUM | P3 |
| Batch evaluation / A/B testing | HIGH (power users) | HIGH | P3 |

**Priority key:**
- P1: Must have for launch
- P2: Should have, add when possible
- P3: Nice to have, future consideration

---

## Competitor Feature Analysis

Comparable tools analyzed (training knowledge, MEDIUM confidence):

| Feature | LangSmith / LangFuse | Agenta | PromptLayer | Our Approach |
|---------|----------------------|--------|-------------|--------------|
| Prompt input/output display | Yes, run-level trace UI | Yes, playground | Yes, log view | Yes — core MVP |
| History / versioning | Yes, full version DB | Yes, git-style versions | Yes, tagged logs | localStorage only; no DB |
| Model selector | Yes, multi-provider | Yes, per-experiment | Limited | Optional v1.x; not MVP |
| Export | Limited (JSON export) | Yes (various formats) | CSV/JSON | Text/markdown; simple |
| Evaluation / scoring | Yes, dataset evals | Yes, A/B evals | Yes, metric tracking | Not in scope; anti-feature |
| Authentication | Yes (required) | Yes (required) | Yes (required) | Not in scope; side-project |
| Collaboration | Yes, team workspaces | Yes | Yes | Not in scope; anti-feature |
| DSPy-specific integration | No (generic) | No (generic) | No (generic) | Yes — our unique angle |
| Notebook-as-source-of-truth model | No | No | No | Yes — unique to this project |

**Key insight:** Existing tools are all multi-user, database-backed, evaluation-focused platforms. This project deliberately goes the other direction — single-user, no DB, no eval harness. The DSPy-specific integration and notebook-sync model are genuinely novel in this space and should be the identity of the product, not afterthoughts.

---

## Sources

- DSPy framework documentation and architecture (training knowledge, MEDIUM confidence) — external web tools unavailable at research time
- LangSmith feature set (training knowledge, MEDIUM confidence) — https://www.langchain.com/langsmith
- Agenta feature set (training knowledge, MEDIUM confidence) — https://agenta.ai
- PromptLayer feature set (training knowledge, MEDIUM confidence) — https://promptlayer.com
- Promptfoo feature set (training knowledge, MEDIUM confidence) — https://promptfoo.dev
- General LLM tooling UX patterns (training knowledge, LOW-MEDIUM confidence)
- PROJECT.md constraints and scope decisions (HIGH confidence — primary source)

**Note on research limitations:** WebSearch, WebFetch, and Brave Search were all unavailable during this research session. All findings are based on training data (cutoff August 2025) and the project's own PROJECT.md. For a small side-project where the feature scope is deliberately constrained, this is sufficient — the biggest risk is not missing a feature but over-scoping. Verify DSPy-specific capabilities (especially the optimizer's response structure and available metadata) against live DSPy docs before implementing Prompt Metadata Display.

---
*Feature research for: DSPy-powered LLM agent prompt optimization web interface*
*Researched: 2026-02-27*
