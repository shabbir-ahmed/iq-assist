# Human speech benchmark pilot results

Version 0.7.0 · 6 December 2026 · macOS 26.3 / Apple silicon · local development build

**Outcome: benchmark implemented and executed; product fidelity and latency are not qualified.** The serial pilot completed all 48 playback trials without capture/runner errors, forced Stops or native cleanup errors. It contains only 8 independent excerpts from 4 speakers and one AMI role-play design meeting; the 3 question excerpts are repeated across conditions and modes.

| Metric | Faster captions | Accuracy first |
|---|---:|---:|
| Playback trials | 24 | 24 |
| Lexical WER (lower is better) | 18.9% | 17.1% |
| Strict critical checks | 23/27 | 24/27 |
| Matching finalized DOM wording | 20/24 | 22/24 |
| Finalized DOM wording p50 / p95 | 1.39 / 1.68 s | 2.97 / 4.39 s |
| Matching settled cards (DOM) | 3/9 | 3/9 |
| Settled-card DOM p50 / p95 | 1.46 / 1.47 s | 4.36 / 4.38 s |

Percentiles are success-only nearest-rank values; the coverage rows retain misses. DOM-ready timings do not establish that text was visible. Across both modes, only 5/18 eligible question trials had a matching visible settled-card render opportunity; 12 had no matching stable card and one matching card was not fully visible. No hardware paint timestamp was measured.

All conditions together: 47/54 critical checks passed, 0 forbidden-pattern violations, and 0 false question-card outputs on nonquestion controls. These are small selected-sample results, not estimated population error rates.

## Findings and follow-up

- Both modes missed the natural question forms beginning “I mean, do you think…” and “but selling price…”, even when the corresponding transcript was correct. Only the “Are we…” example produced matching settled cards. Expand extraction tests around those conversational prefixes before further UI work.
- The named phrase “Planet of the Apes” failed all six strict named-term checks. One fast room-microphone result changed “buttons” to “balance.” Accurate mode had lower aggregate WER and more matching finalized wording, with a longer observed finalization delay. Keep the current default until a larger independent comparison supports a change.
- The original evaluator lost the explicit currency unit in “€25.” Reanalysis now treats “€25” and “25 euros” as equivalent for critical checks and terminal matching. All six price checks then passed. This is a scoring correction, not an improvement in recognition. Lexical WER remains unchanged and strict about number spelling.
- Future tuning using these observed failures must treat these cases as historical regressions and use new independent held-out examples for qualification. Human software terminology, non-native English, real meeting transport, overlapping speech and independently audited word boundaries remain required.

## Timing confidence and run conditions

Maximum render-anchor spread was 0.044 ms; maximum combined min-RTT clock uncertainty was 0.253 ms. These do not quantify the forced-alignment word-boundary error or browser frame scheduling uncertainty. Maximum observed clean Stop duration was 29.3 ms.

Trials used fresh desktop processes but shared installed speech models and OS caches. Cold-start behavior was not measured. The Mac was a normal desktop with other applications running; native regression checks briefly overlapped the first trial, so this was not a reserved or resource-isolated performance run. The runner requested foreground activation, recorded focus/visibility and checked scroll clipping. Earlier interrupted instrumentation/debugging runs and synthetic runs are excluded from these human percentiles.

## Evidence and reproduction

Run `npm run benchmark:prepare`, `npm run package`, then `npm run benchmark:speech`. See [benchmark protocol and requirements](REALISTIC_SPEECH_BENCHMARK.md) and [dataset attribution](BENCHMARK_DATA_SOURCES.md).

Local full recording evidence: `qualification/local/real-speech-v1/full-pilot/report.json`. Corrected evaluation: `qualification/local/real-speech-v1/full-pilot/analysis-v2/report.json` and `REPORT.md`. The original report, exact protocol-source archive, source/audio/app hashes, raw snapshots, calibration samples and reanalysis provenance are retained. The initial corrected analysis is a reanalysis of the same recording, not a second set of 48 trials.

Reference timing is forced alignment and has not been independently reviewed; sample sizes are below the documented per-condition qualification floor. Status remains **not-qualified** regardless of favorable individual measurements.

## Verification

- TypeScript typecheck and all 100 TypeScript/JavaScript tests passed.
- All three Python preparation tests passed; re-preparation produced identical metadata and all 24 identical WAV hashes, including after stronger crop/overlap validation.
- Native meter, PCM ring/concurrency and real CoreAudio source/inventory checks passed.
- The packaged existing synthetic fidelity qualification passed in both modes, including source-linked cards, review highlights and clean/frozen Stop behavior.
- The final modular runner completed an additional real human price excerpt with the corrected critical check, matching finalized DOM timing, all seven tooling hashes and clean Stop. This smoke trial is separate from the 48 pilot rows.
- The corrected report's recorded source hash matches the unchanged original recording report.

The local bundle is ad-hoc signed; distribution signing, notarization and the full live-client matrix remain separate release work. No paid transcription service is used.
