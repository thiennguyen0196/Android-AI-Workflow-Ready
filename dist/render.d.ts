import type { AdoptionProfile, RepositoryModel, WorkflowConfig } from "./types.js";
export declare const AGENTS_START = "<!-- android-ai-workflow:start -->";
export declare const AGENTS_END = "<!-- android-ai-workflow:end -->";
export declare const CONFIG_START = "# android-ai-workflow:config:start";
export declare const CONFIG_END = "# android-ai-workflow:config:end";
export interface RenderedFile {
    content: string;
    executable: boolean;
    userEditable: boolean;
}
export declare function defaultConfig(): WorkflowConfig;
export declare function normalizeConfig(value: unknown): WorkflowConfig;
export declare function renderRepositoryFiles(model: RepositoryModel, config: WorkflowConfig, profile: AdoptionProfile, existingConfig: string | null): Map<string, RenderedFile>;
export declare function renderAgentsSection(model: RepositoryModel, profile: AdoptionProfile): string;
export declare function renderConfigSection(featuresAlreadyEnabled?: boolean): string;
export declare function renderModuleAgentsSections(model: RepositoryModel): Map<string, string>;
