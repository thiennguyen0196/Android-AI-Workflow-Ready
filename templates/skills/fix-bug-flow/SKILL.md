---
name: fix-bug-flow
description: Orchestrate an evidence-based Android bug fix from diagnosis through regression verification and optional review or delivery.
---

# Fix bug flow

Use the installed `$fix-bug` plugin skill for root-cause diagnosis, the smallest production fix, and a focused regression test. Then run `node scripts/verify-ai-change.mjs`. If selected, use `$team-review`; use `$create-pr` only when the developer explicitly requests publication. Keep orchestration here thin and defer implementation rules to the primitive skill and repository guidance.
