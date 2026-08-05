---
name: perform-chore
description: Perform non-feature Android repository maintenance such as Gradle configuration, dependency updates, tool configuration, CI housekeeping, or generated-file policy changes. Use for chores and maintenance that should not alter product behavior.
---

# Perform Chore

1. Define the maintenance outcome and confirm product behavior must remain unchanged.
2. Read the build/test reference and the exact configuration files involved. Do not run upgrades or generators merely to discover the repository.
3. Prefer the existing Gradle convention, version catalog, CI action, or standard tool over new wrappers and abstractions.
4. Show dependency/version changes and compatibility impact before applying them. Obtain explicit approval for new production dependencies.
5. Keep lockfiles and generated outputs limited to what the chosen tool legitimately changes.
6. Run the narrow configuration check plus `node scripts/verify-ai-change.mjs`.
7. If build architecture or tooling changed, run `npx @thiennguyen0196/android-ai-workflow@latest update --no-ai` to refresh managed references.
