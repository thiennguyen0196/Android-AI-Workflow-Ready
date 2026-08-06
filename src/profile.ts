import type { AdoptionProfile, GitStrategyMode, ProjectManagementProvider, RepositoryModel } from "./types.js";

export const SKILL_NAMES = [
  "android-cli",
  "brainstorm-android-task",
  "create-jira",
  "create-github-task",
  "create-pr",
  "fix-bug-flow",
  "new-feature-flow",
  "refactor-flow",
  "release",
  "solve-jira",
  "solve-github-task",
  "team-review",
  "todo-scan",
] as const;

export const AGENT_NAMES = ["repo-explorer", "critic-reviewer", "test-writer", "android-architect", "api-compat-checker", "android-planner", "android-implementer"] as const;

export const CORE_SKILLS = ["brainstorm-android-task", "fix-bug-flow", "new-feature-flow", "refactor-flow", "team-review"];
export const CORE_AGENTS = ["android-implementer", "android-planner", "repo-explorer", "critic-reviewer", "test-writer"];
const DEVELOPMENT_FLOW_SKILLS = ["fix-bug-flow", "new-feature-flow", "refactor-flow"];
const DEVELOPMENT_AGENTS = ["android-planner", "android-implementer"];

export function defaultProfile(model: RepositoryModel): AdoptionProfile {
  return profileFor(model, {
    provider: "none",
    boardUrl: null,
    projectKey: null,
    skills: [...CORE_SKILLS, ...(model.git.hasGithubRemote ? ["create-pr"] : [])],
    agents: CORE_AGENTS,
    gitStrategy: "facts-only",
  });
}

export function profileFor(
  model: RepositoryModel,
  value: {
    provider: ProjectManagementProvider;
    boardUrl: string | null;
    projectKey: string | null;
    skills: string[];
    agents: string[];
    gitStrategy: GitStrategyMode;
    jiraTokenEnvironmentVariable?: string | null;
  },
): AdoptionProfile {
  const connector = value.provider === "jira"
    ? "atlassian-rovo@openai-curated-remote"
    : value.provider === "github-projects" ? "github@openai-curated" : null;
  const connectors = new Set<string>();
  if (connector) connectors.add(connector);
  if (value.skills.some((name) => ["create-pr", "create-github-task", "solve-github-task"].includes(name))) connectors.add("github@openai-curated");
  return {
    schemaVersion: 2,
    projectManagement: {
      provider: value.provider,
      boardUrl: clean(value.boardUrl),
      projectKey: value.provider === "jira" ? clean(value.projectKey)?.toUpperCase() ?? null : null,
      connector,
      jiraTokenEnvironmentVariable: value.provider === "jira" ? clean(value.jiraTokenEnvironmentVariable) ?? "JIRA_API_TOKEN" : null,
    },
    selectedSkills: uniqueSorted(value.skills),
    selectedAgents: uniqueSorted(value.agents),
    requiredConnectors: [...connectors].sort(),
    gitStrategy: value.gitStrategy,
  };
}

export function normalizeProfile(value: unknown, model: RepositoryModel): AdoptionProfile {
  const fallback = defaultProfile(model);
  if (!isRecord(value)) return fallback;
  const pm = isRecord(value.projectManagement) ? value.projectManagement : {};
  const provider = isProvider(pm.provider) ? pm.provider : fallback.projectManagement.provider;
  const skills = validNames(value.selectedSkills, SKILL_NAMES, fallback.selectedSkills);
  const agents = validNames(value.selectedAgents, AGENT_NAMES, fallback.selectedAgents);
  if (value.schemaVersion === 1 && DEVELOPMENT_FLOW_SKILLS.some((name) => skills.includes(name))) {
    skills.push("brainstorm-android-task");
    agents.push(...DEVELOPMENT_AGENTS);
  }
  return profileFor(model, {
    provider,
    boardUrl: stringOrNull(pm.boardUrl),
    projectKey: stringOrNull(pm.projectKey),
    skills,
    agents,
    gitStrategy: value.gitStrategy === "accepted" ? "accepted" : "facts-only",
    jiraTokenEnvironmentVariable: stringOrNull(pm.jiraTokenEnvironmentVariable),
  });
}

export function validateProfile(profile: AdoptionProfile, model: RepositoryModel): string[] {
  const errors: string[] = [];
  const skills = new Set(profile.selectedSkills);
  const agents = new Set(profile.selectedAgents);
  const provider = profile.projectManagement.provider;
  const jiraSkills = ["create-jira", "solve-jira"].filter((name) => skills.has(name));
  const githubTaskSkills = ["create-github-task", "solve-github-task"].filter((name) => skills.has(name));

  if (provider !== "none" && !profile.projectManagement.boardUrl) errors.push(`${provider} requires --board-url.`);
  if (profile.projectManagement.boardUrl && !isHttpUrl(profile.projectManagement.boardUrl)) errors.push("Project-management board URL must be an absolute HTTP(S) URL.");
  if (provider === "jira" && !profile.projectManagement.projectKey) errors.push("JIRA requires --project-key.");
  if (provider === "jira" && profile.projectManagement.projectKey && !/^[A-Z][A-Z0-9_]*$/.test(profile.projectManagement.projectKey)) errors.push("JIRA project key must contain uppercase letters, digits, or underscores and start with a letter.");
  if (provider === "github-projects" && profile.projectManagement.boardUrl && !/^https:\/\/github\.com\/(?:orgs|users)\/[^/]+\/projects\/\d+(?:[/?#]|$)/i.test(profile.projectManagement.boardUrl)) errors.push("GitHub Projects requires an issue-backed Project URL.");
  if (jiraSkills.length && provider !== "jira") errors.push(`${jiraSkills.join(", ")} require JIRA project management.`);
  if (githubTaskSkills.length && provider !== "github-projects") errors.push(`${githubTaskSkills.join(", ")} require GitHub Projects project management.`);
  if (githubTaskSkills.length && !model.git.hasGithubRemote) errors.push(`${githubTaskSkills.join(", ")} require a GitHub remote.`);
  if (skills.has("create-pr") && !model.git.hasGithubRemote) errors.push("create-pr requires a GitHub remote.");
  if (skills.has("release") && !hasReleaseEvidence(model)) errors.push("release requires local release-tag or release-branch evidence.");
  for (const solver of ["solve-jira", "solve-github-task"].filter((name) => skills.has(name))) {
    const missing = DEVELOPMENT_FLOW_SKILLS.filter((name) => !skills.has(name));
    if (missing.length) errors.push(`${solver} requires repository-local development flows: ${missing.join(", ")}.`);
  }
  if (skills.has("brainstorm-android-task") && !agents.has("android-planner")) errors.push("brainstorm-android-task requires the android-planner agent.");
  for (const flow of DEVELOPMENT_FLOW_SKILLS.filter((name) => skills.has(name))) {
    if (!skills.has("brainstorm-android-task")) errors.push(`${flow} requires the brainstorm-android-task skill.`);
    for (const agent of DEVELOPMENT_AGENTS) if (!agents.has(agent)) errors.push(`${flow} requires the ${agent} agent.`);
  }
  if (profile.projectManagement.jiraTokenEnvironmentVariable && !/^[A-Za-z_][A-Za-z0-9_]*$/.test(profile.projectManagement.jiraTokenEnvironmentVariable)) errors.push("JIRA token environment-variable name is invalid.");
  const normalizedProfile = profileFor(model, {
    provider,
    boardUrl: profile.projectManagement.boardUrl,
    projectKey: profile.projectManagement.projectKey,
    skills: profile.selectedSkills,
    agents: profile.selectedAgents,
    gitStrategy: profile.gitStrategy,
    jiraTokenEnvironmentVariable: profile.projectManagement.jiraTokenEnvironmentVariable,
  });
  if (profile.projectManagement.connector !== normalizedProfile.projectManagement.connector) errors.push("Project-management connector does not match the selected provider.");
  if (profile.requiredConnectors.join("\n") !== normalizedProfile.requiredConnectors.join("\n")) errors.push("Connector requirements do not match the selected provider and skills.");
  if (skills.has("team-review")) {
    if (!agents.has("critic-reviewer")) errors.push("team-review requires the critic-reviewer agent.");
    if (!agents.has("test-writer")) errors.push("team-review requires the test-writer agent.");
  }
  return errors;
}

export function recommendedAgents(model: RepositoryModel): string[] {
  const result = [...CORE_AGENTS];
  if (model.modules.length > 1 || model.architecture.some((item) => item.status !== "unknown")) result.push("android-architect");
  if (model.modules.some((module) => module.type === "library")) result.push("api-compat-checker");
  return uniqueSorted(result);
}

export function hasReleaseEvidence(model: RepositoryModel): boolean {
  return Boolean(model.git.release.tags.length || model.git.release.branches.length);
}

function validNames(value: unknown, allowed: readonly string[], fallback: string[]): string[] {
  if (!Array.isArray(value)) return fallback;
  const names = value.filter((item): item is string => typeof item === "string" && allowed.includes(item));
  return uniqueSorted(names);
}

function isProvider(value: unknown): value is ProjectManagementProvider {
  return value === "jira" || value === "github-projects" || value === "none";
}

function clean(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function stringOrNull(value: unknown): string | null {
  return typeof value === "string" ? clean(value) : null;
}

function uniqueSorted(values: string[]): string[] {
  return [...new Set(values)].sort();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function isHttpUrl(value: string): boolean {
  try {
    return ["http:", "https:"].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}
