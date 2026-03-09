# App State

Verified against the running app on March 9, 2026 at `http://localhost:4321`.

This file documents the current product state from a user perspective. It focuses on the structured-schema experience that is live in the app today.

## Summary

The current product supports one primary journey:

1. Define a structured input schema
2. Define a structured output schema
3. Enter a mission
4. Create an agent session
5. Land in chat with a pending generated name
6. Submit structured input values in chat
7. Review the generated agent name, structured output, optional reasoning, and local history

## Step 1: Input schema editor

The landing screen is the structured agent builder. The layout is still split on desktop:

- left sidebar with brand, progress tracker, tip card, and History button
- right panel with the active wizard step

The first step is no longer a freeform textarea. It is a schema editor with:

- field name
- type selector
- description
- delete action
- add-another-field action

![Input schema step](docs/state-images/01-home-step-1.png)

## Step 2: Input schema filled

In the verified run, the input schema used two fields:

- `user_query` as `string`
- `urgency_score` as `number`

This shows the intended workflow clearly: define input structure first, then continue.

![Input schema filled](docs/state-images/02-home-step-1-filled.png)

## Step 3: Output schema step

After continuing, the wizard marks the input step complete and moves to the output schema. The same editor pattern is reused, which keeps the creation flow consistent.

![Output schema step](docs/state-images/03-home-step-2.png)

## Step 4: Output schema filled

The verified output schema used:

- `summary` as `string`
- `confidence` as `number`

This makes the expected response explicit before the agent is created.

![Output schema filled](docs/state-images/04-home-step-2-filled.png)

## Step 5: Mission step

The final step keeps the existing mission textarea. It is now framed as the place to define the agent's decision rules and quality bar after the schemas are already locked in.

![Mission step](docs/state-images/05-home-step-3.png)

## Step 6: Mission filled and ready to create

Once the mission is entered, the primary action switches to `Create Agent`.

![Mission filled](docs/state-images/06-home-step-3-filled.png)

## Step 7: Chat onboarding state

Submitting the wizard redirects to `/chat?session=<id>`. The initial chat state is now schema-aware. Instead of an empty message list with a freeform composer, the page shows:

- an `Agent ready` summary card
- a pending title placeholder with animated suspense dots while the agent name has not been generated yet
- the full mission as secondary context beneath the placeholder
- the input schema
- the output schema
- a structured footer form generated from the input fields

![Chat onboarding state](docs/state-images/07-chat-name-pending.png)

## Step 8: Structured chat form filled

The footer form is driven entirely by the schema. In the verified run, it rendered:

- a text input for `user_query`
- a number input for `urgency_score`

The send action stays disabled until all required fields are filled.

![Structured chat form filled](docs/state-images/08-chat-message-composed.png)

## Step 9: In-flight response state

After submitting, the app shows both the structured user payload and a visible pending agent row. The loading state is explicit:

- user input is rendered as a field/value card
- the agent bubble shows `Thinking...`
- the footer inputs are disabled
- the send button changes to a sending state

![In-flight response state](docs/state-images/09-chat-response.png)

## Step 10: Generated agent name and structured response

After the first successful chat request, the UI promotes the generated agent name into a compact `Active agent` banner above the conversation. In the verified run, the mission produced:

- `Product Notes Structured Update`

The response itself is still rendered as a structured result card. In the verified run, the output included:

- `summary`
- `confidence`

Reasoning remains collapsed by default and expands inline beneath the structured response.

![Generated agent name and structured response](docs/state-images/10-chat-agent-name.png)

## Step 11: History drawer

The history drawer is available from chat and shows locally saved sessions grouped by time period. For newly created sessions, the generated agent name is now the primary label. Each entry includes:

- generated agent name
- relative timestamp
- a short activity preview
- message count
- output schema summary

In the verified run, the new agent appeared under `Today`.

![History drawer](docs/state-images/11-chat-history-named-agent.png)

## Current UX Notes

Observed directly in the running app:

- The primary creation flow is now schema-driven instead of description-driven
- Input and output steps reuse the same schema editor component
- Agent names are generated from the mission on the first successful chat response
- Before that first response, chat shows `Generating agent name` with animated suspense dots instead of reusing the mission as the primary title
- After the first response, chat keeps a compact agent banner so the generated name stays visible
- Chat input is form-based and typed from the input schema
- Responses render as generic structured cards rather than bespoke templates
- `Export` appears after the first message
- `Show reasoning` appears only when reasoning is present
- The history drawer and recent-agent resume card now use the generated agent name for new sessions

## Test Agent Used For Verification

The screenshots were produced with this agent setup:

- Input fields:
  - `user_query` (`string`) — `The main question or note from the user.`
  - `urgency_score` (`number`) — `How urgent the request is on a scale from 1 to 10.`
- Output fields:
  - `summary` (`string`) — `A concise internal update for the team.`
  - `confidence` (`number`) — `A confidence score from 0 to 1.`
- Mission:
  - `Turn product notes into a concise structured update for internal teams without overclaiming certainty.`

The first structured chat submission used:

- `user_query`: `We are launching a shared notes app for remote teams. Summarize the message for product and support.`
- `urgency_score`: `7`

The verified generated agent name was:

- `Product Notes Structured Update`
