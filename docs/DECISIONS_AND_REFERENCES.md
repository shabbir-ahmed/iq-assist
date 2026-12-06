# Decisions, Risks, and References

Version 0.4 · 6 December 2026

## 1. Decision register

“Proposed” means an architectural recommendation awaiting product/engineering agreement. macOS is confirmed by the user; vendors, hardware baseline, and exact supported versions remain planning choices. “Established” reflects confirmed product intent.

| ID | Status | Decision / proposal | Rationale and completion condition |
| --- | --- | --- | --- |
| D-01 | Established | macOS is the first-release target | User confirmed macOS. Windows/Linux are outside first-release scope; exact macOS version and hardware coverage are tracked in D-11. |
| D-02 | Proposed | Electron + React + TypeScript, Swift capture helper | Retains the UI/backend stack with native macOS capture control; validate packaging, permissions, and resources during M1. |
| D-03 | Proposed | Selected-application audio through Core Audio taps; optional explicit system-audio mode | Qualify audio-producing process selection, browser scope, output routing, and permission behavior; no silent expansion of capture. |
| D-04 | Established | Apple SpeechAnalyzer / SpeechTranscriber, English, on-device | Implemented in 0.4.0 for macOS 26+; no API account, paid provider, or credit card; validate broader corpus and latency separately. |
| D-05 | Open | Future local question-summary engine | Choose an on-device approach consistent with the no-paid-service constraint; summarization is not implemented in 0.4.0. |
| D-06 | Established | Local recognition, RAM-only audio/text, no cloud fallback | User cannot use a paid API. Apple-managed language-model downloads may use the network; meeting audio remains on-device. |
| D-07 | Proposed | English, three meeting clients, stated NFR gates | Bound first-release scope; approve thresholds after feasibility measurements, with changes recorded. |
| D-08 | Established | Question comprehension and recall | Summarize what was asked and preserve original wording; automatic answers are outside requested scope. |
| D-09 | Proposed | No meeting bots or participant identity claims | Keeps capture provider-independent; remote output is a group audio source, not authenticated speaker metadata. |
| D-10 | Proposed | Bundled Swift/Core Audio helper; direct signed/notarized app distribution | Keep audio-only capture and resource lifecycle explicit; validate responsible app identity and signing of nested code. ScreenCaptureKit/Electron capture requires a separate decision. |
| D-11 | Proposed | Apple Silicon arm64 first; named qualified macOS releases | Core Audio taps require macOS 14.2 or later, but API availability is not a full support policy. Choose currently appropriate releases and test each; Intel/universal support is deferred unless explicitly committed. |

## 2. Principal risks and mitigations

| Risk | User or engineering impact | Mitigation and evidence |
| --- | --- | --- |
| Pause mistaken for completion | Candidate sees an incomplete question | Completeness cues, provisional status, continuation revisions; E2E-06 and boundary rate |
| Summary drops a constraint | Candidate answers the wrong task | Critical-constraint rubric, original wording access, consistency validation; E2E-09 and corpus review |
| Technical transcription error | Fluent but incorrect summary | Provider vocabulary evaluation, uncertainty presentation, source access; E2E-10 |
| Browser or system capture too broad | Unrelated or sensitive audio enters processing | Honest scope labeling, process-mode validation, explicit source choice; E2E-04 and 24 |
| Device/client updates change routing | No audio or wrong audio | Qualified Mac/client matrix, source checks, no silent fallback; E2E-22 and 32 |
| Remote panel speakers overlap | Question becomes ambiguous | Uncertainty notice and transcript fallback; do not promise speaker identity; E2E-11 |
| Cloud latency or outage | Card arrives too late | Continuous transcription, bounded context, strict deadline, transcript-only fallback; E2E-18 through 21 |
| Late asynchronous responses | Old summary replaces current question | Session, question, revision, request guards; E2E-13 and 17 |
| Unexpected persistence | Interview content survives the session | RAM-only app policy, redacted metrics, provider review, filesystem inspection; E2E-24 |
| Meeting speech injects instructions | Model or UI crosses its intended boundary | Fixed instruction, no model tools, output validation, safe rendering; E2E-12 and 25 |
| Uncontrolled cost | Provider bill or quota exhaustion | Deduplication, per-session quotas, finite repair/retry, usage metrics; E2E-14 and 20 |
| Native/helper lifecycle failure | Capture remains active, playback is disrupted, or tap/device resources accumulate | Supervision, bounded queues, nonmuting capture, teardown checks, soak tests; E2E-16, 23, 27, and 32 |
| macOS permission attribution or revocation | Capture fails after grant, denial, or update | Signed app/helper tests with stable bundle identity and explicit permission UX; E2E-30 and 31 |
| Signing/notarization failure | Download is blocked or helper cannot launch | Validate the actual quarantined distribution on clean qualified Macs; E2E-28 and 33 |

## 3. Open product questions

Resolve these during M0; documentation can proceed without prematurely deciding them:

1. Which macOS releases will be supported, and is an Apple Silicon-only first release sufficient? macOS itself is already confirmed.
2. Is English sufficient, and which accents or mixed-language conversations must qualify?
3. Which additional on-device languages and supported macOS versions are needed? A paid/cloud recognition provider is not required.
4. Does the first release serve one user or multiple authenticated users? What concurrency and session budget are expected?
5. Is explicitly labeled system-audio scope acceptable as an optional mode, or is application isolation mandatory for every session?
6. Are live cards enough, or is explicit export/persistent history a future requirement?

These are implementation planning questions, not requests to begin development. No account creation, provider purchase, or deployment is authorized by this documentation alone.

## 4. Official technical references

Reviewed during document preparation on 6 December 2026. External behavior, compatibility, commercial terms, and model availability can change. Recheck the exact versions before implementation and release. Numerical product targets in these documents are engineering proposals, not claims made by these sources.

| Source | Relevance |
| --- | --- |
| [Apple: capturing system audio with Core Audio taps](https://developer.apple.com/documentation/coreaudio/capturing-system-audio-with-core-audio-taps) | Primary native macOS capture option and API availability |
| [Apple: NSAudioCaptureUsageDescription](https://developer.apple.com/documentation/bundleresources/information-property-list/nsaudiocaptureusagedescription) | Purpose string for requesting system-audio capture access |
| [Apple: notarizing macOS software](https://developer.apple.com/documentation/security/notarizing-macos-software-before-distribution) | Direct-distribution notarization and release verification |
| [Electron: code signing](https://www.electronjs.org/docs/latest/tutorial/code-signing) | Signing and notarization workflow for the desktop bundle |
| [Electron: desktopCapturer](https://www.electronjs.org/docs/latest/api/desktop-capturer) | Desktop capture behavior and OS/version constraints |
| [Electron: security](https://www.electronjs.org/docs/latest/tutorial/security) | Renderer isolation, sandboxing, IPC, and secure application configuration |
| [Deepgram: endpointing and interim results](https://developers.deepgram.com/docs/understand-endpointing-interim-results) | Example streaming STT finality and speech-boundary signals |

The architecture does not rely on a universal meeting API. Adding provider-specific integrations later requires independent feasibility, permission, and E2E review.

## 5. Change log

| Version | Date | Change |
| --- | --- | --- |
| 0.1 | 6 December 2026 | Initial requirements, architecture, E2E acceptance plan, delivery gates, and decision register; documentation only |
| 0.2 | 6 December 2026 | Confirmed macOS target; replaced Windows capture with Swift/Core Audio design; added macOS permissions, packaging, architecture/version scope, and E2E-31 through E2E-33 |
| 0.4 | 6 December 2026 | Implemented free on-device streaming English transcription; superseded cloud-STT proposal; added model preparation, bounded PCM transfer, interim/final handling, and synthetic spoken E2E checks. |

## Implemented decision — 0.5.0 question turns

Use deterministic English cues plus a native PCM clock, sampled audio energy, finalized transcript ranges, and configurable pause duration. Keep cards as grouped original wording to preserve constraints without a paid language model. Expose uncertain manual captures and original source segments. Hold the prior card until a continuation settles, then update its stable ID with a new revision. Distinct follow-ups create new cards. This is a heuristic baseline, not semantic understanding or authenticated interviewer attribution. See [question-turn contract](QUESTION_TURNS_MILESTONE.md) for bounds, limitations, and evaluation requirements.

## Implemented correction — 0.5.1 rapid conversations

Silence alone cannot separate rapid questions and responses, and recognizing any question mark in a large pending buffer is insufficient. Split finalized recognition text into source-linked clauses and use question/request starts, response boundaries, related constraints, and explicit incompleteness cues. Keep interim text independent so a trailing answer cannot block prior finalized questions. Clear linguistic boundaries can publish sooner than the pause setting; the energy gate remains the fallback for isolated questions. No paid classifier or speaker identity is introduced. Preserve full source text plus character slices, and label automatic capture without claiming a pause occurred. See [qualification and remaining limits](RAPID_CONVERSATION_FIX.md).

## Implemented decision — 0.6.0 fidelity

Remove `fastResults` from the default SpeechTranscriber configuration while retaining volatile results; expose the former speed priority as an explicit local option. Choose this using a frozen 24-clip / two-voice comparison with independent held-out phrases, not by silently repairing outputs to match references. Add bounded native confidence and alternatives for review. Native confidence is not calibrated and absence is not confidence. Exact words remain unchanged.

Apple documents the responsiveness/accuracy tradeoff of [fastResults](https://developer.apple.com/documentation/speech/speechtranscriber/reportingoption/fastresults), [alternative transcriptions](https://developer.apple.com/documentation/speech/speechtranscriber/reportingoption/alternativetranscriptions), and [confidence attributes](https://developer.apple.com/documentation/speech/speechtranscriber/resultattributeoption/transcriptionconfidence). The app does not claim custom vocabulary support for this conversational module; Apple's documented [contextual strings](https://developer.apple.com/documentation/speech/analysiscontext/contextualstrings) discussion applies to DictationTranscriber. See [actual measurements and remaining errors](FIDELITY_EVALUATION.md).
