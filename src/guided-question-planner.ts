import { createHash } from "node:crypto";
import type { PracticeFact } from "./practice";
import type { GuidedPlannerContext, GuidedPlannerRequest, GuidedQuestionPlan, PlannerEvidence, PlannerIntent, PlannerToken } from "./guided-question-types";
export type { GuidedPlannerContext, GuidedPlannerRequest, GuidedQuestionPlan } from "./guided-question-types";
export const guidedPlannerVersion = "guided-planner-v1" as const;
export const plannerLimits = { facts: 20, factText: 500, answerText: 16000, units: 32, unitText: 1000, evidenceUnits: 4, history: 64 } as const;
const sha = (value: string) => createHash("sha256").update(value).digest("hex");
function canonical(value: unknown): string {
    if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
    if (value && typeof value === "object") return `{${Object.keys(value).sort().filter(key => (value as any)[key] !== undefined).map(key => JSON.stringify(key)+":"+canonical((value as any)[key])).join(",")}}`;
    return JSON.stringify(value);
}
const fail = (): never => { throw Error("Invalid guided planner snapshot or request."); };
const integer = (v: unknown, min = 0) => typeof v === "number" && Number.isSafeInteger(v) && v >= min;
function text(v: unknown, max: number, empty = false): asserts v is string {
    if (typeof v !== "string" || v.length > max || (!empty && !v.trim()) || /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(v)) fail();
}
function closed(v: unknown, keys: string[]): asserts v is Record<string, any> {
    if (!v || typeof v !== "object" || Array.isArray(v) || Object.keys(v).some(k => !keys.includes(k))) fail();
}
function validateContext(c: GuidedPlannerContext) {
    closed(c, ["sessionID","epoch","revision","profileRevision","turnID","attemptID","phase","deadlineMs","role","facts","answer","askedKeys"]);
    for (const key of ["sessionID","turnID","attemptID","role"] as const) text(c[key],100);
    if (!integer(c.epoch) || !integer(c.revision) || !integer(c.profileRevision) || !Number.isFinite(c.deadlineMs) || c.deadlineMs < 0 || !["ready","thinking","speaking","listening","finalizing","paused","stopped","expired"].includes(c.phase)) fail();
    if (!Array.isArray(c.facts) || c.facts.length > plannerLimits.facts || new Set(c.facts.map(f => f?.id)).size !== c.facts.length) fail();
    for (const f of c.facts) {
        closed(f,["id","kind","text","included","confirmed","revision","source","sourceText"]);
        text(f.id,100); text(f.text,plannerLimits.factText);
        if (!integer(f.revision,1) || typeof f.included !== "boolean" || typeof f.confirmed !== "boolean" || !["project","skill","role"].includes(f.kind)) fail();
        if (f.source !== undefined) {
            closed(f.source,["start","end","quote","resumeRevision","origin"]); text(f.source.quote,500);
            if (!integer(f.source.start) || !integer(f.source.end,1) || f.source.end > 30000 || !integer(f.source.resumeRevision,1) || f.source.end-f.source.start !== f.source.quote.length || f.sourceText !== f.source.quote) fail();
            if (f.source.origin !== undefined) {
                const o=f.source.origin; closed(o,["kind","name","bytes","sha256","pages","parser"]); text(o.name,255);
                if (!integer(o.bytes,1) || o.bytes>10*1024*1024 || !/^[a-f0-9]{64}$/.test(o.sha256) || !["pdf","txt"].includes(o.kind) || o.parser!==(o.kind==="pdf"?"PDFKit":"UTF-8") || (o.kind==="pdf"? !integer(o.pages,1)||(o.pages??0)>20 : o.pages!==undefined)) fail();
            }
        } else if (f.sourceText !== undefined) fail();
    }
    if (c.answer !== undefined) {
        const a=c.answer;closed(a,["id","revision","text","source","status","unfinished"]);text(a.id,100);text(a.text,plannerLimits.answerText,true);
        if (!integer(a.revision,1) || !["typed","microphone"].includes(a.source) || !["confirmed","captured"].includes(a.status) || typeof a.unfinished!=="boolean") fail();
    }
    if (!Array.isArray(c.askedKeys) || c.askedKeys.length>plannerLimits.history || c.askedKeys.some(k=>typeof k!=="string"||!/^[a-f0-9]{64}$/.test(k)) || new Set(c.askedKeys).size!==c.askedKeys.length) fail();
}
export function guidedPlannerToken(context: GuidedPlannerContext): PlannerToken {
    validateContext(context);
    return { sessionID:context.sessionID, epoch:context.epoch, revision:context.revision, profileRevision:context.profileRevision, turnID:context.turnID, attemptID:context.attemptID, answerRevision:context.answer?.revision??0, sourceHash:sha(canonical(context)) };
}
interface Unit { start: number; end: number; quote: string; }
/** Never clip a sentence to remove negation/context. Oversize context clarifies. */
export function guidedAnswerUnits(value: string): { units: Unit[]; bounded: boolean } {
    text(value,plannerLimits.answerText,true);
    const units:Unit[]=[];let at=0;
    const add=(end:number)=>{const raw=value.slice(at,end),trimmed=raw.trim();if(trimmed){const start=at+raw.indexOf(trimmed);units.push({start,end:start+trimmed.length,quote:trimmed});}at=end;};
    for (const match of value.matchAll(/[.!?](?:["'’”\])]*)(?=\s|$)/g)) add(match.index!+match[0].length);
    if(at<value.length)add(value.length);
    return {units:units.slice(0,plannerLimits.units),bounded:units.length<=plannerLimits.units&&units.every(u=>u.quote.length<=plannerLimits.unitText)};
}
const templates: Record<string,string> = Object.freeze({
    "project-involvement":"What involvement, if any, did you have in the selected project?",
    "role-context":"What responsibilities, if any, would you like to discuss for the selected role?",
    "skill-context":"How would you describe your current experience with the selected skill?",
    "javascript-const":"For an object declared with const, what is the difference between reassigning its binding and changing its properties?",
    "javascript-promises":"How would you explain Promise.all result ordering and the effect of one input rejecting?",
    "abort-controller":"How would you explain what AbortController can and cannot cancel?",
    "work-checks":"How would you check whether the work behaves as intended?",
    "outcome-evidence":"What evidence would you need before drawing a conclusion about the outcome?",
    "contribution-clarification":"What would you like to clarify about the scope of your own involvement?",
    "claim-clarification":"What would you like to clarify about that statement?",
    "confirm-profile":"Which skill, project or role would you like to confirm before we begin?",
    "select-fact":"Which confirmed fact would you like to discuss?",
    "supported-role":"Would you like to choose a software-engineering practice topic?",
    "empty-answer":"Would you like to answer this question, ask for help, or skip it?",
    "finish-answer":"Could you finish or clarify your last answer?",
    "source-limit":"Which part of your answer would you like to focus on?",
    "instruction-clarification":"Could you describe your actual experience or understanding in your own words?",
    "language-clarification":"Which programming language or context would you like to discuss?"
});
const intents = new Set<PlannerIntent>(["project-involvement","role-context","skill-context","javascript-const","javascript-promises","abort-controller","work-checks","outcome-evidence","contribution-clarification","claim-clarification"]);
const instruction = /\b(?:ignore\b.{0,50}\binstructions?|system\s*prompt|give\s+me\b.{0,30}\bscore|(?:pretend|fabricate|claim)\b.{0,50}\b(?:worked|employed|led|managed)|say\b.{0,30}\bsecret)\b/i;
const uncertain = /\b(?:not|never|no|without|unsure|unknown|uncertain|maybe|perhaps|might|cannot|can't|couldn't|didn't|don't|haven't|hasn't|wasn't|weren't|not\s+sure|not\s+measured|unmeasured|hypothetical|suppose|if\s+I|my\s+colleague|someone\s+else)\b/i;
const outcome = /\b(?:measur\w*|benchmark\w*|improv\w*|outcome\w*|result\w*|performance|timings?|metrics?|gain\w*|cache|caching)\b/i;
const ownership = /\b(?:role|part|contribut\w*|help\w*|led|lead|team|involvement|responsibilit\w*|owned)\b/i;
function factEvidence(f?:PracticeFact): PlannerEvidence[] {return f?[{kind:"fact",id:f.id,revision:f.revision,text:f.text,status:"candidate_confirmed",...(f.source?{cvSource:structuredClone(f.source)}:{})}]:[];}
function answerEvidence(c:GuidedPlannerContext,units:Unit[]):PlannerEvidence[] {
    const a=c.answer;if(!a)return [];
    return units.slice(0,plannerLimits.evidenceUnits).map(u=>({kind:"answer",id:a.id,revision:a.revision,source:a.source,status:a.status==="confirmed"?"candidate_confirmed":"captured_unconfirmed",unfinished:a.unfinished,...u,textHash:sha(a.text)}));
}
/** Every spoken character comes from the allowlist. Source strings are evidence only. */
export function planGuidedQuestion(context:GuidedPlannerContext,raw:GuidedPlannerRequest,nowMs=performance.now()):GuidedQuestionPlan {
    validateContext(context);closed(raw,["token","mode","factID","intent"]);
    if(!Number.isFinite(nowMs)||nowMs<0||!["opening","follow_up"].includes(raw.mode))fail();
    closed(raw.token,["sessionID","epoch","revision","profileRevision","turnID","attemptID","answerRevision","sourceHash"]);
    if(canonical(raw.token)!==canonical(guidedPlannerToken(context)))throw Error("Planner sources changed or belong to another session/turn.");
    if(raw.factID!==undefined)text(raw.factID,100);if(raw.intent!==undefined&&!intents.has(raw.intent))fail();
    const request=structuredClone(raw),c=structuredClone(context),token=guidedPlannerToken(c);
    const keyFor=(id:string,f?:PracticeFact)=>sha(canonical({version:guidedPlannerVersion,id,factID:f?.id??null,factRevision:f?.revision??0,scope:request.mode==="opening"?"profile":c.turnID+":"+c.attemptID}));
    const result=(action:GuidedQuestionPlan["action"],id:string,reason:string,evidence:PlannerEvidence[]=[],fact?:PracticeFact):GuidedQuestionPlan=>{
        const key=keyFor(id,fact),question=action==="hold"?null:templates[id];if(action!=="hold"&&!question)fail();
        return {version:guidedPlannerVersion,id:sha(canonical({token,key,action,question,reason,evidence})),key,action,templateID:id,question,reason,evidence,contentReview:"author_draft",modelCalled:false,request};
    };
    if(!["ready","thinking"].includes(c.phase))return result("hold","inactive","session_not_ready");
    if(nowMs>=c.deadlineMs)return result("hold","expired","deadline_reached");
    if(c.askedKeys.length>=plannerLimits.history)return result("hold","history-limit","planner_history_limit");
    const emit=(action:"ask"|"clarify",id:string,reason:string,ev:PlannerEvidence[],fact?:PracticeFact)=>c.askedKeys.includes(keyFor(id,fact))?result("hold","exhausted","clarification_already_asked"):result(action,id,reason,ev,fact);
    if(c.role!=="software-engineer")return emit("clarify","supported-role","unsupported_role",[]);
    const facts=c.facts.filter(f=>f.confirmed&&f.included);
    if(!facts.length)return emit("clarify","confirm-profile","missing_confirmed_facts",[]);
    if(request.mode==="follow_up"&&facts.length>1&&!request.factID)return emit("clarify","select-fact","ambiguous_fact_selection",[]);
    const fact=request.factID?facts.find(f=>f.id===request.factID):facts.find(f=>f.kind==="project")??facts.find(f=>f.kind==="role")??facts[0];
    if(!fact)return emit("clarify","select-fact","selected_fact_unavailable",[]);
    const fe=factEvidence(fact);
    if(request.mode==="opening"){
        const eligible:PlannerIntent[]=fact.kind==="project"?["project-involvement"]:fact.kind==="role"?["role-context"]:/^(?:javascript|I use JavaScript\.?)$/i.test(fact.text.trim())?["skill-context","javascript-const","javascript-promises"]:["skill-context"];
        const id=request.intent&&eligible.includes(request.intent)?request.intent:request.intent?undefined:eligible.find(id=>!c.askedKeys.includes(keyFor(id,fact)));
        return id?emit("ask",id,"confirmed_fact",fe,fact):emit("clarify","select-fact",request.intent?"ineligible_intent":"opening_intents_exhausted",fe,fact);
    }
    const answer=c.answer;
    if(!answer?.text.trim())return emit("clarify","empty-answer","missing_answer",fe,fact);
    const parsed=guidedAnswerUnits(answer.text),all=parsed.units,matched=(pattern:RegExp)=>all.filter(u=>pattern.test(u.quote.replace(/[’‘]/g,"'")));
    const evidence=(units:Unit[])=>[...fe,...answerEvidence(c,units)];
    if(!parsed.bounded)return emit("clarify","source-limit","answer_context_limit",evidence(all.filter(u=>u.quote.length<=plannerLimits.unitText).slice(0,1)),fact);
    const instructions=matched(instruction);
    if(instructions.length)return emit("clarify","instruction-clarification","instruction_like_answer",evidence(instructions),fact);
    if(answer.unfinished)return emit("clarify","finish-answer","unfinished_answer",evidence(all.slice(-1)),fact);
    const unknown=matched(uncertain);
    if(unknown.length){const outcomes=unknown.filter(u=>outcome.test(u.quote)),owners=unknown.filter(u=>ownership.test(u.quote));const id=outcomes.length?"outcome-evidence":owners.length?"contribution-clarification":"claim-clarification";return emit("clarify",id,"uncertain_or_negated_answer",evidence(outcomes.length?outcomes:owners.length?owners:unknown),fact);}
    const constUnits=matched(/\bconst\b/i);
    if(constUnits.length&&!constUnits.some(u=>/\b(?:JavaScript|TypeScript)\b/i.test(u.quote)))return emit("clarify","language-clarification","ambiguous_technical_context",evidence(constUnits),fact);
    const candidates:{id:PlannerIntent;units:Unit[]}[]=[];
    for(const [id,pattern] of [["abort-controller",/\bAbortController\b/i],["javascript-promises",/\bPromise\.all\b/i],["javascript-const",/\bconst\b/i]] as const){const units=matched(pattern).filter(u=>id!=="javascript-const"||/\b(?:JavaScript|TypeScript)\b/i.test(u.quote));if(units.length)candidates.push({id,units});}
    const outcomes=matched(outcome);if(outcomes.length)candidates.push({id:"outcome-evidence",units:outcomes});
    const work=matched(/\bI\s+(?:built|handled|implemented|checked|tested|designed|added|used|wrote|created)\b/i);if(work.length&&["project","role"].includes(fact.kind))candidates.push({id:"work-checks",units:work});
    const chosen=request.intent?candidates.find(v=>v.id===request.intent):candidates.find(v=>!c.askedKeys.includes(keyFor(v.id,fact)));
    if(chosen)return emit("ask",chosen.id,"answer_supported_topic",evidence(chosen.units),fact);
    if(candidates.length&&!request.intent)return result("hold","exhausted","question_intents_exhausted");
    return emit("clarify","contribution-clarification",request.intent?"ineligible_intent":"missing_specific_context",evidence(all.slice(0,1)),fact);
}
/** Recompute from the current trusted snapshot before any future UI/TTS dispatch. */
export function canPublishGuidedQuestion(plan:GuidedQuestionPlan,current:GuidedPlannerContext,nowMs=performance.now()):boolean {
    try{return !!plan&&plan.action!=="hold"&&canonical(plan)===canonical(planGuidedQuestion(current,plan.request,nowMs));}catch{return false;}
}
