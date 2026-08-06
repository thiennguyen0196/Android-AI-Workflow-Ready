---
name: create-github-task
description: Draft and create an issue-backed GitHub Project task for Android work when the developer explicitly requests a task in the configured project.
---

# Create GitHub Project task

Read `.android-ai/workflow.json` and `.agents/references/project-management.md`; stop unless GitHub Projects and a GitHub origin are configured. Use `github@openai-curated` first. Draft the repository, issue title and body, labels, assignees, project, and fields. Show the exact mutation and obtain approval immediately before creating the issue and adding it to the Project. Do not create a draft-only Project item. Use `gh` only for connector gaps and only when `gh auth status` succeeds.
