---
name: refactor-flow
description: Use when Android or Kotlin/Java code should be restructured, simplified, extracted, or moved without changing established behavior.
---

# Refactor flow

## Boundaries

Preserve behavior and contracts. If the requested outcome changes product behavior, treat it as a feature or bug fix instead of hiding it inside a refactor.

## Required context

Read the closest `AGENTS.md`, relevant architecture and build references, callers, consumers, and existing tests. Record the public API, serialization, persistence, navigation, lifecycle, threading, and observable UI invariants that must remain stable.

## Procedure

1. Establish a green targeted baseline before editing. Add characterization coverage only where an important invariant lacks a practical check.
2. When selected, use `repo-explorer` to trace an unclear change surface and `android-architect` for a meaningful boundary move. Otherwise perform both checks in the main flow.
3. Split the work into small reviewable transformations. Keep the baseline green after each step so a regression has a narrow cause.
4. Follow existing naming, module, DI, state, and test patterns. Prefer deletion and direct code over new abstractions with one use.
5. Do not mix feature behavior, dependency upgrades, broad formatting, generated output, or unrelated cleanup into the refactor.
6. Re-run the baseline, affected-module checks, and `node scripts/verify-ai-change.mjs`.
7. When selected, use the repository-local `team-review` skill. When selected, use `api-compat-checker` for public library contracts. Without either specialist, keep its checks in the main flow. Use `create-pr` only after an explicit publication request.

## Verification

Show that pre-refactor checks still pass and each recorded invariant remains true. Compilation alone is insufficient for behavior, binary, lifecycle, or persistence compatibility.

## Approvals and stop conditions

Ask before any breaking contract, schema, module-direction, or dependency change. Stop if the baseline is already failing or the refactor cannot be separated from new behavior.

## Handoff

Report the structural change, preserved invariants, before/after verification, compatibility assessment, and any deferred cleanup.
