# Guided post-session review

**Current interface (v0.27):** open **Mock interview**. Upload/paste your resume, check the compact selected details and press **Start interview** to confirm and start in one action. Voice/saving controls are inside optional **Interview options**; active sessions keep one toolbar timer and Pause/End/Stop. Detailed review is expandable. See the [current quick-start guide](MOCK_INTERVIEW_QUICK_START.md); the contracts and source/media protections below still apply.

Implemented in **0.23.0 (build 27)** · 23 December 2026 · macOS development prototype.

## Candidate instructions

1. Confirm your CV in **Guided interview**. To keep the interview and later reflections, choose **Save this interview on this Mac** before Start. Saving remains off by default; an unsaved review stays in memory only.
2. Answer by typing or explicit **Record → Finish → Review → Confirm**. Correct recognition before confirming. Confirmation records your intended wording; it is not a correctness judgment. **Keep attempt and start another** preserves previous wording and microphone source.
3. **End**, **Stop**, or let the session expire. **Post-session review** lists each question, its original evidence, confirmed answer or unfinished draft, original recognized wording, corrections and earlier attempts. Skipped and unfinished answers are identified explicitly.
4. Under **What the question requested**, compare the listed parts with your answer. Expand **Reference notes and guidance** for the author's outline and any technical source notes. Criteria describe requested coverage; they do not decide whether an answer is correct.
5. For a confirmed answer, optionally choose **Not reviewed**, **I covered this**, **Needs work**, or **Unsure** for each part. Add a personal note. To attach evidence, select exact words in the confirmed-answer box, then choose **Use selected confirmed words** for that criterion. Select the full wording you intend, including negation and qualifications.
6. Choose **Apply my self-assessment** for that question. Changes before Apply are local form drafts. Applying records your reflection in the current session; persistence follows its original saving choice and visible storage status. It does not change your answer. Unapplied edits in other questions remain available while you review this session.
7. With saving enabled and successful, reopen through **History → Guided**. Saved interviews are read-only and start no media, timer or resumed session. Current terminal-session reflections can be edited until cleared or replaced; reopened archives cannot. Use the existing named deletion confirmation to remove an entire saved interview.

No assessment is prefilled. A skipped/unconfirmed answer has no confirmed wording to assess, so it displays criteria and guidance without an assessment form. New interview, Clear and relaunch reset saving to off. Clearing memory is separate from archive deletion. New interview/Clear/quit discards unapplied form edits; saving pending or failed does not promise a complete archive.

## Criteria and source guidance

All criteria and guidance are **author drafts, with independent content review pending**. Candidate choices and notes are labeled **candidate-authored**, not model scores. There is no aggregate score, generated model correction, automatic correctness check, grammar grade, delivery grade, speaker rating or online CV research. The UI does not infer personal ability from missing wording, a skip or uncertainty.

The fixed bank covers all 18 current planner prompts, including clarifications. Selection requires both the known template ID and the exact posed question. Unknown or mismatched content abstains with an unavailable message; original questions and wording remain visible. Criteria quote exact spans of the posed question, preserving qualifications such as “if any.” The question-derived outline is labeled separately from technical reference notes. CV evidence identifies why a question was posed; it is not proof that a personal claim is true.

Technical notes are fixed author paraphrases, checked on **23 December 2026**, with visible publisher, version, date and URL:

| Question | Reference | Bounded scope |
| --- | --- | --- |
| JavaScript object declared with `const` | [MDN: const](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Statements/const) | Binding reassignment and referenced-object property changes |
| JavaScript `Promise.all` | [MDN: Promise.all](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise/all) | Result ordering and rejection; rejection does not itself stop other operations |
| Web API `AbortController` | [MDN: AbortController](https://developer.mozilla.org/en-US/docs/Web/API/AbortController), [MDN: AbortSignal](https://developer.mozilla.org/en-US/docs/Web/API/AbortSignal) | Supported operations and APIs that accept/handle a signal |

These notes do not establish an exhaustive rubric or verify a candidate's explanation. Independent technical/usefulness review is still required. No public source is fetched automatically. Only an explicit reference click opens a fixed allowlisted URL in the browser; interview text is not placed in that URL. Browser network access is separate from local interview processing.

## State, integrity and local storage

`src/guided-review.ts` contains `guided-review-v1` content, the fixed reference allowlist and strict assessment validators. Application code attaches review content when a question is posed. It never selects guidance by grading answer keywords or trusting instructions embedded in a CV/answer. Posed planner questions and evidence are unchanged.

`self-assess` is a terminal-session-only main-process command. It validates the current setup/epoch/session/revision and latest turn/attempt, then separately binds the requested review turn, immutable confirmed-answer ID/revision, content version and previous assessment revision. Active/paused, stale, cross-answer and unknown-field requests fail. The only changes are candidate assessment metadata and session revision; confirmed words, microphone segments, attempts, planner history, timer/phase and media are untouched. Assessment does not acquire/start a microphone, voice or model.

Each criterion has exactly one candidate choice, a note of at most 1,000 UTF-16 units and an optional exact confirmed-answer excerpt of at most 4,000 units. Exact start/end offsets and quotation must agree; broken Unicode surrogates, substituted recognition text and automatic-score fields are rejected. At most 64 applications are accepted per question. The latest assessment revision is retained; this is not an audit history of all assessment revisions. Earlier **answer attempts** remain separate and intact.

New optional Guided archives use **schema 2** and include each question's content snapshot and latest applied reflection. Existing private namespace, coalesced/synced journal, atomic compaction, bounded reads and explicit deletion/recovery behavior remain as described in [Guided history](GUIDED_HISTORY.md). Full CV files/unselected previews and audio are not copied. Files remain local plaintext.

Strict **schema 1** archives remain readable without migration. Their review aids are reconstructed from the original exact question and clearly labeled as not recorded with that older interview. No historical reflection is invented and the archive bytes remain unchanged. Invalid/tampered content is rejected rather than silently replaced. Future content changes must retain version-aware readers for saved content; do not rewrite this version's bank in place. Schema validation is not authentication against the owner editing plaintext.

History shows the **last saved snapshot**. An ended phase does not prove that every later reflection was saved. Unflushed edits can be lost after interruption or a write error; current errors remain visible and RAM review/Stop continue to work. Torn journals recover only complete validated snapshots. Deleting the current archive prevents later reflections from recreating it. Reopening never creates an editable live session.

## End-to-end acceptance requirements

| ID | Required behavior | Verification |
| --- | --- | --- |
| GR-01/02 | Opening starts no media/reference/saving; active/paused review unavailable; opt-out assessment creates no archive | Unit/controller and packaged UI/IPC |
| GR-03 | Every posed question has criteria; exact evidence/confirmed wording/originals/corrections/retakes survive; skipped/unfinished remain unassessed | Bank coverage, source tests and packaged injected microphone protocol |
| GR-04 | Coverage and technical guidance have distinct exact sources/version/draft labels; only explicit fixed-reference opening | Unit content/allowlist and packaged click/blocked-URL checks |
| GR-05 | Choices, notes and exact Unicode/negation excerpts apply per question without changing sources/media; other form drafts survive | Unit equality and packaged forms, escaped-text and dispatch checks |
| GR-06 | Stale/invalid/cross-answer/score/incorrect-quote actions reject | Unit and packaged public IPC |
| GR-07/09 | Opt-in snapshots retain content/reflections and reopen/relaunch read-only; no input, media, mutation or renewed consent | Unit compaction/recovery plus packaged exact state/file hashes |
| GR-08 | Legacy archives reconstruct explicitly labeled aids without rewriting bytes or inventing reflections | Strict schema tests and packaged legacy fixture |
| GR-10 | Named deletion removes only the selected interview and all its review data | Existing durable deletion tests plus packaged UI/filesystem |
| GR-11 | Storage access failure preserves RAM reflection/Stop, warns about incomplete saving and does not invent saved content | Unit failure path and real packaged permission-mode failure |
| GR-12 | Review and Apply remain reachable at 760×650/200% without horizontal overflow | Native bounds/layout checks and screenshot inspection |
| GR-13 | Owner-only managed files exclude full/unselected CV/audio; Meeting/manual Practice stores stay separate | Unit schemas and packaged private-file scan |

Reproduce with the supported Node/macOS toolchain:

```sh
npm run typecheck
npm test
npm run package
npm run test:native
npm run qualify:guided-review
```

Use existing Guided setup/history/voice/microphone, Practice/history, menu/navigation and Compact regressions after shared UI/IPC changes. Run relevant question/rapid qualification if turn generation/extraction changes. Preserve failures and artifact/source hashes, and keep synthetic private-runtime evidence out of Git.

The review runner operates the packaged app through renderer CDP/public IPC in an isolated runtime, with renderer networking disabled. Its loopback main debugger injects microphone protocol/children and intercepts explicit browser-reference dispatch. It opens no actual microphone and performs no model request. Native permission/device/ASR fidelity and voice behavior are separate existing qualification scopes. Injected media observations are not human speech or microphone-quality evidence.

## Qualification limits

See [current project status](../PROJECT_STATUS.md) for final checks, local reports and retained failed attempts. Ignored reports are machine-specific and absent from a fresh clone. Automatic correctness, grammar and delivery grading remain pending qualification. Independent content/feedback review, physical VoiceOver/keyboard and participant usefulness, actual disk-full/host power-loss, secure erasure/OS backups, real-time 15-minute soak and distribution remain separate gates. Owner-deferred human recordings remain deferred.
