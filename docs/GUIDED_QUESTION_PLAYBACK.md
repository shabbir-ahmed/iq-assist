# Explicit local question playback

**Current interface (v0.27):** open **Mock interview**. Upload/paste your resume, check the compact selected details and press **Start interview** to confirm and start in one action. Voice/saving controls are inside optional **Interview options**; active sessions keep one toolbar timer and Pause/End/Stop. Detailed review is expandable. See the [current quick-start guide](MOCK_INTERVIEW_QUICK_START.md); the contracts and source/media protections below still apply.

**Saving update (0.22.0):** [Optional Guided saving/history](GUIDED_HISTORY.md) is available before Start. Earlier RAM-only descriptions below apply when saving is off; saved records reopen read-only without media.

Implemented in **0.20.0 (build 23)** · 18 December 2026 · macOS development prototype.

Guided interview can read the current source-backed question using an available native English voice. Preview and question playback each require an explicit action. Guided answers can be typed or [recorded explicitly](GUIDED_MICROPHONE_ANSWERS.md) in v0.21.0. The existing microphone answers in manual Practice still require **Record answer**; nothing here starts that recorder.

## Use it

1. Open **Guided interview** and choose **Load voices** in **Optional local question voice**. This discovers voice metadata without speaking or starting a timer.
2. Choose a voice by its macOS name, language locale and reported gender. Samantha / en-US is an initial preference when present. If absent, choose a voice explicitly. The app excludes Personal Voice and non-English voices. Some stock/novelty voices have unspecified gender; labels are metadata, not a human quality or accent assessment.
3. Before starting an interview, choose **Preview voice**. The fixed preview is: “Hello. I will read the interview questions. You can stop playback at any time.” No CV wording is spoken during preview. Its Stop control remains visible when navigating to another page.
4. Confirm your CV facts and choose **Start 15-minute interview**. Start does not speak. For the current prompt, choose **Play question**. Playback uses exactly the displayed question, with no evidence quotations, answers or additional introductions appended. You can replay it explicitly after it releases.
5. **Stop playback** cancels only speech; the text session and active-time timer continue. **Pause** cancels speech and freezes the session clock/draft. **Resume** retains the same question and draft without restarting speech. Choose Play question again to read the whole question from the beginning.
6. **Confirm answer and continue**, **Skip**, **End**, global/native **Session → Stop (⌘⇧S)** and deadline expiry all cancel current speech. No native speech completion confirms an answer, advances a question, starts a microphone or restarts playback.

The 15-minute budget includes reading, question playback and typing. A short native teardown can show **Waiting for native playback to release…**. Another playback or competing session cannot start until release. Stop remains available. Guided answers/profile/voice choice remain volatile: voice selection survives profile/session clearing within this app run, then resets on quit. Guided History and audio saving remain unavailable.

## Missing voice and failure handling

Choose **Refresh voices** after changing available macOS voices. A disappeared selection stays identified as unavailable until you choose a listed replacement. The app never silently chooses another voice. A missing helper, discovery failure, unavailable voice, helper exit, invalid reply or startup/playback timeout produces a visible message while the displayed question and typed-answer flow remain available.

The app makes no model-download or paid/cloud-provider request. This feature calls native macOS speech APIs; it does not install voices or manage macOS assets. Voice availability varies by Mac. Arabic-accented English is not promised by the locale list, and the current interview language remains English. No recording/capture permission is requested by the speech helper.

## Architecture and invariants

- `native/GuidedVoiceHelper.swift` is an output-only AVSpeechSynthesizer executable, independent of `InterviewAudioHelper`. It exposes bounded `--list` and `--play` modes, excludes Personal Voice/non-English entries and requires a specific listed identifier. It opens no microphone/tap, writes no audio/CV files and accepts no output path.
- `src/guided-voice.ts` owns one child process, voice inventory/selection and playback generation. `src/guided-voice-types.ts` defines the fixed bridge. `src/ui/GuidedVoice.tsx` provides the controls; `src/main.ts` owns the trusted IPC boundaries and competing-media guards.
- The renderer sends the current coordinator binding and purpose, never question text or native paths. The coordinator ticks its deadline, validates epoch/profile/session/revision/turn, recomputes the source-bound plan from the immutable facts and exact confirmed answer, and compares it with the already-posed question. Replay after Resume rebases the planner token to the current epoch/deadline without changing posed content or claiming another question.
- A child first reports ready. The main process revalidates the target immediately before writing the start command. A Pause/End/Stop/expiry during startup prevents a late ready callback from sending text. Main-owned text and the selected voice ID are sent in the same synchronous turn, with a unique request ID.
- Native events carry that request ID, voice ID and SHA-256 of the UTF-8 utterance text. A mismatch, malformed/oversized protocol or duplicate event stops playback. Speaking/finished callbacks also revalidate the current deadline/target. The helper uses the same input string for its AVSpeechUtterance and hash; there is no text-normalization/repair stage.
- Stop invalidates event acceptance immediately, sends a bounded stop command and SIGTERM, and escalates to SIGKILL after 350 ms if necessary. Busy ownership is retained until actual process close. Stale generation-bound renderer Stop requests cannot cancel a newer utterance. Global Stop also invalidates pending inventory work. Parent input closure and process signals stop the native synthesizer; its stopped event confirms `isSpeaking: false` before exit when graceful cancellation succeeds.
- Discovery is limited to five seconds / 256 KiB / 1,024 entries. Speech text is limited to 2,000 UTF-16 units, protocol lines to 16 KiB and parent output buffering to 64 KiB. Startup has a five-second parent watchdog; playback has a 60-second watchdog and native lifetime cap. Session expiry remains an independent earlier cancellation gate. These are failure bounds, not natural speech duration targets.
- Active/paused guided sessions already own the coordinator. Setup preview additionally owns output while starting, speaking or tearing down. Competing meeting capture, microphone recording, manual Practice, import, test tone, asset preparation and Compact are refused at main-process boundaries. Existing owners likewise block playback. Sleep/lock interruption, renderer failure and quit use global Stop/release; physical event coverage is recorded separately from injected/unit checks.

There is no automatic turn-taking, autonomous grading, grammar evaluation, generated answer or external research in this milestone. Source attribution does not verify personal or technical claims. The fixed question bank remains author-draft content awaiting independent usefulness review.

## Validation

```sh
npm run check
npm run package
npm run qualify:guided-voice
```

`test:native` includes `scripts/test-guided-voice.mjs`: native inventory, invalid/missing start, missing voice without fallback, Stop/EOF before speech, actual available Samantha/Fred/Daniel completion with exact Unicode/text hash, and actual Stop/SIGTERM/EOF during playback. It compares microphone authorization and Core Audio output-resource inventory before/after without changing permission. Reference-voice cases are explicitly marked unexecuted if none are available; they must not be silently counted as native successes.

Controller regressions cover exact preview/question/follow-up text, stale profile/turn/request/voice/hash, Pause/Resume, long paused time, queued callbacks after expiry, duplicate requests, actual-close ownership, late ready after Stop, missing voices, startup/playback timeouts, helper failure, forced termination and canceled discovery. They use controlled processes, not human speech.

The packaged runner uses synthetic CV/answers, an isolated runtime and an offline renderer. A loopback main debugger records request/voice/text proof, substitutes slow/missing/stuck helper cases and advances the main monotonic clock for expiry. Those substitutions are qualification-only and introduce no production test IPC. Real native playback is checked separately from injected faults. It also exercises cross-page preview controls, native menu Stop, actual 760×650/200% layouts and clean relaunch without automatic playback or persisted guided data.

Final report/source/artifact hashes, test counts and current limitations are linked from [project status](../PROJECT_STATUS.md). Ignored `qualification/local/guided-voice/` reports are local evidence, absent from a fresh clone. Build/signing remains ad-hoc development signing, without notarized distribution qualification.

Native delegate/hash/close observations do not measure hardware audible timing or establish human naturalness, intelligibility, accent authenticity or broad real-CV usefulness. All listed voices/locales, physical VoiceOver/lock/sleep/devices, a real-time 15-minute soak and broader platform qualification remain open. The owner-deferred human recordings and independent technical/content review remain deferred.
