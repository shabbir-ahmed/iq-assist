import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir, readdir, lstat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:net';
import path from 'node:path';
import { openDesktop, waitFor, nativeLayoutOpportunity } from './desktop-test.mjs';
import { mainProcessInspector } from './main-process-inspector.mjs';
const root = process.cwd(), version = JSON.parse(await readFile('package.json')).version, bundle = path.join(root, `dist/v${version}/Interview Question Assistant-darwin-arm64/Interview Question Assistant.app`), out = path.join(root, 'qualification/local/security-boundaries', new Date().toISOString().replace(/[:.]/g, '-')), runtime = path.join(out, 'runtime'), fixtures = path.join(out, 'documents');
await mkdir(fixtures, { recursive: true });
const sha = b => createHash('sha256').update(b).digest('hex');
const report = { version, startedAt: new Date().toISOString(), os: execFileSync('sw_vers', ['-productVersion'], { encoding: 'utf8' }).trim(), architecture: process.arch, scope: 'Local packaged trust-boundary and document regression tests in an isolated synthetic runtime, renderer offline. A loopback main debugger substitutes chooser replies and observes shell/helper dispatch; it creates one hidden secondary renderer to exercise real IPC rejection. No native audio/video permission request, cloud scan, model preparation or production test IPC.', checks: [], artifactsSHA256: {}, notRun: ['Formal ASVS conformance, independent pentest, full-domain action fuzzing or Chromium/PDFKit vulnerability research', 'PDF parser OS sandbox/memory containment, hostile same-user OS process protection, encryption/key migration', 'Production release fuses/signing/notarization/update chain, dependency advisory/SCA scan', 'Hardware permission matrix, physical VoiceOver/keyboard or fresh participant review'] };
for (const f of ['Contents/Info.plist', 'Contents/Resources/app.asar', 'Contents/Resources/ResumeTextHelper', 'Contents/Resources/InterviewAudioHelper.app/Contents/MacOS/InterviewAudioHelper'])
    report.artifactsSHA256[f] = sha(await readFile(path.join(bundle, f)));
const marker = 'SECURITY_CV_LITERAL_7943', text = `Software engineer ${marker}\nJavaScript\nBuilt a local tool.\n<script data-security-cv>window.__CV_EXECUTED=1</script>\n<img data-security-cv src="https://security.invalid/cv" onerror="window.__CV_EXECUTED=2">\n[a](javascript:window.__CV_EXECUTED=3)\n$(literal file data)`, txt = path.join(fixtures, 'resume; $(touch SECURITY_MARKER).txt'), pdf = path.join(fixtures, 'active-content.pdf'), untrusted = path.join(fixtures, 'untrusted.html');
await writeFile(txt, text, { mode: 0o600 });
await writeFile(untrusted, '<!doctype html><script>window.__UNTRUSTED_DOCUMENT=1</script>', { mode: 0o600 });
// A tiny synthetic PDF: text plus inert JavaScript/URI action dictionaries. The
// app must extract text only; no viewer/document-action dispatch is authorized.
function pdfBytes() { const content = 'BT /F1 12 Tf 20 700 Td (Software engineer <script> literal PDF text) Tj ET', objects = ['<< /Type /Catalog /Pages 2 0 R /OpenAction 6 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R /Annots [7 0 R] >>', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>', `<< /Length ${Buffer.byteLength(content)} >>\nstream\n${content}\nendstream`, '<< /S /JavaScript /JS (globalThis.__PDF_ACTION_EXECUTED=1;) >>', '<< /Type /Annot /Subtype /Link /Rect [0 0 20 20] /A << /S /URI /URI (https://security.invalid/pdf-action) >> >>']; let value = '%PDF-1.4\n', offsets = [0]; for (const [i, o] of objects.entries()) {
    offsets.push(Buffer.byteLength(value));
    value += `${i + 1} 0 obj\n${o}\nendobj\n`;
} const x = Buffer.byteLength(value); value += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n` + offsets.slice(1).map(n => String(n).padStart(10, '0') + ' 00000 n \n').join('') + `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`; return Buffer.from(value); }
await writeFile(pdf, pdfBytes(), { mode: 0o600 });
const originalFiles = Object.fromEntries(await Promise.all([txt, pdf, untrusted].map(async (f) => [f, sha(await readFile(f))])));
let d, inspector;
const record = (name, details) => { report.checks.push({ name, status: 'PASS', details }); console.log('PASS: ' + name); };
const state = () => d.evaluate('window.capture.getState()'), pstate = () => d.evaluate('window.practice.getState()'), rstate = () => d.evaluate('window.resumeImport.getState()');
const main = s => inspector.evaluate(s);
const rejects = expression => d.evaluate(`(async()=>{try{await (${expression});return '';}catch(e){return e.message;}})()`);
async function click(id) { await waitFor(() => d.evaluate(`(()=>{const e=document.querySelector('[data-testid=${id}]');return e&&!e.disabled&&e.getClientRects().length})()`), 5000, 'Unavailable ' + id); await d.evaluate(`document.querySelector('[data-testid=${id}]').click()`); }
async function choose(file) { await main(`globalThis.__securityQA.file=${JSON.stringify(file)};true`); const s = await pstate(); await d.evaluate(`window.resumeImport.choose(${JSON.stringify({ epoch: s.epoch, profileRevision: s.profile.revision })})`); return waitFor(async () => { const r = await rstate(); if (r.phase === 'error')
    throw Error(r.message); return r.phase === 'ready' ? r : false; }, 13000, 'Document preview absent'); }
async function cancel() { await d.evaluate('window.resumeImport.cancel()'); }
try {
    const port = await new Promise(resolve => { const s = createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); }); });
    d = await openDesktop(bundle, runtime, [`--inspect=127.0.0.1:${port}`]);
    inspector = await mainProcessInspector(port);
    await waitFor(() => d.evaluate('!!window.resumeImport&&!!window.guided'), 5000, 'Bridge absent');
    await d.call('Network.enable');
    await d.call('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
    await main(`(()=>{const e=process.mainModule.require('electron'),cp=process.mainModule.require('node:child_process'),q=globalThis.__securityQA={window:e.BrowserWindow.getAllWindows()[0],spawn:cp.spawn,openExternal:e.shell.openExternal,openPath:e.shell.openPath,chooser:e.dialog.showOpenDialog,commands:[],references:[],folders:[],dialogs:0,file:undefined};cp.spawn=(file,args,options)=>{q.commands.push({file,args});return q.spawn(file,args,options);};e.shell.openExternal=async url=>{q.references.push(url);};e.shell.openPath=async file=>{q.folders.push(file);return '';};e.dialog.showOpenDialog=async()=>{q.dialogs++;return {canceled:!q.file,filePaths:q.file?[q.file]:[]};};return true;})()`);
    const preferences = await main(`(()=>{const p=globalThis.__securityQA.window.webContents.getLastWebPreferences();return {contextIsolation:p.contextIsolation,nodeIntegration:p.nodeIntegration,sandbox:p.sandbox,webSecurity:p.webSecurity,nodeIntegrationInSubFrames:p.nodeIntegrationInSubFrames}})()`);
    assert.equal(preferences.contextIsolation, true);
    assert.equal(preferences.nodeIntegration, false);
    assert.equal(preferences.sandbox, true);
    assert.equal(preferences.webSecurity, true);
    assert.notEqual(preferences.nodeIntegrationInSubFrames, true);
    assert.deepEqual(await d.evaluate('({require:typeof window.require,process:typeof window.process,ipc:typeof window.ipcRenderer})'), { require: 'undefined', process: 'undefined', ipc: 'undefined' });
    const captureKeys = await d.evaluate('Object.keys(window.capture)');
    assert.ok(!captureKeys.some(k => /invoke|send|readFile|exec|spawn/.test(k)));
    record('SEC-01: packaged renderer uses isolation/sandbox/web security, lacks Node/raw IPC and exposes narrow capabilities', { preferences, captureMethods: captureKeys });
    const originalURL = await main('globalThis.__securityQA.window.webContents.getURL()'), beforeCapture = await state(), beforePractice = await pstate(), beforeGuided = await d.evaluate('window.guided.getState()');
    await main(`(async()=>{const e=process.mainModule.require('electron'),q=globalThis.__securityQA,p=q.window.webContents.getLastWebPreferences();q.shadow=new e.BrowserWindow({show:false,webPreferences:{preload:${JSON.stringify(path.join(bundle, 'Contents/Resources/app.asar/build/preload.cjs'))},contextIsolation:true,nodeIntegration:false,sandbox:true,webSecurity:true}});await q.shadow.loadURL(${JSON.stringify(originalURL)});return true;})()`);
    await waitFor(() => main('globalThis.__securityQA.shadow.webContents.executeJavaScript("!!window.capture")'), 5000, 'Secondary preload was not ready');
    const denied = await main(`globalThis.__securityQA.shadow.webContents.executeJavaScript('(async()=>{const calls=[()=>window.capture.getState(),()=>window.meetings.list(),()=>window.practice.getState(),()=>window.guided.getState(),()=>window.capture.prepareSpeech(),()=>window.capture.stop()];const results=[];for(const call of calls){try{await call();results.push({denied:false,message:"call resolved"})}catch(e){results.push({denied:e.message.includes("Unauthorized window"),message:e.message})}}return results;})()')`);
    report.secondaryProbe = { results: denied, preload: await main('globalThis.__securityQA.window.webContents.getLastWebPreferences().preload') };
    assert.ok(denied.every(r => r.denied));
    await main('globalThis.__securityQA.shadow.destroy();true');
    assert.deepEqual(await state(), beforeCapture);
    assert.deepEqual(await pstate(), beforePractice);
    assert.deepEqual(await d.evaluate('window.guided.getState()'), beforeGuided);
    record('SEC-02: a real hidden secondary renderer with the same app/preload cannot read state, prepare a model or Stop the primary app', { rejections: denied.length });
    await d.evaluate('history.replaceState(null,"",location.href+"?security-untrusted-document=1")');
    for (const expression of ['window.capture.getState()', 'window.capture.prepareSpeech()', 'window.meetings.list()', 'window.resumeImport.cancel()'])
        assert.match(await rejects(expression), /Unauthorized window/);
    await d.evaluate(`history.replaceState(null,"",${JSON.stringify(originalURL)})`);
    assert.deepEqual(await state(), beforeCapture);
    record('SEC-03: the authorized WebContents/frame with an unexpected document URL is rejected before dispatch; restoring the trusted document restores access');
    const binding = { epoch: beforePractice.epoch, profileRevision: beforePractice.profile.revision };
    for (const expression of [`window.resumeImport.choose(${JSON.stringify({ ...binding, path: txt })})`, `window.guidedImport.choose({epoch:0,profileRevision:0,filePath:"/etc/passwd"})`, 'window.capture.setQuestionPause(NaN)', 'window.guided.openReference({url:"file:///etc/passwd"})', `window.practice.act({epoch:0,profileRevision:0,action:{type:'resume-text',text:'x'.repeat(131073)}})`])
        assert.match(await rejects(expression), /Invalid IPC/);
    assert.equal(await main('globalThis.__securityQA.dialogs'), 0);
    assert.deepEqual(await pstate(), beforePractice);
    record('SEC-04: malformed/budget-exceeding requests and chooser path injection fail before native dialog or state mutation');
    assert.match(await rejects('window.capture.start({scope:"system",processIDs:[],transcribe:false,helper:"/bin/sh"})'), /Invalid IPC/);
    for (const expression of ['window.guidedSpeech.record({epoch:0})', 'window.practiceSpeech.record({epoch:0})', 'window.guidedHistory.remove("not-a-confirmation-token")', 'window.practiceHistory.remove("not-a-confirmation-token","record")', 'window.meetings.get("../../outside")', 'window.guidedHistory.session("../../outside")', 'window.practiceHistory.session("../../outside")'])
        assert.ok(await rejects(expression), expression);
    assert.equal((await state()).generation, beforeCapture.generation);
    assert.deepEqual(await d.evaluate('window.meetings.list()'), []);
    record('SEC-05: domain-level stale recording, forged deletion and archive path requests remain rejected; invalid Start spawns nothing');
    for (const id of ['javascript:alert(1)', 'file:///etc/passwd', 'https://security.invalid/?cv=secret', '../../outside']) {
        assert.ok(await rejects(`window.guided.openReference(${JSON.stringify(id)})`));
        assert.ok(await rejects(`window.practice.openReference(${JSON.stringify(id)})`));
    }
    assert.equal(await main('globalThis.__securityQA.references.length'), 0);
    await d.evaluate('window.guided.openReference("guided-js-const-v1")');
    assert.deepEqual(await main('globalThis.__securityQA.references'), ['https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Statements/const']);
    record('SEC-06: untrusted URL/path strings are never shell-opened; explicit reference IDs resolve to fixed public URLs');
    await d.evaluate(`window.__CSP_BLOCKS=[];document.addEventListener('securitypolicyviolation',e=>window.__CSP_BLOCKS.push(e.effectiveDirective));const script=document.createElement('script');script.textContent='window.__INLINE_EXECUTED=1';document.body.append(script);`);
    await waitFor(() => d.evaluate('window.__CSP_BLOCKS.length>0'), 3000, 'Inline CSP violation was not observed');
    assert.equal(await d.evaluate('window.__INLINE_EXECUTED'), undefined);
    assert.equal(await d.evaluate('window.open("https://security.invalid/blocked","_blank")'), null);
    await d.evaluate(`location.href=${JSON.stringify(new URL('file://' + untrusted).href)}`);
    await new Promise(r => setTimeout(r, 200));
    assert.equal(await main('globalThis.__securityQA.window.webContents.getURL()'), originalURL);
    assert.equal(await d.evaluate('window.__UNTRUSTED_DOCUMENT'), undefined);
    record('SEC-07: packaged CSP blocks inline scripts, popup creation is denied and same-window untrusted-file navigation is prevented');
    await click('nav-practice');
    const plain = await choose(txt);
    assert.equal(plain.result.text, text);
    assert.equal(plain.result.origin.name, path.basename(txt));
    assert.equal(JSON.stringify(plain.result).includes(fixtures), false);
    assert.equal(plain.result.origin.sha256, originalFiles[txt]);
    await nativeLayoutOpportunity(d);
    assert.equal(await d.evaluate('document.querySelectorAll("[data-security-cv]").length'), 0);
    assert.equal(await d.evaluate('window.__CV_EXECUTED'), undefined);
    assert.equal(await main('globalThis.__securityQA.references.length'), 1);
    assert.ok(await d.evaluate(`document.querySelector('[data-testid=resume-preview-text]').value.includes(${JSON.stringify(marker)})`));
    await d.evaluate(`window.resumeImport.apply(${plain.requestID},false)`);
    assert.equal((await pstate()).profile.resumeText, text);
    assert.equal(await d.evaluate('window.__CV_EXECUTED'), undefined);
    assert.equal(await d.evaluate('document.querySelectorAll("[data-security-cv]").length'), 0);
    record('SEC-08: a shell-like filename and HTML/script CV content stay literal through real TXT reading, preview and explicit apply; provenance exposes no path');
    const baselineRefs = await main('globalThis.__securityQA.references.length'), parsed = await choose(pdf);
    assert.match(parsed.result.text, /<script> literal PDF text/);
    assert.equal(await d.evaluate('window.__PDF_ACTION_EXECUTED'), undefined);
    assert.equal(await main('globalThis.__securityQA.references.length'), baselineRefs);
    const parsers = await main('globalThis.__securityQA.commands.filter(c=>c.file.endsWith("/ResumeTextHelper"))');
    assert.ok(parsers.length > 0);
    assert.ok(parsers.every(p => JSON.stringify(p.args) === '["--pdf"]'));
    assert.equal(parsers.some(p => p.args.some(a => a.includes(fixtures))), false);
    await cancel();
    for (const name of ['bad-utf8.txt', 'corrupt.pdf', 'locked.pdf', 'image-only.pdf']) {
        await main(`globalThis.__securityQA.file=${JSON.stringify(path.join(root, 'tests/fixtures/resume-import-v1', name))};true`);
        const s = await pstate();
        await d.evaluate(`window.resumeImport.choose(${JSON.stringify({ epoch: s.epoch, profileRevision: s.profile.revision })})`);
        await waitFor(async () => (await rstate()).phase === 'error', 13000, 'Invalid document accepted ' + name);
        assert.equal((await pstate()).profile.resumeText, text);
        assert.equal((await rstate()).result, undefined);
    }
    record('SEC-09: real PDFKit extraction treats action dictionaries as document data, passes only fixed helper arguments/stdin, and rejects corrupt/encrypted/image-only/invalid-UTF8 documents without replacing accepted text');
    const forbidden = await main('globalThis.__securityQA.commands.filter(c=>c.args.some(a=>["--capture","--practice-microphone","--tone","--play","--prepare-speech"].includes(a)))');
    assert.deepEqual(forbidden, []);
    assert.equal((await state()).samples, 0);
    assert.deepEqual(await d.evaluate('window.meetings.list()'), []);
    assert.equal((await d.evaluate('window.practiceHistory.list()')).sessions.length, 0);
    assert.equal((await d.evaluate('window.guidedHistory.list()')).sessions.length, 0);
    for (const [file, h] of Object.entries(originalFiles))
        assert.equal(sha(await readFile(file)), h);
    await assert.rejects(readFile(path.join(fixtures, 'SECURITY_MARKER')), { code: 'ENOENT' });
    await assert.rejects(readFile(path.join(root, 'SECURITY_MARKER')), { code: 'ENOENT' });
    report.fixtures = Object.fromEntries(Object.entries(originalFiles).map(([file, h]) => [path.basename(file), h]));
    record('SEC-10: negative/document probes start no capture, microphone, playback/model preparation or archive and leave every selected input unchanged');
    await d.close();
    d = undefined;
    inspector.close();
    inspector = undefined;
    const leaks = [];
    async function scan(dir) { for (const entry of await readdir(dir, { withFileTypes: true })) {
        const f = path.join(dir, entry.name);
        if (entry.isDirectory())
            await scan(f);
        else if (entry.isFile()) {
            const stat = await lstat(f);
            if (stat.size < 32 * 1024 * 1024 && (await readFile(f)).includes(Buffer.from(marker)))
                leaks.push(path.relative(runtime, f));
        }
    } }
    await scan(runtime);
    assert.deepEqual(leaks, []);
    report.status = 'PASS';
    record('SEC-11: unsaved synthetic CV marker is absent from the isolated app runtime after quit; filesystem scan is limited to this synthetic runtime');
}
catch (e) {
    report.status = 'FAIL';
    report.error = e.stack;
    console.error(e.stack);
    process.exitCode = 1;
    if (d)
        try {
            report.failureState = await state();
            report.failureImport = await rstate();
            report.failurePractice = await pstate();
            const r = await d.call('Page.captureScreenshot', { format: 'png' });
            await writeFile(path.join(out, 'failure.png'), Buffer.from(r.data, 'base64'));
        }
        catch { }
}
finally {
    if (inspector)
        try {
            await main('globalThis.__securityQA?.shadow?.destroy();true');
        }
        catch { }
    inspector?.close();
    if (d)
        await d.close();
    report.completedAt = new Date().toISOString();
    await writeFile(path.join(out, 'report.json'), JSON.stringify(report, null, 2) + '\n', { mode: 0o600 });
    console.log('Evidence: ' + path.join(out, 'report.json'));
}
