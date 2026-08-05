---
name: create-github-project-task
description: Draft and create an issue-backed task in a GitHub Project for Android work. Use only when the user explicitly asks to create a GitHub issue, Project item, backlog task, or planned Android work item.
---

# Create GitHub Project Task

1. Resolve the repository, organization/user owner, and target GitHub Project. Never guess when multiple projects match.
2. Gather enough repository evidence to draft a title, context, acceptance criteria, technical notes, dependencies, labels, assignee, links, and requested Project fields.
3. Prefer `github@openai-curated` for repository and issue context. Use authenticated `gh api graphql` only for Project discovery or field mutations the connector does not cover.
4. Show the complete issue and Project mutation plan, including repository, project, field values, labels, and assignee. Obtain explicit approval immediately before writing.
5. Create or reuse the issue, add it to the resolved Project, then set only approved fields. Stop on ambiguous IDs, missing permissions, or partial failures.
6. Confirm the issue/Project item URL and actual field values. Report any mutation that did not complete.
