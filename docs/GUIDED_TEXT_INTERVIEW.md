# Guided text interview

**Current interface (v0.27):** open **Mock interview**. Upload/paste your resume, check the compact selected details and press **Start interview** to confirm and start in one action. Voice/saving controls are inside optional **Interview options**; active sessions keep one toolbar timer and Pause/End/Stop. Detailed review is expandable. See the [current quick-start guide](MOCK_INTERVIEW_QUICK_START.md); the contracts and source/media protections below still apply.

**Saving update (0.22.0):** [Optional Guided saving/history](GUIDED_HISTORY.md) is available before Start. Earlier RAM-only descriptions below apply when saving is off; saved records reopen read-only without media.

Coordinator introduced in **0.19.0 (build 22)**. Current **0.21.0 (build 24)** includes [explicit local question playback](GUIDED_QUESTION_PLAYBACK.md) and [microphone answers](GUIDED_MICROPHONE_ANSWERS.md). Development prototype.

The **Guided interview** sidebar page provides CV confirmation and a timed, text-first session. The existing **Practice interview** page remains available for manual review, microphone answers and optional Practice history. Their profiles and sessions are separate.

## Candidate journey

1. Open **Guided interview**. This opens setup without starting a timer or media.
2. Choose **Import CV or resume…** for a local PDF or UTF-8 TXT. Alternatively, expand **Paste text or add facts instead**, paste CV text (or leave it blank for manual facts) and choose **Review pasted text / manual facts**.
3. Review the proposed role, skill and project excerpts on the same screen. Uncheck unwanted lines, adjust their type and wording, and add missing facts manually. Expand the full source preview to check extraction order. The current role scope is software engineering. Experience level is recorded as your selection; it is not a validated difficulty calibration.
4. Choose **Confirm selected profile**. This confirms only your selected facts. It does not establish that a personal claim is true. Nothing starts automatically.
5. Choose **Start 15-minute interview**. Read the question, expand **Why this question?** for evidence, and type an answer. **Confirm answer and continue** marks your intended wording and poses the next supported question or clarification. For microphone answers, choose Record → Finish, Review/correct the original wording, then explicitly Confirm. **Skip question** leaves the answer unconfirmed and advances.
6. **Pause** freezes the clock and editing while retaining the current question and accepted draft. **Resume** continues that question with the remaining budget. Navigation leaves the timer and session controls visible.
7. **End** finishes explicitly. **Stop**, including native **Session → Stop / ⌘⇧S**, interrupts terminally. Neither action confirms a draft. At the time limit the session expires. Review the in-memory summary of posed questions, confirmed answers, skipped questions and unfinished drafts.
8. **New interview with this profile** clears the previous summary and allows a fresh Start. **Clear guided profile and session** removes guided data from memory. Quitting also discards it.

A session has a **15-minute active-time maximum**, including reading, optional question playback and typing. Paused time is excluded. The finite question bank can run out earlier; it then ends with an explicit reason. It does not manufacture questions to fill the clock. There is a 24-question ceiling.

## Source and privacy behavior

The importer reuses the bounded native PDFKit/UTF-8 parser: 10 MiB, 20 PDF pages and 30,000 UTF-16 units. Scanned/image-only, encrypted, malformed, excessive or unsupported files can fail visibly; paste/manual entry remains available. Selection/parser cancellation does not confirm facts. See [resume import](RESUME_IMPORT.md) for parser limitations and physical-picker gates.

Suggestions use transparent line heuristics. They are not semantic CV analysis or online research. Contact-labeled lines, email/URL-containing lines and phone-looking lines are omitted from suggestions; this is not comprehensive personal-data redaction. Inspect every included excerpt. Unknown layouts may produce no suggestions or inaccurate classifications. Up to 20 facts can be confirmed; each fact is at most 500 units.

Edited confirmed wording and the exact original source span remain separate. Imported source metadata includes the document basename, hash, parser and byte/page metadata. Candidate-added facts have no fabricated CV excerpt. The confirmed main-process profile retains only selected facts and their needed excerpts/provenance, not the entire extracted CV. A source preview can remain in renderer memory until cleared or quit. The original file is read only. Guided sessions do not create History archives or save raw audio, CV copies or answer files. Existing meeting and manual Practice saving settings do not save guided sessions.

Questions come from the [constrained planner](GUIDED_QUESTION_PLANNER.md), using fixed author-draft templates. Each displayed plan carries a snapshot of confirmed facts and any exact confirmed answer evidence. Unknown, negated or missing information requests clarification rather than asserting an outcome. Attribution is not an external fact check or technical correctness assessment. There is no local-model call, web request, automatic microphone recording, scoring or generated solution. Optional explicit native voice playback is available in v0.20.0; it reads only the displayed question.

## Coordinator contract

`src/guided-interview.ts` owns setup/session IDs, revision/epoch, confirmed profile snapshots, plan claims, answer drafts and the monotonic deadline. `src/guided-profile.ts` derives source suggestions; `src/ui/GuidedInterview.tsx` renders the journey. Preload exposes fixed trusted-window IPC methods. The renderer cannot supply an authoritative plan or a native file path.

Confirmation consumes only the current trusted import result and binding. Profile edits preserve original quotes. Start requires explicit confirmation, no earlier session summary and exclusive session ownership. The main process recomputes a plan, validates it, claims its key and publishes it synchronously without an intervening await. Duplicate/stale submissions cannot pose a second question. One follow-up per opening can use a confirmed answer before another source-supported opening is selected.

Drafts use increasing sequence numbers and are limited to 16,000 units. Confirmed answers are nonblank and at most 4,000 units; shortening is the candidate's decision. Pause/End/Stop/expiry preserve the last main-accepted draft; unsent or late renderer edits are not silently accepted. Epoch, session, setup, turn and session-revision checks reject stale commands. Expiry is checked on actions as well as the timer callback, so a blocked callback cannot extend the deadline or accept an expired Submit.

Active **and paused** sessions retain ownership. Meeting Start, manual Practice, microphone recording, source selection, Compact, test playback, asset setup and competing imports are blocked. Conversely, active/pending meeting/manual/media/storage work blocks guided Start. Global Stop, sleep/lock interruption, renderer failure and quit invalidate work; resume after these terminal events requires a new session. Guided import has its own cancellation/binding so it cannot replace the manual Practice profile. Read-only history navigation remains available.

## Validation and reproduction

```sh
npm run check
npm run package
npm run qualify:guided
```

The guided runner operates on the packaged macOS app with synthetic data, an isolated runtime and an offline renderer. A loopback debugger substitutes native chooser replies, exercises the real parser and native menu callback, and advances the main monotonic clock for expiry. It introduces no production test IPC. Reports and screenshots are written under ignored `qualification/local/guided-text/<run>/`.

Required controller regressions cover exact Unicode/CRLF provenance, edited/original separation, no-source manual facts, Start ownership, paused-time accounting, draft ordering/bounds, atomic question claims, stale/duplicate Submit, frozen End/Stop, absolute expiry before queued actions, fresh-session isolation, finite-bank exhaustion, the turn cap and canceled/stale import consumption.

Required packaged checks cover setup without media, PDF/TXT preview and confirmation, canceled/failed import fallback, source/evidence display, mutual ownership refusal, navigation and draft preservation, active versus paused timer behavior, native Stop, expiry without automatic confirmation, pending import invalidation, 760×650 at actual 200% zoom and no guided persistence after relaunch. Existing manual Practice/import/history/navigation/menu/Compact/meeting regressions must remain passing.

Current run results and exact local evidence paths are recorded in [project status](../PROJECT_STATUS.md). Local reports are machine-specific and absent from a fresh clone. A passing accelerated expiry test does not establish a real-time 15-minute wall-clock soak, hardware paint timing, physical keyboard/VoiceOver usability, participant usefulness or broad real-CV coverage. Physical picker/prompt, device/lock/sleep and distribution qualification remain separate gates. The owner-deferred human recording and independent review studies remain deferred.

## Next development slice

Explicit local question playback and microphone answers are implemented. Next, add opt-in guided saving/history with exact original/corrected source snapshots and read-only reopening. Playback completion and Resume never start recording. Natural voice quality, Arabic-accented English, feedback accuracy and grammar/delivery scoring require separate evidence and product work.
