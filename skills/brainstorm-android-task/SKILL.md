---
name: brainstorm-android-task
description: Refine an unclear Android feature, bug, or refactor request through iterative developer questions, acceptance-criteria and corner-case discovery, diagrams, approved ticket comments, and an optional resumable plan. Use before implementation when requirements or behavior decisions are incomplete or need approval.
---

# Brainstorm Android Task

## Speed choice

Before substantive work in a top-level invocation, ask the developer to choose `Fast` or `Standard`. Explain that native Fast mode runs supported models about 1.5x faster at higher credit consumption; Standard uses normal speed and credits. Ask them to set the app speed control or run `/fast on` or `/fast off`, then wait for confirmation. If a parent workflow already supplied a confirmed choice, inherit it and do not ask again. Do not remap role models: keep Sol for planning/review and Terra for implementation/exploration.

## Boundaries

Keep production code, tests, branches, commits, and unrelated external state read-only through brainstorming. The only permitted writes are an explicitly requested plan document and an explicitly approved comment on the resolved source ticket.

## Clarify the task

1. Collect the ticket body, comments, attachments, linked work, designs, logs, explicit acceptance criteria, developer constraints, and unavailable context. Inspect repository guidance, the repository model, relevant code paths, callers, tests, and recent history before proposing behavior.
2. Restate the goal, current and desired behavior, affected actors, entry and exit points, constraints, dependencies, and non-goals. Separate explicit criteria from missing, ambiguous, or contradictory decisions.
3. When criteria, actors, flows, failure behavior, constraints, or corner cases are incomplete, ask only 1–3 highest-impact questions per round. Prefer structured choices, recommend a repository-native default when useful, summarize decisions after every answer, and continue the back-and-forth until no material product decision remains.
4. Cover every applicable happy, alternate, cancellation, error, retry, recovery, empty/loading/partial, offline, lifecycle/process-recreation, state-restoration, navigation/deep-link, coroutine/threading, permission, accessibility, localization, privacy/security, persistence/schema, compatibility, performance, device/OS, and build-variant case. Mark why a category does not apply instead of silently omitting it.
5. Convert every resolved behavior into testable acceptance criteria and map each criterion and corner case to an automated test or explicit manual/device check. Do not plan implementation while a missing decision can materially change behavior, architecture, privacy, compatibility, or scope.

Requirements are ready only when the developer has confirmed the actors and flows, acceptance criteria cover normal and applicable exceptional behavior, non-goals are explicit, and remaining assumptions are non-material or explicitly accepted.

## Visualize complex work

For a task with multiple actors or components, branching state, asynchronous or recovery behavior, or three or more dependent steps, render the smallest useful Mermaid `flowchart`, `sequenceDiagram`, `stateDiagram`, or dependency diagram. Show it during clarification and ask the developer to validate it. Use Mermaid in GitHub and plan files; use a portable text-arrow version in JIRA when Mermaid rendering is unavailable.

## Enrich the source ticket

When an unambiguous GitHub or JIRA ticket is available, draft a comment containing the refined requirements, acceptance criteria, applicable use cases and corner cases, decisions, non-goals, verification mapping, and diagram. Display the exact comment and obtain explicit approval immediately before posting it. Post only a comment: never rewrite the description, mutate fields, assign users, or transition status. Read the comment back to confirm it; if the connector or permission is unavailable, return the exact copy-ready draft.

## Plan, persist, and resume

1. Compare viable approaches and recommend the smallest repository-native option with affected modules/symbols, risks, compatibility impact, rollback, and TDD choice.
2. Ask `android-planner` for a decision-complete execution plan with task ID, branch/base, ordered edits, checks, risks, and criterion traceability. Display it without creating a branch or implementation files.
3. Ask whether to save the plan to `docs/ai/plans/YYYY-MM-DD-<task-id>-<slug>.md`. If accepted, write `Status: Draft`, source ticket, requirements, diagram, decisions, execution steps, risks, and verification mapping. If declined, keep the plan in chat and create no plan file.
4. Wait for explicit plan approval. For a saved plan, change only its status to `Status: Approved`; then the main agent creates the compliant branch. For a chat-only plan, continue from the approved chat content.
5. To resume a saved plan, re-read current repository and ticket evidence. Continue from an unchanged `Approved` plan; request approval for an unchanged `Draft`. On material drift, set the plan back to `Draft`, show the exact delta, and obtain renewed approval before implementation.

Feature or fix work without a task ID stops unless the developer grants an explicit one-task waiver. Any later material drift requires the same displayed delta and renewed approval whether the plan lives in chat or a document.
