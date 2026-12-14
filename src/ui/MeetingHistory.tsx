import React, { useEffect, useMemo, useRef, useState } from "react";
import type { MeetingSummary, MeetingDetail } from "../meeting-history";
const date = (value: string) => new Date(value).toLocaleString();
import { meetingPassages, meetingTime } from "../meeting-display";
export function MeetingHistoryView({ activeID }: { activeID?: string }) {
    const [meetings, setMeetings] = useState<MeetingSummary[]>([]);
    const [detail, setDetail] = useState<MeetingDetail>();
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);
    const [deleting, setDeleting] = useState<string>();
    const [visible, setVisible] = useState(200);
    const request = useRef(0);
    const passages = useMemo(() => meetingPassages(detail?.entries ?? []), [detail]);
    const selectedID = useRef<string | undefined>(undefined);
    async function refresh() {
        const token = ++request.current;
        setBusy(true); setError("");
        try {
            const list = await window.meetings.list();
            if (token === request.current) setMeetings(list);
            if (selectedID.current && list.some(m => m.id === selectedID.current)) {
                const next = await window.meetings.get(selectedID.current);
                if (token === request.current) setDetail(next);
            }
        }
        catch { if (token === request.current) setError("Could not read meeting history. Open the local folder to inspect the saved files."); }
        finally { if (token === request.current) setBusy(false); }
    }
    useEffect(() => { void refresh(); return () => { ++request.current; }; }, [activeID]);
    async function show(id: string) {
        const token = ++request.current;
        setBusy(true); setError(""); setDeleting(undefined);
        try { const next = await window.meetings.get(id); if (token === request.current) { selectedID.current = id; setDetail(next); setVisible(200); } }
        catch { if (token === request.current) setError("Could not open this saved meeting. Its files are retained in the local folder."); }
        finally { if (token === request.current) setBusy(false); }
    }
    async function remove(id: string) {
        setBusy(true); setError("");
        try { await window.meetings.remove(id); setDeleting(undefined); if (selectedID.current === id) { selectedID.current = undefined; setDetail(undefined); } await refresh(); }
        catch (e) { setError(e instanceof Error ? e.message : "Could not delete the meeting."); }
        finally { setBusy(false); }
    }
    return <section className="panel" data-testid="meeting-history" aria-label="Saved meetings">
        <div className="section-heading"><h2>Saved meetings</h2><div className="controls">
            <button className="secondary" data-testid="refresh-history" disabled={busy} onClick={() => void refresh()}>Refresh</button>
            <button className="secondary" data-testid="open-history-folder" onClick={() => void window.meetings.openFolder().catch(() => setError("Could not open the meeting folder."))}>Open local folder</button>
        </div></div>
        <p className="hint">Saved locally as plain text and structured transcript files. No raw audio is saved. “Meeting audio” can contain several people; “You · microphone” identifies the input source. Unfinished wording is kept separate.</p>
        {error && <p className="error" role="alert">{error}</p>}
        {!meetings.length && <p className="empty">No saved meetings yet. In Audio setup, enable Save full transcript to local history before Start. Enable Include my microphone to retain your answers too.</p>}
        <ul className="saved-meetings">{meetings.map(meeting => <li key={meeting.id} data-meeting-id={meeting.id}>
            <button className="history-open" disabled={busy} onClick={() => void show(meeting.id)}><strong>{meeting.title} · {date(meeting.startedAt)}</strong><span>{meeting.status} · {meeting.microphone ? 'Meeting audio + microphone' : 'Meeting audio only'}</span></button>
            <button className="secondary" data-testid="delete-meeting" disabled={busy || meeting.id === activeID} onClick={() => setDeleting(meeting.id)}>Delete</button>
            {deleting === meeting.id && <div className="delete-confirm" role="group" aria-label="Confirm meeting deletion"><p>Permanently delete this meeting’s local transcript files?</p><button className="stop" data-testid="confirm-delete-meeting" disabled={busy} onClick={() => void remove(meeting.id)}>Delete permanently</button><button className="secondary" onClick={() => setDeleting(undefined)}>Cancel</button></div>}
        </li>)}</ul>
        {detail && <article className="saved-transcript" data-testid="saved-transcript">
            <div className="section-heading"><h2>{date(detail.meeting.startedAt)}</h2><button className="secondary" disabled={busy} onClick={() => void show(detail.meeting.id)}>Reload transcript</button></div>
            <p className="hint">{detail.meeting.status} · {detail.entries.length} segments{detail.meeting.endedAt ? ` · Ended ${date(detail.meeting.endedAt)}` : ''}</p>
            {detail.meeting.reason && detail.meeting.status !== 'completed' && <p className="error">{detail.meeting.reason}</p>}
            {detail.meeting.status === 'recording' && <p className="hint">This meeting is active. Reload to read its latest saved wording.</p>}
            {!detail.entries.length && <p className="empty">No recognized speech was saved in this session.</p>}
            {passages.slice(0, visible).map(segment => <div key={segment.id} className={`saved-utterance ${segment.source}`} data-transcript-source={segment.source}>
                <div className="question-meta">{segment.source === 'microphone' ? 'You · microphone' : 'Meeting audio'} · {meetingTime(segment.startMs)}–{meetingTime(segment.endMs)}{!segment.final && ' · Unfinished'}</div><p>{segment.text}</p>
            </div>)}
            {visible < passages.length && <button className="secondary" onClick={() => setVisible(n => n + 200)}>Show next 200 passages ({passages.length - visible} remaining)</button>}
        </article>}
    </section>;
}
