# Contributing

Start with the [current project stage](PROJECT_STATUS.md) and [setup guide](docs/GETTING_STARTED.md). This is a macOS development prototype. The human review-recovery recording study is deferred at the owner’s request. Read project status for the current development priority. Preserve explicit confirmation, original wording and uncertainty. See [the context policy](docs/CONTEXTUAL_PROMPTS.md).

## Development workflow

Fork the repository if you do not have write access, clone your fork, and create a focused branch:

```sh
git switch -c feature/context-aware-prompts
nvm use
npm ci
npm run build
```

Use the upstream repository URL in the setup guide when working directly with the maintainer's repository. Do not put personal filesystem paths in shared setup commands.

Keep changes scoped to a concrete problem. Include a short reproduction, expected behavior and evidence in the issue or pull request. Ask about substantial new features through a feature request before investing in a large implementation. The project currently prioritizes capture reliability, faithful transcription and question extraction over answer generation or visual redesign.

## Checks by change type

| Change | Relevant validation |
|---|---|
| Documentation/metadata only | Check local links, shell examples, metadata consistency and claims against recorded evidence |
| TypeScript or pure turn logic | `npm run typecheck` and `npm test` |
| Native capture/helper behavior | `npm run build`, `npm run test:native`, package and relevant real capture qualification |
| Window presentation / compact controls | Unit checks, `npm run package`, `npm run qualify:compact`, `npm run qualify:menu`, `npm run qualify:navigation`, and direct native menu/keyboard/close/pin verification |
| Question turns or conversation boundaries | Unit checks, `npm run package`, `npm run qualify:questions`, `npm run qualify:rapid`, `npm run qualify:context`, `npm run qualify:followup-review` |
| Recognition or critical-word review | Unit checks, package, `npm run qualify:fidelity`, relevant `npm run evaluate:fidelity` / human benchmark comparison |
| Benchmark preparation/scoring/timing | Unit checks, `npm run test:benchmark-audio`, source/hash verification and a packaged benchmark smoke run |
| Broad capture/transcription changes | Relevant commands above plus `npm run qualify` / `npm run qualify:transcription`; assess the affected client/device cases |

`npm run check` combines typecheck, unit tests and native checks; run `npm run build` first on a fresh checkout because the native checks inspect the built helper. Native and packaged checks need an appropriate Mac, normal system-audio permission and, for transcription, installed free English speech assets. State exactly which checks ran and what remains unverified. A missing Mac environment is a test limitation, not a passing result.

Do not add runtime code for a documentation-only change. Add behavior tests where they demonstrate the bug and expected result, rather than mirroring implementation details.

## Benchmark and test data

Use controlled synthetic fixtures or licensed/consented human material. Do not upload private interview recordings, real participant transcripts, credentials or unredacted permission screenshots to issues or pull requests. Small sanitized reproductions are preferable; describe a failure without sharing the original meeting when possible.

Keep `qualification/local/`, `.cache/`, `build/` and `dist/` ignored. The AMI manifest records source hashes, annotation provenance and attribution. Preserve its CC BY 4.0 notices separately from the application MIT license.

Keep references frozen for a comparison. Do not give expected questions, numbers or corrections to the production inference path. Report missed results and unsuccessful trials alongside observed timing; do not replace them with zero or omit them. Distinguish semantic checks from lexical WER, DOM readiness from visibility, and forced alignment from independently reviewed word boundaries.

If you use a held-out failure to tune extraction, it becomes a regression fixture. Collect new independent held-out examples before claiming general improvement. A repaired evaluator must retain raw observations, the prior report hash and the reason for reanalysis.

## Pull requests

Use the pull-request template to explain the user-visible problem, final behavior, relevant checks and limitations. Include source-linked examples for wording changes. For a visible UI change, use synthetic or public licensed content in screenshots. Check that Stop, capture scope and transcript retention remain understandable.

Keep diffs focused and update affected docs. Do not include generated installers, model assets, copied corpus downloads or unrelated formatting. Contributor changes are intended to follow the repository's MIT license; separately licensed third-party material must retain its original notices.

For continuous human exchanges, follow [context / ASR validation](docs/CONTEXT_ASR_VALIDATION.md). `benchmark:context:prepare` preserves continuous source PCM; `benchmark:context` enforces the recorded production/artifact freeze. Report target controls separately from preceding legitimate cards, and retain uncertain alignment and execution errors in denominators. The checked-in selection has already been reviewed after its first run; repeats are regression evidence.

For fresh review recovery, use the [study protocol and recording kit](docs/HUMAN_REVIEW_RECOVERY_STUDY.md). `python3 scripts/audit-review-data.py` screens cached reference inventories; it does not measure recovery. `benchmark:context -- --review-study` observes review transitions and performs one blind acceptance at a predeclared source time. Verify paired labels and reply/completion/tail timing before running; report transient false hints separately from automatic cards. The study currently awaits suitable recordings.

The [fresh CORAAL boundary pilot](docs/FRESH_REVIEW_BOUNDARY_PILOT.md) uses `python3 scripts/collect-review-boundary.py --out qualification/local/review-recovery/new-boundary-prepared` followed by `benchmark:context -- --review-study` with the generated manifest and prepared JSON. Source material stays under its separate CC BY-NC-SA terms and outside Git. Preserve primary failures and report retries separately. Publisher utterance bounds are not word alignment, and lexical pairing does not establish identical-word or matched-context eligibility.

The [compact-window guide](docs/COMPACT_QUESTION_WINDOW.md) documents the shared-window/session design and final packaged evidence. Keep presentation IPC restricted to the trusted main frame, preserve explicit capture control and test background updates without native focus requests. UI fixtures and generated speech do not replace the deferred human recovery study.

For [native commands](docs/NATIVE_MENU_COMMANDS.md), retain a main-process cancellation ticket across source validation. Test late submission after Stop, stale cleanup after a newer request, actual native checked/enabled state and separate fresh active capture generations before each teardown check. `qualify:menu` uses task-local loopback inspectors rather than production test-command IPC; direct macOS keyboard checks remain separate evidence.


For [both-side transcripts and local history](docs/MEETING_HISTORY.md), keep microphone and persistence opt-in, retain independent source tracks, and keep disk IO outside real-time callbacks. Run unit/native checks, packaged history/transcription/fidelity checks and navigation/compact/menu regression suites. Test actual microphone speech only with authorization and record grant/denial/device-routing limits honestly. Never commit recorded microphone content or session folders.

For [text-only Practice P1](docs/PRACTICE_P1.md), run `qualify:practice` after packaging, then meeting navigation/menu/Compact/history regressions. Keep commands guarded by epoch/profile/attempt/answer revisions, candidate/source text separate, and help/self-ratings attributable. No model, media or persistence adapter belongs to this slice. Keep draft content visibly labeled until independently reviewed. Physical VoiceOver/participant usability and P2/P3 scenarios are not covered by controller or CDP tests.

For [P2a local resume import](docs/RESUME_IMPORT.md), run `check` after building the PDFKit helper, then `qualify:resume-import` and the existing Practice/meeting regressions after packaging. The repeatable runner substitutes chooser replies and timeout/cancellation child probes; `node scripts/qualify-resume-picker.mjs` separately waits for real native selection/Cancel. Keep native paths out of renderer IPC, bound bytes/pages/text, reject stale epochs/profile revisions, preserve originals and keep import RAM-only. Checked-in synthetic fixtures include their embedded-font license; regeneration Python packages are development-only.

For [P2b Practice saving/history](docs/PRACTICE_HISTORY.md), retain default-off independent opt-ins and strict separation from meetings/raw resume extraction. Run `qualify:practice-history` after packaging and existing Practice/import/meeting regressions. It uses synthetic isolated data, a forced process crash and selected-file unlink fault injection; never point it at owner records. Preserve the last complete validated journal snapshot, exact original/revision/help provenance, strict IDs/private files, bounded queue/compaction, stale-read invalidation and durable named deletion recovery. Clear RAM must not delete archives; no deleted current archive may be silently recreated.

For [P3a Practice microphone answers](docs/PRACTICE_MICROPHONE.md), run `check` and `qualify:practice-microphone` after packaging, then existing Practice/import/meeting regressions. Keep Record explicit, Finish bounded, Stop frozen, microphone-only source ownership and original/tentative/confirmed text separate. The packaged runner records generated speech only if permission is already granted, or actual denial if already denied; never alter TCC to force a pass. Synthetic helper faults do not qualify physical devices, fresh permission prompts or accuracy. Preserve the typed fallback, independent saving consent and no media restart after failure/relaunch.

For [guided-interview feasibility](docs/GUIDED_INTERVIEW_FEASIBILITY.md), build the separate probe with `guided:prepare`, then run `guided:study` against a dedicated loopback-only local model server with the pinned digests. `guided:voice` is an explicit-voice supplement reusing a frozen question without model calls. Runs speak synthetic text and retain generated PCM in ignored local evidence; they open no microphone and never use private CVs. Keep exact request/source/probe hashes, no-call/error denominators, author versus independent review and PCM/delegate versus audible timing distinct. The contract state model is a simulation, not production media ownership. Existing app capture/ASR paths are outside this isolated change; no guided interview or grading claim follows.

For the [constrained guided question planner](docs/GUIDED_QUESTION_PLANNER.md), run typechecking/tests and `guided:planner:evaluate -- --out qualification/local/guided-planner/new-run`. Keep spoken text in the fixed allowlist, source/confirmation status exact and candidate/model strings out of the question. Test negatives/unknowns, ambiguous technical language, complete UTF-16 spans, repeated intent exhaustion and stale/tampered publication. The main-process caller must atomically validate/claim/dispatch; pure idempotent proposals do not provide exactly-once media effects. New authored policy cases are not independent human accuracy evidence. Do not weaken a source gate to make a recorded model failure pass.

For [guided text sessions](docs/GUIDED_TEXT_INTERVIEW.md), run `check`, `package`, and `qualify:guided`, plus existing Practice/import/history/navigation/menu/meeting regressions. Keep the timer and profile/turn/answer snapshots main-owned, confirm the selected CV facts before Start, and atomically validate/claim/publish a planner result without an intervening await. Paused sessions retain ownership; all Stop/expiry callbacks are terminal. The packaged runner substitutes native chooser replies and accelerates the main monotonic clock only through a test debugger; it adds no production test IPC. Keep real-time soak, physical native picker/VoiceOver, participant usefulness and audio/grade qualification separate. Use synthetic CVs only.

For [guided local question playback](docs/GUIDED_QUESTION_PLAYBACK.md), run `check`, `package` and `qualify:guided-voice`, followed by existing guided/Practice/import/history/menu/navigation/meeting regressions. `test:native` now includes actual available reference-voice playback and Stop/signal/EOF checks with synthetic fixed text; it requests no microphone. Keep the helper output-only, voice IDs explicit, missing voices unsubstituted and input bounded. Main-process code must resolve the current posed question and revalidate before sending text to a ready helper. Bind native replies to request/voice/text hash and retain busy ownership until process close. A delayed completion never advances a question, confirms an answer or starts recording. The runner injects helper faults through a loopback debugger and accelerates only its isolated main clock; keep those observations distinct from actual native playback and human audible/naturalness evidence.

For [guided microphone answers](docs/GUIDED_MICROPHONE_ANSWERS.md), run `check`, `package`, `qualify:guided-microphone`, and the existing guided/voice/manual Practice/meeting regressions. Reuse the shared microphone driver with separate bindings/channels; never route the default input into meeting-output extraction. Validate Record/Finish/Review/Confirm, original final/tentative slices versus candidate corrections, four-attempt bounds, stale Stop/End/Finish, actual-close ownership, permission/model failures and Pause/expiry before queued results. The runner records generated speech only when input is already authorized and local assets are ready; it changes no TCC settings and retains actual recognized words only in RAM (reports use counts/hashes). Injected protocol failures and accelerated clocks are separate from physical device/prompt or human accuracy qualification.

For [Guided saving/history](docs/GUIDED_HISTORY.md), run `typecheck`, `test`, `package`, `test:native` and `qualify:guided-history`, plus the existing guided/voice/microphone and other history/navigation/menu regressions. Keep consent off/reset by default, source/correction/retake snapshots separate, fixed-directory typed IPC and read-only archives free of live/media dispatch. Preserve bounded private journals, torn UTF-8 recovery, active/paused deletion protection, byte-bound confirmation, durable named deletion intents and stale-read invalidation. Use isolated synthetic data; the packaged storage runner injects microphone protocol and an unlink failure without opening real input. Keep hardware power-loss/backup/secure-erasure and participant/VoiceOver claims separate.

For [Compact native pin recovery](docs/COMPACT_PIN_RECOVERY.md), preserve native-backed reads and explicit per-visit Pin authority. Run typechecking/tests, package/native checks and `qualify:compact`; compare retained bundles with one frozen synthetic `--fixture` and separate fresh `--runtime` paths. Keep the exact pin/focus/capture/Stop assertions. Controlled native-drop diagnosis may use an isolated main inspector, but final acceptance must use the ordinary runner with no main debugger, injection or native observer. Record model/permission preflight misses and distinguish the diagnosed missing recovery path from the unconfirmed historical platform trigger. Never repair by focusing/showing the app, caching a fake pinned value or restarting/broadening media.

For [Guided post-session review](docs/GUIDED_POST_SESSION_REVIEW.md), run `typecheck`, `test`, `package`, `test:native` and `qualify:guided-review`, followed by relevant Guided/history/media, Practice, menu/navigation and Compact regressions. Bind criteria to the exact posed question and version; keep technical references fixed, source-checked and explicitly author-draft until independently reviewed. Preserve immutable confirmed/original wording and earlier attempts. Candidate choices must never become automatic grades. Test stale/cross-answer actions, exact Unicode excerpts, opt-out omission, schema-1 compatibility, read-only archives, saving failure/deletion and form drafts across per-question application. Preserve versioned content readers; do not silently rewrite saved reference content. The packaged runner injects microphone protocol and intercepts explicit source opening; it does not qualify real ASR, human usefulness or automated scoring.

For [meeting-session health/recovery](docs/MEETING_SESSION_HEALTH.md), run `typecheck`, `test`, `package`, `test:native` and `qualify:meeting-health`, then relevant transcription/question/rapid, meeting-history/adversarial, navigation/menu/Compact and Guided regressions. Keep monotonic deadlines, explicit Start/source preflight, late-event/generation invalidation and child ownership through cleanup. Quiet audio must not diagnose permission/source failure. A retained prior card is presentation-only and must never enter the new transcript/extractor/archive. Test missing updates, frozen counters, native source identity loss, actual selected-process exit, source replacement/Cancel, Stop/forced cleanup and narrow layouts. The packaged health suite injects protocol failures but scopes its real Core Audio exit separately; supply an existing authorized synthetic WAV through `IQA_HEALTH_FIXTURE` when the local default fixture is unavailable. Preserve failures, fixture/source/artifact hashes and unlocked-desktop requirements for native focus assertions.
