import React from "react";
import type {PracticeSession} from "../practice";
import {PracticeSpeechOriginal} from "./PracticeMicrophone";
import {ResumeOriginLabel} from "./ResumeImport";
const helpNames=["Hint","Outline","Reference note","Hypothetical example"];
export function PracticeSummary({session,open=true}:{session:PracticeSession;open?:boolean}){
 return <details className="panel" open={open} data-testid="practice-summary"><summary>Session summary · {session.attempts.length} attempts · no composite score</summary>
            {session.attempts.map((at,index)=>{const q=session.questions.find(q=>q.id===at.questionID)!;return <article className="practice-summary-attempt" key={at.id}><h3>Attempt {index+1} · {at.stage}{at.repeatAfterGuidance ? " · Repeat after guidance" : ""}</h3><p className="practice-wording">{q.text}</p><p className="hint">{q.bankVersion} · {q.reference.title} · {q.reference.version} · author draft</p><details><summary>Posed grounding snapshot · profile revision {q.profileRevision}</summary>{q.grounding.map(f=><blockquote key={f.id}>{f.text}<br/>{f.source?.quote || "Candidate-added"}{f.source?.origin && <><br/><ResumeOriginLabel origin={f.source.origin}/></>}</blockquote>)}{!q.grounding.length && <p>Explicit general-topic choice</p>}</details>
                {at.speech && <PracticeSpeechOriginal take={at.speech}/>}
                {at.original !== undefined && <details><summary>Original answer wording</summary><p className="practice-wording">{at.original}</p></details>}
                {!at.revisions.length && <p>{at.stage === "skipped" ? "Skipped · no confirmed answer" : "No confirmed answer"}</p>}
                {at.workingText && at.workingText !== at.revisions.at(-1)?.text && <details><summary>Unconfirmed working draft</summary><p className="practice-wording">{at.workingText}</p></details>}
                {at.revisions.map((r,ri)=><details key={r.id}><summary>Confirmed answer revision {r.id}{ri<at.revisions.length-1 ? " · superseded; ratings apply only to this revision" : " · latest"}</summary><p className="practice-wording">{r.text}</p>{r.assessments.map(a=><p key={a.partID}>{q.parts.find(p=>p.id===a.partID)?.text}: {({not_reviewed:"Not reviewed",covered:"I covered this",work:"Needs work",unsure:"Unsure"})[a.choice]}{a.note && ` · Your note: ${a.note}`}{a.excerpt && ` · Your exact excerpt: “${a.excerpt.quote}”`}</p>)}</details>)}
                <p className="hint">{at.help.length ? "Help revealed:" : "No help revealed in this attempt."}</p>{at.help.map(h=><p key={h.level}>{helpNames[h.level]} · {h.at} · {h.answerRevision === null ? "before answer confirmation" : `answer revision ${h.answerRevision}`}<br/>{q.help[h.level]}</p>)}
            </article>;})}
        </details>;
}
