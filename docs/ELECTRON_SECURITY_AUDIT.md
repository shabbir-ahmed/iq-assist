# Electron trust-boundary audit and security-control matrix

**0.25.0 (build 29) · 24 December 2026 · local code review and synthetic regression tests.**

This assessment reviews the shipping Electron/main/preload/renderer, document reader, native PDF text helper, local stores and packaging configuration. It maps selected controls to **OWASP Top 10:2025**, **ASVS 5.0.0** and Electron guidance. ASVS is a web application/service standard; its requirements are adapted here to desktop boundaries. The statuses below describe the stated evidence only, not an ASVS level, certification, independent penetration test or comprehensive vulnerability scan. Managed Daybreak/cloud scanning, dependency-advisory scanning, exploit research and a hostile-PDF fuzz campaign were not performed.

## 0.26 follow-up · 26 December 2026

The [PDF containment contract and study](PDF_PARSER_CONTAINMENT.md) add an isolated App Sandbox/XPC candidate, actual resource/permission probes and production reader close ownership. Production parsing still uses the same-user helper; candidate sandbox denials do not close SC-11 for the shipped app. Cancellation/timeout now keep `cleanupPending` until extraction settles, with SIGTERM/SIGKILL and child-close qualification; Stop/quit await release. Memory is a sampled candidate threshold, not a qualified hard ceiling. The original 0.25 evidence below remains a historical assessment; see the current [project handoff](../PROJECT_STATUS.md) and containment study for follow-up evidence and limitations.

## Assets, actors and assumptions

Protect CV text and selected excerpts, recognized/confirmed answers, meeting transcripts, private history files, recording permissions, native execution and source scope. Candidate-provided CVs, recognized speech, imported filenames, helper output and editable saved data are input—not instructions or executable content.

The main process owns native operations and paths. The packaged primary renderer has deliberately limited capabilities, but a compromise of that authorized renderer can still call its allowed bridge methods and read data already entrusted to it. Sender checks are not user-gesture attestation. macOS account/process security and a trustworthy installed application are assumptions; this prototype does not protect plaintext history against a malicious process with the same user's filesystem rights. A separate native helper process is not an OS sandbox.

## Boundary map

```mermaid
flowchart LR
    DOC[Untrusted PDF / TXT] --> CHOOSE[Native chooser: main-owned path]
    CHOOSE --> READ[Bounded file descriptor read]
    READ --> PDF[PDFKit text helper: stdin / fixed argv]
    PDF --> CHECK[Strict UTF-8 / JSON / text bounds]
    READ --> TXT[Strict UTF-8 TXT validation]
    TXT --> RAM[Unapplied RAM preview]
    CHECK --> RAM
    RAM --> UI[Sandboxed primary renderer: text-only display]
    UI --> PRELOAD[Narrow contextBridge methods]
    PRELOAD --> GUARD[Main sender / document / contract / budget guard]
    GUARD --> DOMAIN[Domain state / IDs / revision / consent checks]
    DOMAIN --> MEDIA[Explicit native media operations]
    DOMAIN --> STORE[Opt-in app-managed history]
    DOMAIN --> LINKS[Fixed reference ID to external browser]
    STORE --> DOMAIN
```

Speech/native protocol validation remains a separate existing boundary in `controller.ts`, `practice-speech.ts`, `guided-speech.ts` and `guided-voice.ts`; this slice does not re-audit their complete parser/state machines or change recognition/extraction. Research/benchmark scripts are not shipping runtime APIs.

## Priority and evidence definitions

- **P1:** required boundary defense or public-distribution gate; address before treating hostile-input/public-release risk as qualified.
- **P2:** follow-up hardening, privacy/product decision or broader verification.
- **Verified (scoped):** executable tests establish the named behavior on the reference Mac and synthetic inputs.
- **Reviewed:** observed in source or earlier tests; the entire control is not newly qualified.
- **Open:** implementation or verification remains incomplete.
- **N/A:** justified for the current local application; reconsider if architecture changes.

Risk priority is not a CVSS score or proof of an exploitable vulnerability. ASVS references identify relevant requirements, not a claim that every detail of a web requirement applies unchanged to Electron.

## Prioritized security-control matrix

| ID / priority | Boundary / risk | OWASP / ASVS mapping | Implementation and evidence | Status / next action |
| --- | --- | --- | --- | --- |
| SC-01 / P1 | Renderer access to Node/Electron privileges | A02; Electron isolation/sandbox checklist | `main.ts` enables context isolation, sandbox and web security with Node integration off. `preload.ts` exposes named operations. SEC-01 inspects packaged preferences and main-world globals. | **Verified (scoped).** Retain packaged regression; does not prove Chromium is vulnerability-free. |
| SC-02 / P1 | IPC from another window/frame/document | A01; ASVS v5.0.0-8.2.1, 8.3.1 adapted to local capability callers | `ipc-security.ts` checks live window/WebContents, exact main-frame identity, expected document URL and top-level URL before payload/domain processing. All registered contracts have negative caller unit cases. SEC-02 uses an actual hidden secondary renderer; SEC-03 changes/restores the main-frame URL. | **Verified (scoped).** Live iframe invocation is not separately exercised; same-URL wrong-frame admission is unit-tested. Compromised authorized main-renderer code remains an allowed caller. |
| SC-03 / P1 | IPC type/size/shape exhaustion and ambiguous calls | A05, A10; ASVS v5.0.0-2.1.1, 2.2.1, 2.2.2 | New per-channel arity/scalar/object contracts, plain-data traversal and budgets before dispatch. Tests cover omitted/extra args, cycles, unusual object types, accessors, unsafe property keys, sparse arrays, depth/nodes/Unicode/bytes. SEC-04/05 exercise real bridge rejection. | **Verified (scoped).** Admission occurs after Electron deserialization; it cannot prevent transport allocation or repeated-request floods. Domain-specific action validation still needs continuing coverage. |
| SC-04 / P1 | Renderer-supplied document paths | A01, A05; ASVS v5.0.0-5.3.2 adapted | Chooser APIs accept only epoch/profile revision; paths come from the main-owned native chooser. Unknown path fields now reject before chooser dispatch. No read-file/execute-file bridge is exposed. | **Verified (scoped):** IPC tests and SEC-04/08. Native chooser replies are substituted with synthetic files; physical chooser behavior is not requalified here. |
| SC-05 / P1 | Document extension, bytes, special files and content | A05, A10; ASVS v5.0.0-5.1.1, 5.2.1, 5.2.2 | `resume-reader.ts`: supported PDF/TXT extension, 10 MiB read budget, regular-file/leaf-link checks, descriptor-based read and before/after metadata check. PDFKit enforces pages/text; TXT rejects invalid UTF-8/control/disguised formats. Existing import/native cases plus new document tests and SEC-09. | **Verified for the covered cases.** Filename/magic checks are not a malicious-content guarantee. Network-filesystem stalls and all concurrent file-change races are not qualified. Parent-directory links are not categorically rejected for user-selected inputs. |
| SC-06 / P1 | Malformed native helper output alters document text | A08, A10; ASVS v5.0.0-1.5.2, 1.5.3 adapted | PDF-helper output now uses fatal UTF-8 decoding; extracted text rejects lone surrogate escapes. Existing bounded JSON/type/page/text validation and output budget remain. New negative helpers cover invalid UTF-8, escaped invalid Unicode, malformed JSON/types, controls and oversize output. | **Fixed and verified (scoped).** No replacement decoding or partial successful preview on these cases. |
| SC-07 / P1 | Document cancellation/timeout and state replacement | A06, A10; ASVS v5.0.0-2.3.1, 2.3.3 adapted | `ResumeImporter` invalidates tokens/revisions and aborts timed-out/cancelled extraction. New real stuck-helper unit test observes child termination and unchanged accepted profile. Existing packaged resume-import suite covers cancel/timeout/stale results. | **Verified for covered transitions.** Cancellation invalidates the preview immediately; 0.26 retains ownership/blocks competing work until reader close/settlement. Ignored-SIGTERM and forced cleanup have dedicated tests. All OS read/close races, uninterruptible reads and concurrent cancellation stress remain open. |
| SC-08 / P1 | Shell/command injection through filenames/text | A05; ASVS v5.0.0-1.2.5 | Fixed helper executable and argv; PDF bytes go over stdin. TXT uses filesystem APIs. Shell-like filenames remain literal; no selected path crosses as a PDF helper argument. New unit case and SEC-08/09/10 preserve input hashes and dispatch observations. | **Verified (scoped).** No untrusted shell invocation identified in reviewed runtime paths. |
| SC-09 / P1 | HTML/script interpretation of CV/transcript content | A05; ASVS v5.0.0-1.2.1, 3.2.2 | React text/value rendering and local CSP; no runtime `dangerouslySetInnerHTML`/content evaluation found in reviewed UI paths. SEC-07/08 checks inline-script CSP enforcement, absence of injected DOM nodes and unchanged execution sentinels through import/apply. | **Verified on tested views/content.** Continue testing any future Markdown/HTML/PDF viewer or rich-text renderer. |
| SC-10 / P1 | Unexpected navigation/popups/external schemes | A01, A02; ASVS v5.0.0-1.2.2, 13.2.4 adapted | Top-level navigation and new-window handlers deny by default. Browser/native references resolve fixed IDs; folders and privacy targets are main-owned. SEC-06/07 tests blocked URLs/local navigation and fixed reference dispatch. | **Verified (scoped).** Actual external browser opening is intercepted; no third-party page is assessed. |
| SC-11 / P1 | Native PDF parser compromise/resource exhaustion | A06, A10; ASVS v5.0.0-5.2.1, 13.2.2 adapted | `ResumeTextHelper.swift` is a same-user process with input/page/text limits and CPU limit; parent adds timeout/output bounds. It is not configured as an OS sandbox and has no demonstrated hard memory ceiling. | **Open distribution/hostile-PDF gate.** The 0.26 isolated XPC candidate tests App Sandbox denials and sampled resource termination. It is not production routing. Hard memory, atomic PID signalling, peer code identity and distribution are unresolved; arbitrary hostile PDF safety is not established. |
| SC-12 / P1 release | Qualification/debug runtime capabilities in distributables | A02; ASVS v5.0.0-13.4.2; Electron fuses | `devTools` is disabled when packaged, but local qualification intentionally uses main inspector/CDP and runtime/log environment overrides. No dedicated hardened distribution profile/fuse verification was identified. | **Open.** Separate qualification and release profiles, restrict debug/Node/environment capabilities, and verify release behavior before signing. |
| SC-13 / P1 release | Installed-code integrity and distribution | A03, A08; Electron ASAR/fuse/signing guidance | `package.mjs` verifies ad-hoc local signatures; optional identity supports signing. Explicit ASAR-integrity/ASAR-only fuse setup and notarized release evidence are not established. | **Open.** Configure/verify appropriate fuses, signed/notarized packaging and any future update verification. ASAR packaging alone is not tamper protection. |
| SC-14 / P1 release | Over-broad helper entitlements | A02; ASVS v5.0.0-13.2.2 adapted | Identity-signing branch uses one entitlements file for embedded files; that file includes JIT and audio input. PDF text extraction does not require those capabilities. | **Open.** Define and verify per-executable entitlements. This slice does not alter signing behavior without a qualified release profile. |
| SC-15 / P2 | History path/ID/deletion authority | A01, A08; ASVS v5.0.0-5.3.2, 8.2.2 adapted | Managed namespaces, typed IDs, private modes, bounded records and deletion guards are implemented in history stores. New SEC-05 checks traversal/forged token calls. Earlier storage suites cover symlink/hard-link/permission rejection and recovery. | **Reviewed + targeted verified cases.** Stores are not authenticated against an owner editing plaintext; this is one local user, not tenant authorization. |
| SC-16 / P2 product | Confidentiality of saved CV/meeting data | A04; local privacy design | Saving is opt-in and data remains local plaintext with private permissions. No new encryption is implemented. SEC-10/11 verifies opt-out omission of the synthetic CV marker from this isolated runtime. | **Open product decision.** If required, design OS-backed key management, migration, lock/unavailability, export and recovery using established APIs. Private modes do not isolate all same-user processes. |
| SC-17 / P2 | Dependency/update vulnerability management | A03; Electron maintenance guidance | Package/lock files pin current dependencies; this audit adds no dependency. No registry/advisory scan, SBOM review or upstream vulnerability conclusion is included. | **Open verification.** Establish supported-version policy, advisory/SBOM checks and release gates. A pinned dependency is not proof of safety. |
| SC-18 / P2 | Source metadata and packaged contents | A08; ASVS v5.0.0-13.4.1 adapted | Packaging excludes source/tests/docs/qualification/cache paths. Final evidence checks the actual archive for repository/private runtime material. | **Verified only to the recorded archive inventory.** Re-run on every distribution artifact; public README/license/build metadata are not secrets. |
| SC-19 / P2 | Logging/error disclosure | A09; privacy-aware desktop diagnostics | Native reader stderr is ignored; document errors use bounded fixed messages. New tests prevent helper-provided private paths becoming error messages. Existing optional qualification logging is metadata-only. | **Targeted verified cases / broader review open.** Do not add raw CV/transcript logging; OS crash dumps/backups and all debug diagnostics are not assessed. |
| SC-20 / P2 | Browser permissions vs native recording consent | A01, A06; Electron permission handlers | Chromium permission requests/checks deny by default; native recording remains behind separate state/OS permission controls. SEC-10 observes no native media/model-preparation dispatch from negative/document probes. | **Reviewed + scoped regression.** No real microphone/TCC prompt is opened by this security runner. Caller identity does not prove a physical user gesture. |
| SC-21 / N/A | Web login, cookies, multi-tenant sessions and OAuth | ASVS V6/V7/V9/V10 as whole feature families | Current app has no account server, cookie-based login, OAuth flow or tenant boundaries. Local epochs and consent are not substitutes for web authentication requirements. | **N/A for this architecture.** Reassess if accounts, remote APIs or collaborative storage are added. |
| SC-22 / P2 | Local `file:` origin privileges | A02; Electron custom-protocol guidance | App content currently uses `file:` with strict CSP, denied navigation/popups and exact-document IPC admission. No custom application protocol is registered. | **Open hardening.** Evaluate a narrowly scoped custom protocol with explicit URL/resource resolution and repeat CSP, navigation, packaged asset and IPC identity tests. Current admission does not remove other Chromium `file:` origin behavior. |

## Implemented IPC contract

`src/ipc-security.ts` is the shared main-process admission path. It pins the loaded app document (same-document fragments allowed; other paths/queries/schemes denied), rejects absent/destroyed/different callers first, then validates the named channel before executing its existing handler. Registration uses a typed channel union. The inventory test checks declared registrations and preload invokes against the contract; it supplements runtime checks and manual review rather than proving arbitrary future code cannot bypass the wrapper.

Limits are **256 KiB total charged request data**, **128 KiB per string**, **20,000 visited nodes** and **16 nesting levels**. They bound application validation/dispatch after Electron has deserialized a message, not Electron's transport heap or the rate of repeated requests. Arrays and plain records are accepted; non-finite numbers, invalid Unicode (including property names), cycles, unusual objects, accessors and unsafe prototype keys reject. Shared plain-object references and existing optional `undefined` fields remain supported. Binary documents never cross this bridge: the native chooser grants a main-owned input path.

Envelope admission is not full action-schema validation. Existing controllers continue to check permitted scope, positive IDs, answer/source bounds, freshness, deletion tokens, operation order and media ownership. The chooser has a closed two-field binding; capture selection has a closed set of documented fields. Other action-level exhaustive schemas/fuzzing remain a follow-up. Requests rejected at this boundary use fixed error messages without echoing payloads.

The complete reviewed channel/signature inventory is [IPC security contracts](IPC_SECURITY_CONTRACTS.md). No raw filesystem, shell, `ipcRenderer` or generic invoke object is exposed to renderer code.

## Added tests and reproduction

**22 new unit tests** in `tests/ipc-security.test.ts` and `tests/document-security.test.ts` cover all contract callers/counts/types, bounded malformed objects, exact document identity, paths/URLs, parser decoding/failure/output budget, literal filenames and actual stuck-child timeout termination. Existing import/storage tests remain part of the full suite.

`qualify:security` adds **SEC-01 through SEC-11**, using a built package, isolated runtime, offline renderer, controlled chooser and observed shell/helper dispatch. It loads a real hidden secondary renderer with the packaged preload, probes an unexpected URL in the primary frame, tests CSP/navigation and processes synthetic TXT/PDF files through real reader/PDFKit paths. A benign PDF contains JavaScript/URI action dictionaries; tests observe text-only app behavior and no application shell dispatch. This does not establish OS-level PDFKit network/syscall confinement or exploit resistance.

```sh
npm run typecheck
npm test
npm run package
npm run qualify:security
```

Run relevant existing resume import, Guided/Practice, history, navigation/menu and meeting-health regressions after shared IPC changes. The security runner requests no native media capture or model preparation. Browser external opens are intercepted; native chooser selection is substituted, so physical interaction and external browser behavior remain separate.

Final hashes, source preservation, failed attempts, version/signature checks, archive inventory and command/report results are bound in `qualification/local/security-boundaries/verification-summary.json`. These ignored machine-local reports are not included in a fresh clone. Never commit real CVs, recordings, runtime data or credentials as fixtures.

## Recommended next work

First define a hardened **PDF parser containment/resource lifecycle** contract and test its supported macOS implementation. In parallel, prepare a separate **distribution profile** with reviewed per-helper entitlements, fuses and signing/notarization verification. These are still open P1 gates, not completed controls. Dependency advisory/SBOM review and optional encryption require their own explicit scope. Independent feedback review and owner-deferred human recordings remain deferred.

## Reference basis

Requirements are referenced by their pinned version; the descriptions above are application-specific paraphrases, not a reproduction of the standard.

- [OWASP Top 10:2025](https://top10.owasp.org/2025/) — risk awareness mapping, not a verification checklist.
- [ASVS 5.0.0 V1](https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x10-V1-Encoding-and-Sanitization.md) — encoding, execution and parsing boundaries.
- [ASVS 5.0.0 V2](https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x11-V2-Validation-and-Business-Logic.md) — trusted validation and operation order.
- [ASVS 5.0.0 V3](https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x12-V3-Web-Frontend-Security.md) — text rendering and browser mechanisms; HTTP-header requirements are not automatically fulfilled by a local meta policy.
- [ASVS 5.0.0 V5](https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x14-V5-File-Handling.md) — accepted files, bounds and trusted paths.
- [ASVS 5.0.0 V8](https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x17-V8-Authorization.md) — trusted authority checks, adapted to local capabilities.
- [ASVS 5.0.0 V13](https://github.com/OWASP/ASVS/blob/v5.0.0/5.0/en/0x22-V13-Configuration.md) — least privilege, release/debug and metadata configuration.
- [Electron security checklist](https://www.electronjs.org/docs/latest/tutorial/security), [fuses](https://www.electronjs.org/docs/latest/tutorial/fuses), [safeStorage](https://www.electronjs.org/docs/latest/api/safe-storage) — platform-specific supplementary guidance.

Public references checked 24 December 2026. No new cryptographic algorithm or cryptanalytic assessment is part of this audit.
