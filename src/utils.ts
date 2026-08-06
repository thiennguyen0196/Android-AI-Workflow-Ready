import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, relative, resolve, sep } from "node:path";
import { MANIFEST_SCHEMA_VERSION, type OwnershipManifest } from "./types.js";

export function sha256(value: string | Buffer): string {
  return createHash("sha256").update(value).digest("hex");
}

export function normalizePath(path: string): string {
  return path.split(sep).join("/").replace(/^\.\//, "");
}

export function stableStringify(value: unknown): string {
  return `${JSON.stringify(sortValue(value), null, 2)}\n`;
}

function sortValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortValue);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, child]) => [key, sortValue(child)]),
    );
  }
  return value;
}

export function readJson<T>(path: string): T | null {
  try {
    return JSON.parse(readFileSync(path, "utf8")) as T;
  } catch {
    return null;
  }
}

export function git(root: string, args: string[]): string {
  return execFileSync("git", ["-C", root, ...args], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
}

export function findGitRoot(start: string): string | null {
  try {
    return execFileSync("git", ["-C", start, "rev-parse", "--show-toplevel"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return null;
  }
}

export function findAdoptedRoot(start: string): string | null {
  let current = resolve(start);
  while (true) {
    const manifest = readJson<OwnershipManifest>(resolve(current, ".android-ai/manifest.json"));
    if ((manifest?.schemaVersion === MANIFEST_SCHEMA_VERSION || manifest?.schemaVersion === 1) && typeof manifest.packageVersion === "string" && manifest.files && typeof manifest.files === "object") return current;
    const parent = dirname(current);
    if (parent === current) return null;
    current = parent;
  }
}

export function relativeTo(root: string, path: string): string {
  return normalizePath(relative(root, path));
}

export function matchesGlob(path: string, pattern: string): boolean {
  const escaped = pattern
    .replace(/[.+^${}()|[\]\\]/g, "\\$&")
    .replace(/\*\*/g, "\u0000")
    .replace(/\*/g, "[^/]*")
    .replace(/\u0000/g, ".*");
  return new RegExp(`^${escaped}(?:/.*)?$`).test(path);
}

export function isSensitivePath(path: string): boolean {
  return /(^|\/)(?:\.env(?:\..*)?|local\.properties|google-services\.json|.*\.(?:jks|keystore|p12|pem|key)|signing\.properties)$/i.test(
    normalizePath(path),
  );
}

export function shellWords(command: string): string[] {
  const words: string[] = [];
  let current = "";
  let quote = "";
  let escape = false;
  for (const character of command.trim()) {
    if (escape) {
      current += character;
      escape = false;
    } else if (character === "\\" && quote !== "'") {
      escape = true;
    } else if (quote) {
      if (character === quote) quote = "";
      else current += character;
    } else if (character === "'" || character === '"') {
      quote = character;
    } else if (/\s/.test(character)) {
      if (current) words.push(current), (current = "");
    } else {
      current += character;
    }
  }
  if (quote || escape) throw new Error("Unterminated quote or escape in configured command");
  if (current) words.push(current);
  return words;
}
