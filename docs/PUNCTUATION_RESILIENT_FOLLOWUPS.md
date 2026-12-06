# Punctuation-resilient short follow-ups

Policy v1 · 7 December 2026 · app v0.11.0

## Decision

Missing punctuation does not distinguish “Your role is” as a prompt from the same words as an unfinished statement. Both can occur after a recent question. The app therefore exposes bounded ambiguous wording as a **Possible follow-up** for explicit capture. It preserves the stable question card, source wording and uncertainty. It does not add automatic question cards for punctuation-free guesses.

The initial scope is the existing short interview noun slots (your role, responsibilities, contribution, approach, reasoning, experience, background; the outcome, result, trade-offs and alternatives), optionally ending in a copula, plus the short location fragment “you're/you are/you were from”. A final full stop or no punctuation is accepted for review. Complete assertions (“Your role is engineering”), arbitrary declaratives, quoted/reported text, ellipsis endings and group introductions are excluded. Existing explicit-question behavior remains separately governed by the context policy.

A review needs a fully finalized direct automatic anchor within the existing 15-second source-time limit and source-order proof. It is shown after a healthy quiet interval of at least 1.8 seconds, or after a finalized answer-like clause establishes a wording boundary. This is a lexical boundary cue, not speaker identification. A final unfinished prefix that continues with an unmarked completion is withdrawn conservatively; explicit repair phrases such as “I mean…” also withdraw it before an answer boundary. Identical ambiguous statements can still produce a review hint. Such false review suggestions must be reported separately from automatic false cards.

One review is retained for up to 30 seconds of advancing capture time after receipt, through a reply, until a new direct question/topic switch, expiry, dismissal, capture or session reset. Capturing selects the saved source slices rather than the later answer. It creates a **manual, provisional** card and cannot arm inferred context. Repeated capture of the same accepted ID is idempotent; stale IDs and actions after Stop are rejected. Stop preserves readable wording with actions disabled; late events cannot revive it. Review state and saved sources remain bounded.

## Validation contract

Document labeled prompts and matched incomplete-statement controls. Implementation-time authored cases are regressions, not independent accuracy evidence; freeze new independent labels before evaluating any generalization claim. Include identical-word pairs to expose irreducible ambiguity. Measure review recovery and false review hints independently from automatic question matching. Require zero new automatic cards on paired negative controls; do not hide review false alarms under that count. Verify completion/repair withdrawal, post-reply capture, expiry, order, drafts, clocks, source offsets, stale actions, dismissal, Stop/reset and unchanged earlier cards. Qualify actual capture/ASR plus UI capture/dismiss behavior, and repeat the relevant existing packaged question/rapid checks.

Previously recorded human ASR is regression evidence. No reference text or intent label enters production, and recognized words are not repaired. The app remains local/free. Broad accuracy or latency improvement needs fresh eligible human examples, matched controls and appropriate timing review.

## Implemented behavior and use

In **Live session**, a separate amber **Possible follow-up · check intent** panel preserves a settled, ambiguous phrase while the latest question card stays visible. Read the saved words and original transcript, then select **Capture this wording** or press **⌥⌘Enter** while the app has focus. The captured card is manual and provisional. **Dismiss** removes the suggestion. The ordinary **Capture now / ⌘Enter** remains available for current wording. Review actions are disabled after Stop.

## Regression evidence

Typechecking and the complete test suite passed with **214 JavaScript/TypeScript tests**. The new authored fixture has 32 labeled cases: 11 prompts and 21 statement/unfinished-statement controls. All 11 prompts exposed a review; **3/21 controls also exposed a review**, intentionally demonstrating the three identical-word ambiguous pairs. None of these 32 phrases created a new automatic card before explicit action. These counts describe authored policy regressions, not human precision/recall estimates.

The tests cover first-person reply boundaries, fragmented/unpunctuated slots, completion and repair withdrawal (including late finalization after display), source-offset reconstruction, same-source batches, absent/manual/expired anchors, stale IDs, idempotence, dismissal, Stop/reset, source snapshot isolation, accepted-card stability and controller wiring.

On the previously reviewed human-ASR smoke report, v0.10 retained no card or recovery hint for “Your role is.”. The v0.11 saved-final-chunk replay exposes the exact words for review, and explicit acceptance creates a manual provisional card from the original ASR slices after the reply. **Automatic matching remains 0/1; explicit recovery is 1/1.** This is recovery of a known miss, not an automatic-recognition accuracy improvement.

On all 20 saved human-ASR trials from the prior validation, automatic matching is unchanged at **4/10 source-question trials**, with **0/10 selected statement-target contamination** in both rule versions. The final snapshot has no additional retained reviews in those recordings. The replay feeds stored finalized chunks and a simulated final quiet interval; it does not replay actual RMS/arrival history, count every transient hint, or measure UI latency.

Local regression evidence:

- `qualification/local/punctuation-followups/human-missing-punctuation-replay/report.json`
- `qualification/local/punctuation-followups/human-context-replay/report.json`

The baseline is commit `c16c08247b061b0434ed72905a33ddf11b43a2c9`. Input, baseline and current classifier hashes are retained. References are evaluated outside the app; no reference label or expected correction enters production.

## Packaged qualification

The actual local-speech test captures a selected generated-audio process, uses Apple on-device ASR, and exercises the React UI without expected transcript injection. It passed five checks on v0.11:

1. Punctuation-free wording remains separate from the stable question card and is retained after the reply; a 760×650 layout has no horizontal overflow.
2. **⌥⌘Enter** captures the saved wording rather than the later answer, with original source slices, manual/provisional status and idempotent accepted IDs.
3. Dismissal removes the hint and rejects stale capture IDs.
4. A complete matched statement produces neither a review nor an automatic question card.
5. Stop releases capture, freezes question/review state, and rejects late capture actions.

Passing report: `qualification/local/punctuation-followups/packaged-2026-12-06T20-46-17-185Z.json`. The screenshot of the earlier run was visually inspected at 760×650. The earlier report (`packaged-2026-12-06T20-43-13-355Z.json`) is retained as **FAIL**: its first three UI checks passed, but a literal wait for “cache” timed out after ASR recognized “cash”. The harness now waits for a completed “Your approach uses …” assertion, independently of the noun. The recognized word is not corrected; this change does not repair transcription fidelity.

Existing explicit-contextual, rapid-conversation and multipart/manual-capture packaged checks passed on v0.11. All four native meter/ring/concurrency/source-discovery/invalid-Start check groups passed. Final reports:

- `qualification/local/context-prompts/packaged-2026-12-06T20-47-01-861Z.json`
- `qualification/local/rapid-2026-12-06T20-47-34-415Z.json`
- `qualification/local/questions-2026-12-06T20-48-39-730Z.json`

All four passing packaged reports are audited against the final app artifact hashes. The original v0.10 benchmark manifest is retained unchanged; new context-ASR selections derive the current package version when freezing a new artifact. Repeating the old source selection remains regression evidence.

## Reproduction

Use the project Node version on a supported Mac with the free local English model installed. No paid service or API key is required.

```sh
npm run typecheck
npm test
npm run package
npm run qualify:followup-review
npm run qualify:context
npm run qualify:rapid
npm run qualify:questions
npm run test:native
```

With the prior ignored local human-ASR report available:

```sh
npm run evaluate:followup-recovery -- \
  --input qualification/local/context-asr/runner-smoke/report.json \
  --baseline-ref c16c08247b061b0434ed72905a33ddf11b43a2c9 \
  --out qualification/local/punctuation-followups/reproduction
```

A fresh clone does not contain local source audio or reports. Follow [human-ASR validation](CONTEXT_ASR_VALIDATION.md) to generate separate recordings with appropriate frozen manifests. Reusing reviewed recordings is regression evidence, not a new held-out sample.

## Limits and next work

This milestone adds source-bound recovery for missing punctuation. It does not establish automatic intent for ambiguous words. Ordinary unfinished statements with the same lexical/context cues can generate review hints, and user acceptance can still be mistaken; the wording and uncertainty remain visible. No broad human accuracy, false-hint rate, physical visibility or latency improvement is qualified. Next measure review usefulness and false hints on new policy-eligible human follow-ups and closely matched unfinished statements, including post-reply capture and late completion. Preserve the identical-word ambiguity controls.
