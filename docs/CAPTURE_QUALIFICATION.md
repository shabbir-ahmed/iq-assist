# Capture Qualification Results

Version 0.3.0 · 6 December 2026

Status: IMPLEMENTED AND LOCALLY QUALIFIED for the synthetic selected-process capture path on the machine below. Full meeting-client and distribution qualification is pending.

Implementation is a local capture prototype. Product-level transcription, summaries, and their acceptance tests are not implemented by this milestone.

## Tested environment and artifact

| Item | Observed value |
| --- | --- |
| Machine | Apple Silicon arm64 Mac; default output reported as MacBook Pro Speakers |
| OS | macOS 26.3, build 25D125 |
| Toolchain | Swift 6.2.4, macOS SDK 26.2; Node.js 22.15.1 |
| Application | 0.3.0; Electron 45.6.1; React 19.3.1 |
| Native API deployment floor | macOS 14.2; other macOS versions are not qualified by this run |
| Build | Packaged arm64 app, ad-hoc signed for development; no Developer ID identity available |
| Synthetic run | 6 December 2026, 01:25:02–01:27:05 Asia/Dhaka; original evidence uses UTC |
| Raw evidence | `qualification/local/capture-2026-12-05T19-25-02-469Z.json` and matching event log/screenshot |
| Artifact attestation | `qualification/local/tested-artifacts.json`; hashes cover app code archive, native helper, executables, and purpose-string metadata |

The app and helper were tested from the requested `~/JS/interview-question-assistant` project. UI inspection through computer-use tooling was interrupted, but the independent packaged-app automation completed and saved a passing report. The saved screenshot was subsequently inspected.

## Executed checks

| Check | Result and evidence |
| --- | --- |
| TypeScript type checking | PASS |
| Controller tests | PASS, 13 tests: explicit start, input validation, silence/readiness, stale callbacks, Stop race, forced-stop fallback, source loss, malformed/split protocol, cleanup acknowledgement, and native failure reporting |
| Native C metering | PASS: RMS/peak arithmetic, nonfinite sample handling, disabled-callback gate |
| Actual Core Audio discovery | PASS: sources/default output queried; discovery and invalid Start leave the visible resource inventory unchanged |
| Packaged startup | PASS: listening off, no pre-Start tap/device observed, renderer has no `require`/`process` exposure |
| Packaged UI Start | PASS: selected generated-tone audio received through the actual Core Audio path; observed 48,000 Hz and approximately 0.035 RMS |
| Packaged UI Stop | PASS: helper exit confirmed below 500 ms |
| Repeated native sessions | PASS: 20 Start/Stop cycles, no forced termination or reported cleanup error |
| Process isolation | PASS: selected silent playback process remained silent while a different unselected process played an audible tone |
| Source exit | PASS: terminating the selected test process stopped capture without expanding scope |
| Local code signatures | PASS: deep/strict verification of the ad-hoc signed app during packaging |
| Post-run process cleanup | PASS: follow-up process check found no qualification app, capture helper, or runner still running |

The generated tone was synthetic. Real meeting audio was not recorded or uploaded. Microphone exclusion is supported by review of the output-tap implementation and absent microphone input/permission paths; the automation did not independently instrument macOS microphone privacy telemetry. The raw historical test label mentioning microphone exclusion must be interpreted within that boundary.

## Stop measurements

22 explicit Stop measurements include the first UI Stop, 20 repeat cycles, and the isolation test's Stop. Timing measures the application Stop request through capture-helper process closure, not a UI-button paint delay.

| Statistic | Measured time |
| --- | --- |
| Minimum | 6.65 ms |
| Median | 7.96 ms |
| p95, nearest rank | 9.74 ms |
| Maximum | 10.60 ms |
| Acceptance target | Less than 500 ms |
| Forced terminations / reported cleanup errors | 0 / 0 |

These are local measurements on one configuration, not performance guarantees across all Macs. Native teardown acknowledges explicit destroy results; separate-process inventories cannot observe every private tap/device and must not be treated as exhaustive proof of private resource absence.

## Required manual and release follow-up

| Gate | Status | Required verification |
| --- | --- | --- |
| Zoom desktop for Mac | NOT RUN | Real remote interviewer on another device; stable playback, capture scope, Start/Stop, and 30-minute call |
| Teams desktop for Mac | NOT RUN | Same live acceptance flow |
| Google Meet in Chrome for Mac | NOT RUN | Same flow, including browser process/tab scope limitations |
| Wired headset / Bluetooth / AirPods | NOT RUN | Output switching, sample-rate changes, playback integrity, explicit restart, and resource teardown |
| System-audio permission lifecycle | PARTIAL | Working access observed; first-use attribution, denial, revocation, regrant, and upgrade behavior still require controlled manual verification |
| Explicit all-system-audio mode | NOT QUALIFIED | Implementation available; qualify its broad scope separately before claiming support |
| Lock, suspend, crash behavior | PARTIAL | Shutdown paths implemented; actual hardware/OS events need execution evidence |
| VoiceOver / display scaling | NOT RUN | Keyboard order, spoken labels, and 200% app zoom on Retina/external displays |
| Two-hour soak / CPU / RSS | NOT RUN | Execute the full resource-stability profile; short synthetic cycles do not establish it |
| Additional macOS versions / Intel | NOT RUN | No compatibility claim beyond the actual arm64/macOS 26.3 test environment |
| Developer ID / notarization / Gatekeeper | NOT RUN | Requires signing identity and release workflow; do not bypass Gatekeeper or label ad-hoc signatures as production qualification |

No full-product requirement is marked passed solely because the capture prototype passed. This milestone supplies a functioning local capture foundation and reproducible qualification tooling; live-meeting acceptance and the remaining platform gates are outstanding.
