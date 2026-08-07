---
name: android-cli
description: Use when Android work requires adb, emulator, logcat, package, activity, instrumentation, or connected-device diagnostics.
---

# Android CLI

## Speed choice

Before substantive work in a top-level invocation, ask the developer to choose `Fast` or `Standard`. Explain that native Fast mode runs supported models about 1.5x faster at higher credit consumption; Standard uses normal speed and credits. Ask them to set the app speed control or run `/fast on` or `/fast off`, then wait for confirmation. If a parent workflow already supplied a confirmed choice, inherit it and do not ask again. Do not remap role models: keep Sol for planning/review and Terra for implementation/exploration.

## Boundaries

Use repository Gradle tasks for builds and tests. Use Android SDK tools only for device or emulator work that Gradle cannot perform. Never guess a target when more than one device is available.

## Required context

Read `AGENTS.md` and `docs/references/build-and-test.md`. Identify the requested package, activity, test, device state, and repository-proven command. Check that the required SDK tool is installed before relying on it.

## Procedure

1. List targets with `adb devices -l` or `emulator -list-avds`. Confirm the serial or AVD when the request does not identify one unambiguously.
2. Build or install through the repository wrapper and observed task names. Do not invent variants.
3. Scope every adb command with `-s <serial>` when multiple targets exist. Prefer non-mutating inspection such as filtered `logcat`, `dumpsys`, package queries, and instrumentation status.
4. Redact tokens, account data, device identifiers, and unrelated application logs. Capture the smallest time window and filter that can answer the question.
5. For instrumentation, record the exact runner, class or package filter, target, and result.

## Verification

Re-run the narrow observation that proves the requested state or behavior. A build alone does not prove device behavior, and an unavailable device is a verification gap rather than a pass.

## Approvals and stop conditions

Show the exact target and command before uninstalling, clearing data, granting or revoking permissions, rebooting, wiping an emulator, or changing device state. Stop on an offline or unauthorized target, ambiguous package, missing SDK tool, or mismatched build variant.

## Handoff

Report the target, commands run, observations, verification result, and any device or emulator checks that remain unavailable.
