---
name: fix-bug
description: Diagnose and fix an Android defect at its root cause using repository evidence and targeted regression verification. Use for crashes, incorrect behavior, lifecycle or coroutine faults, UI regressions, flaky logic, and failing Android tests; do not use for feature additions.
---

# Fix Bug

1. Run `brainstorm-android-task`. Include reproduction, logs, stack traces, state transitions, ticket comments, related changes, and recent relevant history. Ask the read-only `android-planner` for a causal, decision-complete plan and wait for explicit approval without mutation.
2. Require a task ID unless the developer grants a one-task waiver. The plan records symptom versus root-cause hypothesis, applicable Android corner cases, affected symbols, TDD choice, regression strategy, risks, and acceptance-criterion traceability.
3. After approval, the main agent creates the compliant branch from the resolved topic base and copies the plan verbatim to `docs/ai/plans/YYYY-MM-DD-<task-id>-<slug>.md`, preserving unrelated worktree changes.
4. Give only the approved production steps to `android-implementer` and planned test work to `test-writer`. Preserve reproduction and regression evidence when practical. If TDD was selected, require observed red-to-green evidence; do not delete and restart a valid non-TDD fix.
5. Stop on material drift or evidence that contradicts the root cause. Display the plan delta and obtain renewed approval before updating the tracked plan and continuing.
6. Use architecture, API, or test specialists only when the diff warrants them. Keep production writes sequential.
7. The main agent inspects the complete diff and freshly runs the reproduction/regression check, affected checks, and `node scripts/verify-ai-change.mjs`; then request focused Sol review for non-trivial risk.
8. Report symptom, proven root cause, fix boundary, criterion traceability, regression evidence, unavailable runtime checks, and remaining uncertainty.
