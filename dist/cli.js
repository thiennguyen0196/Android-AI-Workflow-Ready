#!/usr/bin/env node
import { existsSync } from "node:fs";
import { parseArgs } from "node:util";
import { resolve } from "node:path";
import { createInterface } from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { cachedAnalysisFor, enrichWithCodex } from "./analyzer.js";
import { applyChangePlan, buildChangePlan, buildUninstallPlan, formatPlan } from "./lifecycle.js";
import { applyPluginSetup, inspectPluginSetup } from "./plugins.js";
import { defaultConfig, normalizeConfig } from "./render.js";
import { AGENT_NAMES, SKILL_NAMES, defaultProfile, normalizeProfile, profileFor, recommendedAgents } from "./profile.js";
import { scanRepository, UnsupportedRepositoryError } from "./scanner.js";
import { findGitRoot, readJson } from "./utils.js";
import { validateAdoption } from "./validation.js";
const EXIT = { unexpected: 1, usage: 2, unsupported: 3, declined: 4, conflict: 5, validation: 6, prerequisite: 7 };
void main().catch((error) => {
    console.error(`android-ai: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = EXIT.unexpected;
});
async function main() {
    let parsed;
    try {
        parsed = parseArgs({
            allowPositionals: true,
            strict: true,
            options: {
                target: { type: "string" },
                "dry-run": { type: "boolean" },
                yes: { type: "boolean", short: "y" },
                "no-ai": { type: "boolean" },
                "project-management": { type: "string" },
                "board-url": { type: "string" },
                "project-key": { type: "string" },
                skills: { type: "string" },
                agents: { type: "string" },
                "git-strategy": { type: "string" },
                configure: { type: "boolean" },
                help: { type: "boolean", short: "h" },
            },
        });
    }
    catch (error) {
        console.error(error instanceof Error ? error.message : String(error));
        usage(EXIT.usage);
        return;
    }
    if (parsed.values.help)
        return usage(0);
    const command = parsed.positionals[0];
    if (!command || !["init", "update", "validate", "uninstall"].includes(command) || parsed.positionals.length > 1)
        return usage(EXIT.usage);
    if (command !== "init" && parsed.values.target !== undefined)
        return fail(`--target is not valid for ${command}.`, EXIT.usage);
    const configurationFlags = ["project-management", "board-url", "project-key", "skills", "agents", "git-strategy", "configure"];
    if ((command === "validate" || command === "uninstall") && configurationFlags.some((name) => parsed.values[name] !== undefined))
        return fail(`${command} does not accept workflow configuration options.`, EXIT.usage);
    if (command === "validate" && (parsed.values["dry-run"] || parsed.values.yes || parsed.values["no-ai"]))
        return fail("validate does not accept --dry-run, --yes, or --no-ai.", EXIT.usage);
    if (command === "uninstall" && parsed.values["no-ai"])
        return fail("--no-ai is not valid for uninstall.", EXIT.usage);
    if (command === "init" && parsed.values.configure)
        return fail("--configure is valid only for update.", EXIT.usage);
    if (command === "init" && (parsed.values.target ?? "codex") !== "codex")
        return fail("Only --target codex is supported.", EXIT.unsupported);
    const root = findGitRoot(process.cwd());
    if (!root)
        return fail("Run this command inside a Git repository.", EXIT.unsupported);
    if (command === "validate")
        return runValidate(root);
    if (command === "uninstall")
        return runUninstall(root, Boolean(parsed.values["dry-run"]), Boolean(parsed.values.yes));
    if (command === "update" && !existsSync(resolve(root, ".android-ai/manifest.json")))
        return fail("This repository is not initialized; run android-ai init first.", EXIT.validation);
    const existingConfig = readJson(resolve(root, ".android-ai/config.json"));
    const config = existingConfig ? normalizeConfig(existingConfig) : defaultConfig();
    let model;
    try {
        model = scanRepository(root, config);
    }
    catch (error) {
        if (error instanceof UnsupportedRepositoryError)
            return fail(error.message, EXIT.unsupported);
        throw error;
    }
    const existingProfile = readJson(resolve(root, ".android-ai/workflow.json"));
    const baseProfile = command === "update" && existingProfile ? normalizeProfile(existingProfile, model) : defaultProfile(model);
    let profile;
    try {
        profile = await configureProfile(model, baseProfile, parsed.values, command === "init" || Boolean(parsed.values.configure));
    }
    catch (error) {
        return fail(error instanceof Error ? error.message : String(error), EXIT.usage);
    }
    const wantsAi = !parsed.values["no-ai"] && (Boolean(parsed.values.yes) || await confirm("Run optional read-only Codex analysis?", false));
    if (!wantsAi) {
        model.analysis = [];
        model.analysisStatus = "not-run";
    }
    if (wantsAi) {
        const cached = readJson(resolve(root, ".android-ai/repository-model.json"));
        const cachedAnalysis = cachedAnalysisFor(model, cached);
        if (cachedAnalysis !== null) {
            model.analysis = cachedAnalysis;
            model.analysisStatus = "accepted";
        }
        else {
            const result = enrichWithCodex(root, model, config.analysis.timeoutSeconds);
            model.analysis = result.claims;
            model.analysisStatus = result.warning ? "not-run" : "accepted";
            if (result.warning && !model.warnings.includes(result.warning))
                model.warnings.push(result.warning);
        }
    }
    const setup = inspectPluginSetup(command === "update", profile);
    const plan = buildChangePlan(root, model, config, profile, setup.steps);
    console.log(`Android repository: ${model.repository.name}`);
    console.log(`Evidence: ${model.evidence.length}; modules: ${model.modules.length}; input: ${model.repository.inputDigest.slice(0, 12)}`);
    console.log("\n" + formatPlan(plan));
    if (plan.conflicts.length)
        return fail("Resolve the listed conflicts and rerun; --yes never overwrites them.", EXIT.conflict);
    if (parsed.values["dry-run"])
        return;
    if (!parsed.values.yes && !(await confirm("Apply this exact setup?", false)))
        return fail("Approval declined; no changes applied.", EXIT.declined);
    try {
        for (const warning of applyPluginSetup(setup))
            console.warn(`warning: ${warning}`);
    }
    catch (error) {
        return fail(error instanceof Error ? error.message : String(error), EXIT.prerequisite);
    }
    applyChangePlan(root, plan);
    const validation = validateAdoption(root);
    printValidation(validation);
    if (validation.errors.length)
        return fail("Setup was written but validation failed.", EXIT.validation);
    console.log(plan.changes.length ? `Android AI workflow ${command === "update" ? "updated" : "initialized"} and validated.` : "Android AI workflow is already up to date.");
    console.log("Rollback: preview android-ai uninstall --dry-run; uninstall removes only unchanged owned repository content and leaves the shared plugin installed.");
}
async function runUninstall(root, dryRun, yes) {
    const plan = buildUninstallPlan(root);
    console.log(formatPlan(plan));
    if (plan.conflicts.length)
        return fail("Cannot uninstall without a valid ownership manifest.", EXIT.conflict);
    if (dryRun)
        return;
    if (!yes && !(await confirm("Remove only the unchanged managed repository layer?", false)))
        return fail("Approval declined; no changes applied.", EXIT.declined);
    applyChangePlan(root, plan);
    for (const warning of plan.warnings)
        console.warn(`warning: ${warning}`);
    console.log("Repository AI layer removed. The shared Codex plugin remains installed for other repositories.");
    console.log("Recovery: rerun android-ai init to regenerate the repository layer from current evidence.");
}
function runValidate(root) {
    const result = validateAdoption(root);
    printValidation(result);
    if (result.errors.length)
        process.exitCode = EXIT.validation;
    else
        console.log("Android AI workflow validation passed.");
}
function printValidation(result) {
    for (const warning of result.warnings)
        console.warn(`warning: ${warning}`);
    for (const error of result.errors)
        console.error(`error: ${error}`);
}
async function confirm(question, fallback) {
    if (!input.isTTY || !output.isTTY)
        return fallback;
    const terminal = createInterface({ input, output });
    try {
        const answer = (await terminal.question(`${question} [y/N] `)).trim().toLowerCase();
        return answer === "y" || answer === "yes";
    }
    finally {
        terminal.close();
    }
}
async function configureProfile(model, base, values, questionnaire) {
    let provider = parseProvider(values["project-management"], base.projectManagement.provider);
    let boardUrl = stringValue(values["board-url"]) ?? base.projectManagement.boardUrl;
    let projectKey = stringValue(values["project-key"]) ?? base.projectManagement.projectKey;
    let skills = parseSelection(values.skills, SKILL_NAMES, base.selectedSkills, "skill");
    let agents = parseSelection(values.agents, AGENT_NAMES, base.selectedAgents, "agent");
    let gitStrategy = parseGitStrategy(values["git-strategy"], base.gitStrategy);
    const interactive = questionnaire && !values.yes && input.isTTY && output.isTTY;
    if (interactive) {
        if (values["project-management"] === undefined)
            provider = parseProvider(await ask(`Project management (jira, github-projects, none) [${provider}] `), provider);
        if (provider !== "none") {
            if (values["board-url"] === undefined)
                boardUrl = await askRequired(`Board URL${boardUrl ? ` [${boardUrl}]` : ""}: `, boardUrl);
            if (provider === "jira" && values["project-key"] === undefined)
                projectKey = await askRequired(`JIRA project key${projectKey ? ` [${projectKey}]` : ""}: `, projectKey);
        }
        else {
            boardUrl = null;
            projectKey = null;
        }
        if (values.skills === undefined)
            skills = parseSelection(await ask(`Skills (${SKILL_NAMES.join(", ")}; none) [${skills.join(",") || "none"}] `), SKILL_NAMES, skills, "skill");
        if (values.agents === undefined) {
            const recommended = recommendedAgents(model);
            agents = parseSelection(await ask(`Agents (${AGENT_NAMES.join(", ")}; none) [${recommended.join(",")}] `), AGENT_NAMES, recommended, "agent");
        }
        if (values["git-strategy"] === undefined) {
            console.log(`Git proposal: default=${model.git.defaultBranch.value ?? "unknown"}; integration=${model.git.integrationBranch.value ?? "unknown"}; commit=${model.git.commitStyle.value ?? "unknown"}; releases=${model.git.release.tagPattern.value ?? "unknown"}.`);
            gitStrategy = await confirm("Accept these local-history findings as repository rules?", false) ? "accepted" : "facts-only";
        }
    }
    if (provider === "none")
        boardUrl = projectKey = null;
    return profileFor(model, {
        provider,
        boardUrl,
        projectKey,
        skills,
        agents,
        gitStrategy,
        jiraTokenEnvironmentVariable: base.projectManagement.jiraTokenEnvironmentVariable,
    });
}
function parseProvider(value, fallback) {
    if (value === undefined || value === "")
        return fallback;
    if (value === "jira" || value === "github-projects" || value === "none")
        return value;
    throw new Error(`Invalid project management provider: ${String(value)}. Use jira, github-projects, or none.`);
}
function parseGitStrategy(value, fallback) {
    if (value === undefined || value === "")
        return fallback;
    if (value === "accept")
        return "accepted";
    if (value === "facts-only")
        return "facts-only";
    throw new Error(`Invalid git strategy: ${String(value)}. Use accept or facts-only.`);
}
function parseSelection(value, allowed, fallback, label) {
    if (value === undefined || value === "")
        return fallback;
    if (value === "none")
        return [];
    if (typeof value !== "string")
        throw new Error(`Invalid ${label} selection.`);
    const names = [...new Set(value.split(",").map((name) => name.trim()).filter(Boolean))].sort();
    const invalid = names.filter((name) => !allowed.includes(name));
    if (invalid.length)
        throw new Error(`Unknown ${label}${invalid.length === 1 ? "" : "s"}: ${invalid.join(", ")}.`);
    return names;
}
function stringValue(value) {
    return typeof value === "string" && value.trim() ? value.trim() : null;
}
async function ask(question) {
    const terminal = createInterface({ input, output });
    try {
        return (await terminal.question(question)).trim();
    }
    finally {
        terminal.close();
    }
}
async function askRequired(question, fallback) {
    const answer = await ask(question);
    if (answer)
        return answer;
    if (fallback)
        return fallback;
    throw new Error("A value is required for the selected project-management provider.");
}
function usage(code) {
    console.log(`Usage:
  android-ai init [--target codex] [--dry-run] [--yes] [--no-ai] [workflow options]
  android-ai update [--configure] [--dry-run] [--yes] [--no-ai] [workflow options]
  android-ai validate
  android-ai uninstall [--dry-run] [--yes]

Workflow options:
  --project-management jira|github-projects|none
  --board-url URL
  --project-key KEY
  --skills name1,name2|none
  --agents name1,name2|none
  --git-strategy accept|facts-only`);
    process.exitCode = code;
}
function fail(message, code) {
    console.error(`android-ai: ${message}`);
    process.exitCode = code;
}
