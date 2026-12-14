import test from 'node:test';
import assert from 'node:assert/strict';
import {meetingPassages,meetingTime} from '../src/meeting-display';
import type {MeetingEntry} from '../src/meeting-history';
const entry=(start:number,text:string,source:MeetingEntry['source']='meeting',final=true):MeetingEntry=>({source,segment:{id:String(start),startMs:start,endMs:start+200,text,final}});
test('short ASR fragments join into readable source passages without rewriting words',()=>{
 const input=[entry(0,'Describe'),entry(200,'a'),entry(400,'production incident.')],before=JSON.stringify(input);
 const passages=meetingPassages(input);assert.equal(passages.length,1);assert.equal(passages[0].text,'Describe a production incident.');assert.equal(passages[0].endMs,600);assert.equal(JSON.stringify(input),before);
});
test('source changes, unfinished wording and long gaps remain separate passages',()=>{
 const input=[entry(0,'Question?'),entry(300,'My answer.','microphone'),entry(600,'The next','microphone',false),entry(5000,'Later.','microphone')];
 assert.equal(meetingPassages(input).length,4);assert.equal(meetingPassages(input)[2].final,false);
});
test('saved timestamps retain milliseconds and do not wrap after 24 hours',()=>{
 assert.equal(meetingTime(1234),'0:00:01.234');assert.equal(meetingTime(90000000),'25:00:00.000');
});
