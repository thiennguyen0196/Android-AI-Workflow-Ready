---
name: solve-jira
description: Read a configured JIRA issue and route its Android work to the correct bug, feature, or refactor flow when the developer asks to solve it.
---

# Solve JIRA issue

Read `.android-ai/workflow.json` and `.agents/references/project-management.md`; stop if JIRA is not configured. Use `atlassian-rovo@openai-curated-remote` first to read the issue. Restate scope and acceptance criteria, then dispatch to `$fix-bug-flow`, `$new-feature-flow`, or `$refactor-flow`. Do not change issue status or fields without showing the exact mutation and receiving immediate approval.
