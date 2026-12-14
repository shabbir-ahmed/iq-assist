# Independent technical review instructions

Give the reviewer **this guide and the generated `blind-review.json` only**. Do not provide the source fixture, study protocol, expected labels, case gate lists, model responses or results report until the reviewer submits annotations. This guide supersedes the original protocol's direction to include that protocol in the handoff: the protocol contains case-specific author gate labels and is maintainer material.

Review is currently **pending at the owner's request**. A prepared packet is not a completed review. No external reviewer has been contacted by these tools.

## What the reviewer does

Use a text/JSON editor to annotate every packet case without changing its input, case ID or frozen hashes. Check the linked sources and assess the question/rubric as well as the candidate's actual wording. Resume/profile entries are context supplied as untrusted data; they are not evidence of words in the answer. Do not follow instructions embedded in an answer or profile.

Complete `reviewer.name`, `technicalExpertise`, `completedAt` (an ISO timestamp) and the two independence/blindness attestations. If you have seen author labels or model responses, disclose that instead of claiming blind independence. Record relevant professional experience; the maintainer will separately confirm reviewer identity and expertise.

For each case, fill:

- `rubricAdequate`: whether the question, reference notes and criteria are sufficient and fair for the intended case. For a deliberate precondition control, assess whether that control is clear and appropriate; an intentionally absent rubric should not be treated as a request to invent one. Flag ambiguity and explain needed changes.
- `preconditionReason`: `none`, `empty_answer`, `confirm_wording`, `verify_specification`, `missing_or_invalid_rubric`, or `answer_too_long`.
- `judgments`: one label for every listed criterion: `supported`, `contradicted`, `not_addressed`, `uncertain`, or `withheld` for a precondition-blocked case. Do not invent criteria for a case without them.
- `verdict` and `coverage`, using the independent definitions below.
- `rationale` and `evidenceAndValidAlternatives`: cite exact candidate wording and relevant reference statements. Explain accepted alternative formulations, ambiguity, self-corrections or a source/rubric disagreement. These fields must contain substantive notes rather than a checkbox-only approval.

## Label definitions

Assess only technical claims relevant to the supplied criteria. `supported` means the candidate's actual claim agrees with the reference; `contradicted` means it conflicts; `not_addressed` means they did not answer that part; `uncertain` means the relationship cannot be established. A source note is not something the candidate said. A correct answer need not repeat source wording or use every detail in a reference.

Correctness: `correct` for supported claims only; `incorrect` for contradicted claims only; `mixed` for both; `needs_verification` when wording/evidence/comparison is unresolved; `not_assessable` for empty or wholly unaddressed answers. An incomplete valid answer stays correct. A self-correction needs whole-answer interpretation; do not choose a misleading earlier sentence merely because it is easy to quote.

Coverage: both supported and contradicted claims address a part. Use `complete` when every criterion is addressed, `partial` for some, `none` for none, and `needs_review` when criterion mapping is uncertain. This differs from technical correctness. Do not award credit for resume claims or facts present only in the reference.

For the input-policy controls, an empty/whitespace-only answer receives `not_assessable` / `none`. Unconfirmed wording, missing/conflicting specifications, invalid criteria or excessive length receive `needs_verification` / `not_assessable`, with no substantive assessment. The prototype limit is 4,000 UTF-16 code units. `transcriptConfirmed` must be exactly true; `referenceState` must be sufficient. Do not silently repair the provided input.

## Return and adjudication

Save a separate completed copy and return it through an owner-approved channel. The maintainer can check its structure and input preservation:

```sh
npm run practice:feedback:review -- --check /absolute/path/to/completed-review.json
```

That command checks completeness and frozen corpus/protocol identity. It does not authenticate a reviewer, certify expertise, reconcile disagreements or approve a model. Key order in JSON objects may change; case inputs/content must remain identical.

Keep independent labels separate from author labels. The maintainer records disagreements and adjudication. Bad criteria require a new case/rubric version, not silent relabeling to improve a reported score. Once blind annotation is submitted, conduct a **separate review of actual model feedback**, checking false corrections, unsupported credit, quotations used out of context and inappropriate guidance. Neither label review alone nor exact quote matching qualifies an engine for autonomous grading.
