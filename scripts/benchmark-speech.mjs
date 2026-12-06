import { spawn, execFileSync } from 'node:child_process';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { createInterface } from 'node:readline';
import { setTimeout as delay } from 'node:timers/promises';
import path from 'node:path';
import os from 'node:os';
import { openDesktop, waitFor } from './desktop-test.mjs';
import { installObserver } from './benchmark-observer.mjs';
import { observation, summarizeReport, markdownReport } from './benchmark-report.mjs';
import { validateBenchmarkManifest, clockCalibration } from '../src/speech-benchmark.ts';
import { scoreFidelity } from '../src/fidelity-score.ts';
const args = process.argv.slice(2), option = (name, fallback) => { const i = args.indexOf(name); return i < 0 ? fallback : args[i + 1]; };
const root = process.cwd(), hash = buffer => createHash('sha256').update(buffer).digest('hex'), now = () => Number(process.hrtime.bigint()) / 1e6;
const manifestPath = option('--manifest', 'tests/fixtures/real-speech-manifest.json');
const manifestBytes = await readFile(manifestPath), manifest = validateBenchmarkManifest(JSON.parse(manifestBytes));
const questionSourceSHA256 = hash(await readFile('src/questions.ts'));
const classifierMatchesSelectionFreeze = manifest.selection?.frozenAlgorithmSHA256 ? manifest.selection.frozenAlgorithmSHA256===questionSourceSHA256 : null;
if(args.includes('--require-frozen-classifier') && classifierMatchesSelectionFreeze!==true) throw Error('Classifier differs from the pre-recording source freeze.');
const evaluationRole=classifierMatchesSelectionFreeze===true?'matches-recorded-source-freeze':classifierMatchesSelectionFreeze===false?'post-freeze-regression':'unfrozen-regression';
const preparedPath = path.resolve(option('--prepared', 'qualification/local/real-speech-v1/prepared.json'));
const prepared = JSON.parse(await readFile(preparedPath));
if (prepared.manifestSHA256 !== hash(manifestBytes))
    throw Error('Prepared audio does not match manifest; prepare again.');
const modes = option('--modes', 'fast,accurate').split(','), conditions = option('--conditions', 'original,room,noise15').split(',');
if (!modes.length || new Set(modes).size !== modes.length || new Set(conditions).size !== conditions.length || modes.some(m => !['fast', 'accurate'].includes(m)) || conditions.some(c => !manifest.conditions.some(x => x.id === c)))
    throw Error('Invalid mode or condition');
const caseIDs = option('--cases', '').split(',').filter(Boolean);
if (caseIDs.some(id => !manifest.cases.some(c => c.id === id)))
    throw Error('Unknown case');
const cases = manifest.cases.filter(c => !caseIDs.length || caseIDs.includes(c.id));
const version = JSON.parse(await readFile('package.json')).version;
const bundle = path.resolve(option('--bundle', `dist/v${version}/Interview Question Assistant-darwin-arm64/Interview Question Assistant.app`));
const helper = path.join(bundle, 'Contents/Resources/InterviewAudioHelper.app/Contents/MacOS/InterviewAudioHelper');
const run = new Date().toISOString().replace(/[:.]/g, '-'), out = path.resolve(option('--out', 'qualification/local/real-speech-v1/runs/' + run));
await mkdir(out, { recursive: true });
const report = { schemaVersion: 1, startedAt: new Date().toISOString(), version, manifestId: manifest.id, selection: manifest.selection??null, questionSourceSHA256, classifierMatchesSelectionFreeze, evaluationRole, manifestSHA256: hash(manifestBytes), environment: { os: os.release(), platform: os.platform(), arch: os.arch(), cpu: os.cpus()[0]?.model }, protocol: { observationTailMs: 8000, stabilityMs: 1000, matching: 'Predeclared terminal anchor and normalized WER <= 0.55; fidelity scored separately.', latency: 'Player render sample zero + forced-aligned terminal word end to MutationObserver DOM snapshot, and separately to double-RAF visible render opportunity. Neither is hardware pixel paint or remote speaker timing.', referenceTiming: manifest.timingProvenance, coldStart: 'Not measured; trials share installed models and OS caches.', order: 'Case/condition order; alternating mode order by case to reduce one-sided cache/order bias.', warmups: 0, isolation: 'Fresh desktop process per trial; 500 ms teardown settling. Installed models/OS caches shared.' }, artifactsSHA256: {}, rows: [] };
for (const f of ['Contents/Info.plist', 'Contents/Resources/app.asar', 'Contents/Resources/InterviewAudioHelper.app/Contents/MacOS/InterviewAudioHelper'])
    report.artifactsSHA256[f] = hash(await readFile(path.join(bundle, f)));
report.toolingSHA256 = {};
for (const f of ['scripts/benchmark-speech.mjs', 'scripts/benchmark-observer.mjs', 'scripts/benchmark-report.mjs', 'scripts/desktop-test.mjs', 'scripts/prepare-speech-benchmark.py', 'src/speech-benchmark.ts', 'src/fidelity-score.ts'])
    report.toolingSHA256[f] = hash(await readFile(f));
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
                const clip = prepared.clips.find(c => c.caseId === reference.id && c.condition === condition);
                if (!clip)
                    throw Error('Prepared clip missing');
                const audioCondition = manifest.conditions.find(c => c.id === condition);
                const referenceEndMs = reference.preRollMs + (reference.sourceEndMs - reference.sourceStartMs) / audioCondition.speed;
                if (Math.abs(referenceEndMs - clip.referenceEndMs) > 1000 / clip.sampleRate)
                    throw Error('Prepared reference end disagrees with manifest.');
                const row = { id: reference.id, condition, mode, split: reference.split, speaker: reference.speaker, region: manifest.speakers[reference.speaker].region, kind: reference.kind, naturalWordsPerSecond: reference.words.length / ((reference.sourceEndMs - reference.sourceStartMs) / 1000), reference, referenceEndMs, audioSHA256: clip.sha256 };
                report.rows.push(row);
                console.log(`TRIAL ${report.rows.length}: ${row.id} ${condition} ${mode}`);
                try {
                    desktop = await openDesktop(bundle, path.join(root, '.cache/real-benchmark-runtime'));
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
                    const renderer = await calibrateRenderer();
                    player.child.stdin.write('play\n');
                    const anchors = await waitFor(() => { const a = player.messages.filter(m => m.type === 'benchmark_anchor'); return a.length === 5 ? a : false; }, 5000, 'Playback render clock not observed');
                    const origins = anchors.map(a => Number(BigInt(a.originNs)) / 1e6), originNs = anchors[2].originNs;
                    row.clock = { renderer, native: row.nativeCalibration, originNs, anchors, anchorSpreadMs: Math.max(...origins) - Math.min(...origins) };
                    if (row.clock.anchorSpreadMs > 5)
                        throw Error('Playback clock anchors disagree by more than 5 ms');
                    const deadline = Number(BigInt(originNs)) / 1e6 - row.nativeCalibration.offsetMs + referenceEndMs + 8000;
                    while (now() < deadline) {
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
                    row.hypothesis = row.events.filter(e => e.surface === 'dom' && e.channel === 'final').at(-1)?.text ?? '';
                    row.score = scoreFidelity({ ...reference, text: reference.expectedText }, row.hypothesis);
                    row.cardCount = row.state.questions.cards.length;
                    row.falseQuestionCards = reference.kind === 'question' ? 0 : row.cardCount;
                    row.latency = Object.fromEntries(['interim', 'final', 'card'].map(channel => [channel, { renderOpportunity: observation(row, row.events, channel, true), domAvailable: observation(row, row.events, channel, false) }]));
                }
                catch (error) {
                    row.error = error.message;
                    console.error('TRIAL ERROR: ' + error.message);
                    row.hypothesis ??= '';
                    row.score ??= scoreFidelity({ ...reference, text: reference.expectedText }, row.hypothesis);
                    row.latency = Object.fromEntries(['interim', 'final', 'card'].map(channel => [channel, { renderOpportunity: { valueMs: null, reason: 'trial-error' }, domAvailable: { valueMs: null, reason: 'trial-error' } }]));
                }
                finally {
                    try {
                        await desktop.evaluate('window.capture.stop()');
                        row.stop = await waitFor(async () => { const s = await desktop.evaluate('window.capture.getState()'); return ['stopped', 'error'].includes(s.phase) ? { phase: s.phase, forcedStop: s.forcedStop, cleanupErrors: s.cleanupErrors, stopDurationMs: s.stopDurationMs } : false; }, 4000, 'Stop failed');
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
    report.executionStatus = report.rows.some(r => r.error || r.stopError || r.stop?.forcedStop || r.stop?.cleanupErrors?.length || r.stop?.stopDurationMs >= 500) ? 'completed-with-errors' : 'completed';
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
summarizeReport(report);
report.completedAt = new Date().toISOString();
await checkpoint();
await writeFile(path.join(out, 'REPORT.md'), markdownReport(report, manifest.attribution));
console.log('Benchmark evidence: ' + out);
if (report.executionStatus !== 'completed')
    process.exitCode = 1;
if (args.includes('--enforce-gates') && report.summary.gate.status !== 'pass')
    process.exitCode = 1;
