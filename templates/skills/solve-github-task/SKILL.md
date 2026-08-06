---
name: solve-github-task
description: Read an issue-backed GitHub Project task and route its Android work to the correct bug, feature, or refactor flow when the developer asks to solve it.
---

# Solve GitHub Project task

Read `.android-ai/workflow.json` and `.agents/references/project-management.md`; stop unless GitHub Projects and a GitHub origin are configured. Use `github@openai-curated` first to read the issue and Project context. Restate scope and acceptance criteria, then dispatch to `$fix-bug-flow`, `$new-feature-flow`, or `$refactor-flow`. Do not change issue or Project state without immediate approval for the exact mutation.
