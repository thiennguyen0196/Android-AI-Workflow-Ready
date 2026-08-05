---
name: create-pr
description: Verify, commit, push, and create a GitHub pull request for intentional Android repository changes. Use only when the user explicitly asks to publish changes or open a PR; do not trigger for drafting text alone unless requested.
---

# Create Pull Request

1. Inspect branch, status, diff, remote, and existing PR state. Confirm the intended files and exclude unrelated work.
2. If `.android-ai/manifest.json` is valid, run `node scripts/verify-ai-change.mjs`. Otherwise use only repository-documented checks and state that the Android AI verifier is unavailable because the repository has not been adopted. Do not hide skipped or failed checks.
3. Draft a concise title and body covering purpose, implementation, validation, screenshots/manual checks when relevant, risks, and linked work.
4. Show the exact files to stage, commit message, remote branch, PR base/head, title/body, and verification result. Obtain explicit approval immediately before external actions.
5. Stage only approved paths, commit, and push with local Git. Prefer the authenticated `github@openai-curated` connector for PR creation; use `gh` when current-branch context or connector coverage requires it.
6. In an adopted repository, if verification failed and the user explicitly approves proceeding, retry through `gh` with `ANDROID_AI_ALLOW_FAILED_VERIFICATION=<reported-digest>` and disclose failures in the PR. Never fabricate or reuse a different digest. This digest bypass does not apply outside an adopted repository.
7. Return the confirmed PR URL and check state. Never claim a push or PR succeeded without tool confirmation.
