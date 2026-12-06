import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {QuestionTurns} from "../src/questions";
import type {TranscriptSegment} from "../src/transcript";
const fixture=JSON.parse(readFileSync(new URL('./fixtures/punctuation-followups.json',import.meta.url),'utf8'));
const part=(text:string,startMs=0,endMs=startMs+1000,final=true):TranscriptSegment=>({id:String(startMs),text,startMs,endMs,final});
const setup=()=>{const q=new QuestionTurns();q.reset(1,true);q.observeAudio(0,.02);q.observeSegment(part(fixture.anchor));q.observeSegment(part(fixture.answer,1000));return q;};
const quiet=(q:QuestionTurns,time=6000)=>{q.observeAudio(time,0);q.observeAudio(time+500,0);};
function sources(value:{text:string;sourceSlices:{sourceId:string;startOffset:number;endOffset:number}[];sourceSegments:TranscriptSegment[]}){assert.equal(value.text,value.sourceSlices.map(s=>value.sourceSegments.find(p=>p.id===s.sourceId)!.text.slice(s.startOffset,s.endOffset)).join(' '));}
for(const c of fixture.cases)test(`punctuation policy ${c.id}: ${c.text}`,()=>{
 const q=setup(),first=q.snapshot().cards[0];q.observeSegment(part(c.text,2000));quiet(q);
 const s=q.snapshot();assert.equal(s.cards.length,1,'Uncertain wording must not create an automatic card');assert.deepEqual(s.cards[0],first);
 assert.equal(!!s.followUpReview,c.expectedReview);
 if(s.followUpReview){assert.equal(s.followUpReview.text,c.text);sources(s.followUpReview);assert.match(s.followUpReview.reason,/unfinished statement/);
  const card=q.captureFollowUpReview(s.followUpReview.id)!;assert.equal(card.text,c.text);assert.equal(card.status,'provisional');assert.equal(card.capturedBy,'manual');sources(card);
  assert.equal(q.captureFollowUpReview(s.followUpReview.id)!.id,card.id);assert.equal(q.snapshot().cards.length,2);
 }
});
test('a reply cannot replace saved review wording when explicitly captured later',()=>{
 const q=setup();q.observeSegment(part('Your role is.',2000));q.observeSegment(part('I was the architect.',3000));quiet(q,8000);
 const review=q.snapshot().followUpReview!;assert.equal(review.text,'Your role is.');
 const card=q.captureFollowUpReview(review.id)!;assert.equal(card.text,'Your role is.');assert.equal(q.snapshot().followUpReview,undefined);sources(card);
});
test('quiet settling, drafts and unhealthy clocks do not publish review early',()=>{
 const q=setup();q.observeAudio(3000,.02);q.observeSegment(part('Your role is.',2000,3000,false));quiet(q,8000);assert.equal(q.snapshot().followUpReview,undefined);
 q.observeSegment(part('Your role is.',2000,3000,true));assert.ok(q.snapshot().followUpReview);
 const stalled=setup();stalled.observeAudio(3000,.02);stalled.observeSegment(part('Your role is.',2000));stalled.observeAudio(7000,0,true);assert.equal(stalled.snapshot().followUpReview,undefined);stalled.observeAudio(7500,0);assert.ok(stalled.snapshot().followUpReview);
 const early=setup();early.observeAudio(3000,.02);early.observeSegment(part('Your role is.',2000));early.observeAudio(4700,0);assert.equal(early.snapshot().followUpReview,undefined);early.observeAudio(4800,0);assert.ok(early.snapshot().followUpReview);
});
test('an unpunctuated noun slot can settle and fragmented words stay source-linked',()=>{
 const q=setup();q.observeSegment(part('Your',2000,2300));q.observeSegment(part('role',2300,2600));quiet(q);
 const r=q.snapshot().followUpReview!;assert.equal(r.text,'Your role');assert.equal(r.sourceSlices.length,2);sources(r);
});
test('an unpunctuated prefix can be bounded by an answer without absorbing it',()=>{
 const q=setup();q.observeSegment(part('Your role is',2000));q.observeSegment(part('I am the architect.',3000));quiet(q);
 assert.equal(q.snapshot().followUpReview!.text,'Your role is');
});
test('a finalized completion or repair withdraws the tentative interpretation',()=>{
 for(const tail of ['engineering.','I mean, engineering.']){const q=setup();q.observeSegment(part('Your role is.',2000));q.observeSegment(part(tail,3000));quiet(q);assert.equal(q.snapshot().followUpReview,undefined);assert.equal(q.snapshot().cards.length,1);}
 const q=setup();q.observeSegment(part('Your role is',2000));q.observeSegment(part('engineering.',3000));quiet(q);assert.equal(q.snapshot().followUpReview,undefined);
});
test('review expires without resurfacing, and dismissed or expired IDs are rejected',()=>{
 const q=setup();q.observeSegment(part('Your role is.',2000));quiet(q);const id=q.snapshot().followUpReview!.id;q.observeAudio(33001,0);assert.equal(q.snapshot().followUpReview,undefined);assert.throws(()=>q.captureFollowUpReview(id));
 const d=setup();d.observeSegment(part('Your role is.',2000));quiet(d);const dismissed=d.snapshot().followUpReview!.id;d.dismissFollowUpReview(dismissed);quiet(d,9000);assert.equal(d.snapshot().followUpReview,undefined);assert.throws(()=>d.captureFollowUpReview(dismissed));
});
test('new questions, topic switches, stale generations and Stop invalidate actions',()=>{
 for(const next of ['What did you learn?','Moving on, we need a break.']){const q=setup();q.observeSegment(part('Your role is.',2000));quiet(q);const id=q.snapshot().followUpReview!.id;q.observeSegment(part(next,7000));assert.equal(q.snapshot().followUpReview,undefined);assert.throws(()=>q.captureFollowUpReview(id));}
 const q=setup();q.observeSegment(part('Your role is.',2000));quiet(q);const before=q.snapshot().followUpReview!,id=before.id;q.stop();assert.deepEqual(q.snapshot().followUpReview,before);assert.equal(q.snapshot().canCaptureFollowUp,false);q.observeSegment(part('Your approach.',4000));quiet(q,12000);assert.deepEqual(q.snapshot().followUpReview,before);assert.throws(()=>q.captureFollowUpReview(id));assert.throws(()=>q.dismissFollowUpReview(id));q.reset(2,true);assert.equal(q.snapshot().followUpReview,undefined);assert.throws(()=>q.captureFollowUpReview(id));
});
test('absent/manual/expired anchors and complete assertions cannot establish a review',()=>{
 for(const kind of ['none','manual','expired']){const q=new QuestionTurns();q.reset(1,true);q.observeAudio(0,.02);if(kind!=='none'){q.observeSegment(part('Describe a project.'));if(kind==='manual')q.captureNow();q.observeSegment(part('I built an API.',1000));}q.observeSegment(part('Your role is.',kind==='expired'?16001:2000));quiet(q,22000);assert.equal(q.snapshot().followUpReview,undefined);}
});
test('snapshots cannot modify saved wording and manual review capture cannot arm context',()=>{
 const q=setup();q.observeSegment(part('Your role is.',2000));quiet(q);const r=q.snapshot().followUpReview!;r.sourceSegments[0].text='Changed';assert.equal(q.snapshot().followUpReview!.text,'Your role is.');q.captureFollowUpReview(r.id);q.observeSegment(part('The outcome?',7000));quiet(q,11000);assert.equal(q.snapshot().cards.length,2);
});

test('Capture now before review settling does not leave a duplicate suggestion behind',()=>{
 const q=setup();q.observeAudio(3000,.02);q.observeSegment(part('Your role is.',2000));assert.equal(q.snapshot().followUpReview,undefined);
 const card=q.captureNow()!;assert.equal(card.text,'Your role is.');assert.equal(card.status,'provisional');quiet(q,8000);assert.equal(q.snapshot().followUpReview,undefined);assert.equal(q.snapshot().cards.length,2);
});

test('same-source clause offsets preserve batched review wording without invented word times',()=>{
 const q=new QuestionTurns();q.reset(1,true);q.observeAudio(0,.02);q.observeSegment(part('Describe a project. I built an API. Your role is.',0,5000));quiet(q,10000);
 const r=q.snapshot().followUpReview!;assert.equal(r.text,'Your role is.');sources(r);const card=q.captureFollowUpReview(r.id)!;assert.equal(q.snapshot().cards[0].text,'Describe a project.');sources(card);
});
test('late completion withdraws a shown review but never rewrites an explicitly captured card',()=>{
 const q=setup();q.observeSegment(part('Your role is.',2000));quiet(q);assert.ok(q.snapshot().followUpReview);q.observeSegment(part('engineering.',3000));assert.equal(q.snapshot().followUpReview,undefined);assert.equal(q.snapshot().cards.length,1);
 const accepted=setup();accepted.observeSegment(part('Your role is.',2000));quiet(accepted);const card=accepted.captureFollowUpReview(accepted.snapshot().followUpReview!.id)!;accepted.observeSegment(part('engineering.',3000));quiet(accepted,10000);assert.deepEqual(accepted.snapshot().cards[1],card);
});
