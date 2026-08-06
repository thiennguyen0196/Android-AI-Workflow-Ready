import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { AdoptionProfile } from "./types.js";

export interface PluginSetup {
  codexAvailable: boolean;
  marketplaceInstalled: boolean;
  workflowInstalled: boolean;
  githubInstalled: boolean;
  atlassianInstalled: boolean;
  marketplaceSource: string;
  marketplaceIsGit: boolean;
  refreshWorkflow: boolean;
  steps: string[];
}

export type CodexJsonRunner = (args: string[]) => unknown;

export function inspectPluginSetup(
  refreshWorkflow = false,
  profileOrRunner: AdoptionProfile | CodexJsonRunner | null = null,
  suppliedRunner: CodexJsonRunner = runJson,
): PluginSetup {
  const profile = typeof profileOrRunner === "function" ? null : profileOrRunner;
  const runner = typeof profileOrRunner === "function" ? profileOrRunner : suppliedRunner;
  const source = localMarketplaceRoot() ?? "thiennguyen0196/Android-AI-Workflow-Ready";
  try {
    const plugins = runner(["plugin", "list", "--json"]) as { installed?: Array<{ pluginId?: string }> };
    const marketplaces = runner(["plugin", "marketplace", "list", "--json"]) as { marketplaces?: Array<{ name?: string; marketplaceSource?: { sourceType?: string } }> };
    const ids = new Set((plugins.installed ?? []).map((item) => item.pluginId).filter((value): value is string => Boolean(value)));
    const names = new Set((marketplaces.marketplaces ?? []).map((item) => item.name).filter((value): value is string => Boolean(value)));
    const marketplace = (marketplaces.marketplaces ?? []).find((item) => item.name === "android-ai-workflow");
    const marketplaceInstalled = names.has("android-ai-workflow");
    const marketplaceIsGit = marketplace?.marketplaceSource?.sourceType === "git";
    const workflowInstalled = [...ids].some((id) => id.startsWith("android-ai-workflow@"));
    const githubInstalled = ids.has("github@openai-curated");
    const atlassianInstalled = ids.has("atlassian-rovo@openai-curated-remote");
    const steps = [];
    if (!marketplaceInstalled) steps.push(`Register marketplace from ${source}`);
    if (refreshWorkflow && workflowInstalled) steps.push("Refresh android-ai-workflow marketplace and plugin installation");
    else if (!workflowInstalled) steps.push("Install android-ai-workflow@android-ai-workflow");
    if ((profile === null || profile.requiredConnectors.includes("github@openai-curated")) && !githubInstalled) steps.push("External setup: install and authenticate github@openai-curated (not installed automatically)");
    if (profile?.requiredConnectors.includes("atlassian-rovo@openai-curated-remote") && !atlassianInstalled) steps.push("External setup: install and authenticate atlassian-rovo@openai-curated-remote (not installed automatically)");
    return { codexAvailable: true, marketplaceInstalled, workflowInstalled, githubInstalled, atlassianInstalled, marketplaceSource: source, marketplaceIsGit, refreshWorkflow, steps };
  } catch {
    return { codexAvailable: false, marketplaceInstalled: false, workflowInstalled: false, githubInstalled: false, atlassianInstalled: false, marketplaceSource: source, marketplaceIsGit: false, refreshWorkflow, steps: ["Codex CLI is required to register the plugin"] };
  }
}

export function applyPluginSetup(setup: PluginSetup, runner: CodexJsonRunner = runJson): string[] {
  if (!setup.codexAvailable) throw new Error("Codex CLI is unavailable; install Codex before applying this setup.");
  const warnings: string[] = [];
  if (!setup.marketplaceInstalled) runner(["plugin", "marketplace", "add", setup.marketplaceSource, "--json"]);
  if (setup.refreshWorkflow && setup.marketplaceInstalled && setup.marketplaceIsGit) runner(["plugin", "marketplace", "upgrade", "android-ai-workflow", "--json"]);
  if (setup.refreshWorkflow && setup.workflowInstalled) runner(["plugin", "remove", "android-ai-workflow@android-ai-workflow", "--json"]);
  if (!setup.workflowInstalled || setup.refreshWorkflow) runner(["plugin", "add", "android-ai-workflow@android-ai-workflow", "--json"]);
  if (setup.steps.some((step) => step.includes("github@openai-curated"))) warnings.push("Install and authenticate github@openai-curated before using selected GitHub workflows.");
  if (setup.steps.some((step) => step.includes("atlassian-rovo@openai-curated-remote"))) warnings.push("Install and authenticate atlassian-rovo@openai-curated-remote before using selected JIRA workflows.");
  return warnings;
}

function runJson(args: string[]): unknown {
  const output = execFileSync("codex", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  return JSON.parse(output);
}

function localMarketplaceRoot(): string | null {
  const pluginRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  return existsSync(resolve(pluginRoot, ".agents/plugins/marketplace.json")) ? pluginRoot : null;
}
