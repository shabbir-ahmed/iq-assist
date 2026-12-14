# Adversarial testing and recovery hardening

Version 0.14.1 (build 17) addresses failures found by testing outside the generated-speech happy path. All destructive actions target isolated test runtime folders and test-owned processes. The owner’s saved meeting directory is not used.

## Reproduced failures and fixes

| Failure in v0.14.0 | Reproduction | Fixed behavior |
|---|---|---|
| Valid final text lost without a trailing newline | Remove only the final newline from an otherwise complete journal record | Recover the complete JSON value; ignore a genuinely incomplete trailing fragment |
| Malformed metadata breaks the whole History list | Replace one session’s start date with a number; mutate source/date/mode fields | Validate schema field types and canonical dates, retain damaged files, warn and list other valid sessions |
| Burst writes discard already queued text | Queue 300 records synchronously | Drain the accepted prefix, reject additional data with a visible warning, and persist a readable `save-error` session |
| Special files block reads, startup and Quit | Substitute a POSIX FIFO for metadata or the journal | Open without blocking and reject non-regular files; append paths also reject special files |
| Microphone-only text cannot be cleared | Receive only mic text, Stop, then use Clear | Enable Clear for either source’s text or question cards; saved history remains separate |
| Protocol failure is archived as completed | Send a helper line larger than the protocol bound | Carry a failure reason through Stop’s intermediate state and archive it as interrupted |
| Renderer failure is archived as completed | Force the renderer process to crash while saving | Record interruption context, stop capture and preserve the saved text |

The original six targeted storage tests all failed before the storage fixes. The original packaged fault run reproduced three more failing checks: microphone-only Clear, oversized-protocol status and renderer-crash status. Three other packaged checks passed in that baseline. Two earlier attempts failed in the test harness itself (main-module lookup and a generated helper string); those reports remain retained and are excluded from application-failure counts.

The hardened queue also reserves capacity for finalization and declines additional archive starts when overloaded. A 1,000-session burst test verifies that new-session metadata cannot bypass the queue bound, and that a later session can save normally after the queue drains. Actual IO failures stop further data appends behind a potentially torn record; finalization attempts to preserve readable earlier text and an explicit incomplete status.

## Reproduce

On the supported Mac development environment:

```sh
npm run package
npm run check
npm run qualify:adversarial
npm run qualify:history -- --microphone
npm run qualify:menu
```

For targeted deterministic checks:

```sh
node --import tsx --test tests/history-adversarial.test.ts tests/history-replay-fuzz.test.ts
```

The FIFO tests run in timeout-controlled child processes. Temporary folders are removed after each case. They do not fill the real disk, change OS privacy settings or substitute files in the owner’s meeting history.

The replay fuzz test uses 120 fixed seeds and 12,000 interleaved/revised events, comparing journal reconstruction with separate transcript stores for the two sources. A second property checks every byte cut of a terminal record, distinguishing a complete value without newline from a torn fragment. These are deterministic behavior tests, not independent human-ASR evidence.

## Packaged fault matrix

`qualify:adversarial` launches an isolated app with loopback debuggers and temporarily substitutes a task-local capture child through the debugger. It adds no production test-command IPC and injects no references into recognition. The controlled child makes protocol and UI faults deterministic. That part does not qualify real audio capture or recognition.

The eleven final checks cover:

1. Clear through the actual UI after a microphone-only transcript.
2. Thirty cancelled Start tickets with no late child launch.
3. Oversized helper output and interrupted archive status.
4. Abrupt capture-child termination and retained wording.
5. Simulated lock-screen interruption.
6. Simulated suspend interruption.
7. Killing a **real** native capture helper during selected generated-tone capture, with before/after Core Audio inventory equality.
8. A forced renderer crash, capture shutdown and interrupted metadata.
9. Reopening the renderer-crash transcript after app relaunch.
10. Abrupt main-app termination and fixture-child exit through stdin closure.
11. Relaunch recovery of an active journal as interrupted, with identical saved wording and readable text export.

Lock/sleep checks invoke the application’s event handlers; they do not lock or suspend the owner’s Mac. The real native-helper test selects only a generated-tone process and disables transcription/microphone capture. The separate `qualify:history -- --microphone` check exercises actual both-source local recognition with generated speech and an authorized default input, including compact Stop and save/relaunch behavior. Acoustic leakage is expected in that test and does not prove speaker isolation.

## Recorded result and limits

On macOS 26.3 (25D125), arm64, the final v0.14.1 run passed typechecking, **265 JavaScript/TypeScript tests**, all **four native groups**, all **eleven packaged fault checks**, the five-group both-source History qualification and the six-group menu qualification. The final app was packaged and its ad-hoc signature verified. The native capture/ASR algorithms, extraction policy, existing cancellation/window/menu controllers and the owner’s preexisting benchmark edit remain unchanged.

Raw reports, before-fix test output and the verification audit are local-only under `qualification/local/adversarial/`. Exact final report paths are linked from [project status](../PROJECT_STATUS.md). The v0.14.0 package is retained separately as the before-fix artifact.

This pass does not establish live Zoom/Meet/Teams compatibility, actual OS sleep/lock timing, hardware input changes, physical disk-full/disconnect behavior, notarized distribution, speaker isolation or human transcription accuracy. Those release checks remain separate. The owner-deferred human follow-up study is unchanged.
