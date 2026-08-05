import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { scanRepository, UnsupportedRepositoryError } from "../dist/scanner.js";
import { defaultConfig } from "../dist/render.js";
import { applyChangePlan, buildChangePlan, buildUninstallPlan } from "../dist/lifecycle.js";
import { validateAdoption } from "../dist/validation.js";

const here = dirname(fileURLToPath(import.meta.url));
const fixtureRoot = resolve(here, "fixtures");
const cliPath = resolve(here, "../dist/cli.js");

test("CLI uses stable codes for invalid use and unsupported targets", () => {
  assert.equal(spawnSync(process.execPath, [cliPath, "update", "--target", "codex"]).status, 2);
  assert.equal(spawnSync(process.execPath, [cliPath, "validate", "--dry-run"]).status, 2);
  assert.equal(spawnSync(process.execPath, [cliPath, "init", "--target", "other"]).status, 3);
});

test("scanner detects representative Android repository shapes", async (t) => {
  const cases = [
    ["compose-kts", (model) => model.navigation.nodes.some((node) => node.id === "home") && model.navigation.nodes.some((node) => node.kind === "activity") && model.navigation.nodes.some((node) => node.kind === "fragment") && model.stack.some((item) => item.value === "Jetpack Compose") && model.gradle.propertiesFiles.includes("gradle.properties") && model.android.buildTypes.includes("release") && model.android.productFlavors.includes("demo") && model.android.entryPoints.some((item) => item.value === ".MainActivity") && model.android.representativeSourcePackages.some((item) => item.value === "fixture.compose")],
    ["groovy-multimodule", (model) => model.modules.length === 3 && model.navigation.approach.some((item) => item.value === "AndroidX XML Navigation")],
    ["version-catalog", (model) => model.gradle.versionCatalogs.length === 1 && model.gradle.conventionPlugins.length > 0],
    ["existing-ai", (model) => model.existingAiFiles.includes("AGENTS.md") && model.existingAiFiles.includes(".codex/config.toml")],
    ["mixed-language", (model) => model.modules[0]?.languages.includes("Kotlin") && model.modules[0]?.languages.includes("Java")],
  ];
  for (const [name, check] of cases) {
    await t.test(name, () => {
      const root = fixture(name);
      try {
        const model = scanRepository(root, defaultConfig());
        assert.equal(check(model), true);
        assert.ok(model.evidence.length > 0);
        assert.ok(model.evidence.every((item) => item.status === "observed" && item.path && item.excerptHash));
      } finally {
        rmSync(root, { recursive: true, force: true });
      }
    });
  }
});

test("non-Android Gradle repository is rejected", () => {
  const root = fixture("non-android");
  try {
    assert.throws(() => scanRepository(root, defaultConfig()), UnsupportedRepositoryError);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("oversized source files are excluded with an explicit warning", () => {
  const root = fixture("compose-kts");
  try {
    const huge = resolve(root, "app/src/main/java/fixture/compose/Huge.kt");
    writeFileSync(huge, "x".repeat(2 * 1024 * 1024 + 1));
    const model = scanRepository(root, defaultConfig());
    assert.ok(model.warnings.some((warning) => warning.includes("Skipped oversized file: app/src/main/java/fixture/compose/Huge.kt")));
    assert.ok(!model.evidence.some((item) => item.path.endsWith("Huge.kt")));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("configured exclusions remove files from evidence and input modeling", () => {
  const root = fixture("compose-kts");
  try {
    const path = resolve(root, "app/src/main/java/fixture/compose/IgnoredViewModel.kt");
    writeFileSync(path, "package fixture.compose\nclass IgnoredViewModel\n");
    const config = { ...defaultConfig(), exclusions: ["**/IgnoredViewModel.kt"] };
    const model = scanRepository(root, config);
    assert.ok(!model.evidence.some((item) => item.path.endsWith("IgnoredViewModel.kt")));
    assert.ok(!model.architecture.some((item) => item.evidenceIds.some((id) => model.evidence.find((evidence) => evidence.id === id)?.path.endsWith("IgnoredViewModel.kt"))));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("scanner never follows repository symbolic links", { skip: process.platform === "win32" }, () => {
  const root = fixture("compose-kts");
  const external = mkdtempSync(join(tmpdir(), "android-ai-external-"));
  try {
    const target = resolve(external, "ExternalViewModel.kt");
    writeFileSync(target, "package outside\nval api_key = \"sk-abcdefghijklmnop123456\"\nclass ExternalViewModel\n");
    const link = resolve(root, "app/src/main/java/fixture/compose/LinkedViewModel.kt");
    symlinkSync(target, link);
    const model = scanRepository(root, defaultConfig());
    assert.ok(model.warnings.some((item) => item.includes("Skipped symbolic link: app/src/main/java/fixture/compose/LinkedViewModel.kt")));
    assert.ok(!model.evidence.some((item) => item.path.endsWith("LinkedViewModel.kt")));
  } finally {
    rmSync(root, { recursive: true, force: true });
    rmSync(external, { recursive: true, force: true });
  }
});

test("scanner does not persist secret-bearing CI commands", () => {
  const root = fixture("compose-kts");
  try {
    writeFileSync(resolve(root, ".github/workflows/publish.yml"), "jobs:\n  publish:\n    steps:\n      - run: ./gradlew publish -Ptoken=supersecret\n");
    const model = scanRepository(root, defaultConfig());
    assert.ok(!model.ci.gradleCommands.some((command) => /supersecret|token/i.test(command)));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("CLI dry-run leaves the complete repository byte-for-byte unchanged", () => {
  const root = fixture("compose-kts");
  try {
    const before = treeHash(root);
    const result = spawnSync(process.execPath, [cliPath, "init", "--target", "codex", "--dry-run", "--no-ai"], { cwd: root, encoding: "utf8", maxBuffer: 10 * 1024 * 1024 });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(treeHash(root), before);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("dry-run planning is immutable, apply validates, and second run is idempotent", () => {
  const root = fixture("compose-kts");
  try {
    const before = treeHash(root);
    const model = scanRepository(root, defaultConfig());
    const plan = buildChangePlan(root, model, defaultConfig());
    assert.equal(plan.conflicts.length, 0);
    assert.ok(plan.changes.length > 10);
    assert.equal(treeHash(root), before);

    applyChangePlan(root, plan);
    const validation = validateAdoption(root);
    assert.deepEqual(validation.errors, []);
    const nodeVerification = JSON.parse(execFileSync(process.execPath, ["scripts/verify-ai-change.mjs", "--list"], { cwd: root, encoding: "utf8" }));
    assert.equal(nodeVerification.ok, true);
    if (process.platform !== "win32") {
      const shellVerification = JSON.parse(execFileSync("sh", ["scripts/verify-ai-change.sh", "--list"], { cwd: root, encoding: "utf8" }));
      assert.deepEqual(shellVerification, nodeVerification);
    }
    const secondModel = scanRepository(root, defaultConfig());
    const secondPlan = buildChangePlan(root, secondModel, defaultConfig());
    assert.deepEqual(secondPlan.conflicts, []);
    assert.deepEqual(secondPlan.changes, []);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("managed AGENTS section preserves developer guidance", () => {
  const root = fixture("existing-ai");
  try {
    const original = readFileSync(resolve(root, "AGENTS.md"), "utf8");
    applyChangePlan(root, buildChangePlan(root, scanRepository(root, defaultConfig()), defaultConfig()));
    const adopted = readFileSync(resolve(root, "AGENTS.md"), "utf8");
    assert.match(adopted, /Preserve this developer-owned instruction/);
    assert.match(adopted, /android-ai-workflow:start/);
    assert.ok(adopted.startsWith(original.trimEnd()));

    applyChangePlan(root, buildUninstallPlan(root));
    assert.equal(readFileSync(resolve(root, "AGENTS.md"), "utf8").trim(), original.trim());
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("nested AGENTS guidance is generated only for materially different modules and preserves local content", () => {
  const root = fixture("groovy-multimodule");
  try {
    const path = resolve(root, "app/AGENTS.md");
    writeFileSync(path, "# App-owned guidance\n\nKeep this text.\n");
    const plan = buildChangePlan(root, scanRepository(root, defaultConfig()), defaultConfig());
    assert.ok(plan.changes.some((item) => item.path === "app/AGENTS.md"));
    assert.ok(!plan.changes.some((item) => item.path === "core/data/AGENTS.md"));
    assert.ok(!plan.changes.some((item) => item.path === "feature/profile/AGENTS.md"));
    applyChangePlan(root, plan);
    assert.match(readFileSync(path, "utf8"), /Keep this text/);
    assert.match(readFileSync(path, "utf8"), /Android AI workflow — :app/);
    assert.deepEqual(validateAdoption(root).errors, []);
    applyChangePlan(root, buildUninstallPlan(root));
    assert.equal(readFileSync(path, "utf8").trim(), "# App-owned guidance\n\nKeep this text.");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("generated verification expands affected modules through reverse dependencies", () => {
  const root = fixture("groovy-multimodule");
  try {
    applyChangePlan(root, buildChangePlan(root, scanRepository(root, defaultConfig()), defaultConfig()));
    execFileSync("git", ["add", "."], { cwd: root });
    execFileSync("git", ["-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid", "commit", "-qm", "baseline"], { cwd: root });
    const path = resolve(root, "core/data/build.gradle");
    writeFileSync(path, `${readFileSync(path, "utf8")}\n// changed\n`);
    const result = JSON.parse(execFileSync(process.execPath, ["scripts/verify-ai-change.mjs", "--list"], { cwd: root, encoding: "utf8" }));
    assert.deepEqual(result.affectedModules, [":app", ":core:data", ":feature:profile"]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("validation catches schema drift and modified managed content", () => {
  const root = fixture("compose-kts");
  try {
    applyChangePlan(root, buildChangePlan(root, scanRepository(root, defaultConfig()), defaultConfig()));
    const path = resolve(root, ".android-ai/repository-model.json");
    const model = JSON.parse(readFileSync(path, "utf8"));
    model.schemaVersion = 999;
    writeFileSync(path, `${JSON.stringify(model, null, 2)}\n`);
    const result = validateAdoption(root);
    assert.ok(result.errors.some((item) => item.includes("schema-invalid .android-ai/repository-model.json")));
    assert.ok(result.errors.some((item) => item.includes("Managed content modified: .android-ai/repository-model.json")));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("validation catches unavailable configured verification commands", () => {
  const root = fixture("compose-kts");
  try {
    applyChangePlan(root, buildChangePlan(root, scanRepository(root, defaultConfig()), defaultConfig()));
    const path = resolve(root, ".android-ai/config.json");
    const config = JSON.parse(readFileSync(path, "utf8"));
    config.verification.fastChecks = ["./missing-verifier check"];
    writeFileSync(path, `${JSON.stringify(config, null, 2)}\n`);
    const result = validateAdoption(root);
    assert.ok(result.errors.some((item) => item.includes("Verification executable not found: ./missing-verifier")));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("updates conflict with modified managed files and uninstall preserves them", () => {
  const root = fixture("compose-kts");
  try {
    applyChangePlan(root, buildChangePlan(root, scanRepository(root, defaultConfig()), defaultConfig()));
    const path = resolve(root, "docs/architecture/overview.md");
    writeFileSync(path, `${readFileSync(path, "utf8")}\nDeveloper note.\n`);
    const update = buildChangePlan(root, scanRepository(root, defaultConfig()), defaultConfig());
    assert.ok(update.conflicts.some((item) => item.includes("docs/architecture/overview.md")));
    const uninstall = buildUninstallPlan(root);
    assert.ok(uninstall.warnings.some((item) => item.includes("docs/architecture/overview.md")));
    applyChangePlan(root, uninstall);
    assert.match(readFileSync(path, "utf8"), /Developer note/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("apply rolls back earlier writes when a later atomic write fails", () => {
  const root = mkdtempSync(join(tmpdir(), "android-ai-rollback-"));
  try {
    writeFileSync(resolve(root, "first.txt"), "original\n");
    writeFileSync(resolve(root, "blocked"), "not a directory\n");
    const plan = {
      conflicts: [], externalSteps: [], warnings: [],
      changes: [
        { path: "first.txt", action: "update", before: "original\n", after: "changed\n", executable: false },
        { path: "blocked/second.txt", action: "create", before: null, after: "never written\n", executable: false },
      ],
    };
    assert.throws(() => applyChangePlan(root, plan));
    assert.equal(readFileSync(resolve(root, "first.txt"), "utf8"), "original\n");
    assert.equal(readFileSync(resolve(root, "blocked"), "utf8"), "not a directory\n");
    assert.equal(existsSync(resolve(root, "blocked/second.txt")), false);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("uninstall rejects ownership paths that escape the repository", () => {
  const parent = mkdtempSync(join(tmpdir(), "android-ai-unsafe-manifest-"));
  const root = resolve(parent, "repo");
  try {
    mkdirSync(root);
    const manifestDirectory = resolve(root, ".android-ai");
    const outside = resolve(parent, "outside-owned-file");
    writeFileSync(outside, "must remain\n");
    mkdirSync(manifestDirectory);
    writeFileSync(resolve(manifestDirectory, "manifest.json"), `${JSON.stringify({ schemaVersion: 1, packageVersion: "0.1.0", inputDigest: "0".repeat(64), files: { "../outside-owned-file": { hash: "0".repeat(64), kind: "file", executable: false, userEditable: false } } }, null, 2)}\n`);
    const plan = buildUninstallPlan(root);
    assert.ok(plan.conflicts.some((item) => item.includes("unsafe managed path")));
    assert.throws(() => applyChangePlan(root, plan));
    assert.equal(readFileSync(outside, "utf8"), "must remain\n");
  } finally {
    rmSync(parent, { recursive: true, force: true });
  }
});

function fixture(name) {
  const root = mkdtempSync(join(tmpdir(), `android-ai-${name}-`));
  cpSync(resolve(fixtureRoot, name), root, { recursive: true });
  execFileSync("git", ["init", "-q"], { cwd: root });
  return root;
}

function treeHash(root) {
  const hash = createHash("sha256");
  visit(root, "", hash);
  return hash.digest("hex");
}

function visit(root, relative, hash) {
  const absolute = resolve(root, relative);
  for (const name of readdirSync(absolute).sort()) {
    if (name === ".git") continue;
    const path = join(relative, name);
    const stat = statSync(resolve(root, path));
    hash.update(path);
    if (stat.isDirectory()) visit(root, path, hash);
    else hash.update(readFileSync(resolve(root, path)));
  }
}
