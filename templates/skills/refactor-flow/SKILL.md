---
name: refactor-flow
description: Use when Android or Kotlin/Java code should be restructured, simplified, extracted, or moved without changing established behavior.
---

# Refactor flow

## Boundaries

Preserve behavior and contracts. If the outcome changes product behavior, route it to feature or bug flow. Do not create a branch or edit files until the developer approves the plan.

## Required context

Run `brainstorm-android-task`. Read relevant guidance, callers, consumers, tests, code, and history. Record public API, serialization, persistence, navigation, lifecycle, threading, state, accessibility, and observable UI invariants. Establish a green targeted baseline before planning; if the baseline fails, stop and distinguish pre-existing failure from proposed work.

## Procedure

1. Give invariants, baseline evidence, exact change surface, constraints, non-goals, Android risks, and TDD choice to read-only `android-planner`. Require small ordered transformations, task ID when available, topic base, branch, tracked path, compatibility review triggers, rollback, and invariant-to-check traceability.
2. Display the plan verbatim without repository mutation and wait for explicit approval.
3. After approval, the main agent creates the compliant branch without absorbing unrelated work and copies the plan verbatim to `docs/ai/plans/YYYY-MM-DD-<task-id>-<slug>.md`.
4. Give only approved production transformations to `android-implementer` and planned test gaps to `test-writer`; run writes sequentially. If TDD is selected, preserve observed red-to-green evidence; otherwise add only useful characterization coverage. Keep the baseline green after each meaningful step.
5. Stop on material plan drift. Display its reason, impact, alternatives, and plan delta; obtain renewed approval and update the tracked plan before continuing.
6. Route boundary/lifecycle changes to `android-architect` and public, binary, persistence, schema, or serialization surfaces to `api-compat-checker` only when warranted. Run `team-review` for non-trivial diffs.
7. The main agent inspects the complete diff and freshly reruns the baseline, affected checks, and `node scripts/verify-ai-change.mjs`.

## Verification

Show that every recorded invariant maps to an automated test or explicit manual check and remains true. Compilation alone is insufficient. Report unavailable device, emulator, variant, consumer, or compatibility tooling.

## Approvals and stop conditions

Stop for a failing baseline, inseparable behavior change, ambiguous branch policy, material plan drift, or unapproved dependency/public/schema/module-direction change. External writes require separate approval.

## Handoff

Report the tracked plan and branch, structural change, preserved invariants, baseline and fresh results, traceability, specialist verdicts, and deferred cleanup.
