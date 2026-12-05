# Interview Question Assistant

macOS meeting-audio capture prototype, architecture, and verification plan

| Field | Value |
| --- | --- |
| Implementation milestone | 0.3.0 — local audio capture |
| Prepared | 6 December 2026 |
| Status | Capture implementation available; qualification status is reported separately |
| Product name | Interview Question Assistant, working name |
| Reference release | macOS desktop application; OS target confirmed by the user |
| Initial language | English, proposed |
| Intended readers | Product owner, engineering manager, developers, QA, security reviewer |

## Purpose

Help a candidate quickly confirm what an interviewer asked during an online meeting. The application listens to remote meeting audio, transcribes speech continuously, and displays a concise question card after a meaningful pause. Each card preserves the question's requested parts and constraints and provides access to the original transcript.

Example:

> Interviewer: “Describe a production incident you handled. What was your role, how did you identify the cause, and what prevented it from happening again?”
>
> Question card: Describe one production incident. Cover your role, diagnosis, and prevention of recurrence.

The capture milestone implements audio-source discovery, explicit Start/Stop, a live level meter, permission guidance, source/routing checks, and native cleanup. This milestone keeps audio on the Mac and exports measurements only; it has no transcription, model, backend, or recording. Full-product features remain proposed in the requirements.

## Run the capture prototype

Prerequisites: an Apple Silicon Mac, macOS 14.2 or later for the API, Command Line Tools with a recent Swift compiler (this build uses Swift 6), and Node.js 22.12 or later. Only exact tested macOS releases are qualified; see the milestone report. End users of the packaged app do not need development tools.

```sh
cd /Users/shabbir/JS/interview-question-assistant
nvm use
npm ci
npm run build
npm start
```

If Node is managed another way, use an installed version satisfying `engines.node` instead of `nvm use`. The build automatically applies a local compiler overlay if Command Line Tools contains duplicate SwiftBridging module maps; it does not modify the installed toolchain.

For a local packaged app:

```sh
npm run package
open "dist/Interview Question Assistant-darwin-arm64/Interview Question Assistant.app"
```

The default package is ad-hoc signed for local development. It is not a Developer ID signed/notarized release. Do not bypass Gatekeeper or change privacy settings to make a release appear qualified. Configure `IQA_SIGN_IDENTITY` for Developer ID signing; notarization and clean-machine distribution tests remain separate release steps.

## Use it

1. Open your meeting and refresh sources. Select its audio-producing processes, or explicitly select the broader system-audio scope.
2. Press Start and respond to the macOS system-audio permission prompt if shown. The level meter stays off before Start.
3. Verify that incoming meeting audio moves the meter. A silent meter can mean silence, a wrong source, or missing access; the app does not guess permission state from silence.
4. Press Stop before changing sources or output routes. Output/source changes stop the capture and require an explicit restart.
5. Use the optional generated test tone to test with synthetic audio. Stop the tone independently when finished.

Browser capture is process-based and may include other tabs. No participant identities are inferred. A Swift helper can appear in the macOS permission attribution; qualify the actual packaged bundle and follow the OS instructions if a restart is required after changing permission.

## Verification commands

```sh
npm run check
npm run package
npm run qualify
```

`check` runs type checks, controller tests, C meter tests, and actual Core Audio discovery/rejection checks. `qualify` opens the packaged app and tests real generated-tone capture, process isolation, repeated Start/Stop, and source exit. Approve the relevant OS system-audio prompt when it appears. It saves metadata-only evidence under `qualification/local/`; no real meeting audio is recorded. A sandbox without Core Audio access cannot run native discovery qualification.

See [capture milestone details](docs/CAPTURE_MILESTONE.md) and [qualification results](docs/CAPTURE_QUALIFICATION.md) for the scope, executed evidence, and remaining manual gates.

## Document map

| Document | Use it to |
| --- | --- |
| [Product requirements](docs/PRODUCT_REQUIREMENTS.md) | Understand scope, user flows, functional requirements, and measurable acceptance targets |
| [System architecture](docs/SYSTEM_ARCHITECTURE.md) | Design capture, streaming, turn detection, summarization, recovery, and data protection |
| [End-to-end test plan](docs/END_TO_END_TEST_PLAN.md) | Build test environments, run acceptance scenarios, measure quality, and collect release evidence |
| [Delivery plan](docs/DELIVERY_PLAN.md) | Sequence implementation, assign responsibilities, and apply milestone and release gates |
| [Decisions and references](docs/DECISIONS_AND_REFERENCES.md) | Review proposed decisions, unresolved choices, risks, and official technical sources |

Read the requirements before implementing the architecture. Read the test plan before estimating delivery; native audio capture and live meeting verification are essential scope, not optional final checks.

## Proposed solution

An installed desktop companion captures computer output audio independently of the meeting provider. The reference design uses Electron, React, and TypeScript for the application; a Swift native capture helper using Core Audio taps; a Node.js backend; a streaming speech-to-text provider; and a fast language model for question summarization.

One OS means one supported operating system for the first release, not one meeting platform. The macOS release must be verified against Zoom desktop for Mac, Teams desktop for Mac, and Google Meet in Chrome for Mac. Additional clients are supported only after testing.

macOS is the confirmed target. Apple Silicon as the initial hardware baseline, English, cloud processing, provider selection, and performance thresholds remain planning assumptions. Core Audio taps have a macOS 14.2 API floor; the exact supported macOS releases must be qualified before beta rather than promising every version above that floor. Resolve the remaining decisions in the decision register before committing implementation scope.

The macOS plan includes system-audio permission handling, a signed and notarized app bundle with a bundled Swift helper, and tests for permission changes, Gatekeeper, output routing, and sleep/wake behavior. Windows support is outside the first release.

## Product boundaries

The first release supports question comprehension, original wording, recent question history, explicit capture controls, and understandable failure states. Automatic answer generation, hidden operation, recording archives, meeting bots, reliable participant identification, and universal compatibility are outside this release.

## Definition of completion

The product is release-ready only when the packaged application passes the functional, fidelity, latency, recovery, privacy, and meeting compatibility gates in the test plan. Documentation completeness does not imply that those tests have passed.

Requirements and test IDs remain stable as documents evolve. Changes to scope or thresholds require the product owner and technical lead to update the affected requirements, tests, and decisions together.
