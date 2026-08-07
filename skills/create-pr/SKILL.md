---
name: create-pr
description: Verify, commit, push, and create a GitHub pull request for intentional Android repository changes. Use only when the user explicitly asks to publish changes or open a PR; do not trigger for drafting text alone unless requested.
---

# Create Pull Request

## Speed choice

Before substantive work in a top-level invocation, ask the developer to choose `Fast` or `Standard`. Explain that native Fast mode runs supported models about 1.5x faster at higher credit consumption; Standard uses normal speed and credits. Ask them to set the app speed control or run `/fast on` or `/fast off`, then wait for confirmation. If a parent workflow already supplied a confirmed choice, inherit it and do not ask again. Do not remap role models: keep Sol for planning/review and Terra for implementation/exploration.

1. Inspect `AGENTS.md`, accepted Git strategy, current branch/base, status, complete diff, remote, existing PR state, any saved approved plan or available approved task requirements, and task ID. Never absorb unrelated worktree changes.
2. Discover templates case-insensitively at root `PULL_REQUEST_TEMPLATE.md`, `.github/PULL_REQUEST_TEMPLATE.md`, `docs/PULL_REQUEST_TEMPLATE.md`, and every `.md` file under `.github/pull_request_template/`. If multiple templates could apply, display them and require the developer to choose.
3. Preserve every selected template heading, checklist, comment-driven requirement, and required section in its original order. Fill unsupported sections with a justified `N/A`; never delete them. If no template exists, use the embedded standard body below.
4. Validate the current branch name, resolved PR base, task ID, and every new commit in the base-to-head range against `.agents/references/git-strategy.md`. Feature/fix work without an ID requires an explicit one-task waiver. If a published commit lacks its required ID, stop and propose safe choices; never rewrite published history automatically.
5. Have the main agent inspect the complete diff and freshly run targeted checks plus `node scripts/verify-ai-change.mjs`. Preserve failures, skipped checks, unavailable device/emulator checks, and the reported digest.
6. Draft the exact stage paths, commit message, remote branch, base/head, title, template-complete body, draft state, and verification status. Obtain explicit approval immediately before staging, committing, pushing, and creating or updating the PR.
7. Stage only approved paths, commit, and push with local Git. Prefer authenticated `github@openai-curated`; use `gh` only for connector gaps. A failed adopted-repository verification may proceed only with explicit approval and the exact matching `ANDROID_AI_ALLOW_FAILED_VERIFICATION=<reported-digest>`.
8. Confirm commit SHA, remote branch, PR URL, base/head, body, draft state, and available checks from tool output. Never claim publication without confirmation.

## Embedded standard PR body

```markdown
## Summary
<!-- What problem does this PR solve and for whom? -->

## Related Work
<!-- Ticket/issue/design links. Use N/A with a reason only when no item exists. -->

## Changes
<!-- Intentional behavior and structural changes. -->

## Verification
<!-- Commands/results plus acceptance-criterion-to-test/manual-check mapping. -->

## Screenshots
<!-- Required for visible UI changes; otherwise N/A with reason. -->

## Risks / Rollback
<!-- Compatibility, rollout, monitoring, and rollback details. -->

## Checklist
- [ ] Branch, base, and task ID follow the accepted Git policy.
- [ ] Every new commit follows the accepted format and includes the required task ID.
- [ ] The complete diff contains only intentional changes.
- [ ] Fresh targeted checks and verify-ai-change passed, or failures are disclosed.
- [ ] Tests, documentation, accessibility, privacy, compatibility, and screenshots are updated or marked N/A with reasons.
```
