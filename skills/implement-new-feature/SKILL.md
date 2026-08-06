---
name: implement-new-feature
description: Implement a new Android feature using an adopted repository's existing modules, architecture, UI, state, dependency, and test patterns. Use for feature requests, new screens, flows, behaviors, or Android capabilities; do not use for pure refactors or bug fixes.
---

# Implement New Feature

1. Run `brainstorm-android-task`. Give the complete task packet and repository evidence to the read-only `android-planner`; display its decision-complete plan and wait for explicit developer approval without mutating the repository.
2. Require a task ID unless the developer explicitly grants a one-task waiver. Record goal/non-goals, Android corner cases, affected modules/symbols, risks, TDD choice, and acceptance-criterion-to-test/manual-check mapping.
3. After approval, the main agent creates the compliant branch from the resolved topic base without absorbing unrelated changes and copies the approved plan verbatim to `docs/ai/plans/YYYY-MM-DD-<task-id>-<slug>.md`.
4. Give only that approved plan to `android-implementer`. It may change only named production or documentation files. Use `test-writer` for planned tests. When TDD was selected, preserve observed red-to-green evidence; otherwise add the smallest useful coverage.
5. Stop on material plan drift. Display the exact delta, reason, impact, alternatives, and proposed plan edits; continue only after renewed approval and updating the tracked plan.
6. Route lifecycle/state/module questions to `android-architect` only when warranted and public/persistence/serialization contracts to `api-compat-checker` only when warranted. Run production writes sequentially.
7. The main agent inspects the complete diff, runs fresh targeted checks and `node scripts/verify-ai-change.mjs`, then uses `critic-reviewer` for non-trivial changes. Never trust an agent's success report as final evidence.
8. Report files, behavior, criterion traceability, tests/manual checks, unavailable device or emulator coverage, and residual risks. Use `create-pr` only after an explicit publication request.
