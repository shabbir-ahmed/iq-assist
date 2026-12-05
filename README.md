# Interview Question Assistant

On-device macOS meeting transcription, architecture, and verification plan

| Field | Value |
| --- | --- |
| Implementation milestone | 0.4.0 — on-device streaming transcription |
| Prepared | 6 December 2026 |
| Status | Capture and local English transcription implemented; qualification scope reported separately |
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

Version 0.4.0 adds streaming English speech-to-text to the existing source selection, Start/Stop, level meter, and native cleanup. Apple SpeechAnalyzer runs recognition on this Mac. Tentative text updates in place and finalized phrases remain stable. No API key, paid provider, backend, subscription, or credit card is required. Question summaries remain a future milestone.

## Run the local transcription app

Prerequisites for development: an Apple Silicon Mac, macOS 26 or later for live transcription, the macOS 26 SDK with Swift 6, and Node.js 22.12 or later. Capture-only mode retains its macOS 14.2 API floor. Actual compatibility is qualified on macOS 26.3 arm64. End users of the packaged app do not need development tools.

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
open "dist/v0.4.0/Interview Question Assistant-darwin-arm64/Interview Question Assistant.app"
```

The default package is ad-hoc signed for local development. It is not a Developer ID signed/notarized release. Do not bypass Gatekeeper or change privacy settings to make a release appear qualified. Configure `IQA_SIGN_IDENTITY` for Developer ID signing; notarization and clean-machine distribution tests remain separate release steps.

## Use it

1. Open the version 0.4.0 app. If the English model is not ready, click **Prepare free English model**. Apple manages the model assets; the first setup may require an Internet download.
2. Open your meeting, play remote audio, and refresh sources. Select the meeting's audio-producing processes or explicitly select the broader system-audio scope.
3. Leave **Live English transcript on this Mac** enabled and press **Start listening**. Allow system-audio access if macOS asks.
4. Watch the live transcript. Tentative wording can change until the recognizer finalizes it. Finalized text accumulates without repeated drafts.
5. Press **Stop listening** to stop capture and recognition. Existing text remains in memory; an unfinished phrase keeps its tentative label.
6. Clear the transcript after Stop if needed. A new Start begins a fresh transcript.

On unsupported systems, turn live transcription off to use capture-only mode. The app never falls back to cloud recognition. Browser capture is process-based and can include other tabs; it does not authenticate speaker identity.

Audio and text are not saved by default. The app sends no meeting audio to a transcription server. Model setup/updates are distinct from meeting-audio processing. No microphone stream is opened for meeting-output capture.

## Verification commands

```sh
npm run check
npm run package
npm run qualify
npm run qualify:transcription
```

`check` runs type checks, controller/transcript tests, C meter/ring tests, and actual Core Audio discovery/rejection checks. `qualify` checks the capture path with generated tones; `qualify:transcription` checks real on-device recognition using a generated spoken question. The transcription test may prepare Apple's free language model. These commands save deliberate synthetic test evidence under `qualification/local/` and require normal macOS audio access.

See [local transcription details](docs/TRANSCRIPTION_MILESTONE.md), [transcription qualification](docs/TRANSCRIPTION_QUALIFICATION.md), and the historical [capture qualification](docs/CAPTURE_QUALIFICATION.md). Synthetic functional checks do not establish live-client compatibility, broad accent accuracy, or the p95 latency target.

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

The installed companion uses Electron/React/TypeScript for its interface and a Swift/C helper for Core Audio capture and Apple on-device speech recognition. There is no transcription backend in the implemented design. A later question-summary stage must respect the no-paid-service constraint.

One OS means one supported operating system for the first release, not one meeting platform. The macOS release must be verified against Zoom desktop for Mac, Teams desktop for Mac, and Google Meet in Chrome for Mac. Additional clients are supported only after testing.

macOS is confirmed. Version 0.4.0 selects free on-device English transcription on macOS 26+ and tests Apple Silicon/macOS 26.3. Capture-only mode retains the macOS 14.2 API floor. Additional OS versions, languages, hardware, latency, and corpus-accuracy targets require qualification.

The macOS plan includes system-audio permission handling, a signed and notarized app bundle with a bundled Swift helper, and tests for permission changes, Gatekeeper, output routing, and sleep/wake behavior. Windows support is outside the first release.

## Product boundaries

The first release supports question comprehension, original wording, recent question history, explicit capture controls, and understandable failure states. Automatic answer generation, hidden operation, recording archives, meeting bots, reliable participant identification, and universal compatibility are outside this release.

## Definition of completion

The product is release-ready only when the packaged application passes the functional, fidelity, latency, recovery, privacy, and meeting compatibility gates in the test plan. Documentation completeness does not imply that those tests have passed.

Requirements and test IDs remain stable as documents evolve. Changes to scope or thresholds require the product owner and technical lead to update the affected requirements, tests, and decisions together.
