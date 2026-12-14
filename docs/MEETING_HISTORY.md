# Both-side transcripts and local meeting history

Version 0.14.0 adds an optional microphone track and persistent local meeting transcripts. The existing meeting-output capture and question-card flow remain available. This is an English, on-device development prototype, not a guarantee that every spoken word is recognized correctly.

## Use it

1. Open **Audio setup**, choose the meeting’s audio-producing processes and enable live transcription. Prepare the free English model if needed.
2. Enable **Include my microphone** to transcribe your answers through the macOS default input. Enable **Save full transcript to local history** to retain the meeting. Both options start off on each launch and can only change while stopped.
3. Press **Start listening**. Allow system-audio access and, for the optional microphone track, microphone access if macOS asks. A denied microphone ends the requested session with a clear error; it does not silently fall back to meeting-only capture. Read-only permission status and **Check again** are available in Audio setup.
4. Read remote speech in **Live transcript**, and your input in **Your answers · microphone**. The microphone’s level and status appear in the full app; compact view shows its status and the local-saving indicator. Question extraction consumes meeting-output text only.
5. Press **Stop listening**. Unfinished recognized phrases stay marked as unfinished. No late recognition result is accepted after Stop. Stop does not wait for new final recognition, so a final phrase may remain tentative or may not have been recognized yet.
6. Open **History**, select a saved meeting, and read its timestamped transcript. Short adjacent fragments from the same source are grouped for readability; words are not summarized or corrected. Use **Show next 200 passages** for larger meetings. Saved text survives app relaunch and clearing the current live view.
7. Use **Open local folder** to inspect the files. To delete a saved meeting, press **Delete**, then **Delete permanently**. An active meeting cannot be deleted. Deleting a session removes that session folder only.

Use participants’ permission and the meeting’s assistance rules. Microphone capture is separate from the meeting app’s mute state: muting yourself in Zoom/Meet/Teams does not mute this app’s explicitly enabled microphone input. Use headphones to reduce remote playback leaking into the microphone track. Several remote people can share “Meeting audio,” and other nearby voices can enter “You · microphone.” These are source labels, not authenticated speaker identities or diarization.

## Local files and privacy

The main process stores sessions under `meetings/` inside Electron’s per-user application-data directory. The exact path is shown in Audio setup and opened through **Open local folder**. An isolated `IQA_RUNTIME_DIR` changes that root for qualification. Renderer IPC accepts validated session IDs, not arbitrary paths. Readers and appenders reject non-regular files without blocking on FIFOs.

Each session uses a random UUID directory containing:

| File | Contents |
|---|---|
| `session.json` | Schema version, ID, start/end times, status, selected recognition mode and whether the microphone was enabled |
| `transcript.jsonl` | Accepted recognized-text revisions with source, segment time range, final/tentative flag and native recognition metadata |
| `transcript.txt` | Readable source-grouped transcript generated on Stop or recovery; unfinished text is labeled |

No PCM/audio file is written by normal meeting capture. Text saving is opt-in and does not send text or audio to a transcription service. Model preparation may download Apple assets. Saved files are ordinary plaintext, not an encrypted vault. The app creates session directories with mode 0700 and files with mode 0600; OS backups, other software running as your user and filesystem access remain separate concerns. There is no automatic retention expiry: use explicit deletion when finished. Do not commit private sessions to Git.

The bounded live view still retains at most 200 segments / 64,000 characters per source. The disk journal receives every accepted segment revision before live-view eviction; earlier recognized words remain available in History. Storage does not reconstruct audio that recognition missed.

## Architecture and lifecycle

- A Core Audio process tap captures the selected meeting output. The existing C ring and meeting recognition configuration are retained.
- An explicitly enabled AVAudioEngine input tap uses a separate C ring and a second identically configured local SpeechAnalyzer/SpeechTranscriber. It opens only after Start and microphone authorization. Default input changes, an engine/format failure or missing callbacks stop the combined session for explicit recovery. Resource-limit errors are not bypassed.
- The helper tags microphone status/text/meter events. The controller keeps independent bounded transcript stores; microphone words do not enter question extraction. Unknown source tags are rejected. Each protocol line is bounded even when both tracks arrive in one stdout batch.
- Main-process session-generation guards send only accepted text to history. A serial asynchronous journal queue keeps file operations outside audio callbacks and recognition. Stop invalidates text synchronously and releases both sources; Quit waits for pending history writes. Storage errors do not disable Stop.
- A session transitions from `recording` to `completed` or `interrupted`. Recognition/capture failures produce incomplete records. On the next launch, an unfinished `recording` session is marked interrupted. Complete journal records recover, including a complete final JSON value without its newline; an incomplete trailing fragment is ignored. Unfinished text is never relabeled final.
- If writes fail or the data queue reaches 256 writes, a visible error warns that the local record is incomplete. Already accepted backlog writes drain; failed IO prevents further data appends, while finalization attempts to preserve readable earlier text and a `save-error` status. New archive starts are also bounded, with finalization capacity reserved. A damaged session is retained on disk; the app does not silently overwrite it. The current reader rejects a single journal above 128 MiB with an explicit error. Long-duration/device coverage remains release work.
- History replays source-specific revisions and presents chronological passages. Source changes, tentative/final boundaries, gaps over two seconds, one-minute ranges and large text blocks prevent inappropriate display merging. Original segments remain in the journal.

Apple documents [microphone usage descriptions and macOS audio-input entitlements](https://developer.apple.com/documentation/avfoundation/requesting-authorization-to-capture-and-save-media) and [simultaneous SpeechAnalyzer resource limits](https://developer.apple.com/documentation/speech/speechanalyzer). The native helper uses normal authorization and the default analyzer resource policy; it does not alter privacy databases or force resource-limit overrides.

## Validation

Run from the source checkout on the supported Mac:

```sh
npm run package
npm run check
npm run qualify:history
npm run qualify:history -- --expect-microphone-denied
npm run qualify:history -- --microphone
npm run qualify:transcription
npm run qualify:fidelity
npm run qualify:navigation
npm run qualify:compact
npm run qualify:menu
```

The denial case applies only when the packaged app’s microphone authorization is already denied; the command never changes macOS permission. The optional microphone case explicitly opens the real default input and plays generated speech through the default output. A controlled speaker-to-microphone path is needed to observe recognized microphone words; headphones can make that acoustic test invalid. That run is not proof of speaker isolation or real meeting-client routing. Other commands keep microphone and saving off unless explicitly enabled.

Unit checks cover complete history beyond the live cap (1,300 segments across both sources), source-specific revision collapse, unchanged finalized words, unfinished tails, crash recovery/torn writes, disabled persistence, stale/late generations, storage failure, session isolation, traversal/symlink rejection, active deletion and explicit stopped deletion. Controller checks cover opt-in validation, mic-only exclusion from question cards, late-event freezing and valid coalesced protocol batches. Passage tests verify unchanged words, source/unfinished boundaries and timestamps beyond 24 hours.

Packaged history qualification uses generated speech through actual selected-process capture. It checks local files, active-deletion refusal, unchanged saved wording after Clear and relaunch, History rendering and explicit deletion. The microphone case additionally requires finalized fixture words from that input, compares finalized source segments with saved records, and uses visible compact Stop while both sources are active. Recorded dual-source runs use Accuracy first. Raw reports, runtime data and screenshots stay ignored under `qualification/local/meeting-history/`. The exact completed checks and any microphone-access limitation are recorded in [project status](../PROJECT_STATUS.md).

Before a release, also qualify actual consented two-person exchanges with headphones, independent microphone speech, overlapping audio, permission grant/revoke/regrant, default-input changes, disk-full/unavailable-folder behavior, renderer/helper failures, long meetings and the Zoom/Meet/Teams/device matrix. The deferred human follow-up study remains separate and pending.


Version 0.14.1 hardens recovery, metadata validation, write bursts, microphone-only Clear and interruption status following [adversarial testing](ADVERSARIAL_TESTING.md). Renderer loss and simulated lock/sleep now retain their interruption context, and protocol failures cannot be finalized as successful sessions.
