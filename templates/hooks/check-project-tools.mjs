#!/usr/bin/env node
import { existsSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

const root = process.cwd();
const profilePath = resolve(root, ".android-ai/workflow.json");
if (!existsSync(profilePath)) process.exit(0);

let input = {};
try { input = JSON.parse(readFileSync(0, "utf8") || "{}"); } catch { input = {}; }
let profile;
try { profile = JSON.parse(readFileSync(profilePath, "utf8")); } catch { process.exit(0); }

const mode = process.argv[2] || input.hook_event_name;
const pm = profile.projectManagement || {};

if (mode === "session-start" || input.hook_event_name === "SessionStart") {
  const result = spawnSync("codex", ["plugin", "list", "--json"], { encoding: "utf8", timeout: 5000 });
  let installed = new Set();
  try {
    const parsed = JSON.parse(result.stdout || "{}");
    installed = new Set((parsed.installed || []).map((item) => item.pluginId));
  } catch { installed = new Set(); }
  const missing = (profile.requiredConnectors || []).filter((connector) => !installed.has(connector));
  if (missing.length) emit({ systemMessage: `Selected workflows require ${missing.join(", ")}. Install and authenticate the missing connector; repository files never store credentials.` });
  process.exit(0);
}

const command = commandFrom(input.tool_input);
if (!command) process.exit(0);
if ((profile.requiredConnectors || []).includes("github@openai-curated") && isGithubFallback(command) && !ghAuthenticated()) deny("GitHub fallback blocked: authenticate gh first with `gh auth login`, or use the configured GitHub connector.");
if (pm.provider === "jira" && isJiraFallback(command)) {
  const variable = pm.jiraTokenEnvironmentVariable || "JIRA_API_TOKEN";
  if (!process.env[variable]) deny(`JIRA fallback blocked: environment variable ${variable} is not set. Use the configured Atlassian connector or set the variable outside the repository.`);
}

function commandFrom(toolInput) {
  if (!toolInput || typeof toolInput !== "object") return "";
  return String(toolInput.command ?? toolInput.cmd ?? "");
}

function isGithubFallback(command) {
  return /(?:^|[;&|]\s*|\s)gh\s+(?:api|issue|pr|project)\b|api\.github\.com/i.test(command);
}

function isJiraFallback(command) {
  return /(?:curl|wget|http)\b[^\n]*(?:\/rest\/api\/|atlassian\.net)/i.test(command);
}

function ghAuthenticated() {
  const result = spawnSync("gh", ["auth", "status"], { encoding: "utf8", timeout: 5000, stdio: ["ignore", "ignore", "ignore"] });
  return result.status === 0;
}

function deny(reason) {
  emit({ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: reason } });
  process.exit(0);
}

function emit(value) {
  process.stdout.write(`${JSON.stringify(value)}\n`);
}
