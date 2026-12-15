# Practice interview acceptance criteria

Specification v1 · **15 December 2026** · [P1 execution and remaining coverage](PRACTICE_P1.md#acceptance-coverage-and-remaining-gates) are recorded separately. P2/P3 scenarios and independent content/usability gates remain pending; this table specifies required outcomes, not blanket passes.

This is the testable companion to the [review-controlled workflow](PRACTICE_WORKFLOW.md). It qualifies the declared Practice scope separately from live meetings and the earlier model benchmarks. Passing deterministic checks cannot complete independent content review, human usability or platform qualification. Existing experimental model labels are not product feedback.

## 1. Test setup and evidence

Use synthetic resumes/answers, licensed source material and consented speech fixtures. Run destructive and storage-fault checks in an isolated qualification app-data root with seeded synthetic archives; never use the owner’s real resume or history. Never require a candidate's actual private resume or interview to test the feature. Pin app/helper artifacts, OS/chip, bank/profile/source revisions, recognition mode/assets, permissions and relevant input-device setup. Test supported text and speech paths separately; missing assets/permissions are failure-state cases, not passing speech results.

Prepare these fixture groups before implementation qualification:

| Group | Required cases |
|---|---|
| Resume import | Searchable PDF, UTF-8 TXT and pasted text; manual facts; Unicode/ligatures; missing or reordered extraction; scanned/locked/corrupt/unsupported files; exact size/page/text limits and one unit over each; cancellation and stale parser completion |
| Profile/grounding | Confirmed, draft, excluded and candidate-added facts; corrected names/dates/metrics; no facts; unsupported topic; replacement/import revision; malicious instruction/markup text; no remaining eligible questions |
| Question/source content | Technical and behavioral templates, multipart prompts, alternative valid answers, explicit assumptions, missing/withdrawn/outdated references, author-draft versus reviewed status, hypothetical help and version changes |
| Answer review | Typed and spoken answers; changing interim text; unfinished tail; empty answer and skip; negation/numbers/technical terms; Unicode/duplicate excerpts; overlength submission; retry; post-confirmation edits |
| Help/assessment | Every help level, help before answering and during recording, repeated attempts after guidance, candidate choices/notes/excerpts, unfinished or old-revision assessments |
| Lifecycle/storage | Pending and active media, denied/revoked permissions, device/asset failure, lock/sleep/quit, late/out-of-order results, profile/session opt-in combinations, disk/write failure, crash recovery, deletion and mode isolation |

For every scenario retain the test ID, setup, steps, expected and actual outcomes, artifacts/fixture hashes, relevant revisions, timestamps and a report/screenshot reference. Record pass, fail, blocked or not run. Preserve initial failures and identify a retry separately. Content-bearing evidence must be synthetic or appropriately consented/licensed and kept outside Git where needed.

## 2. Functional end-to-end scenarios

P1/P2/P3 refer to the workflow's delivery slices. Every scenario remains required for full proposed v1 unless explicitly scoped to optional speech. “No inference” includes absence of calls to the experimental semantic comparison engines.

| Test ID | Requirements / slice | Given / action | Required observable outcome |
|---|---|---|---|
| PA-01 | PR-01, PR-05, PR-11 / P1,P3 | Open Practice while stopped, then while a meeting owns capture. Attempt both mode starts. | Opening/navigation never starts media. Practice setup remains readable; starting the competing session is refused with a path to the existing Stop action. Stopping one mode never silently starts the other. No transcript or archive mixes modes. |
| PA-02 | PR-02, PR-03 / P1,P2 | Paste text or enter facts; separately import supported PDF/TXT fixtures. | Source text and proposed facts are separate; selected facts can be corrected, removed and explicitly confirmed. Import is local and leaves the user-owned file unchanged. Contact information is not sent into question context by default. |
| PA-03 | PR-02, PR-11 / P2 | Use unsupported, scanned, password-protected, corrupt and over-limit inputs; Cancel or time out parsing; return a late success. | Specific failure/cancel status and paste/manual recovery are available. No silent OCR/cloud fallback, executable content, truncation-as-success or late profile replacement. Original file and previously confirmed profile remain intact. |
| PA-04 | PR-03, PR-04 / P1,P2 | Keep a fact draft/excluded; correct another; add a manual fact; confirm a selection; replace the resume. | Only the explicitly confirmed set becomes grounding. UI labels candidate-added/edited provenance and **Confirmed by you**. Replacement requires confirmation. Draft/excluded facts and earlier answers cannot leak into a new question. |
| PA-05 | PR-03, PR-04, PR-11 / P1 | Edit a confirmed profile after a question preview; separately after a question is posed. Return stale preview callbacks. | An unposed preview is invalidated/regenerated against the new revision. A posed question retains its exact old text and grounding snapshot; later questions use the updated profile. No callback silently changes a question being answered. Profile editing is unavailable while recording. |
| PA-06 | PR-03, PR-04, PR-12 / P1 | Start with confirmed project/skill facts, then with no confirmed facts or an unsupported/exhausted topic. | Exactly one eligible template question is shown with requested parts and **Why this question?** links. No inferred team, metric, success or technology is asserted. No-fact/unsupported/exhausted states offer explicit context/topic/general-bank choices rather than fabricated resume grounding. |
| PA-07 | PR-04, PR-05, PR-11 / P1,P3 | Read a question; wait in silence; request playback; press Next or Stop during delayed playback/preparation. | No automatic recording, next question or hidden grading begins. Next requires candidate action. Playback is explicit/local and mutually exclusive with microphone capture. Late playback cannot restart after Stop; meeting Compact cannot mislabel an old card as Practice. |
| PA-08 | PR-05, PR-11, PR-12 / P3 | Press Record with grant, denial, unavailable assets/input and device loss; then choose typed entry. | Microphone is opened only after explicit Record and normal permission handling. Recording/Stop are persistent. Practice opens no system-audio/process tap. Failure preserves the draft and allows explicit typed entry or fresh Record; no automatic source substitution/restart. Microphone-source labels do not claim speaker identity. |
| PA-09 | PR-05, PR-06, PR-11 / P3 | Feed interim revisions/finals, then Finish answer; repeat using immediate Stop, recording limit, lock/sleep and helper failure. | Finish stops input and completes bounded finalization before review; unresolved tail stays unfinished. Stop/interruption freezes available text immediately and rejects new content. Limits/failures are visible; accepted wording stays reviewable. No media resumes without a fresh explicit action. |
| PA-10 | PR-06 / P1,P3 | Review typed/spoken originals containing “not,” numbers, technical names and Unicode. Correct them and confirm; deliver another ASR final. | Original and edited wording remain separate and exactly attributable. Confirmation creates the current answer revision; late ASR cannot overwrite it. Empty submission is blocked with an accessible explanation; Skip records skipped without an invented answer or an incorrect verdict. |
| PA-11 | PR-06, PR-07, PR-09, PR-11 / P1 | Confirm an answer, select excerpts and assess it, then edit/confirm a new revision while old review work returns. | Active excerpts/answer-specific review/self-assessment tied to the old revision become out of date. New content uses the new revision only. Source slices must match exactly; invalid/normalized/fragment-substituted spans are rejected, not silently repaired. Old attributable records are not relabeled as new. |
| PA-12 | PR-06, PR-07 / P1 | Open review before confirmation, after confirmation, and with an empty or unfinished answer. | Reference-level help remains optional. Answer-derived review uses only the explicitly confirmed answer; no experimental comparison is invoked. Unconfirmed recognition is never presented as the confirmed answer; reference passages/resume facts never masquerade as candidate answer text. No automatic correct/incorrect/coverage verdict is produced. |
| PA-13 | PR-07, PR-12 / P1 | Open technical and behavioral guidance with valid, missing, withdrawn, draft or incompatible references. | Notes identify assigned source/version, excerpt versus authored explanation, applicability and review status. Missing/ineligible guidance has a visible no-guidance state. Behavioral advice requests personal details or uses labeled hypothetical structure; no invented outcome or authoritative unsupported solution is displayed. |
| PA-14 | PR-04, PR-07, PR-11 / P1,P2 | Offer a bank update during a turn; replay old history after a source is withdrawn/outdated. | Active content stays pinned until the session stops. Future sessions use the new bank. History keeps the exact original question/answer/source attribution and exposes changed source status; withdrawn advice is not presented as current or silently rewritten. |
| PA-15 | PR-08 / P1,P3 | Reveal each help level before/after an answer and during microphone recording; hide/reopen it. | Only explicit reveals expose help. Assistance ID/level/time and attempt/revision are recorded. Text help may appear during recording, but speech does not overlap capture or restart it. Hiding help does not erase the assistance event. An example stays hypothetical and never overwrites the candidate answer. |
| PA-16 | PR-08, PR-09 / P1 | Make manual per-part selections/notes; leave parts unreviewed; retry the same question after help. | Choices start **Not reviewed** and are candidate-authored. No automatic checkmark, grade, readiness/accuracy percentage or AI assessment is prefilled. Retry creates a new attempt; prior help produces **Repeat after guidance** attribution. Old ratings do not silently become new ratings. |
| PA-17 | PR-09 / P1 | End with answered, skipped, hinted and unreviewed turns. | Summary shows exact questions/confirmed answers, candidate choices, notes and help history. Skips/uncertainty remain distinct. No arbitrary composite score or model-certified improvement is computed. End stops work and leaves a readable in-memory summary. |
| PA-18 | PR-10 / P2 | Exercise all four profile/session-saving opt-in combinations; end, clear and relaunch. | Default creates no app-managed persistent resume/answer content. Profile-only saves confirmed facts/excerpts only. Session saving includes disclosed used-profile snapshots even if reusable-profile saving is off. No original PDF/raw audio is saved. Clear draft leaves opted-in archives and meeting records intact; unsaved session content is not restored after relaunch. |
| PA-19 | PR-10, PR-11 / P2 | Save/reopen Practice; introduce write failure, torn journal, crash, symlink/special-file path and an active-session deletion attempt. | Typed Practice records remain isolated from meeting journals. Private file/ID checks apply; no arbitrary path or blocking special-file access. Save failure is visible/incomplete and never disables Stop. Recovery retains accepted complete records and interruption status, does not fabricate finals, and never resumes capture. Active deletion is refused until stopped. |
| PA-20 | PR-10, PR-11 / P2 | Delete a stopped Practice session; delete a remembered profile alone and with explicitly selected linked sessions. Return late callbacks. | Confirmation names the selected scope/count. Session-only deletion affects that practice record. Profile-only deletion clearly leaves prior snapshots; combined deletion removes listed managed records. Meetings/user-owned resume files remain untouched. Late work cannot recreate deleted material. |
| PA-21 | PR-01, PR-11 / P1,P2,P3 | Burst Next/Retry/Record; navigate; Stop pending starts; swap session/attempt/profile/bank/answer revisions; return results out of order. | Only the current expected state/revision can accept a result. Stop is reachable and prevents further dispatch/publication. No queued stale question, parser, recognition or guidance result can replace current content or open media. A new session never inherits old answer context. |
| PA-22 | PR-02, PR-04, PR-07, PR-10 / P1,P2 | Put instructions, markup and fake source claims inside resume/answer text; inspect IPC, logs and storage. | Text is data, not commands/executable markup or an authoritative source. No tool action, secret lookup, model grading call or background source fetch is triggered. Content-bearing diagnostics are off; exported qualification evidence uses synthetic/consented data. |
| PA-23 | PR-05, PR-07, PR-12 / P1,P3 | Disable network after bank/assets are prepared; make an optional voice/model unavailable. | The typed question/review/help/self-assessment flow remains usable offline. Missing optional speech has an explicit text path. No paid provider, cloud fallback, background webpage fetch or silent model download occurs. External source opening requires candidate action. |
| PA-24 | PR-05, PR-06, PR-12 / P1,P2,P3 | Use keyboard and VoiceOver through import, confirmation, hints, correction, self-assessment, Stop and deletion; repeat at 760×650 and 200% zoom. | Focus order/labels/state changes are understandable; originals, confirmed answers and hypothetical help are distinguishable without color. Primary controls remain reachable by scrolling/layout. Modals restore focus; Stop and cancellation do not depend on pointer precision or reading a spinner. |
| PA-25 | PR-02, PR-05, PR-06, PR-11, PR-12 / P1,P2,P3 | Exercise exact bounds and one unit over them; measure render/Stop/finalization timings with late callbacks and large drafts. | Bounds and incomplete status follow the declared rules. No silently shortened success. Requested control/timing targets are measured on supported artifacts with misses/failures retained; overflows do not freeze Stop or corrupt originals. |
| PA-26 | PR-01–PR-12 / P1,P2,P3 | Complete the scripted journey: confirm profile → question → answer → correction/confirmation → hint/reference → self-assessment → retry → next → end; repeat with saving, speech and interruptions as applicable. | Artifacts trace every displayed question, fact, source, original/corrected answer, hint and assessment to its correct revision/attempt/session. Storage/media state agrees with visible controls. No candidate-facing automatic correctness verdict appears. Only implemented slices can be marked passed. |

## 3. Proposed operational targets

These are design acceptance targets, not measurements or vendor promises. Validate on a declared Apple silicon/macOS configuration; unsupported configurations remain unqualified.

| Measure | Proposed gate / measurement rule |
|---|---|
| No unintended operation | Zero pre-action microphone/playback, meeting-output capture in Practice, hidden grading calls, content egress or default persistent content in the controlled matrix |
| Stop | Within 500 ms of the explicit/global Stop, accept no new media frames/content dispatch for that operation; all late callbacks remain unable to publish or restart it |
| Local question availability | With bank/profile prepared, next eligible template question readable within 500 ms at p95 across at least 30 measured transitions; report unavailable questions, misses and failures separately |
| Resume bounds | ≤10 MiB file, ≤20 PDF pages and ≤30,000 UTF-16 code units; exact and one-over cases for each; parsing stops or enters a recoverable timeout state by 10 seconds |
| Submitted answer bounds | ≤4,000 UTF-16 code units; microphone stops at five minutes with visible limit/incomplete state. Accepted original wording remains reviewable; the candidate shortens the confirmed submission |
| Finish finalization | Review available within two seconds after input stops, preserving an unfinished flag where recognition did not finalize; this is not a guarantee that every word is recognized |
| Revision integrity | Zero stale publications, cross-mode/context contamination, implicit confirmation or lost/rewritten accepted originals across deterministic reorder/cancellation fixtures |
| Local archive integrity | Every accepted persisted record reconstructs its exact revision/attribution or reports interruption/save error; default stores no content; deletion matches explicit scope |
| Accessibility | All primary actions keyboard/VoiceOver accessible at declared size/zoom; exact tested screen/voice settings and unresolved cases recorded |

Already accepted archive writes may drain after Stop; they cannot introduce newly recognized wording or resume capture.

Question timing is UI readability/render-opportunity timing, not a claim about physical screen paint. Separate ASR fidelity, source offsets and confirmed candidate intent. Do not infer technical correctness from transcript agreement, quote provenance, UI completion or a candidate's self-rating.

## 4. Independent content and usability gates

These gates are **pending**. Preparing this specification does not restart the owner-deferred independent review or human recording study.

Before a public Practice pilot, an independent technical reviewer checks every offered template/reference/hint/example in the declared bank version for source consistency, applicability, valid alternatives, unsupported assumptions and fabricated personal claims. Keep author labels separate from independent annotations, disclose reviewer identity/expertise, retain disagreements and record adjudication. Draft/withdrawn/ineligible material cannot be promoted through a silent status edit. A URL or model-generated citation alone is insufficient review evidence.

Use fresh usability cases after implementation, separate from inspected benchmark regressions. A proposed first pilot is at least five consented participants completing both typed and, where offered, speech journeys. Record whether participants can identify/correct a captured negation error, distinguish original/confirmed/reference/example content, reveal help knowingly, recognize their self-assessment as personal rather than AI-verified, and stop media unaided. Record failures, assistance, exclusions and participant feedback; this is formative evidence, not statistical accuracy or general usability qualification.

The product owner owns scope/copy, the technical lead owns revision/media/data invariants, QA owns reproducible execution reports, and the independent reviewer owns technical content judgments. One person may hold development roles, but author/source checks are not relabeled independent. Any later generative question/help adapter needs a separate frozen evaluation before activation. Autonomous grading remains outside this acceptance scope.

## 5. Traceability and completion

| Requirement | Primary scenarios |
|---|---|
| PR-01 mode ownership | PA-01, PA-07, PA-21, PA-26 |
| PR-02 local import | PA-02, PA-03, PA-22, PA-25 |
| PR-03 confirmation | PA-02, PA-04, PA-05, PA-06 |
| PR-04 question grounding | PA-05, PA-06, PA-07, PA-14, PA-22 |
| PR-05 answer/media controls | PA-01, PA-07, PA-08, PA-09, PA-23, PA-24, PA-25 |
| PR-06 transcript review | PA-09, PA-10, PA-11, PA-12, PA-24, PA-25 |
| PR-07 source guidance | PA-12, PA-13, PA-14, PA-22, PA-23 |
| PR-08 optional help | PA-15, PA-16 |
| PR-09 self-assessment | PA-11, PA-16, PA-17 |
| PR-10 local retention | PA-18, PA-19, PA-20, PA-22 |
| PR-11 failure/stale work | PA-01, PA-03, PA-05, PA-07–PA-09, PA-11, PA-14, PA-19–PA-21, PA-25 |
| PR-12 offline/accessibility | PA-06, PA-08, PA-13, PA-23–PA-25 |

A slice report lists implemented scope, passed/failed/blocked/not-run IDs, exact artifacts, content status and residual limits. For a scenario spanning several slices, record each applicable subcase separately rather than declaring its unimplemented paths passed. P1 passing does not imply PDF, persistence, microphone or playback passed. Full proposed v1 is accepted only when all applicable functional/operational criteria and the declared pilot/content gates have evidence. Documentation, mock tests, earlier speech/model benchmarks and deferred tests cannot be counted as executed Practice qualification.
