export declare const PACKAGE_VERSION = "0.3.0";
export declare const MODEL_SCHEMA_VERSION = 3;
export declare const MANIFEST_SCHEMA_VERSION = 2;
export type EvidenceStatus = "observed" | "inferred" | "recommended" | "unknown";
export interface Evidence {
    id: string;
    status: "observed";
    path: string;
    detector: string;
    excerptHash: string;
    line: number | null;
}
export interface Finding<T> {
    status: EvidenceStatus;
    value: T | null;
    evidenceIds: string[];
    confidence: number | null;
    reasoning: string | null;
}
export interface ModuleInfo {
    status: "observed";
    name: string;
    path: string;
    type: "application" | "library" | "dynamic-feature" | "unknown";
    namespace: string | null;
    dependencies: string[];
    languages: string[];
    ui: string[];
    evidenceIds: string[];
}
export interface NavigationNode {
    status: "observed";
    id: string;
    kind: string;
    source: string;
    evidenceIds: string[];
}
export interface NavigationEdge {
    status: "observed";
    from: string;
    to: string;
    source: string;
    evidenceIds: string[];
}
export interface AnalysisClaim {
    category: string;
    summary: string;
    status: "inferred" | "unknown";
    evidenceIds: string[];
    confidence: number;
    reasoning: string;
}
export interface GitRemoteInfo {
    name: string;
    host: string;
    provider: "github" | "other" | "unknown";
}
export type GitChangeKind = "feature" | "fix" | "refactor" | "chore" | "release" | "hotfix" | "other";
export interface GitBranchConvention {
    kind: GitChangeKind;
    prefix: string;
    examples: string[];
    evidenceIds: string[];
}
export interface GitTicketConvention {
    branch: Finding<string>;
    commit: Finding<string>;
}
export interface GitPullRequestInfo {
    contributionGuides: string[];
    templatePaths: string[];
    conflicts: string[];
}
export interface GitRepositoryInfo {
    analyzedCommits: number;
    remotes: GitRemoteInfo[];
    hasGithubRemote: boolean;
    defaultBranch: Finding<string>;
    integrationBranch: Finding<string>;
    topicBranchBase: Finding<string>;
    branchPrefixes: Array<Finding<string>>;
    branchConventions: GitBranchConvention[];
    ticketPatterns: Array<Finding<string>>;
    ticketConvention: GitTicketConvention;
    commitStyle: Finding<string>;
    mergeFlow: Finding<string>;
    pullRequest: GitPullRequestInfo;
    release: {
        tagPattern: Finding<string>;
        tags: string[];
        branches: string[];
    };
}
export interface RepositoryModel {
    schemaVersion: number;
    packageVersion: string;
    repository: {
        name: string;
        inputDigest: string;
    };
    evidence: Evidence[];
    gradle: {
        settingsFiles: string[];
        buildFiles: string[];
        propertiesFiles: string[];
        wrapper: Finding<string>;
        versionCatalogs: string[];
        conventionPlugins: string[];
    };
    android: {
        manifestFiles: string[];
        buildTypes: string[];
        productFlavors: string[];
        entryPoints: Array<Finding<string>>;
        representativeSourcePackages: Array<Finding<string>>;
    };
    modules: ModuleInfo[];
    stack: Array<Finding<string>>;
    architecture: Array<Finding<string>>;
    features: Array<Finding<string>>;
    navigation: {
        approach: Array<Finding<string>>;
        nodes: NavigationNode[];
        edges: NavigationEdge[];
    };
    tests: Array<Finding<string>>;
    quality: Array<Finding<string>>;
    ci: {
        files: string[];
        gradleCommands: string[];
    };
    git: GitRepositoryInfo;
    existingAiFiles: string[];
    excludedPaths: string[];
    warnings: string[];
    analysisStatus: "not-run" | "accepted";
    analysis: AnalysisClaim[];
}
export type ProjectManagementProvider = "jira" | "github-projects" | "none";
export type GitStrategyMode = "accepted" | "facts-only";
export interface AdoptionProfile {
    schemaVersion: 2;
    projectManagement: {
        provider: ProjectManagementProvider;
        boardUrl: string | null;
        projectKey: string | null;
        connector: "atlassian-rovo@openai-curated-remote" | "github@openai-curated" | null;
        jiraTokenEnvironmentVariable: string | null;
    };
    selectedSkills: string[];
    selectedAgents: string[];
    requiredConnectors: string[];
    gitStrategy: GitStrategyMode;
}
export interface WorkflowConfig {
    schemaVersion: number;
    exclusions: string[];
    protectedPaths: string[];
    analysis: {
        timeoutSeconds: number;
    };
    integrations: {
        figma: boolean;
    };
    verification: {
        timeoutSeconds: number;
        fastChecks: string[];
        fullChecks: string[];
        moduleChecks: Record<string, string[]>;
    };
}
export interface ManagedFileRecord {
    hash: string;
    kind: "file" | "agents-section" | "config-section";
    executable: boolean;
    userEditable: boolean;
    provenance: string;
}
export interface OwnershipManifest {
    schemaVersion: number;
    packageVersion: string;
    inputDigest: string;
    files: Record<string, ManagedFileRecord>;
}
export interface PlannedChange {
    path: string;
    action: "create" | "update" | "delete";
    before: string | null;
    after: string | null;
    executable: boolean;
}
export interface ChangePlan {
    changes: PlannedChange[];
    conflicts: string[];
    externalSteps: string[];
    warnings: string[];
}
