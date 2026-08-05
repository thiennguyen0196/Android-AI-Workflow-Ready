#!/usr/bin/env node
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { findAdoptedRoot, matchesGlob, readJson } from "../utils.js";
main();
function main() {
    let input;
    try {
        input = JSON.parse(readFileSync(0, "utf8"));
    }
    catch {
        return;
    }
    const root = findAdoptedRoot(input.cwd ?? process.cwd());
    if (!root)
        return;
    const config = readJson(resolve(root, ".android-ai/config.json"));
    const model = readJson(resolve(root, ".android-ai/repository-model.json"));
    if (!config || !model)
        return;
    try {
        if (input.hook_event_name === "PreToolUse")
            preToolUse(root, config, input);
        else if (input.hook_event_name === "PostToolUse")
            postToolUse(root, model, input);
    }
    catch (error) {
        emit({ systemMessage: `Android workflow hook warning: ${error instanceof Error ? error.message : String(error)}` });
    }
}
function preToolUse(root, config, input) {
    const tool = input.tool_name ?? "";
    const serialized = JSON.stringify(input.tool_input ?? {});
    const command = tool === "Bash" && input.tool_input && typeof input.tool_input === "object" ? String(input.tool_input.command ?? "") : "";
    if (containsSensitivePath(serialized))
        return deny("Access to likely secrets, signing material, keystores, or machine-local Android configuration is blocked.");
    if (/\bgit\s+(?:reset\s+--hard|clean\s+-[a-z]*f)|\brm\s+-[a-z]*r[a-z]*f|\bgit\s+push\b[^\n]*\s--force(?:-with-lease)?\b/i.test(command))
        return deny("Destructive or forceful repository command blocked by Android workflow policy.");
    if (isFileWrite(tool, command) && targetsProtectedPath(serialized, command, config.protectedPaths))
        return deny("Write targets a protected, generated, build-output, or vendored path.");
    if (isPullRequestCreation(tool, serialized, command)) {
        const verification = runVerification(root, config.verification.timeoutSeconds);
        if (!verification.ok) {
            const bypass = command.match(/(?:^|\s)ANDROID_AI_ALLOW_FAILED_VERIFICATION=([a-f0-9]{16})(?:\s|$)/i)?.[1]?.toLowerCase();
            if (bypass === verification.digest) {
                return emit({ systemMessage: `Proceeding with explicitly approved failed verification digest ${verification.digest}; disclose failures in the PR.` });
            }
            return deny(`Pre-PR verification failed. Digest: ${verification.digest}. Show the failures and obtain explicit user approval. For the approved retry, use gh with ANDROID_AI_ALLOW_FAILED_VERIFICATION=${verification.digest}.`);
        }
    }
    if (/mcp/i.test(tool) && /(?:create|update|delete|merge|close|reopen|add|remove|set)/i.test(tool)) {
        emit({
            hookSpecificOutput: {
                hookEventName: "PreToolUse",
                additionalContext: "This appears to be an external write. Confirm the exact target and obtain explicit user approval immediately before calling it.",
            },
        });
    }
}
function postToolUse(root, model, input) {
    const paths = changedPaths(root, input);
    if (!paths.length)
        return;
    const modules = affectedModules(model, paths);
    const drift = paths.some((path) => /(^|\/)(?:settings\.gradle(?:\.kts)?|build\.gradle(?:\.kts)?|libs\.versions\.toml|AndroidManifest\.xml)$|\/res\/navigation\//.test(path));
    const messages = [];
    if (modules.length)
        messages.push(`Affected Android modules: ${modules.join(", ")}. Run node scripts/verify-ai-change.mjs for repository-configured checks.`);
    if (drift)
        messages.push("Architecture/build/navigation inputs changed. Run android-ai update to refresh generated evidence and references.");
    if (!messages.length)
        return;
    emit({ hookSpecificOutput: { hookEventName: "PostToolUse", additionalContext: messages.join(" ") } });
}
function affectedModules(model, paths) {
    const affected = new Set();
    if (paths.some((path) => /^(?:settings\.gradle(?:\.kts)?|build\.gradle(?:\.kts)?|gradle\.properties|gradle\/|build-logic\/|buildSrc\/)/.test(path))) {
        model.modules.forEach((module) => affected.add(module.name));
    }
    for (const path of paths) {
        const owner = model.modules.filter((module) => path === module.path || path.startsWith(`${module.path}/`)).sort((a, b) => b.path.length - a.path.length)[0];
        if (owner)
            affected.add(owner.name);
    }
    let expanded = true;
    while (expanded) {
        expanded = false;
        for (const module of model.modules) {
            if (!affected.has(module.name) && module.dependencies.some((dependency) => affected.has(dependency))) {
                affected.add(module.name);
                expanded = true;
            }
        }
    }
    return [...affected].sort();
}
function changedPaths(root, input) {
    const paths = new Set();
    const serialized = JSON.stringify(input.tool_input ?? {});
    for (const match of serialized.matchAll(/\*\*\* (?:Add|Update|Delete) File: ([^\\"\n]+)/g))
        if (match[1])
            paths.add(match[1].trim().replaceAll("\\", "/"));
    const result = spawnSync("git", ["-C", root, "diff", "--name-only", "--diff-filter=ACMR"], { encoding: "utf8", timeout: 10_000 });
    if (result.status === 0)
        for (const path of result.stdout.split(/\r?\n/).filter(Boolean))
            paths.add(path.replaceAll("\\", "/"));
    return [...paths].sort();
}
function runVerification(root, timeoutSeconds) {
    const script = resolve(root, "scripts/verify-ai-change.mjs");
    if (!existsSync(script))
        return { ok: false, digest: digest("verification script missing") };
    const result = spawnSync(process.execPath, [script, "--json"], { cwd: root, encoding: "utf8", timeout: timeoutSeconds * 1000 });
    try {
        const parsed = JSON.parse(result.stdout.trim().split(/\r?\n/).at(-1) ?? "{}");
        if (parsed.ok === true)
            return { ok: true, digest: "" };
        return { ok: false, digest: parsed.digest ?? digest(`${result.status}\n${result.stdout}\n${result.stderr}`) };
    }
    catch {
        return { ok: false, digest: digest(`${result.status}\n${result.stdout}\n${result.stderr}`) };
    }
}
function containsSensitivePath(value) {
    return /(?:^|[\\/"'])\.env(?:\.[\w.-]+)?(?:$|[\\/"'])|local\.properties|google-services\.json|signing\.properties|\.(?:jks|keystore|p12|pem|key)(?:[\\/"'\s]|$)/i.test(value);
}
function isFileWrite(tool, command) {
    return /^(?:apply_patch|Edit|Write)$/i.test(tool) || (tool === "Bash" && /(?:^|\s)(?:rm|mv|cp|touch|mkdir|sed\s+-i|perl\s+-i)|(?:>|>>)/.test(command));
}
function targetsProtectedPath(serialized, command, patterns) {
    const candidates = [...serialized.matchAll(/(?:^|[\s"'])([\w.@+-]+(?:\/[\w.@+*?-]+)+)(?=$|[\s"'])/g)].map((match) => match[1]?.replaceAll("\\", "/") ?? "");
    if (/(?:^|\/)build\/|(?:^|\/)generated\/|(?:^|\/)vendor\//i.test(command))
        return true;
    return candidates.some((path) => patterns.some((pattern) => matchesGlob(path, pattern)));
}
function isPullRequestCreation(tool, serialized, command) {
    return /\bgh\s+pr\s+create\b/i.test(command) || /(?:create.*pull.*request|pull.*request.*create)/i.test(`${tool} ${serialized}`);
}
function deny(reason) {
    emit({ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: reason } });
}
function digest(value) {
    return createHash("sha256").update(value).digest("hex").slice(0, 16);
}
function emit(value) {
    process.stdout.write(`${JSON.stringify(value)}\n`);
}
