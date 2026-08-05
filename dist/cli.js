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
    if (command === "validate" && (parsed.values["dry-run"] || parsed.values.yes || parsed.values["no-ai"]))
        return fail("validate does not accept --dry-run, --yes, or --no-ai.", EXIT.usage);
    if (command === "uninstall" && parsed.values["no-ai"])
        return fail("--no-ai is not valid for uninstall.", EXIT.usage);
    if (command === "init" && (parsed.values.target ?? "codex") !== "codex")
        return fail("Only --target codex is supported in v1.", EXIT.unsupported);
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
    const setup = inspectPluginSetup(command === "update");
    const plan = buildChangePlan(root, model, config, setup.steps);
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
function usage(code) {
    console.log(`Usage:
  android-ai init [--target codex] [--dry-run] [--yes] [--no-ai]
  android-ai update [--dry-run] [--yes] [--no-ai]
  android-ai validate
  android-ai uninstall [--dry-run] [--yes]`);
    process.exitCode = code;
}
function fail(message, code) {
    console.error(`android-ai: ${message}`);
    process.exitCode = code;
}
