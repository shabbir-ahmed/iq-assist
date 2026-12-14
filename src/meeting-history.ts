import { meetingPassages, meetingTime } from "./meeting-display";
import { randomUUID } from "node:crypto";
import { constants } from "node:fs";
import { mkdir, readdir, lstat, open, rename, rm } from "node:fs/promises";
import path from "node:path";
import { readTranscriptSegment, type TranscriptSegment } from "./transcript";
import type { CaptureSelection } from "./shared";

export type TranscriptSource = "meeting" | "microphone";
export interface MeetingEntry { source: TranscriptSource; segment: TranscriptSegment }
export interface MeetingSummary {
    schemaVersion: 1;
    id: string;
    title: string;
    startedAt: string;
    endedAt?: string;
    status: "recording" | "completed" | "interrupted" | "save-error";
    microphone: boolean;
    recognitionMode: "accurate" | "fast";
    reason?: string;
}
export interface MeetingDetail { meeting: MeetingSummary; entries: MeetingEntry[] }
export interface HistoryStatus { directory: string; activeID?: string; error?: string }
export interface MeetingHistoryAPI {
    list(): Promise<MeetingSummary[]>;
    get(id: string): Promise<MeetingDetail>;
    remove(id: string): Promise<void>;
    openFolder(): Promise<void>;
    status(): Promise<HistoryStatus>;
    subscribe(callback: (status: HistoryStatus) => void): () => void;
}
const validID = (id: unknown): id is string => typeof id === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id);
export function transcriptText(entries: MeetingEntry[]): string {
    return meetingPassages(entries).map(s => `[${meetingTime(s.startMs)}–${meetingTime(s.endMs)}] ${s.source === "microphone" ? "You · microphone" : "Meeting audio"}${s.final ? "" : " · UNFINISHED"}\n${s.text}\n`).join("\n");
}
// The journal contains every accepted revision, independent of the bounded live view.
export function replayMeeting(lines: string): MeetingEntry[] {
    const finals = new Map<string, MeetingEntry>();
    let pending: MeetingEntry[] = [];
    const parts = lines.split("\n");
    if (parts.at(-1) !== "") {
        // A complete JSON value may survive a crash without its newline.
        try { JSON.parse(parts.at(-1)!); } catch { parts.pop(); }
    }
    for (const line of parts) {
        if (!line) continue;
        const raw = JSON.parse(line);
        if (!raw || typeof raw !== "object") throw new Error("The saved transcript contains an invalid record.");
        const s = raw.segment;
        if (!["meeting", "microphone"].includes(raw.source) || !s || typeof s.text !== "string" || s.text.length > 16384 ||
            typeof s.final !== "boolean" || !Number.isFinite(s.startMs) || !Number.isFinite(s.endMs) || s.startMs < 0 || s.endMs <= s.startMs) throw new Error("The saved transcript contains an invalid record.");
        const entry: MeetingEntry = { source: raw.source, segment: readTranscriptSegment(s) };
        const key = `${entry.source}:${entry.segment.id}`;
        if (finals.has(key)) continue;
        pending = pending.filter(old => old.source !== entry.source || !(old.segment.id === entry.segment.id ||
            (old.segment.startMs < entry.segment.endMs && entry.segment.startMs < old.segment.endMs)));
        if (!entry.segment.text) continue;
        if (entry.segment.final) finals.set(key, entry); else pending.push(entry);
    }
    return [...finals.values(), ...pending].sort((a, b) => a.segment.startMs - b.segment.startMs || a.source.localeCompare(b.source));
}

/** Main-process-only, serial disk writes. Renderer callers supply IDs, never paths. */
export class MeetingHistory {
    private tail: Promise<void>;
    private active?: { summary: MeetingSummary; generation: number };
    private error?: string;
    private failed = new Map<string, "backlog" | "io">();
    private queued = 0;
    constructor(readonly directory: string, private changed: (status: HistoryStatus) => void = () => {}) {
        this.tail = this.initialize().catch(() => this.storageError());
    }
    status(): HistoryStatus { return { directory: this.directory, activeID: this.active?.summary.id, error: this.error }; }
    private storageError() {
        this.error = "Local history could not be saved completely. Check disk space and folder access. Current live text is still available; do not rely on this session as a complete record.";
        this.changed(this.status());
    }
    private enqueue(work: () => Promise<void>, id?: string, control = false) {
        if (id && this.failed.has(id) && !control) return;
        if (this.queued >= 256 && !control) {
            if (id) this.failed.set(id, "backlog");
            this.storageError();
            return;
        }
        ++this.queued;
        this.tail = this.tail.then(async () => {
            // Drain text accepted before a backlog limit. After an actual IO
            // failure, no later data may append behind a possibly torn record.
            if (!control && id && this.failed.get(id) === "io") return;
            await work();
        }).catch(() => {
            if (id) this.failed.set(id, "io");
            this.storageError();
        }).finally(() => { --this.queued; });
    }
    flush(): Promise<void> { return this.tail; }
    private async initialize() {
        await mkdir(this.directory, { recursive: true, mode: 0o700 });
        for (const entry of await readdir(this.directory, { withFileTypes: true })) {
            if (!entry.isDirectory() || !validID(entry.name)) continue;
            try {
                const meta = await this.metadata(entry.name);
                if (meta.status === "recording") {
                    meta.status = "interrupted";
                    meta.reason = "The app closed before the session finished. The last phrase may be missing or unfinished.";
                    await this.writeMetadata(meta);
                    await this.writeText(meta.id);
                }
            } catch { /* A damaged session is retained; get() reports its error. */ }
        }
    }
    private async sessionPath(id: unknown): Promise<string> {
        if (!validID(id)) throw new Error("Invalid meeting ID.");
        const dir = path.join(this.directory, id);
        const stat = await lstat(dir);
        if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error("Invalid meeting folder.");
        return dir;
    }
    private async read(file: string, limit: number): Promise<string> {
        const handle = await open(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
        try {
            const stat = await handle.stat();
            if (!stat.isFile() || stat.size > limit) throw new Error("This saved meeting is too large or invalid.");
            return await handle.readFile("utf8");
        } finally { await handle.close(); }
    }
    private async metadata(id: string): Promise<MeetingSummary> {
        const dir = await this.sessionPath(id);
        const meta = JSON.parse(await this.read(path.join(dir, "session.json"), 16384));
        const validDate = (value: unknown): value is string => typeof value === "string" &&
            Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;
        if (!meta || meta.schemaVersion !== 1 || meta.id !== id || typeof meta.title !== "string" || meta.title.length > 200 ||
            !validDate(meta.startedAt) || (meta.endedAt !== undefined && !validDate(meta.endedAt)) ||
            typeof meta.microphone !== "boolean" || !["accurate", "fast"].includes(meta.recognitionMode) ||
            (meta.reason !== undefined && (typeof meta.reason !== "string" || meta.reason.length > 2000)) ||
            !["recording", "completed", "interrupted", "save-error"].includes(meta.status)) throw new Error("Invalid saved meeting metadata.");
        if (this.failed.has(id)) meta.status = "save-error";
        return meta;
    }
    private async writeMetadata(summary: MeetingSummary) {
        const dir = await this.sessionPath(summary.id);
        const temp = path.join(dir, `${randomUUID()}.tmp`);
        const handle = await open(temp, "wx", 0o600);
        try { await handle.writeFile(JSON.stringify(summary, null, 2) + "\n"); await handle.sync(); }
        finally { await handle.close(); }
        await rename(temp, path.join(dir, "session.json"));
    }
    begin(generation: number, selection: CaptureSelection): void {
        if (!selection.saveHistory) return;
        if (this.active) throw new Error("Finish the current meeting history before another Start.");
        // Reserve room for the current archive's finalization. A rapid sequence
        // of new sessions must not create an unbounded queue of control writes.
        if (this.queued >= 254) { this.storageError(); return; }
        this.error = undefined;
        const summary: MeetingSummary = { schemaVersion: 1, id: randomUUID(), title: "Meeting", startedAt: new Date().toISOString(),
            status: "recording", microphone: !!selection.microphone, recognitionMode: selection.recognitionMode ?? "accurate" };
        this.active = { summary, generation };
        this.enqueue(async () => {
            await mkdir(path.join(this.directory, summary.id), { mode: 0o700 });
            const handle = await open(path.join(this.directory, summary.id, "transcript.jsonl"), "wx", 0o600);
            await handle.close();
            await this.writeMetadata(summary);
        }, summary.id, true);
        this.changed(this.status());
    }
    append(generation: number, entry: MeetingEntry): void {
        const active = this.active;
        if (!active || generation !== active.generation) return;
        // Serialize now so caller mutations cannot alter an already accepted record.
        const line = JSON.stringify(entry) + "\n";
        this.enqueue(async () => {
            const dir = await this.sessionPath(active.summary.id);
            const handle = await open(path.join(dir, "transcript.jsonl"), constants.O_APPEND | constants.O_WRONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
            try {
                if (!(await handle.stat()).isFile()) throw new Error("Invalid transcript file.");
                await handle.writeFile(line); await handle.datasync();
            } finally { await handle.close(); }
        }, active.summary.id);
    }
    finish(reason?: string, incomplete = false): void {
        const active = this.active;
        if (!active) return;
        this.active = undefined;
        const summary: MeetingSummary = { ...active.summary, endedAt: new Date().toISOString(), status: incomplete ? "interrupted" : "completed", reason };
        this.enqueue(async () => {
            try { await this.writeText(summary.id); }
            catch { this.failed.set(summary.id, "io"); this.storageError(); }
            const failed = this.failed.has(summary.id);
            await this.writeMetadata(failed ? { ...summary, status: "save-error", reason: "The local transcript is incomplete because some writes could not be saved. Available earlier text is retained." } : summary);
        }, summary.id, true);
        this.changed(this.status());
    }
    private async readDetail(id: string): Promise<MeetingDetail> {
        const meeting = await this.metadata(id), dir = await this.sessionPath(id);
        const entries = replayMeeting(await this.read(path.join(dir, "transcript.jsonl"), 128 * 1024 * 1024));
        return { meeting, entries };
    }
    private async writeText(id: string) {
        const detail = await this.readDetail(id), dir = await this.sessionPath(id);
        const temp = path.join(dir, `${randomUUID()}.tmp`);
        const handle = await open(temp, "wx", 0o600);
        try { await handle.writeFile(transcriptText(detail.entries)); await handle.sync(); } finally { await handle.close(); }
        await rename(temp, path.join(dir, "transcript.txt"));
    }
    async list(): Promise<MeetingSummary[]> {
        await this.flush();
        const meetings: MeetingSummary[] = [];
        for (const dir of await readdir(this.directory, { withFileTypes: true })) {
            if (!dir.isDirectory() || !validID(dir.name)) continue;
            try { meetings.push(await this.metadata(dir.name)); } catch {
                this.error = "Some saved meetings could not be read. Their files are retained in the local folder.";
                this.changed(this.status());
            }
        }
        return meetings.sort((a, b) => b.startedAt.localeCompare(a.startedAt));
    }
    async get(id: string): Promise<MeetingDetail> { await this.flush(); return this.readDetail(id); }
    async remove(id: string): Promise<void> {
        if (id === this.active?.summary.id) throw new Error("Stop listening before deleting the active meeting.");
        await this.flush();
        if (id === this.active?.summary.id) throw new Error("Stop listening before deleting the active meeting.");
        const dir = await this.sessionPath(id);
        await rm(dir, { recursive: true });
        this.changed(this.status());
    }
}
