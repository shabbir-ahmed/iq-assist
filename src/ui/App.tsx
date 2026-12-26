import {MeetingHealthNotice} from "./MeetingHealth";
import {useGuidedMicrophone,guidedAnswerBinding} from "./GuidedMicrophone";
import {useGuidedVoice} from "./GuidedVoice";
import React, { useEffect, useState, useRef } from "react";
import { createRoot } from "react-dom/client";
import type { AudioSource, CaptureState, SourceList, SpeechSupport, WindowView } from "../shared";
import type { QuestionCard } from "../questions";
import { criticalSpans } from "../recognition";
import "./styles.css";
import appLogo from "../../assets/app-icon.svg";
import { ProcessPicker } from "./ProcessPicker";
import { availableSelection } from "./source-selection";
import { MeetingHistoryView } from "./MeetingHistory";
import type { HistoryStatus } from "../meeting-history";
import {GuidedInterviewView,useGuidedInterview,useGuidedImport,GuidedTimer} from "./GuidedInterview";
import {usePracticeMicrophone,speechBinding} from "./PracticeMicrophone";
import { useResumeImport } from "./ResumeImport";
import { resumeImportPending } from "../resume-import-types";
import {GuidedLibraryView} from "./GuidedLibrary";
import { PracticeLibraryView, usePracticeStorage } from "./PracticeLibrary";
import { PracticeView, usePractice } from "./Practice";
import { CompactQuestion } from "./CompactQuestion";
function CriticalText({ text }: {
    text: string;
}) {
    const spans = criticalSpans(text);
    const parts: React.ReactNode[] = [];
    let at = 0;
    for (const span of spans) {
        parts.push(text.slice(at, span.start));
        parts.push(<mark key={span.start}>{text.slice(span.start, span.end)}</mark>);
        at = span.end;
    }
    parts.push(text.slice(at));
    return <>{parts}</>;
}
const time = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;
const Question = React.memo(function Question({ card, }: {
    card: QuestionCard;
}) {
    return (<article className="question-card" data-testid="question-card" data-card-id={card.id} data-revision={card.revision}>
        <div className="question-meta">
            {card.status === "provisional"
                ? "Check wording"
                : "Captured wording"}{" "}
            · {time(card.startMs)}–{time(card.endMs)} ·{" "}
            {card.capturedBy === "manual"
                ? "Manual capture"
                : "Automatic capture"}
        </div>
        <p className="question-text" data-testid="question-text" aria-live="polite" aria-atomic="true">
            <CriticalText text={card.text} />
        </p>
        {criticalSpans(card.text).length > 0 && (<p className="hint" data-testid="critical-review">
            Highlighted limits, numbers, and negation need checking
            against what you heard. Recognition confidence is an
            estimate.
        </p>)}
        {card.warnings.map((warning) => (<p className="question-warning" key={warning}>
            {warning}
        </p>))}
        <details className="question-source">
            <summary>
                Original transcript · {card.sourceSegments.length}{" "}
                {card.sourceSegments.length === 1 ? "segment" : "segments"}
            </summary>
            {card.sourceSegments
                .map((segment) => segment.text)
                .join(" ") !== card.text && (<p className="hint">
                    Source segments include surrounding conversation; the
                    card selects the question wording.
                </p>)}
            {card.sourceSegments.map((segment) => (<p key={segment.id}>
                <span className="question-meta">
                    {time(segment.startMs)}–{time(segment.endMs)}
                    {!segment.final ? " · Tentative" : ""}
                </span>
                <br />
                {segment.text}
                {(segment.recognition?.alternatives.length ?? 0) >
                    0 && (<span className="recognition-alternatives">
                        Recognizer alternatives (not applied):{" "}
                        {segment.recognition!.alternatives.map((alternative, index) => (<span key={index}>{alternative}</span>))}
                    </span>)}
            </p>))}
        </details>
    </article>);
});
const initial: CaptureState = {
    phase: "idle",
    generation: 0,
    peak: 0,
    rms: 0,
    callbacks: 0,
    samples: 0,
    signalObserved: false,
    cleanupErrors: [],
    message: "Listening is off. Choose a source to begin.",
};
function App() {
    const [state, setState] = useState(initial);
    const practice = usePractice();
    const guided = useGuidedInterview();
    const guidedMicrophone=useGuidedMicrophone();
    const guidedMicBusy=!!guidedMicrophone?.busy;
    const voice=useGuidedVoice();
    const voiceBusy=!!voice.state?.busy;
    const guidedImport = useGuidedImport();
    const guidedOwned = ["active","paused"].includes(guided.state?.session?.phase??"");
    const guidedPending = resumeImportPending(guidedImport);
    const practiceMicrophone=usePracticeMicrophone();
    useEffect(()=>{if(practiceMicrophone&&["recording","error","stopped"].includes(practiceMicrophone.phase))void window.capture.microphoneSupport().then(s=>setMicrophonePermission(s.authorization)).catch(()=>{});},[practiceMicrophone?.phase]);
    useEffect(()=>{if(guidedMicrophone&&["recording","error","stopped"].includes(guidedMicrophone.phase))void window.capture.microphoneSupport().then(s=>setMicrophonePermission(s.authorization)).catch(()=>{});},[guidedMicrophone?.phase]);
    const practiceStorage = usePracticeStorage();
    const [historyTab,setHistoryTab] = useState<"meetings"|"practice"|"guided">("meetings");
    const resumeImport = useResumeImport();
    const importPending = resumeImportPending(resumeImport.state) || guidedPending;
    const practiceActive = practice.state?.session?.phase === "active";
    const [view, setView] = useState<WindowView>({ mode: "full", pinned: false, revision: -1 });
    const [viewBusy, setViewBusy] = useState(false);
    const updateView = (next: WindowView) => setView(previous => next.revision >= previous.revision ? next : previous);
    useEffect(() => {
        const unsubscribe = window.presentation.subscribe(updateView);
        void window.presentation.getState().then(updateView).catch(() => setError("Could not read window controls. Restart the app."));
        return unsubscribe;
    }, []);
    useEffect(() => {
        if (view.revision < 0) return;
        const target = view.mode === "compact" ? "compact-heading" : `${page}-heading`;
        document.getElementById(target)?.focus({ preventScroll: true });
    }, [view.mode]);
    async function changeView(mode: WindowView["mode"]) {
        setViewBusy(true);
        setError("");
        setPickerOpen(false);
        try { updateView(await window.presentation.setMode(mode)); }
        catch (e) { setError(e instanceof Error ? e.message : "Could not change window view."); }
        finally { setViewBusy(false); }
    }
    async function togglePin() {
        setViewBusy(true);
        setError("");
        try { updateView(await window.presentation.setPinned(!view.pinned)); }
        catch (e) { setError(e instanceof Error ? e.message : "Could not pin the window."); }
        finally { setViewBusy(false); }
    }
    const [page, setPage] = useState<'session' | 'practice' | 'guided' | 'audio' | 'history' | 'diagnostics'>('session');
    const [pickerOpen, setPickerOpen] = useState(false);
    const [startingRequest, setStartingRequest] = useState(false);
    const [toneBusy, setToneBusy] = useState(false);
    const toneTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
    const content = useRef<HTMLElement>(null);
    const startRequest = useRef(0);
    const refreshRequest = useRef(0);
    const [list, setList] = useState<SourceList>();
    const [selected, setSelected] = useState<AudioSource[]>([]);
    const [scope, setScope] = useState<"processes" | "system">("processes");
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);
    const [tonePID, setTonePID] = useState<number>();
    const [transcribe, setTranscribe] = useState(true);
    const [microphone, setMicrophone] = useState(false);
    const [microphonePermission, setMicrophonePermission] = useState<number>();
    useEffect(() => { void window.capture.microphoneSupport().then(s => setMicrophonePermission(s.authorization)).catch(() => {}); }, []);
    const [saveHistory, setSaveHistory] = useState(false);
    const [historyStatus, setHistoryStatus] = useState<HistoryStatus>();
    useEffect(() => {
        const off = window.meetings.subscribe(setHistoryStatus);
        void window.meetings.status().then(setHistoryStatus).catch(() => setError("Could not read local saving status."));
        return off;
    }, []);
    const [recognitionMode, setRecognitionMode] = useState<"accurate" | "fast">("accurate");
    const [support, setSupport] = useState<SpeechSupport>();
    const [preparing, setPreparing] = useState(false);
    const transcriptPane = useRef<HTMLDivElement>(null);
    const followTranscript = useRef(true);
    useEffect(() => window.capture.subscribeStop(() => {
        ++startRequest.current;
        setStartingRequest(false);
    }), []);
    useEffect(() => window.presentation.subscribeError(setError), []);
    useEffect(() => {
        void window.presentation.setPickerOpen(pickerOpen).catch(() => setError("Could not synchronize window controls. Close and reopen the app."));
    }, [pickerOpen]);
    useEffect(() => { if (view.mode === "compact") setPickerOpen(false); }, [view.mode]);
    const active = [
        "starting",
        "waiting-audio",
        "listening",
        "stopping",
    ].includes(state.phase) || startingRequest || !!state.resourcesActive;
    async function refresh() {
        const request = ++refreshRequest.current;
        setError("");
        setBusy(true);
        try {
            const result = await window.capture.listSources();
            if (request === refreshRequest.current)
                setList(result);
        }
        catch {
            if (request !== refreshRequest.current)
                return;
            setError("Could not list audio sources. Check that the native helper was built and an output device is available.");
        }
        finally {
            if (request === refreshRequest.current)
                setBusy(false);
        }
    }
    useEffect(() => {
        const update = (next: CaptureState) => setState((previous) => next.generation >= previous.generation ? next : previous);
        const unsubscribe = window.capture.subscribe(update);
        void window.capture.getState().then(update);
        void window.capture
            .speechSupport()
            .then(setSupport)
            .catch(() => setSupport({
                available: false,
                ready: false,
                message: "Could not check the local model. Restart the app to retry.",
            }));
        void refresh();
        return () => { unsubscribe(); clearTimeout(toneTimer.current); };
    }, []);
    useEffect(() => {
        if (active)
            setPickerOpen(false);
    }, [active]);
    useEffect(() => {
        content.current?.scrollTo(0, 0);
        document.getElementById(`${page}-heading`)?.focus({ preventScroll: true });
    }, [page]);
    function openPicker(event?: React.MouseEvent<HTMLButtonElement>) {
        if (active || practiceActive || voiceBusy || guidedMicBusy || guidedOwned || importPending || preparing)
            return;
        event?.currentTarget.focus({preventScroll:true});
        setPickerOpen(true);
        void refresh();
    }
    async function start() {
        if (active || practiceActive || voiceBusy || guidedMicBusy || guidedOwned || importPending || pickerOpen || preparing || busy)
            return;
        setError('');
        setStartingRequest(true);
        const request = ++startRequest.current;
        let ticket: number | undefined;
        try {
            ticket = await window.capture.beginStart();
            if (request !== startRequest.current) return;
            if (scope === 'processes') {
                const fresh = await window.capture.listSources();
                if (request !== startRequest.current)
                    return;
                setList(fresh);
                if (!selected.length || availableSelection(selected, fresh.sources).length !== selected.length) {
                    throw Error('A selected process is no longer available. Choose its replacement before starting.');
                }
            }
            followTranscript.current = true;
            if (request !== startRequest.current)
                return;
            const next = await window.capture.start({ scope, processIDs: scope === 'system' ? [] : selected.map(s => s.id), transcribe, recognitionMode, microphone: transcribe && microphone, saveHistory: transcribe && saveHistory }, ticket);
            if (request !== startRequest.current)
                return;
            setState(next);
            setPage('session');
        }
        catch (e) {
            if (request === startRequest.current)
                setError(e instanceof Error ? e.message : 'Could not start capture.');
        }
        finally {
            if (ticket !== undefined) void window.capture.cancelStart(ticket).catch(() => {});
            if (request === startRequest.current)
                setStartingRequest(false);
        }
    }
    async function stop() {
        ++startRequest.current;
        try {
            setState(await window.capture.stop());
        }
        catch {
            setError("Could not stop cleanly. Quit the application to terminate its helper.");
        }
        finally {
            setStartingRequest(false);
        }
    }
    async function stopTone() {
        setToneBusy(true);
        try {
            await window.capture.stopTestTone();
            clearTimeout(toneTimer.current);
            setTonePID(undefined);
        }
        catch {
            setError('Could not stop test playback. Quit the app to terminate its tone helper.');
        }
        finally {
            setToneBusy(false);
        }
    }
    async function testTone() {
        if (active || practiceActive || voiceBusy || guidedMicBusy || guidedOwned || importPending || tonePID || toneBusy)
            return;
        setToneBusy(true);
        try {
            const { pid } = await window.capture.playTestTone();
            setTonePID(pid);
            clearTimeout(toneTimer.current);
            toneTimer.current = setTimeout(() => { void stopTone().finally(() => void refresh()); }, 30000);
            void refresh();
        }
        catch {
            setError('Could not start test playback. Check the selected macOS output.');
        }
        finally {
            setToneBusy(false);
        }
    }
    async function prepareSpeech() {
        setPreparing(true);
        setError("");
        try {
            setSupport(await window.capture.prepareSpeech());
        }
        catch (e) {
            setError(e instanceof Error
                ? e.message
                : "Could not prepare the English model.");
        }
        finally {
            setPreparing(false);
        }
    }
    async function captureQuestion() {
        try {
            setState(await window.capture.captureQuestion());
        }
        catch (e) {
            setError(e instanceof Error
                ? e.message
                : "Could not capture the question.");
        }
    }
    async function captureFollowUp(id: string) {
        try { setState(await window.capture.captureFollowUpReview(id)); }
        catch (e) { setError(e instanceof Error ? e.message : "Could not capture this wording."); }
    }
    async function dismissFollowUp(id: string) {
        try { setState(await window.capture.dismissFollowUpReview(id)); }
        catch (e) { setError(e instanceof Error ? e.message : "Could not dismiss this wording."); }
    }
    const questions = state.questions;
    const latest = questions?.cards.at(-1)??state.retainedQuestion;
    const retained=!!state.retainedQuestion&&!questions?.cards.length;
    useEffect(() => {
        const key = (event: KeyboardEvent) => {
            if (view.mode === "compact") return;
            if ((event.metaKey || event.ctrlKey) && event.altKey && event.key === "Enter" && !event.repeat &&
                questions?.canCaptureFollowUp && questions.followUpReview && page === "session" && !pickerOpen && state.phase !== "stopping") {
                event.preventDefault(); void captureFollowUp(questions.followUpReview.id); return;
            }
            if ((event.metaKey || event.ctrlKey) &&
                event.key === "Enter" &&
                !event.altKey && !event.repeat &&
                questions?.canCapture && page === "session" && !pickerOpen) {
                event.preventDefault();
                void captureQuestion();
            }
        };
        window.addEventListener("keydown", key);
        return () => window.removeEventListener("keydown", key);
    }, [questions?.canCapture, questions?.canCaptureFollowUp, questions?.followUpReview?.id, page, pickerOpen, state.phase, view.mode]);
    const segments = state.transcript?.segments ?? [];
    const finalized = segments.filter((segment) => segment.final);
    const interim = segments
        .filter((segment) => !segment.final)
        .map((segment) => segment.text)
        .join(" ");
    useEffect(() => {
        if (transcriptPane.current && followTranscript.current)
            transcriptPane.current.scrollTop =
                transcriptPane.current.scrollHeight;
    }, [state.transcript, page]);
    const db = state.rms > 0 ? Math.max(-60, 20 * Math.log10(state.rms)) : -60;
    const status = state.phase === "listening"
        ? "Listening"
        : state.phase === "waiting-audio"
            ? "Waiting for audio"
            : state.phase === "starting"
                ? "Starting"
                : state.phase === "stopping"
                    ? "Stopping"
                    : state.phase === "error"
                        ? "Needs attention"
                        : "Listening off";
    const validSelected = availableSelection(selected, list?.sources ?? []);
    const missingCount = scope === 'processes' ? selected.length - validSelected.length : 0;
    const sourceSummary = scope === 'system' ? 'All system audio' : selected.length ? selected.map(s => s.name).join(', ') : 'No audio source selected';
    const guidedSetupOnly=page==="guided"&&!active&&!practiceActive&&!importPending&&!guidedOwned&&!voiceBusy&&!guidedMicBusy;
    const pageCopy = {
        session: ['Live session', 'A clear view of what they asked.'],
        audio: ['Audio setup', 'Choose your meeting audio and transcription preferences.'],
        guided: ['Mock interview', 'Upload a resume and practice questions based on your experience.'],
        practice: ['Question practice', 'Prepare in your own words, with review under your control.'],
        history: ['History', 'Review saved meetings, Guided interviews and Practice sessions on this Mac.'],
        diagnostics: ['Diagnostics', 'Check your signal before a meeting.'],
    };
    if (view.mode === "compact") return <CompactQuestion state={state} view={view} starting={startingRequest} changing={viewBusy}
        source={sourceSummary} error={error} historyError={historyStatus?.error} saving={!!historyStatus?.activeID} onStop={() => void stop()} onPin={() => void togglePin()} onFull={() => void changeView("full")}>
        {retained&&<p className="hint" data-testid="retained-question">Previous capture · retained while waiting for a new question. Its wording and source belong to the earlier capture.</p>}
        {latest ? <Question card={latest} /> : <div className="compact-empty" data-testid="compact-empty">
            <strong>Your next question will appear here.</strong>
            <p>{active ? "Keep listening. Completed question wording will stay visible while new speech arrives." : "Return to the full app to choose audio and start listening."}</p>
        </div>}
    </CompactQuestion>;
    return <div className={`app-shell ${page === "guided" ? "mock-page" : ""} ${page === "history" && !active && !practiceActive && !voiceBusy && !guidedMicBusy && !guidedOwned && !importPending ? "history-reading" : ""}`}>
        <aside className="sidebar">
            <div className="brand-mark" aria-hidden="true"><img src={appLogo} alt="" width="44" height="44" /></div>
            <div className="brand-name">Interview Question<br />Assistant</div>
            <nav aria-label="Main navigation">
                {(['session', 'guided', 'practice', 'audio', 'history', 'diagnostics'] as const).map(item => <button type="button" key={item} data-testid={`nav-${item}`} aria-current={page === item ? 'page' : undefined} onClick={() => setPage(item)}>{pageCopy[item][0]}</button>)}
            </nav>
            <div className="sidebar-note">
                <span className="local-dot" /> On this Mac<span>Development prototype</span>
            </div>
        </aside>
        <div className="workspace">
            <div className="session-bar" aria-label="Listening controls" data-testid="session-bar">
                {guidedOwned&&guided.state&&<div className="guided-bar" data-testid="guided-session-bar"><div><span className="eyebrow">MOCK INTERVIEW</span><strong>{guided.state.session?.phase==="paused"?"Paused · draft retained":guidedMicBusy?"Microphone · "+guidedMicrophone?.phase:voiceBusy?"Question voice · "+voice.state?.phase:"Answer in your own words"}</strong></div><GuidedTimer state={guided.state}/><div className="controls">{guided.state.session?.phase==="active"&&guidedMicrophone?.phase==="recording"&&<button type="button" data-testid="guided-toolbar-finish" onClick={()=>void window.guidedSpeech.finish(guidedAnswerBinding(guided.state!)).catch(e=>guided.setError(e.message))}>Finish</button>}<button type="button" data-testid="guided-toolbar-pause-resume" onClick={()=>void guided.act({type:guided.state!.session!.phase==="paused"?"resume":"pause"})}>{guided.state.session?.phase==="paused"?"Resume":"Pause"}</button><button type="button" className="stop" title="End this interview and review your answers" data-testid="guided-toolbar-end" onClick={()=>void guided.act({type:"end"})}>End</button><button type="button" className="stop" title="Stop all interview media and freeze the current draft" data-testid="guided-global-stop" onClick={()=>void stop()}>Stop</button>{page!=="guided"&&<button type="button" onClick={()=>setPage("guided")}>Return to interview</button>}</div></div>}
                {!guidedOwned&&voiceBusy&&voice.state&&<div className="guided-bar" data-testid="guided-preview-bar"><strong>Local voice {voice.state.purpose==="preview"?"preview":"playback"} · {voice.state.phase}</strong><button type="button" className="stop" data-testid="guided-preview-stop" onClick={()=>void voice.run(()=>window.guidedVoice.stop(voice.state!.generation))}>Stop playback</button></div>}
                {!guidedOwned&&guidedMicBusy&&<div className="guided-bar" data-testid="guided-input-releasing"><strong>Releasing guided microphone…</strong><button type="button" className="stop" data-testid="guided-release-stop" onClick={()=>void stop()}>Stop</button></div>}
                {guidedSetupOnly&&<div className="guided-bar" data-testid="guided-setup-bar"><strong>{guided.state?.session?"Post-session review":"Mock interview"}</strong><span className="hint">{guided.state?.session?"Your interview is complete.":"Upload resume → Review details → Start interview"}</span></div>}
                <div className="bar-main" hidden={guidedOwned||guidedSetupOnly||voiceBusy||guidedMicBusy}>
                    <div className="source-summary">
                        <span className="eyebrow">{importPending ? "RESUME IMPORT" : practiceActive ? 'PRACTICE' : 'LISTENING SOURCE'}</span>
                        <strong data-testid="selected-source" title={practiceMicrophone?.busy ? "Practice default microphone" : importPending || practiceActive ? "No media opened" : sourceSummary}>{importPending ? "Resume import · no recording" : practiceActive ? practiceMicrophone?.busy ? "Practice microphone · " + practiceMicrophone.phase : "Practice in progress · microphone off" : sourceSummary}</strong>
                        <button type="button" className="link" data-testid="change-source" hidden={practiceActive || guidedOwned || guidedMicBusy || voiceBusy || importPending} disabled={active || practiceActive || voiceBusy || guidedMicBusy || guidedOwned || importPending || preparing} aria-haspopup="dialog" onClick={openPicker}>{selected.length || scope === 'system' ? 'Change source' : 'Choose processes…'}</button>
                    </div>
                    <div className="bar-actions">
                        <button type="button" className="secondary" data-testid="open-compact" hidden={practiceActive || guidedOwned || guidedMicBusy || voiceBusy || importPending} disabled={importPending || practiceActive || pickerOpen || viewBusy} onClick={() => void changeView("compact")}>Compact view</button>
                        <span className={`badge ${state.phase}`} data-testid="status" role="status">{importPending ? "Resume import" : practiceActive ? practiceMicrophone?.busy ? "Microphone " + practiceMicrophone.phase : "Practice active" : status}</span>
                        <button type="button" className="primary" data-testid="start" hidden={practiceActive || guidedOwned || guidedMicBusy || voiceBusy || importPending} onClick={() => void start()} disabled={active || practiceActive || voiceBusy || guidedMicBusy || guidedOwned || importPending || pickerOpen || busy || preparing || (transcribe && !support?.ready) || (scope === 'processes' && (!selected.length || missingCount > 0))}>Start listening</button>
                        <button type="button" className="stop" data-testid="stop" onClick={() => void stop()} disabled={(!active && !practiceActive && !voiceBusy && !guidedMicBusy && !guidedOwned && !importPending) || state.phase === 'stopping'}>{importPending ? 'Cancel import' : practiceActive ? 'Stop Practice' : 'Stop listening'}</button>
                        {practiceActive && practiceMicrophone?.phase === "recording" && practice.state && <button type="button" data-testid="practice-toolbar-finish" onClick={()=>void window.practiceSpeech.finish(speechBinding(practice.state!)).catch(e=>setError(e.message))}>Finish answer</button>}
                        {practiceActive && page !== 'practice' && <button type="button" onClick={()=>setPage('practice')}>Return to Practice</button>}
                    </div>
                </div>
                <div className="signal-line" hidden={practiceActive || guidedOwned || guidedMicBusy || voiceBusy || guidedSetupOnly || importPending}>
                    <div className="meter" role="meter" aria-label="Incoming audio level" aria-valuemin={-60} aria-valuemax={0} aria-valuenow={Math.round(db)}>
                        <div className="meter-fill" style={{ transform: `scaleX(${active ? (db + 60) / 60 : 0})` }} />
                    </div>
                    <span>{active && state.rms > 0 ? `${db.toFixed(0)} dBFS` : 'No signal'}</span>
                    <span className="bar-message" role="status">{state.message}</span>
                </div>
                {!practiceActive&&!guidedOwned&&!voiceBusy&&!guidedMicBusy&&!guidedSetupOnly&&!importPending&&<MeetingHealthNotice state={state} active={active} disabled={busy||preparing||pickerOpen} restartDisabled={(transcribe&&!support?.ready)||(scope==='processes'&&(!selected.length||missingCount>0))} reviewLabel={scope==="system"?"Review audio setup…":undefined} onRestart={()=>void start()} onReview={()=>{setPage("audio");if(scope==="processes")openPicker();else void refresh();}}/>}
                {!active && !practiceActive && !voiceBusy && !guidedMicBusy && !guidedOwned && !guidedSetupOnly && !importPending && transcribe && !support?.ready && <p className="bar-hint">{preparing ? 'Preparing the English model…' : support ? 'Transcription needs setup.' : 'Checking the English model…'} <button type="button" className="link" onClick={() => setPage('audio')}>Audio setup</button></p>}
                {!guidedOwned && !guidedMicBusy && !voiceBusy && !guidedSetupOnly && missingCount > 0 && <p className="error" role="status">{missingCount} selected process{missingCount === 1 ? ' is' : 'es are'} unavailable. Choose a replacement before Start.</p>}
                {practiceActive && practiceMicrophone?.busy && <p className="bar-hint" role="status" data-testid="practice-recording-notice">{practiceMicrophone.message} Finish closes input for review. Stop pauses Practice and rejects late speech.</p>}
                {practiceStorage?.error && <p role="alert" className="error" data-testid="practice-storage-error">{practiceStorage.error}</p>}
                {historyStatus?.error && <p className="error" role="alert" data-testid="history-save-error">{historyStatus.error}</p>}
                {historyStatus?.activeID && <p className="bar-hint" data-testid="history-saving">Saving transcript locally · {state.microphone ? 'Meeting audio + your microphone' : 'Meeting audio only'}</p>}
                {state.microphone && <p className="bar-hint" data-testid="microphone-status">You · microphone: {state.microphone.message} {state.microphone.status === 'listening' && `Level ${state.microphone.rms > 0 ? Math.round(20 * Math.log10(state.microphone.rms)) : '−∞'} dBFS`}</p>}
                {active && <p className="bar-hint">Stop listening to change audio sources or recognition settings.</p>}
                {tonePID && <div className="tone-notice" role="status">Test tone is playing (up to 30 seconds). <button type="button" className="link" data-testid="stop-test-tone" disabled={toneBusy} onClick={() => void stopTone()}>Stop test tone</button>
                </div>}
                {importPending && !(page === "guided" && guidedImport?.phase === "ready") && <div className="tone-notice" role="status" data-testid="import-notice">{guidedPending?"Guided CV preview":"Resume import"} · {guidedPending?guidedImport?.phase:resumeImport.state?.phase}. Confirm or discard the preview. <button type="button" className="link" onClick={()=>setPage(guidedPending?"guided":"practice")}>Review import</button></div>}
                {error && !pickerOpen && <p className="error" role="alert">{error}</p>}
            </div>
            <main ref={content} id="main-content">
                <header className="page-heading" hidden={page === "guided"}>
                    <div className="eyebrow">{page === 'session' ? 'MEETING COMPANION' : 'PREFERENCES & TOOLS'}</div>
                    <h1 id={`${page}-heading`} tabIndex={-1}>{pageCopy[page][0]}</h1>
                    <p className="subtitle">{pageCopy[page][1]}</p>
                </header>
                <div hidden={page !== 'session'} data-page="session">
                    <section className="panel questions-panel" aria-labelledby="question-heading">
                        <div className="section-heading">
                            <h2 id="question-heading">What they asked</h2>
                        </div>
                        <p className="hint" data-testid="question-status" role="status">
                            {questions?.message ??
                                "Enable live transcription, then press Start."}
                        </p>
                        {questions?.followUpReview && (<aside className="follow-up-review" data-testid="follow-up-review" aria-labelledby="follow-up-review-heading">
                            <h3 id="follow-up-review-heading">Possible follow-up · check intent</h3>
                            <p className="hint">{questions.followUpReview.reason}</p>
                            <p className="review-wording" data-testid="follow-up-review-text">{questions.followUpReview.text}</p>
                            <details><summary>Original transcript</summary>
                                {questions.followUpReview.sourceSegments.map(segment => <p key={segment.id}>{segment.text}</p>)}
                            </details>
                            <div className="controls">
                                <button className="secondary" data-testid="capture-follow-up" aria-keyshortcuts="Alt+Meta+Enter" disabled={!questions.canCaptureFollowUp || state.phase === "stopping"} onClick={() => void captureFollowUp(questions.followUpReview!.id)}>Capture this wording <span className="shortcut">⌥⌘↵</span></button>
                                <button className="link" data-testid="dismiss-follow-up" disabled={!questions.canCaptureFollowUp || state.phase === "stopping"} onClick={() => void dismissFollowUp(questions.followUpReview!.id)}>Dismiss</button>
                            </div>
                        </aside>)}
                        {retained&&<p className="hint" data-testid="retained-question">Previous capture · retained while waiting for a new question. Its wording and source belong to the earlier capture.</p>}
                        {latest ? (<Question card={latest} />) : (<div className="question-empty">
                            The next completed question will appear here. It stays
                            visible while new speech is collected.
                        </div>)}
                        {questions?.updatingCurrent && (<p className="hint">
                            A possible continuation is being collected. The card
                            stays unchanged until it settles.
                        </p>)}
                        <div className="controls question-controls">
                            <button className="primary" data-testid="capture-question" disabled={!questions?.canCapture || state.phase === "stopping"} onClick={() => void captureQuestion()}>
                                Capture now <span className="shortcut">⌘↵</span>
                            </button>
                            <label className="pause-setting">
                                Pause before capture{" "}
                                <select data-testid="question-pause" value={questions?.pauseMs ?? 1000} onChange={(event) => {
                                    void window.capture
                                        .setQuestionPause(Number(event.target.value))
                                        .then(setState)
                                        .catch((e) => setError(e.message));
                                }}>
                                    <option value={800}>0.8 seconds</option>
                                    <option value={1000}>1 second</option>
                                    <option value={1500}>1.5 seconds</option>
                                    <option value={2000}>2 seconds</option>
                                </select>
                            </label>
                        </div>
                        <p className="hint">
                            Original wording, grouped locally. Pauses and question
                            intent are estimates. Speakers are not identified; select
                            the meeting audio and check uncertain wording. Use Capture
                            now if a question is missed.
                        </p>
                        {(questions?.cards.length ?? 0) > 1 && (<details className="question-history">
                            <summary>
                                Earlier questions ({questions!.cards.length - 1}) ·
                                latest 50 retained
                            </summary>
                            {questions!.cards
                                .slice(0, -1)
                                .reverse()
                                .map((card) => (<Question key={card.id} card={card} />))}
                        </details>)}
                    </section>
                    <section className="panel" aria-labelledby="transcript-heading">
                        <div className="section-heading">
                            <h2 id="transcript-heading">Live transcript</h2>
                            <div className="transcript-actions">
                                <button className="secondary" data-testid="clear-transcript" disabled={active || practiceActive || voiceBusy || guidedMicBusy || guidedOwned || importPending || preparing || (segments.length === 0 && (state.microphoneTranscript?.segments.length ?? 0) === 0 && (questions?.cards.length ?? 0) === 0)} onClick={() => {
                                    void window.capture
                                        .clearTranscript()
                                        .then(setState)
                                        .catch(() => setError("Could not clear the session text."));
                                }}>
                                    Clear transcript and cards
                                </button>
                            </div>
                        </div>
                        <p className="hint" role="status">
                            {state.transcription?.message ??
                                "Enable live transcription, then press Start."}
                        </p>
                        {state.transcript?.truncated && (<p className="hint">
                            Earlier text was removed from this bounded session view.
                        </p>)}
                        <div className="transcript-pane" ref={transcriptPane} onScroll={(event) => {
                            const pane = event.currentTarget;
                            followTranscript.current =
                                pane.scrollHeight -
                                pane.scrollTop -
                                pane.clientHeight <
                                45;
                        }}>
                            <p className="final-text" data-testid="transcript-final" role="log" aria-live="polite">
                                {finalized.map((segment) => (<span key={segment.id}>{segment.text} </span>))}
                            </p>
                            {interim && (<div className="interim-text" aria-live="off">
                                <span className="draft-label">
                                    {active ? "Tentative" : "Unfinished phrase"}
                                </span>
                                <p data-testid="transcript-interim">{interim}</p>
                            </div>)}
                            {segments.length === 0 && (<p className="empty">
                                Spoken words will appear here while listening.
                                Tentative wording updates until it is finalized.
                            </p>)}
                        </div>
                        <p className="hint">
                            The live view stays in memory. Enabled local history is saved separately; clearing this view does not delete saved meetings. Stop listening before clearing.
                        </p>
                    </section>
                    {state.microphone && <section className="panel" aria-labelledby="microphone-transcript-heading">
                        <h2 id="microphone-transcript-heading">Your answers · microphone</h2>
                        <p className="hint">{state.microphone.message}</p>
                        <div className="transcript-pane" data-testid="microphone-transcript">
                            {state.microphoneTranscript?.segments.map(segment => <p key={segment.id} className={segment.final ? 'final-text' : 'interim-text'}><small>{time(segment.startMs)} · {segment.final ? 'Final' : active ? 'Tentative' : 'Unfinished'}</small><br />{segment.text}</p>)}
                            {!state.microphoneTranscript?.segments.length && <p className="empty">Your microphone speech will appear here.</p>}
                        </div>
                    </section>}
                </div>
                <div hidden={page !== 'guided'} data-page="guided"><GuidedInterviewView microphone={guidedMicrophone} speechReady={!!support?.ready} permission={microphonePermission} voice={voice} guided={guided} importState={guidedImport} blocked={guidedMicBusy||voiceBusy||active||practiceActive||!!practiceMicrophone?.busy||resumeImportPending(resumeImport.state)||!!practiceStorage?.busy||!!tonePID||toneBusy||preparing||pickerOpen||busy}/></div>
                <div hidden={page !== 'practice'} data-page="practice"><PracticeView state={practice.state} update={practice.update} error={practice.error} setError={practice.setError} meetingActive={active} blocked={guidedOwned || guidedMicBusy || voiceBusy || !!practiceStorage?.busy || importPending || !!tonePID || toneBusy || preparing || pickerOpen || busy} visible={page === 'practice'} speechReady={!!support?.ready} microphonePermission={microphonePermission} importState={resumeImport.state} importError={resumeImport.error} importBlocked={guidedOwned || guidedMicBusy || voiceBusy || guidedPending || !!practiceStorage?.busy || !!tonePID || toneBusy || preparing || pickerOpen || busy} /></div>
                {page === "history" && <><div className="controls history-tabs" role="group" aria-label="History type"><button type="button" aria-pressed={historyTab==="meetings"} data-testid="history-meetings" onClick={()=>setHistoryTab("meetings")}>Meetings</button><button type="button" aria-pressed={historyTab==="practice"} data-testid="history-practice" onClick={()=>setHistoryTab("practice")}>Practice</button><button type="button" aria-pressed={historyTab==="guided"} data-testid="history-guided" onClick={()=>setHistoryTab("guided")}>Mock interviews</button></div>{historyTab==="meetings"?<MeetingHistoryView activeID={historyStatus?.activeID}/>:historyTab==="guided"?<GuidedLibraryView/>:<PracticeLibraryView state={practice.state} onProfileLoaded={()=>setPage("practice")}/>}</>}
                <div hidden={page !== 'audio'} data-page="audio">
                    <section className="panel" aria-labelledby="source-heading">
                        <div className="section-heading">
                            <h2 id="source-heading">Meeting audio</h2>
                        </div>
                        <div className="scope-options" role="group" aria-label="Capture scope">
                            <button type="button" className={`scope-option ${scope === 'processes' ? 'chosen' : ''}`} data-testid="choose-processes" aria-pressed={scope === 'processes'} aria-haspopup="dialog" disabled={active || practiceActive || voiceBusy || guidedMicBusy || guidedOwned || importPending || preparing} onClick={openPicker}>
                                <strong>Selected audio processes <span aria-hidden="true">›</span>
                                </strong>
                                <span>Choose the apps playing your meeting. Browser helpers may include other tabs.</span>
                                <small>{selected.length} applied · choose processes…</small>
                            </button>
                            <button type="button" className={`scope-option ${scope === 'system' ? 'chosen' : ''}`} data-testid="scope-system" aria-pressed={scope === 'system'} disabled={active || practiceActive || voiceBusy || guidedMicBusy || guidedOwned || importPending || preparing} onClick={() => {
                                if (!active)
                                    setScope('system');
                            }}>
                                <strong>All system audio</strong>
                                <span>Includes other applications and notification sounds. Select this broader scope explicitly.</span>
                            </button>
                        </div>
                        <div className="route">macOS default output: <strong>{list?.output.name ?? 'Checking…'}</strong>
                            <span>Meeting apps may use a different output. Refresh and reselect processes after a meeting restarts.</span>
                        </div>
                    </section>
                    <section className="panel" aria-labelledby="recognition-heading">
                        <div className="section-heading">
                            <h2 id="recognition-heading">Transcription</h2>
                        </div>
                        <div className="speech-setup">
                            <label className="scope">
                                <input data-testid="enable-transcription" type="checkbox" checked={transcribe} disabled={active || practiceActive || voiceBusy || guidedMicBusy || guidedOwned || importPending || preparing} onChange={(event) => setTranscribe(event.target.checked)} />{" "}
                                Live English transcript on this Mac
                            </label>
                            <label className="pause-setting recognition-mode">
                                Recognition priority{" "}
                                <select data-testid="recognition-mode" value={recognitionMode} disabled={active || practiceActive || voiceBusy || guidedMicBusy || guidedOwned || importPending || preparing} onChange={(event) => setRecognitionMode(event.target.value as "accurate" | "fast")}>
                                    <option value="accurate">Accuracy first</option>
                                    <option value="fast">Faster captions</option>
                                </select>
                            </label>
                            <p className="hint">
                                Accuracy first uses more speech context and can take
                                longer. Neither mode verifies numbers, negation, or
                                names.
                            </p>
                            <p className="hint" data-testid="speech-support">
                                {preparing
                                    ? "Preparing the English model. This may download model assets from Apple…"
                                    : (support?.message ??
                                        "Checking the on-device speech model…")}
                            </p>
                            {support?.available && !support.ready && (<button className="secondary" data-testid="prepare-speech" disabled={active || practiceActive || voiceBusy || guidedMicBusy || guidedOwned || importPending || preparing} onClick={() => void prepareSpeech()}>
                                {preparing
                                    ? "Preparing model…"
                                    : "Prepare free English model"}
                            </button>)}
                            <p className="hint">
                                No API key or subscription. Model setup may need a
                                one-time download; transcription runs locally. New
                                sessions replace the current transcript and question
                                cards.
                            </p>
                        </div>
                    </section>
                    <section className="panel" aria-labelledby="meeting-history-heading">
                        <h2 id="meeting-history-heading">Your answers and local history</h2>
                        <label className="scope"><input type="checkbox" data-testid="include-microphone" checked={microphone} disabled={active || practiceActive || voiceBusy || guidedMicBusy || guidedOwned || importPending || preparing || !transcribe} onChange={e => setMicrophone(e.target.checked)} /> Include my microphone</label>
                        <p className="hint" data-testid="microphone-permission">Microphone permission: {microphonePermission === 3 ? 'Allowed' : microphonePermission === 2 ? 'Denied — enable it in macOS Privacy & Security before using this option' : microphonePermission === 1 ? 'Restricted by macOS' : microphonePermission === 0 ? 'Not requested — macOS will ask after Start' : 'Not checked'}. <button type="button" className="link" onClick={() => void window.capture.microphoneSupport().then(s => setMicrophonePermission(s.authorization))}>Check again</button></p>
                        <p className="hint">Transcribes your answers as a separate track using the macOS default input. Microphone permission is requested after Start. Stop before changing the input device. Use headphones to reduce meeting audio leaking into this track. This app does not control your meeting app’s mute button.</p>
                        <label className="scope"><input type="checkbox" data-testid="save-history" checked={saveHistory} disabled={active || practiceActive || voiceBusy || guidedMicBusy || guidedOwned || importPending || preparing || !transcribe} onChange={e => setSaveHistory(e.target.checked)} /> Save full transcript to local history</label>
                        <p className="hint">After Start, recognized text is saved on this Mac until you delete it. Both options start off. No audio file is recorded. History labels audio sources, not individual remote speakers. Use this with participants’ permission.</p>
                        {historyStatus && <p className="history-path">Local folder: {historyStatus.directory}</p>}
                        <button className="secondary" onClick={() => void window.meetings.openFolder().catch(() => setError("Could not open the meeting folder."))}>Open local folder</button>
                    </section>
                    <section className="panel" aria-labelledby="permission-heading">
                        <h2 id="permission-heading">System-audio permission</h2>
                        <p className="hint">Allow system-audio recording if macOS asks. After changing permission, restart the app if requested, then press Start. Silence can also mean the wrong source or output route.</p>
                        <button type="button" className="secondary" onClick={() => void window.capture.openPrivacySettings()}>Open privacy settings</button>
                    </section>
                </div>
                <div hidden={page !== 'diagnostics'} data-page="diagnostics">
                    <section className="panel" aria-labelledby="test-tone-heading">
                        <div className="section-heading">
                            <h2 id="test-tone-heading">Generated test tone</h2>
                            <span className="badge">Optional</span>
                        </div>
                        <p className="hint">Plays a quiet 440 Hz tone for up to 30 seconds. Adjust your output volume first. This test is separate from meeting audio. For a signal-only check, turn off live transcription in Audio setup.</p>
                        <ol className="diagnostic-steps">
                            <li>Play the tone below.</li>
                            <li>Choose its process (PID {tonePID ?? 'shown after playback starts'}) in the process picker.</li>
                            <li>Press Start and check the signal meter. Stop listening when finished.</li>
                        </ol>
                        <div className="controls">
                            <button type="button" className="secondary" data-testid="play-test-tone" disabled={active || practiceActive || voiceBusy || guidedMicBusy || guidedOwned || importPending || toneBusy || !!tonePID} onClick={() => void testTone()}>{toneBusy ? 'Starting…' : tonePID ? 'Test tone playing' : 'Play test tone'}</button>
                            <button type="button" className="secondary" disabled={active || practiceActive || voiceBusy || guidedMicBusy || guidedOwned || importPending || preparing} aria-haspopup="dialog" onClick={openPicker}>Choose processes…</button>
                        </div>
                        <p className="hint">Playback remains visible in the control bar when you navigate. Use Stop test tone there at any time.</p>
                    </section>
                    <section className="panel" aria-labelledby="signal-heading">
                        <h2 id="signal-heading">Signal and capture status</h2>
                        <p className="state-message">{state.message}</p>
                        <div className="route">macOS default output: <strong>{list?.output.name ?? 'Checking…'}</strong>
                            <span>A quiet meter does not identify the cause. Check playback, process selection, output route and system-audio permission.</span>
                        </div>
                        {state.stopDurationMs !== undefined && <p className="diagnostic">Last stop confirmed in {Math.round(state.stopDurationMs)} ms{state.forcedStop ? ' · forced termination' : ' · helper exited'}.</p>}
                        {state.nativeStage && <p className="diagnostic">Capture stage: {state.nativeStage}{state.nativeCode !== undefined ? ` · macOS status ${state.nativeCode}` : ''}</p>}
                    </section>
                </div>
                <footer>
                    <strong>Audio and text stay on this Mac.</strong>
                    <span>No saved meeting recording or paid transcription service.</span>
                </footer>
            </main>
        </div>
        {pickerOpen && !active && <ProcessPicker list={list} selected={selected} busy={busy} error={error} tonePID={tonePID} onRefresh={() => void refresh()} onCancel={() => setPickerOpen(false)} onApply={sources => {
            if (active || practiceActive || voiceBusy || guidedMicBusy || guidedOwned || importPending || preparing)
                return; setSelected(sources); setScope('processes'); setPickerOpen(false);
        }} />}
    </div>;
}
createRoot(document.getElementById("root")!).render(<App />);
