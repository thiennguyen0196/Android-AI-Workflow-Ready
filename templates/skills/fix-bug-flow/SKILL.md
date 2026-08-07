---
name: fix-bug-flow
description: Use when an Android crash, test failure, incorrect behavior, lifecycle fault, coroutine issue, or UI regression needs diagnosis and repair.
---

# Fix bug flow

## Speed choice

Before substantive work in a top-level invocation, ask the developer to choose `Fast` or `Standard`. Explain that native Fast mode runs supported models about 1.5x faster at higher credit consumption; Standard uses normal speed and credits. Ask them to set the app speed control or run `/fast on` or `/fast off`, then wait for confirmation. If a parent workflow already supplied a confirmed choice, inherit it and do not ask again. Do not remap role models: keep Sol for planning/review and Terra for implementation/exploration.

## Boundaries

Fix the reported defect at its proven causal boundary. Do not turn the work into a new feature, behavior redesign, broad cleanup, or dependency upgrade. Keep the repository read-only until plan approval.

## Required context

Run `brainstorm-android-task` with the ticket, comments, attachments, related work, recent relevant history, reproduction, logs, stack traces, failing assertions, state transitions, affected variant/device, and runtime conditions. Read repository guidance and relevant code/tests. Separate symptom, evidence, root-cause hypothesis, acceptance criteria, missing criteria, Android corner cases, TDD choice, and regression strategy.

## Procedure

1. Give the complete evidence packet to read-only `android-planner`. Require exact causal path, affected symbols, smallest fix, reproduction/regression mapping, task ID, topic base, branch, optional plan path, risks, and fresh commands.
2. Display the plan, offer the Draft file through `brainstorm-android-task`, and wait for explicit approval.
3. The main agent then prepares the compliant branch without absorbing unrelated work. Use the `Status: Approved` plan file when one was saved; otherwise use the approved chat plan.
4. Give only approved production steps to `android-implementer` and approved coverage to `test-writer`, sequentially. Preserve reproduction and regression evidence where practical. If TDD was selected, retain observed red-to-green evidence; otherwise do not delete and restart a valid fix merely to simulate TDD.
5. Stop when new evidence contradicts the root cause or implementation needs material drift. Display the delta and obtain renewed approval; return a saved plan to `Draft` until then, or update the chat plan when no file exists.
6. Use architecture/API specialists only when the actual diff warrants them, then `team-review` for non-trivial risk.
7. The main agent inspects the full diff and freshly runs the regression, affected checks, and `node scripts/verify-ai-change.mjs`.

## Verification

Confirm the original failure is gone, the regression check passes, and every criterion maps to a test or explicit manual check. Compilation alone is not runtime evidence. Disclose unavailable emulator, device, backend, timing, or credential checks.

## Approvals and stop conditions

Feature/fix work requires a task ID or explicit one-task waiver. Stop for unproven root cause, plan drift, ambiguous Git policy, public/schema/dependency change, or three contradicted hypotheses. External writes always require separate approval.

## Handoff

Report symptom, root cause, evidence, optional plan path/status, branch, changed boundary, criterion traceability, reproduction/regression and fresh verification results, review verdict, and remaining uncertainty.
