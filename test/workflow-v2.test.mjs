import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { applyChangePlan, buildChangePlan, buildUninstallPlan } from "../dist/lifecycle.js";
import { defaultProfile, normalizeProfile, profileFor, SKILL_NAMES, validateProfile } from "../dist/profile.js";
import { defaultConfig } from "../dist/render.js";
import { scanRepository } from "../dist/scanner.js";

const here = dirname(fileURLToPath(import.meta.url));
const fixtureRoot = resolve(here, "fixtures");
const cli = resolve(here, "../dist/cli.js");

test("bounded local git analysis proposes branch, ticket, commit, merge, and release facts", () => {
  const root = fixture();
  try {
    commit(root, "feat(MOB-101): initial Android app");
    for (const [index, subject] of ["fix(MOB-102): correct state", "test: cover state", "refactor: simplify flow", "docs: explain setup"].entries()) {
      writeFileSync(resolve(root, `history-${index}.txt`), `${subject}\n`);
      commit(root, subject);
    }
    git(root, "checkout", "-qb", "pr/MOB-104-review");
    writeFileSync(resolve(root, "review.txt"), "reviewed\n");
    commit(root, "feat(MOB-104): add reviewed change");
    git(root, "checkout", "-q", "main");
    git(root, "-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid", "merge", "--no-ff", "-qm", "Merge pull request #104 from pr/MOB-104-review", "pr/MOB-104-review");
    git(root, "branch", "develop");
    git(root, "branch", "feat/MOB-103-profile");
    git(root, "branch", "release/1.2.3");
    git(root, "tag", "v1.2.3");
    git(root, "remote", "add", "origin", "git@github.com:example/android-app.git");
    git(root, "update-ref", "refs/remotes/origin/main", "HEAD");
    git(root, "symbolic-ref", "refs/remotes/origin/HEAD", "refs/remotes/origin/main");

    const model = scanRepository(root, defaultConfig());
    assert.ok(model.git.analyzedCommits <= 200);
    assert.equal(model.git.defaultBranch.value, "main");
    assert.equal(model.git.integrationBranch.value, "develop");
    assert.equal(model.git.hasGithubRemote, true);
    assert.ok(model.git.branchPrefixes.some((item) => item.value === "feat/"));
    assert.ok(model.git.ticketPatterns.some((item) => item.value === "MOB-<number>"));
    assert.equal(model.git.commitStyle.value, "Conventional Commits");
    assert.equal(model.git.mergeFlow.value, "GitHub pull-request merge commits");
    assert.equal(model.git.release.tagPattern.value, "v<major>.<minor>.<patch>");
    assert.ok(model.git.release.branches.includes("release/1.2.3"));
    assert.ok(model.evidence.some((item) => item.path === "git:log"));
    assert.ok(defaultProfile(model).selectedSkills.includes("create-pr"));
    const releaseProfile = profileFor(model, { provider: "none", boardUrl: null, projectKey: null, skills: ["release"], agents: [], gitStrategy: "facts-only" });
    assert.ok(buildChangePlan(root, model, defaultConfig(), releaseProfile).changes.some((change) => change.path === ".agents/references/release.md"));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("low-confidence git history remains facts-only and does not invent a commit rule", () => {
  const root = fixture();
  try {
    commit(root, "misc changes");
    const model = scanRepository(root, defaultConfig());
    assert.equal(model.git.commitStyle.status, "unknown");
    const profile = defaultProfile(model);
    assert.equal(profile.gitStrategy, "facts-only");
    assert.deepEqual(profile.selectedAgents, ["android-implementer", "android-planner", "critic-reviewer", "repo-explorer", "test-writer"]);
    assert.ok(profile.selectedSkills.includes("brainstorm-android-task"));
    assert.equal(profile.selectedSkills.includes("create-pr"), false);
    applyChangePlan(root, buildChangePlan(root, model, defaultConfig(), profile));
    assert.match(readFileSync(resolve(root, ".agents/references/git-strategy.md"), "utf8"), /developer confirmation required/);
    assert.match(readFileSync(resolve(root, "AGENTS.md"), "utf8"), /proposed policy/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("convention plugin aliases and type-safe project accessors model Android modules", () => {
  const root = fixture("version-catalog");
  try {
    writeFileSync(resolve(root, "gradle/libs.versions.toml"), `[versions]\nagp = "8.7.0"\n[plugins]\nandroid-application = { id = "com.android.application", version.ref = "agp" }\nsample-android-library-compose = { id = "sample.project.convention", version = "1" }\n`);
    writeFileSync(resolve(root, "build-logic/build.gradle.kts"), `plugins { \`kotlin-dsl\` }\ngradlePlugin { plugins { create("androidLibrary") { id = "sample.project.convention"; implementationClass = "fixture.AndroidLibraryConventionPlugin" } } }\n`);
    mkdirSync(resolve(root, "build-logic/src/main/kotlin/fixture"), { recursive: true });
    writeFileSync(resolve(root, "build-logic/src/main/kotlin/fixture/AndroidLibraryConventionPlugin.kt"), `package fixture\nclass AndroidLibraryConventionPlugin { fun apply() { pluginManager.apply("com.android.library") } }\n`);
    writeFileSync(resolve(root, "settings.gradle.kts"), `${readFileSync(resolve(root, "settings.gradle.kts"), "utf8")}\ninclude(":core:data-store")\n`);
    writeFileSync(resolve(root, "app/build.gradle.kts"), `${readFileSync(resolve(root, "app/build.gradle.kts"), "utf8")}\ndependencies { implementation(projects.core.dataStore) }\n`);
    mkdirSync(resolve(root, "core/data-store/src/main"), { recursive: true });
    writeFileSync(resolve(root, "core/data-store/build.gradle.kts"), `plugins { alias(libs.plugins.sample.android.library.compose) }\nandroid { namespace = "fixture.data" }\n`);
    writeFileSync(resolve(root, "core/data-store/src/main/AndroidManifest.xml"), "<manifest />\n");
    const model = scanRepository(root, defaultConfig());
    assert.equal(model.modules.find((item) => item.name === ":core:data-store")?.type, "library");
    assert.ok(model.modules.find((item) => item.name === ":app")?.dependencies.includes(":core:data-store"));
    assert.ok(!model.modules.some((item) => item.name.startsWith(":build-logic")));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("profiles enforce provider, solver-flow, GitHub origin, release evidence, and team-review dependencies", () => {
  const root = fixture();
  try {
    const model = scanRepository(root, defaultConfig());
    const normalized = normalizeProfile({ schemaVersion: 1, projectManagement: { provider: "jira", boardUrl: " https://example.atlassian.net/projects/mob ", projectKey: "mob" }, selectedSkills: ["create-jira", "unknown"], selectedAgents: ["repo-explorer", "unknown"], gitStrategy: "accepted" }, model);
    assert.equal(normalized.projectManagement.projectKey, "MOB");
    assert.deepEqual(normalized.selectedSkills, ["create-jira"]);
    assert.deepEqual(normalized.requiredConnectors, ["atlassian-rovo@openai-curated-remote"]);
    const jiraMismatch = profileFor(model, { provider: "none", boardUrl: null, projectKey: null, skills: ["create-jira"], agents: [], gitStrategy: "facts-only" });
    assert.match(validateProfile(jiraMismatch, model).join("\n"), /require JIRA/);
    const githubMismatch = profileFor(model, { provider: "github-projects", boardUrl: "https://github.com/orgs/example/projects/1", projectKey: null, skills: ["create-github-task"], agents: [], gitStrategy: "facts-only" });
    assert.match(validateProfile(githubMismatch, model).join("\n"), /GitHub remote/);
    const reviewMismatch = profileFor(model, { provider: "none", boardUrl: null, projectKey: null, skills: ["team-review"], agents: ["repo-explorer"], gitStrategy: "facts-only" });
    assert.match(validateProfile(reviewMismatch, model).join("\n"), /critic-reviewer/);
    assert.match(validateProfile(reviewMismatch, model).join("\n"), /test-writer/);
    const releaseMismatch = profileFor(model, { provider: "none", boardUrl: null, projectKey: null, skills: ["release"], agents: [], gitStrategy: "facts-only" });
    assert.match(validateProfile(releaseMismatch, model).join("\n"), /release-tag or release-branch evidence/);
    for (const [solver, provider, boardUrl, projectKey] of [
      ["solve-jira", "jira", "https://example.atlassian.net/projects/MOB", "MOB"],
      ["solve-github-task", "github-projects", "https://github.com/orgs/example/projects/1", null],
    ]) {
      const solverMismatch = profileFor(model, { provider, boardUrl, projectKey, skills: [solver], agents: [], gitStrategy: "facts-only" });
      assert.match(validateProfile(solverMismatch, model).join("\n"), new RegExp(`${solver} requires repository-local development flows: fix-bug-flow, new-feature-flow, refactor-flow`));
    }
    const standaloneTodoScan = profileFor(model, { provider: "none", boardUrl: null, projectKey: null, skills: ["todo-scan"], agents: [], gitStrategy: "facts-only" });
    assert.deepEqual(validateProfile(standaloneTodoScan, model), []);
    const noAgentFlows = profileFor(model, { provider: "none", boardUrl: null, projectKey: null, skills: ["fix-bug-flow", "new-feature-flow", "refactor-flow"], agents: [], gitStrategy: "facts-only" });
    assert.match(validateProfile(noAgentFlows, model).join("\n"), /brainstorm-android-task/);
    assert.match(validateProfile(noAgentFlows, model).join("\n"), /android-planner/);
    assert.match(validateProfile(noAgentFlows, model).join("\n"), /android-implementer/);
    const migrated = normalizeProfile({ schemaVersion: 1, projectManagement: { provider: "none" }, selectedSkills: ["fix-bug-flow"], selectedAgents: [], gitStrategy: "facts-only" }, model);
    assert.equal(migrated.schemaVersion, 2);
    assert.ok(migrated.selectedSkills.includes("brainstorm-android-task"));
    assert.ok(migrated.selectedAgents.includes("android-planner"));
    assert.ok(migrated.selectedAgents.includes("android-implementer"));
    assert.deepEqual(validateProfile(migrated, model), []);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("generation contains only selected skills and agents and accepted git rules", () => {
  const root = fixture();
  try {
    git(root, "remote", "add", "origin", "https://github.com/example/android.git");
    const model = scanRepository(root, defaultConfig());
    const profile = profileFor(model, {
      provider: "github-projects",
      boardUrl: "https://github.com/orgs/example/projects/1",
      projectKey: null,
      skills: ["brainstorm-android-task", "create-github-task", "fix-bug-flow", "new-feature-flow", "refactor-flow", "solve-github-task", "team-review"],
      agents: ["android-implementer", "android-planner", "critic-reviewer", "test-writer"],
      gitStrategy: "accepted",
    });
    const plan = buildChangePlan(root, model, defaultConfig(), profile);
    assert.deepEqual(plan.conflicts, []);
    applyChangePlan(root, plan);
    assert.deepEqual(readdirSync(resolve(root, ".agents/skills")).sort(), ["brainstorm-android-task", "create-github-task", "fix-bug-flow", "new-feature-flow", "refactor-flow", "solve-github-task", "team-review"]);
    for (const name of profile.selectedSkills) {
      const content = readFileSync(resolve(root, `.agents/skills/${name}/SKILL.md`), "utf8");
      for (const reference of [...content.matchAll(/\$([a-z][a-z0-9-]+)/g)].map((match) => match[1])) {
        assert.equal(existsSync(resolve(root, `.agents/skills/${reference}/SKILL.md`)), true, `${name} references missing ${reference}`);
      }
    }
    assert.deepEqual(readdirSync(resolve(root, ".codex/agents")).sort(), ["android-implementer.toml", "android-planner.toml", "critic-reviewer.toml", "test-writer.toml"]);
    assert.match(readFileSync(resolve(root, ".codex/agents/test-writer.toml"), "utf8"), /sandbox_mode = "workspace-write"[\s\S]*src\/test/);
    assert.match(readFileSync(resolve(root, ".codex/agents/critic-reviewer.toml"), "utf8"), /sandbox_mode = "read-only"/);
    const agents = readFileSync(resolve(root, "AGENTS.md"), "utf8");
    assert.match(agents, /confirmed topic-base, branch, ticket, commit, PR-base, template, merge, and release rules/);
    assert.match(agents, /top-level skill[\s\S]*`Fast` or `Standard`[\s\S]*nested skills inherit/);
    assert.match(agents, /Status: Draft[\s\S]*if declined, keep the plan in chat and create no file[\s\S]*mark a saved plan `Status: Approved`/i);
    assert.equal(existsSync(resolve(root, ".agents/references/release.md")), false);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("git guidance precedence resolves develop flow and surfaces PR-template conflicts", () => {
  const root = fixture();
  try {
    commit(root, "chore: initial app");
    git(root, "checkout", "-qb", "develop");
    writeFileSync(resolve(root, "AGENTS.md"), "# Development\n\nAlways branch from `develop`. Pull requests target `develop`.\n");
    writeFileSync(resolve(root, "CONTRIBUTING.md"), "Create a topic branch from where to base the contribution. This is usually main.\nSubmit a pull request to example/android.\n");
    mkdirSync(resolve(root, ".github/pull_request_template"), { recursive: true });
    mkdirSync(resolve(root, "docs"), { recursive: true });
    writeFileSync(resolve(root, ".github/PULL_REQUEST_TEMPLATE.md"), "## Summary\n");
    writeFileSync(resolve(root, "docs/PULL_REQUEST_TEMPLATE.md"), "## Verification\n");
    writeFileSync(resolve(root, ".github/pull_request_template/bug.md"), "## Reproduction\n");
    commit(root, "docs: define develop workflow (#40)");
    git(root, "checkout", "-qb", "feat/APP-123-profile");
    writeFileSync(resolve(root, "profile.txt"), "profile\n");
    commit(root, "feat(APP-123): add profile");
    git(root, "checkout", "-q", "develop");
    git(root, "-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid", "merge", "--no-ff", "-qm", "Merge pull request #123 from example/feat/APP-123-profile", "feat/APP-123-profile");
    git(root, "branch", "fix/issue-234-retry");
    git(root, "remote", "add", "origin", "https://github.com/example/android.git");
    git(root, "update-ref", "refs/remotes/origin/main", "main");
    git(root, "update-ref", "refs/remotes/origin/develop", "develop");
    git(root, "symbolic-ref", "refs/remotes/origin/HEAD", "refs/remotes/origin/main");

    const model = scanRepository(root, defaultConfig());
    assert.equal(model.schemaVersion, 3);
    assert.equal(model.git.defaultBranch.value, "main");
    assert.equal(model.git.integrationBranch.value, "develop");
    assert.equal(model.git.topicBranchBase.value, "develop");
    assert.equal(model.git.topicBranchBase.status, "observed");
    assert.ok(model.git.branchConventions.some((item) => item.kind === "feature" && item.prefix === "feat/"));
    assert.ok(model.git.ticketPatterns.some((item) => item.value === "APP-<number>"));
    assert.ok(model.git.pullRequest.contributionGuides.includes("AGENTS.md"));
    assert.deepEqual(model.git.pullRequest.templatePaths, [".github/PULL_REQUEST_TEMPLATE.md", ".github/pull_request_template/bug.md", "docs/PULL_REQUEST_TEMPLATE.md"]);
    assert.match(model.git.pullRequest.conflicts.join("\n"), /CONTRIBUTING\.md.*main.*AGENTS\.md.*develop/i);
    assert.match(model.git.pullRequest.conflicts.join("\n"), /Multiple default pull-request templates/);

    const profile = profileFor(model, { provider: "jira", boardUrl: "https://example.atlassian.net/projects/APP", projectKey: "APP", skills: [], agents: [], gitStrategy: "accepted" });
    applyChangePlan(root, buildChangePlan(root, model, defaultConfig(), profile));
    const strategy = readFileSync(resolve(root, ".agents/references/git-strategy.md"), "utf8");
    assert.match(strategy, /Accepted exact policy/);
    assert.match(strategy, /from `develop`[\s\S]*targets `develop`/);
    assert.match(strategy, /`feat\/APP-123-short-slug`/);
    assert.match(strategy, /`feat\(APP-123\): short description`/);
    assert.match(strategy, /Multiple default pull-request templates/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("generated agents pin models, effort, sandbox, contracts, and write boundaries", () => {
  const root = fixture();
  try {
    const model = scanRepository(root, defaultConfig());
    const expected = {
      "android-planner": ["gpt-5.6-sol", "xhigh", "read-only"],
      "android-architect": ["gpt-5.6-sol", "xhigh", "read-only"],
      "critic-reviewer": ["gpt-5.6-sol", "xhigh", "read-only"],
      "api-compat-checker": ["gpt-5.6-sol", "high", "read-only"],
      "android-implementer": ["gpt-5.6-terra", "high", "workspace-write"],
      "test-writer": ["gpt-5.6-terra", "high", "workspace-write"],
      "repo-explorer": ["gpt-5.6-terra", "medium", "read-only"],
    };
    const profile = profileFor(model, { provider: "none", boardUrl: null, projectKey: null, skills: [], agents: Object.keys(expected), gitStrategy: "facts-only" });
    applyChangePlan(root, buildChangePlan(root, model, defaultConfig(), profile));
    for (const [name, [agentModel, effort, sandbox]] of Object.entries(expected)) {
      const content = readFileSync(resolve(root, `.codex/agents/${name}.toml`), "utf8");
      assert.match(content, new RegExp(`model = "${agentModel.replaceAll(".", "\\.")}"`));
      assert.match(content, new RegExp(`model_reasoning_effort = "${effort}"`));
      assert.match(content, new RegExp(`sandbox_mode = "${sandbox}"`));
      assert.match(content, /Required inputs:/);
      assert.match(content, /Return:/);
      assert.match(content, /Scope limits:|Write boundary:/);
      assert.match(content, /Stop/i);
    }
    assert.match(readFileSync(resolve(root, ".codex/agents/android-implementer.toml"), "utf8"), /developer-approved execution plan from chat or a `Status: Approved` file[\s\S]*Plan Delta/);
    assert.match(readFileSync(resolve(root, ".codex/agents/test-writer.toml"), "utf8"), /edit only existing test source sets[\s\S]*Never edit production code/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("developer-owned optional plans survive update and uninstall", () => {
  const root = fixture();
  try {
    applyChangePlan(root, buildChangePlan(root, scanRepository(root, defaultConfig()), defaultConfig()));
    const planPath = resolve(root, "docs/ai/plans/2026-08-07-APP-123-profile.md");
    mkdirSync(dirname(planPath), { recursive: true });
    writeFileSync(planPath, "# Profile plan\n\nStatus: Draft\n");
    const manifest = JSON.parse(readFileSync(resolve(root, ".android-ai/manifest.json"), "utf8"));
    assert.equal(manifest.files["docs/ai/plans/2026-08-07-APP-123-profile.md"], undefined);
    applyChangePlan(root, buildChangePlan(root, scanRepository(root, defaultConfig()), defaultConfig()));
    assert.equal(readFileSync(planPath, "utf8"), "# Profile plan\n\nStatus: Draft\n");
    writeFileSync(planPath, "# Profile plan\n\nStatus: Approved\n");
    applyChangePlan(root, buildUninstallPlan(root));
    assert.equal(readFileSync(planPath, "utf8"), "# Profile plan\n\nStatus: Approved\n");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("managed TOML preserves developer configuration and hooks.json conflicts", () => {
  const root = fixture("existing-ai");
  try {
    const original = readFileSync(resolve(root, ".codex/config.toml"), "utf8");
    const model = scanRepository(root, defaultConfig());
    applyChangePlan(root, buildChangePlan(root, model, defaultConfig()));
    const configured = readFileSync(resolve(root, ".codex/config.toml"), "utf8");
    assert.ok(configured.startsWith(original.trimEnd()));
    assert.match(configured, /android-ai-workflow:config:start/);
    assert.match(configured, /check-project-tools\.mjs/);
    applyChangePlan(root, buildUninstallPlan(root));
    assert.equal(readFileSync(resolve(root, ".codex/config.toml"), "utf8").trim(), original.trim());
  } finally {
    rmSync(root, { recursive: true, force: true });
  }

  const conflictRoot = fixture();
  try {
    mkdirSync(resolve(conflictRoot, ".codex"), { recursive: true });
    writeFileSync(resolve(conflictRoot, ".codex/hooks.json"), "{}\n");
    const plan = buildChangePlan(conflictRoot, scanRepository(conflictRoot, defaultConfig()), defaultConfig());
    assert.match(plan.conflicts.join("\n"), /hooks\.json/);
  } finally {
    rmSync(conflictRoot, { recursive: true, force: true });
  }
});

test("project hook warns for missing connectors, blocks only matching fallbacks, and never prints tokens", () => {
  const root = fixture();
  try {
    const model = scanRepository(root, defaultConfig());
    const profile = profileFor(model, {
      provider: "jira",
      boardUrl: "https://example.atlassian.net/jira/software/projects/MOB/boards/1",
      projectKey: "MOB",
      skills: ["create-jira"],
      agents: [],
      gitStrategy: "facts-only",
    });
    applyChangePlan(root, buildChangePlan(root, model, defaultConfig(), profile));
    const hook = resolve(root, ".codex/hooks/check-project-tools.mjs");
    const session = runProjectHook(root, hook, "session-start", { hook_event_name: "SessionStart" }, { PATH: "" });
    assert.match(session.stdout, /install and authenticate/i);
    const unrelated = runProjectHook(root, hook, "pre-tool-use", { hook_event_name: "PreToolUse", tool_input: { command: "./gradlew test" } });
    assert.equal(unrelated.stdout, "");
    const blocked = runProjectHook(root, hook, "pre-tool-use", { hook_event_name: "PreToolUse", tool_input: { command: "curl https://example.atlassian.net/rest/api/3/issue" } });
    assert.match(blocked.stdout, /permissionDecision.*deny/);
    const secret = "never-print-this-token";
    const allowed = runProjectHook(root, hook, "pre-tool-use", { hook_event_name: "PreToolUse", tool_input: { command: "curl https://example.atlassian.net/rest/api/3/issue" } }, { JIRA_API_TOKEN: secret });
    assert.equal(allowed.stdout, "");
    assert.doesNotMatch(`${session.stdout}${blocked.stdout}`, new RegExp(secret));

    git(root, "remote", "add", "origin", "https://github.com/example/android.git");
    const githubModel = scanRepository(root, defaultConfig());
    const githubProfile = profileFor(githubModel, {
      provider: "github-projects",
      boardUrl: "https://github.com/orgs/example/projects/1",
      projectKey: null,
      skills: ["create-github-task"],
      agents: [],
      gitStrategy: "facts-only",
    });
    applyChangePlan(root, buildChangePlan(root, githubModel, defaultConfig(), githubProfile));
    const githubBlocked = runProjectHook(root, hook, "pre-tool-use", { hook_event_name: "PreToolUse", tool_input: { command: "gh issue create --title task" } }, { PATH: "" });
    assert.match(githubBlocked.stdout, /permissionDecision.*deny/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("v1 migration deletes unchanged stale files and preserves modified stale files", () => {
  const root = fixture();
  try {
    const model = scanRepository(root, defaultConfig());
    applyChangePlan(root, buildChangePlan(root, model, defaultConfig()));
    const manifestPath = resolve(root, ".android-ai/manifest.json");
    const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
    const stale = ".codex/agents/android-reviewer.toml";
    const modified = ".codex/agents/android-test-engineer.toml";
    writeFileSync(resolve(root, stale), "legacy unchanged\n");
    writeFileSync(resolve(root, modified), "legacy original\nDeveloper change\n");
    manifest.schemaVersion = 1;
    manifest.packageVersion = "0.1.0";
    manifest.files[stale] = record("legacy unchanged\n", stale);
    manifest.files[modified] = record("legacy original\n", modified);
    writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);

    const update = buildChangePlan(root, scanRepository(root, defaultConfig()), defaultConfig());
    assert.ok(update.changes.some((change) => change.path === stale && change.action === "delete"));
    assert.match(update.warnings.join("\n"), /Preserved modified stale managed file.*android-test-engineer/);
    applyChangePlan(root, update);
    assert.equal(existsSync(resolve(root, stale)), false);
    assert.equal(existsSync(resolve(root, modified)), true);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("CLI supports safe defaults, explicit configuration, update --configure, and clear invalid selections", () => {
  const root = fixture();
  try {
    const safe = spawnSync(process.execPath, [cli, "init", "--dry-run", "--no-ai"], { cwd: root, encoding: "utf8", maxBuffer: 10 * 1024 * 1024 });
    assert.equal(safe.status, 0, safe.stderr);
    assert.match(safe.stdout, /"provider": "none"/);
    assert.match(safe.stdout, /"gitStrategy": "facts-only"/);
    const invalid = spawnSync(process.execPath, [cli, "init", "--dry-run", "--no-ai", "--skills", "not-a-skill"], { cwd: root, encoding: "utf8" });
    assert.equal(invalid.status, 2);
    assert.match(invalid.stderr, /Unknown skill/);

    applyChangePlan(root, buildChangePlan(root, scanRepository(root, defaultConfig()), defaultConfig()));
    const reused = spawnSync(process.execPath, [cli, "update", "--dry-run", "--no-ai"], { cwd: root, encoding: "utf8", maxBuffer: 10 * 1024 * 1024 });
    assert.equal(reused.status, 0, reused.stderr);
    assert.match(reused.stdout, /No repository file changes/);
    const configured = spawnSync(process.execPath, [cli, "update", "--configure", "--dry-run", "--no-ai", "--project-management", "jira", "--board-url", "https://example.atlassian.net/projects/MOB", "--project-key", "mob", "--skills", "brainstorm-android-task,create-jira,fix-bug-flow,new-feature-flow,refactor-flow,solve-jira", "--agents", "android-planner,android-implementer,repo-explorer", "--git-strategy", "accept"], { cwd: root, encoding: "utf8", maxBuffer: 10 * 1024 * 1024 });
    assert.equal(configured.status, 0, configured.stderr);
    assert.match(configured.stdout, /"provider": "jira"/);
    assert.match(configured.stdout, /"projectKey": "MOB"/);
    assert.match(configured.stdout, /"gitStrategy": "accepted"/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("bootstrap skill owns guided non-TTY selection and preserves deterministic preview", () => {
  const skill = readFileSync(resolve(here, "../skills/bootstrap-android-repo/SKILL.md"), "utf8");
  const prompt = readFileSync(resolve(here, "../skills/bootstrap-android-repo/agents/openai.yaml"), "utf8");

  assert.doesNotMatch(skill, /Let interactive setup collect/i);
  assert.match(skill, /Do not rely on the CLI questionnaire[\s\S]*Own every choice in this conversation/i);
  assert.match(skill, /choose skills, including `none`[\s\S]*never pre-approve/i);
  assert.match(skill, /solve-jira[\s\S]*solve-github-task[\s\S]*includes brainstorming and all three development flows/i);
  assert.match(skill, /Every selected development flow includes `brainstorm-android-task`, `android-planner`, and `android-implementer`/i);
  assert.match(skill, /team-review[\s\S]*includes `critic-reviewer` and `test-writer`/i);
  assert.match(skill, /create-pr[\s\S]*GitHub task skills only when a GitHub remote was observed/i);
  assert.match(skill, /Do not combine JIRA and GitHub task skills/i);
  assert.match(skill, /For `create-jira` or `solve-jira`[\s\S]*JIRA board URL and project key/i);
  assert.match(skill, /For `create-github-task` or `solve-github-task`[\s\S]*issue-backed GitHub Project URL/i);
  assert.match(skill, /Without those create\/solve task skills[\s\S]*provider `none`[\s\S]*do not ask for a board URL or project key/i);
  assert.match(skill, /todo-scan[\s\S]*works without a provider[\s\S]*matching provider creation skill/i);
  for (const flag of ["--project-management", "--board-url", "--project-key", "--skills", "--agents", "--git-strategy", "--dry-run", "--no-ai"]) assert.match(skill, new RegExp(flag));
  assert.match(skill, /ordinary `update`[\s\S]*Reuse `.android-ai\/workflow.json` without another questionnaire/i);
  assert.match(skill, /update --configure[\s\S]*developer-selected profile/i);
  assert.match(skill, /exact same command, removing only `--dry-run` and adding `--yes`[\s\S]*every workflow flag identical/i);
  assert.match(skill, /Never put `--yes` on discovery or preview commands/i);
  assert.match(prompt, /ask me which workflows and agents to adopt[\s\S]*required project board[\s\S]*preview the selected setup/i);
});

test("generic package templates contain no source-project domain identifiers", () => {
  const templates = resolve(here, "../templates");
  const content = filesUnder(templates).map((path) => readFileSync(path, "utf8")).join("\n");
  for (const forbidden of ["Yorkie", "RTCOLLABPLATFORM", "CRDT", "Client", "Document"]) assert.doesNotMatch(content, new RegExp(`\\b${forbidden}\\b`, "i"));
});

test("every plugin and repository skill gates top-level work on native speed", () => {
  for (const skillRoot of [resolve(here, "../skills"), resolve(here, "../templates/skills")]) {
    for (const name of readdirSync(skillRoot)) {
      const path = resolve(skillRoot, name, "SKILL.md");
      if (!existsSync(path)) continue;
      const content = readFileSync(path, "utf8");
      assert.match(content, /^## Speed choice$/m, `${path} is missing the speed choice`);
      assert.match(content, /top-level invocation[\s\S]*`Fast` or `Standard`[\s\S]*1\.5x faster[\s\S]*higher credit consumption[\s\S]*`\/fast on`[\s\S]*`\/fast off`[\s\S]*parent workflow[\s\S]*inherit it and do not ask again[\s\S]*Sol[\s\S]*Terra/i, `${path} has an incomplete speed contract`);
    }
  }
});

test("adopted skill templates are self-contained, substantive, and locally composable", () => {
  const skillRoot = resolve(here, "../templates/skills");
  const headings = ["Boundaries", "Required context", "Procedure", "Verification", "Approvals and stop conditions", "Handoff"];
  const forbidden = [/\$fix-bug(?![a-z0-9-])/, /\$implement-new-feature(?![a-z0-9-])/, /\$refactor-code(?![a-z0-9-])/, /installed plugin skill/i, /(?:^|[\s`])(?:\.\/)?skills\/(?:fix-bug|implement-new-feature|refactor-code)/m];
  const behaviorContracts = {
    "brainstorm-android-task": /explicit acceptance criteria[\s\S]*highest-impact questions per round[\s\S]*Mermaid[\s\S]*android-planner[\s\S]*explicit plan approval/i,
    "fix-bug-flow": /root-cause hypothesis[\s\S]*android-planner[\s\S]*regression[\s\S]*freshly runs/i,
    "new-feature-flow": /acceptance criteria[\s\S]*android-planner[\s\S]*android-implementer[\s\S]*fresh targeted checks/i,
    "refactor-flow": /invariants[\s\S]*green targeted baseline[\s\S]*android-planner[\s\S]*preserved invariants/i,
    "solve-github-task": /Classify[\s\S]*\$fix-bug-flow[\s\S]*\$new-feature-flow[\s\S]*\$refactor-flow/i,
    "solve-jira": /Classify[\s\S]*\$fix-bug-flow[\s\S]*\$new-feature-flow[\s\S]*\$refactor-flow/i,
    "team-review": /severity[\s\S]*test-writer[\s\S]*ready with fixes/i,
    "todo-scan": /Group duplicates[\s\S]*task drafts[\s\S]*explicit approval/i,
    release: /full configured verification[\s\S]*external mutation[\s\S]*explicit approval/i,
    "create-pr": /If one template applies[\s\S]*preserve every heading[\s\S]*multiple templates[\s\S]*stage only approved files[\s\S]*PR URL/i,
  };

  for (const name of SKILL_NAMES) {
    const content = readFileSync(resolve(skillRoot, name, "SKILL.md"), "utf8");
    assert.match(content, new RegExp(`^---\\nname: ${name}\\ndescription: Use when .+\\n---`, "m"));
    for (const heading of headings) assert.match(content, new RegExp(`^## ${heading}$`, "m"), `${name} is missing ${heading}`);
    assert.ok(content.split(/\s+/).length >= 150, `${name} must contain substantive execution guidance`);
    for (const pattern of forbidden) assert.doesNotMatch(content, pattern, `${name} depends on a plugin-level primitive`);
    for (const reference of [...content.matchAll(/\$([a-z][a-z0-9-]+)/g)].map((match) => match[1])) {
      assert.ok(SKILL_NAMES.includes(reference), `${name} references unknown repository skill ${reference}`);
    }
    if (behaviorContracts[name]) assert.match(content, behaviorContracts[name], `${name} is missing its core behavior contract`);
  }
});

test("development and PR skills encode approval, drift, TDD, corner-case, and fresh-evidence gates", () => {
  const skillRoot = resolve(here, "../templates/skills");
  const brainstorm = readFileSync(resolve(skillRoot, "brainstorm-android-task/SKILL.md"), "utf8");
  for (const cornerCase of ["process recreation", "deep links", "coroutine cancellation", "offline", "retry", "state restoration", "permission", "accessibility", "localization", "privacy/security", "persistence/schema compatibility", "performance", "build variants", "public API"]) {
    assert.match(brainstorm, new RegExp(cornerCase.replace("/", "\\/"), "i"));
  }
  assert.match(brainstorm, /ask only 1[–-]3 highest-impact questions per round[\s\S]*summarize each answer[\s\S]*back-and-forth/i);
  assert.match(brainstorm, /Requirements are ready only when[\s\S]*automated test or explicit manual\/device check/i);
  assert.match(brainstorm, /smallest useful Mermaid[\s\S]*ask the developer to validate/i);
  assert.match(brainstorm, /draft a comment[\s\S]*exact comment[\s\S]*explicit approval before posting[\s\S]*Post only a comment[\s\S]*never edit the description, fields, assignments, or status[\s\S]*Read it back/i);
  assert.match(brainstorm, /Status: Draft[\s\S]*Status: Approved[\s\S]*To resume[\s\S]*material drift[\s\S]*set the plan to `Draft`/i);
  assert.match(brainstorm, /If declined, keep it in chat and create no plan file/i);

  for (const name of ["new-feature-flow", "fix-bug-flow", "refactor-flow"]) {
    const content = readFileSync(resolve(skillRoot, `${name}/SKILL.md`), "utf8");
    assert.match(content, /`Status: Approved` plan file[\s\S]*approved chat plan/i);
    assert.match(content, /TDD (?:is|was) selected[\s\S]*red-to-green evidence/i);
    assert.match(content, /material plan drift|material drift/i);
    assert.match(content, /renewed approval[\s\S]*saved plan to `Draft`[\s\S]*chat plan/i);
    assert.match(content, /main agent inspects the (?:full|complete) diff[\s\S]*fresh/i);
    assert.match(content, /node scripts\/verify-ai-change\.mjs/);
  }

  const createPr = readFileSync(resolve(skillRoot, "create-pr/SKILL.md"), "utf8");
  for (const location of ["root `PULL_REQUEST_TEMPLATE.md`", "`.github/PULL_REQUEST_TEMPLATE.md`", "`docs/PULL_REQUEST_TEMPLATE.md`", "`.github/pull_request_template/`"]) assert.match(createPr, new RegExp(location.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"));
  assert.match(createPr, /preserve every heading, checklist, HTML-comment requirement, and required section/i);
  assert.match(createPr, /justified `N\/A`/i);
  assert.match(createPr, /every new base-to-head commit[\s\S]*published commit[\s\S]*do not rewrite it automatically/i);
  for (const heading of ["Summary", "Related Work", "Changes", "Verification", "Screenshots", "Risks / Rollback", "Checklist"]) assert.match(createPr, new RegExp(`^## ${heading.replace("/", "\\/")}$`, "m"));
});

function fixture(name = "compose-kts") {
  const root = mkdtempSync(join(tmpdir(), `android-ai-v2-${name}-`));
  cpSync(resolve(fixtureRoot, name), root, { recursive: true });
  execFileSync("git", ["init", "-q", "-b", "main"], { cwd: root });
  return root;
}

function commit(root, subject) {
  git(root, "add", ".");
  git(root, "-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid", "commit", "-qm", subject);
}

function git(root, ...args) {
  return execFileSync("git", args, { cwd: root, encoding: "utf8" });
}

function runProjectHook(root, hook, mode, payload, extraEnv = {}) {
  return spawnSync(process.execPath, [hook, mode], { cwd: root, input: JSON.stringify(payload), encoding: "utf8", env: { ...process.env, ...extraEnv } });
}

function record(content, path) {
  return { hash: createHash("sha256").update(content).digest("hex"), kind: "file", executable: false, userEditable: false, provenance: `android-ai-workflow@0.1.0:render:${path}` };
}

function filesUnder(root) {
  return readdirSync(root, { withFileTypes: true }).flatMap((entry) => entry.isDirectory() ? filesUnder(resolve(root, entry.name)) : [resolve(root, entry.name)]);
}
