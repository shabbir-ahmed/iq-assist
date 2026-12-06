# Contextual extraction through human speech and local ASR

Protocol v1 · 7 December 2026 · app v0.10.0

The evaluation plays continuous, public AMI headset-mix audio through an explicitly selected process and the packaged app's Apple on-device English recognizer. It preserves preceding conversation, natural gaps and overlapping voices. No reference text, intent labels or speaker identities enter production inference. The extraction policy is frozen; this task does not tune recognition or extraction from outcomes.

The fresh set uses ES2006a: four purpose-selected source question acts spanning direct, declarative and elliptical forms, plus four seeded source statement controls (two following recent source questions and two general controls). Source intent is the AMI dialogue-act label, not a claim that every utterance satisfies the app's narrow automatic policy. References, target types, expected policy behavior and context windows are frozen before recognition. Question/control windows are nonoverlapping within the fresh selection. This small purpose-selected meeting is not a representative accuracy sample.

Two previously reviewed regressions are separate: the ES2003a role prompt with its preceding exchange restored, and the ES2004a statement-contamination example. A continuous clip retains up to 20 seconds of preceding context and a following full act when it ends within six seconds, with edge padding. It does not concatenate isolated utterances or manufacture question-ending silence inside the exchange. Both recognition modes process every selected window; fresh and regression denominators stay separate.

A reference-to-ASR token alignment attributes the target within the complete exchange. Strong attribution requires at least 50% exact target-reference token matches; target-card inclusion requires coverage of at least 50% of the attributed ASR tokens. Whole-card matching additionally requires normalized WER ≤ 0.55 and the frozen terminal anchor. Scoring retains original ASR source IDs/offsets. A preceding legitimate question card is not a false card on a statement control. Target-source coverage, strict standalone-card wording, contextual-card metadata, question punctuation, uncertain attribution and statement contamination are separate measurements. Whole-exchange ASR WER is reported separately from target matching. Low-confidence alignments remain uncertain and cannot establish absence of false cards.

Every card must reconstruct exactly from its saved ASR sources/slices. Contextual cards must remain provisional with uncertainty warnings and a direct anchor card. Stop must complete cleanly and freeze cards. Reports retain raw final/interim state, DOM/render observations, all failed trials, source/tool/artifact hashes and clock samples. Reports and audio remain ignored local evidence.

Timing uses the player's rendered sample-zero anchor and calibrated native/Node/browser clocks. DOM availability and double-frame visible render opportunities are distinct; neither measures hardware paint. Word times remain corpus forced alignment, not independently audited audible boundaries. Clip/annotation consistency and edge padding are checked, but this does not qualify precise word-end latency. Percentiles include matching successes only, with misses retained in coverage. The sample is too small for release qualification.

## Reproduction

Use a supported Mac with the free Apple English speech assets installed. Node must satisfy `.nvmrc` / `engines.node`. The corpus is public CC BY 4.0 material; no credit card, API key, microphone or cloud transcription service is used.

```sh
npm run typecheck
npm test
npm run test:benchmark-audio
npm run benchmark:context:prepare -- --out qualification/local/context-asr/reproduction-prepared
npm run benchmark:context -- \
  --prepared qualification/local/context-asr/reproduction-prepared/prepared.json \
  --out qualification/local/context-asr/new-run
```

The checked-in manifest freezes the exact local development artifact and production sources used for the recorded experiment. The runner rejects any source/artifact hash mismatch before capture. A fresh clone or rebuilt artifact will have different hashes; create and review a new manifest before recording that artifact. Do not silently rebind an old manifest after viewing outcomes, or call previously inspected cases new held-out evidence. Preparing audio checks the pinned annotation and WAV hashes, every reference word/time, crop bounds and unchanged PCM. The preparation command can download the pinned source files when absent and refuses to overwrite an existing preparation.

Selection can be reproduced with the pinned sources/annotations cached:

```sh
npm run benchmark:context:select -- --out /tmp/new-context-asr-manifest.json
```

This also freezes the current packaged artifact. It refuses to overwrite output; reusing the same selection is a regression repeat, not new independent data. Source downloads total about 111 MB across the three headset channels plus annotations. Fresh windows are 17.7–34.8 seconds long. The manifest contains all context word IDs, source times, intent labels, expected source-policy disposition, participant metadata and source/artifact hashes. One initial selection draft lacking terminal-anchor metadata was archived before any ASR, then regenerated with the finalized schema; labels and selection stayed identical.

The `fresh` label identifies the original experiment’s source stratum; repeating these same windows later does not make them unseen again. Formal control counts concern selected target statements, not an exhaustive false-card rate for every utterance in their surrounding context.

Source intent and app eligibility are separate: the direct role question is predeclared automatic-direct; the three other fresh question acts are manual under the current unsupported/ambiguous-form policy. The restored ES2003a role prompt is conditional on actual ASR question punctuation and a finalized runtime direct anchor. Source metadata lists three English-native participants and one Estonian-native participant in ES2006a; the four fresh question targets come from two speakers. Regions are not verified accent categories. The two known regressions do not increase the fresh-sample count.

## Results

**Execution completed; broader contextual accuracy and visible latency remain not qualified.** The frozen full run contains all 20 planned trials: eight fresh ES2006a windows and two reviewed regression windows, each repeated in Faster captions and Accuracy first. Production extraction/recognition code was unchanged throughout.

| Full-run outcome | Faster captions | Accuracy first | Combined |
|---|---:|---:|---:|
| Fresh source-question trials with matching cards | 1/4 | 1/4 | **2/8** |
| Fresh targets using the inferred-context path | 0/4 | 0/4 | **0/8** |
| Fresh statement targets included in automatic cards | 0/4 | 0/4 | **0/8** |
| Fresh controls with uncertain attribution | 0/4 | 0/4 | **0/8** |
| Restored-context role prompt: matching provisional contextual card | 1/1 | 1/1 | **2/2** |
| Reviewed statement-contamination target included in a card | 0/1 | 0/1 | **0/2** |
| Capture/runner errors | 0/10 | 0/10 | **0/20** |
| Verified source integrity and clean/frozen Stop | 10/10 | 10/10 | **20/20** |

The fresh direct role question produced the unchanged recognized card “And what's your role within the team?” in both modes. The other six fresh question trials remained manual, consistent with their predeclared unsupported/ambiguous source forms. “You're from” retained its words but lost question punctuation. The group prompt was recognizable as “So any questions?” in the raw transcript, but its reference-to-ASR alignment was uncertain in both modes because of surrounding time values/disfluencies; those rows remain misses in the eight-trial denominator. Uncertain alignment does not by itself prove an ASR recognition failure. Aligned terminal question marks were present in 4/8 fresh question trials (the direct role and group prompts) and absent in 4/8 (the location fragment and proposal). The two group-prompt rows have uncertain lexical attribution, so punctuation counts are diagnostics rather than proof of target recognition. Manual capture was not invoked during these automatic-extraction trials; manual retrieval of a missed earlier prompt after replies arrive is not qualified by this run. No rule was tuned to these outcomes.

Restoring the earlier exchange around the reviewed ES2003a role prompt yielded “And your role is?” as a separate **provisional** contextual card, with the original ASR slices, direct anchor and intent-uncertainty warning, in both full-run modes. That demonstrates the path on one reviewed human exchange; it does not establish generalization to fresh eligible follow-ups.

The preceding runner smoke used the same reviewed role clip in Accuracy first. It recognized “your role is” without a question mark and did not create a contextual card. Across the smoke and full run, this one known prompt therefore produced a matching contextual card in **2/3 recordings** (Accuracy first 1/2, Faster captions 1/1). Audio, mode and artifact hashes are retained. Order/warm-cache conditions differ, and no cause for the punctuation variation is established. The smoke is retained separately and cannot be discarded to imply deterministic 2/2 reliability.

The formerly contaminated ES2004a statement did not enter a card in either live-ASR mode. This does not invalidate the earlier annotated-text failure: real ASR punctuation/chunking differ from dialogue-act replay. Formal contamination counts here apply to selected statement targets, not every incidental utterance in the surrounding audio.

Whole-exchange lexical WER on the fresh set was **21.6% (131/607)** for Faster captions and **22.4% (136/607)** for Accuracy first. These are repeated, selected context windows, including overlapping voices and disfluencies; they are not a broad mode comparison or a reason to change the default. Recognized words were preserved rather than repaired from references.

## Timing and visibility limits

The fresh matching-card DOM observations were **1.31 seconds** for Faster captions and **4.10 seconds** for Accuracy first, each a single observed match out of four source-question trials. The two reviewed role-card DOM observations were approximately **1.19 seconds** each. Fresh target final-text DOM matching covered 6/8 question trials; successful observations ranged from 0.36 to 11.68 seconds. Missing matches stay in coverage; these are not credible tail-latency estimates.

Only **1/8 fresh question trials** had a matching stable card observed at a fully visible, focused double-frame render opportunity. The two matching contextual regression cards were available in the DOM but had **0/2** qualifying render observations. Most trial windows became hidden/unfocused after their initial visibility preflight; the raw visibility/focus flags are retained. **DOM readiness must not be presented as user-visible latency.** A controlled foreground session and independently reviewed audible word ends remain necessary for visible-latency qualification. No visibility or word-boundary failure was replaced with a zero-delay success.

All 20 Stops were clean and their question states stayed frozen for the one-second post-Stop check. Recorded Stop durations ranged from **12.7 to 45.8 ms**. This is local experimental cleanup evidence, not a full client/device qualification.

## Evidence and checks

Typechecking, **168 JavaScript/TypeScript tests** and **five Python audio-preparation tests** passed. The evaluation tests cover complete-exchange target alignment, source offsets/punctuation, missing/uncertain targets, preceding legitimate questions, broad-card contamination, source integrity and failed-trial denominators. Preparation tests verify unchanged continuous PCM and rejection of mismatched annotations and overwritten output.

A separate post-run audit verified every planned case/mode pair, matching manifest/preparation hashes, exact recorded tool hashes, frozen production/native sources and packaged artifacts, byte-exact prepared PCM, every card/source reconstruction, and every stopped/clean/frozen outcome. The unrelated existing edit in `src/speech-benchmark.ts` was preserved byte-for-byte.

Local evidence is ignored and absent from a fresh clone:

- `qualification/local/context-asr/full-run/report.json` and `REPORT.md`
- `qualification/local/context-asr/full-run/AUDIT.json`
- `qualification/local/context-asr/runner-smoke/report.json`
- `qualification/local/context-asr/prepared/prepared.json` with source license/attribution

Full raw-report SHA256: `bda500591bcfca92b778a79188c64cbcc6dcee74f326666570837f55a3fd191b`. Frozen manifest SHA256: `2d54a96a1590f2907c1a73c7d36b588188c2d2883a32463f1e4bc3cde1890665`.

## Next priority

Define and validate punctuation-resilient handling of short human follow-ups, with matched unfinished-statement controls, before broadening automatic inference. Preserve provisional status, source wording and manual fallback. The reviewed cases above become regressions; a generalization claim needs new policy-eligible human follow-ups and independent controls. A separate foreground/boundary-reviewed run is needed to qualify visible latency.
