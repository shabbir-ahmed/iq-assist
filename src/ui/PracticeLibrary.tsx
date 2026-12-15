import React,{useEffect,useRef,useState} from "react";
import type {PracticeState,PracticeCommand} from "../practice";
import type {PracticeStorageStatus,PracticeLibrary,PracticeArchive,RememberedProfile,PracticeDeletePlan} from "../practice-records";
import {PracticeSummary} from "./PracticeSummary";
import {ResumeOriginLabel} from "./ResumeImport";
export function usePracticeStorage(){
 const [state,setState]=useState<PracticeStorageStatus>();
 useEffect(()=>{const update=(s:PracticeStorageStatus)=>setState(old=>!old||s.version>=old.version?s:old);const off=window.practiceHistory.subscribe(update);void window.practiceHistory.status().then(update).catch(()=>{});return off;},[]);return state;
}
export function PracticeSavingControls({state,act,busy}:{state:PracticeState;act:(action:PracticeCommand["action"])=>Promise<boolean>;busy:boolean}){
 const storage=usePracticeStorage(),locked=!!state.session;
 return <div className="practice-saving" data-testid="practice-saving-controls"><h3>Optional local saving · fixed before Start</h3>
  <label className="practice-check"><input type="checkbox" data-testid="remember-practice-profile" checked={state.retention.rememberProfile} disabled={busy||locked} onChange={e=>void act({type:"retention",rememberProfile:e.target.checked,saveSession:state.retention.saveSession})}/>Remember this profile</label>
  <p className="hint">At Start, save only included confirmed facts and their original selected excerpts/provenance. The full resume/PDF and unselected text are not saved. Loaded facts require confirmation again.</p>
  <label className="practice-check"><input type="checkbox" data-testid="save-practice-session" checked={state.retention.saveSession} disabled={busy||locked} onChange={e=>void act({type:"retention",rememberProfile:state.retention.rememberProfile,saveSession:e.target.checked})}/>Save this Practice session</label>
  <p className="hint">Save typed/recognized working drafts, original/confirmed answer revisions, exact questions, source notes, help and your self-assessments. This includes facts/excerpts used in questions even when Remember this profile is off. Files are local plaintext. Both choices reset to off at launch; stopped/completed summaries must be cleared to change choices for a new session.</p>
  {state.retention.rememberProfile&&storage?.profileSaved&&<p role="status" data-testid="practice-profile-saved">Confirmed profile snapshot saved at Start. Later profile edits are not added to that copy.</p>}
  {storage?.profileDeleteRequested&&<p role="status">Remembered-profile deletion was requested. The current in-memory facts remain; no profile copy will be silently recreated.</p>}
  {storage?.pending&&<p role="status" data-testid="practice-save-pending">Saving pending… recent drafts may be missing if the app crashes.</p>}
  {storage?.sessionSaveState==="saved"&&<p role="status" data-testid="practice-saved">Latest Practice snapshot saved locally.</p>}
  {storage?.sessionSaveState==="deleted"&&<p role="status">This archive was deleted. Current in-memory text remains; this session will not recreate the deleted archive. Start a new session to save again.</p>}
  {storage?.error&&<p role="alert" className="error" data-testid="practice-save-error">{storage.error}</p>}
  <p className="hint">Use History → Practice for remembered profiles and saved sessions. Saved records are not cleared by Clear draft.</p>
 </div>;
}
const date=(s:string)=>new Date(s).toLocaleString();
export function PracticeLibraryView({state,onProfileLoaded}:{state?:PracticeState;onProfileLoaded:()=>void}){
 const storage=usePracticeStorage(),[library,setLibrary]=useState<PracticeLibrary>(),[session,setSession]=useState<PracticeArchive>(),[profile,setProfile]=useState<RememberedProfile>(),[error,setError]=useState(""),[busy,setBusy]=useState(false),[plan,setPlan]=useState<PracticeDeletePlan>(),[replace,setReplace]=useState(false);
 const request=useRef(0),live=useRef(true);
 const run=async(work:(current:()=>boolean)=>Promise<void>)=>{const token=++request.current;setBusy(true);setError("");try{await work(()=>live.current&&token===request.current);}catch(e){if(live.current&&token===request.current)setError(e instanceof Error?e.message:"Practice history action failed. Refresh and retry.");}finally{if(live.current&&token===request.current)setBusy(false);}};
 const refresh=()=>run(async current=>{const next=await window.practiceHistory.list();if(current()){setLibrary(next);setSession(undefined);setProfile(undefined);setPlan(undefined);setReplace(false);}});
 useEffect(()=>{live.current=true;void refresh();return()=>{live.current=false;++request.current;};},[]);
 const showSession=(id:string)=>run(async current=>{const next=await window.practiceHistory.session(id);if(current()){setSession(next);setProfile(undefined);setPlan(undefined);}});
 const showProfile=(id:string)=>run(async current=>{const next=await window.practiceHistory.profile(id);if(current()){setProfile(next);setSession(undefined);setPlan(undefined);setReplace(false);}});
 const prepareDelete=(kind:"profile"|"session",id:string)=>run(async current=>{const next=await window.practiceHistory.planDelete(kind,id);if(current()){setPlan(next);setReplace(false);}});
 const remove=(scope:"record"|"linked")=>{const token=plan!.token;void run(async current=>{await window.practiceHistory.remove(token,scope);const next=await window.practiceHistory.list();if(current()){setPlan(undefined);setSession(undefined);setProfile(undefined);setLibrary(next);}});};
 const load=(confirmed:boolean)=>{if(!state||!profile)return;const binding={epoch:state.epoch,profileRevision:state.profile.revision},id=profile.id;void run(async current=>{await window.practiceHistory.loadProfile(id,binding,confirmed);if(current()){setReplace(false);onProfileLoaded();}});};
 return <section className="panel practice" data-testid="practice-library" aria-label="Saved Practice records">
  <div className="section-heading"><h2>Practice history and remembered profiles</h2><button type="button" disabled={busy} data-testid="refresh-practice-history" onClick={()=>void refresh()}>Refresh</button></div>
  <p className="hint">Local plaintext · separate from Meetings. Sessions reopen read-only and never restart Practice or media. Loading a profile proposes draft facts for fresh confirmation. Current in-memory text and original files are separate from archive deletion.</p>
  <button type="button" className="link" onClick={()=>void window.practiceHistory.openFolder().catch(()=>setError("Could not open the Practice folder."))}>Open Practice folder</button>
  {(error||storage?.error)&&<p role="alert" className="error" data-testid="practice-library-error">{error||storage?.error}</p>}
  {library?.warning&&<p role="status">{library.warning}</p>}
  <h3>Remembered profiles</h3>{library&&!library.profiles.length&&<p className="empty">No remembered profiles. In Practice, confirm facts and opt into Remember this profile before Start.</p>}
  <ul className="practice-records">{library?.profiles.map(p=><li key={p.id} data-profile-id={p.id}><button type="button" disabled={busy} onClick={()=>void showProfile(p.id)}>{date(p.createdAt)} · {p.factCount} confirmed {p.factCount===1?"fact":"facts"}</button><button type="button" data-testid="delete-practice-profile" disabled={busy||storage?.activeProfileID===p.id} onClick={()=>void prepareDelete("profile",p.id)}>Delete profile…</button></li>)}</ul>
  <h3>Saved sessions</h3>{library&&!library.sessions.length&&<p className="empty">No saved Practice sessions. Opt into Save this Practice session before Start.</p>}
  <ul className="practice-records">{library?.sessions.map(s=><li key={s.id} data-practice-session-id={s.id}><button type="button" disabled={busy} onClick={()=>void showSession(s.id)}>{date(s.startedAt)} · {s.status} · {s.questions} {s.questions===1?"question":"questions"} / {s.attempts} {s.attempts===1?"attempt":"attempts"}</button><button type="button" data-testid="delete-practice-session" disabled={busy||storage?.activeSessionID===s.id} onClick={()=>void prepareDelete("session",s.id)}>Delete session…</button></li>)}</ul>
  {library?.issues.map(i=><div key={i.type+i.id} className="error"><p>{i.type} {i.id}: {i.message}</p><button type="button" disabled={busy} onClick={()=>void prepareDelete(i.type,i.id)}>Delete unreadable {i.type}…</button></div>)}
  {plan&&<div className="delete-confirm" role="group" aria-label="Confirm Practice deletion" data-testid="practice-delete-confirm"><h3>Confirm permanent deletion</h3><p>Selected {plan.kind}: {plan.id}</p><p>{plan.message}</p>{plan.kind==="profile"&&<><p>{plan.sessions.length} linked saved sessions currently listed:</p><ul>{plan.sessions.map(s=><li key={s.id}>{date(s.startedAt)} · {s.status} · {s.id}</li>)}</ul>{!plan.canDeleteLinked&&<p>Some sessions are unreadable or not fully listed. Combined deletion is unavailable; profile-only leaves them untouched.</p>}</>}
   <div className="controls"><button type="button" className="stop" disabled={busy} data-testid="confirm-delete-practice-record" onClick={()=>remove("record")}>Delete {plan.kind} only</button>{plan.kind==="profile"&&<button type="button" className="stop" data-testid="confirm-delete-practice-linked" disabled={busy||!plan.canDeleteLinked} onClick={()=>remove("linked")}>Delete profile + {plan.sessions.length} listed sessions</button>}<button type="button" disabled={busy} onClick={()=>setPlan(undefined)}>Cancel deletion</button></div>
  </div>}
  {profile&&<article data-testid="remembered-profile"><h3>Remembered profile · {date(profile.createdAt)}</h3><p>Confirmed when saved; loading requires fresh confirmation. Only the selected original excerpts are retained.</p>{profile.facts.map(f=><div key={f.id} className="practice-fact"><strong>{f.kind}: {f.text}</strong>{f.source&&<blockquote className="practice-wording">{f.source.quote}{f.source.origin&&<><br/><ResumeOriginLabel origin={f.source.origin}/></>}</blockquote>}</div>)}
   {state?.session&&<p role="status">Clear the stopped/completed session summary before loading a profile. Saved archives are retained.</p>}
   {!replace&&<button type="button" className="primary" disabled={busy||!state||!!state.session||storage?.busy} data-testid="load-practice-profile" onClick={()=>{if(state!.profile.facts.length||state!.profile.resumeText)setReplace(true);else load(false);}}>Use as draft profile{state&&(state.profile.facts.length||state.profile.resumeText)?"…":""}</button>}
   {replace&&<div role="group" aria-label="Confirm saved profile replacement"><p>Replace the current in-memory resume text and {state?.profile.facts.length} facts with these saved facts? No previous answers are loaded.</p><button type="button" disabled={busy} data-testid="confirm-load-practice-profile" onClick={()=>load(true)}>Replace draft and review facts</button><button type="button" disabled={busy} onClick={()=>setReplace(false)}>Keep current draft</button></div>}
  </article>}
  {session&&<article data-testid="saved-practice-session"><h3>Read-only Practice session · {session.status}</h3><p>{date(session.startedAt)} · last saved {date(session.updatedAt)}</p>{session.reason&&<p role="status" className="error">{session.reason}</p>}<p className="hint">Remember profile at Start: {session.retention.rememberProfile?"on":"off"}; session saving: on. Used facts/excerpts are included independently of profile remembering. Guidance remains author draft, not independently approved; saved source versions are historical.</p><PracticeSummary session={session.session}/></article>}
 </section>;
}
