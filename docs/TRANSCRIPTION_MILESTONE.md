# On-Device Streaming Transcription

Version 0.4.0 · 6 December 2026

## Scope and cost requirement

The user cannot use a paid API or credit card. This implementation uses Apple's built-in SpeechAnalyzer and SpeechTranscriber on macOS 26+, with English as the first language. It has no transcription backend, API key, subscription, or cloud-recognition fallback. Apple may download and update language-model assets; meeting audio is processed locally.

Capture-only mode keeps its macOS 14.2 API floor. The current qualified environment is Apple Silicon/macOS 26.3. Unsupported devices or systems receive a model/support status and can disable live text to continue using audio capture.

## Data path

```mermaid
flowchart LR
    Audio[Selected meeting output] --> Callback[Core Audio C callback]
    Callback --> Ring[Bounded mono float PCM ring]
    Ring --> Convert[Swift buffer conversion]
    Convert --> Speech[Apple on-device SpeechAnalyzer]
    Speech --> Events[Versioned interim and final events]
    Events --> Store[In-memory transcript store]
    Store --> UI[Electron transcript view]
```

The C callback continues computing level measurements. It also downmixes float32 interleaved or planar input into a preallocated single-producer/single-consumer mono ring. Ring capacity is two seconds at the source rate. Callback operations use arithmetic, indexed memory access, and lock-free atomics; no allocation, file/network IO, or speech API is called from the callback.

The native control queue drains chunks of up to 100 ms. AVAudioConverter converts them to a format selected through SpeechAnalyzer's compatibility API. A bounded AsyncStream holds at most 20 such chunks. Application-owned audio queues therefore remain bounded to approximately four seconds plus a small conversion buffer. Framework-internal storage and OS model memory are managed by Apple and require separate resource benchmarking.

Overflow stops recognition and marks the transcript incomplete instead of silently generating a complete-looking transcript across an audio gap. The audio level meter can remain usable while the user reviews the error and explicitly restarts.

PCM stays inside the native helper and Apple's local recognition path. Only level metrics, recognition status, and text events cross the helper's JSON-line channel to the desktop main process. The renderer's network policy remains `connect-src 'none'`.

## Model preparation

On launch, the application probes engine, locale, and asset availability without creating a capture tap. A **Prepare free English model** button appears when appropriate. This action reserves the English locale, requests Apple-managed asset installation, and waits for completion. It may download model assets; it does not capture meeting audio.

An already-reserved locale is successful: `AssetInventory.reserve` returning false means the reservation already existed. A failed setup gives an actionable retry message. Start is blocked during preparation, and setup cannot begin while capture is active. App exit terminates a running setup helper.

The implementation uses SpeechAnalyzer, not SFSpeechRecognizer or a server-recognition permission workaround. System-audio permission is still required for the Core Audio capture path. No microphone or camera stream is opened.

## Start and Stop

1. The UI sends an explicit source selection and a boolean transcription opt-in.
2. Start clears the previous in-memory transcript and creates a fresh controller generation.
3. With live text enabled, the helper prepares the local model and audio format before starting capture IO.
4. Volatile results replace drafts for the same audio range. Final results commit stable text.
5. Stop immediately invalidates the generation, blocks new displayed events, cancels native input, and confirms helper termination. Late text cannot repopulate the stopped session.

Stop does not relabel an unfinished draft as final. The last draft remains marked **Unfinished phrase**. Finalized text stays visible in RAM until a new Start, explicit Clear, or app exit. Clear is available only after Stop, preventing pending recognition from restoring pre-clear words.

## Transcript identity and bounds

Each result carries its audio start/end time and finality. The native stream belongs to one helper/controller generation. The TypeScript store replaces overlapping tentative ranges, rejects duplicate or conflicting revisions of finalized ranges, sorts phrases by audio time, and rejects malformed timestamps or excessive text.

The visible store is capped at 200 segments or 64,000 characters. Eviction sets a visible truncation notice. There is no default transcript file, recording archive, or background transcript logging. The optional capture qualification logger continues selecting metadata fields only, never transcript text.

## Files and commands

| Area | Files |
| --- | --- |
| PCM ring and downmix | `native/Meter.c`, `native/Meter.h` |
| On-device engine, assets, conversion, results | `native/CaptureHelper.swift` |
| Transcript identity and retention | `src/transcript.ts` |
| Session/late-event controls | `src/controller.ts` |
| Model setup and validated IPC | `src/main.ts`, `src/preload.ts`, `src/shared.ts` |
| Tentative/final UI | `src/ui/App.tsx`, `src/ui/styles.css` |
| Functional tests | `tests/transcript.test.ts`, `tests/controller.test.ts`, `tests/meter_tests.c` |
| Packaged real-speech qualification | `scripts/qualify-transcription.mjs`, `scripts/desktop-test.mjs` |

Run `npm run check`, `npm run package`, then `npm run qualify:transcription`. Run `npm run qualify` for capture regression. Versioned output is under `dist/v0.4.0/`, preserving the older capture build for rollback. Signing remains ad-hoc for local development; notarized distribution requires a separate release process.

## Acceptance and limits

Required functional checks cover real captured speech, both interim and final events, stable committed phrases, UI rendering, Stop freeze, clearing, bounded buffering, and capture regression. Synthetic tests use locally generated speech and save deliberate test evidence separately from normal application behavior.

The existing p95 1.5-second transcript target, multi-accent/technical-vocabulary corpus, real Zoom/Meet/Teams calls, Bluetooth routing, offline-OS verification, and two-hour resource tests still require dedicated qualification. The functional test is not evidence of those numerical or compatibility gates. Question-boundary summaries are not part of this implementation.

## Official references

- [Apple SpeechTranscriber](https://developer.apple.com/documentation/speech/speechtranscriber): device/locale support and progressive result APIs.
- [Apple AssetInventory](https://developer.apple.com/documentation/speech/assetinventory): system-managed language assets and reservations.
- [Apple SpeechAnalyzer session](https://developer.apple.com/videos/play/wwdc2025/277/): on-device streaming recognition design.
- [Apple speech permission guidance](https://developer.apple.com/documentation/speech/asking-permission-to-use-speech-recognition): distinction between legacy server recognition and on-device analyzer modules.

References reviewed on 6 December 2026. Installed SDK interfaces were also checked during implementation. External SDK behavior must be requalified when dependencies or OS versions change.
