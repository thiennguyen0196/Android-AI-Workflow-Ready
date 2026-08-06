---
name: create-pr
description: Verify and publish intentional Android repository changes as a GitHub pull request when the developer explicitly asks to push or open a PR.
---

# Create pull request

Read `AGENTS.md` and `.agents/references/git-strategy.md`. Confirm the intended diff, branch, base, title, body, and verification state. Run `node scripts/verify-ai-change.mjs`, disclose failures, and never include secrets or unrelated files. Show the exact commit, push, and PR mutations and obtain approval immediately before publishing. Prefer `github@openai-curated`; use local `git` and `gh` only for connector gaps and only when authenticated.
