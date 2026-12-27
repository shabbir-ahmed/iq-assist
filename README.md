# Interview Question Assistant

<img src="assets/app-icon.png" width="128" height="128" alt="Interview Question Assistant: a question mark in a speech bubble on a teal tile">

**Free, open-source macOS meeting transcription and interview question capture, processed on your Mac.**

[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
[![Platform: macOS](https://img.shields.io/badge/Platform-macOS-blue.svg)](docs/GETTING_STARTED.md)
[![Status: Prototype](https://img.shields.io/badge/Status-Prototype-orange.svg)](PROJECT_STATUS.md)

Interview Question Assistant helps you quickly check what an interviewer asked during an online meeting. It captures selected meeting-output audio, streams English speech into a live transcript, and groups likely completed questions into stable **What they asked** cards. Cards preserve recognized wording and link back to the source transcript.

The desktop app uses Electron, React and TypeScript, with a Swift/C helper for Core Audio capture and Apple's on-device SpeechTranscriber. Meeting audio is processed locally without a paid transcription API, cloud account or API key. Apple's free English model may require an initial download.

[Get started](docs/GETTING_STARTED.md) · [Current stage and next task](PROJECT_STATUS.md) · [Contribute](CONTRIBUTING.md) · [Benchmark results](docs/BENCHMARK_PILOT_RESULTS.md) · [Security maintenance](#security-maintenance)

The [Electron trust-boundary audit and prioritized controls](docs/ELECTRON_SECURITY_AUDIT.md) document caller/document checks, bounded IPC requests and strict document decoding, with reproducible security regressions. PDF parser containment and hardened distribution remain open gates; local storage is plaintext and saving stays optional. This is a scoped engineering assessment, not security certification.

The [PDF containment contract and isolated prototype](docs/PDF_PARSER_CONTAINMENT.md) test App Sandbox/XPC separation and resource failures. Production imports retain the existing dedicated helper, with cancellation ownership until actual close, forced cleanup and independent native watchdogs. A hard memory ceiling and candidate promotion remain unqualified.

## What works today

- [Mock interview microphone journey](docs/MOCK_INTERVIEW_MICROPHONE_VALIDATION.md): real local recognition, correctly counted/focused answer review, explicit permission-error recovery and exact opt-in history reopening. Permission faults and actual-input evidence are recorded separately.

- [Resume-first Mock interview](docs/MOCK_INTERVIEW_QUICK_START.md): upload a CV, check compact suggested details and press **Start interview**. One focused question/answer screen, optional voice and recording, a single timer and concise results.

- [Meeting-session health and recovery](docs/MEETING_SESSION_HEALTH.md): distinguish quiet audio, stalled streams and missing selected processes, retain the latest card, and explicitly restart or replace the source.

- [Guided post-session review](docs/GUIDED_POST_SESSION_REVIEW.md): question-by-question coverage criteria, source-labeled guidance, confirmed answers/originals/corrections/earlier attempts and optional candidate self-assessment. Automatic correctness, grammar and delivery grading remain unqualified.

- [Explicit Practice microphone answers](docs/PRACTICE_MICROPHONE.md): Record, local interim/final recognition, Finish, wording review and explicit confirmation, with Stop and typed fallback.

- [Opt-in Practice saving and history](docs/PRACTICE_HISTORY.md): separate profile/session choices, read-only reopening, fresh profile confirmation and named deletion/recovery.
- [Local PDF/TXT resume import](docs/RESUME_IMPORT.md): preview bounded extracted text, apply it explicitly, and select source-linked facts without saving a copy.
- [Guided saving and history](docs/GUIDED_HISTORY.md): opt in before Start, preserve exact questions/CV evidence/transcripts/corrections/attempts, reopen read-only and explicitly delete with interrupted-cleanup recovery.
- [Guided microphone answers](docs/GUIDED_MICROPHONE_ANSWERS.md): Record → Finish → Review → Confirm with free local English ASR, immutable recognized source, candidate corrections and typed fallback. Optional local saving is available before Start.
- [Local question playback](docs/GUIDED_QUESTION_PLAYBACK.md): available native English voice selection, explicit preview and Play question, with Stop/Pause/End/expiry cancellation. Microphone recording stays explicit and separate.
- [Guided text interview](docs/GUIDED_TEXT_INTERVIEW.md): confirm selected CV facts on one screen, then Start a 15-minute active-time session with evidence-backed prompts, Pause/Resume, End and Stop. Saving is off by default; opt in before Start to keep a read-only local archive.
- [Practice interviews](docs/PRACTICE_P1.md): confirm imported, pasted or manual profile facts, answer grounded template questions, review exact wording, reveal optional guidance, and record your own assessment. Practice saving is optional and off at launch.
- Optional [both-side transcripts and local meeting history](docs/MEETING_HISTORY.md): enable your microphone and local saving before Start, then reopen timestamped transcripts in **History**.

- Explicit **Start listening** and **Stop listening**, with macOS audio-permission handling.
- Capture selected audio-producing processes or explicitly choose all system audio.
- Live tentative and finalized English transcription, with **Accuracy first** and **Faster captions** modes.
- Stable question cards, adjustable pause detection, recent question history, and manual **Capture now** with **⌘Enter** while the app has focus.
- Conservative context-aware follow-ups such as “Your role?” after a recent direct question. These inferred cards always display an intent-uncertainty warning; unfinished prompts remain available for manual capture.
- Native [View/Session menu commands and app-local shortcuts](docs/NATIVE_MENU_COMMANDS.md): **⌘⇧M** for Compact, **⌘⇧F** for the full app and **⌘⇧S** for Stop, including pending Start cancellation.
- A [compact question window](docs/COMPACT_QUESTION_WINDOW.md) with the latest card, listening status, Stop, optional pinning and return to the full app. It shares the same session and updates without taking focus.
- A separate **Possible follow-up** panel for bounded punctuation-free wording after a recent question. Check and explicitly capture the saved phrase after a reply with **⌥⌘Enter**, or dismiss it. These hints can be ambiguous and do not create automatic cards.
- Original transcript context and review highlights for numbers, limits, negation and selected technical names. Uncertain wording can be marked **Check wording**; alternatives are not substituted automatically.
- A reproducible human-speech benchmark for fidelity, missed results and local streaming latency.

**Version 0.28.0 is a development prototype.** Mock interview now provides a resume-first setup, a focused current question and concise results with optional detailed review. Compact has [bounded native pin recovery](docs/COMPACT_PIN_RECOVERY.md) after explicit Pin, without taking focus or restarting media. Question cards group recognized wording; semantic summarization is future work. The app does not generate interview answers. Natural question openings are still missed, transcription can change important terms, and speaker identity is not determined.

Use **Compact view** in the listening toolbar after starting your meeting session. **Pin window** keeps it above ordinary windows; **Return to full app** restores setup and transcript controls. See the [usage and qualification guide](docs/COMPACT_QUESTION_WINDOW.md).

**Practice interview research:** [feasibility](docs/LOCAL_MODEL_FEASIBILITY.md), [quotation-grounded feedback](docs/PRACTICE_FEEDBACK.md), [separate evidence/comparison stages](docs/PRACTICE_STAGED_FEEDBACK.md) and a [fixed-evidence Qwen/Mistral benchmark](docs/PRACTICE_COMPARISON_BENCHMARK.md) are recorded. Neither tested comparison model qualifies for autonomous grading. An [independent review packet](docs/PRACTICE_FEEDBACK_REVIEW.md) is prepared, with reviewer deferred. The new P1 flow uses confirmed profile facts and draft templates; automatic question playback, automatic grading and generated coaching remain unimplemented.

An isolated [guided-interview contract and local feasibility study](docs/GUIDED_INTERVIEW_FEASIBILITY.md) now explores the simpler CV → 15-minute spoken interview journey. Local voice rendering/playback worked; both tested question generators failed the full follow-up attribution contract. This research remains separate from the production Mock interview workflow; automatic ratings are unavailable.

A [constrained source-bound question planner](docs/GUIDED_QUESTION_PLANNER.md) now chooses fixed questions/clarifications and attaches exact evidence in application code. It now powers the [guided text interview](docs/GUIDED_TEXT_INTERVIEW.md). Independent usefulness review remains pending.

The [review-controlled Practice workflow](docs/PRACTICE_WORKFLOW.md) and [acceptance criteria](docs/PRACTICE_ACCEPTANCE_CRITERIA.md) define the broader product. [P1](docs/PRACTICE_P1.md) and [P2a local import](docs/RESUME_IMPORT.md) are implemented. [P2b saving/history](docs/PRACTICE_HISTORY.md) is also implemented. [P3a microphone answers](docs/PRACTICE_MICROPHONE.md) are implemented. Explicit question playback is available in Guided interview; playback in manual Practice, independent content review and fresh usability checks remain pending.

## Requirements and installation

| Component | Current requirement |
|---|---|
| Live transcription | Apple silicon Mac, macOS 26 or later |
| Reference test environment | macOS 26.3, arm64 |
| Building from source | Node.js 22.12+, a macOS 26 SDK with Swift 6 and command-line developer tools |
| Human speech benchmark | Python 3.9+; approximately 100 MB of public source downloads |
| Capture-only implementation | Uses macOS 14.2+ APIs; that API floor is not a completed compatibility matrix |

Build from source:

```sh
git clone https://github.com/shabbir-ahmed/iq-assist.git
cd iq-assist
nvm use
npm ci
npm start
```

If you do not use nvm, select a compatible Node.js version before running npm. `npm start` builds the native helper and desktop UI. See the [setup guide](docs/GETTING_STARTED.md) for model setup, permissions, packaging and troubleshooting. End users of a future packaged release will not need developer tools; a signed and notarized public installer is not yet qualified.

## Use the app

1. Open **Audio setup**. Click **Selected audio processes** to open the picker, refresh/search, select the audio-producing processes, and click **Apply processes**. A browser process can include other tabs. Applying does not start capture.
2. In **Audio setup**, enable **Live English transcript on this Mac**. Prepare the free English model if prompted, then choose the recognition mode **before** Start.
3. Press **Start listening** in the persistent control bar to open **Live session**, and grant system-audio permission if macOS requests it. Verify that the audio meter responds.
4. Read **What they asked** after a likely completed turn. Check uncertain wording against **Original transcript**. Use **Capture now** if detection misses a question.
5. Press **Stop listening** in the control bar from any view. The live view stays in memory until cleared, replaced or closed. If local saving was enabled before Start, reopen the saved transcript in **History**; clearing the live view does not delete it.

The design targets meeting-output audio from Zoom, Google Meet, Microsoft Teams and similar apps. Capture is based on audio processes, not meeting-provider integrations. **The full live-client/device matrix remains unqualified**, so these targets are not a universal compatibility claim.

The sidebar separates **Live session**, **Guided interview**, **Practice interview**, **Audio setup**, **History** and **Diagnostics**. The test tone lives in Diagnostics; its playback notice and Stop test tone control remain visible across views. Source and recognition settings are locked until listening stops. See [navigation and source picker](docs/NAVIGATION_AND_SOURCE_PICKER.md).

## Local processing and privacy

Meeting-output capture uses the selected output source. **Include my microphone** explicitly adds your input as a separate local transcript track; the meeting app’s mute button does not control that track. **Save full transcript to local history** explicitly persists recognized text. Both options start off. No audio file is saved, and meeting audio is not sent to a transcription server. Model setup and updates are separate from meeting processing. Explicit benchmark and qualification commands write test fixtures and reports to ignored local directories.

Practice saving is separate and off at launch. Remembered profiles retain confirmed facts/excerpts; saved sessions also retain typed/recognized drafts, original microphone slices and confirmed revisions, used grounding, guidance and personal assessments. Saved sessions can contain used profile excerpts even when profile remembering is off. Local Practice files are plaintext; Clear RAM and archive deletion are distinct. See [Practice retention](docs/PRACTICE_HISTORY.md).

Use meeting audio with participants' permission and follow the meeting's assistance rules. Do not post private recordings, transcripts, permission screenshots or personal information in public issues. The app is intended to help with question comprehension, with visible capture controls.

## Measured quality and limitations

The human pilot ran 48 playback trials from eight excerpts, four speakers, three audio conditions and two recognition modes:

| Mode | Lexical word error rate | Matching finalized DOM wording | Finalized DOM wording p95 |
|---|---:|---:|---:|
| Faster captions | 18.9% | 20/24 | 1.68 s |
| Accuracy first | 17.1% | 22/24 | 4.39 s |

Only **6/18 question trials produced matching settled cards**; these are repeats of three independent questions. Percentiles describe matching successes, with misses retained in coverage. DOM-ready timing does not prove visible paint. The source word times are forced-aligned and have not been independently reviewed. This small selected pilot does not qualify general accuracy, accents, live meeting transport or release latency.

Version 0.9 recognizes discourse lead-ins and bounded topical restarts such as “I mean, do you think…” and “but selling price…”, preserving the original recognized wording. On identical stored ASR chunks, matching extraction improved from 6/18 to 17/18 with no false cards on 30 nonquestion trials. These reviewed examples are regressions, not new held-out results. See [natural extraction evidence and independent evaluation](docs/NATURAL_QUESTION_EXTRACTION.md), the [historical pilot findings](docs/BENCHMARK_PILOT_RESULTS.md), and [project status](PROJECT_STATUS.md).

Version 0.10 adds a [conservative contextual-prompt policy](docs/CONTEXTUAL_PROMPTS.md). Inferred follow-ups stay provisional. A small fresh annotated-human check showed no broader improvement and retained a statement-contamination failure shared with the baseline; it is not a live-ASR accuracy qualification.

The [continuous human-ASR validation](docs/CONTEXT_ASR_VALIDATION.md) completed 20 trials on app v0.10. Fresh questions produced matching cards in 2/8 trials; none of eight selected statement-control trials had target words absorbed into cards. A reviewed human role prompt produced provisional contextual cards in 2/3 recordings including the smoke attempt, with punctuation varying across recordings. These small samples and limited visible-render observations do not qualify general contextual accuracy or latency.

Version 0.11 adds [source-bound recovery for punctuation-free follow-ups](docs/PUNCTUATION_RESILIENT_FOLLOWUPS.md). The known human miss is recoverable through explicit capture; broader accuracy and review usefulness remain unqualified. A [fresh human boundary pilot](docs/FRESH_REVIEW_BOUNDARY_PILOT.md) is recorded, with its failed attempt and separate retry retained. The [policy-eligible review study](docs/HUMAN_REVIEW_RECOVERY_STUDY.md) still awaits suitable recordings; manual recovery and precision on matched ambiguous wording remain unqualified.

## Test and benchmark

```sh
npm run build
npm run check
npm run test:benchmark-audio
npm run package
npm run qualify:navigation
npm run benchmark:prepare
npm run benchmark:speech
```

`check` includes native checks that need the Mac build; run `npm run build` first on a fresh checkout. The v0.7 baseline passed 100 TypeScript/JavaScript tests, three Python preparation tests, native checks and the existing packaged synthetic fidelity qualification. These are recorded milestone results, not a claim that your environment has been tested.

The [benchmark guide](docs/REALISTIC_SPEECH_BENCHMARK.md) explains the annotated corpus, source licenses, calibrated clocks, missing-result denominators, stress conditions and reanalysis. The [contributor guide](CONTRIBUTING.md) maps changes to the relevant unit, native and packaged qualification commands.

## Security maintenance

The [Electron trust-boundary audit and prioritized control matrix](docs/ELECTRON_SECURITY_AUDIT.md) record the v0.25.0 review, verified cases and remaining risks. The [IPC contract inventory](docs/IPC_SECURITY_CONTRACTS.md) documents the main-process admission envelopes. These are scoped engineering records; they do not establish security certification or continuing protection against newly discovered vulnerabilities.

Before each release, and whenever dependencies, IPC, document parsing, native helpers or local storage change:

1. Review dependency advisories and upstream security updates for Electron and the application's dependencies. Review native framework/SDK changes as relevant. Record affected versions, triage decisions and any unresolved release blockers; review the lockfile with each dependency update. Dependency advisory/SBOM verification remains an open item in the audit, rather than an automated guarantee.
2. Preserve the Electron boundaries: sandboxed and isolated renderers, narrow preload methods, main-owned paths and reference URLs, caller/frame/document authorization before IPC dispatch, bounded payloads, and domain-level state/revision/consent checks. Update the IPC contracts and their tests together when adding or changing a channel.
3. Treat CVs, transcripts, filenames and helper output as untrusted data. Retain strict text decoding, file/output limits, literal rendering and explicit import confirmation. Cover malformed input, cancellation, timeout, stale results and unchanged accepted data after failures. Saving remains opt-in, and saved history is plaintext with private filesystem permissions.
4. Run the security checks below on the target Mac, then the relevant positive import, Practice/Guided, history, navigation/menu and capture regressions from [Contributing](CONTRIBUTING.md). Native changes also require `npm run test:native`. A passing rejection test must not conceal a broken legitimate workflow.
5. Update the audit matrix and [project status](PROJECT_STATUS.md) when a control, risk or qualification result changes. Retain failed attempts, reproduction steps and source/artifact/report hashes in ignored local evidence. Use synthetic or appropriately licensed fixtures; keep real CVs, recordings, transcripts, credentials and local reports out of commits and public issues.

```sh
npm run typecheck
npm test
npm run package
npm run qualify:security
```

`qualify:security` checks the built package in an isolated runtime with synthetic documents and an offline renderer. It uses a local debugger to substitute chooser replies and observe dispatch; it requests no native media capture or model preparation. Reports are written under ignored `qualification/local/security-boundaries/` and are not supplied by a fresh clone. See the [audit reproduction and scope](docs/ELECTRON_SECURITY_AUDIT.md#added-tests-and-reproduction) for coverage and limitations. Documentation-only changes need link, command and metadata checks; they do not require these runtime suites to be repeated.

**Open release gates:** PDF parser containment, a hard memory ceiling and complete process-lifecycle qualification, separation of qualification/debug and distribution profiles, per-helper entitlements, Electron fuse/ASAR integrity, and signed/notarized distribution remain unqualified. The current same-user PDF helper is not an OS sandbox. A passing security suite or ad-hoc signature does not close these gates; retain the development-prototype label until the required evidence is recorded.

## Project documentation

| Document | Contents |
|---|---|
| [Getting started](docs/GETTING_STARTED.md) | Installation, first session, permissions, packaging and troubleshooting |
| [Project status](PROJECT_STATUS.md) | Completed milestone, known failures and next-task acceptance criteria |
| [Contributing](CONTRIBUTING.md) | Development workflow, checks, test data and pull requests |
| [Security audit and control matrix](docs/ELECTRON_SECURITY_AUDIT.md) | Trust boundaries, prioritized risks, verified cases and open release gates |
| [IPC contract inventory](docs/IPC_SECURITY_CONTRACTS.md) | Main-process channel signatures and admission responsibilities |
| [PDF parser containment](docs/PDF_PARSER_CONTAINMENT.md) | Candidate resource/isolation contract, actual probes, cleanup ownership and promotion gates |
| [Product requirements](docs/PRODUCT_REQUIREMENTS.md) | Product scope and acceptance targets |
| [System architecture](docs/SYSTEM_ARCHITECTURE.md) | Capture, recognition, question turns and recovery |
| [End-to-end test plan](docs/END_TO_END_TEST_PLAN.md) | Test matrix, measurement contracts and release gates |
| [Human speech benchmark](docs/REALISTIC_SPEECH_BENCHMARK.md) | Reproducible evaluation procedure |
| [Practice feedback criteria](docs/PRACTICE_EVALUATION_CRITERIA.md) | Correctness, coverage, evidence, uncertainty and feasibility gates |
| [Practice saving/history](docs/PRACTICE_HISTORY.md) | Separate opt-ins, read-only records, exact snapshots and deletion/recovery |
| [Local resume import](docs/RESUME_IMPORT.md) | P2a PDF/TXT selection, bounds, preview, provenance, Cancel and recovery |
| [Practice microphone guide](docs/PRACTICE_MICROPHONE.md) | Record/Finish/Stop, permissions, exact originals and candidate review |
| [Text-only Practice guide](docs/PRACTICE_P1.md) | P1 usage, bounds, memory-only behavior and reproducible qualification |
| [Practice workflow](docs/PRACTICE_WORKFLOW.md) | Resume confirmation, grounded questions, answer review, hints and self-assessment |
| [Practice acceptance criteria](docs/PRACTICE_ACCEPTANCE_CRITERIA.md) | Proposed functional, data, media, accessibility and content-review gates |
| [Local comparison-model benchmark](docs/PRACTICE_COMPARISON_BENCHMARK.md) | Fixed-evidence Qwen/Mistral results, uncertainty and reproduction |
| [Staged practice feedback](docs/PRACTICE_STAGED_FEEDBACK.md) | Separate selection/comparison, abstention and false-correction regressions |
| [Quotation-grounded feedback](docs/PRACTICE_FEEDBACK.md) | Experimental pipeline, provisional results and reproduction |
| [Independent technical review](docs/PRACTICE_FEEDBACK_REVIEW.md) | Blind packet instructions, annotation and adjudication |
| [Local-model feasibility](docs/LOCAL_MODEL_FEASIBILITY.md) | Apple/Qwen results, limitations, reproduction and the next experiment |
| [Adversarial testing](docs/ADVERSARIAL_TESTING.md) | Failure reproductions, crash recovery and regression evidence |
| [Meeting history](docs/MEETING_HISTORY.md) | Both-side transcript setup, local files, privacy, recovery and verification |
| [App logo and icon](docs/BRANDING.md) | Logo source, macOS icon generation and verification |
| [GitHub publishing guide](docs/GITHUB_PUBLISHING.md) | About description, topics and public project copy |
| [Delivery plan](docs/DELIVERY_PLAN.md) | Milestones and remaining release work |

## License and attribution

Application code and original project documentation are licensed under the [MIT License](LICENSE).

The AMI speech/transcript benchmark material is separately licensed under **CC BY 4.0**. Its attribution and transformation notices must be preserved; see [benchmark data sources](docs/BENCHMARK_DATA_SOURCES.md) and [AMI license](docs/AMI-LICENCE.txt). Dependencies retain their own licenses. The app is not affiliated with or endorsed by Apple or the meeting providers named above.
