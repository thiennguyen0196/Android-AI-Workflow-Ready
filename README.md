# Android AI Workflow

A Codex-first plugin and CLI that adopts an existing Android repository without imposing a new architecture or silently replacing developer configuration.

## Install

Add this Git marketplace and install the plugin:

```bash
codex plugin marketplace add thiennguyen0196/Android-AI-Workflow-Ready
codex plugin add android-ai-workflow@android-ai-workflow
```

Then, from the Android repository to adopt:

```bash
npx @thiennguyen0196/android-ai-workflow@latest init --target codex
```

`init` can also propose marketplace/plugin registration when the plugin is not installed. All global and repository changes appear before the approval prompt.

## Preview, update, validate, and remove

```bash
npx @thiennguyen0196/android-ai-workflow@latest init --target codex --dry-run --no-ai
npx @thiennguyen0196/android-ai-workflow@latest update --dry-run
npx @thiennguyen0196/android-ai-workflow@latest validate
npx @thiennguyen0196/android-ai-workflow@latest uninstall --dry-run
```

The optional Codex analysis pass receives only redacted, bounded repository evidence and runs in a read-only ephemeral session. `--no-ai` keeps adoption fully deterministic. `--yes` approves the displayed setup only; it never approves a push, PR, issue, or GitHub Project write.

## Generated repository layer

The exact tree depends on scan evidence. A typical result contains:

```text
AGENTS.md                         managed section, preserving existing guidance
.android-ai/                     config, evidence model, report, ownership hashes
.codex/agents/                   four read-only Android specialists
docs/architecture/               overview, modules, navigation, and data flow
docs/references/                 stack, build/test, conventions, and GitHub workflow
scripts/verify-ai-change.mjs     affected-module verification without shell eval
scripts/verify-ai-change.sh      POSIX wrapper
```

Example proposal entries use unified diff form and identify external setup separately:

```diff
External setup (applied only after approval):
  - Register marketplace from thiennguyen0196/Android-AI-Workflow-Ready

--- /dev/null
+++ b/.android-ai/config.json
@@ -1,0 +1,1 @@
+{ ... user-editable settings ... }
```

## Workflows

The plugin bundles focused skills for repository bootstrap, feature implementation, bug fixes, refactoring, chores, documentation, code review, pull requests, and GitHub Project tasks. Repository skills are not copied; each workflow reads the generated evidence and references.

GitHub workflows prefer `github@openai-curated` and use local `git`/`gh` only for connector gaps. Review plugin hooks through `/hooks` and authenticate GitHub separately.

## Safety and ownership

- Discovery reads tracked or unignored text files and never invokes Gradle or project scripts.
- Claims are status-labeled as observed, inferred, recommended, or unknown with evidence IDs.
- Existing unowned file collisions stop as conflicts, even with `--yes`.
- Updates replace only unchanged managed content.
- Uninstall removes only unchanged owned files or the unchanged managed `AGENTS.md` section.
- Hook scripts are local, deterministic, time-bounded, and inactive outside adopted repositories.

## Development

```bash
npm ci
npm test
npm pack --dry-run
```

The repository marketplace lives at `.agents/plugins/marketplace.json`; the repository root is also the plugin and npm package root.
