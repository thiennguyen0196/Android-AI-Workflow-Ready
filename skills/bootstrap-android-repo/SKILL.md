---
name: bootstrap-android-repo
description: Scan and adopt an existing Android Gradle repository for Codex. Use when a developer asks to initialize, bootstrap, prepare, update, validate, or remove the Android AI workflow in a repository.
---

# Bootstrap Android Repository

1. Confirm the current directory is the intended Git repository.
2. Run `npx @thiennguyen0196/android-ai-workflow@latest init --target codex --dry-run` first unless the user explicitly supplied an already-reviewed proposal. Let interactive setup collect project management, board details, selected repository skills and agents, and git-strategy confirmation. For non-interactive use, pass the requested v0.2 workflow flags or retain safe defaults.
3. Present the evidence summary, git proposal, workflow profile, conflicts, external connector setup, and exact repository diff. Never describe inferred facts as observed or accepted git rules unless the profile records confirmation.
4. Apply only after approval by rerunning without `--dry-run`; use `--yes` only when the user explicitly approved the displayed plan.
5. Run `npx @thiennguyen0196/android-ai-workflow@latest validate` and report its exact result.
6. Tell the user to review trusted project hooks in `.codex/config.toml` and `.codex/hooks/check-project-tools.mjs`. Connector setup is external: GitHub uses `github@openai-curated`, and JIRA uses `atlassian-rovo@openai-curated-remote`; never install either silently.

Use `update` for a previously adopted repository, `update --configure` to revisit workflow choices, and `uninstall --dry-run` before removal. Never resolve managed-file conflicts by overwriting developer changes.
