---
name: new-feature-flow
description: Orchestrate a new Android feature through repository-native implementation, verification, optional task creation, review, and delivery.
---

# New feature flow

Use the installed `$implement-new-feature` plugin skill to place and implement the feature using observed module, architecture, UI, state, dependency, and test patterns. Use a selected task skill only when the developer explicitly requests an external work item. Run `node scripts/verify-ai-change.mjs`; then use `$team-review` and `$create-pr` only when selected and requested.
