# Getting started on macOS

This guide covers the v0.27.0 development prototype. For the current engineering priority and recorded verification, read [project status](../PROJECT_STATUS.md). A fresh checkout contains source and manifests, not the maintainer's local installers, reports or downloaded speech corpus.

## 1. Prepare a development Mac

Live English transcription requires an Apple silicon Mac running macOS 26 or later. The reference test environment is macOS 26.3 arm64. Install Node.js 22.12+ and Apple developer command-line tools providing a macOS 26 SDK with Swift 6. Python 3.9+ is needed only for human-benchmark preparation and its tests.

Inspect the selected developer toolchain:

```sh
xcode-select -p
xcrun --sdk macosx --show-sdk-version
xcrun swiftc --version
node --version
```

If developer tools are absent, install them through Apple's normal installer (`xcode-select --install`) or Xcode, then select the appropriate developer directory. A capture-only API floor of macOS 14.2 does not establish full older-system compatibility; live transcription remains macOS 26+.

## 2. Clone and run

```sh
git clone https://github.com/shabbir-ahmed/iq-assist.git
cd iq-assist
nvm use
npm ci
npm start
```

If you do not use nvm, select a compatible Node version another way. The repository pins Node 22.15.1 in `.nvmrc`. `npm start` builds the helper/UI, ensures Electron is installed, and launches the desktop app. Dependency installation and initial model preparation need internet access; meeting transcription runs on the Mac after setup.

To build without opening the app:

```sh
npm run build
```

The build may apply a local VFS overlay for duplicate SwiftBridging module maps in some Command Line Tools installations. It does not edit the installed toolchain. End users of a future packaged release will not need these build tools; this guide describes development from source.

## Practice from your resume

Open **Mock interview**, choose **Upload resume**, review the selected details and press **Start interview**. Voice and saving options are optional; microphone recording requires an explicit Record click. See the [quick-start guide](MOCK_INTERVIEW_QUICK_START.md). **Question practice** is the separate untimed workflow.

## 3. Prepare the free English model

Open the app with live transcription enabled. If prompted, click **Prepare free English model**, wait for Apple's asset setup to finish, and then Start. The first preparation can download assets. Stop listening before preparing the model again. No transcription-provider subscription, credit card or API key is required.

The app does not fall back to cloud recognition when the model is unavailable. Capture-only mode can be selected separately on a supported capture environment.

## 4. Run a first session

Use a controlled sample before an important meeting. Obtain participants' permission and follow the meeting's assistance rules.

1. Open the meeting app and play remote audio. Open **Audio setup** in the assistant and click **Selected audio processes**. In the modal, refresh/search, select the audio-producing processes and click **Apply processes**. Cancel or Escape discards draft changes without starting capture. Browsers can have helper processes and share audio across tabs.
2. Alternatively choose **All system audio** in **Audio setup** explicitly, understanding that other apps and notifications can be included. Capture does not silently switch to this broader scope when a selected source stops.
3. In **Audio setup**, enable **Live English transcript on this Mac** and choose **Accuracy first** or **Faster captions** before Start. Accuracy first is the current default and can finalize text later.
4. Press **Start listening** in the persistent control bar. The app opens **Live session**. Use **Open privacy settings** if needed and grant system-audio access to the app as attributed by macOS. If macOS requests a restart after permission changes, restart the app and press Start again.
5. Confirm that the signal meter responds to playback. A quiet meter can mean silence, the wrong process, a different meeting-output route or a permission issue; silence alone does not prove permission denial.
6. Watch tentative text become finalized. Read **What they asked** after a likely completed turn. The default pause is one second; pauses and question intent are estimates, and recognition finalization can add delay.
7. If a question is missed, use **Capture now** or **⌘Enter** while the app has focus. Review **Check wording**, highlighted critical content and **Original transcript**. Tentative wording may remain unfinished when stopped.
8. Press **Stop listening** from any view using the persistent control bar. The live view stays in memory. Clear it after Stop when needed; a new Start begins a fresh live transcript. Opted-in local history remains saved separately. Closing the app ends the session.

Selected-process capture is not speaker identification. Remote participants are not reliably distinguished, and semantic summaries or generated answers are not implemented. The app does not open a microphone stream for meeting-output capture. Browser tabs, shared output paths, music and background sounds can affect the transcript and turn grouping.

Zoom, Google Meet and Microsoft Teams are intended capture targets; the full live-client/audio-device matrix still needs qualification. Verify your own client and route rather than assuming every combination is supported.

For an optional signal check, open **Diagnostics** and use the generated test tone. Its playback notice remains visible when changing views, with an explicit Stop test tone control. Audio-source and recognition changes require stopping capture first. The picker uses draft choices: Apply commits them, while Cancel/Escape preserves the applied selection.

For both sides and later review, enable **Include my microphone** and **Save full transcript to local history** in Audio setup **before Start**. Allow microphone access if macOS asks, then find the session in **History** after Stop. Both options start off. The microphone is independent of the meeting app’s mute button; use headphones to reduce playback leakage. **Open local folder** reveals plaintext transcript files, and History provides explicit deletion. See [both-side transcripts and local history](MEETING_HISTORY.md).

## 5. Package locally

```sh
npm run package
open "dist/v0.27.0/Interview Question Assistant-darwin-arm64/Interview Question Assistant.app"
```

The default package is ad-hoc signed for local development, not a qualified public installer. Developer ID signing uses the existing `IQA_SIGN_IDENTITY` build option; notarization and clean-machine distribution checks are separate release work. Do not disable Gatekeeper or reset macOS privacy databases to make a local build appear qualified.

## 6. Verify a change

```sh
npm run build
npm run check
npm run test:benchmark-audio
```

`check` runs typechecking, unit tests, native C tests and discovery/rejected-Start checks using the built helper. It is not the full live-meeting matrix. See [contributing](../CONTRIBUTING.md) for packaged qualification commands appropriate to capture, recognition or question-turn changes.

For a small human-speech benchmark smoke run:

```sh
npm run benchmark:prepare
npm run package
npm run benchmark:speech -- --cases ami-d-56 --conditions original --modes accurate
```

The benchmark plays audible licensed speech and saves deliberately generated test evidence under `qualification/local/`. The short run tests the harness; a missing question card is retained as a quality miss, not hidden by command success. Follow the [full benchmark protocol](REALISTIC_SPEECH_BENCHMARK.md) for all 48 trials, matching rules, source terms and timing limitations.

## Troubleshooting

| Symptom | Check or action |
|---|---|
| `nvm` is unavailable | Use another Node manager; verify `node --version` meets the project requirement |
| Missing SDK or Swift APIs at build | Check `xcode-select -p`, SDK version and Swift version; select compatible developer tools |
| Live transcription is unavailable | Confirm macOS 26+, model readiness and the declared Apple silicon target |
| Start is disabled | Select a valid source, finish model preparation and stop any existing capture first |
| Listening has no incoming signal | Play audio, refresh/reselect processes, inspect the meeting's output route and normal macOS audio permission |
| The meeting reconnects or restarts | Stop, refresh sources, reselect its new audio processes and Start again |
| Permission was just changed | Follow any macOS restart request, then start explicitly; avoid `tccutil reset` on a normal developer account |
| Cards are missing or contain uncertain words | Review live/source wording and use manual capture; extraction and ASR misses are known prototype limitations |
| A benchmark command finishes with weak quality | Read its report, completion counts and missing reasons; execution completion is not a quality pass |

For a reproducible bug, use the [issue template](https://github.com/shabbir-ahmed/iq-assist/issues/new/choose), include OS/chip, recognition mode and route information, and remove private meeting content.

Contextual follow-up cards always show an intent-uncertainty warning. They require a recent automatic direct question and explicit question punctuation in finalized recognized text. Use **Capture now** for unfinished or ambiguous prompts; a pause alone does not establish a completed question. See [context policy](CONTEXTUAL_PROMPTS.md).

If **Possible follow-up · check intent** appears in Live session, read its exact words and original transcript. Select **Capture this wording** or press **⌥⌘Enter** while the app has focus to save that phrase, even after a reply. The saved card is manual and provisional. Use **Dismiss** if it is an unfinished statement or irrelevant. Review actions are disabled after Stop; the original **Capture now / ⌘Enter** remains the action for current wording. See [punctuation-resilient recovery](PUNCTUATION_RESILIENT_FOLLOWUPS.md).

After starting a session, choose **Compact view** in the listening toolbar for the small question window. Pinning is optional; **Stop listening** controls the same session in either view. See the [compact-window guide](COMPACT_QUESTION_WINDOW.md).

With Interview Question Assistant active, use **View → Compact view (⌘⇧M)**, **View → Return to full app (⌘⇧F)**, or **Session → Stop session (⌘⇧S)**. Stop also cancels a waiting Start request. See [native menu commands](NATIVE_MENU_COMMANDS.md).

## Practice without meeting audio

Choose **Practice interview** in the sidebar. Choose **Choose PDF or TXT…** for a local [import preview](RESUME_IMPORT.md), paste text, or add facts. Explicitly confirm the included profile, then answer a template question in text. Review/correct your wording before confirmation; optional draft guidance and self-assessment follow. Optionally [Record an empty answer attempt](PRACTICE_MICROPHONE.md), Finish, review/correct the original recognition and Confirm. Microphone access and prepared English assets are required only for recording; typed entry stays available. Practice uses no paid provider or grading model. Stop meeting capture/test playback first. Saving starts off. Before Start, optionally choose Remember this profile and/or Save this Practice session; reopen retained records under History → Practice. See [retention and deletion](PRACTICE_HISTORY.md). Unsaved content is lost when the app quits. See the [P1 guide](PRACTICE_P1.md) for the full journey and limits.

## Guided text interview

Open **Guided interview** in the sidebar. Import a PDF/TXT CV or paste text, review the suggested excerpts, adjust their selection/type/wording and choose **Confirm selected profile**. Choose **Start 15-minute interview**, type an answer, then **Confirm answer and continue**. **Why this question?** shows the exact evidence. **Pause** freezes the clock and draft; **Resume** is explicit. **End** or native **Session → Stop** ends the session and leaves an in-memory summary. Guided sessions are not saved in History. See the [complete guide and limits](GUIDED_TEXT_INTERVIEW.md).

For optional speech in Guided interview, choose **Load voices**, select an available macOS English voice and use **Preview voice** before Start. During the active session, **Play question** reads exactly the displayed prompt. **Stop playback** stops speech while the typed session continues; Pause, End, global Stop and expiry also cancel speech. Resume never restarts playback. See the [playback guide](GUIDED_QUESTION_PLAYBACK.md). Guided interview now supports explicit microphone answers too; both guided and manual Practice require Record.

To answer a guided question by microphone, leave the current answer empty and choose **Record answer**. **Finish answer** closes input and opens Review. Check the original final/tentative segments, correct the editable wording, then choose **Confirm reviewed answer and continue**. **Stop recording** freezes an unfinished take; Pause also stops input and Resume does not record. To retry, **Keep attempt and start another** preserves the earlier source/correction. Typed entry remains available after errors. See the [guide and limits](GUIDED_MICROPHONE_ANSWERS.md).
