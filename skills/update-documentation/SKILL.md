---
name: update-documentation
description: Create or update Android repository documentation, README content, KDoc/JavaDoc, architecture notes, setup instructions, or change documentation from verified repository evidence. Use for documentation-only work or docs required by a code change.
---

# Update Documentation

1. Identify the audience, document owner, and behavior or setup the documentation must explain.
2. Verify every technical claim against current code, build files, tests, CI, or generated evidence. Label unresolved facts instead of guessing.
3. Preserve the existing documentation structure, vocabulary, and link style. Do not rewrite unrelated prose.
4. Update generated Android AI references through `android-ai update`; do not hand-edit files recorded as managed.
5. Check local links, commands, module names, routes, and code examples.
6. Run documentation-specific checks when present and `node scripts/verify-ai-change.mjs --list` to disclose relevant code verification without unnecessarily executing it.
7. Report the evidence used and any documentation that remains stale or unknown.
