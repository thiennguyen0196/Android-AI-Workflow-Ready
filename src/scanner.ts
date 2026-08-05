import { lstatSync, readFileSync } from "node:fs";
import { basename, dirname, extname, resolve } from "node:path";
import {
  MODEL_SCHEMA_VERSION,
  PACKAGE_VERSION,
  type Evidence,
  type EvidenceStatus,
  type Finding,
  type ModuleInfo,
  type NavigationEdge,
  type NavigationNode,
  type RepositoryModel,
  type OwnershipManifest,
  type WorkflowConfig,
} from "./types.js";
import { git, isSensitivePath, matchesGlob, normalizePath, readJson, sha256 } from "./utils.js";

const BUILT_IN_EXCLUSIONS = [
  ".git",
  ".gradle",
  ".idea",
  "build",
  "node_modules",
  "vendor",
  "generated",
  "captures",
];
const TEXT_EXTENSIONS = new Set([
  ".gradle",
  ".kts",
  ".kt",
  ".java",
  ".xml",
  ".toml",
  ".properties",
  ".yml",
  ".yaml",
  ".md",
  ".json",
]);
const MAX_FILE_BYTES = 2 * 1024 * 1024;

interface ScannedFile {
  path: string;
  content: string;
  hash: string;
}

export class UnsupportedRepositoryError extends Error {}

export function scanRepository(root: string, config: WorkflowConfig): RepositoryModel {
  const warnings: string[] = [];
  const previousManifest = readJson<OwnershipManifest>(resolve(root, ".android-ai/manifest.json"));
  const managedPaths = new Set(Object.keys(previousManifest?.files ?? {}));
  const discoveredPaths = listFiles(root).filter((path) => !isExcluded(path, config.exclusions) && !managedPaths.has(path) && path !== ".android-ai/manifest.json");
  const files = new Map<string, ScannedFile>();
  const modeledPaths: string[] = [];

  for (const path of discoveredPaths) {
    if (isSensitivePath(path)) continue;
    const absolute = resolve(root, path);
    try {
      const stat = lstatSync(absolute);
      if (stat.isSymbolicLink()) {
        warnings.push(`Skipped symbolic link: ${path}`);
        continue;
      }
      if (!stat.isFile()) continue;
      if (!isTextCandidate(path)) {
        modeledPaths.push(path);
        continue;
      }
      const size = stat.size;
      if (size > MAX_FILE_BYTES) {
        warnings.push(`Skipped oversized file: ${path} (${size} bytes)`);
        continue;
      }
      const content = readFileSync(absolute, "utf8");
      files.set(path, { path, content, hash: sha256(content) });
      modeledPaths.push(path);
    } catch {
      warnings.push(`Could not read: ${path}`);
    }
  }
  const paths = sorted(modeledPaths);

  const settingsFiles = sorted(paths.filter((path) => /(^|\/)settings\.gradle(?:\.kts)?$/.test(path)));
  const buildFiles = sorted(paths.filter((path) => /(^|\/)build\.gradle(?:\.kts)?$/.test(path)));
  const androidEvidence = [...files.values()].filter((file) => /com\.android\.(?:application|library|dynamic-feature)|libs\.plugins\.android\.(?:application|library)/.test(file.content));
  if (!settingsFiles.length || !buildFiles.length || !androidEvidence.length) {
    throw new UnsupportedRepositoryError("Target must be a Git repository containing an Android Gradle build.");
  }

  const evidence: Evidence[] = [];
  const evidenceKeys = new Map<string, string>();
  const addEvidence = (path: string, detector: string, excerpt = ""): string => {
    const key = `${path}\u0000${detector}\u0000${excerpt}`;
    const existing = evidenceKeys.get(key);
    if (existing) return existing;
    const id = `e${evidence.length + 1}`;
    evidence.push({ id, status: "observed", path, detector, excerptHash: sha256(excerpt || files.get(path)?.hash || path), line: null });
    evidenceKeys.set(key, id);
    return id;
  };
  const finding = <T>(status: EvidenceStatus, value: T | null, ids: string[], reasoning: string | null = null, confidence: number | null = null): Finding<T> => ({
    status,
    value,
    evidenceIds: sorted(ids),
    confidence,
    reasoning,
  });

  const moduleNames = detectModuleNames(settingsFiles, files, buildFiles);
  const modules = moduleNames.map((name) => detectModule(name, files, paths, addEvidence));
  const versionCatalogs = sorted(paths.filter((path) => /(^|\/)gradle\/.*\.versions\.toml$/.test(path)));
  const propertiesFiles = sorted(paths.filter((path) => /(^|\/)gradle\.properties$/.test(path)));
  const conventionPlugins = sorted(paths.filter((path) => /(^|\/)(?:build-logic|buildSrc)\//.test(path)));
  const manifestFiles = sorted(paths.filter((path) => /(^|\/)src\/[^/]+\/AndroidManifest\.xml$/.test(path)));
  const variants = detectVariants(buildFiles.map((path) => files.get(path)?.content ?? ""));
  const entryPoints = detectEntryPoints(manifestFiles, files, addEvidence, finding);
  const representativeSourcePackages = detectSourcePackages(files, addEvidence, finding);
  const wrapperPath = paths.find((path) => /(^|\/)gradle\/wrapper\/gradle-wrapper\.properties$/.test(path)) ?? null;
  const stack: Array<Finding<string>> = [];
  detectStack(files, addEvidence, finding, stack);
  const architecture = detectArchitecture(paths, files, addEvidence, finding);
  const features = detectFeatures(modules, paths, addEvidence, finding);
  const navigation = detectNavigation(files, addEvidence, finding);
  const tests = detectTests(paths, files, addEvidence, finding);
  const quality = detectQuality(files, addEvidence, finding);
  const ciFiles = sorted(paths.filter(isCiFile));
  const ciCommands = sorted(new Set(ciFiles.flatMap((path) => extractGradleCommands(files.get(path)?.content ?? ""))));
  const existingAiFiles = sorted(paths.filter((path) => !managedPaths.has(path) && /(^|\/)(?:AGENTS(?:\.override)?\.md|\.codex\/|\.agents\/skills\/|\.mcp\.json$|hooks\.json$)/.test(path)));
  const digestInput = [...files.values()]
    .filter((file) => !managedPaths.has(file.path) && !/(^|\/)(?:AGENTS(?:\.override)?\.md|\.android-ai\/|\.codex\/agents\/)/.test(file.path))
    .map((file) => `${file.path}\u0000${file.hash}`)
    .sort()
    .join("\n");

  for (const file of androidEvidence) addEvidence(file.path, "android-gradle-plugin", "com.android");
  settingsFiles.forEach((path) => addEvidence(path, "gradle-settings"));
  ciFiles.forEach((path) => addEvidence(path, "ci-config"));

  const model: RepositoryModel = {
    schemaVersion: MODEL_SCHEMA_VERSION,
    packageVersion: PACKAGE_VERSION,
    repository: { name: basename(root), inputDigest: sha256(`scanner-v1\n${config.exclusions.join("\n")}\n${digestInput}`) },
    evidence,
    gradle: {
      settingsFiles,
      buildFiles,
      propertiesFiles,
      wrapper: wrapperPath ? finding("observed", wrapperPath, [addEvidence(wrapperPath, "gradle-wrapper")]) : finding<string>("unknown", null, [], "Gradle wrapper not found."),
      versionCatalogs,
      conventionPlugins,
    },
    android: { manifestFiles, buildTypes: variants.buildTypes, productFlavors: variants.productFlavors, entryPoints, representativeSourcePackages },
    modules,
    stack: dedupeFindings(stack),
    architecture,
    features,
    navigation,
    tests,
    quality,
    ci: { files: ciFiles, gradleCommands: ciCommands },
    existingAiFiles,
    excludedPaths: [...BUILT_IN_EXCLUSIONS, ...config.exclusions].sort(),
    warnings: sorted(new Set(warnings)),
    analysisStatus: "not-run",
    analysis: [],
  };
  return model;
}

function listFiles(root: string): string[] {
  const output = git(root, ["ls-files", "-co", "--exclude-standard", "-z"]);
  return sorted(new Set(output.split("\0").filter(Boolean).map(normalizePath)));
}

function isExcluded(path: string, configured: string[]): boolean {
  const segments = path.split("/");
  if (segments.some((segment) => BUILT_IN_EXCLUSIONS.includes(segment))) return true;
  return configured.some((pattern) => matchesGlob(path, pattern));
}

function isTextCandidate(path: string): boolean {
  const name = basename(path);
  return TEXT_EXTENSIONS.has(extname(path)) || /^(?:Jenkinsfile|gradlew|gradlew\.bat|Dockerfile)$/.test(name);
}

function detectModuleNames(settingsPaths: string[], files: Map<string, ScannedFile>, buildPaths: string[]): string[] {
  const names = new Set<string>();
  for (const path of settingsPaths) {
    const content = files.get(path)?.content ?? "";
    for (const match of content.matchAll(/\binclude\s*\(([^)]*)\)|\binclude\s+([^\n]+)/g)) {
      const args = match[1] ?? match[2] ?? "";
      for (const quoted of args.matchAll(/["'](:[^"']+)["']/g)) names.add(quoted[1] ?? "");
    }
  }
  for (const path of buildPaths) {
    const dir = dirname(path);
    if (dir !== ".") names.add(`:${dir.split("/").join(":")}`);
  }
  return sorted([...names].filter(Boolean));
}

function detectModule(name: string, files: Map<string, ScannedFile>, paths: string[], addEvidence: (path: string, detector: string, excerpt?: string) => string): ModuleInfo {
  const modulePath = name.slice(1).split(":").join("/");
  const buildPath = [`${modulePath}/build.gradle.kts`, `${modulePath}/build.gradle`].find((path) => files.has(path));
  const content = buildPath ? files.get(buildPath)?.content ?? "" : "";
  let type: ModuleInfo["type"] = "unknown";
  if (/com\.android\.application|libs\.plugins\.android\.application/.test(content)) type = "application";
  else if (/com\.android\.library|libs\.plugins\.android\.library/.test(content)) type = "library";
  else if (/com\.android\.dynamic-feature/.test(content)) type = "dynamic-feature";
  const namespace = content.match(/\bnamespace\s*(?:=\s*)?["']([^"']+)["']/)?.[1] ?? null;
  const dependencies = new Set<string>();
  for (const match of content.matchAll(/project\s*\(\s*(?:path\s*=\s*)?["'](:[^"']+)["']\s*\)|project\s*\(\s*["'](:[^"']+)["']/g)) {
    const dependency = match[1] ?? match[2];
    if (dependency) dependencies.add(dependency);
  }
  const moduleFiles = paths.filter((path) => path.startsWith(`${modulePath}/`));
  const languages = [moduleFiles.some((path) => path.endsWith(".kt")) ? "Kotlin" : "", moduleFiles.some((path) => path.endsWith(".java")) ? "Java" : ""].filter(Boolean);
  const ui = [moduleFiles.some((path) => path.endsWith(".kt") && /@Composable\b/.test(files.get(path)?.content ?? "")) ? "Compose" : "", moduleFiles.some((path) => /\/res\/layout\/.*\.xml$/.test(path)) ? "Views" : ""].filter(Boolean);
  return {
    status: "observed",
    name,
    path: modulePath,
    type,
    namespace,
    dependencies: sorted(dependencies),
    languages: sorted(languages),
    ui: sorted(ui),
    evidenceIds: buildPath ? [addEvidence(buildPath, "android-module", name)] : [],
  };
}

function detectStack(
  files: Map<string, ScannedFile>,
  addEvidence: (path: string, detector: string, excerpt?: string) => string,
  finding: <T>(status: EvidenceStatus, value: T | null, ids: string[], reasoning?: string | null, confidence?: number | null) => Finding<T>,
  output: Array<Finding<string>>,
): void {
  const patterns: Array<[string, RegExp]> = [
    ["Jetpack Compose", /androidx\.compose|@Composable\b/],
    ["Android Views", /androidx\.appcompat|\/res\/layout\//],
    ["Kotlin Coroutines/Flow", /kotlinx\.coroutines|\b(?:StateFlow|SharedFlow|Flow)</],
    ["RxJava", /io\.reactivex|rxjava/],
    ["Hilt", /dagger\.hilt|com\.google\.dagger\.hilt/],
    ["Dagger", /com\.google\.dagger|dagger\./],
    ["Koin", /io\.insert-koin|org\.koin/],
    ["Retrofit", /com\.squareup\.retrofit|retrofit2/],
    ["Ktor", /io\.ktor/],
    ["Room", /androidx\.room/],
    ["DataStore", /androidx\.datastore/],
    ["WorkManager", /androidx\.work/],
    ["Kotlin Serialization", /kotlinx\.serialization/],
    ["Moshi", /com\.squareup\.moshi/],
    ["Gson", /com\.google\.gson/],
    ["Coil", /io\.coil-kt|coil\./],
    ["Glide", /com\.github\.bumptech\.glide/],
  ];
  for (const [label, pattern] of patterns) {
    const matches = [...files.values()].filter((file) => pattern.test(`${file.path}\n${file.content}`));
    if (matches.length) output.push(finding("observed", label, matches.slice(0, 5).map((file) => addEvidence(file.path, "technology", label))));
  }
}

function detectArchitecture(
  paths: string[],
  files: Map<string, ScannedFile>,
  addEvidence: (path: string, detector: string, excerpt?: string) => string,
  finding: <T>(status: EvidenceStatus, value: T | null, ids: string[], reasoning?: string | null, confidence?: number | null) => Finding<T>,
): Array<Finding<string>> {
  const results: Array<Finding<string>> = [];
  const viewModels = paths.filter((path) => /ViewModel\.(?:kt|java)$/.test(path) || /\bclass\s+\w+ViewModel\b/.test(files.get(path)?.content ?? ""));
  if (viewModels.length) results.push(finding("inferred", "ViewModel-based presentation", viewModels.slice(0, 5).map((path) => addEvidence(path, "architecture-viewmodel")), "ViewModel classes indicate a presentation-state boundary; the complete architecture remains repository-defined.", 0.8));
  const layerPaths = paths.filter((path) => /\/(?:domain|data|presentation)\//.test(path));
  if (new Set(layerPaths.flatMap((path) => path.match(/\/(domain|data|presentation)\//)?.[1] ?? [])).size >= 2) {
    results.push(finding("inferred", "Layered data/domain/presentation structure", layerPaths.slice(0, 8).map((path) => addEvidence(path, "architecture-layers")), "Multiple conventional layer directories exist; this does not prove strict Clean Architecture.", 0.65));
  }
  const mvi = [...files.values()].filter((file) => /\b(?:Reducer|UiIntent|UiAction|UiState)\b/.test(file.content));
  if (mvi.length) results.push(finding("inferred", "Unidirectional state patterns", mvi.slice(0, 5).map((file) => addEvidence(file.path, "architecture-state")), "State, intent, action, or reducer types suggest unidirectional state flow.", 0.65));
  if (!results.length) results.push(finding<string>("unknown", null, [], "No architecture label is sufficiently supported by static evidence."));
  return results;
}

function detectFeatures(
  modules: ModuleInfo[],
  paths: string[],
  addEvidence: (path: string, detector: string, excerpt?: string) => string,
  finding: <T>(status: EvidenceStatus, value: T | null, ids: string[], reasoning?: string | null, confidence?: number | null) => Finding<T>,
): Array<Finding<string>> {
  const results: Array<Finding<string>> = [];
  for (const module of modules.filter((item) => /(^|:)feature(?::|$)|(^|\/)feature(s)?\//i.test(`${item.name}\n${item.path}`))) {
    results.push(finding("observed", module.name, module.evidenceIds, "Feature identity is taken from the module name."));
  }
  const featureDirs = new Set<string>();
  for (const path of paths) {
    const match = path.match(/\/features?\/([^/]+)\//i);
    if (match?.[1]) featureDirs.add(match[1]);
  }
  for (const name of sorted(featureDirs)) {
    const evidencePath = paths.find((path) => new RegExp(`/features?/${escapeRegex(name)}/`, "i").test(path));
    if (evidencePath) results.push(finding("inferred", name, [addEvidence(evidencePath, "feature-directory")], "Feature name is inferred from a source directory.", 0.7));
  }
  if (!results.length) results.push(finding<string>("unknown", null, [], "No explicit feature module or feature directory was found."));
  return dedupeFindings(results);
}

function detectNavigation(
  files: Map<string, ScannedFile>,
  addEvidence: (path: string, detector: string, excerpt?: string) => string,
  finding: <T>(status: EvidenceStatus, value: T | null, ids: string[], reasoning?: string | null, confidence?: number | null) => Finding<T>,
): { approach: Array<Finding<string>>; nodes: NavigationNode[]; edges: NavigationEdge[] } {
  const approach: Array<Finding<string>> = [];
  const nodes: NavigationNode[] = [];
  const edges: NavigationEdge[] = [];
  for (const file of [...files.values()].filter((item) => /\/res\/navigation\/.*\.xml$/.test(item.path))) {
    const id = addEvidence(file.path, "xml-navigation");
    approach.push(finding("observed", "AndroidX XML Navigation", [id]));
    for (const match of file.content.matchAll(/<(fragment|activity|dialog|navigation)\b[^>]*?(?:android:)?id="@\+?id\/([^"}]+)"[^>]*>/g)) {
      if (match[2]) nodes.push({ status: "observed", id: match[2], kind: match[1] ?? "destination", source: file.path, evidenceIds: [id] });
    }
    for (const match of file.content.matchAll(/<action\b[^>]*?(?:android:)?id="@\+?id\/([^"}]+)"[^>]*?app:destination="@id\/([^"}]+)"/g)) {
      if (match[1] && match[2]) {
        const prefix = file.content.slice(0, match.index);
        const preceding = [...prefix.matchAll(/<(?:fragment|activity|dialog|navigation)\b[^>]*?(?:android:)?id="@\+?id\/([^"}]+)"/g)].at(-1)?.[1];
        edges.push({ status: "observed", from: preceding ?? match[1], to: match[2], source: file.path, evidenceIds: [id] });
      }
    }
  }
  for (const file of [...files.values()].filter((item) => item.path.endsWith(".kt") && /\bNavHost\s*\(/.test(item.content))) {
    const id = addEvidence(file.path, "compose-navigation");
    approach.push(finding("observed", "Navigation Compose", [id]));
    for (const match of file.content.matchAll(/\bcomposable(?:<[^>]+>)?\s*\(\s*(?:route\s*=\s*)?["']([^"']+)["']/g)) {
      if (match[1]) nodes.push({ status: "observed", id: match[1], kind: "composable", source: file.path, evidenceIds: [id] });
    }
  }
  for (const file of [...files.values()].filter((item) => /AndroidManifest\.xml$/.test(item.path))) {
    const id = addEvidence(file.path, "manifest-component");
    for (const match of file.content.matchAll(/<(activity|activity-alias)\b[^>]*?android:name=["']([^"']+)["']/g)) {
      if (match[2]) nodes.push({ status: "observed", id: match[2], kind: match[1] ?? "activity", source: file.path, evidenceIds: [id] });
    }
  }
  for (const file of [...files.values()].filter((item) => /\.(?:kt|java)$/.test(item.path))) {
    const fragment = file.content.match(/\bclass\s+(\w+Fragment)\b[^\n{]*(?::|extends)\s*[\w.]*Fragment\b/);
    const activity = file.content.match(/\bclass\s+(\w+Activity)\b[^\n{]*(?::|extends)\s*[\w.]*(?:ComponentActivity|AppCompatActivity|Activity)\b/);
    if (fragment?.[1]) nodes.push({ status: "observed", id: fragment[1], kind: "fragment", source: file.path, evidenceIds: [addEvidence(file.path, "fragment-component")] });
    if (activity?.[1]) nodes.push({ status: "observed", id: activity[1], kind: "activity", source: file.path, evidenceIds: [addEvidence(file.path, "activity-component")] });
  }
  if (!approach.length) approach.push(finding<string>("unknown", null, [], "No supported XML or Compose navigation declaration was found."));
  return { approach: dedupeFindings(approach), nodes: dedupeBy(nodes, (item) => `${item.source}:${item.id}`), edges: dedupeBy(edges, (item) => `${item.source}:${item.from}:${item.to}`) };
}

function detectEntryPoints(
  manifestFiles: string[],
  files: Map<string, ScannedFile>,
  addEvidence: (path: string, detector: string, excerpt?: string) => string,
  finding: <T>(status: EvidenceStatus, value: T | null, ids: string[], reasoning?: string | null, confidence?: number | null) => Finding<T>,
): Array<Finding<string>> {
  const results: Array<Finding<string>> = [];
  for (const path of manifestFiles) {
    const content = files.get(path)?.content ?? "";
    const manifestId = addEvidence(path, "android-entry-point");
    for (const match of content.matchAll(/<(activity|activity-alias)\b([^>]*)>([\s\S]*?)<\/\1>/g)) {
      const name = match[2]?.match(/android:name=["']([^"']+)["']/)?.[1];
      const body = match[3] ?? "";
      if (name && /android\.intent\.action\.MAIN/.test(body) && /android\.intent\.category\.LAUNCHER/.test(body)) {
        results.push(finding("observed", name, [manifestId], "Launcher activity declared by the Android manifest."));
      }
    }
    const application = content.match(/<application\b[^>]*?android:name=["']([^"']+)["']/)?.[1];
    if (application) results.push(finding("observed", application, [manifestId], "Application class declared by the Android manifest."));
  }
  if (!results.length) results.push(finding<string>("unknown", null, [], "No explicit launcher activity or custom Application class was observed."));
  return dedupeFindings(results);
}

function detectSourcePackages(
  files: Map<string, ScannedFile>,
  addEvidence: (path: string, detector: string, excerpt?: string) => string,
  finding: <T>(status: EvidenceStatus, value: T | null, ids: string[], reasoning?: string | null, confidence?: number | null) => Finding<T>,
): Array<Finding<string>> {
  const packages = new Map<string, string[]>();
  for (const file of files.values()) {
    if (!/(?:^|\/)src\/main\/(?:java|kotlin)\/.*\.(?:kt|java)$/.test(file.path)) continue;
    const name = file.content.match(/^\s*package\s+([A-Za-z_][\w.]*)/m)?.[1];
    if (!name) continue;
    const paths = packages.get(name) ?? [];
    paths.push(file.path);
    packages.set(name, paths);
  }
  const ranked = [...packages.entries()].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0])).slice(0, 12);
  if (!ranked.length) return [finding<string>("unknown", null, [], "No Kotlin or Java package declarations were observed under main source sets.")];
  return ranked.map(([name, paths]) => finding("observed", name, paths.slice(0, 3).map((path) => addEvidence(path, "source-package", name)), "Representative package ranked by observed main-source files."));
}

function detectTests(
  paths: string[],
  files: Map<string, ScannedFile>,
  addEvidence: (path: string, detector: string, excerpt?: string) => string,
  finding: <T>(status: EvidenceStatus, value: T | null, ids: string[], reasoning?: string | null, confidence?: number | null) => Finding<T>,
): Array<Finding<string>> {
  const patterns: Array<[string, RegExp]> = [
    ["Local unit tests", /\/src\/test\//],
    ["Instrumentation tests", /\/src\/androidTest\//],
    ["Screenshot tests", /(?:paparazzi|roborazzi|screenshot)/i],
    ["JUnit", /org\.junit|junit[:.]/],
    ["Kotest", /io\.kotest/],
    ["Robolectric", /robolectric/i],
    ["Espresso", /androidx\.test\.espresso/],
  ];
  const results: Array<Finding<string>> = [];
  for (const [label, pattern] of patterns) {
    const matches = paths.filter((path) => pattern.test(`${path}\n${files.get(path)?.content ?? ""}`));
    if (matches.length) results.push(finding("observed", label, matches.slice(0, 5).map((path) => addEvidence(path, "test-tooling", label))));
  }
  if (!results.length) results.push(finding<string>("unknown", null, [], "No supported test convention was observed."));
  return results;
}

function detectQuality(
  files: Map<string, ScannedFile>,
  addEvidence: (path: string, detector: string, excerpt?: string) => string,
  finding: <T>(status: EvidenceStatus, value: T | null, ids: string[], reasoning?: string | null, confidence?: number | null) => Finding<T>,
): Array<Finding<string>> {
  const patterns: Array<[string, RegExp]> = [
    ["Android Lint", /\blint\s*\{|lintOptions|lint-baseline/i],
    ["Detekt", /io\.gitlab\.arturbosch\.detekt|detekt\.yml/i],
    ["ktlint", /ktlint/i],
    ["Spotless", /com\.diffplug\.spotless|spotless\s*\{/i],
    ["Kover", /kotlinx-kover|org\.jetbrains\.kotlinx\.kover/i],
    ["JaCoCo", /jacoco/i],
  ];
  const results: Array<Finding<string>> = [];
  for (const [label, pattern] of patterns) {
    const matches = [...files.values()].filter((file) => pattern.test(`${file.path}\n${file.content}`));
    if (matches.length) results.push(finding("observed", label, matches.slice(0, 5).map((file) => addEvidence(file.path, "quality-tooling", label))));
  }
  if (!results.length) results.push(finding<string>("unknown", null, [], "No supported static-analysis configuration was observed."));
  return results;
}

function isCiFile(path: string): boolean {
  return /^\.github\/workflows\/.*\.ya?ml$/.test(path) || /^\.gitlab-ci\.yml$/.test(path) || /(^|\/)(?:Jenkinsfile|bitrise\.yml|azure-pipelines\.yml)$/.test(path) || /^\.circleci\/config\.yml$/.test(path);
}

function extractGradleCommands(content: string): string[] {
  const commands: string[] = [];
  for (const line of content.split(/\r?\n/)) {
    const match = line.match(/(?:^|\s)((?:\.\/)?gradlew(?:\.bat)?\s+[^#\r\n"']+)/);
    if (match?.[1]) {
      const command = match[1].trim().replace(/\s+/g, " ");
      if (!/(?:secret|token|password|credential|signing|api[_-]?key|\$\{\{)/i.test(command)) commands.push(command);
    }
  }
  return commands;
}

function detectVariants(contents: string[]): { buildTypes: string[]; productFlavors: string[] } {
  const buildTypes = new Set<string>();
  const productFlavors = new Set<string>();
  for (const content of contents) {
    const buildBlock = namedBlock(content, "buildTypes");
    const flavorBlock = namedBlock(content, "productFlavors");
    for (const match of buildBlock.matchAll(/(?:create|getByName|maybeCreate)\s*\(\s*["']([^"']+)["']|\b(debug|release)\s*\{/g)) {
      const name = match[1] ?? match[2];
      if (name) buildTypes.add(name);
    }
    for (const match of flavorBlock.matchAll(/(?:create|maybeCreate)\s*\(\s*["']([^"']+)["']|\b([A-Za-z][\w-]*)\s*\{/g)) {
      const name = match[1] ?? match[2];
      if (name && !["productFlavors", "matchingFallbacks"].includes(name)) productFlavors.add(name);
    }
  }
  return { buildTypes: sorted(buildTypes), productFlavors: sorted(productFlavors) };
}

function namedBlock(content: string, name: string): string {
  const start = content.search(new RegExp(`\\b${name}\\s*\\{`));
  if (start < 0) return "";
  let depth = 0;
  let opened = false;
  for (let index = start; index < content.length; index += 1) {
    if (content[index] === "{") depth += 1, (opened = true);
    else if (content[index] === "}") depth -= 1;
    if (opened && depth === 0) return content.slice(start, index + 1);
  }
  return content.slice(start);
}

function sorted<T>(values: Iterable<T>): T[] {
  return [...values].sort((a, b) => String(a).localeCompare(String(b)));
}

function dedupeFindings(values: Array<Finding<string>>): Array<Finding<string>> {
  return dedupeBy(values, (item) => `${item.status}:${item.value ?? ""}`);
}

function dedupeBy<T>(values: T[], key: (item: T) => string): T[] {
  const map = new Map<string, T>();
  for (const value of values) if (!map.has(key(value))) map.set(key(value), value);
  return [...map.values()];
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
