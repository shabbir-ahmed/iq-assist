import React,{useEffect,useRef,useState} from "react";
import type {GuidedState,GuidedCommand} from "../guided-interview";
import type {GuidedArchive,GuidedStorageStatus,GuidedLibrary,GuidedDeletePlan} from "../guided-records";
import {GuidedSummary} from "./GuidedSummary";
export function useGuidedStorage(){
 const [state,setState]=useState<GuidedStorageStatus>();
 useEffect(()=>{const update=(s:GuidedStorageStatus)=>setState(old=>!old||s.version>=old.version?s:old);const off=window.guidedHistory.subscribe(update);void window.guidedHistory.status().then(update).catch(()=>{});return off;},[]);return state;
}
export function GuidedSavingControls({state,act,busy,compact=false,draftChoice}:{state:GuidedState;act:(a:GuidedCommand["action"])=>Promise<boolean>;busy:boolean;compact?:boolean;draftChoice?:{value:boolean;change:(value:boolean)=>void}}){
 const storage=useGuidedStorage();return <div className={compact?"mock-saving":""} data-testid="guided-saving-controls">{!compact&&<h3>Optional local saving · choose before Start</h3>}
  {!state.session&&<label className="practice-check"><input type="checkbox" data-testid="save-guided-session" checked={draftChoice?.value??state.saveSession} disabled={busy||!!state.session} onChange={e=>draftChoice?draftChoice.change(e.target.checked):void act({type:"retention",saveSession:e.target.checked})}/>Save this interview on this Mac</label>}
  {state.session?<p className="hint" data-testid="guided-save-status">{state.saveSession?"Local saving on":"Not saved · kept in memory until cleared or quit"}</p>:compact?<><p className="hint">Off by default. Choose before Start.</p><details><summary>What gets saved?</summary>  <p className="hint">Off by default and fixed for this session. Saves exact questions, confirmed CV facts and selected original excerpts, recognized final/unfinished wording, candidate corrections, earlier attempts, question review criteria/guidance and any optional candidate self-assessment as local plaintext. Full CV files, unselected text and audio are not copied. New interview and launch reset saving to off. History → Guided opens records read-only; clearing a draft does not delete an archive.</p></details></>:<>  <p className="hint">Off by default and fixed for this session. Saves exact questions, confirmed CV facts and selected original excerpts, recognized final/unfinished wording, candidate corrections, earlier attempts, question review criteria/guidance and any optional candidate self-assessment as local plaintext. Full CV files, unselected text and audio are not copied. New interview and launch reset saving to off. History → Guided opens records read-only; clearing a draft does not delete an archive.</p></>}

  {storage?.pending&&<p role="status" data-testid="guided-save-pending">Saving pending… recent wording may be missing after a crash.</p>}
  {state.saveSession&&storage?.sessionSaveState==="saved"&&<p role="status" data-testid="guided-saved">Latest Guided snapshot saved locally.</p>}
  {storage?.sessionSaveState==="deleted"&&<p role="status">Archive deleted. In-memory text remains and will not recreate this archive.</p>}
  {storage?.error&&<p role="alert" className="error" data-testid="guided-save-error">{storage.error}</p>}
 </div>;
}
const date=(s:string)=>new Date(s).toLocaleString();
export function GuidedLibraryView(){
 const storage=useGuidedStorage(),[library,setLibrary]=useState<GuidedLibrary>(),[archive,setArchive]=useState<GuidedArchive>(),[plan,setPlan]=useState<GuidedDeletePlan>(),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const request=useRef(0),live=useRef(true);
 const run=async(work:(current:()=>boolean)=>Promise<void>)=>{const token=++request.current;setBusy(true);setError("");try{await work(()=>live.current&&request.current===token);}catch(e){if(live.current&&request.current===token)setError(e instanceof Error?e.message:"Guided history failed. Refresh and retry.");}finally{if(live.current&&request.current===token)setBusy(false);}};
 const refresh=()=>run(async current=>{const l=await window.guidedHistory.list();if(current()){setLibrary(l);setArchive(undefined);setPlan(undefined);}});
 useEffect(()=>{live.current=true;void refresh();return()=>{live.current=false;++request.current;};},[]);
 const show=(id:string)=>run(async current=>{setArchive(undefined);setPlan(undefined);const a=await window.guidedHistory.session(id);if(current())setArchive(a);});
 const prepare=(id:string)=>run(async current=>{setPlan(undefined);const p=await window.guidedHistory.planDelete(id);if(current())setPlan(p);});
 const remove=()=>{if(!plan)return;const token=plan.token;setArchive(undefined);setPlan(undefined);void run(async current=>{await window.guidedHistory.remove(token);const l=await window.guidedHistory.list();if(current())setLibrary(l);});};
 return <section className="panel practice" data-testid="guided-library" aria-label="Saved Guided interviews"><div className="section-heading"><h2>Guided interview history</h2><button type="button" data-testid="refresh-guided-history" disabled={busy} onClick={()=>void refresh()}>Refresh</button></div>
  <p className="hint">Local plaintext · separate from Meetings and Practice. Opening a record is read-only: no timer, playback, microphone, model or resumed session. Interrupted records show the last complete saved snapshot; no missing wording is invented.</p>
  <button type="button" className="link" onClick={()=>void window.guidedHistory.openFolder().catch(()=>setError("Could not open the Guided folder."))}>Open Guided folder</button>
  {(error||storage?.error)&&<p role="alert" className="error" data-testid="guided-library-error">{error||storage?.error}</p>}{library?.warning&&<p role="status">{library.warning}</p>}
  {library&&!library.sessions.length&&<p className="empty">No saved Guided interviews. Choose Save this interview before Start.</p>}
  <ul className="practice-records">{library?.sessions.map(s=><li key={s.id} data-guided-session-id={s.id}><button type="button" disabled={busy} onClick={()=>void show(s.id)}>{date(s.startedAt)} · {s.status} · {s.questions} questions / {s.attempts} attempts</button><button type="button" data-testid="delete-guided-session" disabled={busy||storage?.busy||storage?.activeSessionID===s.id} onClick={()=>void prepare(s.id)}>Delete interview…</button></li>)}</ul>
  {library?.issues.map(i=><div className="error" key={i.id}><p>{i.id}: {i.message}</p><button type="button" disabled={busy||storage?.busy||storage?.activeSessionID===i.id} onClick={()=>void prepare(i.id)}>Delete unreadable interview…</button></div>)}
  {plan&&<div role="group" className="delete-confirm" aria-label="Confirm Guided deletion" data-testid="guided-delete-confirm"><h3>Confirm permanent deletion</h3><p>Guided interview: {plan.id}</p><p>{plan.message}</p><div className="controls"><button type="button" className="stop" disabled={busy} data-testid="confirm-delete-guided-session" onClick={remove}>Permanently delete this interview</button><button type="button" disabled={busy} onClick={()=>setPlan(undefined)}>Cancel deletion</button></div></div>}
  {archive&&<article data-testid="saved-guided-session"><h3>Read-only Guided interview · {archive.status}</h3><p>{date(archive.startedAt)} · last saved {date(archive.updatedAt)}</p>{archive.reason&&<p role="status" className="error">{archive.reason}</p>}<p className="hint">Saved with explicit opt-in. This is the last saved snapshot. Later edits, including self-assessments, may be missing after an interruption or saving error. Any historical recording status describes the saved snapshot only; no media is running from this record.</p><GuidedSummary session={archive.session} archived/></article>}
 </section>;
}
