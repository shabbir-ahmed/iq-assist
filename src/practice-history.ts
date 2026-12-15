import {randomUUID,createHash} from "node:crypto";
import {constants,type Stats} from "node:fs";
import {mkdir,lstat,open,readdir,rename,unlink} from "node:fs/promises";
import path from "node:path";
import type {PracticeState} from "./practice";
import {archiveSummary,practiceRecordID,practiceStorageLimits as limits,readPracticeArchive,readRememberedProfile,replayPracticeJournal,type PracticeArchive,type RememberedProfile,type PracticeLibrary,type PracticeStorageStatus,type PracticeDeletePlan} from "./practice-records";
const uuid=(id:unknown):string=>{if(!practiceRecordID(id))throw Error("Invalid Practice record ID.");return id;};
const timestamp=()=>new Date().toISOString();
const digest=(s:string|Uint8Array)=>createHash("sha256").update(s).digest("hex");
class PracticeRequestError extends Error {}
type Kind="profile"|"session";
type Run={profileDeleteRequested:boolean;profilePersisted:boolean;rememberProfile:boolean;key:string;archiveID?:string;profileID?:string;startedAt:string;sequence:number;persisted:number;last:string;phase:string;failed:boolean;deleted:boolean};
/** Separate typed namespace. Serial, bounded/coalesced writes; no raw resume is projected. */
export class PracticeHistory {
 private tail:Promise<void>;private unavailable=false;private error?:string;private version=0;private queued=0;private mutation=false;
 private runs=new Map<string,Run>();private current?:Run;private pending=new Map<string,{run:Run;line:string}>();private timer?:ReturnType<typeof setTimeout>;
 private plans=new Map<string,{plan:PracticeDeletePlan;fingerprint:string}>();private deletionVersion=0;
 constructor(readonly directory:string,private changed:(s:PracticeStorageStatus)=>void=()=>{},private options:{compactAtBytes?:number}={}){
  this.tail=this.initialize().catch(()=>{this.unavailable=true;this.storageError();});
 }
 get busy(){return this.mutation;} get deletionEpoch(){return this.deletionVersion;}
 status():PracticeStorageStatus{const run=this.current;return {version:this.version,directory:this.directory,busy:this.mutation,pending:!!this.queued||!!this.pending.size,error:this.error,profileSaved:run?.profilePersisted,profileDeleteRequested:run?.profileDeleteRequested,
  activeSessionID:run?.phase==="active"?run.archiveID:undefined,activeProfileID:run?.phase==="active"?run.profileID:undefined,currentSessionID:run?.archiveID,currentProfileID:run?.profileID,
  sessionSaveState:run?.archiveID?(run.deleted?"deleted":run.failed?"error":run.persisted<run.sequence?"pending":"saved"):undefined};}
 private notify(){this.version++;this.changed(this.status());}
 private storageError(run?:Run){if(run)run.failed=true;this.error="Practice saving is incomplete or unavailable. Check the local folder, disk space and access. Current in-memory text and Stop remain available; do not rely on this archive as complete.";this.notify();}
 private enqueue<T>(work:()=>Promise<T>,run?:Run,control=false):Promise<T>{
  if(this.queued>=32&&!control){this.storageError(run);return Promise.reject(Error(this.error));}
  this.queued++;this.notify();const task=this.tail.then(async()=>{if(this.unavailable)throw Error(this.error);return work();});
  this.tail=task.then(()=>{},error=>{if(!(error instanceof PracticeRequestError))this.storageError(run);}).finally(()=>{this.queued--;this.notify();});return task;
 }
 private sub(kind:Kind){return path.join(this.directory,kind==="profile"?"profiles":"sessions");}
 private file(kind:Kind,id:string){return path.join(this.sub(kind),uuid(id)+(kind==="profile"?".json":".jsonl"));}
 private async privateDir(dir:string){const s=await lstat(dir);if(!s.isDirectory()||s.isSymbolicLink()||s.uid!==process.getuid?.()||(s.mode&0o077)!==0)throw Error("Invalid private Practice directory.");}
 private async checkDirs(){await this.privateDir(this.directory);for(const name of ["profiles","sessions","deletions"])await this.privateDir(path.join(this.directory,name));}
 private async initialize(){
  await mkdir(this.directory,{recursive:true,mode:0o700});await this.privateDir(this.directory);
  for(const name of ["profiles","sessions","deletions"]){await mkdir(path.join(this.directory,name),{mode:0o700}).catch(e=>{if(e.code!=="EEXIST")throw e;});await this.privateDir(path.join(this.directory,name));}
  await this.cleanTemps();
  for(const name of await readdir(path.join(this.directory,"deletions"))){if(!/^[a-f0-9-]{36}\.json$/.test(name))continue;const intent=JSON.parse(await this.read(path.join(this.directory,"deletions",name),128*1024));this.validateIntent(intent);await this.finishDeletion(intent,name);}
 }
 private validFile(s:Stats,limit:number){if(!s.isFile()||s.isSymbolicLink()||s.nlink!==1||s.uid!==process.getuid?.()||(s.mode&0o077)!==0||s.size>limit)throw Error("Invalid or over-limit private Practice file.");}
 private async bytes(file:string,limit:number){
  const f=await open(file,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
  try{const before=await f.stat();this.validFile(before,limit);const chunks:Buffer[]=[];let count=0;
   while(true){const chunk=Buffer.alloc(Math.min(65536,limit+1-count)),r=await f.read(chunk,0,chunk.length,null);if(!r.bytesRead)break;count+=r.bytesRead;if(count>limit)throw Error("Practice file exceeded its bound.");chunks.push(chunk.subarray(0,r.bytesRead));}
   const after=await f.stat();if(after.size!==count||after.mtimeMs!==before.mtimeMs||after.ctimeMs!==before.ctimeMs)throw Error("Practice file changed while reading.");return Buffer.concat(chunks,count);
  }finally{await f.close();}
 }
 private async read(file:string,limit:number){return new TextDecoder("utf-8",{fatal:true}).decode(await this.bytes(file,limit));}
 private async syncDir(dir:string){const f=await open(dir,constants.O_RDONLY|constants.O_NOFOLLOW);try{await f.sync();}finally{await f.close();}}
 private async cleanTemps(){
  for(const kind of ["profiles","sessions","deletions"]){const dir=path.join(this.directory,kind);await this.privateDir(dir);for(const name of await readdir(dir)){
   if(!name.endsWith(".tmp")||!practiceRecordID(name.slice(0,-4)))continue;const file=path.join(dir,name);this.validFile(await lstat(file),limits.journalBytes);await unlink(file);
  }await this.syncDir(dir);}
 }
 private async atomic(file:string,text:string,absent=false){
  const temp=path.join(path.dirname(file),randomUUID()+".tmp");
  try{const f=await open(temp,constants.O_WRONLY|constants.O_CREAT|constants.O_EXCL|constants.O_NOFOLLOW,0o600);
   try{await f.writeFile(text);await f.sync();}finally{await f.close();}
   try{const stat=await lstat(file);this.validFile(stat,limits.journalBytes);if(absent)throw Error("Practice record already exists.");}catch(e){if((e as NodeJS.ErrnoException).code!=="ENOENT")throw e;}
   await rename(temp,file);await this.syncDir(path.dirname(file));
  }finally{try{await unlink(temp);}catch(e){if((e as NodeJS.ErrnoException).code!=="ENOENT")throw e;}}
 }

 observe(state:PracticeState){
  const session=state.session;if(!session){if(this.current)this.current.last="";this.current=undefined;this.notify();return;}
  let run=this.runs.get(session.id);
  if(!run){
   if(this.current)this.current.last="";
   run={profileDeleteRequested:false,profilePersisted:false,rememberProfile:state.retention.rememberProfile,key:session.id,archiveID:state.retention.saveSession?randomUUID():undefined,profileID:state.retention.rememberProfile?randomUUID():state.profile.loadedProfileID,startedAt:timestamp(),sequence:0,persisted:0,last:"",phase:session.phase,failed:false,deleted:false};this.runs.set(session.id,run);this.current=run;
   if(state.retention.rememberProfile){const profile:RememberedProfile={schemaVersion:1,type:"practice-profile",id:run.profileID!,createdAt:run.startedAt,facts:structuredClone(state.profile.facts.filter(f=>f.included&&f.confirmed))};
    try{readRememberedProfile(profile);const text=JSON.stringify(profile)+"\n";if(Buffer.byteLength(text)>limits.profileBytes)throw Error();void this.enqueue(async()=>{await this.checkDirs();if((await this.ids("profile")).length>=limits.profiles)throw Error("Profile limit reached.");await this.atomic(this.file("profile",profile.id),text,true);run!.profilePersisted=true;this.notify();},run).catch(()=>{});}catch{this.storageError(run);}
   }
  }
  this.current=run;run.phase=session.phase;if(!run.archiveID||run.failed||run.deleted){this.notify();return;}
  const content=JSON.stringify(session);if(content===run.last){this.notify();return;}run.last=content;
  const archive:PracticeArchive={schemaVersion:1,type:"practice-session",id:run.archiveID,sequence:++run.sequence,startedAt:run.startedAt,updatedAt:timestamp(),status:session.phase==="active"?"active":session.phase,profileID:run.profileID,retention:{rememberProfile:run.rememberProfile,saveSession:true},session:structuredClone(session)};
  try{readPracticeArchive(archive);const line=JSON.stringify(archive)+"\n";if(Buffer.byteLength(line)>limits.snapshotBytes||(!this.pending.has(run.key)&&this.pending.size>=8))throw Error();this.pending.set(run.key,{run,line});
   if(!this.timer)this.timer=setTimeout(()=>{this.timer=undefined;this.drain();},150);
  }catch{this.storageError(run);}this.notify();
 }
 private drain(){
  clearTimeout(this.timer);this.timer=undefined;const jobs=[...this.pending.values()];this.pending.clear();
  if(!jobs.length)return;
  void this.enqueue(async()=>{for(const {run,line} of jobs){if(run.failed||run.deleted)continue;try{await this.writeSnapshot(run,line);}catch{this.storageError(run);}}}).catch(()=>{for(const job of jobs)this.storageError(job.run);});
 }
 async flush(){this.drain();await this.tail;}
 private async writeSnapshot(run:Run,line:string){
  await this.checkDirs();if(run.deleted||run.failed)return;const file=this.file("session",run.archiveID!);let old:Buffer|undefined;
  try{old=await this.bytes(file,limits.journalBytes);}catch(e){if((e as NodeJS.ErrnoException).code!=="ENOENT")throw e;}
  if(old!==undefined){const last=replayPracticeJournal(old);if(last.id!==run.archiveID||last.recovered)throw Error("Cannot append to incomplete Practice journal.");if(last.sequence>=JSON.parse(line).sequence)return;}
  else if((await this.ids("session")).length>=limits.sessions)throw Error("Session limit reached.");
  if(old===undefined||Buffer.byteLength(old)+Buffer.byteLength(line)>(this.options.compactAtBytes??limits.journalBytes))await this.atomic(file,line);
  else{const f=await open(file,constants.O_WRONLY|constants.O_APPEND|constants.O_NOFOLLOW|constants.O_NONBLOCK);try{this.validFile(await f.stat(),limits.journalBytes);await f.writeFile(line);await f.sync();}finally{await f.close();}}
  run.persisted=Math.max(run.persisted,JSON.parse(line).sequence);if(this.current!==run)run.last="";this.notify();
 }
 private async ids(kind:Kind){const extension=kind==="profile"?".json":".jsonl";return (await readdir(this.sub(kind))).filter(name=>name.endsWith(extension)&&practiceRecordID(name.slice(0,-extension.length))).map(name=>name.slice(0,-extension.length));}
 private async rawProfile(id:string){const p=readRememberedProfile(JSON.parse(await this.read(this.file("profile",id),limits.profileBytes)));if(p.id!==id)throw Error("Profile ID mismatch.");return p;}
 private async rawSession(id:string){let a=replayPracticeJournal(await this.bytes(this.file("session",id),limits.journalBytes));if(a.id!==id)throw Error("Session ID mismatch.");
  const run=[...this.runs.values()].find(r=>r.archiveID===id);if(run?.failed)a={...a,status:"interrupted",reason:"Saving failed; later accepted changes may be missing."};
  else if(a.status==="active"&&!(run?.phase==="active"&&!run.deleted))a={...a,status:"interrupted",reason:"The app ended before this session stopped. The last working draft may be incomplete."};return a;
 }
 private async rawList():Promise<PracticeLibrary>{
  await this.checkDirs();const list:PracticeLibrary={profiles:[],sessions:[],issues:[]};
  for(const kind of ["profile","session"] as const){const ids=await this.ids(kind);if(ids.length>500)list.warning="Only the first 500 records of each type are listed. Other files are retained; inspect the local folder.";
   for(const id of ids.slice(0,500)){try{if(kind==="profile"){const p=await this.rawProfile(id);list.profiles.push({id,createdAt:p.createdAt,factCount:p.facts.length});}else list.sessions.push(archiveSummary(await this.rawSession(id)));}catch{list.issues.push({type:kind,id,message:"Unreadable/incompatible record retained. Delete explicitly or inspect the local folder."});}}
  }
  list.profiles.sort((a,b)=>b.createdAt.localeCompare(a.createdAt));list.sessions.sort((a,b)=>b.startedAt.localeCompare(a.startedAt));return list;
 }
 private unchanged(epoch:number){if(epoch!==this.deletionVersion)throw Error("Practice history changed. Refresh before reopening this record.");}
 async list(){const epoch=this.deletionVersion;await this.flush();const list=await this.rawList();this.unchanged(epoch);return list;}
 async profile(id:string){uuid(id);const epoch=this.deletionVersion;await this.flush();await this.checkDirs();const p=await this.rawProfile(id);this.unchanged(epoch);return p;}
 async session(id:string){uuid(id);const epoch=this.deletionVersion;await this.flush();await this.checkDirs();const a=await this.rawSession(id);this.unchanged(epoch);return a;}
 private protected(kind:Kind,id:string){return [...this.runs.values()].some(r=>r.phase==="active"&&(kind==="session"?r.archiveID===id:r.profileID===id));}
 private async fingerprint(kind:Kind,id:string,linked:string[]){let text=digest(await this.bytes(this.file(kind,id),kind==="profile"?limits.profileBytes:limits.journalBytes));for(const sid of [...linked].sort())text+="|"+sid+":"+digest(await this.bytes(this.file("session",sid),limits.journalBytes));return digest(text);}
 async planDelete(kind:Kind,id:string):Promise<PracticeDeletePlan>{
  if(!["profile","session"].includes(kind))throw Error("Invalid Practice record type.");uuid(id);await this.flush();await this.checkDirs();if(this.protected(kind,id))throw new PracticeRequestError("Stop Practice before deleting an active record.");
  const list=await this.rawList(),sessions=kind==="profile"?list.sessions.filter(s=>s.profileID===id):[];const plan:PracticeDeletePlan={token:randomUUID(),kind,id,sessions,canDeleteLinked:!list.issues.some(i=>i.type==="session")&&!list.warning,message:kind==="profile"?"Profile-only deletion leaves all session snapshots and the current in-memory draft. Combined deletion removes only the listed linked sessions. Meetings, original files and OS backups are outside this deletion.":"Delete this saved Practice session only. Current in-memory text, remembered profiles, meetings and original files remain."};
  const fingerprint=await this.fingerprint(kind,id,sessions.map(s=>s.id));if(this.plans.size>=20)this.plans.delete(this.plans.keys().next().value!);this.plans.set(plan.token,{plan:structuredClone(plan),fingerprint});return plan;
 }
 async remove(token:string,scope:"record"|"linked"){
  if(this.mutation)throw Error("Another Practice storage operation is running.");const saved=this.plans.get(token);if(!saved||!["record","linked"].includes(scope))throw Error("Refresh the deletion confirmation first.");const {plan}=saved;
  if(scope==="linked"&&(plan.kind!=="profile"||!plan.canDeleteLinked))throw Error("Linked deletion is unavailable while records are unreadable or not fully listed.");
  this.mutation=true;this.deletionVersion++;this.notify();
  try{await this.flush();await this.enqueue(async()=>{
   await this.checkDirs();if(this.protected(plan.kind,plan.id))throw new PracticeRequestError("Stop Practice before deleting an active record.");
   const list=await this.rawList(),linked=plan.kind==="profile"?list.sessions.filter(s=>s.profileID===plan.id).map(s=>s.id):[];
   if(linked.slice().sort().join()!==plan.sessions.map(s=>s.id).sort().join()||(await this.fingerprint(plan.kind,plan.id,linked))!==saved.fingerprint)throw new PracticeRequestError("Records changed. Refresh the named deletion scope before confirming.");
   const records=[{kind:plan.kind,id:plan.id},...(scope==="linked"?plan.sessions.map(s=>({kind:"session" as const,id:s.id})):[])];
   if(records.some(r=>this.protected(r.kind,r.id)))throw new PracticeRequestError("Stop Practice before deleting linked active records.");
   const intent={schemaVersion:1,type:"practice-deletion",records};this.validateIntent(intent);const name=randomUUID()+".json";await this.atomic(path.join(this.directory,"deletions",name),JSON.stringify(intent)+"\n",true);
   for(const r of records)for(const run of this.runs.values()){if(r.kind==="session"&&run.archiveID===r.id){run.deleted=true;this.pending.delete(run.key);}if(r.kind==="profile"&&run.profileID===r.id){run.profilePersisted=false;run.profileDeleteRequested=true;}}
   await this.finishDeletion(intent,name);this.plans.delete(token);
  },undefined,true);}catch(error){throw Error(error instanceof PracticeRequestError?error.message:"Could not finish Practice deletion. Some named records may already be removed. Refresh after relaunch; durable pending cleanup is retried without touching other files.");}
  finally{this.mutation=false;this.notify();}
 }
 private validateIntent(v:any){if(!v||v.schemaVersion!==1||v.type!=="practice-deletion"||Object.keys(v).some(k=>!["schemaVersion","type","records"].includes(k))||!Array.isArray(v.records)||!v.records.length||v.records.length>501)throw Error("Invalid deletion intent.");const seen=new Set();for(const r of v.records){if(!r||!["profile","session"].includes(r.kind)||!practiceRecordID(r.id)||Object.keys(r).some(k=>!["kind","id"].includes(k))||seen.has(r.kind+":"+r.id))throw Error("Invalid deletion scope.");seen.add(r.kind+":"+r.id);}}
 private async finishDeletion(intent:any,name:string){
  this.validateIntent(intent);await this.checkDirs();await this.cleanTemps();for(const r of intent.records){const file=this.file(r.kind,r.id);try{this.validFile(await lstat(file),r.kind==="profile"?limits.profileBytes:limits.journalBytes);await unlink(file);await this.syncDir(this.sub(r.kind));}catch(e){if((e as NodeJS.ErrnoException).code!=="ENOENT")throw e;}}
  await unlink(path.join(this.directory,"deletions",name));await this.syncDir(path.join(this.directory,"deletions"));
 }
}
