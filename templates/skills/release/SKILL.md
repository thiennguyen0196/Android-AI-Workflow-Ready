---
name: release
description: Use when preparing or publishing an Android release supported by repository release evidence and automation.
---

# Release

## Speed choice

Before substantive work in a top-level invocation, ask the developer to choose `Fast` or `Standard`. Explain that native Fast mode runs supported models about 1.5x faster at higher credit consumption; Standard uses normal speed and credits. Ask them to set the app speed control or run `/fast on` or `/fast off`, then wait for confirmation. If a parent workflow already supplied a confirmed choice, inherit it and do not ask again. Do not remap role models: keep Sol for planning/review and Terra for implementation/exploration.

## Boundaries

Follow only repository-proven release steps. Do not invent versioning, signing, branching, tagging, artifact, or publication conventions.

## Required context

Read `.agents/references/release.md`, `.agents/references/git-strategy.md`, `AGENTS.md`, local release automation, version sources, changelog policy, and current branch/tag state. Resolve the intended version and destination.

## Procedure

1. Confirm the release base, version transition, included commits, release notes, required checks, signing requirements, artifacts, and destination from repository evidence.
2. Verify the working tree and release branch contain only intended changes. Check that the version and changelog agree across all observed sources.
3. Run the repository's full configured verification and any proven release dry-run or artifact validation. Never expose signing or publishing credentials.
4. Present a release plan separating local edits and checks from every external mutation: branch, commit, tag, artifact upload, store or registry publication, and release record.
5. After approval, execute one mutation stage at a time and confirm its result before continuing. Do not automatically retry a partially successful publication.

## Verification

Confirm the final version, tag or branch, artifact identity and checksum when available, destination, and published release URL or state.

## Approvals and stop conditions

Obtain explicit approval immediately before each irreversible or external stage. Stop on a dirty or unexpected tree, failing checks, missing release evidence, version collision, unavailable credentials, or conflicting automation.

## Handoff

Return the version, included range, checks, created commits/tags, artifact locations, publication state, and any manual follow-up.
