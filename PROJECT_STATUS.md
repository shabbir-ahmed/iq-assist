# Current project stage

Recorded 7 December 2026. This file is the repository handoff for maintainers and future coding sessions. Update it when a milestone or priority changes.

## Current milestone

Version **0.10.0** adds conservative context-aware follow-up cards. A recent finalized automatic direct question can support explicitly question-marked prompts such as “Your role?” or “You built the API?”. Contextual cards are separate, source-linked and always provisional with an intent-uncertainty warning. Context expires after 15 seconds; manual/inferred cards do not establish or chain it. Topic changes, new pending requests and Reset invalidate stale context. Unfinished group introductions and prompts without explicit question punctuation remain manual. See [policy and validation](docs/CONTEXTUAL_PROMPTS.md).

Version **0.9.0** fixed the original benchmark misses in discourse-prefixed questions and short nominal-topic restarts. Classification accepts “I mean, do you think…” and “But selling price is, is that…” without removing or rewriting those words in cards. Prefixed answers/reported questions and narrative temporal clauses are rejected, while constraints and source links are preserved. See [natural extraction evidence](docs/NATURAL_QUESTION_EXTRACTION.md).

The prior **0.8.0** milestone separated Live session, Audio setup and Diagnostics, added the searchable draft process picker and kept Start/Stop visible. Those controls and the free local recognition configuration are unchanged by v0.9.

The prior **0.7.0** human-speech benchmark baseline is commit `37af5018a3d09771b166cdec72f09c8e077f999c` (`Add realistic human speech benchmark for fidelity and latency`). MIT licensing, public setup/contributor guides, issue/PR templates and owner-run GitHub metadata instructions are also in place. Existing v0.7 benchmark measurements remain historical evidence for that build; the new layout is not a new fidelity or latency qualification.

The app implements explicit Start/Stop, selected-process or system-output capture, local English streaming transcription with interim/final text, original-wording question cards, manual capture, source-linked context and critical-word review. The default remains **Accuracy first**. Semantic summarization, answer generation and speaker diarization are not implemented.

The implementation uses Electron/React/TypeScript, a Swift/CoreAudio helper and a bounded C PCM ring. It uses Apple's free on-device speech model; no paid transcription provider or API key is required. Live transcription targets macOS 26+ on Apple silicon; the reference environment is macOS 26.3 arm64. Capture-only has a macOS 14.2 API floor, not a fully tested support matrix.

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

**Define and validate punctuation-resilient handling of short human follow-ups with matched unfinished-statement controls.** The same reviewed role prompt produced a contextual card in 2/3 recordings; missing ASR question punctuation blocked the other attempt. Broaden behavior only with explicit provisional status, preserved source wording and evidence that ordinary unfinished statements are not promoted into questions. Preserve the existing manual fallback.

Use new policy-eligible human follow-ups and matched controls for any generalization claim. ES2006a/ES2003a/ES2004a outcomes above are now reviewed evidence. The broader source intent of “Any questions?” and “You're from?” exceeds the current narrow policy; record desired behavior before adding rules. The fresh sample did not activate the inferred-context path, so it does not qualify that path on unseen eligible human prompts.

A separate controlled-foreground run with independently audited audible word ends is needed for visible latency. The earlier annotated “discuss…” statement-contamination case remains a regression despite not reproducing with live-ASR chunking in this run. Recognition omissions and named-term errors remain separate fidelity work; never repair them from benchmark references.

## Working constraints

Keep processing local and free. Keep capture scopes explicit and never broaden a selected source silently. Never start capture automatically or open a microphone to capture meeting-output audio. Preserve raw recognized wording and invalidate late events after Stop. Do not introduce a paid service to resolve fidelity issues.

The application code is MIT licensed. AMI audio/transcripts remain CC BY 4.0 with their own attribution. Never commit private meeting material, downloaded source WAVs, model assets or local qualification logs. Public examples should be synthetic or appropriately licensed and attributed.

The repository owner handles commits, pushes and publication unless explicitly requesting otherwise. GitHub descriptions/topics are prepared in [the publishing guide](docs/GITHUB_PUBLISHING.md); local metadata does not update GitHub About automatically.

## Still outside completed qualification

Signed/notarized distribution, the full Zoom/Meet/Teams and audio-device matrix, wider accents and non-native English, human technical interview terminology, overlapping speakers, independently reviewed word boundaries and statistically credible tail latency remain open. Retain the prototype label until the documented release gates pass.
