---
name: create-pr
description: Use when the developer explicitly asks to commit, push, publish, or open a GitHub pull request for intentional Android changes.
---

# Create pull request

## Boundaries

Do not publish merely because implementation is complete. Include only intentional files and never absorb unrelated working-tree changes.

## Required context

Read `AGENTS.md`, `.agents/references/git-strategy.md`, the current branch, status, diff, remote, and existing PR state. Resolve the base branch from confirmed strategy or repository evidence.

## Procedure

1. Review the complete diff and list the exact paths intended for staging. Check for credentials, generated noise, debug code, and unrelated edits.
2. Run `node scripts/verify-ai-change.mjs`. Preserve the exact failures and reported digest; do not hide skipped checks.
3. Draft a repository-compatible commit message and PR title/body covering purpose, implementation, verification, screenshots or manual checks when relevant, risks, and linked work.
4. Present the paths, commit message, remote branch, base/head, title/body, and verification state as one publication plan.
5. After approval, stage only approved paths, commit, and push with Git. Prefer `github@openai-curated` to create the PR; use authenticated `gh` only for connector gaps.
6. If verification failed, proceed only after explicit approval. Use `ANDROID_AI_ALLOW_FAILED_VERIFICATION=<reported-digest>` only for the matching adopted-repository failure and disclose it in the PR.

## Verification

Confirm the remote branch, PR URL, base/head, draft state, and available check state from tool output.

## Approvals and stop conditions

Obtain explicit approval immediately before staging, committing, pushing, and creating or updating the PR. Stop on an unexpected diff, missing authentication, rejected push, changed verification digest, or ambiguous base branch.

## Handoff

Return the commit SHA, pushed branch, PR URL, verification summary, and unresolved checks or risks.
