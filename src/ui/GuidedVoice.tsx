import React,{useEffect,useState} from "react";
import type {GuidedState} from "../guided-interview";
import type {GuidedVoiceState,VoicePurpose} from "../guided-voice-types";
export function useGuidedVoice(){
 const [state,setState]=useState<GuidedVoiceState>(),[error,setError]=useState("");
 const update=(next:GuidedVoiceState)=>setState(previous=>!previous||next.version>=previous.version?next:previous);
 useEffect(()=>{const off=window.guidedVoice.subscribe(update);void window.guidedVoice.getState().then(update).catch(()=>setError("Voice controls could not load. Typed interviews remain available."));return off;},[]);
 const run=async(work:()=>Promise<GuidedVoiceState>)=>{setError("");try{update(await work());}catch(e){setError(e instanceof Error?e.message:"Voice action failed; continue with typed answers.");}};
 return {state,error,run};
}
export type GuidedVoiceHook=ReturnType<typeof useGuidedVoice>;
export function GuidedVoiceControls({voice,guided,blocked,compact=false}:{voice:GuidedVoiceHook;guided:GuidedState;blocked:boolean;compact?:boolean}){
 const v=voice.state,s=guided.session;
 if(!v)return <p role="status">Loading optional voice controls… Typed entry remains available.</p>;
 const binding={epoch:guided.epoch,setupRevision:guided.setup.revision,sessionID:s?.id,sessionRevision:s?.revision,turnID:s?.turns.at(-1)?.id};
 const available=v.inventory==="ready"&&v.voices.some(item=>item.id===v.selectedID);
 const play=(purpose:VoicePurpose)=>void voice.run(async()=>{
  const current=v.inventory==="idle"?await window.guidedVoice.refresh(v.version):v;
  return window.guidedVoice.play(current.version,binding,purpose);
 });
 if(compact)return <section className="mock-voice" data-testid="guided-voice-controls" aria-label="Question playback">
  <div className="controls"><button type="button" data-testid="guided-voice-play" disabled={blocked||v.busy||v.inventory==="loading"||s?.phase!=="active"||(v.inventory==="ready"&&!available)} onClick={()=>play("question")}>Read question aloud</button>{v.busy&&<button type="button" className="stop" data-testid="guided-voice-stop" onClick={()=>void voice.run(()=>window.guidedVoice.stop(v.generation))}>Stop playback</button>}
  <details><summary>Voice options</summary><label>Interviewer voice<select data-testid="guided-voice-select" value={v.selectedID} disabled={blocked||v.busy||v.inventory!=="ready"} onChange={e=>void voice.run(()=>window.guidedVoice.select(v.version,e.target.value))}>{!v.selectedID&&<option value="">Load available English voices</option>}{v.selectedID&&!available&&<option value={v.selectedID}>Selected voice unavailable</option>}{v.voices.map(item=><option value={item.id} key={item.id}>{item.name} · {item.language} · {item.gender===2?"Female":item.gender===1?"Male":"Voice"}</option>)}</select></label><button type="button" data-testid="guided-voice-refresh" disabled={blocked||v.busy} onClick={()=>void voice.run(()=>window.guidedVoice.refresh(v.version))}>Refresh voices</button><p className="hint">Only the displayed question plays. Playback never starts recording.</p></details></div>
  {(v.busy||v.inventory==="error"||v.phase==="error")&&<p role="status" data-testid="guided-voice-status">{v.message}</p>}{voice.error&&<p role="alert" className="error" data-testid="guided-voice-error">Question playback could not finish. You can read the question or choose an available voice.</p>}
 </section>;
 return <section className="panel guided-voice" data-testid="guided-voice-controls" aria-labelledby="guided-voice-heading">
  <h2 id="guided-voice-heading">Optional local question voice</h2><p className="hint">Playback uses an available macOS English voice. Every preview and question needs an explicit click. Playback never starts recording; microphone answers require Record.</p>
  <label>Interviewer voice<select data-testid="guided-voice-select" value={v.selectedID} disabled={blocked||v.busy||v.inventory!=="ready"} onChange={e=>void voice.run(()=>window.guidedVoice.select(v.version,e.target.value))}>
   {!v.selectedID&&<option value="">Choose an available English voice</option>}{v.selectedID&&!v.voices.some(item=>item.id===v.selectedID)&&<option value={v.selectedID}>Selected voice unavailable · choose another</option>}
   {v.voices.map(item=><option value={item.id} key={item.id}>{item.name} · {item.language} · {item.gender===2?"Female":item.gender===1?"Male":"Gender unspecified"}</option>)}
  </select></label>
  <div className="controls"><button type="button" data-testid="guided-voice-refresh" disabled={blocked||v.busy||v.inventory==="loading"} onClick={()=>void voice.run(()=>window.guidedVoice.refresh(v.version))}>{v.inventory==="idle"?"Load voices":"Refresh voices"}</button>
   {!s&&<button type="button" data-testid="guided-voice-preview" disabled={blocked||v.busy||!available} onClick={()=>play("preview")}>Preview voice</button>}
   {s&&<button type="button" className="primary" data-testid="guided-voice-play" disabled={blocked||v.busy||!available||s.phase!=="active"} onClick={()=>play("question")}>Play question</button>}
   {v.busy&&<button type="button" className="stop" data-testid="guided-voice-stop" onClick={()=>void voice.run(()=>window.guidedVoice.stop(v.generation))}>Stop playback</button>}
  </div>
  <p role="status" data-testid="guided-voice-status">{v.message}{v.busy&&v.phase!=="speaking"&&v.phase!=="starting"?" Waiting for native playback to release…":""}</p>{voice.error&&<p role="alert" className="error" data-testid="guided-voice-error">{voice.error}</p>}
  {!s&&<p className="hint">Preview wording: “Hello. I will read the interview questions. You can stop playback at any time.” Voice language and gender are macOS metadata; availability and quality vary by Mac. Missing voices are never substituted automatically.</p>}
 </section>;
}
