# Native menus and keyboard shortcuts

App v0.15.0 · 15 December 2026 · macOS development prototype

## Commands

| Native menu | Command | macOS shortcut |
|---|---|---|
| View | Compact view | **⌘⇧M** |
| View | Return to full app | **⌘⇧F** |
| Session | Stop session | **⌘⇧S** |

These are app-local shortcuts: Interview Question Assistant must be the active app. No global shortcut is registered. Standard macOS app, File/Close, Edit, zoom/full-screen and Window commands remain available. The menu does not offer Start; choose audio and explicitly start listening in the full app.

The current view is checked in the View menu. Its own command is disabled, and the other view is available. Buttons, native close and menu commands all update the same window state. Returning to full view clears the compact pin as before. View changes are disabled while the audio-process picker is open and while the app is in macOS full screen; close the picker or leave full screen before switching.

Stop is enabled during source validation, native startup, waiting for audio, active listening or active text-only Practice. It disables once teardown begins or both modes are stopped. A speech-model asset download is not an active capture session. Stop operates on the same session from either view and preserves existing cards. No command changes capture scope, repairs recognized wording or starts another session.

## Cancellation and state synchronization

The main process owns the menu and updates existing items when capture phase, view, modal or lifecycle state changes. It rechecks command availability when executing a native action. View checkmarks select only the actual current radio item, allowing the native radio group to clear its sibling. Meter updates that do not change command availability do not rewrite menu state.

Start previously validated source identity in the renderer before asking the native controller to start. A main-process request ticket now spans that validation. Stop invalidates the ticket immediately and cancels an already-started helper through the existing controller. A delayed Start with the old ticket returns the stopped/current snapshot and cannot launch capture; cleanup for an old ticket cannot cancel a newer explicit request.

The renderer also receives the Stop intent so its waiting indicator and local request invalidate immediately. Source-validation failures release their ticket. Button Stop, menu/shortcut Stop, sleep, screen lock and Quit use the same cancellation boundary. Renderer-process loss also cancels the pending/live session. New IPC remains restricted to the trusted main renderer frame, with typed ticket and modal-state validation. Recognition, extraction rules, native audio code and the preexisting speech-benchmark edit are unchanged.

## Qualification

Typechecking and **240 JavaScript/TypeScript tests** passed. Ten new deterministic checks cover ticket cancellation/stale requests, duplicate/native-failure paths, malformed requests, menu selection/enabled state, modal/full-screen/lifecycle guards and unique command bindings.

The final packaged native-menu suite passed six check groups:

1. Actual native item checks, enabled state and accelerators; no global bindings and no Start command.
2. Native view callbacks, toolbar synchronization, preserved session and pin reset.
3. Native view-command guards while the process picker is open, and recovery on cancellation.
4. Native Stop while a source-validation ticket is pending; subsequent submission of that cancelled ticket cannot create a helper.
5. Native Stop from a **fresh active full-view capture**, with cleanup and one-second state freeze.
6. Native Stop from a **separate fresh active compact capture**, with cleanup and one-second state freeze.

The final two captures were confirmed listening with samples in generations 2 and 4 before Stop; teardown advanced them to 3 and 5. Stop durations were 7.5 ms and 6.6 ms in those individual runs. These are local operational observations, not release latency measurements.

The automated suite inspects actual MenuItem objects/callbacks through a task-local, loopback main-process inspector on an isolated runtime. It does not introduce a production menu-test IPC. The inspector and app are closed afterward. Physical native-menu clicks and keyboard dispatch were separately verified through macOS UI against selected generated-tone capture: ⌘⇧M, pin then ⌘⇧F, native View-menu switching, ⌘⇧S, disabled Stop afterward, and an idle Stop shortcut that did not restart capture. The direct check retained capture generation 1 across view changes and ended stopped at generation 2 with clean resources.

Existing packaged compact qualification passed all seven groups, including real generated-speech local ASR, stable cards, background updates without focus and pending-Start cancellation. Existing navigation passed eight groups. All four native meter/ring/concurrency/source-discovery/invalid-Start groups passed on the final v0.13 package. The human recording study remains deferred.

Local evidence is ignored and is not included in a fresh clone:

- `qualification/local/native-menu/packaged-2026-12-12T19-18-39-846Z.json` — final six-group pass, fresh active-generation guards and artifact hashes.
- `qualification/local/native-menu/native-keyboard-check.json` — separate direct macOS UI/keyboard verification, generation/cleanup assertions and artifact hashes.
- `qualification/local/compact-window/packaged-2026-12-12T19-16-46-000Z.json` — v0.13 compact regression pass.
- `qualification/local/navigation-2026-12-12T19-17-24-320Z.json` — v0.13 navigation regression pass.

Earlier reports remain unchanged. The first menu run exposed incorrect radio checkmark synchronization. The earlier `19-14-13-438Z` report used a weaker active-capture wait: its second Stop could cancel a pending Start instead of proving active compact teardown. The final run requires a newer generation, listening phase and a signal before each active Stop. The first computer-use keyboard attempt stalled and established no keyboard result; it was cleaned up. A separate activated-app check with held key chords completed the direct verification. No earlier observation was silently replaced or counted as another independent success.

## Reproduction

```sh
npm run typecheck
npm test
npm run package
npm run qualify:menu
npm run qualify:compact
npm run qualify:navigation
npm run test:native
```

For a direct macOS check, open the v0.13 packaged app, start selected generated audio, use each shortcut with the app active, inspect the native View/Session menus, and verify Stop leaves the existing card readable with listening off. App-local shortcuts intentionally do not act while the meeting app has focus. This prototype is ad-hoc signed; broader client/display/Spaces and distribution qualification remain open.

Implementation follows Electron's [native application-menu API](https://www.electronjs.org/docs/latest/api/menu) and [local accelerator behavior](https://www.electronjs.org/docs/latest/tutorial/keyboard-shortcuts#local-shortcuts).

## Practice in v0.15.0

**Session → Stop session (⌘⇧S)** also pauses active text-only Practice and invalidates queued Practice commands. Accepted text stays in memory and Resume requires an explicit action. Compact is disabled during active Practice because it presents meeting cards. The toolbar displays Stop Practice while that mode owns the session; it displays Stop listening for meeting capture. See the [Practice guide](PRACTICE_P1.md). Earlier v0.13 qualification below remains historical; current regression evidence is in project status.
