import { lstatSync, readFileSync } from "node:fs";
import { basename, dirname, extname, resolve } from "node:path";
import {
  MODEL_SCHEMA_VERSION,
  PACKAGE_VERSION,
  type Evidence,
  type EvidenceStatus,
  type Finding,
  type GitChangeKind,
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
  const managedFilePaths = new Set(Object.entries(previousManifest?.files ?? {}).filter(([, record]) => record.kind === "file").map(([path]) => path));
  const discoveredPaths = listFiles(root).filter((path) => !isExcluded(path, config.exclusions) && !managedFilePaths.has(path) && path !== ".android-ai/manifest.json");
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
  const pluginAliases = detectPluginAliases(files);
  const androidEvidence = [...files.values()].filter((file) => {
    if (/com\.android\.(?:application|library|dynamic-feature)|libs\.plugins\.[\w.]*android[\w.]*(?:application|library|dynamic.feature)/i.test(file.content)) return true;
    return [...file.content.matchAll(/alias\s*\(\s*libs\.plugins\.([\w.]+)/g)].some((match) => isAndroidPlugin(resolvePlugin(pluginAliases, match[1] ?? "")));
  });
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

  const moduleNames = detectModuleNames(settingsFiles, files, buildFiles).filter((name) => !/^:(?:build-logic|buildSrc)(?::|$)/.test(name));
  const modules = moduleNames.map((name) => detectModule(name, moduleNames, pluginAliases, files, paths, addEvidence));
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
  const gitInfo = detectGitRepository(root, files, paths, addEvidence, finding);
  const existingAiFiles = sorted(paths.filter((path) => {
    if (managedFilePaths.has(path) || !/(^|\/)(?:AGENTS(?:\.override)?\.md|\.codex\/|\.agents\/skills\/|\.mcp\.json$|hooks\.json$)/.test(path)) return false;
    const record = previousManifest?.files[path];
    if (!record) return true;
    const content = files.get(path)?.content ?? "";
    if (record.kind === "agents-section") return withoutManagedSection(content, "<!-- android-ai-workflow:start -->", "<!-- android-ai-workflow:end -->").trim().length > 0;
    if (record.kind === "config-section") return withoutManagedSection(content, "# android-ai-workflow:config:start", "# android-ai-workflow:config:end").trim().length > 0;
    return false;
  }));
  const digestInput = [...files.values()]
    .filter((file) => !managedPaths.has(file.path) && !/(^|\/)(?:AGENTS(?:\.override)?\.md|\.android-ai\/|\.codex\/|\.agents\/)/.test(file.path))
    .map((file) => `${file.path}\u0000${file.hash}`)
    .sort()
    .join("\n");
  const gitDigestInput = JSON.stringify(gitInfo);

  for (const file of androidEvidence) addEvidence(file.path, "android-gradle-plugin", "com.android");
  settingsFiles.forEach((path) => addEvidence(path, "gradle-settings"));
  ciFiles.forEach((path) => addEvidence(path, "ci-config"));

  const model: RepositoryModel = {
    schemaVersion: MODEL_SCHEMA_VERSION,
    packageVersion: PACKAGE_VERSION,
    repository: { name: basename(root), inputDigest: sha256(`scanner-v3\n${config.exclusions.join("\n")}\n${digestInput}\n${gitDigestInput}`) },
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
    git: gitInfo,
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

function withoutManagedSection(content: string, startMarker: string, endMarker: string): string {
  const start = content.indexOf(startMarker);
  const end = content.indexOf(endMarker);
  if (start < 0 || end < start) return content;
  return `${content.slice(0, start)}${content.slice(end + endMarker.length)}`;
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
    const base = dirname(path);
    const prefix = base === "." ? "" : `:${base.split("/").join(":")}`;
    const content = files.get(path)?.content ?? "";
    for (const match of content.matchAll(/\binclude\s*\(([^)]*)\)|\binclude\s+([^\n]+)/g)) {
      const args = match[1] ?? match[2] ?? "";
      for (const quoted of args.matchAll(/["'](:[^"']+)["']/g)) names.add(`${prefix}${quoted[1] ?? ""}`);
    }
  }
  if (!names.size) {
    for (const path of buildPaths) {
      const dir = dirname(path);
      if (dir !== ".") names.add(`:${dir.split("/").join(":")}`);
    }
  }
  return sorted([...names].filter(Boolean));
}

function detectModule(
  name: string,
  moduleNames: string[],
  pluginAliases: Map<string, string>,
  files: Map<string, ScannedFile>,
  paths: string[],
  addEvidence: (path: string, detector: string, excerpt?: string) => string,
): ModuleInfo {
  const modulePath = name.slice(1).split(":").join("/");
  const buildPath = [`${modulePath}/build.gradle.kts`, `${modulePath}/build.gradle`].find((path) => files.has(path));
  const content = buildPath ? files.get(buildPath)?.content ?? "" : "";
  let type: ModuleInfo["type"] = "unknown";
  const appliedPlugins = [
    ...[...content.matchAll(/(?:id\s*\(?\s*|apply\s+plugin:\s*)["']([^"']+)["']/g)].map((match) => resolvePlugin(pluginAliases, match[1] ?? "")),
    ...[...content.matchAll(/alias\s*\(\s*libs\.plugins\.([\w.]+)/g)].map((match) => resolvePlugin(pluginAliases, match[1] ?? "")),
  ];
  if (appliedPlugins.some((id) => /(?:dynamic[-.]feature|com\.android\.dynamic-feature)/i.test(id))) type = "dynamic-feature";
  else if (appliedPlugins.some((id) => /(?:^|\.)android\.application(?:\.|$)/i.test(id) || id === "com.android.application")) type = "application";
  else if (appliedPlugins.some((id) => /(?:^|\.)android\.library(?:\.|$)/i.test(id) || id === "com.android.library")) type = "library";
  const namespace = content.match(/\bnamespace\s*(?:=\s*)?["']([^"']+)["']/)?.[1] ?? null;
  const dependencies = new Set<string>();
  for (const match of content.matchAll(/project\s*\(\s*(?:path\s*=\s*)?["'](:[^"']+)["']\s*\)|project\s*\(\s*["'](:[^"']+)["']/g)) {
    const dependency = match[1] ?? match[2];
    if (dependency) dependencies.add(dependency);
  }
  const accessors = new Map(moduleNames.map((moduleName) => [moduleAccessor(moduleName), moduleName]));
  for (const match of content.matchAll(/\bprojects\.([A-Za-z_][\w.]*)/g)) {
    const dependency = match[1] ? accessors.get(match[1]) : null;
    if (dependency && dependency !== name) dependencies.add(dependency);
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

function detectPluginAliases(files: Map<string, ScannedFile>): Map<string, string> {
  const aliases = new Map<string, string>();
  for (const file of files.values()) {
    if (!/(^|\/)gradle\/.*\.versions\.toml$/.test(file.path)) continue;
    const plugins = namedTomlSection(file.content, "plugins");
    for (const line of plugins.split(/\r?\n/)) {
      const match = line.match(/^\s*([A-Za-z0-9_.-]+)\s*=\s*(?:\{[^}]*\bid\s*=\s*["']([^"']+)["']|["']([^"']+)["'])/);
      const alias = match?.[1];
      const id = match?.[2] ?? match?.[3];
      if (alias && id) aliases.set(alias.replace(/[-_]/g, "."), id);
    }
  }
  for (const file of files.values()) {
    if (!/(^|\/)(?:build-logic|buildSrc)\/.*\.gradle\.kts$/.test(file.path)) continue;
    for (const match of file.content.matchAll(/\bid\s*=\s*["']([^"']+)["'][\s\S]{0,800}?\bimplementationClass\s*=\s*["']([^"']+)["']/g)) {
      const id = match[1];
      const className = match[2]?.split(".").at(-1);
      const implementation = className ? [...files.values()].find((candidate) => /(^|\/)(?:build-logic|buildSrc)\//.test(candidate.path) && new RegExp(`\\bclass\\s+${escapeRegex(className)}\\b`).test(candidate.content)) : null;
      const androidId = implementation?.content.match(/com\.android\.(application|library|dynamic-feature)/)?.[0];
      if (id && androidId) aliases.set(id, androidId);
    }
  }
  return aliases;
}

function namedTomlSection(content: string, name: string): string {
  const match = content.match(new RegExp(`(?:^|\\n)\\[${name}\\]\\s*\\n([\\s\\S]*?)(?=\\n\\[[^\\]]+\\]|$)`));
  return match?.[1] ?? "";
}

function isAndroidPlugin(id: string): boolean {
  return /com\.android\.(?:application|library|dynamic-feature)|(?:^|\.)android\.(?:application|library|dynamic[.-]feature)$/i.test(id);
}

function resolvePlugin(aliases: Map<string, string>, value: string): string {
  const first = aliases.get(value) ?? value;
  return aliases.get(first) ?? first;
}

function moduleAccessor(name: string): string {
  return name.slice(1).split(":").map((segment) => segment.replace(/-([a-z0-9])/g, (_, value: string) => value.toUpperCase())).join(".");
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

function detectGitRepository(
  root: string,
  files: Map<string, ScannedFile>,
  paths: string[],
  addEvidence: (path: string, detector: string, excerpt?: string) => string,
  finding: <T>(status: EvidenceStatus, value: T | null, ids: string[], reasoning?: string | null, confidence?: number | null) => Finding<T>,
): RepositoryModel["git"] {
  const refs = safeGit(root, ["for-each-ref", "--count=200", "--format=%(refname)", "refs/heads", "refs/remotes"]).split(/\r?\n/).filter(Boolean);
  const tags = safeGit(root, ["tag", "--sort=-creatordate"]).split(/\r?\n/).filter(Boolean).slice(0, 200);
  const remotes = dedupeBy(
    safeGit(root, ["remote", "-v"]).split(/\r?\n/).slice(0, 200).flatMap((line) => {
      const match = line.match(/^(\S+)\s+(\S+)\s+\((?:fetch|push)\)$/);
      if (!match?.[1] || !match[2]) return [];
      const host = remoteHost(match[2]);
      return [{ name: match[1], host, provider: host === "github.com" || host.endsWith(".github.com") ? "github" as const : host ? "other" as const : "unknown" as const }];
    }),
    (remote) => `${remote.name}:${remote.host}:${remote.provider}`,
  );
  const rawLog = safeGit(root, ["log", "-200", "--format=%s%x1f%P%x1e"]);
  const commits = rawLog.split("\x1e").map((record) => record.trim()).filter(Boolean).map((record) => {
    const [subject = "", parents = ""] = record.split("\x1f");
    return { subject: subject.trim(), parents: parents.trim().split(/\s+/).filter(Boolean) };
  });
  const refEvidence = refs.length ? [addEvidence("git:refs", "local-git-refs", refs.join("\n"))] : [];
  const logEvidence = commits.length ? [addEvidence("git:log", "local-git-log-200", commits.map((item) => item.subject).join("\n"))] : [];
  const tagEvidence = tags.length ? [addEvidence("git:tags", "local-git-tags", tags.join("\n"))] : [];
  const remoteEvidence = remotes.length ? [addEvidence("git:remotes", "local-git-remotes", remotes.map((item) => `${item.name}:${item.host}`).join("\n"))] : [];

  const contributionGuides = paths.filter(isContributionGuide).filter((path) => !/^AGENTS\.md$/i.test(path) || developerOwnedContent(files.get(path)?.content ?? "").trim().length > 0);
  const templatePaths = paths.filter(isPullRequestTemplate);
  const guideEvidence = new Map(contributionGuides.map((path) => [path, addEvidence(path, "git-workflow-guidance", developerOwnedContent(files.get(path)?.content ?? ""))]));
  for (const path of templatePaths) addEvidence(path, "pull-request-template");

  const originHead = safeGit(root, ["symbolic-ref", "--quiet", "--short", "refs/remotes/origin/HEAD"]).trim().replace(/^origin\//, "");
  const localBranches = refs.filter((ref) => ref.startsWith("refs/heads/")).map((ref) => ref.slice("refs/heads/".length));
  const remoteBranches = refs.filter((ref) => ref.startsWith("refs/remotes/")).map((ref) => ref.split("/").slice(3).join("/"));
  const branches = sorted(new Set([...localBranches, ...remoteBranches].filter((branch) => branch && branch !== "HEAD")));
  const likelyDefault = originHead || ["main", "master"].find((name) => branches.includes(name)) || safeGit(root, ["branch", "--show-current"]).trim();
  const defaultBranch = likelyDefault
    ? finding(originHead ? "observed" : "inferred", likelyDefault, originHead ? remoteEvidence : refEvidence, originHead ? "origin/HEAD identifies the default branch." : "No origin/HEAD was available; the branch is inferred from local refs.", originHead ? 1 : 0.65)
    : finding<string>("unknown", null, [], "No local default-branch evidence was available.");
  const integration = ["develop", "development", "dev", "next"].find((name) => branches.includes(name) && name !== likelyDefault);
  const integrationBranch = integration
    ? finding("inferred", integration, refEvidence, "A conventional long-lived integration branch exists in local refs.", 0.7)
    : finding<string>("unknown", null, [], "No distinct integration branch was observed in local refs.");

  const firstParentSubjects = new Map<string, string[]>();
  const firstParentEvidence = new Map<string, string>();
  for (const branch of [integration, likelyDefault].filter((value): value is string => Boolean(value))) {
    if (firstParentSubjects.has(branch)) continue;
    const ref = refs.includes(`refs/remotes/origin/${branch}`) ? `origin/${branch}` : branch;
    const subjects = safeGit(root, ["log", ref, "-100", "--first-parent", "--format=%s"]).split(/\r?\n/).filter(Boolean);
    if (!subjects.length) continue;
    firstParentSubjects.set(branch, subjects);
    firstParentEvidence.set(branch, addEvidence(`git:first-parent:${branch}`, "local-git-first-parent-100", subjects.join("\n")));
  }

  const guideBases = contributionGuides.flatMap((path) => extractDocumentedBases(path, developerOwnedContent(files.get(path)?.content ?? ""), guideEvidence.get(path) ?? ""));
  const orderedGuideBases = guideBases.sort((a, b) => a.rank - b.rank || a.path.localeCompare(b.path));
  const preferredGuideBase = orderedGuideBases[0];
  const documentedConflicts = preferredGuideBase
    ? orderedGuideBases.filter((item) => item.value !== preferredGuideBase.value).map((item) => `${item.path} names \`${item.value}\` while ${preferredGuideBase.path} names \`${preferredGuideBase.value}\` as the topic/PR base.`)
    : [];

  const mergedBranchesByBase = new Map<string, string[]>();
  for (const [branch, subjects] of firstParentSubjects) mergedBranchesByBase.set(branch, subjects.flatMap(extractMergedBranch));
  const baseScores = [...mergedBranchesByBase.entries()].map(([branch, merged]) => ({ branch, count: merged.filter(isTopicBranch).length })).sort((a, b) => b.count - a.count || a.branch.localeCompare(b.branch));
  const historyBase = baseScores.find((item) => item.count > 0);
  const topicBranchBase = preferredGuideBase
    ? finding("observed", preferredGuideBase.value, [preferredGuideBase.evidenceId], `Repository guidance in ${preferredGuideBase.path} names the topic or pull-request base.${documentedConflicts.length ? ` Conflicting lower-precedence guidance: ${documentedConflicts.join(" ")}` : ""}`, 1)
    : historyBase
      ? finding("inferred", historyBase.branch, [firstParentEvidence.get(historyBase.branch) ?? ""].filter(Boolean), `${historyBase.count} merged topic branch${historyBase.count === 1 ? "" : "es"} appear on this branch's bounded first-parent history.`, Math.min(0.95, 0.7 + historyBase.count / 100))
      : integration
        ? finding("inferred", integration, refEvidence, "No documented topic base was found; the observed long-lived integration branch is the safest proposal.", 0.7)
        : defaultBranch.value
          ? finding("recommended", defaultBranch.value, defaultBranch.evidenceIds, "No separate integration flow was proven; use the default branch as the proposed topic base.", 0.6)
          : finding<string>("unknown", null, [], "No topic-branch base evidence was available.");

  const prefixes = new Map<string, number>();
  const mergedBranches = [...mergedBranchesByBase.values()].flat();
  for (const branch of [...branches, ...mergedBranches]) {
    const prefix = branch.match(/^([A-Za-z][\w-]*)\//)?.[1]?.toLowerCase();
    if (prefix) prefixes.set(prefix, (prefixes.get(prefix) ?? 0) + 1);
  }
  const branchPrefixes = [...prefixes.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 8)
    .map(([prefix, count]) => finding("observed", `${prefix}/`, [...refEvidence, ...firstParentEvidence.values()], `${count} local ref or merged topic branch${count === 1 ? "" : "es"} use this prefix.`, 1));

  const conventionExamples = new Map<string, string[]>();
  for (const branch of [...branches, ...mergedBranches]) {
    const prefix = branch.match(/^([A-Za-z][\w-]*)\//)?.[1]?.toLowerCase();
    if (!prefix) continue;
    const examples = conventionExamples.get(prefix) ?? [];
    if (!examples.includes(branch) && examples.length < 3) examples.push(branch);
    conventionExamples.set(prefix, examples);
  }
  const branchConventions = [...prefixes.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 12).map(([prefix]) => ({
    kind: branchKind(prefix),
    prefix: `${prefix}/`,
    examples: conventionExamples.get(prefix) ?? [],
    evidenceIds: sorted(new Set([...refEvidence, ...firstParentEvidence.values()])),
  }));

  const searchable = [...branches, ...mergedBranches, ...commits.map((item) => item.subject)];
  const ticketCounts = new Map<string, number>();
  for (const value of searchable) for (const match of value.matchAll(/\b([A-Z][A-Z0-9]+)-\d+\b/g)) if (match[1]) ticketCounts.set(match[1], (ticketCounts.get(match[1]) ?? 0) + 1);
  const ticketPatterns = [...ticketCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 5)
    .map(([key, count]) => finding("observed", `${key}-<number>`, [...refEvidence, ...logEvidence], `${count} branch or commit reference${count === 1 ? "" : "s"} match this ticket key.`, 1));
  const issueReferences = searchable.filter((value) => /(?:^|\s)#\d+\b/.test(value)).length;
  if (issueReferences) ticketPatterns.push(finding("observed", "#<issue-number>", [...refEvidence, ...logEvidence], `${issueReferences} local reference${issueReferences === 1 ? "" : "s"} use GitHub issue notation.`, 1));

  const branchTicketCount = [...branches, ...mergedBranches].filter((value) => /\b[A-Z][A-Z0-9]+-\d+\b|(?:^|[-/])issue-\d+\b/i.test(value)).length;
  const commitTicketCount = commits.filter((item) => /\b[A-Z][A-Z0-9]+-\d+\b|\(#\d+\)/.test(item.subject)).length;
  const ticketConvention = {
    branch: branchTicketCount
      ? finding("observed", "Feature/fix branch: <type>/<task-id>-<slug>", [...refEvidence, ...firstParentEvidence.values()], `${branchTicketCount} local or merged branch name${branchTicketCount === 1 ? "" : "s"} include a task identifier.`, 1)
      : finding("recommended", "Feature/fix branch: <type>/<task-id>-<slug>", [], "No branch ticket convention was observed; require a task ID for feature and fix branches.", null),
    commit: commitTicketCount
      ? finding("observed", "Include the task ID in every feature/fix commit subject", logEvidence, `${commitTicketCount} analyzed commit subject${commitTicketCount === 1 ? "" : "s"} include a task identifier.`, 1)
      : finding("recommended", "Include the task ID in every feature/fix commit subject", logEvidence, "No commit ticket convention was proven; use the provider-specific standard format.", null),
  };

  const styleCommits = commits.filter((item) => item.parents.length <= 1);
  const conventional = styleCommits.filter((item) => /^(?:feat|fix|chore|docs|test|refactor|build|ci|perf|style|revert)(?:\([^)]+\))?!?:\s/i.test(item.subject)).length;
  const conventionalRatio = styleCommits.length ? conventional / styleCommits.length : 0;
  const commitStyle = conventional >= 3 && conventionalRatio >= 0.4
    ? finding("inferred", "Conventional Commits", logEvidence, `${conventional} of ${styleCommits.length} analyzed non-merge commit subjects match Conventional Commits.`, Number(conventionalRatio.toFixed(2)))
    : finding<string>("unknown", null, logEvidence, styleCommits.length ? `Only ${conventional} of ${styleCommits.length} analyzed non-merge subjects match Conventional Commits; confidence is too low.` : "No non-merge commits were available.", styleCommits.length ? Number(conventionalRatio.toFixed(2)) : null);
  const mergeCommits = commits.filter((item) => item.parents.length > 1);
  const pullRequestMerges = mergeCommits.filter((item) => /merge pull request/i.test(item.subject)).length;
  const mergeFlow = pullRequestMerges
    ? finding("observed", "GitHub pull-request merge commits", logEvidence, `${pullRequestMerges} of ${mergeCommits.length} merge commits use GitHub's pull-request subject.`, 1)
    : mergeCommits.length
      ? finding("observed", "Merge commits", logEvidence, `${mergeCommits.length} merge commits were observed; the hosting workflow is not proven.`, 1)
      : finding<string>("unknown", null, logEvidence, commits.length ? "No merge commits were found in the bounded history; squash or rebase flow is not proven." : "No commits were available.");

  const releaseTags = tags.filter((tag) => /^v?\d+\.\d+\.\d+(?:[-+][\w.-]+)?$/.test(tag)).slice(0, 20);
  const releaseBranches = branches.filter((branch) => /^(?:release|hotfix)\//i.test(branch)).slice(0, 20);
  const tagPattern = releaseTags.length
    ? finding("observed", releaseTags.every((tag) => tag.startsWith("v")) ? "v<major>.<minor>.<patch>" : "<major>.<minor>.<patch>", tagEvidence, `${releaseTags.length} semantic version tag${releaseTags.length === 1 ? "" : "s"} were observed locally.`, 1)
    : finding<string>("unknown", null, tagEvidence, "No semantic version release tags were observed locally.");

  const defaultTemplates = templatePaths.filter((path) => /^(?:\.github\/|docs\/)?pull_request_template\.md$/i.test(path));
  const templateConflicts = defaultTemplates.length > 1 ? [`Multiple default pull-request templates were found: ${defaultTemplates.join(", ")}.`] : [];

  return {
    analyzedCommits: commits.length,
    remotes,
    hasGithubRemote: remotes.some((remote) => remote.provider === "github"),
    defaultBranch,
    integrationBranch,
    topicBranchBase,
    branchPrefixes,
    branchConventions,
    ticketPatterns,
    ticketConvention,
    commitStyle,
    mergeFlow,
    pullRequest: { contributionGuides, templatePaths, conflicts: [...documentedConflicts, ...templateConflicts] },
    release: { tagPattern, tags: releaseTags, branches: releaseBranches },
  };
}

function isContributionGuide(path: string): boolean {
  return /^(?:AGENTS\.md|CONTRIBUTING\.md|DEVELOPMENT\.md|\.github\/CONTRIBUTING\.md|docs\/(?:contributing|development|git-workflow)\.md)$/i.test(path);
}

function isPullRequestTemplate(path: string): boolean {
  return /^(?:\.github\/|docs\/)?pull_request_template\.md$/i.test(path) || /^\.github\/pull_request_template\/[^/]+\.md$/i.test(path);
}

function developerOwnedContent(content: string): string {
  return withoutManagedSection(content, "<!-- android-ai-workflow:start -->", "<!-- android-ai-workflow:end -->");
}

function extractDocumentedBases(path: string, content: string, evidenceId: string): Array<{ path: string; value: string; evidenceId: string; rank: number }> {
  const rank = /^AGENTS\.md$/i.test(path) ? 0 : 1;
  const values = new Set<string>();
  for (const line of content.split(/\r?\n/)) {
    if (/\b(?:release|hotfix)\b/i.test(line)) continue;
    for (const pattern of [
      /(?:branch|branches|branching)\s+(?:off|from)\s+[`'"*]*([A-Za-z][\w./-]*)/gi,
      /(?:pull requests?|prs?)\s+(?:target|targeting|into|to)\s+[`'"*]*([A-Za-z][\w./-]*)/gi,
      /(?:topic|feature)\s+branch\s+base\s*(?:is|:|=)\s*[`'"*]*([A-Za-z][\w./-]*)/gi,
    ]) {
      for (const match of line.matchAll(pattern)) {
        const value = match[1]?.replace(/^origin\//, "").replace(/[).,;:]+$/, "");
        if (value && !value.includes("/") && !["where", "which", "the", "a"].includes(value.toLowerCase())) values.add(value);
      }
    }
    if (/\b(?:topic|feature)\s+branch\b/i.test(line)) {
      const usual = line.match(/\b(?:usually|typically)\s+[`'"*]*([A-Za-z][\w.-]*)/i)?.[1]?.replace(/[).,;:]+$/, "");
      if (usual) values.add(usual);
    }
  }
  return [...values].map((value) => ({ path, value, evidenceId, rank }));
}

function extractMergedBranch(subject: string): string[] {
  const match = subject.match(/^Merge pull request #\d+ from \S+?\/(.+)$/i);
  return match?.[1] ? [match[1]] : [];
}

function isTopicBranch(branch: string): boolean {
  return /^(?:feat|feature|fix|bugfix|refactor|chore|task)\//i.test(branch);
}

function branchKind(prefix: string): GitChangeKind {
  if (/^(?:feat|feature)$/.test(prefix)) return "feature";
  if (/^(?:fix|bugfix)$/.test(prefix)) return "fix";
  if (prefix === "refactor") return "refactor";
  if (/^(?:chore|task)$/.test(prefix)) return "chore";
  if (prefix === "release") return "release";
  if (prefix === "hotfix") return "hotfix";
  return "other";
}

function safeGit(root: string, args: string[]): string {
  try {
    return git(root, args);
  } catch {
    return "";
  }
}

function remoteHost(remote: string): string {
  const withoutCredentials = remote.replace(/^[a-z][a-z0-9+.-]*:\/\/[^/@]+@/i, (prefix) => prefix.slice(0, prefix.indexOf("://") + 3));
  const urlHost = withoutCredentials.match(/^[a-z][a-z0-9+.-]*:\/\/([^/:]+)/i)?.[1];
  const scpHost = withoutCredentials.match(/^(?:[^@]+@)?([^:]+):/)?.[1];
  return (urlHost ?? scpHost ?? "").toLowerCase();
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
