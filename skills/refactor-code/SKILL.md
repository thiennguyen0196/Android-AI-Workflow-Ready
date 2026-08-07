---
name: refactor-code
description: Refactor Android or Kotlin/Java code while preserving established behavior and contracts. Use for restructuring, simplification, extraction, cleanup with behavioral invariants, or moving code within existing boundaries; do not use for new behavior or routine build chores.
---

# Refactor Code

## Speed choice

Before substantive work in a top-level invocation, ask the developer to choose `Fast` or `Standard`. Explain that native Fast mode runs supported models about 1.5x faster at higher credit consumption; Standard uses normal speed and credits. Ask them to set the app speed control or run `/fast on` or `/fast off`, then wait for confirmation. If a parent workflow already supplied a confirmed choice, inherit it and do not ask again. Do not remap role models: keep Sol for planning/review and Terra for implementation/exploration.

1. Run `brainstorm-android-task`. Define observable behavior, public contracts, persistence/serialization formats, navigation, lifecycle, threading, and UI invariants. Establish a green targeted baseline before planning.
2. Give requirements, baseline evidence, relevant callers/consumers, and repository guidance to the read-only `android-planner`. Display its decision-complete plan and wait for explicit developer approval without repository mutation.
3. Record the task ID when available, exact change surface, non-goals, Android risks, TDD choice, compatibility constraints, and invariant-to-test/manual-check mapping.
4. After approval, the main agent creates the compliant branch from the resolved topic base without absorbing unrelated changes. Use the `Status: Approved` plan document when the developer chose to save one; otherwise use the approved plan from chat.
5. Give only the approved production transformations to `android-implementer`; give planned coverage gaps to `test-writer`. If TDD was selected, preserve observed red-to-green evidence; otherwise add only useful characterization coverage. Keep the baseline green after each reviewable transformation. Do not mix features, dependency upgrades, broad formatting, or speculative abstraction into the refactor.
6. Stop on material plan drift. Display and approve the delta; return a saved plan to `Draft` until approved again, or update the chat plan when no document exists. Use `android-architect` for meaningful boundary moves and `api-compat-checker` for public, binary, persistence, or serialization surfaces only when warranted.
7. The main agent inspects the complete diff and freshly reruns the baseline, affected checks, and `node scripts/verify-ai-change.mjs`, followed by Sol review for non-trivial work.
8. Report the structural change, preserved invariants, before/after evidence, criterion traceability, compatibility assessment, and deferred work.
