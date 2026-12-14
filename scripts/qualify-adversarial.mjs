import assert from 'node:assert/strict';
import {spawn,execFileSync} from 'node:child_process';
import {createServer} from 'node:net';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {openDesktop,waitFor,chooseProcess} from './desktop-test.mjs';
const root=process.cwd(), version=process.env.IQA_TEST_VERSION??JSON.parse(await readFile('package.json')).version;
const bundle=path.join(root,`dist/v${version}/Interview Question Assistant-darwin-arm64/Interview Question Assistant.app`);
const out=path.join(root,'qualification/local/adversarial',new Date().toISOString().replace(/[:.]/g,'-'));await mkdir(out,{recursive:true});
const runtime=path.join(out,'runtime'),fixture=path.join(out,'fault-helper.cjs');
const report={version,checks:[],scope:'Isolated packaged app, loopback main debugger and task-local replacement capture child. Deterministic helper/text failures; not real ASR or hardware qualification.',artifactsSHA256:{}};
for(const f of ['Contents/Info.plist','Contents/Resources/app.asar','Contents/Resources/InterviewAudioHelper.app/Contents/MacOS/InterviewAudioHelper'])report.artifactsSHA256[f]=createHash('sha256').update(await readFile(path.join(bundle,f))).digest('hex');
await writeFile(fixture,String.raw`const readline=require('node:readline');const send=x=>process.stdout.write(JSON.stringify(x)+'\n');let started=false;const stop=()=>{send({type:'stopped',reason:'user_stop',cleanupErrors:[]});setTimeout(()=>process.exit(0),5);};readline.createInterface({input:process.stdin}).on('line',line=>{if(line==='stop')return stop();if(started)return;started=true;send({type:'ready',sampleRate:48000,channels:1});send({type:'transcription_status',status:'listening',message:'Controlled meeting track'});send({type:'transcription_status',source:'microphone',status:'listening',message:'Controlled microphone track'});send({type:'transcript',source:'microphone',startMs:0,endMs:900,text:'I built the booking service.',final:true});if(process.env.IQA_FAULT_MODE==='oversized')setTimeout(()=>process.stdout.write('x'.repeat(90000)+'\n'),20);});process.on('SIGTERM',stop);`);
const port=await new Promise(resolve=>{const s=createServer();s.listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>resolve(p));});});
let desktop,inspector,playback;
const record=async(name,check)=>{try{const details=await check();report.checks.push({name,status:'PASS',details});console.log('PASS: '+name);}catch(error){report.checks.push({name,status:'FAIL',error:error.message});console.log('FAIL: '+name+' — '+error.message);process.exitCode=1;}};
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
try{
 desktop=await openDesktop(bundle,runtime,[`--inspect=127.0.0.1:${port}`]);inspector=await mainInspector(port);
 const installFixture=()=>inspector.evaluate(`(()=>{const cp=process.mainModule.require('node:child_process');globalThis.__fault={mode:'microphone',children:[],original:cp.spawn};cp.spawn=function(file,args,options){const capture=args?.includes('--capture');const child=capture&&globalThis.__fault.mode!=='real'?globalThis.__fault.original(${JSON.stringify(process.execPath)},[${JSON.stringify(fixture)}],{...options,env:{...process.env,...options?.env,IQA_FAULT_MODE:globalThis.__fault.mode}}):globalThis.__fault.original(file,args,options);if(capture)globalThis.__fault.children.push(child.pid);return child;};})()`);
 await installFixture();
 const selection={scope:'system',processIDs:[],transcribe:true,microphone:true,saveHistory:true};
 const start=async(mode='microphone')=>{await inspector.evaluate(`globalThis.__fault.mode=${JSON.stringify(mode)}`);await desktop.evaluate(`window.capture.start(${JSON.stringify(selection)})`);};
 const stopped=()=>waitFor(async()=>{const s=await desktop.evaluate('window.capture.getState()');return ['stopped','error'].includes(s.phase)?s:false;},5000,'Capture failed to stop');
 await start();await waitFor(()=>desktop.evaluate('window.capture.getState().then(s=>s.microphoneTranscript.segments.length>0)'),5000,'Fixture did not arrive');
 const active=await desktop.evaluate('window.meetings.status()');await desktop.evaluate('window.capture.stop()');
 await record('Microphone-only session can be cleared through the visible UI',async()=>{
  const enabled=await desktop.evaluate('!document.querySelector("[data-testid=clear-transcript]").disabled');assert.equal(enabled,true,'Clear is disabled when only microphone text exists');
  await desktop.evaluate('document.querySelector("[data-testid=clear-transcript]").click()');await waitFor(()=>desktop.evaluate('window.capture.getState().then(s=>s.microphoneTranscript.segments.length===0)'),3000,'Mic text was not cleared');
 });
 await desktop.evaluate('window.capture.clearTranscript()');
 await record('Thirty cancelled Start tickets cannot launch a late capture',async()=>{
  const before=await inspector.evaluate('globalThis.__fault.children.length');
  for(let i=0;i<30;i++){const ticket=await desktop.evaluate('window.capture.beginStart()');await desktop.evaluate('window.capture.stop()');await desktop.evaluate(`window.capture.start(${JSON.stringify(selection)},${ticket})`);}
  assert.equal(await inspector.evaluate('globalThis.__fault.children.length'),before);
 });
 await record('An oversized helper line cannot mark the archive completed',async()=>{
  await start('oversized');await waitFor(()=>desktop.evaluate('window.capture.getState().then(s=>s.phase==="error")'),5000,'Protocol error not surfaced');
  const list=await desktop.evaluate('window.meetings.list()');assert.equal(list[0].status,'interrupted','Protocol failure was saved as completed');
 });
 await desktop.evaluate('window.capture.stop()');
 await record('Killing the capture child yields an interrupted record and frozen wording',async()=>{
  await start();await waitFor(()=>desktop.evaluate('window.capture.getState().then(s=>s.microphoneTranscript.segments.length>0)'),5000,'Fixture did not arrive');
  await inspector.evaluate('process.kill(globalThis.__fault.children.at(-1),"SIGKILL")');await stopped();
  const list=await desktop.evaluate('window.meetings.list()');assert.equal(list[0].status,'interrupted');
 });
 await desktop.evaluate('window.capture.stop()');
 for(const [event,word] of [['lock-screen','locked'],['suspend','sleep']])await record('Simulated '+event+' interrupts history without restarting capture',async()=>{
  await start();await waitFor(()=>desktop.evaluate('window.capture.getState().then(s=>s.microphoneTranscript.segments.length>0)'),5000,'Fixture did not arrive');
  await inspector.evaluate(`process.mainModule.require('electron').powerMonitor.emit(${JSON.stringify(event)})`);await stopped();
  const list=await desktop.evaluate('window.meetings.list()');assert.equal(list[0].status,'interrupted');assert.match(list[0].reason,new RegExp(word));
 });
 await record('Abrupt real capture-helper death releases test-owned Core Audio resources',async()=>{
  const helper=path.join(bundle,'Contents/Resources/InterviewAudioHelper.app/Contents/MacOS/InterviewAudioHelper');
  const inventory=()=>JSON.parse(execFileSync(helper,['--inventory'],{encoding:'utf8'}));
  const before=inventory();
  playback=spawn(helper,['--tone','--duration=25'],{stdio:['ignore','pipe','pipe']});playback.stdout.resume();playback.stderr.resume();
  const source=await waitFor(async()=>(await desktop.evaluate('window.capture.listSources()')).sources.find(s=>s.pid===playback.pid&&s.running),10000,'Tone process missing');
  await chooseProcess(desktop,source);await desktop.evaluate('document.querySelector("[data-testid=nav-audio]").click()');
  await desktop.evaluate('(()=>{const e=document.querySelector("[data-testid=enable-transcription]");if(e.checked)e.click()})()');
  await inspector.evaluate('globalThis.__fault.mode="real"');await desktop.evaluate('document.querySelector("[data-testid=start]").click()');
  await waitFor(()=>desktop.evaluate('window.capture.getState().then(s=>s.signalObserved&&s.phase==="listening")'),10000,'Real tone capture not listening');
  await inspector.evaluate('process.kill(globalThis.__fault.children.at(-1),"SIGKILL")');const state=await stopped();assert.equal(state.phase,'error');
  await waitFor(()=>{try{assert.deepEqual(inventory(),before);return true;}catch{return false;}},5000,'Native resources survived the dead helper');
  playback.kill('SIGTERM');playback=undefined;await desktop.evaluate('window.capture.stop()');
 });
 await start();await waitFor(()=>desktop.evaluate('window.capture.getState().then(s=>s.microphoneTranscript.segments.length>0)'),5000,'Fixture did not arrive');
 const crashing=await desktop.evaluate('window.meetings.status()');
 await inspector.evaluate('process.mainModule.require("electron").BrowserWindow.getAllWindows()[0].webContents.forcefullyCrashRenderer()');
 await record('Renderer crash stops capture and persists an interrupted session',async()=>{
  const p=path.join(crashing.directory,crashing.activeID,'session.json');
  const meta=await waitFor(async()=>{const m=JSON.parse(await readFile(p));return m.status!=='recording'?m:false;},5000,'Renderer loss did not finalize history');
  assert.equal(meta.status,'interrupted','Renderer loss was saved as completed');
 });
 const pid=desktop.pid;desktop=undefined;inspector.close();inspector=undefined;process.kill(pid,'SIGTERM');
 await waitFor(()=>{try{process.kill(pid,0);return false;}catch{return true;}},5000,'Isolated app did not exit');
 desktop=await openDesktop(bundle,runtime,[`--inspect=127.0.0.1:${port}`]);inspector=await mainInspector(port);
 await record('App relaunch can read the crash-session transcript',async()=>{const saved=await desktop.evaluate(`window.meetings.get(${JSON.stringify(crashing.activeID)})`);assert.ok(saved.entries.some(e=>e.segment.text==='I built the booking service.'));});
 await installFixture();await start();
 await waitFor(()=>desktop.evaluate('window.capture.getState().then(s=>s.microphoneTranscript.segments.length>0)'),5000,'New fixture did not arrive');
 const abrupt=await desktop.evaluate('window.meetings.status()');
 const beforeCrash=await desktop.evaluate(`window.meetings.get(${JSON.stringify(abrupt.activeID)})`);assert.equal(beforeCrash.meeting.status,'recording');
 const abruptPID=desktop.pid,childPID=await inspector.evaluate('globalThis.__fault.children.at(-1)');
 desktop=undefined;inspector.close();inspector=undefined;process.kill(abruptPID,'SIGKILL');
 await waitFor(()=>{try{process.kill(abruptPID,0);return false;}catch{return true;}},5000,'Killed test app did not exit');
 await record('Abrupt app kill ends its fixture child through stdin closure',async()=>{
  await waitFor(()=>{try{process.kill(childPID,0);return false;}catch{return true;}},5000,'Capture fixture survived its parent');
 });
 desktop=await openDesktop(bundle,runtime);
 await record('Relaunch recovers an abruptly killed active session as interrupted',async()=>{
  const recovered=await desktop.evaluate(`window.meetings.get(${JSON.stringify(abrupt.activeID)})`);
  assert.equal(recovered.meeting.status,'interrupted');assert.deepEqual(recovered.entries,beforeCrash.entries);
  assert.match(await readFile(path.join(abrupt.directory,abrupt.activeID,'transcript.txt'),'utf8'),/I built the booking service/);
 });
 report.status=report.checks.some(c=>c.status==='FAIL')?'FAIL':'PASS';
}catch(error){report.status='HARNESS ERROR';report.error=error.message;process.exitCode=1;console.error(error.message);}
finally{playback?.kill('SIGTERM');inspector?.close();if(desktop)await desktop.close();await writeFile(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');console.log('Evidence: '+out);}
