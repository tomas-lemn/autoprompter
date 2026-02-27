# Pitfalls Research

**Domain:** DSPy web interface / LLM agent autoprompter (FastAPI + Astro)
**Researched:** 2026-02-27
**Confidence:** HIGH (DSPy async/global state, FastAPI CORS/lifespan), MEDIUM (Astro/FastAPI integration, notebook sync), LOW (DSPy version pinning consequences at scale)

---

## Critical Pitfalls

### Pitfall 1: Running DSPy Compilation Inside a Request Handler

**What goes wrong:**
DSPy optimizer runs (MIPROv2, BootstrapFewShot, etc.) are long-running, blocking operations taking minutes to hours. Calling them inside a FastAPI endpoint blocks the entire event loop, causes request timeouts, and starves other requests.

**Why it happens:**
Tutorials and notebooks show DSPy compilation inline because it "just works" in a Jupyter context where there is no event loop to block and no concurrent requests. Developers copy this pattern directly into FastAPI route handlers without realising the difference.

**How to avoid:**
Never compile inside a route handler. Compile once offline (in the notebook), save the optimized program with `program.save("optimized.json")`, and load it at FastAPI startup via the lifespan context manager:

```python
from contextlib import asynccontextmanager
import dspy

@asynccontextmanager
async def lifespan(app: FastAPI):
    lm = dspy.LM("openai/gpt-4o-mini")
    dspy.configure(lm=lm)
    program = AutoPrompter()
    program.load("optimized.json")   # load pre-compiled state
    app.state.program = program
    yield
    # cleanup if needed

app = FastAPI(lifespan=lifespan)
```

**Warning signs:**
- Route handler takes > 30 seconds on first invocation
- Uvicorn reports 504 Gateway Timeout
- Log output shows "Running optimizer..." inside a request trace
- Application hangs when two users submit prompts simultaneously

**Phase to address:** Backend Foundation — define the lifespan pattern and saved-program loading on day one before wiring up any routes.

---

### Pitfall 2: Calling `dspy.configure()` from a Worker Thread or Request Context

**What goes wrong:**
`dspy.configure()` uses a singleton Settings class with a strict ownership model. Only the first thread that calls it becomes the owner; all subsequent calls from other threads raise `RuntimeError`. In FastAPI's async worker pool this surfaces as intermittent 500 errors under concurrent load.

**Why it happens:**
Developers see `dspy.configure(lm=...)` at the top of every DSPy example and assume it is safe to call at any point. In a single-threaded notebook this is true; in a multi-worker ASGI server it is not.

**How to avoid:**
Call `dspy.configure(lm=...)` exactly once, in the lifespan startup code (main thread). For any per-request LM override use `dspy.context()` — a context manager that is thread-safe and async-safe:

```python
async def generate_prompt(intention: str, request: Request):
    program = request.app.state.program
    # Safe: context-local override, does not mutate global state
    with dspy.context(lm=dspy.LM("openai/gpt-4o-mini")):
        result = await dspy.asyncify(program)(intention=intention)
    return result
```

**Warning signs:**
- `RuntimeError: dspy.configure() was called from a non-owner thread` in logs
- Errors appear only under concurrent load, not in single-request testing
- Tests pass but the deployed app crashes intermittently

**Phase to address:** Backend Foundation — enforce the configure-once pattern in the very first working endpoint.

---

### Pitfall 3: Exhausting the `dspy.asyncify` Thread Pool

**What goes wrong:**
`dspy.asyncify()` wraps DSPy programs to run in a thread pool (default: 8 workers). With 9+ concurrent users, the 9th request blocks until a worker is free. Under modest load this creates head-of-line blocking and perceived timeouts.

**Why it happens:**
`dspy.asyncify` is presented as the async solution without prominently advertising the default pool limit. Developers assume "async" means unlimited concurrency.

**How to avoid:**
Set `async_max_workers` at startup based on expected concurrency. For a single-user side project this default is fine, but note the limit exists. If concurrency becomes a concern, increase it:

```python
dspy.configure(lm=lm, async_max_workers=16)
```

Also avoid calling `dspy.asyncify` in a tight loop — wrap once at module level, not per-request.

**Warning signs:**
- P99 latency spikes under > 8 simultaneous users
- Log messages showing requests queuing behind previous LLM calls
- `async_max_workers` is never explicitly set in config

**Phase to address:** Backend Foundation — document and set the limit explicitly even if the default is acceptable for this project's scale.

---

### Pitfall 4: DSPy Saved Program Version Mismatch Breaking the Server at Startup

**What goes wrong:**
A DSPy program compiled with `dspy==2.5.x` loads silently but produces wrong or degraded output when the server runs `dspy==2.6.x`. Worse, pickle-based saves (`save_program=True`) may raise import errors if the DSPy class structure changed between versions.

**Why it happens:**
DSPy does not guarantee backward compatibility of saved programs until version 3.0. Developers upgrade DSPy in their environment without recompiling the saved program, or they forget to pin the version in their server's `pyproject.toml`.

**How to avoid:**
- Pin `dspy-ai` to an exact version in `pyproject.toml` (uv lock file enforces this)
- Prefer JSON state saves (`save_program=False`, `.json` extension) over pickle — more portable, human-readable, and won't execute arbitrary code on load
- After any DSPy upgrade, recompile and re-save the optimized program before deploying

```toml
# pyproject.toml
dependencies = [
    "dspy-ai==2.6.x",   # pin exact version; recompile if upgrading
]
```

**Warning signs:**
- Server starts without error but output quality drops noticeably after `pip install --upgrade dspy-ai`
- `UserWarning: version mismatch` in startup logs
- Pickle load raises `AttributeError` or `ModuleNotFoundError` after DSPy upgrade

**Phase to address:** Project Setup — establish version pinning and the save/load contract before writing any business logic.

---

### Pitfall 5: CORS Wildcard in Development Leaks into Production

**What goes wrong:**
FastAPI's `CORSMiddleware` is added with `allow_origins=["*"]` to quickly silence CORS errors during development. This gets committed and deployed, allowing any origin on the internet to call the API.

**Why it happens:**
CORS errors are confusing and annoying. The fastest fix (`"*"`) works immediately in the browser. Developers forget to tighten it before deploy because there is no test that catches it.

**How to avoid:**
Use an environment variable for allowed origins, defaulting to the specific Astro dev port in development and the real domain in production:

```python
import os

ALLOWED_ORIGINS = os.getenv(
    "ALLOWED_ORIGINS",
    "http://localhost:4321"   # Astro's default dev port
).split(",")

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_methods=["POST", "GET"],
    allow_headers=["Content-Type"],
)
```

Add `CORSMiddleware` first — before any auth or logging middleware — otherwise error responses will lack CORS headers and the browser will show a CORS error instead of the real error.

**Warning signs:**
- `allow_origins=["*"]` appears anywhere in committed code
- `allow_credentials=True` is combined with `allow_origins=["*"]` (browsers will reject this)
- CORS errors appear only for 500 responses (middleware order problem)

**Phase to address:** Backend Foundation — wire up CORS correctly before building any other feature.

---

## Moderate Pitfalls

### Pitfall 6: Notebook Logic Diverging from Web App Logic

**What goes wrong:**
The notebook is the "source of truth" for DSPy logic, but notebook cells are edited iteratively without discipline. After a few weeks, the notebook has a working pipeline the web app never received. Alternatively the web app's `forward()` is a slightly different version of the notebook's cell, causing different results.

**Why it happens:**
Notebooks encourage in-place mutation. A developer fixes a bug in cell 12 without updating the corresponding `autoprompter.py` module the server uses. There is no test to catch this because the notebook and the server share no test suite.

**How to avoid:**
Keep DSPy module definitions in importable `.py` files, not in notebook cells directly. The notebook should import the module and call it — not define it:

```
# Good layout
src/
  autoprompter.py       # DSPy module class — notebook and server both import this
  optimized.json        # saved compiled state

notebook/
  experiment.ipynb      # imports from ../src/autoprompter.py
```

When the notebook logic changes, the change happens in `autoprompter.py` — which is also what the server imports. Drift becomes impossible.

**Warning signs:**
- DSPy module class is defined in a notebook cell, not a `.py` file
- `%run notebook.ipynb` or copy-paste is how server code gets updated
- Notebook output and API output differ for the same input

**Phase to address:** Project Setup — establish the shared module layout before writing any DSPy logic.

---

### Pitfall 7: Astro Choosing SSR Without an Adapter, or Choosing SSG for a Dynamic Page

**What goes wrong:**
Two failure modes: (1) Developer enables `output: 'server'` in `astro.config.mjs` but forgets to install the Node.js adapter — build succeeds but deployment crashes. (2) Developer leaves Astro in default SSG mode but tries to read runtime environment variables (like `import.meta.env.API_URL`) from a page that needs the backend URL at request time — it works locally but fails in CI/CD where the env var is different.

**Why it happens:**
Astro's default is SSG (static), which is correct for this project (simple form UI). The mistake is adding server-side features without understanding the rendering mode implications.

**How to avoid:**
For this project (a simple form that calls FastAPI), SSG is the right default. Keep `output: 'static'` (default). Fetch the FastAPI backend from the client using `fetch()` in a `<script>` tag or a React/Svelte island with `client:load`. Use `PUBLIC_` prefix for any env vars that need to reach the browser:

```
# .env
PUBLIC_API_URL=http://localhost:8000
```

Only add `output: 'server'` and an adapter if server-side rendering is genuinely needed.

**Warning signs:**
- `astro.config.mjs` has `output: 'server'` but no adapter installed
- Build output has a `/server/` directory but there is no Node/Deno process to serve it
- `import.meta.env.MY_VAR` is used in a `.astro` file that runs at build time but references a runtime value

**Phase to address:** Frontend Foundation — lock in the rendering mode in `astro.config.mjs` before building any pages.

---

### Pitfall 8: Hardcoding the LLM API Key or Leaking it to the Client

**What goes wrong:**
The OpenAI/Anthropic API key is embedded in the Python source, committed to git, or (worst case) included in Astro's public bundle where any browser can read it.

**Why it happens:**
In notebooks, `os.environ["OPENAI_API_KEY"] = "sk-..."` is a one-liner convenience. Developers carry this habit into application code. In Astro, accidentally using `import.meta.env.OPENAI_API_KEY` (without the `PUBLIC_` prefix) is safe (it stays server-side), but using `PUBLIC_OPENAI_API_KEY` exposes it.

**How to avoid:**
- The API key must only ever exist on the FastAPI server side — never in the Astro bundle
- Load via environment variable: `os.getenv("OPENAI_API_KEY")` — no fallback, fail loudly if missing
- Add `.env` to `.gitignore` on day one
- Use `uv`'s dotenv support or a `.env` file loaded at startup only

```python
# startup check — fail fast if key is missing
import os
api_key = os.environ["OPENAI_API_KEY"]   # KeyError = intentional, surfaces misconfiguration immediately
```

**Warning signs:**
- Any string starting with `sk-` appears in a `.py` or `.ts` file
- `.env` is tracked in git (`git status` shows it as staged)
- Astro uses `PUBLIC_OPENAI_API_KEY` anywhere
- Browser DevTools > Sources reveals an LLM API key

**Phase to address:** Project Setup — establish env var pattern before any LLM calls are written.

---

### Pitfall 9: No Error Handling for LLM Failures or Timeouts

**What goes wrong:**
DSPy wraps LLM calls with retry logic, but it is not infinite. When the LLM API is rate-limited, returns a 500, or times out, the exception propagates up as an unhandled 500 from FastAPI. The Astro frontend shows a generic error with no actionable message.

**Why it happens:**
In notebooks, a crashed cell is immediately visible and the developer reruns it. In a web app, the same crash is a silent 500 that the user sees as a broken form. Error handling is added "later" and often never is.

**How to avoid:**
Wrap DSPy calls in try/except and return structured error responses:

```python
from fastapi import HTTPException

@app.post("/generate")
async def generate(req: GenerateRequest, state: AppState = Depends(get_state)):
    try:
        result = await dspy.asyncify(state.program)(intention=req.intention)
        return {"prompt": result.prompt}
    except dspy.LMConnectionError as e:
        raise HTTPException(status_code=503, detail="LLM service unavailable")
    except Exception as e:
        raise HTTPException(status_code=500, detail="Prompt generation failed")
```

In the Astro frontend, check the response status before rendering the result.

**Warning signs:**
- No try/except around `program(...)` calls in any route handler
- Frontend fetch calls do not check `response.ok`
- Browser console shows "Failed to fetch" with no user-facing message

**Phase to address:** Backend Foundation — add error handling to every route that calls DSPy before exposing to any user.

---

### Pitfall 10: Using Astro `client:load` on Every Interactive Component

**What goes wrong:**
Astro's whole performance benefit comes from selective hydration. Adding `client:load` to every component ships JavaScript for all of them eagerly, negating the islands architecture and making the bundle heavier than a plain React SPA.

**Why it happens:**
`client:load` is the "obvious" directive — it works like React. Developers unfamiliar with Astro islands add it reflexively.

**How to avoid:**
For this project the interactive surface is small (a form + result display). Only the submit form with its async fetch needs a client directive. Static elements (headers, labels, result text once rendered) need none. Use `client:load` only for the form component; consider `client:idle` for lower-priority UI.

**Warning signs:**
- Every `<Component>` in `.astro` files has `client:load`
- Lighthouse JavaScript payload is > 100KB for what is a simple form UI
- No components use `client:visible` or `client:idle`

**Phase to address:** Frontend Foundation — establish the islands convention in the first page template.

---

## Minor Pitfalls

### Pitfall 11: Using `@app.on_event("startup")` Instead of `lifespan`

**What goes wrong:**
`@app.on_event("startup")` still works but is deprecated since FastAPI 0.95.0. More importantly it does not support async context managers cleanly, making it harder to share state between startup and shutdown without globals. New FastAPI projects should use the `lifespan` parameter.

**Prevention:** Use `@asynccontextmanager` + `lifespan` parameter as shown in Pitfall 1. It colocates init and cleanup code and supports `app.state` sharing without globals. Reference: [FastAPI Lifespan Events](https://fastapi.tiangolo.com/advanced/events/).

---

### Pitfall 12: Astro Dev Server Port vs FastAPI Port Mismatch

**What goes wrong:**
Astro's dev server runs on port 4321 by default. FastAPI runs on port 8000. A developer hardcodes `http://localhost:8000` in their Astro fetch calls — fine locally, broken in any other environment.

**Prevention:** Always use a `PUBLIC_API_URL` environment variable for the backend URL in Astro, never hardcode ports or hostnames.

---

### Pitfall 13: `uvicorn --reload` Left On in Production

**What goes wrong:**
`--reload` watches the filesystem and restarts the server on file changes. In production this wastes CPU, can cause mid-request restarts, and signals "I copy-pasted from a development command."

**Prevention:** Use `uvicorn app:app --host 0.0.0.0 --port 8000` without `--reload` in any production or staging run command. Gate `--reload` to dev scripts only.

---

### Pitfall 14: DSPy Cache Growing Unboundedly

**What goes wrong:**
DSPy caches LLM responses by default (in memory and optionally on disk) to speed up repeated calls during optimization. In a long-running server this cache grows without bound and is never cleared between deployments.

**Prevention:** Understand DSPy's caching behavior. For a server that runs inference (not optimization), consider disabling the LM cache or configuring a bounded cache size. Restart the server (or use a fresh process) between deployments to avoid stale cached responses influencing production calls.

---

## Technical Debt Patterns

| Shortcut | Immediate Benefit | Long-term Cost | When Acceptable |
|----------|-------------------|----------------|-----------------|
| `allow_origins=["*"]` | Silences CORS errors instantly | Any origin can call the API | Never in production |
| Define DSPy module in notebook cell | Fast iteration | Notebook/server drift over time | Never — extract to `.py` from day one |
| `dspy.configure()` called per-request | Easier to read at call site | RuntimeError under concurrency | Never — call once at startup |
| Skip `lifespan`, use globals for `program` | Simpler code | Untestable, state leaks between tests | MVP only; migrate before adding tests |
| Inline `os.environ["OPENAI_API_KEY"] = "..."` in code | Convenient during notebook dev | Key committed to git | Never in committed code |
| No error handling around DSPy calls | Faster to write | Silent 500s for users | Never in exposed endpoints |

---

## Integration Gotchas

| Integration | Common Mistake | Correct Approach |
|-------------|----------------|------------------|
| Astro → FastAPI | Hardcode `localhost:8000` in fetch URL | Use `PUBLIC_API_URL` env var; set per environment |
| DSPy → OpenAI | No timeout set; LLM hangs indefinitely | Set `max_tokens` and configure client-level timeout on the `dspy.LM` init |
| FastAPI → DSPy | Call blocking `program()` in async route | Wrap with `dspy.asyncify(program)` and `await` the result |
| FastAPI CORS → Astro | Add CORS middleware after auth middleware | `CORSMiddleware` must be added first — errors before it runs won't have CORS headers |
| DSPy save → FastAPI load | Load `.pkl` program from untrusted source | Use JSON state saves (`.json`) — no pickle deserialization risk |
| Notebook → Server | Copy-paste DSPy class from cell into `main.py` | Keep class in `src/autoprompter.py`; both notebook and server import it |

---

## Performance Traps

| Trap | Symptoms | Prevention | When It Breaks |
|------|----------|------------|----------------|
| Re-initialising `dspy.LM` per request | Cold-start latency spike on every request, extra auth round-trips | Create `dspy.LM` once at startup in lifespan, store in `app.state` | Immediately at any load |
| Default `async_max_workers=8` under concurrent users | P99 latency spikes, requests queue behind each other | Set `async_max_workers` explicitly at startup | > 8 concurrent requests |
| DSPy cache never cleared between deployments | Stale cached LLM responses served in production | Understand DSPy cache scope; use `dspy.settings.configure(cache_turn_on=False)` for inference-only servers | After first stale cache hit |
| LLM call without timeout | Entire event loop blocked if provider is slow | Set timeout on `dspy.LM(timeout=30)` or via httpx client settings | Any provider degradation event |

---

## Security Mistakes

| Mistake | Risk | Prevention |
|---------|------|------------|
| API key in source code or committed `.env` | Key theft via git history or public repo scan | `.env` in `.gitignore` on day one; `os.environ["KEY"]` with no fallback |
| `allow_origins=["*"]` in production | Any website can make requests to the API | Explicit origin list via env var; wildcard only acceptable during local dev |
| Astro `PUBLIC_OPENAI_API_KEY` in env | API key shipped to every browser visitor | LLM calls only happen server-side in FastAPI; Astro never touches the key |
| Loading DSPy programs from `.pkl` files of unknown origin | Arbitrary code execution on deserialization | Use `.json` state saves exclusively; never load pickle files from untrusted sources |
| No rate limiting on `/generate` endpoint | Cost explosion if endpoint is discovered and abused | Add `slowapi` rate limiting to the generate endpoint, even for a personal project |

---

## UX Pitfalls

| Pitfall | User Impact | Better Approach |
|---------|-------------|-----------------|
| No loading indicator during LLM call | User double-submits thinking nothing happened; multiple concurrent LLM calls | Disable submit button while request is in flight; show spinner |
| Generic "500 Internal Server Error" on LLM failure | User has no idea if they should retry | Surface human-readable error: "The AI service is temporarily unavailable. Try again in a moment." |
| No timeout on frontend fetch | Browser hangs indefinitely if FastAPI/LLM is stuck | Add `AbortController` with a 60-second timeout to all fetch calls |
| Rendering markdown/code in plain `<pre>` | Backtick-heavy prompt output looks garbled | Use a markdown renderer (e.g., `marked`) or at least `white-space: pre-wrap` |
| No way to copy the generated prompt | User has to manually select text | Add a copy-to-clipboard button next to the output |

---

## "Looks Done But Isn't" Checklist

- [ ] **CORS:** Verify `ALLOWED_ORIGINS` is set from env var, not hardcoded `"*"` — check production `.env` against dev `.env`
- [ ] **API key:** Run `git log -p | grep "sk-"` — confirm no key has ever been committed
- [ ] **DSPy program loaded from file:** Confirm the lifespan startup log shows "Loaded optimized program" — not "Running optimizer..."
- [ ] **Error handling:** Submit a garbage request to `/generate` — verify a 4xx/5xx with a meaningful JSON body is returned, not an unhandled exception traceback
- [ ] **Astro hydration:** Open browser DevTools Network tab — confirm JavaScript payload is < 50KB for the form page
- [ ] **Notebook/server parity:** Run the same input through the notebook and through the API — outputs should be identical (same model, same compiled state)
- [ ] **Version lock:** Run `uv lock --check` — confirm DSPy and all deps are pinned to exact versions

---

## Recovery Strategies

| Pitfall | Recovery Cost | Recovery Steps |
|---------|---------------|----------------|
| Compilation inside request handler | MEDIUM | Extract compilation to offline step; save program; reload at startup — requires refactor of endpoint logic |
| `dspy.configure()` from worker thread | LOW | Wrap all per-request LM changes in `dspy.context()` — one-line fix per call site |
| API key committed to git | HIGH | Immediately rotate the key at the provider; rewrite git history with `git filter-repo`; audit for usage |
| CORS wildcard in production | LOW | Update `ALLOWED_ORIGINS` env var; restart server — no code change needed if already env-driven |
| Notebook/server drift discovered late | HIGH | Audit diff between notebook cells and server module; reconcile logic; add integration test comparing outputs |
| DSPy version mismatch breaks saved program | MEDIUM | Pin version in `pyproject.toml`; recompile and re-save program with the pinned version; redeploy |

---

## Pitfall-to-Phase Mapping

| Pitfall | Prevention Phase | Verification |
|---------|------------------|--------------|
| Compilation inside request handler | Backend Foundation | Startup log shows "Loaded program"; no optimizer output during request |
| `dspy.configure()` from worker thread | Backend Foundation | Load test with 10 concurrent requests — zero RuntimeErrors |
| Thread pool exhaustion | Backend Foundation | `async_max_workers` is explicitly set in config; documented in code comment |
| DSPy version mismatch | Project Setup | `uv lock` file exists; DSPy pinned to exact version |
| CORS wildcard | Backend Foundation | `grep -r 'allow_origins.*\*' src/` returns nothing; env var used |
| Notebook/server divergence | Project Setup | DSPy module class lives in `src/autoprompter.py`; notebook imports it |
| Wrong Astro rendering mode | Frontend Foundation | `astro.config.mjs` has `output: 'static'`; no adapter installed unless intentional |
| API key hardcoded | Project Setup | `git log -p \| grep "sk-"` returns nothing; `.env` in `.gitignore` |
| No error handling | Backend Foundation | Submit invalid payload to `/generate`; get structured JSON error, not traceback |
| `client:load` on everything | Frontend Foundation | Lighthouse JS payload < 50KB; only interactive components have client directive |

---

## Sources

- [DSPy Deployment Tutorial](https://dspy.ai/tutorials/deployment/) — official async/lifespan guidance (HIGH confidence)
- [DSPy Saving & Loading Tutorial](https://dspy.ai/tutorials/saving/) — version compatibility warnings, pickle risks (HIGH confidence)
- [DSPy Streaming Tutorial](https://dspy.ai/tutorials/streaming/) — `dspy.streamify` gotchas (HIGH confidence)
- [DSPy async issue #1786](https://github.com/stanfordnlp/dspy/issues/1786) — async LM support history (MEDIUM confidence)
- [FastAPI CORS Official Docs](https://fastapi.tiangolo.com/tutorial/cors/) — middleware order requirement (HIGH confidence)
- [FastAPI Lifespan Events](https://fastapi.tiangolo.com/advanced/events/) — startup singleton pattern (HIGH confidence)
- [DSPy is slow — Medium](https://medium.com/@markshipman4273/dspy-is-slow-heres-how-to-make-it-fast-632bd85afb75) — optimization latency, parallel approach (MEDIUM confidence)
- [Using DSPy in Production — msaug.dev](https://msaug.dev/blog/using-dspy/) — sync/async drift, aforward() pattern (MEDIUM confidence)
- [Building Production-Ready AI Agents with DSPy — Medium](https://medium.com/firebird-technologies/building-production-ready-ai-agents-llm-programs-with-dspy-tips-and-code-snippets-05d80ffc3933) — configuration and thread safety (MEDIUM confidence)
- [Astro Islands Architecture — Official Docs](https://docs.astro.build/en/concepts/islands/) — hydration directive best practices (HIGH confidence)
- [Hybrid rendering in Astro — LogRocket](https://blog.logrocket.com/hybrid-rendering-astro-guide/) — SSG vs SSR choice (MEDIUM confidence)
- [LLM API Token Security — aiq.hu](https://aiq.hu/en/llm-api-token-security-the-7-most-common-mistakes-and-how-to-avoid-them/) — key management mistakes (MEDIUM confidence)
- [From Jupyter Notebook to Production — DEV Community](https://dev.to/aaravjoshi/from-jupyter-notebook-to-production-complete-guide-to-ml-model-deployment-ffd) — modularization, error handling (MEDIUM confidence)
- [Stop Using Jupyter Notebooks for Production ML — Medium](https://medium.com/codeelevation/stop-using-jupyter-notebooks-for-production-ml-use-this-instead-82c7c479e425) — notebook anti-patterns (MEDIUM confidence)
- [FastAPI Mistakes That Kill Performance — DEV Community](https://dev.to/igorbenav/fastapi-mistakes-that-kill-your-performance-2b8k) — blocking async, thread limits (MEDIUM confidence)

---
*Pitfalls research for: DSPy autoprompter web interface (FastAPI + Astro)*
*Researched: 2026-02-27*
