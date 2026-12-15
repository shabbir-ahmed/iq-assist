import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {openDesktop,waitFor} from './desktop-test.mjs';
// This runner pauses for real macOS file-chooser interaction. No dialog stub or path IPC.
const root=process.cwd(),version=JSON.parse(await readFile('package.json')).version,bundle=path.join(root,`dist/v${version}/Interview Question Assistant-darwin-arm64/Interview Question Assistant.app`),run=new Date().toISOString().replace(/[:.]/g,'-'),out=path.join(root,'qualification/local/resume-import-native-picker',run);await mkdir(out,{recursive:true});
const fixture=path.join(root,'tests/fixtures/resume-import-v1/searchable.pdf'),hash=createHash('sha256').update(await readFile(fixture)).digest('hex');
const report={version,startedAt:new Date().toISOString(),scope:'Actual unmodified macOS open-file sheet via visible Choose PDF or TXT button, synthetic fixture selected and second sheet cancelled through native UI. Separate from repeatable chooser-reply substitution.',fixture:{path:fixture,sha256:hash},checks:[]};
for(const f of ['Contents/Info.plist','Contents/Resources/app.asar','Contents/Resources/ResumeTextHelper','Contents/Resources/InterviewAudioHelper.app/Contents/MacOS/InterviewAudioHelper']){report.artifactsSHA256??={};report.artifactsSHA256[f]=createHash('sha256').update(await readFile(path.join(bundle,f))).digest('hex');}
let desktop;
try{
 desktop=await openDesktop(bundle,path.join(out,'runtime'));const {evaluate,call}=desktop;
 const click=id=>evaluate(`document.querySelector('[data-testid=${id}]').click()`);
 execFileSync(path.join(bundle,'Contents/Resources/InterviewAudioHelper.app/Contents/MacOS/InterviewAudioHelper'),['--benchmark-activate='+desktop.pid]);
 await click('nav-practice');await waitFor(()=>evaluate('!!window.resumeImport&&!document.querySelector("[data-testid=resume-choose]").disabled'),5000,'Import not ready');await click('resume-choose');
 await waitFor(async()=>(await evaluate('window.resumeImport.getState()')).dialogOpen,5000,'Actual chooser did not open');console.log('NATIVE_PICKER_READY: '+fixture);
 const ready=await waitFor(async()=>{const s=await evaluate('window.resumeImport.getState()');return s.phase==='ready'?s:false;},180000,'Awaiting native file selection timed out');assert.equal(ready.result.origin.sha256,hash);assert.equal(ready.result.origin.name,'searchable.pdf');assert.equal((await evaluate('window.practice.getState()')).profile.resumeText,'');
 report.checks.push({name:'Actual native sheet selects PDF, produces exact hashed preview and leaves profile untouched',status:'PASS'});
 const image=await call('Page.captureScreenshot',{format:'png'});await writeFile(path.join(out,'preview.png'),Buffer.from(image.data,'base64'));
 await click('resume-cancel');await click('resume-choose');await waitFor(async()=>(await evaluate('window.resumeImport.getState()')).dialogOpen,5000,'Second native chooser missing');console.log('NATIVE_CANCEL_READY');
 await waitFor(async()=>{const s=await evaluate('window.resumeImport.getState()');return s.phase==='cancelled'&&!s.dialogOpen;},180000,'Awaiting native Cancel timed out');assert.equal((await evaluate('window.practice.getState()')).profile.resumeText,'');
 report.checks.push({name:'Native Cancel closes the sheet and leaves source/profile unchanged',status:'PASS'});assert.equal(createHash('sha256').update(await readFile(fixture)).digest('hex'),hash);report.status='PASS';
}catch(error){report.status='FAIL';report.error=error.stack;console.error(error.stack);process.exitCode=1;}
finally{if(desktop)await desktop.close();report.completedAt=new Date().toISOString();await writeFile(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n',{mode:0o600});console.log('Evidence: '+path.join(out,'report.json'));}
