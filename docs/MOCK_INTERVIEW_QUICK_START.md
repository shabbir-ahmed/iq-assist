# Mock interview: resume to first question

The v0.28 interface uses **Mock interview → Upload resume → Start interview**. Internal Guided session/source/answer records are unchanged. **Question practice** opens the separate untimed workflow.

## Start

1. Open **Mock interview** and choose **Upload resume**. Use a searchable PDF or UTF-8 TXT, up to 10 MiB; PDFs are limited to 20 pages. Alternatively expand **Or paste resume text**.
2. Check the suggested projects, roles and skills. Uncheck unwanted details. Expand **Edit or check original** to correct a suggestion while retaining its exact quotation. You can add a detail or read the full extracted text. Suggestions are not verified CV understanding.
3. Press **Start interview**. This confirms your selected details, applies the saving choice and starts the timer. It starts no microphone or playback. Stop during this sequence invalidates the remaining actions; Start is never automatically retried.

**Interview options** is optional: experience level, available native English voices with explicit preview, and local saving. Saving starts off; enable it before Start to retain this interview in **History → Mock interviews**. Archives are local plaintext. The source CV file is not copied.

The current bank targets software engineering. Application code selects fixed source-bound prompts/clarifications from confirmed details. It does not research the CV online or generate technical claims about your experience. The finite bank may end before the 15-minute active-time limit.

## Answer

The active screen shows the current question, optional evidence, answer box and **Confirm and next**. Each new question receives focus and scrolls into view. One toolbar timer and **Pause / End / Stop** remain available across pages.

- Type, or explicitly press **Record answer**. Microphone answers follow **Record → Finish → Review → Confirm and next**. Apple's local English model needs permission and prepared assets; typed entry remains available.
- **Read question aloud** plays the displayed question. **Voice options** selects an installed English voice. Unavailable voices are explained rather than substituted. Playback completion and Resume never start recording.
- Finish moves keyboard focus to the editable review, whose counter includes recognized wording immediately. Capture errors also show typing/retry guidance beside the answer.
- Review recognition before confirming. Original text, candidate corrections and earlier attempts stay separate. Confirmed answers allow 4,000 UTF-16 units (the visible character counter uses this bound). Empty/over-limit errors appear by the field without advancing or truncating the draft.
- **Skip question** advances explicitly. **Keep attempt and try again**, when available, retains the earlier attempt under the existing attempt limit.
- **Pause** freezes time and cancels media. **Resume** starts no media. **End** finishes for review. **Stop** also interrupts pending work/media and freezes accepted wording. Neither confirms an unfinished draft.

## Review

End, Stop, expiry or question exhaustion shows answered/unfinished counts, active time used and saving status. Expand the detailed review for all questions, confirmed answers, originals/corrections/earlier attempts, source-labeled guidance and optional self-assessment. There is no automatic correctness, grammar or delivery score.

**Practice again with this resume** retains the profile and resets saving off. **Use a different resume** clears RAM setup/session and returns to upload. Saved archives remain separate; delete explicitly in History. Reopening is read-only and starts no media. See [history](GUIDED_HISTORY.md) and [review](GUIDED_POST_SESSION_REVIEW.md).

If import fails, paste recovery remains available. Cancellation retains ownership until helper cleanup completes. Failed import cannot replace an accepted CV. [PDF containment gates](PDF_PARSER_CONTAINMENT.md) remain open; this presentation change does not promote the sandbox prototype.

## Acceptance and test scope

Run `npm run typecheck`, `npm test`, `npm run package`, then `npm run qualify:mock-interview`. The packaged suite uses a synthetic PDF, isolated runtime and offline renderer. A loopback inspector substitutes chooser replies and window dimensions, without bypassing confirmation or Start. No microphone, playback or model preparation starts in this suite.

Nine groups require: visible upload-first action; real PDF compact selection with collapsed options and no premature session; combined Start preserving exact provenance/duplicate protection/one timer/focused question/uncovered playback; adjacent empty/over-limit errors with preserved draft; Next/Pause/Resume preserving focus/time/draft without input; 760×650/200% scrolling with visible Stop and no horizontal overflow; concise terminal review and reset consent; opt-in-only archive; failed-import recovery without source changes or media.

Eight deterministic presentation tests additionally cover acknowledged-state sequencing, Stop between confirmation/retention/Start, exact answer bounds and error redaction. Re-run relevant Guided/voice/microphone/history/review, import/security, Practice and menu/navigation suites. Legacy confirmation-only cases use `confirmReviewedSetup` through the documented bridge; the new suite exercises the actual combined UI. `IQA_SKIP_GUIDED_ACOUSTIC=1 npm run qualify:guided-microphone` explicitly skips actual-input trials while preserving injected lifecycle cases; record that scope.

Reports/screenshots are generated under ignored `qualification/local/mock-interview/<timestamp>/`; preserve failures. These checks and screenshot inspection do not establish candidate usefulness, physical VoiceOver, acoustic quality, automatic grading or a broad device matrix. A fresh first-time candidate usability session is the next product-validation step.

For real default-microphone/Apple local ASR, controlled permission-error recovery and saved-history/relaunch validation, run `npm run qualify:mock-interview-microphone` after packaging. It requires existing permission and prepared assets; absent prerequisites report BLOCKED rather than substituting recognition. See the [scope, acceptance and retained attempts](MOCK_INTERVIEW_MICROPHONE_VALIDATION.md).
