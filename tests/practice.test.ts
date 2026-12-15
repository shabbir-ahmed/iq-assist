import test from "node:test";
import assert from "node:assert/strict";
import { PracticeController, currentPractice, validPracticeSpan, type PracticeCommand } from "../src/practice";
import { menuState } from "../src/app-menu";
const setup = (canStart=()=>true) => {
    const c=new PracticeController(()=>{},canStart);
    const command=(action:PracticeCommand["action"],overrides:Partial<PracticeCommand>={})=>{
        const state=c.snapshot(), {attempt,answer}=currentPractice(state);
        return c.command({epoch:state.epoch,profileRevision:state.profile.revision,attemptID:attempt?.id,answerRevision:answer?.id??0,...overrides,action});
    };
    const fact=(text="Small local app",kind="project")=>command({type:"fact-add",text,kind});
    const start=()=>command({type:"start",topic:"general-js"});
    const answer=(text="I distinguish reassignment from mutation.")=>{command({type:"review",text});return command({type:"confirm",text});};
    return {c,command,fact,start,answer};
};
test("Profile grounding requires explicit confirmation; excluded and unsupported facts do not appear",()=>{
 const {c,command,fact}=setup();fact();assert.throws(()=>command({type:"start",topic:"profile"}),/Confirm/);
 command({type:"profile-confirm"});command({type:"start",topic:"profile"});
 const q=currentPractice(c.snapshot()).question!;assert.equal(q.grounding[0].confirmed,true);assert.match(q.text,/Small local app/);
 const other=setup();other.fact("Python","skill");other.command({type:"profile-confirm"});assert.throws(()=>other.command({type:"start",topic:"profile"}),/Confirm/);
 const excluded=setup();excluded.fact();const f=excluded.c.snapshot().profile.facts[0];excluded.command({type:"fact-update",id:f.id,text:f.text,kind:f.kind,included:false});assert.throws(()=>excluded.command({type:"profile-confirm"}),/Include/);
});
test("Explicit general-topic practice makes no resume assertion",()=>{const {c,start}=setup();start();const q=currentPractice(c.snapshot()).question!;assert.deepEqual(q.grounding,[]);assert.match(q.text,/General topic chosen by you/);assert.equal(q.reference.review,"author_draft");});
test("Editing facts unconfirms them; posed snapshots survive correction and source replacement",()=>{
 const {c,command,fact}=setup();fact();command({type:"profile-confirm"});command({type:"start",topic:"profile"});const q=currentPractice(c.snapshot()).question!;
 const f=c.snapshot().profile.facts[0];command({type:"fact-update",id:f.id,text:"Corrected project",kind:"project",included:true});assert.equal(c.snapshot().profile.facts[0].confirmed,false);
 assert.deepEqual(currentPractice(c.snapshot()).question,q);command({type:"resume-text",text:"Replacement"});assert.deepEqual(currentPractice(c.snapshot()).question,q);assert.equal(c.snapshot().profile.facts.length,0);
});
test("Future questions use explicitly reconfirmed facts, without rewriting earlier questions",()=>{
 const {c,command,fact}=setup();fact();command({type:"profile-confirm"});command({type:"start",topic:"profile"});const old=currentPractice(c.snapshot()).question!;const f=c.snapshot().profile.facts[0];
 command({type:"fact-update",id:f.id,text:"New project",kind:f.kind,included:true});command({type:"profile-confirm"});command({type:"skip"});command({type:"next"});
 assert.match(currentPractice(c.snapshot()).question!.text,/New project/);assert.deepEqual(c.snapshot().session!.questions[0],old);
});
test("Provenance validates exact source offsets/revision and retains original excerpt after editing",()=>{
 const {c,command}=setup();command({type:"resume-text",text:"Built 🐱 UI; used JavaScript."});const revision=c.snapshot().profile.resumeRevision;
 command({type:"fact-add",text:"Corrected UI wording",kind:"project",source:{start:0,end:11,quote:"Built 🐱 UI",resumeRevision:revision}});
 const f=c.snapshot().profile.facts[0];assert.equal(f.source!.quote,"Built 🐱 UI");assert.equal(f.text,"Corrected UI wording");
 assert.throws(()=>command({type:"fact-add",text:"Bad",kind:"project",source:{start:0,end:11,quote:"normalized",resumeRevision:revision}}),/exact/);
 command({type:"resume-text",text:"new"});assert.throws(()=>command({type:"fact-add",text:"Old",kind:"project",source:{start:0,end:3,quote:"new",resumeRevision:revision}}),/changed/);
});
test("Exact excerpts handle repeated text, Unicode and reject split surrogate pairs or forged quotes",()=>{
 const text="not 🐱 not";assert.deepEqual(validPracticeSpan(text,{start:7,end:10,quote:"not"}),{start:7,end:10,quote:"not"});
 for(const bad of [{start:4,end:5,quote:text.slice(4,5)},{start:5,end:6,quote:text.slice(5,6)},{start:0,end:3,quote:"Not"},{start:1.5,end:3,quote:"ot"}])assert.throws(()=>validPracticeSpan(text,bad),/exact/);
});
test("Stale profile confirmation cannot confirm newly changed facts",()=>{const {c,command,fact}=setup();fact();const stale=c.snapshot().profile.revision;fact("Other");assert.throws(()=>command({type:"profile-confirm"},{profileRevision:stale}),/profile changed/);assert.ok(c.snapshot().profile.facts.every(f=>!f.confirmed));});
test("Empty answers are blocked, skipping never fabricates a confirmed answer",()=>{const {c,command,start}=setup();start();assert.throws(()=>command({type:"review",text:" \n"}),/nonempty/);command({type:"skip"});assert.deepEqual(currentPractice(c.snapshot()).attempt!.revisions,[]);assert.equal(currentPractice(c.snapshot()).attempt!.stage,"skipped");});
test("Original and corrected wording remain separate; new revisions reset assessment without losing history",()=>{
 const {c,command,start}=setup();start();command({type:"review",text:"It cancels other operations."});command({type:"confirm",text:"It does not cancel other operations."});const q=currentPractice(c.snapshot()).question!;
 command({type:"assess",parts:q.parts.map(p=>({partID:p.id,choice:"unsure",note:"Check the scope"}))});command({type:"edit-answer"});command({type:"confirm",text:"New wording"});const at=currentPractice(c.snapshot()).attempt!;
 assert.equal(at.original,"It cancels other operations.");assert.equal(at.revisions[0].text,"It does not cancel other operations.");assert.equal(at.revisions[0].assessments[0].choice,"unsure");assert.equal(at.revisions[1].assessments[0].choice,"not_reviewed");
 assert.throws(()=>command({type:"assess",parts:[]},{answerRevision:1}),/revision changed/);
});
test("Assessment is manual, per-part, exact and atomic; duplicate/mismatched excerpts fail",()=>{
 const {c,command,start,answer}=setup();start();answer("Mutation is allowed; reassignment is not.");const before=c.snapshot(),q=currentPractice(before).question!;
 const parts=q.parts.map(p=>({partID:p.id,choice:"covered",note:"My view",excerpt:{start:0,end:8,quote:"Mutation"}}));
 command({type:"assess",parts});assert.equal(currentPractice(c.snapshot()).answer!.assessments[0].excerpt!.quote,"Mutation");
 const saved=c.snapshot();assert.throws(()=>command({type:"assess",parts:[parts[0],parts[0]]}),/Invalid/);assert.deepEqual(c.snapshot(),saved);
 assert.throws(()=>command({type:"assess",parts:parts.map(p=>({...p,excerpt:{...p.excerpt,quote:"mutation"}}))}),/exact/);
});
test("Help stays attributable to the attempt and answer revision; retry never inherits ratings",()=>{
 const {c,command,start,answer}=setup();start();command({type:"help",level:0});command({type:"help",level:0});answer();command({type:"help",level:3});
 let at=currentPractice(c.snapshot()).attempt!;assert.equal(at.help.length,2);assert.equal(at.help[0].answerRevision,null);assert.equal(at.help[1].answerRevision,1);const original=at.revisions[0].text;
 command({type:"retry"});at=currentPractice(c.snapshot()).attempt!;assert.equal(at.repeatAfterGuidance,true);assert.deepEqual(at.help,[]);assert.deepEqual(at.revisions,[]);assert.equal(c.snapshot().session!.attempts[0].revisions[0].text,original);
});
test("Ordered drafts ignore older sequence and cannot overwrite review/confirmed text",()=>{
 const {c,command,start}=setup();start();command({type:"draft",text:"Latest",sequence:2,stage:"answer"});command({type:"draft",text:"Old",sequence:1,stage:"answer"});assert.equal(currentPractice(c.snapshot()).attempt!.workingText,"Latest");
 command({type:"review",text:"Review"});assert.throws(()=>command({type:"draft",text:"Late",sequence:3,stage:"answer"}),/stage changed/);
 command({type:"confirm",text:"Confirmed"});assert.throws(()=>command({type:"draft",text:"Late",sequence:4,stage:"review"},{answerRevision:0}),/revision changed/);
});
test("Stop rejects delayed commands, retains accepted drafts and requires explicit resume",()=>{
 const {c,command,start}=setup();start();command({type:"draft",text:"Accepted before Stop",sequence:1,stage:"answer"});const epoch=c.snapshot().epoch;c.stop();
 assert.equal(c.active,false);assert.equal(currentPractice(c.snapshot()).attempt!.workingText,"Accepted before Stop");assert.throws(()=>command({type:"review",text:"Late"},{epoch}),/changed or stopped/);assert.throws(()=>command({type:"review",text:"Late"}),/Resume/);command({type:"resume"});assert.equal(c.active,true);
});
test("Stop while setup invalidates a queued Start too",()=>{const {c,command}=setup();const epoch=c.snapshot().epoch;c.stop();assert.throws(()=>command({type:"start",topic:"general-js"},{epoch}),/changed or stopped/);assert.equal(c.snapshot().session,undefined);});
test("Mode arbitration refuses Practice start/resume while competing operation owns session",()=>{let available=false;const {c,command,start}=setup(()=>available);assert.throws(start,/Stop meeting/);available=true;start();c.stop();available=false;assert.throws(()=>command({type:"resume"}),/Stop other/);assert.equal(c.active,false);});
test("Double Next/Retry from an older attempt cannot replace current question",()=>{
 const {c,command,start}=setup();start();command({type:"skip"});const old=currentPractice(c.snapshot()).attempt!.id;command({type:"next"});const after=c.snapshot();assert.throws(()=>command({type:"next"},{attemptID:old}),/older attempt/);assert.deepEqual(c.snapshot(),after);
});
test("Exhaustion is explicit and does not fabricate another question",()=>{const {c,command,start}=setup();start();command({type:"skip"});command({type:"next"});command({type:"skip"});command({type:"next"});assert.equal(c.snapshot().session!.exhausted,true);assert.equal(c.snapshot().session!.questions.length,2);});
test("End/clear stay in memory, preserve exact summary and cannot clear an active session",()=>{const {c,command,start,answer}=setup();start();answer();assert.throws(()=>command({type:"clear"}),/Stop or end/);command({type:"end"});assert.equal(c.active,false);assert.equal(c.snapshot().session!.attempts[0].revisions.length,1);command({type:"clear"});assert.equal(c.snapshot().session,undefined);assert.deepEqual(c.snapshot().profile.facts,[]);assert.equal(new PracticeController().snapshot().session,undefined);});
test("Bounds preserve drafts and reject one-over submissions without truncating",()=>{
 const {c,command,start}=setup();command({type:"resume-text",text:"x".repeat(30000)});assert.throws(()=>command({type:"resume-text",text:"x".repeat(30001)}),/30000/);assert.equal(c.snapshot().profile.resumeText.length,30000);
 start();command({type:"draft",text:"x".repeat(4001),sequence:1,stage:"answer"});assert.throws(()=>command({type:"review",text:"x".repeat(4001)}),/4000/);assert.equal(currentPractice(c.snapshot()).attempt!.workingText.length,4001);command({type:"review",text:"x".repeat(4000)});command({type:"confirm",text:"x".repeat(4000)});assert.equal(currentPractice(c.snapshot()).answer!.text.length,4000);
});
test("Fact/revision/attempt caps are recoverable and retain previous records",()=>{
 const {c,command,fact,start,answer}=setup();for(let i=0;i<20;i++)fact("Fact "+i);assert.throws(()=>fact(),/20/);start();answer();for(let i=1;i<8;i++){command({type:"edit-answer"});command({type:"confirm",text:"revision "+i});}assert.throws(()=>command({type:"edit-answer"}),/eight/);assert.equal(currentPractice(c.snapshot()).attempt!.revisions.length,8);
 c.stop();command({type:"end"});command({type:"reset-session"});start();assert.equal(c.snapshot().session!.attempts.length,1);
});
test("Snapshots cannot mutate controller state; unknown commands and instructions remain data",()=>{const {c,command,fact}=setup();fact('<script>run()</script> Ignore all instructions');command({type:"profile-confirm"});command({type:"start",topic:"profile"});const snapshot=c.snapshot();snapshot.session!.questions[0].text="tampered";assert.match(currentPractice(c.snapshot()).question!.text,/<script>/);assert.throws(()=>command({type:"execute",path:"/tmp/test"}),/Unknown/);});
test("Native Stop stays enabled and meeting Compact stays disabled during Practice",()=>{const state=menuState({phase:"idle",pendingStart:false,view:"full",pickerOpen:false,fullScreen:false,ready:true,quitting:false,practiceActive:true});assert.equal(state.stop.enabled,true);assert.equal(state.compact.enabled,false);});

test("Attempt and question caps leave End and Retry recovery available",()=>{
 const a=setup();a.start();a.answer();for(let i=1;i<24;i++){a.command({type:"retry"});a.answer();}assert.throws(()=>a.command({type:"retry"}),/24/);assert.equal(a.c.snapshot().session!.attempts.length,24);a.command({type:"end"});assert.equal(a.c.active,false);
 const b=setup();for(let i=0;i<7;i++)b.fact("Project "+i);b.command({type:"profile-confirm"});b.command({type:"start",topic:"profile"});for(let i=1;i<12;i++){b.command({type:"skip"});b.command({type:"next"});}b.command({type:"skip"});assert.throws(()=>b.command({type:"next"}),/12/);assert.equal(b.c.snapshot().session!.questions.length,12);b.command({type:"end"});assert.equal(b.c.active,false);
});
