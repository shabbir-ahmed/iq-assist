# Realistic speech benchmark

The benchmark replays **human meeting speech** through the packaged application's selected-process CoreAudio capture, local SpeechTranscriber, and React UI. It measures recognition fidelity and end-to-end local display delay without a paid service. This is a reproducible pilot and a harness for a larger qualification corpus; it is not a release accuracy claim.

## Run it

Use Node 22.12+, Python 3.9+, Xcode command-line tools, and an Apple silicon Mac running macOS 26+ with the free English speech assets installed. Permit the app's audio capture through its existing permission flow before a run. Stop any existing app instance. Headphones are useful: the benchmark plays audible licensed excerpts. It opens only its selected fixture process, never a microphone. Each trial starts a fresh desktop process and explicitly requests foreground activation through a benchmark-only helper command; installed models and OS caches remain shared.

From the repository root:

```sh
npm ci
npm run check
npm run test:benchmark-audio
npm run benchmark:prepare
npm run package
npm run benchmark:speech
```

Preparation downloads three hash-pinned public files, approximately 100 MB in total, to `.cache/benchmark`. Each source has a 64 MiB download limit. Reuse a cache with `npm run benchmark:prepare -- --offline`. Generated audio, transcripts, and reports stay in ignored `qualification/local/real-speech-v1/`. No reference text, benchmark annotation, or new network client is added to the application's inference path. The benchmark's internet use is limited to preparing the public source data; the packaged app still transcribes locally.

A short functional run, which must not be confused with the full pilot:

```sh
npm run benchmark:speech -- --cases ami-d-56 --conditions original --modes accurate
```

Options: `--manifest FILE`, `--prepared FILE`, `--cases ID,ID`, `--conditions original,room,noise15`, `--modes fast,accurate`, `--bundle APP_PATH`, `--out DIRECTORY`, and `--enforce-gates`. The default runs 8 cases × 3 conditions × 2 modes, 48 trials. Mode order alternates by case; models and OS caches remain shared. There is no controlled cold-start trial. All observations and failures are checkpointed after each trial. SIGINT/SIGTERM request cancellation; the current trial cleans up and the report retains partial-run status. Startup readiness is bounded at 20 seconds per trial. Normal completion does not imply acceptable fidelity; `--enforce-gates` returns nonzero unless qualification passes. Execution errors return nonzero independently of quality.

Keep the app in the foreground and avoid interacting during a run. The runner scrolls the intended target into view: question cards for question cases, transcript for other cases. It never counts offscreen text as visible display latency. Both DOM availability and visible-target render opportunities are reported, with their own coverage denominators.

## Data and coverage

The pinned manifest is `tests/fixtures/real-speech-manifest.json`. It selects eight complete dialogue acts from AMI session ES2002a, a role-play product-design meeting. It uses the corpus's manual orthographic words and its **forced-aligned**, not independently hand-audited, word times. Every selected word ID, text and timestamp is verified against the pinned annotation ZIP before audio is generated.

Four pseudonymous speakers each contribute two excerpts. Speaker A/C cases are development and B/D cases are held-out. Published regional metadata is retained as source metadata, not a verified accent label. All four are annotated native English. The case inventory covers natural disfluencies, variable speaking rates, questions, statements, negation, a price and modality. It contains three question cases and five nonquestion controls. Selection was made from annotations before this benchmark was run. These held-out cases are never training material for extraction changes in this milestone. If future work uses their failures to tune extraction, reclassify them as historical regressions and collect a new independent held-out set before claiming improvement.

Each excerpt is cut at its annotated boundaries, padded with 300 ms silence and an 8 second observation tail. Forced-alignment errors can crop a phone or include a neighboring sound; listening and boundary review are required before using these references for a release gate. There is no annotated other-speaker word overlap inside these selected spans; the recordings may still contain room sound or crosstalk.

Conditions are the original headset mix, the aligned real room-microphone channel, and headset speech plus deterministic broadband uniform white noise at 15 dB SNR. Noise is scaled against active-clip RMS, mixed before silence padding, and a common gain prevents clipping without changing SNR. Actual RMS, common gain and achieved pre-quantization SNR are saved per clip. This is a controlled noise stressor, not a simulated cafe. Optional manifest speed resampling changes pitch and duration; default cases use original speed and natural speaking-rate variation. Conditions and modes repeat the same speech and do not increase the independent-turn count.

Attribution, license, consent documentation, source hashes and transformations are recorded with the prepared files. Source terms apply to the speech/transcript data, not the application's code. See [data sources](BENCHMARK_DATA_SOURCES.md) and [source license](AMI-LICENCE.txt).

## Fidelity measurements

The last finalized DOM snapshot at or before the fixed deadline is scored against the entire selected human reference, including disfluencies. Lexical WER uses case-insensitive token edit distance and is weighted by reference word count in aggregates. It preserves lexical differences such as "twenty five" versus "25"; critical semantic checks separately allow declared number spellings. Evaluation normalization preserves explicit euro symbols (`€25` or `25 €`) as `25 euros`; it never turns a bare `25` into a currency amount or changes displayed recognition. A missing transcript gets all its reference words counted as deletions, rather than disappearing from the score.

Critical checks and forbidden patterns are declared before execution. Reports include per-case text, total checks, passed checks, forbidden violations, and category totals. A nonquestion control producing any question card is counted as a false question-card output. These controls are selected isolated acts; they do not measure rapid conversational boundary accuracy or diarization.

Latency matching requires the predeclared terminal anchor plus normalized reference WER ≤ 0.55. This prevents a fast but unrelated snippet from winning the timing score. The threshold accommodates disfluencies and ordinary ASR errors; it is a matching heuristic, not a claim of correct recognition. Exact fidelity is reported independently. If recognition changes the anchor, latency is missing even if another semantically equivalent expression was displayed. Inspect misses before interpreting a timing comparison.

## Timing contract

The benchmark's playback process keeps an explicit pilot tone running until capture is ready, then schedules the speech file 300 ms into the future. The opt-in `--benchmark-fixture` helper command emits five estimates of rendered player sample zero, using `lastRenderTime` and `playerTime(forNodeTime:)`. The existing `--play-fixture` qualification path keeps its previous behavior.

Node, native and renderer monotonic clocks are calibrated separately. Seven ping samples per clock use the minimum round-trip sample; half RTT is retained as synchronization uncertainty. The speech reference end is rendered sample zero plus the transformed final-word end. Five anchor estimates must agree within 5 ms, or the trial is retained as an error. Output presentation latency is recorded but not added: the endpoint is local process audio rendering, not the sound reaching a listener's ear. Meeting transport delay, the remote speaker's device, and acoustic propagation are outside this clock boundary.

A test-only MutationObserver records DOM-ready text/revision snapshots immediately on mutation, and separately schedules two requestAnimationFrame callbacks to record render-opportunity snapshots at the second callback. DOM-ready timing remains available when a window becomes hidden; it does not assert visibility. This is a browser **render-opportunity upper bound**, not a hardware pixel-paint timestamp. It includes scheduling delay through the second frame. Text must be fully inside the viewport and the document visible for the visible metric; offscreen text has a separate DOM-available metric. Focus is recorded and required for the visible endpoint. Ancestor scroll/clip regions are checked. OS occlusion by another app cannot be proved absent by DOM APIs; keep the test app foreground and inspect the run environment.

Endpoints, all relative to the reference's terminal word:

| Endpoint | Definition |
|---|---|
| Interim/available wording | First matching combined finalized + tentative wording snapshot, separately at DOM-ready and render-opportunity endpoints; may already be finalized if no matching tentative version appeared. |
| Final wording | First matching finalized-text snapshot. |
| Settled card | Last card revision matches the reference and remains unchanged for at least 1 second before the fixed deadline. Its revision snapshot time is reported retrospectively; a later wrong revision invalidates the earlier match. |
| Start to ready | Start request to observed listening state, including IPC/polling overhead; separate from speech display delay. |

The fixed deadline is reference end + 8 seconds. Results after it are censored as missing. Missing results, capture failures and hidden targets remain in eligible denominators. Percentiles use nearest rank on observed successes only, always accompanied by observed/eligible counts and missing reasons. Null is never replaced by zero. Negative delays from early predictions are preserved. Calibration uncertainty and render-anchor spread are numerical; forced-alignment boundary error and browser frame scheduling are not silently treated as zero uncertainty.

## Qualification and expansion requirements

The pilot cannot pass a release gate. At least 100 independently selected question turns with independently reviewed boundaries are required per relevant release comparison; repeating modes or adding noise does not create new independent speech. The initial proposed joint gate is ≥98% matching settled-card completion and visible-card p95 ≤3 seconds. It is a product target, not an empirical guarantee. These small samples do not support a statistical tail claim or narrow confidence interval. Before a release, agree additional critical-fidelity, false-card and slice-specific targets, then evaluate a frozen independent test set.

Expand with consented or appropriately licensed human software interviews before claiming technical interview support. Required coverage includes multiple non-native English speakers, independently verified accent groups, slow/fast speech, negation and corrections, exact numbers/units/timeouts, spelling and identifiers, Redis/Kubernetes-style terms, long multipart constraints, overlapping voices, short question/answer transitions, and actual Zoom/Meet/Teams audio transport. The earlier synthetic fidelity corpus stays a separate regression suite; do not merge its scores with these human measurements.

To add AMI cases, select another annotated dialogue act and its exact ordered lexical word IDs, pin the source SHA256, define expected text/checks/terminal anchor, and verify the new corpus speaker metadata and split. The preparation script intentionally verifies AMI XML rather than accepting fabricated references. Other corpora/private consented recordings require a separate reference adapter with license/consent provenance and human annotation review; arbitrary private-file import is not implemented. Do not set `boundaryReviewed: true` without documenting reviewer, method and reviewed times.

## Required end-to-end checks

1. Hash mismatch or mismatched annotation fails before capture; prepared manifest/hash mismatch also fails before opening the app.
2. One real question reaches the selected-process tap, interim/final text and card observer with five consistent render anchors. Stop finishes without forced termination or cleanup errors.
3. Both recognition modes process identical WAV hashes; warmups, errored trials and subsets remain explicitly labeled.
4. Wrong/truncated recognition never earns a latency observation merely because any text appeared. A later wrong card invalidates an earlier matching revision.
5. Nonquestion controls retain false-card counts. Empty recognition receives deletion WER and missing latency. Failures remain in aggregate and slice denominators.
6. Hidden or offscreen targets cannot enter the visible latency percentile. Raw DOM availability remains inspectable.
7. Reports survive a partially failed run; no capture continues after cleanup. Source files and generated audio remain outside the packaged app. Reports record app artifact, WAV, manifest and benchmark-tooling hashes.
8. Existing capture/transcription/fidelity qualification remains valid after adding the opt-in playback command. No runtime reference-based correction or threshold tuning is permitted against the held-out pilot.

## Reanalysis of recorded observations

`npm run benchmark:rescore -- --report PATH/TO/report.json` reevaluates the saved DOM/render snapshots without replaying audio or changing their timestamps. It requires the same frozen manifest and writes a separate `analysis-v2/` directory. The original report remains intact; the reanalysis records its hash, the evaluator hashes, the reason and analysis time. This supports correction of evaluation bugs without presenting altered scores as a new recognition run. The initial pilot needed this for euro-symbol equivalence; it was not a recognizer improvement or a change to expected references.

## Continuous context evaluation

The isolated-excerpt runner does not distinguish a statement target from legitimate preceding question cards. Use the [continuous human-context protocol](CONTEXT_ASR_VALIDATION.md) and `benchmark:context` for exchanges with preceding turns. That runner aligns the target within the complete exchange, scores target-slice contamination separately from whole-card matching, and freezes production and packaged artifact hashes before ASR. Do not compare its target-control counts directly with whole-clip false-card counts from this guide.
