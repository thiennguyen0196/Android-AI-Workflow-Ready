---
name: bootstrap-android-repo
description: Scan and adopt an existing Android Gradle repository for Codex. Use when a developer asks to initialize, bootstrap, prepare, update, reconfigure, validate, or remove the Android AI workflow in a repository.
---

# Bootstrap Android Repository

## Speed choice

Before substantive work in a top-level invocation, ask the developer to choose `Fast` or `Standard`. Explain that native Fast mode runs supported models about 1.5x faster at higher credit consumption; Standard uses normal speed and credits. Ask them to set the app speed control or run `/fast on` or `/fast off`, then wait for confirmation. If a parent workflow already supplied a confirmed choice, inherit it and do not ask again. Do not remap role models: keep Sol for planning/review and Terra for implementation/exploration.

## Route the operation

- Use `init` for a repository without `.android-ai/manifest.json`.
- Use ordinary `update` for an adopted repository unless the developer asks to change workflow choices. Reuse `.android-ai/workflow.json` without another questionnaire.
- Use `update --configure` when the developer asks to revisit skills, agents, project management, or git guidance. Run the guided selection below again.
- Use `validate` for a read-only check. Use `uninstall --dry-run` before removal.

Never resolve a managed-file conflict by overwriting developer changes.

## Discover before asking

Confirm the current directory is the intended Git repository. For guided `init`, run:

```text
npx @thiennguyen0196/android-ai-workflow@latest init --target codex --dry-run --no-ai
```

For guided reconfiguration, run `update --dry-run --no-ai` first. Treat the workflow profile in this discovery output as automation defaults, not as developer selections. Present the repository evidence, unavailable choices, and evidence-based recommendations without asking for write approval yet.

Do not rely on the CLI questionnaire: tool-launched commands may not have a TTY. Own every choice in this conversation and do not continue to the final preview until the developer answers. Use structured selection controls when available; otherwise ask concise questions in stages.

## Collect explicit choices

Ask the developer to choose skills, including `none`. Mark recommendations, but never pre-approve them:

- Planning and development: `brainstorm-android-task`, `fix-bug-flow`, `new-feature-flow`, `refactor-flow`.
- Review and delivery: `team-review`, `create-pr`.
- JIRA tasks: `create-jira`, `solve-jira`.
- GitHub tasks: `create-github-task`, `solve-github-task`.
- Maintenance: `android-cli`, `release`, `todo-scan`.

Explain and normalize required bundles before the next question:

- Every selected development flow includes `brainstorm-android-task`, `android-planner`, and `android-implementer`. Keep those dependencies visibly locked; if the developer declines them, remove the development flow.
- `solve-jira` or `solve-github-task` includes brainstorming and all three development flows. If the developer declines that bundle, remove the solver rather than silently weakening it.
- `team-review` includes `critic-reviewer` and `test-writer`. If the developer declines either agent, remove `team-review`.
- Offer `create-pr` and GitHub task skills only when a GitHub remote was observed.
- Offer `release` only when local release-tag or release-branch evidence was observed.
- Do not combine JIRA and GitHub task skills. Ask the developer to choose one provider and remove the other provider's task skills.

After required agents are known, ask the developer to choose any remaining agents, including `none`: `repo-explorer`, `critic-reviewer`, `test-writer`, `android-architect`, and `api-compat-checker`. Explain that planning and review agents use pinned Sol reasoning profiles while implementation and test writes use pinned Terra profiles. Recommend `android-architect` for multi-module or architecture-heavy repositories and `api-compat-checker` for library modules. Required `android-planner` and `android-implementer` remain visibly locked rather than optional.

Ask whether the exact displayed Git policy should use `accept` or `facts-only`. Show the proposed topic base, branch patterns, task-ID placement, commit format, PR base, release/hotfix exceptions, template paths, evidence precedence, and every conflict. In `facts-only`, require later confirmation before creating a branch or commit; in `accept`, make the displayed policy authoritative.

## Collect project-management details conditionally

Ask for project-management details only after skill selection:

- For `create-jira` or `solve-jira`, set provider `jira` and require the JIRA board URL and project key.
- For `create-github-task` or `solve-github-task`, set provider `github-projects` and require the issue-backed GitHub Project URL. The scan must also show a GitHub origin.
- Without those create/solve task skills, set provider `none` and do not ask for a board URL or project key.
- `todo-scan` works without a provider and stops after drafts. It may create tasks only when the matching provider creation skill is also selected.

Report GitHub connector setup as `github@openai-curated` and JIRA setup as `atlassian-rovo@openai-curated-remote`. Installation and authentication are external; never perform them silently.

## Preview the selected profile

Build a final dry-run command from the answers. Pass every decision explicitly:

```text
--project-management jira|github-projects|none
--board-url URL                 # only for jira or github-projects
--project-key KEY               # only for jira
--skills name1,name2|none
--agents name1,name2|none
--git-strategy accept|facts-only
--dry-run --no-ai
```

Use `init --target codex` for adoption or `update --configure` for reconfiguration. Let CLI validation reject any remaining incompatible combination; correct it with the developer instead of silently substituting defaults.

Present the developer-selected profile, derived dependencies, evidence and git proposal, conflicts, external connector setup, and exact repository diff. The developer's questionnaire answers are not approval to write.

During an ordinary update, schema-1 profiles that selected a development flow migrate in the preview to schema 2 by adding `brainstorm-android-task`, `android-planner`, and `android-implementer`. Surface those additions before applying; never silently omit required dependencies.

## Apply and validate

After explicit approval of the final preview, rerun the exact same command, removing only `--dry-run` and adding `--yes`. Keep `--no-ai` and every workflow flag identical. Never put `--yes` on discovery or preview commands.

Run `npx @thiennguyen0196/android-ai-workflow@latest validate` and report its exact result. Tell the developer to review trusted project hooks in `.codex/config.toml` and `.codex/hooks/check-project-tools.mjs`.
