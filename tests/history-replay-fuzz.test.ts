import test from 'node:test';
import assert from 'node:assert/strict';
import {TranscriptStore} from '../src/transcript';
import {replayMeeting,type MeetingEntry} from '../src/meeting-history';

test('seeded revision/interleaving fuzz agrees with independent per-source transcript stores',()=>{
 for(let seed=1;seed<=120;seed++){
  let state=seed;const next=(n:number)=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state%n;};
  const stores={meeting:new TranscriptStore(),microphone:new TranscriptStore()};const accepted:MeetingEntry[]=[];
  for(let i=0;i<100;i++){
   const source=next(2)?'meeting':'microphone';const startMs=next(55)*200;
   const raw={startMs,endMs:startMs+100+next(3)*100,text:next(8)?`Word ${seed} ${i}`:'',final:next(3)===0};
   if(stores[source].apply(raw))accepted.push({source,segment:{...raw,id:String(raw.startMs),text:raw.text.trim()}});
  }
  const expected=Object.entries(stores).flatMap(([source,store])=>store.snapshot().segments.map(segment=>({source,segment})))
   .sort((a,b)=>a.segment.startMs-b.segment.startMs||a.source.localeCompare(b.source));
  assert.deepEqual(replayMeeting(accepted.map(e=>JSON.stringify(e)).join('\n')+'\n'),expected,`seed ${seed}`);
 }
});
test('crash cuts retain every complete record, including an intact final value without newline',()=>{
 const rows=Array.from({length:50},(_,i)=>JSON.stringify({source:i%2?'microphone':'meeting',segment:{id:String(i*1000),startMs:i*1000,endMs:i*1000+900,text:`Generated words ${i}`,final:true}}));
 const prefix=rows.slice(0,-1).join('\n')+'\n',last=rows.at(-1)!;
 for(let cut=0;cut<=last.length+1;cut++){
  const recovered=replayMeeting(prefix+(last+'\n').slice(0,cut));
  assert.equal(recovered.length,cut>=last.length?50:49,`cut ${cut}`);
 }
});
