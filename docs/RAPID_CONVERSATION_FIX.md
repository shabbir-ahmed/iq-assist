# Rapid conversation extraction correction

Version 0.5.1 · 6 December 2026 · Local macOS development build

## Reported defects

The first screenshot showed a 26-second card containing several questions, their answers, and an unfinished “Do you have…?” The second showed finalized music/artist/concert questions in the transcript, an empty card area, and a trailing answer draft “The last.” after Stop.

The original engine classified the whole candidate buffer as question-like if it contained a question mark. It generally required a long enough pause to separate turns; responses could enter the same candidate, and any unfinished segment blocked that entire candidate. Its completeness check accepted ASCII ellipses and rejected valid questions ending in a stranded preposition, such as “What music do you listen to?”

## Corrected behavior

- Split finalized recognition results into sentence-sized clauses, including several exchanges inside one ASR result. Detect question/request intent per clause rather than across the entire conversation.
- Close a finalized complete question when a distinct question or likely answer follows. A clear text boundary does not require a one-second silence. An isolated question still uses the configurable quiet fallback.
- Keep related multipart clauses and explicit constraints together. An intervening response is a barrier, so a subsequent contextual question does not extend an already answered turn.
- Keep drafts independent. A likely answer draft can close earlier finalized wording; its tentative words do not enter the automatic card. Stop freezes already extracted cards and never forces an incomplete phrase into a ready card.
- Hold incomplete requests, bare stems, and ASCII/Unicode trailing ellipses. An abandoned incomplete question cannot be completed using the next answer's words.
- Manual capture selects the latest recognizable question group within a broad interim batch. Repeated capture is idempotent. Finalization reconciles the selected clause's card ID while extracting preceding finalized questions separately and ordering history by source location.
- Preserve full original source segments plus selected character offsets. A broad ASR result can supply several cards with the same source time range; the implementation does not fabricate word-level timestamps. Expanded source can contain surrounding answers, with a disclosure in the UI.

All processing stays local and free. No new dependency, model API, microphone path, network transcription provider, or participant-identity claim is added. The UI says **Automatic capture**, since a semantic boundary may settle a question without a pause.

## Reproduction and verification requirements

The screenshot text is retained in `tests/rapid-questions.test.ts`. Both separated source events and a single broad final result must work. Expected first-case cards are the first-name spelling, name choice, birthplace, and city/town questions. The unfinished “Do you have…?” must not become ready. Expected second-case cards are music, favorite artist, and last concert; a subsequent “The last.” draft must not block them, including immediately before Stop.

The tests also cover incomplete fragments across ASR ranges, multipart constraints/numbers/negation, answer barriers before contextual follow-ups, decimals/abbreviations, uncertain manual capture, manual reconciliation inside a batch, repeated finals, stalls, history bounds, source-slice fidelity, immutable snapshots, and late events after Stop. Controller tests send the mixed conversation through the actual NDJSON handling path.

`npm run qualify:rapid` generates a two-voice English conversation locally using Samantha and Daniel, with 180 ms gaps between turns. One abandoned request has a 1.4-second gap to test the quiet fallback. The actual private Core Audio tap selects only that generated-audio process; Apple local transcription feeds the packaged UI. Assertions require eight ordered question-only cards, no response contamination, preserved multipart constraints, original-source slice fidelity, stable earlier cards, and frozen cards/clean native exit on Stop. The fixture, recognized wording, timestamps, hashes, and failures are retained under ignored `qualification/local/`.

## Final verification results

| Check | Result |
| --- | --- |
| TypeScript type check | PASS |
| Automated tests | PASS — 67 tests, including both screenshot cases and manual/final-batch reconciliation |
| Native meter/ring/concurrency and Core Audio discovery checks | PASS |
| Build, local packaging, strict signature verification | PASS — ad-hoc signed arm64 build |
| Rapid two-voice capture → local recognition → question-card UI | PASS — 5 checks, 8 question-only cards |
| Original question-card regression | PASS — 7 checks |
| Streaming transcription regression | PASS — 6 checks |
| Capture regression | PASS — 6 checks, including 20 Start/Stop cycles and selected-process isolation |
| Whitespace / documentation link checks | PASS |

Final reports under `qualification/local/` (UTC filenames):

- `rapid-2026-12-06T11-29-13-943Z.json`
- `questions-2026-12-06T11-30-21-219Z.json`
- `transcription-2026-12-06T11-30-52-274Z.json`
- `capture-2026-12-06T11-31-06-137Z.json`

All four reports match the same tested artifact hashes. The first card stayed unchanged across 417 polling observations while later turns arrived. The rapid-test Stop confirmed helper exit in 9.0 ms; capture-regression samples ranged from 5.3 to 13.9 ms, with no forced exit or cleanup error. These are functional samples rather than p95 latency measurements.

| Artifact | SHA-256 |
| --- | --- |
| `Contents/Info.plist` | `4a73966583b858c1ba006b8d35911be4758ec0397eb1d6800a59bcb00d18bd8c` |
| `Contents/Resources/app.asar` | `32b137a9e410f312c799e5228416b9dac374b51fafbd68a9ab4b43bdb71383bb` |
| `Contents/Resources/InterviewAudioHelper.app/Contents/MacOS/InterviewAudioHelper` | `bbca949bde7ee50dbe05f46c557a26afb5db9670d7e1bca61554cdff67ff534e` |

The tested package is `dist/v0.5.1/Interview Question Assistant-darwin-arm64/Interview Question Assistant.app`. Preview: `qualification/local/rapid-2026-12-06T11-29-13-943Z.png`.

The initial acoustic run (`rapid-2026-12-06T11-25-37-321Z.json`) extracted the expected eight cards but failed an overly strict test regex because recognition used “1st name” instead of “first name.” The test now accepts either spelling and retains actual recognized text unchanged. That initial failure is retained; it is not counted as a pass. A separate identity regression then exposed manual-card replacement when a multi-question draft finalized, and the selected-clause reconciliation was corrected before the final successful build.


## Interpretation and remaining limits

This corrects the reported rapid-conversation cases; it does not establish broad language understanding or participant attribution. Lexical rules still depend on recognizer punctuation and wording. Quoted questions, unusual declarative questions, missing punctuation, overlapping speakers, ambiguous continuations, and abrupt ASR revisions can still be misclassified. A manually captured provisional clause whose wording/location changes beyond recognition may need review rather than a confident automatic identity match.

Original recognition errors are preserved, not silently corrected. In the initial acoustic run, for example, the engine recognized “your role in the outcome” where the generated speech said “your role and the outcome.” A later run recognized “Use it most 100 megabytes” for “Use at most one hundred megabytes.” The extraction preserves those recognizer outputs; it does not establish faithful recognition of that critical constraint. This is a speech-recognition fidelity limitation, separate from question/answer extraction. No claim of 98% accuracy or p95 latency is made from these fixtures.

The existing annotated-corpus, real Zoom/Teams/Meet, output-device, accessibility, permission lifecycle, two-hour soak, privacy inspection, Developer ID/notarization, and clean-install gates remain open. Builds are ad-hoc signed for local evaluation. The previous 0.5.0 app remains under its separate version directory; evaluate 0.5.1 when checking this correction.
