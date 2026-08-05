#!/usr/bin/env node
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

const root = process.cwd();
const asJson = process.argv.includes("--json");
const listOnly = process.argv.includes("--list");
const full = process.argv.includes("--full");
const config = JSON.parse(readFileSync(resolve(root, ".android-ai/config.json"), "utf8"));
const model = JSON.parse(readFileSync(resolve(root, ".android-ai/repository-model.json"), "utf8"));
const changed = changedPaths();
const affected = affectedModules(model.modules, changed);
const configured = affected.flatMap((module) => config.verification.moduleChecks[module] ?? []);
const fallback = full ? config.verification.fullChecks : config.verification.fastChecks;
const commands = [...new Set(configured.length ? configured : fallback.length ? fallback : model.ci.gradleCommands ?? [])];

if (listOnly) {
  print({ ok: true, affectedModules: affected, changedPaths: changed, commands, skipped: commands.length === 0, failures: [], digest: null });
  process.exit(0);
}

const failures = [];
for (const command of commands) {
  let words;
  try {
    words = shellWords(command);
  } catch (error) {
    failures.push({ command, status: null, error: error.message });
    continue;
  }
  if (!words.length) continue;
  if (process.platform === "win32" && /^\.\/gradlew$/.test(words[0]) && existsSync(resolve(root, "gradlew.bat"))) words[0] = "gradlew.bat";
  const executable = words.shift();
  if (!asJson) console.log(`> ${[executable, ...words].join(" ")}`);
  const result = spawnSync(executable, words, {
    cwd: root,
    encoding: "utf8",
    timeout: config.verification.timeoutSeconds * 1000,
    stdio: asJson ? ["ignore", "pipe", "pipe"] : "inherit",
  });
  if (result.error || result.status !== 0) failures.push({ command, status: result.status, error: result.error?.message ?? result.stderr?.slice(-2000) ?? "Command failed" });
}

const digest = failures.length ? createHash("sha256").update(JSON.stringify(failures)).digest("hex").slice(0, 16) : null;
const summary = { ok: failures.length === 0, affectedModules: affected, changedPaths: changed, commands, skipped: commands.length === 0, failures, digest };
print(summary);
process.exitCode = summary.ok ? 0 : 1;

function changedPaths() {
  const results = new Set();
  for (const args of [["diff", "--name-only", "--diff-filter=ACMR", "HEAD"], ["diff", "--cached", "--name-only", "--diff-filter=ACMR"], ["ls-files", "--others", "--exclude-standard"]]) {
    const result = spawnSync("git", args, { cwd: root, encoding: "utf8" });
    if (result.status === 0) for (const path of result.stdout.split(/\r?\n/).filter(Boolean)) results.add(path.replaceAll("\\", "/"));
  }
  return [...results].sort();
}

function affectedModules(modules, paths) {
  const affected = new Set();
  if (paths.some((path) => /^(?:settings\.gradle(?:\.kts)?|build\.gradle(?:\.kts)?|gradle\.properties|gradle\/|build-logic\/|buildSrc\/)/.test(path))) {
    for (const module of modules) affected.add(module.name);
  }
  for (const path of paths) {
    const owner = modules.filter((module) => path === module.path || path.startsWith(`${module.path}/`)).sort((a, b) => b.path.length - a.path.length)[0];
    if (owner) affected.add(owner.name);
  }
  let changed = true;
  while (changed) {
    changed = false;
    for (const module of modules) {
      if (!affected.has(module.name) && module.dependencies.some((dependency) => affected.has(dependency))) {
        affected.add(module.name);
        changed = true;
      }
    }
  }
  return [...affected].sort();
}

function shellWords(command) {
  const words = [];
  let current = "", quote = "", escape = false;
  for (const character of command.trim()) {
    if (escape) current += character, escape = false;
    else if (character === "\\" && quote !== "'") escape = true;
    else if (quote) character === quote ? quote = "" : current += character;
    else if (character === "'" || character === '"') quote = character;
    else if (/\s/.test(character)) { if (current) words.push(current), current = ""; }
    else current += character;
  }
  if (quote || escape) throw new Error("Unterminated quote or escape in configured command");
  if (current) words.push(current);
  return words;
}

function print(value) {
  if (asJson || listOnly) console.log(JSON.stringify(value));
  else if (value.skipped) console.log("No repository-proven verification command is configured; nothing was executed.");
  else console.log(value.ok ? "Verification passed." : `Verification failed (digest ${value.digest}).`);
}
