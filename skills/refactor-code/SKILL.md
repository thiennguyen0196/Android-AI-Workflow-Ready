---
name: refactor-code
description: Refactor Android or Kotlin/Java code while preserving established behavior and contracts. Use for restructuring, simplification, extraction, cleanup with behavioral invariants, or moving code within existing boundaries; do not use for new behavior or routine build chores.
---

# Refactor Code

1. Define the behavior, public contracts, persistence formats, navigation routes, and threading/lifecycle invariants that must not change.
2. Read the relevant repository guidance and establish a targeted verification baseline.
3. Use `repo-explorer` when callers or dependency direction are unclear; use `android-architect` only for meaningful boundary changes.
4. Make small reviewable edits using existing patterns. Do not mix features, dependency upgrades, broad formatting, or speculative abstractions into the refactor.
5. Preserve compatibility unless the user explicitly approved a breaking change.
6. Re-run the baseline and `node scripts/verify-ai-change.mjs`.
7. Summarize the structural change and evidence that behavior remained stable.
