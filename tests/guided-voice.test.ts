import test from "node:test";
import assert from "node:assert/strict";
import {EventEmitter} from "node:events";
import {PassThrough} from "node:stream";
import type {ChildProcessWithoutNullStreams} from "node:child_process";
import {createHash} from "node:crypto";
import {GuidedVoice} from "../src/guided-voice";
import {GuidedInterviewController} from "../src/guided-interview";
import {guidedVoicePreview,type GuidedVoiceBinding} from "../src/guided-voice-types";
const voices={type:"voices",voices:[{id:"samantha",name:"Samantha",language:"en-US",gender:2,quality:1},{id:"fred",name:"Fred",language:"en-US",gender:1,quality:1}]};
const sleep=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms));
class Child extends EventEmitter {
 stdout=new PassThrough();stderr=new PassThrough();stdin=new PassThrough();kills:string[]=[];inputs:string[]=[];
 constructor(){super();this.stdin.on("data",chunk=>this.inputs.push(chunk.toString()));}
 kill(signal:string){this.kills.push(signal);return true;}
 send(data:any){this.stdout.write(JSON.stringify(data)+"\n");}
 close(){this.emit("close",0);}
 get request(){return this.inputs.filter(s=>s.startsWith("{")).map(s=>JSON.parse(s))[0];}
 event(type:string,extra={}){const r=this.request;this.send({type,requestID:r.requestID,voiceID:r.voiceID,textSHA256:createHash("sha256").update(r.text).digest("hex"),...extra});}
}
function setup(options:Record<string,unknown>={}) {
 let now=0,available=true,listing:any=structuredClone(voices),voice:GuidedVoice|undefined;
 const children:Child[]=[];
 const c=new GuidedInterviewController(s=>voice?.observe(s),()=>available&&!voice?.busy,()=>now);
 const binding=():GuidedVoiceBinding=>{const s=c.snapshot(),q=s.session;return {epoch:s.epoch,setupRevision:s.setup.revision,sessionID:q?.id,sessionRevision:q?.revision,turnID:q?.turns.at(-1)?.id};};
 const action=(type:string,fields={})=>c.act({...binding(),action:{type,...fields}});
 voice=new GuidedVoice({list:async()=>listing,spawn:()=>{const child=new Child();children.push(child);return child as unknown as ChildProcessWithoutNullStreams;},resolve:(b,p)=>{if(!available)throw Error("Competing owner");return c.playbackTarget(b,p);},changed:()=>{},startupMs:200,killMs:15,...options});
 const v=voice;
 const confirm=()=>c.confirmSource({text:""},c.binding(),{role:"software-engineer",level:"unspecified",entries:[],manual:[{kind:"project",text:"My dashboard"},{kind:"skill",text:"JavaScript"}]});
 const start=()=>{confirm();action("start");};
 const load=()=>v.refresh(v.snapshot().version);
 const play=(purpose:"preview"|"question"="question")=>{v.play(v.snapshot().version,binding(),purpose);return children.at(-1)!;};
 const ready=(purpose:"preview"|"question"="question")=>{const child=play(purpose);child.send({type:"ready"});return child;};
 const cleanup=()=>{v.cancelAll();for(const child of children)child.close();};
 return {v,c,children,binding,action,confirm,start,load,play,ready,cleanup,advance:(ms:number)=>now+=ms,setAvailable:(x:boolean)=>available=x,setListing:(x:any)=>listing=x};
}
test("Voice discovery/selection starts no audio and missing selected IDs are never substituted",async()=>{
 const t=setup();assert.throws(()=>t.play("preview"));await t.load();assert.equal(t.children.length,0);assert.equal(t.v.snapshot().selectedID,"samantha");assert.throws(()=>t.v.select(t.v.snapshot().version,"missing"));t.v.select(t.v.snapshot().version,"fred");t.setListing({...voices,voices:[voices.voices[0]]});await t.load();assert.equal(t.v.snapshot().selectedID,"fred");assert.match(t.v.snapshot().message,/unavailable/);assert.throws(()=>t.play("preview"));assert.equal(t.children.length,0);t.cleanup();
});
test("Explicit preview sends only fixed text after ready; duplicate actions cannot spawn",async()=>{
 const t=setup();await t.load();const version=t.v.snapshot().version,child=t.play("preview");assert.deepEqual(child.inputs,[]);assert.throws(()=>t.v.play(version,t.binding(),"preview"));child.send({type:"ready"});assert.equal(child.request.text,guidedVoicePreview);assert.equal(child.request.voiceID,"samantha");child.event("speaking");child.event("finished",{isSpeaking:false});assert.equal(t.v.snapshot().phase,"finished");assert.equal(t.v.busy,true);child.close();assert.equal(t.v.busy,false);assert.equal(t.c.snapshot().session,undefined);t.cleanup();
});
test("Play sends the exact posed question and source-backed follow-up without changing answers",async()=>{
 const t=setup();await t.load();t.start();let child=t.ready();assert.equal(child.request.text,t.c.snapshot().session!.turns[0].plan.question);child.event("speaking");child.event("finished",{isSpeaking:false});child.close();assert.equal(t.c.snapshot().session!.turns[0].confirmed,undefined);
 t.action("submit",{text:"I did not measure an improvement."});child=t.ready();assert.equal(child.request.text,t.c.snapshot().session!.turns[1].plan.question);assert.equal(t.c.snapshot().session!.turns[1].plan.templateID,"outcome-evidence");assert.ok(!child.request.text.includes("I did not measure"));t.cleanup();
});
test("Pause before ready rejects late start and Resume revalidates the same question after long paused time",async()=>{
 const t=setup();await t.load();t.start();const child=t.play(),old=t.binding();t.action("pause");assert.equal(t.v.snapshot().phase,"stopping");assert.ok(child.kills.includes("SIGTERM"));child.send({type:"ready"});assert.equal(child.request,undefined);assert.equal(t.v.busy,true);assert.throws(()=>t.action("resume"));child.close();t.advance(2000000);t.action("resume");assert.equal(t.children.length,1);assert.throws(()=>t.c.playbackTarget(old,"question"));assert.equal(t.ready().request.text,t.c.snapshot().session!.turns[0].plan.question);t.cleanup();
});
test("Speaking Pause/Resume keeps the question and draft and never starts another utterance automatically",async()=>{
 const t=setup();await t.load();t.start();t.action("draft",{text:"My unsubmitted answer 🐱",sequence:1});const child=t.ready();child.event("speaking");const before=t.c.snapshot();t.action("pause");child.close();t.advance(999999);t.action("resume");assert.equal(t.children.length,1);assert.equal(t.c.snapshot().session!.turns[0].workingText,before.session!.turns[0].workingText);assert.equal(t.c.snapshot().session!.turns[0].id,before.session!.turns[0].id);t.cleanup();
});
test("End, coordinator Stop and absolute expiry cancel output and reject prior bindings",async()=>{
 for(const finish of ["end","stop","expire"]){const t=setup();await t.load();t.start();const child=t.ready(),old=t.binding();child.event("speaking");if(finish==="end")t.action("end");else if(finish==="stop")t.c.stop();else{t.advance(900001);t.c.tick();}assert.equal(t.v.snapshot().phase,"stopping");assert.throws(()=>t.c.playbackTarget(old,"question"));child.close();assert.throws(()=>t.play());assert.equal(t.children.length,1);t.cleanup();}
});
test("Confirm/continue and Skip cancel old output; late finished events cannot mutate the next turn",async()=>{
 for(const type of ["submit","skip"]){const t=setup();await t.load();t.start();const child=t.ready(),old=t.binding();child.event("speaking");t.action(type,type==="submit"?{text:"My contribution was the UI."}:{});assert.equal(t.v.snapshot().phase,"stopping");assert.throws(()=>t.c.playbackTarget(old,"question"));child.event("finished",{isSpeaking:false});assert.equal(t.v.snapshot().phase,"stopping");child.close();assert.equal(t.children.length,1);t.cleanup();}
});
test("Dedicated Stop preserves active session/draft; a stale Stop cannot interrupt a newer playback",async()=>{
 const t=setup();await t.load();t.start();t.action("draft",{text:"An answer",sequence:1});const child=t.ready(),generation=t.v.snapshot().generation;child.event("speaking");const before=t.c.snapshot();t.v.stop(generation);assert.deepEqual(t.c.snapshot(),before);child.close();assert.match(t.v.snapshot().message,/Playback stopped/);const next=t.ready();assert.throws(()=>t.v.stop(generation));next.event("speaking");child.event("finished",{isSpeaking:false});assert.equal(t.v.snapshot().phase,"speaking");t.cleanup();
});
test("Wrong voice/text/request binding, duplicate ready and malformed/excessive replies stop safely",async()=>{
 for(const mode of ["voice","hash","request","ready","json","excess"]){const t=setup();await t.load();t.start();const child=t.ready();if(mode==="ready")child.send({type:"ready"});else if(mode==="json")child.stdout.write("bad-json\n");else if(mode==="excess")child.stdout.write("x".repeat(65537));else child.event("speaking",mode==="voice"?{voiceID:"fred"}:mode==="hash"?{textSHA256:"wrong"}:{requestID:"wrong"});assert.equal(t.v.snapshot().phase,"error");assert.ok(child.kills.includes("SIGTERM"));t.cleanup();}
});
test("Native unavailability is visible without voice substitution or microphone fallback",async()=>{
 const t=setup();await t.load();t.start();const child=t.ready();child.event("error",{stage:"voice_unavailable"});assert.equal(t.v.snapshot().selectedID,"samantha");assert.match(t.v.snapshot().message,/unavailable.*no voice was substituted/);assert.equal(t.children.length,1);t.cleanup();
});
test("Competing owners and stale bindings refuse playback before a child exists",async()=>{
 const t=setup();await t.load();t.start();const b=t.binding();t.setAvailable(false);assert.throws(()=>t.play());t.setAvailable(true);t.action("pause");assert.throws(()=>t.v.play(t.v.snapshot().version,b,"question"));assert.equal(t.children.length,0);t.cleanup();
});
test("Revalidation at ready refuses elapsed deadlines before the interval callback",async()=>{
 const t=setup();await t.load();t.start();const child=t.play();t.advance(900001);child.send({type:"ready"});assert.equal(child.request,undefined);assert.equal(t.c.snapshot().session!.phase,"expired");assert.equal(t.v.snapshot().phase,"stopping");t.cleanup();
});
test("Startup timeout and forced termination retain ownership until actual process close",async()=>{
 const t=setup({startupMs:8,killMs:8});await t.load();t.start();const child=t.play();await sleep(35);assert.equal(t.v.snapshot().phase,"error");assert.equal(t.v.busy,true);assert.equal(t.v.snapshot().forcedStop,true);assert.ok(child.kills.includes("SIGKILL"));assert.throws(()=>t.play());child.close();assert.equal(t.v.busy,false);t.cleanup();
});
test("Playback timeout, unexpected exit and spawn failure preserve the typed path",async()=>{
 const t=setup({playbackMs:8});await t.load();t.start();const child=t.ready();child.event("speaking");await sleep(12);assert.equal(t.v.snapshot().phase,"error");child.close();const next=t.ready();next.close();assert.equal(t.v.snapshot().phase,"error");assert.equal(t.c.snapshot().session!.phase,"active");t.cleanup();
 const bad=setup({spawn:()=>{throw Error("No executable");}});await bad.load();bad.start();bad.play();assert.equal(bad.v.snapshot().phase,"error");assert.equal(bad.v.busy,false);bad.cleanup();
});
test("Invalid inventory and canceled late discovery cannot select or start audio",async()=>{
 const t=setup();t.setListing({...voices,voices:[voices.voices[0],voices.voices[0]]});await t.load();assert.equal(t.v.snapshot().inventory,"error");assert.equal(t.v.snapshot().voices.length,0);assert.equal(t.children.length,0);t.cleanup();
 let resolve!:(v:any)=>void;const late=setup({list:()=>new Promise(r=>resolve=r)});const pending=late.load();late.v.cancelAll();resolve(voices);await pending;assert.equal(late.v.snapshot().inventory,"idle");assert.equal(late.v.snapshot().selectedID,"");assert.equal(late.children.length,0);late.cleanup();
});

test("A queued speaking/finished reply after deadline cannot publish success before the interval fires",async()=>{
 for(const phase of ["speaking","finished"]){const t=setup();await t.load();t.start();const child=t.ready();if(phase==="finished")child.event("speaking");t.advance(900001);child.event(phase,{isSpeaking:false});assert.equal(t.c.snapshot().session!.phase,"expired");assert.equal(t.v.snapshot().phase,"stopping");t.cleanup();}
});
