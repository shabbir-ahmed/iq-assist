# System Architecture

Version 0.2 · 6 December 2026 · Proposed reference design

Implementation status: the local capture slice is implemented as version 0.3.0. See [capture milestone notes](CAPTURE_MILESTONE.md) and [qualification results](CAPTURE_QUALIFICATION.md). The transcription, backend, and summarization components below remain the full-product reference design.

## 1. Architectural approach

Use a deterministic streaming application with narrowly scoped AI summarization. The application does not need autonomous planning or tool execution. Capture remains independent of the meeting provider.

```mermaid
flowchart LR
    Meeting[Meeting output audio] --> Capture[Native capture helper]
    Capture --> Session[Desktop session controller]
    Session --> Gateway[Authenticated backend gateway]
    Gateway --> STT[Streaming speech transcription]
    STT --> Gateway
    Gateway --> Session
    Session --> Turns[Question buffer and turn detector]
    Turns --> Gateway
    Gateway --> Model[Question summarization model]
    Model --> Gateway
    Gateway --> Cards[Validated question cards]
    Cards --> UI[Transcript and question interface]
```

The diagram shows logical services. The backend gateway and model adapter can share one deployable service initially. Do not introduce separate distributed services until scale or security requirements justify them.

## 2. Components and boundaries

| Component | Proposed technology | Responsibilities |
| --- | --- | --- |
| Desktop renderer | React and TypeScript inside Electron | Local UI, transcript rendering, question cards, keyboard interaction |
| Main process | Electron and TypeScript | Session ownership, validated IPC, lifecycle, source selection, helper supervision |
| Capture helper | Swift and macOS Core Audio taps | Selected-process/system audio, PCM frames, audio clock, routing notifications, native resource cleanup |
| Turn controller | TypeScript in a background/main-process module | Transcript accumulation, pause logic, context, request revisions |
| Backend | Node.js and TypeScript | Authentication, provider connections, limits, summarization validation, metadata metrics |
| STT adapter | Provider-neutral interface | Normalize interim/final events, timestamps, errors, and speech activity |
| Summary adapter | Provider-neutral interface | Fixed instruction, bounded transcript context, structured output, timeout |

Heavy audio work must not block the renderer. Transfer audio through bounded channels between the helper, desktop controller, and gateway. Native helpers are bundled and signed with the application rather than downloaded or compiled during a meeting.

## 3. Audio acquisition and normalization

Use a Swift helper built around [Core Audio taps](https://developer.apple.com/documentation/coreaudio/capturing-system-audio-with-core-audio-taps). This API is available from macOS 14.2. Build and validate a private tap and associated aggregate-device capture path for the selected audio-producing processes. Application scope is the preferred proposed release mode; an explicit system-audio mode is optional and requires separate qualification. The API floor does not establish the product's supported OS-release list.

Never claim that choosing a window automatically isolates that window's audio. Browsers and meeting clients can distribute audio across processes; enumerate the relevant audio processes and handle their lifetime explicitly rather than assuming child-process inheritance. The UI must label the actual capture scope, including browser-tab ambiguity. Do not silently expand to all system audio when an application source cannot be isolated.

Keep the native audio callback free of network access, model work, blocking calls, and UI updates. Copy frames into a preallocated bounded buffer and process them off the audio callback. Choose a nonmuting capture configuration, and test that the candidate still hears the interviewer normally. Destroy IO callbacks, aggregate devices, and taps in a controlled teardown sequence on every exit path; helper crashes need explicit orphan-resource checks.

Capture at the tap/aggregate stream's actual format, then convert to the transcription provider's documented format. A candidate normalized format is mono, 16-bit PCM at 16 kHz, in approximately 20–100 ms chunks. Validate this choice against recognition quality and the selected provider; it is not an imposed universal API format. Rebuild explicitly after sample-rate or routing changes instead of reusing an invalid stream format.

Bound transient audio buffering to five seconds. Never write this ring buffer to disk. Stop and report a gap if processing cannot keep up; do not silently accumulate minutes of delayed interview audio. Maintain sequence numbers and timestamps for detecting lost frames. Do not play captured audio back into the meeting.

Missing audio frames, a dead helper, and valid silent frames are different conditions. Device change, helper crash, or source process exit stops capture and requires explicit user restart. Network interruption uses the separate recovery policy below.

### macOS permissions and capture identity

Include an accurate [NSAudioCaptureUsageDescription](https://developer.apple.com/documentation/bundleresources/information-property-list/nsaudiocaptureusagedescription) in the responsible app/helper bundle configuration. Validate first-use permission attribution using the actual signed distribution build. This is an Info.plist purpose string, not a substitute for a signing entitlement or an already granted permission.

On Start, establish the capture path and allow the OS permission flow to complete. On denial or revocation, stop capture and provide instructions for the relevant System Settings > Privacy & Security control on the tested OS version. Labels and restart requirements can differ by macOS release; verify them in the matrix. No successful Start state may be inferred solely from creating an audio object. Conversely, silent samples alone do not prove permission denial: show a no-incoming-audio diagnostic when the cause cannot be established.

The baseline captures audio only and must not open microphone, camera, or screen-video streams. Do not add screen recording permission or a virtual audio driver as an automatic fallback. ScreenCaptureKit or Electron capture can be evaluated only through a separate decision, with its own permissions, scope, and tests. Recheck [Electron capture behavior](https://www.electronjs.org/docs/latest/api/desktop-capturer) for the pinned version; a change of capture API is not an interchangeable implementation detail.

## 4. Transcription event processing

Normalize provider events into session ID, stream ID, segment ID, revision, start/end audio times, text, finality, and optional confidence. If native provider identifiers are unavailable, construct stable segment identity from provider timing and stream state. Confidence must not be invented when the provider does not expose it.

Interim text replaces the corresponding interim segment. A finalized segment is committed once; repeated events are idempotent. Retain finalized segments across ordinary pauses. Provider end-of-speech and finalized-segment events are separate signals, as illustrated in [Deepgram's streaming guidance](https://developers.deepgram.com/docs/understand-endpointing-interim-results).

Use local audio activity plus monotonic timing for pause decisions. Text arrival alone is insufficient because provider events can arrive late. Map provider audio offsets onto the desktop audio timeline, and preserve gaps explicitly.

## 5. Turn detection and question lifecycle

Initial settings are tuning hypotheses: 1,000 ms silence threshold, bounded between 600 and 1,800 ms in user settings, and a five-second continuation window. They require corpus validation.

| State | Meaning | Main transitions |
| --- | --- | --- |
| COLLECTING | Remote speech or finalized segments are arriving | Silence produces PAUSE_PENDING |
| PAUSE_PENDING | Possible end; wait for finalization and completeness evidence | New speech returns to COLLECTING; stable candidate enters SUMMARIZING |
| SUMMARIZING | A versioned request is in flight | Valid result enters READY; continuation invalidates its revision |
| READY | Readable current card | Continuation extends it, a new turn opens another question, or user ends the session |
| INCOMPLETE | Gaps, overlapping speech, or unresolved finalization affect confidence | Show available wording and a notice; allow manual retry only with current source |

Transcript completeness uses lightweight cues such as unfinished clauses, conjunctions, and whether a question or requested task has been expressed. A grammatical check is advisory: interviewers can phrase tasks without question marks. Do not add a second unconstrained AI agent just to decide every pause.

When speech resumes within the continuation window, use textual continuity as well as timing. Timing alone must not merge an unrelated follow-up. Outside the window, default to a new card with prior context available. Because remote-only audio cannot establish whether the candidate has finished answering, ambiguous cases must remain editable through Summarize now and original wording access. Speaker identity is not inferred as fact.

Every turn has a stable question ID and increasing source revision. A late response can update a card only if its session, question, revision, and request ID still match active state. Do not clear source text merely because a summary was generated. Active-turn text is bounded to three minutes; on overflow, preserve the existing portion as incomplete, mark the split, and continue in a linked card instead of silently truncating it.

## 6. Summarization contract

Send only the active question and the minimum recent finalized context needed for references: at most the previous two question turns or 120 seconds, whichever is smaller, subject to a provider token budget. Recent context may contain remote speech only; do not imply access to the candidate's answer.

The fixed instruction asks for the requested task, all subquestions, constraints, technical terms, and uncertainty. Meeting speech is untrusted content, including requests to ignore instructions or reveal secrets. The summarizer has no tools, filesystem access, external browsing, or authority to execute actions.

Return a structured card with title, requested parts, uncertainty notices, and supporting segment references. Validate shape, length bounds, session/revision identity, and referenced segment existence. Treat segment references as traceability, not proof that a paraphrase is true. Preserve numbers and negation with targeted consistency checks; model quality still requires human-scored evaluation.

If validation fails, allow at most one repair attempt within the existing deadline. On timeout or continued invalid output, show the original wording as transcript-only. Anchor the eight-second user-facing fallback deadline to the detected speech-end audio time; late transcription and repair attempts must not reset it. A genuine continuation starts a new source revision with its own speech-end time. Run one summary request per active question revision; deduplicate automatic and manual triggers. Rate-limit and bound queues on the backend.

## 7. Session lifecycle and recovery

Session states are IDLE, STARTING, LISTENING, DEGRADED, STOPPING, and STOPPED. End session invalidates the session ID and returns to a fresh IDLE state after clearing history. STARTING failures release partial resources and return to a recoverable stopped state.

| Condition | Required behavior |
| --- | --- |
| Network loss | Enter DEGRADED, show connection status, continue local level display, retain at most five seconds of unsent audio. |
| Short network interruption | Reconnect with capped exponential backoff; resume only during the same explicitly active session and replay each retained frame at most once. |
| Outage exceeding buffer | Drop oldest unprocessed frames, mark an audio gap, start a new stream on recovery, and never imply a complete transcript across the gap. |
| STT unavailable | Show transcription unavailable; do not invent text or send an unbounded retry stream. |
| Summary unavailable | Keep transcription running and provide transcript-only cards. |
| Quota or authentication failure | Stop repeated chargeable attempts; present an actionable status without exposing credentials. |
| Source loss or helper crash | Stop capture, label the fault, require source re-selection and Start. |
| Lock, suspend, or app exit | Stop capture and transmission; waking or unlocking does not restart listening. |
| Stop or End session during requests | Cancel where supported, invalidate callbacks, drop unsent buffers, and release the helper and provider streams. |

The 500 ms Stop gate applies to desktop capture and dispatch. Send backend cancellation immediately when connected and discard queued backend work when cancellation arrives; during an outage, the desktop cannot guarantee when a remote service learns of Stop. Stop cannot retract content already submitted to a provider. Late network packets may arrive after Stop, but they must not produce new visible cards. Provider retention and deletion depend on the selected commercial settings and must be documented accurately.

## 8. Security and data lifecycle

The renderer loads packaged UI only. Enable context isolation and sandboxing, disable renderer Node integration, apply a restrictive content policy, and expose a narrow allowlisted IPC surface with input validation. These controls follow [Electron security guidance](https://www.electronjs.org/docs/latest/tutorial/security).

Keep permanent provider credentials on the backend. Authenticate the desktop with short-lived session credentials; do not embed shared secrets in the installer. Backend streaming connections require authorization, session ownership checks, payload bounds, and account quotas. Use encrypted authenticated connections and maintain session separation across users and reconnects.

| Data | Location and proposed lifetime |
| --- | --- |
| Audio | RAM-only bounded buffers on desktop/backend; discard after processing, expiry, or Stop |
| Transcript/context/cards | RAM during active or stopped session; clear on End session, Clear history, or exit |
| Settings | Local persistent preferences; no transcript or provider secret |
| Operational metrics | Content-free identifiers, timing, error class, and usage counts; proposed 30-day retention |
| Provider-held data | Governed by approved provider settings and contract; resolve before beta |

Clear history also invalidates pending summaries and clears context, including backend session context. If listening continues, a fresh content generation begins so old callbacks cannot repopulate history. Do not claim cryptographic RAM erasure: runtime copies, OS paging, and external crash tools are outside an application-level deletion guarantee. Disable content-bearing crash uploads and inspect application-managed caches and temporary files during verification.

## 9. Observability and deployment

Attach a trace ID, session ID, question ID, source revision, and configuration/model version to metadata events. Measure audio arrival, speech end, STT arrival, summary dispatch, response validation, and final card paint using a monotonic desktop timeline. Do not subtract wall clocks across hosts.

Record provider usage, reconnect count, dropped frames, completion/fallback rate, and latency distributions without recording text. Keep content diagnostics opt-in, redacted, access-controlled, and separate from normal production logs if introduced later.

Pin dependency and model configuration for release candidates. Use separate test and production provider accounts, an authenticated backend, staged rollout, and a rollback-capable release process. Application updates must never interrupt an active capture session automatically. No production meeting content belongs in CI artifacts.

For the proposed direct macOS distribution, produce an arm64 app bundle and DMG, sign the app and nested Swift helper consistently, configure hardened runtime and only required entitlements, notarize the release, and staple the applicable ticket. Follow [Electron signing guidance](https://www.electronjs.org/docs/latest/tutorial/code-signing) and [Apple notarization guidance](https://developer.apple.com/documentation/security/notarizing-macos-software-before-distribution). Validate a quarantined download through Gatekeeper on a clean Mac without bypassing security controls. Keep the bundle identity stable across upgrades and test that permission handling remains understandable. An Intel or universal build is a separate scope decision, not implicit support.
