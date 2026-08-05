import { type RepositoryModel, type WorkflowConfig } from "./types.js";
export declare class UnsupportedRepositoryError extends Error {
}
export declare function scanRepository(root: string, config: WorkflowConfig): RepositoryModel;
