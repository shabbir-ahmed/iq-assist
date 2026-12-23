import React,{useRef,useState} from "react";
import type {GuidedTurn} from "../guided-interview";
import {guidedReviewContent,type GuidedAssessmentChoice,type GuidedAssessmentItem,type GuidedReviewContent} from "../guided-review";
export type ApplyGuidedAssessment=(turn:GuidedTurn,items:GuidedAssessmentItem[])=>Promise<boolean>;
const choices:Record<GuidedAssessmentChoice,string>={not_reviewed:"Not reviewed",covered:"I covered this",work:"Needs work",unsure:"Unsure"};
function AssessmentForm({turn,content,onApply,busy}:{turn:GuidedTurn;content:GuidedReviewContent;onApply:ApplyGuidedAssessment;busy:boolean}){
 const answer=turn.confirmed!,selector=useRef<HTMLTextAreaElement>(null);
 const [items,setItems]=useState<GuidedAssessmentItem[]>(()=>content.criteria.map(c=>structuredClone(turn.selfAssessment?.items.find(i=>i.criterionID===c.id)??{criterionID:c.id,choice:"not_reviewed",note:""}))),[error,setError]=useState(""),[dirty,setDirty]=useState(false);
 const update=(id:string,patch:Partial<GuidedAssessmentItem>)=>{setDirty(true);setError("");setItems(old=>old.map(i=>i.criterionID===id?{...i,...patch}:i));};
 const select=(id:string)=>{const input=selector.current!,start=input.selectionStart,end=input.selectionEnd,quote=answer.text.slice(start,end);if(end<=start||!quote.trim()){setError("Select exact words from your confirmed answer first.");return;}update(id,{excerpt:{start,end,quote}});};
 return <form data-testid="guided-self-assessment" onSubmit={e=>{e.preventDefault();setError("");void onApply(turn,items).then(ok=>{if(!ok)setError("The self-assessment was not applied. Check the session message and retry with the current review.");});}}>
  <fieldset disabled={busy||((turn.selfAssessment?.revision??0)>=64)}><legend>Your optional self-assessment</legend>
   <p className="hint">These choices and notes are yours. Nothing is pre-graded. Apply records them in this session; persistence follows its original saving choice. Your confirmed answer is unchanged.</p>
   <label>Optional: select words from your confirmed answer<textarea ref={selector} readOnly rows={4} value={answer.text} data-testid="guided-review-excerpt-source"/></label>
   {items.map(item=>{const c=content.criteria.find(c=>c.id===item.criterionID)!;return <div className="guided-assessment-item" key={item.criterionID} data-criterion-id={item.criterionID}>
    <label>{c.text}<select value={item.choice} data-testid="guided-review-choice" onChange={e=>update(item.criterionID,{choice:e.currentTarget.value as GuidedAssessmentChoice})}>{Object.entries(choices).map(([value,label])=><option value={value} key={value}>{label}</option>)}</select></label>
    <label>Your note · optional<textarea rows={2} maxLength={1000} data-testid="guided-review-note" value={item.note} onChange={e=>update(item.criterionID,{note:e.currentTarget.value})}/></label>
    <div className="controls"><button type="button" data-testid="guided-review-use-excerpt" onClick={()=>select(item.criterionID)}>Use selected confirmed words</button>{item.excerpt&&<button type="button" onClick={()=>update(item.criterionID,{excerpt:undefined})}>Remove excerpt</button>}</div>
    {item.excerpt&&<blockquote className="practice-wording" data-testid="guided-review-selected-excerpt">Your selected excerpt: {item.excerpt.quote}</blockquote>}
   </div>;})}
   <button type="submit" className="primary" data-testid="guided-review-apply">Apply my self-assessment</button>
  </fieldset>
  {dirty&&<p role="status" className="hint">Unapplied changes in this question's review.</p>}{error&&<p role="alert" className="error">{error}</p>}
  {(turn.selfAssessment?.revision??0)>=64&&<p role="status">The 64-save limit for this question has been reached. Your latest assessment remains visible.</p>}
 </form>;
}
export function GuidedQuestionReview({turn,onApply,busy=false}:{turn:GuidedTurn;onApply?:ApplyGuidedAssessment;busy?:boolean}){
 const content=turn.reviewContent??guidedReviewContent(turn.plan),[error,setError]=useState("");
 const open=(id:string)=>{setError("");void window.guided.openReference(id).catch(()=>setError("Could not open the selected reference. Your review remains available."));};
 return <section className="guided-question-review" data-testid="guided-question-review" data-review-turn-id={turn.id} aria-label="Question post-session review">
  <h4>Post-session review</h4><p className="hint" data-testid="guided-review-status">Author-draft coverage criteria and guidance · independent content review pending. No automatic correctness, grammar or delivery grade.</p>
  {!turn.reviewContent&&<p role="status" data-testid="guided-review-reconstructed">Review content reconstructed from the original question using {content.version}; it was not recorded with this older interview. No assessment is inferred.</p>}
  {content.unavailableReason?<p role="status" data-testid="guided-review-unavailable">{content.unavailableReason}</p>:<>
   <h5>What the question requested</h5><ol className="guided-review-criteria" data-testid="guided-review-criteria">{content.criteria.map(c=><li key={c.id}><strong>{c.text}</strong><br/><small>Posed-question source: “{c.requested.quote}”</small></li>)}</ol>
   <details data-testid="guided-review-guidance"><summary>Reference notes and guidance · author draft</summary>
    {content.guidance.map((g,i)=><div key={i} className="guided-guidance-note"><p className="practice-wording">{g.text}</p>{g.source.kind==="question"?<p className="hint">Author's review outline, derived from this posed question:<br/>“{g.source.excerpt.quote}”</p>:<p className="hint">Author paraphrase of <a href={g.source.reference.url} onClick={e=>{e.preventDefault();open(g.source.kind==="reference"?g.source.reference.id:"");}} data-testid="guided-review-reference">{g.source.reference.publisher}: {g.source.reference.title}</a><br/>{g.source.reference.version} · checked {g.source.reference.checkedAt} · independent review pending. Opens the public source in your browser; no interview text is sent.</p>}</div>)}
    <p className="hint">{content.version} · criteria are coverage prompts, not a finding about your answer. Personal claims are not verified by technical references.</p>
   </details>
  </>}
  {error&&<p role="alert" className="error">{error}</p>}
  {turn.selfAssessment?<div data-testid="guided-saved-self-assessment"><h5>Your recorded self-assessment</h5><p className="hint" role="status">Candidate-authored · revision {turn.selfAssessment.revision} · {new Date(turn.selfAssessment.updatedAt).toLocaleString()} · tied to this confirmed answer and {turn.selfAssessment.reviewVersion}</p>{turn.selfAssessment.items.map(item=><div key={item.criterionID}><p>{content.criteria.find(c=>c.id===item.criterionID)?.text}: <strong>{choices[item.choice]}</strong></p>{item.note&&<p className="practice-wording">Your note: {item.note}</p>}{item.excerpt&&<blockquote className="practice-wording">Your exact confirmed-answer excerpt: {item.excerpt.quote}</blockquote>}</div>)}</div>:<p className="hint" data-testid="guided-no-self-assessment">No candidate self-assessment recorded.</p>}
  {!turn.confirmed&&<p role="status" data-testid="guided-review-unconfirmed">{turn.skipped?"Skipped question":"Unsubmitted / unfinished answer"}: there is no confirmed answer to attach a self-assessment to. Original wording and earlier attempts remain visible; no grade is inferred.</p>}
  {onApply&&turn.confirmed&&content.criteria.length>0&&<AssessmentForm key={turn.id+":"+turn.confirmed.id+":"+(turn.selfAssessment?.revision??0)} turn={turn} content={content} onApply={onApply} busy={busy}/>}
  {!onApply&&<p className="hint">Read-only review. Saved assessments are candidate reflections, not an automatic evaluation.</p>}
 </section>;
}
