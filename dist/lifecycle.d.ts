import { type ChangePlan, type AdoptionProfile, type RepositoryModel, type WorkflowConfig } from "./types.js";
export declare function buildChangePlan(root: string, model: RepositoryModel, config: WorkflowConfig, profile?: AdoptionProfile, externalSteps?: string[]): ChangePlan;
export declare function buildUninstallPlan(root: string): ChangePlan;
export declare function applyChangePlan(root: string, plan: ChangePlan): void;
export declare function formatPlan(plan: ChangePlan): string;
export declare function extractSection(content: string): string | null;
export declare function extractConfigSection(content: string): string | null;
