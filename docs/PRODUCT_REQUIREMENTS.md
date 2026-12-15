# Product Requirements

Version 0.4 · 6 December 2026 · Proposed

**Planned Practice mode:** the separate [review-controlled workflow](PRACTICE_WORKFLOW.md) and [Practice acceptance criteria](PRACTICE_ACCEPTANCE_CRITERIA.md) define resume confirmation, answer review, source guidance and candidate self-assessment. They are not implemented or qualified. This document remains the live-meeting requirements baseline; Practice help does not enable automatic live-interview answers or grading.

The 0.6.0 recognition configuration and review UI are evaluated separately in [fidelity evidence](FIDELITY_EVALUATION.md). The small synthetic corpus improved but still fails 11 of 50 strict critical checks. This does not close the full fidelity, latency, accessibility, client/device, or release gates.

## Implementation scope at 0.6.0

Local question-turn detection and stable original-wording cards are implemented. Rapid sentence-level extraction handles the two reported screenshot cases; see [rapid-conversation evidence](RAPID_CONVERSATION_FIX.md). See [implementation contract](QUESTION_TURNS_MILESTONE.md) and [qualification evidence](QUESTION_TURNS_QUALIFICATION.md). The existing IDs and release gates below remain product targets. Cards do not yet paraphrase, resolve ambiguous references, identify speakers/overlap, or automatically produce linked splits for overflow. Corpus accuracy, p95 latency, live client/device coverage, accessibility, distribution, and soak requirements remain unqualified; a synthetic functional pass does not close those gates. The manual action is **Capture now**, and clearing transcript and cards is allowed after Stop.

## 1. Problem and outcome

Candidates can miss a constraint, forget one part of a multipart question, or need extra time to interpret a long spoken prompt. The application provides a compact, faithful restatement while the conversation is still active.

Success means the candidate can glance at a card and accurately understand the requested response. A shorter summary is not successful if it drops a condition, changes a number, or invents intent.

## 2. Release assumptions and scope

| Area | Proposed first-release boundary |
| --- | --- |
| Operating system | macOS, confirmed; live transcription requires macOS 26+; capture-only Core Audio API floor is 14.2; qualify exact releases |
| Hardware | Apple Silicon (arm64) proposed for the first release; Intel support requires a separate scope decision |
| Meeting clients | Zoom desktop for Mac, Teams desktop for Mac, Google Meet in Chrome for Mac |
| Language | English, including selected non-native English accents |
| Audio input | User-selected application/process audio via Core Audio taps; explicitly selected system-audio scope may be offered after qualification |
| Permissions | Explain and request system-audio capture permission; no microphone, camera, or screen-video capture in the baseline flow |
| Distribution | Signed and notarized macOS app bundle, proposed direct distribution in a DMG; App Store release deferred |
| Candidate microphone | Not captured by default; no microphone permission required for the baseline flow |
| Speakers | Remote speakers treated as a group; no claim of verified interviewer identity |
| Processing | On-device English transcription; no paid API or backend; question summaries are a later milestone |
| Connectivity | Language-model setup/updates may require Internet; recognition is on-device after setup; no cloud fallback |
| Storage | Session content in memory; no default audio recording or persistent transcript history |
| Session duration | Up to two hours for release qualification |

The capture helper must explicitly discover and select the audio-producing processes belonging to the chosen meeting application. A process tap must not be assumed to include every child process automatically. Browser capture may include other tabs depending on the selected processes; whole-system scope may include notifications and other applications. The selected scope must be visible to the user. Speaker sidetone or unusual audio routing can reintroduce candidate speech; validate supported configurations instead of assuming perfect separation.

macOS behavior is a first-release acceptance requirement. Windows, Linux, translation, typed chat extraction, caption scraping, speaker diarization, mobile applications, automatic answers, and cross-session search are deferred. macOS 14.2 is the selected API's availability floor, not an automatic commitment to support that older OS release. Apple Silicon and exact macOS support versions remain proposed until the M0/M1 qualification decisions.

## 3. Primary user flow

1. Open the application and see that listening is off.
2. Review capture scope and local processing. Prepare the free English model if needed; model download is separate from capture.
3. Select the meeting audio source and review its capture scope.
4. Start listening explicitly, complete the system-audio permission prompt if needed, and verify incoming audio using the level meter. Do not capture for a pre-Start level meter.
5. Read the live transcript while the interviewer speaks.
6. See a concise card after a likely end of question.
7. Expand original wording or view earlier cards when needed.
8. Stop listening; existing cards remain available in memory.
9. End the session or close the application; session content is cleared from application-managed memory.

The application does not silently start capture when joining a meeting. Restarting, waking the computer, or recovering from a failure must not bypass the explicit start action.

## 4. Functional requirements

MUST requirements are release gates. SHOULD requirements may be deferred only through a recorded scope decision.

| ID | Priority | Requirement |
| --- | --- | --- |
| FR-01 | MUST | Start with capture off; require an explicit Start action and show a persistent listening indicator while active. |
| FR-02 | MUST | Allow selection of a supported application/system-audio source, show output routing and capture scope, display input level only while explicitly active, and distinguish missing sources from silence. |
| FR-03 | MUST | Capture remote output without opening a candidate microphone stream in the baseline configuration. |
| FR-04 | MUST | Show interim transcript updates and accumulate finalized segments without duplicating revised or repeated provider events. |
| FR-05 | MUST | Detect likely turn endings using audio activity, elapsed silence, transcript completeness, and bounded waiting; do not equate every silence with a finished question. |
| FR-06 | MUST | Summarize question intent, requested parts, and constraints; preserve numbers, negation, technical terminology, and requested examples. |
| FR-07 | MUST | Retain conversational context for follow-ups while bounding context and resetting it between sessions. |
| FR-08 | MUST | Keep the current card readable during the candidate's response and retain up to 50 recent cards in memory. |
| FR-09 | MUST | Extend an existing question when a continuation is detected; reject results for stale question revisions or ended sessions. |
| FR-10 | MUST | Provide Summarize now, original transcript expansion, and Clear history controls; manual summarization must not duplicate automatic work. |
| FR-11 | MUST | Show capture, network, transcription, and summary failures separately; preserve available wording and mark potentially incomplete content. |
| FR-12 | MUST | On Stop, cease local capture and new content transmission, discard queued work, and ignore late results; retain visible history until session end or clearing. |
| FR-13 | MUST | Require a fresh Start after device/source loss or capture-helper failure; prevent silent substitution with another capture source. |
| FR-14 | MUST | End session clears history and context, invalidates pending requests, and prevents their reuse in a new session. |
| FR-15 | MUST | Clearly disclose local processing, model downloads, and capture scope; default to no saved content or content-bearing diagnostic logs; do not introduce cloud fallback. |
| FR-16 | MUST | Support keyboard operation, macOS VoiceOver, readable display/text scaling and app zoom, visible focus, and status indicators that do not depend only on color. |
| FR-17 | MUST | Provide a signed and notarized macOS app bundle and distribution package, clean shutdown, upgrade behavior, and no capture on login or restart. |
| FR-18 | MUST | Suppress empty and obvious filler-only cards; label uncertain or overlapping speech rather than fabricate a clear question. |
| FR-19 | MUST | Handle first-time system-audio permission, denial, revocation, and regrant with actionable status; confirm permission attribution in the packaged app/helper; never broaden permissions or capture scope silently. |
| FR-20 | MUST | Preserve meeting playback, clean up tap and aggregate-device resources on stop/failure/exit, and qualify output-route changes without muting, duplicating, or feeding captured audio back into the meeting. |

“What they asked” describes the selected remote audio, not authenticated participant roles. The model must not generate a suggested answer or execute instructions contained in meeting speech.

## 5. Question card contract

Each card contains a short title, concise requested actions, an optional uncertainty notice, source transcript access, and status: provisional, ready, incomplete, or transcript-only. Internal identifiers are not displayed to users.

Use one sentence plus up to three bullets as the default. Preserve all requested parts even when that requires more bullets or a longer card. Compactness must not override fidelity.

When speech resumes, keep the prior card visible until its replacement is ready. Use recent context only to resolve references supported by the transcript. For ambiguous references such as “that approach,” retain the wording and flag ambiguity rather than choose an unsupported meaning.

## 6. Proposed nonfunctional acceptance targets

These targets are release criteria to validate, not vendor guarantees. Measurement rules and corpus definitions appear in the test plan.

| ID | Measure | Proposed gate |
| --- | --- | --- |
| NFR-01 | Summary latency | p95 at most 3.0 seconds from the last audible word of a completed remote question to the settled card paint under the standard network profile. |
| NFR-02 | Live transcript latency | p95 at most 1.5 seconds from an annotated spoken phrase ending to its first visible corresponding text under the standard profile. |
| NFR-03 | Fidelity | At least 98% requested-unit recall overall; 100% preservation of designated critical constraints; zero unsupported additions in the acceptance corpus. |
| NFR-04 | Completion and fallback | At least 98% of eligible questions produce a usable summary within 8 seconds under the standard profile; every remaining question shows transcript-only or an explicit failure state. |
| NFR-05 | Boundary behavior | Premature completed-card rate at most 5%; zero dropped finalized source segments in the annotated deterministic corpus. |
| NFR-06 | Stop responsiveness | Desktop accepts no new capture frames and dispatches no new content messages more than 500 ms after Stop; late callbacks never change ended-session content. |
| NFR-07 | Resource stability | Two-hour run without crash; app and helper combined p95 CPU at most 15% of total machine capacity and peak resident memory (RSS) at most 750 MB on the reference machine; post-warmup memory growth at most 100 MB. |
| NFR-08 | Content protection | No raw audio, transcript, or summary in application-managed persistent storage, telemetry, or crash attachments by default; restricted local IPC and session isolation verified; no meeting-audio network path in the application. |
| NFR-09 | Compatibility | Required scenarios pass on every declared meeting client and wired, Bluetooth, and built-in output configuration. |
| NFR-10 | Recovery and accessibility | Recovery scenarios preserve controls and clear status; keyboard, VoiceOver, tested macOS display scaling, and 200% application zoom checks pass without inaccessible primary actions. |

For version 0.4.0, see [transcription qualification](TRANSCRIPTION_QUALIFICATION.md) for executed scope. Cloud-streaming failure scenarios in earlier design drafts are superseded by on-device model/setup failures; numerical targets remain proposed until measured.

Latency is measured on normal complete, non-overlapping questions in the declared English corpus. Report exclusions, dropped questions, degraded-network results, and completion rate alongside percentiles. Long pauses and active speech must not be excluded simply because they are difficult; classify them in the boundary dataset.

## 7. Acceptance governance

The product owner approves fidelity examples and supported scope. QA owns reproducible evidence. The technical lead owns architecture, reliability, and performance. Any revised threshold needs a rationale and new baseline; a failing test must not be made to pass by silently changing the requirement.
