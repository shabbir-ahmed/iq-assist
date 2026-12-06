# Context-aware follow-up prompts

Policy v1 · 7 December 2026 · development prototype

## Product decision

Context can justify showing an uncertain follow-up card; it cannot establish speaker identity or recover missing words. Automatic contextual cards always remain provisional, retain exact recognized text/source slices, and explain that their intent is uncertain. They do not replace the original question card.

| Recognized wording | Required evidence | Behavior |
|---|---|---|
| Complete direct question/request | Existing finalized-turn rules | Existing automatic behavior |
| “Your role?”, “And your role is?”, “The outcome?” | Explicit terminal question mark plus a recent finalized automatic direct question | Separate provisional contextual card |
| “You built the API?”, “You used a queue, right?” | Explicit terminal question mark, bounded second-person declarative form, recent direct question | Separate provisional contextual card |
| Same contextual wording without an eligible direct question | None sufficient | Manual capture only |
| “Your role is.”, “And lastly we have”, “Um, we have in the group” | Silence, answer-like wording or corpus question label alone | Manual capture only |
| Reported questions, quotes, ordinary statements, unfinished/ellipsis endings | Context does not resolve intent | Manual capture only |

These standalone follow-up rules do not replace existing multipart-request handling: wording already attached to a direct request remains governed by that request’s continuation rules.

The contextual noun slots are bounded interview follow-ups (role, contribution, responsibilities, approach, reasoning, experience, background, outcome, result, trade-off and alternatives). This is an explicit conservative product vocabulary, not a general noun-phrase parser. Second-person declaratives require a supported verb and substantive complement. Generated question punctuation is evidence, not proof; that is why these cards remain provisional.

## Context and lifecycle contract

An eligible anchor is an automatically captured, fully finalized, complete direct question that did not originate in manual capture in the current Start generation. Manual captures and contextual cards cannot arm or chain context. The next contextual clause must begin no more than 15 seconds after the anchor ends. Same-source batched clauses use source-offset order and the shared interval, without inventing word timestamps; their whole-source interval must be at most 15 seconds. Overlapping separate sources do not establish order. A topic-switch marker or newer pending direct request invalidates the old anchor, including when closing the previous question would otherwise rearm it. Reset clears context, and Stop prevents publication.

The anchor is selected at finalized-clause acceptance. Tentative ASR never arms or automatically publishes context. The normal healthy-clock, silence/semantic-boundary, buffer and finalized-source gates still apply. Source and card history remain bounded. A recognized answer may intervene, but is not evidence of a speaker change. Context does not compare private meetings, consult benchmark references or invoke a remote model.

## Validation requirements

Validate positive cases together with matched negative controls, absent/expired/overlapping anchors, exact 15-second boundaries, same-source batches, fragmented finals, misleading punctuation, manual anchors, context chains, topic changes, drafts, late finalization, stalled audio, Stop/reset and exact source reconstruction. Existing rapid and multipart packaged checks must pass. Exercise the new path through a packaged app with actual local speech; preserve ASR misses rather than injecting expected words.

Previously inspected ES2002a/ES2003a cases are regressions. Fresh contextual human examples must be selected independently with frozen labels, source IDs, preceding context, source hash and a classifier hash. Source question labels are broader than this completion policy. Report context-policy coverage separately from source-intent recall, keep misses/false cards in denominators, and distinguish annotated-text replay from live ASR and UI timing. No broad accuracy or latency claim follows from a small selection.

## Results and next work

Typechecking and **161 tests** passed. The 32 labeled synthetic phrase cases cover ten accepted prompt forms and 22 controls; additional lifecycle cases cover origin, expiry, same-source order, source reconstruction and invalidation. The fixture is authored regression data, not an independent accuracy sample.

The first packaged v0.10 speech run exercised both paths through actual selected-process capture, Apple local ASR and the React DOM: “Your role?” and “You used a cue, right?” became separate provisional cards with warnings. The ASR substitution of “queue” with “cue” was retained. The unfinished introduction remained manual and clean Stop took about 14 ms. Local report: `qualification/local/context-prompts/packaged-2026-12-06T18-34-49-214Z.json`. The final lifecycle-reviewed build repeated all four packaged context checks successfully (`qualification/local/context-prompts/packaged-2026-12-06T18-38-39-675Z.json`). The earlier report is retained separately; neither is a broad human accuracy benchmark.

Fresh human annotation selection used **ES2004a**, seed 4910, before inspecting detector results. Only two question acts met eligibility; all two were selected together with eight statement controls. Targets have 4–50 lexical words, 1–12 second duration and no other-speaker lexical overlap. Context is up to three full nonoverlapping acts within the preceding 20 seconds. Both question targets are from one speaker; context windows can share acts. Original punctuation is retained. Annotation-derived chunks/times and labels do not simulate real ASR segmentation, punctuation quality, speaker changes or independently reviewed boundaries.

| Annotated-text metric | v0.9 | Selection-frozen v0.10 | Final-source replay |
|---|---:|---:|---:|
| Question targets included in card source slices | 1/2 | 1/2 | 1/2 |
| Statement controls included in card source slices | 1/8 | 1/8 | 1/8 |
| Targets activating the contextual path | 0 | 0 | 0 |

A target is counted when any card slice references it; this is **not strict reference matching**. The unchanged statement contamination starts from an unpunctuated “discuss…” context clause and absorbs later statements. The unchanged missed question starts “Am I supposed…”. These outcomes are retained without tuning rules to them. They show no broader improvement and do not validate human contextual-prompt accuracy.

Both `src/questions.ts` and `src/prompt-context.ts` were hash-frozen in `tests/fixtures/context-human.json`. The exact selection classifier is archived locally in `qualification/local/context-prompts/selection-classifier/`. Later lifecycle review fixed topic-switch rearming and newer-pending-request invalidation, with dedicated tests. The current source therefore differs from the independent freeze. The original `annotated-text/report.json` is retained; `final-annotated-regression/report.json` explicitly records a **post-freeze regression**, not another independent comparison. References and manifest hashes were not rebound after outcomes were viewed.

The original saved-ASR natural-question regressions remain **17/18 strict matches with 0 false cards on 30 controls**. Isolated ES2003a confirmation prompts remain **0/4 strict matches with 0 false cards on 8 controls**; missing context is not invented. These reviewed replay outputs are under `qualification/local/context-prompts/final-original-regressions/` and `final-reviewed-isolated-prompts/`. They do not measure delivery time or UI latency.

## Reproduction and evidence handling

Use Node from `.nvmrc` on a supported Mac with the free local English model installed. Local reports and source caches are ignored and absent from a fresh clone.

```sh
npm run typecheck
npm test
npm run package
npm run qualify:context
npm run qualify:rapid
npm run qualify:questions
npm run test:native
```

With the pinned annotation ZIP already in `.cache/benchmark/`, the selector creates a new manifest and refuses to overwrite an existing one:

```sh
python3 scripts/select-context-evaluation.py --out /tmp/new-context-manifest.json
```

Reusing the same seed/corpus does not create new unseen evidence. To reproduce the checked-in manifest’s current-source diagnostic:

```sh
npm run evaluate:context -- \
  --baseline-ref ee5f16cccd4eaa9f8edb64cb2f8b0972fb919792 \
  --allow-post-freeze-regression \
  --out qualification/local/context-prompts/reproduction
```

Without `--allow-post-freeze-regression`, a classifier mismatch fails before evaluation. The evaluator records source/input/baseline hashes and checks card/source reconstruction. No reference label or expected wording enters production. Source annotation terms and attribution are documented in [data sources](BENCHMARK_DATA_SOURCES.md).

Declaratives without reliable question punctuation and genuinely unfinished group introductions remain outside automatic handling. Prosody, speaker identification, semantic completion and guessed corrections are not part of this policy.

## Final artifact checks

The final v0.10.0 artifact passed `qualify:context`, `qualify:rapid`, `qualify:questions` and all four native check groups. Context warnings and both inferred forms were exercised through generated speech and actual local ASR; the other packaged checks covered rapid answer separation, multipart constraints, stable earlier cards, provisional manual capture, pause selection, clear-after-Stop and native resource release. Artifact hashes in all three reports match the current packaged app.

Local reports (ignored; not included in a fresh clone):

- `qualification/local/context-prompts/packaged-2026-12-06T18-38-39-675Z.json`
- `qualification/local/rapid-2026-12-06T18-39-15-025Z.json`
- `qualification/local/questions-2026-12-06T18-40-19-789Z.json`

The evaluation source-freeze guard and selector overwrite guard were also checked. Documentation links, JSON and Python syntax were validated. The app remains ad-hoc signed for local development; wider live-client/device and release qualification remain open.

## Human-ASR follow-up validation

The [continuous human exchange evaluation](CONTEXT_ASR_VALIDATION.md) subsequently completed 20 trials on this unchanged policy. The reviewed role prompt exercised the contextual path in both full-run modes, while an earlier smoke attempt lacked ASR question punctuation and remained manual (2/3 recordings overall). The fresh set matched 2/8 source-question trials, with no target contamination in eight controls, but supplied no unseen policy-eligible contextual successes. Production code was not tuned from these results; broad accuracy and visible latency remain unqualified.

## v0.11 missing-punctuation recovery

The explicit-question automatic rules above remain distinct from the new [possible-follow-up review policy](PUNCTUATION_RESILIENT_FOLLOWUPS.md). Punctuation-free bounded wording can be offered for explicit source-bound capture; it remains separate from automatic question cards. Matched unfinished statements can also trigger a hint.
