---
name: new-feature-flow
description: Use when adding a new Android screen, flow, behavior, integration, or user-facing capability to an adopted repository.
---

# New feature flow

## Speed choice

Before substantive work in a top-level invocation, ask the developer to choose `Fast` or `Standard`. Explain that native Fast mode runs supported models about 1.5x faster at higher credit consumption; Standard uses normal speed and credits. Ask them to set the app speed control or run `/fast on` or `/fast off`, then wait for confirmation. If a parent workflow already supplied a confirmed choice, inherit it and do not ask again. Do not remap role models: keep Sol for planning/review and Terra for implementation/exploration.

## Boundaries

Implement only approved behavior and acceptance criteria. Do not begin with code, create a branch before approval, or bundle opportunistic refactors, dependency upgrades, and speculative extension points.

## Required context

Run `brainstorm-android-task` with the complete task packet. Read the closest `AGENTS.md`, repository model, Git strategy, and relevant architecture, module, navigation, data-flow, build, code, tests, and history evidence. Record affected users, explicit and missing criteria, constraints, non-goals, applicable Android corner cases, TDD choice, and compatibility impact.

## Procedure

1. Give the refined requirements and repository evidence to read-only `android-planner`. Require a decision-complete plan naming exact modules, symbols, files, behavior slices, tests/manual checks, risks, rollback, task ID, topic base, branch, and optional plan path.
2. Display the plan, offer the Draft file through `brainstorm-android-task`, and wait for explicit developer approval.
3. After approval, the main agent creates the compliant branch without absorbing unrelated changes. Use the `Status: Approved` plan file when one was saved; otherwise use the approved chat plan.
4. Give only the approved production steps to `android-implementer`. Give planned tests to `test-writer`. Run write-capable agents sequentially. If TDD is selected, preserve observed red-to-green evidence; otherwise add the smallest useful coverage.
5. Stop on material drift. Show a plan delta with reason, scope/risk impact, alternatives, and exact plan edits; obtain renewed approval before continuing. Return a saved plan to `Draft` until then, or update the chat plan when no file exists.
6. Route `android-architect` only for material lifecycle, state ownership, or module placement and `api-compat-checker` only for affected public, persistence, or serialization contracts. Use `team-review` for non-trivial diffs.
7. The main agent inspects the full diff and runs fresh targeted checks plus `node scripts/verify-ai-change.mjs` before any completion claim.

## Verification

Map every acceptance criterion to an automated test or explicit manual/device check. Report unavailable emulator, device, backend, variant, or credential checks. An implementer or reviewer report is not fresh main-agent evidence.

## Approvals and stop conditions

Feature work requires a task ID or an explicit one-task waiver. Ask before dependencies, public contracts, schemas, privacy changes, external writes, or materially different behavior. Stop on plan drift, ambiguous base/branch, unprotected unrelated changes, or unsupported placement.

## Handoff

Report the optional plan path/status, branch/base, implemented behavior, affected modules, criterion traceability, tests and fresh commands, review verdict, runtime gaps, rollback, and residual risks.
