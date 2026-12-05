# Capture Milestone — Implementation Notes

Version 0.3.0 · 6 December 2026

## Implemented scope

Electron/React UI and a Swift helper capture selected process audio or explicitly selected system audio using Core Audio taps. A C callback computes RMS/peak measurements with lock-free atomics. The callback performs no disk, network, UI, or Swift allocation work. This milestone does not buffer/export PCM to a transcription service; that is the next vertical slice.

Sources are actual Core Audio process objects, displayed with PID, name, bundle ID, and current output activity. The user selects exact process objects; the implementation never assumes that a tap inherits child processes. New audio processes sharing the selected bundle identity cause an explicit stop/review. Already-existing unselected processes are not silently included. Browser-tab isolation is not claimed.

The selected tap is private and nonmuting. A private aggregate device supplies float32 input to the meter. Only derived measurements and lifecycle events cross the helper's stdout protocol. Captured audio is not played back, written to disk, or sent over the network. The test-tone action is separate, explicit output playback.

## Lifecycle and permission behavior

- Source discovery does not create a tap, request capture, or open a microphone.
- Only Start spawns the capture helper and sends a validated source selection.
- Native initialization alone does not establish audible access: the UI waits for a nonzero input signal before showing confirmed listening.
- Permission denial/native failures expose an actionable status and native stage/code. The UI opens macOS Privacy & Security without modifying permission settings.
- Silence is ambiguous. The implementation uses no private TCC API and does not substitute microphone/screen permission checks for system-audio authorization.
- Stop invalidates the session generation synchronously. Subsequent native messages cannot restore levels or listening state.
- Stop requests native teardown and waits for process close. A 300 ms fallback terminates an unresponsive helper; forced termination is reported as a qualification failure, not clean cleanup.
- Helper stdin EOF, termination signals, source exit, route change, app exit, lock, and suspend trigger capture shutdown. Wake/unlock do not restart listening.
- Resource teardown disables the callback, stops IO, destroys IO registration and aggregate device, and destroys the tap. Cleanup errors are surfaced.

OS permission denial/revocation may manifest as an error, absent callbacks, or silence depending on the exact OS/build. Automatic attribution of every silence to revoked permission is not promised. The manual permission lifecycle tests remain mandatory before release.

## Code map

| Area | Files |
| --- | --- |
| Capture and source discovery | `native/CaptureHelper.swift` |
| Real-time metering | `native/Meter.c`, `native/Meter.h` |
| Native bundle purpose string | `native/Info.plist` |
| Session and callback guards | `src/controller.ts` |
| Main process and validated IPC | `src/main.ts`, `src/preload.ts` |
| User interface | `src/ui/` |
| Build/package scripts | `scripts/build.mjs`, `scripts/package.mjs` |
| Controller/native tests | `tests/`, `scripts/test-native.mjs` |
| Real packaged-app test | `scripts/qualify.mjs` |

## Packaging and environment

The prototype builds arm64 binaries with a macOS 14.2 deployment floor. Current qualification must name the actual tested macOS version. Intel/universal packaging remains outside the milestone.

Dependencies and the lockfile are pinned. `npm ci` installs the JavaScript toolchain; Electron's binary is downloaded when needed into a project cache through the setup/package scripts. Native builds require Swift supporting `BitwiseCopyable` and the Core Audio tap SDK. The build-local VFS overlay handles a detected obsolete duplicate module map without deleting or editing Command Line Tools files.

Finder metadata can invalidate signing in cloud-synchronized build folders. Build and package from the requested `~/JS` project, not an iCloud-synchronized Documents copy. Generated-artifact metadata cleanup preserves quarantine/security attributes. An ad-hoc signed app supports local development; it does not satisfy the signed/notarized distribution gate.

Optional `IQA_RUNTIME_DIR` redirects Electron runtime caches for test isolation. Optional `IQA_QUALIFICATION_LOG` saves only capture phase, numeric measurements, frame counters, timing, and cleanup status to an absolute caller-specified path. Logging is disabled by default and cannot disable capture controls if writing fails. These files contain no audio or transcripts, but still require normal test-artifact access control.

## Qualification boundaries

The automated packaged-app test generates its own tone, controls the app through a local debugging connection, and selects only the generated process. It checks the actual Core Audio path. The debugging flag is supplied only by the qualification runner; it is not enabled by normal app launch.

The resource inventory observes publicly visible matching objects. Private taps/devices may be hidden from a separate observer; clean helper exit plus successful explicit destroy acknowledgements are essential evidence. An unchanged external inventory alone cannot prove absence of every private resource.

Live Zoom/Teams/Meet, Bluetooth/AirPods routing, first-grant/denial/revocation/regrant, VoiceOver, sleep/wake, two-hour soak, and Gatekeeper/notarization must be recorded separately. Passing a synthetic local test does not pass the full product test plan.
