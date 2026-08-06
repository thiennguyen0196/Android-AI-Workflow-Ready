---
name: brainstorm-android-task
description: Use when any Android feature, bug fix, or refactor must be understood, risk-checked, planned, and approved before repository mutation.
---

# Brainstorm Android task

## Boundaries

Keep the repository read-only. Brainstorming and planning may inspect code and history but must not create a branch, plan file, production edit, test edit, commit, or external mutation. This gate applies before `new-feature-flow`, `fix-bug-flow`, and `refactor-flow`.

## Required context

Collect the complete ticket or issue body, comments, attachments, related work, designs, logs, explicit acceptance criteria, and developer constraints. Read the closest `AGENTS.md`, repository model, Git strategy, relevant architecture/build references, code paths, tests, and recent relevant history. Mark unavailable context instead of inventing it.

## Procedure

1. State the goal, current behavior, affected users, constraints, and non-goals. Separate explicit acceptance criteria from missing, ambiguous, or contradictory criteria.
2. Inspect applicable Android corner cases: lifecycle and process recreation, navigation and deep links, coroutine cancellation and threading, offline/retry/idempotency, state restoration, permissions, accessibility, localization, privacy/security, persistence/schema compatibility, performance, build variants, and public API impact. Explain why omitted categories do not apply.
3. Compare viable approaches, recommend the smallest repository-native approach, and identify exact affected modules and symbols, risks, compatibility impact, and rollback.
4. Record whether TDD is selected. If selected, require observed red-to-green evidence; otherwise require the smallest useful coverage. Map every acceptance criterion to an automated test or explicit manual/device check.
5. Give the complete task packet and findings to `android-planner`. Require a decision-complete plan with task ID, slug, resolved topic base, proposed branch, tracked plan path, ordered file/symbol steps, verification commands, and acceptance-criterion traceability.
6. Display the plan verbatim without mutation and wait for explicit developer approval.

## Verification

Before presenting the plan, confirm that every explicit criterion appears in the traceability map, every material ambiguity is surfaced, the Git proposal follows `.agents/references/git-strategy.md`, and fresh verification is specified. Planning success is not implementation success.

## Approvals and stop conditions

Stop for a developer decision when missing information changes product behavior, architecture, compatibility, privacy, scope, or task identity. Feature or fix work without a task ID stops unless the developer gives an explicit one-task waiver. After approval, the main agent creates the branch and copies the approved plan verbatim to `docs/ai/plans/YYYY-MM-DD-<task-id>-<slug>.md`. Material drift requires a displayed delta, renewed approval, and an updated tracked plan.

## Handoff

Return the refined requirements, corner-case assessment, alternatives, recommendation, approved or pending plan status, TDD choice, proposed branch/base, tracked plan path, and acceptance-criterion verification map.
