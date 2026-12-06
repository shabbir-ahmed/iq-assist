// Evaluation-only review lifecycle/capture attribution. Labels never enter app inference.
import {alignTarget,verifyCardSources,scoreContextRow} from './context-asr-score.mjs';
export function installReviewTrace() {
 window.__reviewStudy?.dispose();
 const records=[];let signature='',overflow=false;
 const observe=state=>{
  const review=state.questions?.followUpReview??null;
  const next=JSON.stringify([review?.id,review?.text,state.questions?.canCaptureFollowUp]);
  if(next===signature)return;signature=next;
  if(records.length>=1000){overflow=true;return;}
  records.push({timeMs:performance.now(),review:review?JSON.parse(JSON.stringify(review)):null,canCapture:state.questions?.canCaptureFollowUp===true});
 };
 const unsubscribe=window.capture.subscribe(observe);void window.capture.getState().then(observe);
 window.__reviewStudy={records,get overflow(){return overflow;},dispose(){unsubscribe();}};
}
export async function acceptDisplayedReview(desktop) {
 const before=await desktop.evaluate('window.capture.getState()'),review=before.questions?.followUpReview;
 const result={beforeReview:review??null,beforeCards:before.questions?.cards??[],action:'no-review'};
 if(!review)return result;
 const dom=await desktop.evaluate('({text:document.querySelector("[data-testid=follow-up-review-text]")?.textContent,enabled:!!document.querySelector("[data-testid=capture-follow-up]")&&!document.querySelector("[data-testid=capture-follow-up]").disabled})');
 result.dom=dom;
 if(!dom.enabled||dom.text!==review.text){result.action='unavailable-or-stale-dom';return result;}
 await desktop.evaluate('document.querySelector("[data-testid=capture-follow-up]").click()');result.action='clicked';return result;
}
const covers=(value,token)=>value?.sourceSlices?.some(s=>s.sourceId===token.sourceId&&s.startOffset<token.endOffset&&token.startOffset<s.endOffset);
const fraction=(value,tokens)=>tokens.length?tokens.filter(t=>covers(value,t)).length/tokens.length:0;
const sameSlices=(a,b)=>a?.text===b?.text&&JSON.stringify(a?.sourceSlices)===JSON.stringify(b?.sourceSlices);
export function scoreReviewStudy(row) {
 if(row.error||!row.state)return {error:row.error??'missing-state'};
 if(row.reviewTraceOverflow)throw Error('Review trace overflow; opportunity coverage is incomplete');
 const segments=row.state.transcript.segments.filter(p=>p.final),cards=row.state.questions.cards,c=row.reference;
 const reviews=(row.reviewTrace??[]).map(e=>e.review).filter(Boolean);
 verifyCardSources(cards,segments);verifyCardSources(reviews,segments);
 const alignment=alignTarget(c.referenceWords,c.target.words.map(w=>w.id),segments),strong=alignment.attribution==='strong';
 const relevant=reviews.filter(r=>fraction(r,alignment.tokens)>=.5);
 const before=row.interaction?.beforeReview;
 const atAction=row.interaction?.action==='clicked'&&!!before&&fraction(before,alignment.tokens)>=.5;
 const beforeIds=new Set((row.interaction?.beforeCards??[]).map(x=>x.id));
 const newManual=cards.filter(card=>card.capturedBy==='manual'&&!beforeIds.has(card.id));
 const accepted=newManual.find(card=>sameSlices(card,before));
 if(newManual.length&&(!accepted||newManual.length!==1))throw Error('Capture did not bind exactly to the displayed review source');
 if(accepted&&accepted.status!=='provisional')throw Error('Accepted review lost provisional status');
 const automatic=scoreContextRow({...row,state:{...row.state,questions:{...row.state.questions,cards:cards.filter(x=>x.capturedBy==='automatic')}}});
 return {sourceIntegrity:true,alignment,strongAttribution:strong,reviewOpportunity:strong&&relevant.length>0,possibleReviewOpportunity:relevant.length>0,reviewAtAction:strong&&atAction,possibleReviewAtAction:atAction,scriptedCaptureSucceeded:!!accepted,manualTargetCapture:strong&&!!accepted&&fraction(accepted,alignment.tokens)>=.5,manualOtherSourceCapture:strong&&!!accepted&&fraction(accepted,alignment.tokens)<.5,unverifiedCapture:!!accepted&&!strong,automaticTargetMatch:automatic.matchingCardIds.length>0,automaticTargetContamination:automatic.attributedStatementContamination,acceptedCardId:accepted?.id??null,reviewNotRetainedAtAction:strong&&relevant.length>0&&!atAction};
}
export function summarizeReviewStudy(rows) {
 const prompts=rows.filter(r=>r.reference.kind==='question'),controls=rows.filter(r=>r.reference.kind==='statement');
 const count=(xs,key)=>xs.filter(x=>x.reviewScore?.[key]).length;
 return {trials:rows.length,trialErrors:rows.filter(r=>r.error||r.reviewScore?.error).length,promptTrials:prompts.length,promptReviewOpportunities:count(prompts,'reviewOpportunity'),promptReviewAtAction:count(prompts,'reviewAtAction'),promptManualTargetCaptures:count(prompts,'manualTargetCapture'),promptOtherSourceCaptures:count(prompts,'manualOtherSourceCapture'),promptAutomaticMatches:count(prompts,'automaticTargetMatch'),promptRecoveredByEither:prompts.filter(x=>x.reviewScore?.automaticTargetMatch||x.reviewScore?.manualTargetCapture).length,controlTrials:controls.length,falseReviewOpportunities:count(controls,'reviewOpportunity'),falseReviewsAtAction:count(controls,'reviewAtAction'),scriptedControlTargetCaptures:count(controls,'manualTargetCapture'),automaticControlContamination:count(controls,'automaticTargetContamination'),uncertainOrErrorControls:controls.filter(r=>r.error||!r.reviewScore?.strongAttribution).length,sourceIntegrityUnverified:rows.filter(r=>!r.reviewScore?.sourceIntegrity).length};
}
