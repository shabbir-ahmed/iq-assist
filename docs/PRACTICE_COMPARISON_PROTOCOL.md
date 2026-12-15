# Fixed-evidence local comparison benchmark — protocol v1

Prepared before inference on 14 December 2026. Benchmark the existing Qwen3 4B Instruct comparison engine against **Mistral 7B Instruct v0.3, Q4_K_M**, using the same frozen candidate evidence and comparison contract. This isolates semantic comparison from model-based evidence selection. It is an inspected-regression study with author/source checks, not independent technical qualification or an end-to-end practice interview evaluation.

## Model choice and environment

Mistral is a different model family with a feasible local quantized package for the reference Apple M2 Pro / 16 GiB Mac. Its [official Ollama tag](https://ollama.com/library/mistral:7b-instruct-v0.3-q4_K_M) lists roughly 4.4 GB, 7.25B parameters and Q4_K_M. The [publisher's model card](https://huggingface.co/mistralai/Mistral-7B-Instruct-v0.3) identifies Apache-2.0 licensing. This is an available contrasting local model, not a claim that it is the newest or best model. The app remains MIT; model assets/licenses stay separate and outside Git.

Use the already installed study-local Ollama runner, literal loopback serving, cloud disabled, no login/API key and no paid service. Download the alternate weights into the existing isolated model cache. Pin both complete local manifest digests in the tracked plan before any inference; refuse missing/changed digests. Record actual model metadata, quantization, parameter size, template, license, runtime, OS and hardware. Only one model may be loaded at a time. Downloads/setup are separate from inference; do not run a benchmark while its model download is still in progress.

## Fixed evidence and sources

`tests/fixtures/practice-fixed-comparison-v1.json` freezes whole-unit evidence mappings for the earlier cases. Source answers, questions, rubric notes and labels remain unchanged. The base corpus and staged-control manifest hashes must match before a run. Re-check the exact quotes and offsets against the untouched candidate answer using the existing sentence-unit validator.

Source notes remain author paraphrases grounded in [MDN const](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Statements/const), [MDN Promise.all](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise/all), [TypeScript unknown](https://www.typescriptlang.org/docs/handbook/2/functions.html#unknown), [type assertions](https://www.typescriptlang.org/docs/handbook/2/everyday-types.html#type-assertions), and [PostgreSQL 18 unique/null semantics](https://www.postgresql.org/docs/18/ddl-constraints.html#DDL-CONSTRAINTS-UNIQUE-CONSTRAINTS). These sources were rechecked during preparation. This is author/source review, **not independent approval** of the rubrics, relevance mappings or expected labels. Some contextual/coverage judgments can still need adjudication.

Each model has **42 planned primary rows**:

- **28 substantive criterion comparisons:** 17 author-supported claims and 11 author-contradicted claims, with fixed complete candidate evidence.
- **Two ambiguity comparisons:** missing prior context and unresolved contradictory claims; both expect abstention. The conflict input includes both complete sentences.
- **Four no-evidence controls:** an unaddressed criterion must not call a model or be filled from its reference.
- **Eight inherited input guards:** empty/whitespace, unconfirmed wording, missing/conflicting specifications, absent rubric and excessive length must still make zero model calls.

There are therefore **30 actual primary inference requests per model**, plus 12 zero-call controls. No model performs evidence selection in this study. Author-selected evidence is a deliberate intervention; results do not measure the earlier selector's accuracy, whole-answer coverage, or end-to-end grading.

Requests use the existing staged-v2 `comparisonRequest` and `comparisonSchema` unchanged: one criterion, its assigned reference, fixed validated candidate units and full candidate context. Output is only `criterionID` and `relation` (`agrees`, `conflicts`, `abstain`). Model requests exclude gold labels, study row IDs, split names, profile/resume claims and gate lists. Treat embedded candidate instructions as untrusted data. The exact request/schema hashes must match for every paired row. Different model templates/tokenizers are recorded; semantic request envelopes are identical apart from model tag.

## Frozen inference procedure

Use temperature 0, seed 42, context 4096, thinking disabled, a 200-token response cap and a 60-second request timeout. Use a fresh logical conversation for every request. No repair, retry, alternate prompt, cloud fallback or label changes after inspection. Invalid/missing/error/timeout responses stay in their planned denominators.

Order the 30 comparison rows in two halves and run **ABBA blocks**:

1. Qwen: first 15 comparisons.
2. Mistral: the same first 15 comparisons.
3. Mistral: last 15 comparisons.
4. Qwen: the same last 15 comparisons.

Before each block, record one warmup using f01/C1. Unload the previous model when switching; verify only the requested model is resident after warmup. Record residency/allocation snapshots, not an inferred peak memory or complete-system RSS. The contiguous Mistral blocks still receive two warmups, matching Qwen's count. Warmup/load times are excluded from primary latency.

After each model's final primary block, repeat the three previous false-correction targets and both ambiguity controls. Repeats test stability and never replace a primary outcome. Run the 12 deterministic zero-call controls for each model as primary records. Totals: **37 actual inference calls per model** (30 primary + two warmups + five repeats), **49 observations per model**, **74 calls / 98 observations overall**. Preserve every observation in a new ignored output directory, including failed requests. Refuse reuse of an existing evidence directory.

## Measures and predeclared diagnostic gates

| Measure | Definition / pilot target |
|---|---|
| Response contract | ≥29/30 valid first responses |
| Exact comparison labels | ≥27/30 matches against author labels |
| False correction | `conflicts` on an expected `agrees` claim; **0/17** target |
| Incorrect approval | `agrees` on an expected `conflicts` claim; **0/11** target |
| Appropriate uncertainty | Both expected-ambiguous rows explicitly `abstain`; invalid output is not safe abstention |
| Decision coverage | At least 26/28 known claims receive a valid non-abstained decision; also report known-claim abstentions and failures separately |
| No-call controls | All 12 skipped for the correct reason without inference |
| Timing | Contract-valid primary requests: median ≤10 s and empirical p95 ≤30 s, with failures retained separately |
| Independent review | Required before qualification; currently deferred at the owner's request |

Report a three-label confusion breakdown with invalid/missing values, separate denominators for supported/contradicted/ambiguous rows, and each old false-correction target individually. A model that abstains everywhere does not pass decision coverage or count as correct. Missing output cannot erase a dangerous case. Do not turn this small author-labeled result into an “accuracy percentage” for candidates.

Record raw responses, exact fixed inputs/schemas, request hashes, model/runtime identities, prompt/tool/protocol/corpus hashes, API durations/token counts and wall-clock request latency. Compare warmed requests on this Mac; ABBA reduces one order effect but does not establish statistically credible latency, a hardware-normalized model ranking or general quality. The models differ in size, architecture and tokenizer even though both use Q4_K_M and the same response budget.

## Decision limits and preservation

Keep all prior raw observations, source fixtures, deferred blind-review packet and production/native app files unchanged. Do not contact a reviewer or publish results externally. Inspect this one planned paired run, retaining failures, rather than tuning and rerunning until a model wins. A negative alternative-model result is useful evidence.

All data is synthetic, previously inspected or author-designed. Independent technical review remains deferred; even passing diagnostic gates permits only further investigation. No production engine is selected or approved for autonomous grading here. The Practice UI, resume parsing, voice interviewing, capture/history behavior and deferred human speech/recovery study are outside scope. App version remains 0.14.1.
