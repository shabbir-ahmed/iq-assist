import { spawn, execFileSync } from 'node:child_process';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { createInterface } from 'node:readline';
import { setTimeout as delay } from 'node:timers/promises';
import path from 'node:path';
import os from 'node:os';
import { openDesktop, waitFor } from './desktop-test.mjs';
import { installObserver } from './benchmark-observer.mjs';
import { scoreContextRow, summarizeContextRows, contextMarkdown } from './context-asr-score.mjs';
import {installReviewTrace,acceptDisplayedReview,scoreReviewStudy,summarizeReviewStudy} from './review-study-score.mjs';
import { clockCalibration } from '../src/speech-benchmark.ts';

const args = process.argv.slice(2), option = (name, fallback) => { const i = args.indexOf(name); return i < 0 ? fallback : args[i + 1]; };
const reviewStudy=args.includes('--review-study');
const root = process.cwd(), hash = buffer => createHash('sha256').update(buffer).digest('hex'), now = () => Number(process.hrtime.bigint()) / 1e6;
const manifestPath = option('--manifest', 'tests/fixtures/context-asr.json');
const manifestBytes = await readFile(manifestPath), manifest = JSON.parse(manifestBytes);
if (manifest.version!==1 || !manifest.cases?.length || manifest.cases.length>100) throw Error("Invalid contextual manifest");
for (const [file,expected] of Object.entries(manifest.selection.frozenSourceSHA256)) if(hash(await readFile(file))!==expected) throw Error("Production source differs from the frozen manifest: "+file);
const preparedPath = path.resolve(option('--prepared', 'qualification/local/context-asr/prepared/prepared.json'));
const prepared = JSON.parse(await readFile(preparedPath));
if (prepared.manifestSHA256 !== hash(manifestBytes))
    throw Error('Prepared audio does not match manifest; prepare again.');
const modes = option('--modes', 'fast,accurate').split(','), conditions=['continuous'];
if (!modes.length || new Set(modes).size!==modes.length || modes.some(m=>!['fast','accurate'].includes(m))) throw Error('Invalid mode');
const caseIDs = option('--cases', '').split(',').filter(Boolean);
if (caseIDs.some(id => !manifest.cases.some(c => c.id === id)))
    throw Error('Unknown case');
const cases = manifest.cases.filter(c => !caseIDs.length || caseIDs.includes(c.id));
if(reviewStudy && cases.some(c=>!Number.isFinite(c.interactionSourceMs)||c.interactionSourceMs<=c.target.endMs||c.interactionSourceMs>=c.windowEndMs))throw Error('Review study requires a predeclared interaction time inside original source audio after target/reply or completion.');
const version = JSON.parse(await readFile('package.json')).version;
const bundle = path.resolve(option('--bundle', `dist/v${version}/Interview Question Assistant-darwin-arm64/Interview Question Assistant.app`));
const helper = path.join(bundle, 'Contents/Resources/InterviewAudioHelper.app/Contents/MacOS/InterviewAudioHelper');
const run = new Date().toISOString().replace(/[:.]/g, '-'), out = path.resolve(option('--out', 'qualification/local/context-asr/runs/' + run));
await mkdir(out, { recursive: true });
try { await readFile(path.join(out,"report.json")); throw Error("Output report already exists; choose a new --out directory"); } catch(error) { if(error.code!=="ENOENT")throw error; }
const report = {schemaVersion:1,startedAt:new Date().toISOString(),version,manifestId:manifest.id,manifestSHA256:hash(manifestBytes),selection:manifest.selection,reviewStudy,plannedTrials:cases.length*modes.length,environment:{os:os.release(),arch:os.arch(),cpu:os.cpus()[0]?.model},protocol:{audio:manifest.sourceDescription??'Continuous public AMI headset mix; source gaps, overlaps and context preserved; no reference injection.',attribution:'Global lexical alignment of reference window and final ASR; >=50% exact target reference tokens for strong attribution. Uncertain controls cannot establish absence of false cards.',matching:'Whole-card normalized WER <=0.55 plus predeclared terminal anchor; source-slice target coverage reported separately.',timing:manifest.referenceTiming?`Player rendered sample zero / calibrated native-Node-browser clocks to DOM and separately double-frame visible opportunity. Reference timing: ${manifest.referenceTiming}. No hardware paint, remote timing, cold-start or release latency claim.`:'Player rendered sample zero / calibrated native-Node-browser clocks to DOM and separately double-frame visible opportunity. Forced-aligned word boundaries not independently audited; no hardware paint, remote timing, cold-start or release latency claim.',observationTailMs:8000,stabilityMs:1000},artifactsSHA256:{},rows:[]};
for (const f of ['Contents/Info.plist', 'Contents/Resources/app.asar', 'Contents/Resources/InterviewAudioHelper.app/Contents/MacOS/InterviewAudioHelper'])
    report.artifactsSHA256[f] = hash(await readFile(path.join(bundle, f)));
for(const [file,expected] of Object.entries(manifest.selection.frozenArtifactsSHA256)) if(report.artifactsSHA256[file]!==expected) throw Error('Packaged artifact differs from selection freeze: '+file);
report.toolingSHA256 = {};
for (const f of ['scripts/benchmark-context-asr.mjs','scripts/context-asr-score.mjs','scripts/benchmark-observer.mjs','scripts/desktop-test.mjs','scripts/prepare-context-asr.py','scripts/select-context-asr.py','scripts/review-study-score.mjs','src/speech-benchmark.ts','src/fidelity-score.ts'])
    report.toolingSHA256[f] = hash(await readFile(f));
report.sourceMetadata={license:manifest.license,sourceURL:manifest.sourceURL,referenceTiming:manifest.referenceTiming??'AMI forced-aligned word boundaries',studyScope:manifest.studyScope??'AMI contextual exchange validation',questionSelection:manifest.selection.questionSelection,controlSelection:manifest.selection.controlSelection};
if(reviewStudy)report.reviewProtocol={action:'Blind acceptance of whichever enabled review is displayed at the predeclared source time; same rule for prompts and controls; no target/reference-based selection or retry.',opportunity:'Every review state transition is logged, including hints withdrawn before the action.',interpretation:'Scripted source-binding check, not a human usability study. Fresh intent labels, context and paired controls must be frozen before ASR.'};
let desktop, player, interrupted = false;
for (const signal of ['SIGINT', 'SIGTERM'])
    process.on(signal, () => { interrupted = true; });
function launch(file) {
    const child = spawn(helper, ['--benchmark-fixture', file], { stdio: ['pipe', 'pipe', 'pipe'] });
    const messages = [];
    let stderr = '';
    child.stderr.on('data', d => stderr += d.toString());
    createInterface({ input: child.stdout }).on('line', line => {
        try {
            messages.push({ ...JSON.parse(line), receivedNodeMs: now() });
        }
        catch { }
    });
    return { child, messages, get stderr() { return stderr; } };
}
async function calibrateRenderer() {
    const samples = [];
    for (let i = 0; i < 7; i++) {
        const sentMs = now(), remoteMs = await desktop.evaluate('performance.now()');
        samples.push({ sentMs, remoteMs, receivedMs: now() });
    }
    return { ...clockCalibration(samples), roundTrips: samples };
}
async function calibrateNative(p) {
    const samples = [];
    for (let i = 0; i < 7; i++) {
        const id = 'p' + i, sentMs = now();
        p.child.stdin.write('clock ' + id + '\n');
        const reply = await waitFor(() => p.messages.find(m => m.type === 'benchmark_clock' && m.id === id), 3000, 'Native clock response missing');
        samples.push({ sentMs, remoteMs: Number(BigInt(reply.monotonicNs)) / 1e6, receivedMs: reply.receivedNodeMs });
    }
    return { ...clockCalibration(samples), roundTrips: samples };
}
async function checkpoint() { await writeFile(path.join(out, 'report.json'), JSON.stringify(report, null, 2) + '\n', { mode: 0o600 }); }
try {
    for (const [caseIndex, reference] of cases.entries())
        for (const condition of conditions)
            for (const mode of (caseIndex % 2 ? [...modes].reverse() : modes)) {
                if (interrupted)
                    throw Error('Benchmark interrupted');
                const clip = prepared.clips.find(c => c.caseId === reference.id);
                if (!clip)
                    throw Error('Prepared clip missing');
                const referenceEndMs = reference.preRollMs + reference.target.endMs-reference.windowStartMs;
                if (Math.abs(referenceEndMs - clip.targetEndMs) > 1000 / clip.sampleRate)
                    throw Error('Prepared reference end disagrees with manifest.');
                const row = {id:reference.id,condition,mode,split:reference.split,kind:reference.kind,shape:reference.shape,reference,targetEndMs:clip.targetEndMs,audioSHA256:clip.sha256};
                report.rows.push(row);
                console.log(`TRIAL ${report.rows.length}: ${row.id} ${condition} ${mode}`);
                try {
                    desktop = await openDesktop(bundle, path.join(root, '.cache/context-asr-runtime'));
                    row.idleState = await desktop.evaluate('window.capture.getState()');
                    const file = path.join(path.dirname(preparedPath), clip.path);
                    if (hash(await readFile(file)) !== clip.sha256)
                        throw Error('Prepared audio checksum mismatch');
                    player = launch(file);
                    await waitFor(() => player.messages.some(m => m.type === 'fixture_ready'), 5000, 'Player not ready');
                    const source = await waitFor(async () => (await desktop.evaluate('window.capture.listSources()')).sources.find(s => s.pid === player.child.pid && s.running), 10000, 'Fixture audio source unavailable');
                    row.nativeCalibration = await calibrateNative(player);
                    const start = now();
                    await desktop.evaluate(`window.capture.start(${JSON.stringify({ scope: 'processes', processIDs: [source.id], transcribe: true, recognitionMode: mode })})`, 150000);
                    await waitFor(async () => {
                        const s = await desktop.evaluate('window.capture.getState()');
                        if (interrupted)
                            throw Error('Benchmark interrupted');
                        if (s.phase === 'error' || s.transcription?.status === 'error')
                            throw Error(s.message + ' ' + s.transcription?.message);
                        return s.transcription?.status === 'listening' && s.signalObserved;
                    }, 20000, 'Recognition failed to become ready');
                    row.startToReadyMs = now() - start;
                    row.activation = JSON.parse(execFileSync(helper, ['--benchmark-activate=' + desktop.pid], { encoding: 'utf8' }));
                    await desktop.call('Page.bringToFront');
                    await waitFor(() => desktop.evaluate('document.visibilityState==="visible" && document.hasFocus()'), 5000, 'Benchmark window is not visible and focused');
                    const selector = reference.kind === 'question' ? '#question-heading' : '[aria-labelledby="transcript-heading"]';
                    await desktop.evaluate(`document.querySelector(${JSON.stringify(selector)})?.scrollIntoView({block:'start'})`);
                    await delay(150);
                    await desktop.evaluate(`(${installObserver.toString()})()`);
                    if(reviewStudy)await desktop.evaluate(`(${installReviewTrace.toString()})()`);
                    const renderer = await calibrateRenderer();
                    player.child.stdin.write('play\n');
                    const anchors = await waitFor(() => { const a = player.messages.filter(m => m.type === 'benchmark_anchor'); return a.length === 5 ? a : false; }, 5000, 'Playback render clock not observed');
                    const origins = anchors.map(a => Number(BigInt(a.originNs)) / 1e6), originNs = anchors[2].originNs;
                    row.clock = { renderer, native: row.nativeCalibration, originNs, anchors, anchorSpreadMs: Math.max(...origins) - Math.min(...origins) };
                    if (row.clock.anchorSpreadMs > 5)
                        throw Error('Playback clock anchors disagree by more than 5 ms');
                    const deadline = Number(BigInt(originNs)) / 1e6 - row.nativeCalibration.offsetMs + clip.windowEndMs + 8000;
                    const interactionAt=reviewStudy?Number(BigInt(originNs))/1e6-row.nativeCalibration.offsetMs+reference.preRollMs+reference.interactionSourceMs-reference.windowStartMs:Infinity;
                    while (now() < deadline) {
                        if(reviewStudy && !row.interaction && now()>=interactionAt){row.interaction=await acceptDisplayedReview(desktop);row.interaction.scheduledNodeMs=interactionAt;row.interaction.receivedNodeMs=now();}
                        if (interrupted)
                            throw Error('Benchmark interrupted');
                        await delay(Math.min(200, Math.max(1, deadline - now())));
                    }
                    row.deadlineBrowserMs = deadline + renderer.offsetMs;
                    row.uiAtDeadline = await desktop.evaluate('({visible:document.visibilityState,focused:document.hasFocus()})');
                    row.events = (await desktop.evaluate('window.__speechBench.records')).filter(e => e.timeMs <= row.deadlineBrowserMs);
                    await desktop.evaluate('window.__speechBench.dispose()');
                    row.state = await desktop.evaluate('window.capture.getState()');
                    if (row.state.phase === 'error' || row.state.transcription?.status === 'error')
                        throw Error(row.state.message + ' ' + row.state.transcription?.message);
                    if(reviewStudy){
                        row.reviewTrace=(await desktop.evaluate('window.__reviewStudy.records')).filter(e=>e.timeMs<=row.deadlineBrowserMs);
                        row.reviewTraceOverflow=await desktop.evaluate('window.__reviewStudy.overflow');
                        await desktop.evaluate('window.__reviewStudy.dispose()');
                        row.reviewScore=scoreReviewStudy(row);
                    }
                    row.score = scoreContextRow(reviewStudy?{...row,state:{...row.state,questions:{...row.state.questions,cards:row.state.questions.cards.filter(c=>c.capturedBy==='automatic')}}}:row);
                }
                catch (error) {
                    row.error = error.message;
                    console.error('TRIAL ERROR: ' + error.message);
                    row.score = {error:error.message};
                    row.latency = Object.fromEntries(['interim', 'final', 'card'].map(channel => [channel, { renderOpportunity: { valueMs: null, reason: 'trial-error' }, domAvailable: { valueMs: null, reason: 'trial-error' } }]));
                }
                finally {
                    try {
                        await desktop.evaluate('window.capture.stop()');
                        row.stop = await waitFor(async () => { const s = await desktop.evaluate('window.capture.getState()'); return ['stopped', 'error'].includes(s.phase) ? { phase: s.phase, forcedStop: s.forcedStop, cleanupErrors: s.cleanupErrors, stopDurationMs: s.stopDurationMs } : false; }, 4000, 'Stop failed');
                        const frozen = await desktop.evaluate('(async()=>JSON.stringify((await window.capture.getState()).questions))()');
                        await delay(1000);
                        row.stopFrozen = frozen === await desktop.evaluate('(async()=>JSON.stringify((await window.capture.getState()).questions))()');
                        if (!row.stopFrozen) throw Error('Question state changed after Stop');
                    }
                    catch (error) {
                        row.stopError = error.message;
                    }
                    player?.child.kill('SIGTERM');
                    if (desktop)
                        await desktop.close();
                    desktop = undefined;
                    await delay(500);
                    player = undefined;
                    await checkpoint();
                }
            }
    report.executionStatus = report.rows.length!==report.plannedTrials || report.rows.some(r => r.error || r.stopError || r.stop?.phase!=='stopped' || r.stopFrozen!==true || r.stop?.forcedStop || r.stop?.cleanupErrors?.length || !Number.isFinite(r.stop?.stopDurationMs) || r.stop.stopDurationMs >= 500) ? 'completed-with-errors' : 'completed';
}
catch (error) {
    report.executionStatus = 'aborted';
    report.error = error.message;
    process.exitCode = 1;
    console.error(error.stack);
}
finally {
    player?.child.kill('SIGTERM');
    if (desktop)
        await desktop.close();
}
report.summary={all:summarizeContextRows(report.rows),fresh:summarizeContextRows(report.rows.filter(r=>r.split==='fresh')),regression:summarizeContextRows(report.rows.filter(r=>r.split==='regression'))};
report.byMode=Object.fromEntries(modes.map(mode=>[mode,{fresh:summarizeContextRows(report.rows.filter(r=>r.mode===mode&&r.split==='fresh')),regression:summarizeContextRows(report.rows.filter(r=>r.mode===mode&&r.split==='regression'))}]));
if(reviewStudy)report.reviewSummary={all:summarizeReviewStudy(report.rows),fresh:summarizeReviewStudy(report.rows.filter(r=>r.split==='fresh')),regression:summarizeReviewStudy(report.rows.filter(r=>r.split==='regression'))};
report.completedAt = new Date().toISOString();
await checkpoint();
await writeFile(path.join(out, 'REPORT.md'), contextMarkdown(report, manifest.attribution)+(reviewStudy?'\n## Scripted review study\n\n'+JSON.stringify(report.reviewSummary,null,2)+'\n\nBlind scripted acceptance verifies source binding, not human intent decisions or usability. Review opportunities include transient hints; uncertain controls remain in denominators.\n':''));
console.log('Benchmark evidence: ' + out);
if (report.executionStatus !== 'completed')
    process.exitCode = 1;
