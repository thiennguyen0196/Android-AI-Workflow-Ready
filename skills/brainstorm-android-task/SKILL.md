---
name: brainstorm-android-task
description: Refine an Android feature, bug, or refactor request into complete requirements and an approval-ready repository plan. Use before implementation when a ticket, issue, report, or requested change needs acceptance-criteria analysis, Android corner-case discovery, approach selection, or developer approval.
---

# Brainstorm Android Task

Keep the repository read-only through brainstorming and planning.

1. Collect the full task packet: ticket body, comments, attachments, linked work, designs, logs, acceptance criteria, and developer constraints. Mark anything unavailable instead of assuming it.
2. Read repository guidance, the repository model, relevant code paths, tests, and recent relevant history. Use `repo-explorer` only for broad read-heavy discovery.
3. State goal, current behavior, affected users, constraints, and non-goals. Separate explicit acceptance criteria from missing or ambiguous criteria.
4. Check only applicable Android risks: lifecycle/process recreation, navigation/deep links, coroutine cancellation/threading, offline/retry/idempotency, state restoration, permissions, accessibility, localization, privacy/security, persistence/schema compatibility, performance, variants, and public API impact.
5. Compare viable approaches. Recommend the smallest repository-native option with affected modules/symbols, risks, compatibility impact, and acceptance-criterion verification mapping.
6. Record whether TDD is selected. TDD is optional; when selected, the plan must require observed red-to-green evidence. Otherwise require the smallest useful coverage.
7. Ask `android-planner` to return a decision-complete execution plan, including proposed task ID, branch/base, tracked plan path, ordered edits, checks, risks, and test/manual traceability.
8. Display the plan without creating a branch or file. Wait for explicit developer approval. Missing decisions that materially change behavior, scope, architecture, or compatibility block approval.

After approval, the main agent—not the planner—creates the compliant branch and copies the plan verbatim to `docs/ai/plans/YYYY-MM-DD-<task-id>-<slug>.md`. Material drift requires a displayed plan delta, renewed approval, and an updated tracked plan.
