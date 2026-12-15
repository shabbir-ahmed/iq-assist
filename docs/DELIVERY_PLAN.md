# Delivery Plan and Engineering Gates

Version 0.11.0 · 7 December 2026 · Proposed

**Planned Practice delivery:** [Practice slices P1–P3 and pilot gates](PRACTICE_WORKFLOW.md#11-delivery-sequence) add a text-first, review-controlled workflow with optional later import/history and speech. This is a design proposal, not another completed meeting milestone or an autonomous-grading approval.

The 0.6.0 recognition configuration and review UI are evaluated separately in [fidelity evidence](FIDELITY_EVALUATION.md). The small synthetic corpus improved but still fails 11 of 50 strict critical checks. This does not close the full fidelity, latency, accessibility, client/device, or release gates.

The 0.7.0 [human speech benchmark](REALISTIC_SPEECH_BENCHMARK.md) implements the next evaluation step: a licensed AMI pilot, strict fidelity scoring and calibrated local streaming latency with missing results retained. It provides measurement infrastructure rather than a release-quality claim.

The 0.8.0 [navigation milestone](NAVIGATION_AND_SOURCE_PICKER.md) separates Live session, Audio setup and Diagnostics with persistent capture controls and a process picker. It does not resolve the benchmark-detected question-extraction misses.

The 0.9.0 [natural extraction fix](NATURAL_QUESTION_EXTRACTION.md) addresses discourse-prefixed and nominal-topic questions. Its original-pilot replay is regression evidence; fresh independent human evaluation remains separate from release qualification.

## 1. Delivery principles

Version 0.6.0 implements capture, streaming English text, and stable question cards locally without a paid service or transcription backend. See [question qualification](QUESTION_TURNS_QUALIFICATION.md). See [transcription qualification](TRANSCRIPTION_QUALIFICATION.md). Cloud-provider tasks below are historical planning items, not authorization or requirements to introduce paid services. Question boundary heuristics now separate rapid question/answer exchanges, with the screenshot cases retained as regressions. See [rapid-conversation fix](RAPID_CONVERSATION_FIX.md). Corpus-based boundary/fidelity evaluation and live meeting qualification are the next engineering work; semantic summaries remain outside this implementation.

Resolve capture feasibility before investing in polished UI. Build the full question path early, measure it, and then improve fidelity and recovery. Keep scope limited to one OS and a declared meeting-client matrix. Avoid estimates presented as commitments until the audio spike and provider evaluation are complete.

## 2. Responsibilities

These are responsibility areas, not a requirement for separate hires. One person may cover several roles, but review of fidelity and release evidence should include someone other than the implementer.

| Role | Accountable outcomes |
| --- | --- |
| Product owner | Scope, consent experience, question examples, quality rubric, tradeoff decisions |
| Technical lead / architect | Architecture, native capture design, security boundaries, technical decisions |
| Desktop engineer | Electron UI/lifecycle, Swift/Core Audio integration, macOS permissions, signed packaging, source/route handling |
| Backend / AI engineer | Provider adapters, authentication, limits, prompt/output contracts, metrics |
| QA owner | Dataset, matrix, automation, live meetings, evidence, defect triage |
| Security / privacy reviewer | Credential handling, session isolation, persistence inspection, provider retention review |

## 3. Milestones

| Milestone | Work and deliverables | Exit gate |
| --- | --- | --- |
| M0: scope baseline | Record confirmed macOS target; choose supported versions/chips, language, clients, processing mode, budget, retention expectations, and provisional thresholds | D-01 confirmed; D-06, D-07, and D-11 baselined; open decisions assigned owners and evaluation criteria; versioned requirements approved |
| M1: audio feasibility | Packaged Swift/Core Audio experiment on real Mac hardware; compare selected-process/system scope; validate permission attribution and wired/Bluetooth/speakers | D-02, D-03, and D-10 resolved; audio acquired in all three required Mac clients; source limitations documented; no playback interference; Stop cleans up native resources |
| M2: vertical slice | Start/Stop, live transcription, basic pause logic, first versioned card, original wording | D-04 and D-05 resolved for evaluation use; E2E-01, 02, 03, 05, 13, 16 pass on the reference setup; initial latency measured |
| M3: fidelity and interaction | Annotated corpus, multipart preservation, context, continuation, history, manual trigger, accessibility | Corpus scoring implemented; E2E-06 through 15, 17, and 26 pass; proposed fidelity thresholds assessed |
| M4: resilience and protection | Fault injection, backpressure, routing recovery, permission lifecycle, session isolation, hardening, logging controls | E2E-18 through 25 and 29 through 32 pass; no uncontrolled capture, playback disruption, resource leakage, or persistence |
| M5: release qualification | Signed/notarized app and DMG, Gatekeeper, upgrades, full Mac matrix, 30-minute calls, two-hour soak, release report | E2E-33 passes; all mandatory requirements traced to passing evidence; NFR gates met; rollback tested |

Do not call M2 production-ready merely because a demo works. M3 and M4 address the errors that can make a fluent summary misleading or leave capture active unexpectedly.

## 4. Work breakdown and dependencies

1. Establish qualified macOS versions and Apple Silicon scope; choose capture mode and permission ownership. Swift/native architecture is a dependency for packaging, signing, and hardware tests.
2. Define shared event identities, audio timestamps, and session/revision rules before connecting providers.
3. Evaluate at least two feasible transcription configurations against the same technical-question corpus; choose by accuracy, latency, language fit, retention, and cost.
4. Evaluate summarization configurations against requested-unit and constraint scoring, not subjective fluency alone.
5. Build UI states around observable pipeline state; avoid a generic spinner hiding every failure.
6. Add deterministic faults before completing recovery UX so behavior can be reproduced.
7. Establish a stable macOS bundle identity and signed nested-helper packaging early enough to test the actual permission experience. Complete notarization/DMG and backend release practices before release qualification.

Do not commit to a particular provider until credentials, commercial terms, region availability, limits, and data settings have been checked. Development must not depend on a candidate supplying personal production meeting recordings.

## 5. Cost and capacity planning

Maintain a measured cost model rather than an unverified per-meeting price:

> Session cost = billed transcription duration + model input/output usage + gateway compute/network cost + operational overhead.

Track summarized turns, average context size, repair attempts, retries, and cost per completed session. A shared backend needs per-user concurrency and usage limits, an overall spending limit, bounded queues, and an actionable quota state. Determine expected concurrent sessions before load-testing; desktop soak tests do not establish backend multi-user capacity.

At the agreed capacity, test session isolation, connection churn, reconnect bursts, and provider rate limits. If the product is initially single-user, record that restriction explicitly rather than imply general SaaS readiness.

## 6. Release and operations checklist

- Record the exact supported OS builds, meeting clients, device types, and known limitations.
- Produce a signed/notarized macOS app and DMG with the applicable stapled ticket, signed nested helper, and reproducible dependency/configuration manifest; verify a quarantined download without a Gatekeeper bypass.
- Verify credentials are absent from application bundles and provider content-retention settings match the disclosure.
- Publish troubleshooting for system-audio permission denial/revocation, no audio, incorrect source/output route, network loss, and transcript-only fallback; use the exact tested macOS System Settings labels.
- Use staged rollout and content-free operational alerts for failure rate, latency, quota, and reconnect spikes.
- Keep a tested rollback path for both desktop and backend; preserve adapter compatibility during staged upgrades.
- Apply updates after sessions end; do not replace the application during an interview.
- Requalify affected behavior after OS, Electron, meeting-client, provider, or model changes.

## 7. Scope change procedure

Before adding Windows, Linux, Intel/universal builds, another macOS capture API, participant labels, translation, offline inference, stored recordings, or meeting bots, document the user need, data impact, architectural changes, provider implications, and new E2E coverage. Update requirements and decisions before treating the feature as committed.

The final release report must distinguish tested behavior, known limitations, unexecuted scenarios, and accepted residual risks. Documentation and implementation status must remain separate.

The v0.10 [contextual-prompt policy](CONTEXTUAL_PROMPTS.md) permits bounded, explicitly question-marked follow-ups only with a recent finalized direct anchor, always as provisional cards. Wider human-ASR coverage and unpunctuated statement boundaries remain unqualified.

The v0.11 [punctuation-resilient recovery milestone](PUNCTUATION_RESILIENT_FOLLOWUPS.md) adds explicit review/capture of bounded ambiguous phrases after replies. General review usefulness and false-hint rates on new human examples remain unqualified; no automatic intent guarantee follows from this feature.
