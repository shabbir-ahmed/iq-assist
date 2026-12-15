# Navigation and source picker

Version 0.15.0 · 15 December 2026

The app now has five sidebar views (v0.15.0): Live session, Practice interview, Audio setup, History and Diagnostics. Capture controls live outside the page's scroll region, so Start/Stop and source/status information remain visible while navigating or scrolling.

| View | Content |
|---|---|
| Live session | The current source-linked question, manual capture, pause control, question history and live transcript |
| Practice interview | Confirmed pasted/manual facts, typed answer review, optional guidance and personal self-assessment; [P1 scope](PRACTICE_P1.md) |
| History | Saved meeting transcripts; P1 Practice data is memory-only |
| Audio setup | Capture scope, selected-process picker, default output information, local-model preparation, recognition mode and privacy-settings link |
| Diagnostics | Optional generated test tone and signal/capture troubleshooting information |

Starting from any view opens Live session. Changing views does not restart capture, reset recognized text or discard question history. The existing capture controller, transcription and question-extraction logic are unchanged. The global manual-capture shortcut applies only to Live session and is suspended while the modal is open.

## Selected audio processes

Click the Selected audio processes tile in Audio setup, or Choose processes/Change source in the control bar, to open a native modal dialog. It has a searchable checkbox list, source refresh, selected count, Apply processes, Cancel and a close button. Search covers process name, bundle identifier and PID. The native dialog makes the background inert, contains keyboard focus and supports Escape cancellation. Search receives initial focus, and closing restores the opening control's focus.

Selections are drafts until Apply. Cancel, Escape or closing the dialog does not modify the applied source or start capture. Apply requires at least one available process, commits those processes, and explicitly selects the narrower process scope. All system audio remains an independent, explicit Audio setup choice.

The UI retains source identity (CoreAudio ID, PID and bundle identifier). A missing process or reused audio object ID cannot silently substitute another app. Refreshing may remove unavailable choices from the draft, but it does not silently clear the applied selection or broaden capture. A missing applied process blocks Start until the user chooses replacements. Start revalidates process identities before requesting capture; Stop also cancels that pending validation so a late list response cannot start capture after Stop.

Source/scope and recognition controls are locked while starting, listening or stopping. Native source loss still follows the existing controller behavior and never broadens the capture scope. Navigating itself does not initiate capture or request audio permission.

## Generated test tone

The optional quiet 440 Hz tone is played only after the user presses Play test tone in Diagnostics. It runs for up to 30 seconds. Adjust output volume first. Choose the tone's process explicitly before pressing Start; playing the tone or applying a process does not start listening.

Tone playback can continue across views so a signal check is possible in Live session. A persistent notice identifies that playback, with Stop test tone available in every view. New tone playback is disabled during capture. For a signal-only test without speech-model setup, turn live transcription off in Audio setup. The tone is not a microphone or a recording of meeting participants.

## Verification

`npm run qualify:navigation` runs against the packaged app. It covers the default view, process modal and search, keyboard focus/Tab containment/Escape restoration, draft cancellation, Apply without capture, pending-Start cancellation, actual generated-tone process capture, locked settings while active, navigation without a capture restart, Stop/cleanup, expired-source handling, and visible controls/no horizontal overflow at the 760×650 minimum layout. It also verifies automatic test-tone expiry and termination. It saves metadata and screenshots under ignored `qualification/local/`.

The existing synthetic qualification scripts now select processes through this modal and use the persistent Stop control. Benchmark text selectors remain stable. The original three-view layout changed viewport geometry, so v0.7 visible-render latency figures remain historical measurements of that old build; new visible-layout claims require new evidence. No new transcription-fidelity or question-extraction improvement is claimed by this UI milestone.

## Recorded v0.8 verification

On the macOS 26.3 arm64 development machine, the packaged navigation qualification passed all eight grouped checks, including actual generated-tone process capture. The clean Stop in that run completed in 7 ms, with no forced termination or cleanup errors. The modal was visually inspected at normal size, and the three-view layout was inspected at 760×650.

Evidence: `qualification/local/navigation-2026-12-06T14-45-35-131Z.json`, with same-prefix Live session, process-picker, Audio setup and compact screenshots. The report includes exact packaged artifact hashes. Earlier failed focus/Escape qualification attempts are retained as diagnostic evidence; they are not passing results.

Typechecking and all 101 unit tests passed, including a regression for reused audio IDs. Native meter, PCM ring/concurrency and actual source discovery checks passed. This is local development qualification, not distribution signing or live-meeting compatibility certification.

The final packaged synthetic fidelity qualification also passed in both recognition modes, including interim/final text, unchanged source-linked card wording, critical-word review and clean/frozen Stop behavior through the new modal flow. Final evidence: `qualification/local/fidelity-ui-2026-12-06T14-47-05-823Z.json`. This is a synthetic functional check, not a rerun or improvement claim for the human benchmark.
