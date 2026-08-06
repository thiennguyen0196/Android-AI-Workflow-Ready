---
name: fix-bug-flow
description: Use when an Android crash, test failure, incorrect behavior, lifecycle fault, coroutine issue, or UI regression needs diagnosis and repair.
---

# Fix bug flow

## Boundaries

Fix the reported defect at its proven causal boundary. Do not turn the work into a new feature, behavior redesign, broad cleanup, or dependency upgrade. Keep the repository read-only until plan approval.

## Required context

Run `brainstorm-android-task` with the ticket, comments, attachments, related work, recent relevant history, reproduction, logs, stack traces, failing assertions, state transitions, affected variant/device, and runtime conditions. Read repository guidance and relevant code/tests. Separate symptom, evidence, root-cause hypothesis, acceptance criteria, missing criteria, Android corner cases, TDD choice, and regression strategy.

## Procedure

1. Give the complete evidence packet to read-only `android-planner`. Require exact causal path, affected symbols, smallest fix, reproduction/regression mapping, task ID, topic base, branch, tracked plan path, risks, and fresh commands.
2. Display the plan verbatim without mutation and wait for explicit approval.
3. The main agent then prepares the compliant branch without absorbing unrelated work and copies the plan verbatim to `docs/ai/plans/YYYY-MM-DD-<task-id>-<slug>.md`.
4. Give only approved production steps to `android-implementer` and approved coverage to `test-writer`, sequentially. Preserve reproduction and regression evidence where practical. If TDD was selected, retain observed red-to-green evidence; otherwise do not delete and restart a valid fix merely to simulate TDD.
5. Stop when new evidence contradicts the root cause or implementation needs material drift. Display the delta, obtain renewed approval, and update the tracked plan first.
6. Use architecture/API specialists only when the actual diff warrants them, then `team-review` for non-trivial risk.
7. The main agent inspects the full diff and freshly runs the regression, affected checks, and `node scripts/verify-ai-change.mjs`.

## Verification

Confirm the original failure is gone, the regression check passes, and every criterion maps to a test or explicit manual check. Compilation alone is not runtime evidence. Disclose unavailable emulator, device, backend, timing, or credential checks.

## Approvals and stop conditions

Feature/fix work requires a task ID or explicit one-task waiver. Stop for unproven root cause, plan drift, ambiguous Git policy, public/schema/dependency change, or three contradicted hypotheses. External writes always require separate approval.

## Handoff

Report symptom, root cause, evidence, tracked plan and branch, changed boundary, criterion traceability, reproduction/regression and fresh verification results, review verdict, and remaining uncertainty.
