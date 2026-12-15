# Text-only Practice interviews

P1 introduced in app 0.15.0 (build 18) · 15 December 2026 · development prototype

Current app 0.18.0 includes [P2a local PDF/TXT import](RESUME_IMPORT.md) and [P2b optional saving/history](PRACTICE_HISTORY.md). [P3a explicit microphone answers](PRACTICE_MICROPHONE.md) are also implemented. This guide documents the original typed P1 slice; the current project status records new qualification separately.

Practice provides a complete typed question → answer review → optional guidance → self-assessment flow. It uses deterministic templates, not an AI interviewer or grading model. All content is labeled **author draft; independent review pending**. This implements the P1 slice of the [workflow](PRACTICE_WORKFLOW.md) and [acceptance criteria](PRACTICE_ACCEPTANCE_CRITERIA.md); it does not qualify the full proposed Practice product.

## Use the feature

1. Open **Practice interview** in the sidebar. Stop meeting listening, test playback or model preparation first. Navigation alone starts nothing.
2. Optionally paste resume text and press **Apply pasted text**. Select a short excerpt and choose **Use selected resume excerpt**, or enter a fact yourself. Choose Project, Skill or Role and **Add draft fact**. Applying replacement resume text requires a second explicit action and resets current profile facts; posed questions retain their snapshots.
3. Correct/remove facts and apply edits. Include only facts you want used, then **Confirm included facts**. Draft/excluded facts are not question grounding. Facts you enter yourself are labeled Candidate-added; excerpt-derived facts retain the exact original excerpt even if you edit the fact wording. Confirmation records your intent, not independent verification of experience.
4. Choose **Start with confirmed profile**. Current profile templates cover projects, roles and a skill whose confirmed wording is “JavaScript” (case-insensitive). If no template is eligible, correct/add facts or explicitly choose **Start general JavaScript**; general questions make no resume claim.
5. Read the single posed question and its requested parts. **Why this question?** shows the template/bank/profile revision and confirmed grounding. Type an answer, then **Review answer**. Correct the wording and **Confirm answer wording**. The original typed submission and each confirmed revision remain separate.
6. Reveal **Hint**, **Outline**, **Reference note** or **Hypothetical example** only when desired. Every reveal records level, time, attempt and current answer revision (or before confirmation). Hiding help does not erase assistance. External MDN pages open only after your source-button action; the app does not fetch them in the background.
7. For each requested part, choose **Not reviewed**, **I covered this**, **Needs work** or **Unsure** and optionally enter notes/select an exact answer excerpt. **Save self-assessment** records your choices. Leaving every part Not reviewed is allowed. There are no automatic grades, accuracy/coverage percentages or verdicts.
8. **Edit confirmed answer** creates another revision and resets active ratings to Not reviewed. Previous ratings remain tied to their old wording in the summary. **Retry this question** creates a separate attempt; prior help is labeled **Repeat after guidance**. **Next question** requires a saved assessment or an explicit Skip. Exhaustion is visible and never fabricates another question.
9. **Stop Practice** in the persistent bar or **Session → Stop session (⌘⇧S)** pauses immediately. Accepted answer drafts remain available; Resume is explicit. **End Practice and show summary** retains exact questions, answers/revisions, skips, personal assessments and help history in memory.
10. **Clear session summary; keep profile** starts a new session context. **Clear all Practice data** also clears pasted text/facts. Stop or End before clearing. Meeting History and user-owned files are unaffected.

Profile editing is separate from question answering. Apply fact edits before confirmation/profile Start; an edited fact becomes unconfirmed. Already posed questions keep their exact wording and grounding. Subsequent questions use currently confirmed facts. Unsaved profile form edits are not an accepted profile revision.

## Retention and scope

Practice state lives in the main process's memory. Navigation and renderer reload preserve accepted commands; a renderer failure stops Practice without automatically resuming it. Full app quit/relaunch loses unsaved P1 Practice data; P2b archives are managed separately under History → Practice. Unsaved assessment/profile form edits are not durable drafts. The original unsaved P1 slice creates no History record. The original P1 slice has no file import. P2a now adds a local import preview; P2b now adds separate default-off profile/session saving and read-only Practice history. P3a now adds explicit microphone answers. Question voice playback and model integration remain later scope.

Meeting capture and active Practice are mutually exclusive at the main-process boundaries, including pending meeting Start validation. Test tone/model preparation also block Practice Start/Resume. While Practice is active, meeting Start, test tone, preparation and meeting Compact are unavailable. Native Stop, lock/sleep and renderer-failure handling invalidate the Practice epoch. No operation auto-resumes or silently changes capture scope.

The existing app may check local speech-asset/audio-source status at startup. P1 itself requests no microphone, system-audio capture, model download, inference or remote source fetch. Typed Practice works without downloaded speech assets or an API key. Standard Electron preference/cache files can still exist; they are not Practice archives.

## Draft bank and sources

`practice-draft-v1` contains five templates: two project questions, one role question, and two JavaScript questions (const binding versus object mutation; Promise.all result order versus cancellation). Project/role guidance is an authored discussion outline and does not verify or invent personal outcomes. Technical reference notes reuse source-checked concepts from the earlier [comparison study](PRACTICE_COMPARISON_PROTOCOL.md), with direct links to [MDN const](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Statements/const) and [MDN Promise.all](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise/all).

The explanations/hints/examples are authored paraphrases, not extracted quotations or model-selected answer corrections. Template and reference provenance is pinned in each posed question, and summary records retain it. There is no hot bank-update or source-withdrawal mechanism in P1. Independent content review remains pending; author/source checks are not independent approval. An example never becomes candidate profile/answer text.

## Bounds and state integrity

| Data | P1 bound |
|---|---|
| Applied pasted text | 30,000 UTF-16 code units |
| Profile | 20 facts; 500 UTF-16 units per fact/source selection |
| Working answer draft | 16,000 UTF-16 units |
| Review/confirmed answer submission | 4,000 UTF-16 units; nonblank |
| Session | 12 posed questions, 24 attempts |
| Answer revisions | 8 per attempt; use Retry to continue |
| Self-assessment notes | 1,000 UTF-16 units per requested part/revision |

Overlong/empty submissions fail visibly and preserve accepted state; the candidate shortens the wording. Submitted text is not normalized or silently truncated. Exact excerpts validate offsets, current wording and complete Unicode surrogate pairs. Commands carry epoch, profile revision, attempt and answer revision where applicable. Draft sequencing/stage checks reject out-of-order updates. Stop increments the epoch even while setup is idle so a delayed Start cannot start Practice afterward. Failed commands commit no partial state.

## Reproduce verification

Use the repository's Node version and macOS toolchain. From the repository root:

```sh
npm run typecheck
npm test
npm run test:native
npm run package
npm run qualify:practice
npm run qualify:navigation
npm run qualify:menu
npm run qualify:compact
npm run qualify:history
```

`qualify:practice` launches the actual packaged app in a fresh isolated app-data root, with synthetic pasted/profile/answer text. It uses CDP input and task-local main-process inspection for native-menu callbacks and fault probes; no production test IPC was added. Run app qualification scripts sequentially. The history qualification can play synthetic speech; it uses its own fixtures rather than private meetings. Machine-specific reports/screenshots stay under ignored `qualification/local/`, not in Git.

The Practice runner covers the main journey, offline renderer, explicit confirmation, original/corrected revisions, manual ratings/help attribution, retries/skip/summary, accepted draft retention across native Stop/reload, stale-action rejection, both capture-start guards and tone/preparation/Compact guards. It measures 30 question transitions through two render opportunities (not physical display paint), checks native Stop observation against 500 ms, and checks the actual 760×650 window at 200% zoom with Stop inside the viewport and answer controls reachable by scrolling. It checks no meeting archive/capture is created and scans isolated app-data files for the synthetic content sentinel after quitting with accepted unsaved content, then verifies a fresh launch is empty. This sentinel scan alone is not an exhaustive filesystem/egress audit; controller review verifies there is no Practice storage/network/inference adapter.

## Acceptance coverage and remaining gates

| Scenarios | P1 evidence and limit |
|---|---|
| PA-01, 02, 04–07 | Typed profile/grounding/mode cases: controller tests and packaged flow. File import, previews, speech/playback are not P1. |
| PA-10–12, 15–17, 21, 22, 26 | Typed wording, exact spans, revisions, stale commands, help and manual summary: controller tests and packaged journey. Unconfirmed/spoken ASR paths not offered. |
| PA-13, 14 | Fixed author-draft source identity and immutable posed snapshots tested. Independent content approval, withdrawn/missing bank sources, hot updates and saved-history replay remain pending/later scope. |
| PA-18 | RAM-only P1 behavior, no Practice History entries and clear isolation checked. Persistent opt-in combinations are P2, not passed. |
| PA-23 | Packaged typed journey with renderer network disabled; no model calls. Main-process code paths reviewed. No claim of a host-wide network firewall audit. |
| PA-24 | Automated focus/labels, minimum-size and real 200% layout checks plus screenshot inspection. Physical keyboard/VoiceOver and fresh participant usability remain **not run**. |
| PA-25 | Unit exact/one-over input bounds and session/revision caps; packaged overlength refusal, Stop and 30-transition question timing. Worst-case full-history render stress remains unmeasured. |
| PA-03, 08, 09, 19, 20 | File parsing, Practice media, persistence/recovery and stored deletion are not implemented in P1 and are **not run**. |

The local implementation report is recorded in [project status](../PROJECT_STATUS.md). A passing automated P1 run does not establish technical answer accuracy, accessibility certification, human usefulness, P2/P3 qualification or full-v1 acceptance. Owner-deferred independent review and matched human speech study remain deferred.

P2a local PDF/TXT import is now implemented. P2b opt-in Practice persistence is implemented; see its [retention and verification guide](PRACTICE_HISTORY.md). Next development slice: **P3 optional Practice speech**, with confirmed fact provenance, separate Practice records, explicit retention/deletion and failure handling. Keep P1's explicit review and no-autonomous-grading policy.
