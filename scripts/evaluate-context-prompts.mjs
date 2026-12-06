// Evaluation only: source intent labels and reference text never enter production inference.
import { readFile, writeFile, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { QuestionTurns } from '../src/questions.ts';
const args=process.argv.slice(2), option=(name,fallback)=>{const i=args.indexOf(name);return i<0?fallback:args[i+1];};
const hash=b=>createHash('sha256').update(b).digest('hex');
const input=option('--manifest','tests/fixtures/context-human.json');
const bytes=await readFile(input), manifest=JSON.parse(bytes);
const ref=option('--baseline-ref');
if(!/^[a-f0-9]{40}$/.test(ref??''))throw Error('Provide a full --baseline-ref commit.');
const sources=Object.fromEntries(await Promise.all(Object.keys(manifest.selection.frozenSourceSHA256).map(async f=>[f,hash(await readFile(f))])));
const frozen=JSON.stringify(sources)===JSON.stringify(manifest.selection.frozenSourceSHA256);
if(!frozen && !args.includes('--allow-post-freeze-regression'))throw Error('Source changed after selection; use new independent cases or explicitly label a post-freeze regression.');
const temp=await mkdtemp(path.join(tmpdir(),'iqa-context-baseline-'));
try {
 const baselineHashes={};
 for(const name of ['questions.ts','recognition.ts','transcript.ts']){
  const content=execFileSync('git',['show',`${ref}:src/${name}`]);
  await writeFile(path.join(temp,name),content);baselineHashes[name]=hash(content);
 }
 const {QuestionTurns:Baseline}=await import(pathToFileURL(path.join(temp,'questions.ts')).href);
 const run=(Engine,c)=>{
  const q=new Engine();q.reset(1,true);q.observeAudio(0,.02);
  const parts=[...c.context,c.target],origin=parts[0].startMs;
  for(const p of parts)q.observeSegment({id:p.id,text:p.text,startMs:p.startMs-origin,endMs:p.endMs-origin,final:true});
  const end=c.target.endMs-origin;q.observeAudio(end+4000,0);q.observeAudio(end+4500,0);
  const cards=q.snapshot().cards;
  for(const card of cards){const raw=card.sourceSlices.map(s=>card.sourceSegments.find(p=>p.id===s.sourceId).text.slice(s.startOffset,s.endOffset)).join(' ');if(raw!==card.text)throw Error('Source wording was changed');}
  const targetCards=cards.filter(card=>card.sourceSlices.some(s=>s.sourceId===c.target.id));
  return {targetCards, detected:targetCards.length>0, contextual:targetCards.some(card=>card.promptContext), provisional:targetCards.some(card=>card.status==='provisional')};
 };
 const rows=manifest.cases.map(c=>({id:c.id,label:c.label,target:c.target.text,context:c.context.map(x=>x.text),baseline:run(Baseline,c),current:run(QuestionTurns,c)}));
 const summarize=key=>({questionTargets:rows.filter(r=>r.label==='question').length,questionTargetsDetected:rows.filter(r=>r.label==='question'&&r[key].detected).length,statementControls:rows.filter(r=>r.label==='statement').length,statementControlsWithCards:rows.filter(r=>r.label==='statement'&&r[key].detected).length,contextualTargets:rows.filter(r=>r[key].contextual).length});
 const report={schemaVersion:1,manifestSHA256:hash(bytes),baselineRef:ref,baselineSourceSHA256:baselineHashes,currentSourceSHA256:sources,evaluationRole:frozen?'matches-recorded-source-freeze':'post-freeze-regression',scope:manifest.protocol,summary:{baseline:summarize('baseline'),current:summarize('current')},rows};
 const out=path.resolve(option('--out','qualification/local/context-prompts/annotated-text'));
 await mkdir(out,{recursive:true});await writeFile(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n',{mode:0o600});console.log(JSON.stringify(report.summary));console.log('Evidence: '+out);
} finally {await rm(temp,{recursive:true,force:true});}
