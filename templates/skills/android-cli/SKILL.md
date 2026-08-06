---
name: android-cli
description: Use Android SDK command-line tools and connected devices for repository-scoped diagnostics when the developer asks for device, emulator, adb, logcat, package, activity, or instrumentation work.
---

# Android CLI

Read `AGENTS.md` and `docs/references/build-and-test.md`. Confirm the requested device or emulator target before changing state. Prefer repository Gradle tasks for builds and tests, and use installed Android SDK tools only when needed. Show destructive device operations before asking for approval. Never claim a device check ran when no suitable device was available.
