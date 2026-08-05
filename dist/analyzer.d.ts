import type { AnalysisClaim, RepositoryModel } from "./types.js";
export type AnalysisRunner = (command: string, args: string[], options: {
    input: string;
    encoding: "utf8";
    timeout: number;
    maxBuffer: number;
}) => {
    error?: Error;
    status: number | null;
    stderr: string;
};
export declare function cachedAnalysisFor(model: RepositoryModel, cached: RepositoryModel | null): AnalysisClaim[] | null;
export declare function enrichWithCodex(root: string, model: RepositoryModel, timeoutSeconds: number, runner?: AnalysisRunner): {
    claims: AnalysisClaim[];
    warning: string | null;
};
