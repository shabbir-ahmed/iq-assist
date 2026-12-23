import {randomUUID,createHash} from "node:crypto";
import {constants,type Stats} from "node:fs";
import {mkdir,lstat,open,readdir,rename,unlink} from "node:fs/promises";
import path from "node:path";
import type {GuidedState} from "./guided-interview";
import {practiceRecordID} from "./practice-records";
import {guidedArchiveSummary,readGuidedArchive,replayGuidedJournal,guidedStorageLimits as limits,type GuidedArchive,type GuidedLibrary,type GuidedStorageStatus,type GuidedDeletePlan} from "./guided-records";
const uuid=(v:unknown):string=>{if(!practiceRecordID(v))throw Error("Invalid Guided record ID.");return v;};
const timestamp=()=>new Date().toISOString();
const digest=(v:Uint8Array)=>createHash("sha256").update(v).digest("hex");
class GuidedRequestError extends Error {}
type Run={key:string;archiveID?:string;startedAt:string;sequence:number;persisted:number;last:string;checkpoint:number;phase:string;failed:boolean;deleted:boolean};
/** Guided-only journal namespace. Never restores a live coordinator or media owner. */
export class GuidedHistory {
 private tail:Promise<void>;private unavailable=false;private error?:string;private version=0;private queued=0;private mutation=false;
 private runs=new Map<string,Run>();private current?:Run;private pending=new Map<string,{run:Run;line:string}>();private timer?:ReturnType<typeof setTimeout>;
 private plans=new Map<string,{plan:GuidedDeletePlan;fingerprint:string}>();private deletionVersion=0;
 constructor(readonly directory:string,private changed:(s:GuidedStorageStatus)=>void=()=>{},private options:{compactAtBytes?:number}={}){this.tail=this.initialize().catch(()=>{this.unavailable=true;this.storageError();});}
 get busy(){return this.mutation;} get deletionEpoch(){return this.deletionVersion;}
 status():GuidedStorageStatus{const r=this.current;return {version:this.version,directory:this.directory,busy:this.mutation,pending:!!this.queued||!!this.pending.size,error:this.error,
  activeSessionID:r&&["active","paused"].includes(r.phase)?r.archiveID:undefined,currentSessionID:r?.archiveID,
  sessionSaveState:r?.archiveID?(r.deleted?"deleted":r.failed?"error":r.persisted<r.sequence?"pending":"saved"):undefined};}
 private notify(){this.version++;this.changed(this.status());}
 private storageError(run?:Run){if(run)run.failed=true;this.error="Guided saving or cleanup is incomplete/unavailable. Check disk space and folder access. In-memory answers and Stop remain available. Recent wording may be missing; relaunch to retry pending deletion cleanup.";this.notify();}
 private enqueue<T>(work:()=>Promise<T>,run?:Run,control=false):Promise<T>{
  if(this.queued>=32&&!control){this.storageError(run);return Promise.reject(Error(this.error));}
  this.queued++;this.notify();const task=this.tail.then(async()=>{if(this.unavailable)throw Error(this.error);return work();});
  this.tail=task.then(()=>{},e=>{if(!(e instanceof GuidedRequestError))this.storageError(run);}).finally(()=>{this.queued--;this.notify();});return task;
 }
 private file(id:string){return path.join(this.directory,"sessions",uuid(id)+".jsonl");}
 private async privateDir(dir:string){const s=await lstat(dir);if(!s.isDirectory()||s.isSymbolicLink()||s.uid!==process.getuid?.()||(s.mode&0o077)!==0)throw Error("Invalid private Guided directory.");}
 private async checkDirs(){await this.privateDir(this.directory);for(const name of ["sessions","deletions"])await this.privateDir(path.join(this.directory,name));}
 private async initialize(){
  await mkdir(this.directory,{recursive:true,mode:0o700});await this.privateDir(this.directory);
  for(const name of ["sessions","deletions"]){await mkdir(path.join(this.directory,name),{mode:0o700}).catch(e=>{if(e.code!=="EEXIST")throw e;});await this.privateDir(path.join(this.directory,name));}
  await this.cleanTemps();
  for(const name of await readdir(path.join(this.directory,"deletions"))){if(!/^[a-f0-9-]{36}\.json$/.test(name))continue;const intent=JSON.parse(await this.read(path.join(this.directory,"deletions",name),128*1024));this.validateIntent(intent);await this.finishDeletion(intent,name);}
 }
 private validFile(s:Stats,limit:number){if(!s.isFile()||s.isSymbolicLink()||s.nlink!==1||s.uid!==process.getuid?.()||(s.mode&0o077)!==0||s.size>limit)throw Error("Invalid or over-limit private Guided file.");}
 private async bytes(file:string,limit:number){
  const f=await open(file,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
  try{const before=await f.stat();this.validFile(before,limit);const chunks:Buffer[]=[];let count=0;
   while(true){const chunk=Buffer.alloc(Math.min(65536,limit+1-count)),r=await f.read(chunk,0,chunk.length,null);if(!r.bytesRead)break;count+=r.bytesRead;if(count>limit)throw Error("Guided file exceeded its bound.");chunks.push(chunk.subarray(0,r.bytesRead));}
   const after=await f.stat();if(after.size!==count||after.mtimeMs!==before.mtimeMs||after.ctimeMs!==before.ctimeMs)throw Error("Guided file changed while reading.");return Buffer.concat(chunks,count);
  }finally{await f.close();}
 }
 private async read(file:string,limit:number){return new TextDecoder("utf-8",{fatal:true}).decode(await this.bytes(file,limit));}
 private async syncDir(dir:string){const f=await open(dir,constants.O_RDONLY|constants.O_NOFOLLOW);try{await f.sync();}finally{await f.close();}}
 private async cleanTemps(){
  for(const kind of ["sessions","deletions"]){const dir=path.join(this.directory,kind);await this.privateDir(dir);for(const name of await readdir(dir)){
   if(!name.endsWith(".tmp")||!practiceRecordID(name.slice(0,-4)))continue;const file=path.join(dir,name);this.validFile(await lstat(file),limits.journalBytes);await unlink(file);
  }await this.syncDir(dir);}
 }
 private async atomic(file:string,text:string,absent=false){
  const temp=path.join(path.dirname(file),randomUUID()+".tmp");
  try{const f=await open(temp,constants.O_WRONLY|constants.O_CREAT|constants.O_EXCL|constants.O_NOFOLLOW,0o600);
   try{await f.writeFile(text);await f.sync();}finally{await f.close();}
   try{const stat=await lstat(file);this.validFile(stat,limits.journalBytes);if(absent)throw Error("Guided record already exists.");}catch(e){if((e as NodeJS.ErrnoException).code!=="ENOENT")throw e;}
   await rename(temp,file);await this.syncDir(path.dirname(file));
  }finally{try{await unlink(temp);}catch(e){if((e as NodeJS.ErrnoException).code!=="ENOENT")throw e;}}
 }

 observe(state:GuidedState){
  const s=state.session;if(!s){if(this.current){this.current.last="";if(!this.current.archiveID)this.runs.delete(this.current.key);}this.current=undefined;this.notify();return;}
  let r=this.runs.get(s.id);
  if(!r){if(this.current)this.current.last="";r={key:s.id,archiveID:state.saveSession?randomUUID():undefined,startedAt:timestamp(),sequence:0,persisted:0,last:"",checkpoint:0,phase:s.phase,failed:false,deleted:false};this.runs.set(s.id,r);}
  this.current=r;r.phase=s.phase;if(!r.archiveID||r.failed||r.deleted){this.notify();return;}
  // Timer ticks alone checkpoint at most every 15 seconds; edits/phase/source changes queue immediately.
  const content=JSON.stringify({...s,remainingMs:0,deadlineMs:0}),checkpoint=Math.floor(s.remainingMs/15000);
  if(content===r.last&&checkpoint===r.checkpoint)return;r.last=content;r.checkpoint=checkpoint;
  const a:GuidedArchive={schemaVersion:2,type:"guided-session",id:r.archiveID,sequence:++r.sequence,startedAt:r.startedAt,updatedAt:timestamp(),status:s.phase,retention:{saveSession:true},session:structuredClone(s)};
  try{readGuidedArchive(a);const line=JSON.stringify(a)+"\n";if(Buffer.byteLength(line)>limits.snapshotBytes||(!this.pending.has(r.key)&&this.pending.size>=8))throw Error();this.pending.set(r.key,{run:r,line});if(!this.timer)this.timer=setTimeout(()=>{this.timer=undefined;this.drain();},150);}
  catch{this.storageError(r);}this.notify();
 }
 private drain(){clearTimeout(this.timer);this.timer=undefined;const jobs=[...this.pending.values()];this.pending.clear();if(!jobs.length)return;
  void this.enqueue(async()=>{for(const {run,line} of jobs){if(run.failed||run.deleted)continue;try{await this.writeSnapshot(run,line);}catch{this.storageError(run);}}}).catch(()=>{jobs.forEach(j=>this.storageError(j.run));});
 }
 async flush(){this.drain();await this.tail;}
 private async ids(){return (await readdir(path.join(this.directory,"sessions"))).filter(n=>n.endsWith(".jsonl")&&practiceRecordID(n.slice(0,-6))).map(n=>n.slice(0,-6));}
 private async writeSnapshot(run:Run,line:string){
  await this.checkDirs();if(run.deleted||run.failed)return;const file=this.file(run.archiveID!);let old:Buffer|undefined;
  try{old=await this.bytes(file,limits.journalBytes);}catch(e){if((e as NodeJS.ErrnoException).code!=="ENOENT")throw e;}
  if(old){const last=replayGuidedJournal(old);if(last.id!==run.archiveID||last.recovered)throw Error("Cannot append to an incomplete Guided journal.");if(last.sequence>=JSON.parse(line).sequence)return;}
  else if((await this.ids()).length>=limits.sessions)throw Error("Guided session limit reached.");
  if(old===undefined||old.length+Buffer.byteLength(line)>(this.options.compactAtBytes??limits.journalBytes))await this.atomic(file,line);
  else {const f=await open(file,constants.O_WRONLY|constants.O_APPEND|constants.O_NOFOLLOW|constants.O_NONBLOCK);try{this.validFile(await f.stat(),limits.journalBytes);await f.writeFile(line);await f.sync();}finally{await f.close();}}
  run.persisted=Math.max(run.persisted,JSON.parse(line).sequence);this.notify();
 }
 private async rawSession(id:string){let a=replayGuidedJournal(await this.bytes(this.file(id),limits.journalBytes));if(a.id!==id)throw Error("Guided session ID mismatch.");const run=[...this.runs.values()].find(r=>r.archiveID===id);
  if(run?.deleted)throw new GuidedRequestError("This Guided archive was deleted.");
  if(run?.failed)a={...a,status:"interrupted",reason:"Saving failed. Later recognized wording or candidate corrections may be missing."};
  else if(["active","paused"].includes(a.status)&&!(run&&["active","paused"].includes(run.phase)))a={...a,status:"interrupted",reason:"The app ended before this interview ended. This is the last saved snapshot; unfinished text was not confirmed."};return a;
 }
 private async rawList():Promise<GuidedLibrary>{await this.checkDirs();const result:GuidedLibrary={sessions:[],issues:[]},ids=await this.ids();if(ids.length>limits.sessions)result.warning="Only the first 500 Guided records are listed. Other files are retained; inspect the local folder.";
  for(const id of ids.slice(0,limits.sessions)){try{result.sessions.push(guidedArchiveSummary(await this.rawSession(id)));}catch{result.issues.push({id,message:"Unreadable/incompatible record retained. Delete explicitly or inspect the folder."});}}
  result.sessions.sort((a,b)=>b.startedAt.localeCompare(a.startedAt));return result;
 }
 private unchanged(epoch:number){if(epoch!==this.deletionVersion||this.unavailable||this.mutation)throw Error("Guided history changed or cleanup is pending. Refresh after cleanup/relaunch.");}
 async list(){const epoch=this.deletionVersion;await this.flush();this.unchanged(epoch);const l=await this.rawList();this.unchanged(epoch);return l;}
 async session(id:string){uuid(id);const epoch=this.deletionVersion;await this.flush();this.unchanged(epoch);await this.checkDirs();const a=await this.rawSession(id);this.unchanged(epoch);return a;}
 private protected(id:string){return [...this.runs.values()].some(r=>r.archiveID===id&&["active","paused"].includes(r.phase));}
 async planDelete(id:string):Promise<GuidedDeletePlan>{uuid(id);const epoch=this.deletionVersion;await this.flush();this.unchanged(epoch);await this.checkDirs();if(this.protected(id))throw new GuidedRequestError("End or Stop the active/paused interview before deleting it.");
  const fingerprint=digest(await this.bytes(this.file(id),limits.journalBytes));this.unchanged(epoch);const plan:GuidedDeletePlan={token:randomUUID(),id,message:"Permanently delete this Guided interview and every saved question, selected CV excerpt, original transcript, correction and earlier attempt in it. Current in-memory text, original CV files, other histories and OS backups remain. There is no app undo."};
  if(this.plans.size>=20)this.plans.delete(this.plans.keys().next().value!);this.plans.set(plan.token,{plan:structuredClone(plan),fingerprint});return plan;
 }
 async remove(token:string){
  if(this.mutation)throw Error("Another Guided storage operation is running.");const saved=this.plans.get(token);if(!saved)throw Error("Refresh the named deletion confirmation first.");this.plans.delete(token);this.mutation=true;this.deletionVersion++;this.notify();
  try{await this.flush();await this.enqueue(async()=>{
   await this.checkDirs();const id=saved.plan.id;if(this.protected(id))throw new GuidedRequestError("End or Stop the active/paused interview before deleting it.");if(digest(await this.bytes(this.file(id),limits.journalBytes))!==saved.fingerprint)throw new GuidedRequestError("Record changed. Refresh its deletion confirmation.");
   const intent={schemaVersion:1,type:"guided-deletion",id},name=randomUUID()+".json";
   // Once the intent may have become durable, fail closed until relaunch on any cleanup error.
   try{await this.atomic(path.join(this.directory,"deletions",name),JSON.stringify(intent)+"\n",true);
    for(const r of this.runs.values())if(r.archiveID===id){r.deleted=true;this.pending.delete(r.key);}await this.finishDeletion(intent,name);
   }catch(e){this.unavailable=true;throw e;}
  },undefined,true);}catch(e){throw Error(e instanceof GuidedRequestError?e.message:"Could not finish Guided deletion. Some data may already be removed. Relaunch to retry durable cleanup; no other histories are in this deletion scope.");}
  finally{this.mutation=false;this.notify();}
 }
 private validateIntent(v:any){if(!v||v.schemaVersion!==1||v.type!=="guided-deletion"||!practiceRecordID(v.id)||Object.keys(v).some(k=>!["schemaVersion","type","id"].includes(k)))throw Error("Invalid Guided deletion intent.");}
 private async finishDeletion(intent:any,name:string){
  this.validateIntent(intent);await this.checkDirs();await this.cleanTemps();const file=this.file(intent.id);try{this.validFile(await lstat(file),limits.journalBytes);await unlink(file);await this.syncDir(path.join(this.directory,"sessions"));}catch(e){if((e as NodeJS.ErrnoException).code!=="ENOENT")throw e;}
  await unlink(path.join(this.directory,"deletions",name));await this.syncDir(path.join(this.directory,"deletions"));
 }
}
