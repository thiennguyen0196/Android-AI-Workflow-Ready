---
name: todo-scan
description: Scan Android source for actionable TODO markers and optionally draft approved tasks in the configured project-management system.
---

# TODO scan

Read `AGENTS.md` and `.agents/references/project-management.md`. Search tracked source and test files for actionable TODO or FIXME markers while excluding generated, vendored, build, and secret paths. Group duplicates and report location, context, risk, and suggested acceptance criteria. Draft tasks through the configured provider skill only when requested; show the complete batch and obtain approval before creating any external items.
