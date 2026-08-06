---
name: refactor-flow
description: Orchestrate behavior-preserving Android refactoring through invariant capture, focused edits, verification, optional review, and delivery.
---

# Refactor flow

Use the installed `$refactor-code` plugin skill to state behavioral invariants and make the smallest repository-native refactor. Run `node scripts/verify-ai-change.mjs`. If selected, use `$team-review`; use `$create-pr` only when the developer explicitly requests publication. Do not add speculative abstractions or change behavior under this flow.
