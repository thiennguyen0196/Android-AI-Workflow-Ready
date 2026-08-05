---
name: bootstrap-android-repo
description: Scan and adopt an existing Android Gradle repository for Codex. Use when a developer asks to initialize, bootstrap, prepare, update, validate, or remove the Android AI workflow in a repository.
---

# Bootstrap Android Repository

1. Confirm the current directory is the intended Git repository.
2. Run `npx @thiennguyen0196/android-ai-workflow@latest init --target codex --dry-run` first unless the user explicitly supplied an already-reviewed proposal.
3. Present the evidence summary, conflicts, global plugin actions, and exact repository diff. Never describe inferred facts as observed.
4. Apply only after approval by rerunning without `--dry-run`; use `--yes` only when the user explicitly approved the displayed plan.
5. Run `npx @thiennguyen0196/android-ai-workflow@latest validate` and report its exact result.
6. Tell the user to review plugin hooks with `/hooks` and authenticate `github@openai-curated` only if GitHub workflows are needed.

Use `update` for a previously adopted repository and `uninstall --dry-run` before removal. Never resolve managed-file conflicts by overwriting developer changes.
