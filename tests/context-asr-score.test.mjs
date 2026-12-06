import test from 'node:test';
import assert from 'node:assert/strict';
import {alignTarget,scoreContextRow,summarizeContextRows,verifyCardSources} from '../scripts/context-asr-score.mjs';
const reference=['Describe','a','project','I','built','an','API','Your','role'].map((text,i)=>({id:String(i),text}));
const source=(text,id='s')=>({id,text,final:true,startMs:0,endMs:1000});
const card=(s,start,end,id='1:1')=>({id,text:s.text.slice(start,end),sourceSegments:[s],sourceSlices:[{sourceId:s.id,startOffset:start,endOffset:end}],status:'ready',capturedBy:'automatic',warnings:[]});
test('full-exchange alignment selects target source offsets and punctuation, excluding preceding question/answer',()=>{
 const s=source('Describe a project. I built an API. Your role?');
 const a=alignTarget(reference,['7','8'],[s]);assert.equal(a.text,'your role');assert.equal(a.attribution,'strong');assert.equal(a.terminalQuestionMark,true);
 assert.equal(a.tokens.map(t=>s.text.slice(t.startOffset,t.endOffset)).join(' '),'Your role');
});
test('deleted target words stay unattributable instead of borrowing a preceding question',()=>{
 const a=alignTarget(reference,['7','8'],[source('Describe a project. I built an API.')]);assert.equal(a.attribution,'unattributable');assert.equal(a.terminalQuestionMark,null);
});
test('an unrelated recognized target span is uncertain and cannot establish absence of false cards',()=>{
 const r=[{id:'a',text:'Replace'},{id:'b',text:'the'},{id:'c',text:'batteries'}];
 const a=alignTarget(r,['a','b','c'],[source('Investigate this service.')]);assert.notEqual(a.attribution,'strong');
});
const controlRow=()=>{
 const s=source('Describe a project. We use distributed services.');
 const words=['Describe','a','project','We','use','distributed','services'].map((text,i)=>({id:String(i),text}));
 return {id:'control',mode:'accurate',reference:{kind:'statement',target:{text:'We use distributed services.',words:words.slice(3)},referenceWords:words,latencyAnchorPattern:'use distributed services'},state:{transcript:{segments:[s]},questions:{cards:[card(s,0,19)]}},events:[],deadlineBrowserMs:10000};
};
test('a legitimate preceding question card does not contaminate a statement control',()=>{
 const row=controlRow(),score=scoreContextRow(row);assert.equal(score.possibleStatementContamination,false);assert.equal(score.attributedStatementContamination,false);assert.equal(score.sourceIntegrity,true);
});
test('a broad card absorbing a later statement is counted through source offsets',()=>{
 const row=controlRow(),s=row.state.transcript.segments[0];row.state.questions.cards=[card(s,0,s.text.length)];
 const score=scoreContextRow(row);assert.equal(score.attributedStatementContamination,true);assert.equal(score.targetCards[0].coverage,1);
});
test('malformed or altered slices and unmarked contextual cards fail integrity checks',()=>{
 const s=source('Your role?'),c=card(s,0,s.text.length);c.text='Your job?';assert.throws(()=>verifyCardSources([c],[s]));
 const d=card(s,0,s.text.length);d.promptContext={anchorCardId:'absent',kind:'elliptical'};assert.throws(()=>verifyCardSources([d],[s]));
});
test('failed trials remain in question and uncertain-control denominators with missing latency',()=>{
 const rows=[{id:'q',reference:{kind:'question'},error:'focus failure',score:{error:'focus failure'}},{id:'s',reference:{kind:'statement'},error:'focus failure',score:{error:'focus failure'}}];
 const s=summarizeContextRows(rows);assert.equal(s.questionTrials,1);assert.equal(s.statementControls,1);assert.equal(s.uncertainControlAttribution,1);assert.equal(s.trialErrors,2);assert.equal(s.timing.domAvailable.card.missing,1);
});
