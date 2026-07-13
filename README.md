# Browserbase Router

Browserbase Router chooses the least expensive Browserbase capability sufficient
for a web task. Search discovers URLs, Fetch reads a known page, and an Agent Run
is reserved for browser interaction. Tasks that need no web capability return a
Chat handoff to the caller.

```text
task
  → capability assessment
      ├─ deterministic rules
      └─ model adapter when rules are inconclusive
  → deterministic route decision
      ├─ Chat
      ├─ Browserbase Search
      ├─ Browserbase Fetch
      └─ Browserbase Agent Run
```

The model assesses required capabilities when rules are inconclusive or below
confidence `0.6`; it never selects a Browserbase product endpoint. Low-confidence
and Chat-only model assessments fail safe to Search. This keeps Route Decisions
explainable and prevents prompt text from directly choosing a more expensive
operation.

## Repository

This git root is the private `@browserbase-router/monorepo` workspace. The
publishable npm package is named `browserbase-router`.

- [`packages/browserbase-router`](./packages/browserbase-router) contains the
  reusable npm package.
- [`apps/bb-bot`](./apps/bb-bot) is an Eve + Slack demonstration with streamed
  answers, bounded Result Projection, progress updates, sources, and Agent
  replay links.
- [`docs/adr`](./docs/adr) records durable design decisions.
- [`CONTEXT.md`](./CONTEXT.md) defines the repository's domain language.

## Quick start

Requirements: Bun 1.3.11 and Node.js 24.

```bash
bun install --frozen-lockfile
bun run check
```

To run the Slack demonstration locally:

```bash
cp apps/bb-bot/.env.example apps/bb-bot/.env
bun run --cwd apps/bb-bot dev
```

Import [`apps/bb-bot/slack-app-manifest.yaml`](./apps/bb-bot/slack-app-manifest.yaml)
into Slack and point its request URL at `/eve/v1/slack` on your deployment.

## Routing behavior

| Route | Chosen when | Browserbase work |
| --- | --- | --- |
| Chat | No external capability is required | None |
| Search | The task needs discovery or fresh information | Ranked links |
| Fetch | The task asks to read a known public URL | One page read |
| Agent | The task needs interaction, authentication, state change, or complex multi-source research | Agent Run |

Fetch may fall back once to Agent only after connection or server-side failure.
Client errors, authentication errors, rate limits, cancellation, empty content,
Search failures, and Agent failures do not silently trigger more expensive work.

## Architecture

Capability Assessment is an internal Seam with rules and model Adapters. A pure
domain policy turns the assessment into a Route Decision, after which the
application module executes observable Attempts. Browserbase request/response
translation stays in infrastructure modules.

The Slack app owns transport normalization, optional operator diagnostics, and
Result Projection. Untrusted Browserbase output is bounded and stripped of
sensitive-looking fields before Eve receives it for presentation.

## Trust model

This project is provided under the MIT License without warranty. The router is
not an authorization, approval, credential-management, or transaction-policy
layer. Applications embedding it must decide who may submit tasks and which
browser actions are permitted.

The Slack app is a trusted-workspace demonstration. Only an explicit `@bb`
mention invokes work; ordinary messages and thread replies are not subscribed.
Do not treat the demonstration as production authorization for authenticated or
state-changing Agent Runs.

## Verification

```bash
bun run lint
bun run check-types
bun run test
bun run test:coverage
bun run build
```

Tests use local fakes and never call live Browserbase, model, Slack, or Redis
interfaces. See [`CONTRIBUTING.md`](./CONTRIBUTING.md) for change guidance and
[`ROADMAP.md`](./ROADMAP.md) for planned work.
