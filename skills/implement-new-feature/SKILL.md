---
name: implement-new-feature
description: Implement a new Android feature using an adopted repository's existing modules, architecture, UI, state, dependency, and test patterns. Use for feature requests, new screens, flows, behaviors, or Android capabilities; do not use for pure refactors or bug fixes.
---

# Implement New Feature

1. Establish behavior, acceptance criteria, affected users, and explicit non-goals. Ask only when a missing decision materially changes the result.
2. Read the closest `AGENTS.md`, `.android-ai/repository-model.json`, and only the linked architecture/build references relevant to the request.
3. Ask `repo-explorer` to locate the relevant flow when discovery is broad. Ask `android-architect` for placement only when boundaries or lifecycle/state tradeoffs are non-trivial. Keep both read-only.
4. Plan the smallest change that follows observed repository patterns. Obtain approval before adding dependencies, changing public contracts, or crossing module boundaries.
5. Implement through the main agent. Preserve unrelated code and generated files.
6. Add or update the smallest useful tests and documentation justified by changed behavior.
7. Run `node scripts/verify-ai-change.mjs`; request unavailable device/emulator checks instead of claiming they ran.
8. Ask `critic-reviewer` for a focused review when that repository agent is selected and the change is non-trivial. Report behavior, files, verification, and residual risk.
