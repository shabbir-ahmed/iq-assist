import {MeetingHealthNotice} from "./MeetingHealth";
import React from "react";
import type { CaptureState, WindowView } from "../shared";
import { compactStatus } from "./compact-status";

export function CompactQuestion({ state, view, starting, changing, source, error, historyError, saving, onStop, onPin, onFull, children }: {
    state: CaptureState; view: WindowView; starting: boolean; changing: boolean; source: string; error: string; historyError?: string; saving?: boolean;
    onStop: () => void; onPin: () => void; onFull: () => void; children: React.ReactNode;
}) {
    const status = compactStatus(state, starting);
    return <div className="compact-shell" data-testid="compact-view">
        <header className="compact-toolbar" aria-label="Window controls">
            <button type="button" className="secondary" data-testid="compact-pin" aria-pressed={view.pinned} disabled={changing} onClick={onPin}>
                {view.pinned ? "Unpin window" : "Pin window"}
            </button>
            <button type="button" className="secondary" data-testid="return-full" disabled={changing} onClick={onFull}>Return to full app</button>
        </header>
        <main className="compact-content" aria-labelledby="compact-heading">
            <div className="eyebrow">LATEST QUESTION</div>
            <h1 id="compact-heading" tabIndex={-1}>What they asked</h1>
            {children}
            {state.health&&<MeetingHealthNotice state={state} active={!!state.resourcesActive} disabled={changing} reviewLabel="Return to full app to recover" onReview={onFull}/>}
            {state.questions?.updatingCurrent && <p className="hint">A possible continuation is being collected. Your card stays visible.</p>}
            {state.questions?.followUpReview && <p className="hint">A possible follow-up is available. Return to the full app to review it.</p>}
            {error && <p className="error" role="alert">{error}</p>}
            {historyError && <p className="error" role="alert">{historyError}</p>}
        </main>
        <footer className="compact-session" aria-label="Listening controls">
            <div className="compact-status-row">
                <span className={`badge ${state.phase}`} data-testid="compact-status" role="status">{status.label}</span>
                <button type="button" className="stop" data-testid="compact-stop" disabled={!status.canStop} onClick={onStop}>Stop listening</button>
            </div>
            <p className="compact-source" title={source} data-testid="compact-source">{source}</p>
            {state.microphone && <p className="compact-source" data-testid="compact-microphone">Microphone: {state.microphone.status} · {state.microphone.message}</p>}
            {saving && <p className="compact-source">Saving transcript to local history</p>}
            <p className="compact-message" role="status">{status.detail}</p>
        </footer>
    </div>;
}
