# Main-process IPC contract inventory

Reviewed for 0.25.0 (build 29), 24 December 2026. All 68 channels use the shared sender/document guard and request budget in `src/ipc-security.ts`. The signatures below describe admission envelopes; existing domain controllers remain responsible for actions, IDs, state, revisions and consent.

| Channel | Positional arguments |
| --- | --- |
| `guided-speech:status` | none |
| `guided-speech:record` | `object` |
| `guided-speech:finish` | `object` |
| `guided-speech:stop` | `object` |
| `guided-voice:state` | none |
| `guided-voice:refresh` | `number` |
| `guided-voice:select` | `number`, `string` |
| `guided-voice:play` | `number`, `object`, `string` |
| `guided-voice:stop` | `number` |
| `guided:reference` | `string` |
| `guided:state` | none |
| `guided:action` | `object` |
| `guided:confirm-pasted` | `object`, `string`, `object` |
| `guided-import:state` | none |
| `guided-import:choose` | `object` |
| `guided-import:cancel` | none |
| `guided-import:confirm` | `number`, `object` |
| `resume-import:state` | none |
| `resume-import:choose` | `object` |
| `resume-import:cancel` | none |
| `resume-import:apply` | `number`, `boolean` |
| `guided-history:status` | none |
| `guided-history:list` | none |
| `guided-history:session` | `string` |
| `guided-history:plan-delete` | `string` |
| `guided-history:remove` | `string` |
| `guided-history:folder` | none |
| `practice-history:status` | none |
| `practice-history:list` | none |
| `practice-history:session` | `string` |
| `practice-history:profile` | `string` |
| `practice-history:plan-delete` | `string`, `string` |
| `practice-history:remove` | `string`, `string` |
| `practice-history:load-profile` | `string`, `object`, `boolean` |
| `practice-history:folder` | none |
| `practice-speech:status` | none |
| `practice-speech:record` | `object` |
| `practice-speech:finish` | `object` |
| `practice-speech:stop` | `object` |
| `practice:state` | none |
| `practice:action` | `object` |
| `practice:reference` | `string` |
| `meetings:list` | none |
| `meetings:get` | `string` |
| `meetings:remove` | `string` |
| `meetings:status` | none |
| `meetings:folder` | none |
| `window:state` | none |
| `window:mode` | `string` |
| `window:pin` | `boolean` |
| `window:picker` | `boolean` |
| `capture:sources` | none |
| `capture:state` | none |
| `capture:begin-start` | none |
| `capture:cancel-start` | `number` |
| `capture:start` | `object`, `number` |
| `capture:stop` | none |
| `capture:privacy` | none |
| `capture:stop-tone` | none |
| `capture:microphone-status` | none |
| `speech:support` | none |
| `speech:prepare` | none |
| `speech:clear` | none |
| `question:capture` | none |
| `question:capture-review` | `string` |
| `question:dismiss-review` | `string` |
| `question:pause` | `number` |
| `capture:tone` | none |

See [the audit matrix](ELECTRON_SECURITY_AUDIT.md) for limits, scope and open controls. The inventory test fails if a literal main registration or preload invocation is missing from the contract in code.
