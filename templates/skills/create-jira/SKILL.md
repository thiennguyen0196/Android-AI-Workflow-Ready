---
name: create-jira
description: Use when the developer asks to create an Android work item in the configured JIRA project.
---

# Create JIRA work item

## Speed choice

Before substantive work in a top-level invocation, ask the developer to choose `Fast` or `Standard`. Explain that native Fast mode runs supported models about 1.5x faster at higher credit consumption; Standard uses normal speed and credits. Ask them to set the app speed control or run `/fast on` or `/fast off`, then wait for confirmation. If a parent workflow already supplied a confirmed choice, inherit it and do not ask again. Do not remap role models: keep Sol for planning/review and Terra for implementation/exploration.

## Boundaries

Create only the requested JIRA issue. Do not change unrelated issues, sprints, boards, or workflow state.

## Required context

Read `.android-ai/workflow.json` and `.agents/references/project-management.md`. Require the JIRA provider, configured board, project key, and an unambiguous issue type. Gather repository evidence for the proposed work.

## Procedure

1. Resolve the project, issue type, parent or epic, and any requested labels, assignee, component, sprint, priority, or links. Do not invent required field values.
2. Draft the summary and description with context, problem or outcome, acceptance criteria, technical notes, dependencies, verification expectations, and repository links.
3. Prefer `atlassian-rovo@openai-curated-remote` for discovery and creation. Use a raw API fallback only for a connector gap and only when the configured token environment variable is present.
4. Present one mutation plan containing every issue field and link.
5. After approval, create the issue and apply only approved follow-up fields or links.

## Verification

Read the issue back and confirm its key, URL, type, project, and actual field values.

## Approvals and stop conditions

Obtain explicit approval immediately before the first external write. Stop on ambiguous projects or issue types, missing required fields, missing authentication, or a partial failure. Never print, persist, or expose credentials and never create a duplicate as an automatic retry.

## Handoff

Return the issue key and URL, applied fields, and any mutation that did not complete.
