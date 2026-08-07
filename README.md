# Android AI Workflow v0.3.1

A Codex-first plugin and CLI that adopts an existing Android repository without imposing a new architecture or silently replacing developer configuration.

## Install

Add this Git marketplace and install the plugin:

```bash
codex plugin marketplace add thiennguyen0196/Android-AI-Workflow-Ready
codex plugin add android-ai-workflow@android-ai-workflow
```

Then ask Codex to adopt the current Android repository with `$bootstrap-android-repo`. The plugin scans first, presents recommendations, and requires the developer to select skills, agents, and git guidance. It asks for a JIRA board and project key or an issue-backed GitHub Project URL only when the selected create/solve task skills require them. Recommendations are never treated as approval.

For direct terminal use:

```bash
npx @thiennguyen0196/android-ai-workflow@latest init --target codex
```

`init` can also propose marketplace/plugin registration when the plugin is not installed. All global and repository changes appear before the approval prompt.

Interactive terminal initialization uses the CLI questionnaire. Plugin-guided adoption owns the same decisions in conversation because tool-launched commands may be non-interactive. No network fetch or build runs during discovery.

## Preview, update, validate, and remove

```bash
npx @thiennguyen0196/android-ai-workflow@latest init --target codex --dry-run --no-ai
npx @thiennguyen0196/android-ai-workflow@latest update --dry-run
npx @thiennguyen0196/android-ai-workflow@latest update --configure
npx @thiennguyen0196/android-ai-workflow@latest validate
npx @thiennguyen0196/android-ai-workflow@latest uninstall --dry-run
```

The optional Codex analysis pass receives only redacted, bounded repository evidence and runs in a read-only ephemeral session. `--no-ai` keeps adoption fully deterministic. `--yes` approves the displayed setup only; it never approves a push, PR, issue, or GitHub Project write.

Bare non-interactive CLI initialization remains automation-friendly and uses safe defaults: no project-management provider, facts-only git guidance, brainstorming plus the three development flows and team review, and the required planner/implementer/explorer/review/test agents. `create-pr` is added only when a GitHub remote is observed. The guided plugin always passes the developer's choices explicitly instead.

Workflow choices can be supplied explicitly:

```bash
android-ai init --yes --no-ai \
  --project-management jira \
  --board-url https://example.atlassian.net/jira/software/projects/MOB/boards/1 \
  --project-key MOB \
  --skills brainstorm-android-task,fix-bug-flow,new-feature-flow,refactor-flow,create-jira,solve-jira,team-review \
  --agents android-planner,android-implementer,repo-explorer,critic-reviewer,test-writer,android-architect \
  --git-strategy facts-only
```

Valid providers are `jira`, `github-projects`, and `none`. Use `none` as the value for `--skills` or `--agents` to generate no repository-local entries. Incompatible combinations fail before files are changed; for example, JIRA skills require JIRA configuration, GitHub task skills require an issue-backed GitHub Project and GitHub origin, either task-solving skill requires all three development flows, and `team-review` requires both review agents.

## Generated repository layer

The exact tree depends on scan evidence. A typical result contains:

```text
AGENTS.md                         managed section, preserving existing guidance
.android-ai/                     scanner config, workflow profile, evidence, report, ownership hashes
.agents/references/              git strategy and project-management guidance
.agents/skills/                  selected repository-local workflow skills only
.codex/agents/                   pinned planner, implementer, explorer, and review specialists
.codex/config.toml               managed hook section, preserving developer-owned TOML
.codex/hooks/                    cross-platform project-tool credential check
docs/architecture/               overview, modules, navigation, and data flow
docs/references/                 stack, build/test, conventions, and GitHub workflow
scripts/verify-ai-change.mjs     affected-module verification without shell eval
scripts/verify-ai-change.sh      POSIX wrapper
```

Example proposal entries use unified diff form and identify external setup separately:

```diff
External setup and shared plugin actions (connector steps are guidance only):
  - Register marketplace from thiennguyen0196/Android-AI-Workflow-Ready

--- /dev/null
+++ b/.android-ai/config.json
@@ -1,0 +1,1 @@
+{ ... user-editable settings ... }
```

## Project management, skills, and agents

The generated workflow profile is `.android-ai/workflow.json`. Ordinary `update` reuses it. Schema-1 profiles with development flows migrate during the previewed update by adding brainstorming, planner, and implementer dependencies. Interactive terminal `update --configure` uses the CLI questionnaire; plugin-guided reconfiguration repeats the conversational selection and passes every choice as a flag. Available repository skills are `android-cli`, `brainstorm-android-task`, `create-jira`, `create-github-task`, `create-pr`, `fix-bug-flow`, `new-feature-flow`, `refactor-flow`, `release`, `solve-jira`, `solve-github-task`, `team-review`, and `todo-scan`.

Adopted skills contain their execution guidance directly and do not depend on the shared plugin's `fix-bug`, `implement-new-feature`, or `refactor-code` skills. Their local composition is:

```text
solve-jira / solve-github-task
└── fix-bug-flow | new-feature-flow | refactor-flow
    ├── iterative brainstorm + diagram → android-planner → developer approval
    ├── optional Draft/Approved plan + branch → android-implementer / test-writer
    ├── team-review → main-agent fresh verification
    └── create-pr only on an explicit publication request

todo-scan
└── create-jira | create-github-task
    optional; without one, the scan stops after producing drafts

android-cli / release
└── standalone specialist workflows
```

The plugin-level skills under the installed plugin remain available before adoption and for direct tasks. Repository-local skills under `.agents/skills` are the self-contained workflow used after adoption.

Every top-level skill asks the developer to choose native `Fast` or `Standard` speed before substantive work. Fast mode runs supported models about 1.5x faster at higher credit consumption; nested skills inherit the confirmed choice. Speed never remaps roles: planning and review remain on Sol while implementation, tests, and exploration remain on Terra.

Every feature, bug fix, and refactor follows `ticket/context analysis → iterative clarification → diagram when complex → Sol plan → developer approval → optional plan + branch → Terra implementation → Sol review → fresh verification`. Brainstorming asks 1–3 high-impact questions per round until acceptance criteria and applicable corner cases are decision-complete. With approval it posts the refined requirements as a GitHub/JIRA comment only; it never rewrites the description, fields, or status.

Developers may save `docs/ai/plans/YYYY-MM-DD-<task-id>-<slug>.md` as `Status: Draft` for review and later mark it `Approved`. Resuming refreshes repository and ticket evidence; material drift returns a saved plan to Draft. Declining persistence keeps the approved plan in chat and creates no file. Saved plans are developer-owned, may be tracked in the PR, and survive workflow update or uninstall. TDD is opt-in and recorded in the plan or chat. Selected TDD requires observed red-to-green evidence; otherwise the workflow still adds the smallest useful coverage.

| Agent | Model / effort | Access | Use |
| --- | --- | --- | --- |
| `android-planner` | `gpt-5.6-sol` / `xhigh` | Read-only | Requirements, repository inspection, approval-ready plan |
| `android-architect` | `gpt-5.6-sol` / `xhigh` | Read-only | Lifecycle, state ownership, module placement |
| `critic-reviewer` | `gpt-5.6-sol` / `xhigh` | Read-only | Correctness and regression review |
| `api-compat-checker` | `gpt-5.6-sol` / `high` | Read-only | Source, binary, behavioral, persistence, and serialization compatibility |
| `android-implementer` | `gpt-5.6-terra` / `high` | Production-plan write | Approved production steps only; stops on plan drift |
| `test-writer` | `gpt-5.6-terra` / `high` | Test-source write | Requested tests or confirmed gaps |
| `repo-explorer` | `gpt-5.6-terra` / `medium` | Read-only | Large read-heavy discovery |

Production writes run sequentially. Independent read-only reviews may run in parallel. The main agent owns branch preparation, plan persistence, diff inspection, integration, and fresh verification.

GitHub workflows prefer `github@openai-curated`. JIRA workflows prefer `atlassian-rovo@openai-curated-remote`. Installation and authentication are reported as external setup and are never silently performed. A connector fallback uses `gh auth status` for GitHub or the configured JIRA token environment variable; token values are never stored or printed.

## Git strategy and trusted project hooks

The scanner reads at most 200 local commits plus bounded local refs, remotes, tags, and first-parent histories. It also discovers developer-owned `AGENTS.md`, contribution/workflow documentation, merged topic branches, ticket placement, release flow, and every supported GitHub PR-template location without fetching. Evidence precedence is explicit override, root `AGENTS.md`, contribution/workflow docs, first-parent merges, refs/history, then fallback. Conflicts stay visible. `facts-only` requires confirmation before branch/commit use; `accept` makes the exact displayed topic-base, branch, ticket, commit, PR-base, release exception, and template policy authoritative.

Feature/fix work without a task ID stops for an ID or explicit one-task waiver. When no repository pattern exists, JIRA uses `feat/APP-123-short-slug` and `feat(APP-123): ...`; GitHub issues use `feat/issue-123-short-slug` and `feat: ... (#123)`. Pull requests preserve all selected template headings and checklists; if no template exists, `create-pr` uses its embedded standard body.

The managed `.codex/config.toml` section enables project hooks and invokes `.codex/hooks/check-project-tools.mjs` at session start and before matching shell fallbacks. Codex project configuration applies only after the repository is trusted. Review this generated hook and configuration before trusting a repository. An existing project `.codex/hooks.json` is treated as a conflict so one project layer never contains two hook representations.

## Safety and ownership

- Discovery reads tracked or unignored text files and never invokes Gradle or project scripts.
- Claims are status-labeled as observed, inferred, recommended, or unknown with evidence IDs.
- Existing unowned file collisions stop as conflicts, even with `--yes`.
- Updates replace only unchanged managed content and preserve all content outside the managed sections in `AGENTS.md` and `.codex/config.toml`.
- v0.3.1 accepts older supported manifests for update and uninstall. Obsolete managed agents or skills are deleted only when their hashes still match; modified stale files are preserved with warnings.
- Developer-owned saved plans under `docs/ai/plans/` are never added to workflow ownership and survive update or uninstall.
- Uninstall removes only unchanged owned files or unchanged managed sections.
- Hook scripts are local, deterministic, time-bounded, and inactive outside adopted repositories.

## Development

```bash
npm ci
npm test
npm pack --dry-run
```

The repository marketplace lives at `.agents/plugins/marketplace.json`; the repository root is also the plugin and npm package root.
