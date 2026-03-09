# Phase 2: DSPy Module - Context

**Gathered:** 2026-02-27
**Status:** Ready for planning

<domain>
## Phase Boundary

Build the `AutoPrompter` module so it works correctly as a standalone Python call — given a 3-field spec (input description, output description, mission), it dynamically creates a DSPy Signature and returns a base agent that can be called offline. No HTTP layer. No optimization. The deliverable is a working spec-to-agent pipeline testable with `pytest`.

This is an **exploration phase**: prove the DSPy module architecture works before adding HTTP (Phase 3) and UI (Phase 4). Prompt optimization is explicitly deferred to later phases.

</domain>

<decisions>
## Implementation Decisions

### AutoPrompter signature
- Module accepts **three input fields**: `input_description: str`, `output_description: str`, `mission: str`
- From these descriptions, the module dynamically builds a DSPy Signature at runtime
- Module wraps the generated Signature in an unoptimized `ChainOfThought` predictor
- No `dspy.configure()` calls inside the module — LM configured externally (stays from Phase 1 decisions)

### What the module returns
- The module's `forward()` call takes an actual input value matching the described input and returns the agent's output
- There is no separate "build_agent" step exposed at this phase — the spec is passed on each call
- Phase 3 will handle caching/reuse of the configured agent across HTTP requests

### Base agent = unoptimized
- Phase 2 uses raw `ChainOfThought` — no compiled state, no training examples, no optimizer runs
- The `program.save()` / `program.load()` wiring from REQ-SYNC-002 is still set up (so Phase 5+ can slot in compiled state), but the default is an uncompiled module
- If no compiled state file exists at startup: module initializes fresh without error

### Testing
- `pytest backend/tests/test_autoprompter.py` must pass without starting a server
- Tests use a real LM call (requires `OPENROUTER_API_KEY` in the test environment)
- Tests do NOT mock the LM — the goal of Phase 2 is to confirm the DSPy call works end-to-end
- CI note: tests will be skipped or marked xfail if `OPENROUTER_API_KEY` is not set

### Claude's Discretion
- Dynamic Signature construction approach (class factory vs runtime string interpolation)
- Exact field names and `desc=` strings on the generated Signature
- Whether to expose `create_agent(spec)` as a separate helper or keep it inside `forward()`
- Error handling for empty/invalid spec fields

</decisions>

<specifics>
## Specific Ideas

- The user thinks of this as "i/o desc + mission = base agent" — the module is a lightweight agent constructor, not just a prompt formatter
- The vision is a full DSPy dev loop (spec → test → dataset → optimize → export), but Phase 2 is intentionally minimal: just get the base agent working so we have something to iterate on
- The notebook (`notebooks/autoprompter.ipynb`) already has a working DSPy setup with OpenRouter — Phase 2 translates that pattern into an importable module

</specifics>

<deferred>
## Deferred Ideas

- **Full structured spec** (`{input_fields: [{name, type, desc}], output_field: {name, type, desc}}`) — more powerful but higher UI complexity. Target Phase 5+.
- **Dataset management** — capturing (input, output) example pairs to build training sets. Separate phase (Phase 6+).
- **Native optimizer runs** — running `BootstrapFewShot`, `MIPROv2`, etc. from the web UI. Separate phase (Phase 6+).
- **Chat interface update** — current REQUIREMENTS describe a "copy the generated prompt" flow, but the user's vision is "chat directly with the generated agent." Phase 3/4 plans should implement a `/chat` endpoint and chat UI, not just a prompt display + copy button. This affects Phase 3 and Phase 4 scope — flag for roadmap review before planning those phases.

</deferred>

---

*Phase: 02-dspy-module*
*Context gathered: 2026-02-27*
