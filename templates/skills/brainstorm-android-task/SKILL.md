---
name: brainstorm-android-task
description: Use when an Android feature, bug, or refactor has unclear requirements, acceptance criteria, flows, corner cases, or implementation decisions and must be clarified, visualized, planned, optionally persisted, and approved before code changes.
---

# Brainstorm Android task

## Speed choice

Before substantive work in a top-level invocation, ask the developer to choose `Fast` or `Standard`. Explain that native Fast mode runs supported models about 1.5x faster at higher credit consumption; Standard uses normal speed and credits. Ask them to set the app speed control or run `/fast on` or `/fast off`, then wait for confirmation. If a parent workflow already supplied a confirmed choice, inherit it and do not ask again. Do not remap role models: keep Sol for planning/review and Terra for implementation/exploration.

## Boundaries

Keep production code, tests, branches, commits, and unrelated external state read-only. The only permitted brainstorming writes are an explicitly requested plan file and an explicitly approved comment on the resolved source ticket. This gate applies before `new-feature-flow`, `fix-bug-flow`, and `refactor-flow`.

## Required context

Collect the complete ticket body, comments, attachments, related work, designs, logs, explicit acceptance criteria, and developer constraints. Read the closest `AGENTS.md`, repository model, Git strategy, relevant architecture/build references, code paths, callers, tests, and recent history. Mark unavailable context instead of inventing it.

## Procedure

1. Restate the goal, current and desired behavior, affected actors, entry and exit points, constraints, dependencies, and non-goals. Separate explicit acceptance criteria from missing, ambiguous, or contradictory decisions.
2. If criteria, actors, flows, failure behavior, constraints, or corner cases are incomplete, ask only 1–3 highest-impact questions per round. Prefer structured choices, recommend a repository-native default when useful, summarize each answer, and continue the back-and-forth until no material product decision remains.
3. Cover every applicable happy, alternate, cancellation, error, retry, recovery, empty/loading/partial, offline, lifecycle/process recreation, state restoration, navigation/deep links, coroutine cancellation/threading, permission, accessibility, localization, privacy/security, persistence/schema compatibility, performance, device/OS, build variants, and public API case. Explain why omitted categories do not apply.
4. For multiple actors/components, branching state, asynchronous/recovery behavior, or three or more dependent steps, render the smallest useful Mermaid flow, sequence, state, or dependency diagram. Ask the developer to validate it. Use Mermaid for GitHub and plan files, and a portable text-arrow equivalent for JIRA when Mermaid is unavailable.
5. Turn resolved behavior into testable acceptance criteria. Map every criterion and applicable corner case to an automated test or explicit manual/device check. Compare viable approaches and recommend the smallest repository-native option with exact modules/symbols, risk, compatibility, rollback, and TDD choice.
6. When an unambiguous configured GitHub or JIRA ticket exists, draft a comment containing requirements, criteria, cases, decisions, non-goals, verification mapping, and diagram. Display the exact comment and obtain explicit approval before posting. Post only a comment; never edit the description, fields, assignments, or status. Read it back after posting, or return a copy-ready draft when the connector is unavailable.
7. Give the complete findings to `android-planner`. Require a decision-complete plan with task ID, slug, topic base, proposed branch, ordered file/symbol steps, verification commands, risks, and acceptance-criterion traceability. Display the plan without creating a branch or implementation files.
8. Ask whether to save it as `docs/ai/plans/YYYY-MM-DD-<task-id>-<slug>.md`. If accepted, record `Status: Draft`, source ticket, requirements, diagram, decisions, execution steps, risks, and verification mapping. If declined, keep it in chat and create no plan file.
9. Wait for explicit plan approval. Change a saved plan to `Status: Approved`, then let the main agent create the branch. A chat-only plan proceeds from its approved conversation content.

## Verification

Requirements are ready only when the developer confirms actors and flows, acceptance criteria cover normal and applicable exceptional behavior, non-goals are explicit, every criterion maps to an automated test or explicit manual/device check, the diagram is confirmed when required, and remaining assumptions are non-material or explicitly accepted. Confirm any posted ticket comment by reading it back.

## Approvals and stop conditions

Stop when missing information changes product behavior, architecture, compatibility, privacy, scope, or task identity. Feature or fix work without a task ID stops unless the developer gives an explicit one-task waiver. Ticket comments require immediate external-write approval. Saving a Draft plan requires an affirmative choice; all other repository mutation waits for plan approval.

To resume a saved plan, refresh repository and ticket evidence. Continue from an unchanged `Approved` plan or request approval for an unchanged `Draft`. On material drift, set the plan to `Draft`, display the exact delta, and obtain renewed approval before implementation.

## Handoff

Return the refined requirements, confirmed diagram when required, corner-case assessment, alternatives, recommendation, ticket-comment result or draft, plan status and optional path, TDD choice, proposed branch/base, and acceptance-criterion verification map.
