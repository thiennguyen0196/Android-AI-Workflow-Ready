export interface ValidationResult {
    errors: string[];
    warnings: string[];
}
export declare function validateAdoption(root: string): ValidationResult;
