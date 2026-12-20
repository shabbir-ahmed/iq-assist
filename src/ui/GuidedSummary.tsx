import React from "react";
import type {GuidedSession} from "../guided-interview";
import {PracticeSpeechOriginal} from "./PracticeMicrophone";
import {ResumeOriginLabel} from "./ResumeImport";
/** Rendering only: deliberately has no controller/media hooks or continuation controls. */
export function GuidedSummary({session}:{session:GuidedSession}){
 return <details className="panel" open data-testid="guided-summary"><summary>Interview summary · {session.turns.length} questions · no automatic score</summary>
  <p>End reason: {session.reason||"in progress"}. This summary does not start media. Confirmed wording reflects the candidate's review, not a correctness grade.</p>
  <details><summary>Confirmed CV profile · {session.level} · {session.role}</summary>{session.facts.map(f=><div key={f.id}><strong>{f.kind}: {f.text}</strong>{f.source?<blockquote className="practice-wording">Original CV excerpt: {f.source.quote}<br/>Source span {f.source.start}–{f.source.end} · revision {f.source.resumeRevision}{f.source.origin&&<><br/><ResumeOriginLabel origin={f.source.origin}/></>}</blockquote>:<p>Candidate-added fact; no CV excerpt.</p>}</div>)}</details>
  {session.turns.map((t,index)=><article className="practice-summary-attempt" key={t.id}><h3>Question {index+1} · {t.skipped?"Skipped":t.confirmed?"Wording confirmed by you":"Unsubmitted / unfinished"}</h3>
   <p className="practice-wording">{t.plan.question}</p><p className="practice-wording">{(t.confirmed?.text??t.workingText)||"No answer wording."}</p>
   {t.original!==undefined&&<details><summary>Original answer wording before candidate correction</summary><p className="practice-wording">{t.original||"No wording captured."}</p></details>}{t.speech&&<PracticeSpeechOriginal take={t.speech}/>}
   <details><summary>Earlier answer attempts · {t.previousAnswers.length}</summary>{t.previousAnswers.map(a=><div key={a.answerRevision}><p className="practice-wording">Unconfirmed attempt {a.answerRevision+1}: {a.workingText||"No wording captured."}</p>{a.original!==undefined&&<p className="practice-wording">Original wording: {a.original||"No wording captured."}</p>}{a.speech&&<PracticeSpeechOriginal take={a.speech}/>}</div>)}</details>
   <details><summary>Original posed source snapshot</summary>{t.plan.evidence.map((e,i)=><blockquote className="practice-wording" key={i}>{e.kind==="fact"?<>{e.text}{e.cvSource&&<><br/>Original CV excerpt: {e.cvSource.quote}</>}</>:<>Confirmed answer excerpt: {e.quote}<br/>Source span {e.start}–{e.end}</>}</blockquote>)}<p className="hint">{t.plan.version} · {t.plan.templateID} · {t.plan.reason} · author draft. Source attribution does not verify a claim.</p></details>
  </article>)}
 </details>;
}
