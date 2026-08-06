import type { AdoptionProfile } from "./types.js";
export interface PluginSetup {
    codexAvailable: boolean;
    marketplaceInstalled: boolean;
    workflowInstalled: boolean;
    githubInstalled: boolean;
    atlassianInstalled: boolean;
    marketplaceSource: string;
    marketplaceIsGit: boolean;
    refreshWorkflow: boolean;
    steps: string[];
}
export type CodexJsonRunner = (args: string[]) => unknown;
export declare function inspectPluginSetup(refreshWorkflow?: boolean, profileOrRunner?: AdoptionProfile | CodexJsonRunner | null, suppliedRunner?: CodexJsonRunner): PluginSetup;
export declare function applyPluginSetup(setup: PluginSetup, runner?: CodexJsonRunner): string[];
