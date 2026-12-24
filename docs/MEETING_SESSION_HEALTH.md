# Meeting-session health and explicit recovery

Implemented in **0.24.0 (build 28)** · 24 December 2026 · macOS development prototype.

## Candidate instructions

The full app shows **Meeting audio health** alongside the persistent listening controls. Compact shows the same main-owned state and keeps its Stop and return controls. The latest question remains available during an interruption. Expand **What to check** for the cause limits and recovery instructions. Detailed guidance scrolls within its bounded panel so the listening controls remain reachable.

| Notice | Observation | What to do |
| --- | --- | --- |
| Checking audio | Capture is initializing or no frames have arrived yet | Allow the macOS prompt if requested; Stop is available. No permission failure is inferred. |
| Audio stream responding | Recent callback/sample progress | Check that the selected source is your meeting. This is not a transcription-accuracy or participant-speech guarantee. |
| Quiet audio | Callbacks and sample counters progress with little/no signal for five seconds | The meeting may be silent. If speech is expected, check playback/output. Continue listening or explicitly Stop to review the source. |
| Audio stream stalled | No accepted meter update or callback/sample progress for three seconds, or native stalled flag | Capture stops and the accepted wording freezes. Check playback, route and system-audio access. Choose **Restart listening** or **Review audio source…** explicitly. |
| Selected process no longer available | The native helper reports a selected audio-process identity disappeared | A process may have exited or been recreated. **Refresh and replace source…**, select the intended processes and Apply, then explicitly Start. |
| Audio source needs review | Process set, output route or format changed/became unavailable | Review the selected source and output before Start. |
| Capture interrupted | Unexpected helper/protocol/capture failure | Read the error, check Audio setup and restart explicitly after resources close. |

**Quiet audio continues in the same session.** Signal clears the quiet notice naturally. Silence alone does not establish a permission denial, muted interviewer, exited process, ASR failure or wrong source.

**Stalled capture does not reconnect automatically.** The app stops its helper with bounded cleanup and rejects late native events. The same process becoming audible again does not restart it. Source replacement never falls back to all-system audio or a microphone. An explicitly chosen **All system audio** scope stays system-wide on restart; its review control opens Audio setup. It does not identify which meeting app is alive or exited, because no individual process is selected. Applying/refreshing/cancelling the picker starts no capture.

Restart begins a new capture generation and replaces the live transcript, as a normal Start does. When recovering, the previous question remains separately labeled **Previous capture** until a new question card is captured. Its original wording/source remains expandable; it is not inserted into the new transcript, extractor or saved meeting. Explicit Clear removes it. If full transcript saving was enabled, the interrupted archive and the new session remain separate. Saving stays optional; health does not enable saving or microphone capture.

Start remains disabled while capture/cleanup or another session owns media. Stop remains available while an errored/native-stopped child is still owned; during an already-running teardown it stays visible and the bounded cleanup completes. Forced termination/cleanup errors remain explicit. A source-picker draft drops unavailable identities, while Cancel leaves the applied selection unchanged. Core Audio IDs are checked with PID/bundle identity in the existing picker/Start preflight, so reused IDs do not silently select another application.

## Architecture and thresholds

`MeetingHealthMonitor` is a pure main-owned observer of monotonic receipt time, cumulative callback/sample progress and meeting-output RMS. Limits are five seconds of low signal, a three-second no-progress/update window, a 250 ms watchdog poll and RMS activity threshold 0.0006. These are product heuristics, not clinical/semantic voice detection or measured tail-latency guarantees. Quiet meter updates do not require speech recognition. Microphone/transcript events cannot serve as meeting-output heartbeats.

The watchdog begins after native readiness or the first accepted meter, not while an unaccepted macOS permission prompt is pending. Duplicate readiness does not reset its grace window. Healthy progress requires both cumulative counters to advance; repeated counters, a moving callback counter with frozen samples, missing meter messages and the native stalled indication remain distinct observations of the same recovery-required state. Invalid/regressing/non-integer counters fail through protocol handling instead of being labeled quiet.

`CaptureController` owns the generation, watchdog and child. A stall invalidates acceptance synchronously through Stop, freezes question detection and requests bounded cleanup. Terminal native/error events cannot revive the same child. A queued watchdog tick checks its original generation. Stop/close cancel the timer; no background retry timer or source scan starts a new helper. Main ownership/menu gates remain busy until an errored/stopped child actually closes. Existing native process/route checks remain authoritative; their code is unchanged.

Recovery uses the existing explicit Start ticket/source preflight and cancellation path. No new restart IPC/provider/model is added. A retained question is a cloned presentation snapshot from the earlier generation; new transcript/extractor state starts empty, and the first new card removes that retained snapshot. Original recognized text and source offsets are not normalized or reconstructed. Health state is transient and reset on a new Start; existing meeting history records the interrupted reason and exact accepted segments.

The native `source_lost` event establishes loss of the selected Core Audio identity. It does not independently establish that the meeting application's OS process exited. The packaged real-exit case tests an actual test-owned process death; other identity recreation and hardware causes remain separate cases.

## End-to-end acceptance requirements

| ID | Requirement | Evidence |
| --- | --- | --- |
| MH-01/02 | Nothing starts at launch; explicit selected-process Start retains scope/options and keeps microphone off unless opted in | Controller/Start tests and packaged UI/IPC selection records |
| MH-03/04 | Progressing silence becomes quiet without losing generation/card/Stop; signal clears it without restarting | Monotonic unit boundaries and packaged real-time controlled meters |
| MH-05/06 | Missing updates freeze exact wording/card, close resources, reject late native events and mark opted-in history interrupted | Unit and packaged watchdog/archive assertions |
| MH-07/08 | Review/Cancel/Apply start nothing; explicit Restart labels the old card outside new source/extraction; a new card replaces it | Unit state/source comparisons and full/Compact packaged UI |
| MH-09 | Heartbeats with frozen counters and native stall flags require explicit recovery | Unit and packaged injected protocol |
| MH-10 | Lost selected identity differs from stalled stream; owned-child Stop and forced cleanup retain source/card | Unit and packaged controlled close/kill |
| MH-11/12 | Actual native selected-process exit triggers replacement guidance; stale selection cannot Start; only explicit replacement + Start resumes | Packaged real Core Audio capture, existing local WAV player exit and fresh source selection |
| MH-13 | Route changes get review guidance; narrow/200% full app and Compact wrap controls without overflow | Native layout checks and inspected screenshots |

Reproduce on the supported Mac/Node toolchain:

```sh
npm run typecheck
npm test
npm run package
npm run test:native
npm run qualify:meeting-health
```

`qualify:meeting-health` needs an existing authorized local synthetic WAV. It defaults to the retained local Compact fixture; a fresh clone must supply one through `IQA_HEALTH_FIXTURE=/absolute/path/to/existing-synthetic.wav`. It never generates missing audio or downloads material. Its report binds the file's SHA-256. Do not use a private meeting as a public test artifact.

The packaged runner uses an isolated runtime, offline renderer and loopback main debugger for deterministic protocol/child faults, then a separately scoped **real Core Audio selected-process exit**. It does not open a microphone or download a model. The existing free local English model must already be ready for its transcript/UI Start fixture. Layout screenshots establish renderer layout opportunities, not physical hardware paint or screen-reader usability. Keep initial failures and retries in the evidence.

Run existing navigation/menu/Compact, transcription/question/rapid and meeting-history/adversarial regressions for shared capture changes. Recognition/extraction algorithms and native audio code are unchanged; no new ASR fidelity claim follows from health guidance. Native background-focus acceptance requires an unlocked desktop; a lock-screen-blocked run is not a pass.

## Limits

See [project status](../PROJECT_STATUS.md) and the ignored local verification summary for final results, source/artifact hashes, retained attempts and pending checks. Broader Zoom/Meet/Teams/device/OS combinations, permission revocation, physical route/unplug behavior, lock/sleep/resume, physical accessibility/participant usefulness, false-interruption rates under prolonged load and distribution remain separate qualification gates. No cause is inferred from silence alone; no automatic recovery, audio reconstruction, source broadening or microphone fallback is provided.
