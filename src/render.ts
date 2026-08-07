import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { AdoptionProfile, Finding, ModuleInfo, RepositoryModel, WorkflowConfig } from "./types.js";
import { stableStringify } from "./utils.js";
import { hasReleaseEvidence } from "./profile.js";

export const AGENTS_START = "<!-- android-ai-workflow:start -->";
export const AGENTS_END = "<!-- android-ai-workflow:end -->";
export const CONFIG_START = "# android-ai-workflow:config:start";
export const CONFIG_END = "# android-ai-workflow:config:end";

export interface RenderedFile {
  content: string;
  executable: boolean;
  userEditable: boolean;
}

export function defaultConfig(): WorkflowConfig {
  return {
    schemaVersion: 1,
    exclusions: [],
    protectedPaths: ["local.properties", "**/*.jks", "**/*.keystore", "**/google-services.json", "**/build/**", "**/generated/**"],
    analysis: { timeoutSeconds: 300 },
    integrations: { figma: false },
    verification: { timeoutSeconds: 300, fastChecks: [], fullChecks: [], moduleChecks: {} },
  };
}

export function normalizeConfig(value: unknown): WorkflowConfig {
  const fallback = defaultConfig();
  if (!value || typeof value !== "object") return fallback;
  const record = value as Record<string, unknown>;
  const analysis = object(record.analysis);
  const integrations = object(record.integrations);
  const verification = object(record.verification);
  return {
    schemaVersion: 1,
    exclusions: strings(record.exclusions),
    protectedPaths: strings(record.protectedPaths).length ? strings(record.protectedPaths) : fallback.protectedPaths,
    analysis: { timeoutSeconds: positiveNumber(analysis.timeoutSeconds, fallback.analysis.timeoutSeconds) },
    integrations: { figma: integrations.figma === true },
    verification: {
      timeoutSeconds: positiveNumber(verification.timeoutSeconds, fallback.verification.timeoutSeconds),
      fastChecks: strings(verification.fastChecks),
      fullChecks: strings(verification.fullChecks),
      moduleChecks: stringMap(verification.moduleChecks),
    },
  };
}

export function renderRepositoryFiles(model: RepositoryModel, config: WorkflowConfig, profile: AdoptionProfile, existingConfig: string | null): Map<string, RenderedFile> {
  const files = new Map<string, RenderedFile>();
  const add = (path: string, content: string, executable = false, userEditable = false): void => {
    files.set(path, { content: ensureNewline(content), executable, userEditable });
  };
  add(".android-ai/config.json", existingConfig ?? stableStringify(config), false, true);
  add(".android-ai/workflow.json", stableStringify(profile));
  add(".android-ai/repository-model.json", stableStringify(model));
  add(".android-ai/readiness-report.md", readinessReport(model));
  add("docs/architecture/overview.md", architectureOverview(model));
  add("docs/architecture/module-map.md", moduleMap(model));
  add("docs/architecture/navigation.md", navigation(model));
  add("docs/architecture/data-flow.md", dataFlow(model));
  add("docs/references/android-stack.md", stackReference(model));
  add("docs/references/build-and-test.md", buildReference(model));
  add("docs/references/repository-conventions.md", conventionsReference(model));
  add("docs/references/github-workflow.md", githubReference(model));
  add(".agents/references/git-strategy.md", gitStrategyReference(model, profile));
  add(".agents/references/project-management.md", projectManagementReference(profile));
  if (profile.selectedSkills.includes("release") && hasReleaseEvidence(model)) add(".agents/references/release.md", releaseReference(model));

  for (const name of profile.selectedAgents) {
    add(`.codex/agents/${name}.toml`, template(`agents/${name}.toml`));
  }
  for (const name of profile.selectedSkills) add(`.agents/skills/${name}/SKILL.md`, template(`skills/${name}/SKILL.md`));
  add(".codex/hooks/check-project-tools.mjs", template("hooks/check-project-tools.mjs"), true);
  add("scripts/verify-ai-change.mjs", template("scripts/verify-ai-change.mjs"), true);
  add("scripts/verify-ai-change.sh", template("scripts/verify-ai-change.sh"), true);
  return files;
}

export function renderAgentsSection(model: RepositoryModel, profile: AdoptionProfile): string {
  const moduleSummary = model.modules.map((module) => `${module.name} (${module.type})`).join(", ") || "unknown";
  const commands = model.ci.gradleCommands.length ? model.ci.gradleCommands.map((command) => `  - \`${command}\``).join("\n") : "  - No repository-proven verification command was found; configure `.android-ai/config.json` before claiming checks passed.";
  const gitRule = profile.gitStrategy === "accepted"
    ? "Follow the confirmed topic-base, branch, ticket, commit, PR-base, template, merge, and release rules in `.agents/references/git-strategy.md`."
    : "Treat `.agents/references/git-strategy.md` as a proposed policy; obtain developer confirmation before creating a branch or commit.";
  const pmRule = profile.projectManagement.provider === "none"
    ? "No project-management system is configured. Do not create or update external work items."
    : `Use the ${profile.projectManagement.provider} connector-first workflow in \`.agents/references/project-management.md\`; external mutations still require explicit approval.`;
  const testWriterRule = profile.selectedAgents.includes("test-writer")
    ? "The `test-writer` agent may edit only test sources and hands its patch to the main agent for review."
    : "Use the main agent for test edits because no write-capable test agent is selected.";
  const writeAgents = [profile.selectedAgents.includes("android-implementer") ? "`android-implementer` within the approved production plan" : "", profile.selectedAgents.includes("test-writer") ? "`test-writer` within test sources" : ""].filter(Boolean);
  const agentMode = writeAgents.length ? `Agents are read-only except ${writeAgents.join(" and ")}.` : "Selected agents are advisory and read-only.";
  return `${AGENTS_START}
## Android AI workflow

Generated by android-ai-workflow ${model.packageVersion} from evidence in [the repository model](.android-ai/repository-model.json).

Modules: ${moduleSummary}

### Architecture rules

- Read [architecture](docs/architecture/overview.md), [module map](docs/architecture/module-map.md), and [navigation](docs/architecture/navigation.md) before changing related code.
- Preserve observed module boundaries, state flow, naming, and UI patterns. Do not impose an architecture that repository evidence does not support.
- Ask before changing public contracts or dependency direction.

### Testing rules

- Run targeted verification through \`node scripts/verify-ai-change.mjs\`; do not claim unavailable emulator or device checks ran.
- Add tests in the existing source set and style. ${testWriterRule}
- Establish a green targeted baseline before refactors and risk-sensitive changes. Map every acceptance criterion to an automated test or explicit manual check.

### Planning and delivery rules

- At the start of each top-level skill, ask the developer to choose native \`Fast\` or \`Standard\` speed and confirm the app control or \`/fast on|off\`; nested skills inherit that choice. Keep the pinned Sol planning/review and Terra implementation/exploration models.
- Feature, fix, and refactor work starts with \`brainstorm-android-task\`: inspect the full task context, repository flow, and relevant history, then clarify missing criteria and corner cases in short question rounds before planning. Visualize complex flows with the smallest useful Mermaid diagram.
- The read-only \`android-planner\` must produce a decision-complete plan. Display it and ask whether to save \`docs/ai/plans/YYYY-MM-DD-<task-id>-<slug>.md\` with \`Status: Draft\`; if declined, keep the plan in chat and create no file.
- After explicit approval, mark a saved plan \`Status: Approved\` and prepare a compliant branch without absorbing unrelated changes. Optional plan files are user-owned and must survive workflow update or uninstall.
- Give only the approved chat or saved-file plan to \`android-implementer\`. Material drift requires a displayed delta and renewed approval; return a saved plan to \`Status: Draft\` until approved again.
- TDD is opt-in and recorded in the plan. When selected, preserve observed red-to-green evidence; otherwise add the smallest useful coverage. The main agent inspects the final diff and runs fresh targeted checks plus \`verify-ai-change\` before any completion or PR claim.

### Security and dependency rules

- Never read, persist, or print secrets. Do not edit generated, vendored, keystore, signing, credential, or build-output paths.
- Ask before adding or upgrading dependencies. Prefer existing catalog and convention-plugin patterns; verify compatibility and licensing where the repository documents them.
- Ask before changing public contracts, persistence schemas, serialization formats, generated-file policy, or performing any external write. Disclose when device or emulator verification is unavailable.

### Git and project-management rules

- ${gitRule}
- ${pmRule}
- Treat pushes, pull requests, releases, and work-item changes as external writes: show the exact action and obtain explicit approval immediately before it.

### Skills and agents

- Selected skills: ${profile.selectedSkills.map((name) => `\`${name}\``).join(", ") || "none"}. Use the narrowest applicable skill from \`.agents/skills\`.
- Selected agents: ${profile.selectedAgents.map((name) => `\`${name}\``).join(", ") || "none"}. ${agentMode}
- The main agent owns branch preparation, tracked-plan persistence, diff inspection, production integration, fresh verification claims, and final decisions.

Repository-proven commands:
${commands}
${AGENTS_END}`;
}

export function renderConfigSection(featuresAlreadyEnabled = false): string {
  return `${CONFIG_START}

${featuresAlreadyEnabled ? "" : "[features]\nhooks = true\n\n"}[[hooks.SessionStart]]
matcher = "startup|resume|clear|compact"

[[hooks.SessionStart.hooks]]
type = "command"
command = 'node .codex/hooks/check-project-tools.mjs session-start'
timeout = 10
statusMessage = "Checking project-management tools"

[[hooks.PreToolUse]]
matcher = "^Bash$|^Shell$|^exec_command$"

[[hooks.PreToolUse.hooks]]
type = "command"
command = 'node .codex/hooks/check-project-tools.mjs pre-tool-use'
timeout = 10
statusMessage = "Checking fallback credentials"

${CONFIG_END}`;
}

export function renderModuleAgentsSections(model: RepositoryModel): Map<string, string> {
  const sections = new Map<string, string>();
  if (model.modules.length < 2) return sections;
  for (const module of model.modules) {
    if (!module.languages.length && !module.ui.length && module.type !== "dynamic-feature") continue;
    if (!model.modules.some((other) => other.name !== module.name && moduleGuidanceSignature(other) !== moduleGuidanceSignature(module))) continue;
    const depth = module.path.split("/").filter(Boolean).length;
    const rootPrefix = "../".repeat(depth);
    const evidence = module.evidenceIds.length ? module.evidenceIds.join(", ") : "none";
    sections.set(`${module.path}/AGENTS.md`, `${AGENTS_START}
## Android AI workflow — ${module.name}

Observed module evidence is recorded in [the repository model](${rootPrefix}.android-ai/repository-model.json) and [module map](${rootPrefix}docs/architecture/module-map.md).

- Type: ${module.type}; languages: ${module.languages.join(", ") || "Unknown"}; UI: ${module.ui.join(", ") || "Unknown"}; evidence: ${evidence}.
- Project dependencies: ${module.dependencies.join(", ") || "none observed"}.
- Follow the root \`AGENTS.md\`. Apply these module facts only within \`${module.path}/\`; do not generalize them to sibling modules.
- Run repository-configured verification from the repository root with \`node scripts/verify-ai-change.mjs\`.
${AGENTS_END}`);
  }
  return sections;
}

function moduleGuidanceSignature(module: ModuleInfo): string {
  return `${module.type === "dynamic-feature" ? module.type : "standard"}|${module.languages.join(",")}|${module.ui.join(",")}`;
}

function readinessReport(model: RepositoryModel): string {
  return `# Android AI readiness report

Generator: android-ai-workflow ${model.packageVersion}  
Input digest: \`${model.repository.inputDigest}\`

## Summary

- Gradle modules: ${model.modules.length}
- Evidence records: ${model.evidence.length}
- Feature findings: ${model.features.length}
- Navigation destinations: ${model.navigation.nodes.length}
- Entry-point findings: ${model.android.entryPoints.length}
- Representative source packages: ${model.android.representativeSourcePackages.length}
- CI files: ${model.ci.files.length}
- Android manifests: ${model.android.manifestFiles.length}
- Existing AI files: ${model.existingAiFiles.length}

## Architecture

${findings(model.architecture)}

## Stack

${findings(model.stack)}

## Features

${findings(model.features)}

## Navigation

${findings(model.navigation.approach)}

## Entry points and source packages

${findings([...model.android.entryPoints, ...model.android.representativeSourcePackages])}

## Tests and quality

${findings([...model.tests, ...model.quality])}

## Codex-assisted analysis

${model.analysis.length ? model.analysis.map((claim) => `- **${label(claim.status)}** ${claim.category}: ${claim.summary} (${claim.evidenceIds.join(", ") || "no evidence"})`).join("\n") : model.analysisStatus === "accepted" ? "- Completed; no additional evidence-backed claims were returned." : "- Not run or unavailable; deterministic scanner output was used."}

## Warnings

${model.warnings.length ? model.warnings.map((warning) => `- ${warning}`).join("\n") : "- None."}

## Evidence

${model.evidence.map((item) => `- \`${item.id}\` — \`${item.path}\` via ${item.detector}`).join("\n")}
`;
}

function architectureOverview(model: RepositoryModel): string {
  return `# Architecture overview

Generator: android-ai-workflow ${model.packageVersion} · Input \`${model.repository.inputDigest}\`

${findings(model.architecture)}

Entry points:

${findings(model.android.entryPoints)}

Unknown or inferred labels are intentionally not promoted to repository rules. See [module map](module-map.md) and [data flow](data-flow.md).
`;
}

function moduleMap(model: RepositoryModel): string {
  const rows = model.modules.map((module) => `| \`${module.name}\` | ${module.type} | \`${module.path}\` | ${module.dependencies.map((item) => `\`${item}\``).join(", ") || "—"} | ${module.languages.join(", ") || "Unknown"} | ${module.ui.join(", ") || "Unknown"} |`).join("\n");
  const edges = model.modules.flatMap((module) => module.dependencies.map((dependency) => `    "${escapeMermaid(module.name)}" --> "${escapeMermaid(dependency)}"`));
  return `# Module map

Generator: android-ai-workflow ${model.packageVersion} · Input \`${model.repository.inputDigest}\`

| Module | Type | Path | Project dependencies | Languages | UI |
| --- | --- | --- | --- | --- | --- |
${rows || "| — | — | — | — | — | — |"}

\`\`\`mermaid
flowchart LR
${edges.length ? edges.join("\n") : "    unknown[\"No project dependency edges observed\"]"}
\`\`\`
`;
}

function navigation(model: RepositoryModel): string {
  const nodes = model.navigation.nodes.map((node) => `    "${escapeMermaid(node.id)}"["${escapeMermaid(node.id)} (${escapeMermaid(node.kind)})"]`);
  const edges = model.navigation.edges.map((edge) => `    "${escapeMermaid(edge.from)}" --> "${escapeMermaid(edge.to)}"`);
  return `# Navigation graph

Generator: android-ai-workflow ${model.packageVersion} · Input \`${model.repository.inputDigest}\`

${findings(model.navigation.approach)}

\`\`\`mermaid
flowchart TD
${[...nodes, ...edges].length ? [...nodes, ...edges].join("\n") : "    unknown[\"No supported navigation graph observed\"]"}
\`\`\`

Static navigation detection is incomplete for dynamically constructed routes; absent edges remain unknown.
`;
}

function dataFlow(model: RepositoryModel): string {
  return `# Data and state flow

Generator: android-ai-workflow ${model.packageVersion} · Input \`${model.repository.inputDigest}\`

${findings(model.architecture)}

Technology evidence:

${findings(model.stack)}

Only flows directly represented by evidence or validated Codex inference should be added here. Do not derive repository-wide direction from one class or dependency.
`;
}

function stackReference(model: RepositoryModel): string {
  return `# Android stack

Generator: android-ai-workflow ${model.packageVersion} · Input \`${model.repository.inputDigest}\`

${findings(model.stack)}

No unobserved library is a repository requirement.
`;
}

function buildReference(model: RepositoryModel): string {
  return `# Build and test

Generator: android-ai-workflow ${model.packageVersion} · Input \`${model.repository.inputDigest}\`

- Settings: ${inlinePaths(model.gradle.settingsFiles)}
- Build files: ${model.gradle.buildFiles.length}
- Version catalogs: ${inlinePaths(model.gradle.versionCatalogs)}
- Gradle properties: ${inlinePaths(model.gradle.propertiesFiles)}
- Convention plugins: ${inlinePaths(model.gradle.conventionPlugins)}
- Android manifests: ${inlinePaths(model.android.manifestFiles)}
- Build types: ${model.android.buildTypes.length ? model.android.buildTypes.map((item) => `\`${item}\``).join(", ") : "Unknown"}
- Product flavors: ${model.android.productFlavors.length ? model.android.productFlavors.map((item) => `\`${item}\``).join(", ") : "Unknown"}
- Entry points: ${findingsInline(model.android.entryPoints)}
- CI: ${inlinePaths(model.ci.files)}

## Repository-proven Gradle commands

${model.ci.gradleCommands.length ? model.ci.gradleCommands.map((command) => `- \`${command}\``).join("\n") : "- Unknown. Add verified commands to `.android-ai/config.json`; the generated verifier will not invent tasks."}

## Test and quality tooling

${findings([...model.tests, ...model.quality])}

Run \`node scripts/verify-ai-change.mjs --list\` to see affected modules and selected commands. Instrumentation or emulator tests require a suitable device and are never started merely by scanning.
`;
}

function conventionsReference(model: RepositoryModel): string {
  return `# Repository conventions

Generator: android-ai-workflow ${model.packageVersion} · Input \`${model.repository.inputDigest}\`

- Languages by module are recorded in [the module map](../architecture/module-map.md).
- Architecture claims remain status-labeled in [the overview](../architecture/overview.md).
- Existing AI configuration: ${inlinePaths(model.existingAiFiles)}
- Representative source packages: ${findingsInline(model.android.representativeSourcePackages)}
- Excluded paths: ${model.excludedPaths.map((path) => `\`${path}\``).join(", ")}

Preserve naming, packaging, error handling, state management, and integration patterns only after observing representative repository examples.
`;
}

function githubReference(model: RepositoryModel): string {
  return `# GitHub workflow

Generator: android-ai-workflow ${model.packageVersion} · Input \`${model.repository.inputDigest}\`

- Prefer the authenticated \`github@openai-curated\` connector for repository, issue, and pull-request operations.
- Use local \`git\` and \`gh\` only for connector gaps such as current-branch publishing, Actions logs, and GitHub Projects GraphQL fields.
- Show repository, branch/item, title, body, labels, assignees, project, and field mutations before requesting approval.
- Never push, create a PR/issue, or mutate a Project from an implied request.
- Run the generated verifier before PR creation. Disclose failed checks and require a matching verification digest for an explicitly approved bypass.
- Pull-request templates: ${inlinePaths(model.git.pullRequest.templatePaths)}
- Contribution/workflow guidance: ${inlinePaths(model.git.pullRequest.contributionGuides)}
- When multiple templates apply, require the developer to choose. Preserve every selected heading, checklist, and required section; use justified \`N/A\` values rather than deleting sections.
- If no template exists, use the embedded standard body in the repository-local \`create-pr\` skill.

Detected CI: ${inlinePaths(model.ci.files)}
`;
}

function gitStrategyReference(model: RepositoryModel, profile: AdoptionProfile): string {
  const mode = profile.gitStrategy === "accepted" ? "Accepted repository rules" : "Proposed facts — developer confirmation required";
  const rule = (label: string, value: Finding<string>): string => `- ${label}: ${value.value ? `\`${value.value}\`` : "Unknown"} (${value.status}${value.confidence === null ? "" : `, confidence ${value.confidence}`})${value.reasoning ? ` — ${value.reasoning}` : ""}`;
  const detectedJira = model.git.ticketPatterns.map((item) => item.value).find((value) => value && /^[A-Z][A-Z0-9]+-<number>$/.test(value));
  const jiraKey = profile.projectManagement.provider === "jira" ? profile.projectManagement.projectKey : detectedJira?.replace(/-<number>$/, "") ?? null;
  const githubIssues = profile.projectManagement.provider === "github-projects" || model.git.ticketPatterns.some((item) => item.value === "#<issue-number>");
  const featureBranch = jiraKey ? `feat/${jiraKey}-123-short-slug` : githubIssues ? "feat/issue-123-short-slug" : "feat/<task-id>-short-slug";
  const fixBranch = jiraKey ? `fix/${jiraKey}-123-short-slug` : githubIssues ? "fix/issue-123-short-slug" : "fix/<task-id>-short-slug";
  const featureCommit = jiraKey ? `feat(${jiraKey}-123): short description` : githubIssues ? "feat: short description (#123)" : "feat(<task-id>): short description";
  const fixCommit = jiraKey ? `fix(${jiraKey}-123): short description` : githubIssues ? "fix: short description (#123)" : "fix(<task-id>): short description";
  const topicBase = model.git.topicBranchBase.value ?? model.git.defaultBranch.value ?? "<developer-confirmed-base>";
  const releaseBase = model.git.defaultBranch.value ?? topicBase;
  const conventions = model.git.branchConventions.length
    ? model.git.branchConventions.map((item) => `- ${item.kind}: \`${item.prefix}<task-id>-<slug>\` (examples: ${item.examples.map((example) => `\`${example}\``).join(", ") || "none retained"})`).join("\n")
    : "- No repository-specific topic prefixes were proven; use the standard policy below.";
  const conflicts = model.git.pullRequest.conflicts.length ? model.git.pullRequest.conflicts.map((item) => `- ${item}`).join("\n") : "- None detected.";
  return `# Git strategy

Generator: android-ai-workflow ${model.packageVersion} · ${mode}

The scanner inspected repository guidance, local refs/remotes/tags, bounded first-parent histories, and the latest ${model.git.analyzedCommits} commits. It did not fetch. Evidence precedence is: explicit developer/base override; developer-owned root \`AGENTS.md\`; contribution/workflow documentation; first-parent merge evidence; refs and bounded commit history; standard fallback.

${rule("Default branch", model.git.defaultBranch)}
${rule("Integration branch", model.git.integrationBranch)}
${rule("Topic and PR base", model.git.topicBranchBase)}
${rule("Commit style", model.git.commitStyle)}
${rule("Merge flow", model.git.mergeFlow)}
- Branch ticket rule: ${model.git.ticketConvention.branch.value} (${model.git.ticketConvention.branch.status})
- Commit ticket rule: ${model.git.ticketConvention.commit.value} (${model.git.ticketConvention.commit.status})
- Ticket references: ${model.git.ticketPatterns.map((item) => `\`${item.value}\``).join(", ") || "none observed"}
- Release tags: ${model.git.release.tags.map((item) => `\`${item}\``).join(", ") || "None observed"}
- Release branches: ${model.git.release.branches.map((item) => `\`${item}\``).join(", ") || "None observed"}
- Contribution/workflow documents: ${inlinePaths(model.git.pullRequest.contributionGuides)}
- Pull-request templates: ${inlinePaths(model.git.pullRequest.templatePaths)}

## Observed branch conventions

${conventions}

## ${profile.gitStrategy === "accepted" ? "Accepted" : "Proposed"} exact policy

- Create feature, fix, refactor, and chore topic branches only after plan approval, from \`${topicBase}\`. The pull request targets \`${topicBase}\` unless the developer explicitly overrides it.
- JIRA feature/fix examples: \`${featureBranch}\`, \`${fixBranch}\`. GitHub issue work uses \`feat/issue-123-short-slug\` or \`fix/issue-123-short-slug\`.
- Taskless chores use \`chore/short-slug\`. Refactors use \`refactor/<task-id>-short-slug\` when an ID exists.
- JIRA commit examples: \`${featureCommit}\`, \`${fixCommit}\`. GitHub issue commits use \`feat: short description (#123)\` or \`fix: short description (#123)\`.
- Feature or fix work without a task ID stops for an ID or an explicit one-task waiver. Validate every new commit before publication.
- Release and hotfix work may branch from \`${releaseBase}\` only when repository release guidance or explicit developer direction supports it; never infer a release mutation from topic-branch rules.
- If one PR template applies, preserve every heading, checklist, and required section. If several apply, require a choice. If none exists, use the standard body embedded in \`create-pr\`.
- Never absorb unrelated working-tree changes, rewrite published history automatically, or publish without showing the exact branch/base/task/commit/template result.

## Conflicting evidence

${conflicts}

${profile.gitStrategy === "accepted" ? "The displayed exact policy was accepted during workflow configuration and is authoritative until the developer changes it." : "This exact policy is a proposal, not authority. Confirm it before creating a branch or commit; keep any conflict visible during confirmation."}
`;
}

function projectManagementReference(profile: AdoptionProfile): string {
  const pm = profile.projectManagement;
  if (pm.provider === "none") return `# Project management

No project-management provider is configured. Do not infer a board or create external tasks. Re-run \`android-ai update --configure\` to select JIRA or issue-backed GitHub Projects.
`;
  const providerName = pm.provider === "jira" ? "JIRA" : "GitHub Projects";
  const taskFormat = pm.provider === "jira"
    ? `Use project key \`${pm.projectKey}\` and preserve the board's observed issue types, fields, and workflow.`
    : "Create an issue first, then add that issue to the configured GitHub Project; do not create draft-only project items.";
  const fallback = pm.provider === "jira"
    ? `If the connector cannot perform an operation, a raw fallback requires the environment variable named \`${pm.jiraTokenEnvironmentVariable}\`. Never print or persist its value.`
    : "If the connector cannot perform an operation, the `gh` fallback requires `gh auth status` to pass.";
  return `# Project management

- Provider: ${providerName}
- Board: ${pm.boardUrl ? `[configured board](${pm.boardUrl})` : "Missing"}
- Connector: \`${pm.connector}\`
- Task convention: ${taskFormat}
- Connector first: install and authenticate the connector outside this repository. Do not silently install it.
- Fallback: ${fallback}
- External writes require the developer to approve the exact issue, task, field, or status mutation immediately before execution.
`;
}

function releaseReference(model: RepositoryModel): string {
  return `# Release evidence

This reference exists because the \`release\` skill was selected and local release evidence was found.

- Tag pattern: ${model.git.release.tagPattern.value ? `\`${model.git.release.tagPattern.value}\`` : "Unknown"}
- Recent matching tags: ${model.git.release.tags.map((tag) => `\`${tag}\``).join(", ") || "None"}
- Release branches: ${model.git.release.branches.map((branch) => `\`${branch}\``).join(", ") || "None"}

Use this as evidence, not permission to publish. Verify repository release automation and obtain explicit approval before any tag, artifact, or release mutation.
`;
}

function findings(values: Array<Finding<string>>): string {
  return values.length ? values.map((item) => `- **${label(item.status)}** ${item.value ?? "Unknown"}${item.evidenceIds.length ? ` — evidence: ${item.evidenceIds.join(", ")}` : ""}${item.reasoning ? ` — ${item.reasoning}` : ""}`).join("\n") : "- **Unknown** No evidence available.";
}

function findingsInline(values: Array<Finding<string>>): string {
  return values.length ? values.map((item) => `**${label(item.status)}** ${item.value ?? "Unknown"}`).join(", ") : "**Unknown** Unknown";
}

function label(status: string): string {
  return status.charAt(0).toUpperCase() + status.slice(1);
}

function inlinePaths(paths: string[]): string {
  return paths.length ? paths.map((path) => `\`${path}\``).join(", ") : "Unknown";
}

function template(relativePath: string): string {
  const pluginRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  return readFileSync(resolve(pluginRoot, "templates", relativePath), "utf8");
}

function ensureNewline(value: string): string {
  return value.endsWith("\n") ? value : `${value}\n`;
}

function escapeMermaid(value: string): string {
  return value.replaceAll('"', "'").replace(/[\r\n]/g, " ");
}

function object(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function strings(value: unknown): string[] {
  return Array.isArray(value) ? [...new Set(value.filter((item): item is string => typeof item === "string" && item.trim().length > 0).map((item) => item.trim()))].sort() : [];
}

function positiveNumber(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : fallback;
}

function stringMap(value: unknown): Record<string, string[]> {
  const record = object(value);
  const result: Record<string, string[]> = {};
  for (const [key, value] of Object.entries(record)) {
    const commands = strings(value);
    if (commands.length) result[key] = commands;
  }
  return result;
}
