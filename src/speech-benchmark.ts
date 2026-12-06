import { checkText, wordErrors } from './fidelity-score';
export interface BenchmarkCase {
    id: string;
    speaker: string;
    split: 'development' | 'held-out';
    kind: 'question' | 'statement' | 'negative' | 'constraint';
    sourceStartMs: number;
    sourceEndMs: number;
    expectedText: string;
    latencyAnchorPattern: string;
    boundaryReviewed: boolean;
    words: {
        id: string;
        text: string;
        startMs: number;
        endMs: number;
    }[];
    checks: {
        id: string;
        category: string;
        pattern: string;
    }[];
    forbidden: string[];
    preRollMs: number;
}
export interface BenchmarkManifest {
    version: number;
    id: string;
    license: string;
    attribution: string;
    sourceURL: string;
    consentURL: string;
    timingProvenance: string;
    sources: {
        id: string;
        url: string;
        sha256: string;
    }[];
    annotationURL: string;
    annotationSHA256: string;
    speakers: Record<string, {
        id: string;
        region: string;
        nativeLanguage: string;
    }>;
    conditions: {
        id: string;
        source: string;
        speed: number;
        noiseSnrDb?: number;
        seed?: number;
    }[];
    cases: BenchmarkCase[];
}
const idOK = (s: unknown) => typeof s === 'string' && /^[a-zA-Z0-9_-]+$/.test(s);
export function validateBenchmarkManifest(raw: unknown): BenchmarkManifest {
    if (!raw || typeof raw !== 'object')
        throw Error('Expected benchmark manifest.');
    const m = raw as BenchmarkManifest;
    if (m.version !== 1 || !idOK(m.id) || !m.license || !m.attribution || !m.consentURL || !m.timingProvenance || !Array.isArray(m.cases) || !m.cases.length || m.cases.length > 1000 || !Array.isArray(m.sources) || !Array.isArray(m.conditions) || !m.speakers)
        throw Error('Invalid benchmark provenance or shape.');
    if (!m.sources.length || !m.conditions.length || !/^https:\/\//.test(m.sourceURL) || !/^https:\/\//.test(m.consentURL) || !/^https:\/\//.test(m.annotationURL) || !/^[a-f0-9]{64}$/.test(m.annotationSHA256))
        throw Error('Missing source provenance.');
    for (const collection of [m.sources, m.conditions])
        if (new Set(collection.map(item => item.id)).size !== collection.length)
            throw Error('Duplicate source or condition IDs.');
    for (const source of m.sources)
        if (!idOK(source.id) || !/^https:\/\//.test(source.url) || !/^[a-f0-9]{64}$/.test(source.sha256))
            throw Error('Invalid benchmark source.');
    if (new Set(m.cases.map(c => c.id)).size !== m.cases.length)
        throw Error('Duplicate benchmark cases.');
    for (const condition of m.conditions)
        if (!idOK(condition.id) || !m.sources.some(s => s.id === condition.source) || !Number.isFinite(condition.speed) || condition.speed < .75 || condition.speed > 1.5 || condition.noiseSnrDb !== undefined && (!Number.isFinite(condition.noiseSnrDb) || condition.noiseSnrDb < 0 || condition.noiseSnrDb > 60))
            throw Error('Invalid audio condition.');
    for (const c of m.cases) {
        if (!idOK(c.id) || !m.speakers[c.speaker] || !['development', 'held-out'].includes(c.split) || !['question', 'statement', 'negative', 'constraint'].includes(c.kind) || !Number.isFinite(c.sourceStartMs) || c.sourceStartMs < 0 || !Number.isFinite(c.sourceEndMs) || c.sourceEndMs <= c.sourceStartMs || c.sourceEndMs - c.sourceStartMs > 60000 || !c.expectedText || c.expectedText.length > 10000 || typeof c.boundaryReviewed !== 'boolean' || !Array.isArray(c.words) || !c.words.length || !Array.isArray(c.checks) || !Array.isArray(c.forbidden) || !Number.isFinite(c.preRollMs) || c.preRollMs < 0 || c.preRollMs > 1000)
            throw Error('Invalid benchmark case.');
        if (!c.latencyAnchorPattern || c.latencyAnchorPattern.length > 1000 || !new RegExp('(?:' + c.latencyAnchorPattern + ')$', 'i').test(checkText(c.expectedText)))
            throw Error('Latency anchor must match its reference.');
        let previous = -1;
        for (const w of c.words) {
            if (!Number.isFinite(w.startMs) || !Number.isFinite(w.endMs) || w.startMs < previous || w.endMs < w.startMs || w.startMs < c.sourceStartMs - .01 || w.endMs > c.sourceEndMs + .01)
                throw Error('Invalid reference word timing.');
            previous = w.startMs;
        }
        if (c.expectedText !== c.words.map(w => w.text).join(' ') || Math.abs(c.sourceStartMs - c.words[0].startMs) > .02 || Math.abs(c.sourceEndMs - Math.max(...c.words.map(w => w.endMs))) > .02)
            throw Error('Text and crop boundaries must match the ordered reference words.');
        for (const check of c.checks) {
            if (!check.id || !check.category || check.pattern.length > 1000 || !new RegExp(check.pattern, 'i').test(checkText(c.expectedText)))
                throw Error('Check must match the reference.');
        }
        for (const pattern of c.forbidden) {
            if (pattern.length > 1000 || new RegExp(pattern, 'i').test(checkText(c.expectedText)))
                throw Error('Forbidden pattern contradicts reference.');
        }
    }
    return m;
}
export function nearestRank(values: number[], percentile: number): number | null {
    if (!Number.isFinite(percentile) || percentile <= 0 || percentile > 1 || values.some(v => !Number.isFinite(v)))
        throw Error('Invalid percentile values.');
    if (!values.length)
        return null;
    const sorted = [...values].sort((a, b) => a - b);
    return sorted[Math.ceil(percentile * sorted.length) - 1];
}
export function clockCalibration(samples: {
    sentMs: number;
    remoteMs: number;
    receivedMs: number;
}[]) {
    if (!samples.length || samples.some(s => ![s.sentMs, s.remoteMs, s.receivedMs].every(Number.isFinite) || s.receivedMs < s.sentMs))
        throw Error('Invalid clock calibration.');
    const best = [...samples].sort((a, b) => (a.receivedMs - a.sentMs) - (b.receivedMs - b.sentMs))[0];
    return { offsetMs: best.remoteMs - (best.sentMs + best.receivedMs) / 2, uncertaintyMs: (best.receivedMs - best.sentMs) / 2, samples: samples.length };
}
export function referenceLatency(observedBrowserMs: number, browserMinusNodeMs: number, audioOriginNativeNs: string, nativeMinusNodeMs: number, referenceEndMs: number): number {
    const value = (observedBrowserMs - browserMinusNodeMs) - (Number(BigInt(audioOriginNativeNs)) / 1e6 - nativeMinusNodeMs + referenceEndMs);
    if (!Number.isFinite(value))
        throw Error('Invalid latency clock.');
    return value;
}
export interface LatencyObservation {
    valueMs: number | null;
    reason?: string;
    clockUncertaintyMs?: number;
    visible?: boolean;
}
export function latencySummary(observations: LatencyObservation[]) {
    const values = observations.filter(o => o.valueMs !== null).map(o => o.valueMs!);
    const reasons: Record<string, number> = {};
    for (const o of observations)
        if (o.valueMs === null)
            reasons[o.reason ?? 'not-observed'] = (reasons[o.reason ?? 'not-observed'] ?? 0) + 1;
    return { eligible: observations.length, observed: values.length, missing: observations.length - values.length, coverage: observations.length ? values.length / observations.length : null, p50Ms: nearestRank(values, .5), p95Ms: nearestRank(values, .95), minMs: values.length ? Math.min(...values) : null, maxMs: values.length ? Math.max(...values) : null, negativeObservations: values.filter(v => v < 0).length, missingReasons: reasons };
}
export function matchesReference(c: Pick<BenchmarkCase, 'expectedText' | 'latencyAnchorPattern'>, observed: string): boolean {
    const normalized = checkText(observed);
    if (!new RegExp(c.latencyAnchorPattern, 'i').test(normalized))
        return false;
    const ref = checkText(c.expectedText).replace(/\b(?:um|uh|er|erm|mm)\b/g, '').replace(/\s+/g, ' ').trim();
    return (wordErrors(ref, normalized).wer ?? 1) <= .55;
}
export function benchmarkGate(input: {
    sampleCount: number;
    allTimingReviewed: boolean;
    completion: number;
    p95Ms: number | null;
}) {
    if (input.sampleCount < 100 || !input.allTimingReviewed)
        return { status: 'not-qualified', reason: input.sampleCount < 100 ? 'Fewer than 100 eligible independent reference turns.' : 'Reference word boundaries have not been independently reviewed.' };
    return { status: input.completion >= .98 && input.p95Ms !== null && input.p95Ms <= 3000 ? 'pass' : 'fail', reason: 'Joint completion and latency gate; missing observations remain failures.' };
}
/** A later unmatched revision invalidates an earlier match; never backdate stability. */
export function settledCard(events: {
    timeMs: number;
    signature: string;
    matches: boolean;
    visible: boolean;
}[], deadlineMs: number, stableMs = 1000) {
    const last = events.at(-1);
    if (!last?.matches || deadlineMs - last.timeMs < stableMs)
        return null;
    let first = last;
    for (let i = events.length - 2; i >= 0; i--) {
        if (events[i].signature !== last.signature)
            break;
        first = events[i];
    }
    return first;
}
