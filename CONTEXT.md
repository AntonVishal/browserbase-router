# Browserbase Routing

This repository chooses the least expensive Browserbase capability sufficient for a web task. Route diagnostics are application-owned operator metadata and are not exposed to Slack users by default.

## Language

**Capability Assessment**:
A description of the external capabilities a task requires, independent of any Browserbase product endpoint.
_Avoid_: Route prediction, endpoint classification

**Route Decision**:
The deterministic policy result selecting Chat, Search, Fetch, or Agent from a Capability Assessment. Rule assessments below confidence `0.6` escalate to the model. Model assessments apply fail-safes (confidence floor `0.5`; no model-only Chat) before this selection.
_Avoid_: Model choice, endpoint guess

**Attempt**:
One observable execution of an executable Route, including timing and failure metadata.
_Avoid_: Retry

**Result Projection**:
A bounded, JSON-serializable view of a routed result supplied to a consumer such as Eve.
_Avoid_: Raw SDK response, transcript

## Relationships

- A **Capability Assessment** produces exactly one **Route Decision**.
- A **Route Decision** may produce one or two **Attempts** when Fetch has an operational fallback.
- A successful **Attempt** may produce a bounded **Result Projection**.

## Example dialogue

> **Dev:** “Does the model decide to launch an Agent?”
> **Domain expert:** “No. It may produce a **Capability Assessment**, but deterministic policy owns the **Route Decision**. Weak rule matches escalate to the model; low-confidence or Chat-only model assessments fail safe to Search.”

## Scope

- V1 evaluates only the current explicit task. Conversation context and persisted route artifacts are future application concerns.
