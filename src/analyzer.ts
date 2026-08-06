import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import type { AnalysisClaim, RepositoryModel } from "./types.js";
import { isSensitivePath, stableStringify } from "./utils.js";

const MAX_ANALYSIS_BYTES = 4 * 1024 * 1024;
const SAFE_EXTENSIONS = /\.(?:kt|java|kts|gradle|xml|toml|ya?ml|md|json)$/i;

export type AnalysisRunner = (command: string, args: string[], options: { input: string; encoding: "utf8"; timeout: number; maxBuffer: number }) => { error?: Error; status: number | null; stderr: string };

export function cachedAnalysisFor(model: RepositoryModel, cached: RepositoryModel | null): AnalysisClaim[] | null {
  return cached?.repository.inputDigest === model.repository.inputDigest && cached.analysisStatus === "accepted" ? cached.analysis : null;
}

export function enrichWithCodex(root: string, model: RepositoryModel, timeoutSeconds: number, runner: AnalysisRunner = spawnSync): { claims: AnalysisClaim[]; warning: string | null } {
  const work = mkdtempSync(join(tmpdir(), "android-ai-analysis-"));
  try {
    const schemaPath = join(work, "schema.json");
    const outputPath = join(work, "result.json");
    writeFileSync(schemaPath, stableStringify(analysisSchema()), "utf8");
    const prompt = [
      "Analyze this bounded Android repository evidence without running commands or inventing facts.",
      "Return only schema-valid JSON. Claims must be inferred or unknown, cite evidence IDs from the model, and avoid architecture labels unless multiple facts support them.",
      "Do not repeat source excerpts, secrets, credentials, local paths, or machine-specific values.",
      stableStringify(createPayload(root, model)),
    ].join("\n\n");
    const result = runner(
      "codex",
      [
        "exec",
        "--sandbox",
        "read-only",
        "--model",
        "gpt-5.6-terra",
        "--config",
        'model_reasoning_effort="high"',
        "--ephemeral",
        "--ignore-user-config",
        "--skip-git-repo-check",
        "--output-schema",
        schemaPath,
        "--output-last-message",
        outputPath,
        "--cd",
        work,
        "-",
      ],
      { input: prompt, encoding: "utf8", timeout: timeoutSeconds * 1000, maxBuffer: 2 * 1024 * 1024 },
    );
    if (result.error || result.status !== 0) {
      return { claims: [], warning: `Codex analysis skipped: ${result.error?.message ?? (result.stderr.trim() || `exit ${result.status}`)}` };
    }
    const parsed = JSON.parse(readFileSync(outputPath, "utf8")) as { claims?: unknown };
    const claims = validateClaims(parsed.claims, new Set(model.evidence.map((item) => item.id)));
    return { claims, warning: null };
  } catch (error) {
    return { claims: [], warning: `Codex analysis skipped: ${error instanceof Error ? error.message : String(error)}` };
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

function createPayload(root: string, model: RepositoryModel): Record<string, unknown> {
  const excerpts: Array<{ evidenceId: string; path: string; content: string }> = [];
  let bytes = 0;
  const prioritized = [...model.evidence].sort((a, b) => priority(a.path) - priority(b.path) || a.path.localeCompare(b.path));
  for (const evidence of prioritized) {
    if (!SAFE_EXTENSIONS.test(evidence.path) || isSensitivePath(evidence.path) || excerpts.some((item) => item.path === evidence.path)) continue;
    try {
      const raw = readFileSync(resolve(root, evidence.path), "utf8");
      const content = redact(raw.slice(0, 64 * 1024));
      const size = Buffer.byteLength(content);
      if (bytes + size > MAX_ANALYSIS_BYTES) break;
      excerpts.push({ evidenceId: evidence.id, path: evidence.path, content });
      bytes += size;
    } catch {
      // A file may disappear between scan and enrichment; the deterministic model remains valid.
    }
  }
  return { model, excerpts, repositoryName: basename(root), truncated: bytes >= MAX_ANALYSIS_BYTES };
}

function priority(path: string): number {
  if (/settings\.gradle|build\.gradle|versions\.toml/.test(path)) return 0;
  if (/AndroidManifest\.xml|\/navigation\//.test(path)) return 1;
  if (/ViewModel|Repository|UseCase|Nav/.test(path)) return 2;
  return 3;
}

function redact(value: string): string {
  return value
    .replace(/(token|password|secret|api[_-]?key)\s*[:=]\s*["']?[^\s"']+/gi, "$1=<redacted>")
    .replace(/-----BEGIN [^-]+-----[\s\S]*?-----END [^-]+-----/g, "<redacted-private-key>")
    .replace(/(?:ghp|github_pat|sk)-[A-Za-z0-9_-]{16,}/g, "<redacted-token>");
}

function validateClaims(value: unknown, evidenceIds: Set<string>): AnalysisClaim[] {
  if (!Array.isArray(value)) throw new Error("Codex output does not contain a claims array.");
  return value.map((claim, index) => {
    if (!claim || typeof claim !== "object") throw new Error(`Claim ${index} is not an object.`);
    const record = claim as Record<string, unknown>;
    const status = record.status;
    const ids = record.evidenceIds;
    if (status !== "inferred" && status !== "unknown") throw new Error(`Claim ${index} has unsupported status.`);
    if (!Array.isArray(ids) || ids.some((id) => typeof id !== "string" || !evidenceIds.has(id))) throw new Error(`Claim ${index} cites unknown evidence.`);
    if (status === "inferred" && ids.length === 0) throw new Error(`Inferred claim ${index} has no evidence.`);
    return {
      category: requiredString(record.category, `claims[${index}].category`),
      summary: requiredString(record.summary, `claims[${index}].summary`),
      status: status as "inferred" | "unknown",
      evidenceIds: [...new Set(ids as string[])].sort(),
      confidence: typeof record.confidence === "number" ? Math.max(0, Math.min(1, record.confidence)) : 0,
      reasoning: requiredString(record.reasoning, `claims[${index}].reasoning`),
    };
  }).sort((a, b) => a.category.localeCompare(b.category) || a.summary.localeCompare(b.summary));
}

function requiredString(value: unknown, field: string): string {
  if (typeof value !== "string" || !value.trim()) throw new Error(`${field} must be a non-empty string.`);
  return value.trim();
}

function analysisSchema(): Record<string, unknown> {
  return {
    type: "object",
    additionalProperties: false,
    required: ["claims"],
    properties: {
      claims: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["category", "summary", "status", "evidenceIds", "confidence", "reasoning"],
          properties: {
            category: { type: "string" },
            summary: { type: "string" },
            status: { type: "string", enum: ["inferred", "unknown"] },
            evidenceIds: { type: "array", items: { type: "string" } },
            confidence: { type: "number", minimum: 0, maximum: 1 },
            reasoning: { type: "string" },
          },
        },
      },
    },
  };
}
