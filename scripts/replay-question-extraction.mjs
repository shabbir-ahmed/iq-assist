// Evaluation only: replay identical stored finalized ASR chunks through two turn engines.
import {execFileSync} from 'node:child_process';
import {readFile,writeFile,mkdir,mkdtemp,rm} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import {QuestionTurns} from '../src/questions.ts';
import {matchesReference} from '../src/speech-benchmark.ts';
const args=process.argv.slice(2),option=(name,fallback)=>{const i=args.indexOf(name);return i<0?fallback:args[i+1];};
const input=option('--input');if(!input)throw Error('Use --input path/to/report.json --baseline-ref COMMIT');
const ref=option('--baseline-ref');if(!ref||!/^[a-f0-9]{40}$/.test(ref))throw Error('Use the full baseline commit hash.');
const bytes=await readFile(input),recording=JSON.parse(bytes),out=path.resolve(option('--out',path.join(path.dirname(input),'extraction-replay'))),hash=b=>createHash('sha256').update(b).digest('hex');
const temporary=await mkdtemp(path.join(tmpdir(),'iqa-extraction-baseline-'));
try{
 const baselineHashes={};
 for(const name of ['questions.ts','recognition.ts','transcript.ts']){const content=execFileSync('git',['show',`${ref}:src/${name}`]);await writeFile(path.join(temporary,name),content);baselineHashes[name]=hash(content);}
 const {QuestionTurns:Baseline}=await import(pathToFileURL(path.join(temporary,'questions.ts')).href);
 const rows=recording.rows.map(row=>{
  const run=Engine=>{const engine=new Engine();engine.reset(1,true);engine.observeAudio(0,.02);
   if(!row.error)for(const segment of row.state?.transcript?.segments??[])if(segment.final)engine.observeSegment(segment);
   const end=Math.max(0,...(row.state?.transcript?.segments??[]).map(s=>s.endMs));engine.observeAudio(end+4000,0);engine.observeAudio(end+4500,0);
   const cards=engine.snapshot().cards;
   for(const card of cards){const text=card.sourceSlices.map(slice=>card.sourceSegments.find(s=>s.id===slice.sourceId).text.slice(slice.startOffset,slice.endOffset)).join(' ');if(text!==card.text)throw Error('Card does not match original source slices');}
   return {cards,matching:!row.error&&cards.some(c=>matchesReference(row.reference,c.text)),falseCards:row.kind==='question'?0:cards.length};
  };
  return {id:row.id,mode:row.mode,condition:row.condition,kind:row.kind,inputError:row.error??null,reference:row.reference.expectedText,recognizedFinals:(row.state?.transcript?.segments??[]).filter(s=>s.final).map(s=>s.text),baseline:run(Baseline),current:run(QuestionTurns)};
 });
 const summarize=key=>{const questions=rows.filter(r=>r.kind==='question'),controls=rows.filter(r=>r.kind!=='question');return {questionTrials:questions.length,independentQuestions:new Set(questions.map(r=>r.id)).size,matchingQuestions:questions.filter(r=>r[key].matching).length,questionTrialsWithCards:questions.filter(r=>r[key].cards.length>0).length,missedQuestions:questions.filter(r=>!r[key].matching).length,nonquestionTrials:controls.length,falseQuestionCards:controls.reduce((n,r)=>n+r[key].falseCards,0),inputErrors:rows.filter(r=>r.inputError).length};};
 const report={schemaVersion:1,baselineRef:ref,baselineSourceSHA256:baselineHashes,currentQuestionSourceSHA256:hash(await readFile('src/questions.ts')),inputReportSHA256:hash(bytes),scope:'Identical stored finalized ASR chunks with a simulated final pause; extraction coverage and source integrity only. No replayed RMS/arrival timeline or UI latency claim.',summary:{baseline:summarize('baseline'),current:summarize('current')},rows};
 await mkdir(out,{recursive:true});await writeFile(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n',{mode:0o600});console.log(JSON.stringify(report.summary));console.log('Extraction replay evidence: '+out);
}finally{await rm(temporary,{recursive:true,force:true});}
