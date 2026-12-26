import React,{useEffect,useState} from "react";
import type {GuidedState} from "../guided-interview";
import type {GuidedAnswerBinding} from "../guided-speech-types";
import {practiceTakeBusy,type PracticeSpeechStatus} from "../practice-speech-types";
import {guidedErrorMessage} from "./guided-presentation";
import {PracticeSpeechOriginal} from "./PracticeMicrophone";
export function guidedAnswerBinding(state:GuidedState):GuidedAnswerBinding {
 const s=state.session!,t=s.turns.at(-1)!;
 return {epoch:state.epoch,setupRevision:state.setup.revision,sessionID:s.id,sessionRevision:s.revision,turnID:t.id,answerRevision:t.answerRevision};
}
export function useGuidedMicrophone(){
 const [state,setState]=useState<PracticeSpeechStatus>();
 useEffect(()=>{const update=(s:PracticeSpeechStatus)=>setState(old=>!old||s.version>=old.version?s:old);const off=window.guidedSpeech.subscribe(update);void window.guidedSpeech.status().then(update).catch(()=>{});return off;},[]);return state;
}
export function GuidedMicrophone({state,microphone,ready,permission,blocked,compact=false}:{state:GuidedState;microphone?:PracticeSpeechStatus;ready:boolean;permission?:number;blocked:boolean;compact?:boolean}){
 const [error,setError]=useState("");const s=state.session,t=s?.turns.at(-1);if(!t||s?.phase!=="active")return null;
 const take=t.speech,busy=practiceTakeBusy(take),binding=guidedAnswerBinding(state);
 const run=async(work:()=>Promise<void>)=>{setError("");try{await work();}catch(e){setError(guidedErrorMessage(e));}};
 return <section className={compact?"practice-microphone mock-microphone":"practice-microphone"} data-testid="guided-microphone" aria-label="Guided interview microphone answer">
  {!compact&&<h3>Answer by typing or recording</h3>}<details className="mock-mic-help" open={!compact}><summary>About microphone answers</summary><p className="hint">Record explicitly opens the macOS default microphone for this answer. It can hear room/speaker sound; a meeting app’s mute button does not control it. Finish closes input and opens Review. Confirm is a separate choice. No audio file is saved. Transcripts are saved locally only if you enabled interview saving before Start.</p>
  <p className="hint" data-testid="guided-mic-permission">Microphone: {permission===3?"allowed":permission===2?"denied — enable in macOS Privacy & Security or type":permission===1?"restricted — use typed entry":"macOS may ask after Record"}. Local English model: {ready?"ready":"not ready — end/stop the interview and prepare it in Audio setup, or type"}.</p>
  </details>
  <div className="controls"><button type="button" className="primary" data-testid="guided-record" disabled={blocked||!ready||!!microphone?.busy||!!take||t.stage!=="answer"||!!t.workingText.trim()||t.original!==undefined} onClick={()=>void run(()=>window.guidedSpeech.record(binding))}>Record answer</button>
   {(!compact||busy)&&<button type="button" className="primary" data-testid="guided-finish-recording" disabled={take?.status!=="recording"} onClick={()=>void run(()=>window.guidedSpeech.finish(binding))}>Finish answer</button>}
   {(!compact||busy)&&<button type="button" className="stop" data-testid="guided-stop-recording" disabled={!busy} onClick={()=>void run(()=>window.guidedSpeech.stop(binding))}>Stop recording</button>}
  </div>
  <p role="status" data-testid="guided-mic-status">{take?.message??(compact?(!ready?"Type your answer, or prepare the English model in Audio setup to record.":t.workingText.trim()?"Typing keeps this attempt. To record instead, keep it and try again below.":"Or type below. Recording starts only when you press Record answer."):"Microphone off. Start, Resume, playback completion and a new question never record automatically.")}{!busy&&microphone?.busy?" Waiting for native input to release…":""}</p>
  {busy&&<><p className="hint">Live wording can change. Finish allows up to two seconds for final text; Stop freezes immediately. Five-minute take limit and the session deadline still apply.</p><p className="practice-wording" data-testid="guided-live-speech" aria-live="polite">{take?.originalText||"Waiting for recognized speech…"}</p><meter aria-label="Guided microphone level" min={0} max={1} value={Math.min(1,microphone?.rms??0)}/></>}
  {take&&!busy&&<div data-testid="guided-original-speech"><PracticeSpeechOriginal take={take}/><p className="hint">Review the original final/tentative segments before confirming your correction. {take.unfinished?"The tail is unfinished; check missing wording.":"Recognizer-final text is not automatically verified candidate intent."} Keep the current attempt before starting a new recording; up to four attempts per question.</p></div>}
  {error&&<p className="error" role="alert" data-testid="guided-mic-error">{error}</p>}
 </section>;
}
