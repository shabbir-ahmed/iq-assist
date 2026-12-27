import {GuidedMicrophone} from './GuidedMicrophone';
import {practiceTakeBusy, type PracticeSpeechStatus} from '../practice-speech-types';
import {GuidedSummary} from './GuidedSummary';
import {GuidedSavingControls} from './GuidedLibrary';
import {GuidedVoiceControls, type GuidedVoiceHook} from './GuidedVoice';
import React, {useEffect, useRef, useState} from 'react';
import type {GuidedState, GuidedCommand, GuidedProfileReview, GuidedSuggestion} from '../guided-interview';
import {proposeGuidedFacts} from '../guided-profile';
import {resumeImportPending, type ResumeImportState} from '../resume-import-types';
import {ResumeOriginLabel} from './ResumeImport';
import {guidedAction, guidedAnswerError, guidedErrorMessage, startReviewedInterview} from './guided-presentation';
export function useGuidedInterview() {
    const [state, setState] = useState<GuidedState>(), [error, setError] = useState(''), [busy, setBusy] = useState(false);
    const update = (s: GuidedState) => setState(old => !old || s.version >= old.version ? s : old);
    useEffect(() => {const off = window.guided.subscribe(update); void window.guided.getState().then(update).catch(() => setError('Interview controls could not load. Reopen this screen.')); return off;}, []);
    const invoke = async (work: () => Promise<GuidedState>) => {
        setBusy(true); setError('');
        try {update(await work()); return true;} catch (e) {setError(guidedErrorMessage(e)); return false;} finally {setBusy(false);}
    };
    const act = (action: GuidedCommand['action']) => state ? invoke(() => window.guided.act(guidedAction(state, action))) : Promise.resolve(false);
    return {state, error, busy, act, invoke, update, setError};
}
export function useGuidedImport() {
    const [state, setState] = useState<ResumeImportState>();
    useEffect(() => {const update = (s: ResumeImportState) => setState(old => !old || s.version >= old.version ? s : old); const off = window.guidedImport.subscribe(update); void window.guidedImport.getState().then(update).catch(() => {}); return off;}, []);
    return state;
}
export function guidedClock(ms: number) {const seconds = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;}
export function GuidedTimer({state}: {state: GuidedState}) {
    const s = state.session;
    return <span className={`guided-timer ${s && s.remainingMs <= 30000 ? 'warning' : ''}`} role="timer" aria-label="Interview time remaining" data-testid="guided-timer">{guidedClock(s?.remainingMs ?? 900000)}<small>{s?.phase === 'paused' ? 'Paused' : 'remaining'}</small></span>;
}
type Hook = ReturnType<typeof useGuidedInterview>;
export function GuidedInterviewView({guided, importState, blocked, voice, microphone, speechReady, permission}: {guided: Hook; importState?: ResumeImportState; blocked: boolean; voice: GuidedVoiceHook; microphone?: PracticeSpeechStatus; speechReady: boolean; permission?: number}) {
    const {state, error, busy, act, invoke, setError} = guided;
    const [pasted, setPasted] = useState(''), [pastePreview, setPastePreview] = useState<string>();
    const [rows, setRows] = useState<(GuidedSuggestion & {included: boolean})[]>([]), [manual, setManual] = useState<GuidedProfileReview['manual']>([]);
    const [level, setLevel] = useState<GuidedProfileReview['level']>('unspecified'), [saveChoice, setSaveChoice] = useState(false);
    const [answerError, setAnswerError] = useState(''), [draftCount, setDraftCount] = useState(0);
    const sequence = useRef(0), input = useRef<HTMLTextAreaElement>(null), view = useRef<HTMLDivElement>(null), launching = useRef(false);
    const source = importState?.phase === 'ready' ? importState.result?.text : pastePreview;
    const sourceKey = importState?.phase === 'ready' ? `import-${importState.requestID}` : pastePreview;
    const session = state?.session, turn = session?.turns.at(-1);
    useEffect(() => {setRows(source === undefined ? [] : proposeGuidedFacts(source).map(s => ({...s, included: true}))); setManual([]);}, [sourceKey, source]);
    useEffect(() => {if (state && !state.setup.confirmed) {setLevel('unspecified'); setPastePreview(undefined); setPasted(''); setSaveChoice(false);}}, [state?.setup.revision]);
    useEffect(() => {sequence.current = turn?.draftSequence ?? 0; setDraftCount(turn?.workingText.length ?? 0); setAnswerError('');}, [turn?.id, state?.epoch, turn?.answerRevision, turn?.stage]);
    useEffect(() => {
        if (!turn || !view.current?.getClientRects().length) return;
        const heading = document.getElementById('guided-question-heading');
        heading?.focus({preventScroll: true}); heading?.closest('[data-testid=guided-session]')?.scrollIntoView({block: 'start'});
    }, [turn?.id]);
    useEffect(() => {
        if (session?.phase !== 'active' || turn?.stage !== 'review' || !view.current?.getClientRects().length) return;
        const field = input.current;
        field?.focus({preventScroll: true});
        field?.scrollIntoView({block: 'center'});
        const recovery = document.getElementById('guided-capture-recovery'), main = field?.closest('main');
        if (recovery && main) {
            const question = view.current.querySelector('.mock-question-block');
            const visibleTop = Math.max(main.getBoundingClientRect().top, question?.getBoundingClientRect().bottom ?? 0) + 8;
            const top = recovery.getBoundingClientRect().top;
            if (top < visibleTop) main.scrollBy({top: top - visibleTop});
        }
    }, [turn?.id, turn?.answerRevision, turn?.stage, session?.phase]);
    useEffect(() => {
        if (!session || ['active', 'paused'].includes(session.phase) || !view.current?.getClientRects().length) return;
        const heading = document.getElementById('guided-heading');
        heading?.focus({preventScroll: true}); heading?.closest('.mock-finished')?.scrollIntoView({block: 'start'});
    }, [session?.phase]);
    if (!state) return <p role="status">Loading your interview…</p>;
    const binding = {epoch: state.epoch, profileRevision: state.setup.revision};
    const importPending = resumeImportPending(importState), active = session?.phase === 'active', paused = session?.phase === 'paused';
    const selected = rows.filter(r => r.included).length + manual.length;
    const call = async (work: () => Promise<unknown>) => {setError(''); try {await work();} catch (e) {setError(guidedErrorMessage(e));}};
    const begin = async (e?: React.FormEvent) => {
        e?.preventDefault();
        if (launching.current || busy || blocked || (!state.setup.confirmed && (!selected || source === undefined))) return;
        launching.current = true;
        const review: GuidedProfileReview = {role: 'software-engineer', level, entries: rows.map(({id, included, kind, text}) => ({id, included, kind, text})), manual};
        try {
            await invoke(() => startReviewedInterview(
                () => state.setup.confirmed ? Promise.resolve(state) : importState?.phase === 'ready' ? window.guidedImport.confirm(importState.requestID, review) : window.guided.confirmPasted(binding, source!, review),
                command => window.guided.act(command), state.setup.confirmed ? state.saveSession : saveChoice));
        } finally {launching.current = false;}
    };
    const draft = (text: string) => {
        setDraftCount(text.length); if (answerError) setAnswerError('');
        if (!session || !turn) return;
        void window.guided.act({...guidedAction(state, {type: 'draft', text, sequence: ++sequence.current})}).then(guided.update).catch(e => setError(guidedErrorMessage(e)));
    };
    const submit = (e: React.FormEvent) => {
        e.preventDefault(); const text = input.current?.value ?? '', invalid = guidedAnswerError(text);
        setAnswerError(invalid); setError('');
        if (invalid) {input.current?.focus(); return;}
        void act({type: 'submit', text});
    };
    const clear = async () => {if (await act({type: 'clear'})) {setPastePreview(undefined); setPasted('');}};
    const step = session ? 3 : state.setup.confirmed || source !== undefined ? 2 : 1;
    return <div className="guided practice mock-interview" data-testid="guided-view" ref={view}>
        {!session && <>
            <header className="mock-intro">
                <span className="eyebrow">MOCK INTERVIEW</span>
                <h1 id="guided-heading" tabIndex={-1}>Your resume. Your interview.</h1>
                <p>Upload your resume, check the details, then start a 15-minute interview based on your experience.</p>
                <p className="hint">For software engineering · on this Mac · type or explicitly record answers.</p>
            </header>
            <ol className="mock-steps" aria-label="Interview setup progress">
                {['Upload resume', 'Review details', 'Interview'].map((label, i) => <li key={label} aria-current={step === i + 1 ? 'step' : undefined}><span>{i + 1}</span>{label}</li>)}
            </ol>
        </>}
        {blocked && !session && <p role="status" className="mock-notice">Finish or stop the other activity before starting your interview.</p>}
        {!session && error && <p role="alert" className="error" data-testid="guided-error">{error}</p>}
        {!session && !state.setup.confirmed && source === undefined && <section className="panel mock-upload" data-testid="guided-setup">
            <div className="mock-upload-icon" aria-hidden="true">↑</div>
            <h2>Start with your resume</h2><p>We’ll suggest the experience and skills to discuss. You choose what to include.</p>
            <button type="button" className="primary mock-primary" data-testid="guided-choose-resume" disabled={busy || blocked || !importState || importPending} onClick={() => void call(() => window.guidedImport.choose(binding))}>{importState?.phase === 'reading' ? 'Reading your resume…' : importState?.phase === 'choosing' ? 'Choose your file…' : 'Upload resume'}</button>
            <p className="hint">PDF or TXT · up to 10 MiB and 20 pages · your original file stays unchanged.</p>
            {importState && importPending && <><p role="status" data-testid="guided-import-status">{importState.message}{importState.cleanupPending && ' Waiting for cleanup before another file can open.'}</p><button type="button" className="link" data-testid="guided-cancel-import" onClick={() => void call(() => window.guidedImport.cancel())}>Cancel import</button></>}
            {importState?.phase === 'error' && <p className="error" role="alert" data-testid="guided-import-status">{importState.message} You can paste the text instead.</p>}
            {!importPending && <details className="mock-paste"><summary>Or paste resume text</summary><label>Resume text<textarea data-testid="guided-paste" rows={5} value={pasted} maxLength={30000} onChange={e => setPasted(e.currentTarget.value)}/></label><button type="button" disabled={busy || blocked} data-testid="guided-review-paste" onClick={() => {setPastePreview(pasted); setError('');}}>Review resume</button></details>}
        </section>}
        {!session && (source !== undefined || state.setup.confirmed) && <form onSubmit={e => void begin(e)} className="panel mock-review" data-testid="guided-profile-confirmation">
            <div className="section-heading"><div><span className="eyebrow">READY TO PRACTICE</span><h2>Choose what to discuss</h2></div>{!state.setup.confirmed && <button type="button" className="link" data-testid="guided-cancel-import" disabled={busy} onClick={() => {if (importState?.phase === 'ready') void call(() => window.guidedImport.cancel()); else setPastePreview(undefined);}}>Change resume</button>}</div>
            <p>Check the details below. <strong>Start interview</strong> confirms your selection and begins the timer.</p>
            {importState?.result?.origin && <p className="hint"><ResumeOriginLabel origin={importState.result.origin}/></p>}
            {state.setup.confirmed ? <ul className="mock-confirmed-facts">{state.setup.facts.map(f => <li key={f.id}>{f.text}</li>)}</ul> : <>
                <div className="mock-facts">{rows.map((row, index) => <article className="guided-fact mock-fact" key={row.id} data-source-id={row.id}>
                    <label className="mock-fact-choice"><input type="checkbox" checked={row.included} disabled={busy} onChange={e => setRows(old => old.map((v, i) => i === index ? {...v, included: e.target.checked} : v))}/><span>{row.text}</span><small>{row.kind}</small></label>
                    <details><summary>Edit or check original</summary><label>Detail type<select value={row.kind} disabled={busy} onChange={e => setRows(old => old.map((v, i) => i === index ? {...v, kind: e.target.value as typeof row.kind} : v))}><option value="project">Project</option><option value="role">Role</option><option value="skill">Skill</option></select></label><label>Wording you confirm<textarea rows={2} maxLength={500} value={row.text} disabled={busy} onChange={e => setRows(old => old.map((v, i) => i === index ? {...v, text: e.target.value} : v))}/></label><blockquote>{row.quote}</blockquote></details>
                </article>)}</div>
                {!rows.length && <p className="mock-notice">We couldn’t suggest a role, skill or project. Add a detail below to begin.</p>}
                {manual.map((row, index) => <fieldset key={index} disabled={busy} className="mock-manual"><legend>Your detail {index + 1}</legend><label>Type<select value={row.kind} onChange={e => setManual(old => old.map((v, i) => i === index ? {...v, kind: e.target.value as typeof row.kind} : v))}><option value="project">Project</option><option value="role">Role</option><option value="skill">Skill</option></select></label><label>Detail<textarea rows={2} value={row.text} maxLength={500} required onChange={e => setManual(old => old.map((v, i) => i === index ? {...v, text: e.target.value} : v))}/></label><button type="button" className="link" onClick={() => setManual(old => old.filter((_, i) => i !== index))}>Remove detail</button></fieldset>)}
                <button type="button" className="link" data-testid="guided-add-manual" disabled={busy || selected >= 20} onClick={() => setManual(old => [...old, {kind: 'project', text: ''}])}>+ Add a detail</button>
                <details className="mock-source"><summary>Read full resume text</summary><textarea data-testid="guided-source-preview" value={source} readOnly rows={6} aria-label="Full resume source preview"/><p className="hint">Suggestions are not a verified understanding of your resume. Check names, wording and extraction order. Only your selected details are used.</p></details>
            </>}
            <details className="mock-options" data-testid="guided-options"><summary>Interview options <span>15 minutes · optional voice and local saving</span></summary>
                <label>Experience level<select data-testid="guided-level" value={state.setup.confirmed ? state.setup.level : level} disabled={busy || state.setup.confirmed} onChange={e => setLevel(e.target.value as typeof level)}><option value="unspecified">Not specified</option><option value="junior">Junior</option><option value="mid">Mid-level</option><option value="senior">Senior</option></select></label>
                <GuidedVoiceControls voice={voice} guided={state} blocked={blocked || busy || importPending}/>
                <GuidedSavingControls state={state} act={act} busy={busy || blocked} draftChoice={!state.setup.confirmed ? {value: saveChoice, change: setSaveChoice} : undefined} compact/>
            </details>
            <div className="mock-start-row"><div><strong>{state.setup.confirmed ? state.setup.facts.length : selected} details selected</strong><p className="hint">Saving {(state.setup.confirmed ? state.saveSession : saveChoice) ? 'on · local plaintext' : 'off'} · no automatic recording or grading</p></div><button type="submit" className="primary mock-primary" data-testid="guided-start" disabled={busy || blocked || !!importState?.cleanupPending || (!state.setup.confirmed && !selected)}>{busy ? 'Starting…' : 'Start interview'}</button></div>
            {state.setup.confirmed && <button type="button" className="link" data-testid="guided-change-profile" disabled={busy || blocked} onClick={() => void clear()}>Use a different resume</button>}
        </form>}
        {session && (active || paused) && turn && <>
            <h1 id="guided-heading" className="sr-only" tabIndex={-1}>Mock interview</h1>
            <section className="panel mock-interview-panel" data-testid="guided-session">
                <div className="mock-question-block"><span className="eyebrow">QUESTION {session.turns.length}</span><h2 id="guided-question-heading" tabIndex={-1} data-testid="guided-question">{turn.plan.question}</h2><details data-testid="guided-evidence" className="mock-evidence"><summary>From your resume · why this question?</summary>{turn.plan.evidence.map((e, i) => <blockquote key={i}>{e.kind === 'fact' ? <>{e.text}{e.cvSource && <p>Original excerpt: {e.cvSource.quote}</p>}</> : <>Your confirmed answer: {e.quote}</>}</blockquote>)}<p className="hint">Questions use reviewed templates and your selected evidence. Personal claims are not independently verified.</p></details></div>
                <GuidedVoiceControls voice={voice} guided={state} blocked={blocked || busy || !!microphone?.busy} compact/>
                {active ? <>
                    <GuidedMicrophone key={`${turn.id}:${turn.answerRevision}:${state.epoch}`} state={state} microphone={microphone} ready={speechReady} permission={permission} blocked={blocked || voice.state?.busy === true} compact/>
                    {!practiceTakeBusy(turn.speech) && <form key={`${turn.id}:${state.epoch}:${turn.answerRevision}`} onSubmit={submit} className="mock-answer-form">
                        <label htmlFor="guided-answer">{turn.speech ? 'Review your answer before confirming' : 'Your answer'}</label>
                        {turn.speech?.status === 'error' && <p id="guided-capture-recovery" data-testid="guided-capture-recovery" className="mock-notice" role="alert">{turn.speech.message} Type your answer below, or keep this attempt and try again after checking the microphone.</p>}
                        <textarea id="guided-answer" ref={input} data-testid="guided-answer" rows={5} defaultValue={turn.workingText} maxLength={16000} onChange={e => draft(e.currentTarget.value)} aria-describedby={`guided-answer-count guided-answer-help guided-answer-error${turn.speech?.status === 'error' ? ' guided-capture-recovery' : ''}`} aria-invalid={!!answerError || draftCount > 4000}/>
                        <div className="mock-answer-meta"><p id="guided-answer-help" className="hint">Confirm your wording to continue. Your answer is not automatically graded.</p><span id="guided-answer-count" className={draftCount > 4000 ? 'error' : 'hint'} data-testid="guided-answer-count">{draftCount.toLocaleString()} / 4,000 characters</span></div>
                        <p id="guided-answer-error" role={answerError || error || draftCount > 4000 ? 'alert' : undefined} className="error" data-testid="guided-answer-error">{answerError || error || (draftCount > 4000 ? guidedAnswerError(input.current?.value ?? turn.workingText) : '')}</p>
                        <div className="controls"><button type="submit" className="primary" data-testid="guided-submit" disabled={busy}>{turn.speech ? 'Confirm answer and next' : 'Confirm and next'}</button><button type="button" data-testid="guided-skip" disabled={busy} onClick={() => void act({type: 'skip'})}>Skip question</button>{(turn.speech || turn.workingText || turn.original !== undefined) && <button type="button" className="link" data-testid="guided-new-answer" disabled={busy || !!microphone?.busy || turn.previousAnswers.length >= 3} onClick={() => void act({type: 'new-answer'})}>Keep attempt and try again</button>}</div>
                    </form>}
                </> : <div className="mock-paused"><h3>Interview paused</h3><p>Use Resume above when you’re ready. Your question and draft are kept.</p><p className="practice-wording" data-testid="guided-paused-draft">{turn.workingText || 'No answer yet.'}</p></div>}
            </section>
            <GuidedSavingControls state={state} act={act} busy={busy} compact/>
        </>}
        {session && !active && !paused && <section className="panel mock-finished" data-testid="guided-session"><span className="eyebrow">INTERVIEW FINISHED</span><h1 id="guided-heading" tabIndex={-1}>Your interview review</h1><div className="mock-result-stats"><div><strong>{session.turns.filter(t => t.confirmed).length}</strong><span>answered</span></div><div><strong>{session.turns.filter(t => !t.confirmed && !t.skipped).length}</strong><span>unfinished</span></div><div><strong>{guidedClock(session.durationMs - session.remainingMs)}</strong><span>time used</span></div></div><p>{session.reason === 'time_limit' ? 'Time is up.' : session.reason === 'candidate_ended' ? 'You ended this interview.' : ['questions_exhausted', 'turn_limit'].includes(session.reason ?? '') ? 'You reached the end of these questions.' : 'Interview stopped.'} Your confirmed answers and earlier attempts are available below.</p><p className="hint">No automatic correctness, grammar or delivery score. Review the guidance and optionally assess your own answers.</p><GuidedSavingControls state={state} act={act} busy={busy} compact/><div className="controls"><button type="button" className="primary" data-testid="guided-new" onClick={() => void act({type: 'reset-session'})}>Practice again with this resume</button><button type="button" className="link" data-testid="guided-clear" onClick={() => void clear()}>Use a different resume</button></div></section>}
        {session && <details className="mock-answer-history" data-testid="guided-review-details"><summary>{active || paused ? 'View earlier questions and answers' : 'Review questions, answers and guidance'}</summary><GuidedSummary session={session} busy={busy} onAssess={!active && !paused ? (t, items) => act({type: 'self-assess', reviewTurnID: t.id, answerID: t.confirmed!.id, answerRevision: t.confirmed!.revision, reviewVersion: t.reviewContent!.version, assessmentRevision: t.selfAssessment?.revision ?? 0, items}) : undefined}/></details>}
    </div>;
}
