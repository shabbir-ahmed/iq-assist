// Saved-ASR extraction regression only. No references enter recognition or production inference.
import {readFile,writeFile,mkdir,mkdtemp,rm} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import {QuestionTurns} from '../src/questions.ts';
import {scoreContextRow} from './context-asr-score.mjs';
const args=process.argv.slice(2),option=(n,f)=>{const i=args.indexOf(n);return i<0?f:args[i+1];};
const input=option('--input');if(!input)throw Error('Provide --input saved/report.json');
const ref=option('--baseline-ref');if(!/^[a-f0-9]{40}$/.test(ref??''))throw Error('Provide a full baseline commit.');
const hash=b=>createHash('sha256').update(b).digest('hex'),bytes=await readFile(input),recording=JSON.parse(bytes);
const temp=await mkdtemp(path.join(tmpdir(),'iqa-followup-baseline-'));
try{
 const baselineSourceSHA256={};
 for(const file of ['questions.ts','prompt-context.ts','recognition.ts','transcript.ts']){const b=execFileSync('git',['show',`${ref}:src/${file}`]);await writeFile(path.join(temp,file),b);baselineSourceSHA256[file]=hash(b);}
 const {QuestionTurns:Baseline}=await import(pathToFileURL(path.join(temp,'questions.ts')).href);
 const run=(Engine,row)=>{
  const q=new Engine();q.reset(1,true);q.observeAudio(0,.02);
  for(const p of row.state?.transcript?.segments??[])if(p.final)q.observeSegment(p);
  const end=Math.max(0,...(row.state?.transcript?.segments??[]).map(p=>p.endMs));q.observeAudio(end+4000,0);q.observeAudio(end+4500,0);
  const before=q.snapshot(),score=scoreContextRow({...row,events:[],state:{...row.state,questions:before}});
  const review=before.followUpReview;
  let captured;
  if(review){captured=q.captureFollowUpReview(review.id);if(captured.text!==review.text||captured.status!=='provisional'||captured.capturedBy!=='manual')throw Error('Review acceptance changed wording or certainty');
   const reconstructed=captured.sourceSlices.map(s=>captured.sourceSegments.find(p=>p.id===s.sourceId).text.slice(s.startOffset,s.endOffset)).join(' ');if(reconstructed!==captured.text)throw Error('Manual source integrity failed');}
  return {automaticCards:before.cards,review:review??null,automaticTargetScore:score,explicitRecovery:captured??null};
 };
 const rows=recording.rows.map(row=>({id:row.id,mode:row.mode,kind:row.kind,inputError:row.error??null,baseline:row.error?null:run(Baseline,row),current:row.error?null:run(QuestionTurns,row)}));
 const summary=key=>({trials:rows.length,inputErrors:rows.filter(r=>r.inputError).length,questionTrials:rows.filter(r=>r.kind==='question').length,automaticMatchingQuestions:rows.filter(r=>r.kind==='question'&&r[key]?.automaticTargetScore.matchingCardIds?.length).length,statementControls:rows.filter(r=>r.kind==='statement').length,statementContamination:rows.filter(r=>r.kind==='statement'&&r[key]?.automaticTargetScore.attributedStatementContamination).length,reviewHints:rows.filter(r=>r[key]?.review).length,explicitRecoveries:rows.filter(r=>r[key]?.explicitRecovery).length});
 const report={schemaVersion:1,inputReportSHA256:hash(bytes),baselineRef:ref,baselineSourceSHA256,currentSourceSHA256:Object.fromEntries(await Promise.all(['src/questions.ts','src/prompt-context.ts'].map(async f=>[f,hash(await readFile(f))]))),scope:'Reviewed saved finalized ASR chunks with simulated final quiet; source recovery/automatic-card regression only. Not live event/RMS replay, independent accuracy or UI latency.',summary:{baseline:summary('baseline'),current:summary('current')},rows};
 const out=path.resolve(option('--out','qualification/local/punctuation-followups/replay'));await mkdir(out,{recursive:true});
 await writeFile(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n',{mode:0o600});console.log(JSON.stringify(report.summary));console.log('Evidence: '+out);
}finally{await rm(temp,{recursive:true,force:true});}
