import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, relative, resolve } from "node:path";
import { MANIFEST_SCHEMA_VERSION, PACKAGE_VERSION, } from "./types.js";
import { AGENTS_END, AGENTS_START, CONFIG_END, CONFIG_START, renderAgentsSection, renderConfigSection, renderModuleAgentsSections, renderRepositoryFiles } from "./render.js";
import { defaultProfile, validateProfile } from "./profile.js";
import { readJson, sha256, stableStringify } from "./utils.js";
const MANIFEST_PATH = ".android-ai/manifest.json";
export function buildChangePlan(root, model, config, profile = defaultProfile(model), externalSteps = []) {
    const manifestAbsolute = resolve(root, MANIFEST_PATH);
    const loadedManifest = readJson(manifestAbsolute);
    const previous = loadedManifest && [1, MANIFEST_SCHEMA_VERSION].includes(loadedManifest.schemaVersion) && loadedManifest.files && typeof loadedManifest.files === "object" ? loadedManifest : null;
    const existingConfigPath = resolve(root, ".android-ai/config.json");
    const existingConfig = existsSync(existingConfigPath) ? readFileSync(existingConfigPath, "utf8") : null;
    const desired = renderRepositoryFiles(model, config, profile, existingConfig);
    const changes = [];
    const conflicts = validateProfile(profile, model);
    if (existsSync(manifestAbsolute) && !previous)
        conflicts.push(`${MANIFEST_PATH}: unsupported or invalid ownership manifest; only schema v1 and v2 can be updated`);
    const warnings = [...model.warnings];
    const records = {};
    for (const [path, rendered] of desired) {
        const absolute = resolve(root, path);
        const current = existsSync(absolute) ? readFileSync(absolute, "utf8") : null;
        const oldRecord = previous?.files[path];
        const desiredHash = sha256(rendered.content);
        if (rendered.userEditable && current !== null && oldRecord) {
            records[path] = oldRecord;
            continue;
        }
        if (current !== null && !oldRecord && current !== rendered.content) {
            conflicts.push(`${path}: existing unowned file`);
            continue;
        }
        if (current !== null && oldRecord && sha256(current) !== oldRecord.hash && current !== rendered.content) {
            conflicts.push(`${path}: managed file was modified`);
            records[path] = oldRecord;
            continue;
        }
        records[path] = { hash: desiredHash, kind: "file", executable: rendered.executable, userEditable: rendered.userEditable, provenance: `android-ai-workflow@${PACKAGE_VERSION}:render:${path}` };
        if (current !== rendered.content)
            changes.push({ path, action: current === null ? "create" : "update", before: current, after: rendered.content, executable: rendered.executable });
    }
    planManagedSection(root, "AGENTS.md", renderAgentsSection(model, profile), AGENTS_START, AGENTS_END, "agents-section", previous, changes, conflicts, records);
    for (const [path, section] of renderModuleAgentsSections(model))
        planManagedSection(root, path, section, AGENTS_START, AGENTS_END, "agents-section", previous, changes, conflicts, records);
    const hooksJson = resolve(root, ".codex/hooks.json");
    if (existsSync(hooksJson))
        conflicts.push(".codex/hooks.json: project hook configuration conflicts with managed .codex/config.toml hooks; review and consolidate it first");
    const configTomlPath = ".codex/config.toml";
    const configToml = existsSync(resolve(root, configTomlPath)) ? readFileSync(resolve(root, configTomlPath), "utf8") : "";
    const developerToml = removeMarkedSection(configToml, CONFIG_START, CONFIG_END);
    const featuresBlock = developerToml.match(/(?:^|\n)\[features\]\s*\n([\s\S]*?)(?=\n\[|$)/)?.[1] ?? "";
    const hooksEnabled = /(?:^|\n)\s*features\.hooks\s*=\s*true\b/m.test(developerToml) || /(?:^|\n)\s*hooks\s*=\s*true\b/m.test(featuresBlock);
    if (/\[features\]/m.test(developerToml) && !hooksEnabled) {
        conflicts.push(`${configTomlPath}: existing [features] table must enable hooks before the managed hook block can be added safely`);
    }
    else {
        planManagedSection(root, configTomlPath, renderConfigSection(hooksEnabled), CONFIG_START, CONFIG_END, "config-section", previous, changes, conflicts, records);
    }
    planStaleManagedContent(root, previous, changes, records, warnings);
    const manifest = {
        schemaVersion: MANIFEST_SCHEMA_VERSION,
        packageVersion: PACKAGE_VERSION,
        inputDigest: model.repository.inputDigest,
        files: Object.fromEntries(Object.entries(records).sort(([a], [b]) => a.localeCompare(b))),
    };
    const manifestContent = stableStringify(manifest);
    const currentManifest = existsSync(resolve(root, MANIFEST_PATH)) ? readFileSync(resolve(root, MANIFEST_PATH), "utf8") : null;
    if (currentManifest !== manifestContent)
        changes.push({ path: MANIFEST_PATH, action: currentManifest === null ? "create" : "update", before: currentManifest, after: manifestContent, executable: false });
    return { changes: changes.sort((a, b) => a.path.localeCompare(b.path)), conflicts: [...new Set(conflicts)].sort(), externalSteps, warnings: [...new Set(warnings)].sort() };
}
function planManagedSection(root, path, section, startMarker, endMarker, kind, previous, changes, conflicts, records) {
    const absolute = resolve(root, path);
    const current = existsSync(absolute) ? readFileSync(absolute, "utf8") : "";
    const existingSection = extractMarkedSection(current, startMarker, endMarker);
    const oldRecord = previous?.files[path];
    if (existingSection !== null && oldRecord && sha256(existingSection) !== oldRecord.hash && existingSection !== section) {
        conflicts.push(`${path}: managed section was modified`);
        records[path] = oldRecord;
        return;
    }
    if (existingSection !== null && !oldRecord && existingSection !== section) {
        conflicts.push(`${path}: unowned android-ai-workflow section exists`);
        return;
    }
    const after = replaceMarkedSection(current, section, startMarker, endMarker);
    records[path] = { hash: sha256(section), kind, executable: false, userEditable: false, provenance: `android-ai-workflow@${PACKAGE_VERSION}:managed-section:${path}` };
    if (after !== current)
        changes.push({ path, action: current ? "update" : "create", before: current || null, after, executable: false });
}
function planStaleManagedContent(root, previous, changes, records, warnings) {
    for (const [path, record] of Object.entries(previous?.files ?? {}).sort(([a], [b]) => a.localeCompare(b))) {
        if (records[path] || !isSafeManagedPath(root, path))
            continue;
        const absolute = resolve(root, path);
        if (!existsSync(absolute))
            continue;
        const current = readFileSync(absolute, "utf8");
        if (record.kind === "agents-section" || record.kind === "config-section") {
            const [start, end] = record.kind === "config-section" ? [CONFIG_START, CONFIG_END] : [AGENTS_START, AGENTS_END];
            const section = extractMarkedSection(current, start, end);
            if (section === null)
                continue;
            if (sha256(section) !== record.hash) {
                warnings.push(`Preserved modified stale managed section: ${path}`);
                continue;
            }
            const after = removeMarkedSection(current, start, end);
            changes.push({ path, action: after.trim() ? "update" : "delete", before: current, after: after.trim() ? after : null, executable: false });
        }
        else if (sha256(current) === record.hash) {
            changes.push({ path, action: "delete", before: current, after: null, executable: record.executable });
        }
        else {
            warnings.push(`Preserved modified stale managed file: ${path}`);
        }
    }
}
export function buildUninstallPlan(root) {
    const manifest = readJson(resolve(root, MANIFEST_PATH));
    if (!manifest || ![1, MANIFEST_SCHEMA_VERSION].includes(manifest.schemaVersion) || !manifest.files || typeof manifest.files !== "object") {
        return { changes: [], conflicts: [`${MANIFEST_PATH}: missing or invalid ownership manifest`], externalSteps: [], warnings: [] };
    }
    const changes = [];
    const conflicts = [];
    const warnings = [];
    for (const [path, record] of Object.entries(manifest.files).sort(([a], [b]) => a.localeCompare(b))) {
        if (!isSafeManagedPath(root, path)) {
            conflicts.push(`${path}: unsafe managed path`);
            continue;
        }
        const absolute = resolve(root, path);
        if (!existsSync(absolute))
            continue;
        const current = readFileSync(absolute, "utf8");
        if (record.kind === "agents-section" || record.kind === "config-section") {
            const [start, end] = record.kind === "config-section" ? [CONFIG_START, CONFIG_END] : [AGENTS_START, AGENTS_END];
            const section = extractMarkedSection(current, start, end);
            if (section === null)
                continue;
            if (sha256(section) !== record.hash) {
                warnings.push(`Preserved modified managed section: ${path}`);
                continue;
            }
            const after = removeMarkedSection(current, start, end);
            changes.push({ path, action: after.trim() ? "update" : "delete", before: current, after: after.trim() ? after : null, executable: false });
        }
        else if (sha256(current) === record.hash) {
            changes.push({ path, action: "delete", before: current, after: null, executable: record.executable });
        }
        else {
            warnings.push(`Preserved modified managed file: ${path}`);
        }
    }
    const manifestContent = readFileSync(resolve(root, MANIFEST_PATH), "utf8");
    changes.push({ path: MANIFEST_PATH, action: "delete", before: manifestContent, after: null, executable: false });
    return { changes, conflicts, externalSteps: [], warnings };
}
export function applyChangePlan(root, plan) {
    if (plan.conflicts.length)
        throw new Error(`Cannot apply with conflicts:\n${plan.conflicts.join("\n")}`);
    for (const change of plan.changes)
        if (!isSafeManagedPath(root, change.path))
            throw new Error(`Unsafe managed path: ${change.path}`);
    const backups = new Map();
    try {
        for (const change of plan.changes) {
            const absolute = resolve(root, change.path);
            backups.set(change.path, existsSync(absolute) ? { content: readFileSync(absolute), mode: statSync(absolute).mode } : { content: null, mode: null });
            if (change.action === "delete") {
                if (existsSync(absolute))
                    unlinkSync(absolute);
                continue;
            }
            if (change.after === null)
                throw new Error(`Missing content for ${change.path}`);
            mkdirSync(dirname(absolute), { recursive: true });
            const temporary = resolve(dirname(absolute), `.${change.path.split("/").at(-1)}.android-ai-tmp-${process.pid}`);
            writeFileSync(temporary, change.after, "utf8");
            const displaced = `${temporary}-old`;
            if (existsSync(absolute))
                renameSync(absolute, displaced);
            try {
                renameSync(temporary, absolute);
                if (existsSync(displaced))
                    unlinkSync(displaced);
            }
            catch (error) {
                if (existsSync(temporary))
                    unlinkSync(temporary);
                if (existsSync(displaced) && !existsSync(absolute))
                    renameSync(displaced, absolute);
                throw error;
            }
            if (change.executable)
                chmodSync(absolute, 0o755);
        }
    }
    catch (error) {
        for (const [path, backup] of [...backups.entries()].reverse()) {
            const absolute = resolve(root, path);
            if (backup.content === null) {
                if (existsSync(absolute))
                    unlinkSync(absolute);
            }
            else {
                mkdirSync(dirname(absolute), { recursive: true });
                writeFileSync(absolute, backup.content);
                if (backup.mode !== null)
                    chmodSync(absolute, backup.mode);
            }
        }
        throw error;
    }
}
function isSafeManagedPath(root, path) {
    if (!path || isAbsolute(path) || path.includes("\\") || path.split("/").includes(".."))
        return false;
    const target = resolve(root, path);
    const fromRoot = relative(resolve(root), target);
    return Boolean(fromRoot) && !isAbsolute(fromRoot) && fromRoot !== ".." && !fromRoot.startsWith(`..${process.platform === "win32" ? "\\" : "/"}`);
}
export function formatPlan(plan) {
    const lines = [];
    if (plan.externalSteps.length) {
        lines.push("External setup and shared plugin actions (connector steps are guidance only):", ...plan.externalSteps.map((step) => `  - ${step}`), "");
    }
    if (plan.conflicts.length)
        lines.push("Conflicts:", ...plan.conflicts.map((conflict) => `  - ${conflict}`), "");
    if (!plan.changes.length)
        lines.push("No repository file changes.");
    for (const change of plan.changes)
        lines.push(unifiedDiff(change));
    if (plan.warnings.length)
        lines.push("Warnings:", ...plan.warnings.map((warning) => `  - ${warning}`));
    return lines.join("\n").trimEnd();
}
function unifiedDiff(change) {
    const before = change.before?.replace(/\n$/, "").split("\n") ?? [];
    const after = change.after?.replace(/\n$/, "").split("\n") ?? [];
    const lines = [`diff --android-ai a/${change.path} b/${change.path}`, `--- ${change.before === null ? "/dev/null" : `a/${change.path}`}`, `+++ ${change.after === null ? "/dev/null" : `b/${change.path}`}`, `@@ -1,${before.length} +1,${after.length} @@`];
    lines.push(...before.map((line) => `-${line}`), ...after.map((line) => `+${line}`));
    return lines.join("\n");
}
export function extractSection(content) {
    return extractMarkedSection(content, AGENTS_START, AGENTS_END);
}
export function extractConfigSection(content) {
    return extractMarkedSection(content, CONFIG_START, CONFIG_END);
}
function extractMarkedSection(content, startMarker, endMarker) {
    const start = content.indexOf(startMarker);
    const end = content.indexOf(endMarker);
    if (start < 0 || end < start)
        return null;
    return content.slice(start, end + endMarker.length);
}
function replaceMarkedSection(content, section, startMarker, endMarker) {
    const existing = extractMarkedSection(content, startMarker, endMarker);
    if (existing !== null)
        return `${content.slice(0, content.indexOf(existing))}${section}${content.slice(content.indexOf(existing) + existing.length)}`;
    return `${content.trimEnd()}${content.trim() ? "\n\n" : ""}${section}\n`;
}
function removeMarkedSection(content, startMarker, endMarker) {
    const section = extractMarkedSection(content, startMarker, endMarker);
    if (section === null)
        return content;
    return `${content.slice(0, content.indexOf(section)).trimEnd()}${content.slice(content.indexOf(section) + section.length).trimStart() ? "\n\n" : ""}${content.slice(content.indexOf(section) + section.length).trimStart()}`;
}
