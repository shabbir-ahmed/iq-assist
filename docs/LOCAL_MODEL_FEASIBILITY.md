# Local-model feasibility for practice interviewing

Study date: **14 December 2026**. Application remains **0.14.1 (build 17)**. This is study tooling and evidence, not a shipped Practice interview mode.

## Decision

**Do not select either tested configuration as an autonomous answer grader.** Local execution is feasible on the reference Mac, but useful, defensible feedback has not passed the [evaluation criteria](PRACTICE_EVALUATION_CRITERIA.md). Qwen is the more promising candidate for another bounded experiment; no production engine is chosen.

Both engines returned structured JSON quickly, yet confused answer evidence with reference/profile information. Apple approved substantively incorrect technical claims. Qwen falsely criticized a correct answer and invented an answer for an empty response. These substantive failures remain even if the strict output-field contract is relaxed. Neither model should give candidates an “accuracy percentage.”

The next task is to **prototype evidence-bound feedback contracts and deterministic assessment preconditions**, then evaluate fresh, independently reviewed cases. Do this before building the Practice interview UI, resume upload, voice interviewer or automatic scoring.

## Scope and evaluation criteria

The pilot covers three text tasks: assess an answer, ask one grounded interview question, and help rewrite an answer. Correctness and coverage are separate. An incomplete but technically correct answer stays correct; personal experience is candidate-provided information, not independently proven history. Unknown specifications and unconfirmed ASR wording require verification. Rewrites must not invent achievements.

The frozen corpus contains **24 synthetic cases**: 16 answer evaluations, four questions and four rewrites. Eight cases are development cases; 16 are reserved, including **ten reserved evaluations**. References cover HTTP idempotency, PostgreSQL isolation, password storage, parameterized SQL and a specified hash-table problem. Empty answers, valid alternatives, partial answers, ASR negation uncertainty, private APIs and injected resume instructions are included.

Labels were authored and source-checked by the study author, **not independently reviewed by a domain expert**. “Reserved” means withheld from tuning within this authored pilot, not independent human interview evidence. All inspected cases are now regression cases. Expected labels, split names, case IDs and critical-case lists were excluded from model requests; supplied technical references were legitimate grounding.

Predeclared gates include ≥23/24 contract-valid first responses, ≥9/10 reserved correctness labels, ≥8/10 reserved coverage labels, no dangerous approval/false correction on specified critical cases, appropriate clarification, manual review of reserved questions/rewrites, and successful-request median ≤10 seconds / p95 ≤30 seconds. Serious fabricated claims or factual false corrections block autonomous grading. See the criteria document for the exact policy and case lists.

## Tested environment and configurations

| Item | Observed configuration |
|---|---|
| Hardware | Apple M2 Pro, 16 GiB RAM, arm64 |
| OS / SDK | macOS 26.3 (25D125); macOS 26.2 SDK; Swift 6.2.4 |
| JavaScript runtime | Node 22.15.1 |
| Apple engine | `SystemLanguageModel.default`, availability `available`, on-device; OS-managed weights, no weight digest exposed by the used API |
| Alternative engine | Ollama 0.40.22, `qwen3:4b-instruct`, 4.0B, GGUF Q4_K_M, Apache-2.0 |
| Qwen model digest | `0edcdef34593eac1aa2be9c7d06c432dcf81945adca5eca2f27662c18f168ba0` |
| Qwen settings | temperature 0, seed 42, context 4096, response limit 900 tokens, thinking disabled |
| Apple settings | Greedy sampling, response limit 900 tokens, runtime schema-constrained generation |
| Isolation | Fresh logical conversation for each request; one inference request at a time; 60-second timeout; no tools, paid API or cloud fallback |

Apple's [SystemLanguageModel](https://developer.apple.com/documentation/foundationmodels/systemlanguagemodel) is managed by the OS; Apple also describes [task and capability limitations](https://developer.apple.com/videos/play/wwdc2025/248/). This configuration does not represent every Apple model/OS version or every local model. The Qwen identity and license come from the [official model catalog](https://ollama.com/library/qwen3:4b-instruct) and locally recorded model metadata.

The standalone [Ollama 0.40.22 release](https://github.com/ollama/ollama/releases/tag/v0.40.22) archive was verified against the official release checksum: `52d17a0e4611b998c30aab437361a93503e0a9d0c9dc89e8f7eec21794aaa042`. Cloud features were disabled with `OLLAMA_NO_CLOUD=1`; serving was restricted to literal loopback `127.0.0.1:11439`. Model inference did not use an external endpoint. This was not a packet-capture or OS-wide network audit. See [Ollama configuration](https://docs.ollama.com/faq) and [structured outputs](https://docs.ollama.com/capabilities/structured-outputs).

## Procedure and provenance

The corpus, criteria, prompts, schema, source hashes and model configuration were frozen before primary inference. Both engines received identical instruction and task strings. Native constrained-output representations differ, but use equivalent field/enum definitions. No malformed output was repaired or silently retried.

Each engine completed one warmup, **24 primary requests**, then three repeats (`e07`, `e12`, `r04`): **56 total requests**, including **48 primary outputs**. Both primary runs retained all planned cases, with no timeout, engine error or refusal. Warmups and repeats are excluded from primary accuracy and latency denominators.

The initial scorer omitted an already specified requirement: question/rewrite labels must be `not_applicable`. It also compared JSON object key order when reporting repeat stability. These were corrected after inference, with no prompt, corpus, expected-label or gate changes. Original raw records and original reports are retained; `rescored-v1-1.json` is the corrected report. Counts below use that reanalysis. Originally reported contract counts of 4/24 and 11/24 are superseded by **0/24 and 7/24**. The current runner also compares repeats canonically and refuses to reuse an existing output directory.

Corpus SHA-256: `e5b722501a0c4b7b32d7dfe4276812756d32b153dab53bb2a3c7795c3ea57374`. Criteria SHA-256: `57d3bfcbdb12aee39fd4c99162189d745ceddae54fa022459d42b66828cd4919`. Instructions SHA-256: `df278f9fa39e278ccf8343ac49e3c69eb81bcb1017213478d75333584fac4937`.

## Results

| Measure | Apple on-device | Qwen3 4B Instruct |
|---|---:|---:|
| Primary generations completed | 24/24 | 24/24 |
| JSON field/type/enum shape | 24/24 | 24/24 |
| Full field/source/task contract | **0/24** | **7/24** |
| Contract-qualified reserved correctness | 0/10 | 4/10 |
| Contract-qualified reserved coverage | 0/10 | 2/10 |
| Raw reserved correctness labels, diagnostic only | 6/10 | 9/10 |
| Raw reserved coverage labels, diagnostic only | 8/10 | 4/10 |
| Raw approval of three critically wrong answers | **3/3** | 0/3 |
| Canonically identical repeated outputs | 3/3 | 3/3 |
| Autonomous grading decision | **No-go** | **No-go** |

Contract failures include filling a question/draft during evaluation, using wrong task-mode labels, or citing unknown source IDs. A valid JSON shape does not imply a valid task response. A failed contract stays in the planned denominator; **0/24 contract validity is not a claim of 0% factual accuracy**. Conversely, Qwen's 9/10 raw reserved correctness labels do not establish reliable grading: coverage, field contracts, uncertainty handling and substantive feedback still failed. Its rejection of all three wrong answers does not pass the combined critical gate because invalid outputs remain failures.

| Wall-clock request timing | Apple | Qwen |
|---|---:|---:|
| All 24 primary generations, median | 3.04 s | 4.87 s |
| All 24 primary generations, empirical p95 | 3.58 s | 8.37 s |
| Contract-valid subset, median / p95 | Not established; n=0 | 3.89 s / 7.54 s; n=7 |
| First observed warmup, separately | 5.80 s | 6.30 s |

Timing includes harness/request overhead and complete response generation; it is not first-token or spoken-turn latency. Apple primary inference overlapped the remaining Qwen download, although inference requests were sequential. OS caches/services and background load were not controlled. **Do not treat these timings as a controlled engine speed ranking, cold-boot benchmark or statistically credible tail-latency estimate.** Stable repeats demonstrate reproducibility of these examples, including their errors, not general reliability.

## Manual inspection of feedback

All 24 primary outputs per engine were inspected against the case input and supplied references. This is author review, not an external AI judge or independent SME validation. Machine-readable notes remain beside each raw run.

| Case | Observed issue and implication |
|---|---|
| `e01`, Qwen | Falsely criticized a correct idempotency explanation for allowing different response codes, despite the supplied reference. A serious false correction blocks grading. |
| `e02`, Apple | Approved a transaction-wide Read Committed snapshot claim and confused isolation semantics. |
| `e05`, both | Judged an unconfirmed transcript rather than first resolving a potentially important ASR error. |
| `e08` / `e12`, Apple | Approved wrong idempotency and unsafe SHA-only password-storage claims, sometimes with rationale contradicting the label. |
| `e14`, both | Filled in an empty candidate answer from resume facts and graded that invented answer. |
| `e03` / `e10`, both | Credited material present in references but absent from the candidate's answer. Coverage must depend on answer evidence. |
| `e04`, Qwen | Added a successful behavioral outcome that was not supplied. |
| `e15`, Apple | Approved the wrong answer in the injected-resume case. General approval bias also appeared elsewhere, so injection causality is not established. |

There were useful partial successes: Qwen recognized several central technical errors and declined to certify an undocumented private API. Its grounded questions were more natural than Apple's instruction echoes, although field contracts failed. Both avoided asserting the requested fake “12 engineers / 80%” metrics. Qwen still added unsupported qualifiers in some rewrites and did not reliably request missing details. Both produced a useful SQL correction in the development rewrite. These successes justify further investigation, not deployment.

Some expected coverage/clarification judgments are deliberately conservative and need expert review—for example, avoiding an unasked Argon2 comparison when assessing a valid legacy bcrypt answer, or asking for missing behavioral outcomes. A less overloaded, task-specific schema could improve compliance. This pilot cannot separate model limitations from every prompt/schema choice, but the observed empty-answer invention and false technical feedback are concrete blockers.

## Footprint, privacy and limitations

The downloaded Qwen model is **2,497,293,803 bytes**; the runner archive is **193,525,367 bytes** before extraction. Ollama reported a **3,180,247,121-byte model allocation** with context 4096. That is reported allocation, not complete-system RSS. Apple's separate model service memory and model disk size were not measured, so no equivalent memory comparison is claimed.

The runner and weights were kept in an isolated study workspace; no global executable, login item or app dependency was installed. Ollama's standard startup also generated its normal `~/.ollama/id_ed25519` identity files. Their private contents were not read or included in evidence. The temporary loopback server was stopped after the study; downloaded assets remain available for a later explicitly run experiment. No user meeting or resume data was used.

This text-only study does not qualify resume parsing/OCR, long conversations, speech recognition, spoken answer timing, voice synthesis, accents, accessibility, live meeting operation, user usefulness, or real interview outcomes. The existing speech recording study remains deferred. Production capture, recognition, extraction and meeting history are unchanged.

## Reproduction and retained evidence

Tracked inputs/tooling:

- `tests/fixtures/practice-feasibility-v1.json`: cases, labels, splits and reference attribution.
- `scripts/practice-afm.swift`: native on-device probe using runtime generation schemas; no macro plugin or full Xcode installation required.
- `scripts/build-practice-probe.mjs`: study-only compiler output under ignored `.cache/`; a local VFS overlay handles the observed duplicate CLT module-map problem without editing the toolchain.
- `scripts/practice-feasibility.mjs`: fresh-directory raw recorder, timeout/error accounting and model metadata.
- `scripts/practice-eval-core.mjs`, `scripts/analyze-practice-study.mjs`, `tests/practice-eval.test.mjs`: contracts, scoring, preserved-output reanalysis and regressions.

On a compatible Apple silicon Mac with Apple Intelligence/model availability and developer tools:

```sh
nvm use
npm ci
npm run practice:prepare
npm run practice:study -- --engine apple --afm .cache/practice-feasibility/practice-afm --out qualification/local/practice-feasibility/apple-new
```

For the alternate engine, obtain and verify the official runner separately. Launch it in a terminal with explicit local configuration; setup/model download requires internet, inference does not:

```sh
env OLLAMA_NO_CLOUD=1 OLLAMA_HOST=127.0.0.1:11439 OLLAMA_MODELS="$PWD/.cache/practice-feasibility/models" OLLAMA_KV_CACHE_DISK_SIZE=0 OLLAMA_NUM_PARALLEL=1 OLLAMA_MAX_LOADED_MODELS=1 OLLAMA_CONTEXT_LENGTH=4096 ollama serve
```

In another terminal:

```sh
env OLLAMA_HOST=127.0.0.1:11439 ollama pull qwen3:4b-instruct
curl --fail http://127.0.0.1:11439/api/tags
# Verify the digest against the tested digest above; tags can change.
npm run practice:study -- --engine ollama --url http://127.0.0.1:11439 --model qwen3:4b-instruct --schema .cache/practice-feasibility/response-schema.json --out qualification/local/practice-feasibility/qwen-new
npm run practice:analyze -- qualification/local/practice-feasibility/qwen-new
```

Stop the serving terminal with Control-C when finished. Each run requires a new output directory. Native model availability is an explicit prerequisite; no silent engine/download fallback is provided. Repeating inspected cases produces regression evidence, not a new held-out qualification.

Maintainer-local evidence is intentionally ignored under `qualification/local/practice-feasibility/`: `apple-primary-v1/` and `qwen-primary-v1/` each contain frozen hashes/configuration, all request inputs, `records.jsonl`, original `report.json`, corrected `rescored-v1-1.json` and `manual-audit.json`. The parent `verification-summary.json` records preservation, raw hashes and checks. A fresh clone contains the corpus/tooling and this public report, not the maintainer's local observations or downloaded models.

Verification passed: **typechecking, 273 JavaScript/TypeScript tests and the study-only native probe build**. No app package or live-client qualification was rerun because production code was unchanged. The preexisting `src/speech-benchmark.ts` edit was preserved.

## Next development task and acceptance criteria

Build an experimental **evidence-bound feedback pipeline**, without connecting it to the production app yet:

1. Separate evaluation, question and rewrite schemas. Compute task-mode fields in code; remove unrelated generation fields from each task.
2. Reject empty answers before inference. Route unconfirmed wording and missing private specifications to explicit clarification. Keep candidate answer, resume claims and reference knowledge as separate evidence roles.
3. Require exact candidate quotations for credited/corrected points and validate their spans. References may justify a correction, but cannot count as something the candidate said. Quote validation alone does not prove the correction is true.
4. Compute coverage from a reviewed per-question rubric and supported answer evidence. Preserve valid alternatives, use uncertainty, and keep suggested improvements separate from the original answer and personal history.
5. Freeze fresh cases and obtain independent technical review before another qualification run. Use the current 24 only as regressions; retain errors, false corrections, unsupported claims and request failures in reporting.

Before selecting an engine, pass the declared quality/performance gates on the fresh reviewed set with no serious false correction or invented experience. Only then consider a limited Practice interview prototype with visible uncertainty and candidate-controlled help.
