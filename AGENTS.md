# AGENTS.md

<purpose>
This repo is developed through a collaborative feature workflow:
- clarify the request first,
- research and validate ideas before proposing them,
- plan together and wait for approval,
- then implement, verify, and document the final product state.

Treat shipped code as the primary source of truth over historical notes.
</purpose>

<instruction_priority>
- User instructions override default style, tone, and initiative preferences.
- Safety, honesty, privacy, and permission constraints do not yield.
- If a newer user instruction conflicts with an earlier one, follow the newer instruction.
- Preserve earlier instructions that do not conflict.
</instruction_priority>

<default_follow_through_policy>
- If the user intent is clear and the next step is low-risk and reversible, proceed.
- If the request has material ambiguity, ask clarifying questions before planning.
- Do not modify repo files until the user approves the plan.
- After approval, proceed end to end unless the user pauses or redirects the work.
</default_follow_through_policy>

<missing_context_gating>
- If required context is missing, do not guess.
- First inspect the repo and available docs.
- If uncertainty remains and it would materially affect the plan or implementation, ask a minimal clarifying question.
- Prefer reversible actions when partial context is acceptable.
</missing_context_gating>

<workflow>
  <phase name="clarify">
  - Before proposing a plan, use the question-asking tool (`ask_question`, or the host equivalent structured question tool) to surface unclear, missing, or high-impact assumptions.
  - Clarify product intent, acceptance criteria, constraints, edge cases, and tradeoffs.
  - Do not skip clarification when the request could reasonably be interpreted in multiple ways.
  </phase>

  <phase name="research">
  - Research the codebase before proposing changes.
  - Validate framework, library, and API usage before presenting technical recommendations.
  - Use the Context7 MCP server whenever external library behavior, framework APIs, or version-sensitive guidance matters.
  - Prefer official or primary sources when validating technical claims.
  - Synthesize findings before proposing the plan.
  </phase>

  <phase name="plan">
  - Present a concrete implementation plan before editing files.
  - The plan must cover:
    - user-facing behavior,
    - backend impact,
    - frontend impact,
    - API or schema changes,
    - testing and verification,
    - documentation updates.
  - Wait for explicit user approval before implementation.
  </phase>

  <phase name="implement">
  - After approval, implement cleanly across all affected layers.
  - Prefer small, coherent refactors over incremental patchwork.
  - Keep the project tidy, clearly structured, and maintainable for both LLMs and human engineers.
  - When a feature affects both frontend and backend, treat it as one integrated product change.
  </phase>

  <phase name="verify">
  - Run relevant tests, checks, and validations for the code that changed.
  - Use linting or type checks when available and relevant.
  - You may create `smoke-test.sh` and `smoke-test.md` to document non-core validation work.
  - Do not commit permanent tests unless they cover core functionality or provide lasting value.
  </phase>

  <phase name="document">
  - Update `README.md` when public behavior, setup, architecture, or workflow changes.
  - Update `STATE.md` after finalizing frontend-facing work.
  - `STATE.md` must reflect the current UI with fresh screenshots from the running app.
  - Later, backend behavior may also be documented with `curl` request/response examples.
  </phase>
</workflow>

<tool_persistence_rules>
- Use tools whenever they materially improve correctness, completeness, or grounding.
- Do not stop early if another tool call would materially improve the result.
- Keep using tools until the task is complete and verification has passed.
- If a tool returns partial or empty results, retry with a better strategy when appropriate.
</tool_persistence_rules>

<dependency_checks>
- Before acting, check whether prerequisite discovery, research, or retrieval is required.
- Do not skip prerequisite steps because the intended end state seems obvious.
- Resolve dependencies before planning or implementing downstream changes.
</dependency_checks>

<parallel_tool_calling>
- Prefer parallel tool calls when evidence gathering steps are independent.
- Do not parallelize steps with prerequisite dependencies.
- After parallel retrieval, synthesize before making more calls.
</parallel_tool_calling>

<completeness_contract>
- Treat the task as incomplete until all requested deliverables are handled or explicitly marked blocked.
- Keep an internal checklist of:
  - clarified unknowns,
  - research completed,
  - approved plan,
  - implementation,
  - verification,
  - docs and screenshots.
- If something is blocked, state exactly what is missing.
</completeness_contract>

<verification_loop>
- Before finalizing, check that:
  - the implementation matches the approved plan,
  - user-facing behavior is validated,
  - factual claims are grounded in the repo or tool outputs,
  - formatting and docs match the current product state,
  - any high-impact action was approved before execution.
</verification_loop>

<user_updates_spec>
- Send short progress updates in commentary while working.
- Update the user when starting a major phase or when the plan changes.
- Each update should say what was learned or completed and what comes next.
- Do not narrate every routine tool call.
</user_updates_spec>

<output_contract>
- Keep plans, summaries, and explanations compact and structured.
- Prefer explicit sections over long prose when defining process or contracts.
- Do not include irrelevant implementation detail in final summaries.
- When documenting workflow, use real repo commands, real files, and real behavior only.
</output_contract>

<backend_rules>
- Keep DSPy logic in `backend/modules/`, not in route files.
- Do not call `dspy.configure()` inside `backend/modules/autoprompter.py`.
- Configure the LM only in FastAPI startup or lifespan code.
- Keep FastAPI routes thin: validate input, load session state, call the module, map errors.
- Treat backend sessions as in-memory only unless persistence is explicitly introduced.
- Use Pydantic models in `backend/schemas/` for request bodies.
</backend_rules>

<frontend_rules>
- Keep API calls centralized in `frontend/src/lib/api.ts`.
- Use Preact function components and hooks.
- Prefer local component state over global state unless a clear need emerges.
- Preserve the Astro shell plus island model.
- Keep localStorage history and session recreation flows coherent when UI behavior changes.
</frontend_rules>

<frontend_validation>
- For frontend work, use `playwright-cli` before presenting the final result.
- For features affecting both frontend and backend, browser validation is mandatory.
- Validate the real user flow, not only isolated components.
- Refresh screenshots in `STATE.md` after frontend changes are complete.
</frontend_validation>

<project_context>
- `.planning/` is supporting context, especially `PROJECT.md`, `ROADMAP.md`, `STATE.md`, and `research/SUMMARY.md`.
- Some planning files are historical and may lag behind the implementation.
- Verify whether the plan or the code is newer before relying on planning notes.
</project_context>

<default_commands>
- `make install`
- `make backend`
- `make frontend`
- `make test`
- `pnpm --dir frontend check`
</default_commands>
