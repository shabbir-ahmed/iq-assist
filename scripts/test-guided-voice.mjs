import assert from 'node:assert/strict';
import {execFileSync,spawn} from 'node:child_process';
import {createHash,randomUUID} from 'node:crypto';
const helper='build/native/GuidedVoiceHelper',capture='build/native/InterviewAudioHelper.app/Contents/MacOS/InterviewAudioHelper';
const run=(file,args)=>JSON.parse(execFileSync(file,args,{encoding:'utf8',timeout:5000}));
const before=run(capture,['--inventory']),permission=run(capture,['--microphone-status']),list=run(helper,['--list']);
assert.equal(list.type,'voices');assert.ok(list.voices.every(v=>v.language==='en'||v.language.startsWith('en-')));
async function play(request,mode='finish'){
 return new Promise((resolve,reject)=>{
  const child=spawn(helper,['--play'],{stdio:['pipe','pipe','pipe']}),events=[];let buffer='',stopAt;
  const timer=setTimeout(()=>{child.kill('SIGKILL');reject(Error('Native voice did not terminate'));},15000);
  child.stderr.resume();child.stdin.on('error',()=>{});child.on('error',reject);
  child.stdout.on('data',chunk=>{buffer+=chunk;let end;while((end=buffer.indexOf('\n'))>=0){const e=JSON.parse(buffer.slice(0,end));buffer=buffer.slice(end+1);events.push(e);if(e.type==='ready'){if(mode==='pre-stop')child.stdin.write('stop\n');else if(mode==='empty')child.stdin.end();else child.stdin.write(JSON.stringify(request)+'\n');}if(e.type==='speaking'&&mode!=='finish'){stopAt=performance.now();if(mode==='signal')child.kill('SIGTERM');else if(mode==='eof')child.stdin.end();else child.stdin.write('stop\n');}}});
  child.on('close',code=>{clearTimeout(timer);resolve({code,events,stopObservedMs:stopAt===undefined?undefined:performance.now()-stopAt});});
 });
}
for(const mode of ['pre-stop','empty']){const r=await play({},mode);assert.equal(r.events.at(-1).type,'stopped');assert.ok(!r.events.some(e=>e.type==='speaking'));}
for(const request of [{command:'record'},{command:'start',requestID:randomUUID(),voiceID:'missing-local-voice',text:'No fallback.'},{command:'start',requestID:randomUUID(),voiceID:'missing-local-voice',text:'x'.repeat(2001)}]){const r=await play(request);assert.equal(r.code,1);assert.equal(r.events.at(-1).type,'error');assert.ok(!r.events.some(e=>e.type==='speaking'));}
console.log('PASS: Voice inventory, explicit bounded start protocol, unavailable-voice refusal, Stop/EOF before speech; no implicit voice fallback.');
const selected=['Samantha','Fred','Daniel'].map(name=>list.voices.find(v=>v.name===name)).filter(Boolean);
if(!selected.length)console.log('NOT RUN: actual local voice playback; no selected reference voice is available.');
for(const voice of selected){const text='I did not claim fifty percent. Café test.',request={command:'start',requestID:randomUUID(),voiceID:voice.id,text},r=await play(request);assert.equal(r.code,0);assert.ok(r.events.some(e=>e.type==='speaking'));const terminal=r.events.at(-1);assert.equal(terminal.type,'finished');assert.equal(terminal.isSpeaking,false);assert.equal(terminal.voiceID,voice.id);assert.equal(terminal.requestID,request.requestID);assert.equal(terminal.textSHA256,createHash('sha256').update(text).digest('hex'));console.log('PASS: Actual native '+voice.name+' explicit playback reaches completion with exact UTF-8 wording hash.');}
if(selected.length){for(const mode of ['stop','signal','eof']){const r=await play({command:'start',requestID:randomUUID(),voiceID:selected[0].id,text:'Please describe your contribution to the project and how you checked the result.'},mode);assert.equal(r.code,0);assert.equal(r.events.at(-1).type,'stopped');assert.equal(r.events.at(-1).isSpeaking,false);assert.ok(r.stopObservedMs<1000);console.log('PASS: Actual native '+mode+' releases speech; observed terminal/close '+r.stopObservedMs.toFixed(1)+' ms.');}}
assert.deepEqual(run(capture,['--inventory']),before);assert.deepEqual(run(capture,['--microphone-status']),permission);
console.log('PASS: Voice tests leave microphone permission and Core Audio output-resource inventory unchanged.');
