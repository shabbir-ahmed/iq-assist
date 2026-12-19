import test from "node:test";
import assert from "node:assert/strict";
import {EventEmitter} from "node:events";
import {PassThrough} from "node:stream";
import type {ChildProcessWithoutNullStreams} from "node:child_process";
import {GuidedInterviewController} from "../src/guided-interview";
import {GuidedSpeech} from "../src/guided-speech";
import type {GuidedAnswerBinding} from "../src/guided-speech-types";
class Child extends EventEmitter {
 stdout=new PassThrough();stderr=new PassThrough();stdin=new PassThrough();commands:string[]=[];kills:string[]=[];
 constructor(){super();this.stdin.on("data",b=>this.commands.push(String(b)));}
 kill(signal:string){this.kills.push(signal);return true;}
 send(raw:any){this.stdout.write(JSON.stringify(raw)+"\n");}
 close(){this.emit("close",0);}
}
const delay=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms));
const words=(text:string,final=false,startMs=0,endMs=1000)=>({type:"transcript",source:"microphone",text,final,startMs,endMs});
function setup(limits={}){
 let now=0,voiceBusy=false,available=true,mic:GuidedSpeech|undefined;const children:Child[]=[];
 const c=new GuidedInterviewController(s=>mic?.observe(s),()=>available&&!voiceBusy&&!mic?.busy,()=>now);
 mic=new GuidedSpeech({coordinator:c,spawn:()=>{const child=new Child();children.push(child);return child as unknown as ChildProcessWithoutNullStreams;},canRecord:()=>available&&!voiceBusy,changed:()=>{},limits:{startupMs:500,killMs:20,...limits}});
 const m=mic,binding=():GuidedAnswerBinding=>{const s=c.snapshot(),q=s.session!,t=q.turns.at(-1)!;return {epoch:s.epoch,setupRevision:s.setup.revision,sessionID:q.id,sessionRevision:q.revision,turnID:t.id,answerRevision:t.answerRevision};};
 const act=(type:string,fields={})=>{const s=c.snapshot();return c.act({epoch:s.epoch,setupRevision:s.setup.revision,...(s.session?binding():{}),action:{type,...fields}});};
 const confirm=()=>c.confirmSource({text:""},c.binding(),{role:"software-engineer",level:"unspecified",entries:[],manual:[{kind:"project",text:"My dashboard"},{kind:"skill",text:"JavaScript"}]});
 const at=()=>c.snapshot().session!.turns.at(-1)!;
 const start=()=>{confirm();act("start");};
 const record=(ready=true)=>{m.record(binding());const child=children.at(-1)!;if(ready)child.send({type:"practice_recording",source:"microphone"});return child;};
 const stop=()=>{m.stop(binding());children.at(-1)?.close();};
 const cleanup=()=>{m.interrupt();for(const child of children)child.close();};
 return {c,m,binding,act,confirm,start,record,stop,at,children,cleanup,advance:(ms:number)=>now+=ms,voice:(v:boolean)=>voiceBusy=v,available:(v:boolean)=>available=v};
}
test("Start, profile confirmation, question lookup and Resume never create microphone children",()=>{
 const t=setup();t.start();assert.equal(t.children.length,0);const b=t.binding();t.c.playbackTarget(b,"question");t.act("pause");t.advance(5000);t.act("resume");assert.equal(t.children.length,0);assert.equal(t.at().speech,undefined);t.cleanup();
});
test("Record requires current full binding, active session, empty attempt and free output/input ownership",()=>{
 const t=setup();assert.throws(()=>t.m.record({} as GuidedAnswerBinding));t.start();const b=t.binding();for(const patch of [{epoch:b.epoch-1},{setupRevision:b.setupRevision+1},{sessionID:"old"},{sessionRevision:b.sessionRevision+1},{turnID:"old"},{answerRevision:1}])assert.throws(()=>t.m.record({...b,...patch}));assert.equal(t.children.length,0);t.voice(true);assert.throws(()=>t.record());t.voice(false);t.act("draft",{text:"A typed answer",sequence:1});assert.throws(()=>t.record());t.act("new-answer");t.record();assert.equal(t.children.length,1);assert.throws(()=>t.record());t.cleanup();
});
test("Interim/final capture keeps source immutable, Finish allows a tentative tail, and Confirm uses candidate correction",()=>{
 const t=setup();t.start();const child=t.record();child.send(words("I claimed fifty",false));child.send(words("I did not claim 50%. 🐱",true));child.send(words("Wrong replacement",false));assert.equal(t.at().workingText,"I did not claim 50%. 🐱");
 assert.throws(()=>t.act("draft",{text:"Editing live text",sequence:1}));assert.throws(()=>t.act("submit",{text:"Premature"}));assert.throws(()=>t.act("skip"));assert.throws(()=>t.c.playbackTarget(t.binding(),"question"));
 t.m.finish(t.binding());assert.equal(t.at().speech!.status,"finishing");child.send(words("Tentative tail",false,1000,2000));child.send({type:"practice_finished",source:"microphone",complete:true});child.close();
 assert.equal(t.at().stage,"review");assert.equal(t.at().confirmed,undefined);assert.equal(t.at().original,"I did not claim 50%. 🐱 Tentative tail");assert.equal(t.at().speech!.unfinished,true);
 const original=t.at().speech;t.act("draft",{text:"I did not measure an improvement.",sequence:1});assert.deepEqual(t.at().speech,original);t.act("submit",{text:"I did not measure an improvement."});const s=t.c.snapshot().session!;assert.equal(s.turns[0].confirmed!.source,"microphone");assert.equal(s.turns[0].original,"I did not claim 50%. 🐱 Tentative tail");const answer=s.turns[1].plan.evidence.find(e=>e.kind==="answer")!;assert.equal(answer.source,"microphone");assert.equal(answer.quote,"I did not measure an improvement.");assert.equal(t.c.playbackTarget(t.binding(),"question").text,s.turns[1].plan.question);assert.equal(t.children.length,1);t.cleanup();
});
test("A finalized take still enters unconfirmed Review and retains final segment metadata",()=>{
 const t=setup();t.start();const child=t.record();child.send(words("I checked the result.",true));t.m.finish(t.binding());child.send({type:"practice_finished",source:"microphone",complete:true});child.close();assert.equal(t.at().stage,"review");assert.equal(t.at().speech!.unfinished,false);assert.equal(t.at().speech!.segments[0].final,true);assert.equal(t.at().confirmed,undefined);t.cleanup();
});
test("Dedicated Stop freezes partial wording immediately and late finals cannot mutate source or edits",()=>{
 const t=setup();t.start();const child=t.record();child.send(words("Not fifteen",false));t.m.stop(t.binding());const frozen=t.at();child.send(words("Late fifty",true));child.send({type:"practice_finished",source:"microphone",complete:true});assert.deepEqual(t.at(),frozen);assert.equal(t.m.busy,true);child.close();assert.equal(t.m.busy,false);t.act("draft",{text:"Not fifteen. Corrected by me.",sequence:1});assert.equal(t.at().speech!.originalText,"Not fifteen");t.act("submit",{text:"Not fifteen. Corrected by me."});assert.equal(t.c.snapshot().session!.turns[0].speech!.unfinished,true);t.cleanup();
});
test("Pause during startup cancels a late permission grant; Resume never starts another take",()=>{
 const t=setup();t.start();const child=t.record(false),b=t.binding();t.act("pause");const frozen=t.c.snapshot();child.send({type:"practice_recording",source:"microphone"});child.send(words("Late grant",true));assert.deepEqual(t.c.snapshot(),frozen);assert.equal(t.m.snapshot().phase,"stopped");assert.throws(()=>t.act("resume"));child.close();t.advance(999999);t.act("resume");assert.equal(t.children.length,1);assert.equal(t.at().stage,"review");assert.equal(t.at().speech!.status,"stopped");assert.throws(()=>t.m.finish(b));assert.throws(()=>t.record());t.cleanup();
});
test("Pause while recording/finishing preserves the last accepted source and does not confirm or resume input",()=>{
 for(const finish of [false,true]){const t=setup();t.start();const child=t.record();child.send(words("Before Pause",false));if(finish)t.m.finish(t.binding());t.act("pause");const frozen=t.at();child.send(words("After Pause",true));assert.deepEqual(t.at(),frozen);assert.equal(frozen.original,"Before Pause");assert.equal(frozen.speech!.unfinished,true);child.close();t.act("resume");assert.equal(t.children.length,1);assert.equal(t.at().confirmed,undefined);t.cleanup();}
});
test("End, global Stop and expiry freeze source terminally and reject late recognition",()=>{
 for(const action of ["end","stop","expire"]){const t=setup();t.start();const child=t.record();child.send(words("Accepted source",false));if(action==="end")t.act("end");else if(action==="stop")t.c.stop();else{t.advance(900001);t.c.tick();}const frozen=t.c.snapshot();child.send(words("Late replacement",true));assert.deepEqual(t.c.snapshot(),frozen);assert.equal(t.at().speech!.unfinished,true);assert.equal(t.at().original,"Accepted source");assert.equal(t.at().confirmed,undefined);child.close();assert.throws(()=>t.record());t.cleanup();}
});
test("A queued recognition event past the deadline cannot beat the interval or confirm an answer",()=>{
 const t=setup();t.start();const child=t.record();child.send(words("Before deadline",true));t.advance(900001);child.send(words("After deadline",true,1000,2000));assert.equal(t.c.snapshot().session!.phase,"expired");assert.equal(t.at().workingText,"Before deadline");assert.equal(t.at().speech!.segments.length,1);assert.equal(t.at().confirmed,undefined);t.cleanup();
});
test("Retake keeps source and correction, and stale Finish/Stop/End/draft cannot affect a new attempt",()=>{
 const t=setup();t.start();const first=t.record();first.send(words("Original first",false));t.stop();t.act("draft",{text:"Candidate correction",sequence:1});const b=t.binding();t.act("new-answer");assert.equal(t.at().previousAnswers[0].speech!.originalText,"Original first");assert.equal(t.at().previousAnswers[0].workingText,"Candidate correction");assert.equal(t.at().answerRevision,1);const second=t.record();assert.throws(()=>t.m.finish(b));assert.throws(()=>t.m.stop(b));assert.throws(()=>t.c.act({...b,action:{type:"end"}}));assert.throws(()=>t.c.act({...b,action:{type:"draft",sequence:2,text:"stale"}}));assert.equal(t.m.snapshot().phase,"recording");second.send(words("Second original",true));t.stop();assert.equal(t.at().speech!.originalText,"Second original");assert.equal(t.at().speech!.segments.length,1);t.cleanup();
});
test("Four-attempt cap preserves the current and three earlier answers without erasing sources",()=>{
 const t=setup();t.start();for(let i=0;i<4;i++){const child=t.record();child.send(words("Source "+i,true));t.stop();if(i<3)t.act("new-answer");}assert.equal(t.at().previousAnswers.length,3);assert.throws(()=>t.act("new-answer"));assert.equal(t.at().speech!.originalText,"Source 3");assert.equal(t.at().previousAnswers[0].speech!.originalText,"Source 0");t.cleanup();
});
test("Permission/model/format failures keep empty original source separate from a confirmed typed fallback",()=>{
 for(const stage of ["microphone_permission","speech_model_missing","microphone_format"]){const t=setup();t.start();const child=t.record(false);child.send({type:"error",stage});child.close();assert.equal(t.at().stage,"review");assert.equal(t.at().speech!.originalText,"");assert.equal(t.at().speech!.unfinished,true);t.act("draft",{text:"Typed recovery",sequence:1});t.act("submit",{text:"Typed recovery"});assert.equal(t.c.snapshot().session!.turns[0].confirmed!.source,"typed");assert.equal(t.c.snapshot().session!.turns[0].speech!.originalText,"");t.cleanup();}
});
test("Device loss, helper exit and invalid protocol retain available source and allow typed review",()=>{
 for(const mode of ["device","exit","bad"]){const t=setup();t.start();const child=t.record();child.send(words("Available before failure",false));if(mode==="device")child.send({type:"practice_stopped",source:"microphone",reason:"microphone_unavailable"});else if(mode==="exit")child.close();else child.stdout.write("bad-json\n");assert.equal(t.at().speech!.status,"error");assert.equal(t.at().original,"Available before failure");assert.equal(t.at().stage,"review");assert.equal(t.at().speech!.unfinished,true);t.cleanup();}
});
test("Stalled Finish has a bounded deadline and preserves an unfinished source for review",async()=>{
 const t=setup({finishMs:10});t.start();const child=t.record();child.send(words("Before Finish",false));t.m.finish(t.binding());await delay(15);assert.equal(t.at().speech!.status,"stopped");assert.equal(t.at().stage,"review");assert.equal(t.at().speech!.unfinished,true);const frozen=t.at();child.send(words("Late Finish",true));assert.deepEqual(t.at(),frozen);t.cleanup();
});
test("Startup/take limits and forced teardown keep ownership until actual child close",async()=>{
 for(const limits of [{startupMs:6,killMs:6},{recordMs:6,killMs:6}]){const t=setup(limits);t.start();const child=t.record('recordMs' in limits);await delay(25);assert.ok(["error","limit"].includes(t.at().speech!.status));assert.equal(t.m.busy,true);assert.ok(child.kills.includes("SIGKILL"));assert.throws(()=>t.act("resume"));child.close();assert.equal(t.m.busy,false);t.cleanup();}
});
test("Source overflow retains earlier accepted slices and requires candidate shortening before Confirm",()=>{
 const t=setup();t.start();const child=t.record();for(let i=0;i<3;i++)child.send(words("x".repeat(6000),true,i*1000,(i+1)*1000));assert.equal(t.at().speech!.status,"limit");assert.equal(t.at().speech!.originalText.length,12001);assert.equal(t.at().speech!.segments.length,2);assert.equal(t.at().speech!.truncated,true);child.close();assert.throws(()=>t.act("submit",{text:t.at().workingText}));assert.throws(()=>t.act("submit",{text:" "}));t.act("draft",{text:"Shortened by me",sequence:1});t.act("submit",{text:"Shortened by me"});assert.equal(t.c.snapshot().session!.turns[0].speech!.originalText.length,12001);t.cleanup();
});
test("New session and clear do not inherit audio, sources or implicit Record intent",()=>{
 const t=setup();t.start();const child=t.record();child.send(words("Old session source",true));t.c.stop();child.close();t.act("reset-session");t.act("start");assert.equal(t.at().speech,undefined);assert.equal(t.at().workingText,"");assert.equal(t.children.length,1);t.act("end");t.act("clear");assert.equal(t.c.snapshot().session,undefined);assert.equal(t.children.length,1);t.cleanup();
});
