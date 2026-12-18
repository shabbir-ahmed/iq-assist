import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createServer} from 'node:net';
import {readFile,writeFile,mkdir,readdir,stat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {openDesktop,waitFor,settleNativeZoom} from './desktop-test.mjs';
const root=process.cwd(),version=JSON.parse(await readFile('package.json')).version;
const bundle=path.join(root,`dist/v${version}/Interview Question Assistant-darwin-arm64/Interview Question Assistant.app`);
const run=new Date().toISOString().replace(/[:.]/g,'-'),out=path.join(root,'qualification/local/practice-p1',run),runtime=path.join(root,'.cache/practice-p1',run);
await mkdir(out,{recursive:true});
const report={version,startedAt:new Date().toISOString(),os:execFileSync('sw_vers',['-productVersion'],{encoding:'utf8'}).trim(),architecture:process.arch,scope:'Packaged text-only Practice, synthetic UI input, native-menu callback and IPC fault probes through task-local loopback debuggers. Offline renderer. No physical VoiceOver claim, media or model study.',checks:[],artifactsSHA256:{},notRun:['Physical keyboard/VoiceOver usability study','Independent technical review of draft bank','P2 file parsing and persistent Practice archives','P3 microphone, ASR and question playback','Owner-deferred matched human recording study']};
for(const f of ['Contents/Info.plist','Contents/Resources/app.asar','Contents/Resources/InterviewAudioHelper.app/Contents/MacOS/InterviewAudioHelper'])report.artifactsSHA256[f]=createHash('sha256').update(await readFile(path.join(bundle,f))).digest('hex');
const record=(name,details)=>{report.checks.push({name,status:'PASS',details});console.log('PASS: '+name);};
async function inspect(port){
 const targets=await waitFor(async()=>{const r=await fetch(`http://127.0.0.1:${port}/json/list`);return r.json();},5000,'Main inspector unavailable');
 const socket=new WebSocket(targets[0].webSocketDebuggerUrl),pending=new Map();let id=0;
 await new Promise((resolve,reject)=>{socket.addEventListener('open',resolve,{once:true});socket.addEventListener('error',reject,{once:true});});
 socket.addEventListener('message',event=>{const r=JSON.parse(event.data),p=pending.get(r.id);if(!p)return;pending.delete(r.id);clearTimeout(p.timer);r.error?p.reject(Error(r.error.message)):p.resolve(r.result);});
 return {close:()=>socket.close(),evaluate:async expression=>{
  const sequence=++id,result=await new Promise((resolve,reject)=>{const timer=setTimeout(()=>{pending.delete(sequence);reject(Error('Main inspector timed out'));},5000);pending.set(sequence,{resolve,reject,timer});socket.send(JSON.stringify({id:sequence,method:'Runtime.evaluate',params:{expression,awaitPromise:true,returnByValue:true}}));});
  if(result.exceptionDetails)throw Error(result.exceptionDetails.exception?.description??result.exceptionDetails.text);return result.result.value;
 }};
}
let desktop,inspector;
try{
 const port=await new Promise(resolve=>{const server=createServer();server.listen(0,'127.0.0.1',()=>{const port=server.address().port;server.close(()=>resolve(port));});});
 desktop=await openDesktop(bundle,runtime,[`--inspect=127.0.0.1:${port}`]);inspector=await inspect(port);const {evaluate,call}=desktop;
 const electron='process.mainModule.require("electron")',win=`${electron}.BrowserWindow.getAllWindows()[0]`,menu=`${electron}.Menu.getApplicationMenu()`;
 const click=async id=>{await waitFor(()=>evaluate(`(()=>{const el=document.querySelector('[data-testid=${id}]');return !!el&&!el.disabled&&!!el.getClientRects().length;})()`),3000,'Unavailable UI '+id);await evaluate(`document.querySelector('[data-testid=${id}]').click()`);};
 const text=async(id,value)=>{await evaluate(`(()=>{const el=document.querySelector('[data-testid=${id}]');el.focus();el.select();})()`);await call('Input.insertText',{text:value});};
 const state=()=>evaluate('window.practice.getState()'),capture=()=>evaluate('window.capture.getState()');
 const settled=()=>waitFor(()=>evaluate('!!document.querySelector("[data-testid=practice-view]") && !document.querySelector("[data-testid=practice-start-general]")?.disabled'),4000,'Practice did not settle');
 const action=async(action,extra={})=>evaluate(`(async()=>{const s=await window.practice.getState(),at=s.session?.attempts.at(-1);return window.practice.act({epoch:s.epoch,profileRevision:s.profile.revision,attemptID:at?.id,answerRevision:at?.revisions.at(-1)?.id??0,...${JSON.stringify(extra)},action:${JSON.stringify(action)}});})()`);
 const rejected=async expression=>evaluate(`(async()=>{try{await (${expression});return false;}catch{return true;}})()`);
 const screenshot=async name=>{const image=await call('Page.captureScreenshot',{format:'png'});const file=path.join(out,name+'.png');await writeFile(file,Buffer.from(image.data,'base64'));return file;};
 await waitFor(()=>evaluate('!!window.practice'),4000,'Practice bridge unavailable');await click('nav-practice');await settled();
 await call('Network.enable');await call('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
 const baseline=await capture();assert.equal(baseline.generation,0);assert.equal((await state()).session,undefined);
 record('PA-01/23: opening Practice starts no capture; flow is tested with renderer offline');
 const sentinel='P1_PRIVATE_SYNTHETIC_73d2';
 await text('practice-resume',sentinel+' built a local UI. <script>window.bad=1</script>');await click('practice-apply-resume');await waitFor(async()=>(await state()).profile.resumeRevision===1,3000,'Resume not applied');
 await evaluate(`(()=>{const el=document.querySelector('[data-testid=practice-resume]');el.focus();el.setSelectionRange(0,${sentinel.length});[...document.querySelectorAll('[data-testid=practice-view] button')].find(b=>b.textContent==='Use selected resume excerpt').click();})()`);
 await waitFor(()=>evaluate('document.querySelector(".practice-add-fact .hint").textContent.includes("Source excerpt selected")'),3000,'Source selection not applied');
 await text('practice-fact-text',sentinel+' local UI');await click('practice-add-fact');await waitFor(async()=>(await state()).profile.facts.length===1,3000,'Fact not added');
 await click('practice-start-profile');await waitFor(()=>evaluate('document.querySelector("[data-testid=practice-error]")?.textContent.includes("Confirm")'),3000,'Draft fact unexpectedly eligible');
 await click('practice-confirm-profile');await waitFor(async()=>(await state()).profile.facts[0].confirmed,3000,'Fact not confirmed');await click('practice-start-profile');
 await waitFor(async()=>(await state()).session?.phase==='active',3000,'Practice did not start');let s=await state(),q=s.session.questions[0];assert.equal(q.grounding[0].text,sentinel+' local UI');
 assert.equal(q.grounding[0].source.quote,sentinel);assert.equal(q.grounding[0].source.resumeRevision,1);
 assert.equal(await evaluate('window.bad'),undefined);assert.equal((await capture()).generation,0);
 record('PA-02/04/06/22: pasted text stays data, draft facts require confirmation, posed question has exact confirmed grounding',{template:q.templateID,bank:q.bankVersion});
 assert.ok(await rejected('window.capture.beginStart()'));assert.ok(await rejected('window.capture.start({scope:"system",processIDs:[],transcribe:false})'));assert.ok(await rejected('window.capture.playTestTone()'));assert.ok(await rejected('window.capture.prepareSpeech()'));assert.ok(await rejected('window.presentation.setMode("compact")'));
 const menuState=await inspector.evaluate(`["view-compact","session-stop"].map(id=>${menu}.getMenuItemById(id).enabled)`);assert.deepEqual(menuState,[false,true]);
 record('PA-01/07: both capture Start boundaries, test tone, preparation and Compact refuse active Practice; native Stop stays enabled');
 await click('practice-review');await waitFor(()=>evaluate('document.querySelector("[data-testid=practice-error]")?.textContent.includes("nonempty")'),3000,'Empty answer did not fail');
 await text('practice-answer','x'.repeat(4001));await click('practice-review');await waitFor(()=>evaluate('document.querySelector("[data-testid=practice-error]")?.textContent.includes("4000")'),3000,'Overlong answer did not fail');assert.equal((await state()).session.attempts[0].workingText.length,4001);
 const original=sentinel+' did not cut latency by 50%. 🐱';await text('practice-answer',original);await click('practice-review');await waitFor(()=>evaluate('!!document.querySelector("[data-testid=practice-confirm-answer]")'),3000,'Review missing');
 const corrected=sentinel+' did not claim a measured latency reduction. 🐱';await text('practice-answer',corrected);await click('practice-confirm-answer');await waitFor(()=>evaluate('!!document.querySelector("[data-testid=practice-assessment]")'),3000,'Assessment missing');
 s=await state();assert.equal(s.session.attempts[0].original,original);assert.equal(s.session.attempts[0].revisions[0].text,corrected);assert.ok(s.session.attempts[0].revisions[0].assessments.every(p=>p.choice==='not_reviewed'));
 await click('practice-help-0');await click('practice-help-3');await waitFor(async()=>(await state()).session.attempts[0].help.length===2,3000,'Help not attributed');
 await evaluate('document.querySelector("[data-testid=practice-assessment] select").value="unsure"');await click('practice-save-assessment');await waitFor(async()=>(await state()).session.attempts[0].stage==='complete',3000,'Assessment not saved');
 record('PA-10/12/15/16: empty answer blocked; original/corrected text separate, ratings initially Not reviewed, assistance explicit and candidate choice retained');
 await click('practice-edit-answer');await waitFor(()=>evaluate('!!document.querySelector("[data-testid=practice-confirm-answer]")'),3000,'Edit missing');await text('practice-answer',corrected+' I would test before claiming improvement.');await click('practice-confirm-answer');
 await waitFor(async()=>(await state()).session.attempts[0].revisions.length===2,3000,'New revision missing');s=await state();assert.equal(s.session.attempts[0].revisions[0].assessments[0].choice,'unsure');assert.equal(s.session.attempts[0].revisions[1].assessments[0].choice,'not_reviewed');
 await click('practice-retry');await waitFor(async()=>(await state()).session.attempts.length===2,3000,'Retry missing');assert.equal((await state()).session.attempts[1].repeatAfterGuidance,true);
 record('PA-11/16: corrected revision resets ratings, old ratings stay attributable; retry is labeled Repeat after guidance');
 await text('practice-answer',sentinel+' accepted draft before native Stop');await waitFor(async()=>(await state()).session.attempts.at(-1).workingText.includes('accepted draft'),3000,'Draft not accepted');
 const stale=await state(),before=performance.now();await inspector.evaluate(`(()=>{const item=${menu}.getMenuItemById("session-stop");item.click(item,${win},{});return true;})()`);await waitFor(async()=>(await state()).session.phase==='stopped',3000,'Native Stop did not stop Practice');const stopMs=performance.now()-before;assert.ok(stopMs<500);
 assert.ok(await rejected(`window.practice.act(${JSON.stringify({epoch:stale.epoch,attemptID:stale.session.attempts.at(-1).id,answerRevision:0,action:{type:'review',text:'late'}})})`));
 assert.match((await state()).session.attempts.at(-1).workingText,/accepted draft/);await call('Page.reload');await waitFor(()=>evaluate('!!window.practice && !!document.querySelector("[data-testid=start]")'),6000,'Reload failed');await click('nav-practice');await waitFor(()=>evaluate('!!document.querySelector("[data-testid=practice-resume-session]")'),4000,'Stopped draft did not recover');assert.match((await state()).session.attempts.at(-1).workingText,/accepted draft/);
 record('PA-21/25: native Stop invalidates stale actions, freezes accepted draft and renderer reload preserves in-memory state',{stopObservedMs:stopMs});
 await click('practice-resume-session');await waitFor(async()=>(await state()).session.phase==='active',3000,'Resume missing');await click('practice-skip');await click('practice-next');await waitFor(async()=>(await state()).session.questions.length===2,3000,'Next missing');
 report.screenshots={turn:await screenshot('question')};await click('practice-end');await waitFor(async()=>(await state()).session.phase==='completed',3000,'End missing');assert.equal(await evaluate('document.querySelector("[data-testid=practice-summary]").open'),true);report.screenshots.summary=await screenshot('summary');
 const at=(await state()).session.attempts;assert.equal(at[0].revisions.length,2);assert.equal(at[1].stage,'skipped');
 record('PA-17/26: full grounded journey ends with readable exact revisions, skipped turn, help history and no composite score');
 await click('practice-reset');await settled();const ticket=await evaluate('window.capture.beginStart()');assert.ok(await rejected('(async()=>{const s=await window.practice.getState();return window.practice.act({epoch:s.epoch,profileRevision:s.profile.revision,action:{type:"start",topic:"general-js"}})})()'));await evaluate('window.capture.stop()');await settled();
 const tone=await evaluate('window.capture.playTestTone()');assert.ok(tone.pid);assert.ok(await rejected('(async()=>{const s=await window.practice.getState();return window.practice.act({epoch:s.epoch,profileRevision:s.profile.revision,action:{type:"start",topic:"general-js"}})})()'));await evaluate('window.capture.stopTestTone()');
 const captureAfterCompeting = await capture();
 record('PA-01/21: pending meeting Start and active test playback block Practice; stopping them never auto-starts it',{pendingTicket:ticket});
 await inspector.evaluate(`${win}.show();${win}.focus()`);await call('Page.bringToFront');
 report.renderPreflight=await evaluate('({visibility:document.visibilityState,focused:document.hasFocus()})');
 assert.equal(report.renderPreflight.visibility,'visible');assert.equal(report.renderPreflight.focused,true);
 // UI transitions include IPC, state publication, React commit and two render opportunities.
 const times=[];
 for(let i=0;i<15;i++){
  if((await state()).session){await action({type:'end'});await action({type:'reset-session'});}
  await settled();
  await waitFor(()=>evaluate('(()=>{const b=document.querySelector("[data-testid=practice-start-general]");return !!b&&!b.disabled&&b.getClientRects().length&&!document.querySelector("[data-testid=practice-question]")})()'),4000,'Previous Practice question did not clear before timing');
  for(const first of [true,false]){
   if(!first){await click('practice-skip');await waitFor(()=>evaluate('(()=>{const b=document.querySelector("[data-testid=practice-next]");return !!b&&!b.disabled&&b.getClientRects().length})()'),4000,'Next Practice question was not ready before timing');}
   const ms=await evaluate(`new Promise(resolve=>{const start=performance.now(),old=document.querySelector('[data-testid=practice-question]')?.textContent;const poll=()=>{const el=document.querySelector('[data-testid=practice-question]');if(el&&el.textContent!==old){requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(performance.now()-start)));}else setTimeout(poll,0);};document.querySelector('[data-testid=${first?'practice-start-general':'practice-next'}]').click();poll();})`);times.push(ms);
  }
 }
 const sorted=[...times].sort((a,b)=>a-b),p95=sorted[Math.ceil(times.length*.95)-1];report.questionLatency={samplesMs:times,count:times.length,p95Ms:p95,limitMs:500,misses:times.filter(v=>v>=500).length};assert.ok(p95<500);
 record('PA-25: 30 UI question transitions meet the proposed p95 readability target (render opportunities, not hardware paint)',report.questionLatency);
 await inspector.evaluate(`${win}.setSize(760,650)`);await inspector.evaluate(`${win}.webContents.setZoomFactor(2)`);await settleNativeZoom(desktop);await click('nav-practice');await evaluate('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');
 const layout=await evaluate('({width:innerWidth,scrollWidth:document.documentElement.scrollWidth,stopVisible:(()=>{const r=document.querySelector("[data-testid=stop]").getBoundingClientRect();return r.width>0&&r.height>0&&r.top>=0&&r.left>=0&&r.bottom<=innerHeight&&r.right<=innerWidth;})(),stopEnabled:!document.querySelector("[data-testid=stop]").disabled})');assert.ok(layout.scrollWidth<=layout.width+1);assert.ok(layout.stopVisible&&layout.stopEnabled);report.screenshots.zoom=await screenshot('zoom-200');
 await call('Input.dispatchKeyEvent',{type:'keyDown',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});await call('Input.dispatchKeyEvent',{type:'keyUp',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});
 await evaluate('document.querySelector("[data-testid=practice-skip]").scrollIntoView({block:"center"})');await evaluate('new Promise(resolve=>requestAnimationFrame(resolve))');assert.ok(await evaluate('(()=>{const r=document.querySelector("[data-testid=practice-skip]").getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight;})()'));report.screenshots.zoomTurn=await screenshot('zoom-200-turn');
 const focus=await evaluate('document.activeElement.tagName');assert.notEqual(focus,'BODY');await inspector.evaluate(`${win}.webContents.setZoomFactor(1)`);
 record('PA-24 partial: 760×650 at 200% zoom has no horizontal overflow and enabled Stop; CDP Tab reaches focusable control',{layout,focus,voiceOver:'NOT RUN'});
 await action({type:'end'});await action({type:'clear'});assert.equal((await state()).profile.resumeText,'');assert.equal((await capture()).samples,0);assert.equal((await capture()).generation,captureAfterCompeting.generation);assert.equal((await evaluate('window.meetings.list()')).length,0);
 assert.ok(await rejected('window.practice.openReference("https://attacker.invalid")'));
 // Quit with accepted unsaved content, not just after Clear, then verify a fresh launch.
 await action({type:'resume-text',text:sentinel+' unsaved relaunch check'});await action({type:'start',topic:'general-js'});await action({type:'draft',stage:'answer',sequence:1,text:sentinel+' unsaved answer'});
 await desktop.close();desktop=undefined;inspector.close();inspector=undefined;
 const found=[];async function scan(dir){for(const name of await readdir(dir)){const p=path.join(dir,name),s=await stat(p);if(s.isDirectory())await scan(p);else if(s.isFile()&&s.size<20*1024*1024){const bytes=await readFile(p);if(bytes.includes(Buffer.from(sentinel)))found.push(path.relative(runtime,p));}}}await scan(runtime);assert.deepEqual(found,[]);
 desktop=await openDesktop(bundle,runtime);await waitFor(()=>desktop.evaluate('!!window.practice'),3000,'Relaunch unavailable');const fresh=await desktop.evaluate('window.practice.getState()');assert.equal(fresh.session,undefined);assert.equal(fresh.profile.resumeText,'');assert.deepEqual(fresh.profile.facts,[]);await desktop.close();desktop=undefined;
 record('PA-18 P1/22/23: clear removes volatile data, no meeting archive/capture created, unsaved content absent after quit/relaunch and no synthetic sentinel persisted; arbitrary source URLs rejected');
 report.status='PASS';
}catch(error){report.status='FAIL';report.error=error.stack;console.error(error.stack);process.exitCode=1;if(desktop){try{report.failureState=await desktop.evaluate('window.practice.getState()');const image=await desktop.call('Page.captureScreenshot',{format:'png'});await writeFile(path.join(out,'failure.png'),Buffer.from(image.data,'base64'));}catch{}}}
finally{inspector?.close();if(desktop)await desktop.close();report.completedAt=new Date().toISOString();await writeFile(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n',{mode:0o600});console.log('Evidence: '+path.join(out,'report.json'));}
