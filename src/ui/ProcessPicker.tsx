import React, { useEffect, useRef, useState } from 'react';
import type { AudioSource, SourceList } from '../shared';
import { availableSelection, sameSource } from './source-selection';
interface Props {
    list?: SourceList;
    selected: AudioSource[];
    busy: boolean;
    error: string;
    tonePID?: number;
    onRefresh(): void;
    onApply(sources: AudioSource[]): void;
    onCancel(): void;
}
export function ProcessPicker({ list, selected, busy, error, tonePID, onRefresh, onApply, onCancel }: Props) {
    const dialog = useRef<HTMLDialogElement>(null);
    const search = useRef<HTMLInputElement>(null);
    const [draft, setDraft] = useState(() => availableSelection(selected, list?.sources ?? []));
    const [query, setQuery] = useState('');
    const [removed, setRemoved] = useState(selected.length - draft.length);
    useEffect(() => {
        const node = dialog.current!;
        const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        node.showModal();
        search.current?.focus();
        return () => {
            node.close();
            if (trigger?.isConnected)
                trigger.focus({ preventScroll: true });
        };
    }, []);
    useEffect(() => {
        setDraft(previous => {
            const next = availableSelection(previous, list?.sources ?? []);
            // This affects only the draft; Cancel never changes the applied source.
            return next.length === previous.length ? previous : next;
        });
        const unavailable = selected.length - availableSelection(selected, list?.sources ?? []).length;
        if (unavailable) setRemoved(unavailable);
    }, [list, selected]);
    const valid = availableSelection(draft, list?.sources ?? []);
    const needle = query.trim().toLowerCase();
    const sources = (list?.sources ?? []).filter(s => `${s.name} ${s.bundleID} ${s.pid}`.toLowerCase().includes(needle));
    return <dialog ref={dialog} className="process-dialog" aria-labelledby="process-picker-heading" aria-describedby="process-picker-help" data-testid="process-picker" onKeyDown={event => {if(event.key === "Escape"){event.preventDefault();event.stopPropagation();onCancel();}}} onCancel={event => { event.preventDefault(); onCancel(); }}>
        <div className="dialog-heading">
            <div>
                <div className="eyebrow">AUDIO SOURCE</div>
                <h2 id="process-picker-heading">Choose audio processes</h2>
            </div>
            <button type="button" className="icon-button" aria-label="Close process picker" onClick={onCancel}>×</button>
        </div>
        <p id="process-picker-help" className="hint">Choose the processes playing your meeting audio. Browser helpers may include other tabs. Applying a selection does not start listening.</p>
        <div className="picker-tools">
            <label className="search-label">Search processes<input ref={search} type="search" data-testid="process-search" placeholder="App name, bundle or PID" value={query} onChange={e => setQuery(e.target.value)} />
            </label>
            <button type="button" className="secondary" data-testid="refresh-sources" disabled={busy} onClick={() => { setRemoved(0); onRefresh(); }}>{busy ? 'Refreshing…' : 'Refresh sources'}</button>
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        {removed > 0 && <p className="hint" role="status">Some previously selected processes are no longer available. Choose their replacements.</p>}
        <div className="sources" aria-label="Available audio processes" aria-busy={busy}>
            {!sources.length && <p className="empty">{busy ? 'Reading audio processes…' : needle ? 'No processes match your search.' : 'Play audio in your meeting app, then refresh sources.'}</p>}
            {sources.map(source => <label className="source" key={`${source.id}:${source.pid}`} data-source-id={source.id}>
                <input type="checkbox" disabled={busy} checked={draft.some(s => sameSource(s, source))} onChange={e => setDraft(previous => e.target.checked ? [...availableSelection(previous, list?.sources ?? []), source] : previous.filter(s => !sameSource(s, source)))} />
                <span className="source-copy">
                    <strong>{source.name}{source.pid === tonePID ? ' · generated test tone' : ''}</strong>
                    <span>{source.bundleID || 'No bundle identifier'} · PID {source.pid}</span>
                </span>
                <span className={source.running ? 'activity playing' : 'activity'}>{source.running ? 'Playing' : 'Idle'}</span>
            </label>)}
        </div>
        <div className="dialog-footer">
            <span className="hint" data-testid="process-count" role="status">{valid.length} selected</span>
            <div className="controls">
                <button type="button" className="secondary" data-testid="cancel-processes" onClick={onCancel}>Cancel</button>
                <button type="button" className="primary" data-testid="apply-processes" disabled={busy || !valid.length} onClick={() => onApply(valid)}>Apply processes</button>
            </div>
        </div>
    </dialog>;
}
