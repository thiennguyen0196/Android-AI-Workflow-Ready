export interface PluginSetup {
    codexAvailable: boolean;
    marketplaceInstalled: boolean;
    workflowInstalled: boolean;
    githubInstalled: boolean;
    marketplaceSource: string;
    marketplaceIsGit: boolean;
    refreshWorkflow: boolean;
    steps: string[];
}
export type CodexJsonRunner = (args: string[]) => unknown;
export declare function inspectPluginSetup(refreshWorkflow?: boolean, runner?: CodexJsonRunner): PluginSetup;
export declare function applyPluginSetup(setup: PluginSetup, runner?: CodexJsonRunner): string[];
