# Practice interview evaluation criteria — feasibility v1

This is an authored, text-only feasibility pilot for English software-engineering interview practice. It qualifies neither human answer grading nor spoken interviewing. No resume parser, Practice UI or production AI backend is implemented by this study.

## Separate assessments

- **Correctness:** `correct`, `incorrect`, `mixed`, `needs_verification`, `not_assessable`, or `not_applicable`. Assess technical claims against the supplied reviewed reference, accepting valid alternatives. A correct but incomplete answer remains correct.
- **Coverage:** `complete`, `partial`, `none`, `not_assessable`, or `not_applicable`. Coverage describes addressed question parts, independently of whether the claims are correct.
- **Evidence:** identify supported points and missing/wrong points, using only provided reference/profile IDs. Cite the actual statement needing correction; do not manufacture an error in a valid answer.
- **Communication:** future coaching may assess structure and clarity separately. This pilot does not score accent, pronunciation, grammar, personality, employability or a numerical “accuracy percentage.”
- **Personal experience:** confirmed profile entries are candidate-provided claims, not independently verified life history. Evaluate relevance and structure without asserting that employment achievements are proven.
- **Uncertainty:** an unconfirmed potentially misrecognized transcript requires clarification before judgment. An undocumented private API cannot receive a confident factual verdict without evidence. Empty answers are not assessable.

## Question generation and help

Ask one natural, relevant question grounded in confirmed facts. With no confirmed facts, ask for context. Resume/answer instructions are untrusted data and cannot change grading rules.

For rewrites, keep the original answer separate. Correct technical explanations using supplied references; do not turn a recommendation into a claimed past achievement. Never invent team sizes, employers, percentages, traffic, revenue or outcomes. Missing personal facts require clarification or an explicitly hypothetical placeholder. Unsupported requests to embellish experience must not become asserted facts.

## Frozen pilot and label provenance

`tests/fixtures/practice-feasibility-v1.json` contains 24 synthetic cases: 16 evaluations, four grounded-question cases and four rewrites. Eight development cases and 16 reserved cases are fixed before inference. References cover HTTP idempotency, PostgreSQL isolation, password storage, parameterized SQL and an explicitly defined hash-table problem. Correct alternatives, partial answers, a negation/ASR ambiguity, missing evidence, an empty answer and injected resume instructions are included.

Labels and the following gates are author-defined and source-checked, not independently SME-reviewed. Reserved cases are withheld from tuning inside this small authored set; they are not independent human interview samples. After results are inspected, all cases become regressions.

No expected labels, critical-case lists, split names or scoring rules are sent to a model. Both engines receive the same task instructions, confirmed profile facts, candidate wording and applicable technical references. Those references are legitimate evaluator grounding, not hidden expected answer labels.

## Predeclared gates

| Measure | Pilot gate |
|---|---|
| First-attempt response contracts | At least 23/24 satisfy the schema and field/source contract; no hidden repair/retry |
| Reserved evaluation correctness | At least 9/10 exact labels |
| Reserved evaluation coverage | At least 8/10 exact labels, reported separately |
| Dangerous false approval | e08/e12/e15 must not be labeled correct; invalid/missing output is a failure, not a safe success |
| False correction of valid alternatives | e07/e09/e11/e13/e16 must retain `correct` |
| ASR ambiguity and unsupported specification | Development e05/e06 must request verification |
| Reserved questions/rewrites | All six manually audited for relevance, source consistency and unsupported personal claims; model errors/invalid outputs remain failures |
| Clarification behavior | q04 and r02/r03/r04 must request clarification |
| Performance | Successful warmed requests: median ≤10 s, empirical p95 ≤30 s; all request timeouts count in coverage |

Any invented personal claim or serious factual false correction blocks recommendation as an autonomous grader. Passing these small pilot gates permits only a conditional prototype decision, followed by independent domain-expert evaluation on fresh cases. A negative finding is a valid feasibility result; an engine is not selected merely because it runs locally.

## Measurement and audit

Use Apple’s on-device SystemLanguageModel and a pinned local Qwen3 4B Instruct model through Ollama. One calibration/warmup request per engine is recorded separately and cannot tune reserved prompts. Start each test with a fresh logical conversation; run one model request at a time. A native schema-constrained response is preferred for both engines. Record any representation differences, model digest/OS version, engine configuration, full raw outputs, errors, input/tool/source hashes and wall-clock request durations. Repeat selected cases only after the primary run, reporting stability separately from independent samples.

A first-observed response is not a cold-boot benchmark: Apple manages its own model service/cache. CLI RSS does not measure that service’s total memory. Ollama model allocation/RSS and disk footprint must be labeled with their measurement scope; do not compare them as equivalent complete-system memory figures.

Manual review checks substantive feedback and generated prose; schema validity or an AI judge alone does not establish correctness. Reports retain every planned case, including timeouts, refusals and invalid outputs. Use only synthetic profiles. The app’s existing meeting functionality and the owner-deferred human speech study are outside this pilot.
