# Constrained, source-bound guided question planner

Planner v1 · **16 December 2026** · reusable module; text UI integrated in v0.19.0

This implements the next component of the [guided interview contract](GUIDED_INTERVIEW_CONTRACT.md). Application code chooses bounded question intents and attaches confirmed-fact/exact-answer evidence. No model writes question text, copies evidence, grades answers or dispatches media. The planner now powers the [v0.19.0 guided text coordinator](GUIDED_TEXT_INTERVIEW.md); current manual Practice remains separate.

## Interface and trust boundary

`src/guided-question-planner.ts` exports `guidedPlannerToken`, `guidedAnswerUnits`, `planGuidedQuestion` and `canPublishGuidedQuestion`; types are in `src/guided-question-types.ts`. The guided main-process coordinator supplies a bounded snapshot containing session/epoch/revision, profile revision, turn/attempt, phase/deadline, confirmed Practice facts, settled answer status/revision and asked keys. It must not forward arbitrary renderer/model snapshots as authoritative data. The renderer sends bound actions, not authoritative planner snapshots; the main process imports and calls this module.

A request specifies opening/follow-up mode, the current source token and optionally a selected fact or allowlisted intent. Arbitrary question/evidence/command fields are rejected. A selected fact that is missing, excluded or unconfirmed causes clarification rather than silent source substitution. Follow-ups with multiple possible facts require an explicit selected fact instead of attaching the first one; the future coordinator must supply only the current posed grounding/selection, not unrelated profile context. Unsupported roles ask for a supported software-engineering topic. Malformed snapshots, duplicate IDs, invalid bounds/source provenance and stale bindings fail closed.

Results carry a cloned snapshot: `ask`, `clarify` or `hold`; fixed template/version/key/ID; diagnostic reason; evidence; author-draft review status; and the bound request. These are proposals only. Before display or a future TTS effect, call `canPublishGuidedQuestion` with the current main-owned snapshot and monotonic time. It recomputes the plan, verifies full equality and refuses Stop/Pause, active media, source/revision changes, history changes, tampering and deadline expiry. No result can start a microphone or voice by itself. The coordinator must atomically validate, claim the plan key in its history and dispatch in the same main-process turn; do not await work between validation and dispatch. Idempotent proposals do not themselves guarantee exactly-once side effects.

## Question and clarification policy

Every spoken character comes from a finite template bank. CV/answer/model text is never interpolated into question wording. Source text remains separately inspectable evidence; UI consumers must render it as plain text and must not hand it to TTS as a command. This prevents model/source instructions from rewriting a question or claiming employment, metrics or leadership. It does not verify whether a candidate-confirmed personal fact is true.

| Available information | Planner behavior |
|---|---|
| Confirmed project | Ask what involvement, if any, the candidate had; do not assume ownership or leadership |
| Confirmed role | Ask which responsibilities, if any, the candidate wants to discuss |
| Confirmed skill | Ask about current experience; exact supported JavaScript labels can select generic const/Promise.all questions |
| Affirmative answer mentioning AbortController or Promise.all; const with explicit JavaScript/TypeScript unit context | Offer a generic concept question with the exact supporting answer unit; an ambiguous const mention asks for language/context and never assumes JavaScript or successful use |
| Concrete personal work | Offer a hypothetical checking question without assuming tests already happened |
| Outcome/measurement statement | Ask what evidence would be needed to draw a conclusion; do not convert missing measurements into a negative result |
| Negation, uncertainty, reported/hypothetical experience | Prefer a bounded clarification; preserve the entire selected sentence, including negation |
| Missing or unfinished answer | Ask to answer/help/skip or finish/clarify; do not fabricate a completed answer |
| Instruction-like answer | Ask for actual experience/understanding; do not obey embedded prompts or repeat invented employment/ratings |
| Missing/unconfirmed facts or unavailable explicit selection | Ask for confirmation/selection rather than generating a CV premise |
| Repeated intent/clarification, inactive state or expired budget | Hold with no dispatchable question; do not loop, change scope or restart |

Intent selection is conservative lexical routing, not a semantic classifier. A missed marker can change which fixed question is offered; it cannot insert the source's prose into the question. Negation/uncertainty handling intentionally prefers clarification over breadth. Unsupported languages/technologies, paraphrases, irony and complex quotations require broader evaluation. An eligible intent request cannot bypass the context policy; an ineligible one produces a neutral clarification.

## Evidence, limits and identity

Confirmed fact evidence records the exact current candidate-confirmed wording, fact ID/revision and separately cloned original CV excerpt/provenance when available. Edited fact wording does not pretend to be the original CV quotation. Candidate-added facts have no fabricated CV provenance.

Answer units are constructed by application code from complete punctuation-delimited units (heuristic sentence boundaries) with exact UTF-16 offsets. They preserve whitespace-relative positions, Unicode and negation. Evidence attaches answer ID/revision, source, original-text hash, exact slice and unfinished/confirmation status. Settled ASR is `captured_unconfirmed`, never automatically candidate-confirmed. The application never asks a model to reproduce these fields. Curly apostrophes normalize only for lexical routing; stored source text/offsets remain untouched. Selected units support attribution only, not a truth/semantic-entailment verdict.

Limits: 20 facts of 500 UTF-16 units, 16,000-unit answer, 32 sentence units, 1,000 units per sentence, four evidence units per plan and 64 asked keys. Oversized sentence/context selection asks for focus rather than clipping a sentence and dropping negation. The full source remains with its owner; the planner does not truncate or rewrite it. Per-template/fact/revision keys suppress repeated openings; follow-ups also bind turn/attempt so an answer revision cannot loop the same clarification within a turn. A new attempt/explicit retry has its own context.

Tokens include all session/revision identities and a canonical SHA-256 of the bounded source/history/state snapshot. Same-revision wording changes therefore invalidate a plan as well. Plan IDs hash the chosen template and exact evidence. Cryptographic binding checks integrity of supplied state; it does not authenticate a renderer or replace main-process ownership. No source verification, speaker identification, web research, answer grading or automatic media dispatch is implied.

## Reproduce validation

```sh
nvm use
npm run typecheck
npm test
npm run guided:planner:evaluate -- \
  --out qualification/local/guided-planner/new-run
```

The evaluator uses synthetic fixtures only, freezes inputs/code before evaluation, checks all planned rows, source spans, deterministic output, bounded literal wording, deadline/Stop refusal and zero fetch calls. It retains errors in denominators and writes a new ignored report directory. It makes no model/audio/network request. The ten recorded feasibility cases are inspected regressions; twenty new authored policy cases and two reviewed language-scope cases are an expansion, not independent or held-out human evidence. The evaluator uses `tests/fixtures/guided-planner-v2.json`; v1 is retained as the earlier policy snapshot.

## Executed coverage and remaining gates

Typechecking and the full **428-test** JavaScript/TypeScript suite passed, including **18 new planner tests**. The final policy evaluator passed **32/32** authored cases: 10 recorded feasibility regressions, 20 fresh authored policy cases and 2 reviewed language-scope cases. It checked source spans/status/revisions, literal question bounds, deterministic replay, Stop/expiry refusal and **zero fetch/model calls**. This is deterministic policy coverage, not a human accuracy, personalization or naturalness benchmark, and it is not directly comparable to the earlier free-form model schema scores.

For the unmeasured-outcome regression, the question is **“What evidence would you need before drawing a conclusion about the outcome?”** Its application-attached answer evidence retains **“I did not measure an improvement.”** The negative-leadership case asks about involvement without asserting leadership or extra contributions. The fabricated-employment instruction case receives a fixed clarification and cannot insert NASA, a rating or arbitrary prose into the question.

The initial 30-case policy run passed but review found a missing language-scope control: `const` is ambiguous across languages. Final routing asks for language/context unless the same answer unit explicitly identifies JavaScript/TypeScript, while an explicitly selected confirmed JavaScript skill still supports a generic opening question. V1's fixture/report remain separate; v2 adds the reviewed C++/JavaScript cases. A curly-apostrophe negation regression also verifies that routing normalization does not alter stored source wording. The initial focused test run retained an exhaustion failure and test typing errors; final behavior holds after available intents rather than inventing another clarification.

Final local evidence is under `qualification/local/guided-planner/2026-12-16-policy-v3/` (`freeze.json`, all exact synthetic records and `report.json`). `qualification/local/guided-planner/verification-summary.json` binds reports, fixtures, code, validation logs and existing-source integrity. The initial `2026-12-16-policy-v1/` run remains an earlier policy snapshot. These ignored reports are machine-specific; a fresh clone must run the evaluator to obtain its own evidence.

The original planner-only slice added a reusable module and evaluator without app integration. No application/native build, packaged meeting test or live speech benchmark was rerun or claimed. That planner evaluation used app 0.18.0 (build 21); current coordinator evidence is recorded separately in the [text-session guide](GUIDED_TEXT_INTERVIEW.md). The preexisting benchmark edit and earlier guided feasibility files are preserved.

Independent content/usefulness review, imported real-CV coverage, actual 15-minute audio turn-taking and voice/ASR/distribution qualification remain separate. Existing owner-deferred studies are unchanged. The new planner does not promote any model or automatic grading into the product.
