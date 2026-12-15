import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, symlink, mkdir, rm } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { ResumeImporter, ResumeImportError } from "../src/resume-import";
import { decodeResumeTXT, readResumeFile, parseResumePDF } from "../src/resume-reader";
import { PracticeController, currentPractice } from "../src/practice";
import { resumeLimits, type ResumeImportResult } from "../src/resume-import-types";
import { menuState } from "../src/app-menu";
const result=(text="Built a local app."):ResumeImportResult=>({text,origin:{kind:"txt",name:"resume.txt",bytes:20,sha256:"a".repeat(64),parser:"UTF-8"}});
const deferred=<T>()=>{let resolve!:(v:T)=>void,reject!:(e:Error)=>void;const promise=new Promise<T>((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
const settle=()=>new Promise(resolve=>setTimeout(resolve,5));
function setup(timeoutMs=1000){
 const practice=new PracticeController();let available=true;
 const chooser=deferred<string|undefined>(),reader=deferred<ResumeImportResult>();let signal:AbortSignal|undefined;
 const binding=()=>({epoch:practice.snapshot().epoch,profileRevision:practice.snapshot().profile.revision});
 const importer=new ResumeImporter({chooseFile:()=>chooser.promise,extract:(_f,s)=>{signal=s;return reader.promise;},binding,canChoose:()=>available,apply:(r,b,c)=>{practice.applyImportedResume(r,b,c);},changed:()=>{},timeoutMs});
 const command=(action:Record<string,unknown>&{type:string})=>{const s=practice.snapshot(),{attempt,answer}=currentPractice(s);return practice.command({epoch:s.epoch,profileRevision:s.profile.revision,attemptID:attempt?.id,answerRevision:answer?.id??0,action});};
 return {practice,importer,chooser,reader,binding,command,signal:()=>signal,setAvailable:(v:boolean)=>{available=v;}};
}
test("Choosing, parsing and previewing never replace the accepted profile",async()=>{
 const s=setup();s.command({type:"resume-text",text:"Old text"});s.command({type:"fact-add",kind:"project",text:"Old fact"});s.command({type:"profile-confirm"});const before=s.practice.snapshot();
 s.importer.choose(s.binding());assert.equal(s.importer.snapshot().phase,"choosing");s.chooser.resolve("/private/file.txt");await settle();assert.equal(s.importer.snapshot().phase,"reading");s.reader.resolve(result());await settle();assert.equal(s.importer.snapshot().phase,"ready");assert.deepEqual(s.practice.snapshot(),before);
 assert.throws(()=>s.importer.apply(s.importer.snapshot().requestID,false),/Confirm replacement/);assert.deepEqual(s.practice.snapshot(),before);
 s.importer.apply(s.importer.snapshot().requestID,true);assert.equal(s.practice.snapshot().profile.resumeText,result().text);assert.deepEqual(s.practice.snapshot().profile.facts,[]);assert.equal(s.importer.pending,false);
});
test("Native chooser cancellation preserves current confirmed facts",async()=>{const s=setup();s.command({type:"fact-add",kind:"skill",text:"JavaScript"});s.command({type:"profile-confirm"});const before=s.practice.snapshot();s.importer.choose(s.binding());s.chooser.resolve(undefined);await settle();assert.equal(s.importer.snapshot().phase,"cancelled");assert.deepEqual(s.practice.snapshot(),before);});
test("Cancel during selection rejects late selection and blocks a second chooser until dismissal",async()=>{const s=setup();s.importer.choose(s.binding());s.importer.cancel();assert.equal(s.importer.snapshot().dialogOpen,true);assert.throws(()=>s.importer.choose(s.binding()),/Finish or cancel/);s.chooser.resolve("/private/file.pdf");await settle();assert.equal(s.signal(),undefined);assert.equal(s.importer.pending,false);assert.equal(s.importer.snapshot().phase,"cancelled");});
test("Cancel during parsing aborts adapter; a late success cannot publish or apply",async()=>{const s=setup();s.importer.choose(s.binding());s.chooser.resolve("file.pdf");await settle();const id=s.importer.snapshot().requestID;s.importer.cancel();assert.equal(s.signal()?.aborted,true);s.reader.resolve(result());await settle();assert.equal(s.importer.snapshot().result,undefined);assert.throws(()=>s.importer.apply(id,false),/no longer ready/);assert.equal(s.practice.snapshot().profile.resumeText,"");});
test("Wall-clock timeout publishes a recoverable failure even if parser ignores cancellation",async()=>{const s=setup(10);s.importer.choose(s.binding());s.chooser.resolve("file.pdf");await new Promise(r=>setTimeout(r,35));assert.equal(s.importer.snapshot().code,"timeout");assert.equal(s.signal()?.aborted,true);s.reader.resolve(result());await settle();assert.equal(s.importer.snapshot().phase,"error");assert.equal(s.importer.snapshot().result,undefined);});
test("Profile change while choosing/reading or after preview prevents late replacement",async()=>{
 for(const phase of ["choosing","reading","ready"]){const s=setup();s.importer.choose(s.binding());if(phase!=="choosing"){s.chooser.resolve("file.txt");await settle();}if(phase==="ready"){s.reader.resolve(result());await settle();}
 s.command({type:"resume-text",text:"New candidate edit"});const before=s.practice.snapshot();if(phase==="choosing")s.chooser.resolve("file.txt");else if(phase==="reading")s.reader.resolve(result());else assert.throws(()=>s.importer.apply(s.importer.snapshot().requestID,false),/changed/);await settle();assert.equal(s.importer.snapshot().code,"stale");assert.deepEqual(s.practice.snapshot(),before);}
});
test("Stop invalidates selection/result bindings; stale epoch cannot dispatch a chooser",async()=>{const s=setup();const old=s.binding();s.practice.stop();assert.throws(()=>s.importer.choose(old),/Practice changed/);s.importer.choose(s.binding());s.chooser.resolve("file.txt");await settle();s.practice.stop();s.reader.resolve(result());await settle();assert.equal(s.importer.snapshot().code,"stale");});
test("Import mode arbitration and malformed/stale request IDs fail without mutation",async()=>{const s=setup();s.setAvailable(false);assert.throws(()=>s.importer.choose(s.binding()),/Stop Practice/);s.setAvailable(true);s.importer.choose(s.binding());assert.throws(()=>s.importer.choose(s.binding()),/Finish or cancel/);s.chooser.resolve("file.txt");await settle();s.reader.resolve(result());await settle();assert.throws(()=>s.importer.apply(-1,false),/no longer ready/);assert.throws(()=>s.importer.apply(s.importer.snapshot().requestID,"yes"),/Confirm whether/);s.setAvailable(false);assert.throws(()=>s.importer.apply(s.importer.snapshot().requestID,false),/Stop other/);s.importer.cancel();});
test("Parser errors and empty/oversized adapter results retain profile; no partial success",async()=>{
 for(const value of [result(""),result("x".repeat(30001)),new ResumeImportError("encrypted","Encrypted document")]){const s=setup();s.command({type:"resume-text",text:"keep"});s.importer.choose(s.binding());s.chooser.resolve("f.pdf");await settle();if(value instanceof Error)s.reader.reject(value);else s.reader.resolve(value);await settle();assert.equal(s.importer.snapshot().phase,"error");assert.equal(s.importer.snapshot().result,undefined);assert.equal(s.practice.snapshot().profile.resumeText,"keep");}
});
test("Imported source provenance is immutable in facts/questions; paste edits clear document provenance",()=>{const s=setup(),original=result("Built UI with JavaScript 🐱.");s.practice.applyImportedResume(original,s.binding(),false);const p=s.practice.snapshot().profile;const quote="Built UI";s.command({type:"fact-add",kind:"project",text:"My UI",source:{start:0,end:quote.length,quote,resumeRevision:p.resumeRevision,origin:{kind:"forged"}}});s.command({type:"profile-confirm"});s.command({type:"start",topic:"profile"});const q=currentPractice(s.practice.snapshot()).question!;assert.deepEqual(q.grounding[0].source!.origin,original.origin);original.origin.name="tampered.txt";assert.equal(q.grounding[0].source!.origin!.name,"resume.txt");s.command({type:"resume-text",text:"Candidate edit"});assert.equal(s.practice.snapshot().profile.origin,undefined);assert.equal(currentPractice(s.practice.snapshot()).question!.grounding[0].source!.origin!.name,"resume.txt");});
test("TXT is strict UTF-8, preserves Unicode/newlines and rejects controls/binary/disguised files",()=>{const text="José\r\nﬁle 🐱 not 50%";assert.equal(decodeResumeTXT(Buffer.from(text)),text);assert.equal(decodeResumeTXT(Buffer.from('\uFEFF'+text)),text);for(const bytes of [Buffer.from([0xff]),Buffer.from("x\0y"),Buffer.from("%PDF-1.7"),Buffer.from("{\\rtf1 doc}"),Buffer.from(" \n")])assert.throws(()=>decodeResumeTXT(bytes));assert.equal(decodeResumeTXT(Buffer.from("x".repeat(30000))).length,30000);assert.throws(()=>decodeResumeTXT(Buffer.from("x".repeat(30001))),/30,000/);});
test("Regular file gate rejects symlinks, folders, FIFO, empty/over-size and unsupported input",async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),"resume-reader-")),signal=new AbortController().signal;
 try{const txt=path.join(dir,"resume.txt");await writeFile(txt,"Valid text");const loaded=await readResumeFile(txt,"unused",signal);assert.equal(loaded.text,"Valid text");assert.equal(loaded.origin.name,"resume.txt");assert.match(loaded.origin.sha256,/^[a-f0-9]{64}$/);assert.equal(JSON.stringify(loaded).includes(dir),false);
 const link=path.join(dir,"link.txt");await symlink(txt,link);await assert.rejects(readResumeFile(link,"unused",signal),/links/);const folder=path.join(dir,"folder.txt");await mkdir(folder);await assert.rejects(readResumeFile(folder,"unused",signal),/regular/);
 const fifo=path.join(dir,"pipe.txt");execFileSync("mkfifo",[fifo]);await assert.rejects(readResumeFile(fifo,"unused",signal),/regular/);await writeFile(txt,"");await assert.rejects(readResumeFile(txt,"unused",signal),/empty/);await writeFile(txt,Buffer.alloc(resumeLimits.bytes+1,32));await assert.rejects(readResumeFile(txt,"unused",signal),/10 MiB/);await assert.rejects(readResumeFile(path.join(dir,"x.docx"),"unused",signal),/PDF or UTF-8/);
 }finally{await rm(dir,{recursive:true,force:true});}
});
test("Exact byte-bound TXT reaches text validation instead of an over-size error",async()=>{const dir=await mkdtemp(path.join(os.tmpdir(),"resume-bound-"));try{const f=path.join(dir,"size.txt");await writeFile(f,Buffer.alloc(resumeLimits.bytes,32));await assert.rejects(readResumeFile(f,"unused",new AbortController().signal),e=>e instanceof ResumeImportError && e.code==="empty_text");}finally{await rm(dir,{recursive:true,force:true});}});
test("Missing/crashed/oversized PDF helper and explicit abort are recoverable, never partial previews",async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),"resume-helper-")),pdf=Buffer.from("%PDF-1.7\n");
 try{await assert.rejects(parseResumePDF(pdf,path.join(dir,"missing"),new AbortController().signal),/could not start/);
 const executable=path.join(dir,"fake-parser");await writeFile(executable,'#!/bin/sh\nprintf broken\n',{mode:0o700});await assert.rejects(parseResumePDF(pdf,executable,new AbortController().signal),/reader failed/);
 await writeFile(executable,'#!/bin/sh\nexec /bin/sleep 30\n',{mode:0o700});const abort=new AbortController();const pending=parseResumePDF(pdf,executable,abort.signal);abort.abort();await assert.rejects(pending,/cancelled/);
 }finally{await rm(dir,{recursive:true,force:true});}
});
test("Pending import enables native Stop and disables Compact through mode guard",()=>{const s=menuState({phase:"idle",pendingStart:false,view:"full",pickerOpen:true,fullScreen:false,ready:true,quitting:false,importPending:true});assert.equal(s.stop.enabled,true);assert.equal(s.compact.enabled,false);});

test("A result after the absolute deadline is rejected before a delayed timer callback runs",async()=>{
 const s=setup(15);s.importer.choose(s.binding());s.chooser.resolve("file.txt");await settle();
 const until=performance.now()+25;while(performance.now()<until){} // Simulate brief main-event-loop pressure.
 s.reader.resolve(result());await Promise.resolve();await Promise.resolve();
 assert.equal(s.importer.snapshot().phase,"error");assert.equal(s.importer.snapshot().code,"timeout");assert.equal(s.importer.snapshot().result,undefined);assert.equal(s.practice.snapshot().profile.resumeText,"");
});
