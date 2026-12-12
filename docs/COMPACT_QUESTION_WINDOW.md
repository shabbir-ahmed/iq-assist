# Compact question window

App v0.12.0 · 12 December 2026 · macOS development prototype

From v0.13, the same views and Stop are also available through [native menus and app-local keyboard shortcuts](NATIVE_MENU_COMMANDS.md). The v0.12 evidence below remains historical.

## Using it during a meeting

1. Choose meeting audio and press **Start listening** in the full app.
2. Press **Compact view** in the listening toolbar. The window becomes a small, resizable view of the latest question.
3. Use **Pin window** to keep it above ordinary windows on the current desktop. Pinning starts off; **Unpin window** restores normal stacking.
4. Use **Stop listening** in either view to stop the shared session. The last card remains readable.
5. Press **Return to full app** for source setup, the transcript, earlier cards or possible-follow-up review. The native close button in compact mode also returns to the full app.

Compact view can be opened while listening is off; opening it never starts capture. Start and source changes remain in the full app. A capture-only session is labeled **Listening · audio only**; question cards require transcription. Recognition/capture failures remain visible, and the Stop control remains available during source validation and active capture.

The latest card retains recognized wording, source transcript links, provisional status, warnings and critical-word highlights. It stays visible during replies and collection of the next question. Possible follow-ups do not silently replace it; return to the full app for explicit review/capture. Existing manual-capture shortcuts operate in the full session view rather than on hidden compact controls.

## Window behavior

The default compact window is 440×460 points, resizable down to 320×300. Long cards scroll within the content area while window/session controls remain accessible. At extreme zoom or short viewports, the layout becomes vertically scrollable so controls are reachable. The previous full size, position and zoomed-window state restore on return. Compact size/position are remembered for the current app run, with bounds clamped to an available display.

Pinning resets when returning to the full app, including native close, and is off on the next compact visit. No setting is written to disk. Exit macOS full screen before switching window views; the app displays an actionable message if a switch is attempted there. Full-screen meeting Spaces, multiple-display arrangements and cross-Space stacking have not been qualified; pinning does not claim a universal overlay over every macOS surface.

This is a presentation mode of the existing BrowserWindow, renderer and capture controller. Switching does not reload the page, create another audio helper, change the selected scope or request permissions. Only the trusted main renderer frame can use the new window IPC, and mode/pin arguments are validated. New cards never call native show/focus or change pin state. Focus moves to the view heading only on an explicit view switch, not on card or meter updates.

Closing the full app or quitting still runs capture teardown. State notifications skip destroyed windows/web contents, preventing shutdown callbacks from causing a main-process error dialog. The test helper also bounds cleanup of its own child process if a qualification app fails to exit.

## Qualification

Typechecking and **230 JavaScript/TypeScript tests** passed. Eight new deterministic checks cover bounds/zoom restoration, explicit pin state and reset, malformed/idempotent requests, disconnected-display clamping, full-screen rejection, pending-Start cancellation controls, transcription failure and audio-only/waiting/stopped status.

The final packaged compact qualification passed seven check groups:

- Idle entry, real native pin state, visible controls and argument validation.
- Full bounds/session restoration and pin reset.
- Actual generated speech through selected-process capture and Apple local ASR; stable original source wording persists across both views and a reply.
- New latest card with its constraint updates while another app has focus, without focus events or a new capture generation.
- Keyboard access and no horizontal overflow at 320×300 and a 160×150 CSS viewport representing extreme zoom/reduced space.
- Compact Stop releases capture cleanly, preserves the card, and freezes samples/questions against late updates. Measured Stop was **9.1 ms** in this run.
- Switching during pending Start retains Stop cancellation without a later restart.

The existing full-app navigation qualification passed all eight groups, including the process dialog, source isolation, pending Start, native tone expiry, persistent controls and the 760×650 layout. All four native meter/ring/concurrency/source-discovery/invalid-Start groups passed. A separate direct macOS UI check on the final v0.12 artifact verified Pin, native close returning to full view, and a subsequent compact visit starting unpinned. This direct native-close check is separate from the automated CDP suite.

Screenshots of the real generated-speech card and narrow layout were visually inspected. Source slices, provisional wording and constraint highlights remain visible without corrections. These tests qualify local window/session behavior, not human extraction accuracy, a full live-client matrix, independently audited word-end latency or release distribution. The deferred [human recording study](HUMAN_REVIEW_RECOVERY_STUDY.md) remains pending.

Local evidence (ignored; not included in a fresh clone):

- `qualification/local/compact-window/packaged-2026-12-12T16-58-26-591Z.json` — final seven-group pass and packaged artifact hashes.
- `qualification/local/navigation-2026-12-12T16-59-23-066Z.json` — final full-app regression pass.
- `qualification/local/compact-window/native-window-check.json` — direct native-close verification and matching final artifacts.

Earlier qualification failures remain in the same local directory. The original CDP `window.close()` test was not equivalent to the native close button and exposed a destroyed-web-contents shutdown notification error. That shutdown path was guarded; native close was then verified directly. A startup failure caused by the earlier blocked test instance and a stale-harness repeat are also retained. The first completed speech run exposed horizontal overflow at extreme zoom from an unconstrained grid/footer; the final layout fixes it with bounded grid columns and source text. Failed reports were not rewritten or removed.

## Reproduction

Use the repository's Node version on the supported arm64 Mac:

```sh
npm run typecheck
npm test
npm run package
npm run qualify:compact
npm run qualify:navigation
npm run test:native
```

The compact qualifier uses generated speech and a dedicated runtime directory. It does not capture a microphone or inject expected transcript text. Native close should additionally be checked with the actual macOS close button. Follow the packaged app path under `dist/v0.12.0/`; the earlier v0.11 bundle is retained separately for its frozen benchmark evidence.

Implementation uses Electron's documented [normal window bounds](https://www.electronjs.org/docs/latest/api/base-window#wingetnormalbounds) and [always-on-top behavior](https://www.electronjs.org/docs/latest/api/base-window#winsetalwaysontopflag-level-relativelevel). Application and original documentation remain MIT licensed.
