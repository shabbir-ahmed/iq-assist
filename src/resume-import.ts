import { resumeLimits, resumeImportPending, type ResumeBinding, type ResumeImportResult, type ResumeImportState } from "./resume-import-types";
export class ResumeImportError extends Error {
    constructor(readonly code: string, message: string) { super(message); }
}
export interface ResumeImportDependencies {
    chooseFile(): Promise<string | undefined>;
    extract(file: string, signal: AbortSignal): Promise<ResumeImportResult>;
    binding(): ResumeBinding;
    canChoose(): boolean;
    apply(result: ResumeImportResult, binding: ResumeBinding, replaceConfirmed: boolean): void;
    changed(state: ResumeImportState): void;
    timeoutMs?: number;
}
/** Main-process RAM state. No path or file handle crosses the renderer bridge. */
export class ResumeImporter {
    private state: ResumeImportState = { version: 0, requestID: 0, phase: "idle", dialogOpen: false, message: "Choose a local PDF or UTF-8 TXT, or paste text below." };
    private token = 0;
    private abort?: AbortController;
    private timer?: ReturnType<typeof setTimeout>;
    private sourceBinding?: ResumeBinding;
    private extraction?: Promise<ResumeImportResult>;
    /** Stop/quit waits for actual reader release, independently of UI invalidation. */
    async whenReleased(): Promise<void> { try { await this.extraction; } catch {} }
    constructor(private dependencies: ResumeImportDependencies) {}
    snapshot() { return structuredClone(this.state); }
    get pending() { return resumeImportPending(this.state); }
    private publish(fields: Partial<ResumeImportState>) {
        this.state = { ...this.state, ...fields, version: this.state.version + 1 };
        this.dependencies.changed(this.snapshot());
    }
    private current(token: number) { return token === this.token; }
    private matching(binding: ResumeBinding) {
        const now = this.dependencies.binding();
        return binding.epoch === now.epoch && binding.profileRevision === now.profileRevision;
    }
    private release() { clearTimeout(this.timer); this.timer = undefined; this.abort?.abort(); this.abort = undefined; }
    choose(raw: unknown) {
        const binding = raw as ResumeBinding;
        if (this.pending) throw Error("Finish or cancel the current import first.");
        if (!binding || !Number.isSafeInteger(binding.epoch) || !Number.isSafeInteger(binding.profileRevision) || !this.matching(binding)) throw Error("Practice changed. Review the current profile before importing.");
        if (!this.dependencies.canChoose()) throw Error("Stop Practice, meeting capture, playback and setup before importing a resume. Return to the full app.");
        this.release(); const token = ++this.token;
        this.sourceBinding = { ...binding };
        this.publish({ requestID: token, phase: "choosing", dialogOpen: true, message: "Choose one PDF or UTF-8 TXT. Use Cancel in the file chooser to keep your profile.", result: undefined, code: undefined });
        void this.run(token, { ...binding });
        return this.snapshot();
    }
    private async run(token: number, binding: ResumeBinding) {
        let file: string | undefined;
        try { file = await this.dependencies.chooseFile(); }
        catch { if (this.current(token)) this.fail("chooser", "Could not open the file chooser. Retry, paste text, or add facts manually."); }
        finally { this.publish({ dialogOpen: false }); }
        if (!this.current(token) || this.state.phase !== "choosing") return;
        if (!file) { this.cancel(); return; }
        if (!this.matching(binding)) { this.fail("stale", "The profile changed while choosing. Choose the file again; the current profile is unchanged."); return; }
        const abort = new AbortController(); this.abort = abort;
        this.publish({ phase: "reading", message: "Reading locally… Cancel keeps your current profile unchanged." });
        const deadline = performance.now() + (this.dependencies.timeoutMs ?? resumeLimits.timeoutMs);
        this.timer = setTimeout(() => {
            if (!this.current(token)) return;
            this.fail("timeout", "Import exceeded 10 seconds. The current profile is unchanged. Wait for cleanup, then retry with a simpler file, paste text, or add facts manually.");
        }, this.dependencies.timeoutMs ?? resumeLimits.timeoutMs);
        try {
            const owned = this.dependencies.extract(file, abort.signal);
            this.extraction = owned;
            const released = () => {
                if (this.extraction !== owned) return;
                this.extraction = undefined;
                if (this.state.cleanupPending) this.publish({ cleanupPending: false });
            };
            void owned.then(released, released);
            const result = await owned;
            if (!this.current(token)) return;
            // A due timer can be queued behind a resolved promise/poll callback.
            // Reject results past the absolute deadline even before that timer runs.
            if (performance.now() >= deadline) {
                this.fail("timeout", "Import exceeded 10 seconds. The current profile is unchanged. Wait for cleanup, then retry with a simpler file, paste text, or add facts manually."); return;
            }
            clearTimeout(this.timer); this.timer = undefined; this.abort = undefined;
            if (!this.matching(binding)) { this.fail("stale", "The profile changed during import. Nothing was replaced. Choose the file again."); return; }
            // Validate adapters too; an empty or oversized result is never a successful preview.
            if (!result || typeof result.text !== "string" || !result.text.trim() || result.text.length > resumeLimits.text) throw new ResumeImportError("text_limit", "The extracted text is empty or exceeds 30,000 characters. Paste a shorter excerpt or add facts manually.");
            this.publish({ phase: "ready", result: structuredClone(result), message: "Preview ready. Check extraction order, missing text, names and numbers. Nothing has replaced your current profile." });
        } catch (error) {
            if (!this.current(token)) return;
            if (error instanceof ResumeImportError) this.fail(error.code, error.message);
            else this.fail("read", "Could not read this file locally. Retry, paste text, or add facts manually.");
        }
    }
    private fail(code: string, message: string) {
        ++this.token; this.release(); this.sourceBinding = undefined;
        this.publish({ phase: "error", code, message, result: undefined, cleanupPending: !!this.extraction });
    }
    cancel(message = "Import cancelled. The current profile is unchanged. Paste text, add facts manually, or choose another file.") {
        ++this.token; this.release(); this.sourceBinding = undefined;
        this.publish({ phase: "cancelled", result: undefined, code: undefined, message, cleanupPending: !!this.extraction });
        return this.snapshot();
    }
    apply(requestID: unknown, replaceConfirmed: unknown) {
        if (typeof replaceConfirmed !== "boolean") throw Error("Confirm whether the existing profile may be replaced.");
        this.consume(requestID,(result,binding)=>this.dependencies.apply(result,binding,replaceConfirmed));
    }
    /** Trusted main-process commit, so a single reviewed screen can consume a preview. */
    consume(requestID: unknown, commit:(result:ResumeImportResult,binding:ResumeBinding)=>void) {
        if (!Number.isSafeInteger(requestID) || requestID !== this.state.requestID || this.state.phase !== "ready" || !this.state.result || !this.sourceBinding) throw Error("This import is no longer ready. Choose the file again.");
        if (typeof commit !== "function") throw Error("A trusted import commit is required.");
        if (!this.matching(this.sourceBinding)) { this.fail("stale", "The profile changed after this preview. Nothing was replaced. Choose the file again."); throw Error(this.state.message); }
        if (!this.dependencies.canChoose()) throw Error("Stop other operations before applying imported text.");
        commit(structuredClone(this.state.result), { ...this.sourceBinding });
        ++this.token; this.release(); this.sourceBinding = undefined;
        this.publish({ phase: "idle", result: undefined, code: undefined, message: "Imported text applied. Select excerpts or add facts, then explicitly confirm the included profile." });
    }
}
