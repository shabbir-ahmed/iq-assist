# Completed question turns and stable cards

Version 0.6.0 · 6 December 2026 · Implemented local prototype

## Outcome and scope

A candidate can read **What they asked** after a likely question ending. The card contains grouped original transcript wording, with source ranges and up to 50 cards of in-memory history. It remains readable while new speech is collected. Explicit Start/Stop controls capture, transcription, and turn detection together.

The feature is free and on-device. It uses the existing macOS 26+ English transcription engine; capture-only mode retains its macOS 14.2 API floor. Apple Silicon/macOS 26.3 is the qualified local environment. No model API, backend, new dependency, microphone, global shortcut permission, or network transcription path is introduced.

This milestone extracts wording; it does not generate answers or compress questions into semantic summaries. “What they asked” describes selected audio, without verifying the speaker's role. Original wording can contain recognition errors. Referential continuity is heuristic; it does not establish what “that” means.

## Processing contract

1. Explicit Start resets the transcript, candidate turn, card history, and generation. Pause preference persists for the app process.
2. Accepted interim/final transcript events enter the engine after range/type/size validation. Revised drafts replace overlapping drafts. Final wording remains immutable in the transcript store.
3. The helper emits `audioTimeMs` on the same converted-PCM timeline as recognition ranges. Meter energy and a callback-stall flag accompany it. Receipt time and wall-clock timers do not finalize cards.
4. RMS at or above 0.0006 (about −64 dBFS) counts as activity. This is a sampled energy gate, not voice activity detection. Meter cadence is approximately 100 ms; brief events between samples can be missed.
5. Fine-grained finalized chunks are assembled across result boundaries until a sentence ending or quiet fallback, then processed as source-linked clauses. This prevents word-sized results such as “Use”, “it”, and “most 100 megabytes” from being mistaken for separate turns. Incoming recognition results are split into sentence-sized clauses before question classification. A finalized, meaningful, complete question followed by a distinct question or likely answer is closed using that linguistic boundary, even without a one-second pause. A likely answer draft can close an earlier finalized question but cannot contribute tentative wording to that card. Incomplete questions, ellipses, and bare requests are held rather than completed with the following answer. A stalled audio flag defers automatic publication; pending completed turns are bounded and cannot publish after Stop.
6. Without a clear linguistic boundary, automatic capture requires a healthy audio clock and sufficient quiet after both activity and the question source end. Pause defaults to 1,000 ms. The UI offers 800, 1,000, 1,500, and 2,000 ms; IPC validates an integer in the 600–2,500 ms range. Unpunctuated wording waits at least 1,800 ms. No setting promises total end-to-end latency: recognition finalization can take longer.
7. Interim text stays separate from the finalized question candidate; unresolved question continuations stay explicitly **waiting for stable transcript wording** with manual capture available. Incomplete or ambiguous wording is held without an automatic card. No confidence score or fabricated completion is supplied.
8. A related continuation within five seconds of source audio time can extend the same card. Leading conjunctions and references are cues; explicit topic-switch wording or a larger gap starts another turn. Distinct questions and intervening responses separate turns independently of audio gaps. Related clauses such as role, cause, and outcome can stay with the original multipart request until settled. This is local English cue matching, not speaker diarization or semantic comprehension.
9. Manual capture commits available meaningful wording immediately. Drafts, unfinished wording, ambiguous intent, buffer overflow, or stalled timing produce **Check wording** and explicit warnings. Manual capture selects the latest question group within a multi-turn draft when one is recognizable. Repeating the action on unchanged wording returns the same card. When a broad interim batch finalizes, preceding questions are processed without overwriting the selected manual card ID; history is ordered by source range and character offset. A later finalized revision can reconcile a manually captured draft in the same card.
10. Stop disables the engine synchronously, rejects late events, and leaves cards unchanged. Source loss, transcription errors, and native failures stop detection; retry needs explicit Start. Stop never forces a tentative phrase into a completed card.

## Stability and identity

Each card retains selected character slices (`sourceId`, `startOffset`, `endOffset`) into full, unchanged source segments. A single source segment can contain several questions and answers; expanded source wording therefore may include surrounding conversation. Source timestamps remain the recognizer's segment times. No word-level times are invented; multiple extracted questions can share a broad source range.

Each card has a session-derived ID, monotonically increasing revision, source start/end times, original source segments, capture mode, quality status, and warnings. Updating a candidate does not mutate the visible card. The visible card changes only when a settled revision is committed or a distinct completed/manual card replaces it. Earlier cards are retained in history. Snapshots and manual-return values clone nested source data, including confidence ranges and alternatives. Selected critical wording can add native-confidence/alternative review warnings without modifying the card text. See [measured fidelity and limitations](FIDELITY_EVALUATION.md).

A standalone statement after a completed card is held separately for manual capture. Obvious filler/acknowledgments are suppressed. A distinct later question can replace ambiguous uncaptured context rather than include unrelated preceding conversation. The latest card stays visible during this collection.

IPC is restricted to the trusted main frame: `question:capture` and `question:pause`. The renderer has no native privileges, raw PCM, or tool execution path. Transcript content is rendered as text, including markup-like input. The local ⌘Enter shortcut works only while the app has focus and meaningful uncaptured text exists.

## Bounds and data lifetime

| Item | Bound / behavior |
| --- | --- |
| Active candidate | 200 source fragments, 16,000 selected characters, 64,000 original source characters, or 180 seconds of source range; an unassembled final clause has the same bounds |
| Overflow | Stop auto-publication; retain available wording; disclose incomplete content; manual capture or fresh session available |
| Card history | Latest 50, with oldest removed first |
| Interim text | 200 source segments / 16,000 characters, independent of finalized candidates |
| Final deduplication | Latest 200 range/identity records, without retaining their full text |
| Completed turns waiting during a stall | Latest 50; Stop freezes and new Start clears them |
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
| `tests/questions.test.ts`, `tests/rapid-questions.test.ts`, `tests/controller.test.ts` | Deterministic boundary, identity, retention, and cancellation checks |
| `scripts/qualify-questions.mjs`, `scripts/qualify-rapid.mjs` | Generated multipart and rapid two-voice turns through actual capture/recognition and packaged UI |

## Qualification requirements

Run `npm run check`, `npm run package`, `npm run qualify:questions`, `npm run qualify:rapid`, and the existing capture/transcription qualification scripts on the final package. Record executable/app hashes, OS, checks, failures, fixture wording, and screenshots. Qualification playback selects only the generated-audio process; it must not inspect or capture an active private meeting.

Deterministic tests must cover finalization gating, subthreshold hesitation, continuation revision, distinct follow-ups, incomplete/unpunctuated text, numbers/negation, filler, noisy/stalled input, delayed finals, manual/automatic idempotence, draft reconciliation, empty final removal, session reset, Stop/fault freeze, clones, overflow, and 50-card retention. Integration tests must verify the same behavior through controller protocol and trusted IPC.

Actual packaged testing must demonstrate multipart speech, a controlled short hesitation, original-source retention, a distinct follow-up, stable previous cards, manual uncertainty capture, pause-setting interaction, Stop from beside the card, and explicit clearing. Preserve actual recognized wording; do not rewrite evidence to match the expected fixture.

Before release, extend the annotated corpus with multiple real voices, accents, technical terms, 300/700/1,500 ms hesitations, long pauses, topic switches, nonquestions, noise/music, overlap, and contextual follow-ups. Score premature endings, splits/merges, requested units, critical constraints, completion rate, and p95 latency against the main test plan. Run Zoom/Teams/Meet, output-device, permission, accessibility, sleep/wake, and two-hour soak gates separately.

## Known limitations

Question/response matching uses English language and punctuation heuristics and can still misclassify unusual phrasing, quoted questions, or missing/incorrect punctuation. The original source remains available. These rules have no authenticated speaker identity. Energy is not speech classification. Persistent music/noise can block automatic cards; very quiet speech or missed energy samples can encourage early boundaries. Language cues can misclassify statements, merge contextual follow-ups, or split one multipart question after a long pause. ASR omissions, false punctuation, and misrecognized terms pass through into cards. Silence cannot establish permission state or speaker identity. Overlap is not reliably detected. Manual capture and source expansion are the immediate fallback.

Overflow is disclosed rather than automatically split into linked cards, so the corresponding full product requirement remains open. There is no measured promise of 98% fidelity, three-second p95 cards, or universal meeting-client compatibility in this prototype.
