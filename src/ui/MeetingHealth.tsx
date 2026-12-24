import React from "react";
import type {CaptureState} from "../shared";
export function MeetingHealthNotice({state,active,disabled,restartDisabled=false,reviewLabel,onRestart,onReview}:{state:CaptureState;active:boolean;disabled:boolean;restartDisabled?:boolean;reviewLabel?:string;onRestart?:()=>void;onReview?:()=>void}){
 const h=state.health;if(!h)return null;
 const recovery=h.recovery!=="none";
 return <aside className={`meeting-health ${recovery?"attention":""}`} data-testid="meeting-health" data-health={h.status} aria-label="Meeting audio health">
  <p role="status" aria-live="polite" aria-atomic="true"><strong>{h.title}</strong></p>
  {recovery&&<><p className="hint">{active?"Closing capture. Stop remains available.":"New Start replaces the live transcript; the last card stays labeled."}</p><div className="controls">
   {onReview&&<button type="button" data-testid="health-review-source" disabled={disabled||active} onClick={onReview}>{reviewLabel??(h.recovery==="replace-source"?"Refresh and replace source…":"Review audio source…")}</button>}
   {onRestart&&h.recovery==="restart"&&<button type="button" data-testid="health-restart" disabled={disabled||active||restartDisabled} onClick={onRestart}>Restart listening</button>}
  </div></>}
  <details data-testid="health-guidance"><summary>What to check</summary><p>{h.message}</p></details>
 </aside>;
}
