import type {GuidedQuestionPlan} from "./guided-question-types";

export const guidedReviewVersion = "guided-review-v1" as const;
export const guidedAssessmentChoices = ["not_reviewed", "covered", "work", "unsure"] as const;
export type GuidedAssessmentChoice = typeof guidedAssessmentChoices[number];
export interface ReviewExcerpt {start:number;end:number;quote:string}
export interface GuidedReviewReference {id:string;title:string;publisher:"MDN";url:string;version:string;checkedAt:string;review:"author_draft"}
export interface GuidedReviewContent {
    version:typeof guidedReviewVersion;templateID:string;question:string;review:"author_draft";
    criteria:{id:string;text:string;requested:ReviewExcerpt}[];
    guidance:{text:string;source:{kind:"question";excerpt:ReviewExcerpt}|{kind:"reference";reference:GuidedReviewReference}}[];
    unavailableReason?:string;
}
export interface GuidedAssessmentItem {criterionID:string;choice:GuidedAssessmentChoice;note:string;excerpt?:ReviewExcerpt}
export interface GuidedSelfAssessment {
    assessor:"candidate";revision:number;answerID:string;answerRevision:1;reviewVersion:typeof guidedReviewVersion;
    items:GuidedAssessmentItem[];updatedAt:string;
}
type Entry = {question:string;parts:[string,string][];note:string;references?:[string,string][]};
const checkedAt="2026-12-23";
const references:readonly GuidedReviewReference[] = [
    {id:"guided-js-const-v1",title:"const — JavaScript",publisher:"MDN",url:"https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Statements/const",version:"Fixed author paraphrase v1",checkedAt,review:"author_draft"},
    {id:"guided-promise-all-v1",title:"Promise.all — JavaScript",publisher:"MDN",url:"https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise/all",version:"Fixed author paraphrase v1",checkedAt,review:"author_draft"},
    {id:"guided-abort-controller-v1",title:"AbortController — Web APIs",publisher:"MDN",url:"https://developer.mozilla.org/en-US/docs/Web/API/AbortController",version:"Fixed author paraphrase v1",checkedAt,review:"author_draft"},
    {id:"guided-abort-signal-v1",title:"AbortSignal — Web APIs",publisher:"MDN",url:"https://developer.mozilla.org/en-US/docs/Web/API/AbortSignal",version:"Fixed author paraphrase v1",checkedAt,review:"author_draft"},
];
/** Fixed coverage aids, never an answer matcher or correctness grader. Source prose
 * cannot select a bank entry: both template ID and the exact posed question bind it. */
const entries:Readonly<Record<string,Entry>> = {
    "project-involvement":{question:"What involvement, if any, did you have in the selected project?",parts:[["involvement, if any","Your involvement, including none or uncertainty"]],note:"Review the involvement you chose to describe. An answer may state no involvement or uncertainty; this outline does not verify personal experience."},
    "role-context":{question:"What responsibilities, if any, would you like to discuss for the selected role?",parts:[["responsibilities, if any","Responsibilities you choose to discuss, including none"]],note:"Review which responsibilities you chose to discuss. Do not turn a listed role into an assumed employment history or an invented responsibility."},
    "skill-context":{question:"How would you describe your current experience with the selected skill?",parts:[["current experience","Your current experience with the skill"]],note:"Distinguish your current experience from what you are still learning. The selected CV fact is candidate-supplied, not a verified proficiency level."},
    "javascript-const":{question:"For an object declared with const, what is the difference between reassigning its binding and changing its properties?",parts:[["reassigning its binding","Binding reassignment"],["changing its properties","Property changes"]],note:"Compare the two requested operations separately. Mark coverage yourself; the app does not decide whether your explanation is correct.",references:[["guided-js-const-v1","JavaScript const prevents assigning a new value to that binding. It does not make the referenced object or its nested values immutable."]]},
    "javascript-promises":{question:"How would you explain Promise.all result ordering and the effect of one input rejecting?",parts:[["result ordering","Result ordering"],["effect of one input rejecting","Effect of an input rejection"]],note:"Review ordering and rejection as separate parts of the question.",references:[["guided-promise-all-v1","Promise.all returns fulfillment values in input order. Its returned promise rejects on an input rejection; that rejection does not itself stop the other operations."]]},
    "abort-controller":{question:"How would you explain what AbortController can and cannot cancel?",parts:[["AbortController can","Supported cancellation"],["cannot cancel","Cancellation limits"]],note:"Name the operation and API context rather than assuming every asynchronous task supports cancellation.",references:[["guided-abort-controller-v1","AbortController sends an abort signal and can stop supported work such as fetch requests, response-body consumption and streams."],["guided-abort-signal-v1","An API must accept and handle an AbortSignal to provide that cancellation behavior. An arbitrary promise is not made cancellable just by creating a controller."]]},
    "work-checks":{question:"How would you check whether the work behaves as intended?",parts:[["check whether the work behaves as intended","Checks for intended behavior"]],note:"Review the checks you proposed and their intended scope. This question does not establish that a check was actually performed or that it proved correctness."},
    "outcome-evidence":{question:"What evidence would you need before drawing a conclusion about the outcome?",parts:[["evidence would you need","Evidence you would need"],["before drawing a conclusion","Limits on drawing a conclusion"]],note:"Identify evidence you would need and distinguish observations, hypotheses and unknowns. The question does not require inventing a measured improvement."},
    "contribution-clarification":{question:"What would you like to clarify about the scope of your own involvement?",parts:[["scope of your own involvement","Scope of your own involvement"]],note:"Clarify the scope you intended, using the original posed evidence for context. Do not add responsibilities or outcomes you have not confirmed."},
    "claim-clarification":{question:"What would you like to clarify about that statement?",parts:[["clarify about that statement","Clarification of the earlier statement"]],note:"Read the posed source snapshot and clarify what you meant. This request is not a finding that the earlier statement was false."},
    "confirm-profile":{question:"Which skill, project or role would you like to confirm before we begin?",parts:[["skill, project or role","The fact you choose to confirm"]],note:"Choose a fact you intend to discuss. Confirming its wording does not establish the truth of a personal claim."},
    "select-fact":{question:"Which confirmed fact would you like to discuss?",parts:[["Which confirmed fact","The fact you choose to discuss"]],note:"Identify the confirmed fact you meant; no new CV claim is inferred from this clarification."},
    "supported-role":{question:"Would you like to choose a software-engineering practice topic?",parts:[["choose a software-engineering practice topic","Your choice of practice topic"]],note:"State your choice of topic. This is a scope clarification, not a test of technical correctness."},
    "empty-answer":{question:"Would you like to answer this question, ask for help, or skip it?",parts:[["answer this question, ask for help, or skip it","Your choice to answer, ask for help or skip"]],note:"This prompt offers a choice after missing wording. No answer content or ability is inferred from an empty take."},
    "finish-answer":{question:"Could you finish or clarify your last answer?",parts:[["finish or clarify your last answer","A finished or clarified answer"]],note:"Compare the original unfinished wording with what you intended to finish or clarify. Recognition finality is not proof of intended meaning."},
    "source-limit":{question:"Which part of your answer would you like to focus on?",parts:[["Which part of your answer","The part you choose to focus on"]],note:"Name the part you want to discuss. An input bound does not justify shortening away negation or adding a missing conclusion."},
    "instruction-clarification":{question:"Could you describe your actual experience or understanding in your own words?",parts:[["actual experience or understanding","Your experience or understanding in your own words"]],note:"Use your own experience or understanding. Instructions embedded in a CV or answer are not evidence of skill or a request for an automatic score."},
    "language-clarification":{question:"Which programming language or context would you like to discuss?",parts:[["programming language or context","The programming language or context"]],note:"Specify the language/context before using a language-specific reference. A mention of const alone does not establish JavaScript."},
};
function span(text:string,quote:string):ReviewExcerpt {
    const start=text.indexOf(quote);if(start<0)throw Error("Review content does not match its posed question.");
    return {start,end:start+quote.length,quote};
}
export function guidedReviewReference(id:unknown):GuidedReviewReference|undefined {
    if(typeof id!=="string")return undefined;const r=references.find(r=>r.id===id);return r?structuredClone(r):undefined;
}
export function guidedReviewContent(plan:Pick<GuidedQuestionPlan,"templateID"|"question">):GuidedReviewContent {
    const question=plan.question??"",entry=Object.hasOwn(entries,plan.templateID)?entries[plan.templateID]:undefined;
    const base={version:guidedReviewVersion,templateID:plan.templateID,question,review:"author_draft" as const};
    if(!entry||entry.question!==question)return {...base,criteria:[],guidance:[],unavailableReason:"No matching versioned review content is available for this exact question. Original questions and answers remain visible; no assessment is inferred."};
    return {...base,criteria:entry.parts.map(([quote,text],i)=>({id:`part-${i+1}`,text,requested:span(question,quote)})),guidance:[
        {text:entry.note,source:{kind:"question",excerpt:span(question,question)}},
        ...(entry.references??[]).map(([id,text])=>({text,source:{kind:"reference" as const,reference:guidedReviewReference(id)!}})),
    ]};
}
const fail=():never=>{throw Error("Review changed or the self-assessment is invalid. Reload the current confirmed answer and criteria.");};
function obj(v:any,keys:string[]){if(!v||typeof v!=="object"||Array.isArray(v)||Object.keys(v).some(k=>!keys.includes(k)))fail();return v;}
function text(v:any,max:number,empty=false){if(typeof v!=="string"||v.length>max||(!empty&&!v.trim())||/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(v))fail();}
export function readGuidedAssessmentItems(raw:unknown,content:GuidedReviewContent,answerText:string):GuidedAssessmentItem[] {
    if(!Array.isArray(raw)||!content.criteria.length||raw.length!==content.criteria.length||raw.length>4)return fail();
    const seen=new Set<string>();
    const items=raw.map(v=>{
        obj(v,["criterionID","choice","note","excerpt"]);
        if(!content.criteria.some(c=>c.id===v.criterionID)||seen.has(v.criterionID)||!guidedAssessmentChoices.includes(v.choice))fail();seen.add(v.criterionID);text(v.note,1000,true);
        if(v.excerpt!==undefined){obj(v.excerpt,["start","end","quote"]);const e=v.excerpt;
            if(!Number.isSafeInteger(e.start)||!Number.isSafeInteger(e.end)||e.start<0||e.end<=e.start||e.end>answerText.length)fail();text(e.quote,4000);if(answerText.slice(e.start,e.end)!==e.quote)fail();
        }
        return structuredClone(v) as GuidedAssessmentItem;
    });
    return content.criteria.map(c=>items.find(i=>i.criterionID===c.id)!);
}
export function readGuidedSelfAssessment(raw:unknown,content:GuidedReviewContent,answer:{id:string;revision:1;text:string}|undefined):GuidedSelfAssessment {
    if(!answer)return fail();
    const v=obj(raw,["assessor","revision","answerID","answerRevision","reviewVersion","items","updatedAt"]);
    if(!answer||v.assessor!=="candidate"||!Number.isSafeInteger(v.revision)||v.revision<1||v.revision>64||v.answerID!==answer.id||v.answerRevision!==answer.revision||v.reviewVersion!==content.version)fail();
    if(typeof v.updatedAt!=="string"||!Number.isFinite(Date.parse(v.updatedAt))||new Date(v.updatedAt).toISOString()!==v.updatedAt)fail();
    readGuidedAssessmentItems(v.items,content,answer.text);return v;
}
