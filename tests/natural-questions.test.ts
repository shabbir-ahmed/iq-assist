import {test} from 'node:test';
import assert from 'node:assert/strict';
import {QuestionTurns,questionLike,complete} from '../src/questions';
import type {TranscriptSegment} from '../src/transcript';
const source=(text:string,index=0,final=true):TranscriptSegment=>({id:`natural-${index}`,text,startMs:index*500,endMs:(index+1)*500,final});
function collect(pieces:string[]){const q=new QuestionTurns();q.reset(1,true);q.observeAudio(0,.02);pieces.forEach((text,i)=>q.observeSegment(source(text,i)));q.observeAudio(pieces.length*500+4000,0);q.observeAudio(pieces.length*500+4500,0);return q;}
function assertSources(q:QuestionTurns){for(const card of q.snapshot().cards)assert.equal(card.text,card.sourceSlices.map(slice=>card.sourceSegments.find(s=>s.id===slice.sourceId)!.text.slice(slice.startOffset,slice.endOffset)).join(' '));}
const missed=[
 ["I mean, do you think the fact that it's going to be sold internationally",'will have','a bearing on how we','design it','at','all?'],
 ['I mean, do','you think',"the fact that it's going to be sold internationally will have a bearing on how",'we','design it at','all?'],
 ['But selling','price is, is that','wholesale or','retail?'],
 ['But selling','price is is that','wholesale or','retail?'],
];
test('the actual benchmark final chunks form one complete unchanged question',()=>{for(const parts of missed){const q=collect(parts);assert.deepEqual(q.snapshot().cards.map(c=>c.text),[parts.join(' ')]);assertSources(q);}});
test('discourse lead-ins and bounded nominal topics identify direct requests',()=>{for(const text of [
 'I mean, do you think this will work?', 'Um, well, I mean, how would you test this?',
 'But selling price is, is that wholesale or retail?', 'But selling price is is that wholesale or retail?',
 'Regarding the cache, could you explain the timeout?', 'And about the queue, what is the maximum size?',
 'The timeout — is it at most 1.5 seconds?',
])assert.equal(questionLike(text),true,text);});
test('answers and reported or embedded questions are not direct questions',()=>{for(const text of [
 'I mean, I think it will work.', 'But selling price is wholesale.',
 'I mean what you said.', 'But what we need is a larger cache.',
 'We asked, is that wholesale or retail?', 'The interviewer asked, can you explain the timeout?',
 'The question was: can you use Redis?', 'I remember, do you use Redis?',
 'My answer is that we use a queue.', 'But I asked whether it was wholesale or retail.',
]){assert.equal(questionLike(text),false,text);assert.equal(collect([text]).snapshot().cards.length,0,text);}});
test('stripping a lead-in for classification does not complete an abandoned request',()=>{for(const text of ['I mean, do you have?', 'But could you...?', 'I mean, tell me about your', 'But selling price is, is that the']){assert.equal(complete(text),false,text);assert.equal(collect([text]).snapshot().cards.length,0,text);}});
test('prefixed answers terminate questions instead of leaking into them',()=>{const q=collect(['What is the maximum size?', 'I mean, we use at most 100 MB.', 'But I would not use Redis.']);assert.deepEqual(q.snapshot().cards.map(c=>c.text),['What is the maximum size?']);assertSources(q);});
test('a topical restart is a separate question rather than a contrastive continuation',()=>{const q=collect(['Where were you born?','But selling price is, is that wholesale or retail?','I think that is retail.']);assert.deepEqual(q.snapshot().cards.map(c=>c.text),['Where were you born?','But selling price is, is that wholesale or retail?']);assertSources(q);});
test('a prefixed multipart constraint and its negative wording remain source-linked',()=>{const q=collect(['Describe the cache.', 'And explain your role.', 'I mean, use at most 100 MB and do not use Redis.', 'I built a service.']);assert.deepEqual(q.snapshot().cards.map(c=>c.text),['Describe the cache. And explain your role. I mean, use at most 100 MB and do not use Redis.']);assertSources(q);});
test('tentative prefixed questions stay tentative and Stop rejects late publication',()=>{const q=new QuestionTurns();q.reset(1,true);q.observeAudio(0,.02);q.observeSegment(source('I mean, do you think this will work?',0,false));q.observeAudio(5000,0);assert.equal(q.snapshot().cards.length,0);const manual=q.captureNow()!;assert.equal(manual.status,'provisional');q.stop();q.observeSegment(source('I mean, do you think this will work?',0,true));assert.deepEqual(q.snapshot().cards,[manual]);});

test('narrative temporal lead-ins do not become questions after discourse normalization',()=>{
 for(const text of ['And when the service recovers, I retry the request.','But where the database runs is not relevant.']){assert.equal(questionLike(text),false);assert.equal(collect([text]).snapshot().cards.length,0);}
 for(const text of ['And when did the service recover?','But where exactly does the database run?'])assert.equal(questionLike(text),true);
});

test('prefixed nonreferential requests and modal constraints stay in one multipart card',()=>{
 const parts=['Design a cache.','And compare latency and throughput.','But you may not use an external database.','I built a service.'];const q=collect(parts);assert.deepEqual(q.snapshot().cards.map(c=>c.text),[parts.slice(0,3).join(' ')]);assertSources(q);
});
test('a narrative connective cannot contaminate a finished question',()=>{
 const q=collect(['Describe a cache.','And when the service recovers, I retry the request.']);assert.deepEqual(q.snapshot().cards.map(c=>c.text),['Describe a cache.']);assertSources(q);
});

test('legacy one-word WH follow-ups survive the conservative temporal filter',()=>{
 for(const text of ['When?','Where?','Why?','I mean, when?']){const q=collect([text]);assert.deepEqual(q.snapshot().cards.map(c=>c.text),[text]);assertSources(q);}
});

test('explicit topic-switch markers retain their boundary after normalization',()=>{
 const q=collect(['Describe a cache.','Next question: explain your role.','I built a service.']);assert.deepEqual(q.snapshot().cards.map(c=>c.text),['Describe a cache.','Next question: explain your role.']);assertSources(q);
});
