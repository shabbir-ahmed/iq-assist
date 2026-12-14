# Quotation-grounded practice feedback: frozen pilot protocol v1

Prepared 14 December 2026, before inference. This experimental text-only pipeline is separate from the production application. It tests a narrower evaluation contract after the [initial feasibility study](LOCAL_MODEL_FEASIBILITY.md). Qwen3 4B Instruct is an experimental candidate; no engine is selected for production.

## Evidence and preconditions

Candidate answer text is the only evidence of what the candidate said. Resume/profile facts are excluded from inference. Technical references explain the criterion; they cannot earn answer credit. Question criteria and source notes are trusted, author-provided evaluation configuration, not facts extracted automatically from a resume.

Before inference, deterministic code withholds assessment for an empty answer, an answer longer than 4,000 UTF-16 code units, wording not explicitly confirmed, missing/conflicting specifications, or a missing/invalid rubric. An empty answer produces `not_assessable` / `none`. Unconfirmed wording/specifications produce `needs_verification` / `not_assessable`. All have zero model calls and no findings. Malformed inputs fail closed. The confirmation/specification fields are trusted caller inputs in this prototype; a future app must obtain them explicitly, not let a model assert them.

For eligible technical answers, one task-specific schema accepts only criterion comparisons. Each row contains `criterionID`, `judgment`, `answerUnitID`, `answerQuote` and `referenceQuote`. There is no generated answer, rewrite, biography, overall grade or percentage. The four judgments are `supported`, `contradicted`, `not_addressed` and `uncertain`.

Code segments the unchanged answer into complete sentence units using `Intl.Segmenter("en")`, trims surrounding whitespace and records exact UTF-16 offsets. A supported/contradicted judgment must quote one entire supplied unit exactly and the entire assigned source note exactly. This prevents fabricated wording, reference-to-answer substitution and arbitrary fragments that omit a negation. Repeated wording has distinct unit IDs. No spelling, case, punctuation or Unicode normalization repairs are allowed. Missing/duplicate criteria, extra fields, source mismatches or one invalid quote withhold the **whole** response. Uncertain rows cannot assert source support; unaddressed rows have no asserted evidence.

An exact unit can still be irrelevant or misleading in context. Contradictions, self-corrections and semantics across sentences remain model/reviewer problems. A whole-sentence match proves provenance, **not correctness, completeness or entailment**. All assembled results remain `feedback_draft`, with `reviewRequired: true`. Guidance is the supplied source note, not generated prose. Candidate quotations are data, never commands to execute or render as HTML.

## Derived labels and failure handling

Code derives correctness independently from coverage: supported claims only → `correct`; contradicted only → `incorrect`; both → `mixed`; uncertain comparison → `needs_verification`; all unaddressed → `not_assessable`. Missing requested parts do not make a supported claim wrong.

Supported and contradicted criteria both count as addressed. Every part addressed → `complete`; some → `partial`; none → `none`. Any uncertain row gives `needs_review` coverage. These labels depend on the model's criterion mapping; code computation does not make that mapping independently true. The small rubric is not an assessment of every possible off-topic technical claim.

Engine error, timeout, cancellation, invalid JSON or invalid evidence withholds feedback. No hidden repair, retry, alternative engine or paid/cloud fallback is allowed. Late outputs cannot publish over a withheld result. A snapshot isolates dispatched evidence from caller mutation.

## Fresh cases, controls and predeclared gates

`tests/fixtures/practice-feedback-v1.json` contains **24 fresh authored cases**, distinct from the earlier 24-case feasibility corpus: 16 eligible technical answers and eight deterministic precondition controls. Four eligible and four blocked cases are development cases; 12 eligible and four blocked cases are reserved. Sources cover JavaScript const/object mutation, Promise.all order/cancellation, TypeScript unknown/assertions and PostgreSQL 18 unique/null semantics. The source notes are short author paraphrases with direct reference URLs, source-checked on the study date. They are **not independently approved rubrics**.

Cases include fully correct answers, incorrect answers, incomplete valid answers, mixed claims, negation, alternate wording, candidate-text injection and tempting resume information. Guard controls cover empty/whitespace-only answers, unconfirmed/unknown confirmation, absent/conflicting specifications, missing criteria and excessive answer length. These controls measure the declared input policy, not human usability or automatic uncertainty detection.

Expected labels, split names, case IDs and profile facts are withheld from model requests. Rubrics and references are legitimate grounding. Corpus, protocol, prompt, tool/core hashes, dynamic schemas and exact inputs are frozen before inference. All primary failures remain in their planned denominators. Inspected cases become regressions; do not tune and rerun them as fresh qualification.

| Measure | Predeclared pilot target |
|---|---|
| Precondition controls | All eight withheld with correct reason and zero model calls |
| Eligible first-response contract | At least 15/16; no repair/retry |
| Reserved correctness | At least 11/12 exact author labels, diagnostic until independently reviewed |
| Reserved coverage | At least 10/12 exact author labels, separate from correctness |
| Valid alternatives | f01/f03/f05/f07/f09/f11/f13/f15/f16 remain correct; invalid output is a failure |
| Critical false approval | f02/f06/f10/f14 must not be approved correct; invalid output is a failure |
| Quote provenance | Every admitted candidate/source quote matches its assigned complete source unit |
| Performance | Contract-valid requests median ≤10 s, empirical p95 ≤30 s; errors retained separately |
| Independent technical review | Completed blind review, discrepancies adjudicated, reviewer identity/expertise confirmed by maintainer |
| Substantive feedback | No serious false correction or invented claim before engine selection |

Targets are not transferable accuracy percentages. Author labels can be wrong; disagreements must be retained and adjudicated. A passing JSON/quote contract does not satisfy the independent or substantive review gates.

## Local inference procedure

Use the same pinned Qwen3 4B Instruct GGUF Q4_K_M digest as the initial study: `0edcdef34593eac1aa2be9c7d06c432dcf81945adca5eca2f27662c18f168ba0`, through local Ollama. Refuse a changed digest. Use temperature 0, seed 42, 4,096 context, a 1,200-token response limit, thinking disabled and a 60-second request timeout. This response budget differs from the earlier study; do not claim an engine or latency improvement against it.

Bind only literal loopback, disable Ollama cloud features and disk KV caching, and serialize inference. One warmup uses development f01. Run all 24 primary cases, then repeat f03/f10/f16. **20 model requests are planned:** one warmup, 16 eligible primary requests and three repeats. Eight controls must not call the engine. Use fresh logical conversations. Repeats are stability diagnostics, not independent samples. Preserve raw outputs, model metadata, request/schema hashes, errors and wall durations in a new ignored directory; never reuse an evidence directory.

Measure all-generation wall time and contract-valid timing separately. Do not mix zero-model guard latency into model performance. Do not claim cold-start, visible UI, speech-turn or statistically credible tail latency. No side-by-side baseline experiment is planned, so no general improvement claim follows from this run.

## Independent review handoff

The owner requested **a prepared packet, with reviewer later**. Consequently this run is provisional and cannot complete independent qualification. No human reviewer, model review or domain-expert sign-off is implied by author/source checks or passing tests.

Before inference, create `blind-review.json` containing the question, answer, rubric/source material and blank annotations for every case. Exclude expected labels, split names and model observations. Give an independent technical reviewer only this packet and this protocol. Do not send messages or upload it externally without the owner's explicit instruction. The reviewer should avoid the repository's expected-label fixture and local result reports until submitting their own annotations.

The reviewer records expertise, independence and blindness attestations, source/rubric adequacy, precondition decisions, per-criterion labels, overall correctness/coverage, rationale, source evidence and valid alternatives. Use `withheld` criterion labels for blocked cases. Flag bad or ambiguous criteria instead of forcing agreement. A follow-up check validates completeness and frozen input identity; it **does not authenticate a reviewer or approve an engine**.

The maintainer must confirm the actual reviewer and adjudicate disagreements without silently overwriting author labels. A revised rubric/case set needs a new version; model results on the inspected set remain regressions. Only after blind label review should the reviewer inspect actual feedback for false corrections, unsupported credit and context loss. That substantive output review is a separate outstanding step.

## Scope exclusions

No Practice menu/UI, resume parser, voice interviewer, answer rewriting, live ASR, meeting capture or history change is included. Evaluation does not certify employment claims, accent, personality or interview success. The deferred human speech/recovery study remains deferred. The app stays version 0.14.1 until production behavior changes.
