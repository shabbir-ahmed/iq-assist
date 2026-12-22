# Compact native pin recovery

Implemented in **0.22.1 (build 26)** · 22 December 2026 · macOS development prototype.

## Behavior

Open Compact view and choose **Pin window** explicitly. Native pin drift is reconciled on window lifecycle events and capture-state updates. Recovery changes the window level only: it never shows/focuses a hidden window, starts media, broadens the selected source or replaces a question card. **Unpin window** and return to full view revoke recovery before native bounds/style changes. A new Compact visit starts unpinned. Stop listening retains the selected window presentation while stopping media.

Hidden/minimized windows retain the internal request but are not raised, shown, restored or focused by recovery. A later show/restore/focus event can reconcile the native state. If the native API refuses a write, recovery disarms immediately and the app reports an error. If the pin repeatedly drops, at most three repairs are allowed in a two-second window before recovery disarms with a visible **Pin again to retry** message. Stop remains independent. A new explicit Pin request clears the retry budget/error.

The reported `pinned` value still reads the native API. It is not replaced with the remembered request. A read can therefore report false during a real native drop; recovery must restore the native flag itself before reporting true.

## What was isolated

The earlier v0.22 qualification recorded four spontaneous native pin-state failures during background capture. A debugger-traced retry passed, so that result alone did not establish a fix.

This investigation froze one synthetic PCM fixture, reused the same test assertions and ran fresh runtimes in balanced current/v0.21 order. After model readiness was established, the unmodified v0.22 and v0.21 packages passed the matched no-injection trials. The first attempted run lacked local English assets and failed startup; it is retained as a setup miss, not a pin observation. Apple's existing free local assets were then prepared. No paid/cloud recognizer or microphone was substituted.

**The precise platform trigger of the earlier spontaneous failures remains unconfirmed.** The controllable application fault is narrower: the old controller wrote a native pin once and kept no current-visit request or recovery path if the native flag subsequently dropped. This logic was shared by v0.21 and v0.22.

A controlled diagnostic lowered the real native window level once after explicit Pin, while the window was visible/unminimized and selected-process capture was running in the background. It used the same frozen audio on v0.21 and v0.22. Both retained packages failed the unchanged final pin assertion: native `pinned` remained false and a target-process-only Core Graphics observer found the visible Compact window at normal layer 0. Capture continued. This reproduces the missing recovery condition; it does not prove how macOS caused the earlier spontaneous loss.

The same diagnostic on v0.22.1 restored the real native pin, published a newer window revision and retained zero focus events, the same capture generation and source-linked cards. The visible Compact window was observed at floating layer 3. The controlled main-inspector call and external observer are **diagnostic tools only**, not shipping APIs or the final acceptance path.

## Implementation

`WindowModeController` separates the authority to repair (`pinRequested`) from the observed native state (`snapshot().pinned`). Explicit commands reset the retry budget; full/Compact transitions revoke the prior visit before any bounds/style calls. A reentrancy guard prevents native callbacks during a write from recursively writing again. Reads remain pure and native-backed.

The main process calls `reconcilePin()` from `always-on-top-changed`, blur/focus/show/restore/move/resize events and existing capture-state notifications. Capture notifications cover native drift without a corresponding window event. There is no new polling timer, background helper, focus/show call, media action or renderer path to a filesystem/native handle. Main lifecycle/error guards preserve Stop and prevent writes during quit or window destruction. The renderer clears a previous pin error on explicit retry.

A failed native write or exhausted repair budget revokes automatic repair and publishes the actual native state. The main process surfaces the error through the existing window-command error channel rather than converting it into a capture failure.

## Verification requirements

| Case | Required result |
| --- | --- |
| No explicit Pin / new Compact visit | No automatic raise; native flag stays false |
| Native drift under a current explicit Pin | Pure read exposes false; reconciliation restores the actual native flag |
| Already pinned | No duplicate native write or publication |
| Hidden/minimized | No show/restore/focus or pin write; intent can reconcile on later visibility |
| Unpin / full return / late observations | Prior request cannot re-enable pin |
| Synchronous native callbacks | No recursive write loop |
| Repeated drift / native refusal | Bounded recovery, honest state, visible error and explicit retry |
| Background capture/card update | Pin true, focus false, zero focus events, unchanged capture generation and stable source-linked cards |
| Stop / full return | Native capture released, late source frozen, full return clears pin |

Typechecking and **495 tests**, including seven new pin-policy regressions, passed. Native checks and ad-hoc package verification passed. Five final Compact acceptance trials passed without special instrumentation: fixed/v0.21/v0.21/fixed with one frozen WAV and separate fresh runtimes, then the current default runner. Existing native-menu, navigation, Guided history and Guided voice regressions also passed. See `PROJECT_STATUS.md` and the local verification summary for the complete packaged attempt map, including setup misses and expected controlled failures.

## Reproduce without special instrumentation

Prepare the existing free English model in Audio setup first. Use the supported Node version and supported Mac:

```sh
npm run typecheck
npm test
npm run package
npm run test:native
npm run qualify:compact
```

The ordinary runner uses renderer CDP and public app IPC. It does not attach a main debugger, replace methods, inject a native pin change or run a custom native observer. It preserves native pin/focus assertions and records target artifact hashes, model readiness, actual bundle version and fixture hash. Each default run uses a fresh runtime directory.

For a matched comparison, pass the same synthetic WAV file to both retained packages, using a different empty runtime per trial:

```sh
node scripts/qualify-compact.mjs \
  --bundle "/absolute/path/Interview Question Assistant.app" \
  --fixture "/absolute/path/frozen-synthetic-compact.wav" \
  --runtime "/absolute/path/new-empty-test-runtime"
```

`--bundle` selects an existing artifact without rebuilding it. `--fixture` is read-only. Omitting it generates the established synthetic phrases through the normal runner. Do not use private meeting recordings. Model preparation and native permission/device status are prerequisites, not pin outcomes. Keep failed attempts in the evidence.

## Limits and references

The new recovery path is verified for the diagnosed native-drop condition. Natural matched trials passed before the fix as well as after it; this is not a measured spontaneous-failure-rate reduction or identification of the original macOS trigger. Broad Spaces/display/window-manager/fullscreen, physical accessibility, participant usability and distribution qualification remain separate gates. Existing human recording and independent feedback studies remain deferred.

Electron documents the native [always-on-top API and event](https://www.electronjs.org/docs/latest/api/base-window). The pinned Electron implementation maps explicit levels and maintains native-widget z-order in [NativeWindowMac](https://github.com/electron/electron/blob/v45.6.1/shell/browser/native_window_mac.mm). The app continues to use the standard floating level; it does not promote the window above system UI.

Final evidence is recorded in `qualification/local/compact-pin/verification-summary.json`, with every setup/diagnostic/acceptance attempt retained and hashes bound to its actual target artifact. Local reports, generated audio and retained baseline bundles are ignored machine-specific evidence, not fresh-clone assets.
