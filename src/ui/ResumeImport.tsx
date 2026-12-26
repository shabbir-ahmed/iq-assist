import React, { useEffect, useState } from "react";
import { resumeImportPending, type ResumeImportState, type ResumeOrigin } from "../resume-import-types";
import type { PracticeState } from "../practice";
export function useResumeImport() {
    const [state,setState]=useState<ResumeImportState>(),[error,setError]=useState("");
    useEffect(()=>{
        const update=(next:ResumeImportState)=>setState(old=>!old||next.version>=old.version ? next : old);
        const off=window.resumeImport.subscribe(update);
        void window.resumeImport.getState().then(update).catch(()=>setError("Could not load import controls. Paste text or add facts manually."));
        return off;
    },[]);
    return {state,error};
}
export function ResumeOriginLabel({origin}:{origin:ResumeOrigin}) {
    return <span>{origin.kind.toUpperCase()} · {origin.name}{origin.pages ? ` · ${origin.pages} ${origin.pages===1 ? "page" : "pages"}` : ""}</span>;
}
export function ResumeImportView({state,profile,blocked,error}:{state?:ResumeImportState;profile:PracticeState;blocked:boolean;error:string}) {
    const [message,setMessage]=useState(""),[replacement,setReplacement]=useState(false),[applying,setApplying]=useState(false);
    useEffect(()=>{setMessage("");setReplacement(false);},[state?.requestID,profile.profile.revision,state?.phase]);
    const invoke=async(operation:()=>Promise<unknown>)=>{
        setMessage("");try{await operation();}catch(e){setMessage(e instanceof Error ? e.message : "Import action failed. The current profile remains available.");}
    };
    const apply=async(confirmed:boolean)=>{
        setApplying(true);await invoke(()=>window.resumeImport.apply(state!.requestID,confirmed));setApplying(false);
    };
    return <section className="resume-import" aria-labelledby="resume-import-heading" data-testid="resume-import">
        <h3 id="resume-import-heading">Import a resume locally</h3>
        <p className="hint">PDF or UTF-8 TXT · maximum 10 MiB, 20 PDF pages, 30,000 characters. Parsing stops after 10 seconds. Image-only, partially unreadable and encrypted PDFs need a text version. No OCR or cloud fallback.</p>
        <p className="hint">The original file stays untouched. Imported text is a memory-only preview until you apply it. Facts still require selection and confirmation. Stop active Practice or meeting capture before importing.</p>
        <div className="controls"><button type="button" data-testid="resume-choose" disabled={!state || blocked || resumeImportPending(state)} onClick={()=>void invoke(()=>window.resumeImport.choose({epoch:profile.epoch,profileRevision:profile.profile.revision}))}>Choose PDF or TXT…</button>
            {resumeImportPending(state) && <button type="button" className="stop" data-testid="resume-cancel" onClick={()=>void invoke(()=>window.resumeImport.cancel())}>{state?.phase==="ready" ? "Discard import preview" : "Cancel import"}</button>}
        </div>
        <p role="status" data-testid="resume-import-status">{state?.message || "Loading local import controls…"}{state?.cleanupPending && " Waiting for reader cleanup; new imports and media remain blocked."}{state?.dialogOpen && state.phase!=="choosing" ? " Close the file chooser with Cancel before choosing another file." : ""}</p>
        {(message || error) && <p role="alert" className="error" data-testid="resume-import-error">{message || error}</p>}
        {state?.phase==="ready" && state.result && <div className="resume-preview" data-testid="resume-preview">
            <h3>Extracted text preview</h3><p><ResumeOriginLabel origin={state.result.origin}/></p>
            <p className="hint">PDF reading order and ligatures may differ from the visible document; extraction does not establish completeness or correctness. Compare against the original. After applying, edit the text or selected facts as needed.</p>
            <label>Unapplied extracted text · {state.result.text.length.toLocaleString()} characters<textarea readOnly value={state.result.text} rows={8} data-testid="resume-preview-text" /></label>
            {!replacement && <button type="button" className="primary" disabled={blocked || applying} data-testid="resume-apply" onClick={()=>{if(profile.profile.facts.length || profile.profile.resumeText) setReplacement(true);else void apply(false);}}>Apply imported text{profile.profile.facts.length || profile.profile.resumeText ? "…" : ""}</button>}
            {replacement && <div role="group" aria-label="Confirm imported resume replacement"><p>This replaces the applied resume text and removes {profile.profile.facts.length} current profile facts. Previously posed questions retain their old snapshots. New facts will need confirmation.</p><div className="controls"><button type="button" className="primary" data-testid="resume-replace-confirm" disabled={blocked || applying} onClick={()=>void apply(true)}>Replace text and reset profile facts</button><button type="button" onClick={()=>setReplacement(false)}>Keep current profile</button></div></div>}
        </div>}
    </section>;
}
