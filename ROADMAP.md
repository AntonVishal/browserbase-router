# Roadmap

## V1 foundation

- Capability-first routing to Chat, Search, Fetch, and Agent Runs
- Deterministic rules with a model Capability Assessment Adapter for ambiguous tasks
- Pure deterministic Route Decision after assessment
- Model assessment fail-safes: rule confidence floor escalates to AI; model confidence floor and no model-only Chat
- Fetch to Agent fallback only for connection and server-side failures
- Attempt history, progress events, cancellation, timeouts, and partial limitations
- Caller-supplied managed Agent matching after the Agent route wins
- Bounded Result Projection before untrusted output reaches Eve
- Explicit-mention-only Slack demonstration with minimal event subscriptions
- Local lint, type, test, coverage, build, and package verification

## Next

| Item | Intent |
| --- | --- |
| Multi-turn Slack routing | Resolve explicit references to persisted Route Artifacts without reading arbitrary channel history. See [`docs/multi-turn-routing.md`](./docs/multi-turn-routing.md). |
| Usage accounting | Add per-route usage and latency measurements without exposing a misleading numeric cost estimator. |

## Later

| Item | Intent |
| --- | --- |
| Specialized Agent composition | Compose managed Agents beyond word-overlap selection. |
| Registered workflows | Add named, replayable workflows beside Agent Runs. |
| Direct session routing | Consider Session or Stagehand workflows when the product interface justifies them. |
| Agent progress webhooks | Complement polling when Browserbase exposes a suitable webhook Interface. |

## V1 constraints

- Route selection covers Search, Fetch, and managed Agent Runs, not direct
  Session or Stagehand workflows.
- Search returns ranked links and does not claim to have read destination pages.
- Results are presented by the consumer, not the router package.
- Rule confidence below `0.6` escalates to the model assessor. Model confidence
  below `0.5` fails safe to Search; model-only Chat is rewritten to Search.
  Rules may still select Chat when confidence clears the rule floor. See
  [`docs/adr/0005-model-assessment-fail-safes.md`](./docs/adr/0005-model-assessment-fail-safes.md).
- Remote Agent Runs cannot be cancelled through the current SDK Interface.
- Authorization, approval gates, credential policy, and transaction policy stay
  in embedding applications.
