export const resumeLimits = { bytes: 10 * 1024 * 1024, pages: 20, text: 30000, timeoutMs: 10000 } as const;
export interface ResumeOrigin {
    kind: "pdf" | "txt";
    name: string;
    bytes: number;
    sha256: string;
    pages?: number;
    parser: "PDFKit" | "UTF-8";
}
export interface ResumeBinding { epoch: number; profileRevision: number }
export interface ResumeImportResult { text: string; origin: ResumeOrigin }
export interface ResumeImportState {
    version: number;
    requestID: number;
    phase: "idle" | "choosing" | "reading" | "ready" | "cancelled" | "error";
    dialogOpen: boolean;
    /** Extraction is still owned after cancellation/failure until its promise settles. */
    cleanupPending?: boolean;
    message: string;
    code?: string;
    result?: ResumeImportResult;
}
export const resumeImportPending = (s?: ResumeImportState) => !!s && (s.dialogOpen || s.cleanupPending || ["choosing", "reading", "ready"].includes(s.phase));
export interface ResumeImportAPI {
    getState(): Promise<ResumeImportState>;
    choose(binding: ResumeBinding): Promise<ResumeImportState>;
    cancel(): Promise<ResumeImportState>;
    apply(requestID: number, replaceConfirmed: boolean): Promise<void>;
    subscribe(callback: (state: ResumeImportState) => void): () => void;
}
