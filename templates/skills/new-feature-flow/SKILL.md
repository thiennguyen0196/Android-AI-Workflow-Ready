---
name: new-feature-flow
description: Use when adding a new Android screen, flow, behavior, integration, or user-facing capability to an adopted repository.
---

# New feature flow

## Boundaries

Implement only the requested behavior and explicit acceptance criteria. Do not bundle opportunistic refactors, dependency upgrades, or speculative extension points.

## Required context

Read the closest `AGENTS.md`, `.android-ai/repository-model.json`, and only the relevant architecture, module, navigation, data-flow, and build references. Establish affected users, acceptance criteria, non-goals, and compatibility constraints.

## Procedure

1. Locate the nearest working feature with similar UI, state, navigation, persistence, networking, and tests. When selected, use `repo-explorer` for broad discovery; otherwise inspect through the main flow.
2. Select the smallest placement consistent with observed module and dependency direction. When selected, use `android-architect` only when lifecycle, state ownership, or boundary tradeoffs are material; otherwise make the evidence-backed placement in the main flow.
3. Define incremental behavior slices and the narrowest test boundary. When practical, add a test that fails for the missing behavior before changing production code.
4. Implement through existing UI, state, domain, and data patterns. Preserve back navigation, process recreation, coroutine cancellation, accessibility, error/loading states, and public compatibility where applicable.
5. Add only tests and documentation justified by the changed behavior. Do not add a dependency without approval and repository compatibility evidence.
6. Run targeted checks after each useful slice, then `node scripts/verify-ai-change.mjs`.
7. If selected, use the repository-local `team-review` skill for non-trivial work. Use `create-pr` only after an explicit publication request.

## Verification

Map each acceptance criterion to a test or clearly reported manual/device check. Report unavailable emulator, device, backend, or credential checks as gaps.

## Approvals and stop conditions

Ask before adding dependencies, changing public contracts or schemas, crossing module boundaries, or choosing between materially different product behaviors. Stop when repository evidence cannot support a safe placement.

## Handoff

Report implemented behavior, affected modules, tests and commands, acceptance-criterion coverage, manual checks, and residual risks.
