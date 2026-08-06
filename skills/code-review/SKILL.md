---
name: code-review
description: Review Android repository changes without editing them. Use for code review, diff review, pull-request review, regression analysis, or checks for Android lifecycle, coroutine, Compose/View, security, accessibility, performance, architecture, and test risks.
---

# Code Review

Remain read-only unless the user separately asks to fix findings.

1. Resolve the intended diff or branch and read only relevant repository guidance.
2. Use `repo-explorer` for affected paths and `critic-reviewer` for an independent risk pass when those repository agents are selected and the change is broad. Keep production code read-only.
3. Check correctness and regressions first. Then check applicable lifecycle, coroutine cancellation/threading, Compose state/effects, View lifecycle, performance, security/privacy, accessibility, compatibility, and test gaps.
4. Do not report repository architecture or style preferences without evidence. Ignore formatting already enforced mechanically unless it hides a bug.
5. Return findings ordered by severity with path/location, impact, evidence, and concrete remediation. Put questions and residual risks after findings.
6. If there are no actionable findings, say so and name any verification gap.
