---
name: team-review
description: Run a focused Android review using the configured critic-reviewer and test-writer agents, with optional architecture and API compatibility specialists.
---

# Team review

Read `.android-ai/workflow.json`. Dispatch `critic-reviewer` and `test-writer` on the same intentional diff. Add `android-architect` for boundary, lifecycle, state, or dependency-direction changes and `api-compat-checker` for library or public-contract changes when selected. Keep production code read-only during review; `test-writer` may edit only test sources. Reconcile findings by severity and evidence, and return test patches to the main agent for review before integration.
