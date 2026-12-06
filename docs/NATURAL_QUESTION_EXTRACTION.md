# Natural question extraction

Version 0.9.0 · 7 December 2026

## Outcome

The two originally missed human question forms now produce source-linked cards: “I mean, do you think…” and “But selling price is, is that wholesale or retail?” Recognition settings and recognized words are unchanged.

On the original pilot's identical stored ASR chunks, matching extraction improved from **6/18 to 17/18**, with **0 false cards on 30 nonquestion trials**. These reviewed examples are historical regressions, not new held-out evidence. The remaining match failure has misrecognized design wording; a card is emitted without repairing those words.

Broader natural-question accuracy is **not qualified**. The confirmation recording of untuned cases still has **0/4 strict reference-matching question trials**, unchanged from the baseline, with **0 false cards on 8 statement trials**. Its declarative and elliptical prompts remain unsupported automatically. Manual capture is the fallback. The small samples and unaudited word times cannot pass the release gate.

## Implementation

The former classifier expected a direct request at the start of a clause. It treated “I mean…” as answer-like and did not recognize a nominal topic before an inverted question.

Classification now recognizes bounded discourse lead-ins and short nominal-topic restarts. It supports an explicit separator before the question, plus a repeated auxiliary when ASR omits that separator (“the price is is that…”). The normalized view is used only for intent, completeness and continuation checks. Cards retain the original words, lead-in, punctuation/disfluencies and source offsets.

Topical restarts become separate questions instead of merging into an unrelated preceding card merely because they start with “but.” Prefixed answers, reported questions, WH content clauses and narrative temporal/location clauses are rejected conservatively. Explicit connective requests (“And compare…”) and permission/negative constraints (“But you may not…”) stay with multipart requests. Existing one-word follow-ups such as “When?” and “Where?” remain supported.

The bounded topic scan is not arbitrary substring search, speaker identification or semantic summarization. Draft/final handling, quiet intervals, stable revisions, manual capture, memory bounds and Stop invalidation remain intact. No expected fixture words, guessed ASR corrections or paid service enter production inference.

## Regression evidence

`tests/natural-questions.test.ts` reproduces the actual finalized chunks from the two missed examples and checks source-slice reconstruction. It also covers answers, reported/embedded questions, incomplete prefixes, topical boundaries, multipart constraints, narrative clauses, tentative/manual handling, Stop, one-word follow-ups and explicit “Next question” boundaries. Typechecking and **114 unit tests** passed. Packaged regression checks are recorded below with their exact artifact scope; successful historical recordings do not qualify a later artifact automatically.

| Identical-ASR replay metric | v0.8 rules | Final v0.9 rules |
|---|---:|---:|
| Strict reference-matching questions | 6/18 | 17/18 |
| Question trials emitting a card (diagnostic) | 6/18 | 18/18 |
| False cards on nonquestion controls | 0/30 | 0/30 |

There are only three independent question excerpts in this replay; conditions and modes repeat them. The replay feeds stored finalized segments and a simulated final quiet interval. It assesses extraction/source integrity, not actual delivery timing or UI latency. Card-emission counts do not replace reference-fidelity matching.

Actual packaged playback of the original two missed questions produced 4/4 matching stable DOM cards in the earlier v0.9 review build (`final-regression-live/report.json`). After the explicit-switch restoration, the exact final artifact produced matching stable DOM cards in 3/4 trials: three completed and one failed before playback because the benchmark window was not focused (`reviewed-regression-live/report.json`). The failure stays in the denominator. Visible render-opportunity matching was 0/4 in that run; these DOM checks do not establish visible UI latency or release qualification.

The final packaged rapid-conversation check passed question/answer separation, abandoned-request rejection, multipart constraints, stable earlier cards and clean Stop. Local evidence: `qualification/local/rapid-2026-12-06T18-19-35-511Z.json`. The final packaged question check also passed multipart/follow-up boundaries, idempotent provisional manual capture, pause-setting interaction, clean Stop and explicit clear (`qualification/local/questions-2026-12-06T18-21-10-665Z.json`).

Baseline commit: `91e5e953a8eab900312f7f82bd93ea288cf32506`. Local final replay evidence: `qualification/local/natural-extraction/final-reviewed-asr-replay/report.json`.

Reproduce against an existing recording report:

```sh
npm run evaluate:extraction -- \
  --input qualification/local/real-speech-v1/full-pilot/analysis-v2/report.json \
  --baseline-ref 91e5e953a8eab900312f7f82bd93ea288cf32506 \
  --out qualification/local/natural-extraction/replay
```

This reads the baseline engine modules from that commit into an owned temporary directory, compares the same final chunks and records source/input hashes. It does not reset the checkout or change observations. A fresh clone does not include local reports; generate benchmark evidence first.

## Independent confirmation and final-source replay

`tests/fixtures/extraction-confirmation.json` contains six previously untouched ES2003a acts: two annotation-labeled questions and four statement controls. Seed 3049 excludes every act and lexical word ID from the first eight-excerpt evaluation. It uses original-speed headset audio from the same four speakers as that first evaluation; the question acts are from one speaker, so question-speaker diversity is particularly limited.

Selection uses source labels, 4–50 lexical words, 1–12 second spans, no other-speaker lexical overlap, seeded within-speaker shuffling and round-robin sampling. It does not filter through the detector. The classifier hash was frozen before that confirmation recording. A later review restored the existing explicit “Next question” boundary behavior; the shipped classifier therefore differs from that historical freeze. A final-source replay on the same recorded ASR is retained as a post-freeze regression check. Neither the rule restoration nor the reference was tuned to confirmation failures.

Both modes processed each excerpt, producing 12 live trials: four question trials and eight controls. Execution completed without capture/runner errors. Strict question matching is **0/4**, and statement false cards are **0/8**. The final-source, same-finalized-chunk comparison also gives 0/4 strict matches for both baseline and current rules. “But you think…” declarative wording and an elliptical group prompt remain misses; they are retained in the denominator.

Reproduce the clips and run a regression with the current build (use a new output directory for each recording):

```sh
npm run benchmark:prepare -- \
  --manifest tests/fixtures/extraction-confirmation.json \
  --out qualification/local/natural-extraction/confirmation-reproduction
npm run benchmark:speech -- \
  --manifest tests/fixtures/extraction-confirmation.json \
  --prepared qualification/local/natural-extraction/confirmation-reproduction/prepared.json \
  --conditions original \
  --out qualification/local/natural-extraction/confirmation-reproduction-live
```

The runner records the classifier source hash and `evaluationRole`. A changed source freeze is labeled `post-freeze-regression`; it must not be presented as a new held-out comparison. Add `--require-frozen-classifier` to fail before capture unless the source matches the manifest’s recorded freeze. Keep the original manifest and recording; do not rebind their hash after seeing results. Packaged artifact hashes are recorded separately.

Local evidence: `confirmation-final-live/report.json` and `final-reviewed-confirmation-replay/report.json` under `qualification/local/natural-extraction/`. Source audio/transcripts are CC BY 4.0; see [data sources](BENCHMARK_DATA_SOURCES.md). Reference timing remains forced alignment, not independently reviewed boundaries. No broad accent, live-client, critical-word fidelity or latency claim follows from these trials.

If these confirmation failures guide another fix, they become regressions. A further held-out comparison needs new independent examples. Context-aware handling of declarative/elliptical prompts and recognition of omitted qualifiers/named terms remain follow-up work.

## Experiment provenance

The first eight-excerpt independent set (`extraction-holdout.json`, seed 2909) tested an earlier classifier variant: 0/8 strict question matches, 0 false cards on 8 controls. Two question trials emitted cards, but ASR omitted the reference ending “as well.” Other prompts were elliptical. Those results did not establish broader improvement. The exact initial classifier and hashes are retained under `independent-live/initial-classifier/`; that manifest intentionally retains its initial source freeze and is not silently rebound to the final code.

Subsequent review-driven corrections preserved multipart connectives/permissions and restored legacy one-word WH follow-ups. A preliminary confirmation recording was retained without inspecting its scores/ASR outputs to tune the one-word restoration. The final confirmation manifest has a new ID, the prior manifest hash, the source hash used for that recording and a recording note. References are identical across those two recordings: this is a repeat recording, not six more independent utterances. Preliminary source/manifest are retained under `confirmation-preliminary/`.

The selector (`scripts/select-extraction-holdout.py`) refuses to overwrite output. Regenerating a manifest does not make reviewed cases unseen again. The source selection, exact word IDs/times, source WAV hash, classifier hashes, raw observations, misses and prior variants remain available for audit. Historical regression and exploratory recordings are separate from confirmation counts. The current source differs from the confirmation freeze only by the reviewed explicit-switch boundary restoration; its replay is diagnostic, not fresh independent evidence.
