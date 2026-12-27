# Guided interview microphone answers

**v0.28 follow-up:** the [resume-first microphone journey study](MOCK_INTERVIEW_MICROPHONE_VALIDATION.md) validates actual native recognition, explicit correction/retakes, Pause/Resume and local archive reopening. Finish now counts and focuses the editable recognized wording; capture-error recovery stays beside it. Actual input and injected permission errors are distinguished.

**Current interface (v0.27):** open **Mock interview**. Upload/paste your resume, check the compact selected details and press **Start interview** to confirm and start in one action. Voice/saving controls are inside optional **Interview options**; active sessions keep one toolbar timer and Pause/End/Stop. Detailed review is expandable. See the [current quick-start guide](MOCK_INTERVIEW_QUICK_START.md); the contracts and source/media protections below still apply.

**Saving update (0.22.0):** [Optional Guided saving/history](GUIDED_HISTORY.md) is available before Start. Earlier RAM-only descriptions below apply when saving is off; saved records reopen read-only without media.

Implemented in **0.21.0 (build 24)** · 19 December 2026 · development prototype.

Guided interview supports **Record → Finish → Review → Confirm** with Apple's free local English recognizer. Typed entry stays available. Question playback, Start, Resume and question advance never start recording. This reuses the existing microphone-only driver and native helper; it does not capture meeting output or identify a speaker.

## Candidate journey

1. Confirm your CV and Start a guided session as described in the [session guide](GUIDED_TEXT_INTERVIEW.md). Read the question or explicitly choose Play question. Wait for playback to release before Record.
2. Leave the answer empty and choose **Record answer**. This opens the macOS default microphone for this attempt. macOS may ask for access. The input can hear room/speaker sound; another application's mute button does not control it. No audio file is saved.
3. Watch the live tentative/final wording and microphone level. Text can change during recognition. Typed editing, confirmation, Skip and a new attempt are blocked until the take freezes. The cross-page toolbar keeps **Finish**, Pause, End and Stop accessible.
4. Choose **Finish answer**. Input closes before queued recognition finalizes, with a two-second parent acceptance deadline. Finish opens **Review**, even if no wording was available. It does not confirm an answer or pose another question.
5. Expand **Original microphone wording** to inspect the exact accepted final/tentative segments and their relative times. Edit **Review and correct your answer wording**, then explicitly choose **Confirm reviewed answer and continue**. The correction stays separate from the original source. Confirm records your intended wording, not a correctness score.
6. **Stop recording** freezes immediately, marks an unfinished tail and keeps the text session active. **Pause** also freezes recognition and the session timer. Resume returns to the same question and frozen Review; it never reopens input. Use typing or start a new attempt explicitly.
7. **Keep attempt and start another** archives the current recognized source, capture status, candidate correction and attempt number in the in-memory summary, then provides an empty answer. It never records by itself. Up to four attempts are supported per question. Existing wording must be kept as another attempt before Record can replace the editable field.
8. End, global/native **Session → Stop (⌘⇧S)** and expiry make the session terminal. The summary retains confirmed answers, unfinished drafts and earlier attempts. A fresh interview requires an explicit new Start. Quitting or clearing loses guided data; this slice does not save it to History.

The current typed-only shortcut **Confirm answer and continue** remains available without a recording. A failed/empty microphone take can also be completed by typing and confirming in Review. When no recognized segment was captured, the confirmed answer is marked as typed; the failed capture metadata remains separate.

## Permission, assets and recovery

Live local English transcription currently requires Apple silicon/macOS 26+ and the installed Apple model. Setup reports model/permission status. If the model is not ready, end/stop the guided session and prepare it explicitly in Audio setup, or continue typing. No paid/cloud fallback or automatic model download is added here.

Record is the only input-start action. A denied/restricted microphone, unsupported input format, missing model, device loss, startup timeout, unexpected helper exit or protocol error freezes available wording and leaves typed Review/Confirm usable. Enable access in macOS **System Settings → Privacy & Security → Microphone**, check the default input, and explicitly keep/start another attempt before retrying. The app does not change TCC settings or the meeting application's mute state.

A pending permission grant or recognizer result after Pause/Stop/expiry cannot revive the old take or alter its accepted source. Physical prompt/revocation and real device-change coverage are separate from injected protocol tests; see validation below.

## Source and lifecycle contract

- `src/guided-speech.ts` adapts the existing `PracticeSpeech` driver with a separate coordinator, binding, child and fixed IPC channels. It invokes only native `--practice-microphone`. Manual Practice and meeting transcription keep their own instances/state.
- The main process validates setup/session/revision/epoch/turn/answer-attempt before Record, Finish or Stop touches a child. Driver callbacks additionally validate capture generation and active-take status. Old Finish/Stop/End/draft requests cannot alter a newer answer. There is one recording per answer attempt.
- `src/guided-interview.ts` owns working text, original text, source segments/status, confirmed source kind and three earlier attempts plus the current one. Raw final/tentative recognition is not replaced by candidate edits. Retakes copy the previous attempt; they do not silently erase source. A confirmed microphone correction is the exact candidate-confirmed answer used by the constrained follow-up planner, with original capture remaining attributable in the summary.
- During recording, accepted segments update the working field while editing is locked. At Finish/Stop/error/limit, capture becomes read-only and the editable correction begins from that snapshot. Recognizer-final wording is not automatically verified candidate intent. An unfinished/truncated flag is retained even if the candidate later confirms a correction.
- Pause, End, global Stop, session expiry and interruption freeze the coordinator first or seal the explicit Stop, invalidate scoped callbacks and stop the driver. Resume never reconstructs a recorder or appends new speech to an old take. Starting a new attempt is separate from Record.
- Recognition is bounded to 200 segments / 16,000 UTF-16 units. Startup is limited to 30 seconds, a recording to five minutes and queued Finish acceptance to two seconds. The 15-minute active session deadline is an independent earlier gate; it includes permission waiting, recording and Review. A later queued result is refused before it can beat the session timer callback. Paused time is excluded, while capture remains stopped.
- Candidate working drafts are limited to 16,000 units and confirmed answers to 4,000. Shortening is the candidate's decision; originals are preserved. At most four attempts per question and 24 question turns keep RAM bounded. A finite supported question bank can end earlier than 15 minutes.
- Input and question playback are mutually exclusive through native child teardown. Busy ownership remains until process close, even after the logical source is frozen. Source/import/model/Compact/meeting/manual Practice operations cannot overlap the guide's input owner. A new question can be displayed after explicit confirmation, but no audio starts automatically.
- No raw audio, full raw CV copy, guided profile or answer archive is written by this feature. Guided data remains in RAM; existing meeting/manual Practice saving opt-ins do not save guided answers. Original excerpts/document provenance still belong to confirmed CV facts; microphone segments carry input-source attribution, not speaker identification.

## Validation and reproduction

```sh
npm run check
npm run package
npm run qualify:guided-microphone
```

The deterministic tests cover explicit Record, empty-attempt/media ownership, original final/tentative source and candidate correction, microphone-grounded follow-up/replay, four-attempt retention, stale controls, permission/model/format failures, input loss/exit, queued results after Pause/expiry, startup/record/Finish bounds, overflow and source reset across sessions. Existing manual microphone, guided text and voice tests remain regressions.

The packaged runner uses an isolated runtime and synthetic CV/answers with the renderer offline. If input is **already authorized** and local assets are ready, it explicitly records generated local speech through the actual native helper, checks unconfirmed Finish review and real Stop/Pause/Resume release. Actual recognition is kept only in RAM; the report retains counts/hash and a synthetic-anchor check. It does not change permission settings to obtain a pass. Existing denial is exercised when safe; otherwise that branch is recorded as unexecuted.

A loopback debugger substitutes source/status/permission/device/helper faults and accelerates the isolated main clock for expiry, without production test IPC. Those cases exercise the actual application bridge/coordinator/driver with controlled events; they do not establish physical device/prompt behavior. The runner checks cross-page Finish/Stop, actual 760×650/200% controls, original versus corrected source, late-event rejection, no meeting output taps/archives and no restored microphone/session after relaunch. Screenshots use synthetic source only.

Exact test counts, final reports and artifact/source hashes are recorded in [project status](../PROJECT_STATUS.md). Ignored `qualification/local/guided-microphone/` reports are local evidence, absent from a fresh clone. Keep capture/runner errors and skipped branches explicit; repeats of generated speech are not independent human fidelity evidence.

Fresh permission prompt/revocation, physical unplug/change and lock/sleep, VoiceOver, broader devices/accents/technical terms, human usefulness and a real-time 15-minute soak remain open. Generated-speech/handshake/hash observations do not establish general ASR accuracy or hardware audible timing. The owner-deferred human recording and independent feedback/content review studies remain deferred. Automatic turns, scoring/grammar/delivery feedback and guided saving/history are separate future work.
