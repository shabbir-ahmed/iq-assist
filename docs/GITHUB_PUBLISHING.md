# GitHub description and discoverability

Prepared for [shabbir-ahmed/iq-assist](https://github.com/shabbir-ahmed/iq-assist). The application display name remains **Interview Question Assistant**; the repository slug remains `iq-assist`. This document supplies public-facing copy and owner-run publishing instructions. No remote settings or repository visibility are changed by adding these files.

## About description

Copy this into the repository's About description:

> Free, open-source macOS app for on-device meeting transcription and stable interview question cards. Built with Electron, React, TypeScript, Swift and Core Audio. No paid transcription API required.

Short tagline for a profile, project list or announcement:

> Hear the question. Check the wording. Keep meeting transcription on your Mac.

Longer project description:

> Interview Question Assistant is an MIT-licensed macOS desktop prototype that helps candidates check what an interviewer asked. It captures selected meeting-output audio, streams English transcription locally with Apple's SpeechTranscriber, and groups likely completed questions into stable cards with original transcript context. Explicit Start/Stop controls, manual capture and critical-word review help users check uncertain wording. No paid transcription API or cloud account is needed. The project includes a reproducible human-speech fidelity and latency benchmark. Live transcription targets Apple silicon and macOS 26+, while natural question detection and the live-client matrix remain under development.

These descriptions emphasize implemented features. Do not describe the current app as an automatic answer generator, a semantic AI summarizer, a stealth assistant, universally compatible, perfectly accurate or fully release-qualified.

## Repository topics

Use these 14 relevant topics:

```text
macos
interview-assistant
meeting-transcription
live-transcription
speech-recognition
on-device
local-first
coreaudio
electron
react
typescript
swift
speech-benchmark
question-extraction
```

GitHub permits up to 20 topics, with lowercase letters, numbers and hyphens and at most 50 characters per topic. Topics support repository discovery; they do not guarantee search-engine ranking. See [GitHub's topic guidance](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/classifying-your-repository-with-topics).

Natural search phrases for public copy are “macOS meeting transcription,” “on-device speech recognition,” “interview question capture,” “Core Audio capture,” and “speech fidelity benchmark.” Use them where they describe the product; repeating keywords or adding unsupported platform claims does not help readers evaluate the project.

## Apply About metadata

After committing and pushing the documentation when ready, open the repository and use the gear beside **About** to enter the description and topics. Leave the website field empty until a real project website or documentation site exists. The source README is already the entry point; a placeholder landing page is unnecessary.

Alternatively, the owner can run this with an authenticated GitHub CLI account that can administer this repository:

```sh
gh repo edit shabbir-ahmed/iq-assist \
  --description 'Free, open-source macOS app for on-device meeting transcription and stable interview question cards. Built with Electron, React, TypeScript, Swift and Core Audio. No paid transcription API required.' \
  --add-topic macos,interview-assistant,meeting-transcription,live-transcription,speech-recognition,on-device,local-first,coreaudio,electron,react,typescript,swift,speech-benchmark,question-extraction
```

This adds topics without removing existing ones; inspect existing topics first if already near GitHub's limit. This command is provided for the owner and has not been executed. Do not change repository visibility as part of metadata editing. See [the official CLI reference](https://cli.github.com/manual/gh_repo_edit).

`package.json` now includes a description, relevant keywords, repository/issue URLs and the MIT license. These fields document the project but do **not** automatically update GitHub About or topic settings. `private: true` remains an npm-publishing safeguard for this desktop app; it is not a GitHub visibility setting or an alternative to the MIT license.

## Social preview

For a future custom social-preview image, use a 1280 × 640 PNG with:

- Title: **Interview Question Assistant**
- Subtitle: **On-device meeting transcription for macOS**
- Supporting line: **Live transcript · Original question wording · Explicit Start/Stop**
- Small status text: **Open source · MIT · Development prototype**

Use a screenshot containing synthetic or appropriately licensed public speech. Exclude real candidate names, private transcripts, account panels, permission dialogs and API keys. Retain attribution where required for any public dataset content. Upload the final image under repository **Settings → Social preview**. The size follows [GitHub's social-preview guidance](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/customizing-your-repositorys-social-media-preview). This change supplies the brief and instructions; it does not create or upload an image.

## Open-source publishing checks

The code license is [MIT](../LICENSE), as chosen by the repository owner. AMI benchmark data remains separately CC BY 4.0; keep [its attribution and license](BENCHMARK_DATA_SOURCES.md). A public source repository alone is not a substitute for a code license; see [GitHub's licensing guidance](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/licensing-a-repository).

Before announcing a release, verify that the README's setup instructions, current-stage link, issue/PR templates and license are present on the intended public branch. Check that public copy retains the prototype label, supported environment and benchmark limitations. Do not attach the local ad-hoc build as a signed/notarized release or claim a client/device matrix that has not passed.
