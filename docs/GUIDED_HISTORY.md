# Guided interview saving and history

**Current interface (v0.27):** open **Mock interview**. Upload/paste your resume, check the compact selected details and press **Start interview** to confirm and start in one action. Voice/saving controls are inside optional **Interview options**; active sessions keep one toolbar timer and Pause/End/Stop. Detailed review is expandable. See the [current quick-start guide](MOCK_INTERVIEW_QUICK_START.md); the contracts and source/media protections below still apply.

**Review update (0.23.0):** [Guided post-session review](GUIDED_POST_SESSION_REVIEW.md) adds per-question coverage criteria, labeled source guidance and optional candidate self-assessments. New archives use schema 2; schema 1 remains read-only compatible without rewriting. The original saving choice also governs applied reflections. History shows the last saved snapshot; later reflections can be missing after interruption or saving failure.

**Pin recovery update (0.22.1):** [Bounded native pin recovery](COMPACT_PIN_RECOVERY.md) now addresses the diagnosed native-drop condition and passed ordinary-runner acceptance. Historical Compact failures below remain retained; the original spontaneous platform trigger remains unconfirmed.

Implemented in **0.22.0 (build 25)** · 20 December 2026 · macOS development prototype.

## Candidate instructions

1. Confirm your CV in **Guided interview**. Before Start, optionally choose **Save this interview on this Mac**. Saving is **off by default**, fixed for the entire interview, and resets to off for a new interview or launch. Confirming a CV alone does not save it.
2. Answer normally through typing or explicit Record → Finish → Review → Confirm. **Keep attempt and start another** retains earlier wording and corrections. Saving never starts recording/playback or grades an answer.
3. Check the saving status. **Saving pending** means recent text may still be missing from disk. A storage error keeps in-memory answers and Stop available; it does not promise a complete archive.
4. Open **History → Guided** and select an interview. Expand its questions, evidence, original recognized wording, candidate corrections and earlier attempts. Opening is read-only: it never resumes that interview, starts a timer or opens media. A separate existing live session continues under its cross-page controls.
5. To delete, End or Stop an active/paused interview first. Choose **Delete interview…**, check the named record and permanent scope, then explicitly confirm or Cancel. All journal snapshots/attempts of that one archive are removed. Current RAM text, original CV files, Meetings, manual Practice and OS backups remain separate.
6. If deletion is interrupted, relaunch to retry its durable named cleanup. Resolve disk/access problems if cleanup still fails. Archive reads are blocked while durable cleanup is uncertain. There is no app undo or secure-erasure guarantee.

**Open Guided folder** opens the fixed app-managed location. Files are local plaintext; this feature does not encrypt them. Use app deletion controls instead of editing a running journal. Do not include private transcripts in Git or issue reports.

## Stored scope

| Saved only with opt-in | Not copied by this feature |
| --- | --- |
| Exact posed questions, planner/template version/reason and source evidence | Full CV/PDF/TXT or full pasted source preview |
| Confirmed CV facts, selected original excerpts/spans and imported provenance when present | Unselected CV text or standalone remembered profiles |
| Final/tentative recognized segments, relative times, recognition and capture metadata | Audio or speaker identities |
| Original recognized wording, candidate edits, confirmed wording and earlier attempts | Automatic correctness, grammar or delivery grades |
| Skipped/unsubmitted answers, timer snapshot and terminal/interrupted state | Live session restoration or automatic recording/playback |

Candidate-added facts have no CV excerpt. Attribution preserves supplied/confirmed wording; it does not prove a claim. Empty/failed microphone attempts never invent recognized source. Existing [microphone](GUIDED_MICROPHONE_ANSWERS.md), [playback](GUIDED_QUESTION_PLAYBACK.md) and [session](GUIDED_TEXT_INTERVIEW.md) ownership and Stop rules remain.

## Architecture and recovery

`GuidedInterviewController` owns a default-false consent field and locks it while any summary exists. Clear/New interview resets it. `GuidedHistory` observes trusted controller snapshots only. Renderer IPC cannot submit paths/archive content; it supports status/list/read, named deletion planning/confirmation and opening the fixed folder. Existing sender/main-frame checks apply. There is no archive-to-live coordinator or media loading API.

The separate `guided/` namespace under Electron `userData` contains `sessions/<UUID>.jsonl` and `deletions/<UUID>.json`. Meeting/manual Practice schemas are unchanged. Directories use `0700`, files `0600`. Readers refuse unsafe IDs, symbolic/hard links, non-regular files, ownership mismatch, broad permissions and oversized input. Closed schemas validate bounds, original segment reconstruction, attempt numbering and exact CV/answer evidence. These are not file authentication: owners can edit plaintext.

Writes are serial, bounded and coalesced for 150 ms: at most eight pending sessions, 32 queued jobs, 500 managed sessions, 8 MiB per snapshot and 32 MiB per journal. Wording/phase changes queue immediately; timer-only changes checkpoint roughly every 15 seconds. Existing 24-question/four-attempt, 200-segment/16,000-unit source and 4,000-unit confirmed-answer bounds remain.

Each complete JSONL snapshot has an increasing sequence. Append syncs the file; compaction uses private temporary write/sync/rename/directory-sync. Startup removes uncommitted private temporary copies. A torn JSON/UTF-8 tail recovers only the last complete validated snapshot, labelled **interrupted**. Missing later wording is never synthesized or confirmed. Active/paused records without a matching live owner after relaunch also become interrupted. Readable earlier snapshots after a current save error are labelled incomplete. Historical monotonic deadlines never restart timers.

Deletion binds a random confirmation token to the named UUID and current byte fingerprint. Changed bytes invalidate it. Main-process protection covers active and paused records. A durable intent precedes unlink and is replayed idempotently at startup. Intent/cleanup uncertainty blocks reads until relaunch; deleted runs cannot recreate their archive from later notifications. Reads use a deletion epoch to reject stale results; UI requests are scoped to the mounted/latest view request. Unreadable records remain listed for explicit deletion or folder inspection.

End/Stop/expiry queue terminal snapshots. Graceful quit drains Guided and existing stores. Crash recovery can lose the coalescing window and later unflushed input; the UI states this. This does not establish host power-loss or backup durability.

## Acceptance and end-to-end requirements

| ID | Required behavior | Verification |
| --- | --- | --- |
| GH-01/02 | Off at launch; setup/unsaved recognized and corrected text leave no archive | Unit and packaged default/opt-out/sentinel checks |
| GH-03 | Exact questions/evidence, source finality, originals/corrections and retakes survive; consent locks | Unit/schema tests; packaged UI/IPC with injected microphone protocol |
| GH-04/06 | Open/relaunch is read-only, media-free and does not restore consent/session | Packaged state, control and child-dispatch assertions |
| GH-05 | Cancel keeps records; clearing RAM preserves archive and resets consent | Packaged UI |
| GH-07 | Visible storage failure preserves RAM/Stop and labels incomplete history | Unit and packaged private-file access failure |
| GH-08 | Crash/torn UTF-8 recovers only complete exact snapshots without confirmation | Unit replay; forced packaged process exit/relaunch |
| GH-09 | Changed bytes invalidate named deletion confirmation | Unit and packaged filesystem mutation |
| GH-10/11 | Delete removes only one archive; interrupted cleanup retries exact durable scope | Unit fault injection; packaged selected-file unlink failure/relaunch |
| GH-12 | Actual 760×650/200% history remains scrollable without horizontal overflow | Native bounds/render opportunity/layout and inspected screenshot |
| GH-13 | Private modes, namespace separation and omission of unsaved/full CV/audio | Unit unsafe-path/schema checks; packaged managed-file scan |

Use Node from `.nvmrc` on the supported Mac:

```sh
npm run typecheck
npm test
npm run package
npm run test:native
npm run qualify:guided-history
```

The runner uses synthetic data in its own `IQA_RUNTIME_DIR`, renderer offline and a loopback-only test debugger. Microphone children/protocol and a selected unlink error are injected; this suite opens no actual microphone and adds no production test IPC. Preserve failed attempts, source/artifact hashes and local evidence. Run relevant existing guided/voice/microphone, Practice/import/history, meeting history/navigation/menu regressions after cross-feature changes.

## Evidence and limits

Initial packaged qualification passed **13 groups**, alongside typechecking, **488 tests** and native checks. The report is `qualification/local/guided-history/2026-12-20T09-55-11-570Z/report.json`; final evidence and regression links belong in `PROJECT_STATUS.md` and the local verification summary. Ignored reports are machine-specific, absent from a fresh clone.

The storage suite does not qualify native permission/device handling, ASR accuracy, physical VoiceOver/keyboard or participant usability, real-time 15-minute soak, actual disk-full/host-power-loss behavior, OS backup removal or secure erasure. Owner-deferred human recordings and independent technical review remain pending. No grading, provider call, research, upload or distribution capability was added.

Cross-feature qualification has an unresolved Compact pin-state failure during background capture: four current-build attempts failed, while baseline/simple probes and a native-traced current run passed. No production pin fix is claimed. The import regression retained two animation-frame timeouts before its bounded render-opportunity runner passed. See [current status](../PROJECT_STATUS.md) and the full verification summary rather than treating all regression attempts as passing.
