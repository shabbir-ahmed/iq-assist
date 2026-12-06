import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import path from 'node:path';
import { openDesktop, waitFor, chooseProcess } from './desktop-test.mjs';
const version=JSON.parse(await readFile('package.json','utf8')).version;
const bundle=path.resolve(`dist/v${version}/Interview Question Assistant-darwin-arm64/Interview Question Assistant.app`);
const helper=path.join(bundle,'Contents/Resources/InterviewAudioHelper.app/Contents/MacOS/InterviewAudioHelper');
const out=path.resolve('qualification/local/context-prompts');await mkdir(out,{recursive:true});
const run=new Date().toISOString().replace(/[:.]/g,'-');
const phrases=[
 'Describe a project you led.', 'I built an API.', 'Your role?', 'My role was implementation.',
 'What was the most difficult part?', 'I improved the cache.', 'You used a queue, right?', 'And lastly we have.',
];
const report={version,startedAt:new Date().toISOString(),scope:'Generated English speech through actual selected-process capture, Apple local recognition, contextual extraction and packaged DOM. No transcript injection, human accuracy or visible latency claim.',phrases,checks:[],artifactsSHA256:{}};
for(const f of ['Contents/Info.plist','Contents/Resources/app.asar','Contents/Resources/InterviewAudioHelper.app/Contents/MacOS/InterviewAudioHelper'])report.artifactsSHA256[f]=createHash('sha256').update(await readFile(path.join(bundle,f))).digest('hex');
const record=(name,details)=>{report.checks.push({name,status:'PASS',details});console.log('PASS: '+name);};
let desktop,player;
try {
 const files=[];
 for(const [i,phrase] of phrases.entries()){
  const aiff=path.join(out,`context-${run}-${i}.aiff`),wav=aiff+'.wav';
  execFileSync('/usr/bin/say',['-v',i%2?'Daniel':'Samantha','-r','160','-o',aiff,phrase],{timeout:30000});
  execFileSync('/usr/bin/afconvert',['-f','WAVE','-d','LEI16',aiff,wav]);files.push(wav);
 }
 const fixture=path.join(out,`context-${run}.wav`);
 execFileSync('/usr/bin/python3',['-c',`import wave,sys
with wave.open(sys.argv[1],'wb') as dest:
 for i,f in enumerate(sys.argv[2:]):
  with wave.open(f,'rb') as src:
   if i==0: dest.setparams(src.getparams())
   assert src.getframerate()==dest.getframerate() and src.getnchannels()==dest.getnchannels()
   dest.writeframes(src.readframes(src.getnframes()))
  dest.writeframes(b'\\0'*int(dest.getframerate()*[.6,.2,3,.2,.6,.2,3,4][i])*dest.getnchannels()*dest.getsampwidth())`,fixture,...files]);
 desktop=await openDesktop(bundle,path.resolve('.cache/context-test-runtime'));
 const {evaluate}=desktop;
 assert.equal((await evaluate('window.capture.getState()')).phase,'idle');
 player=spawn(helper,['--play-fixture',fixture],{stdio:['pipe','pipe','pipe']});player.stdout.resume();player.stderr.resume();
 const source=await waitFor(async()=>(await evaluate('window.capture.listSources()')).sources.find(s=>s.pid===player.pid&&s.running),10000,'Fixture source unavailable');
 await chooseProcess(desktop,source);
 await evaluate('document.querySelector("[data-testid=start]").click()');
 await waitFor(async()=>{const s=await evaluate('window.capture.getState()');if(s.phase==='error')throw Error(s.message);return s.transcription?.status==='listening'&&s.signalObserved;},120000,'Local capture/recognition not ready');
 player.stdin.write('play\n');
 let first,stableChecks=0;
 await waitFor(async()=>{
  const s=await evaluate('window.capture.getState()');report.lastState=s;
  if(s.phase==='error'||s.transcription?.status==='error')throw Error(s.message+' '+s.transcription?.message);
  const cards=s.questions.cards;
  if(!first&&cards[0])first=cards[0];
  if(first){assert.deepEqual(cards[0],first,'Original direct question was rewritten');stableChecks++;}
  return s.transcript.segments.filter(p=>p.final).map(p=>p.text).join(' ').toLowerCase().includes('lastly')&&s.questions.canCapture;
 },80000,'Final ambiguous prompt did not arrive');
 await delay(2500);report.lastState=await evaluate('window.capture.getState()');
 const cards=report.lastState.questions.cards,contextual=cards.filter(c=>c.promptContext);
 report.contextualByKind={elliptical:contextual.filter(c=>c.promptContext.kind==='elliptical').length,declarative:contextual.filter(c=>c.promptContext.kind==='declarative').length};
 assert.equal(contextual.length,2,'Expected both contextual paths; inspect unchanged recognized punctuation in lastState');
 assert.deepEqual(report.contextualByKind,{elliptical:1,declarative:1});
 for(const card of contextual){
  assert.equal(card.status,'provisional');assert.equal(card.capturedBy,'automatic');
  assert.ok(card.warnings.some(w=>w.includes('intent is uncertain')));
  assert.equal(card.text,card.sourceSlices.map(s=>card.sourceSegments.find(p=>p.id===s.sourceId).text.slice(s.startOffset,s.endOffset)).join(' '));
 }
 assert.ok(!cards.some(c=>/lastly/i.test(c.text)),'Unfinished group introduction became automatic');
 record('Elliptical and declarative prompts produce separate uncertain source-linked cards',{contextual,stableChecks});
 const uiWarnings=await evaluate('Array.from(document.querySelectorAll(".question-warning")).map(p=>p.textContent).join(" ")');
 assert.ok(uiWarnings.includes('intent is uncertain'));
 record('Packaged DOM displays context uncertainty and keeps unfinished wording manual');
 await evaluate('document.querySelector("[data-testid=capture-question]").click()');
 const manual=(await evaluate('window.capture.getState()')).questions.cards.at(-1);
 assert.equal(manual.capturedBy,'manual');assert.equal(manual.status,'provisional');assert.match(manual.text,/lastly/i);
 record('Manual capture remains available for the unsupported introduction',{manual});
 await evaluate('document.querySelector("[data-testid=stop]").click()');
 const stopped=await waitFor(async()=>{const s=await evaluate('window.capture.getState()');return s.phase==='stopped'?s:false;},4000,'Stop did not complete');
 assert.equal(stopped.forcedStop,false);assert.deepEqual(stopped.cleanupErrors,[]);assert.ok(stopped.stopDurationMs<500);
 await delay(1000);assert.deepEqual((await evaluate('window.capture.getState()')).questions,stopped.questions);
 record('Stop releases capture and freezes all context cards',{stopDurationMs:stopped.stopDurationMs});
 report.status='PASS';
} catch(error){report.status='FAIL';report.error=error.message;process.exitCode=1;console.error(error.stack);}
finally {
 player?.kill('SIGTERM');if(desktop)await desktop.close();
 const file=path.join(out,`packaged-${run}.json`);await writeFile(file,JSON.stringify(report,null,2)+'\n',{mode:0o600});console.log('Evidence: '+file);
}
