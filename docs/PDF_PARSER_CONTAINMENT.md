# PDF parser containment contract and local prototype

**0.26.0 (build 30) · 26 December 2026 · macOS 26.3 / Apple silicon reference Mac.**

This milestone defines and exercises an **isolated candidate**, and strengthens the application's existing reader lifecycle. It does not silently route production CVs to the candidate. The shipped application still uses its dedicated, same-user PDFKit helper; that helper is **not OS-sandboxed**. Hard memory containment, production peer authentication and hardened distribution remain open gates. No claim of arbitrary hostile-PDF safety follows from these probes.

## Boundaries and invariants

The main process owns the selected regular-file path and bounded input read. Only PDF bytes reach a parser. No renderer-provided executable, selected path, output destination, shell command, probe mode or budget override is accepted. TXT retains its existing strict local decoder. A parser result is an unapplied preview; only explicit, fresh confirmation can replace the candidate's accepted CV/facts. A parser failure never authorizes replacement, media capture, a cloud fallback or a broader filesystem grant.

Production cancellation immediately invalidates publication, but **ownership survives cancellation**. `cleanupPending` keeps imports and competing media/session operations blocked until the extraction promise settles. For the direct PDF child, the promise settles only on Node's `close` event. SIGTERM is followed by SIGKILL after 250 ms if the child has not closed. The reader has its own monotonic 10-second deadline independent of the import UI timer; successful output arriving past that deadline is rejected. Stop/quit await reader release. If the OS cannot confirm closure, the operation stays owned; a fabricated cleanup success is forbidden. Blocking network-filesystem reads are not proven interruptible by these changes.

The production native helper verifies its eight-second CPU limit, disables core dumps, has an independent ten-second wall watchdog, and exits if its direct parent identity changes. Those checks add defense in depth when the Electron supervisor disappears. They do not add an OS sandbox or hard memory ceiling.

## Candidate architecture

```mermaid
flowchart LR
    MAIN[Trusted main: bounded file read] --> HOST[Small native broker: PDF bytes]
    HOST -->|NSXPC Data input| WORKER[App Sandbox XPC service: PDFKit]
    WORKER -->|Granted write-only pipe| HOST
    HOST -->|Bounded stdout| PREVIEW[Strict result validation / unapplied preview]
    HOST --> MONITOR[Kernel process-exit / footprint observations]
```

`prototypes/pdf-containment/` contains the broker, narrow XPC protocol and service. The worker's sole entitlement is `com.apple.security.app-sandbox`; it receives no network, user-selected-file, microphone, JIT or application-group entitlement. Its normal entry points are one policy preparation and one byte-input extraction, with output sent through an explicitly granted pipe. It does not receive an input filename or an output filesystem path. App Sandbox still permits some system resources and its own container; it is not a deny-every-file policy. Framework/system-daemon behavior is not comprehensively measured here.

The broker uses the XPC connection's peer PID, kernel process-start identity and a process-exit dispatch source. Once it has observed the worker identity, it measures that worker before accepting output and waits for kernel exit before reporting release. It invalidates the peer and signals it on completion/failure; a worker exits on peer interruption/invalidation and also has an independent watchdog. A killed broker is not itself proof that its worker died—the qualification separately observes the worker's disappearance.

**Prototype limitations:** checking a start identity and then signalling a PID has a check/signal race. It is not an atomic process-handle guarantee. The service accepts one same-user connection; a production signing requirement/client identity policy has not been qualified. The broker and XPC transport are not covered by an aggregate hard memory budget. Startup failure before the peer identity is available is not an observed-worker-exit guarantee; no PDF input is delivered before policy readiness, and the service has its own watchdog. That startup/concurrent-failure case still needs qualification. These gaps prevent production promotion even when the scoped study passes.

## Resource and lifecycle contract

| Control | Production helper / import | Candidate policy | Separate qualification workload |
| --- | --- | --- | --- |
| Input | 10 MiB regular-file bound and unchanged-file checks | 10 MiB byte input; one extraction | Positive searchable and exact-text-bound PDFs; over-bound policy remains separately tested in native suite |
| PDF content | At most 20 pages / 30,000 UTF-16 units; strict output decoding | Same page/text rules and literal extraction | Exact 30,000-character success, encrypted/image/corrupt/one-over failures |
| CPU | Verified `RLIMIT_CPU` soft/hard 8 seconds | Verified soft/hard 8 seconds | 1-second service budget; busy worker exits. A directly waited kernel probe also records termination signal; XPC interruption alone does not expose the worker's wait status. |
| Memory | No hard ceiling | **128 MiB sampled footprint threshold**, nominal 20 ms polling | 64 MiB threshold with bounded synthetic allocation growth; report actual observed peak/overshoot. A 16 MiB `RLIMIT_AS` request is tested separately, with rejection/failure retained. |
| Output | Parent accepts at most 512 KiB; discards partial output on failure | Broker accepts at most 512 KiB from an 8 KiB-read pipe | Synthetic output flood must fail; no successful partial preview |
| Wall deadline | Import/reader/native watchdogs each have an explicit 10-second scope | Broker deadline 10 seconds from its Swift entry; worker backstop 12 seconds | 4-second broker / 6-second worker backstop; report process startup separately from supervisor elapsed time |
| Cancellation | Invalidate result, SIGTERM, 250 ms escalation, await child close | Broker SIGTERM invalidates peer, signals worker and awaits exit | Cancel after observed service readiness; exact accepted CV stays unchanged |
| Forced cleanup | Ignored SIGTERM escalates to SIGKILL; new work blocked until close | Kernel exit observation required; unconfirmed cleanup remains owned | Force-kill broker, then independently wait for service death; production packaged test checks ignored-SIGTERM escalation |
| Process creation / dumps | Core files disabled in helper | Verified `RLIMIT_NPROC=0`, `RLIMIT_CORE=0`, `RLIMIT_FSIZE=0` | Actual spawn refused; record errno. These are per-process policies, not a global alteration to the user's limits. |

A sampled memory threshold is **not** a hard allocation ceiling. A worker can allocate between samples; the scheduler can delay observations. Reported peaks are sampled, not an exhaustive high-water measurement. No maximum overshoot or system-wide pressure guarantee is claimed. The reference Mac rejected the tested 16 MiB `RLIMIT_AS` request; this is a measured configuration result, not a claim that every possible memory policy on every macOS version is unavailable. A successful resource setter/readback alone would not establish enforcement either.

CPU observations from `proc_pid_rusage` use the host's Mach timebase conversion. Reports retain raw ticks and numerator/denominator alongside converted nanoseconds. The busy-work probe checks the conversion against its one-second CPU budget. Initial exploratory measurements labelled raw ticks as nanoseconds; those smoke logs remain and are not the final calibrated evidence.

## Reproduce and review

On an arm64 Mac with the project's native build prerequisites:

```sh
npm run typecheck
npm test
npm run package
npm run test:native
npm run qualify:pdf-containment
npm run qualify:resume-import
npm run qualify:security
```

Run packaged GUI qualifications sequentially. The containment command builds **two different local bundles**: the candidate service and a compile-time `CONTAINMENT_PROBE` service with different bundle identifiers. Only the latter includes CPU/memory/hang/output/crash and synthetic permission workloads. The candidate rejects those probe strings as invalid PDFs. Neither bundle, probe source nor qualification script is included in the shipping app archive; packaging explicitly excludes `prototypes/`.

The study opens a task-owned loopback server and creates synthetic files outside the worker container. Unsandboxed positive controls establish that those resources work, then the sandboxed service must fail to read/write/connect/spawn. It does not inspect private user files or contact the internet. macOS may create the two development sandbox containers. Normal app history and capture settings are not used. Build/ad-hoc-signature verification is not Developer ID/notarization qualification.

The study's resource failures run through `ResumeImporter` and a confirmed `PracticeController` profile, verifying exact accepted CV/facts, no ready result, no implicit Apply and release only after observed close. This is an in-process controller study. The separate packaged import regression exercises actual renderer IPC, visible state and main/native ownership, including an ignored-SIGTERM child that requires SIGKILL. Typed/pasted recovery remains available after confirmed cleanup.

Reports go to ignored `qualification/local/pdf-containment/<timestamp>/report.json`. The final `qualification/local/pdf-containment/verification-summary.json` binds source, build, package, signatures, fixtures, logs and all retained attempts. Those machine-local artifacts are absent from a fresh clone. Compilation/setup failures, rejected resource settings and preliminary measurement errors are retained separately; they are not relabelled as successful production qualification.

## Recorded reference run

The seven-group run at `qualification/local/pdf-containment/2026-12-26T15-38-02-317Z/report.json` passed its scoped checks. Its memory workload exceeded the 64 MiB threshold by **3,555,736 bytes** before termination; no worst-case bound follows. The tested 16 MiB address-space setting returned **EINVAL (22)**, and the directly waited one-second CPU probe terminated with **SIGXCPU**. Controlled service CPU/timeout/cancel invocations were approximately 1.025 s / 4.018 s / 83 ms from process spawn to broker close in that run; these are single-case observations, not user-facing latency guarantees. The ordinary candidate's PDF result and exact text-limit case passed. The current handoff binds these observations to their own candidate/probe hashes, separately from the shipping app.

## Promotion gates

Before routing production imports through this candidate, resolve atomic process ownership/signalling and peer code identity; select and demonstrate an acceptable memory policy or explicitly approve the remaining risk; qualify broker/transport and concurrent failure races; review least-privilege distribution signing and container behavior. Repeat the full PDF/TXT regression and accepted-profile tests on the declared supported macOS/signing matrix. The native parser is not promoted by an environment variable or automatic fallback.

Release/debug separation, Electron fuses/ASAR integrity, per-helper entitlements for shipping components, signed/notarized distribution, dependency/SBOM review and broader adversarial PDF work remain separate gates. Owner-deferred human recordings and independent interview-feedback review are unaffected.

## Platform basis

- [Apple: discovering and diagnosing App Sandbox violations](https://developer.apple.com/documentation/security/discovering-and-diagnosing-app-sandbox-violations) describes separating components with distinct capabilities, including XPC services.
- [Apple: NSXPCConnection](https://developer.apple.com/documentation/foundation/nsxpcconnection), [peer process identity](https://developer.apple.com/documentation/foundation/nsxpcconnection/processidentifier) and [connection invalidation](https://developer.apple.com/documentation/foundation/nsxpcconnection/invalidate()) define the connection mechanisms. Invalidation is not substituted for observing process exit.
- [Apple: resource limits](https://developer.apple.com/library/archive/documentation/System/Conceptual/ManPages_iPhoneOS/man2/setrlimit.2.html) is an archived manual; this project also checks the installed macOS SDK and executes local enforcement probes rather than assuming identical behavior.
- [Apple: memory measurement](https://developer.apple.com/videos/play/wwdc2022/10106/) discusses process footprint observations. Measurements and advisory information do not by themselves impose a hard memory limit.

References checked 26 December 2026. No private sandbox-profile API or `sandbox-exec` dependency is used.
