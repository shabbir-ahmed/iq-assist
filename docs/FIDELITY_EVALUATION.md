# Critical-constraint transcription fidelity

Version 0.6.0 · 6 December 2026 · Local macOS evaluation

## Outcome

The default on-device recognizer now favors accuracy over the previous immediate-results bias. On a frozen synthetic corpus, strict critical-check passes improved from **35/50 (70%) to 39/50 (78%)**. Held-out checks improved from **11/16 to 13/16**. Native review signals expose potentially uncertain critical wording without applying guessed corrections. All recognition remains free and local.

These results are an improvement, not production fidelity qualification: **11 of 50 strict checks still fail**. Technical names, decimal formatting, and unit/negation-sensitive phrases remain fallible. File recognition is not the same as real-time meeting recognition. The app does not silently correct a recognized number, comparator, negation, or name.

## Method and selection

`tests/fixtures/fidelity-corpus.json` was frozen before comparison. Twelve phrases cover upper/lower bounds, a known “at most” regression, numbers/units, decimals, positive/negative instruction pairs, technical names, protocols, privacy instructions, retries, and intervals. Eight phrases are development data and four are held out. Each was synthesized with Samantha and Daniel at 175 words/minute: **24 mono 24 kHz PCM clips, reused byte-for-byte for every configuration**. Audio hashes are recorded per row.

Three configurations used the same installed Apple English model and en-US locale:

| Profile | Delivery | Extra review metadata |
| --- | --- | --- |
| baseline | Existing progressive preset, `fastResults` and volatile results | None |
| review | Same fast delivery | Native alternatives and confidence |
| accurate | Volatile results, without `fastResults` | Native alternatives and confidence |

No expected phrase, vocabulary hint, or scoring reference was supplied to the recognizer. The production app does not bundle the test references as recognition prompts. The comparison uses file input and finalizes through file end; model loading/decoding duration is not a word-end-to-paint latency metric. The held-out set was used as a check after comparing development results, with no per-fixture model routing or repairs.

The default changes because development critical checks improved and lexical word errors decreased; held-out performance also improved with no detected forbidden-pattern additions. Adding metadata alone did not improve primary text in this corpus.

## Measured file results

| Metric | Baseline | Fast + review metadata | Accuracy first |
| --- | ---: | ---: | ---: |
| Development strict checks | 24/34 | 24/34 | 26/34 |
| Held-out strict checks | 11/16 | 11/16 | 13/16 |
| All strict checks | 35/50 | 35/50 | 39/50 |
| Clips passing every check and no forbidden pattern | 13/24 | 13/24 | 16/24 |
| Lexical word errors / reference words | 72/260 | 72/260 | 60/260 |
| Lexical WER | 27.7% | 27.7% | 23.1% |
| Detected forbidden-pattern additions | 0 | 0 | 0 |

| Critical category | Baseline | Accuracy first |
| --- | ---: | ---: |
| Comparators | 6/8 | 8/8 |
| Negation | 11/12 | 11/12 |
| Numbers/units | 8/12 | 8/12 |
| Technical names/protocols | 6/14 | 8/14 |
| Positive controls | 4/4 | 4/4 |

Examples retained as recognized, including errors:

- Samantha's known constraint: baseline “Use it most 100 megabytes…”; accuracy-first “Use at most 100 megabytes…”
- Daniel's lower bound: baseline “Steve had least 5 replicas…”; accuracy-first “Keep at least 5 replicas…”
- Redis remained “Radis” in one voice. “Your role and the outcome” was still recognized as “your role in the outcome.” Decimal and backoff cases still failed strict checks.

## Scoring interpretation

Critical checks are predeclared phrase patterns plus forbidden contradictory/additional patterns. Only evaluation normalization accepts annotated digit/word equivalents, contractions, punctuation, and specific unit/name formatting variants. It preserves the megabits/megabytes distinction. “At least” cannot pass an “at most” check, and dropping “not” fails the negation check. Positive controls detect added negation.

Strict patterns are a proxy for critical wording, not a human-adjudicated semantic-accuracy metric. Some failures are formatting/word-boundary differences; others change meaning. Do not silently weaken patterns after inspecting results. Publish raw outputs alongside scores and review failures explicitly. Lexical WER deliberately counts many formatting differences and does not normalize word numbers to digits. Failed/empty recognition remains in the denominator. Process failures fail the evaluation command rather than being excluded.

## Application changes

- **Accuracy first** is the default; **Faster captions** is available before Start. Both are local and preserve interim text. More context can increase delay.
- Native alternatives and confidence are bounded to three alternatives of at most 2,048 UTF-16 units and 128 confidence spans per event. Ranges are validated/rebased on trimming; snapshots clone nested metadata.
- Selected limits, numbers, negation, and known technical names are highlighted. Native confidence below 0.65 near selected critical content, divergent alternatives, or a suspicious “it most/it least” surface phrase can produce **Check wording**. The threshold is a review heuristic, not a calibrated probability of correctness.
- Only confidence intersecting selected source slices is used; an uncertain surrounding answer should not flag an unrelated extracted question.
- Full original source and alternatives remain expandable. Alternatives are explicitly **not applied**. Unknown/missing confidence never becomes an invented score or a verification claim.
- Confidence-enabled recognition can finalize tiny chunks. The turn engine assembles a lexical clause before classifying it, retaining words such as “it” and all source slices. A late-result clause must settle for at least 200 ms on the incoming audio clock before quiet fallback can flush it, and incomplete tails such as “Explain your” stay pending. Native punctuation alone is not sufficient to classify a bare spelled-name response as a question; ambiguous fragment questions remain manual-review cases. This also prevents splitting at question words or pronouns inside the same clause. The existing rapid-conversation and Stop contracts remain.

## Commands and evidence

```sh
npm run check
npm run package
npm run evaluate:fidelity
npm run qualify:fidelity
npm run qualify:rapid
npm run qualify:questions
npm run qualify:transcription
npm run qualify
```

The evaluator builds a signed, isolated macOS 26+ probe under the OS temporary directory and records its path under `.cache/fidelity/`. It uses only explicit generated fixtures, reserves the installed English locale, and saves deliberate synthetic evidence under ignored `qualification/local/`. It never captures a private meeting. Default comparisons are baseline/accurate; `IQA_FIDELITY_PROFILES=baseline,review,accurate` adds the metadata-only control.

File evidence: `qualification/local/fidelity-0.6.0/results.json`, containing raw hypotheses, per-check outcomes, partitions, corpus/audio/helper hashes, and failures. Environment/helper metadata was appended after collection without editing the collected hypotheses, scores, or partitions.

## Packaged qualification

| Verification | Result |
| --- | --- |
| TypeScript / automated tests | PASS — 86 tests |
| Native meter/ring/concurrency and Core Audio checks | PASS |
| Build/package, strict local signature verification | PASS — ad-hoc arm64 build |
| Both recognition modes, native metadata, unchanged words, critical highlights, Stop | PASS — 5 checks |
| Rapid two-voice question extraction | PASS — 5 checks |
| Existing multipart/manual/history question UI | PASS — 7 checks |
| Streaming transcription | PASS — 6 checks |
| Capture, process isolation, source loss, 20 Start/Stop cycles | PASS — 6 checks |
| Whitespace / documentation-link checks | PASS |

The final packaged stream comparison used one repeated generated constraint recording. Faster captions passed 1/2 strict checks and Accuracy first passed 2/2. An earlier completed comparison passed 2/2 in both modes; a single streamed sample is not evidence of a general accuracy percentage. The file-corpus table above is a separate experiment.

First interim text was observed at 1.04 seconds in the faster mode and 3.85 seconds in the accuracy mode, measured from playback command time. These observations demonstrate a speed tradeoff, not p95 word-end-to-paint latency. The UI allows the user to choose before Start.

Final JSON reports under `qualification/local/` (UTC filenames):

- `fidelity-ui-2026-12-06T12-12-21-633Z.json`
- `rapid-2026-12-06T12-13-00-919Z.json`
- `questions-2026-12-06T12-17-04-773Z.json`
- `transcription-2026-12-06T12-17-37-070Z.json`
- `capture-2026-12-06T12-17-50-844Z.json`

All five final reports match these tested artifact hashes:

| Artifact | SHA-256 |
| --- | --- |
| `Contents/Info.plist` | `674abc75fc5962a504df8ecb1f3ffcf42bddcafbaa1eff9d0aee974df293451f` |
| `Contents/Resources/app.asar` | `257c29782ed638e48148d000ed44152072742aa80672e249cb8ca2c1f0cce928` |
| `Contents/Resources/InterviewAudioHelper.app/Contents/MacOS/InterviewAudioHelper` | `519bc0a49f6c9719985358ebbd383090fd2128a3715dafcd1609d385044b7d81` |

Package: `dist/v0.6.0/Interview Question Assistant-darwin-arm64/Interview Question Assistant.app`. Preview: `qualification/local/fidelity-2026-12-06T12-12-21-633Z.png`.

Development qualification failures are retained under `qualification/local/`, not counted as passing evidence. They exposed source-selection/test-browser-scope assumptions, loss of constraints from late tiny final chunks, punctuation-only false questions, and assertions that incorrectly assumed one result segment per phrase or one newly rendered card at a time. The genuine integration defects were fixed with regression tests; test assertions now use stable card IDs and assembled final wording. Previously ready-only assertions now require either ready state or an explicit uncertainty warning, because surfacing uncertainty is intentional in this release.


## Limits and next qualification

Two synthetic voices are not a diverse speaker/accent corpus. This is one comparison pass, not a significance study or a noise/overlap benchmark. Native confidence can be high for wrong words, low for correct words, or absent; warnings cannot detect every omitted negation or altered number. No contextual-vocabulary accuracy benefit is claimed for SpeechTranscriber. No second recognizer was promoted based on guessed corrections.

The annotated real-voice corpus, p95 word-end-to-paint latency, Zoom/Teams/Meet matrix, output routes, accessibility, two-hour soak, privacy inspection, clean install, Developer ID and notarization gates remain open. These are ad-hoc signed development builds. No production fidelity target is declared passed.

Primary references checked against the installed macOS 26.2 SDK and Apple's documentation:

- [fastResults: responsiveness versus accuracy](https://developer.apple.com/documentation/speech/speechtranscriber/reportingoption/fastresults)
- [Native alternatives](https://developer.apple.com/documentation/speech/speechtranscriber/reportingoption/alternativetranscriptions)
- [Native confidence attributes](https://developer.apple.com/documentation/speech/speechtranscriber/resultattributeoption/transcriptionconfidence)
- [SpeechTranscriber](https://developer.apple.com/documentation/speech/speechtranscriber)
- [Contextual strings discussion for DictationTranscriber](https://developer.apple.com/documentation/speech/analysiscontext/contextualstrings)
