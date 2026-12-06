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
