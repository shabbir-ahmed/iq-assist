import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile,writeFile} from 'node:fs/promises';
import {spawn,execFileSync} from 'node:child_process';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {MeetingHistory,replayMeeting,type MeetingEntry} from '../src/meeting-history';
const selection={scope:'system' as const,processIDs:[],transcribe:true,saveHistory:true};
const entry=(i=0):MeetingEntry=>({source:'meeting',segment:{id:String(i*200),startMs:i*200,endMs:i*200+100,text:`Words ${i}`,final:true}});
async function fixture(t:any){const dir=await mkdtemp(path.join(tmpdir(),'iqa-adversarial-'));t.after(()=>rm(dir,{recursive:true,force:true}));return dir;}
test('a complete final JSON record survives loss of only its newline',()=>{
 assert.deepEqual(replayMeeting(JSON.stringify(entry())),[entry()]);
 assert.deepEqual(replayMeeting(JSON.stringify(entry())+'\n'+JSON.stringify(entry(1))),[entry(),entry(1)]);
 assert.deepEqual(replayMeeting(JSON.stringify(entry())+'\n{"source":'),[entry()]);
});
test('one invalid metadata type cannot hide another valid saved meeting',async t=>{
 const store=new MeetingHistory(await fixture(t));store.begin(1,selection);const broken=store.status().activeID!;store.finish();await store.flush();
 const file=path.join(store.directory,broken,'session.json');const meta=JSON.parse(await readFile(file,'utf8'));meta.startedAt=2026;await writeFile(file,JSON.stringify(meta));
 store.begin(2,selection);const valid=store.status().activeID!;store.finish();await store.flush();
 assert.deepEqual((await store.list()).map(m=>m.id),[valid]);assert.match(store.status().error!,/could not be read/);
});
test('metadata rejects non-boolean source flags and invalid end times',async t=>{
 const store=new MeetingHistory(await fixture(t));store.begin(1,selection);const id=store.status().activeID!;store.finish();await store.flush();
 const file=path.join(store.directory,id,'session.json'),meta=JSON.parse(await readFile(file,'utf8'));
 for(const mutation of [{microphone:'false'},{endedAt:{}},{recognitionMode:'cloud'},{startedAt:'not a date'}]){
  await writeFile(file,JSON.stringify({...meta,...mutation}));await assert.rejects(store.get(id));
 }
});
test('overflow retains already accepted writes and persists a readable incomplete session',async t=>{
 const store=new MeetingHistory(await fixture(t));store.begin(1,selection);const id=store.status().activeID!;await store.flush();
 for(let i=0;i<300;i++)store.append(1,entry(i));store.finish();await store.flush();
 const saved=await store.get(id);assert.equal(saved.entries.length,256);assert.equal(saved.meeting.status,'save-error');
 assert.equal(saved.entries[0].segment.text,'Words 0');assert.equal(saved.entries.at(-1)!.segment.text,'Words 255');
 assert.match(await readFile(path.join(store.directory,id,'transcript.txt'),'utf8'),/Words 255/);
 const relaunched=new MeetingHistory(store.directory);assert.equal((await relaunched.get(id)).meeting.status,'save-error');
});
async function boundedChild(code:string):Promise<{timedOut:boolean,output:string,code:number|null}>{
 const child=spawn(process.execPath,['--import','tsx','-e',code],{cwd:process.cwd(),stdio:['ignore','pipe','pipe']});let output='',timedOut=false;
 child.stdout.on('data',d=>output+=d);child.stderr.on('data',d=>output+=d);
 const timer=setTimeout(()=>{timedOut=true;child.kill('SIGKILL');},2500);
 return new Promise((resolve,reject)=>{child.once('error',reject);child.once('close',code=>{clearTimeout(timer);resolve({timedOut,output,code});});});
}
test('a FIFO substituted for a journal is rejected without hanging History or Quit',async t=>{
 if(process.platform!=='darwin')return t.skip('macOS POSIX file fault');
 const store=new MeetingHistory(await fixture(t));store.begin(1,selection);const id=store.status().activeID!;store.finish();await store.flush();
 const file=path.join(store.directory,id,'transcript.jsonl');await rm(file);execFileSync('/usr/bin/mkfifo',[file]);
 const code=`const {MeetingHistory}=require('./src/meeting-history.ts');const s=new MeetingHistory(${JSON.stringify(store.directory)});s.get(${JSON.stringify(id)}).then(()=>process.exit(2),()=>{console.log('REJECTED');process.exit(0)});`;
 const result=await boundedChild(code);assert.equal(result.timedOut,false,'FIFO blocked the history read');assert.equal(result.code,0,result.output);assert.match(result.output,/REJECTED/);
});
test('a FIFO substituted for metadata cannot stall startup or unrelated history',async t=>{
 if(process.platform!=='darwin')return t.skip('macOS POSIX file fault');
 const store=new MeetingHistory(await fixture(t));store.begin(1,selection);const id=store.status().activeID!;store.finish();await store.flush();
 const file=path.join(store.directory,id,'session.json');await rm(file);execFileSync('/usr/bin/mkfifo',[file]);
 const code=`const {MeetingHistory}=require('./src/meeting-history.ts');const s=new MeetingHistory(${JSON.stringify(store.directory)});s.list().then(list=>{console.log('LISTED '+list.length);process.exit(0)},()=>process.exit(2));`;
 const result=await boundedChild(code);assert.equal(result.timedOut,false,'FIFO blocked startup history recovery');assert.equal(result.code,0,result.output);
});

test('rapid new sessions cannot build an unbounded control-write queue and recover after drain',async t=>{
 const store=new MeetingHistory(await fixture(t));
 for(let i=0;i<1000;i++){store.begin(i,selection);store.finish();}
 assert.match(store.status().error!,/could not be saved/);await store.flush();
 const count=(await store.list()).length;assert.ok(count<200,'Every rejected session was still queued');
 store.begin(2000,selection);const id=store.status().activeID!;store.append(2000,entry());store.finish();await store.flush();
 assert.equal((await store.get(id)).entries.length,1);
});
