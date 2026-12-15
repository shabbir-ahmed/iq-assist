# Opt-in Practice saving and history

App 0.17.0 (build 20) · 15 December 2026 · P2b development prototype

Practice now has independent local saving choices, remembered-profile reuse, read-only session history and explicit deletion. This completes the implemented P2 import/persistence slice alongside [local PDF/TXT import](RESUME_IMPORT.md). This guide records the P2b storage milestone. Current 0.18.0 also supports [P3a microphone answers](PRACTICE_MICROPHONE.md), with original slices/finality and unfinished status preserved separately from corrected/confirmed text. Draft templates and candidate-owned self-assessment remain; no model grading is added.

## Choose retention before Start

Both options are **off whenever the app launches**, and are fixed for a session once Start succeeds. Stop does not unlock them for the same session. End/clear the summary to choose settings for a new session; Clear in-memory Practice draft resets both options to off.

| Remember this profile | Save this Practice session | App-managed content |
|---|---|---|
| Off | Off | No profile/session record. Current Practice content is memory-only. |
| On | Off | At Start, save included confirmed facts and their necessary selected source excerpts/provenance. No answers/session archive. |
| Off | On | Save the exact posed questions, their used facts/excerpts, typed/recognized working drafts, original microphone slices/finality and capture/unfinished status, original/confirmed answer revisions, references, help use and candidate self-assessments. No reusable profile copy is created. |
| On | On | Create both a remembered profile and an independently attributable session archive, linked by the saved profile ID. |

Session saving therefore retains **used profile excerpts even when Remember this profile is off**. The full extracted resume, unselected extraction, original PDF/TXT and audio are not copied into these records. If a candidate explicitly includes resume text in an answer or selected fact, that selected/typed content is within the disclosed saving scope.

A remembered profile is an immutable snapshot at Start. Later in-memory profile edits are not added to that saved copy. A later explicitly opted-in Start creates another copy/ID. A profile loaded from history can also be linked as the source of a new session without creating another reusable profile; saving that session still includes its own used-fact snapshots.

## Reopen and reuse

1. In **Practice interview**, confirm profile facts, choose retention options and Start.
2. Saving status distinguishes pending writes, an acknowledged latest session snapshot, a saved profile snapshot and errors. Keep the app open while saving is pending. Stop remains available on failure; accepted in-memory text stays visible.
3. Open **History → Practice**. **Meetings** remains a separate history choice. Refresh lists saved Practice records; opening a session is read-only and never starts Practice, audio or a model.
4. Open a remembered profile and choose **Use as draft profile**. End/clear an existing current session first. Replacing current resume/facts requires a second action. Loading restores selected facts/excerpts only, marks facts unconfirmed and loads no old answer as new evidence. Confirm the desired facts before profile-grounded Start.
5. **Clear in-memory Practice draft** leaves saved sessions, remembered profiles and meeting archives untouched. A fresh app launch does not automatically restore a profile/session; explicitly choose a saved profile in history.

Read-only summaries preserve exact question/bank/source versions, original and confirmed wording, old-revision assessments, skips, help timestamps and Repeat after guidance attribution. Historical guidance remains author draft; reopening it is not a source-status recheck or independent technical approval. No composite/accuracy score is generated.

## Delete a named scope

Deletion is permanent within app-managed storage and requires a separate confirmation. Stop an active Practice session before deleting its archive or profile. The server rechecks ownership/state and the displayed scope; a stale confirmation must be refreshed.

- **Delete session only** removes that saved session. It leaves remembered profiles, other sessions, current RAM text, meetings and original files.
- **Delete profile only** removes the reusable profile record. Existing session snapshots and the current RAM draft can still contain its selected facts/excerpts; the confirmation states this explicitly.
- **Delete profile + listed sessions** displays linked session IDs/dates/statuses and removes exactly that named set. Unrelated sessions remain. If sessions are unreadable or the list is incomplete, combined deletion is unavailable rather than claiming an unknown scope.

Deleting the stopped current archive suppresses further writes for that runtime session, including a later Resume. It does not silently recreate the archive; End/clear and explicitly Start another opted-in session to save again. Profile deletion also invalidates pending reads/loads. Accepted RAM copies are separate and remain until explicitly cleared or the app quits. OS backups and user-owned original files are outside managed deletion.

If deletion fails midway, some named records may already be removed. A durable deletion intent retains only record types/IDs and is replayed after relaunch to finish the same scope. The UI reports failure; it does not claim all data was removed. Invalid/unsafe cleanup files are retained and reported rather than following arbitrary paths.

## Storage and recovery contract

Files live under the app-data **`practice/`** namespace, separate from **`meetings/`**:

```text
practice/
  profiles/<uuid>.json
  sessions/<uuid>.jsonl
  deletions/<uuid>.json     # only while a confirmed deletion is incomplete
```

These are local **plaintext**, not an encrypted vault. Managed directories require owner-only `0700`; regular files require owner-only `0600`. Access validates UUIDs, types, owner, permissions, regular-file/single-link status and bounded sizes. Symbolic/hard links, folders, FIFOs and incompatible schemas are refused. The renderer supplies IDs/confirmation tokens, never filesystem paths. Directory ancestry controlled by a hostile same-user process and OS/disk/backup behavior are not a complete security boundary.

Profile files use an atomic temporary write, sync, rename and directory sync. Session journals contain self-contained versioned snapshots with monotonically increasing sequence numbers. Draft writes coalesce for approximately 150 ms; each latest snapshot still includes all original/confirmed revisions and earlier attempts. Stop/End update the accepted state immediately; pending writes may drain afterward, and graceful quit waits for pending writes. The UI does not claim persistence while a newer snapshot is pending.

A crash can lose recent unacknowledged drafts. Reading a previously active journal marks it **interrupted**; it never resumes the session. Torn/corrupt/invalid-UTF-8 tails recover only earlier complete validated newline-terminated snapshots and stay marked incomplete. Missing tentative wording is not fabricated into a confirmed answer. Completely unreadable records remain as issues with explicit deletion/folder inspection available. Pending temporary copies are cleaned on startup and deletion; committed snapshots are not replaced by an uncommitted temporary file.

Session snapshots carry a typed schema and declared opt-ins, start/update times, used profile ID if applicable, exact questions/grounding, answer revisions, assistance and personal assessments. Profile records contain confirmed included facts and necessary original excerpts only. Exact answer excerpts are revalidated against their own revision before display. Imported fact offsets refer to the original extracted-source revision; loading excerpt-only facts does not pretend that the full resume text was restored.

| Bound | Current prototype |
|---|---|
| Profiles / sessions | 500 of each; no automatic pruning |
| Profile record | 128 KiB |
| Session snapshot / journal | 8 MiB / 32 MiB; atomic compaction keeps the latest complete self-contained snapshot |
| Pending snapshots / queued work | At most 8 pending session snapshots and 32 ordinary queued jobs; overflow reports incomplete saving |
| Replay | Bounded line size/count; invalid records do not execute or become candidate evidence |
| Deletion confirmation | Opaque in-memory token; displayed linkage and file fingerprints rechecked before durable intent |

Limits/failures never truncate an apparently successful record, disable Stop, expand deletion scope or silently enable saving. Pending/incomplete errors remain visible. App-managed saving is local and uses existing Node filesystem APIs; no new runtime dependency, paid provider or inference engine is involved.

## Reproduce verification

Use the repository Node version and macOS SDK. Run app suites sequentially:

```sh
npm run build
npm run check
npm run package
npm run qualify:practice-history
npm run qualify:practice
npm run qualify:resume-import
npm run qualify:navigation
npm run qualify:menu
npm run qualify:compact
npm run qualify:history
```

`qualify:practice-history` drives the actual packaged UI/storage in isolated app data using synthetic profile/answer text, with renderer network disabled. It exercises all four saving combinations, read-only reopening, fresh profile confirmation, independent/linked deletion, save failure with Stop, forced main-process crash plus a torn journal, durable partial-deletion recovery, private file modes and exclusion of unselected resume data. A task-local loopback debugger forces the crash and one unlink failure for the selected synthetic file; no production test IPC was added. Reports/screenshots stay under ignored `qualification/local/`.

Unit tests separately cover all combinations, fixed-before-Start choices, exact source/revision/help preservation, crash/UTF-8-tail recovery, compaction, unsafe paths/files/permissions, errors, active/deleted-session write suppression, changed confirmation scope, durable intents, orphan cleanup, bounded replay and late profile reads. Existing import/meeting regressions qualify those paths separately; these tests do not restart the owner-deferred human study or independently review technical content.

See [project status](../PROJECT_STATUS.md) for exact executed reports/artifact hashes. Physical VoiceOver and fresh participant usability, full-scale 500-record performance, full-disk/host-power-loss durability and a hostile same-user filesystem race audit remain unqualified. P3a microphone coverage is recorded separately; question playback remains P3b; autonomous grading remains outside this design.
