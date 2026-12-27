# Mock interview: real microphone and history validation

Implemented in **0.28.0 (build 32)**, 27 December 2026. This is a scoped reference-Mac engineering validation using generated speech through a real default microphone and Apple's local recognizer. It is not a first-time human participant study or general ASR accuracy evaluation.

## Blockers found and fixed

After **Finish answer**, the v0.27 editable review contained native recognized wording but its counter stayed at zero. The counter reset effect omitted the transition into Review. It now initializes from the accepted wording when that stage changes, including empty/error captures. Source text is unchanged; typing still updates the local counter and existing draft/confirmation bounds remain.

Finish also left keyboard focus on the question while the next action was below it. A visible, active Review now focuses its editable field and scrolls it into view. This applies after Finish, permission failure and explicit Resume into frozen Review. It does not focus hidden pages, open input, select/alter wording, confirm an answer or advance a question. New questions still receive their own heading focus. Paused/terminal sessions remain frozen.

Screenshot inspection of the first fixed run also found that focusing Review could scroll the microphone permission message out of view. Capture-error guidance now also appears beside the editable answer, with explicit typing/retry instructions and an accessible description. The runner asserts that this recovery message is uncovered and inside the main viewport. Its earlier status-presence-only pass remains retained, but does not qualify that visibility.

These are presentation-only changes. The native capture/recognizer, microphone driver, Guided coordinator, planner, storage/journal schemas and IPC admission contracts are unchanged. Recognized originals, candidate corrections and earlier attempts remain distinct. Saving is still off unless selected before Start.

## Reproduce

Use the development Mac/toolchain described in [getting started](GETTING_STARTED.md). Install the free Apple local English assets through Audio setup and use an already authorized default microphone. Keep a quiet test environment: the default input can hear room/speaker sound.

```sh
npm run typecheck
npm test
npm run package
npm run qualify:mock-interview-microphone
```

The runner uses a synthetic searchable PDF and isolated ignored runtime. It follows the real **Upload → selected details → optional saving → Start** UI, with native chooser replies substituted by a loopback debugger. The renderer is offline. Four recordings require explicit Record clicks; bounded `/usr/bin/say` speech uses the existing default output. The runner does not change volume, mute, routes or macOS permission settings, save raw audio, download a model, or use a paid/cloud provider.

When existing microphone authorization or prepared speech assets are absent, this runner reports **BLOCKED** and exits with code 2; it cannot silently pass by replacing native recognition with injected text. Available source can differ from the synthetic utterance. Anchor/count/hash checks establish capture/recognition progress, not transcript correctness. In the isolated opted-in interview, recognized wording is retained in local plaintext transcripts and synthetic screenshots; reports retain hashes/counts rather than full recognized text.

## Acceptance groups

| Group | Requirement | Evidence type |
| --- | --- | --- |
| JM-01 | Actual PDF extraction, selected exact CV evidence and explicit saving before combined Start; no premature input | Real PDFKit and packaged UI |
| JM-02 | Finish shows the true recognized-wording count before typing | Real microphone/local ASR and UI |
| JM-03 | Review has keyboard focus and the field is visible below the question | Packaged focus/element bounds |
| JM-04 | Finish leaves wording unconfirmed; correction/Confirm advances while exact original recognition survives | Real microphone/local ASR and UI |
| JM-05 | Pause closes native input, freezes source/time; Resume opens Review without another recorder | Real input/child close and coordinator |
| JM-06 | New attempt preserves paused wording; only explicit Record starts a retake | Real microphone/local ASR and UI |
| JM-07 | Denied/restricted startup is visible; empty source remains empty and typed fallback is attributed as typed | Injected native error protocol; real guarded UI/driver |
| JM-08 | Explicit new attempt retains failure metadata and recovers into real recognition without auto-retry | Injected error followed by real input |
| JM-09 | End closes all native recorders and the saved session equals the complete accepted RAM snapshot | Actual child close and private filesystem |
| JM-10 | History reopens read-only, with exact source/corrections/attempts and no media/session restart | Real local archive and packaged UI |
| JM-11 | Relaunch/reopen preserves exact archive data/file hash, resets consent and starts no media | Real restart/filesystem; permission/resource/source comparisons |

History checks distinguish the live coordinator session ID from its separate storage archive ID. They compare the complete saved session to terminal RAM, preserve the journal hash across read-only opening/relaunch, and verify no unrelated meeting/manual Practice archive or media start.

## Results, retained attempts and limits

The current [project handoff](../PROJECT_STATUS.md) records scoped results. Reports/screenshots and final artifact/source hashes are indexed by ignored `qualification/local/mock-interview-microphone/verification-summary.json`; these are machine-specific and absent from a fresh clone.

The v0.27 baseline reproduced the wrong zero count and missing Review focus. Its first run also stopped at a runner assumption that answer revisions start at one; the contract starts at zero. The next attempt reached saving but used the live session ID where the archive API requires its separate archive ID. Both harness errors were corrected without changing production IDs or weakening source/retake/storage checks. Failed reports remain alongside passing attempts. Cases used to tune the UI are regression evidence, not fresh independent usability evidence.

Existing granted microphone access was preserved. Denied/restricted failures were injected through the same helper protocol and application driver; no claim is made for a newly presented macOS prompt or actual permission revocation. Fresh prompt/revocation, physical unplug/change, lock/sleep, broader microphones/routes/accents, physical VoiceOver, human answer fidelity/usefulness and a real-time 15-minute soak remain open. A test runner is not an independent candidate reviewer. Automatic correctness, grammar and delivery grading remain unqualified; owner-deferred human recording/content studies remain deferred.

Run the existing Guided microphone/history/review, resume-first, text/voice and navigation/menu suites for regressions. `IQA_SKIP_GUIDED_ACOUSTIC=1` skips actual-input trials only in the older `qualify:guided-microphone` runner; this new journey command always requires real input. Keep injected failure observations distinct from actual-input checks and preserve unsuccessful attempts.
