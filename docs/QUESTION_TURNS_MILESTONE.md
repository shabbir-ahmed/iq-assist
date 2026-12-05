# Completed question turns and stable cards

Version 0.5.0 · 6 December 2026 · Implemented local prototype

## Outcome and scope

A candidate can read **What they asked** after a likely question ending. The card contains grouped original transcript wording, with source ranges and up to 50 cards of in-memory history. It remains readable while new speech is collected. Explicit Start/Stop controls capture, transcription, and turn detection together.

The feature is free and on-device. It uses the existing macOS 26+ English transcription engine; capture-only mode retains its macOS 14.2 API floor. Apple Silicon/macOS 26.3 is the qualified local environment. No model API, backend, new dependency, microphone, global shortcut permission, or network transcription path is introduced.

This milestone extracts wording; it does not generate answers or compress questions into semantic summaries. “What they asked” describes selected audio, without verifying the speaker's role. Original wording can contain recognition errors. Referential continuity is heuristic; it does not establish what “that” means.

## Processing contract

1. Explicit Start resets the transcript, candidate turn, card history, and generation. Pause preference persists for the app process.
2. Accepted interim/final transcript events enter the engine after range/type/size validation. Revised drafts replace overlapping drafts. Final wording remains immutable in the transcript store.
3. The helper emits `audioTimeMs` on the same converted-PCM timeline as recognition ranges. Meter energy and a callback-stall flag accompany it. Receipt time and wall-clock timers do not finalize cards.
4. RMS at or above 0.0006 (about −64 dBFS) counts as activity. This is a sampled energy gate, not voice activity detection. Meter cadence is approximately 100 ms; brief events between samples can be missed.
5. Automatic capture requires finalized, meaningful wording, a question/request cue, no obvious dangling conjunction/incomplete ending, and a healthy audio clock with sufficient quiet after both the latest activity and the candidate's source end.
6. Pause defaults to 1,000 ms. The UI offers 800, 1,000, 1,500, and 2,000 ms; IPC validates an integer in the 600–2,500 ms range. Unpunctuated wording waits at least 1,800 ms. No setting promises total end-to-end latency: recognition finalization can take longer.
7. An unresolved interim stays explicitly **waiting for stable transcript wording** with manual capture available. Incomplete or ambiguous wording is held without an automatic card. No confidence score or fabricated completion is supplied.
8. A related continuation within five seconds of source audio time can extend the same card. Leading conjunctions and references are cues; explicit topic-switch wording or a larger gap starts another turn. Distinct recognized questions create another card. Late finalized ranges are separated using their audio gap; automatic publication of the preceding candidate also requires recorded quiet evidence.
9. Manual capture commits available meaningful wording immediately. Drafts, unfinished wording, ambiguous intent, buffer overflow, or stalled timing produce **Check wording** and explicit warnings. Repeating the action on unchanged wording returns the same card. A later finalized revision can reconcile a manually captured draft in the same card.
10. Stop disables the engine synchronously, rejects late events, and leaves cards unchanged. Source loss, transcription errors, and native failures stop detection; retry needs explicit Start. Stop never forces a tentative phrase into a completed card.

## Stability and identity

Each card has a session-derived ID, monotonically increasing revision, source start/end times, original source segments, capture mode, quality status, and warnings. Updating a candidate does not mutate the visible card. The visible card changes only when a settled revision is committed or a distinct completed/manual card replaces it. Earlier cards are retained in history. Snapshots and manual-return values clone nested source data.

A standalone statement after a completed card is held separately for manual capture. Obvious filler/acknowledgments are suppressed. A distinct later question can replace ambiguous uncaptured context rather than include unrelated preceding conversation. The latest card stays visible during this collection.

IPC is restricted to the trusted main frame: `question:capture` and `question:pause`. The renderer has no native privileges, raw PCM, or tool execution path. Transcript content is rendered as text, including markup-like input. The local ⌘Enter shortcut works only while the app has focus and meaningful uncaptured text exists.

## Bounds and data lifetime

| Item | Bound / behavior |
| --- | --- |
| Active candidate | 200 source segments, 16,000 characters, or 180 seconds of source range |
| Overflow | Stop auto-publication; retain available wording; disclose incomplete content; manual capture or fresh session available |
| Card history | Latest 50, with oldest removed first |
| Historical quiet windows | Latest 100 plus the active quiet interval; no audio stored |
| Transcript view | Existing 200-segment / 64,000-character bound with truncation disclosure |
| Storage | RAM until new Start, explicit clear after Stop, or process exit |

Cards own source copies, so transcript-view truncation does not remove the source of retained cards. Clear explicitly removes both transcript and cards after Stop. No app-managed recording, transcript archive, or content log is added. Qualification scripts deliberately save generated fixtures and evidence under ignored `qualification/local/`; those are not private meeting recordings.

## Files and interfaces

| File | Responsibility |
| --- | --- |
| `src/questions.ts` | Pure synchronous turn and card state machine |
| `src/controller.ts` | Generation ownership, accepted event delivery, manual/pause API, lifecycle freeze |
| `native/CaptureHelper.swift` | Converted-PCM timeline for alignment with speech results |
| `src/shared.ts`, `src/preload.ts`, `src/main.ts` | Typed narrow IPC and trusted-frame validation |
| `src/ui/App.tsx`, `src/ui/styles.css` | Stable card, uncertainty, source expansion, history, manual action, pause setting |
| `tests/questions.test.ts`, `tests/controller.test.ts` | Deterministic boundary, identity, retention, and cancellation checks |
| `scripts/qualify-questions.mjs` | Generated spoken turns through actual capture/recognition and packaged UI |

## Qualification requirements

Run `npm run check`, `npm run package`, `npm run qualify:questions`, and the existing capture/transcription qualification scripts on the final package. Record executable/app hashes, OS, checks, failures, fixture wording, and screenshots. Qualification playback selects only the generated-audio process; it must not inspect or capture an active private meeting.

Deterministic tests must cover finalization gating, subthreshold hesitation, continuation revision, distinct follow-ups, incomplete/unpunctuated text, numbers/negation, filler, noisy/stalled input, delayed finals, manual/automatic idempotence, draft reconciliation, empty final removal, session reset, Stop/fault freeze, clones, overflow, and 50-card retention. Integration tests must verify the same behavior through controller protocol and trusted IPC.

Actual packaged testing must demonstrate multipart speech, a controlled short hesitation, original-source retention, a distinct follow-up, stable previous cards, manual uncertainty capture, pause-setting interaction, Stop from beside the card, and explicit clearing. Preserve actual recognized wording; do not rewrite evidence to match the expected fixture.

Before release, extend the annotated corpus with multiple real voices, accents, technical terms, 300/700/1,500 ms hesitations, long pauses, topic switches, nonquestions, noise/music, overlap, and contextual follow-ups. Score premature endings, splits/merges, requested units, critical constraints, completion rate, and p95 latency against the main test plan. Run Zoom/Teams/Meet, output-device, permission, accessibility, sleep/wake, and two-hour soak gates separately.

## Known limitations

Energy is not speech classification. Persistent music/noise can block automatic cards; very quiet speech or missed energy samples can encourage early boundaries. Language cues can misclassify statements, merge contextual follow-ups, or split one multipart question after a long pause. ASR omissions, false punctuation, and misrecognized terms pass through into cards. Silence cannot establish permission state or speaker identity. Overlap is not reliably detected. Manual capture and source expansion are the immediate fallback.

Overflow is disclosed rather than automatically split into linked cards, so the corresponding full product requirement remains open. There is no measured promise of 98% fidelity, three-second p95 cards, or universal meeting-client compatibility in this prototype.
