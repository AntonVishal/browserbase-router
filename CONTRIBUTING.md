# Contributing

This repository uses Bun workspaces and Turbo. Install the pinned dependency
graph and run the complete local gate before proposing a change:

```bash
bun install --frozen-lockfile
bun run check
bun run test:coverage
```

Tests must not call live Browserbase, model, Slack, or Redis interfaces.

## Architecture rules

- Express routing changes as Capability Assessment and deterministic Route
  Decision policy before changing execution. Rule matches below confidence
  `0.6` escalate to the model; model fail-safes (confidence floor `0.5`; no
  model-only Chat) live in domain policy — see ADR-0005.
- Keep domain policy independent of Browserbase SDK response shapes.
- Put SDK translation in infrastructure Adapters and Slack presentation in the
  app workspace. Default Slack progress must not expose route diagnostics.
- Add a Seam only when behavior genuinely varies. Prefer a deep Module with a
  small Interface over pass-through files.
- Test Modules through the same Interface callers use.

High-precision rule changes need table-driven policy tests. Model-assessed
ambiguity must use a stub Adapter. Execution changes need coverage for Attempt
history, fallback, cancellation, progress, and partial-result semantics.

Update [`CONTEXT.md`](./CONTEXT.md) when introducing domain terminology and add
an ADR under [`docs/adr`](./docs/adr) for durable decisions that future work
should not re-litigate.
