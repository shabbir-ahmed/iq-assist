# Interview Question Assistant

On-device macOS meeting transcription and stable question cards

| Field | Value |
| --- | --- |
| Implementation milestone | 0.7.0 — human speech fidelity and latency benchmark |
| Prepared | 6 December 2026 |
| Status | Capture, local English transcription, and heuristic question cards implemented; qualification scope reported separately |
| Product name | Interview Question Assistant, working name |
| Reference release | macOS desktop application; OS target confirmed by the user |
| Initial language | English, proposed |
| Intended readers | Product owner, engineering manager, developers, QA, security reviewer |

## Purpose

Help a candidate quickly confirm what an interviewer asked during an online meeting. The application listens to remote meeting audio, transcribes speech continuously, and displays a concise question card after a likely completed question turn. Each card preserves the question's requested parts and constraints and provides access to the original transcript.

Version 0.6.0 defaults to **Accuracy first**, retaining interim text while giving recognition more context. **Faster captions** remains available before Start. On a frozen synthetic two-voice corpus, strict critical-check passes improved from 35/50 to 39/50; held-out checks improved from 11/16 to 13/16. These are small file-recognition measurements, not a live-meeting accuracy guarantee.

Numbers, limits, negation, and selected technical names are highlighted for review. Low native confidence or alternative wording near critical content can mark a card **Check wording**. Alternatives are shown under original source text and never applied automatically. Recognition text is preserved without reference-aware rewriting. Rapid question/answer separation, multipart grouping, manual capture, and Start/Stop remain local and free.

For example, “Describe a production incident. And explain your role, how you found the cause, and how you prevented it from happening again.” becomes one card containing that original wording. Semantic compression and interpretation of ambiguous references are future work.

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
open "dist/v0.7.0/Interview Question Assistant-darwin-arm64/Interview Question Assistant.app"
```

The default package is ad-hoc signed for local development. It is not a Developer ID signed/notarized release. Do not bypass Gatekeeper or change privacy settings to make a release appear qualified. Configure `IQA_SIGN_IDENTITY` for Developer ID signing; notarization and clean-machine distribution tests remain separate release steps.

## Use it

1. Open the version 0.7.0 app. If the English model is not ready, click **Prepare free English model**. Apple manages the model assets; the first setup may require an Internet download.
2. Open your meeting, play remote audio, and refresh sources. Select the meeting's audio-producing processes or explicitly select the broader system-audio scope.
3. Leave **Live English transcript on this Mac** enabled and press **Start listening**. Allow system-audio access if macOS asks.
4. Choose **Accuracy first** or **Faster captions** before Start. Accuracy first can take longer. Read **What they asked** after a pause. A clear question/answer boundary can settle the preceding finalized question without waiting for silence. Otherwise the default is one second of quiet plus finalized recognition. Change the pause to suit the speaker. The previous card stays visible while new wording is collected.
5. If automatic detection misses a question, use **Capture now** or **⌘Enter** while the app has focus. Tentative or ambiguous captures are marked **Check wording**. Expand **Original transcript** or **Earlier questions** to verify context.
6. Press **Stop listening** to stop capture and recognition. Existing text remains in memory; an unfinished phrase keeps its tentative label.
7. **Clear transcript and cards** after Stop if needed. A new Start begins a fresh transcript and question history. Cards and source wording remain in memory until cleared, replaced by a new session, or the app exits.

On unsupported systems, turn live transcription off to use capture-only mode. The app never falls back to cloud recognition. Browser capture is process-based and can include other tabs; it does not authenticate speaker identity. Quiet detection is a low-threshold energy estimate, not a speech or speaker classifier. Music, noise, overlap, long hesitations, ASR errors, or unfamiliar phrasing can delay, split, or merge cards; manual capture and source wording are the fallback.

Audio and text are not saved by default. The app sends no meeting audio to a transcription server. Model setup/updates are distinct from meeting-audio processing. No microphone stream is opened for meeting-output capture.

## Verification commands

```sh
npm run check
npm run package
npm run qualify
npm run qualify:transcription
npm run qualify:questions
npm run qualify:rapid
npm run qualify:fidelity
npm run evaluate:fidelity
```

`check` runs type checks, controller/transcript/question-turn tests, C meter/ring tests, and actual Core Audio discovery/rejection checks. `qualify` checks the capture path with generated tones; `qualify:transcription` checks real on-device recognition using a generated spoken question. `qualify:questions` uses generated multipart questions, controlled pauses, a distinct follow-up, and ambiguous wording through the real capture → recognition → card UI path. `qualify:rapid` plays a generated two-voice conversation with 180 ms gaps, abandoned questions, and multipart constraints, then checks question-only cards and Stop. `qualify:fidelity` exercises both recognition modes and review signals through the packaged UI using identical generated audio. `evaluate:fidelity` builds an isolated local probe and compares the frozen file corpus, saving synthetic fixtures, raw outputs, hashes, scores, and failures. A corpus evaluation completes even when quality is below product targets; recognition-process failures fail the command. The transcription test may prepare Apple's free language model. These commands save deliberate synthetic test evidence under `qualification/local/` and require normal macOS audio access.

See [fidelity measurements and qualification](docs/FIDELITY_EVALUATION.md), [rapid-conversation fix and qualification](docs/RAPID_CONVERSATION_FIX.md), [question-card implementation](docs/QUESTION_TURNS_MILESTONE.md), [question qualification](docs/QUESTION_TURNS_QUALIFICATION.md), [local transcription details](docs/TRANSCRIPTION_MILESTONE.md), [transcription qualification](docs/TRANSCRIPTION_QUALIFICATION.md), and the historical [capture qualification](docs/CAPTURE_QUALIFICATION.md). Synthetic functional checks do not establish live-client compatibility, broad accent accuracy, or the p95 latency target.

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

The installed companion uses Electron/React/TypeScript for its interface and a Swift/C helper for Core Audio capture and Apple on-device speech recognition. There is no transcription backend in the implemented design. Question cards use local deterministic rules. A later semantic-summary stage must respect the no-paid-service constraint.

One OS means one supported operating system for the first release, not one meeting platform. The macOS release must be verified against Zoom desktop for Mac, Teams desktop for Mac, and Google Meet in Chrome for Mac. Additional clients are supported only after testing.

macOS is confirmed. Version 0.7.0 uses free on-device English transcription on macOS 26+ and tests Apple Silicon/macOS 26.3. Capture-only mode retains the macOS 14.2 API floor. Additional OS versions, languages, hardware, latency, and corpus-accuracy targets require qualification.

The macOS plan includes system-audio permission handling, a signed and notarized app bundle with a bundled Swift helper, and tests for permission changes, Gatekeeper, output routing, and sleep/wake behavior. Windows support is outside the first release.

## Product boundaries

The first release supports question comprehension, original wording, recent question history, explicit capture controls, and understandable failure states. Automatic answer generation, hidden operation, recording archives, meeting bots, reliable participant identification, and universal compatibility are outside this release.

## Definition of completion

The product is release-ready only when the packaged application passes the functional, fidelity, latency, recovery, privacy, and meeting compatibility gates in the test plan. Documentation completeness does not imply that those tests have passed.

Requirements and test IDs remain stable as documents evolve. Changes to scope or thresholds require the product owner and technical lead to update the affected requirements, tests, and decisions together.

## Human speech benchmark

Version 0.7 adds a local, attributed AMI human-speech pilot and end-to-end fidelity/latency harness. See [realistic speech benchmark](docs/REALISTIC_SPEECH_BENCHMARK.md) for preparation, execution, timing contracts, coverage gaps and qualification requirements. Run `npm run benchmark:prepare`, `npm run package`, then `npm run benchmark:speech`. The 48-trial pilot completed; see [measured pilot findings](docs/BENCHMARK_PILOT_RESULTS.md). It does not qualify release accuracy or tail latency.
