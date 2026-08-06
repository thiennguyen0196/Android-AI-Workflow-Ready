---
name: fix-bug-flow
description: Use when an Android crash, test failure, incorrect behavior, lifecycle fault, coroutine issue, or UI regression needs diagnosis and repair.
---

# Fix bug flow

## Boundaries

Fix the reported defect at its causal boundary. Do not use this flow for a new capability, a behavior-changing redesign, or unrelated cleanup.

## Required context

Read the closest `AGENTS.md`, relevant architecture and build references, the report or failing test, and recent related changes. Establish the affected module, variant, runtime conditions, and best available reproduction.

## Procedure

1. Reproduce the failure or collect concrete logs, stack traces, failing assertions, state transitions, or code-path evidence. If it is intermittent, identify the timing or state conditions before editing.
2. Trace the bad value or state backward through every relevant caller, lifecycle boundary, coroutine context, UI state producer, persistence layer, or dependency edge. When selected, use `repo-explorer` for broad discovery; otherwise keep the tracing in the main flow.
3. State one root-cause hypothesis and the evidence that distinguishes it from the symptom. Test the smallest hypothesis before combining changes.
4. Add the narrowest regression test that fails for the expected reason when a suitable repository test boundary exists. If none exists, record why and define a reproducible manual or diagnostic check.
5. Apply the smallest repository-native production fix. Avoid dependency changes, broad formatting, speculative guards, and nearby refactors.
6. Run the regression check, affected-module checks, and `node scripts/verify-ai-change.mjs`.
7. If selected, use the repository-local `team-review` skill for a focused risk pass. Use `create-pr` only after an explicit publication request.

## Verification

Confirm the original failure is gone, the regression check passes, and no affected check regressed. Never equate compilation with runtime correctness.

## Approvals and stop conditions

Ask before changing public contracts, dependencies, schemas, or module direction. Stop and reassess with the developer after three failed hypotheses or when reproduction evidence contradicts the requested fix.

## Handoff

Report the symptom, root cause, evidence, changed boundary, regression coverage, commands and results, and remaining uncertainty.
