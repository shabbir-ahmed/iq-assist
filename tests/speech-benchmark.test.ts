import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateBenchmarkManifest, clockCalibration, referenceLatency, latencySummary, nearestRank, matchesReference, settledCard, benchmarkGate } from '../src/speech-benchmark';
const raw = () => JSON.parse(readFileSync('tests/fixtures/real-speech-manifest.json', 'utf8'));
test('human manifest has attributed consent/timing provenance and reference-consistent anchors', () => { const m = validateBenchmarkManifest(raw()); assert.equal(m.cases.length, 8); assert.equal(Object.keys(m.speakers).length, 4); assert.ok(m.cases.every(c => !c.boundaryReviewed)); });
test('invalid provenance, checks, timings, source hashes and duplicate cases are rejected', () => {
    for (const mutate of [(m: any) => m.consentURL = '', (m: any) => m.sources[0].sha256 = 'bad', (m: any) => m.cases.push(m.cases[0]), (m: any) => m.cases[0].words[0].startMs = 0, (m: any) => m.cases[0].latencyAnchorPattern = 'nonexistent phrase', (m: any) => m.cases[0].checks[0].pattern = 'nonexistent phrase', (m: any) => m.conditions[0].speed = 0, (m: any) => m.annotationSHA256 = 'invalid', (m: any) => m.conditions.push(m.conditions[0]), (m: any) => m.cases[0].sourceEndMs += 100, (m: any) => m.cases[0].latencyAnchorPattern = 'do not know']) {
        const m = raw();
        mutate(m);
        assert.throws(() => validateBenchmarkManifest(m));
    }
});
test('clock offset is calibrated with minimum RTT and explicit uncertainty', () => { assert.deepEqual(clockCalibration([{ sentMs: 100, remoteMs: 155, receivedMs: 110 }, { sentMs: 200, remoteMs: 251, receivedMs: 202 }]), { offsetMs: 50, uncertaintyMs: 1, samples: 2 }); assert.throws(() => clockCalibration([])); assert.throws(() => clockCalibration([{ sentMs: 2, remoteMs: 0, receivedMs: 1 }])); });
test('latency maps three different clock origins and retains early predictions', () => { assert.equal(referenceLatency(1300, 50, '2000000000', 1000, 100), 150); assert.equal(referenceLatency(1100, 50, '2000000000', 1000, 100), -50); });
test('missing and failed observations are not zero-latency successes', () => {
    const s = latencySummary([{ valueMs: 20 }, { valueMs: -10 }, { valueMs: null, reason: 'no-match' }, { valueMs: null, reason: 'hidden' }]);
    assert.equal(s.eligible, 4);
    assert.equal(s.coverage, .5);
    assert.equal(s.p50Ms, -10);
    assert.equal(s.p95Ms, 20);
    assert.equal(s.negativeObservations, 1);
    assert.deepEqual(s.missingReasons, { 'no-match': 1, hidden: 1 });
    assert.equal(nearestRank([], .95), null);
    assert.equal(latencySummary([{ valueMs: null }]).p50Ms, null);
    assert.throws(() => nearestRank([Infinity], .5));
    assert.throws(() => nearestRank([1], NaN));
});
test('terminal anchor plus reference similarity excludes wrong and truncated text', () => { const c = validateBenchmarkManifest(raw()).cases.find(c => c.id === 'ami-d-56')!; assert.equal(matchesReference(c, 'But selling price, is that wholesale or retail?'), true); assert.equal(matchesReference(c, 'But selling price is that'), false); assert.equal(matchesReference(c, 'wholesale or retail'), false); assert.equal(matchesReference(c, ''), false); });
test('card stability uses the latest revision, invalidates a later wrong answer and respects settling window', () => { const e = (timeMs: number, signature: string, matches: boolean) => ({ timeMs, signature, matches, visible: true }); assert.equal(settledCard([e(10, '1', true), e(900, '2', true)], 1500), null); assert.equal(settledCard([e(10, '1', true), e(900, '2', false)], 2500), null); assert.equal(settledCard([e(10, '1', true), e(900, '2', true)], 2500)?.timeMs, 900); });
test('small or unaudited pilots cannot qualify a release even with perfect observed latency', () => { assert.equal(benchmarkGate({ sampleCount: 3, allTimingReviewed: false, completion: 1, p95Ms: 1 }).status, 'not-qualified'); assert.equal(benchmarkGate({ sampleCount: 100, allTimingReviewed: false, completion: 1, p95Ms: 1 }).status, 'not-qualified'); assert.equal(benchmarkGate({ sampleCount: 100, allTimingReviewed: true, completion: .9, p95Ms: 1 }).status, 'fail'); });
// Formatting equivalence is reference-independent and must not forgive a wrong price.
test('currency symbols preserve the explicit euro unit in critical and latency matching', () => {
    const c = validateBenchmarkManifest(raw()).cases.find(c => c.id === 'ami-b-89')!;
    assert.equal(matchesReference(c, "Um so according to the brief we're gonna be selling this remote control for €25"), true);
    assert.equal(matchesReference(c, "Um so according to the brief we're gonna be selling this remote control for €250"), false);
});
