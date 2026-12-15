import {readTranscriptSegment} from "./transcript";
import { validPracticeSpan, type PracticeFact, type PracticeSession } from "./practice";
import type { ResumeBinding } from "./resume-import-types";
export const practiceStorageLimits = { profiles:500, sessions:500, profileBytes:128*1024, snapshotBytes:8*1024*1024, journalBytes:32*1024*1024 } as const;
export const practiceRecordID=(id:unknown):id is string=>typeof id==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id);
export interface RememberedProfile {schemaVersion:1;type:"practice-profile";id:string;createdAt:string;facts:PracticeFact[]}
export interface PracticeArchive {schemaVersion:1;type:"practice-session";id:string;sequence:number;startedAt:string;updatedAt:string;status:"active"|"stopped"|"completed"|"interrupted";profileID?:string;retention:{rememberProfile:boolean;saveSession:true};session:PracticeSession;recovered?:boolean;reason?:string}
export interface SavedProfileSummary {id:string;createdAt:string;factCount:number}
export interface PracticeArchiveSummary {id:string;startedAt:string;updatedAt:string;status:PracticeArchive["status"];profileID?:string;questions:number;attempts:number;reason?:string}
export interface PracticeLibrary {profiles:SavedProfileSummary[];sessions:PracticeArchiveSummary[];issues:{type:"profile"|"session";id:string;message:string}[];warning?:string}
export interface PracticeStorageStatus {version:number;directory:string;busy:boolean;pending:boolean;profileSaved?:boolean;profileDeleteRequested?:boolean;error?:string;activeSessionID?:string;activeProfileID?:string;currentSessionID?:string;currentProfileID?:string;sessionSaveState?:"pending"|"saved"|"error"|"deleted"}
export interface PracticeDeletePlan {token:string;kind:"profile"|"session";id:string;sessions:PracticeArchiveSummary[];canDeleteLinked:boolean;message:string}
export interface PracticeHistoryAPI {
 status():Promise<PracticeStorageStatus>;subscribe(callback:(state:PracticeStorageStatus)=>void):()=>void;
 list():Promise<PracticeLibrary>;session(id:string):Promise<PracticeArchive>;profile(id:string):Promise<RememberedProfile>;
 loadProfile(id:string,binding:ResumeBinding,replaceConfirmed:boolean):Promise<void>;
 planDelete(kind:"profile"|"session",id:string):Promise<PracticeDeletePlan>;
 remove(token:string,scope:"record"|"linked"):Promise<void>;openFolder():Promise<void>;
}
const bad=():never=>{throw Error("The saved Practice record is invalid or incompatible. Its file is retained.");};
function obj(v:any,keys:string[]){if(!v||typeof v!=="object"||Array.isArray(v)||Object.keys(v).some(k=>!keys.includes(k)))bad();return v;}
const text=(v:any,max:number,empty=true)=>{if(typeof v!=="string"||v.length>max||(!empty&&!v.trim()))bad();};
const num=(v:any,max=Number.MAX_SAFE_INTEGER)=>{if(!Number.isSafeInteger(v)||v<0||v>max)bad();};
const bool=(v:any)=>{if(typeof v!=="boolean")bad();};
const date=(v:any)=>{if(typeof v!=="string"||!Number.isFinite(Date.parse(v))||new Date(v).toISOString()!==v)bad();};
const arr=(v:any,max:number)=>{if(!Array.isArray(v)||v.length>max)bad();return v as any[];};
const unique=(v:any[],key:(x:any)=>string)=>{if(new Set(v.map(key)).size!==v.length)bad();};
function origin(v:any){obj(v,["kind","name","bytes","sha256","pages","parser"]);if(!["pdf","txt"].includes(v.kind)||v.parser!==(v.kind==="pdf"?"PDFKit":"UTF-8"))bad();text(v.name,255,false);num(v.bytes,10*1024*1024);if(!v.bytes||typeof v.sha256!=="string"||!/^[a-f0-9]{64}$/.test(v.sha256))bad();if(v.kind==="pdf"){num(v.pages,20);if(!v.pages)bad();}else if(v.pages!==undefined)bad();}
export function validateSavedFact(v:any){
 obj(v,["id","kind","text","included","confirmed","revision","source","sourceText"]);text(v.id,100,false);text(v.text,500,false);if(!["project","role","skill"].includes(v.kind)||v.confirmed!==true||v.included!==true)bad();num(v.revision);if(!v.revision)bad();
 if(v.source!==undefined){const s=obj(v.source,["start","end","quote","resumeRevision","origin"]);num(s.start,30000);num(s.end,30000);num(s.resumeRevision);text(s.quote,500,false);if(s.end<=s.start||s.end-s.start!==s.quote.length)bad();if(s.origin!==undefined)origin(s.origin);if(v.sourceText!==s.quote)bad();}else if(v.sourceText!==undefined)bad();
}
export function readRememberedProfile(raw:unknown):RememberedProfile{
 const p=obj(raw,["schemaVersion","type","id","createdAt","facts"]);if(p.schemaVersion!==1||p.type!=="practice-profile"||!practiceRecordID(p.id))bad();date(p.createdAt);const facts=arr(p.facts,20);if(!facts.length)bad();unique(facts,f=>f.id);facts.forEach(validateSavedFact);return p;
}
export function validatePracticeSession(raw:unknown):PracticeSession{
 const s=obj(raw,["id","phase","topic","questions","attempts","exhausted","message"]);text(s.id,100,false);if(!["active","stopped","completed"].includes(s.phase)||!["profile","general-js"].includes(s.topic))bad();bool(s.exhausted);text(s.message,2000);
 const qs=arr(s.questions,12),ats=arr(s.attempts,24);if(!qs.length||!ats.length)bad();unique(qs,q=>q.id);unique(ats,a=>a.id);
 for(const q of qs){obj(q,["id","key","templateID","bankVersion","profileRevision","text","parts","grounding","reference","help"]);for(const k of ["id","key","templateID","bankVersion"])text(q[k],255,false);num(q.profileRevision);text(q.text,4000,false);const parts=arr(q.parts,10);if(!parts.length)bad();unique(parts,p=>p.id);for(const p of parts){obj(p,["id","text"]);text(p.id,100,false);text(p.text,2000,false);}arr(q.grounding,20).forEach(validateSavedFact);
  const ref=obj(q.reference,["id","title","publisher","url","version","note","review"]);for(const k of ["id","title","publisher","version"])text(ref[k],1000,false);text(ref.note,4000);if(ref.review!=="author_draft")bad();if(ref.url!==undefined){text(ref.url,2000,false);if(!ref.url.startsWith("https://"))bad();}if(arr(q.help,4).length!==4)bad();q.help.forEach((h:any)=>text(h,4000));
 }
 for(const a of ats){obj(a,["id","questionID","stage","workingText","draftSequence","original","revisions","help","repeatAfterGuidance","speech"]);text(a.id,100,false);const q=qs.find(q=>q.id===a.questionID);if(!q||!["answer","review","guidance","complete","skipped"].includes(a.stage))bad();text(a.workingText,16000);num(a.draftSequence);bool(a.repeatAfterGuidance);if(a.original!==undefined)text(a.original,a.speech?16000:4000,false);
  if(a.speech!==undefined){const take=obj(a.speech,["generation","source","status","recognitionMode","segments","originalText","unfinished","truncated","message"]);num(take.generation);if(!take.generation||take.source!=="microphone"||take.recognitionMode!=="accurate"||!["starting","recording","finishing","finished","stopped","error","limit"].includes(take.status))bad();bool(take.unfinished);bool(take.truncated);text(take.message,2000);text(take.originalText,16000);const segments=arr(take.segments,200);unique(segments,s=>s.id);for(const s of segments){obj(s,["id","startMs","endMs","text","final","recognition"]);text(s.text,16384);bool(s.final);if(typeof s.startMs!=="number"||typeof s.endMs!=="number"||!Number.isFinite(s.startMs)||!Number.isFinite(s.endMs)||s.startMs<0||s.endMs<=s.startMs||s.id!==String(s.startMs)||s.text!==s.text.trim())bad();readTranscriptSegment(s);}if(take.originalText!==segments.map(s=>s.text).join(" "))bad();}
  const revisions=arr(a.revisions,8);for(const [index,rev] of revisions.entries()){obj(rev,["id","text","assessments","confirmedAt"]);if(rev.id!==index+1)bad();text(rev.text,4000,false);date(rev.confirmedAt);const ratings=arr(rev.assessments,10);if(ratings.length!==q.parts.length)bad();unique(ratings,p=>p.partID);for(const p of ratings){obj(p,["partID","choice","note","excerpt"]);if(!q.parts.some((v:any)=>v.id===p.partID)||!["not_reviewed","covered","work","unsure"].includes(p.choice))bad();text(p.note,1000);if(p.excerpt!==undefined){obj(p.excerpt,["start","end","quote"]);validPracticeSpan(rev.text,p.excerpt);}}}
  const help=arr(a.help,4);unique(help,h=>String(h.level));for(const h of help){obj(h,["level","at","answerRevision"]);num(h.level,3);date(h.at);if(h.answerRevision!==null){num(h.answerRevision,revisions.length);if(!h.answerRevision)bad();}}
 }
 return s;
}
export function readPracticeArchive(raw:unknown):PracticeArchive{
 const a=obj(raw,["schemaVersion","type","id","sequence","startedAt","updatedAt","status","profileID","retention","session"]);if(a.schemaVersion!==1||a.type!=="practice-session"||!practiceRecordID(a.id)||!["active","stopped","completed","interrupted"].includes(a.status))bad();num(a.sequence);if(!a.sequence)bad();date(a.startedAt);date(a.updatedAt);if(a.profileID!==undefined&&!practiceRecordID(a.profileID))bad();obj(a.retention,["rememberProfile","saveSession"]);bool(a.retention.rememberProfile);if(a.retention.saveSession!==true)bad();validatePracticeSession(a.session);if(a.status==="completed"&&a.session.phase!=="completed")bad();if(a.status==="active"&&a.session.phase!=="active")bad();if(a.status==="stopped"&&a.session.phase!=="stopped")bad();return a;
}
/** Last complete, validated snapshot only; a torn/corrupt tail is never invented. */
export function replayPracticeJournal(input:string|Uint8Array):PracticeArchive{
 let latest:PracticeArchive|undefined,recovered=false,at=0,lines=0;
 while(at<input.length){
  const end=typeof input==="string"?input.indexOf("\n",at):input.indexOf(10,at);
  if(end<0){recovered=true;break;}
  if(++lines>65536||end-at>practiceStorageLimits.snapshotBytes){recovered=true;break;}
  const line=typeof input==="string"?input.slice(at,end):input.subarray(at,end);at=end+1;if(!line.length)continue;
  try{const text=typeof line==="string"?line:new TextDecoder("utf-8",{fatal:true}).decode(line);const record=readPracticeArchive(JSON.parse(text));if(latest&&(record.id!==latest.id||record.sequence<=latest.sequence))throw Error();latest=record;}catch{recovered=true;break;}
 }
 if(!latest)bad();
 return recovered?{...latest!,status:"interrupted",recovered:true,reason:"Recovered the last valid snapshot. Later changes may be missing because the journal ended incompletely."}:latest!;
}

export function archiveSummary(a:PracticeArchive):PracticeArchiveSummary{return {id:a.id,startedAt:a.startedAt,updatedAt:a.updatedAt,status:a.status,profileID:a.profileID,questions:a.session.questions.length,attempts:a.session.attempts.length,reason:a.reason};}
