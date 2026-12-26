# Local PDF/TXT resume import

App 0.16.0 (build 19) · 15 December 2026 · P2a development prototype

Practice can now extract text from a local searchable PDF or UTF-8 TXT, preview it and apply it to the in-memory profile. The original document is read only. Import does not create facts, confirm experience or start a question automatically. It extends the [P1 typed Practice flow](PRACTICE_P1.md); [P2b optional Practice profiles/history](PRACTICE_HISTORY.md) is now implemented; speech is a later slice.

## Use import

1. Open **Practice interview** and expand **Confirm your profile**. Stop active Practice, meeting capture, test playback or setup before importing.
2. Choose **Choose PDF or TXT…**, select one local file in the macOS sheet and press **Preview text**. Native Cancel keeps the current profile. While the sheet is open, its Cancel button or Escape closes it; cancelling from the app also invalidates any later selection.
3. Read the extracted-text preview. Compare reading order, missing content, names, ligatures, numbers and negation against the original. Extraction is not verification of document completeness or technical correctness.
4. Press **Apply imported text**. If current resume text or facts exist, a second action explains the replacement and fact count. Applying resets current facts but preserves any already posed question snapshots. Nothing is applied just by choosing or previewing a file.
5. In the applied text area, select an exact excerpt and choose **Use selected resume excerpt**, or add facts manually. Edit the fact wording if needed, apply edits and explicitly **Confirm included facts**. Only included confirmed facts can ground a later question.
6. Use **Discard import preview**, the persistent **Cancel import** button, or **Session → Stop session (⌘⇧S)** to discard pending work. Late chooser/parser completions cannot replace the profile. A timeout/failure leaves paste/manual entry available after confirmed reader cleanup. Cancel invalidates results immediately; `cleanupPending` keeps another import and competing operations blocked until the reader actually settles.

Import is available in the full app while both sessions are stopped. An active import/preview blocks meeting/Practice Start, test playback, model preparation and Compact. The import notice and cancellation control remain available when navigating. Cancel never starts another operation.

## Supported input and recovery

| Check | Behavior |
|---|---|
| File format | PDF or strict UTF-8 TXT, including UTF-8 BOM; unsupported/disguised binary formats fail visibly |
| File size | At most 10 MiB (10,485,760 bytes); one byte over is rejected |
| PDF pages | 1–20 pages; 21 is rejected before page extraction |
| Applied extracted text | At most 30,000 UTF-16 code units, including generated PDF page separators; no silent truncation |
| Reading/parsing deadline | Configured 10 seconds after native file selection; selection time is excluded. Cancel/timeout invalidates publication and terminates an active PDF child. UI observation includes scheduler/IPC/polling overhead. |
| Encrypted PDFs | Rejected even when an empty password automatically unlocks them; export an unprotected text version or use paste/manual entry |
| Image-only/blank/partially unreadable pages | Any page with no extractable text rejects the whole PDF; a genuinely blank page also requires removal, paste or TXT recovery |
| Unsupported glyph/control output | Rejected instead of presenting a silently repaired source; paste corrected text or export a better text version |
| Encoding | Invalid UTF-8, binary controls or empty TXT fail; BOM is removed as an encoding marker. Other accepted Unicode, spaces and line endings are preserved. |
| Paths | Only the main process's native chooser supplies a path. Symlinks/special files are refused by the reader; normal files are opened read-only, bounded and checked for modification during reading. |

There is no OCR, password entry, cloud parser, source webpage fetch, paid provider or automatic model download. A recovered/readable PDF can still have extraction errors. Multi-column reading order, text hidden outside page boxes, form/image content and unusual fonts require candidate review; this small fixture suite does not establish compatibility with every PDF producer.

## Provenance and retention

A successful import records only the basename, format, byte count, SHA-256 and (for PDF) page count with the produced text in RAM. Selected facts retain the exact excerpt, UTF-16 offsets, resume revision and document provenance. These snapshots also accompany a posed question. Correcting fact wording does not rewrite its original excerpt. Applying edited/pasted text clears document provenance so edited text cannot masquerade as the untouched extracted source.

A profile/epoch change while choosing/parsing makes its result stale; a change after preview makes Apply fail without overwriting the newer profile. An older request ID cannot apply a different/newer import. Failed commands commit no partial profile replacement. Stop, lock/sleep, renderer failure and quit cancel pending work. Normal renderer reload retains accepted in-memory state; full app quit/relaunch loses the preview and unsaved applied text. Import itself copies no original resume file and creates no archive. P2b can separately retain confirmed profile facts or opted-in session snapshots; its scope is disclosed before Start. Standard OS chooser recents/preferences and Electron preference/cache files can still exist.

Existing meeting archives and owner files are not changed. P2b now separately adds [disclosed opt-in profile/session saving and deletion](PRACTICE_HISTORY.md). This P2a guide and its original evidence cover import; current saving qualification is recorded separately.

## Implementation

The trusted-main-frame bridge accepts Choose with a Practice epoch/profile revision, Cancel and Apply with an opaque request ID; it accepts no renderer-provided path or parser command. The [Electron file-dialog API](https://www.electronjs.org/docs/latest/api/dialog) supplies the one selected file. The main process reads bounded regular-file bytes, checks input/encoding and creates the hash. It never writes the selected file or logs its contents/path as a diagnostic.

PDF bytes go through stdin to a separately built/signed **ResumeTextHelper**, using Apple's [PDFDocument](https://developer.apple.com/documentation/pdfkit/pdfdocument) APIs. It checks [encryption](https://developer.apple.com/documentation/pdfkit/pdfdocument/isencrypted) and [page count](https://developer.apple.com/documentation/pdfkit/pdfdocument/pagecount), then extracts page text with explicit two-newline page separators. It creates no PDF view and invokes no document actions, OCR or external tools. Cancellation requests SIGTERM, escalates to SIGKILL after 250 ms if necessary, and retains ownership until actual child close. Stop/quit await release. The reader also enforces its own ten-second monotonic deadline. The helper verifies its eight-second CPU limit, disables core dumps, watches its parent identity and has an independent ten-second wall watchdog. Parent input/output buffers are bounded. This is process isolation, not a claim of a complete OS sandbox or an exhaustive malicious-document audit.

TXT decoding is local in the main process. No new npm or runtime Python dependency was added. PDFKit comes with macOS. The native capture/recognition algorithms were not changed.

## Reproduce checks

From the repository root with its Node version and macOS SDK:

```sh
npm run build
npm run check
npm run package
npm run qualify:resume-import
npm run qualify:practice
npm run qualify:navigation
npm run qualify:menu
npm run qualify:compact
npm run qualify:history
```

`check` runs the new PDFKit fixture matrix as part of `test:native`. `qualify:resume-import` uses the actual packaged parser and UI in isolated app data. For repeatability it substitutes native chooser **replies** through a task-local debugger; cancellation/timeout probes substitute only the dedicated PDF child with a sleeping child; a separate ignored-SIGTERM case proves escalation and blocked replacement/Start until actual close. Production IPC contains no test path or command. All other decoding, bounds, preview, Apply, provenance and lifecycle paths are real. It tests offline renderer use, replacement/confirmation, error recovery, stale results, killed parser processes, actual 200% zoom, no meeting archive, unsaved quit/relaunch and unchanged fixture hashes.

For a separate **real native sheet** check, run:

```sh
node scripts/qualify-resume-picker.mjs
```

The runner waits for native UI interaction: choose `tests/fixtures/resume-import-v1/searchable.pdf` and press Preview text; it then opens a second sheet which must be cancelled. No chooser substitution is used. Run app qualification commands sequentially. Machine-specific reports/screenshots go to ignored `qualification/local/`.

Synthetic fixtures and their hashes are checked in under `tests/fixtures/resume-import-v1/`. Original fixture text/generator uses MIT; embedded Bitstream Vera fonts retain `LICENSE.Vera.txt`. To regenerate fixtures only, development Python needs reportlab, pypdf and Pillow:

```sh
python3 scripts/prepare-resume-import-fixtures.py
```

The runtime and normal test commands do not need those Python packages. Generated PDFs were visually inspected; boundary files use small-font repeated text deliberately and are not representative resumes. The two initial native runs remain recorded failures: the first fixture had a missing combining-accent glyph; off-page boundary text was omitted by PDFKit. Corrected fixtures keep the intended text inside page boxes; the later passing run is separate evidence.

## Executed coverage and limits

The current [project handoff](../PROJECT_STATUS.md) links exact artifact/report hashes. Deterministic tests cover chooser/read cancellation, parser-ignoring-abort late success, the configured deadline, profile/revision staleness, request validation, immutable exact provenance, UTF-8/Unicode and symlink/folder/FIFO/size failures. Native PDFKit tests cover searchable/Unicode inputs, exact/one-over byte/page/text limits, encrypted/empty-password documents, image-only and partly blank pages, corrupt input and unchanged originals. Packaged qualification covers the visible journey plus actual Cancel/timeout child termination. The native sheet selection and Cancel were also executed through macOS UI.

These address the P2a subcases of PA-01–06, PA-21–23, PA-25/26 and automated PA-24 layout/focus aspects. PA-18 covers only RAM retention, not P2b opt-in persistence; PA-19/20 saved recovery/deletion and P3 speech remain not run. Physical VoiceOver and fresh participant usability, independent content review, broad PDF/font/layout coverage and full meeting-client/device qualification remain pending. No correctness, ASR-fidelity or interview-outcome improvement is claimed.

The [0.26 containment contract and study](PDF_PARSER_CONTAINMENT.md) evaluate a separate App Sandbox/XPC candidate. It is excluded from the shipping archive and is not selected by the import UI. Production PDF imports remain outside an OS sandbox; hard memory and candidate promotion gates remain open.
