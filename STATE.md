# App State

Verified against the running app on March 10, 2026 at `http://localhost:4321`.

This file documents the current product state from a user perspective. It covers the full builder flow from schema definition through mission setup and then both launch branches from the new decision step.

## Summary

The current product supports two launch branches from the same structured agent builder:

1. Define structured input fields
2. Define structured output fields
3. Enter a mission
4. Choose `Chat Now` or `Optimize Agent`
5. Land in chat with either:
   - the base agent session, or
   - an optimized session compiled from example input/output pairs

## Full Creation Flow

The builder is now a four-step wizard:

- `Input description`
- `Output description`
- `Mission`
- `Decision`

The schema editors and mission textarea still drive the first three steps. The main product change is the new decision step after mission submission.

## Step 1: Input Schema

The first step remains the structured input editor. Users define the fields the agent should accept later in chat and, if chosen, in optimizer examples.

In the verified setup, the input schema used:

- `user_query` as `string`
- `urgency_score` as `number`

This still uses the same schema editor pattern introduced earlier.

![Input schema filled](docs/state-images/02-home-step-1-filled.png)

## Step 2: Output Schema

The second step defines the structured response shape the agent should produce. This same schema is reused later by both chat responses and optimizer examples.

In the verified setup, the output schema used:

- `summary` as `string`
- `confidence` as `number`

![Output schema filled](docs/state-images/04-home-step-2-filled.png)

## Step 3: Mission

The third step is still the mission textarea. This is where the user defines the agent goal, decision rules, and quality bar before choosing how to launch it.

In the verified run, the mission was:

- `Turn product notes into a concise structured update for internal teams without overclaiming certainty.`

![Mission filled](docs/state-images/06-home-step-3-filled.png)

## Step 4: Decision Step

After mission setup, the app no longer creates a session immediately. It shows a split choice:

- `Chat Now` for the direct path into chat
- `Optimize Agent` for the example-driven DSPy path

The optimizer option is visually recommended, but the direct chat path stays one click away.

![Decision step](docs/state-images/04-decision-step.png)

## Path A: Chat Now

If the user selects `Chat Now`, the app immediately creates a normal session and redirects to `/chat?session=<id>`.

This branch skips optimizer setup entirely. The chat onboarding experience matches the existing schema-aware chat flow:

- pending generated agent name
- mission summary visible in the onboarding card
- input and output schema summaries
- structured input form generated from the declared input schema

This is the direct, no-optimization path from the decision step.

## Path B: Optimize Agent

If the user selects `Optimize Agent`, the app stays on the decision screen and expands a dataset builder instead of redirecting immediately.

### Optimizer Dataset Builder

Choosing `Optimize Agent` expands a schema-driven dataset builder in the same page. Each example contains:

- a structured input form generated from the input schema
- a structured expected-output form generated from the output schema

The UI recommends at least 3 examples, but only requires 1 complete example to run.

![Optimizer dataset builder](docs/state-images/05-optimizer-dataset.png)

### Optimization Progress State

Running the optimizer replaces the wizard with a dedicated progress screen. The current UI shows staged progress copy for:

- preparing examples
- optimizing instructions
- loading the optimized agent

This is a timer-driven front-end state while the backend runs DSPy `MIPROv2`.

![Optimizer progress](docs/state-images/06-optimizer-progress.png)

### Optimized Chat Overview

After optimization completes, the app redirects to `/chat?session=<id>` as before. The chat onboarding card now includes an optimization badge before any messages are sent.

Observed in the verified run:

- the session opened with `Optimized with 1 example`
- the mission remained visible beneath the pending agent-name state
- the structured input form still rendered from the declared schema

![Optimized chat overview](docs/state-images/07-optimized-chat-overview.png)

## Current UX Notes

Observed directly in the running app:

- The first three builder steps still define the full agent spec before any session is created
- Session creation now happens after the `Decision` step, not immediately after mission entry
- `Chat Now` still lands in the same schema-aware chat overview as before
- `Optimize Agent` uses DSPy optimization before chat starts
- The optimizer path is schema-driven end to end: the example builder reuses the same structured field definitions as chat
- Optimized sessions are marked in chat and in local history
- Sessions remain in backend memory only; optimized sessions expire on backend restart just like non-optimized sessions

## Test Agent Used For Verification

The optimizer screenshots were produced with this agent setup:

- Input fields:
  - `user_query` (`string`) — `The main question or note from the user.`
  - `urgency_score` (`number`) — `How urgent the request is on a scale from 1 to 10.`
- Output fields:
  - `summary` (`string`) — `A concise internal update for the team.`
  - `confidence` (`number`) — `A confidence score from 0 to 1.`
- Mission:
  - `Turn product notes into a concise structured update for internal teams without overclaiming certainty.`

The optimization example used:

- `user_query`: `We are launching a shared notes app for remote teams. Summarize the message for product and support.`
- `urgency_score`: `7`
- `summary`: `Shared notes app launch update for product and support teams.`
- `confidence`: `0.82`
