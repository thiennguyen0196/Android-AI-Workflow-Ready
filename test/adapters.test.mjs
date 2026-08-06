import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { scanRepository } from "../dist/scanner.js";
import { defaultConfig } from "../dist/render.js";
import { cachedAnalysisFor, enrichWithCodex } from "../dist/analyzer.js";
import { applyPluginSetup, inspectPluginSetup } from "../dist/plugins.js";

const here = dirname(fileURLToPath(import.meta.url));

test("Codex enrichment accepts schema-valid evidence-backed claims", () => {
  const root = fixture();
  try {
    const model = scanRepository(root, defaultConfig());
    const evidenceId = model.evidence[0].id;
    const runner = (command, args, options) => {
      assert.equal(command, "codex");
      assert.deepEqual(args.slice(0, 11), ["exec", "--sandbox", "read-only", "--model", "gpt-5.6-terra", "--config", 'model_reasoning_effort="high"', "--ephemeral", "--ignore-user-config", "--skip-git-repo-check", "--output-schema"]);
      assert.ok(args.includes("--output-schema"));
      assert.ok(args.includes("--output-last-message"));
      assert.ok(options.input.length > 0);
      const output = args[args.indexOf("--output-last-message") + 1];
      writeFileSync(output, JSON.stringify({ claims: [{ category: "architecture", summary: "A bounded inference", status: "inferred", evidenceIds: [evidenceId], confidence: 0.7, reasoning: "Multiple supplied facts support it." }] }));
      return { status: 0, stderr: "" };
    };
    const result = enrichWithCodex(root, model, 1, runner);
    assert.equal(result.warning, null);
    assert.equal(result.claims.length, 1);
    assert.equal(result.claims[0].evidenceIds[0], evidenceId);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("Codex enrichment redacts bounded input and degrades on timeout", () => {
  const root = fixture();
  try {
    const sensitiveValue = "sk-abcdefghijklmnop123456";
    writeFileSync(resolve(root, "app/src/main/java/fixture/compose/SecretViewModel.kt"), `package fixture.compose\nval api_key = "${sensitiveValue}"\nclass SecretViewModel\n`);
    const model = scanRepository(root, defaultConfig());
    let prompt = "";
    const result = enrichWithCodex(root, model, 1, (_command, _args, options) => {
      prompt = options.input;
      return { error: new Error("timed out"), status: null, stderr: "" };
    });
    assert.ok(Buffer.byteLength(prompt) < 5 * 1024 * 1024);
    assert.doesNotMatch(prompt, new RegExp(sensitiveValue));
    assert.match(prompt, /<redacted>/);
    assert.deepEqual(result.claims, []);
    assert.match(result.warning, /timed out/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("Codex enrichment rejects malformed or fabricated claims", () => {
  const root = fixture();
  try {
    const model = scanRepository(root, defaultConfig());
    const runner = (_command, args) => {
      const output = args[args.indexOf("--output-last-message") + 1];
      writeFileSync(output, JSON.stringify({ claims: [{ category: "architecture", summary: "Fabricated", status: "observed", evidenceIds: ["missing"], confidence: 1, reasoning: "None" }] }));
      return { status: 0, stderr: "" };
    };
    const result = enrichWithCodex(root, model, 1, runner);
    assert.deepEqual(result.claims, []);
    assert.match(result.warning, /unsupported status|unknown evidence/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("accepted empty Codex output is cached by repository digest", () => {
  const root = fixture();
  try {
    const model = scanRepository(root, defaultConfig());
    const cached = { ...model, analysisStatus: "accepted", analysis: [] };
    assert.deepEqual(cachedAnalysisFor(model, cached), []);
    assert.equal(cachedAnalysisFor({ ...model, repository: { ...model.repository, inputDigest: "f".repeat(64) } }, cached), null);
    assert.equal(cachedAnalysisFor(model, { ...cached, analysisStatus: "not-run" }), null);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("plugin setup changes only the approved workflow plugin and guides GitHub setup", () => {
  const calls = [];
  const inspectRunner = (args) => {
    calls.push(args);
    if (args[0] === "plugin" && args[1] === "list") return { installed: [] };
    return { marketplaces: [] };
  };
  const setup = inspectPluginSetup(false, inspectRunner);
  assert.equal(setup.codexAvailable, true);
  const applyCalls = [];
  const warnings = applyPluginSetup(setup, (args) => { applyCalls.push(args); return {}; });
  assert.equal(warnings.length, 1);
  assert.ok(applyCalls.some((args) => args.includes("marketplace")));
  assert.ok(applyCalls.some((args) => args.includes("android-ai-workflow@android-ai-workflow")));
  assert.ok(!applyCalls.some((args) => args.includes("github@openai-curated")));
});

function fixture() {
  const root = mkdtempSync(join(tmpdir(), "android-ai-adapter-"));
  cpSync(resolve(here, "fixtures/compose-kts"), root, { recursive: true });
  execFileSync("git", ["init", "-q"], { cwd: root });
  return root;
}
