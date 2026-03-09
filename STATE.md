# App State

Verified against the running app on March 9, 2026 at `http://localhost:4321`.

This file documents the current product state from a user perspective. It is intentionally focused on what a user can do and see in the UI, not the internal code structure.

## Summary

The app currently supports one core journey:

1. Create an agent in a three-step wizard
2. Resume a recent session from local history when available
3. Redirect into a session chat with onboarding guidance
4. Send messages and see an explicit in-flight agent state
5. Inspect reasoning and reopen prior sessions from the history drawer

## Step 1: Home screen with retention cues

The default landing screen is still the agent builder, but it now surfaces more context for returning users. On desktop, it uses a split layout:

- left sidebar with brand, vertical progress tracker, tip card, and History button
- right content panel with a resume card plus the active form step

When local history exists, the page shows a `Resume recent agent` card above the wizard.

![Home step 1](docs/state-images/01-home-step-1.png)

## Step 2: Home history drawer

The home-screen History button opens a right-side drawer with richer local metadata than before:

- relative timestamps
- message counts
- last activity preview
- output description preview

![Home history drawer](docs/state-images/02-home-step-1-filled.png)

## Step 3: Input step with helper guidance

The first field still asks for the input description, but it now includes helper copy that explains what a strong entry looks like. The wizard remains single-focus: one field per screen, with `Continue` and a visually demoted `Quick Finish`.

![Input step filled](docs/state-images/03-home-step-2.png)

## Step 4: Output step

After continuing, the left-side stepper marks the first step complete and the form transitions to output definition.

![Output step](docs/state-images/04-home-step-2-filled.png)

## Step 5: Output step filled

The second step now includes its own helper text so users know how to describe the final artifact precisely.

![Output step filled](docs/state-images/05-home-step-3.png)

## Step 6: Mission entered, ready to create

The final step switches to `Create Agent`. The mission field is framed as the place to define tone, decision rules, and what “good” means for the agent.

![Home step 3 filled](docs/state-images/06-home-step-3-filled.png)

## Step 7: Chat screen after creation

Submitting the form redirects to a dedicated chat URL with a `session` query parameter. The initial chat state is no longer empty. It now includes an onboarding card that:

- reminds the user what the agent does
- summarizes the input and output contract
- provides three suggested starter prompts

![Chat empty state](docs/state-images/07-chat-empty-state.png)

## Step 8: Starter prompt drafted

Clicking one of the starter prompts fills the composer. The input area now auto-resizes and keeps the send action anchored in place.

![Chat composed message](docs/state-images/08-chat-message-composed.png)

## Step 9: Agent thinking state

After sending, the user message appears immediately and the app shows an explicit in-flight agent bubble instead of silently disabling the composer. The UI now communicates:

- a temporary `Thinking...` agent row
- an animated send button state
- disabled composer controls during the request

![Chat thinking state](docs/state-images/09-chat-response.png)

## Step 10: Reasoning expanded

Once the reply arrives, the pending state is replaced with the real answer. The response can still expose reasoning, but the reasoning remains hidden until expanded inline.

![Chat reasoning expanded](docs/state-images/10-chat-reasoning-expanded.png)

## Step 11: History drawer

The chat-screen History drawer uses the same upgraded presentation as the home screen. Entries are grouped by time period and summarized with:

- local title / mission preview
- relative last-updated time
- message count badge
- last message preview or spec preview

In the verified run, the new agent appeared under `Today`.

![History drawer](docs/state-images/11-chat-history-drawer.png)

## Current UX Notes

Observed directly in the running app:

- The main creation path is still step-by-step rather than a single large form
- The home screen can surface a `Resume recent agent` card when local history exists
- History is available before and after agent creation
- Agent sessions are URL-addressable with `?session=<id>`
- The empty chat state now includes onboarding and suggested starter prompts
- Sending a message now shows a visible in-flight agent state
- Export only appears after at least one message exists
- Reasoning is optional and hidden behind a disclosure control
- The previous `favicon.ico` console error is no longer present in the verified flow

## Test Agent Used For Verification

The screenshots were produced with this basic agent setup:

- Input description: `A raw customer interview note or launch brief that should be turned into a clear team update.`
- Output description: `A concise internal update with summary, key risk, recommended next step, and confidence level.`
- Mission: `Turn messy source notes into a steady, decision-ready update for internal teams without overclaiming certainty.`

The first interactive prompt used for verification was generated from the built-in starter suggestions:

`Use this mission: "Turn messy source notes into a steady, decision-ready update for internal teams without overclaiming certainty.". What would a strong first answer look like?`
