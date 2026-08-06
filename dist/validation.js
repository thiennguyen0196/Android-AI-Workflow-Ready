import { constants, existsSync, readFileSync, accessSync } from "node:fs";
import { delimiter, dirname, isAbsolute, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { MANIFEST_SCHEMA_VERSION, MODEL_SCHEMA_VERSION, PACKAGE_VERSION, } from "./types.js";
import { extractConfigSection, extractSection } from "./lifecycle.js";
import { AGENT_NAMES, SKILL_NAMES, validateProfile } from "./profile.js";
import { readJson, sha256, shellWords } from "./utils.js";
export function validateAdoption(root) {
    const errors = [];
    const warnings = [];
    const manifestValue = readJson(resolve(root, ".android-ai/manifest.json"));
    const modelValue = readJson(resolve(root, ".android-ai/repository-model.json"));
    const configValue = readJson(resolve(root, ".android-ai/config.json"));
    const profileValue = readJson(resolve(root, ".android-ai/workflow.json"));
    const manifest = isOwnershipManifest(manifestValue) ? manifestValue : null;
    const model = isRepositoryModel(modelValue) ? modelValue : null;
    const config = isWorkflowConfig(configValue) ? configValue : null;
    const profile = isAdoptionProfile(profileValue) ? profileValue : null;
    if (!manifest)
        errors.push("Missing or schema-invalid .android-ai/manifest.json");
    if (!model)
        errors.push("Missing or schema-invalid .android-ai/repository-model.json");
    if (!config)
        errors.push("Missing or schema-invalid .android-ai/config.json");
    if (!profile)
        errors.push("Missing or schema-invalid .android-ai/workflow.json");
    if (!manifest)
        return { errors, warnings };
    for (const [path, record] of Object.entries(manifest.files)) {
        const absolute = resolve(root, path);
        if (!existsSync(absolute)) {
            errors.push(`Missing managed file: ${path}`);
            continue;
        }
        const content = readFileSync(absolute, "utf8");
        const actual = record.kind === "agents-section" ? extractSection(content) : record.kind === "config-section" ? extractConfigSection(content) : content;
        if (actual === null)
            errors.push(`Missing managed section: ${path}`);
        else if (sha256(actual) !== record.hash) {
            const message = `Managed content modified: ${path}`;
            if (record.userEditable)
                warnings.push(message);
            else
                errors.push(message);
        }
        if (record.executable && process.platform !== "win32") {
            try {
                accessSync(absolute, constants.X_OK);
            }
            catch {
                errors.push(`Managed script is not executable: ${path}`);
            }
        }
        if (path.endsWith(".md"))
            checkLinks(root, path, content, errors);
    }
    for (const name of profile?.selectedAgents ?? []) {
        const path = `.codex/agents/${name}.toml`;
        const content = existsSync(resolve(root, path)) ? readFileSync(resolve(root, path), "utf8") : "";
        for (const field of ["name", "description", "developer_instructions"])
            if (!new RegExp(`^${field}\\s*=`, "m").test(content))
                errors.push(`${path} is missing ${field}`);
    }
    for (const name of profile?.selectedSkills ?? []) {
        const path = `.agents/skills/${name}/SKILL.md`;
        const content = existsSync(resolve(root, path)) ? readFileSync(resolve(root, path), "utf8") : "";
        if (!new RegExp(`^---\\nname: ${name}\\ndescription: .+\\n---`, "m").test(content))
            errors.push(`${path} has invalid skill frontmatter`);
    }
    if (profile && model)
        errors.push(...validateProfile(profile, model));
    if (existsSync(resolve(root, ".codex/hooks.json")))
        errors.push("Project .codex/hooks.json conflicts with managed config.toml hooks.");
    if (config) {
        const configuredCommands = [...config.verification.fastChecks, ...config.verification.fullChecks, ...Object.values(config.verification.moduleChecks).flat()];
        const commands = configuredCommands.length ? configuredCommands : model?.ci.gradleCommands ?? [];
        if (!commands.length && !(model?.ci.gradleCommands.length))
            warnings.push("No repository-proven verification command is configured.");
        for (const command of commands) {
            try {
                const words = shellWords(command);
                if (!words.length)
                    errors.push("Verification command cannot be empty.");
                else if (words[0] && !executableAvailable(root, words[0]))
                    errors.push(`Verification executable not found: ${words[0]}`);
            }
            catch (error) {
                errors.push(`Invalid verification command: ${error instanceof Error ? error.message : String(error)}`);
            }
        }
    }
    if (existsSync(resolve(root, "scripts/verify-ai-change.mjs"))) {
        const result = spawnSync(process.execPath, [resolve(root, "scripts/verify-ai-change.mjs"), "--list"], { cwd: root, encoding: "utf8", timeout: 30_000 });
        if (result.error || result.status !== 0)
            errors.push(`Verification script smoke test failed: ${result.error?.message ?? result.stderr.trim()}`);
    }
    return { errors: [...new Set(errors)].sort(), warnings: [...new Set(warnings)].sort() };
}
function isOwnershipManifest(value) {
    if (!isRecord(value) || value.schemaVersion !== MANIFEST_SCHEMA_VERSION || value.packageVersion !== PACKAGE_VERSION || !isSha256(value.inputDigest) || !isRecord(value.files))
        return false;
    return Object.entries(value.files).every(([path, record]) => Boolean(path) && isRecord(record) && isSha256(record.hash) && ["file", "agents-section", "config-section"].includes(String(record.kind)) && typeof record.executable === "boolean" && typeof record.userEditable === "boolean" && typeof record.provenance === "string" && record.provenance.length > 0);
}
function isRepositoryModel(value) {
    if (!isRecord(value) || value.schemaVersion !== MODEL_SCHEMA_VERSION || value.packageVersion !== PACKAGE_VERSION || !isRecord(value.repository) || typeof value.repository.name !== "string" || !isSha256(value.repository.inputDigest))
        return false;
    if (!Array.isArray(value.evidence) || !value.evidence.every((item) => isRecord(item) && item.status === "observed" && typeof item.id === "string" && typeof item.path === "string" && typeof item.detector === "string" && isSha256(item.excerptHash)))
        return false;
    if (!Array.isArray(value.modules) || !value.modules.every((item) => isRecord(item) && item.status === "observed" && typeof item.name === "string" && typeof item.path === "string" && stringArray(item.evidenceIds)))
        return false;
    if (!isRecord(value.android) || !stringArray(value.android.manifestFiles) || !stringArray(value.android.buildTypes) || !stringArray(value.android.productFlavors) || !findingArray(value.android.entryPoints) || !findingArray(value.android.representativeSourcePackages))
        return false;
    if (!isRecord(value.navigation) || !findingArray(value.navigation.approach) || !Array.isArray(value.navigation.nodes) || !Array.isArray(value.navigation.edges))
        return false;
    if (!isRecord(value.git) || typeof value.git.analyzedCommits !== "number" || !Array.isArray(value.git.remotes) || typeof value.git.hasGithubRemote !== "boolean" || !isRecord(value.git.release))
        return false;
    if (!isFinding(value.git.topicBranchBase) || !Array.isArray(value.git.branchConventions) || !isRecord(value.git.ticketConvention) || !isFinding(value.git.ticketConvention.branch) || !isFinding(value.git.ticketConvention.commit))
        return false;
    if (!isRecord(value.git.pullRequest) || !stringArray(value.git.pullRequest.contributionGuides) || !stringArray(value.git.pullRequest.templatePaths) || !stringArray(value.git.pullRequest.conflicts))
        return false;
    return findingArray(value.stack) && findingArray(value.architecture) && findingArray(value.features) && findingArray(value.tests) && findingArray(value.quality) && ["not-run", "accepted"].includes(String(value.analysisStatus)) && Array.isArray(value.analysis);
}
function isAdoptionProfile(value) {
    if (!isRecord(value) || value.schemaVersion !== 2 || !isRecord(value.projectManagement) || !["jira", "github-projects", "none"].includes(String(value.projectManagement.provider)))
        return false;
    for (const field of ["boardUrl", "projectKey", "connector", "jiraTokenEnvironmentVariable"])
        if (value.projectManagement[field] !== null && typeof value.projectManagement[field] !== "string")
            return false;
    if (!stringArray(value.selectedSkills) || !value.selectedSkills.every((name) => SKILL_NAMES.includes(name)))
        return false;
    if (!stringArray(value.selectedAgents) || !value.selectedAgents.every((name) => AGENT_NAMES.includes(name)))
        return false;
    return stringArray(value.requiredConnectors) && value.requiredConnectors.every((name) => ["github@openai-curated", "atlassian-rovo@openai-curated-remote"].includes(name)) && ["accepted", "facts-only"].includes(String(value.gitStrategy));
}
function isWorkflowConfig(value) {
    if (!isRecord(value) || value.schemaVersion !== 1 || !stringArray(value.exclusions) || !stringArray(value.protectedPaths) || !isRecord(value.analysis) || !positive(value.analysis.timeoutSeconds) || !isRecord(value.integrations) || typeof value.integrations.figma !== "boolean" || !isRecord(value.verification))
        return false;
    if (!positive(value.verification.timeoutSeconds) || !stringArray(value.verification.fastChecks) || !stringArray(value.verification.fullChecks) || !isRecord(value.verification.moduleChecks))
        return false;
    return Object.values(value.verification.moduleChecks).every(stringArray);
}
function findingArray(value) {
    return Array.isArray(value) && value.every(isFinding);
}
function isFinding(value) {
    return isRecord(value) && ["observed", "inferred", "recommended", "unknown"].includes(String(value.status)) && stringArray(value.evidenceIds) && (value.confidence === null || typeof value.confidence === "number") && (value.reasoning === null || typeof value.reasoning === "string");
}
function isRecord(value) {
    return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}
function stringArray(value) {
    return Array.isArray(value) && value.every((item) => typeof item === "string");
}
function positive(value) {
    return typeof value === "number" && Number.isFinite(value) && value > 0;
}
function isSha256(value) {
    return typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
}
function executableAvailable(root, command) {
    const normalized = command.replaceAll("\\", "/");
    if (isAbsolute(command) || normalized.includes("/")) {
        if (existsSync(resolve(root, command)))
            return true;
        return process.platform === "win32" && normalized === "./gradlew" && existsSync(resolve(root, "gradlew.bat"));
    }
    const extensions = process.platform === "win32" ? (process.env.PATHEXT ?? ".EXE;.CMD;.BAT;.COM").split(";") : [""];
    return (process.env.PATH ?? "").split(delimiter).some((directory) => extensions.some((extension) => existsSync(resolve(directory, `${command}${extension}`))));
}
function checkLinks(root, path, content, errors) {
    for (const match of content.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)) {
        const target = match[1]?.split("#")[0]?.trim();
        if (!target || /^(?:https?:|mailto:|#)/.test(target))
            continue;
        if (!existsSync(resolve(root, dirname(path), decodeURIComponent(target))))
            errors.push(`Broken link in ${path}: ${target}`);
    }
}
