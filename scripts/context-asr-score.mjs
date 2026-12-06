// Evaluation only: align complete exchange references to unchanged ASR, never send labels to inference.
import { checkText, wordErrors } from '../src/fidelity-score.ts';
import { matchesReference, referenceLatency, latencySummary } from '../src/speech-benchmark.ts';
export function hypothesisTokens(segments) {
 return segments.flatMap(s=>[...s.text.matchAll(/[\p{L}\p{N}]+(?:[.'’][\p{L}\p{N}]+)*/gu)].flatMap(m=>checkText(m[0]).split(' ').filter(Boolean).map(text=>({text,sourceId:s.id,startOffset:m.index,endOffset:m.index+m[0].length}))));
}
export function alignTarget(referenceWords, targetIDs, segments) {
 const ref=referenceWords.flatMap(w=>checkText(w.text).split(' ').filter(Boolean).map(text=>({text,id:w.id}))),hyp=hypothesisTokens(segments);
 if(ref.length>2000||hyp.length>2000)throw Error('Alignment input exceeds bounded window');
 const n=ref.length,m=hyp.length,trace=new Uint8Array((n+1)*(m+1));let previous=Array.from({length:m+1},(_,i)=>i);
 for(let j=1;j<=m;j++)trace[j]=2;
 for(let i=1;i<=n;i++){
  const row=[i];trace[i*(m+1)]=1;
  for(let j=1;j<=m;j++){
   const diag=previous[j-1]+Number(ref[i-1].text!==hyp[j-1].text),del=previous[j]+1,ins=row[j-1]+1;
   row[j]=Math.min(diag,del,ins);trace[i*(m+1)+j]=row[j]===diag?0:row[j]===del?1:2;
  }previous=row;
 }
 const pairs=[];let i=n,j=m;
 while(i||j){const t=trace[i*(m+1)+j];if(i&&j&&t===0){pairs.push([--i,--j]);}else if(i&&t===1)i--;else j--;}
 pairs.reverse();const ids=new Set(targetIDs),targetRef=ref.map((r,i)=>ids.has(r.id)?i:-1).filter(i=>i>=0);
 const mapped=pairs.filter(([r])=>ids.has(ref[r].id)),matched=mapped.filter(([r,h])=>ref[r].text===hyp[h].text).length;
 const first=mapped[0]?.[1],last=mapped.at(-1)?.[1];
 const selected=first===undefined?[]:hyp.slice(first,last+1),exactCoverage=targetRef.length?matched/targetRef.length:0;
 const terminal=pairs.find(([r])=>r===targetRef.at(-1));
 const lastToken=terminal?hyp[terminal[1]]:undefined,source=lastToken?segments.find(s=>s.id===lastToken.sourceId):undefined;
 return {tokens:selected,attribution:!selected.length?'unattributable':exactCoverage>=.5?'strong':'uncertain',referenceTokens:targetRef.length,matchedReferenceTokens:matched,exactCoverage,terminalQuestionMark:lastToken? /^\s*\?/.test(source.text.slice(lastToken.endOffset)):null,text:selected.map(t=>t.text).join(' ')};
}
export function verifyCardSources(cards,segments) {
 for(const c of cards){
  const raw=c.sourceSlices.map(s=>{
   const source=c.sourceSegments.find(p=>p.id===s.sourceId),original=segments.find(p=>p.id===s.sourceId);
   if(!source||!original||source.text!==original.text||!source.final||!original.final||!Number.isInteger(s.startOffset)||!Number.isInteger(s.endOffset)||s.startOffset<0||s.endOffset>source.text.length||s.endOffset<=s.startOffset)throw Error('Invalid or unfinalized card source slice');
   return source.text.slice(s.startOffset,s.endOffset);
  }).join(' ');
  if(raw!==c.text)throw Error('Card wording differs from original ASR slices');
  if(c.promptContext){const anchor=cards.find(a=>a.id===c.promptContext.anchorCardId);
   if(c.status!=='provisional'||!c.warnings.some(w=>w.includes('intent is uncertain'))||!anchor||anchor.promptContext||anchor.capturedBy!=='automatic')throw Error('Context card lacks provisional intent warning or direct anchor');}
 }
 return true;
}
const covers=(card,t)=>card.sourceSlices.some(s=>s.sourceId===t.sourceId&&s.startOffset<t.endOffset&&t.startOffset<s.endOffset);
export function scoreContextRow(row) {
 if(row.error||!row.state)return {error:row.error??'Missing final state'};
 const segments=row.state.transcript.segments.filter(s=>s.final),cards=row.state.questions.cards,c=row.reference;
 verifyCardSources(cards,segments);
 const aligned=alignTarget(c.referenceWords,c.target.words.map(w=>w.id),segments);
 const targetCards=cards.map(card=>({card,coverage:aligned.tokens.length?aligned.tokens.filter(t=>covers(card,t)).length/aligned.tokens.length:0})).filter(x=>x.coverage>=.5);
 const targetReference={expectedText:c.target.text,latencyAnchorPattern:c.latencyAnchorPattern};
 const matchingCards=aligned.attribution==='strong'?targetCards.filter(x=>matchesReference(targetReference,x.card.text)):[];
 const contextCards=aligned.attribution==='strong'?targetCards.filter(x=>x.card.promptContext):[];
 const referenceText=c.referenceWords.map(w=>w.text).join(' '),hypothesis=segments.map(s=>s.text).join(' ');
 const timing={};
 for(const surface of ['dom','render']){
  const events=row.events.filter(e=>e.surface===surface),key=surface==='dom'?'domAvailable':'renderOpportunity';
  const visible=e=>surface==='dom'||(e.visible&&e.documentVisible&&e.focused);
  const toObservation=(event,reason)=>event?{valueMs:referenceLatency(event.timeMs,row.clock.renderer.offsetMs,row.clock.originNs,row.clock.native.offsetMs,row.targetEndMs),clockUncertaintyMs:row.clock.renderer.uncertaintyMs+row.clock.native.uncertaintyMs+row.clock.anchorSpreadMs}:{valueMs:null,reason};
  const final=events.find(e=>e.channel==='final'&&visible(e)&&matchesReference(targetReference,alignTarget(c.referenceWords,c.target.words.map(w=>w.id),[{id:'event',text:e.text}]).text));
  timing[key]={final:toObservation(final,'no-matching-target-final')};
  const stable=[];
  for(const {card} of matchingCards){
   const revisions=events.filter(e=>e.channel==='card'&&e.signature.startsWith(card.id+':'));
   const last=revisions.at(-1);
   if(!last||last.text!==card.text||row.deadlineBrowserMs-last.timeMs<1000)continue;
   let first=last;for(let i=revisions.length-2;i>=0&&revisions[i].signature===last.signature;i--)first=revisions[i];
   if(visible(first))stable.push(first);
  }
  stable.sort((a,b)=>a.timeMs-b.timeMs);
  timing[key].card=toObservation(stable[0],'no-matching-stable-target-card');
 }
 return {alignment:aligned,sourceIntegrity:true,wholeExchangeFidelity:wordErrors(checkText(referenceText),checkText(hypothesis)),asrTargetMatches:aligned.attribution==='strong'&&matchesReference(targetReference,aligned.text),targetCards:targetCards.map(x=>({id:x.card.id,text:x.card.text,coverage:x.coverage,promptContext:x.card.promptContext,status:x.card.status})),matchingCardIds:matchingCards.map(x=>x.card.id),contextualCardIds:contextCards.map(x=>x.card.id),possibleStatementContamination:c.kind==='statement'&&targetCards.length>0,attributedStatementContamination:c.kind==='statement'&&aligned.attribution==='strong'&&targetCards.length>0,timing};
}
export function summarizeContextRows(rows) {
 const questions=rows.filter(r=>r.reference.kind==='question'),controls=rows.filter(r=>r.reference.kind==='statement');
 const result={trials:rows.length,independentWindows:new Set(rows.map(r=>r.id)).size,trialErrors:rows.filter(r=>r.error||r.score?.error).length,questionTrials:questions.length,matchingQuestionCards:questions.filter(r=>r.score?.matchingCardIds?.length).length,contextualQuestionCards:questions.filter(r=>r.score?.contextualCardIds?.length).length,statementControls:controls.length,attributedStatementContamination:controls.filter(r=>r.score?.attributedStatementContamination).length,possibleStatementContamination:controls.filter(r=>r.score?.possibleStatementContamination).length,uncertainControlAttribution:controls.filter(r=>r.error||!r.score?.alignment||r.score.alignment.attribution!=='strong').length,questionMarkObserved:questions.filter(r=>r.score?.alignment?.terminalQuestionMark===true).length,questionMarkUnknown:questions.filter(r=>r.score?.alignment?.terminalQuestionMark==null).length,sourceIntegrityUnverified:rows.filter(r=>!r.score?.sourceIntegrity).length,timing:{}};
 for(const surface of ['domAvailable','renderOpportunity'])result.timing[surface]=Object.fromEntries(['final','card'].map(channel=>[channel,latencySummary(questions.map(r=>r.score?.timing?.[surface]?.[channel]??{valueMs:null,reason:'trial-error'}))]));
 return result;
}

export function contextMarkdown(report,attribution) {
 const lines=['# Human context / local ASR validation','',`Execution: **${report.executionStatus}**. App ${report.version}. Release qualification: **not-qualified** (small selected sample; audible word boundaries not independently audited).`,'','Target attribution uses complete-exchange lexical alignment. Uncertain attribution remains in denominators and does not establish zero false cards. Matching is whole-card WER <= 0.55 plus a frozen terminal anchor, not a guarantee of correct wording.','', '| Set / mode | Question matches | Contextual targets | Controls contaminated | Possible controls contaminated | Controls uncertain/error | Trial errors |','|---|---:|---:|---:|---:|---:|---:|'];
 for(const [mode,sets] of Object.entries(report.byMode))for(const [split,s] of Object.entries(sets))lines.push(`| ${split} / ${mode} | ${s.matchingQuestionCards}/${s.questionTrials} | ${s.contextualQuestionCards}/${s.questionTrials} | ${s.attributedStatementContamination}/${s.statementControls} | ${s.possibleStatementContamination}/${s.statementControls} | ${s.uncertainControlAttribution}/${s.statementControls} | ${s.trialErrors} |`);
 lines.push('','## Exploratory question latency','', '| Set / mode | Surface / channel | Observed / eligible | p50 ms | p95 ms | Missing reasons |','|---|---|---:|---:|---:|---|');
 for(const [mode,sets] of Object.entries(report.byMode))for(const [split,s] of Object.entries(sets))for(const [surface,channels] of Object.entries(s.timing))for(const [channel,x] of Object.entries(channels))lines.push(`| ${split} / ${mode} | ${surface} / ${channel} | ${x.observed}/${x.eligible} | ${x.p50Ms===null?'n/a':Math.round(x.p50Ms)} | ${x.p95Ms===null?'n/a':Math.round(x.p95Ms)} | ${JSON.stringify(x.missingReasons)} |`);
 lines.push('','## Raw evidence','',`Manifest SHA256: ${report.manifestSHA256}. Source, prepared audio, production and packaged artifact hashes, source slices, contextual metadata, final/interim state, DOM/render revisions, clock samples and every trial error are retained in report.json. Source integrity unverified trials: ${report.summary.all.sourceIntegrityUnverified}.`,'',report.sourceMetadata?`${report.sourceMetadata.studyScope} Question selection: ${report.sourceMetadata.questionSelection} Control selection: ${report.sourceMetadata.controlSelection} Reference timing: ${report.sourceMetadata.referenceTiming}. Both modes repeat the same windows, not independent conversations. Local playback is not Zoom/Meet/Teams transport; no hardware-paint or release latency claim.`:'Fresh ES2006a windows are purpose/seed selected; regressions are previously reviewed ES2003a/ES2004a examples. Both modes repeat the same windows, not independent conversations. Source intent labels exceed the app’s narrow automatic policy. Region/native-language fields are metadata, not verified accent groups. Headset-mix playback is not Zoom/Meet/Teams transport or a noisy room. No audio was synthesized or corrected; references never enter production inference.','',attribution,`${report.sourceMetadata?.license??'CC BY 4.0'} source attribution and modifications are retained with prepared audio. Corpus terms are separate from the application MIT license.`);
 return lines.join('\n')+'\n';
}
