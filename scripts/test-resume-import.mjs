import assert from 'node:assert/strict';
import {readFile,mkdtemp,writeFile,rm} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import os from 'node:os';
import {readResumeFile} from '../src/resume-reader.ts';
const fixture=path.resolve('tests/fixtures/resume-import-v1'),helper=path.resolve('build/native/ResumeTextHelper');
const manifest=JSON.parse(await readFile(path.join(fixture,'manifest.json'))),before={};
for(const [name,metadata] of Object.entries(manifest.files)){const bytes=await readFile(path.join(fixture,name));before[name]=createHash('sha256').update(bytes).digest('hex');assert.equal(before[name],metadata.sha256);}
const read=name=>readResumeFile(path.join(fixture,name),helper,AbortSignal.timeout(10000));
const regular=await read('searchable.pdf');assert.match(regular.text,/Project: built a local scheduling UI\./);assert.equal(regular.origin.pages,1);assert.equal(regular.origin.parser,'PDFKit');
const unicode=await read('unicode.pdf');assert.match(unicode.text,/José/);assert.match(unicode.text,/not 50%/);
assert.equal((await read('twenty-pages.pdf')).origin.pages,20);
assert.equal((await read('text-exact.pdf')).text.length,30000);
for(const [name,code] of [['twenty-one-pages.pdf','pages'],['locked.pdf','encrypted'],['encrypted-empty-password.pdf','encrypted'],['image-only.pdf','text_missing'],['partial-blank.pdf','text_missing'],['corrupt.pdf','invalid_pdf'],['text-limit.pdf','text_limit'],['text-one-over.pdf','text_limit'],['bad-utf8.txt','utf8'],['unsupported.docx','unsupported']])await assert.rejects(read(name),e=>e.code===code,`${name} must reject with ${code}`);
const txt=await read('resume.txt');assert.match(txt.text,/🐱/);assert.match(txt.text,/<script>/);
const temp=await mkdtemp(path.join(os.tmpdir(),'resume-native-'));
try{
 const bytes=await readFile(path.join(fixture,'searchable.pdf')),at=bytes.lastIndexOf(Buffer.from('startxref')),max=10*1024*1024;
 const padding=Buffer.concat([Buffer.from('%'),Buffer.alloc(max-bytes.length-2,32),Buffer.from('\n')]);
 const exact=path.join(temp,'ten-mib.pdf');await writeFile(exact,Buffer.concat([bytes.subarray(0,at),padding,bytes.subarray(at)]));assert.equal((await readFile(exact)).length,max);assert.equal((await readResumeFile(exact,helper,AbortSignal.timeout(10000))).text,regular.text);
 await writeFile(exact,Buffer.concat([await readFile(exact),Buffer.from(' ')]));await assert.rejects(readResumeFile(exact,helper,AbortSignal.timeout(10000)),e=>e.code==='size');
}finally{await rm(temp,{recursive:true,force:true});}
for(const [name,sha] of Object.entries(before))assert.equal(createHash('sha256').update(await readFile(path.join(fixture,name))).digest('hex'),sha,'Original fixture changed: '+name);
console.log('PASS: PDFKit searchable/Unicode, exact and one-over byte/page/text bounds, encrypted/image/partial/corrupt failures; strict TXT and original-file hashes.');
