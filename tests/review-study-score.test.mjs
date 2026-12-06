import test from 'node:test';
import assert from 'node:assert/strict';
import {scoreReviewStudy,summarizeReviewStudy} from '../scripts/review-study-score.mjs';
const s={id:'source',text:'Describe a project. Your role is. I was the architect.',startMs:0,endMs:3000,final:true};
const slice=(start,end)=>({text:s.text.slice(start,end),sourceSegments:[s],sourceSlices:[{sourceId:s.id,startOffset:start,endOffset:end}]});
const words=['Describe','a','project','Your','role','is','I','was','the','architect'].map((text,i)=>({id:String(i),text}));
function row(kind='question') {
 const review={id:'review:1:1',...slice(20,33)},anchor={id:'1:1',...slice(0,19),capturedBy:'automatic',status:'ready',warnings:[]};
 return {id:'sample',reference:{kind,target:{text:'Your role is.',words:words.slice(3,6)},referenceWords:words,latencyAnchorPattern:'your role is'},state:{transcript:{segments:[s]},questions:{cards:[anchor]}},events:[],reviewTrace:[{timeMs:10,review}],interaction:{beforeReview:review,beforeCards:[anchor],action:'clicked'},deadlineBrowserMs:100};
}
test('post-reply acceptance must preserve exactly the displayed source slices',()=>{
 const r=row(),review=r.interaction.beforeReview;r.state.questions.cards.push({id:'1:2',...review,capturedBy:'manual',status:'provisional',warnings:['Intent uncertain']});r.state.questions.cards[1].id='1:2';
 const score=scoreReviewStudy(r);assert.equal(score.reviewOpportunity,true);assert.equal(score.manualTargetCapture,true);assert.equal(score.scriptedCaptureSucceeded,true);assert.equal(score.automaticTargetMatch,false);
});
test('transient control hints count even after withdrawal and without an action',()=>{
 const r=row('statement');r.interaction={beforeReview:null,beforeCards:r.state.questions.cards,action:'no-review'};
 const score=scoreReviewStudy(r);assert.equal(score.reviewOpportunity,true);assert.equal(score.reviewAtAction,false);assert.equal(score.reviewNotRetainedAtAction,true);assert.equal(score.manualTargetCapture,false);
 const summary=summarizeReviewStudy([{...r,reviewScore:score}]);assert.equal(summary.falseReviewOpportunities,1);assert.equal(summary.falseReviewsAtAction,0);
});
test('an incidental preceding hint is not a false hint on an unrelated target',()=>{
 const r=row('statement');r.reviewTrace=[{review:{id:'other',...slice(0,19)}}];r.interaction={beforeReview:null,beforeCards:r.state.questions.cards,action:'no-review'};
 assert.equal(scoreReviewStudy(r).reviewOpportunity,false);
});
test('source substitution during acceptance fails rather than counting a recovery',()=>{
 const r=row();r.state.questions.cards.push({id:'1:2',...slice(34,s.text.length),capturedBy:'manual',status:'provisional',warnings:[]});assert.throws(()=>scoreReviewStudy(r),/bind exactly/);
});
test('failed planned control trials remain uncertain in denominators',()=>{
 const summary=summarizeReviewStudy([{reference:{kind:'statement'},error:'missing audio'}]);assert.equal(summary.controlTrials,1);assert.equal(summary.uncertainOrErrorControls,1);assert.equal(summary.trialErrors,1);
});
test('a retained hint with a disabled or stale DOM action is not available recovery',()=>{
 const r=row();r.interaction.action='unavailable-or-stale-dom';
 const score=scoreReviewStudy(r);assert.equal(score.reviewOpportunity,true);assert.equal(score.reviewAtAction,false);assert.equal(score.manualTargetCapture,false);
});
