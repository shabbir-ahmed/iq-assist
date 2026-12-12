# Human review-recovery evaluation

App v0.11.0 · 7 December 2026 · **policy-eligible study awaiting suitable recordings; supplemental boundary pilot recorded**

## Current result

**Deferred by the owner on 12 December 2026.** Recording and eligible recovery validation remain pending while development continues. No new human study was run, and prior evidence and limitations are unchanged. Resume when recordings are available or the owner requests this evaluation again.

A valid fresh policy-eligible, matched-context recovery evaluation has not run. Reference screening found no new clause-form candidates for the current narrow review vocabulary in the inventories checked. This is a data-coverage gap, **not a measured 0% recovery rate**, and not proof that eligible speech does not exist elsewhere or across different transcript boundaries. Production extraction and recognition remain unchanged.

| Inventory screened | Scope examined | Lexical mentions | Fresh reference-form candidates |
|---|---:|---:|---:|
| AMI manual annotations 1.6.2 | 117,915 single-span acts; 139 meetings / 556 actor files | 12 unused act candidates | **0** |
| Santa Barbara transcript ZIP | 70,083 parsed timed units | 3 units | **0** |
| DailyTalk train-frame inventory | 22,562 utterances | 11 utterances | **0** |
| DailyTalk validation-frame inventory | 1,197 utterances | 0 utterances | **0** |

AMI meetings ES2002a, ES2003a, ES2004a and ES2006a were excluded from the fresh pool because earlier work used them. The screen finds the two already-reviewed forms in that excluded pool as positive controls. It distinguishes a lexical mention inside a longer utterance from a bounded clause such as “Your role is”. Source labels, formatting and unit boundaries are not ASR predictions. Reference-form matching does not establish an eligible runtime anchor, intent, timing quality or human usefulness; each selected exchange still needs manual context review before ASR.

The near-matches are mostly full assertions, longer questions, quoted language or embedded noun phrases. They do not supply the requested fresh prompt/unfinished-statement pairs. No near-match was relabeled as an eligible prompt, no old case was called unseen, and no audio was synthesized or spliced to create a positive.

The [UCSB publisher](https://linguistics.ucsb.edu/research/santa-barbara-corpus-spoken-american-english) describes the Santa Barbara corpus as naturally occurring interaction and lists CC BY-ND 3.0 US terms. The [DailyTalk authors](https://github.com/keonlee9420/DailyTalk) describe recorded, modified dialogues with CC BY-SA 4.0 terms. Only aggregate screening metadata is redistributed here for those sources; their transcripts/audio are not copied into application fixtures. This screen downloaded small transcript inventories, not their audio. AMI retains its separate [source terms and attribution](BENCHMARK_DATA_SOURCES.md).

## Supplemental fresh boundary pilot

The later [CORAAL boundary pilot](FRESH_REVIEW_BOUNDARY_PILOT.md) collected four fresh human windows and attempted both local modes. Seven of eight primary playbacks completed; a preflight failure remains in that denominator, with a separate successful retry. Both experience prompts were included inside larger automatic cards; neither location prompt produced a target card. No target review hint or manual recovery appeared, and the strongly attributed statement controls had no observed target contamination.

These lexical pairs differ in syntax, speaker and context. They do **not** replace the supported short-slot/identical-word study described here, and the failed primary control is not a verified negative. See the pilot for counts, independent source audit, separate retry and timing/selection limits. The original recording kit remains required for eligible review and withdrawal coverage.

## Prepared measurement protocol

The review-aware runner is enabled with `benchmark:context -- --review-study` and a fully frozen, prepared manifest. It observes real published review-state transitions, including hints that disappear before the action, without injecting references or intent labels into inference.

Each case must declare a target, reply/completion boundary, and `interactionSourceMs` inside the original continuous recording after that boundary. The planned action is **two seconds after the reply or statement completion**. Both modes use the same fixed timing. The script accepts whichever enabled review is actually displayed at that time, on prompts and controls alike. It does not search for the expected words, retry until a target appears, or condition acceptance on the source intent label. Missing/stale DOM reviews count as unavailable. A late hint can still count as an opportunity while failing availability at the fixed action point.

This is **scripted mechanical source-binding evaluation**, not a study of human judgment, reaction time, willingness to accept a hint, or comprehension. Real user usefulness requires a separate participant study.

Separate metrics are retained for:

- A target review appearing at any time, versus still being available at the planned action.
- Matching automatic cards, explicit source-bound target capture, and capture of a different displayed source.
- Transient false review hints on statement controls, false hints still available at the action, and manual control acceptance under the deliberately blind test action.
- Automatic statement contamination, which must not be conflated with uncertain review hints or explicit manual acceptance.
- Uncertain target attribution, missing observations and trial errors, retained in their denominators.

Attribution uses the existing complete-exchange lexical alignment: at least 50% exact target-reference token coverage for strong attribution, and at least 50% coverage of attributed ASR tokens for target inclusion. Low-quality alignment cannot establish absence of false hints. Every saved review and captured card must reconstruct from unchanged finalized ASR sources/slices. Accepted cards must preserve the displayed source exactly and remain manual/provisional. Planned-trial completeness, clean stopped state, forced-stop/cleanup/duration limits and one-second post-Stop freezes gate execution success.

The protocol freezes production and packaged-artifact hashes before recording, preserves continuous source audio and its natural completions, and keeps prompts/controls separate. A completion must remain inside the source crop: ending a control clip on its ambiguous prefix would manufacture an apparent prompt. Use the original recording through at least three seconds after the planned action. Source word-end latency remains unqualified without independent audible-boundary review. State opportunities, DOM availability and physical visibility are separate.

## Instrumentation and regression checks

The measurement unit checks cover exact displayed-source acceptance, transient control hints that are withdrawn before action, incidental non-target hints, wrong-source transaction rejection and failed-control denominators. The app’s prior tests remain in the suite. A single already-reviewed ES2003a exchange is used only for instrument smoke; it cannot supply fresh evidence. Its reference and frozen v0.11 artifact are saved separately under `qualification/local/review-recovery/`.

Typechecking and **221 JavaScript/TypeScript tests** passed, including seven evaluation-tool checks. The review scorer also distinguishes a retained hint from an enabled, current DOM action.

The single already-reviewed ES2003a Accuracy first smoke completed with an automatic matching role card **1/1**, no review opportunity and no manual capture. ASR supplied question punctuation on this recording. Thus the run exercised the observer and scheduled no-review action, **not live manual recovery or false-hint behavior**. Source integrity passed; clean Stop took 16.6 ms and the one-second post-Stop freeze passed. Render-opportunity matching was unavailable, so there is no visibility or latency qualification. The original regression crop ended 230 ms after the planned action; this instrument check does not satisfy the fresh-study three-second tail requirement.

Local report: `qualification/local/review-recovery/instrumentation-smoke/report.json`. Reference/source and artifact hashes were frozen before playback. It contains zero fresh trials and zero controls. Fresh-study metrics remain unavailable until suitable recordings and pre-ASR labels exist.

## Recording kit and required input

A public or consented human recording URL with matching references can unblock the evaluation. Alternatively, the [controlled recording plan](templates/human-review-recording-plan.json) provides six matched scenario pairs. It is an original script/collection plan, **not recorded data or an executable benchmark manifest**. Two consenting adults can record the scenarios as a continuous conversation using fictional project details. Each pair starts with a direct question and an answer, followed by the same short phrase used once as a prompt and once as an unfinished statement with a genuine completion.

Record naturally; do not use TTS, stitch isolated words together, or manufacture silence afterward. Include ordinary short pauses and a few naturally longer hesitations. Preserve the completion and the reply. Retain the actual spoken words, including disfluencies. Before any tested ASR run, verify the transcript and target/reply/completion timestamps against the recording and freeze the intent labels. Do not use the tested recognizer to create or correct its own reference.

Keep consent and permitted evaluation use explicit. The recording need not be published or licensed as application code. Private evaluation-only material stays local and ignored; do not place recordings, identities or private transcripts in a public issue or commit. Pseudonymous speaker IDs are sufficient. The minimum intake is: audio access, permission to evaluate, actual transcript, target labels, paired-control IDs and approximate scene boundaries. Precise word-end timing is optional for recovery checks and required separately for latency claims.

## Reproduction

With the pinned AMI annotation archive cached, and optional additional transcript inventories in `.cache/review-datasets/`:

```sh
python3 scripts/audit-review-data.py --out qualification/local/review-recovery/new-screen.json
npm run typecheck
npm test
```

The audit refuses to overwrite previous results. It records corpus hashes and scope; missing optional inventories are not treated as screened. The source endpoints for the additional metadata were the publisher-linked `SBCorpus.zip` and the DailyTalk repository’s `train_frame.txt` / `val_frame.txt`. Their local SHA256 pins are recorded in the audit. No application behavior or source vocabulary was broadened after inspecting this screen.

Once suitable references are collected and converted to the continuous-exchange manifest/preparation format, an eligible study runs as:

```sh
npm run benchmark:context -- \
  --review-study \
  --manifest /path/to/frozen-study.json \
  --prepared /path/to/prepared/prepared.json \
  --out qualification/local/review-recovery/new-run
```

The runner rejects missing/out-of-window interaction times and source/artifact mismatches before capture. Intake review must additionally verify the reply/completion boundary, the two-second action offset, complete matched pairs and the three-second source tail; these semantic collection requirements are not inferred by the runner. Local corpus scans, audio, manifests for private recordings and raw reports remain ignored. A new generalization claim requires actual fresh eligible matched exchanges; the screening result and instrumentation smoke do not satisfy that gate.
