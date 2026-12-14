# Repository instructions

Read `PROJECT_STATUS.md` first for the completed milestone, recorded evidence and next priority. Read the current user request before deciding which work is authorized. Historical test results are not results for a new change.

## Product constraints

- Target macOS; current live English transcription is Apple silicon/macOS 26+ with Apple's free local model.
- Keep processing local and free. Do not add a paid provider or cloud fallback without an explicit new product decision.
- Preserve explicit Start/Stop, selected capture scope and late-event invalidation. Do not use a microphone as a meeting-output fallback. The owner-authorized v0.14 microphone track is separate and explicitly opted into before Start; keep it out of question extraction. Local transcript saving is also opt-in. See `docs/MEETING_HISTORY.md`.
- Preserve recognized wording and source slices. Benchmark references belong only to evaluation, never production recognition or extraction.
- Keep semantic summarization, interview answer generation and speaker identification out of unrelated fixes.

## Development and validation

Use Node from `.nvmrc` (or a compatible version satisfying `engines.node`). `npm run build` needs the Mac SDK and Swift toolchain; there is no qualified cross-platform native build.

Run checks appropriate to the change. `npm run typecheck` and `npm test` cover TypeScript and deterministic behavior. Native changes require `npm run build` and `npm run test:native`. Turn changes require relevant packaged question/rapid qualification. Recognition changes require fidelity evaluation with unchanged audio and references. Read `CONTRIBUTING.md` for the command map. Documentation-only edits need link/command/metadata validation, not an audio benchmark rerun.

Keep measurement misses in denominators. Separate DOM readiness from visible render opportunities and from hardware paint. Preserve clock calibration, source/artifact hashes and timing provenance. Cases used to tune a fix become regressions; obtain fresh independent held-out cases for improvement claims.

## Documentation and contributions

Update `PROJECT_STATUS.md` after completing a milestone, and link new evidence. Keep public feature claims aligned with implemented behavior and tested scope. Treat local reports and caches as machine-specific evidence, not files a fresh clone already has.

Application code and original docs use MIT. AMI benchmark material keeps its separate CC BY 4.0 license and attribution. Do not commit private meetings, credentials, downloaded corpus audio or qualification logs.

Do not commit, push, publish or change remote repository settings unless the user explicitly requests that action. For the current workflow, provide reviewable changes and commands for the owner to run.
