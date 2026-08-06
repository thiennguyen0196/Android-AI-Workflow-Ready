import type { AdoptionProfile, GitStrategyMode, ProjectManagementProvider, RepositoryModel } from "./types.js";
export declare const SKILL_NAMES: readonly ["android-cli", "brainstorm-android-task", "create-jira", "create-github-task", "create-pr", "fix-bug-flow", "new-feature-flow", "refactor-flow", "release", "solve-jira", "solve-github-task", "team-review", "todo-scan"];
export declare const AGENT_NAMES: readonly ["repo-explorer", "critic-reviewer", "test-writer", "android-architect", "api-compat-checker", "android-planner", "android-implementer"];
export declare const CORE_SKILLS: string[];
export declare const CORE_AGENTS: string[];
export declare function defaultProfile(model: RepositoryModel): AdoptionProfile;
export declare function profileFor(model: RepositoryModel, value: {
    provider: ProjectManagementProvider;
    boardUrl: string | null;
    projectKey: string | null;
    skills: string[];
    agents: string[];
    gitStrategy: GitStrategyMode;
    jiraTokenEnvironmentVariable?: string | null;
}): AdoptionProfile;
export declare function normalizeProfile(value: unknown, model: RepositoryModel): AdoptionProfile;
export declare function validateProfile(profile: AdoptionProfile, model: RepositoryModel): string[];
export declare function recommendedAgents(model: RepositoryModel): string[];
export declare function hasReleaseEvidence(model: RepositoryModel): boolean;
