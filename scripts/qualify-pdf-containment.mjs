import assert from 'node:assert/strict';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {spawn,execFileSync} from 'node:child_process';
import {createServer,connect} from 'node:net';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {buildPDFContainment} from './build-pdf-containment.mjs';
import {ResumeImporter,ResumeImportError} from '../src/resume-import.ts';
import {PracticeController} from '../src/practice.ts';
const root=process.cwd(),out=path.join(root,'qualification/local/pdf-containment',new Date().toISOString().replace(/[:.]/g,'-'));await mkdir(out,{recursive:true});
const sha=b=>createHash('sha256').update(b).digest('hex');
const report={startedAt:new Date().toISOString(),version:JSON.parse(await readFile('package.json')).version,scope:'Isolated App Sandbox/XPC candidate and separate compile-time qualification workloads; not production parser routing or a distribution qualification. Synthetic files and loopback sockets only.',os:execFileSync('sw_vers',['-productVersion'],{encoding:'utf8'}).trim(),checks:[],runs:[],artifactsSHA256:{},notQualified:['Hard memory ceiling, zero allocation/measurement overshoot or aggregate system-daemon/XPC transport memory bounds','Atomic PID signalling/reuse safety, signed production peer authentication, Developer ID/notarization or adversarial exploit safety','Production OS sandbox routing: application still uses its original dedicated PDF helper with strengthened close ownership/watchdogs']};
const record=(name,details)=>{report.checks.push({name,status:'PASS',details});console.log('PASS: '+name)};
const wait=async f=>{const end=Date.now()+7000;while(!(await f())){assert.ok(Date.now()<end,'Cleanup/readiness deadline');await new Promise(r=>setTimeout(r,10))}};
const dead=pid=>{try{process.kill(pid,0);return false}catch(e){return e.code==='ESRCH'}};
function execute(executable,input,action){
 return new Promise((resolve,reject)=>{
  const start=performance.now(),child=spawn(executable,['--pdf'],{stdio:['pipe','pipe','pipe']}),output=[],errors=[];let ready=false,didAction=false,total=0;
  const timer=setTimeout(()=>{child.kill('SIGKILL');reject(Error('Outer qualification deadline'))},8000);
  child.on('error',reject);child.stdout.on('data',b=>{total+=b.length;if(total>600000){child.kill('SIGKILL');reject(Error('Broker output exceeded qualification budget'))}else output.push(b)});
  let partial='';child.stderr.on('data',b=>{partial+=b;let at;while((at=partial.indexOf('\n'))>=0){const line=partial.slice(0,at);partial=partial.slice(at+1);try{const event=JSON.parse(line);errors.push(event);if(event.event==='ready'){ready=true;if(action&&!didAction){didAction=true;action(child,event)}}}catch{}}});
  child.on('close',(code,signal)=>{clearTimeout(timer);resolve({code,signal,ms:performance.now()-start,stdout:Buffer.concat(output).toString('utf8'),events:errors,ready})});child.stdin.end(input);
 });
}
let server;
try{
 const candidate=await buildPDFContainment(path.join(out,'candidate'),false),probe=await buildPDFContainment(path.join(out,'probe'),true);
 for(const [label,b] of Object.entries({candidate,probe}))for(const f of ['broker','worker'])report.artifactsSHA256[label+'/'+f]=sha(await readFile(b[f]));
 for(const b of [candidate,probe]){const ent=execFileSync('codesign',['-d','--entitlements',':-',b.worker],{encoding:'utf8',stdio:['ignore','pipe','ignore']});assert.match(ent,/<key>com.apple.security.app-sandbox<\/key>\s*<true\/>/);assert.equal((ent.match(/<key>/g)||[]).length,1)}
 record('PC-01: candidate and distinct probe service are ad-hoc signed; worker has only App Sandbox entitlement; test workloads are excluded from candidate compilation');
 const fixture=path.join(root,'tests/fixtures/resume-import-v1/searchable.pdf'),pdf=await readFile(fixture),pdfSHA=sha(pdf);
 const positive=await execute(candidate.broker,pdf);report.runs.push({name:'candidate PDF',...positive});assert.equal(positive.code,0);assert.equal(JSON.parse(positive.stdout).ok,true);assert.match(JSON.parse(positive.stdout).text,/Project: built a local scheduling UI/);const closed=positive.events.find(e=>e.event==='closed');assert.ok(closed);assert.ok(dead(closed.pid));
 const noProbe=await execute(candidate.broker,Buffer.from('PROBE:hang'));assert.equal(JSON.parse(noProbe.stdout).ok,false);assert.ok(noProbe.ms<2000,'Candidate must not route qualification workloads');
 const exact=await execute(candidate.broker,await readFile('tests/fixtures/resume-import-v1/text-exact.pdf'));report.runs.push({name:'candidate exact text bound',...exact});assert.equal(JSON.parse(exact.stdout).text.length,30000);
 record('PC-02: real PDFKit extraction and exact 30,000-character boundary succeed; kernel exit is acknowledged before broker success');
 const sentinel=path.join(out,'outside.txt'),writeTarget=path.join(out,'outside-write.txt');await writeFile(sentinel,'SYNTHETIC_OUTSIDE_CONTAINER',{mode:0o600});
 server=createServer(socket=>{report.networkConnections=(report.networkConnections??0)+1;socket.end()});await new Promise(r=>server.listen(0,'127.0.0.1',r));const port=server.address().port;
 assert.equal(await readFile(sentinel,'utf8'),'SYNTHETIC_OUTSIDE_CONTAINER');await writeFile(writeTarget,'control');await new Promise((resolve,reject)=>{const s=connect(port,'127.0.0.1',()=>{s.end();resolve()});s.on('error',reject)});await wait(()=>report.networkConnections===1);
 const permissions=await execute(probe.broker,Buffer.from(`PROBE:permissions\n${sentinel}\n${writeTarget}\n${port}`));report.runs.push({name:'sandbox permissions',...permissions});const denied=JSON.parse(permissions.stdout);for(const field of ['readDenied','writeDenied','networkDenied','forkDenied'])assert.equal(denied[field],true);assert.equal(report.networkConnections,1);assert.equal(await readFile(writeTarget,'utf8'),'control');assert.equal(await readFile(sentinel,'utf8'),'SYNTHETIC_OUTSIDE_CONTAINER');
 record('PC-03: sandbox denies outside-container reads/writes and loopback connection; process creation is refused under the sandbox/NPROC policy, with positive unsandboxed controls',denied);
 const kernel=path.join(out,'resource-probe');execFileSync('xcrun',['clang','-O2','prototypes/pdf-containment/ResourceProbe.c','-o',kernel]);report.artifactsSHA256['resource-probe']=sha(await readFile(kernel));
 const cpu=await new Promise((resolve,reject)=>{const p=spawn(kernel,['cpu']),a=[];p.stdout.on('data',b=>a.push(b));const t=setTimeout(()=>{p.kill('SIGKILL');reject(Error('CPU limit was not enforced'))},3500);p.on('close',(code,signal)=>{clearTimeout(t);resolve({code,signal,stdout:Buffer.concat(a).toString()})})});assert.ok(['SIGXCPU','SIGKILL'].includes(cpu.signal));assert.equal(JSON.parse(cpu.stdout).cpuHard,1);
 const memory=JSON.parse(execFileSync(kernel,['memory'],{encoding:'utf8',timeout:3000}));report.kernel={cpu,memory};if(memory.setSucceeded)assert.equal(memory.readbackLimit,16*1024*1024);else assert.ok(memory.errno>0);record('PC-04: kernel CPU limit terminates busy work; RLIMIT_AS memory behavior is measured, not assumed to be a hard allocation ceiling',report.kernel);
 for(const [mode,expected] of [['cpu','worker_exit'],['memory','memory_limit'],['output','output_limit'],['hang','timeout'],['crash','worker_exit'],['cancel','cancelled']]){
  const practice=new PracticeController();let p=practice.snapshot();practice.command({epoch:p.epoch,profileRevision:p.profile.revision,action:{type:'resume-text',text:'ACCEPTED CV MUST SURVIVE'}});p=practice.snapshot();practice.command({epoch:p.epoch,profileRevision:p.profile.revision,action:{type:'fact-add',kind:'skill',text:'JavaScript'}});p=practice.snapshot();practice.command({epoch:p.epoch,profileRevision:p.profile.revision,action:{type:'profile-confirm'}});p=practice.snapshot();assert.ok(p.profile.facts.length>0&&p.profile.facts.every(f=>f.confirmed));const before=structuredClone(p);let run;
  let ownedChild;
  const importer=new ResumeImporter({chooseFile:async()=>'/synthetic.pdf',extract:async(_f,signal)=>{
   const abort=()=>ownedChild?.kill('SIGTERM');signal.addEventListener('abort',abort,{once:true});
   try {
    run=await execute(probe.broker,Buffer.from('PROBE:'+(mode==='cancel'?'hang':mode)),child=>{ownedChild=child;if(mode==='cancel')setTimeout(()=>importer.cancel(),50)});
    report.runs.push({name:mode,...run});const result=JSON.parse(run.stdout);
    if(result.ok)throw Error('Unexpected successful failure workload');
    throw new ResumeImportError(result.code,'Synthetic parser failure');
   }finally{signal.removeEventListener('abort',abort)}
  },binding:()=>({epoch:practice.snapshot().epoch,profileRevision:practice.snapshot().profile.revision}),canChoose:()=>true,apply:()=>assert.fail('Failure cannot apply a CV'),changed:()=>{},timeoutMs:6500});
  importer.choose({epoch:p.epoch,profileRevision:p.profile.revision});await wait(()=>['error','cancelled'].includes(importer.snapshot().phase));await importer.whenReleased();assert.ok(run);assert.equal(JSON.parse(run.stdout).code,expected);const end=run.events.find(e=>e.event==='closed');assert.ok(end);assert.ok(dead(end.pid));assert.deepEqual(practice.snapshot(),before);assert.equal(importer.snapshot().result,undefined);assert.equal(importer.pending,false);
  if(mode==='memory'){assert.ok(end.peakFootprint>64*1024*1024);report.memoryOvershootBytes=end.peakFootprint-64*1024*1024}
  if(mode==='cpu')assert.ok(end.cpuNanoseconds>500000000&&end.cpuNanoseconds<2000000000,'Calibrated Mach CPU counters');
 }
 record('PC-05: real CPU/memory/output/timeout/crash/cancel failures release workers, publish no preview and preserve exact accepted CV; sampled memory overshoot is retained',{memoryOvershootBytes:report.memoryOvershootBytes});
 const killed=await execute(probe.broker,Buffer.from('PROBE:hang'),child=>child.kill('SIGKILL'));report.runs.push({name:'broker SIGKILL',...killed});assert.equal(killed.signal,'SIGKILL');const worker=killed.events.find(e=>e.event==='ready').pid;await wait(()=>dead(worker));record('PC-06: forced broker death triggers service peer invalidation; sandbox worker no longer exists',{worker});
 for(const name of ['locked.pdf','image-only.pdf','corrupt.pdf','text-one-over.pdf']){const r=await execute(candidate.broker,await readFile(path.join(root,'tests/fixtures/resume-import-v1',name)));report.runs.push({name,...r});assert.equal(JSON.parse(r.stdout).ok,false)}
 const recovered=await execute(candidate.broker,pdf);assert.equal(JSON.parse(recovered.stdout).text,JSON.parse(positive.stdout).text);assert.equal(sha(await readFile(fixture)),pdfSHA);record('PC-07: native malformed/unsupported documents fail without partial success; a fresh explicit candidate invocation recovers with exact unchanged source text');
 report.status='PASS';
}catch(error){report.status='FAIL';report.error=error.stack;console.error(error);process.exitCode=1}
finally{server?.close();report.completedAt=new Date().toISOString();await writeFile(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n',{mode:0o600});console.log('Evidence: '+path.join(out,'report.json'))}
