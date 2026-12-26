import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {ResumeImporter,ResumeImportError} from '../src/resume-import';
import {parseResumePDF} from '../src/resume-reader';
import type {ResumeImportResult} from '../src/resume-import-types';
const wait = async (condition:()=>boolean|Promise<boolean>) => { const end=Date.now()+5000;while(!(await condition())) {assert.ok(Date.now()<end,'Condition deadline');await new Promise(r=>setTimeout(r,5));} };
const result:ResumeImportResult={text:'new preview',origin:{kind:'txt',name:'synthetic.txt',bytes:11,sha256:'a'.repeat(64),parser:'UTF-8'}};
for (const mode of ['cancel','timeout'] as const) test(`${mode} freezes accepted CV and blocks new work until the owned extraction actually settles`,async()=>{
 let done!:(r:ResumeImportResult)=>void,accepted='confirmed CV';const reader=new Promise<ResumeImportResult>(r=>{done=r});
 const importer=new ResumeImporter({chooseFile:async()=>'/chosen.pdf',extract:()=>reader,binding:()=>({epoch:0,profileRevision:0}),canChoose:()=>true,apply:r=>{accepted=r.text},changed:()=>{},timeoutMs:mode==='timeout'?20:1000});
 importer.choose({epoch:0,profileRevision:0});await wait(()=>importer.snapshot().phase==='reading');
 if(mode==='cancel')importer.cancel();else await wait(()=>importer.snapshot().phase==='error');
 assert.equal(importer.snapshot().cleanupPending,true);assert.equal(importer.pending,true);assert.equal(accepted,'confirmed CV');
 assert.throws(()=>importer.choose({epoch:0,profileRevision:0}),/Finish or cancel/);
 let released=false;const release=importer.whenReleased().then(()=>{released=true});await Promise.resolve();assert.equal(released,false);
 done(result);await release;assert.equal(importer.snapshot().cleanupPending,false);assert.equal(importer.pending,false);assert.equal(importer.snapshot().result,undefined);assert.equal(accepted,'confirmed CV');
 assert.throws(()=>importer.apply(importer.snapshot().requestID,true),/no longer ready/);
});
test('a reader rejection clears owned cleanup without reclassifying the cancelled request',async()=>{
 let reject!:(e:Error)=>void;const work=new Promise<ResumeImportResult>((_,r)=>{reject=r});const i=new ResumeImporter({chooseFile:async()=>'/x.pdf',extract:()=>work,binding:()=>({epoch:0,profileRevision:0}),canChoose:()=>true,apply:()=>assert.fail(),changed:()=>{}});
 i.choose({epoch:0,profileRevision:0});await wait(()=>i.snapshot().phase==='reading');i.cancel();reject(new ResumeImportError('late','late parser error'));await i.whenReleased();assert.equal(i.snapshot().phase,'cancelled');assert.equal(i.snapshot().result,undefined);assert.equal(i.pending,false);
});
for (const mode of ['cancel','timeout','output'] as const) test(`real ${mode} reader cleanup escalates past ignored SIGTERM and settles only after close`,async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'pdf-lifecycle-')),helper=path.join(dir,'reader'),pidFile=path.join(dir,'pid');
 try {
  await writeFile(helper,`#!${process.execPath}\nprocess.on('SIGTERM',()=>{});require('node:fs').writeFileSync(${JSON.stringify(pidFile)},String(process.pid));process.stdin.resume();${mode==='output'?"process.stdout.write('x'.repeat(512*1024+1));":''}setInterval(()=>{},1000);\n`,{mode:0o700});
  const controller=new AbortController(),pending=parseResumePDF(Buffer.from('%PDF-1.7\n'),helper,controller.signal,{timeoutMs:mode==='timeout'?3000:4000,graceMs:100});
  const observed=pending.then(()=>assert.fail('Unexpected success'),e=>e);
  let pid=0;await wait(async()=>{try{pid=Number(await readFile(pidFile,'utf8'));return true}catch{return false}});
  if(mode==='cancel')controller.abort();
  const error=await observed;assert.equal(error.code,mode==='cancel'?'cancelled':mode==='timeout'?'timeout':'text_limit');
  assert.throws(()=>process.kill(pid,0));
 }finally{await rm(dir,{recursive:true,force:true});}
});
