---
name: create-pr
description: Use when the developer explicitly asks to commit, push, publish, or open a GitHub pull request for intentional Android changes.
---

# Create pull request

## Speed choice

Before substantive work in a top-level invocation, ask the developer to choose `Fast` or `Standard`. Explain that native Fast mode runs supported models about 1.5x faster at higher credit consumption; Standard uses normal speed and credits. Ask them to set the app speed control or run `/fast on` or `/fast off`, then wait for confirmation. If a parent workflow already supplied a confirmed choice, inherit it and do not ask again. Do not remap role models: keep Sol for planning/review and Terra for implementation/exploration.

## Boundaries

Do not publish merely because implementation is complete. Include only intentional files, preserve any saved approved plan, and never absorb unrelated working-tree changes or rewrite published history automatically.

## Required context

Read `AGENTS.md`, `.agents/references/git-strategy.md`, the saved approved plan when one exists or the available approved task requirements, current branch/status/diff, remote, existing PR state, and base-to-head commits. Discover templates case-insensitively at root `PULL_REQUEST_TEMPLATE.md`, `.github/PULL_REQUEST_TEMPLATE.md`, `docs/PULL_REQUEST_TEMPLATE.md`, and all `.md` files under `.github/pull_request_template/`.

## Procedure

1. Validate branch name, resolved PR base, task ID, and every new base-to-head commit against accepted Git policy. Feature/fix work without an ID needs an explicit waiver. If a published commit lacks its required ID, stop and present safe options; do not rewrite it automatically.
2. Review the complete diff and list exact stage paths. Reject credentials, generated noise, debug code, plan drift, and unrelated edits.
3. The main agent freshly runs targeted checks and `node scripts/verify-ai-change.mjs`; do not trust prior agent reports. Preserve failures, skipped checks, unavailable device/emulator checks, and digest.
4. If one template applies, preserve every heading, checklist, HTML-comment requirement, and required section in original order. Use justified `N/A` values where necessary. If multiple templates apply, display paths and require a developer choice. If none exists, use the embedded body below.
5. Present stage paths, commit message, remote branch, base/head, title/body, draft state, and verification as one exact publication plan. Obtain explicit approval immediately before staging, committing, pushing, and creating or updating the PR.
6. Stage only approved files, commit, and push. Prefer `github@openai-curated`; use authenticated `gh` only for connector gaps. A failed verifier may be bypassed only after explicit approval with the exact matching `ANDROID_AI_ALLOW_FAILED_VERIFICATION=<reported-digest>`.

## Verification

Confirm commit SHA, remote branch, PR URL, base/head, selected template content, draft state, and available check state from tool output.

## Approvals and stop conditions

Stop for unexpected diff, plan drift, ambiguous/multiple unchosen templates, missing task ID/waiver, invalid new commit, ambiguous base, changed verification digest, authentication failure, rejected push, or unapproved external action.

## Handoff

Return commit SHA, pushed branch, PR URL, template path, verification and criterion traceability summary, and unresolved checks or risks.

### Embedded standard PR body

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
