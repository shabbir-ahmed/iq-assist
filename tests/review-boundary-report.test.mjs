import test from 'node:test';
import assert from 'node:assert/strict';
import {contextMarkdown} from '../scripts/context-asr-score.mjs';

test('a new corpus report retains its license, reference timing and scope without AMI claims',()=>{
 const report={executionStatus:'completed',version:'0.11.0',byMode:{},summary:{all:{sourceIntegrityUnverified:0}},manifestSHA256:'test',sourceMetadata:{license:'CC-BY-NC-SA-4.0',studyScope:'Boundary pilot only.',referenceTiming:'Utterance boundaries only',questionSelection:'Before ASR',controlSelection:'Lexically paired'}};
 const markdown=contextMarkdown(report,'CORAAL attribution');
 assert.match(markdown,/CC-BY-NC-SA-4.0/);assert.match(markdown,/Boundary pilot only/);assert.match(markdown,/Utterance boundaries only/);
 assert.doesNotMatch(markdown,/Fresh ES2006a|CC BY 4.0 source attribution/);
});
