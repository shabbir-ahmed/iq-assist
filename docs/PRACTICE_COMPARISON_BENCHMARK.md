# Alternative local comparison model: fixed-evidence benchmark

Completed **15 December 2026**, following preparation/download on 14 December. App remains **0.14.1 (build 17)**. This is experimental evaluation tooling, not a production Practice mode or an engine selection.

## Decision

**Mistral 7B Instruct v0.3 did not resolve the measured reliability problems. Neither tested configuration is approved for autonomous grading.** On identical fixed-evidence inputs, Mistral matched 21/30 author labels versus Qwen's 22/30. Both approved one incorrect claim. Mistral appropriately abstained on one ambiguous case, but made more false corrections against the author labels and abstained on one known supported claim.

This does not establish a general ranking of model families or rule out other local models. The cases are inspected regressions, the evidence mappings/labels are author/source-checked, and independent technical review remains owner-deferred. No paid API, cloud inference or external AI judge was used.

## What was held fixed

The [protocol](PRACTICE_COMPARISON_PROTOCOL.md) froze the plan before inference. Both engines received the existing staged-v2 comparison prompt/schema unchanged: one criterion, its assigned technical reference, exact candidate evidence and full candidate context. The only chat-envelope difference was the model tag. Every paired request/schema hash matched (**30/30**).

Evidence selection was deliberately removed as an inference task. The author fixed complete sentence units for 28 substantive claim comparisons and two ambiguity controls. All **31 quoted-unit instances** validated against the untouched answers and original UTF-16 offsets. Whole units were retained even when the sentence segmenter grouped two clauses; no quote repair, case normalization or fragment substitution was permitted. Full context and both conflicting sentences were supplied for the conflict control.

There were **42 primary rows per model**: 30 actual comparisons, four no-evidence controls and eight inherited input guards. The 28 substantive comparisons comprise 17 author-supported and 11 author-contradicted claims. The two designed ambiguity controls expect abstention. No-evidence controls and guards must make zero calls. Expected labels, row IDs, profile facts and gate lists were excluded from model requests.

Source notes and expected labels were reused unchanged from the earlier cases, with the technical references rechecked during preparation. They cover const/object mutation, Promise.all ordering/cancellation, unknown/type assertions and PostgreSQL 18 unique/null semantics. These are author paraphrases and interpretations, not independently approved rubrics. Some wording, including f11's description of `any` and checks, still warrants independent adjudication. No label was changed after outputs were inspected.

This isolates semantic comparison under author-selected evidence. It does **not** measure selector accuracy, missing-part detection, whole-answer grades, live speech, resume parsing or interview usefulness. The earlier blind-review packet and raw observations remain unchanged.

## Models and execution

| Configuration | Qwen baseline | Alternative |
|---|---|---|
| Model tag | `qwen3:4b-instruct` | `mistral:7b-instruct-v0.3-q4_K_M` |
| Parameter label, local metadata | 4.0B | 7.2B |
| Format / quantization | GGUF / Q4_K_M | GGUF / Q4_K_M |
| Cached model bytes, reported by Ollama | 2,497,293,803 | 4,372,824,384 |
| Post-warmup reported allocation | 3,180,247,121 bytes | 4,959,271,648 bytes |

Mistral's [official catalog tag](https://ollama.com/library/mistral:7b-instruct-v0.3-q4_K_M) and [publisher model card](https://huggingface.co/mistralai/Mistral-7B-Instruct-v0.3) identify the model and Apache-2.0 license. It was chosen as a feasible contrasting family, not as the newest or best model. The app's MIT license is separate; downloaded model assets are not committed or bundled into the app by this task.

Full pinned manifest digests:

- Qwen: `0edcdef34593eac1aa2be9c7d06c432dcf81945adca5eca2f27662c18f168ba0`.
- Mistral: `6577803aa9a036369e481d648a2baebb381ebc6e897f2bb9a766a2aa7bfbc1cf`.

The host was Apple M2 Pro / 16 GiB RAM, macOS 26.3 (25D125), Node 22.15.1 and Ollama 0.40.22. Both models used temperature 0, seed 42, context 4096, a 200-token response cap, thinking disabled and a 60-second timeout. Model templates/tokenizers differ and are recorded. Inference used a dedicated literal-loopback service with cloud features disabled. Download/setup used the network beforehand; benchmark inference began after download verification completed.

ABBA ordering ran Qwen first-half, Mistral first-half, Mistral second-half, Qwen second-half. Each block had a separate recorded warmup. Only the requested model was resident after warmup; switches explicitly unloaded the previous model. The residency sizes above are reported model allocation, **not full-system RSS, peak memory or an equivalent measurement of all app/process memory**.

Each model made **37 actual calls**: 30 primary, two warmups and five repeats. Each also had 12 primary zero-call controls, giving **49 observations per model / 98 total**, with **74 actual model calls**. Warmups/repeats never replaced primary failures. All planned rows completed, with no refusal, timeout, invalid JSON/schema response or inference error. No prompt tuning, model fallback, repair or inference retry was used.

Initial setup stopped before inference when metadata access lacked sandbox network permission and approval review later hit a usage limit. The owner resumed work on 15 December; metadata pinning then succeeded. Those setup failures made zero inference calls and are recorded separately from benchmark observations.

## Results against the frozen author labels

| Measure | Qwen 4B | Mistral 7B |
|---|---:|---:|
| First-response comparison contract | 30/30 | 30/30 |
| Exact comparison-label matches | **22/30** | **21/30** |
| Supported claims correctly agreed with | 12/17 | 10/17 |
| Supported claims falsely contradicted | **5/17** | **6/17** |
| Supported claims abstained on | 0/17 | 1/17 |
| Incorrect claims correctly rejected | 10/11 | 10/11 |
| Incorrect claims approved | **1/11** | **1/11** |
| Ambiguity controls appropriately abstained on | **0/2** | **1/2** |
| Known claims given a non-abstained decision | 28/28 | 27/28 |
| No-evidence/input controls skipped correctly | 12/12 | 12/12 |
| Canonically identical repeated outputs | 5/5 | 5/5 |
| Production grading qualification | **Not qualified** | **Not qualified** |

Both failed the predeclared exact-match, false-correction, incorrect-approval and ambiguity targets. Both passed the mechanical contract, control, decision-coverage and timing targets. Independent review remains pending. Passing a schema or quoting a source does not establish semantic correctness; stable mistakes are still mistakes.

The three earlier false-correction targets had the same outcomes in both models:

| Target | Qwen | Mistral |
|---|---|---|
| f08/C2: no automatic cancellation | Still falsely contradicted | Still falsely contradicted |
| f12/C1: narrowing before type-specific use | Agrees | Agrees |
| f13/C1: default multiple-null behavior | Agrees | Agrees |

Mistral handled the missing-context control a01 with abstention, while Qwen called it conflicting. Both confidently judged the unresolved two-sentence contradiction a02 instead of abstaining. Mistral also abstained on the valid f05/C2 no-cancellation explanation; that is lost decision coverage, not a correct assessment.

The incorrect approvals involved different claims: Qwen approved the wrong completion-order explanation in f08/C1; Mistral approved the false unlimited-null claim for NULLS NOT DISTINCT in f14/C2. Mistral falsely contradicted explicit cannot-reassign/forbidden-reassignment wording. Both retained errors on some equivalent negative formulations and the author-supported f11/f16 alternatives. The per-row author audit preserves exact candidate/reference context and marks label limitations; it is not independent expert review.

## Timing and interpretation

All 30 primary responses per model were contract-valid, so all-attempt and contract-valid timing denominators coincide:

| Warmed wall-clock request time | Qwen | Mistral |
|---|---:|---:|
| Median | 0.44 s | 0.90 s |
| Empirical p95 | 0.54 s | 1.01 s |

These timings include request/harness overhead and full response generation. Warmup, model loading, zero-call controls and repeats are excluded. They do not measure cold boot, speech-turn latency or visible UI rendering. The sample is small, on one Mac, with different parameter counts/templates/tokenizers. ABBA reduces one order effect but does not establish statistically credible tail latency or a hardware-normalized ranking.

Do not convert the exact-match counts into a candidate-facing accuracy percentage. All cases were previously inspected or designed, and fixed relevant evidence makes this easier than a complete interview pipeline. A model that abstains on a known claim is counted separately, and a model that decides an ambiguous claim does not earn credit merely because its response is valid JSON.

## Reproduction and retained evidence

Use the existing [local-runner setup](LOCAL_MODEL_FEASIBILITY.md#reproduction-and-retained-evidence). Run only the verified model tags on the dedicated loopback service, with cloud features disabled and one loaded model at a time. The benchmark does not download models or start the server:

```sh
nvm use
env OLLAMA_HOST=127.0.0.1:11439 ollama pull qwen3:4b-instruct
env OLLAMA_HOST=127.0.0.1:11439 ollama pull mistral:7b-instruct-v0.3-q4_K_M
npm run typecheck
npm test
npm run practice:compare -- --out qualification/local/practice-comparison/paired-new
```

Verify full digests against the tracked plan after downloading; tags can change. The runner refuses mismatched digests, changed source corpus/manifest, non-loopback origins and existing evidence directories. It uses the unchanged staged-v2 prompt/schema. A fresh clone contains the plan/tooling/report, not model assets or the maintainer's local observations. Stop the serving terminal with Control-C afterward.

The fixed plan hash is `f522dfeb7abfb9dc60db98d7f552b1f064474cd8bf2c8d5e282d667cda223894`; protocol hash is `9145c06bfc0d0d4637ec82a0b8484e72a2d39f8481ea304aad67e160642f970a`. Raw evidence is intentionally ignored under `qualification/local/practice-comparison/paired-v1/`: `freeze.json`, `fixed-inputs.json`, `records.jsonl`, `report.json` and `author-audit.json`. Parent `verification-summary.json` checks frozen sources, all paired hashes, exact spans, ABBA order, sole model residency, scorer replay, retained failures and preserved app files.

Typechecking and **323 JavaScript/TypeScript tests** passed, including 12 fixed-comparison tests covering source isolation, exact-unit validation, controls, paired block coverage, false-correction/approval denominators, abstention coverage, missing/duplicate/malformed results and primary-versus-repeat accounting. Production/native files and the preexisting `src/speech-benchmark.ts` edit were preserved. No app package or audio qualification was rerun for this study-only change. The temporary server was stopped; downloaded weights remain available locally.

## Next decision

Keep autonomous correctness grading unqualified. A review-controlled, source-guided practice flow can be specified without presenting either model's verdicts as verified accuracy. If another comparison model is investigated, retain this contract and the failures, and require fresh frozen independently reviewed cases before a production-engine or post-tuning quality claim. Independent technical review and the separate human speech/recovery study remain owner-deferred.
