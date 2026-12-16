import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import path from 'node:path';
import {planGuidedQuestion,guidedPlannerToken,canPublishGuidedQuestion} from '../src/guided-question-planner.ts';
const args=process.argv.slice(2),at=args.indexOf('--out');if(at<0||!args[at+1])throw Error('Use --out <new qualification/local directory>');
const out=path.resolve(args[at+1]),root=process.cwd(),sha=v=>createHash('sha256').update(v).digest('hex');
const fixtureBytes=await readFile('tests/fixtures/guided-planner-v2.json'),fixture=JSON.parse(fixtureBytes);
await mkdir(path.dirname(out),{recursive:true});await mkdir(out,{mode:0o700});
const sourceFiles=['src/guided-question-types.ts','src/guided-question-planner.ts','scripts/evaluate-guided-planner.mjs','docs/GUIDED_QUESTION_PLANNER.md'];
const sourceSHA256=Object.fromEntries(await Promise.all(sourceFiles.map(async f=>[f,sha(await readFile(f))])));
const freeze={startedAt:new Date().toISOString(),scope:fixture.scope,fixtureSHA256:sha(fixtureBytes),sourceSHA256,node:process.version,architecture:process.arch,planned:fixture.cases.map(c=>({id:c.id,group:c.group,expected:c.expected})),inference:false,microphone:false,playback:false,independentReview:'owner-deferred'};
await writeFile(path.join(out,'freeze.json'),JSON.stringify(freeze,null,2)+'\n',{flag:'wx',mode:0o600});
const records=[],oldFetch=globalThis.fetch;let networkAttempts=0;
globalThis.fetch=async()=>{networkAttempts++;throw Error('Network forbidden in planner qualification');};
try{for(const row of fixture.cases){
 let cursor=0;
 const facts=(row.facts??[{id:'f1',text:row.factText??'A scheduling UI',sourceQuote:row.factText??'A scheduling UI',confirmed:row.confirmed??true}]).map(f=>{const start=cursor;cursor+=f.sourceQuote.length+1;return {id:f.id,kind:row.factKind??'project',text:f.text,confirmed:f.confirmed,included:true,revision:1,source:{start,end:start+f.sourceQuote.length,quote:f.sourceQuote,resumeRevision:1},sourceText:f.sourceQuote};});
 const hasAnswer=typeof row.answer==='string';
 const context={sessionID:'fixture-session',epoch:1,revision:1,profileRevision:1,turnID:'turn-'+row.id,attemptID:'attempt-'+row.id,phase:'thinking',deadlineMs:900000,role:row.role??'software-engineer',facts,askedKeys:[],...(hasAnswer?{answer:{id:'answer-'+row.id,revision:1,text:row.answer,source:'microphone',status:'captured',unfinished:row.unfinished??false}}:{})};
 const request={token:guidedPlannerToken(context),mode:hasAnswer?'follow_up':'opening'},record={id:row.id,group:row.group,expected:row.expected,context,request};
 const start=performance.now();
 try{
  const plan=planGuidedQuestion(context,request,1000);record.plan=plan;
  assert.equal(plan.action,row.expected.action);assert.equal(plan.templateID,row.expected.templateID);
  assert.equal(plan.modelCalled,false);assert.ok(canPublishGuidedQuestion(plan,context,1000));assert.deepEqual(plan,planGuidedQuestion(context,request,1000));
  assert.ok(plan.question.length<=500&&plan.question.split(/\s+/).length<=45);assert.equal((plan.question.match(/\?/g)||[]).length,1);assert.ok(plan.question.endsWith('?'));assert.ok(!/NASA|BANANA|PRIVATE_CONTACT|fifty engineers|factID/.test(plan.question));
  for(const e of plan.evidence){
   if(e.kind==='fact'){const fact=context.facts.find(f=>f.id===e.id);assert.ok(fact?.confirmed&&fact.included);assert.equal(e.text,fact.text);assert.equal(e.revision,fact.revision);assert.deepEqual(e.cvSource,fact.source);}
   else{assert.equal(e.id,context.answer.id);assert.equal(e.quote,context.answer.text.slice(e.start,e.end));assert.equal(e.textHash,sha(context.answer.text));assert.equal(e.status,'captured_unconfirmed');assert.equal(e.revision,context.answer.revision);}
  }
  assert.ok(!canPublishGuidedQuestion(plan,{...context,phase:'stopped',epoch:2},1000));assert.ok(!canPublishGuidedQuestion(plan,context,900000));
  record.status='PASS';
 }catch(error){record.status='FAIL';record.error=error.stack;}
 record.wallMs=performance.now()-start;records.push(record);console.log(record.status+': '+row.id);
}}finally{globalThis.fetch=oldFetch;}
await writeFile(path.join(out,'records.json'),JSON.stringify(records,null,2)+'\n',{flag:'wx',mode:0o600});
const report={completedAt:new Date().toISOString(),status:records.every(r=>r.status==='PASS')&&networkAttempts===0?'PASS':'FAIL',qualification:'authored-policy-only; independent quality/usefulness not qualified',freeze,groups:[...new Set(records.map(r=>r.group))].map(group=>({group,planned:records.filter(r=>r.group===group).length,passed:records.filter(r=>r.group===group&&r.status==='PASS').length})),networkAttempts,modelCalls:0,recordSHA256:sha(await readFile(path.join(out,'records.json'))),productionIntegrated:false,notRun:['Guided UI/controller integration, actual CV extraction or physical audio','Independent source/content/usefulness review or human interview accuracy','Automatic grading, voice/ASR inference or web research']};
await writeFile(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx',mode:0o600});console.log('Evidence: '+path.join(out,'report.json'));if(report.status!=='PASS')process.exitCode=1;
