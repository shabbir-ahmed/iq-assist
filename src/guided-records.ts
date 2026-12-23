import {guidedReviewContent,readGuidedSelfAssessment} from "./guided-review";
import {createHash} from "node:crypto";
import type {GuidedSession} from "./guided-interview";
import {practiceRecordID,validateSavedFact} from "./practice-records";
import {readTranscriptSegment} from "./transcript";

export const guidedStorageLimits={sessions:500,snapshotBytes:8*1024*1024,journalBytes:32*1024*1024} as const;
export interface GuidedArchive {schemaVersion:1|2;type:"guided-session";id:string;sequence:number;startedAt:string;updatedAt:string;status:GuidedSession["phase"]|"interrupted";retention:{saveSession:true};session:GuidedSession;recovered?:boolean;reason?:string}
export interface GuidedArchiveSummary {id:string;startedAt:string;updatedAt:string;status:GuidedArchive["status"];questions:number;attempts:number;reason?:string}
export interface GuidedLibrary {sessions:GuidedArchiveSummary[];issues:{id:string;message:string}[];warning?:string}
export interface GuidedStorageStatus {version:number;directory:string;busy:boolean;pending:boolean;error?:string;activeSessionID?:string;currentSessionID?:string;sessionSaveState?:"pending"|"saved"|"error"|"deleted"}
export interface GuidedDeletePlan {token:string;id:string;message:string}
export interface GuidedHistoryAPI {status():Promise<GuidedStorageStatus>;subscribe(callback:(state:GuidedStorageStatus)=>void):()=>void;list():Promise<GuidedLibrary>;session(id:string):Promise<GuidedArchive>;planDelete(id:string):Promise<GuidedDeletePlan>;remove(token:string):Promise<void>;openFolder():Promise<void>}
const bad=():never=>{throw Error("The saved Guided record is invalid or incompatible. Its file is retained.");};
function obj(v:any,keys:string[]){if(!v||typeof v!=="object"||Array.isArray(v)||Object.keys(v).some(k=>!keys.includes(k)))bad();return v;}
function text(v:any,max:number,empty=false){if(typeof v!=="string"||v.length>max||(!empty&&!v.trim())||/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(v))bad();}
function num(v:any,max=Number.MAX_SAFE_INTEGER){if(!Number.isSafeInteger(v)||v<0||v>max)bad();}
function finite(v:any,max=Number.MAX_SAFE_INTEGER){if(typeof v!=="number"||!Number.isFinite(v)||v<0||v>max)bad();}
function bool(v:any){if(typeof v!=="boolean")bad();}
function date(v:any){if(typeof v!=="string"||!Number.isFinite(Date.parse(v))||new Date(v).toISOString()!==v)bad();}
function arr(v:any,max:number):any[]{if(!Array.isArray(v)||v.length>max)bad();return v;}
function unique(v:any[],key:(v:any)=>unknown){if(new Set(v.map(key)).size!==v.length)bad();}
function hash(v:any){if(typeof v!=="string"||!/^[a-f0-9]{64}$/.test(v))bad();}
const same=(a:unknown,b:unknown):boolean=>{
 if(a===b)return true;if(!a||!b||typeof a!=="object"||typeof b!=="object")return false;
 const ak=Object.keys(a).filter(k=>(a as any)[k]!==undefined).sort(),bk=Object.keys(b).filter(k=>(b as any)[k]!==undefined).sort();
 return JSON.stringify(ak)===JSON.stringify(bk)&&ak.every(k=>same((a as any)[k],(b as any)[k]));
};
function speech(t:any){
 obj(t,["generation","source","status","recognitionMode","segments","originalText","unfinished","truncated","message"]);num(t.generation);if(!t.generation||t.source!=="microphone"||t.recognitionMode!=="accurate"||!["starting","recording","finishing","finished","stopped","error","limit"].includes(t.status))bad();
 bool(t.unfinished);bool(t.truncated);text(t.message,2000,true);text(t.originalText,16000,true);const segments=arr(t.segments,200);unique(segments,s=>s.id);
 for(const s of segments){obj(s,["id","startMs","endMs","text","final","recognition"]);text(s.text,16384);bool(s.final);finite(s.startMs);finite(s.endMs);if(s.endMs<=s.startMs||s.id!==String(s.startMs)||s.text!==s.text.trim())bad();readTranscriptSegment(s);}
 if(t.originalText!==segments.map(s=>s.text).join(" "))bad();
}
function draft(t:any){
 num(t.answerRevision,3);text(t.workingText,16000,true);if(!["answer","review"].includes(t.stage))bad();if(t.original!==undefined)text(t.original,16000,true);if(t.speech!==undefined){speech(t.speech);if(t.original!==undefined&&t.original!==t.speech.originalText)bad();}
}
export function validateGuidedSession(raw:unknown):GuidedSession{
 const s=obj(raw,["id","revision","phase","reason","durationMs","remainingMs","facts","role","level","turns","askedKeys","deadlineMs"]);
 if(!practiceRecordID(s.id)||!["active","paused","ended","stopped","expired"].includes(s.phase)||s.role!=="software-engineer"||!["unspecified","junior","mid","senior"].includes(s.level)||s.durationMs!==900000)bad();
 num(s.revision);if(!s.revision)bad();text(s.reason,2000,true);finite(s.remainingMs,900000);finite(s.deadlineMs);
 const facts=arr(s.facts,20);if(!facts.length)bad();facts.forEach(validateSavedFact);unique(facts,f=>f.id);
 const turns=arr(s.turns,24),keys=arr(s.askedKeys,24);if(!turns.length||keys.length!==turns.length)bad();keys.forEach(hash);unique(keys,k=>k);unique(turns,t=>t.id);
 for(const [i,t] of turns.entries()){
  obj(t,["id","factID","depth","plan","workingText","draftSequence","confirmed","skipped","answerRevision","stage","original","speech","previousAnswers","reviewContent","selfAssessment"]);
  if(!practiceRecordID(t.id))bad();const fact=facts.find(f=>f.id===t.factID);if(!fact)bad();num(t.depth,1);num(t.draftSequence);bool(t.skipped);draft(t);
  const earlier=arr(t.previousAnswers,3);if(earlier.length!==t.answerRevision)bad();for(const [j,a] of earlier.entries()){obj(a,["answerRevision","workingText","original","speech","stage"]);draft(a);if(a.answerRevision!==j||["starting","recording","finishing"].includes(a.speech?.status))bad();}
  if(t.confirmed!==undefined){const c=obj(t.confirmed,["id","revision","text","source"]);if(!practiceRecordID(c.id)||c.revision!==1||t.skipped||!["typed","microphone"].includes(c.source))bad();text(c.text,4000);if(c.text!==t.workingText||t.original===undefined||(c.source==="microphone")!==!!t.speech?.segments.length)bad();}
  const p=obj(t.plan,["version","id","key","action","templateID","question","reason","evidence","contentReview","modelCalled","request"]);
  if(p.version!=="guided-planner-v1"||p.contentReview!=="author_draft"||p.modelCalled!==false||!["ask","clarify"].includes(p.action)||p.key!==keys[i])bad();text(p.id,100);hash(p.key);text(p.templateID,100);text(p.question,4000);text(p.reason,2000);
  const req=obj(p.request,["token","mode","factID","intent"]),tok=obj(req.token,["sessionID","epoch","revision","profileRevision","turnID","attemptID","answerRevision","sourceHash"]);
  if(tok.sessionID!==s.id||tok.turnID!==t.id||tok.attemptID!==t.id||req.factID!==fact.id||req.mode!==(t.depth?"follow_up":"opening"))bad();for(const k of ["epoch","revision","profileRevision","answerRevision"])num(tok[k]);hash(tok.sourceHash);if(req.intent!==undefined)text(req.intent,100);
  const ev=arr(p.evidence,5);if(!ev.length)bad();for(const e of ev){
   if(e?.kind==="fact"){obj(e,["kind","id","revision","text","status","cvSource"]);if(e.id!==fact.id||e.revision!==fact.revision||e.text!==fact.text||e.status!=="candidate_confirmed"||!same(e.cvSource,fact.source))bad();}
   else if(e?.kind==="answer"){
    obj(e,["kind","id","revision","source","status","unfinished","start","end","quote","textHash"]);const prev=turns[i-1],answer=prev?.confirmed;if(!t.depth||prev?.factID!==fact.id||!answer||e.id!==answer.id||e.revision!==1||e.source!==answer.source||e.status!=="candidate_confirmed"||e.unfinished!==false)bad();
    num(e.start,4000);num(e.end,4000);text(e.quote,4000);if(e.end<=e.start||answer.text.slice(e.start,e.end)!==e.quote||e.textHash!==createHash("sha256").update(answer.text).digest("hex"))bad();
   }else bad();
  }
  if(t.reviewContent!==undefined&&!same(t.reviewContent,guidedReviewContent(t.plan)))bad();
  if(t.selfAssessment!==undefined){if(!t.reviewContent||["active","paused"].includes(s.phase))bad();readGuidedSelfAssessment(t.selfAssessment,t.reviewContent,t.confirmed);}
 }
 return s;
}
export function readGuidedArchive(raw:unknown):GuidedArchive{
 const a=obj(raw,["schemaVersion","type","id","sequence","startedAt","updatedAt","status","retention","session"]);
 if(![1,2].includes(a.schemaVersion)||a.type!=="guided-session"||!practiceRecordID(a.id)||!["active","paused","ended","stopped","expired"].includes(a.status))bad();num(a.sequence);if(!a.sequence)bad();date(a.startedAt);date(a.updatedAt);if(a.updatedAt<a.startedAt)bad();obj(a.retention,["saveSession"]);if(a.retention.saveSession!==true)bad();validateGuidedSession(a.session);if(a.schemaVersion===1&&a.session.turns.some((t:any)=>t.reviewContent!==undefined||t.selfAssessment!==undefined))bad();if(a.schemaVersion===2&&a.session.turns.some((t:any)=>!t.reviewContent))bad();if(a.status!==a.session.phase)bad();return a;
}
/** Do not infer missing text or finality from an incomplete UTF-8 / JSON tail. */
export function replayGuidedJournal(input:Uint8Array):GuidedArchive{
 let last:GuidedArchive|undefined,recovered=false,at=0,count=0;
 while(at<input.length){const end=input.indexOf(10,at);if(end<0||++count>65536||end-at>guidedStorageLimits.snapshotBytes){recovered=true;break;}const line=input.subarray(at,end);at=end+1;if(!line.length)continue;
  try{const a=readGuidedArchive(JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(line)));if(last&&(a.id!==last.id||a.session.id!==last.session.id||a.sequence<=last.sequence||a.startedAt!==last.startedAt))bad();last=a;}catch{recovered=true;break;}
 }
 if(!last)bad();return recovered?{...last!,status:"interrupted",recovered:true,reason:"Recovered the last complete snapshot. Later wording or corrections may be missing."}:last!;
}
export function guidedArchiveSummary(a:GuidedArchive):GuidedArchiveSummary{return {id:a.id,startedAt:a.startedAt,updatedAt:a.updatedAt,status:a.status,questions:a.session.turns.length,attempts:a.session.turns.reduce((n,t)=>n+1+t.previousAnswers.length,0),reason:a.reason};}
