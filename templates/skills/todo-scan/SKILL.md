---
name: todo-scan
description: Use when the developer asks to inventory, triage, or turn Android TODO and FIXME markers into project-management drafts.
---

# TODO scan

## Speed choice

Before substantive work in a top-level invocation, ask the developer to choose `Fast` or `Standard`. Explain that native Fast mode runs supported models about 1.5x faster at higher credit consumption; Standard uses normal speed and credits. Ask them to set the app speed control or run `/fast on` or `/fast off`, then wait for confirmation. If a parent workflow already supplied a confirmed choice, inherit it and do not ask again. Do not remap role models: keep Sol for planning/review and Terra for implementation/exploration.

## Boundaries

Report actionable source debt without editing code. External work-item creation is optional and requires both the matching selected provider skill and explicit approval.

## Required context

Read `AGENTS.md`, `.android-ai/config.json`, `.android-ai/workflow.json`, and `.agents/references/project-management.md`. Identify tracked production and test source roots plus excluded generated, vendored, build, fixture, and protected paths.

## Procedure

1. Search tracked text sources for `TODO`, `FIXME`, and repository-specific debt markers. Do not traverse ignored build output or read protected files.
2. Inspect enough surrounding code and history to distinguish actionable debt from explanatory examples, completed work, generated markers, or unsupported speculation.
3. Group duplicates by root cause or outcome. For each group record locations, current behavior, risk, evidence, proposed outcome, acceptance criteria, dependencies, and verification expectations.
4. Rank groups by user impact, correctness/security risk, frequency, and unblock value. Do not invent urgency from marker age alone.
5. Present the inventory and complete task drafts before any external action.
6. If requested and selected, hand approved drafts to the matching `create-jira` or `create-github-task` repository skill. Otherwise stop after producing drafts.

## Verification

Confirm every reported marker maps to a tracked source location and every grouped task has distinct acceptance criteria. Report excluded or unreadable areas as coverage gaps.

## Approvals and stop conditions

Obtain explicit approval for the complete batch immediately before creating external items. Stop on ambiguous provider configuration, suspected secrets, duplicate existing tasks, or a requested creation skill that is not selected.

## Handoff

Return scan scope, grouped findings, priorities with reasons, task drafts, created URLs when approved, duplicates, and coverage gaps.
