# Question-turn qualification report

Version 0.5.0 · 6 December 2026, Asia/Dhaka · Local development build

> Historical 0.5.0 evidence. Current correction and qualification: [rapid-conversation fix, 0.5.1](RAPID_CONVERSATION_FIX.md).

## Qualification boundary

This report concerns completed-question detection and stable original-wording cards. Generated English audio was played by a dedicated helper, explicitly selected as the only capture source, recognized by Apple's on-device engine, and displayed in the actual packaged Electron/React app. No private meeting audio was used or saved. The report does not certify live meeting compatibility or the complete product requirements.

Environment: Apple Silicon arm64; macOS 26.3 (25D125); Swift 6.2.4 / macOS 26.2 SDK; Node.js 22.15.1; Electron 45.6.1. Existing Apple-managed English assets were used. No paid provider, API key, backend, or credit card was needed. Bundle signatures are local ad-hoc, not Developer ID/notarized release signatures.

## Final verification

| Check | Result |
| --- | --- |
| TypeScript type check | PASS |
| Automated TypeScript tests | PASS — 45 tests, 0 failures |
| Native meter/ring/concurrency and Core Audio tests | PASS |
| Build/package and strict signature verification | PASS — local ad-hoc build |
| Packaged question-card qualification | PASS — 7 checks |
| Capture regression | PASS — 6 checks, including 20 Start/Stop cycles and selected-process isolation |
| Streaming transcription regression | PASS — 6 checks, interim/final text, UI, Stop, Clear |
| Diff whitespace check | PASS |

Exact final-run evidence (UTC timestamps in filenames):

- `qualification/local/questions-2026-12-05T21-12-49-280Z.json`
- `qualification/local/capture-2026-12-05T21-13-22-500Z.json`
- `qualification/local/transcription-2026-12-05T21-13-34-267Z.json`
- Automatic card screenshot: `qualification/local/questions-2026-12-05T21-12-49-280Z-automatic.png`
- Manual uncertainty screenshot: `qualification/local/questions-2026-12-05T21-12-49-280Z.png`

The three final runs record the same app.asar, helper, and bundle-info hashes. The package is under `dist/v0.5.0/Interview Question Assistant-darwin-arm64/Interview Question Assistant.app`.

| Tested artifact | SHA-256 |
| --- | --- |
| `Contents/Info.plist` | `9e395cecdd934b4deb2169bc50e0883684a3c3f8c4e0a62284a0d3c5133df72f` |
| `Contents/Resources/app.asar` | `6fc72844344b5eaf612f912918638cf383af9cf74e9cf01ab9083f2b4b0a0fdf` |
| `Contents/Resources/InterviewAudioHelper.app/Contents/MacOS/InterviewAudioHelper` | `be00421a17722f27903ee68144eaee98de97e86a16cb3f9e0a494e9f1dfb0064` |

## Exercised spoken scenario

The fixture combines four separately generated Samantha phrases with inserted silence: a 450 ms hesitation after “Describe a production incident.”; its related clause “And explain your role, how you found the cause, and how you prevented it from happening again.”; a distinct process/thread question after 3.5 seconds; and an ambiguous standalone statement after a six-second gap. The ASR may include silence inside its reported result ranges; these are recognition ranges rather than word-alignment annotations.

The first two phrases must produce one automatic card with all requested parts and finalized source wording. The process/thread question must produce a different card while the first stays unchanged. “We use distributed services.” must remain ambiguous and be capturable manually with an uncertainty warning. The test also changes the pause through the UI, stops beside the card, checks frozen content and clean helper exit, and clears the session.

Actual recognized first card:

> Describe a production incident and explain your role, how you found the cause, and how you prevented it from happening again.

The first card stayed byte-for-byte unchanged across 56 polling observations while the next question arrived. The second card was “What is the difference between a process and a thread?” The manually captured third card retained “We use distributed services.” with an uncertain-intent warning.

Stop beside the question card confirmed helper exit in 8.0 ms. Capture-regression stops ranged from 5.3 to 13.4 ms, all below 500 ms, with no forced termination or native cleanup errors. These are functional samples, not latency percentiles.

Deterministic tests additionally exercise related-continuation revision of an already published card, incomplete clauses, unpunctuated text, finalization delays, background energy, stalled input, manual/draft reconciliation, statement separation, constraints/negation, filler, bounded memory/history, clones, source loss, native/transcription faults, obsolete helper events, session reset, and synchronous Stop. This deterministic coverage does not imply that all corresponding acoustic scenarios were independently reproduced in the real audio test.

## Retained failure and test maintenance

An intermediate repeated capture regression (`capture-2026-12-05T21-10-06-511Z.json`) passed launch and source setup but then lost its test app connection; the process was no longer running and the test ended with a CDP evaluation timeout. No application crash diagnosis was established. The failure is retained in local evidence rather than removed. The capture script now waits for an enabled Start control after refresh/selection, and reports unexpected app exit explicitly. That wait removes a separate control-readiness race; it is not proof of what closed the interrupted test window.

The final capture regression passed all six checks after these test improvements. The final question-card and transcription runs also passed against the same packaged artifacts. No interrupted-run result is counted as a pass.

## Open release gates

| Area | Remaining evidence |
| --- | --- |
| Turn quality | Annotated 100-question / 50-negative-or-interruption corpus; false positives, premature endings, splits/merges, completeness and constraint scoring |
| Latency | Word-end-to-paint timestamps, completion denominator, p50/p95 measurements, recognizer finalization delays |
| Acoustic robustness | Real voices/accents, technical terms, long hesitations, noise/music, quiet speech, overlap, and contextual ambiguity |
| Meetings and routing | Zoom, Teams, Meet; wired/Bluetooth/speakers; source restarts and output/format transitions |
| Permissions and lifecycle | Fresh install, denial/revocation/regrant, app/helper attribution, lock/sleep/wake, crash/relaunch |
| Accessibility | Keyboard/shortcut usability, VoiceOver, display scaling, 200% zoom, long cards/history |
| Performance/privacy | Two-hour soak, resource benchmarks, persistence/network inspection, retained-card bounds under load |
| Distribution | Developer ID, notarization/stapling, quarantined installation, upgrades and rollback |
| Product semantics | Semantic compression, ambiguous-reference handling, overlap attribution, automatically linked overflow splits |

The feature is ready for local evaluation within these limits. Automatic boundaries are estimates; manual capture and original source text remain necessary fallbacks. Product NFRs and broad meeting support are not declared passed.
