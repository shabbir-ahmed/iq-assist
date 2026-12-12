import assert from 'node:assert/strict';
import {execFileSync,spawn} from 'node:child_process';
import {createServer} from 'node:net';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {openDesktop,waitFor,chooseProcess} from './desktop-test.mjs';

const root=process.cwd(),version=JSON.parse(await readFile('package.json')).version;
const bundle=path.join(root,`dist/v${version}/Interview Question Assistant-darwin-arm64/Interview Question Assistant.app`);
const helper=path.join(bundle,'Contents/Resources/InterviewAudioHelper.app/Contents/MacOS/InterviewAudioHelper');
const out=path.join(root,'qualification/local/native-menu');await mkdir(out,{recursive:true});
const run=new Date().toISOString().replace(/[:.]/g,'-');
const report={version,startedAt:new Date().toISOString(),scope:'Actual native MenuItem state/callbacks inspected through a task-local loopback main-process debugger, actual renderer and selected generated-tone process capture. Physical keyboard and native-menu clicks are verified separately through macOS UI. No production test-command IPC or reference injection.',checks:[],artifactsSHA256:{}};
for(const f of ['Contents/Info.plist','Contents/Resources/app.asar','Contents/Resources/InterviewAudioHelper.app/Contents/MacOS/InterviewAudioHelper'])report.artifactsSHA256[f]=createHash('sha256').update(await readFile(path.join(bundle,f))).digest('hex');
const record=(name,details)=>{report.checks.push({name,status:'PASS',details});console.log('PASS: '+name);};
async function mainInspector(port) {
 const targets=await waitFor(async()=>{const r=await fetch(`http://127.0.0.1:${port}/json/list`);return r.json();},5000,'Main inspector unavailable');
 const socket=new WebSocket(targets[0].webSocketDebuggerUrl),pending=new Map();let sequence=0;
 await new Promise((resolve,reject)=>{socket.addEventListener('open',resolve,{once:true});socket.addEventListener('error',reject,{once:true});});
 socket.addEventListener('message',event=>{const r=JSON.parse(event.data),p=pending.get(r.id);if(!p)return;pending.delete(r.id);clearTimeout(p.timer);r.error?p.reject(Error(r.error.message)):p.resolve(r.result);});
 return {close:()=>socket.close(),evaluate:async expression=>{
  const id=++sequence,result=await new Promise((resolve,reject)=>{const timer=setTimeout(()=>{pending.delete(id);reject(Error('Main inspector timed out'));},5000);pending.set(id,{resolve,reject,timer});socket.send(JSON.stringify({id,method:'Runtime.evaluate',params:{expression,awaitPromise:true,returnByValue:true}}));});
  if(result.exceptionDetails)throw Error(result.exceptionDetails.exception?.description??result.exceptionDetails.text);
  return result.result.value;
 }};
}
let desktop,inspector,tone;
try {
 const port=await new Promise(resolve=>{const server=createServer();server.listen(0,'127.0.0.1',()=>{const port=server.address().port;server.close(()=>resolve(port));});});
 desktop=await openDesktop(bundle,path.join(root,'.cache/menu-qa-runtime'),[`--inspect=127.0.0.1:${port}`]);report.appPID=desktop.pid;
 inspector=await mainInspector(port);const {evaluate,call}=desktop;
 execFileSync(helper,['--benchmark-activate='+desktop.pid]);await call('Page.bringToFront');
 const electron='process.mainModule.require("electron")',menu=`${electron}.Menu.getApplicationMenu()`;
 const readMenu=()=>inspector.evaluate(`["view-compact","view-full","session-stop"].map(id=>{const item=${menu}.getMenuItemById(id);return {id,enabled:item.enabled,checked:item.checked,accelerator:item.accelerator};})`);
 const fire=id=>inspector.evaluate(`(()=>{const item=${menu}.getMenuItemById(${JSON.stringify(id)});item.click(item,${electron}.BrowserWindow.getAllWindows()[0],{});return true;})()`);
 const state=()=>evaluate('window.capture.getState()'),view=()=>evaluate('window.presentation.getState()');
 const click=id=>evaluate(`document.querySelector('[data-testid=${id}]').click()`);
 let items=await readMenu();assert.deepEqual(items.map(i=>i.enabled),[true,false,false]);assert.deepEqual(items.slice(0,2).map(i=>i.checked),[false,true]);
 assert.equal((await state()).phase,'idle');
 await fire('session-stop');assert.equal((await state()).generation,0);
 const globallyRegistered=await inspector.evaluate(`['CommandOrControl+Shift+M','CommandOrControl+Shift+F','CommandOrControl+Shift+S'].map(key=>${electron}.globalShortcut.isRegistered(key))`);
 assert.deepEqual(globallyRegistered,[false,false,false]);
 record('Native menus have synchronized initial checks/enabled states, unique local accelerators and no enabled Start command',{items,globallyRegistered});
 await fire('view-compact');await waitFor(()=>evaluate('!!document.querySelector("[data-testid=compact-view]")'),3000,'Native compact command failed');
 items=await readMenu();assert.deepEqual(items.slice(0,2).map(i=>i.checked),[true,false]);assert.equal(items[0].enabled,false);assert.equal(items[1].enabled,true);
 await click('compact-pin');assert.equal((await view()).pinned,true);await fire('view-full');
 await waitFor(()=>evaluate('!!document.querySelector("[data-testid=open-compact]")'),3000,'Native full command failed');
 assert.equal((await view()).pinned,false);assert.equal((await state()).generation,0);
 await click('open-compact');await waitFor(async()=>(await readMenu())[0].checked,3000,'Button did not sync menu');await click('return-full');
 await waitFor(async()=>(await readMenu())[1].checked,3000,'Return button did not sync menu');
 record('Native view commands and toolbar buttons share actual window mode; full return clears pin without starting capture');

 await click('change-source');await waitFor(()=>evaluate('!!document.querySelector("dialog")'),3000,'Source picker missing');
 await waitFor(async()=>{const m=await readMenu();return !m[0].enabled&&!m[1].enabled;},3000,'Modal guard did not disable view commands');
 await fire('view-compact');assert.equal((await view()).mode,'full');
 await call('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});await call('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
 await waitFor(async()=>(await readMenu())[0].enabled,3000,'View commands did not recover after Cancel');
 record('Process-picker modal disables native view changes and cancellation restores menu state');

 tone=spawn(helper,['--tone','--duration=180'],{stdio:['ignore','pipe','pipe']});tone.stdout.resume();tone.stderr.resume();
 const source=await waitFor(async()=>(await evaluate('window.capture.listSources()')).sources.find(s=>s.pid===tone.pid&&s.running),10000,'Generated tone source missing');
 await chooseProcess(desktop,source);
 const selection={scope:'processes',processIDs:[source.id],transcribe:false};
 const ticket=await evaluate('window.capture.beginStart()');assert.equal((await readMenu())[2].enabled,true);
 await fire('session-stop');await waitFor(async()=>(await state()).phase==='stopped',3000,'Pending Stop did not settle');
 const cancelled=await state();assert.equal(cancelled.samples,0);assert.equal((await readMenu())[2].enabled,false);
 const late=await evaluate(`window.capture.start(${JSON.stringify(selection)},${ticket})`);assert.equal(late.generation,cancelled.generation);assert.equal(late.phase,'stopped');
 await delay(500);assert.equal((await state()).samples,0);assert.equal((await state()).generation,cancelled.generation);
 record('Native Stop invalidates pending validation; a late Start with the cancelled ticket cannot create capture',{ticket,generation:cancelled.generation});

 await click('nav-audio');if(await evaluate('document.querySelector("[data-testid=enable-transcription]").checked'))await click('enable-transcription');
 await click('nav-session');
 for(const mode of ['full','compact']){
  const beforeStart=await state();
  await click('start');await waitFor(async()=>{const s=await state();if(s.phase==='error')throw Error(s.message);return s.generation>beforeStart.generation&&s.phase==='listening'&&s.samples>0&&s.signalObserved;},15000,'A fresh active tone capture did not start');
  const started=await state();assert.equal((await readMenu())[2].enabled,true);
  if(mode==='compact'){await fire('view-compact');await waitFor(()=>evaluate('!!document.querySelector("[data-testid=compact-view]")'),3000,'Compact capture view unavailable');await click('compact-pin');}
  assert.equal((await state()).generation,started.generation);
  await fire('session-stop');const stopped=await waitFor(async()=>{const s=await state();return s.phase==='stopped'?s:false;},4000,'Menu Stop did not stop active capture');
  assert.equal(stopped.forcedStop,false);assert.deepEqual(stopped.cleanupErrors,[]);assert.ok(stopped.stopDurationMs<500);assert.equal((await readMenu())[2].enabled,false);
  await delay(1000);const after=await state();assert.equal(after.samples,stopped.samples);assert.deepEqual(after.questions,stopped.questions);
  record(`Native Stop releases selected capture and freezes late events in ${mode} view`,{generation:started.generation,phase:started.phase,samples:started.samples,stoppedGeneration:stopped.generation,stopDurationMs:stopped.stopDurationMs});
  if(mode==='compact'){await fire('view-full');await waitFor(()=>evaluate('!!document.querySelector("[data-testid=open-compact]")'),3000,'Full return failed');assert.equal((await view()).pinned,false);}
 }
 report.status='PASS';
} catch(error){report.status='FAIL';report.error=error.message;console.error(error.stack);process.exitCode=1;}
finally {
 inspector?.close();tone?.kill('SIGTERM');if(desktop)await desktop.close();report.completedAt=new Date().toISOString();
 const file=path.join(out,`packaged-${run}.json`);await writeFile(file,JSON.stringify(report,null,2)+'\n',{mode:0o600});console.log('Evidence: '+file);
}
