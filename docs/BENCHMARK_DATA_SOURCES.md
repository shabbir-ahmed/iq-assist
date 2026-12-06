# Benchmark data sources

The benchmark dataset is separate from the application code. No private interview audio is included.

| Item | Official source and terms |
|---|---|
| AMI meeting corpus download | [AMI download](https://groups.inf.ed.ac.uk/ami/download/) publishes recordings and annotations under Creative Commons Attribution 4.0. |
| Attribution | AMI Consortium / University of Edinburgh; Carletta et al., *The AMI Meeting Corpus: A Pre-announcement* (2005). |
| Consent | [Ethics and consent documentation](https://groups.inf.ed.ac.uk/ami/corpus/ethicsandconsent.shtml), including the [published participant consent form](https://groups.inf.ed.ac.uk/ami/corpus/ami_consent_form_081004.pdf). This records the source's consent process; no additional consent is inferred for unrelated recordings. |
| Annotation provenance | [Corpus overview](https://groups.inf.ed.ac.uk/ami/corpus/overview.shtml): manual orthographic transcripts with forced-aligned word timing. |
| Annotation version | [Public manual annotations 1.6.2](https://groups.inf.ed.ac.uk/ami/AMICorpusAnnotations/ami_public_manual_1.6.2.zip), SHA256 `b56e5babb2496b8795deeeda7e71178d7fbc9963f94276cf2a3f4b56ebbc9f9d`. |
| Headset mix | [ES2002a.Mix-Headset.wav](https://groups.inf.ed.ac.uk/ami/AMICorpusMirror/amicorpus/ES2002a/audio/ES2002a.Mix-Headset.wav), SHA256 `9c76866990fcc8b84006dc32d273ad99df439090b748ebe72103bb78c3216ee7`. |
| Room microphone | [ES2002a.Array1-01.wav](https://groups.inf.ed.ac.uk/ami/AMICorpusMirror/amicorpus/ES2002a/audio/ES2002a.Array1-01.wav), SHA256 `38887e3bf7b597fe348f3818e9fc9844d7a1e15382aab52e5316dc3228fb6c1d`. |

The checked-in transcript excerpts preserve the selected lexical words, including disfluencies and nonstandard grammar. Derived WAV files contain crops, silence padding and declared transformations. The exact CC BY 4.0 license supplied with the annotations is retained as `AMI-LICENCE.txt`; generated datasets also carry license and attribution files. Give attribution and indicate these modifications when redistributing the dataset.

Metadata is limited to pseudonymous meeting speaker IDs, published region and native language. Region is not a validated accent or demographic class. This selection has four native-English speakers and cannot support broad accent claims.

Playback timing uses Apple's documented [scheduled player start](https://developer.apple.com/documentation/avfaudio/avaudioplayernode/play(at:)) and [player/node clock conversion](https://developer.apple.com/documentation/avfaudio/avaudioplayernode/playertime(fornodetime:)). These APIs anchor local rendering, not physical speaker audibility.

## Independent extraction set (v0.9)

The extraction evaluation adds the headset channel from ES2003a, a different role-play meeting with four different speakers. The same AMI annotation release, CC BY 4.0 terms and published consent process apply. [ES2003a.Mix-Headset.wav](https://groups.inf.ed.ac.uk/ami/AMICorpusMirror/amicorpus/ES2003a/audio/ES2003a.Mix-Headset.wav) is pinned to SHA256 `41cf861afafc20e70061c6cc82b2cb1c620d630be6d13361da928f04fc00beea` (36,472,536 bytes). This is a local first-download hash pin, not a publisher-signed checksum.

`tests/fixtures/extraction-holdout.json` contains the exact word IDs, timestamps, seed/eligibility criteria, speaker metadata and classifier freeze hash. Changes are crops and silence padding; no added noise or resampling is used in this set. The four question acts include elliptical prompts; all question misses and all statement controls stay in the report. The corpus's source intent labels do not certify the app's completed-question grammar policy. See [natural extraction evaluation](NATURAL_QUESTION_EXTRACTION.md).

`tests/fixtures/extraction-confirmation.json` freezes six additional acts from ES2003a with all selected word and act IDs disjoint from the first eight. It excludes the first manifest before seeded selection. Both sets share speakers and one meeting, so they are not independent samples of meeting conditions. The confirmation includes two question acts and four controls; current-source reruns are regression evidence when their classifier differs from the recorded freeze.

## Context-policy annotated-text set (v0.10)

`tests/fixtures/context-human.json` uses ES2004a lexical words and dialogue-act labels from the same pinned AMI manual annotation ZIP under CC BY 4.0. The selection retains exact word/act IDs and preceding context, original punctuation, seed 4910, eligibility and both classifier source hashes. It adds no audio download. Ten targets were selected (two question acts, eight statement controls); some windows share preceding acts, so target count is not a count of independent conversations. Transcript replay treats each annotated act as a finalized chunk, without exposing its speaker/intent label to production; this is not an ASR or prosody measurement. Cropping, grouping and use as an evaluation manifest are the modifications. See [context policy evidence](CONTEXTUAL_PROMPTS.md).

## Continuous human context / ASR validation

`tests/fixtures/context-asr.json` adds continuous audio windows for ES2006a (fresh source-form strata and seeded controls), plus separately labeled reviewed ES2003a/ES2004a regressions. All use the pinned AMI annotation release and the same CC BY 4.0 attribution/consent provenance. [ES2006a.Mix-Headset.wav](https://groups.inf.ed.ac.uk/ami/AMICorpusMirror/amicorpus/ES2006a/audio/ES2006a.Mix-Headset.wav), 41,098,968 bytes, SHA256 `1b1a0b273f2f589abc8788b6f9a2ba5ae343c2aa71fc425f48c8b79ce1406eef`; [ES2004a.Mix-Headset.wav](https://groups.inf.ed.ac.uk/ami/AMICorpusMirror/amicorpus/ES2004a/audio/ES2004a.Mix-Headset.wav), 33,579,394 bytes, SHA256 `3e2560b19bee6952c7c7ce041b0f1ea8a7ea9468044c4eea79d2a2c67e24ab0f`. These are local first-download pins, not publisher-signed checksums. ES2003a reuses the channel/hash above.

Modifications are continuous crops plus leading/trailing zero padding; natural gaps and overlaps inside the crop are unchanged. The preparation verifies byte-exact source PCM and reference consistency. Word boundaries remain forced alignment, not independently audited audible ends. Native-language/region values are source metadata; neither establishes an accent class or general language coverage. See [protocol and results](CONTEXT_ASR_VALIDATION.md).
