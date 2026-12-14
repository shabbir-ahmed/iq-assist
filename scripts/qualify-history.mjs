import assert from 'node:assert/strict';
import {execFileSync, spawn} from 'node:child_process';
import {readFile,writeFile,mkdir,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {openDesktop,waitFor,chooseProcess} from './desktop-test.mjs';

const root=process.cwd(), version=JSON.parse(await readFile('package.json')).version;
const bundle=path.join(root,`dist/v${version}/Interview Question Assistant-darwin-arm64/Interview Question Assistant.app`);
const helper=path.join(bundle,'Contents/Resources/InterviewAudioHelper.app/Contents/MacOS/InterviewAudioHelper');
const run=new Date().toISOString().replace(/[:.]/g,'-');
const out=path.join(root,'qualification/local/meeting-history',run);await mkdir(out,{recursive:true});
const runtime=path.join(out,'runtime'), expectDenied=process.argv.includes('--expect-microphone-denied'), includeMicrophone=process.argv.includes('--microphone')||expectDenied;
const report={version,startedAt:new Date().toISOString(),includeMicrophone,checks:[],scope:includeMicrophone?'Generated speech played through the default output while the real default microphone is explicitly enabled. Acoustic leakage is expected; source labels do not establish individual speaker identity.':'Generated speech through actual selected-process meeting capture, persistent local history, reload/relaunch and explicit deletion. Microphone remains off.',artifactsSHA256:{}};
for(const f of ['Contents/Info.plist','Contents/Resources/app.asar','Contents/Resources/InterviewAudioHelper.app/Contents/MacOS/InterviewAudioHelper'])report.artifactsSHA256[f]=createHash('sha256').update(await readFile(path.join(bundle,f))).digest('hex');
const record=(name,details)=>{report.checks.push({name,status:'PASS',details});console.log('PASS: '+name);};
let desktop,player;
try {
 desktop=await openDesktop(bundle,runtime);
 const {evaluate}=desktop,click=id=>evaluate(`document.querySelector('[data-testid="${id}"]').click()`);
 const initial=await evaluate('window.capture.getState()');assert.equal(initial.phase,'idle');assert.equal(initial.microphone,undefined);
 await click('nav-audio');
 assert.equal(await evaluate('document.querySelector("[data-testid=include-microphone]").checked'),false);
 assert.equal(await evaluate('document.querySelector("[data-testid=save-history]").checked'),false);
 assert.deepEqual(await evaluate('window.meetings.list()'),[]);
 record('First launch is idle with microphone and saving explicitly off');
 const fixture=path.join(out,'generated-question.aiff');
 const expected='Describe a production incident. Explain your role, how you found the cause, and how you prevented it from happening again.';
 execFileSync('/usr/bin/say',['-v','Samantha','-r','155','-o',fixture,expected],{timeout:30000});
 player=spawn(helper,['--play-fixture',fixture],{stdio:['pipe','pipe','pipe']});player.stdout.resume();player.stderr.resume();
 const source=await waitFor(async()=>(await evaluate('window.capture.listSources()')).sources.find(s=>s.pid===player.pid&&s.running),10000,'Fixture process unavailable');
 await chooseProcess(desktop,source);await click('nav-audio');await click('save-history');
 if(includeMicrophone){report.microphoneAuthorization=await evaluate('window.capture.microphoneSupport()');await click('include-microphone');}
 await click('start');console.log('START_REQUESTED: save local history'+(includeMicrophone?' + explicit microphone':' + meeting audio only'));
 if (expectDenied) {
  assert.equal(report.microphoneAuthorization.authorization,2,'This denial check requires an already denied microphone; it never changes OS permission.');
  const denied=await waitFor(async()=>{const s=await evaluate('window.capture.getState()');return s.phase==='error'&&s.nativeStage==='microphone_permission'?s:false;},15000,'Expected explicit microphone permission error did not arrive');
  assert.match(denied.message,/Microphone access was denied/);
  assert.equal(denied.transcript.segments.length,0);assert.equal(denied.microphoneTranscript.segments.length,0);
  const savedList=await evaluate('window.meetings.list()');assert.equal(savedList.length,1);assert.equal(savedList[0].status,'interrupted');
  const retry=await evaluate('window.capture.stop()');assert.ok(['stopped','error'].includes(retry.phase));
  record('Denied microphone stops the whole requested session without falling back, saves an interrupted empty record, and keeps Stop available');
  report.status='PASS';
 } else {
 await waitFor(async()=>{const s=await evaluate('window.capture.getState()');report.lastPhase=s.phase;if(s.phase==='error')throw Error(s.message);return s.transcription?.status==='listening'&&s.signalObserved&&(!includeMicrophone||s.microphone?.status==='listening');},90000,'Capture did not become ready; check system audio and microphone permission');
 const status=await evaluate('window.meetings.status()');assert.ok(status.activeID);
 await assert.rejects(()=>evaluate(`window.meetings.remove(${JSON.stringify(status.activeID)})`),/Stop listening/);
 await assert.rejects(()=>evaluate('window.meetings.get("../outside")'),/Invalid meeting ID/);
 player.stdin.write('play\n');
 await waitFor(async()=>{const s=await evaluate('window.capture.getState()');if(s.transcription?.status==='error'||s.microphone?.status==='error')throw Error('Recognition track failed');return s.transcript.segments.some(s=>s.final&&/again/i.test(s.text))&&(!includeMicrophone||s.microphoneTranscript.segments.some(s=>s.final&&/production|incident|role|cause|again/i.test(s.text)));},60000,'Finalized generated speech did not arrive');
 const live=await evaluate('window.capture.getState()');
 if(includeMicrophone){assert.ok(live.microphoneTranscript.segments.length>0,'The microphone received no recognized speech; use controlled acoustic playback for this optional check');}
 record('Actual local ASR reaches the archive and active deletion/traversal are rejected',{meetingSegments:live.transcript.segments.length,microphoneSegments:live.microphoneTranscript.segments.length,microphoneFinalSegments:live.microphoneTranscript.segments.filter(s=>s.final).length});
 await click('nav-history');await waitFor(()=>evaluate('document.querySelectorAll("[data-meeting-id]").length===1'),5000,'Active meeting not listed');
 assert.equal(await evaluate('document.querySelector("[data-testid=delete-meeting]").disabled'),true);
 let stopped;
 if(includeMicrophone){
  await click('open-compact');await waitFor(()=>evaluate('Boolean(document.querySelector("[data-testid=compact-microphone]"))'),5000,'Microphone status missing in compact view');
  const visible=await evaluate('(()=>{const e=document.querySelector("[data-testid=compact-stop]"),r=e.getBoundingClientRect();return !e.disabled&&r.top>=0&&r.bottom<=innerHeight})()');assert.equal(visible,true);
  assert.match(await evaluate('document.querySelector(".compact-session").textContent'),/Saving transcript to local history/);
  const image=await desktop.call('Page.captureScreenshot',{format:'png'});await writeFile(path.join(out,'compact-microphone.png'),Buffer.from(image.data,'base64'));
  await click('compact-stop');
  stopped=await waitFor(async()=>{const s=await evaluate('window.capture.getState()');return ['stopped','error'].includes(s.phase)?s:false;},3000,'Compact Stop did not finish both sources');
  await click('return-full');await waitFor(()=>evaluate('Boolean(document.querySelector("[data-testid=nav-history]"))'),5000,'Full app did not return');
 } else stopped=await evaluate('window.capture.stop()');
 assert.equal(stopped.forcedStop,false);assert.deepEqual(stopped.cleanupErrors,[]);
 const frozen=JSON.stringify(stopped.microphoneTranscript);await delay(500);assert.equal(JSON.stringify((await evaluate('window.capture.getState()')).microphoneTranscript),frozen);
 const saved=await evaluate(`window.meetings.get(${JSON.stringify(status.activeID)})`);
 assert.equal(saved.meeting.status,'completed');assert.ok(saved.entries.some(e=>e.source==='meeting'&&e.segment.final&&/again/i.test(e.segment.text)));
 if(includeMicrophone)assert.ok(saved.entries.some(e=>e.source==='microphone'&&e.segment.final&&/production|incident|role|cause|again/i.test(e.segment.text)));
 for(const [source,snapshot] of [['meeting',live.transcript],['microphone',live.microphoneTranscript]])for(const segment of snapshot.segments.filter(s=>s.final)){
  assert.deepEqual(saved.entries.find(e=>e.source===source&&e.segment.id===segment.id)?.segment,segment,'Finalized source wording/metadata changed in history');
 }
 const journalPath=path.join(status.directory,status.activeID);
 assert.ok((await readdir(journalPath)).includes('transcript.txt'));
 const txt=await readFile(path.join(journalPath,'transcript.txt'),'utf8');assert.match(txt,/Meeting audio/);if(includeMicrophone)assert.match(txt,/You · microphone/);
 await evaluate('window.capture.clearTranscript()');assert.equal((await evaluate(`window.meetings.get(${JSON.stringify(status.activeID)})`)).entries.length,saved.entries.length);
 record('Stop freezes selected transcript tracks, flushes full history and readable text, and Clear does not delete saved meetings',{stopDurationMs:stopped.stopDurationMs,entries:saved.entries.length,compactStopVerified:includeMicrophone});
 await desktop.close();desktop=await openDesktop(bundle,runtime);
 const reopened=await desktop.evaluate(`window.meetings.get(${JSON.stringify(status.activeID)})`);assert.deepEqual(reopened,saved);
 await desktop.evaluate('document.querySelector("[data-testid=nav-history]").click()');
 await waitFor(()=>desktop.evaluate('document.querySelectorAll("[data-meeting-id]").length===1'),5000,'History did not return after relaunch');
 await desktop.evaluate('document.querySelector(".history-open").click()');
 await waitFor(()=>desktop.evaluate('Boolean(document.querySelector("[data-testid=saved-transcript]"))'),5000,'Saved transcript not displayed');
 assert.ok((await desktop.evaluate('document.querySelector("[data-testid=saved-transcript]").textContent')).toLowerCase().includes('again'));
 const screenshot=await desktop.call('Page.captureScreenshot',{format:'png'});await writeFile(path.join(out,'history.png'),Buffer.from(screenshot.data,'base64'));
 record('Relaunch restores identical saved wording and timestamps in the History tab');
 await desktop.evaluate('document.querySelector("[data-testid=delete-meeting]").click()');
 assert.equal((await desktop.evaluate('window.meetings.list()')).length,1);
 await desktop.evaluate('document.querySelector("[data-testid=confirm-delete-meeting]").click()');
 await waitFor(async()=>(await desktop.evaluate('window.meetings.list()')).length===0,5000,'Confirmed delete did not remove meeting');
 record('Deletion requires a second explicit action and removes the selected stopped meeting');
 report.status='PASS';
 }
} catch(error){report.status='FAIL';report.error=error.message;process.exitCode=1;console.error(error.message);}
finally {player?.kill('SIGTERM');if(desktop)await desktop.close();report.completedAt=new Date().toISOString();await writeFile(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n',{mode:0o600});console.log('Evidence: '+out);}
