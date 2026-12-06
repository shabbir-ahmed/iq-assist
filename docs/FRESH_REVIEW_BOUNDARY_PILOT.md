# Fresh human review boundary pilot

App v0.11.0 · 7 December 2026 · boundary pilot audited; eligible recovery study remains open

## What was collected

Four previously unused CORAAL interview windows form two **lexically paired boundary cases**, each repeated in Faster captions and Accuracy first. Selection, intent labels, target units, reply/completion endpoints, action times, production sources and packaged artifacts were frozen before tested ASR. No production recognition or extraction rule was changed.

These are fresh human recordings for this project's evaluation. They are **not identical-word or matched-context controls**, and do not supply the narrow, policy-eligible review study originally requested. The location prompt has a complete place-name predicate and no preceding direct anchor. The experience prompt elaborates an immediately preceding question and exceeds the short nominal review vocabulary. Both statement controls preserve genuine continuations. These limits were recorded before ASR, not inferred from whether the trials succeeded.

| Pair | Prompt | Unfinished-statement control | Matching limits |
|---|---|---|---|
| Location | DCB interview, units 3–6; location confirmation and short replies | Different DCB interview, unit 419 with completion through 423 | Shared location words; conditional control, different speaker and context |
| Experience | ROC interview, unit 272; elaboration after unit 270; substantive reply through 283 | Different ROC interview, unit 1473 with completion in 1475 | Shared experience phrase; different syntax, speaker and reply timing |

The [CORAAL publisher](https://lingtools.uoregon.edu/coraal/) provides the interview recordings and transcripts for research under **CC BY-NC-SA 4.0**. Attribution: Kendall, Tyler and Charlie Farrington. 2023. *The Corpus of Regional African American Language*, version 2023.06, ORAAL. [DOI](https://doi.org/10.7264/1ad5-6t35). Selected components: DCB v2018.10.06 and ROC v2020.05. This is local noncommercial research evaluation; source transcripts, audio and their derivatives are not MIT application fixtures and remain outside Git.

The expanded reference inventory screen examined **355 transcript files / 480,121 valid timed units** across eight CORAAL component archives and found 71 lexical candidate units. This is triage, not an exhaustive semantic or runtime-eligibility audit. The collector reproduces the four selected cases from the pinned DCB/ROC archives rather than rerunning an outcome-dependent search.

## Procedure and evidence limits

The source is the publisher's MP3 playback version, decoded with macOS `afconvert` to mono 16-bit PCM. The prepared WAV contains an exact continuous sample crop, 500 ms of leading padding and eight seconds of outer observation padding. No silence is inserted inside a conversation, no word is spliced, and natural completions remain audible. Source MP3, decoded WAV, transcript archive and prepared PCM hashes are retained.

The transcript reference comes from publisher timed utterances. Overlap brackets and nonspoken annotation markers are removed only for lexical scoring; the original transcript units remain in the ignored manifest. Tokens inherit their utterance's bounds, **not independently aligned word times**. Intent is interpreted from publisher wording and surrounding turns before ASR, rather than supplied by a separate blinded annotator. Audible boundaries, MP3 decode offset and intent agreement were not independently audited. No word-end, visibility or release-latency qualification follows.

Every case attempts to accept whichever enabled review is displayed **two seconds after the frozen reply/completion endpoint**. At least three further seconds of original source audio remain after that action. The same blind rule applies to prompts and controls. No target text or intent label enters inference. A missing hint is recorded as `no-review`; an unrelated displayed hint would be captured and scored as a different source. Scripted acceptance is not human judgment or a usability study.

Metrics distinguish strict whole-card matching, target-source inclusion, transient review opportunities, availability at the fixed action, manual target/other-source capture, automatic statement contamination and uncertain attribution. A correct larger card may contain an elaborated prompt while failing strict whole-card matching. Missing matches and errors stay in the denominators; zero hints on out-of-scope controls cannot establish precision on identical ambiguous words.

## Results

The original eight-trial report is **completed-with-errors**: seven playback trials completed, and Faster captions on the experience statement failed window-focus preflight before playback. That failure remains in its original denominator. A separate one-case retry completed successfully without changing the references, production sources or app artifact. It is supplemental operational evidence, not another independent fresh control.

| Primary-run measure | Faster captions | Accuracy first |
|---|---:|---:|
| Planned trials / playback trials completed | 4 / 3 | 4 / 4 |
| Strict standalone target-card matches | 0/2 prompts | 0/2 prompts |
| Automatic cards containing the full attributed target | 1/2 prompts | 1/2 prompts |
| Target review opportunities / manual target captures | 0 / 0 | 0 / 0 |
| Observed target-control false hints / automatic contamination | 0 / 0 | 0 / 0 |
| Controls with strong attribution / planned controls | 1/2 | 2/2 |
| Uncertain or failed controls | 1/2 | 0/2 |

Both experience prompts were included with **100% attributed token coverage** inside larger direct-question cards. Those cards failed the predeclared whole-card match against the short target alone. Thus strict matching 0/4 is **not four entirely lost prompts**: target inclusion was 2/4, and the two location trials had no target card. Raw wording was preserved, including the Accuracy first substitution of “Amy” for “maybe” in the larger experience card.

The primary run had no observed review opportunities on any target; its failed control is unmeasured, not a verified negative. The separate retry strongly attributed that control and observed no target hint, manual capture or automatic contamination. None of these results establishes review precision for identical ambiguous phrases. There were no live manual recoveries or review withdrawals to inspect, so exact-source acceptance and late-completion withdrawal remain unmeasured on this fresh set.

All **nine attempts**, including the preflight failure, reached clean stopped state and passed the one-second post-Stop freeze. Stop durations were 11.1–26.7 ms in this run. Source integrity passed for the eight completed playback trials; it remains unverified for the failed preflight attempt. The scripted actions completed 68–172 ms after their scheduled times. These are operational observations, not user reaction or latency qualification.

Typechecking, **222 JavaScript/TypeScript tests** and **eight Python audio-preparation tests** passed. Independent checks verified the full planned case/mode set, source/archive/decoded/prepared hashes, exact continuous PCM, action/tail boundaries, original-wording source slices, reproducible scores, production/artifact freezes, clean Stop and retained errors. No production/native file or the existing `src/speech-benchmark.ts` edit changed.

Local evidence:

- `qualification/local/review-recovery/coraal-screen.json`
- `qualification/local/review-recovery/fresh-boundary-prepared/manifest.json` (freeze SHA256 `c823309a3d352c9d6ca58e2cb4da4436c573b27ce927d991e2b165b8273aa306`)
- `qualification/local/review-recovery/fresh-boundary-run/report.json` (primary, eight attempts)
- `qualification/local/review-recovery/fresh-boundary-retry/report.json` (one supplemental retry)
- `qualification/local/review-recovery/fresh-boundary-audit.json`

The raw reports retain the measured tool hashes. Their inherited generic `protocol.timing` description mentions AMI forced alignment; **CORAAL uses publisher utterance bounds**, correctly recorded in `sourceMetadata.referenceTiming`. The runner's descriptive timing field was corrected afterward to use that dataset metadata for future reports. No raw report, frozen reference, score or observed timing was rewritten; the measured runner is archived locally for hash audit.

The eligible recovery study remains open. Obtain consented human recordings of the supported short slots with matched ambiguous statements, verify actual wording/context before ASR, and use the original study protocol. This boundary pilot does not justify broadening automatic intent rules or claiming human review usefulness.

## Reproduction

After building/packaging v0.11.0 on the supported macOS environment:

```sh
python3 scripts/collect-review-boundary.py \
  --out qualification/local/review-recovery/new-boundary-prepared

npm run benchmark:context -- --review-study \
  --manifest qualification/local/review-recovery/new-boundary-prepared/manifest.json \
  --prepared qualification/local/review-recovery/new-boundary-prepared/prepared.json \
  --out qualification/local/review-recovery/new-boundary-run
```

The collector pins public MP3/archive hashes, records decoder output hashes, freezes current production/artifact hashes and refuses to replace an existing preparation. Its default cache is `.cache/review-datasets/`; `--cache` can select an existing local inventory, and `--offline` rejects missing sources. The benchmark rejects source/artifact or prepared-manifest mismatches. Repeating these selected recordings after inspecting their results is regression evidence, not another fresh set.

Local artifacts for this run are `qualification/local/review-recovery/fresh-boundary-prepared/` and `fresh-boundary-run/`. A fresh clone does not contain them. The [original study protocol and recording plan](HUMAN_REVIEW_RECOVERY_STUDY.md) remain the route to policy-eligible prompt/unfinished-statement pairs and a separate human usefulness study.
