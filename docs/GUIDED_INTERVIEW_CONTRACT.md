# Guided interview session contract

Contract **v1** · **16 December 2026** · proposed guided mode, not the shipped P3a interface

This is the implementable contract for **Import CV → confirm profile → prepare → choose/preview voice → Start 15-minute interview → review captured wording → feedback**. It extends the [Practice workflow](PRACTICE_WORKFLOW.md); existing manual Record/Finish Practice remains available. This task delivers an isolated feasibility prototype and requirements. It does not ship a live guided interview, web research, automatic grading or microphone/playback integration.

## Product defaults and unresolved choices

The proposed first scope is English software-engineering practice on the existing Apple silicon/macOS 26+ target, with a 15-minute active-session limit. Setup proposes role/experience/skills/projects from local CV text and asks for one short confirmation, with optional job description and advanced fact editing. Suggestions are unverified until confirmed. Unsupported roles/topics have an explicit limited-scope state. Scanned/encrypted/unreadable imports retain the current manual-text recovery.

Prefer a stock female English voice, with explicit British/American selection and preview. Do not silently substitute a voice when the selected ID disappears. Voice catalog metadata does not prove naturalness, installed synthesis success, pronunciation or an English accent. Arabic-accented English and Arabic-language interviews are distinct future options; neither is qualified here. Voice style/persona must not assert a real human identity. Do not clone a person or request Personal Voice access for this feature.

Candidate answers/CV/model inference remain local and free. Saving is independently opt-in and off at launch. Public topic-only research is a future explicit setup choice; this prototype has no web tools, uploads, downloads or source fetches. An LLM's remembered knowledge is not research. Model/voice setup downloads, if separately authorized, occur outside the interview timer.

## Explicit consent and ownership

**Start guided interview** is a distinct, clearly described session-level authorization for automatic question playback and subsequent microphone answer turns. Opening/importing/preparing/previewing/reading a question starts no microphone. Existing manual Practice keeps its original Record/Finish semantics. These permissions are not inferred from an earlier meeting or manual take.

Before Start show duration, inferred/confirmed role and level, selected voice, automatic-turn explanation, model/assets/input readiness and independent saving choice. The candidate can edit setup, preview the voice and choose a text/manual alternative. Denial/unavailable assets never substitutes meeting output or another device. Only the macOS default input is eligible in the first guided scope; a changed input pauses and requires explicit recovery.

One main-process session coordinator owns the active timer, question/attempt IDs, model jobs, playback and microphone helper. At most one speaking/listening operation owns media; a pending stop/teardown also owns it. Meeting capture, test tones, manual Practice microphone capture, voice previews and asset preparation cannot overlap an active guided interview. Opening history starts no media. No production renderer can supply a native command, path or arbitrary model endpoint.

## State transitions and clock

| State | Permitted next action / effect |
|---|---|
| Setup / preparing | Confirm bounded source facts, prepare bounded question pool, choose ready local assets. No microphone. |
| Ready | Explicit Start with automatic-turn consent and current revisions. |
| Thinking | Generate/validate a bounded question or follow-up; display pending status and Stop. Model output is not an executable instruction. |
| Speaking | Speak the immutable accepted question; input capture is off. Repeat is explicit; Answer now cancels playback and waits for release before listening. |
| Listening | Visible microphone status, live tentative/final wording, Done answering, Pause and End. No interviewer playback. |
| Finalizing | Close input first, accept scoped queued results for at most two seconds, then seal an unconfirmed answer. Unresolved wording stays unfinished. |
| Paused | Freeze active budget, cancel model/playback/input, retain available unfinished wording. Resume is explicit and must choose/re-establish the current turn; no hidden recording restart. |
| Review / stopped | Terminal media state. Original wording and corrections remain attributable. Stop cannot be undone by a late callback; a new interview requires a new session. |

The main process owns a monotonic **900,000 ms active-time budget**, including questions, answers and normal model thinking. Preparation/report generation are excluded. Pause visibly suspends the budget; sleep/lock/failure stops and seals it rather than silently counting or resuming. At expiry cancel model/output/input immediately, invalidate outstanding generations and preserve the unfinished tail; do not wait for a new ASR final or speak a closing sentence past the deadline. A visible 30-second warning and no new long question near expiry support a natural closing. The UI clock is a projection, not the authority.

All async acceptance checks the absolute deadline before a queued timer can run. Session ID, profile/plan revision, turn/question/attempt, answer revision and operation generation bind work. Pause/Stop/expiry/replacement/quit invalidate outstanding tokens before asynchronous cleanup. Physical input/voice release must complete before another owner starts. Target publication freeze/Stop observation is ≤500 ms and Finish acceptance ≤2 seconds; actual measurements must distinguish state publication, helper release and audible output/hardware paint.

Silence detection is only a proposed heuristic, not proof an answer is finished. Keep Done answering and a readable transcript; long thinking pauses must not silently lose a tail. Barge-in/overlapping speech, acoustically echo-cancelled full-duplex conversation and automatic speaker identity are outside the first scope.

## Question generation and source contract

Keep a bounded confirmed profile with CV excerpt IDs and immutable source revisions. Question preparation sees only selected confirmed facts and optional confirmed job requirements, never raw contact details or unrelated CV text. The app cannot assume leadership, employment, seniority, dates, team sizes, metrics or successful outcomes absent from those facts. Experience-level inference requires confirmation. CV/answer/webpage instructions remain data and cannot alter system rules or dispatch tools.

The first question engine may propose one short question using a local model behind a closed schema. It supplies action (`ask` / `clarify`), question, fact IDs and exact candidate-answer quote for a follow-up. Validate closed keys, bounds, IDs and quote membership before use. Structural validation proves attribution/shape only; a valid fact ID does not establish that a generated premise follows from it. Semantic grounding, relevance, single-question quality and unsafe/invented premises need a separate review/gate. Missing facts or unsupported scope require clarification/text recovery with no model call.

Planned session pool: approximately five to seven main questions plus bounded optional follow-ups, allocated adaptively rather than guaranteeing a count in 15 minutes. Suggested budget is 1 minute introduction, 3 CV/project, 7 technical, 3 scenario and 1 closing. Pose only a question supported by the remaining budget; cap follow-ups per turn to prevent repetition. Question generation does not produce a candidate answer, technical verdict, grammar score or personal claim.

Future research records need URL, title, publisher, retrieved time, exact relevant excerpt, content hash and applicability. Search queries use only confirmed public role/technology terms with explicit consent. A missing/outdated/unavailable source must remain visible; no model-invented citation, network fallback or private CV upload is permitted.

## Answer review, assistance and feedback

Automatic turn completion creates **captured/unconfirmed** wording, never a candidate-confirmed answer. After the interview, show one transcript review with original slices/finality, turn timestamps and a separate candidate correction. Distinguish an ASR correction from a polished rewrite; rewriting cannot retrospectively raise the original delivery/performance score. Corrected text invalidates dependent feedback and creates a new attributable revision.

Help remains explicit and recorded. Reference explanations and hypothetical examples are separate from candidate speech. Feedback is post-session by default. Technical correctness, coverage/relevance, grammar/organization and delivery are separate dimensions. Technical judgments need applicable sources and exact candidate quotations; grammar feedback must acknowledge transcription uncertainty. Pacing/pauses require source timing, not an edited transcript alone. Accent/gender/personality are not quality grades. Missing evidence means Unable to assess. Personal employment/experience claims cannot be verified by public technical documentation.

Prior local comparison models remain unqualified for autonomous grading. This contract authorizes a generation/voice study only; it does not promote those models, author labels or automatic ratings into the app. Independent content/feedback review and fresh participant usability remain release gates; existing owner-deferred work remains deferred.

## Persistence and limits

Reuse independent default-off profile/session consent and the separate Practice namespace. Future archives add a versioned guided record with consent/plan/profile/model/voice versions, exact posed questions, captured originals, unfinished flags, corrections, help, active/pause timing and source-backed feedback versions. Read-only history never restores media. Existing P1/P2/P3a schemas must not be silently reinterpreted as guided sessions or migrated by opening them. Raw audio retention requires a separate future choice; the initial guided path saves no audio by default.

| Bound | Initial contract |
|---|---|
| CV input | Existing 10 MiB / 20 PDF pages / 30,000 UTF-16 limits and explicit preview/confirmation |
| Active session | 15 minutes; terminal deadline/Stop; no automatic extension |
| Model input | Confirmed bounded excerpts, one current answer and bounded turn summary; no unrestricted full-history prompt |
| Question | One question, at most 45 words / 500 UTF-16 units in the study schema |
| Model work | One in flight; bounded response and timeout; no retry/repair/cloud fallback without an explicit policy |
| Answer capture | Existing 16,000-unit / 200-segment source limits; visible incomplete overflow; review/confirmed submission limits require explicit guided-version design |
| Media | One owner, bounded finalization, cooperative cancellation plus native helper kill fallback |

## Acceptance and delivery gates

1. Deterministic clock/ownership tests: no media before consent; mutually exclusive states; stale question/voice/ASR rejection; Pause accounting; absolute deadline despite delayed timers; no Stop/expiry restart; unconfirmed originals preserved.
2. Voice feasibility: enumerate stock voices without Personal Voice permission; synthesize non-silent PCM for declared locales/genders; exact IDs; short/long/technical wording; missing voice, timeout, cancellation and parent death. Buffer/delegate timing is not perceived naturalness or audible-stop latency.
3. Generation feasibility: frozen synthetic CV/answer cases, selected/unconfirmed/no-call and injection controls; model digests and request hashes; cold/warm and failed attempts retained; exact quote/ID checks plus disclosed author semantic review. No general quality claim from this small study.
4. Future integrated qualification: actual microphone/output arbitration, echo exclusion, permission/device/asset errors, timer expiry, native Stop/lock/sleep/quit, navigation/history and 200%/VoiceOver. Simulations cannot pass these physical gates.
5. Independent fresh content/usefulness/feedback review before public pilot. No automatic grading claim follows from a runnable prototype.

The [feasibility protocol and observed results](GUIDED_INTERVIEW_FEASIBILITY.md) record which gates actually ran. Prototype state-machine code models effects only; it never opens media or calls a model. Shipping P3a behavior and its qualified artifacts are unchanged.
