import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { parseResumePDF, readResumeFile, decodeResumeTXT } from '../src/resume-reader';
import { ResumeImporter } from '../src/resume-import';
const pdf = Buffer.from('%PDF-1.7\n');
async function withParser(bytes: Buffer, run: (helper: string, dir: string) => Promise<void>) { const dir = await mkdtemp(path.join(os.tmpdir(), 'document-security-')), helper = path.join(dir, 'parser'); try {
    await writeFile(helper, `#!${process.execPath}\nprocess.stdout.write(Buffer.from('${bytes.toString('base64')}','base64'));\n`, { mode: 0o700 });
    await run(helper, dir);
}
finally {
    await rm(dir, { recursive: true, force: true });
} }
test('malformed UTF-8 PDF helper output cannot silently replace source bytes with Unicode replacement characters', async () => { const raw = Buffer.concat([Buffer.from('{"ok":true,"pages":1,"text":"CV '), Buffer.from([0xff]), Buffer.from('"}')]); await withParser(raw, async (helper) => { await assert.rejects(parseResumePDF(pdf, helper, new AbortController().signal), /reader failed/); }); });
test('invalid PDF helper JSON/types/control characters never create a partial successful preview', async () => { for (const raw of ['null', '[]', '{"ok":true,"pages":0,"text":"CV"}', '{"ok":true,"pages":1.5,"text":"CV"}', '{"ok":true,"pages":1,"text":4}', JSON.stringify({ ok: true, pages: 1, text: 'CV\0secret' }), JSON.stringify({ ok: true, pages: 1, text: '\ud800' }), JSON.stringify({ ok: true, pages: 1, text: 'x'.repeat(30001) }), '{}\n{}'])
    await withParser(Buffer.from(raw), async (helper) => { await assert.rejects(parseResumePDF(pdf, helper, new AbortController().signal)); }); });
test('PDF helper output budget stops oversized data instead of accepting a valid-looking prefix', async () => { await withParser(Buffer.from('x'.repeat(512 * 1024 + 1)), async (helper) => { await assert.rejects(parseResumePDF(pdf, helper, new AbortController().signal), /output limit/); }); });
test('helper diagnostics cannot substitute arbitrary filesystem paths or errors into visible PDF failure messages', async () => { await withParser(Buffer.from(JSON.stringify({ ok: false, code: '__proto__', message: '/private/cv-secret.txt' })), async (helper) => { await assert.rejects(parseResumePDF(pdf, helper, new AbortController().signal), e => e instanceof Error && !e.message.includes('/private/') && /corrupt|unreadable/.test(e.message)); }); });
test('shell-like and traversal-looking names are read as selected file data with basename-only provenance', async () => { const dir = await mkdtemp(path.join(os.tmpdir(), 'document-name-')); try {
    const name = 'resume; $(touch SECURITY_MARKER).txt', file = path.join(dir, name), text = 'Software engineer\n<script>window.documentProbe=1</script>\nJavaScript';
    await writeFile(file, text);
    const before = await readFile(file), r = await readResumeFile(file, 'not-used', new AbortController().signal);
    assert.equal(r.text, text);
    assert.equal(r.origin.name, name);
    assert.equal(r.origin.sha256, createHash('sha256').update(before).digest('hex'));
    assert.equal(JSON.stringify(r).includes(dir), false);
    assert.deepEqual(await readFile(file), before);
    await assert.rejects(readFile(path.join(dir, 'SECURITY_MARKER')), { code: 'ENOENT' });
    await assert.rejects(readFile(path.join(process.cwd(), 'SECURITY_MARKER')), { code: 'ENOENT' });
}
finally {
    await rm(dir, { recursive: true, force: true });
} });
test('TXT rejects disguised PDF/archive/RTF while preserving script-like plain text literally', () => { for (const value of ['%PDF-1.7', 'PK\x03\x04payload', '{\\rtf1 content}'])
    assert.throws(() => decodeResumeTXT(Buffer.from(value))); const literal = '<img src=x onerror="window.cvProbe=1">\n=HYPERLINK("https://example.invalid")\n$(do not execute)'; assert.equal(decodeResumeTXT(Buffer.from(literal)), literal); });
test('pre-cancelled file selection never opens a document or launches its parser', async () => { const a = new AbortController(); a.abort(); await assert.rejects(readResumeFile('/does-not-exist.pdf', 'never-executed', a.signal), e => e instanceof Error && e.name === 'AbortError'); });
test('a real stuck parser is killed on importer timeout and cannot replace accepted text', async () => { const dir = await mkdtemp(path.join(os.tmpdir(), 'document-timeout-')), helper = path.join(dir, 'parser'), pidFile = path.join(dir, 'pid'), signalText = 'Existing accepted profile'; let applied = signalText; try {
    await writeFile(helper, `#!${process.execPath}\nrequire('node:fs').writeFileSync(${JSON.stringify(pidFile)},String(process.pid));process.stdin.resume();setInterval(()=>{},1000);\n`, { mode: 0o700 });
    const importer = new ResumeImporter({ chooseFile: async () => '/selected.pdf', extract: (_file, signal) => parseResumePDF(pdf, helper, signal).then(r => ({ text: r.text, origin: { kind: 'pdf', name: 'selected.pdf', bytes: pdf.length, pages: r.pages, parser: 'PDFKit', sha256: 'a'.repeat(64) } })), binding: () => ({ epoch: 0, profileRevision: 0 }), canChoose: () => true, apply: r => { applied = r.text; }, changed: () => { }, timeoutMs: 1200 });
    importer.choose({ epoch: 0, profileRevision: 0 });
    const end = Date.now() + 4000;
    let pid: number | undefined;
    while (Date.now() < end) {
        try {
            pid = Number(await readFile(pidFile, 'utf8'));
        }
        catch { }
        if (importer.snapshot().phase === 'error' && pid) {
            try {
                process.kill(pid, 0);
            }
            catch {
                break;
            }
        }
        await new Promise(r => setTimeout(r, 10));
    }
    assert.ok(pid, 'test child must have started');
    assert.equal(importer.snapshot().code, 'timeout');
    assert.equal(importer.snapshot().result, undefined);
    assert.equal(applied, signalText);
    assert.throws(() => process.kill(pid!, 0));
}
finally {
    await rm(dir, { recursive: true, force: true });
} });
