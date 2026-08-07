---
name: team-review
description: Use when an intentional Android diff needs independent correctness, regression, test, architecture, or API compatibility review.
---

# Team review

## Speed choice

Before substantive work in a top-level invocation, ask the developer to choose `Fast` or `Standard`. Explain that native Fast mode runs supported models about 1.5x faster at higher credit consumption; Standard uses normal speed and credits. Ask them to set the app speed control or run `/fast on` or `/fast off`, then wait for confirmation. If a parent workflow already supplied a confirmed choice, inherit it and do not ask again. Do not remap role models: keep Sol for planning/review and Terra for implementation/exploration.

## Boundaries

Keep production code read-only during review. The `test-writer` may edit only existing test source sets, and its patch remains unintegrated until the main agent reviews it.

## Required context

Read `.android-ai/workflow.json`, relevant `AGENTS.md` files, the requirements or task, verification results, and the complete intentional diff. Resolve a base/head range when reviewing committed work.

## Procedure

1. Create one review brief containing the change purpose, requirements, non-goals, affected paths, diff or git range, checks already run, and known gaps.
2. Dispatch `critic-reviewer` with that brief. Require findings with severity, path and location, impact, evidence, remediation, acceptance-criterion traceability, and a clear readiness verdict.
3. Inspect the diff and coverage first. Dispatch `test-writer` only for a confirmed valuable coverage gap or requested planned test; it may add only the smallest test in allowed sources and must report changed paths plus red/green evidence when TDD was selected.
4. Dispatch `android-architect` only when the diff materially affects lifecycle, state ownership, navigation, module direction, or dependency boundaries. Dispatch `api-compat-checker` only for changed public library, binary, source, persistence, schema, or serialization contracts. Independent read-only reviews may run in parallel; all writes remain sequential.
5. Reconcile duplicate or conflicting findings against repository evidence. Critical means security, data loss, crash, or broken core behavior; important means a likely regression, contract violation, or material test gap; minor means non-blocking improvement.
6. Return any test patch to the main agent for diff inspection and fresh targeted verification before integration. A subagent success report is not completion evidence.

## Verification

Confirm every critical and important finding is fixed, explicitly rejected with evidence, or reported as blocking. Re-review fixes at their changed scope. The main agent must freshly run targeted checks plus `node scripts/verify-ai-change.mjs` after integration.

## Approvals and stop conditions

Review requires no external mutation. Stop if the intended diff or requirements cannot be resolved, an agent edits production code, or an important finding lacks enough evidence to adjudicate.

## Handoff

Return strengths, ordered findings, test patch status, specialist conclusions, verification gaps, and `ready`, `ready with fixes`, or `not ready`.
