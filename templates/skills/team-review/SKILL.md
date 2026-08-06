---
name: team-review
description: Use when an intentional Android diff needs independent correctness, regression, test, architecture, or API compatibility review.
---

# Team review

## Boundaries

Keep production code read-only during review. The `test-writer` may edit only existing test source sets, and its patch remains unintegrated until the main agent reviews it.

## Required context

Read `.android-ai/workflow.json`, relevant `AGENTS.md` files, the requirements or task, verification results, and the complete intentional diff. Resolve a base/head range when reviewing committed work.

## Procedure

1. Create one review brief containing the change purpose, requirements, non-goals, affected paths, diff or git range, checks already run, and known gaps.
2. Dispatch `critic-reviewer` with that brief. Require findings with severity, path and location, impact, evidence, remediation, and a clear readiness verdict.
3. Dispatch `test-writer` with the same brief. Ask it to identify missing behavioral coverage and add only the smallest valuable tests in allowed test sources. It must report changed test paths and commands run.
4. When selected and relevant, add `android-architect` for lifecycle, state ownership, module direction, or dependency-boundary changes, and `api-compat-checker` for public library, binary, source, serialization, or persistence contracts.
5. Reconcile duplicate or conflicting findings against repository evidence. Critical means security, data loss, crash, or broken core behavior; important means a likely regression, contract violation, or material test gap; minor means non-blocking improvement.
6. Return test patches to the main agent for inspection and targeted verification before integration.

## Verification

Confirm every critical and important finding is fixed, explicitly rejected with evidence, or reported as blocking. Re-review fixes at their changed scope.

## Approvals and stop conditions

Review requires no external mutation. Stop if the intended diff or requirements cannot be resolved, an agent edits production code, or an important finding lacks enough evidence to adjudicate.

## Handoff

Return strengths, ordered findings, test patch status, specialist conclusions, verification gaps, and `ready`, `ready with fixes`, or `not ready`.
