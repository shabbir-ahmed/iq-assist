// Reanalyze immutable recorded observations; never replays, changes or injects app text.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { scoreRecordedRow, summarizeReport, markdownReport } from './benchmark-report.mjs';
import { validateBenchmarkManifest } from '../src/speech-benchmark.ts';
const args = process.argv.slice(2), option = (name, fallback) => { const i = args.indexOf(name); return i < 0 ? fallback : args[i + 1]; };
const source = option('--report');
if (!source)
    throw Error('Use --report path/to/report.json');
const sourcePath = path.resolve(source), out = path.resolve(option('--out', path.join(path.dirname(sourcePath), 'analysis-v2')));
if (path.join(out, 'report.json') === sourcePath)
    throw Error('Reanalysis must not overwrite the original recording report.');
const bytes = await readFile(sourcePath), report = JSON.parse(bytes), hash = buffer => createHash('sha256').update(buffer).digest('hex');
const manifestBytes = await readFile(option('--manifest', 'tests/fixtures/real-speech-manifest.json')), manifest = validateBenchmarkManifest(JSON.parse(manifestBytes));
if (hash(manifestBytes) !== report.manifestSHA256)
    throw Error('Recording report uses a different reference manifest.');
for (const row of report.rows) {
    const reference = manifest.cases.find(c => c.id === row.id);
    if (!reference || JSON.stringify(reference) !== JSON.stringify(row.reference))
        throw Error('Recorded reference differs from frozen manifest');
    scoreRecordedRow(row);
}
report.reanalysis = { at: new Date().toISOString(), sourceReportSHA256: hash(bytes), reason: 'Evaluation-only euro symbol/word equivalence; original recognized text, raw events, word references and clocks unchanged.', toolingSHA256: {} };
for (const f of ['src/fidelity-score.ts', 'src/speech-benchmark.ts', 'scripts/benchmark-report.mjs', 'scripts/rescore-speech-benchmark.mjs'])
    report.reanalysis.toolingSHA256[f] = hash(await readFile(f));
summarizeReport(report);
await mkdir(out, { recursive: true });
await writeFile(path.join(out, 'report.json'), JSON.stringify(report, null, 2) + '\n', { mode: 0o600 });
await writeFile(path.join(out, 'REPORT.md'), markdownReport(report, manifest.attribution) + '\nReanalysis: ' + report.reanalysis.reason + ' Original report SHA256: `' + report.reanalysis.sourceReportSHA256 + '`.\n');
console.log('Reanalysis evidence: ' + out);
