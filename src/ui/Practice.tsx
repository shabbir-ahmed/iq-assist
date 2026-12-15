import React, { useEffect, useRef, useState } from "react";
import { currentPractice, type PracticeState, type PracticeCommand, type PracticeFact, type PracticeAssessment, type PracticeSpan } from "../practice";
import { ResumeImportView, ResumeOriginLabel } from "./ResumeImport";
import type { ResumeImportState } from "../resume-import-types";
import type { FactKind } from "../practice-bank";
export function usePractice() {
    const [state, setState] = useState<PracticeState>();
    const [error, setError] = useState("");
    const update = (next: PracticeState) => setState(old => !old || next.version >= old.version ? next : old);
    useEffect(() => {
        const off = window.practice.subscribe(update);
        void window.practice.getState().then(update).catch(() => setError("Could not load Practice. Restart the app."));
        return off;
    }, []);
    return { state, update, error, setError };
}
type Act = (action: PracticeCommand["action"], extra?: Partial<PracticeCommand>) => Promise<boolean>;
const helpNames = ["Hint", "Outline", "Reference note", "Hypothetical example"];
function FactEditor({ fact, act, busy, dirty }: { fact: PracticeFact; act: Act; busy: boolean; dirty:(id:string,value:boolean)=>void }) {
    return <form className="practice-fact" onChange={()=>dirty(fact.id,true)} onSubmit={e => {
        e.preventDefault(); const data = new FormData(e.currentTarget);
        void act({ type:"fact-update", id:fact.id, kind:data.get("kind"), text:data.get("fact"), included:data.has("included") }).then(ok=>{if(ok)dirty(fact.id,false);});
    }}>
        <p><strong>{fact.confirmed ? "Confirmed by you" : "Draft · confirmation needed"}</strong> · {fact.source ? "Candidate-selected resume excerpt; wording may be edited" : "Candidate-added fact"}</p>
        {fact.source && <details><summary>Original source excerpt · resume revision {fact.source.resumeRevision}</summary><blockquote>{fact.source.quote}{fact.source.origin && <><br/><small><ResumeOriginLabel origin={fact.source.origin}/></small></>}</blockquote></details>}
        <label>Fact type<select name="kind" defaultValue={fact.kind} disabled={busy}><option value="project">Project</option><option value="skill">Skill</option><option value="role">Role</option></select></label>
        <label>Fact wording<textarea name="fact" defaultValue={fact.text} maxLength={500} rows={2} disabled={busy} required /></label>
        <label className="practice-check"><input type="checkbox" name="included" defaultChecked={fact.included} disabled={busy} /> Include in profile</label>
        <div className="controls"><button type="submit" disabled={busy}>Apply fact edits</button><button type="button" disabled={busy} onClick={() => void act({type:"fact-remove",id:fact.id}).then(ok=>{if(ok)dirty(fact.id,false);})}>Remove fact</button></div>
    </form>;
}
function Assessment({ answer, parts, act, busy }: { answer: NonNullable<ReturnType<typeof currentPractice>["answer"]>; parts: { id:string; text:string }[]; act:Act; busy:boolean }) {
    const text = useRef<HTMLTextAreaElement>(null), [excerpts,setExcerpts] = useState<Record<string,PracticeSpan | null>>({});
    return <form onSubmit={e => {
        e.preventDefault(); const data = new FormData(e.currentTarget);
        const values: PracticeAssessment[] = parts.map(p => ({ partID:p.id, choice:data.get(p.id) as PracticeAssessment["choice"], note:String(data.get(p.id+"-note") ?? ""), excerpt:(Object.hasOwn(excerpts,p.id) ? excerpts[p.id] ?? undefined : answer.assessments.find(a => a.partID === p.id)?.excerpt) }));
        void act({type:"assess", parts:values});
    }} data-testid="practice-assessment">
        <h3>Your self-assessment · answer revision {answer.id}</h3>
        <p className="hint">These are your choices. They are not an AI evaluation or a correctness verdict. All parts may remain Not reviewed.</p>
        <label>Confirmed answer · select an optional exact excerpt<textarea ref={text} readOnly value={answer.text} rows={4} /></label>
        {parts.map(part => {
            const saved = answer.assessments.find(p => p.partID === part.id)!, excerpt = Object.hasOwn(excerpts,part.id) ? excerpts[part.id] : saved.excerpt;
            return <fieldset key={part.id} disabled={busy}><legend>{part.text}</legend>
                <label>Your choice<select name={part.id} defaultValue={saved.choice}><option value="not_reviewed">Not reviewed</option><option value="covered">I covered this</option><option value="work">Needs work</option><option value="unsure">Unsure</option></select></label>
                <label>Your notes<textarea name={part.id+"-note"} defaultValue={saved.note} maxLength={1000} rows={2} /></label>
                <button type="button" onClick={() => { const el=text.current!; const start=el.selectionStart,end=el.selectionEnd; if(end>start) setExcerpts(old=>({...old,[part.id]:{start,end,quote:answer.text.slice(start,end)}})); }}>Use selected answer excerpt</button>
                {excerpt && <p className="practice-wording">Your selected excerpt: “{excerpt.quote}” <button type="button" onClick={() => setExcerpts(old=>({...old,[part.id]:null}))}>Remove excerpt</button></p>}
            </fieldset>;
        })}
        <button type="submit" className="primary" data-testid="practice-save-assessment" disabled={busy}>Save self-assessment</button>
    </form>;
}
export function PracticeView({ state, update, error, setError, meetingActive, blocked, visible, importState, importError, importBlocked }: { state?:PracticeState; update:(s:PracticeState)=>void; error:string; setError:(s:string)=>void; meetingActive:boolean; blocked:boolean; visible:boolean; importState?:ResumeImportState; importError:string; importBlocked:boolean }) {
    const [dirtyFacts,setDirtyFacts] = useState<string[]>([]);
    const dirty = (id:string,value:boolean) => setDirtyFacts(old=>value ? [...new Set([...old,id])] : old.filter(v=>v!==id));
    const [busy,setBusy] = useState(false), [source,setSource] = useState<PracticeSpan & {resumeRevision:number}>(), [replace,setReplace] = useState(false), [hiddenHelp,setHiddenHelp] = useState<number[]>([]);
    const resume = useRef<HTMLTextAreaElement>(null), factText = useRef<HTMLTextAreaElement>(null), answerInput = useRef<HTMLTextAreaElement>(null), sequence = useRef(0);
    const current = state ? currentPractice(state) : { session:undefined, attempt:undefined, question:undefined, answer:undefined }, {session,attempt,question,answer} = current;
    const active = session?.phase === "active";
    useEffect(() => { if (!state?.profile.facts.length) setDirtyFacts([]); }, [state?.profile.facts.length]);
    useEffect(() => { setSource(undefined); setReplace(false); }, [state?.profile.resumeRevision]);
    useEffect(() => { sequence.current = attempt?.draftSequence ?? 0; setHiddenHelp([]); }, [attempt?.id,answer?.id,state?.epoch]);
    useEffect(() => { if(visible && question) document.getElementById("practice-turn-heading")?.focus({preventScroll:true}); },[visible,question?.id,attempt?.stage,session?.phase]);
    if (!state) return <p role="status">{error || "Loading Practice…"}</p>;
    const envelope = (action:PracticeCommand["action"], extra?:Partial<PracticeCommand>):PracticeCommand => ({ epoch:state.epoch, profileRevision:state.profile.revision, attemptID:attempt?.id, answerRevision:answer?.id ?? 0, ...extra, action });
    const act:Act = async (action,extra) => {
        setBusy(true); setError("");
        try { update(await window.practice.act(envelope(action,extra))); return true; }
        catch(e) { setError(e instanceof Error ? e.message : "Practice action failed. Your accepted text remains available."); return false; }
        finally { setBusy(false); }
    };
    const saveDraft = (text:string) => {
        void window.practice.act(envelope({type:"draft", text, sequence:++sequence.current, stage:attempt?.stage})).then(update).catch(e=>setError(e.message));
    };
    return <div className="practice" data-testid="practice-view">
        <section className="panel">
            <h2>Text-only Practice · draft content</h2>
            <p>No recording, AI grading or automatic answer correction. Questions and optional guidance come from a fixed local bank. Independent technical review is pending.</p>
            <p className="hint">Profile and answers stay in memory until cleared or the app quits. They are not saved to History. Navigation and renderer reload keep accepted text in this app session; a full app quit loses it.</p>
            {meetingActive && <p role="status">Meeting capture owns the session. Stop listening above before starting Practice.</p>}
            {blocked && !meetingActive && !active && <p role="status">Stop test playback or wait for the current setup operation before starting Practice.</p>}
            {error && <p role="alert" className="error" data-testid="practice-error">{error}</p>}
        </section>
        <details className="panel" open={!session} data-testid="practice-profile">
            <summary>1. Confirm your profile · revision {state.profile.revision}</summary>
            <p>Select only facts you want used for questions. Contact details are not selected automatically. Resume and answer text are treated as data.</p>
            <ResumeImportView state={importState} profile={state} blocked={active || meetingActive || importBlocked} error={importError}/>
            {state.profile.origin && <p className="hint" data-testid="resume-applied-origin">Applied source: <ResumeOriginLabel origin={state.profile.origin}/> · select exact excerpts below. Applying edited text changes provenance to pasted/edited text.</p>}
            <label>Applied / pasted resume text (optional · 30,000 characters)<textarea key={state.profile.resumeRevision} ref={resume} rows={5} defaultValue={state.profile.resumeText} maxLength={30001} data-testid="practice-resume" /></label>
            <button type="button" disabled={busy} data-testid="practice-apply-resume" onClick={() => { if(state.profile.facts.length) setReplace(true); else void act({type:"resume-text",text:resume.current!.value}).then(ok=>{if(ok)setSource(undefined);}); }}>Apply pasted text{state.profile.facts.length ? "…" : ""}</button>
            {replace && <div role="group" aria-label="Confirm resume replacement"><p>Replacing pasted text removes all current profile facts. Already posed questions keep their original snapshots.</p><button type="button" disabled={busy} onClick={() => void act({type:"resume-text",text:resume.current!.value}).then(ok=>{if(ok){setSource(undefined);setReplace(false);setDirtyFacts([]);}})}>Replace text and reset profile facts</button> <button type="button" onClick={()=>setReplace(false)}>Cancel replacement</button></div>}
            <form className="practice-add-fact" onSubmit={e => {
                e.preventDefault();const form=e.currentTarget,data=new FormData(form);
                void act({type:"fact-add",kind:data.get("kind") as FactKind,text:data.get("fact"),...(source?{source}:{})}).then(ok=>{if(ok){form.reset();setSource(undefined);}});
            }}>
                <h3>Add a fact · maximum 20</h3>
                <label>Fact type<select name="kind" data-testid="practice-fact-kind"><option value="project">Project</option><option value="skill">Skill</option><option value="role">Role</option></select></label>
                <label>Candidate fact (500 characters)<textarea ref={factText} name="fact" rows={2} maxLength={500} required data-testid="practice-fact-text" /></label>
                <div className="controls"><button type="button" disabled={busy || !state.profile.resumeText} onClick={()=>{
                    const el=resume.current!;if(el.value !== state.profile.resumeText){setError("Apply pasted text before selecting its source excerpt.");return;}
                    const start=el.selectionStart,end=el.selectionEnd;if(end<=start || end-start>500){setError("Select between 1 and 500 characters in the applied resume text.");return;}
                    const quote=el.value.slice(start,end);setSource({start,end,quote,resumeRevision:state.profile.resumeRevision});factText.current!.value=quote;
                }}>Use selected resume excerpt</button><button type="submit" disabled={busy} data-testid="practice-add-fact">Add draft fact</button></div>
                <p className="hint">{source ? `Source excerpt selected: “${source.quote}”. You may edit the fact wording before adding.` : "No source excerpt selected · this will be labeled Candidate-added."}</p>
                {source && <button type="button" onClick={()=>setSource(undefined)}>Use as candidate-added instead</button>}
            </form>
            {state.profile.facts.map(f => <FactEditor key={f.id+":"+f.revision+":"+f.confirmed} fact={f} act={act} busy={busy} dirty={dirty} />)}
            <p className="hint">{dirtyFacts.length ? "There are unapplied fact edits. " : ""}Apply fact edits before confirming. Editing unconfirms that fact; already posed questions keep their previous wording and grounding.</p>
            <button type="button" className="primary" disabled={busy || !!dirtyFacts.length || !state.profile.facts.some(f=>f.included)} onClick={()=>void act({type:"profile-confirm"})} data-testid="practice-confirm-profile">Confirm included facts</button>
        </details>
        {!session && <section className="panel"><h2>2. Choose your practice context</h2><p>Profile questions support projects, roles, and a skill whose confirmed wording is “JavaScript”. Other skills need a future bank expansion. General JavaScript is an explicit topic choice and makes no resume claim.</p><div className="controls"><button type="button" className="primary" disabled={busy || !!dirtyFacts.length || meetingActive || blocked} onClick={()=>void act({type:"start",topic:"profile"})} data-testid="practice-start-profile">Start with confirmed profile</button><button type="button" disabled={busy || meetingActive || blocked} onClick={()=>void act({type:"start",topic:"general-js"})} data-testid="practice-start-general">Start general JavaScript</button></div></section>}
        {session && <section className="panel" data-testid="practice-turn">
            <h2 id="practice-turn-heading" tabIndex={-1}>Practice · {session.phase} · question {session.questions.length}</h2>
            <p role="status" data-testid="practice-status">{session.message}</p>
            {session.phase === "stopped" && <button type="button" className="primary" disabled={busy || meetingActive || blocked} onClick={()=>void act({type:"resume"})} data-testid="practice-resume-session">Resume Practice</button>}
            {question && <><p className="practice-question" data-testid="practice-question">{question.text}</p><ul>{question.parts.map(p=><li key={p.id}>{p.text}</li>)}</ul>
                <details><summary>Why this question?</summary><p>Template {question.templateID} · {question.bankVersion} · profile revision {question.profileRevision}</p>{question.grounding.length ? question.grounding.map(f=><blockquote key={f.id}>Confirmed by you: {f.text}<br/><small>{f.source ? `Selected source excerpt: ${f.source.quote}` : "Candidate-added fact"}{f.source?.origin && <> · <ResumeOriginLabel origin={f.source.origin}/></>} · fact revision {f.revision}</small></blockquote>) : <p>You explicitly chose general JavaScript. This question is not grounded in your resume.</p>}</details>
                {active && attempt && <>
                    <p className="hint">Attempt {session.attempts.length} · {attempt.repeatAfterGuidance ? "Repeat after guidance" : attempt.help.length ? "Assisted attempt" : "No help revealed in this attempt"}</p>
                    {(attempt.stage === "answer" || attempt.stage === "review") && <form key={attempt.id+":"+attempt.stage+":"+(answer?.id??0)+":"+state.epoch} onSubmit={e=>{e.preventDefault();void act({type:attempt.stage === "answer" ? "review" : "confirm",text:answerInput.current!.value});}}>
                        {attempt.stage === "review" && <><h3>Review the wording</h3><p>Check negation, numbers and technical terms. Confirm only wording you intend to use.</p><details><summary>Original typed answer (unchanged)</summary><p className="practice-wording" data-testid="practice-original">{attempt.original}</p></details>{answer && <p className="hint">Editing revision {answer.id}. Confirming creates a new revision with Not reviewed self-assessments; earlier ratings stay in the summary.</p>}</>}
                        <label>{attempt.stage === "answer" ? "Your typed answer" : "Corrected answer to confirm"}<textarea ref={answerInput} defaultValue={attempt.workingText} rows={7} maxLength={16000} onChange={e=>saveDraft(e.currentTarget.value)} data-testid="practice-answer" /></label>
                        <p className="hint">Submission limit: 4,000 characters. Empty answers cannot be confirmed. Shorten overlong drafts yourself; no automatic truncation.</p>
                        <div className="controls"><button type="submit" className="primary" disabled={busy} data-testid={attempt.stage === "answer" ? "practice-review" : "practice-confirm-answer"}>{attempt.stage === "answer" ? "Review answer" : "Confirm answer wording"}</button>{!answer && <button type="button" disabled={busy} onClick={()=>void act({type:"skip"})} data-testid="practice-skip">Skip question</button>}</div>
                    </form>}
                    <div className="practice-guidance"><h3>Optional guidance · author draft</h3><p className="hint">{question.reference.publisher} · {question.reference.title} · {question.reference.version}. Author explanation, not an extracted source quote. Independent review pending; this is not answer-specific feedback.</p><div className="controls">{helpNames.map((name,level)=><button type="button" key={level} disabled={busy} data-testid={`practice-help-${level}`} onClick={()=>{setHiddenHelp(h=>h.filter(v=>v!==level));void act({type:"help",level});}}>{name}</button>)}</div>
                        {attempt.help.filter(h=>!hiddenHelp.includes(h.level)).map(h=><div key={h.level} className="practice-help"><strong>{helpNames[h.level]} · assistance recorded</strong><p className="practice-wording">{question.help[h.level]}</p><button type="button" onClick={()=>setHiddenHelp(old=>[...old,h.level])}>Hide {helpNames[h.level].toLowerCase()}</button></div>)}
                        {question.reference.url && <button type="button" className="link" onClick={()=>void window.practice.openReference(question.reference.id).catch(e=>setError(e.message))}>Open {question.reference.publisher} source in browser</button>}
                    </div>
                    {answer && ["guidance","complete"].includes(attempt.stage) && <><Assessment key={attempt.id+":"+answer.id} answer={answer} parts={question.parts} act={act} busy={busy}/><div className="controls"><button type="button" disabled={busy || attempt.revisions.length >= 8} onClick={()=>void act({type:"edit-answer"})} data-testid="practice-edit-answer">Edit confirmed answer</button><button type="button" disabled={busy} onClick={()=>void act({type:"retry"})} data-testid="practice-retry">Retry this question</button></div></>}
                    {["complete","skipped"].includes(attempt.stage) && <button type="button" className="primary" disabled={busy} onClick={()=>void act({type:"next"})} data-testid="practice-next">Next question</button>}
                </>}
            </>}
            {session.phase !== "completed" && <div className="controls"><button type="button" disabled={busy} onClick={()=>void act({type:"end"})} data-testid="practice-end">End Practice and show summary</button></div>}
        </section>}
        {session && <details className="panel" open={session.phase === "completed"} data-testid="practice-summary"><summary>Session summary · {session.attempts.length} attempts · no composite score</summary>
            {session.attempts.map((at,index)=>{const q=session.questions.find(q=>q.id===at.questionID)!;return <article className="practice-summary-attempt" key={at.id}><h3>Attempt {index+1} · {at.stage}{at.repeatAfterGuidance ? " · Repeat after guidance" : ""}</h3><p className="practice-wording">{q.text}</p><p className="hint">{q.bankVersion} · {q.reference.title} · {q.reference.version} · author draft</p><details><summary>Posed grounding snapshot · profile revision {q.profileRevision}</summary>{q.grounding.map(f=><blockquote key={f.id}>{f.text}<br/>{f.source?.quote || "Candidate-added"}{f.source?.origin && <><br/><ResumeOriginLabel origin={f.source.origin}/></>}</blockquote>)}{!q.grounding.length && <p>Explicit general-topic choice</p>}</details>
                {at.original !== undefined && <details><summary>Original typed answer</summary><p className="practice-wording">{at.original}</p></details>}
                {!at.revisions.length && <p>{at.stage === "skipped" ? "Skipped · no confirmed answer" : "No confirmed answer"}</p>}
                {at.workingText && at.workingText !== at.revisions.at(-1)?.text && <details><summary>Unconfirmed working draft</summary><p className="practice-wording">{at.workingText}</p></details>}
                {at.revisions.map((r,ri)=><details key={r.id}><summary>Confirmed answer revision {r.id}{ri<at.revisions.length-1 ? " · superseded; ratings apply only to this revision" : " · latest"}</summary><p className="practice-wording">{r.text}</p>{r.assessments.map(a=><p key={a.partID}>{q.parts.find(p=>p.id===a.partID)?.text}: {({not_reviewed:"Not reviewed",covered:"I covered this",work:"Needs work",unsure:"Unsure"})[a.choice]}{a.note && ` · Your note: ${a.note}`}{a.excerpt && ` · Your exact excerpt: “${a.excerpt.quote}”`}</p>)}</details>)}
                <p className="hint">{at.help.length ? "Help revealed:" : "No help revealed in this attempt."}</p>{at.help.map(h=><p key={h.level}>{helpNames[h.level]} · {h.at} · {h.answerRevision === null ? "before answer confirmation" : `answer revision ${h.answerRevision}`}<br/>{q.help[h.level]}</p>)}
            </article>;})}
        </details>}
        {!active && <section className="panel"><h2>Clear in-memory Practice data</h2><p>These controls leave saved meeting transcripts and user-owned files untouched.</p><div className="controls">{session && <button type="button" disabled={busy} onClick={()=>void act({type:"reset-session"})} data-testid="practice-reset">Clear session summary; keep profile</button>}<button type="button" disabled={busy} onClick={()=>void act({type:"clear"})} data-testid="practice-clear">Clear all Practice data</button></div></section>}
    </div>;
}
