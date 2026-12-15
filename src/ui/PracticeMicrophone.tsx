import React,{useEffect,useState} from "react";
import {currentPractice,type PracticeState} from "../practice";
import {practiceTakeBusy,type PracticeSpeechBinding,type PracticeSpeechStatus,type PracticeSpeechTake} from "../practice-speech-types";
export function usePracticeMicrophone(){
 const [state,setState]=useState<PracticeSpeechStatus>();
 useEffect(()=>{const update=(s:PracticeSpeechStatus)=>setState(old=>!old||s.version>=old.version?s:old);const off=window.practiceSpeech.subscribe(update);void window.practiceSpeech.status().then(update).catch(()=>{});return off;},[]);return state;
}
export function speechBinding(state:PracticeState):PracticeSpeechBinding{const {session,attempt,answer}=currentPractice(state);return {epoch:state.epoch,sessionID:session!.id,attemptID:attempt!.id,answerRevision:answer?.id??0};}
export function PracticeSpeechOriginal({take}:{take:PracticeSpeechTake}){
 return <details className="practice-speech-original" data-testid="practice-speech-original"><summary>Original microphone wording · {take.unfinished?"unfinished / check tail":"finalized by recognizer"}</summary>
  <p className="hint">Capture snapshot: {take.status}. This view does not start a microphone. Recognized wording is not verified candidate intent. {take.message}</p>
  {take.segments.map(s=><p className="practice-wording" key={s.id}><small>{(s.startMs/1000).toFixed(1)}–{(s.endMs/1000).toFixed(1)} s · {s.final?"Recognizer final":"Tentative / unfinished"}</small><br/>{s.text}</p>)}
  {!take.segments.length&&<p>No recognized wording was available.</p>}{take.truncated&&<p className="error">The input bound was reached. Additional wording was not accepted; do not treat this as a complete answer.</p>}
 </details>;
}
export function PracticeMicrophone({state,ready,permission,blocked}:{state:PracticeState;ready:boolean;permission?:number;blocked:boolean}){
 const microphone=usePracticeMicrophone(),[error,setError]=useState("");const {attempt,session}=currentPractice(state);if(!attempt||session?.phase!=="active")return null;
 const take=attempt.speech,busy=practiceTakeBusy(take),binding=speechBinding(state);
 const invoke=async(op:()=>Promise<void>)=>{setError("");try{await op();}catch(e){setError(e instanceof Error?e.message:"Microphone action failed. Use typed entry or Stop.");}};
 return <section className="practice-microphone" aria-label="Practice microphone answer" data-testid="practice-microphone">
  <h3>Answer with your microphone</h3><p className="hint">Record explicitly opens the macOS default input. It can hear room sound or speaker playback; your meeting app’s mute button does not control it. No audio file is saved. If session saving is on, recognized wording/drafts are retained under that choice.</p>
  <p className="hint">Microphone permission: {permission===3?"allowed":permission===2?"denied — enable in macOS Privacy & Security or type":permission===1?"restricted — use typed entry":"macOS may ask after Record"}. Local English model: {ready?"ready":"not ready — stop Practice and prepare it in Audio setup, or type"}.</p>
  <div className="controls"><button type="button" className="primary" data-testid="practice-record" disabled={blocked||!ready||!!microphone?.busy||!!take||attempt.stage!=="answer"||!!attempt.workingText.trim()||attempt.original!==undefined} onClick={()=>void invoke(()=>window.practiceSpeech.record(binding))}>Record answer</button>
   <button type="button" className="primary" data-testid="practice-finish-recording" disabled={take?.status!=="recording"} onClick={()=>void invoke(()=>window.practiceSpeech.finish(binding))}>Finish answer</button>
   <button type="button" className="stop" data-testid="practice-stop-recording" disabled={!busy} onClick={()=>void invoke(()=>window.practiceSpeech.stop(binding))}>Stop recording</button>
  </div>
  <p role="status" data-testid="practice-microphone-status">{take?.message||"Microphone is off. Keep typing, or Record into an empty new attempt."}</p>
  {busy&&<><p className="hint">{take?.status==="finishing"?"Finalizing for at most two seconds. Stop freezes immediately.":"Live text can change. Finish closes input, then opens wording review."} Five-minute recording limit. Typed editing and profile changes wait until Finish/Stop; optional text hints remain available.</p><p className="practice-wording" aria-live="polite" data-testid="practice-live-speech">{take?.originalText||"Waiting for recognized speech…"}</p><meter aria-label="Microphone level" min={0} max={1} value={Math.min(1,microphone?.rms??0)}/></>}
  {take&&!busy&&<><PracticeSpeechOriginal take={take}/><p className="hint">{take.unfinished?"The end may be incomplete. Check negation, numbers and technical terms against what you said.":"Review what was recognized before confirming."} Recognition never confirms an answer automatically. {take.originalText.length>4000?"Shorten the reviewed submission to 4,000 characters yourself; the original microphone wording stays separate.":""} To record again, skip/retry as a new attempt; the previous take remains attributable.</p></>}
  {error&&<p role="alert" className="error">{error}</p>}
 </section>;
}
