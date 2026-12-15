# Practice microphone answers — P3a

App **0.18.0 (build 21)** · **16 December 2026** · development prototype

Practice now accepts deliberate microphone answers through Apple's free on-device English recognition on Apple silicon/macOS 26+. Typed answers remain usable without microphone permission or speech assets. Questions and optional text guidance remain the existing draft bank; this change adds no automatic grading, answer rewriting or question playback.

## Use Record, Finish, Review and Confirm

1. Stop meeting capture/test playback. Prepare the local English model in **Audio setup**, if needed, before starting Practice. The initial asset download requires a connection; recognition runs locally once ready.
2. Open **Practice interview**, choose profile/session saving options, and start a question. Displaying a question opens no microphone.
3. In an empty new attempt, press **Record answer**. Allow microphone access if macOS asks. Practice uses the **macOS default input**, regardless of meeting-app mute. Room voices and speaker playback can be recognized; the source label does not identify a person.
4. Speak while the visible status says Recording. Interim text can change. Typed editing/profile changes and question advancement wait until recording stops. Explicit text hints remain available and attributable.
5. Press **Finish answer**. Input closes first; queued local recognition gets up to **two seconds** before wording review. Finish is also in the persistent toolbar across navigation. A deadline/error or remaining tentative segment marks the tail unfinished.
6. Review the original microphone slices, recognizer-final/tentative status and editable answer. Check numbers, negation and technical names. Press **Confirm answer wording** only when it represents your intended answer. No recognition result confirms automatically. Blank answers cannot be confirmed.
7. Continue with optional guidance, self-assessment and Next/Retry. To record another take, use a new attempt: after review/confirmation choose **Retry this question**, or Skip then Next. A take cannot overwrite another take in the same attempt.

**Stop recording** immediately freezes accepted wording without waiting for a final. It leaves Practice active for review or typed fallback. **Stop Practice**, native **Session → Stop session (⌘⇧S)**, lock/sleep, renderer failure and quit stop the microphone and invalidate outstanding work. Resume is explicit and never restarts recording. **End Practice and show summary** cancels any recording and retains the unfinished source. No pause/Next/navigation action starts media automatically.

If no text was captured, the typed answer form remains available. If some wording was captured, review/edit it before confirmation. For a fresh take after an empty failed recording, Skip then Next, or End/clear and start another session. Permission/model/device failures do not silently retry, change devices or open meeting-output capture.

## Permission and recovery

Record uses the normal microphone authorization flow. Denied/restricted access shows a typed-entry recovery message. Inspect **System Settings → Privacy & Security → Microphone** for the app/helper requesting access; development and packaged/ad-hoc builds can have different permission identities. Relaunch if macOS requests it, then explicitly start a fresh attempt. The app never resets or changes TCC permission itself.

Missing local assets: Stop Practice and prepare the English model in Audio setup, or type. Missing/changed input, stalled callbacks, unsupported format, recognition failure or helper exit: the available wording is unfinished and preserved for review. Check the macOS input and explicitly retry in a new attempt. No automatic restart follows a late permission grant or device return.

## Bounds and source integrity

| Boundary | Implemented behavior |
|---|---|
| Recording | Five minutes per take; visible incomplete state on limit |
| Startup / Finish | 30-second startup timeout; two-second absolute acceptance deadline after Finish |
| Stop / helper release | Immediate main-process publication freeze; cooperative stop followed by a 300 ms kill fallback; global shutdown waits for release |
| Captured original | Up to 16,000 UTF-16 units and 200 timestamped segments; bound overflow retains prior accepted wording and marks the missing tail |
| Submission | Candidate must shorten to 4,000 UTF-16 units before confirmation; original capture remains separate |
| Protocol | Bounded line/buffer, source/type/timing validation, UTF-8 chunk decoding; malformed input fails visibly |
| Take ownership | Epoch/session/attempt/answer revision plus helper generation; late results cannot mutate a sealed take or confirmed revision |

A new final cannot overwrite an earlier recognizer-final segment. Remaining tentative slices retain their status even when the candidate confirms edited text. Recognizer finality means its output stabilized, not that words or technical content are correct. Text is never semantically repaired to fit references.

## Architecture and retention

Electron's Practice microphone coordinator spawns the existing signed helper with a separate `--practice-microphone` command and a mandatory `record` stdin handshake. That branch owns only default-input AVAudioEngine capture and local recognition. It constructs no meeting `Capture`, process tap, aggregate output device or playback stream. The bounded PCM ring stays in RAM. Ordinary meeting Stop still cancels immediately; graceful finalization is only used by Practice Finish.

The helper stops/removes input before finishing the speech sequence. Finalization ends input, awaits analyzer completion and consumes remaining module results. This uses Apple's [SpeechAnalyzer end-of-input finalization](https://developer.apple.com/documentation/speech/speechanalyzer/finalizeandfinishthroughendofinput()) and [microphone authorization](https://developer.apple.com/documentation/avfoundation/avcapturedevice/requestaccess(for:completionhandler:)). The parent enforces the acceptance deadline even if a timer callback is delayed.

No audio file is saved. With **Save this Practice session** off, recognized wording stays in the current RAM session. With it on, local plaintext archives include interim working drafts/snapshots, original microphone slices/finality, capture status/unfinished flags, candidate edits and confirmed revisions under the existing [Practice retention contract](PRACTICE_HISTORY.md). Saving remains off at launch and fixed before Start. Remember profile alone saves no answers. Read-only history never resumes a microphone; older typed archives remain compatible. Interrupted active capture snapshots stay visibly unfinished; a crash never fabricates a final or restores media.

## Reproduce and assess coverage

Use the repository Node/macOS SDK and run application suites sequentially:

```sh
npm run build
npm run check
npm run package
npm run qualify:practice-microphone
npm run qualify:practice-history
npm run qualify:practice
npm run qualify:resume-import
npm run qualify:navigation
npm run qualify:menu
npm run qualify:compact
npm run qualify:history
```

The microphone runner uses isolated synthetic app data and a loopback main-process debugger for deterministic helper faults. It tests Record/Finish/Review/Confirm, interim/final handling, exact originals, opt-in history/relaunch, global and recording Stop, late-grant/results rejection, two-second timeout, permission/model/format/device/helper errors, typed fallback, mode ownership and 760×650/actual 200% controls. It never modifies permissions. If packaged microphone access is already authorized, it explicitly records a short generated speech sample with saving off; reports retain only counts/hash/status and a synthetic-anchor check. If already denied/restricted, it runs the actual denial path. Other permission states are reported not run; they do not count as successful speech recognition.

Unit checks also exercise accelerated five-minute/startup limits, absolute delayed-timer rejection, text/segment/protocol bounds, double actions, Unicode pipe splits, immutable finals, stale bindings, candidate shortening and archive validation. Native checks reject missing/wrong Record handshakes before permission/input or output-resource creation. Synthetic faults and accelerated timers are lifecycle tests, not physical device or accuracy evidence.

Exact executed results and artifact/report hashes are in [project status](../PROJECT_STATUS.md). A short acoustic smoke does not qualify broad microphone fidelity, permission prompts/revocation, physical device changes, lock/sleep, accessibility, independent bank content or human usability. P3b local question playback remains future scope. The owner-deferred human study and independent reviewer gates remain pending.
