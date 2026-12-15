# System Architecture

Version 0.6.0 · 6 December 2026 · Implemented local transcription and question-turn cards

**Planned Practice architecture:** see the [Practice workflow and component contract](PRACTICE_WORKFLOW.md#10-planned-component-boundaries-and-records). Its proposed controller, confirmed-profile/question bank, microphone-only ownership and typed archives are separate from the implemented live-meeting pipeline below. No generative grader is selected or integrated.

## 1. Design baseline

The user requires a solution without a paid API or credit card. Capture and English speech recognition run on the Mac. Electron, React, and TypeScript provide the interface and controller; Swift/C handle capture and Apple SpeechAnalyzer/SpeechTranscriber.

There is no transcription gateway, hosted backend, provider key, or cloud fallback. Earlier cloud-STT proposals are superseded. Question-turn detection and cards use local deterministic rules. Semantic summaries remain future work and must preserve the no-paid-service constraint.

Live transcription requires macOS 26+, supported hardware/locale, and installed model assets. Capture-only mode retains the Core Audio tap API floor of macOS 14.2. Runtime checks establish availability. The tested environment is arm64/macOS 26.3, not every release above either floor.

```mermaid
flowchart LR
    Meeting[Selected meeting output] --> Tap[Private Core Audio tap]
    Tap --> Callback[C callback and level measurements]
    Callback --> Ring[Two-second mono PCM ring]
    Ring --> Conversion[Swift audio conversion]
    Conversion --> Speech[On-device SpeechAnalyzer]
    Speech --> Events[Interim and final text events]
    Events --> Store[Session controller and transcript store]
    Store --> UI[Live transcript interface]
    Conversion --> Clock[PCM timeline]
    Callback --> Activity[Sampled energy]
    Clock --> Turns[Question-turn state machine]
    Activity --> Turns
    Store --> Turns
    Turns --> Cards[Stable question card and history]
```

## 2. Component ownership

| Component | Technology | Responsibilities |
| --- | --- | --- |
| Renderer | React/TypeScript, sandboxed Electron | Sources, controls, model setup, levels, tentative/final text |
| Main process | Electron/TypeScript | Validated IPC, helper supervision, session generations, lifecycle |
| Capture helper | Swift/Core Audio | Process discovery, private nonmuting tap, aggregate device, source/route monitoring |
| Real-time callback | C11 | Level arithmetic and mono downmix into a preallocated SPSC ring |
| Recognition adapter | Swift/Speech framework | Asset readiness, format conversion, bounded analyzer input, text events |
| Transcript store | TypeScript | Range identity, revision replacement, final deduplication, bounded retention |
| Question-turn engine | Pure TypeScript | Audio-clock pause/completeness checks, related continuations, stable card IDs/revisions, manual capture, bounded history |

Recognition, buffer allocation, conversion, and IO never execute inside the audio callback. PCM stays inside the native helper/local framework. Only text, bounded native recognition metadata, status, and level measurements cross the helper protocol. Recognition mode is an allowlisted Start parameter: accurate or fast; no remote engine can be selected. The renderer receives no raw audio or native privileges.

## 3. Capture scope and buffering

The user selects explicit audio-process object IDs or the broader system-audio scope. Taps do not automatically inherit child processes. Browsers and meeting apps can distribute audio across processes; browser scope may include other tabs. Source labels describe the actual scope, and the application never silently expands it.

A private nonmuting tap and aggregate device provide float32 input. Unsupported formats fail clearly. Source identity combines audio-object ID and PID. Source exit, newly appearing related audio processes, route changes, and format changes stop capture and require review/restart. No authenticated participant roles are inferred.

The C callback downmixes interleaved or planar float32 frames into a two-second mono ring. It performs bounded arithmetic and lock-free atomic operations. The control queue drains up to three 100 ms chunks per tick. AVAudioConverter converts them into a SpeechAnalyzer-compatible format. AsyncStream input holds at most 20 chunks: application-owned audio buffering is approximately four seconds plus conversion overhead. Framework/OS storage needs separate resource benchmarking.

Overflow ends recognition and marks the transcript incomplete instead of joining text across an undisclosed audio gap. Captured audio is not played back. Generated tones and speech fixtures are explicit qualification playback actions.

## 4. Model setup and permissions

Availability discovery creates no capture tap. The helper checks engine support, English locale support, and asset state. **Prepare free English model** explicitly reserves the locale and installs Apple-managed assets. A one-time network download may be needed. Already-reserved locales are successful; errors produce retry guidance. Setup cannot begin during capture, and Start is blocked during setup.

The bundle supplies an accurate NSAudioCaptureUsageDescription. Start invokes normal system-audio authorization. Native errors, missing sources, and ambiguous silence remain distinct: creating an audio object does not establish audible access, and silent buffers do not identify a permission cause.

Recognition uses SpeechAnalyzer rather than legacy SFSpeechRecognizer. Apple documents that analyzer transcriber modules do not send voice audio to its servers. Meeting-output capture does not use a microphone fallback. Version 0.14 adds an explicit, separate microphone track described in [local meeting history](MEETING_HISTORY.md). No camera input, speech-server permission workaround, virtual audio driver or automatic remote fallback is introduced. On unsupported systems, users can explicitly disable live text and use capture-only mode.

## 5. Transcript delivery and identity

Results contain unchanged text, start/end audio times, finality, up to three alternatives of at most 2,048 UTF-16 code units, and up to 128 native confidence spans. Confidence offsets use UTF-16, are validated against the source, and are rebased for source trimming. Snapshots clone nested metadata. Missing confidence is unknown, never synthesized. Every helper belongs to one controller generation. The main process validates event size, types, and ranges and refuses obsolete helpers/generations.

Tentative results replace overlapping tentative ranges. Final ranges are immutable, repeated finals do not append duplicates, and phrases remain ordered by audio time. The store is bounded to 200 segments or 64,000 characters, with visible truncation. React renders escaped text rather than injected HTML.

The UI distinguishes tentative and finalized wording. Stop retains displayed words in RAM; the last draft stays marked unfinished. New Start clears the prior session. Clear is allowed after Stop so pending recognition cannot repopulate old text.

## 6. Lifecycle and recovery

| Condition | Behavior |
| --- | --- |
| Explicit Start | Validate selection/opt-in, reset text, prepare speech before capture IO, create a fresh generation |
| Assets unsupported/missing | Report support/setup failure; never choose a paid or remote recognizer |
| Recognition/conversion failure | Mark text incomplete/error; keep controls and level status usable |
| Input overflow | End recognition and disclose dropped audio; keep queues bounded |
| Source/route loss | Stop and require explicit review/Start |
| Stop | Invalidate generation immediately, reject late text, cancel input, destroy native resources, confirm helper closure |
| Unresponsive helper | Force termination after the 300 ms fallback interval; classify as a failure |
| Lock/suspend/exit | Stop; wake/unlock does not restart listening |
| Model-download failure | Offer retry without capturing or transmitting meeting audio |

Stop does not wait for additional words to finalize. The last displayed draft remains explicitly unfinished. Teardown disables the callback, stops IO, destroys IO registration and aggregate/tap resources, and surfaces cleanup errors. Separate observers may not see private objects; explicit destroy acknowledgement and process closure are essential evidence.

## 7. Security and content lifecycle

Load packaged UI only. Keep renderer sandboxing, context isolation, disabled renderer Node integration, a restrictive content policy, and narrow IPC methods. Main-process handlers check sender webContents and main-frame identity. The renderer uses connect-src 'none'; no application transcription network client exists.

| Data | Location and lifetime |
| --- | --- |
| Meeting PCM | Bounded native/framework RAM while active; no app recording file |
| Transcript | Main/renderer RAM until new Start, Clear, or exit |
| Language assets | Apple-managed model storage, separate from meeting content |
| Runtime cache/preferences | Local state without transcript content |
| Default diagnostic logs | No raw audio or transcript text |
| Qualification evidence | Deliberate synthetic fixtures, controlled text, metrics, screenshots, and hashes in ignored qualification/local/ |

Optional capture logging selects metadata fields only. No guarantee is made of cryptographic RAM erasure or control over OS paging/framework logs. Formal persistence/privacy inspection remains a release gate.

## 8. Build and qualification

Dependencies and lockfile are pinned. Bundle the Swift helper with an arm64 app. A local compiler overlay handles the detected obsolete Swift module map without modifying Command Line Tools. Version 0.6.0 builds into dist/v0.6.0/ and preserves the earlier capture app.

Local signatures are ad-hoc. Developer ID signing, entitlement review, notarization/stapling, Gatekeeper, clean-machine installation, and upgrade tests remain distribution gates. Updates must not replace an active capture automatically.

See [fidelity evaluation](FIDELITY_EVALUATION.md), [rapid-conversation qualification](RAPID_CONVERSATION_FIX.md), [question-turn implementation](QUESTION_TURNS_MILESTONE.md) and [question qualification](QUESTION_TURNS_QUALIFICATION.md) for the exact behavior and current evidence. Fine-grained finalized text chunks are assembled into complete lexical clauses before turn classification, preserving every original source slice. Isolated unpunctuated clauses use the existing quiet fallback. Final text is split into source-linked clauses in one synchronous question engine in the main process. Question/request clauses are grouped until a related continuation, likely answer, distinct new question, or pause establishes a boundary. Intermediate answer drafts are stored separately and can close earlier finalized wording without entering that card. Character-offset source slices preserve extraction lineage; full source ranges remain unchanged for audit. Native meter events supply quiet fallback and stalled-audio gating. No asynchronous summary jobs or timer callbacks can overwrite a newer card. Stop disables the engine before awaiting native teardown. Cards clone their source wording independently of transcript retention and remain readable after Stop.

The helper's `audioTimeMs` is the count of converted PCM frames submitted to SpeechAnalyzer divided by its sample rate. It shares the recognition-result timeline; wall-clock receipt time is not used to infer silence. Native meter energy is sampled every 100 ms and a stalled callback blocks automatic capture. This is a conservative energy heuristic with no speaker/overlap classifier. The implementation does not resolve referents, produce semantic summaries, or claim the full corpus/latency/release gates have passed.

Official references: [Core Audio taps](https://developer.apple.com/documentation/coreaudio/capturing-system-audio-with-core-audio-taps), [SpeechTranscriber](https://developer.apple.com/documentation/speech/speechtranscriber), [AssetInventory](https://developer.apple.com/documentation/speech/assetinventory), [speech permission distinctions](https://developer.apple.com/documentation/speech/asking-permission-to-use-speech-recognition), and [Electron security](https://www.electronjs.org/docs/latest/tutorial/security). Installed SDK declarations and sources were checked during implementation on 6 December 2026.

## Recognition priority and review

Accuracy first uses volatile results and native alternatives/confidence without `fastResults`; Faster captions includes that flag. Installed-English readiness is checked through the established inventory preset before loading the selected configuration. An option-rich module can report `supported` even when its installed locale is usable on the reference SDK; actual preparation/loading remains error-checked. The application does not request a model download or choose a remote fallback during Start.

The production recognizer has no evaluation references or expected answers. Evaluation scoring is separate from app inference. Critical review compares provider signals with selected source slices, so low confidence in a surrounding answer does not taint a different extracted question. The 0.65 confidence threshold is a conservative review heuristic, not a calibrated probability. Confidence may be high for wrong words or absent. No alternative is chosen automatically.


## Both-side transcripts and persistence (v0.14)

The user can explicitly add the default microphone input and enable local transcript saving before Start. Separate rings, analyzers and transcript stores keep microphone text out of question extraction. The main process journals accepted source-tagged revisions independently of bounded live retention. A History tab replays full saved sessions, labels unfinished text and supports explicit deletion. The source labels are not individual-speaker identification.

See [meeting history](MEETING_HISTORY.md) for the file schema, permission flow, generation guards, asynchronous writes, crash recovery, storage limits and qualification. Both new options start off; persistent text changes the retention contract only when saving is explicitly enabled. Existing default in-memory behavior remains available.
