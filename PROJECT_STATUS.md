# Current project stage

Recorded 6 December 2026. This file is the repository handoff for maintainers and future coding sessions. Update it when a milestone or priority changes.

## Current milestone

Version **0.8.0** separates the desktop into **Live session**, **Audio setup** and **Diagnostics**, adds a searchable process-selection modal with draft Apply/Cancel behavior, and keeps Start/Stop and any active test tone visible across views. Capture scopes and recognition settings lock while listening. See [navigation and source picker](docs/NAVIGATION_AND_SOURCE_PICKER.md) for behavior and packaged qualification. This UI milestone does not change the recognition engine or question-extraction rules.

The prior **0.7.0** human-speech benchmark baseline is commit `37af5018a3d09771b166cdec72f09c8e077f999c` (`Add realistic human speech benchmark for fidelity and latency`). MIT licensing, public setup/contributor guides, issue/PR templates and owner-run GitHub metadata instructions are also in place. Existing v0.7 benchmark measurements remain historical evidence for that build; the new layout is not a new fidelity or latency qualification.

The app implements explicit Start/Stop, selected-process or system-output capture, local English streaming transcription with interim/final text, original-wording question cards, manual capture, source-linked context and critical-word review. The default remains **Accuracy first**. Semantic summarization, answer generation and speaker diarization are not implemented.

The implementation uses Electron/React/TypeScript, a Swift/CoreAudio helper and a bounded C PCM ring. It uses Apple's free on-device speech model; no paid transcription provider or API key is required. Live transcription targets macOS 26+ on Apple silicon; the reference environment is macOS 26.3 arm64. Capture-only has a macOS 14.2 API floor, not a fully tested support matrix.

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

**Fix benchmark-detected misses in natural question extraction.** Proposed working branch: `fix/natural-question-extraction`.

Start with `src/questions.ts`, `tests/questions.test.ts`, the existing rapid-conversation tests and the pilot findings. Confirm the cause before changing recognition settings or UI behavior.

Acceptance criteria:

1. Natural openings such as “I mean, do you think…” and “but selling price…” produce the complete source-linked question after a completed turn.
2. Preserve numbers, units, negation, qualifiers and multipart requests without inventing or rewriting recognized words.
3. Statements, answers and incomplete fragments with similar prefixes do not become completed question cards.
4. Existing rapid back-and-forth separation, continuation/revision behavior, manual capture and Start/Stop isolation continue to work.
5. Add deterministic regressions for observed misses and packaged real-audio evidence for the intended behavior. Retain failures in fidelity and latency denominators.
6. Once the observed pilot failures guide tuning, treat them as historical regressions. Use new independently selected human questions for held-out evaluation; do not claim a fresh held-out improvement on cases used to develop the fix.

The “Planet of the Apes” phrase failed all six named-term checks, and one fast room-microphone result changed “buttons” to “balance.” Those recognition-fidelity issues remain separate follow-up work. Do not silently repair words from benchmark references.

## Working constraints

Keep processing local and free. Keep capture scopes explicit and never broaden a selected source silently. Never start capture automatically or open a microphone to capture meeting-output audio. Preserve raw recognized wording and invalidate late events after Stop. Do not introduce a paid service to resolve fidelity issues.

The application code is MIT licensed. AMI audio/transcripts remain CC BY 4.0 with their own attribution. Never commit private meeting material, downloaded source WAVs, model assets or local qualification logs. Public examples should be synthetic or appropriately licensed and attributed.

The repository owner handles commits, pushes and publication unless explicitly requesting otherwise. GitHub descriptions/topics are prepared in [the publishing guide](docs/GITHUB_PUBLISHING.md); local metadata does not update GitHub About automatically.

## Still outside completed qualification

Signed/notarized distribution, the full Zoom/Meet/Teams and audio-device matrix, wider accents and non-native English, human technical interview terminology, overlapping speakers, independently reviewed word boundaries and statistically credible tail latency remain open. Retain the prototype label until the documented release gates pass.
