# Browserbase Router Slack Demo

Mention `@bb` with one explicit task. The app runs the router once, projects the
result into bounded untrusted data, and then asks Eve to stream a source-aware
answer into Slack.

```text
explicit @bb mention
  → Capability Assessment
  → Route Decision
  → Browserbase execution when required
  → bounded Result Projection
  → Eve presentation
  → streamed Slack response
```

The app does not subscribe to ordinary messages, thread replies, or surrounding
history. It does not persist route artifacts. Redis is used for Chat SDK locks,
webhook deduplication, and durable channel state.

## Local setup

From the repository root:

```bash
cp apps/bb-bot/.env.example apps/bb-bot/.env
bun install --frozen-lockfile
bun run --cwd apps/bb-bot dev
```

Import [`slack-app-manifest.yaml`](./slack-app-manifest.yaml) into a Slack app
and point Event Subscriptions at:

```text
https://your-domain/eve/v1/slack
```

| Variable | Purpose |
| --- | --- |
| `SLACK_BOT_TOKEN` | Slack bot authentication |
| `SLACK_SIGNING_SECRET` | Slack webhook verification |
| `REDIS_URL` | Chat SDK locks, deduplication, and channel state |
| `BROWSERBASE_API_KEY` | Official Browserbase SDK client |
| `AI_GATEWAY_API_KEY` | Optional outside environments with Vercel OIDC |
| `ROUTER_MODEL` | Optional AI Gateway model; defaults to `deepseek/deepseek-v4-flash` |

## Demo script

| Mention | Expected route | Demonstrates |
| --- | --- | --- |
| `@bb Explain what a headless browser is` | Chat | No Browserbase operation |
| `@bb Find the latest Browserbase Agents posts` | Search | Discovery without browsing pages |
| `@bb Summarize https://www.browserbase.com/blog/introducing-browserbase-agents` | Fetch | Direct reading of a known page |
| `@bb Log in and download the invoice` | Agent | Browser interaction |

One temporary status message is edited during routing with user-facing progress
(“Searching the web…”, “Reading the page…”) and removed after Eve takes over
delivery. Route names, assessment source, and model confidence stay off unless
operator diagnostics are enabled. Failed routing retains a compact failure
status. Diagnostics are app-owned and disabled in the channel configuration by
default.

## Trust and deployment

An explicit mention is sufficient authority only for this trusted-workspace
demonstration. Production consumers must add identity, approvals, credential
policy, and transaction policy appropriate to their Agent tasks.

Deploy this workspace to Vercel, set the environment variables, update the Slack
request URL, and reinstall the Slack app after permission changes. Before a demo
or deployment, run `bun run check` and `bun run test:coverage` from the root.
