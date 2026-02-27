# Phase 2: DSPy Module - Research

**Researched:** 2026-02-27
**Domain:** DSPy 3.x module architecture, dynamic Signatures, save/load, pytest with real LM calls
**Confidence:** HIGH (core APIs verified against official dspy.ai docs and LiteLLM docs)

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

- Module accepts **three input fields**: `input_description: str`, `output_description: str`, `mission: str`
- From these descriptions, the module dynamically builds a DSPy Signature at runtime
- Module wraps the generated Signature in an unoptimized `ChainOfThought` predictor
- No `dspy.configure()` calls inside the module — LM configured externally
- The module's `forward()` call takes an actual input value matching the described input and returns the agent's output
- There is no separate "build_agent" step exposed at this phase — the spec is passed on each call
- Phase 3 will handle caching/reuse of the configured agent across HTTP requests
- Phase 2 uses raw `ChainOfThought` — no compiled state, no training examples, no optimizer runs
- `program.save()` / `program.load()` wiring from REQ-SYNC-002 is still set up (default is uncompiled module)
- If no compiled state file exists at startup: module initializes fresh without error
- `pytest backend/tests/test_autoprompter.py` must pass without starting a server
- Tests use a real LM call (requires `OPENROUTER_API_KEY` in the test environment)
- Tests do NOT mock the LM
- CI note: tests will be skipped or marked xfail if `OPENROUTER_API_KEY` is not set

### Claude's Discretion

- Dynamic Signature construction approach (class factory vs runtime string interpolation)
- Exact field names and `desc=` strings on the generated Signature
- Whether to expose `create_agent(spec)` as a separate helper or keep it inside `forward()`
- Error handling for empty/invalid spec fields

### Deferred Ideas (OUT OF SCOPE)

- **Full structured spec** (`{input_fields: [{name, type, desc}], output_field: {name, type, desc}}`) — more powerful but higher UI complexity. Target Phase 5+.
- **Dataset management** — capturing (input, output) example pairs to build training sets. Separate phase (Phase 6+).
- **Native optimizer runs** — running `BootstrapFewShot`, `MIPROv2`, etc. from the web UI. Separate phase (Phase 6+).
- **Chat interface update** — current REQUIREMENTS describe a "copy the generated prompt" flow. Phase 3/4 plans should implement a `/chat` endpoint and chat UI. Flag for roadmap review before planning those phases.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|-----------------|
| REQ-SYNC-002 | Compiled DSPy state saved from notebook, loaded at backend startup via `program.save("autoprompter.json")` / `program.load(...)` | `program.save(path, save_program=False)` and `program.load(path)` are the correct DSPy 3.x APIs; JSON format is default and recommended; missing file must be caught and handled gracefully (fresh init) |
| REQ-SYNC-003 | `backend/modules/autoprompter.py` is configuration-agnostic — no `dspy.configure()` calls in module file; LM configured only in `main.py` lifespan | Confirmed: DSPy 3.x `dspy.context(lm=...)` scopes LM per block without global mutation; all LM config must stay outside the module; `dspy.configure()` belongs in test fixtures and `main.py` only |
</phase_requirements>

---

## Summary

Phase 2 builds `AutoPrompter` as a configuration-agnostic DSPy module that takes a three-field spec (input description, output description, mission) and dynamically constructs a DSPy Signature at runtime, wraps it in an unoptimized `ChainOfThought`, and executes a forward pass. The key technical challenge is dynamic Signature construction — the module must build the Signature class at runtime from string data rather than a static class definition.

DSPy 3.x provides two verified patterns for runtime Signature construction: (1) `dspy.Signature("field1, field2 -> field3", instructions="...")` for simple string-based creation (does NOT support inline field `desc=`), and (2) `type("DynSig", (dspy.Signature,), {...})` with `dspy.InputField(desc=...)` annotations for full description support. Given that the phase requires meaningful field descriptions (the LM needs to understand the input/output semantics), the `type()` metaclass factory is the correct approach. For the three-field spec, the Signature's instructions can be built from the mission, and the output field description from `output_description`.

Save/load wiring uses `program.save(path)` (JSON, state-only by default) and `program.load(path)` — these are stable DSPy 3.x APIs with backward-compatibility guarantees within major releases. The missing-file case must be caught in `__init__` with a `try/except FileNotFoundError` — the module must initialize fresh without raising. Tests use `dspy.context(lm=...)` as a pytest fixture context manager for test isolation, and `pytest.mark.skipif` guards the real LM call tests behind `OPENROUTER_API_KEY`.

**Primary recommendation:** Use the `type()` metaclass factory to build the DSPy Signature at runtime with full field descriptions; wrap it in `dspy.ChainOfThought` inside `forward()`; use `dspy.context(lm=...)` in test fixtures for isolation; guard real LM tests with `@pytest.mark.skipif(not os.environ.get("OPENROUTER_API_KEY"), ...)`.

---

## Standard Stack

### Core

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| dspy | 3.1.3 (exact pin) | DSPy module, Signature, ChainOfThought, save/load | Project pin — DO NOT upgrade |
| pytest | latest compatible | Test runner | Already configured in `pyproject.toml` with `testpaths = ["tests"]` |

### Supporting

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| python-dotenv | (stdlib `os` sufficient) | Load `OPENROUTER_API_KEY` in tests | Use `os.environ.get()` directly; no dotenv needed in module |

### Alternatives Considered

| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| `type()` metaclass factory | `dspy.Signature("str -> str", instructions="...")` | String-based is simpler but cannot carry per-field `desc=` strings — the LM gets no guidance about what each field means; use `type()` factory for full control |
| `@pytest.mark.skipif` | `pytest.xfail` inside test body | `skipif` at decorator level is cleaner; `xfail` is for tests expected to fail — skip is correct here because the key being absent is an environment condition, not a code defect |

**Installation:** Already installed. Run with:
```bash
uv run --python 3.11 pytest backend/tests/test_autoprompter.py -x
```

---

## Architecture Patterns

### Recommended Project Structure

```
backend/
├── modules/
│   └── autoprompter.py     # AutoPrompter dspy.Module (this phase)
├── tests/
│   ├── conftest.py         # pytest fixtures — add lm fixture here
│   └── test_autoprompter.py  # Phase 2 tests (Wave 0 gap — must create)
└── pyproject.toml          # pytest config already set: testpaths=["tests"]
```

### Pattern 1: Dynamic Signature via `type()` Factory

**What:** Build a DSPy Signature class at runtime from string data using Python's `type()` metaclass. This is the only pattern that supports full `InputField(desc=...)` / `OutputField(desc=...)` on dynamically named fields.

**When to use:** When field names and/or descriptions are runtime values (not known at class definition time). Required here because `input_description`, `output_description`, and `mission` arrive as method arguments.

**Example:**
```python
# Source: https://dspy.ai/api/signatures/Signature/ + community verification
import dspy

def _build_signature(input_description: str, output_description: str, mission: str) -> type:
    """Build a DSPy Signature class at runtime from spec strings."""
    annotations = {
        "agent_input": str,
        "agent_output": str,
    }
    fields = {
        "__annotations__": annotations,
        "__doc__": mission,  # Signature docstring = task instructions for the LM
        "agent_input": dspy.InputField(desc=input_description),
        "agent_output": dspy.OutputField(desc=output_description),
    }
    return type("AgentSignature", (dspy.Signature,), fields)
```

**Why `__doc__` = mission:** DSPy's Signature uses the class docstring as the task instruction sent to the LM. This maps naturally to the `mission` field.

### Pattern 2: ChainOfThought with Runtime Signature

**What:** Instantiate `dspy.ChainOfThought` inside `forward()` using the dynamically built signature. This is the cleanest approach for Phase 2 because the spec changes per call.

**When to use:** When no caching of the ChainOfThought instance is needed (Phase 2 explicitly defers agent reuse to Phase 3).

**Example:**
```python
# Source: https://dspy.ai/api/modules/ChainOfThought/
class AutoPrompter(dspy.Module):
    def __init__(self, state_path: str | None = "autoprompter.json") -> None:
        super().__init__()
        # Load compiled state if available; default to fresh init
        if state_path:
            try:
                self.load(state_path)
            except FileNotFoundError:
                pass  # Fresh init — no compiled state yet

    def forward(
        self,
        input_description: str,
        output_description: str,
        mission: str,
        agent_input: str,
    ) -> dspy.Prediction:
        sig = _build_signature(input_description, output_description, mission)
        predictor = dspy.ChainOfThought(sig)
        return predictor(agent_input=agent_input)
```

**Note on `forward()` signature:** The CONTEXT.md decision states the spec is passed on each call (no separate build step at this phase). All four arguments are required on each `forward()` call.

### Pattern 3: Test Isolation with `dspy.context()`

**What:** Use `dspy.context(lm=...)` as a context manager in a pytest fixture to scope LM configuration to each test without polluting global state. This is thread-safe (documented by DSPy).

**When to use:** Any test that needs a configured LM. The LM is NOT configured inside `AutoPrompter` — so every test must configure it via fixture.

**Example:**
```python
# Source: https://dspy.ai/learn/programming/language_models/
import os
import pytest
import dspy

OPENROUTER_API_KEY = os.environ.get("OPENROUTER_API_KEY")

@pytest.fixture
def lm():
    """Configure OpenRouter LM for DSPy tests. Scoped via dspy.context()."""
    _lm = dspy.LM(
        "openrouter/google/gemma-3n-e4b-it:free",
        api_key=OPENROUTER_API_KEY,
        api_base="https://openrouter.ai/api/v1",
        cache=False,  # No caching in tests — want real calls
    )
    with dspy.context(lm=_lm):
        yield _lm

@pytest.mark.skipif(
    not OPENROUTER_API_KEY,
    reason="OPENROUTER_API_KEY not set — skip real LM test"
)
def test_autoprompter_returns_nonempty(lm):
    program = AutoPrompter(state_path=None)  # Fresh init, no state file
    result = program(
        input_description="A user query about coding",
        output_description="A helpful answer to the query",
        mission="Answer coding questions accurately",
        agent_input="What is a Python generator?",
    )
    assert result.agent_output  # non-empty string
```

### Anti-Patterns to Avoid

- **`dspy.configure()` inside module code:** The module must be configuration-agnostic. Any `dspy.configure()` call inside `autoprompter.py` violates REQ-SYNC-003 and will fail the success criteria check.
- **Instantiating ChainOfThought in `__init__` with a runtime-built signature:** If the signature is built from `__init__` args, the module becomes a single-spec module. Phase 2 spec requires the spec be passed on every `forward()` call.
- **`dspy.Signature("a -> b")` for the dynamic signature:** String-based Signature does NOT support field descriptions (`desc=`). The LM will only see `${agent_input}` as the field description. Use the `type()` factory instead.
- **Calling `program.load()` without try/except:** If `autoprompter.json` doesn't exist, `load()` raises `FileNotFoundError`. The module must catch this and continue with fresh init (documented decision).
- **`cache=True` in tests:** DSPy caches LM calls by default. Real LM tests should set `cache=False` or use `dspy.configure_cache(enable_disk_cache=False, enable_memory_cache=False)` to ensure tests make real calls and don't return stale cached results.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Dynamic Signature fields | Manual string interpolation into prompt templates | `type()` factory + `dspy.InputField`/`OutputField` | DSPy handles prompt construction, adapter layer, response parsing, and optimization compatibility |
| Chain-of-thought prompting | Manual "think step by step" prompt additions | `dspy.ChainOfThought` | Correctly injects `reasoning` field, handles multi-output parsing |
| Module state persistence | Custom JSON serialization of demo examples | `program.save()` / `program.load()` | DSPy 3.x guarantees backward compatibility within major releases; handles signatures + demos + LM metadata |
| Test LM scoping | Thread-local hacks or monkeypatching | `dspy.context(lm=...)` | Thread-safe by design; automatically restored after `with` block |
| Skip tests on missing key | `if not key: return` inside test body | `@pytest.mark.skipif(not os.environ.get(...))` | Standard pytest pattern; shows as SKIP in output, not silent pass |

**Key insight:** DSPy's Signature-as-metaclass design means all prompt construction, LM call formatting, and output parsing is handled by the framework. Never manually format prompts or parse LM responses.

---

## Common Pitfalls

### Pitfall 1: String Signature Loses Field Descriptions

**What goes wrong:** Developer uses `dspy.Signature("agent_input -> agent_output", instructions=mission)` because it looks simpler. The LM sees `${agent_input}` instead of `"A user query about coding"` as the field description. Output quality degrades.
**Why it happens:** String-based signatures don't support per-field `desc=` — only inline types and overall instructions.
**How to avoid:** Use the `type()` metaclass factory (see Pattern 1 above). The `desc=` on `InputField`/`OutputField` is what gets sent to the LM as guidance.
**Warning signs:** Test passes but generated output is generic or doesn't reflect the spec's input/output descriptions.

### Pitfall 2: `program.load()` Raises on Missing File

**What goes wrong:** `AutoPrompter.__init__` calls `self.load("autoprompter.json")` unconditionally. When the file doesn't exist (which is the default state), initialization raises `FileNotFoundError` and the module can't be instantiated.
**Why it happens:** DSPy's `load()` doesn't silently skip missing files — it raises a standard Python file error.
**How to avoid:** Wrap `self.load(state_path)` in `try/except FileNotFoundError: pass`.
**Warning signs:** `AutoPrompter()` raises at import time or during test setup.

### Pitfall 3: LM Not Configured When `forward()` Is Called

**What goes wrong:** Test calls `program(...)` without a configured LM. DSPy raises an error like `No LM is loaded` or `dspy.settings.lm is not set`.
**Why it happens:** The module is configuration-agnostic (no `dspy.configure()` inside it). Something external must configure the LM before any forward pass.
**How to avoid:** All tests that call `forward()` must use the `lm` fixture that wraps the call in `dspy.context(lm=...)`. The fixture must yield inside the context manager so the context is active during the test body.
**Warning signs:** `AttributeError` or `ValueError` from DSPy settings at test runtime.

### Pitfall 4: OpenRouter model name missing `openrouter/` prefix

**What goes wrong:** Developer uses `dspy.LM("google/gemma-3n-e4b-it:free", ...)`. LiteLLM can't route the request: `litellm.BadRequestError: LLM Provider NOT provided`.
**Why it happens:** LiteLLM needs the `openrouter/` provider prefix to know where to route the call.
**How to avoid:** Always use `"openrouter/google/gemma-3n-e4b-it:free"` (or whatever model). The `api_base` of `"https://openrouter.ai/api/v1"` is also required since DSPy does not auto-detect the OpenRouter base URL from the `openrouter/` prefix alone.
**Warning signs:** `BadRequestError` or `AuthenticationError` from LiteLLM at test time.

### Pitfall 5: DSPy Caching Returns Stale Test Results

**What goes wrong:** First test run passes. Developer changes the Signature or forward logic. Tests still pass because DSPy returns cached LM responses for the same inputs.
**Why it happens:** DSPy caches LM responses on disk by default. The cache key includes the full prompt, so identical inputs return cached results even after code changes.
**How to avoid:** Set `cache=False` on `dspy.LM(...)` in the test fixture. Alternatively use `dspy.configure_cache(enable_disk_cache=False, enable_memory_cache=False)` in a session-scoped fixture.
**Warning signs:** Tests pass instantly (< 1 second) when they should be making real LM calls (which take 2–10 seconds).

### Pitfall 6: `dspy.context()` Not Active During Test Body

**What goes wrong:** pytest fixture uses `dspy.context(lm=...)` but yields outside the `with` block. The LM context is not active when the test runs.
**Why it happens:** Common fixture authoring mistake — placing `yield` after the `with` block exits.
**How to avoid:**
```python
# CORRECT — yield inside with block
@pytest.fixture
def lm():
    with dspy.context(lm=_lm):
        yield _lm  # context active here

# WRONG — yield outside with block
@pytest.fixture
def lm():
    with dspy.context(lm=_lm):
        pass
    yield _lm  # context already exited
```
**Warning signs:** `No LM is loaded` error even though the fixture appears to configure an LM.

---

## Code Examples

Verified patterns from official sources:

### Dynamic Signature with Full Field Descriptions

```python
# Pattern: type() metaclass factory
# Source: https://dspy.ai/api/signatures/Signature/ (SignatureMeta.__call__ delegates to make_signature)
# Source: community verification via https://dspy.ai/learn/programming/signatures/
import dspy

def _build_agent_signature(
    input_description: str,
    output_description: str,
    mission: str,
) -> type:
    """Build a DSPy Signature class at runtime from spec strings.

    The Signature __doc__ is used as the task instruction by DSPy's adapter layer.
    Field desc= strings are included in the LM prompt as field-level guidance.
    """
    return type(
        "AgentSignature",
        (dspy.Signature,),
        {
            "__annotations__": {"agent_input": str, "agent_output": str},
            "__doc__": mission,
            "agent_input": dspy.InputField(desc=input_description),
            "agent_output": dspy.OutputField(desc=output_description),
        },
    )
```

### AutoPrompter Module Skeleton

```python
# Source: https://dspy.ai/api/modules/Module/ (save/load API)
# Source: https://dspy.ai/api/modules/ChainOfThought/
import dspy
from pathlib import Path

class AutoPrompter(dspy.Module):
    """Configuration-agnostic DSPy module for spec-to-agent generation.

    No dspy.configure() calls. LM must be configured externally via
    dspy.context(lm=...) or dspy.configure(lm=...) before calling forward().
    """

    DEFAULT_STATE_PATH = "autoprompter.json"

    def __init__(self, state_path: str | None = DEFAULT_STATE_PATH) -> None:
        super().__init__()
        if state_path and Path(state_path).exists():
            try:
                self.load(state_path)
            except Exception:
                pass  # Fresh init if state file is corrupt or incompatible

    def forward(
        self,
        input_description: str,
        output_description: str,
        mission: str,
        agent_input: str,
    ) -> dspy.Prediction:
        sig = _build_agent_signature(input_description, output_description, mission)
        predictor = dspy.ChainOfThought(sig)
        return predictor(agent_input=agent_input)
```

### save/load Usage (from notebook or test)

```python
# Source: https://dspy.ai/tutorials/saving/
# State-only save (JSON, recommended)
program = AutoPrompter(state_path=None)  # Don't load state
# ... after optimization in notebook ...
program.save("autoprompter.json")           # save_program=False is the default

# Load at backend startup
program = AutoPrompter(state_path="autoprompter.json")  # load in __init__
```

### pytest Test File Pattern

```python
# Source: https://docs.pytest.org/en/stable/how-to/skipping.html
# Source: https://dspy.ai/learn/programming/language_models/
import os
import pytest
import dspy
from modules.autoprompter import AutoPrompter

OPENROUTER_API_KEY = os.environ.get("OPENROUTER_API_KEY")

@pytest.fixture
def configured_lm():
    """Configure OpenRouter LM scoped to this test via dspy.context()."""
    _lm = dspy.LM(
        "openrouter/google/gemma-3n-e4b-it:free",
        api_key=OPENROUTER_API_KEY,
        api_base="https://openrouter.ai/api/v1",
        cache=False,
    )
    with dspy.context(lm=_lm):
        yield _lm

@pytest.mark.skipif(
    not OPENROUTER_API_KEY,
    reason="OPENROUTER_API_KEY not set — skip real LM test"
)
def test_autoprompter_returns_nonempty_string(configured_lm):
    program = AutoPrompter(state_path=None)
    result = program(
        input_description="A user query about coding",
        output_description="A helpful and accurate answer to the coding query",
        mission="You are a coding assistant. Answer questions accurately and concisely.",
        agent_input="What is a Python generator?",
    )
    assert isinstance(result.agent_output, str)
    assert len(result.agent_output) > 0

def test_autoprompter_initializes_without_state_file():
    """Module must init fresh when state file does not exist — no exception."""
    program = AutoPrompter(state_path="/nonexistent/path/autoprompter.json")
    assert program is not None

def test_autoprompter_no_configure_calls():
    """Module file must not contain dspy.configure() — REQ-SYNC-003."""
    import inspect
    from modules import autoprompter
    source = inspect.getsource(autoprompter)
    assert "dspy.configure" not in source
```

### Prediction Field Access

```python
# Source: https://dspy.ai/api/primitives/Prediction/
# Standard attribute access — field names match OutputField names in Signature
result = program(...)
output_str = result.agent_output      # attribute access — PRIMARY pattern
reasoning = result.reasoning          # ChainOfThought always adds this field

# ChainOfThought adds a "reasoning" field BEFORE the outputs
# So result will have both result.reasoning and result.agent_output
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `dspy.OpenAI(model=...)` 2.x API | `dspy.LM("provider/model", api_key=...)` | DSPy 3.0 | Different constructor; 2.x code breaks silently in 3.x |
| Class-based Signature only | String OR class-based Signature | DSPy 2.x+ | Both patterns valid; string simpler for static sigs |
| `program.save()` no backward compat | `program.save()` guaranteed compat within major | DSPy 3.0 | Programs saved in 3.0.0 load in 3.7.x |
| `dspy.settings.configure()` | `dspy.configure()` + `dspy.context()` | DSPy 3.x | `dspy.context()` is thread-safe; use for test isolation |

**Deprecated/outdated (DO NOT USE):**
- `dspy.OpenAI`, `dspy.Cohere`, `dspy.Anthropic` provider classes: Replaced by unified `dspy.LM("provider/model", ...)` in DSPy 3.x
- DSPy 2.x save format: Not guaranteed compatible with 3.x (use 3.x save from the start)

---

## Open Questions

1. **Does `dspy.ChainOfThought` built inside `forward()` support `program.save()` state correctly?**
   - What we know: `program.save()` serializes state of all named predictors found via `named_predictors()`. If `ChainOfThought` is constructed inside `forward()` (not in `__init__`), it may not be discovered as a named predictor.
   - What's unclear: Whether transient predictors built per-call are serializable. The `save/load` tutorial shows predictors declared in `__init__`.
   - Recommendation: For REQ-SYNC-002 wiring to work correctly, declare `self.predictor = None` in `__init__` and rebuild it in `forward()`. Alternatively, accept that Phase 2 save/load is a stub (fresh init is the default anyway) and note this as a Phase 5+ concern when real compiled state exists. The CONTEXT.md says "wiring should be in place but default to fresh init" — a stub implementation satisfies this.

2. **Does `api_base` need to be set explicitly for OpenRouter, or does `OPENROUTER_API_BASE` env var work?**
   - What we know: LiteLLM docs state `OPENROUTER_API_BASE` env var "defaults to `https://openrouter.ai/api/v1`" — so if the env var is set in the user's environment, explicit `api_base=` may be redundant. The notebook uses explicit `api_base=openrouter_api_base`.
   - What's unclear: Whether DSPy 3.1.3's LiteLLM integration auto-reads `OPENROUTER_API_BASE` from the environment without explicit passing.
   - Recommendation: Follow the notebook pattern and always pass `api_base="https://openrouter.ai/api/v1"` explicitly in test fixtures to avoid ambiguity.

---

## Validation Architecture

> `workflow.nyquist_validation` is not present in `.planning/config.json` — this section documents test infrastructure for Phase 2 based on the locked testing decisions in CONTEXT.md.

### Test Framework

| Property | Value |
|----------|-------|
| Framework | pytest (via `uv run --python 3.11 pytest`) |
| Config file | `backend/pyproject.toml` — `[tool.pytest.ini_options]` testpaths=["tests"], pythonpath=["."] |
| Quick run command | `uv run --python 3.11 pytest backend/tests/test_autoprompter.py -x` |
| Full suite command | `uv run --python 3.11 pytest backend/tests/ -v` |
| Estimated runtime | ~5-15 seconds with real LM call; ~1 second if OPENROUTER_API_KEY not set (skipped) |

### Phase Requirements → Test Map

| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| REQ-SYNC-002 | Module loads compiled state if file exists; initializes fresh if not | unit | `uv run --python 3.11 pytest backend/tests/test_autoprompter.py::test_autoprompter_initializes_without_state_file -x` | ❌ Wave 0 gap |
| REQ-SYNC-002 | `program.save("autoprompter.json")` produces loadable file | unit | `uv run --python 3.11 pytest backend/tests/test_autoprompter.py::test_autoprompter_save_load_roundtrip -x` | ❌ Wave 0 gap |
| REQ-SYNC-003 | Module file contains no `dspy.configure()` calls | unit | `uv run --python 3.11 pytest backend/tests/test_autoprompter.py::test_autoprompter_no_configure_calls -x` | ❌ Wave 0 gap |
| Phase success criteria #1 | `program(input_description=..., output_description=..., mission=..., agent_input=...)` returns non-empty string | integration (real LM) | `uv run --python 3.11 pytest backend/tests/test_autoprompter.py::test_autoprompter_returns_nonempty_string -x` | ❌ Wave 0 gap |

### Wave 0 Gaps (must be created before implementation)

- [ ] `backend/tests/test_autoprompter.py` — covers all phase requirements above (does not exist yet)
- [ ] `backend/tests/conftest.py` — add `configured_lm` fixture (file exists as empty Phase 1 placeholder — needs lm fixture)

*(Framework is already installed and configured — `pytest` in pyproject.toml, `uv run --python 3.11` wrapper established in Phase 1)*

---

## Sources

### Primary (HIGH confidence)

- [https://dspy.ai/api/signatures/Signature/](https://dspy.ai/api/signatures/Signature/) — Signature class API, `with_instructions`, `with_updated_fields`, `insert`, `append`, metaclass `make_signature` delegation; confirmed string-based signatures do NOT support field `desc=`
- [https://dspy.ai/tutorials/saving/](https://dspy.ai/tutorials/saving/) — `program.save(path, save_program=False)` and `program.load(path)` API; DSPy 3.x backward compat guarantee
- [https://dspy.ai/api/modules/Module/](https://dspy.ai/api/modules/Module/) — Complete Module API including `save`, `load`, `dump_state`, `named_predictors`
- [https://dspy.ai/learn/programming/language_models/](https://dspy.ai/learn/programming/language_models/) — `dspy.configure()` vs `dspy.context(lm=...)` distinction; thread-safety confirmation
- [https://dspy.ai/api/modules/ChainOfThought/](https://dspy.ai/api/modules/ChainOfThought/) — ChainOfThought adds `reasoning` field; accepts string or class Signature
- [https://docs.litellm.ai/docs/providers/openrouter](https://docs.litellm.ai/docs/providers/openrouter) — `openrouter/<provider>/<model>` format required; `OPENROUTER_API_BASE` optional (defaults to `https://openrouter.ai/api/v1`)

### Secondary (MEDIUM confidence)

- [https://dspy.ai/learn/programming/signatures/](https://dspy.ai/learn/programming/signatures/) — String-based Signature construction patterns, `instructions=` parameter
- [https://docs.pytest.org/en/stable/how-to/skipping.html](https://docs.pytest.org/en/stable/how-to/skipping.html) — `@pytest.mark.skipif` for missing env var pattern

### Tertiary (LOW confidence)

- Community `type()` metaclass factory pattern — verified against official Signature source but not in official docs as a named example; treat as implementation detail that may require adjustment

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — dspy==3.1.3 already pinned; pytest already configured in pyproject.toml
- Architecture: HIGH — all key APIs (Signature metaclass, ChainOfThought, save/load, dspy.context) verified against official dspy.ai docs
- Pitfalls: HIGH for items derived from official API behavior; MEDIUM for the ChainOfThought-in-forward save/load interaction (open question)
- OpenRouter config: MEDIUM — LiteLLM docs are authoritative; notebook pattern provides working example

**Research date:** 2026-02-27
**Valid until:** 2026-03-28 (DSPy moves fast — re-verify if upgrading from 3.1.3)
