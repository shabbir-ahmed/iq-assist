# Streaming Transcription Qualification

Version 0.4.0 · 6 December 2026

Status: PASS for local functional qualification of on-device English transcription on Apple Silicon/macOS 26.3. Broader accuracy, latency, compatibility, and distribution gates remain unqualified.

## Environment and evidence

| Item | Observed value |
| --- | --- |
| OS | macOS 26.3, build 25D125 |
| Architecture | arm64 |
| App/runtime | 0.4.0, Electron 45.6.1, React 19.3.1 |
| Speech engine | Apple SpeechAnalyzer / SpeechTranscriber; English, on-device |
| SDK/compiler | macOS SDK 26.2 and Swift 6.2.4 |
| Speech run | 6 December 2026, 02:24:58–02:25:13 Asia/Dhaka; original evidence uses UTC |
| Evidence | `qualification/local/transcription-2026-12-05T20-24-58-375Z.json` |
| Capture regression | `qualification/local/capture-2026-12-05T20-15-07-497Z.json` |
| Artifact identity | Speech report includes SHA-256 of app metadata, the packaged app.asar archive, and the native helper |
| Signing | Ad-hoc development build; not a notarized distribution release |

## Results

| Check | Result |
| --- | --- |
| TypeScript type checking | PASS |
| Controller and transcript tests | PASS, 23 tests |
| Native level/meter behavior | PASS |
| Interleaved and planar downmix | PASS |
| Bounded PCM ring and drop accounting | PASS |
| Concurrent PCM producer/consumer integrity | PASS, 200,000 generated frames accounted for as consumed or explicitly dropped |
| Core Audio discovery and invalid-Start resource checks | PASS |
| Idle startup | PASS, no capture before explicit Start |
| English model setup | PASS through the packaged app; no API key or paid provider used |
| Real audio → interim/final recognition | PASS using a generated spoken question played through an actual output process |
| UI final text and duplicate IDs | PASS |
| Stop and late text | PASS; clean helper exit in 6.21 ms; transcript stayed unchanged after Stop |
| Explicit Clear | PASS after Stop |
| Existing capture regression | PASS: 20 Start/Stop cycles, selected-process isolation, source exit, and startup/renderer isolation |

The spoken fixture and observed finalized text were identical:

> Describe a production incident. Explain your role, how you found the cause, and how you prevented it from happening again.

The final packaged-app run used the visible Start button and the Stop button beside the transcript. The screenshot was inspected with finalized text visible. The initial run at 02:14 also verified first-time model preparation; its evidence remains under qualification/local/. The capture regression used the same native-helper binary as the final speech run; the subsequent UI-only change added automatic transcript scrolling and a nearby Stop control.

The test also observed nonempty tentative results before finalization. Exact agreement on this one synthetic example does not establish general accuracy. The test does not measure p95 word/phrase display latency.

The app required no transcription account, subscription, credit card, or backend service. Model preparation used Apple's system asset manager. This verifies the implemented local engine; the run did not disable the Mac's network connection or perform a complete OS-daemon network audit.

## Remaining gates

- A versioned reference corpus covering accents, technical terms, numbers, negation, noise, and overlapping speech.
- The p95 1.5-second interim-text target and sustained CPU/RSS measurement.
- Long-session recognition, source/route changes during recognition, model failure/asset-removal recovery, and real-device suspend/lock.
- Actual Zoom, Teams, and Meet calls across the declared output-device matrix.
- VoiceOver and display scaling of the new transcript view.
- Formal persistence inspection, privacy-policy review, Developer ID signing, notarization, and clean-machine installation.

No full-product summary, question-boundary, or production-distribution test is marked passed by this milestone. Capture-only historical evidence remains in its own qualification document.
