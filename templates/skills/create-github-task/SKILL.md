---
name: create-github-task
description: Use when the developer asks to create an Android issue or backlog item in the configured issue-backed GitHub Project.
---

# Create GitHub Project task

## Boundaries

Create an issue-backed Project item only. Do not create draft-only Project items or mutate an existing issue unless the request explicitly includes it.

## Required context

Read `.android-ai/workflow.json` and `.agents/references/project-management.md`. Require the GitHub Projects provider, a GitHub origin, and an unambiguous repository and Project. Gather repository evidence for the proposed work.

## Procedure

1. Resolve the repository owner, target Project, and any requested labels, assignee, milestone, status, or custom fields. Never guess between multiple matches.
2. Draft a concise title plus body containing context, problem or outcome, acceptance criteria, technical notes, dependencies, verification expectations, and relevant links.
3. Prefer `github@openai-curated` for repository, issue, and Project operations. Use authenticated `gh` only for connector gaps such as unsupported Project field mutations.
4. Present one mutation plan containing the full issue body and every Project field value.
5. After approval, create or reuse the approved issue, add it to the resolved Project, and set only approved fields.

## Verification

Read the created issue and Project item back. Confirm the issue URL, Project membership, and actual field values rather than assuming each mutation succeeded.

## Approvals and stop conditions

Obtain explicit approval immediately before the first external write. Stop on ambiguous IDs, missing permissions, an unavailable connector with unauthenticated `gh`, or a partial failure; do not retry by creating duplicates.

## Handoff

Return the issue and Project URLs, applied fields, and any mutation that did not complete.
