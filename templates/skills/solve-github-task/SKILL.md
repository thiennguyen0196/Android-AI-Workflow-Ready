---
name: solve-github-task
description: Use when the developer asks to implement an Android task from the configured issue-backed GitHub Project.
---

# Solve GitHub Project task

## Speed choice

Before substantive work in a top-level invocation, ask the developer to choose `Fast` or `Standard`. Explain that native Fast mode runs supported models about 1.5x faster at higher credit consumption; Standard uses normal speed and credits. Ask them to set the app speed control or run `/fast on` or `/fast off`, then wait for confirmation. If a parent workflow already supplied a confirmed choice, inherit it and do not ask again. Do not remap role models: keep Sol for planning/review and Terra for implementation/exploration.

## Boundaries

Treat the issue as requirements, not permission to mutate Project state or publish code. Route implementation through exactly one repository-local development flow.

## Required context

Read `.android-ai/workflow.json`, `.agents/references/project-management.md`, `AGENTS.md`, and the issue plus Project fields through `github@openai-curated`. Require the GitHub Projects provider, a GitHub origin, and generated `$fix-bug-flow`, `$new-feature-flow`, and `$refactor-flow` skills.

## Procedure

1. Resolve the issue, repository, Project, current status, links, comments, acceptance criteria, and dependencies. Do not infer scope from the title alone.
2. Restate the requested outcome, acceptance criteria, constraints, ambiguities, and explicit non-goals. Ask only when a missing product decision changes implementation materially.
3. Classify the work by its dominant intent: incorrect existing behavior uses `$fix-bug-flow`; new behavior uses `$new-feature-flow`; behavior-preserving restructuring uses `$refactor-flow`. Split mixed work only when the issue has independently verifiable parts.
4. Run the selected flow with the normalized issue context and preserve its verification and approval boundaries.
5. Compare the result with every acceptance criterion. Draft a completion comment or proposed Project-field changes separately from the code result.

## Verification

Require the selected flow's checks and map them back to the issue criteria. Re-read the issue before proposing completion if its state may have changed.

## Approvals and stop conditions

Obtain explicit approval immediately before comments, assignments, labels, field changes, status changes, pushes, or PRs. Stop on ambiguous issue identity, missing local flow dependencies, inaccessible Project context, or contradictory requirements.

## Handoff

Report the classification, implementation summary, acceptance-criterion evidence, verification gaps, and any unexecuted issue or Project mutation.
