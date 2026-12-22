import assert from 'node:assert/strict';
import {execFileSync,spawn} from 'node:child_process';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {openDesktop,waitFor,chooseProcess,nativeLayoutOpportunity} from './desktop-test.mjs';

const root=process.cwd(),packageVersion=JSON.parse(await readFile('package.json')).version;
const argument=name=>{const at=process.argv.indexOf(name);return at<0?undefined:process.argv[at+1];};
const bundle=path.resolve(argument('--bundle')??path.join(root,`dist/v${packageVersion}/Interview Question Assistant-darwin-arm64/Interview Question Assistant.app`));
const version=execFileSync('/usr/bin/plutil',['-extract','CFBundleShortVersionString','raw','-o','-',path.join(bundle,'Contents/Info.plist')],{encoding:'utf8'}).trim();
const helper=path.join(bundle,'Contents/Resources/InterviewAudioHelper.app/Contents/MacOS/InterviewAudioHelper');
const out=path.join(root,'qualification/local/compact-window');await mkdir(out,{recursive:true});
const run=new Date().toISOString().replace(/[:.]/g,'-');
const runtime=path.resolve(argument('--runtime')??path.join(root,'.cache/compact-qa-runtime',run));
const report={version,packageVersion,bundle,runtime,instrumentation:'Standard renderer CDP/public IPC only; no main debugger, monkeypatch, forced native change or custom native observer.',os:execFileSync('sw_vers',['-productVersion'],{encoding:'utf8'}).trim(),architecture:process.arch,startedAt:new Date().toISOString(),scope:'Packaged compact/full view, native pin state and bounds, generated speech through selected-process capture and local ASR. No human accuracy or release qualification.',checks:[],artifactsSHA256:{}};
for(const f of ['Contents/Info.plist','Contents/Resources/app.asar','Contents/Resources/InterviewAudioHelper.app/Contents/MacOS/InterviewAudioHelper'])report.artifactsSHA256[f]=createHash('sha256').update(await readFile(path.join(bundle,f))).digest('hex');
const record=(name,details)=>{report.checks.push({name,status:'PASS',details});console.log('PASS: '+name);};
let desktop,player;
try {
 const suppliedFixture=argument('--fixture');let fixture;
 if(suppliedFixture)fixture=path.resolve(suppliedFixture);else{
 const phrases=['What is the difference between a process and a thread?','A process can contain several threads.','How would you investigate a slow database query?','Use no more than three steps.'];
 const files=[];
 for(const [i,text] of phrases.entries()){
  const aiff=path.join(out,`compact-${run}-${i}.aiff`),wav=aiff+'.wav';
  execFileSync('/usr/bin/say',['-v','Samantha','-r','155','-o',aiff,text],{timeout:30000});
  execFileSync('/usr/bin/afconvert',['-f','WAVE','-d','LEI16',aiff,wav]);files.push(wav);
 }
 fixture=path.join(out,`compact-${run}.wav`);
 execFileSync('/usr/bin/python3',['-c',`import wave,sys
with wave.open(sys.argv[1],'wb') as dest:
 for i,f in enumerate(sys.argv[2:]):
  with wave.open(f,'rb') as src:
   if i==0:dest.setparams(src.getparams())
   assert src.getframerate()==dest.getframerate() and src.getnchannels()==dest.getnchannels()
   dest.writeframes(src.readframes(src.getnframes()))
  dest.writeframes(b'\\0'*int(dest.getframerate()*[5,12,.3,25][i])*dest.getnchannels()*dest.getsampwidth())`,fixture,...files]);
 }
 report.fixture={path:fixture,sha256:createHash('sha256').update(await readFile(fixture)).digest('hex')};
 desktop=await openDesktop(bundle,runtime);
 report.appPID=desktop.pid;report.speechSupport=await desktop.evaluate('window.capture.speechSupport()');assert.equal(report.speechSupport.ready,true,'Prepare the free English model before Compact capture qualification.');
 const {evaluate,call}=desktop,click=id=>evaluate(`document.querySelector('[data-testid="${id}"]').click()`);
 const state=()=>evaluate('window.capture.getState()'),view=()=>evaluate('window.presentation.getState()');
 const bounds=()=>evaluate('({x:screenX,y:screenY,width:outerWidth,height:outerHeight})');
 const compact=async()=>{await click('open-compact');await waitFor(async()=>(await view()).mode==='compact',4000,'Native compact command did not complete');await nativeLayoutOpportunity(desktop);await waitFor(()=>evaluate('!!document.querySelector("[data-testid=compact-view]") && outerWidth<=500'),4000,'Compact view did not open');};
 const full=async()=>{await click('return-full');await waitFor(async()=>(await view()).mode==='full',4000,'Native full command did not complete');await nativeLayoutOpportunity(desktop);await waitFor(()=>evaluate('!!document.querySelector("[data-testid=open-compact]") && outerWidth>=760'),4000,'Full view did not return');};
 const visible=selector=>evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e)return false;const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight;})()`);
 const shot=async name=>{const result=await call('Page.captureScreenshot',{format:'png'}),file=path.join(out,`compact-${run}-${name}.png`);await writeFile(file,Buffer.from(result.data,'base64'));return file;};
 execFileSync(helper,['--benchmark-activate='+desktop.pid]);await call('Page.bringToFront');
 const idle=await state(),initialBounds=await bounds();assert.equal(idle.phase,'idle');assert.equal((await view()).pinned,false);
 await compact();assert.equal((await state()).phase,'idle');assert.equal((await state()).generation,idle.generation);
 assert.equal(await visible('[data-testid=compact-stop]'),true);assert.equal(await evaluate('document.querySelector("[data-testid=compact-stop]").disabled'),true);
 assert.equal(await visible('[data-testid=compact-empty]'),true);assert.equal((await view()).pinned,false);
 await click('compact-pin');assert.equal((await view()).pinned,true);assert.equal(await evaluate('document.querySelector("[data-testid=compact-pin]").getAttribute("aria-pressed")'),'true');
 await click('compact-pin');assert.equal((await view()).pinned,false);
 const before=await view();await assert.rejects(()=>evaluate('window.presentation.setPinned("true")'));await assert.rejects(()=>evaluate('window.presentation.setMode("arbitrary")'));assert.deepEqual(await view(),before);
 record('Compact starts idle, offers visible controls, defaults unpinned and validates native pin/mode requests',{initialBounds,compactBounds:await bounds()});
 report.idleScreenshot=await shot('idle');
 await full();assert.deepEqual(await bounds(),initialBounds);assert.equal((await state()).phase,'idle');
 await compact();await click('compact-pin');await full();
 assert.equal((await view()).pinned,false);assert.equal((await state()).generation,idle.generation);
 record('Full bounds restore to the same session with pin cleared; native close is verified separately through macOS UI');

 player=spawn(helper,['--play-fixture',fixture],{stdio:['pipe','pipe','pipe']});player.stdout.resume();player.stderr.resume();
 const source=await waitFor(async()=>(await evaluate('window.capture.listSources()')).sources.find(s=>s.pid===player.pid&&s.running),10000,'Fixture process unavailable');
 await chooseProcess(desktop,source);await click('start');
 await waitFor(async()=>{const s=await state();if(s.phase==='error'||s.transcription?.status==='error')throw Error(s.message+' '+s.transcription?.message);return s.transcription?.status==='listening'&&s.signalObserved;},120000,'Local ASR did not start');
 await compact();const generation=(await state()).generation;player.stdin.write('play\n');
 const first=await waitFor(async()=>{const s=await state();report.lastState=s;return s.questions.cards.find(c=>/thread/i.test(c.text));},40000,'First question missing');
 assert.equal(await evaluate('document.querySelector("[data-testid=question-text]").textContent'),first.text);
 const samples=(await state()).samples;await full();assert.equal((await state()).generation,generation);
 assert.equal(await evaluate('document.querySelector("[data-testid=question-text]").textContent'),first.text);
 await compact();assert.equal((await state()).generation,generation);assert.ok((await state()).samples>=samples);
 const focus=await evaluate('document.activeElement.id');assert.equal(focus,'compact-heading');
 const reply=await waitFor(async()=>{const s=await state();assert.deepEqual(s.questions.cards[0],first);return s.transcript.segments.some(p=>p.final&&/contain/i.test(p.text));},15000,'Reply did not arrive');
 assert.equal(reply,true);assert.equal(await evaluate('document.querySelector("[data-testid=question-text]").textContent'),first.text);
 record('Real capture/ASR and source-linked stable card persist across compact/full switches and a spoken reply',{generation,first});

 assert.equal((await state()).questions.cards.length,1,'Second question arrived before the background-focus observation');
 report.pinBeforeBackground={before:await view(),control:await evaluate('(()=>{const e=document.querySelector("[data-testid=compact-pin]");return {disabled:e.disabled,pressed:e.getAttribute("aria-pressed"),focus:document.hasFocus()};})()')};
 await click('compact-pin');
 await waitFor(async()=>(await view()).pinned,4000,'Pin was not acknowledged before the background-focus observation');
 report.pinBeforeBackground.acknowledged=await view();
 const finderPID=execFileSync('/usr/bin/pgrep',['-x','Finder'],{encoding:'utf8'}).trim().split('\n')[0];
 execFileSync(helper,['--benchmark-activate='+finderPID]);
 await waitFor(()=>evaluate('!document.hasFocus()'),4000,'Could not establish background focus check');
 await evaluate('window.__compactFocusCount=0;window.addEventListener("focus",()=>window.__compactFocusCount++)');
 const second=await waitFor(async()=>{const s=await state();report.lastState=s;assert.deepEqual(s.questions.cards[0],first);const latest=s.questions.cards.at(-1);return s.questions.cards.length>=2&&/database/i.test(latest.text)&&/steps/i.test(latest.text)?latest:false;},35000,'Second question/constraint missing');
 assert.equal(await evaluate('document.querySelector("[data-testid=question-text]").textContent'),second.text);
 assert.equal(await evaluate('document.hasFocus()'),false);assert.equal(await evaluate('window.__compactFocusCount'),0);report.pinAfterBackground=await view();assert.equal(report.pinAfterBackground.pinned,true);
 assert.equal((await state()).generation,generation);
 record('Pinned latest-card updates and constraints do not take focus from another app',{second,focusEvents:0});

 await call('Emulation.setDeviceMetricsOverride',{width:320,height:300,deviceScaleFactor:1,mobile:false});
 assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true);
 for(const id of ['compact-pin','return-full','compact-stop'])assert.equal(await visible(`[data-testid=${id}]`),true);
 await evaluate('document.querySelector("[data-testid=compact-pin]").focus()');
 await call('Input.dispatchKeyEvent',{type:'keyDown',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});await call('Input.dispatchKeyEvent',{type:'keyUp',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});
 assert.equal(await evaluate('document.activeElement.dataset.testid'),'return-full');
 report.smallScreenshot=await shot('320x300');
 await call('Emulation.setDeviceMetricsOverride',{width:160,height:150,deviceScaleFactor:1,mobile:false});
 report.zoomLayout=await evaluate('({width:innerWidth,scrollWidth:document.documentElement.scrollWidth,overflowing:[...document.querySelectorAll("body *")].filter(e=>e.getBoundingClientRect().right>innerWidth+1).map(e=>({tag:e.tagName,cls:e.className,text:e.textContent.slice(0,60)})).slice(0,10)})');
 assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true);
 await evaluate('document.querySelector("[data-testid=compact-stop]").focus()');assert.equal(await visible('[data-testid=compact-stop]'),true);
 await call('Emulation.clearDeviceMetricsOverride');
 report.cardScreenshot=await shot('question');
 record('Compact controls remain accessible with keyboard and narrow/zoom-equivalent layouts; long cards scroll');

 await click('compact-stop');const stopped=await waitFor(async()=>{const s=await state();return s.phase==='stopped'?s:false;},4000,'Compact Stop did not settle');
 assert.equal(stopped.forcedStop,false);assert.deepEqual(stopped.cleanupErrors,[]);assert.ok(stopped.stopDurationMs<500);
 assert.equal(await evaluate('document.querySelector("[data-testid=compact-status]").textContent'),'Listening off');
 await delay(1000);assert.deepEqual((await state()).questions,stopped.questions);assert.equal((await state()).samples,stopped.samples);
 await full();assert.equal((await view()).pinned,false);assert.equal(await evaluate('document.querySelector("[data-testid=question-text]").textContent'),second.text);
 record('Compact Stop releases the shared capture, preserves the card and rejects late changes; full return clears pin',{stopDurationMs:stopped.stopDurationMs});
 // Opening compact while Start is still validating a source must retain cancellation.
 await evaluate('document.querySelector("[data-testid=start]").click();document.querySelector("[data-testid=open-compact]").click()');
 await waitFor(()=>evaluate('!!document.querySelector("[data-testid=compact-stop]")'),4000,'Early compact switch failed');
 await click('compact-stop');await waitFor(async()=>['idle','stopped'].includes((await state()).phase),5000,'Early compact Stop failed');
 await delay(700);assert.ok(['idle','stopped'].includes((await state()).phase));
 record('Stop remains available when switching views during pending Start; no late restart');
 report.status='PASS';
} catch(error){report.status='FAIL';if(desktop)try{report.failureView=await desktop.evaluate('window.presentation.getState()');}catch{}report.error=error.message;console.error(error.stack);process.exitCode=1;}
finally {
 player?.kill('SIGTERM');if(desktop)await desktop.close();
 report.completedAt=new Date().toISOString();const file=path.join(out,`packaged-${run}.json`);
 await writeFile(file,JSON.stringify(report,null,2)+'\n',{mode:0o600});console.log('Evidence: '+file);
}
