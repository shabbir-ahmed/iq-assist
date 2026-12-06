import assert from 'node:assert/strict';
import {execFileSync,spawn} from 'node:child_process';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {openDesktop,waitFor,chooseProcess} from './desktop-test.mjs';
const version=JSON.parse(await readFile('package.json','utf8')).version;
const bundle=path.resolve(`dist/v${version}/Interview Question Assistant-darwin-arm64/Interview Question Assistant.app`),helper=path.join(bundle,'Contents/Resources/InterviewAudioHelper.app/Contents/MacOS/InterviewAudioHelper');
const out=path.resolve('qualification/local/punctuation-followups');await mkdir(out,{recursive:true});const run=new Date().toISOString().replace(/[:.]/g,'-');
const phrases=['Describe a project.','I built an API.','Your role is.','I was the architect.','What did you learn?','I learned to write tests.','Your approach.','Your approach uses a cache.'];
const report={version,startedAt:new Date().toISOString(),scope:'Generated speech through selected-process audio capture, Apple local ASR, actual review UI and explicit source-bound capture. No expected transcript injection or human-accuracy claim.',phrases,checks:[],artifactsSHA256:{}};
for(const f of ['Contents/Info.plist','Contents/Resources/app.asar','Contents/Resources/InterviewAudioHelper.app/Contents/MacOS/InterviewAudioHelper'])report.artifactsSHA256[f]=createHash('sha256').update(await readFile(path.join(bundle,f))).digest('hex');
const record=(name,details)=>{report.checks.push({name,status:'PASS',details});console.log('PASS: '+name);};
let desktop,player;
try{
 const files=[];
 for(const [i,text] of phrases.entries()){
  const aiff=path.join(out,`review-${run}-${i}.aiff`),wav=aiff+'.wav';execFileSync('/usr/bin/say',['-v',i%2?'Daniel':'Samantha','-r','160','-o',aiff,text],{timeout:30000});execFileSync('/usr/bin/afconvert',['-f','WAVE','-d','LEI16',aiff,wav]);files.push(wav);
 }
 const fixture=path.join(out,`review-${run}.wav`);
 execFileSync('/usr/bin/python3',['-c',`import wave,sys
with wave.open(sys.argv[1],'wb') as dest:
 for i,f in enumerate(sys.argv[2:]):
  with wave.open(f,'rb') as src:
   if i==0: dest.setparams(src.getparams())
   assert src.getframerate()==dest.getframerate() and src.getnchannels()==dest.getnchannels()
   dest.writeframes(src.readframes(src.getnframes()))
  dest.writeframes(b'\\0'*int(dest.getframerate()*[.4,.3,2.5,10,.3,.3,7,4][i])*dest.getnchannels()*dest.getsampwidth())`,fixture,...files]);
 desktop=await openDesktop(bundle,path.resolve('.cache/followup-review-runtime'));const {evaluate,call}=desktop;
 player=spawn(helper,['--play-fixture',fixture],{stdio:['pipe','pipe','pipe']});player.stdout.resume();player.stderr.resume();
 const source=await waitFor(async()=>(await evaluate('window.capture.listSources()')).sources.find(s=>s.pid===player.pid&&s.running),10000,'Fixture source unavailable');await chooseProcess(desktop,source);
 await evaluate('document.querySelector("[data-testid=start]").click()');
 await waitFor(async()=>{const s=await evaluate('window.capture.getState()');if(s.phase==='error')throw Error(s.message);return s.transcription?.status==='listening'&&s.signalObserved;},120000,'Capture/recognition not ready');player.stdin.write('play\n');
 let review,first;
 await waitFor(async()=>{const s=await evaluate('window.capture.getState()');report.lastState=s;if(!first&&s.questions.cards[0])first=s.questions.cards[0];if(first)assert.deepEqual(s.questions.cards[0],first);review=s.questions.followUpReview;return review&&/role/i.test(review.text)&&s.transcript.segments.some(p=>p.final&&/architect/i.test(p.text));},50000,'Punctuation-free role review was not retained after the reply');
 assert.equal((await evaluate('window.capture.getState()')).questions.cards.length,1);
 assert.equal(await evaluate('document.querySelector("[data-testid=follow-up-review-text]").textContent'),review.text);
 await call('Emulation.setDeviceMetricsOverride',{width:760,height:650,deviceScaleFactor:1,mobile:false});
 await evaluate('document.querySelector("[data-testid=follow-up-review]").scrollIntoView({block:"start"})');
 assert.ok(await evaluate('document.documentElement.scrollWidth<=innerWidth'));
 const screenshot=await call('Page.captureScreenshot',{format:'png'});report.screenshot=path.join(out,`review-${run}.png`);await writeFile(report.screenshot,Buffer.from(screenshot.data,'base64'));
 record('Possible follow-up is separate from stable cards, retained after a reply, and fits 760×650',{review,first});
 await call('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',modifiers:5});await call('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',modifiers:5});
 const captured=await waitFor(async()=>{const s=await evaluate('window.capture.getState()');return s.questions.cards.length===2?s.questions.cards.find(c=>c.capturedBy==='manual'):false;},5000,'Review shortcut did not capture saved wording');
 assert.equal(captured.text,review.text);assert.equal(captured.status,'provisional');assert.equal(captured.text,captured.sourceSlices.map(s=>captured.sourceSegments.find(p=>p.id===s.sourceId).text.slice(s.startOffset,s.endOffset)).join(' '));
 await evaluate(`window.capture.captureFollowUpReview(${JSON.stringify(review.id)})`);assert.equal((await evaluate('window.capture.getState()')).questions.cards.length,2);
 record('Explicit shortcut captures the saved phrase without the reply and is idempotent',{captured});
 const second=await waitFor(async()=>{const s=await evaluate('window.capture.getState()');report.lastState=s;return s.questions.followUpReview&&/approach/i.test(s.questions.followUpReview.text)?s.questions.followUpReview:false;},40000,'Second punctuation-free review did not arrive');
 await evaluate('document.querySelector("[data-testid=dismiss-follow-up]").click()');
 await waitFor(()=>evaluate('!document.querySelector("[data-testid=follow-up-review]")'),5000,'Dismiss did not remove review');
 await assert.rejects(()=>evaluate(`window.capture.captureFollowUpReview(${JSON.stringify(second.id)})`));
 record('Dismiss rejects stale source IDs without adding a question card');
 await waitFor(async()=>{const s=await evaluate('window.capture.getState()');report.lastState=s;return s.transcript.segments.filter(p=>p.final).map(p=>p.text).join(' ').match(/your approach uses (?:a|the) [^.?!]+[.!?]/i);},30000,'Complete statement control did not arrive');await delay(2500);
 const beforeStop=await evaluate('window.capture.getState()');assert.equal(beforeStop.questions.followUpReview,undefined);assert.equal(beforeStop.questions.cards.length,3);assert.ok(!beforeStop.questions.cards.some(c=>/your approach uses/i.test(c.text)));
 record('A complete matched statement produces neither review nor automatic question');
 await evaluate('document.querySelector("[data-testid=stop]").click()');const stopped=await waitFor(async()=>{const s=await evaluate('window.capture.getState()');return s.phase==='stopped'?s:false;},4000,'Stop failed');assert.equal(stopped.forcedStop,false);assert.deepEqual(stopped.cleanupErrors,[]);await delay(1000);assert.deepEqual((await evaluate('window.capture.getState()')).questions,stopped.questions);
 await assert.rejects(()=>evaluate(`window.capture.captureFollowUpReview(${JSON.stringify(review.id)})`));record('Stop freezes review/cards and rejects late capture actions',{stopDurationMs:stopped.stopDurationMs});report.status='PASS';
}catch(error){report.status='FAIL';report.error=error.message;process.exitCode=1;console.error(error.stack);}
finally{player?.kill('SIGTERM');if(desktop)await desktop.close();const f=path.join(out,`packaged-${run}.json`);await writeFile(f,JSON.stringify(report,null,2)+'\n',{mode:0o600});console.log('Evidence: '+f);}
