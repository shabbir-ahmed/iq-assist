# Review-controlled Practice interview workflow

Specification v1 · **15 December 2026** · [P1 text-only slice implemented](PRACTICE_P1.md) in **0.15.0 (build 18)**. [P2a local import](RESUME_IMPORT.md) is implemented in 0.16.0 (build 19); [P2b saving/history](PRACTICE_HISTORY.md) is implemented in 0.17.0 (build 20); [P3a microphone answers](PRACTICE_MICROPHONE.md) are implemented in 0.18.0 (build 21); P3b question playback and full acceptance remain pending.

This defines a free, local practice workflow for English software-engineering interviews. It follows the [fixed-evidence comparison benchmark](PRACTICE_COMPARISON_BENCHMARK.md): neither evaluated model qualifies for autonomous correctness grading. The first Practice implementation therefore uses confirmed profile facts, versioned question templates, reference notes and candidate self-assessment. It does not require choosing an LLM or running an experimental comparison engine in the product.

The [acceptance criteria](PRACTICE_ACCEPTANCE_CRITERIA.md) are implementation/release requirements, not executed test results. Independent technical review and the separate human speech/recovery study remain owner-deferred. Development can proceed with clearly labeled synthetic fixtures; content qualification remains pending.

## 1. Product promise and scope

Help the candidate rehearse an answer, correct what the app captured, inspect relevant guidance, and decide what to improve. Candidate confirmation means “this represents what I intended to provide”; it does not prove employment history or technical correctness.

Proposed full v1 includes a **Practice interview** navigation entry, confirmed resume/profile facts, one question at a time, typed answers, optional explicitly started microphone transcription, original/corrected answer review, source-backed reference notes, optional hints, retries, self-assessment and opt-in local practice history. Optional local question playback is a separate delivery step. Text remains usable when speech assets or a voice are unavailable.

No automatic correct/incorrect verdict, accuracy percentage, employability prediction, personality/accent score or claimed improvement score is displayed. The experimental `agrees`/`conflicts` outputs are not connected to the Practice experience. Question generation quality is a separate concern from the comparison benchmark; no production generative model has been selected.

The initial question bank covers declared software-engineering topics and behavioral/project discussion. Unsupported roles/topics show the available scope or ask for more context. The app does not silently generate authoritative material for an unsupported field.

## 2. Primary journey

| Step | Candidate action | App behavior and resulting artifact |
|---|---|---|
| 1. Open Practice | Choose **Practice interview**. | Show setup with recording off. Joining a meeting or opening Practice never starts media. |
| 2. Provide profile | Paste resume text, enter facts manually, or import a supported local file. | Extract a draft locally. Show source text beside proposed skills, roles and projects; contact details are excluded from question context by default. |
| 3. Confirm facts | Correct, remove and explicitly confirm the facts to use. Select target role/topics. | Create a versioned confirmed profile. Candidate-added facts are labeled as such; extraction is not treated as verification. |
| 4. Start practice | Review content scope, storage options and selected profile, then press **Start practice**. | Create a new session snapshot. No microphone starts. Prepare a question from the available reviewed template bank. |
| 5. Read/listen | Read one question and its requested parts; optionally press **Play question**. | Show the confirmed profile facts that grounded it and available reference topics. Playback is explicit; it never starts answer capture. |
| 6. Answer | Type, or press **Record answer** and grant microphone access if requested. | Capture microphone input only, with persistent recording status and Stop. Typed entry remains available if speech is unavailable. |
| 7. Review wording | Press **Finish answer**, inspect original text, edit the candidate answer, then **Confirm answer**. | Preserve the original and create a separate candidate-confirmed revision. Unfinished/uncertain recognition stays visible until reviewed. |
| 8. Inspect guidance | Open **Reference notes** and inspect the confirmed answer beside the question/reference. | Show assigned source-backed content and requested parts, without claiming the candidate was right or wrong. |
| 9. Request help | Explicitly reveal a hint, outline or reference explanation. | Reveal one assistance level at a time and record what was shown. No hint appears automatically after silence or a weak-looking answer. |
| 10. Self-assess | Mark each requested part, add notes, and optionally select an exact answer excerpt. | Save candidate-authored assessment against this answer revision. No AI rating is prefilled. |
| 11. Retry/continue | Choose **Try again**, **Next question**, or **End practice**. | Retry creates a new attempt; Next creates a new turn. Previous wording and assistance remain attributable. No automatic advance after a pause. |

Reference hints may be requested before an answer is confirmed. They are question-level help, not an assessment of an unconfirmed answer. Empty answers can request help or be explicitly skipped, but cannot produce answer-derived feedback or fabricated evidence.

## 3. Requirement contract

| ID | Required behavior |
|---|---|
| PR-01 | Practice has explicit mode, session and media ownership. Meeting and Practice audio cannot run concurrently. |
| PR-02 | Resume ingestion is local, bounded, cancellable and treated as untrusted data. Unsupported or unreadable input has a visible recovery path. |
| PR-03 | Only selected, explicitly confirmed profile facts ground questions; fact text, provenance and revisions remain distinguishable. |
| PR-04 | One immutable posed question uses an allowlisted reviewed template and confirmed fact references; no unsupported premise is introduced. |
| PR-05 | Typed answers work independently of speech. Microphone capture/playback require explicit actions and visible state. |
| PR-06 | Original recognition, candidate edits and confirmed answer revisions remain separate. Answer-specific review uses only the current confirmed revision. |
| PR-07 | Reference guidance is assigned by the question bank, has provenance/version/review status, and never becomes an automatic verdict about the answer. |
| PR-08 | Hints are optional, explicit and recorded; examples cannot become claims about the candidate's past experience. |
| PR-09 | Self-assessment belongs to the candidate, is revision-bound, and does not become a correctness percentage or automated grade. |
| PR-10 | Profile persistence and practice-history persistence are separate opt-ins with clear saved content, deletion scope and failure status. |
| PR-11 | Stop, cancellation, failure, mode changes and stale callbacks cannot publish new content or restart media implicitly. |
| PR-12 | The core text workflow works offline after content setup, is keyboard/VoiceOver accessible, and has explicit speech/content-unavailable states. |

## 4. Resume confirmation

**Planned supported input:** pasted text, manual facts, UTF-8 `.txt` and searchable `.pdf`. DOCX, images/scanned-PDF OCR and password-protected PDFs are deferred. If extraction is empty, scrambled or incomplete, offer paste/manual entry; never pretend the document was understood or send it to a cloud parser.

Initial limits are design targets: **10 MiB per file, 20 PDF pages, 30,000 UTF-16 code units of extracted/pasted resume text**. Reject over-limit input visibly and let the candidate choose a shorter excerpt. Do not silently truncate it into an apparently complete profile. Parsing has a 10-second timeout and a Cancel action. Imported documents cannot execute scripts, launch programs or override app instructions. The original file is not modified or automatically copied into app storage.

Each proposed fact shows its type, text and source excerpt/page or text range. Status is `draft`, `candidate_confirmed` or `excluded`. Editing preserves the extracted wording separately; a manually added fact has `candidate_added` provenance. The UI says **Confirmed by you**, not verified by an employer or by AI. Candidate-selected skills/projects/roles are the question context; name, email, phone and address are not necessary context.

The candidate explicitly confirms the selected facts. No confirmed facts means no resume-grounded question: ask for context or offer an explicitly selected general-topic bank. An optional role/topic choice does not create new experience facts.

A profile revision invalidates unposed question previews based on the old revision. Once a question is posed, its text and grounding snapshot are immutable. Profile edits take effect on later turns; the current turn keeps its earlier profile attribution. Profile editing is unavailable while recording. Replacing a resume requires a new confirmation step; previous answers are not imported as resume facts.

## 5. Grounded questions and source bank

The first engine is a deterministic question-bank adapter: choose an eligible template by confirmed fact type and candidate-selected topic, then fill only allowlisted slots from confirmed fact text. A project question can ask, “You mentioned [confirmed project]. What was your role, and which trade-off did you consider?” It cannot assume a team size, successful outcome, scale, technology or metric absent from the confirmed facts.

Every question stores template/bank version, exact posed text, requested parts, grounding fact IDs/profile revision and assigned guidance IDs. **Why this question?** exposes the grounding. One question may have several explicit requested parts; these are shown consistently during answering and self-assessment. Next requires candidate action. Follow-ups initially come from the reviewed bank or explicit topic choice; they do not assert an LLM-inferred weakness.

Each bank entry has applicability, question/parts, technical or behavioral category, guidance/hint IDs, content version and review status. Each reference note records title/publisher, URL or local reference ID, version/date, author explanation versus attributed excerpt, attribution/license requirements and review provenance. A citation's existence is not proof that it supports an explanation.

Technical notes explain the topic against the question's declared assumptions. Behavioral notes coach structure—role, action, trade-off, result or uncertainty—without certifying personal events. Missing personal outcomes trigger a clarification prompt or an explicitly hypothetical outline, never invented achievements.

Only content eligible for the declared pilot is offered. Development fixtures may be `author_draft` and must be visibly marked; independently reviewed content is a separate pending gate. Missing, withdrawn, incompatible or unreviewed required guidance shows its status and disables the affected authoritative guidance action. A question can remain usable for self-reflection if clearly labeled **No reference guidance available**; the app cannot manufacture a source or a model verdict to fill the gap.

Source links open only on an explicit candidate action. Source-bank/model setup updates are separate from practice; inference does not fetch webpages or search the web in the background. Content versions are pinned for an active session; updates apply after it stops. Historical material can later be marked withdrawn/outdated without rewriting the original answer or presenting withdrawn advice as current.

## 6. Answer capture and transcript correction

Typed and microphone answers share the same review contract. Practice never captures meeting/system output. Microphone labels identify the input source, not an authenticated speaker; nearby voices or other playback may be recognized. **Record answer** requests normal microphone permission only when pressed. Permission denial, absent assets/device loss or recognition failure preserves the draft and offers explicit typed entry or a fresh recording action; no automatic fallback source or retry opens media.

Optional **Play question** uses local voice output, if available. Playback and microphone recording are mutually exclusive in v1. The app cannot record its own question readout as the candidate's answer. Showing text hints during recording is allowed after an explicit click; speaking a hint requires recording to stop first, with no automatic restart.

**Finish answer** stops input and enters a bounded finalization state (target maximum two seconds for already queued recognition), then opens review. Any unresolved tail stays marked unfinished. **Stop** is immediate cancellation: it invalidates queued work, freezes the available draft and marks interruption; it does not wait for or promote a new final transcript. Both paths preserve accepted original wording and never start guidance automatically.

Initial submission limit is **4,000 UTF-16 code units**; recording limit is **five minutes**. Limits are visible before entry. On a recording limit, stop input visibly, retain accepted wording and mark any missing tail. Overlength draft text must be shortened by the candidate before confirmation; it is not silently truncated. Existing source-buffer bounds still require an explicit incomplete/overflow state if exceeded.

Review shows **Captured wording** (including unfinished status) and **Your answer** separately. The candidate may change negation, numbers, technical names or any wording without an AI rewrite. `Confirm answer` is explicit and disabled for blank text. A changed confirmed answer creates a new revision and invalidates active answer-specific review state/self-assessment. Previous revisions remain attributable for the current session or its opted-in archive.

Confirmed text is authoritative for intended wording, not for factual truth. ASR finals, candidate edits, confirmed revisions and hypothetical examples must never be merged into an unlabeled transcript. Skip records `skipped`, not incorrect, and does not fabricate a candidate answer.

## 7. Guidance, hints and self-assessment

The review screen has four clearly named areas: **Question and parts**, **Your confirmed answer**, **Reference notes**, and **Your self-assessment**. References are question-assigned content; they do not count as words the candidate said. Optional exact answer excerpts are selected by the candidate and validated against the confirmed revision. A changed/mismatched span is rejected instead of repaired.

Reference notes may describe relevant concepts and assumptions; they must not say “you are wrong,” “verified correct,” “you missed this,” or show automatic coverage checkmarks. A mismatch or uncertain topic produces a clarification/no-guidance state. Existing experimental comparison outputs are available only in development evidence, not candidate feedback.

Help levels are explicit: **Hint** (a nudge), **Outline** (an answer structure), **Reference explanation**, and, when included in the reviewed bank, **Hypothetical example**. Each reveal records hint/content ID, level, question/attempt, answer revision if one exists, and time. A candidate can hide help, but hiding it does not erase that assistance was used. An example stays separately labeled and cannot replace the original/confirmed answer or insert personal metrics/employers/team outcomes.

Per requested part, the candidate chooses **Covered**, **Needs work**, **Unsure** or **Not reviewed**, adds notes and may bind an exact answer excerpt. No rating is prefilled from ASR, an LLM or reference selection. Notes can assess clarity and structure without claiming independent technical validation. Session summaries show candidate choices, topics to revisit and help used; they do not compute a correctness percentage, readiness score or model-certified progress.

**Try again** creates a new attempt linked to the same question/version. Prior answers, assessments and help events remain separate. If guidance was viewed on a previous attempt, the retry is labeled **Repeat after guidance**; it cannot appear unassisted merely because no new hint was opened. Self-assessment on an older answer revision is marked out of date and never copied silently to the new answer.

## 8. Media ownership, state and cancellation

Meeting mode and Practice have distinct session types and context stores. Practice setup may be viewed during a meeting, but starting a Practice session requires the meeting session to stop explicitly. Starting meeting capture likewise requires Practice to stop. Navigation never transfers capture scope, clears the other mode's history or starts media. The existing global/native Stop action applies to the current media owner and cancels pending starts as well as active capture/playback.

Practice v1 is full-window only. Existing meeting Compact controls do not expose an old meeting card as a Practice question and cannot switch an active Practice operation into meeting capture.

| Turn state | Permitted next actions |
|---|---|
| `question_ready` | Read/play, request question-level help, type, explicitly record, skip, stop/end |
| `recording` | Finish answer, Stop; text hint reveal is explicit and tracked |
| `finalizing` | Stop/cancel; bounded transition to review with unfinished status if needed |
| `answer_review` | Edit, confirm, retry recording explicitly, skip, stop/end |
| `guidance_review` | Inspect sources, reveal help, self-assess, edit answer (invalidates dependent review) |
| `turn_complete` | Retry, next question, end |
| `interrupted` | Review the frozen draft, explicitly resume the session, or end; never resume media automatically |

The session lifecycle is `setup → active → stopped/completed`. Resuming a stopped session returns to a readable question/draft review; a separate Record/Play action is still required. Lock, sleep, renderer/helper failure and input-device loss interrupt the session with an actionable reason. No wake/relaunch callback restarts it.

All async results are scoped by session type/ID, operation generation, profile/bank revision, question/attempt ID and answer revision as applicable. Accept a result only for the current expected state and revision. Stop, retry, replacement and deletion invalidate the relevant work. Late parser, ASR, question or guidance callbacks cannot overwrite newer content or repopulate deleted data.

## 9. Local retention and history

Defaults: original files remain untouched; imported content, practice answers and assessments are in memory; microphone audio is never saved. **Remember this profile** and **Save practice sessions** are separate, off-at-launch opt-ins fixed before Start. Their scope is disclosed independently. No private content goes to analytics, content-bearing logs, crash attachments or a cloud service.

Remembering a profile saves confirmed facts and their necessary reviewed excerpts/provenance, not a copy of the original PDF or every unselected extraction. Saving a Practice session includes exact questions, the profile facts used by those questions, original/confirmed answer revisions, assistance events, source versions and candidate self-assessment. That session snapshot can therefore contain profile excerpts even when the reusable profile was not remembered; the saving disclosure must say so.

Practice files have their own typed namespace separate from `meetings/`; implementation must not reinterpret meeting journals as practice records. Reuse validated-ID access, restrictive local permissions, bounded asynchronous journaling, interruption recovery and visible save-error behavior from [meeting history](MEETING_HISTORY.md). Saved files are local plaintext unless a later design explicitly implements encryption; do not market an encrypted vault. No raw audio or full original resume is included.

History distinguishes **Meetings** and **Practice**. Saved Practice history is initially read-only except for explicit deletion; reusing profile details for a new session still requires explicit selection/confirmation. Clear draft removes current in-memory Practice content, not saved sessions or meetings. End practice stops work and leaves its summary in memory until cleared/replaced/quit; an opted-in archive remains available after relaunch. Starting a new session does not reuse earlier answers as new candidate evidence. A profile can be explicitly selected for another session, with fresh session identity/context.

Deletion of a stopped practice session removes that session's managed records only. Deleting a profile offers explicit choices: profile only, or profile plus the listed linked practice sessions. Explain that profile-only deletion leaves prior session snapshots; never claim all excerpts were removed in that case. Active sessions must stop before deletion. Save failure is visible and marks history incomplete; it cannot disable Stop or silently report successful persistence. OS backups and the user-owned original file are outside app-managed deletion.

## 10. Planned component boundaries and records

Renderer views present resume review, question/answer review, references/help and self-assessment. A Practice controller owns the state/revision contract. Main-process services own validated local import/storage and the shared media-owner arbitration. A microphone-only recognition adapter is a separate Practice operation; the existing combined meeting capture helper cannot be repurposed by silently broadening its source scope. No audio callback performs disk IO.

| Record | Required identity/provenance |
|---|---|
| Profile fact | Profile/revision/fact IDs, candidate-confirmed text/status, original excerpt or candidate-added marker, source reference |
| Question | Session/turn/question IDs, bank/template version, exact text/parts, grounding snapshot, assigned guidance IDs |
| Attempt | Attempt ID, input mode, original recognized/typed text, unfinished status, edit/confirmed revisions and source offsets |
| Guidance/help event | Content/source version, reveal level/time, question/attempt and answer revision where applicable |
| Self-assessment | Candidate author, question/attempt/answer revision, per-part choice, notes and validated optional excerpts |
| Archive | Schema/session type, opt-ins, completion/interruption/save-error status and all attributable accepted records |

Arbitrary document/model strings cannot become IPC commands, paths, executable markup or application instructions. No generative evaluator is required for these interfaces. Future model-assisted question/help proposals must preserve this review contract and receive separate quality evaluation before activation.

## 11. Delivery sequence

| Slice | Implementation scope | Exit gate |
|---|---|---|
| P1 — text vertical slice | Practice shell; pasted/manual fact confirmation; reviewed template questions; typed original/edit/confirm flow; reference notes, explicit hints and self-assessment; memory-only state | Deterministic functional criteria for this slice, source/revision integrity, zero unintended media/network/storage, keyboard access. Use synthetic clearly labeled draft content while independent review is pending. |
| P2 — import and persistence | Bounded local PDF/TXT import; separate profile/session opt-ins; typed Practice history, recovery and deletion | Parser/failure fixtures, archive privacy/integrity and mode-isolation criteria. |
| P3 — optional speech | Explicit microphone answer capture, transcript correction/finalization, local question playback and native Stop ownership | Packaged permission/device/cancellation/question-playback exclusion, accessibility and answer-review criteria on the supported Mac. |
| Pilot qualification | Fresh content/usability cases, independently reviewed questions/notes and declared supported scope | Full v1 acceptance report, with unresolved/deferred gates identified. No autonomous-grading claim follows from completing these slices. |

P1/P2/P3a execution is recorded in the linked slice guides. P3b, independent content sign-off, usability and full proposed-product qualification remain open.
