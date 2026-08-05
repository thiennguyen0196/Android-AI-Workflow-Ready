import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { scanRepository } from "../dist/scanner.js";
import { defaultConfig } from "../dist/render.js";
import { applyChangePlan, buildChangePlan } from "../dist/lifecycle.js";

const here = dirname(fileURLToPath(import.meta.url));
const hook = resolve(here, "../dist/hooks/policy-hook.js");

test("hooks are inactive outside a repository with a valid ownership manifest", () => {
  const root = mkdtempSync(join(tmpdir(), "android-ai-hook-inactive-"));
  try {
    const outside = spawnSync(process.execPath, [hook], { input: JSON.stringify({ cwd: root, hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command: "cat local.properties" } }), encoding: "utf8", cwd: root });
    assert.equal(outside.status, 0);
    assert.equal(outside.stdout, "");
    const invalidDirectory = resolve(root, ".android-ai");
    mkdirSync(invalidDirectory);
    writeFileSync(resolve(invalidDirectory, "manifest.json"), "{}\n");
    const invalid = spawnSync(process.execPath, [hook], { input: JSON.stringify({ cwd: root, hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command: "cat local.properties" } }), encoding: "utf8", cwd: root });
    assert.equal(invalid.status, 0);
    assert.equal(invalid.stdout, "");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("PreToolUse blocks sensitive and destructive operations", () => {
  const root = adoptedFixture();
  try {
    const secret = runHook(root, { hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command: "cat local.properties" } });
    assert.equal(secret.hookSpecificOutput.permissionDecision, "deny");
    const destructive = runHook(root, { hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command: "git reset --hard" } });
    assert.equal(destructive.hookSpecificOutput.permissionDecision, "deny");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("failed pre-PR verification requires matching explicit bypass digest", () => {
  const root = adoptedFixture();
  try {
    const configPath = resolve(root, ".android-ai/config.json");
    const config = JSON.parse(readFileSync(configPath, "utf8"));
    config.verification.fastChecks = ["node -e 'process.exit(1)'"];
    writeFileSync(configPath, `${JSON.stringify(config, null, 2)}\n`);
    const blocked = runHook(root, { hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command: "gh pr create --fill" } });
    assert.equal(blocked.hookSpecificOutput.permissionDecision, "deny");
    const reason = blocked.hookSpecificOutput.permissionDecisionReason;
    const digest = reason.match(/Digest: ([a-f0-9]{16})/)?.[1];
    assert.ok(digest);
    const allowed = runHook(root, { hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command: `ANDROID_AI_ALLOW_FAILED_VERIFICATION=${digest} gh pr create --fill` } });
    assert.match(allowed.systemMessage, new RegExp(digest));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("PostToolUse reports affected modules and drift", () => {
  const root = adoptedFixture("groovy-multimodule");
  try {
    writeFileSync(resolve(root, "core/data/build.gradle"), `${readFileSync(resolve(root, "core/data/build.gradle"), "utf8")}\n// changed\n`);
    const result = runHook(root, { hook_event_name: "PostToolUse", tool_name: "apply_patch", tool_input: { command: "*** Update File: core/data/build.gradle" } });
    assert.match(result.hookSpecificOutput.additionalContext, /Affected Android modules: :app, :core:data, :feature:profile/);
    assert.match(result.hookSpecificOutput.additionalContext, /android-ai update/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

function adoptedFixture(name = "compose-kts") {
  const root = mkdtempSync(join(tmpdir(), "android-ai-hook-"));
  cpSync(resolve(here, `fixtures/${name}`), root, { recursive: true });
  execFileSync("git", ["init", "-q"], { cwd: root });
  applyChangePlan(root, buildChangePlan(root, scanRepository(root, defaultConfig()), defaultConfig()));
  return root;
}

function runHook(root, payload) {
  const result = spawnSync(process.execPath, [hook], { input: JSON.stringify({ cwd: root, ...payload }), encoding: "utf8", cwd: root });
  assert.equal(result.status, 0, result.stderr);
  assert.ok(result.stdout.trim(), "hook returned no output");
  return JSON.parse(result.stdout.trim().split(/\r?\n/).at(-1));
}
