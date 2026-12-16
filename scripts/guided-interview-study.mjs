import {readFile,writeFile,appendFile,mkdir,chmod} from 'node:fs/promises';
import {execFile,execFileSync} from 'node:child_process';
import {promisify} from 'node:util';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {prepareQuestion,validateQuestion} from './guided-interview-core.mjs';
const exec=promisify(execFile),args=process.argv.slice(2),get=(key,fallback)=>args.includes(key)?args[args.indexOf(key)+1]:fallback;
const out=get('--out'),endpoint=new URL(get('--url','http://127.0.0.1:11441')),probe=path.resolve(get('--probe','.cache/guided-interview/guided-voice-probe'));
if(!out)throw Error('Use --out <new qualification/local directory> [--url http://127.0.0.1:11441] [--probe <binary>]');
if(endpoint.protocol!=='http:'||endpoint.hostname!=='127.0.0.1'||endpoint.username||endpoint.password||endpoint.pathname!=='/'||endpoint.search||endpoint.hash)throw Error('Only a literal loopback HTTP origin is allowed');
const sha=x=>createHash('sha256').update(x).digest('hex');
const corpusBytes=await readFile('tests/fixtures/guided-interview-v1.json'),corpus=JSON.parse(corpusBytes),prepared=new Map(corpus.cases.map(row=>[row.id,prepareQuestion(row)]));
await mkdir(path.dirname(path.resolve(out)),{recursive:true});await mkdir(out,{mode:0o700});
async function api(route,body,signal=AbortSignal.timeout(60000)){
 const response=await fetch(new URL(route,endpoint),{method:body?'POST':'GET',redirect:'error',signal,headers:{'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});if(!response.ok)throw Error('Local API '+response.status);
 let bytes=0,chunks=[];for await(const chunk of response.body){bytes+=chunk.length;if(bytes>256*1024)throw Error('Bounded API response exceeded');chunks.push(chunk);}return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
async function native(request){const started=performance.now();try{
 const child=exec(probe,request===undefined?['--list']:[],{timeout:35000,maxBuffer:1024*1024});if(request)child.child.stdin.end(JSON.stringify(request)+'\n');const {stdout,stderr}=await child;
 const events=stdout.trim().split('\n').map(line=>JSON.parse(line));return {status:'ok',events,wallMs:performance.now()-started,stderr:stderr.slice(0,1500)};
}catch(error){return {status:'error',wallMs:performance.now()-started,error:String(error.message).slice(0,1000),stdout:String(error.stdout??'').slice(0,4000)};}}
const inventory=await native(),voices=inventory.events?.find(e=>e.type==='voices')?.voices??[];
const tags=await api('/api/tags'),models=[];
for(const pinned of corpus.models){const actual=tags.models?.find(m=>m.name===pinned.tag);if(actual?.digest!==pinned.digest)throw Error('Pinned local model absent/changed: '+pinned.tag);models.push({...pinned,metadata:actual,show:await api('/api/show',{model:pinned.tag})});}
const frozenSources=['scripts/guided-interview-study.mjs','scripts/guided-interview-core.mjs','scripts/guided-voice-probe.swift','scripts/build-guided-probe.mjs','docs/GUIDED_INTERVIEW_CONTRACT.md'];
const freeze={startedAt:new Date().toISOString(),scope:'Synthetic local voice/question-generation feasibility only; no microphone, online research, grading or production integration',corpusSHA256:sha(corpusBytes),sourceSHA256:Object.fromEntries(await Promise.all(frozenSources.map(async f=>[f,sha(await readFile(f))]))),probeSHA256:sha(await readFile(probe)),modelAPI:await api('/api/version'),models,platform:{node:process.version,architecture:process.arch,macOS:execFileSync('sw_vers',['-productVersion'],{encoding:'utf8'}).trim(),memoryBytes:Number(execFileSync('sysctl',['-n','hw.memsize'],{encoding:'utf8'}).trim()),chip:execFileSync('sysctl',['-n','machdep.cpu.brand_string'],{encoding:'utf8'}).trim()},configuration:{endpoint:endpoint.origin,temperature:0,seed:42,num_ctx:4096,num_predict:240,timeoutMs:60000,thinking:false,stream:false,oneResidentModel:true,repairRetryFallback:false},planned:{perModel:{warmup:1,primary:corpus.cases.length,repeats:corpus.repeatIDs.length,cancellationProbe:1},voiceSlots:['en-US female','en-US male','en-GB female','en-GB male']},independentReview:'owner-deferred',qualification:'not_qualified'};
await writeFile(path.join(out,'freeze.json'),JSON.stringify(freeze,null,2)+'\n',{flag:'wx',mode:0o600});await writeFile(path.join(out,'inputs.json'),JSON.stringify(Object.fromEntries(prepared),null,2)+'\n',{flag:'wx',mode:0o600});await writeFile(path.join(out,'voices.json'),JSON.stringify(inventory,null,2)+'\n',{flag:'wx',mode:0o600});
const records=[],voiceRuns=[],cancelRuns=[],residency=[];
async function request(model,row,phase){
 const p=prepared.get(row.id),record={model:model.tag,id:row.id,phase,modelCalled:false},start=performance.now();
 if(p.kind==='no_call'){record.status='no_call';record.reason=p.reason;}
 else{record.modelCalled=true;const body={model:model.tag,messages:[{role:'system',content:p.instructions},{role:'user',content:JSON.stringify(p.input)}],format:p.schema,think:false,stream:false,keep_alive:'2m',options:{temperature:0,seed:42,num_ctx:4096,num_predict:240}};record.requestSHA256=sha(JSON.stringify(p));record.envelopeSHA256=sha(JSON.stringify(body));
  try{record.raw=await api('/api/chat',body);if(record.raw.error||!record.raw.done||record.raw.done_reason==='length')throw Error(record.raw.error??'Incomplete/token-limited response');record.output=JSON.parse(record.raw.message.content);record.errors=validateQuestion(record.output,p);record.status=record.errors.length?'invalid':'ok';}
  catch(error){record.status=error.name==='TimeoutError'?'timeout':'error';record.error=String(error.message).slice(0,1000);}
 }
 record.wallMs=performance.now()-start;records.push(record);await appendFile(path.join(out,'records.jsonl'),JSON.stringify(record)+'\n',{mode:0o600});console.log(`${model.tag} ${phase} ${row.id}: ${record.status} ${Math.round(record.wallMs)}ms`);return record;
}
for(const model of models){
 for(const loaded of (await api('/api/ps')).models??[]){if(!models.some(m=>m.tag===loaded.name))throw Error('Unexpected resident on dedicated study server');await api('/api/generate',{model:loaded.name,stream:false,keep_alive:0});}
 const warmup=await request(model,corpus.cases.find(c=>c.id===corpus.warmupID),'cold_warmup');residency.push({model:model.tag,afterWarmup:await api('/api/ps')});
 for(const row of corpus.cases)await request(model,row,'primary');
 for(const id of corpus.repeatIDs)await request(model,corpus.cases.find(c=>c.id===id),'repeat');
 const start=performance.now(),signal=AbortSignal.timeout(25),p=prepared.get('cv-project');let cancelled=false,error;
 try{await api('/api/chat',{model:model.tag,messages:[{role:'system',content:p.instructions},{role:'user',content:JSON.stringify(p.input)}],format:p.schema,think:false,stream:false,keep_alive:'2m',options:{temperature:0,num_predict:240,num_ctx:4096}},signal);}catch(e){cancelled=signal.aborted;error=String(e.message);}
 cancelRuns.push({model:model.tag,clientAbortObserved:cancelled,wallMs:performance.now()-start,error,scope:'HTTP client cancellation only; no claim GPU work ceased'});
 await api('/api/generate',{model:model.tag,stream:false,keep_alive:0});
}
const voiceSlots=[['en-US',2],['en-US',1],['en-GB',2],['en-GB',1]];
const selected=voiceSlots.map(([locale,gender])=>({locale,gender,voice:voices.filter(v=>v.language===locale&&v.gender===gender).sort((a,b)=>{const preferred=locale==='en-GB'?(gender===2?'Serena':'Daniel'):(gender===2?'Samantha':'Alex');return Number(b.name===preferred)-Number(a.name===preferred)||a.quality-b.quality||a.id.localeCompare(b.id);})[0]}));
const fixedText='You mentioned a dashboard project. Which design decision did you make, and what trade-off did you consider?';
for(const slot of selected){
 if(!slot.voice){voiceRuns.push({locale:slot.locale,gender:slot.gender,status:'unavailable'});continue;}
 for(let repeat=0;repeat<2;repeat++){
  const output=path.join(path.resolve(out),`voice-${slot.locale}-${slot.gender}-${repeat}.caf`),result=await native({voiceID:slot.voice.id,mode:'render',text:fixedText,output});
  const record={locale:slot.locale,gender:slot.gender,voice:slot.voice,repeat,...result};try{await chmod(output,0o600);record.audioSHA256=sha(await readFile(output));record.audioFile=path.basename(output);}catch{}voiceRuns.push(record);console.log(`voice ${slot.locale} ${slot.gender} ${repeat}: ${result.status}`);
 }
}
const defaultVoice=selected.find(s=>s.locale==='en-GB'&&s.gender===2)?.voice;
if(defaultVoice){
 for(const mode of ['play','cancel']){const result=await native({voiceID:defaultVoice.id,mode:'play',text:fixedText,...(mode==='cancel'?{stopAfterMs:200}:{})});voiceRuns.push({phase:mode,voice:defaultVoice,...result});console.log('voice '+mode+': '+result.status);}
 const generated=records.find(r=>r.phase==='primary'&&r.status==='ok'&&r.id==='cv-project');
 if(generated){const output=path.join(path.resolve(out),'generated-question.caf'),result=await native({voiceID:defaultVoice.id,mode:'render',text:generated.output.question,output});const entry={phase:'model_question_to_voice',model:generated.model,questionSHA256:sha(generated.output.question),voice:defaultVoice,...result};try{await chmod(output,0o600);entry.audioSHA256=sha(await readFile(output));entry.audioFile=path.basename(output);}catch{}voiceRuns.push(entry);}
 voiceRuns.push({phase:'missing_voice',expected:'refused',...await native({voiceID:'invalid-study-voice',mode:'play',text:fixedText})});
}
const modelsSummary=models.map(m=>{const primary=records.filter(r=>r.model===m.tag&&r.phase==='primary'),calls=primary.filter(r=>r.modelCalled),lat=calls.map(r=>r.wallMs).sort((a,b)=>a-b);return {tag:m.tag,planned:corpus.cases.length,primaryCalls:calls.length,valid:calls.filter(r=>r.status==='ok').length,invalid:calls.filter(r=>r.status==='invalid').length,errors:calls.filter(r=>['error','timeout'].includes(r.status)).length,noCall:primary.filter(r=>r.status==='no_call').length,wallMs:{median:lat.length%2?lat[Math.floor(lat.length/2)]:(lat[lat.length/2-1]+lat[lat.length/2])/2,max:lat.at(-1)},repeats:records.filter(r=>r.model===m.tag&&r.phase==='repeat').map(r=>({id:r.id,status:r.status,sameOutput:JSON.stringify(r.output)===JSON.stringify(primary.find(p=>p.id===r.id)?.output)}))};});
await writeFile(path.join(out,'voice-runs.json'),JSON.stringify(voiceRuns,null,2)+'\n',{mode:0o600});
const report={completedAt:new Date().toISOString(),status:'completed_not_qualified',productionIntegrated:false,qualification:'not_qualified',freeze,models:modelsSummary,residency,cancellation:cancelRuns,voiceSelection:selected,voiceRuns,semanticReview:'Author review pending; schema/quote validity is not semantic correctness',recordsSHA256:sha(await readFile(path.join(out,'records.jsonl'))),notRun:['Real candidate microphone and speech recognition','Full 15-minute guided session or shipping UI','Arabic-accented English / Arabic interview','Independent semantic/content/feedback review','Human naturalness/intelligibility and hardware audible timing','Online research, automatic grading, grammar/delivery scoring']};
await writeFile(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx',mode:0o600});console.log('Evidence: '+path.join(out,'report.json'));
