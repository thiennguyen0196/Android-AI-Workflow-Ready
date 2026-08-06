---
name: solve-jira
description: Use when the developer asks to implement an Android task from the configured JIRA project.
---

# Solve JIRA issue

## Boundaries

Treat the issue as requirements, not permission to mutate workflow state or publish code. Route implementation through exactly one repository-local development flow.

## Required context

Read `.android-ai/workflow.json`, `.agents/references/project-management.md`, `AGENTS.md`, and the issue through `atlassian-rovo@openai-curated-remote`. Require the JIRA provider and generated `$fix-bug-flow`, `$new-feature-flow`, and `$refactor-flow` skills.

## Procedure

1. Resolve the issue key, type, status, parent or epic, links, comments, acceptance criteria, dependencies, and relevant attachments. Do not infer scope from the summary alone.
2. Restate the requested outcome, acceptance criteria, constraints, ambiguities, and explicit non-goals. Ask only when a missing product decision changes implementation materially.
3. Classify the work by its dominant intent: incorrect existing behavior uses `$fix-bug-flow`; new behavior uses `$new-feature-flow`; behavior-preserving restructuring uses `$refactor-flow`. Split mixed work only when the issue has independently verifiable parts.
4. Run the selected flow with the normalized issue context and preserve its verification and approval boundaries.
5. Compare the result with every acceptance criterion. Draft a completion comment or proposed field and status changes separately from the code result.

## Verification

Require the selected flow's checks and map them back to the issue criteria. Re-read the issue before proposing completion if its state may have changed.

## Approvals and stop conditions

Obtain explicit approval immediately before comments, assignments, field changes, transitions, pushes, or PRs. Stop on ambiguous issue identity, missing local flow dependencies, inaccessible JIRA context, or contradictory requirements.

## Handoff

Report the classification, implementation summary, acceptance-criterion evidence, verification gaps, and any unexecuted JIRA mutation.
