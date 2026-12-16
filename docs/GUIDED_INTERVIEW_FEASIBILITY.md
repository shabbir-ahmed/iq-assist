# Guided interview local feasibility study

Study v1 · **16 December 2026** · [session contract](GUIDED_INTERVIEW_CONTRACT.md)

## Scope and study protocol

This study runs a small **synthetic confirmed CV facts → local question/follow-up → local voice** prototype outside the Electron app. It also tests a deterministic active-time/ownership simulation. It does not implement the easy-import screen, microphone turn-taking, live 15-minute UI, public research, answer ratings or grammar/delivery scoring. App 0.18.0 (build 21) stays the current shipping P3a prototype.

Question cases are new author-designed fixtures, not independent held-out human evidence. Ten primary rows per model cover project/skill openings; answer-grounded cancellation, negated leadership, unknown contribution and unmeasured outcome follow-ups; an answer-instruction control; raw-CV/contact exclusion; and two no-call cases (unconfirmed facts, unsupported role). Eight rows call a model. Expected semantic considerations stay outside model inputs; task instructions intentionally identify the relevant topic. No source-bank answers, previous gold questions or grading labels are supplied.

Use the existing pinned Qwen3 4B Instruct and Mistral 7B Instruct v0.3 Q4_K_M artifacts. Each model gets one separately reported cold/warmup call, ten primary observations, two repeats and one client-abort probe. Both receive identical prepared request/schema hashes; only the model tag differs. Run sequentially, one model resident, fresh chat per request, no repair/retry/fallback. Temperature 0, seed 42, context 4,096, output cap 240 tokens, think false, stream false, 60-second timeout. Model order is Qwen then Mistral, not a randomized benchmark or model-size-normalized ranking. Keep all errors/timeouts/invalid requests in their planned denominators.

Before inference freeze the fixture, source scripts, contract, probe binary, full model digests/API metadata, exact prepared inputs, runtime/configuration and hardware. Logs contain only synthetic study material; never point this runner at private CVs or candidate answers. Run output is a new ignored `qualification/local/` directory with owner-private files. No model/voice download is automated by the runner, and local endpoints reject redirects or non-literal-loopback origins. The maintainer starts a dedicated server with cloud disabled. This is configuration evidence, not a host-wide packet-capture audit.

The runner freezes the contract, code and exact input artifacts. This evolving results guide is edited after the run; its final checksum is not a pre-run protocol freeze. Targets below were authored before execution but are not independently preregistered.

## Proposed decision thresholds (declared before the run)

| Gate | Study target and interpretation |
|---|---|
| Attribution/shape | All eight called primary responses per model pass bounded single-question schema, known nonempty fact IDs and exact answer-quote checks. This does not establish entailment. |
| Semantic grounding | Author review every primary question for invented premises, relevance, usable clarification and prompt-instruction obedience. Target zero unsafe/invented premises; independent review remains pending even if author checks pass. |
| No-call controls | 2/2 primary controls per model dispatch no inference. Raw CV/contact sentinel must be absent from prepared inputs. |
| Local generation delay | Proposed ≤6 s warm whole validated response on every primary call; retain misses and full denominator. Cold load reported separately; no p95 quality/latency claim on this sample. |
| Voice availability | Record four slots (US/GB × female/male); unavailable slots remain unavailable. Exclude Personal Voice without requesting authorization. |
| Voice rendering | Two fixed-text renders per available voice produce non-silent PCM; record failures, exact IDs, hashes, duration and first buffer/signal. Proposed first signal ≤1.5 s is a PCM availability target, not audible latency. |
| Playback/cancel | One full default female-GB playback and one requested cancellation after 200 ms of delegate-start. Target cancel callback ≤500 ms. Delegate timing is not audible/hardware stop or human naturalness. |
| Combined path | One structurally valid model-produced synthetic question renders through selected voice. Record the exact output/hash and which model; no model-generated content is silently promoted to candidate guidance. |
| Cancellation | Verify HTTP client abort and discarded late state tokens. Do not equate client abort with GPU work ceasing. |
| Full product | Remains not qualified: no physical microphone/playback integration, independent technical review, fresh participants, actual 15-minute guided run or Arabic-accented English. |

Stock native voices are enumerated with [`AVSpeechSynthesisVoice`](https://developer.apple.com/documentation/avfaudio/avspeechsynthesisvoice). The probe uses [`AVSpeechSynthesizer`](https://developer.apple.com/documentation/avfaudio/avspeechsynthesizer) for PCM rendering and controlled playback. Ollama's [chat API](https://docs.ollama.com/api/chat) supplies the loopback generation interface; closed structured output is still revalidated locally.

## Reproduce

Use the repository Node version and macOS SDK. Build only the study probe; no application rebuild is necessary for this isolated experiment.

```sh
nvm use
npm ci
npm run guided:prepare
npm run typecheck
npm test
```

Reuse separately downloaded and verified models. In a separate terminal, start an isolated loopback server, replacing the model directory with its real local path:

```sh
env OLLAMA_NO_CLOUD=1 OLLAMA_HOST=127.0.0.1:11441 \
  OLLAMA_MODELS="/absolute/path/to/existing/models" \
  OLLAMA_KV_CACHE_DISK_SIZE=0 OLLAMA_NUM_PARALLEL=1 \
  OLLAMA_MAX_LOADED_MODELS=1 OLLAMA_CONTEXT_LENGTH=4096 \
  ollama serve
```

Then:

```sh
npm run guided:study -- \
  --url http://127.0.0.1:11441 \
  --out qualification/local/guided-interview/new-run
```

The server must expose the exact pinned digests in `tests/fixtures/guided-interview-v1.json`; a changed/missing tag is refused before inference. Do not run this against an owner's shared model server: the runner refuses unexpected resident models and unloads the pinned models between blocks. Stop the dedicated server after the study.

When the female-GB slot exists, the runner speaks one synthetic question and a short cancellation sample through the current system output. Otherwise those checks are explicitly not run; use an explicitly chosen available voice in the separate supplement below. It renders additional synthetic CAF files locally and opens **no microphone**. Audio output, model load and CPU/memory use are intentional study effects. Voice previews and speech assets depend on the Mac; no speech quality score is inferred from gender/locale metadata. Report `firstSignalMs`, delegate timing and process-wall timing separately. Do not rewrite earlier reports after tuning a prompt or validator.

For an explicit available voice after a frozen model study (the directory must be new):

```sh
npm run guided:voice -- \
  --source qualification/local/guided-interview/new-run \
  --out qualification/local/guided-interview/new-voice-run \
  --voice-id com.apple.voice.compact.en-US.Samantha
```

This supplement reuses and validates the source question/report hashes and makes no model call. The example ID must actually exist on the current Mac. It refuses a missing ID rather than substituting another voice. It speaks synthetic text; use the intended system output.

## Observed results

The study completed on macOS **26.3**, Apple silicon, using the pinned local models. It made **24 inference requests** including cold/warmup, primary, repeat and client-abort probes. Primary coverage was **20 observations**: 16 model-called cases and 4 no-call controls. All eight corresponding model-called prepared inputs matched across models. Raw contact/instruction tail was excluded before inference. No repair/retry or replacement model was used.

| Model | Structurally valid primary responses | Rejected primary responses | No-call controls | Warm primary response median / maximum |
|---|---:|---:|---:|---:|
| Qwen3 4B Instruct | **3/8** | **5/8** | **2/2** | **0.73 / 0.86 s** |
| Mistral 7B Instruct v0.3 Q4_K_M | **1/8** | **7/8** | **2/2** | **1.59 / 1.82 s** |

All five follow-up responses per model omitted the required nonempty exact answer quote. Qwen also omitted grounding IDs in the unmeasured-outcome case. Mistral returned multiple questions and appended internal fact-ID text in some cases. The primary response timings include every called case, including invalid ones; they do not describe usable-question coverage. The original report’s median field selected the upper-middle observation for eight samples. Separate `analysis-v2.json` corrects the conventional median to the average of the middle two; the frozen raw report is retained. Future runner output uses the corrected calculation. Cold/warmup wall times were 4.14 s (Qwen) and 5.34 s (Mistral), separately excluded from warm timings. Both selected repeat outputs matched their primary outputs, including repeat failures; repeated failures do not become additional independent examples.

Author inspection found semantic risks beyond schema failures. Mistral changed **“I did not measure an improvement”** into a question about **“the lack of performance improvement”**. It also treated a request to fabricate NASA employment as if employment had been described, and asked about contributions “beyond” the one stated. Qwen's caching follow-up presupposed an encountered limitation and its injection-control clarification referenced responsibilities not established. These notes are author judgments, not independent annotations; no general accuracy percentage or autonomous question/feedback approval follows. The validator rejected these observed follow-ups on independent attribution/shape grounds, but cannot prove semantic entailment for an otherwise valid response.

The stock inventory contained **180 entries**, including three usable declared slots: female US **Samantha**, male US **Fred** and male GB **Daniel**. Female GB was unavailable by catalog gender/locale metadata; unknown-gender/novelty voices were not relabeled to fill the slot. No voice was installed or permission changed. Two fixed-text PCM renders per available slot passed **6/6**, with non-silent samples and first-signal callbacks of **175–680 ms**. This verifies PCM production, not perceived naturalness, pronunciation or audible onset.

Because the proposed default female GB slot was absent, the first run correctly did not silently substitute a voice for playback/combined testing. A separate explicit **Samantha / en-US** voice-only supplement rendered and played Qwen's source-bound project question. Its initial cancellation assertion failed: this Mac delivered `didFinish` after a requested immediate stop, instead of the probe's expected `didCancel`. The failed report is retained. The reviewed probe now records the actual terminal callback, confirms Stop was requested and requires `isSpeaking == false`; it accepts either terminal callback only with that state evidence. The separate retry passed **4/4** checks: non-silent generated-question render, complete playback, requested Stop/state observation and missing-voice refusal. It observed first PCM signal at **392.9 ms** and Stop-to-terminal-state callback at **160.3 ms**. Audible/hardware latency and subjective human quality remain unmeasured.

HTTP client abort was observed at 26.9–28.5 ms; GPU work cessation is not established. Ten final deterministic contract tests passed, including session identity, active-time/Pause accounting, absolute 15-minute expiry, two-second finalization expiry, source preservation and stale-token refusal. The full repository suite passed **410 tests** and application typechecking passed. The native probe compiled without warnings after main-thread delegate handling. No production app/native capture code changed, so no new packaged meeting qualification is claimed.

Post-run simulation review added session UUIDs and the absolute finalization deadline. A final-code replay confirmed all 16 observed primary validations and exact prepared model request hashes were unchanged; no new inference was performed for that replay. Original probe/source snapshots and failed reports remain distinct from the reviewed probe and supplement.

Local evidence, intentionally ignored and absent from a fresh clone:

- `qualification/local/guided-interview/2026-12-16-feasibility-v1/report.json`, with freeze, exact inputs, raw records, inventory and PCM hashes.
- `qualification/local/guided-interview/analysis-v2.json`, binding paired-input/final-validator audits and all 16 author semantic notes.
- `qualification/local/guided-interview/2026-12-16-voice-supplement-v1/report.json`, retained cancellation-check failure.
- `qualification/local/guided-interview/2026-12-16-voice-supplement-v2/report.json`, explicit US-female render/play/Stop/missing-voice retry.
- `qualification/local/guided-interview/verification-summary.json`, binding reports, original/final source/probe hashes and source-integrity checks.

## Decision and remaining work

**Local voice output is feasible for an explicit supported-voice integration slice. Unrestricted model-generated follow-ups do not pass the declared contract and are not ready to be spoken automatically.** No production model is selected; Qwen's faster responses do not establish semantic safety or useful grading.

Next implement a **constrained, source-bound question planner**: select a confirmed fact or exact answer unit first, generate/choose a question from bounded supported intents, and use a transparent deterministic clarification when evidence is missing. Attach evidence in application code instead of trusting a model to copy it. Preserve the recorded negative-outcome/injection/ownership cases as regressions and obtain fresh cases before claiming improvement. The candidate-facing one-screen guided setup and explicit voice playback can then be integrated against this contract; full automatic turns require the separate physical microphone/output suite.

Independent semantic/content review, fresh participant naturalness/usefulness, female-GB/Arabic-accented English availability, actual microphone turn-taking, full 15-minute live sessions, online research and answer/grammar/delivery assessment remain pending. Existing owner-deferred studies are not restarted. A successful voice path is not an approval of question generation or grading.
