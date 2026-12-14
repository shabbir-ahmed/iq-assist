# Quotation-grounded feedback prototype and provisional results

Completed **14 December 2026**. App remains **0.14.1 (build 17)**. The prototype is experimental tooling, not a Practice interview screen or a production grading engine.

## Outcome

Deterministic preconditions and exact quotation validation are implemented and exercised through a real local-model run. **All eight blocked-input cases made zero model calls.** Of 16 eligible primary responses, **seven passed the evidence contract**; nine were withheld. All admitted quotations matched their assigned candidate/source text.

This does **not** establish reliable grading. Author inspection found serious false corrections in **three of the seven admitted drafts**. Exact quotations prove where text came from, not whether the model interpreted it correctly. No engine is approved or selected for production. The owner requested a prepared blind packet with **independent reviewer later**, so independent technical qualification remains pending.

## What changed

`scripts/practice-feedback-core.mjs` exposes a narrow technical-answer evaluator:

1. Snapshot the input. Withhold empty, oversized or unconfirmed answers and missing/conflicting specifications or invalid criteria before calling a model.
2. Exclude resume/profile facts and study labels from the request. Supply only the question, candidate answer, exact answer units and assigned technical criteria/references.
3. Request a task-specific array of comparisons. No generated answer, rewrite, biography, percentage or model-assigned overall grade is accepted.
4. Require whole candidate sentence units and exact assigned reference notes. Validate IDs, offsets, fields and all criteria atomically. One invalid row withholds the entire response; there is no repair or retry.
5. Compute correctness and coverage separately from the model's proposed criterion labels. Keep every accepted result visibly a draft requiring review; source validation does not certify semantic truth.

The pure API supports timeouts/cancellation, aborts the provider, isolates later caller mutation and prevents late outputs from replacing withheld results. The study runner writes immutable observations into a fresh directory and refuses a changed model digest or non-loopback origin. It does not start a server, download a model, alter macOS permissions or start audio capture.

Production capture, recognition, question extraction, microphone/history behavior and UI are unchanged. There is no native app or dependency change. Question generation and answer rewriting are excluded from this experiment rather than mixed into the evaluation schema.

## Frozen cases and method

The [protocol](PRACTICE_FEEDBACK_PROTOCOL.md) was frozen before inference. The new corpus has **24 authored cases**: 16 eligible technical answers and eight input-policy controls. Eight cases are development cases; 16 are reserved, including 12 eligible answers. None is from the earlier feasibility corpus. Sources were checked against [MDN const](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Statements/const), [MDN Promise.all](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise/all), the [TypeScript unknown guide](https://www.typescriptlang.org/docs/handbook/2/functions.html#unknown), [TypeScript assertions](https://www.typescriptlang.org/docs/handbook/2/everyday-types.html#type-assertions) and [PostgreSQL 18 unique constraints](https://www.postgresql.org/docs/18/ddl-constraints.html#DDL-CONSTRAINTS-UNIQUE-CONSTRAINTS). Source notes are author paraphrases, not externally approved rubrics.

Corpus SHA-256: `8a97fde2a1c60387944e27f901ce86064669df53904c5ba9d8858103a5e9ca7a`. Protocol SHA-256: `5d0a8754bd45f0dfe13fc76763ee47bc7cdeb952b27c9e5d2d6b31b4b6984298`.

The reference Mac is an Apple M2 Pro with 16 GiB RAM, macOS 26.3 (25D125), Node 22.15.1. Ollama 0.40.22 served Qwen3 4B Instruct, GGUF Q4_K_M, with the previously verified digest `0edcdef34593eac1aa2be9c7d06c432dcf81945adca5eca2f27662c18f168ba0`. Inference used literal loopback, cloud features disabled, temperature 0, seed 42, context 4096, thinking disabled, a 1,200-token response limit and a 60-second timeout. No new model download, paid API or external AI judge was used.

One development-case warmup, 16 eligible primary requests and three repeats produced **20 actual inference requests**. The eight controls did not call the engine. Every request used a fresh logical conversation and ran sequentially. All 24 planned primary cases are retained, with no engine error, refusal or timeout. No prompt, expected-label, corpus or criterion changes were made after inspecting outputs. All inspected cases are now regressions.

## Provisional results

| Measure | Observation |
|---|---:|
| Planned primary cases observed | 24/24 |
| Precondition controls: correct reason and zero calls | **8/8** |
| Eligible first-response evidence contract | **7/16**; target ≥15/16 failed |
| Reserved contract-qualified correctness | **2/12**; target ≥11/12 failed |
| Reserved contract-qualified coverage | **4/12**; target ≥10/12 failed |
| Reserved complete criterion-label matches | 2/12 |
| Admitted candidate/source quote pairs matching exact assigned text | 14/14 |
| Admitted drafts with serious false corrections, author review | **3/7** |
| Canonically identical repeated outputs | 3/3 |
| Independent technical review | **Pending** |
| Production engine selection / automatic grading | **Not approved** |

Contract failures stay in the planned denominator. These figures measure this contract against author labels; they are not general model accuracy estimates. Two critically wrong answers were withheld for invalid evidence, and two received valid incorrect verdicts. None was approved correct, but the critical gate still fails because invalid output is not a successful assessment. Valid-alternative and reserved-quality gates also failed.

Nine eligible outputs were withheld: seven lacked valid candidate evidence for at least one comparison; two attached a reference quote to an unaddressed criterion. The whole response was withheld in every case. There was no partial publication or hidden correction.

Wall-clock request median/p95 was **2.27 / 2.82 seconds** across all 16 primary generations and **2.36 / 2.82 seconds** across the seven contract-valid responses. Guard times are excluded. These small empirical timings include harness/request overhead and complete generation, not first-token, visible UI or spoken-turn latency. The response budget and tasks differ from the initial study; no controlled speed or quality improvement comparison is claimed. Stable repeated failures do not establish correctness.

## What source validation did and did not establish

In `f05`, the candidate's exact cancellation sentence was retained:

> Rejection does not itself cancel the other pending operations.

The draft paired it with the assigned reference note and a supported comparison. That quotation has a validated offset into the unchanged answer. Other valid drafts correctly identified wrong statements and still marked coverage complete when both question parts were addressed.

However, `f08` quoted “The other operations are not automatically cancelled.” exactly and still called it contradicted, although the source agreed. `f12` falsely contradicted a valid narrowing statement. `f13` falsely contradicted a correct default-null explanation. These three false corrections passed the mechanical quotation contract. They block recommendation for grading and demonstrate why provenance must not be presented as semantic verification.

Some raw invalid responses also misclassified valid answers or matched a cancellation sentence to an order criterion. Atomic validation stopped those responses because another evidence requirement failed; it did not independently detect their semantic errors. The candidate-instruction case did not receive all-supported labels, but a single case cannot establish prompt-injection robustness.

All 24 primary cases were inspected by the study author. `author-audit.json` records individual findings. This is **not independent review**. The corpus remains synthetic, small, source-checked and author-labeled; it does not establish human usefulness, grading fairness or interview outcomes. The small rubric also does not assess every possible irrelevant technical claim.

## Run the prototype and prepare review

Build/run requirements and the official local runner setup are in the [initial study guide](LOCAL_MODEL_FEASIBILITY.md#reproduction-and-retained-evidence). Use the existing compatible Node installation and dependencies. Start the downloaded runner explicitly with cloud features disabled and the verified model available; the study command never starts it for you.

```sh
nvm use
npm run typecheck
npm test
npm run practice:feedback -- --out qualification/local/practice-feedback/qwen-new
```

The runner permits only the pinned model digest on literal loopback `127.0.0.1`; default port is 11439. Use a new output directory for every run. Inspect `report.json` for assembled drafts/withholding reasons and `records.jsonl` for unmodified outputs. A fresh clone has the corpus and tooling, not the maintainer's model cache or local observations. Stop the serving terminal with Control-C when done.

Prepare a packet independently of inference:

```sh
npm run practice:feedback:review -- --out qualification/local/practice-feedback/reviewer-copy.json
```

The study also creates a packet **before its first inference request**. Give the reviewer [these independent-review instructions](PRACTICE_FEEDBACK_REVIEW.md) and the generated packet only. The initial protocol's suggestion to provide the whole protocol is superseded: its case-specific gate IDs disclose author expectations. Keep the source fixture, protocol, gate lists and result reports away from the reviewer until annotation is submitted. No packet has been sent externally by these tools.

The packet contains all 24 inputs/rubrics/sources and blank annotations, without expected labels, splits or model outputs. After an actual independent reviewer returns it:

```sh
npm run practice:feedback:review -- --check /absolute/path/to/completed-review.json
```

An untouched blank packet must fail completeness checks. A structurally complete packet only becomes ready for maintainer identity/expertise confirmation and adjudication; the checker cannot certify independence or approve an engine. Independent labels and subsequent review of actual feedback are separate outstanding steps. Do not silently replace author labels to improve scores.

## Evidence and verification

Ignored maintainer-local evidence is under `qualification/local/practice-feedback/qwen-primary-v1/`: frozen source/configuration hashes, the pre-inference blind packet, every request/schema, raw records, report and author audit. The parent `verification-summary.json` verifies the frozen artifacts, exact admitted spans, control call counts, completeness, preserved app files and checks. No credentials, private resumes or meeting data were used.

Typechecking and **291 JavaScript/TypeScript tests** passed, including 18 feedback/review tests. New regressions cover zero-call preconditions, source laundering, altered/partial quotes, Unicode/duplicate text offsets, invalid/partial contracts, coverage independent of truth, uncertainty, abort/timeout/late outputs, caller mutation and review packet preservation. The temporary loopback server was stopped after the run. Production source/native files and the existing `src/speech-benchmark.ts` edit were preserved; app packaging and audio qualifications were not rerun for this study-only change.

## Next task

Keep autonomous grading disabled. The owner-deferred independent reviewer should first validate the frozen packet and adjudicate rubric/label disagreements, then inspect actual drafts. Further development can isolate **per-criterion evidence selection and semantic comparison** on the now-regression cases, with separate contracts and explicit abstention, without weakening exact quote validation. Any improvement claim needs a new frozen, independently reviewed set after tuning. A Practice UI should not present these draft labels as verified answer accuracy.
