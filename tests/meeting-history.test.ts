import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, readFile, writeFile, appendFile, stat, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { MeetingHistory, replayMeeting, transcriptText, type MeetingEntry } from "../src/meeting-history";
const selection = { scope: "system" as const, processIDs: [], transcribe: true, saveHistory: true, microphone: true };
const entry = (n: number, source: MeetingEntry["source"] = "meeting", final = true): MeetingEntry => ({ source, segment: { id: String(n * 1000), startMs: n * 1000, endMs: n * 1000 + 900, text: `Words ${n}`, final } });
async function fixture(t: any) {
    const dir = await mkdtemp(path.join(tmpdir(), 'iqa-history-'));
    t.after(() => rm(dir, { recursive: true, force: true }));
    return dir;
}
test('history retains the whole session beyond live limits, both sources, and readable private files across relaunch', async t => {
    const dir = await fixture(t), store = new MeetingHistory(path.join(dir, 'meetings'));
    store.begin(7, selection); const id = store.status().activeID!;
    for (let n = 0; n < 650; n++) {
        store.append(7, entry(n)); store.append(7, entry(n, 'microphone'));
        if (n % 40 === 0) await store.flush();
    }
    store.finish('Explicit Stop'); await store.flush(); assert.equal(store.status().error, undefined);
    const reopened = new MeetingHistory(store.directory), detail = await reopened.get(id);
    assert.equal(detail.entries.length, 1300); assert.equal(detail.meeting.status, 'completed');
    assert.deepEqual(detail.entries[0], entry(0));
    const text = await readFile(path.join(store.directory, id, 'transcript.txt'), 'utf8');
    assert.match(text, /Meeting audio/); assert.match(text, /You · microphone/); assert.match(text, /Words 649/);
    assert.equal((await stat(path.join(store.directory, id))).mode & 0o777, 0o700);
    assert.equal((await stat(path.join(store.directory, id, 'transcript.jsonl'))).mode & 0o777, 0o600);
    assert.equal((await reopened.list()).length, 1);
});
test('revisions collapse per source, finalized words stay stable, and tentative tail stays unfinished', () => {
    const records = [entry(1, 'meeting', false), { ...entry(1), segment: { ...entry(1).segment, text: 'Final question?' } },
        entry(1, 'microphone', false), { ...entry(1), segment: { ...entry(1).segment, text: 'Must not replace final' } }];
    const entries = replayMeeting(records.map(r => JSON.stringify(r)).join('\n') + '\n');
    assert.equal(entries.length, 2); assert.equal(entries[0].segment.text, 'Final question?');
    assert.match(transcriptText(entries), /microphone · UNFINISHED/);
});
test('disabled saving creates no meeting, stale generations and late events cannot change saved text', async t => {
    const store = new MeetingHistory(await fixture(t));
    store.begin(1, { ...selection, saveHistory: false }); store.append(1, entry(0)); await store.flush(); assert.deepEqual(await store.list(), []);
    store.begin(2, selection); const id = store.status().activeID!;
    store.append(1, entry(1)); store.append(2, entry(2)); store.finish(); store.append(2, entry(3));
    assert.deepEqual((await store.get(id)).entries, [entry(2)]);
});
test('interrupted sessions recover without dropping earlier text or accepting a torn final line', async t => {
    const store = new MeetingHistory(await fixture(t)); store.begin(1, selection); const id = store.status().activeID!;
    store.append(1, entry(0)); store.append(1, entry(1, 'microphone', false)); await store.flush();
    await appendFile(path.join(store.directory, id, 'transcript.jsonl'), '{"source":');
    const recovered = new MeetingHistory(store.directory); const detail = await recovered.get(id);
    assert.equal(detail.meeting.status, 'interrupted'); assert.equal(detail.entries.length, 2);
    assert.equal(detail.entries[1].segment.final, false);
    assert.match(await readFile(path.join(store.directory, id, 'transcript.txt'), 'utf8'), /UNFINISHED/);
});
test('active deletion, traversal and symlink reads are rejected; stopped deletion removes only its session', async t => {
    const dir = await fixture(t), store = new MeetingHistory(path.join(dir, 'meetings'));
    store.begin(1, selection); const id = store.status().activeID!; await store.flush();
    await assert.rejects(store.remove(id), /Stop/); await assert.rejects(store.get('../elsewhere'), /Invalid meeting ID/);
    store.finish(); await store.flush();
    const other = path.join(dir, 'private.txt'); await writeFile(other, 'outside content');
    const journal = path.join(store.directory, id, 'transcript.jsonl'); await rm(journal); await symlink(other, journal);
    await assert.rejects(store.get(id)); await store.remove(id);
    assert.equal(await readFile(other, 'utf8'), 'outside content'); assert.deepEqual(await store.list(), []);
});
test('a storage failure is visible and does not become a successful complete recording', async t => {
    const dir = await fixture(t), target = path.join(dir, 'not-a-directory'); await writeFile(target, 'blocked');
    const statuses: any[] = [], store = new MeetingHistory(target, status => statuses.push(status));
    await store.flush(); assert.match(store.status().error!, /could not be saved/);
    store.begin(1, selection); store.append(1, entry(0)); store.finish(); await store.flush();
    assert.match(store.status().error!, /could not be saved/); assert.ok(statuses.length > 0);
});
test('new sessions are isolated even while the previous session finish is queued', async t => {
    const store = new MeetingHistory(await fixture(t));
    store.begin(1, selection); const first = store.status().activeID!; store.append(1, entry(1)); store.finish();
    store.begin(3, selection); const second = store.status().activeID!; store.append(1, entry(9)); store.append(3, entry(3)); store.finish();
    assert.deepEqual((await store.get(first)).entries, [entry(1)]);
    assert.deepEqual((await store.get(second)).entries, [entry(3)]);
});
test('corrupt complete records fail explicitly, while only an incomplete final write is ignored', () => {
    assert.throws(() => replayMeeting('{oops}\n'));
    assert.throws(() => replayMeeting(JSON.stringify({ source: 'speaker-guess', segment: entry(0).segment }) + '\n'));
    assert.deepEqual(replayMeeting('{oops'), []);
});
test('an excessive pending write backlog warns instead of claiming a complete archive', async t => {
    const store = new MeetingHistory(await fixture(t)); store.begin(1, selection);
    for (let n = 0; n < 300; n++) store.append(1, entry(n));
    assert.match(store.status().error!, /could not be saved completely/);
    store.finish(); await store.flush();
    assert.equal((await store.list()).some(meeting => meeting.status === 'completed'), false);
});
