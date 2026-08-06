---
name: fix-bug
description: Diagnose and fix an Android defect at its root cause using repository evidence and targeted regression verification. Use for crashes, incorrect behavior, lifecycle or coroutine faults, UI regressions, flaky logic, and failing Android tests; do not use for feature additions.
---

# Fix Bug

1. Reproduce the failure or establish concrete logs, tests, state transitions, or code-path evidence.
2. Read repository guidance and trace every caller of the shared function or state path before editing. Use `repo-explorer` for broad causal tracing.
3. State the root cause and distinguish it from the reported symptom. Prefer one fix at the shared causal boundary over guards in sibling callers.
4. Add a failing regression check when practical; do not force a test where the repository has no suitable boundary.
5. Apply the smallest architecture-consistent fix without unrelated cleanup or dependency changes.
6. Run the regression check and `node scripts/verify-ai-change.mjs`.
7. Use `critic-reviewer` for lifecycle, concurrency, security, or high-impact fixes when that repository agent is selected. Report root cause, fix, verification, and remaining uncertainty.
