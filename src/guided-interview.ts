import {guidedVoicePreview,type GuidedVoiceBinding,type GuidedVoiceTarget,type VoicePurpose} from "./guided-voice-types";
import {randomUUID} from "node:crypto";
import type {PracticeFact} from "./practice";
import type {ResumeBinding,ResumeImportResult,ResumeOrigin} from "./resume-import-types";
import {planGuidedQuestion,guidedPlannerToken,canPublishGuidedQuestion} from "./guided-question-planner";
import type {GuidedPlannerContext,GuidedQuestionPlan} from "./guided-question-types";
import {proposeGuidedFacts} from "./guided-profile";
export {proposeGuidedFacts} from "./guided-profile";
export const guidedDurationMs=15*60*1000;
export const guidedLimits={turns:24,facts:20,draft:16000,answer:4000,source:30000} as const;
export interface GuidedSuggestion {id:string;kind:PracticeFact["kind"];text:string;start:number;end:number;quote:string}
export interface GuidedProfileReview {role:"software-engineer";level:"unspecified"|"junior"|"mid"|"senior";entries:{id:string;included:boolean;kind:PracticeFact["kind"];text:string}[];manual:{kind:PracticeFact["kind"];text:string}[]}
export interface GuidedTurn {id:string;factID:string;depth:number;plan:GuidedQuestionPlan;workingText:string;draftSequence:number;confirmed?:{id:string;revision:1;text:string};skipped:boolean}
export interface GuidedSession {id:string;revision:number;phase:"active"|"paused"|"ended"|"stopped"|"expired";reason:string;durationMs:number;remainingMs:number;facts:PracticeFact[];role:"software-engineer";level:GuidedProfileReview["level"];turns:GuidedTurn[];askedKeys:string[];deadlineMs:number}
export interface GuidedState {version:number;epoch:number;setup:{revision:number;confirmed:boolean;role:"software-engineer";level:GuidedProfileReview["level"];facts:PracticeFact[];origin?:ResumeOrigin};session?:GuidedSession;message:string}
export interface GuidedCommand {epoch:number;setupRevision:number;sessionID?:string;sessionRevision?:number;turnID?:string;action:Record<string,unknown>&{type:string}}
export interface GuidedAPI {getState():Promise<GuidedState>;act(command:GuidedCommand):Promise<GuidedState>;confirmPasted(binding:ResumeBinding,text:string,review:GuidedProfileReview):Promise<GuidedState>;subscribe(callback:(state:GuidedState)=>void):()=>void}
const initial=():GuidedState=>({version:0,epoch:0,setup:{revision:0,confirmed:false,role:"software-engineer",level:"unspecified",facts:[]},message:"Confirm a CV profile, then explicitly Start a text interview."});

const num=(v:unknown,min=0):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=min;
function str(v:unknown,max:number,empty=false):string{if(typeof v!=="string"||v.length>max||(!empty&&!v.trim())||/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(v))throw Error(`Use ${empty?"text":"nonempty text"} within ${max} characters.`);return v;}
function kind(v:unknown):PracticeFact["kind"]{if(!["project","role","skill"].includes(v as string))throw Error("Choose Project, Role or Skill.");return v as PracticeFact["kind"];}

function profileFacts(source:string,review:GuidedProfileReview,origin?:ResumeOrigin):PracticeFact[]{
 str(source,guidedLimits.source,true);
 if(!review||review.role!=="software-engineer"||!["unspecified","junior","mid","senior"].includes(review.level)||!Array.isArray(review.entries)||review.entries.length>20||!Array.isArray(review.manual)||review.manual.length>20)throw Error("Review the supported role, level and selected facts.");
 const suggestions=proposeGuidedFacts(source),facts:PracticeFact[]=[],seen=new Set<string>();
 for(const row of review.entries){
  if(!row||typeof row.included!=="boolean"||typeof row.id!=="string"||seen.has(row.id))throw Error("Select each proposed fact once.");seen.add(row.id);
  const s=suggestions.find(s=>s.id===row.id);if(!s)throw Error("The source changed. Review the current excerpts.");
  if(row.included)facts.push({id:`fact-${facts.length+1}`,kind:kind(row.kind),text:str(row.text,500),included:true,confirmed:true,revision:1,source:{start:s.start,end:s.end,quote:s.quote,resumeRevision:1,...(origin?{origin:structuredClone(origin)}:{})},sourceText:s.quote});
 }
 for(const row of review.manual)facts.push({id:`fact-${facts.length+1}`,kind:kind(row.kind),text:str(row.text,500),included:true,confirmed:true,revision:1});
 if(!facts.length||facts.length>guidedLimits.facts)throw Error("Confirm between 1 and 20 facts. Uncheck unwanted suggestions or add a fact manually.");
 return facts;
}
export class GuidedInterviewController {
 private state=initial();private lastClock=-Infinity;
 constructor(private changed:(state:GuidedState)=>void=()=>{},private canStart:()=>boolean=()=>true,private now:()=>number=()=>performance.now()){}
 private clock(){const t=this.now();if(!Number.isFinite(t)||t<this.lastClock)throw Error("Guided interview requires a monotonic clock.");this.lastClock=t;return t;}
 get ownsSession(){return ["active","paused"].includes(this.state.session?.phase??"");}
 get hasSession(){return !!this.state.session;}
 private commit(next:GuidedState){next.version=this.state.version+1;this.state=next;this.changed(structuredClone(next));return structuredClone(next);}
 snapshot(){this.tick();return structuredClone(this.state);}
 binding():ResumeBinding{return {epoch:this.state.epoch,profileRevision:this.state.setup.revision};}
 tick(){
  if(this.state.session?.phase!=="active")return;
  const t=this.clock(),s=this.state.session,remaining=Math.max(0,s.deadlineMs-t);
  if(remaining===s.remainingMs)return;
  const next=structuredClone(this.state);next.session!.remainingMs=remaining;
  if(!remaining){next.session!.phase="expired";next.session!.reason="time_limit";next.session!.revision++;next.epoch++;next.message="The 15-minute limit was reached. Accepted answers and unsubmitted draft are frozen.";}
  this.commit(next);
 }
 private validateBinding(binding:ResumeBinding){if(!binding||binding.epoch!==this.state.epoch||binding.profileRevision!==this.state.setup.revision)throw Error("Guided setup changed. Review it again.");if(this.state.session)throw Error("Clear the completed interview before changing its profile.");}
 confirmSource(result:ResumeImportResult|{text:string},binding:ResumeBinding,review:GuidedProfileReview){
  this.tick();this.validateBinding(binding);if(!this.canStart())throw Error("Stop competing sessions and setup before confirming guided setup.");
  const origin="origin" in result?result.origin:undefined,facts=profileFacts(result.text,review,origin);
  if(origin&&(!["pdf","txt"].includes(origin.kind)||typeof origin.name!=="string"||!origin.name||origin.name.length>255||!num(origin.bytes,1)||origin.bytes>10*1024*1024||typeof origin.sha256!=="string"||!/^[a-f0-9]{64}$/.test(origin.sha256)||origin.parser!==(origin.kind==="pdf"?"PDFKit":"UTF-8")||(origin.kind==="pdf"&&(!num(origin.pages,1)||(origin.pages??0)>20))))throw Error("Invalid imported resume metadata.");
  if(origin){ // Reuse the planner's strict fact/provenance boundary before committing.
   const c=this.context({id:"validation",revision:0,phase:"active",reason:"",durationMs:guidedDurationMs,remainingMs:guidedDurationMs,facts,role:review.role,level:review.level,turns:[],askedKeys:[],deadlineMs:this.clock()+guidedDurationMs},facts[0],"validation");guidedPlannerToken(c);
  }
  const next=structuredClone(this.state);next.setup={revision:next.setup.revision+1,confirmed:true,role:review.role,level:review.level,facts,...(origin?{origin:structuredClone(origin)}:{})};next.epoch++;next.message="Selected facts confirmed by you. Start begins a 15-minute text-only interview; no microphone opens.";return this.commit(next);
 }
 private context(s:GuidedSession,fact:PracticeFact,turnID:string,answer?:GuidedPlannerContext["answer"],owner=this.state):GuidedPlannerContext{
  return {sessionID:s.id,epoch:owner.epoch,revision:s.revision,profileRevision:owner.setup.revision,turnID,attemptID:turnID,phase:"thinking",deadlineMs:s.deadlineMs,role:s.role,facts:[structuredClone(fact)],askedKeys:[...s.askedKeys],...(answer?{answer}: {})};
 }
 private pose(next:GuidedState,fact:PracticeFact,depth:number,answer?:GuidedPlannerContext["answer"]):boolean{
  const s=next.session!;if(s.turns.length>=guidedLimits.turns)return false;
  const id=randomUUID(),context=this.context(s,fact,id,answer,next),request={token:guidedPlannerToken(context),mode:answer?"follow_up" as const:"opening" as const,factID:fact.id};
  const proposal=planGuidedQuestion(context,request,this.clock());
  // No await: validate, claim and publish form one main-process transaction.
  if(proposal.reason==="opening_intents_exhausted"||!canPublishGuidedQuestion(proposal,context,this.clock())||s.askedKeys.includes(proposal.key))return false;
  s.askedKeys.push(proposal.key);s.turns.push({id,factID:fact.id,depth,plan:structuredClone(proposal),workingText:"",draftSequence:0,skipped:false});return true;
 }
 private nextQuestion(next:GuidedState,previous?:GuidedTurn){
  const s=next.session!;
  if(this.clock()>=s.deadlineMs){s.remainingMs=0;s.phase="expired";s.reason="time_limit";next.epoch++;next.message="The 15-minute limit was reached. Accepted wording is frozen.";return;}
  if(previous?.confirmed&&previous.depth===0){const fact=s.facts.find(f=>f.id===previous.factID)!;
   if(this.pose(next,fact,1,{id:previous.confirmed.id,revision:1,text:previous.confirmed.text,source:"typed",status:"confirmed",unfinished:false}))return;
  }
  for(const fact of s.facts)if(this.pose(next,fact,0))return;
  if(this.clock()>=s.deadlineMs){s.phase="expired";s.reason="time_limit";s.remainingMs=0;next.epoch++;next.message="The 15-minute limit was reached. Accepted wording is frozen.";return;}
  s.phase="ended";s.reason=s.turns.length>=guidedLimits.turns?"turn_limit":"questions_exhausted";next.epoch++;next.message="All available questions have been used. This finite draft bank can finish before 15 minutes.";
 }
 /** Resolve only the current, main-owned question; never accept text from IPC. */
 playbackTarget(raw:GuidedVoiceBinding,purpose:VoicePurpose):GuidedVoiceTarget {
  this.tick();const state=this.state,s=state.session,turn=s?.turns.at(-1);
  const binding:GuidedVoiceBinding={epoch:state.epoch,setupRevision:state.setup.revision,sessionID:s?.id,sessionRevision:s?.revision,turnID:turn?.id};
  if(!raw||raw.epoch!==binding.epoch||raw.setupRevision!==binding.setupRevision||raw.sessionID!==binding.sessionID||raw.sessionRevision!==binding.sessionRevision||raw.turnID!==binding.turnID)throw Error("Playback belongs to an older profile, session or question.");
  if(purpose==="preview"){
   if(s)throw Error("Preview a voice before starting an interview. Play question reads the active prompt.");
   return {binding,text:guidedVoicePreview,purpose};
  }
  if(purpose!=="question"||s?.phase!=="active"||!turn||turn.confirmed||turn.skipped||!turn.plan.question||s.askedKeys.at(-1)!==turn.plan.key)throw Error("Only the active displayed question can be played. Resume explicitly if paused.");
  const fact=s.facts.find(f=>f.id===turn.factID);if(!fact)throw Error("Question evidence is unavailable.");
  const previous=s.turns.at(-2),confirmed=turn.depth===1?previous?.confirmed:undefined;
  if(turn.depth===1&&(!confirmed||previous?.factID!==turn.factID))throw Error("Follow-up evidence is unavailable.");
  const context=this.context({...s,askedKeys:s.askedKeys.slice(0,-1)},fact,turn.id,confirmed?{id:confirmed.id,revision:1,text:confirmed.text,source:"typed",status:"confirmed",unfinished:false}:undefined);
  const request={...turn.plan.request,token:guidedPlannerToken(context)},proposal=planGuidedQuestion(context,request,this.clock());
  const content=(p:GuidedQuestionPlan)=>{const {id,request,...rest}=p;return JSON.stringify(rest);};
  if(!canPublishGuidedQuestion(proposal,context,this.clock())||content(proposal)!==content(turn.plan))throw Error("Question evidence changed. Playback was refused; use the displayed wording.");
  return {binding,text:turn.plan.question,purpose};
 }
 stop(reason="Stopped explicitly. Accepted wording is frozen."){
  this.tick();const next=structuredClone(this.state);next.epoch++;
  if(next.session&&["active","paused"].includes(next.session.phase)){next.session.phase="stopped";next.session.reason="interrupted_or_stopped";next.session.revision++;next.message=reason;}
  return this.commit(next);
 }
 act(raw:unknown):GuidedState{
  this.tick();const command=raw as GuidedCommand;
  if(!command||!num(command.epoch)||command.epoch!==this.state.epoch||command.setupRevision!==this.state.setup.revision||!command.action||typeof command.action!=="object"||Array.isArray(command.action))throw Error("Guided interview changed or stopped. Review the current state.");
  const next=structuredClone(this.state),a=command.action,s=next.session,turn=s?.turns.at(-1);
  const target=()=>{if(!s||command.sessionID!==s.id||command.sessionRevision!==s.revision||command.turnID!==turn?.id)throw Error("This action belongs to an older session or question.");return s;};
  const active=()=>{const session=target();if(session.phase!=="active")throw Error("Resume the paused interview before editing an answer.");return session;};
  switch(a.type){
   case "start":{
    if(s||!next.setup.confirmed||!next.setup.facts.length)throw Error("Confirm a profile and clear the previous summary before Start.");
    if(!this.canStart())throw Error("Stop other sessions, imports, playback or setup before Start.");
    const t=this.clock();next.epoch++;next.session={id:randomUUID(),revision:1,phase:"active",reason:"",durationMs:guidedDurationMs,remainingMs:guidedDurationMs,deadlineMs:t+guidedDurationMs,facts:structuredClone(next.setup.facts),role:next.setup.role,level:next.setup.level,turns:[],askedKeys:[]};
    next.message="Text interview started. Type your answer, then confirm and continue.";this.nextQuestion(next);break;
   }
   case "draft":{
    active();if(!turn||turn.confirmed||turn.skipped||!num(a.sequence,1)||a.sequence<=turn.draftSequence)throw Error("This draft is no longer current.");turn.workingText=str(a.text,guidedLimits.draft,true);turn.draftSequence=a.sequence;break;
   }
   case "submit":{
    active();if(!turn||turn.confirmed||turn.skipped)throw Error("This question was already completed.");
    const value=str(a.text,guidedLimits.answer);turn.workingText=value;turn.confirmed={id:randomUUID(),revision:1,text:value};s!.revision++;next.message="Your wording was confirmed. No correctness score was generated.";this.nextQuestion(next,turn);break;
   }
   case "skip":active();if(!turn||turn.confirmed||turn.skipped)throw Error("This question was already completed.");turn.skipped=true;s!.revision++;this.nextQuestion(next);break;
   case "pause":active();s!.phase="paused";s!.revision++;next.epoch++;next.message="Paused. The timer and answer editing are frozen; Resume is explicit.";break;
   case "resume":{
    target();if(s!.phase!=="paused"||!this.canStart())throw Error("Only a paused interview can resume after competing operations stop.");
    s!.phase="active";s!.deadlineMs=this.clock()+s!.remainingMs;s!.revision++;next.epoch++;next.message="Resumed with the same question and accepted draft.";break;
   }
   case "end":target();if(!["active","paused"].includes(s!.phase))throw Error("This interview is already terminal.");s!.phase="ended";s!.reason="candidate_ended";s!.revision++;next.epoch++;next.message="Interview ended. Review exact confirmed answers and unsubmitted drafts below.";break;
   case "reset-session":if(this.ownsSession)throw Error("End or Stop the interview before clearing its summary.");delete next.session;next.epoch++;next.message="Previous summary cleared from memory. Confirmed profile retained.";break;
   case "clear":if(this.ownsSession)throw Error("End or Stop the interview before clearing it.");next.setup={...initial().setup,revision:next.setup.revision+1};delete next.session;next.epoch++;next.message="Guided profile and session cleared from memory. Original files and existing histories are untouched.";break;
   default:throw Error("Unknown guided interview action.");
  }
  return this.commit(next);
 }
}
