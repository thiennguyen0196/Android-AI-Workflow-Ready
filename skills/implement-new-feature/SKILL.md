---
name: implement-new-feature
description: Implement a new Android feature using an adopted repository's existing modules, architecture, UI, state, dependency, and test patterns. Use for feature requests, new screens, flows, behaviors, or Android capabilities; do not use for pure refactors or bug fixes.
---

# Implement New Feature

## Speed choice

Before substantive work in a top-level invocation, ask the developer to choose `Fast` or `Standard`. Explain that native Fast mode runs supported models about 1.5x faster at higher credit consumption; Standard uses normal speed and credits. Ask them to set the app speed control or run `/fast on` or `/fast off`, then wait for confirmation. If a parent workflow already supplied a confirmed choice, inherit it and do not ask again. Do not remap role models: keep Sol for planning/review and Terra for implementation/exploration.

1. Run `brainstorm-android-task`. Give the complete task packet and repository evidence to the read-only `android-planner`; display its decision-complete plan and wait for explicit developer approval without mutating the repository.
2. Require a task ID unless the developer explicitly grants a one-task waiver. Record goal/non-goals, Android corner cases, affected modules/symbols, risks, TDD choice, and acceptance-criterion-to-test/manual-check mapping.
3. After approval, the main agent creates the compliant branch from the resolved topic base without absorbing unrelated changes. Use the `Status: Approved` plan document when the developer chose to save one; otherwise use the approved plan from chat.
4. Give only that approved plan to `android-implementer`. It may change only named production or documentation files. Use `test-writer` for planned tests. When TDD was selected, preserve observed red-to-green evidence; otherwise add the smallest useful coverage.
5. Stop on material plan drift. Display the exact delta, reason, impact, alternatives, and proposed plan edits; continue only after renewed approval. Return a saved plan to `Draft` until then, or update the chat plan when no document exists.
6. Route lifecycle/state/module questions to `android-architect` only when warranted and public/persistence/serialization contracts to `api-compat-checker` only when warranted. Run production writes sequentially.
7. The main agent inspects the complete diff, runs fresh targeted checks and `node scripts/verify-ai-change.mjs`, then uses `critic-reviewer` for non-trivial changes. Never trust an agent's success report as final evidence.
8. Report files, behavior, criterion traceability, tests/manual checks, unavailable device or emulator coverage, and residual risks. Use `create-pr` only after an explicit publication request.
