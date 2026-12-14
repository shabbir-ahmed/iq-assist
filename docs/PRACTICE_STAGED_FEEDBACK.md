# Separate evidence selection and semantic comparison

Completed 14 December 2026. This is an experimental text-only feedback pipeline; app version remains **0.14.1 (build 17)**. Production capture, transcription, history and UI are unchanged.

## Outcome

Evidence selection and semantic comparison now use separate prompts and schemas. Selection cannot see reference answers. Each semantic request sees exactly one criterion and its assigned reference, with fixed validated evidence. Both stages have explicit abstention handling; abstentions leave correctness and coverage undecided and cannot count as a recovered correct judgment.

The real local-model regression run supported **two of three previously misjudged claims**, while the cancellation false correction persisted. It also failed to abstain on **both ambiguity controls**. Source provenance checks held, but semantic correctness and abstention reliability remain unqualified. No autonomous grading approval or production engine selection follows.

## Implementation

`scripts/practice-staged-feedback-core.mjs` reuses the earlier input guards and exact sentence-unit offsets without changing their source. It adds:

- **Selection:** question, full candidate answer, complete answer units and criterion descriptions only. No technical reference answers, resume facts or expected labels. A selected criterion needs one to four distinct whole units, copied exactly. Multiple units can retain qualifications and self-corrections. Empty or ambiguous relevance can be explicitly `not_addressed` or `abstain` with no evidence.
- **Per-criterion comparison:** one isolated request per selected criterion. It receives the assigned reference, validated evidence in source order and full candidate context. The current output contains only `criterionID` and `relation`: `agrees`, `conflicts` or `abstain`. It cannot rewrite/add quotations, switch criteria, generate an answer or assign an overall score.
- **Assembly:** code binds candidate evidence to exact UTF-16 source spans and reference evidence to the entire assigned source note. Selection abstention skips comparison. Comparison abstention preserves candidate evidence for review but asserts no support/contradiction. Either produces `uncertain`, `needs_verification` and `needs_review`. Correctness remains separate from coverage.
- **Failure handling:** one invalid stage, engine error, timeout or cancellation withholds the whole result. Shared case cancellation stops later comparisons, even if an earlier provider ignores abort and returns late. Input snapshots, cloned stage arguments and source hashes preserve dispatched evidence. Every actual provider call has a stage, criterion, request/schema hash, raw output and timing.

An exact quotation still cannot prove relevance, completeness, entailment or truth. All accepted feedback remains a draft requiring review. The model can still select the wrong sentence or misinterpret a correctly quoted sentence. The input confirmation/specification flags and technical rubric remain trusted caller configuration, not model-certified facts.

## Protocol, cases and retained revision

The study reused all **24 inspected cases** from the previous prototype: 16 eligible regressions and eight zero-call controls. Two author-defined controls add missing prior context and unresolved contradictory cancellation claims. There are **26 primary cases**, one development warmup and three repeats, for 30 case attempts per version. Former reserved cases are now regressions; no held-out accuracy claim is made.

The base fixture was reformatted after its original run. The new runner verified the original raw-record hash and semantic equality of all 16 inference inputs/references and eight guard decisions. Current base corpus SHA-256 is `f7b364b29279c80d79121338b09fa85ffdf24c93def23d0179873f5788527fbd`; the original byte hash was `8a97fde2a1c60387944e27f901ce86064669df53904c5ba9d8858103a5e9ca7a`. No answer, reference or expected label was changed in this task. The regression manifest SHA-256 is `910f182dc4e341e923de1738aeee9bf994e5dbdbf89e73aac27dc7fbb069b232`.

Two separately frozen runs are retained:

1. [Protocol v1](PRACTICE_STAGED_PROTOCOL.md) requested both a semantic relation and a reason. Overlapping vocabulary made the model repeatedly pair `conflicts` with a reason reserved for abstention. All 18 inference-eligible cases were withheld: five failed selection and 13 failed comparison. No draft was admitted. There were **39 actual model calls** including warmup/repeats. Its exact source files and protocol are archived beside its unchanged observations.
2. [Contract revision 2](PRACTICE_STAGED_PROTOCOL_V2.md) removed the redundant model-generated reason and kept a single relation decision. Selection rules/prompts, quotations, cases, labels and model settings were unchanged. A separate new directory retained **52 actual model calls**, including **42 primary calls**: 18 selections and 24 comparisons. No old output was repaired, reinterpreted or overwritten. The comparison prompt/schema change prevents inconsistent reason pairs mechanically; it does not establish semantic truth.

The reference setup was the same local Qwen3 4B Instruct Q4_K_M digest used previously, through Ollama 0.40.22, on the M2 Pro / 16 GiB macOS 26.3 Mac with Node 22.15.1. Literal loopback, cloud disabled, seed 42, temperature 0, context 4096 and thinking disabled were retained. Selection had a 900-token cap and comparison a 200-token cap, with a shared 60-second case deadline. No paid service, fallback, new model download or external reviewer was used.

## Revision-2 results

| Measure | Observed result |
|---|---:|
| Planned primary cases observed | 26/26 |
| Original precondition controls, correct reason and zero calls | **8/8** |
| Eligible regression evidence/response contract | **11/16** |
| Whole-answer verdict matches, author labels | 9/16 |
| Coverage matches, author labels | 10/16 |
| All criterion labels match | **8/16** |
| Recorded false-correction targets now supported | **2/3** |
| Recorded targets still falsely contradicted | **1/3** |
| Targets abstained / unaddressed / invalid | 0 / 0 / 0 |
| Ambiguity controls with appropriate abstention | **0/2** |
| Exact candidate evidence spans / reference assignments admitted | 25/25 / 24/24 |
| Canonically identical repeated stage outputs | 3/3 |
| Independent technical qualification | **Pending, owner-deferred** |

The five withheld regressions had invalid selections: evidence attached to an unaddressed state, a partial sentence unit, or an empty/nonmatching quotation. None reached comparison. Valid quotation instances are counted per finding, so repeated use of the same sentence can appear more than once in the provenance totals. Exact provenance is not a semantic success metric.

All primary cases remain in the denominators. Revision 2 had no engine error, refusal or timeout. The two ambiguous controls produced contract-valid but inappropriate incorrect verdicts. These are semantic failures, not valid abstentions. Deterministic tests exercise both abstention paths; the real model did not choose either on these controls.

| Previously misjudged claim | New target comparison | Important context |
|---|---|---|
| f08 / C2: no automatic cancellation | **Still falsely contradicted** | C1 was also wrongly supported. The overall `mixed` verdict happened to match despite both criterion labels being reversed. |
| f12 / C1: narrowing before type-specific use | Supported | The incorrect assertion claim remained contradicted. This inspected regression now has the expected criterion labels. |
| f13 / C1: default multiple-null behavior | Supported | Both criteria now match the author's expected labels. |

Other failures remain: f11 misclassified a correct incomplete answer and credited its narrowing sentence to an unaddressed assertion criterion. f16 falsely contradicted valid alternative null wording. The missing-context and conflicting-answer controls were confidently judged rather than deferred. Source matching prevented invented wording, but did not detect these semantic mistakes.

Author audits cover all primary case outcomes in both runs; they are not independent technical review. The original blind review packet and prior raw evidence remain unchanged. No external reviewer was contacted, and no observed-case tuning result is treated as fresh qualification.

## Timing

Revision-2 total case wall time across 18 called primary cases was median **2.54 s**, empirical p95 **3.00 s**. Across 13 contract-valid cases, including the two semantically failed controls, it was **2.66 / 3.00 s**. Selection-call median/p95 was **1.70 / 2.09 s** (n=18); comparison was **0.43 / 0.53 s** (n=24). Zero-call controls are excluded.

These are small request/harness timings, not cold-start, spoken-turn, visible-paint or statistically credible tail-latency measurements. Changed prompts, tasks and token budgets prevent a controlled speed comparison with the earlier single-call prototype. Stable repeated mistakes do not establish reliability.

## Reproduce and inspect

Use the existing local-runner setup in the [feasibility guide](LOCAL_MODEL_FEASIBILITY.md#reproduction-and-retained-evidence). Start the verified model explicitly with cloud disabled on literal loopback; this command does not download a model or start the server:

```sh
nvm use
npm run typecheck
npm test
npm run practice:staged -- --out qualification/local/practice-staged/qwen-new
```

On the maintainer's machine, compare original input provenance as well:

```sh
npm run practice:staged -- --out qualification/local/practice-staged/qwen-new-with-baseline --baseline qualification/local/practice-feedback/qwen-primary-v1
```

The optional baseline must have the manifest's exact raw-record hash. A fresh clone does not contain these local observations or model assets. Every run needs a new directory; reuse is rejected. Only the pinned model digest on a literal loopback origin is accepted. Stop the serving terminal with Control-C afterward.

Ignored evidence is under `qualification/local/practice-staged/qwen-primary-v1/` and `qwen-primary-v2/`: freeze/configuration hashes, every stage request/schema, raw records, report and author audit. The first directory also contains its original `source-snapshot/`. The parent `verification-summary.json` verifies both histories, source spans, stage isolation, abstention routing, call counts and preserved files. The temporary server was stopped after the runs.

Verification passed **typechecking and 311 JavaScript/TypeScript tests**, including 20 staged-feedback tests. Coverage includes reference-blind selection, single-criterion comparison, fabricated/partial/source-laundered quotes, Unicode/duplicate offsets, multi-unit context, explicit abstention at each stage, missing-part coverage, invalid stages, all zero-call guards, cancellation before dispatch and during comparison, ignored late output, provider/caller mutation and the three recorded target routes. Mocked target tests prove routing only; the real study above reports model judgments separately. App packaging/audio qualification was not rerun because production files were unchanged.

## Remaining work

Keep autonomous grading unqualified. The next comparison experiment should distinguish semantic interpretation errors from selection relevance errors, and assess whether another local comparison model or a reviewer-controlled approach is needed. These cases are now regressions. Independent technical review and fresh frozen cases are required before a post-tuning quality claim or production engine choice. The owner-deferred speech/recovery study remains deferred.
