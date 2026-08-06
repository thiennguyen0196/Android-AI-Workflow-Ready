---
name: create-jira
description: Draft and create a JIRA work item for Android work when the developer explicitly requests a ticket in the configured JIRA project.
---

# Create JIRA work item

Read `.android-ai/workflow.json` and `.agents/references/project-management.md`; stop if JIRA is not configured. Use `atlassian-rovo@openai-curated-remote` first. Draft the project, issue type, summary, description, acceptance criteria, labels, and links; show the exact mutation and obtain approval immediately before creation. Use a raw API fallback only when the connector cannot complete the operation and the configured token environment variable is present. Never print or persist credentials.
