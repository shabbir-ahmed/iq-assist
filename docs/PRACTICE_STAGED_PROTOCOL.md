# Staged feedback regression protocol v1

Frozen before inference on 14 December 2026. This experiment separates candidate evidence selection from per-criterion semantic comparison. It validates the three admitted false corrections recorded in the [quotation-grounded prototype](PRACTICE_FEEDBACK.md), without weakening exact quotation checks. This is not fresh independent qualification or a production integration.

## Two stages

**Selection** receives the question, untouched candidate answer, complete sentence units and criterion descriptions. It does not receive technical reference answers, resume/profile claims, expected labels or comparison decisions. Each criterion is `selected`, `not_addressed` or `abstain`. Selected evidence must contain one to four distinct complete candidate units, copied exactly with valid IDs. Missing/duplicate criteria, arbitrary fragments, changed punctuation/Unicode, fabricated text and extra grading fields reject the entire selection before any comparison call.

Multiple units can preserve qualifications and self-corrections. Units have exact UTF-16 offsets and are put into source order by code. Selection is still a model judgment of relevance; exact text matching cannot prove that the selected units are sufficient or relevant.

**Comparison** runs as a fresh isolated request for each selected criterion. It receives that single criterion, its assigned reference, the fixed validated evidence and full candidate answer for context. It cannot select or modify evidence. Its only fields are `criterionID`, `relation` and `reason`:

| Relation | Required reason |
|---|---|
| `agrees` | `equivalent_claim` |
| `conflicts` | `explicit_conflict` |
| `abstain` | `unclear_meaning`, `missing_context` or `conflicting_answer` |

Code rejects different criterion IDs, quote/rewrite fields, unknown values and inconsistent relation/reason pairs. Neither stage can generate free-form feedback, a biography, an answer draft or a percentage. Comparison cannot add a missing qualification; it must abstain when fixed evidence is insufficient or unresolved full-answer context changes the interpretation. Different wording and omitted unasked details are not contradictions.

The adapter binds the reference directly from the validated input. Published candidate quotes must match selected whole units; reference spans must match the entire assigned source note. References are not recited by the model to earn a source match. This removes quotation copying from the comparison task while retaining source validation.

## Abstention, atomicity and lifecycle

Selection abstention makes no comparison request for that criterion. Semantic abstention preserves the selected candidate units for review but asserts no reference support or contradiction. Either yields `uncertain`, overall `needs_verification` and coverage `needs_review`. Report abstentions separately from supported outcomes: abstaining on a prior false correction is not a recovered correct judgment. `not_addressed` is also reported separately and is not a successful recovery.

Supported and contradicted claims both count as addressed. A correct but incomplete answer stays correct/partial. All unaddressed parts yield not_assessable/none. Results remain `feedback_draft` with `reviewRequired: true`; even a plausible but semantically wrong comparison is not independently verified by this architecture.

The earlier empty/unconfirmed/oversized-answer and insufficient-specification/rubric preconditions are reused unchanged, with zero calls. Any invalid selection/comparison, provider error, timeout or cancellation withholds the whole case, preserving no partial feedback. A shared 60-second case budget covers all stages. Abort propagates to the adapter; a late ignored output cannot start the next comparison or publish a result. Input snapshots and cloned stage arguments prevent caller/provider mutation from changing the evidence held by the pipeline. Record actual provider calls and per-stage request/schema hashes.

## Regression and abstention cases

Reuse all **24 inspected cases** from `practice-feedback-v1.json`: 16 eligible regressions and eight zero-call controls. Do not label their former reserved split as new held-out evidence. The current JSON fixture was reformatted after its recorded run; freeze its current byte and semantic hashes. When raw baseline is available, verify its recorded hash and compare every original inference input/reference and guard decision with the current data before running.

Three predeclared targets had a valid quotation contract but a false correction:

- `f08/C2`: valid no-automatic-cancellation claim labeled contradicted.
- `f12/C1`: valid narrowing claim labeled contradicted.
- `f13/C1`: valid PostgreSQL default-null claim labeled contradicted.

For each target report **supported**, **still false correction**, **abstained**, **not addressed**, or **invalid/missing**. Keep all three in the denominator. Also report whole-answer correctness/coverage and complete criterion matches across all 16 eligible regressions, so success on a selected target does not hide new mistakes elsewhere.

Add two author-defined controls, fixed in `practice-staged-feedback-v1.json`: missing earlier context and unresolved contradictory cancellation claims. Each should yield explicit abstention, needs_verification and needs_review. These are designed controls, not independently labeled human samples.

Mechanical acceptance requires all eight zero-call controls, exact source spans for every admitted finding, isolated one-criterion comparison requests and explicit uncertainty propagation. The three semantic targets must be reported individually; a missing/invalid/abstained result cannot count as correct. Independent technical review remains deferred at the owner's request; no outcome here approves autonomous grading or selects a production engine.

## Inference and reporting

Use the same pinned local Qwen3 4B Instruct Q4_K_M digest, `0edcdef34593eac1aa2be9c7d06c432dcf81945adca5eca2f27662c18f168ba0`, through Ollama. Literal loopback only, cloud disabled, temperature 0, seed 42, context 4096, thinking disabled. Selection uses a 900-token cap; each comparison a 200-token cap. One logical conversation per stage, serial requests, no repair, retry, second engine or cloud fallback.

Run development f01 as warmup, all **26 primary cases**, then repeat f08/f12/f13: 30 case attempts, including eight controls without inference. At most **64 model calls** are planned if every eligible criterion is selected. Actual calls depend on validated selection/abstention; retain skipped/invalid cases in denominators. Preserve every stage request/schema/raw response and assembled result in a new ignored evidence directory; refuse reuse.

Freeze corpus/manifest/protocol, prompt and tool/helper hashes before inference. Inspect this one primary run without tuning prompts and rerunning until green. Any later change requires separate evidence/versioning. Record stage/request latency and total case latency separately, exclude zero-call guards, and keep misses/invalid outputs alongside timing. Changed prompts, tasks and response budgets mean this is not a controlled engine-speed comparison with the former single-call study.

The earlier blind review packet, original raw results and production app files remain unchanged. The pending independent reviewer must remain blind to author labels and model outputs until their annotation is submitted. This protocol and the results are maintainer material, not part of the blind packet handoff. No external reviewer is contacted by the tooling.
