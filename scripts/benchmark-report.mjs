import { referenceLatency, latencySummary, matchesReference, settledCard, benchmarkGate } from '../src/speech-benchmark.ts';
import { scoreFidelity, summarizeFidelity } from '../src/fidelity-score.ts';
export function observation(row, events, channel, visible) {
    if (row.error)
        return { valueMs: null, reason: 'trial-error' };
    events = events.filter(e => e.surface === (visible ? 'render' : 'dom'));
    if (!events.length)
        return { valueMs: null, reason: 'render-observer-did-not-run' };
    if (!row.clock)
        return { valueMs: null, reason: 'clock-anchor-missing' };
    let event;
    if (channel === 'card')
        event = settledCard(events.filter(e => e.channel === 'card').map(e => ({ ...e, matches: matchesReference(row.reference, e.text) })), row.deadlineBrowserMs);
    else
        event = events.find(e => e.channel === channel && matchesReference(row.reference, e.text));
    if (!event)
        return { valueMs: null, reason: channel === 'card' ? 'no-matching-stable-card' : 'no-matching-text' };
    if (visible && !event.visible)
        return { valueMs: null, reason: 'target-not-fully-visible' };
    if (visible && !event.documentVisible)
        return { valueMs: null, reason: 'document-hidden' };
    if (visible && !event.focused)
        return { valueMs: null, reason: 'window-not-focused' };
    return { valueMs: referenceLatency(event.timeMs, row.clock.renderer.offsetMs, row.clock.originNs, row.clock.native.offsetMs, row.referenceEndMs), clockUncertaintyMs: row.clock.renderer.uncertaintyMs + row.clock.native.uncertaintyMs + row.clock.anchorSpreadMs, visible: event.visible };
}
function summarize(rows) {
    const result = { trials: rows.length, independentTurns: new Set(rows.map(r => r.id)).size, fidelity: summarizeFidelity(rows), trialErrors: rows.filter(r => r.error).length, falseQuestionCards: rows.reduce((n, r) => n + (r.falseQuestionCards ?? 0), 0), latency: {} };
    for (const channel of ['interim', 'final', 'card']) {
        const eligible = rows.filter(r => channel !== 'card' || r.kind === 'question');
        result.latency[channel] = Object.fromEntries(['renderOpportunity', 'domAvailable'].map(metric => [metric, latencySummary(eligible.map(r => r.latency[channel][metric]))]));
    }
    const c = result.latency.card.renderOpportunity;
    result.gate = benchmarkGate({ sampleCount: new Set(rows.filter(r => r.kind === 'question').map(r => r.id)).size, allTimingReviewed: rows.every(r => r.reference.boundaryReviewed), completion: c.coverage ?? 0, p95Ms: c.p95Ms });
    return result;
}
export function summarizeReport(report) {
    report.summary = summarize(report.rows);
    report.slices = {};
    for (const key of ['mode', 'condition', 'speaker', 'split', 'kind'])
        report.slices[key] = Object.fromEntries([...new Set(report.rows.map(r => r[key]))].map(value => [value, summarize(report.rows.filter(r => r[key] === value))]));
    report.slices.modeCondition = Object.fromEntries([...new Set(report.rows.map(r => r.mode + '/' + r.condition))].map(key => [key, summarize(report.rows.filter(r => r.mode + '/' + r.condition === key))]));
    const gates = Object.values(report.slices.modeCondition).map(s => s.gate);
    if (gates.some(g => g.status === 'not-qualified'))
        report.summary.gate = { status: 'not-qualified', reason: 'Every mode/condition needs at least 100 independent question turns and independently reviewed boundaries.' };
    else if (!gates.length || gates.some(g => g.status !== 'pass') || report.executionStatus !== 'completed')
        report.summary.gate = { status: 'fail', reason: 'One or more mode/condition completion/latency gates or execution checks failed.' };
    else
        report.summary.gate = { status: 'pass', reason: 'All per-mode/condition card completion/latency gates passed; this is not a full product release qualification.' };
    return report;
}
export function markdownReport(report, attribution) {
    const pct = n => n === null ? 'n/a' : (100 * n).toFixed(1) + '%', ms = n => n === null ? 'n/a' : n.toFixed(0) + ' ms';
    const lines = ['# Real speech benchmark — ' + report.startedAt, '', `Execution: **${report.executionStatus}**. Qualification: **${report.summary.gate.status}**. ${report.summary.gate.reason}`, '', `Human pilot: ${report.summary.independentTurns} unique excerpts, ${report.rows.length} playback trials. ${new Set(report.rows.map(r => r.speaker)).size} speakers, one role-play design meeting; corpus-derived word boundaries are not independently audited.`, '', `Lexical WER: **${pct(report.summary.fidelity.wer)}**. Critical checks: **${report.summary.fidelity.passed}/${report.summary.fidelity.total}**. Forbidden violations: ${report.summary.fidelity.forbiddenViolations}. Trial errors: ${report.summary.trialErrors}. Nonquestion card outputs: ${report.summary.falseQuestionCards}.`, '', '## Latency (success-only nearest-rank percentiles; misses retained in coverage)', '', '| Mode | Metric | Observed / eligible | p50 | p95 | Missing reasons |', '|---|---|---:|---:|---:|---|'];
    if (report.evaluationRole) lines.splice(4, 0, `Extraction evidence role: **${report.evaluationRole}**. Classifier matches recorded source freeze: ${report.classifierMatchesSelectionFreeze ?? 'not declared'}.`, '');
    for (const [mode, s] of Object.entries(report.slices.mode))
        for (const channel of ['interim', 'final', 'card'])
            for (const metric of ['renderOpportunity', 'domAvailable']) {
                const x = s.latency[channel][metric];
                lines.push(`| ${mode} | ${channel} ${metric} | ${x.observed}/${x.eligible} | ${ms(x.p50Ms)} | ${ms(x.p95Ms)} | ${JSON.stringify(x.missingReasons)} |`);
            }
    lines.push('', 'Render opportunity means the target text was fully in the viewport at a double-RAF DOM snapshot. It is not hardware paint measurement. DOM availability includes offscreen text and is reported separately. Clock uncertainty and anchor spread are recorded per trial; forced-alignment boundary error is unquantified. Negative observations are preserved.', '', '## Reproduction and limitations', '', `Manifest SHA256: \`${report.manifestSHA256}\`. Audio and packaged artifact hashes, raw text/revisions, environment, clock samples and all failed trials are in report.json.`, '', 'This small selected meeting set is insufficient for a release claim. Published regions are source metadata, not verified accent classes; inspect the frozen manifest for speaker and language coverage. Human software terminology, numbers/units, overlapping speakers, compressed meeting transport and non-native English remain coverage gaps. Added white noise is a controlled stressor, not a realistic cafe simulation. No microphone or private meeting recording is used.', '', 'Source: [AMI download and CC BY 4.0](https://groups.inf.ed.ac.uk/ami/download/), [consent documentation](https://groups.inf.ed.ac.uk/ami/corpus/ethicsandconsent.shtml), [annotation timing provenance](https://groups.inf.ed.ac.uk/ami/corpus/overview.shtml).', '', attribution);
    return lines.join('\n') + '\n';
}
export function scoreRecordedRow(row) {
    row.hypothesis = row.events?.filter(e => e.surface === 'dom' && e.channel === 'final').at(-1)?.text ?? row.hypothesis ?? '';
    row.score = scoreFidelity({ ...row.reference, text: row.reference.expectedText }, row.hypothesis);
    row.latency = Object.fromEntries(['interim', 'final', 'card'].map(channel => [channel, { renderOpportunity: observation(row, row.events ?? [], channel, true), domAvailable: observation(row, row.events ?? [], channel, false) }]));
    return row;
}
