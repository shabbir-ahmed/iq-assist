# Current project stage

Updated 15 December 2026. This file is the repository handoff for maintainers and future coding sessions. Update it when a milestone or priority changes.

## Current evaluation status

**Human recording and eligible review-recovery validation are deferred at the owner’s request on 12 December 2026.** Resume only when recordings are available or the owner requests this evaluation again. Existing evidence and unqualified results remain unchanged.

**Fresh human boundary pilot recorded; policy-eligible review recovery still awaits suitable recordings.** The [CORAAL pilot](docs/FRESH_REVIEW_BOUNDARY_PILOT.md) collected four new continuous human windows in two lexical prompt/unfinished-statement pairs. The eight-trial primary run completed seven playbacks with one retained preflight focus failure. A separate retry completed the remaining case. These are lexically paired boundary cases, not identical-word or matched-context controls for the narrow review policy.

Both experience prompts appeared inside larger automatic cards (target inclusion 2/4 prompt trials); strict standalone matching was 0/4, and both location prompts had no target card. No target review hints or manual recoveries were observed. Three primary controls were strongly attributed with no observed false hint or automatic contamination; the fourth remains an error in the primary denominator and passed separately on retry. All nine attempts stopped cleanly and froze; source integrity passed all eight completed playbacks. This does not establish eligible review precision, manual source recovery, withdrawal or human usefulness.

The earlier boundary pilot used app **0.11.0**. Its typechecking, **222 JavaScript/TypeScript tests** and **eight Python preparation tests** passed. Collection pinned sources, preserved continuous PCM and froze references/production/artifacts before ASR. Reporting retained dataset-specific licensing and timing. Production/native code and the preexisting `src/speech-benchmark.ts` edit were unchanged during that evaluation.

The earlier AMI/Santa Barbara/DailyTalk screen and the [original study protocol/recording kit](docs/HUMAN_REVIEW_RECOVERY_STUDY.md) remain available. The expanded CORAAL inventory covered 355 files / 480,121 timed units with 71 lexical candidates; it is triage, not an exhaustive eligibility audit. The narrow recovery study is **not complete** and still needs suitable human short-slot/unfinished-statement recordings.

## Review-controlled Practice specification — current stage

The [Practice workflow](docs/PRACTICE_WORKFLOW.md) and [acceptance criteria](docs/PRACTICE_ACCEPTANCE_CRITERIA.md) are defined. The proposed flow is local profile import/confirmation → grounded question → typed or explicitly recorded answer → original/corrected transcript confirmation → reference notes/optional help → candidate self-assessment → retry/next/end. Candidate-confirmed facts and wording are distinct from independently verified truth. Neither experimental comparison model is connected to product feedback, and no automatic correctness/accuracy score is part of the proposed v1.

The specification records **12 requirements and 26 planned E2E scenarios**, with revision/media ownership, whole-source quotation integrity, separate profile/session opt-ins, assistance attribution, typed Practice history, deletion, accessibility and offline/failure behavior. Questions initially come from a versioned template bank; guidance/hints have source/review provenance and hypothetical examples stay separate from candidate experience. Text works without a new LLM or paid service. Independent content/usability gates are pending; the owner-deferred technical review and human speech/recovery study were not restarted.

This is **documentation only**. App remains **0.14.1 (build 17)**; no Practice menu/UI, parser, speech path, archive or grading engine is implemented by this task. Documentation links, requirement/scenario traceability and source-file preservation were checked. Runtime/audio benchmarks were not rerun, and no new functional test result or qualification is claimed. P1 text-only implementation is the next task; P2 import/persistence and P3 speech are later slices.

## Earlier fixed-evidence alternative-model benchmark

The [paired local comparison benchmark](docs/PRACTICE_COMPARISON_BENCHMARK.md) is complete. Qwen3 4B Instruct and free local Mistral 7B Instruct v0.3 received identical request/schema hashes for **30 comparisons** using fixed, author/source-checked candidate quotations. Each also ran **12 zero-call controls**. ABBA blocks, two warmups and five repeats per model produced **74 inference calls / 98 observations**. Both complete model digests and all source/protocol/input hashes were frozen; only one model was resident at a time.

Neither configuration qualifies for autonomous grading. Qwen matched **22/30** author labels versus Mistral **21/30**. False corrections were **5/17** versus **6/17** supported claims; both incorrectly approved **1/11** wrong claims. Qwen abstained on **0/2** ambiguity controls and Mistral on **1/2**, with Mistral also abstaining on one known supported claim. Both retained the f08/C2 cancellation false correction and supported f12/C1 and f13/C1. Mistral therefore did not resolve the measured reliability failures. These are inspected regressions/author-designed controls, not independent or end-to-end accuracy evidence.

All **30/30** first-response contracts and **12/12** no-call controls passed per model; paired input identity passed **30/30**. All source spans matched, and both models repeated all five selected outputs canonically. Warmed comparison median/p95 was **0.44/0.54 s** for Qwen and **0.90/1.01 s** for Mistral on this Mac. The model sizes/templates differ, and the small timing sample is not a hardware-normalized or production-latency ranking.

Typechecking and **323 JavaScript/TypeScript tests** passed, including 12 new benchmark tests. App remains **0.14.1 (build 17)**; production/native files, earlier evidence/blind packet and the preexisting `src/speech-benchmark.ts` edit are unchanged. No production engine is selected. Independent technical review and human speech/recovery evaluation remain owner-deferred. The model download completed before inference; the temporary loopback server was stopped afterward. Local evidence: `qualification/local/practice-comparison/paired-v1/` and parent `verification-summary.json`.

## Earlier staged practice feedback

The [separate evidence-selection and per-criterion comparison prototype](docs/PRACTICE_STAGED_FEEDBACK.md) is implemented. Selection sees candidate units and criterion descriptions without reference answers. Each comparison sees one criterion/reference, fixed validated quotations and full candidate context. Either stage can explicitly abstain, yielding needs_verification / needs_review; uncertain, unaddressed and invalid results are never counted as recovered correct judgments. The exact whole-unit/source-offset checks and zero-call input guards are preserved.

Two versioned local runs are retained. The first redundant relation/reason contract admitted no eligible drafts; its raw observations, frozen protocol and exact source snapshot remain unchanged. Revision 2 uses only criterionID/relation and admitted **11/16** eligible regression drafts. Whole-answer verdicts/coverage matched author labels in **9/16** and **10/16** cases, but only **8/16** matched every criterion. Of the three previously false corrections, **f12/C1 and f13/C1 are now supported**, while **f08/C2 is still falsely contradicted**. The f08 whole-answer mixed verdict matches despite reversed criterion labels. Both designed ambiguity controls failed to abstain (**0/2**). All eight inherited guards made zero model calls. Exact admitted candidate/reference spans passed; semantic reliability remains unqualified.

The 26-primary-case revision-2 run used **52 model calls** including warmup/repeats, all on the same pinned local Qwen model. These are inspected regressions and author-only controls, not fresh or independent accuracy evidence. The reserialized base fixture was verified semantically against all original model inputs/references and guard decisions. Independent technical review remains owner-deferred; the existing blind packet and prior evidence are unchanged. No production engine is selected, and no external reviewer was contacted.

Typechecking and **311 JavaScript/TypeScript tests** passed, including 20 new staged-feedback regressions. App stays **0.14.1 (build 17)**; production/native files and the preexisting `src/speech-benchmark.ts` edit are unchanged. The temporary loopback server was stopped. Evidence: `qualification/local/practice-staged/qwen-primary-v1/`, `qwen-primary-v2/` and parent `verification-summary.json`. No Practice UI, resume parser or speech/meeting qualification was added.

## Earlier quotation-grounded feedback prototype

The experimental [feedback pipeline and provisional study](docs/PRACTICE_FEEDBACK.md) are complete. Deterministic guards withhold empty, oversized or unconfirmed answers and missing/conflicting specifications or invalid criteria before inference. Eligible comparisons require exact complete candidate units and assigned reference text, with validated source offsets. Resume facts are excluded. One invalid row withholds the whole response; no answer rewrite, accuracy percentage, repair or fallback is accepted.

The fresh 24-case study used pinned local Qwen3 4B Instruct for **16 eligible primary requests**, one warmup and three repeats. All **eight precondition controls** made zero model calls. **7/16** eligible responses passed the evidence contract; contract-qualified reserved correctness/coverage matched author labels in **2/12** and **4/12** cases. All 14 admitted candidate/source quote pairs matched their assigned text, but author inspection found serious false corrections in **three of seven admitted drafts**. Exact quotations establish provenance, not semantic correctness. No production grading engine is selected or approved.

The owner requested **a prepared packet with independent reviewer later**. Independent technical qualification remains pending. The [blind review guide](docs/PRACTICE_FEEDBACK_REVIEW.md) supersedes the frozen protocol's instruction to give reviewers that protocol, because its case gate IDs disclose author expectations. Give reviewers only the neutral guide and generated blank packet; no external messages were sent. Initial local evidence is `qualification/local/practice-feedback/qwen-primary-v1/`, with `blind-review.json`, frozen requests/raw records, report and author audit; parent `verification-summary.json` records checks.

Typechecking and **291 JavaScript/TypeScript tests** passed, including 18 new feedback/review tests. The app remains **0.14.1 (build 17)**; production/native app files and the preexisting `src/speech-benchmark.ts` edit are unchanged. The temporary local model server was stopped. No Practice UI, resume upload/parser or spoken interviewer is implemented. The deferred human speech/recovery study remains deferred.

## Initial practice interview feasibility

The first [local-model feasibility study](docs/LOCAL_MODEL_FEASIBILITY.md) is complete. Its [evaluation criteria](docs/PRACTICE_EVALUATION_CRITERIA.md), 24-case synthetic corpus, native probe, local runner harness and scorer are recorded. Apple on-device SystemLanguageModel and pinned Qwen3 4B Instruct completed **48 primary requests**, six repeats and two warmups on the M2 Pro / 16 GiB reference Mac. No paid service or real resume/meeting data was used.

**Neither configuration is approved for autonomous answer grading; no production AI engine is selected.** Corrected first-response contracts passed 0/24 for Apple and 7/24 for Qwen. Secondary raw reserved correctness labels matched 6/10 and 9/10 respectively, but these are not contract-qualified accuracy figures. Apple approved incorrect technical claims; Qwen falsely corrected a correct answer. Both invented an answer for an empty response. The report separates correctness, coverage, evidence, clarification, manual findings and timing, and retains the original outputs plus post-run scorer corrections.

Typechecking, **273 JavaScript/TypeScript tests** and the study-only native probe build passed. App version remains **0.14.1 (build 17)**. Production/native app code, the existing `src/speech-benchmark.ts` edit and deferred human speech evaluation are unchanged. No Practice menu, resume parser, spoken interviewer or grading UI is implemented. The next task is the evidence-bound feedback experiment below; session-health guidance remains open work.

## Current milestone

Version **0.14.1 (build 17)** fixes seven failure categories found in an [adversarial test pass](docs/ADVERSARIAL_TESTING.md): intact EOF records without newlines, weak metadata validation, discarded queued text, FIFO blocking, disabled microphone-only Clear, protocol failures saved as completed and renderer failures saved as completed. The six initial targeted storage checks all failed before the fixes. The original packaged baseline had three failing application checks and three passing checks; two earlier harness failures are retained separately and are not counted as app failures.

Recovery now retains complete terminal JSON values, metadata validation isolates damaged sessions, and the queue preserves accepted text while persisting an explicit incomplete status. Nonblocking opens reject special files before reading/writing. New archive starts cannot bypass the queue bound. Clear covers either transcript source. Failure context survives intermediate Stop snapshots; renderer loss and lock/sleep handlers mark interruptions without restarting capture. Capture/recognition/extraction algorithms and the preexisting benchmark edit remain unchanged.

Final verification passed typechecking, **265 JavaScript/TypeScript tests**, all **four native groups**, all **eleven packaged fault checks**, actual both-source History qualification (five groups), native-menu qualification (six groups), packaging and ad-hoc signature verification. The extra unit coverage includes a 1,000-session queue burst, 120 replay seeds / 12,000 events and terminal-record byte cuts. The packaged pass forced renderer failure, killed the main app, recovered the active journal after relaunch, and killed a real native capture helper during selected generated-tone capture; Core Audio inventory returned to the pre-capture baseline. Lock/sleep events were simulated, not actual OS transitions. The deterministic helper replacement never entered production recognition or touched the owner’s meeting data.

Final local evidence:

- Before-fix targeted failures: `qualification/local/adversarial/baseline-unit-failures.tap`; original packaged failures: `qualification/local/adversarial/2026-12-14T09-55-32-584Z/report.json`.
- Final eleven-check packaged matrix: `qualification/local/adversarial/2026-12-14T10-08-04-288Z/report.json`; the earlier nine-check fixed run is retained beside it.
- Both-source real-ASR History: `qualification/local/meeting-history/2026-12-14T10-05-53-883Z/report.json`.
- Native-menu callbacks/state: `qualification/local/native-menu/packaged-2026-12-14T10-06-08-354Z.json`.
- Final audit and targeted before/after output: `qualification/local/adversarial/verification-summary.json` and sibling TAP files.

The v0.14.0 package is retained separately as the before-fix artifact. Real-client/device coverage, actual OS permission transitions and sleep/lock timing, physical disk failures, long-session limits and public distribution remain unqualified. Session-health guidance remains open; the current development priority is the practice-feedback feasibility work above. The human recording study remains deferred.

Version **0.14.0 (build 16)** adds [both-side transcripts and local meeting history](docs/MEETING_HISTORY.md). **Include my microphone** and **Save full transcript to local history** are separate options, off at launch and locked while active. The microphone uses its own input ring and local recognizer; it never supplies question extraction. Normal macOS microphone permission is requested after explicit Start. Input-device/format changes, unavailable input and native errors end the requested combined session without a silent meeting-only fallback.

Accepted recognized text is journaled asynchronously before bounded live retention can discard it. **History** reopens source-labeled chronological passages after relaunch, keeps unfinished wording marked, opens the local folder and supports confirmed deletion of stopped sessions. The archive contains private-mode plaintext/JSON files, not raw audio. Clearing the live view does not remove saved meetings. Crash recovery, generation isolation, bounded write backlog and visible storage errors are implemented; this does not reconstruct words ASR missed.

Typechecking, **256 JavaScript/TypeScript tests**, all **four native check groups**, packaging and ad-hoc signature verification passed. Unit cases retain 1,300 source-tagged segments through save/relaunch, and a controller regression confirms all 700 accepted events remain archivable while each live source retains only its last 200. Storage/replay tests cover tentative replacement, final stability, interrupted/torn writes, disabled saving, late generations, read-path validation, symlinks, active deletion, disk failure and excessive queued writes.

The final packaged History suite passed all five groups in meeting-only capture and with the authorized default microphone. The stronger microphone run required finalized fixture words, compared every observed finalized segment/metadata with its saved counterpart, verified microphone/local-saving status and a visible **compact Stop**, and reopened identical history after relaunch. Both sources stopped cleanly (20.9 ms native shutdown in that short final run); saved text froze, Clear preserved history and confirmed deletion removed only the test session. The test played generated speech through speakers into the physical microphone: acoustic leakage was expected. This is source-attribution/functional evidence, not a two-person speaker-isolation or human-fidelity result. Dual-source checks used Accuracy first. The initial command-line permission check reported denied, while the packaged app’s own helper context reported allowed; no macOS permission was changed. The packaged denied-permission scenario was therefore not run.

Existing packaged transcription (six groups), synthetic fidelity in both modes (five groups), navigation including all **four tabs** at 760×650 (eight groups), compact (seven groups) and native-menu callback/state checks (six groups) passed against the final app artifact. No new physical-keyboard/native-menu or meeting-client matrix qualification is claimed. The question/recognition policies, C ring, existing Start cancellation/window/menu controllers and preexisting `src/speech-benchmark.ts` edit remain unchanged. The human recording study remains deferred.

Local final evidence, intentionally outside Git:

- Meeting-only History: `qualification/local/meeting-history/2026-12-14T09-33-28-382Z/report.json`.
- Both-source finalized wording, compact Stop and relaunch: `qualification/local/meeting-history/2026-12-14T09-40-49-037Z/report.json`, with `history.png` and `compact-microphone.png`. Earlier weaker microphone runs are retained beside it.
- Transcription: `qualification/local/transcription-2026-12-14T09-33-44-795Z.json`; fidelity: `qualification/local/fidelity-ui-2026-12-14T09-33-58-642Z.json`.
- Navigation: `qualification/local/navigation-2026-12-14T09-34-35-127Z.json`; compact: `qualification/local/compact-window/packaged-2026-12-14T09-35-10-400Z.json`; menu: `qualification/local/native-menu/packaged-2026-12-14T09-35-46-918Z.json`.

Real two-person exchanges, fresh permission grant/deny/revoke/regrant, physical microphone changes, long-session resource/disk limits and the Zoom/Meet/Teams/device matrix still require qualification. See the feature guide for reproduction and storage limits. Session-health guidance remains the next development task.

Version **0.13.1 (build 15)** adds an original [app logo and macOS icon](docs/BRANDING.md): a teal speech bubble with a question mark replaces the sidebar “iq” mark and default Electron application icon. The canonical SVG is embedded in the UI; a local AppKit/iconutil build generates the PNG and ten-size ICNS. Development launches set the Dock image; packaged launches use the bundled icon. No additional dependency, account or online service is required.

Typechecking, **240 JavaScript/TypeScript tests**, all **four native check groups**, packaging and ad-hoc signature verification passed. The ten RGBA iconset entries have the expected 16–1024 pixel dimensions and transparent top margins. The packaged `CFBundleIconFile` resolves to a resource whose hash matches the generated ICNS. The 1024/64/32/16-pixel artwork and packaged sidebar were visually inspected. A packaged runtime check confirmed the sidebar loads the exact canonical SVG at 44×44 without clipping; compact/full navigation remained idle. Local evidence: `qualification/local/branding/assets.json`, `runtime.json` and `sidebar.png`. The initial harness tried to fetch a data URL and was blocked by the existing CSP; the corrected check decodes the loaded URL outside the renderer, with no security-policy change.

Capture, recognition, question extraction and the preexisting `src/speech-benchmark.ts` edit remain unchanged. This is a branding patch, not a new speech, live-meeting or public-distribution qualification. Session-health guidance remains the next development task, and human recording validation remains deferred.

Version **0.13.0** adds [native menus and app-local keyboard shortcuts](docs/NATIVE_MENU_COMMANDS.md): View → Compact (**⌘⇧M**), View → Return to full app (**⌘⇧F**) and Session → Stop listening (**⌘⇧S**). Native checks/enabled state track the actual view, process picker, full screen and session phase. Existing window/controller methods are reused; full return clears pin and view commands never start capture. The menu has no Start action and registers no global shortcuts.

A main-process ticket now spans renderer source validation. Menu/button/shortcut Stop, sleep, lock and Quit invalidate pending Start as well as stopping an active helper. Stale Start/cleanup messages cannot launch capture or cancel a newer explicit request. Renderer loss also cancels its session. The native capture, recognition and question-extraction algorithms and the preexisting `src/speech-benchmark.ts` edit remain unchanged.

Typechecking and **240 JavaScript/TypeScript tests** passed. The final packaged menu suite passed six groups with fresh active-generation guards, existing compact passed seven groups, navigation passed eight groups, and all four native check groups passed. Direct native-menu clicks and keyboard shortcuts were separately verified through macOS UI during selected generated-tone capture, with stopped generation and cleanup asserted afterward. Earlier radio-state and weaker harness results remain recorded with their limitations. See the menu guide for exact evidence and scope. Human recording validation remains deferred.


Version **0.12.0** adds a [compact question window](docs/COMPACT_QUESTION_WINDOW.md). Compact/full views share the same renderer and capture session; latest stable wording, source details, warnings and critical highlights are preserved. Compact includes listening/error status, Stop, explicit pin/unpin and return to full app. Pin starts off and resets on return. Native close restores the full view; full bounds/zoom state restore without starting or restarting capture. New cards do not request focus. The package is separate from the frozen v0.11 artifact.

Typechecking and **230 JavaScript/TypeScript tests** passed. The final packaged compact suite passed seven groups through real selected-process capture and generated-speech local ASR: card stability/shared session, native pin/bounds, background updates without focus, keyboard/narrow/zoom-equivalent layout, Stop/freeze and pending-Start cancellation. Existing navigation passed eight groups; all four native check groups passed. Native close/pin reset and the final layout were also checked directly through macOS UI. Earlier harness/shutdown/zoom failures remain recorded; evidence and limits are linked from the compact guide. The unrelated `src/speech-benchmark.ts` edit remains untouched.


Version **0.11.0** adds source-bound review recovery for short follow-ups with missing question punctuation. An eligible recent direct anchor can surface a separate **Possible follow-up** panel; explicit **Capture this wording / ⌥⌘Enter** retrieves the saved source after a reply and creates a manual provisional card. Ambiguous unfinished statements can also create hints, so these hints do not automatically become question cards. Dismissal, expiry, new questions, Stop and stale-ID guards bound the feature. See [policy and qualification](docs/PUNCTUATION_RESILIENT_FOLLOWUPS.md).

Version **0.10.0** added conservative context-aware follow-up cards. A recent finalized automatic direct question can support explicitly question-marked prompts such as “Your role?” or “You built the API?”. Contextual cards are separate, source-linked and always provisional with an intent-uncertainty warning. Context expires after 15 seconds; manual/inferred cards do not establish or chain it. Topic changes, new pending requests and Reset invalidate stale context. Unfinished group introductions and prompts without explicit question punctuation remain manual. See [policy and validation](docs/CONTEXTUAL_PROMPTS.md).

Version **0.9.0** fixed the original benchmark misses in discourse-prefixed questions and short nominal-topic restarts. Classification accepts “I mean, do you think…” and “But selling price is, is that…” without removing or rewriting those words in cards. Prefixed answers/reported questions and narrative temporal clauses are rejected, while constraints and source links are preserved. See [natural extraction evidence](docs/NATURAL_QUESTION_EXTRACTION.md).

The prior **0.8.0** milestone separated Live session, Audio setup and Diagnostics, added the searchable draft process picker and kept Start/Stop visible. Those controls and the free local recognition configuration are unchanged by v0.9.

The prior **0.7.0** human-speech benchmark baseline is commit `37af5018a3d09771b166cdec72f09c8e077f999c` (`Add realistic human speech benchmark for fidelity and latency`). MIT licensing, public setup/contributor guides, issue/PR templates and owner-run GitHub metadata instructions are also in place. Existing v0.7 benchmark measurements remain historical evidence for that build; the new layout is not a new fidelity or latency qualification.

The app implements explicit Start/Stop, selected-process or system-output capture, local English streaming transcription with interim/final text, original-wording question cards, manual capture, source-linked context and critical-word review. The default remains **Accuracy first**. Semantic summarization, answer generation and speaker diarization are not implemented.

The implementation uses Electron/React/TypeScript, a Swift/CoreAudio helper and a bounded C PCM ring. It uses Apple's free on-device speech model; no paid transcription provider or API key is required. Live transcription targets macOS 26+ on Apple silicon; the reference environment is macOS 26.3 arm64. Capture-only has a macOS 14.2 API floor, not a fully tested support matrix.

## Recorded v0.11 recovery evidence

- Typechecking and **214 JavaScript/TypeScript tests** passed. In 32 authored matched policy cases, 11/11 prompts and 3/21 controls produced review hints; the three false hints are deliberately identical-word ambiguous controls. No new automatic card was created by any of those phrases. This is a behavior regression suite, not independent human accuracy evidence.
- The saved human-ASR punctuation miss becomes explicitly recoverable as **“Your role is.”**, with the original slices after the reply. Automatic matching stays 0/1; explicit manual recovery is 1/1. The reviewed 20-trial saved-ASR replay retains 4/10 automatic question matches and 0/10 target-control contamination; it is not a new live-ASR accuracy or latency measurement.
- Packaged generated speech qualified retained post-reply wording, source-bound shortcut capture, idempotence, dismissal/stale IDs, matched complete-statement exclusion, clean/frozen Stop and 760×650 layout. The first run is retained as a harness failure because “cache” was recognized as “cash”; the corrected check tests completion without requiring that noun. Raw wording was preserved.
- All four packaged review/contextual/rapid/multipart qualification suites passed on the final v0.11 artifact, with native checks passing; report paths and audit scope are linked from the policy document. The unrelated existing edit in `src/speech-benchmark.ts` remains untouched.

## Recorded human-context ASR validation (app v0.10)

The [continuous human-ASR evaluation](docs/CONTEXT_ASR_VALIDATION.md) completed all **20 planned trials** with frozen labels, production sources and app artifacts. The app’s extraction and recognition policy was unchanged. Eight fresh ES2006a exchanges and two reviewed regressions each ran through both local modes.

- Fresh source-question matching cards: **2/8** (the direct role question, both modes). The other three source forms were predeclared manual under the narrow policy; two group-prompt alignments were uncertain and remain in the denominator.
- Fresh statement targets included in cards: **0/8**, with strong attribution in all eight controls. This is selected-target contamination, not an exhaustive false-card rate for surrounding speech.
- The restored-context human role prompt produced matching provisional contextual cards in **2/2 full-run trials**. The earlier Accuracy first smoke missed it when ASR omitted question punctuation, yielding **2/3 recordings overall** for that one reviewed prompt. Repeats are not independent samples.
- Known ES2004a statement-target contamination was **0/2 trials**; live-ASR segmentation differed from the earlier annotated-text replay.
- Source reconstruction and clean/frozen Stop passed **20/20**; Stop durations were 12.7–45.8 ms. No capture/runner errors occurred.
- Fresh matching-card DOM delays were 1.31 s (Faster captions) and 4.10 s (Accuracy first), each one success out of four question trials. Matching stable visible render opportunities were only **1/8 fresh** and **0/2 regression** question trials: windows often became hidden/unfocused after initial preflight. Audible word boundaries remain unaudited. Visible latency and general contextual accuracy remain **not-qualified**.
- Typechecking, **168 JavaScript/TypeScript tests** and **five Python preparation tests** passed. The separate audit verified planned coverage, tool/source/artifact/PCM hashes, source slices and strict Stop outcomes. Local raw evidence: `qualification/local/context-asr/full-run/`, with the earlier smoke retained in `runner-smoke/` beside it.

## Recorded v0.10 context evidence

- Typechecking and **161 unit tests** passed, including 32 labeled synthetic policy cases and lifecycle/source-integrity regressions.
- Packaged speech checks before final lifecycle review exercised both new paths through actual selected-process capture and Apple local ASR: “Your role?” and “You used a cue, right?” became separate provisional cards with warnings. The ASR “queue” → “cue” substitution was preserved. The unfinished group introduction stayed manual; clean Stop took approximately 14 ms in that synthetic run. All four packaged context checks passed again on the final lifecycle-reviewed artifact; reports are linked in the policy document.
- Fresh annotation-selected ES2004a text: **1/2 question targets had card-source coverage; 1/8 statement controls also had card-source coverage**, identical to v0.9. No contextual rule fired. These are target-source-slice inclusion counts, not strict wording matches or live-ASR results. Only two question acts met the frozen eligibility rules; all ten selected targets remain in the report.
- The human selection froze both classifier files before evaluation. Subsequent review fixed stale-anchor invalidation; final-source reanalysis is explicitly **post-freeze regression** evidence, with identical counts. Neither references nor selection hashes were rebound. No broader accuracy improvement is demonstrated.
- Final packaged context, rapid-conversation and multipart/manual-capture qualifications passed; all three reports match the final artifact hashes. Native meter/ring/concurrency/source-discovery and invalid-Start cleanup checks passed. See the [policy evidence](docs/CONTEXTUAL_PROMPTS.md) for report paths and reproduction.
- Earlier saved-ASR regressions remain **17/18 matching questions, 0 false cards on 30 controls**. Isolated ES2003a confirmation prompts still have **0/4 matches, 0 false cards on 8 controls**, because the missing context is not fabricated.

## Recorded v0.9 extraction evidence

- Typechecking and 114 unit tests passed, including actual fragmented ASR regressions and unchanged source-slice checks. Native capture checks passed.
- On identical saved ASR chunks from the original pilot, matching question extraction improved from **6/18 to 17/18**, with **0 false cards in 30 nonquestion trials**. The remaining match failure has misrecognized design wording; it is preserved, not repaired.
- Earlier v0.9 packaged playback of the two missed original human questions produced matching stable DOM cards in **4/4 trials**. After the final explicit-switch restoration, matching DOM cards were **3/4**: three completed trials and one pre-playback window-focus error. Visible render-opportunity matches were 0/4 in that final run; no visible-latency claim follows. Both reports remain local, with the failed trial retained. These are reviewed regressions, not held-out evidence.
- The separately selected ES2003a human set completed 16 live trials. Strict reference matching remained **0/8** question trials in both rule versions, with **0 false cards in 8 statement controls**. Two question trials emitted a card but ASR omitted the ending; the other question forms were elliptical prompts. The separate six-excerpt confirmation completed 12 live trials: **0/4** strict question matches and **0 false cards on 8 controls**, unchanged in the final-source replay. Declarative and elliptical prompts remain automatic misses.
- The recordings retain their classifier freezes. Subsequent legacy-regression review restored multipart connectives, one-word WH follow-ups and explicit question-switch boundaries. Current-source replay of recorded confirmation ASR is a post-freeze regression check, not another held-out evaluation. No broad accuracy, latency or release qualification is claimed.
- Final packaged rapid-conversation qualification passed: question/answer separation, abandoned questions, multipart constraints, stable earlier cards and clean/frozen Stop. Local evidence: `qualification/local/rapid-2026-12-06T18-19-35-511Z.json`.
- Final packaged question qualification passed multipart/follow-up boundaries, idempotent provisional manual capture, pause-setting interaction, clean Stop and explicit clear. Local evidence: `qualification/local/questions-2026-12-06T18-21-10-665Z.json`.
- Final-source replay evidence: `qualification/local/natural-extraction/final-reviewed-asr-replay/report.json` and `final-reviewed-confirmation-replay/report.json` in the same directory. The reporting guard rejects source-freeze mismatch before capture when `--require-frozen-classifier` is set.

## Recorded v0.8 UI verification

- Typechecking and 101 unit tests passed, including process-identity reuse coverage.
- Native meter/ring/concurrency and source discovery checks passed.
- Packaged navigation qualification passed eight grouped checks: modal keyboard behavior and draft isolation, pending-Start cancellation, actual tone capture, navigation with locked settings, clean Stop, expired-source handling and 760×650 layout. The measured clean Stop completed in 7 ms. Automatic tone expiry was also verified.
- Final packaged synthetic fidelity qualification passed in both recognition modes through the new modal and persistent Stop controls.
- See [navigation evidence](docs/NAVIGATION_AND_SOURCE_PICKER.md). The local v0.8 app is ad-hoc signed; no public distribution qualification is claimed.

## Recorded v0.7 benchmark verification

- 100 TypeScript/JavaScript tests and three Python preparation tests passed.
- Native meter, PCM ring/concurrency and source/inventory checks passed.
- Existing packaged synthetic fidelity qualification passed in both modes.
- The human pilot completed 48 trials: eight independent excerpts, four speakers, three audio conditions, two recognition modes. No capture/runner or clean-Stop failures occurred in those trials.
- Faster captions WER: 18.9%; Accuracy first WER: 17.1%. Corrected critical checks: 47/54. Matching stable question cards: **6/18 trials**, representing repeats of only three independent question excerpts.
- Source word times are forced alignment, not independently reviewed boundaries. DOM-ready and visible render-opportunity timing are separate; neither measures hardware paint. Status remains **not-qualified**.

See [pilot results](docs/BENCHMARK_PILOT_RESULTS.md). The euro-symbol scoring correction was a reanalysis of unchanged observations, not a recognition improvement. Raw evidence is intentionally ignored under `qualification/local/real-speech-v1/`; a fresh clone will not contain the maintainer's local reports or source cache. Follow the [benchmark guide](docs/REALISTIC_SPEECH_BENCHMARK.md) to reproduce.

## Next engineering task

**Implement P1: the text-only review-controlled Practice vertical slice.** Add a Practice shell, pasted/manual profile facts with explicit confirmation, deterministic grounded question templates, typed original/edit/confirm answer review, source-labeled reference notes, explicit hints and candidate-owned self-assessment/retry. Keep state in memory and use visibly labeled synthetic/draft bank fixtures until content review is complete. No new capture, file parser, persistent profile/history, generative evaluator or automatic correctness score belongs to P1. Follow the [workflow delivery slices](docs/PRACTICE_WORKFLOW.md#11-delivery-sequence) and [P1 acceptance scenarios](docs/PRACTICE_ACCEPTANCE_CRITERIA.md#2-functional-end-to-end-scenarios), with source/revision/mode isolation and offline/keyboard coverage. Independent review remains owner-deferred and cannot be marked complete by implementation tests.

**Open meeting task:** visible session-health guidance and explicit recovery after meeting-audio interruptions. Distinguish quiet audio, a stalled stream and an exited selected process; preserve the last card and Stop; require explicit source replacement/restart. Never broaden capture or restart automatically. This remains unimplemented and is not part of the practice study.

Native app-menu commands and app-local shortcuts are complete for the documented prototype scope. Broader meeting-client/display/Spaces, accessibility and distribution qualification remains open. The human recording study is deferred at the owner’s request.

## Deferred human evaluation

Collect the six eligible prompt/unfinished-statement pairs using the [recording plan](docs/templates/human-review-recording-plan.json), then execute the [prepared review study](docs/HUMAN_REVIEW_RECOVERY_STUDY.md). Verify actual wording, intent, context, completions and action times before ASR, and report both local modes with recovery, false hints, source binding, uncertainty and withdrawal separately.

The study is **pending, not complete**. The known ES2003a miss, earlier ASR recordings, authored matched cases and reviewed CORAAL boundary pilot remain regressions. They do not establish eligible recovery precision or human usefulness. No new accuracy or latency qualification follows from deferring the test.

## Working constraints

Keep processing local and free. Keep capture scopes explicit and never broaden a selected source silently. Never start capture automatically or use a microphone as a meeting-output fallback. The owner-authorized microphone track and local history are explicit options; keep source attribution, visible status, retention and deletion clear. Preserve raw recognized wording and invalidate late events after Stop. Do not introduce a paid service to resolve fidelity issues.

The application code is MIT licensed. AMI audio/transcripts remain CC BY 4.0 with their own attribution. Never commit private meeting material, downloaded source WAVs, model assets or local qualification logs. Public examples should be synthetic or appropriately licensed and attributed.

The repository owner handles commits, pushes and publication unless explicitly requesting otherwise. GitHub descriptions/topics are prepared in [the publishing guide](docs/GITHUB_PUBLISHING.md); local metadata does not update GitHub About automatically.

## Still outside completed qualification

Signed/notarized distribution, the full Zoom/Meet/Teams and audio-device matrix, wider accents and non-native English, human technical interview terminology, overlapping speakers, independently reviewed word boundaries and statistically credible tail latency remain open. Retain the prototype label until the documented release gates pass.
