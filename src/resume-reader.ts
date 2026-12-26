import { constants } from "node:fs";
import { open } from "node:fs/promises";
import { createHash } from "node:crypto";
import { spawn } from "node:child_process";
import path from "node:path";
import { ResumeImportError } from "./resume-import";
import { resumeLimits, type ResumeImportResult } from "./resume-import-types";
const fail = (code: string, message: string): never => { throw new ResumeImportError(code, message); };
export function validateResumeText(text: string) {
    if (/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(text)) fail("invalid_unicode", "The document contains invalid Unicode text. Export a valid text version or paste a readable excerpt.");
    if (!text.trim()) fail("empty_text", "No readable text was found. Paste text or add facts manually; image-only PDFs need a text version.");
    if (text.length > resumeLimits.text) fail("text_limit", "Text exceeds 30,000 characters. Choose a shorter resume or paste a selected excerpt; nothing was truncated.");
    if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(text)) fail("binary_text", "This file contains unsupported control or binary data. Use a plain UTF-8 TXT, paste text, or add facts manually.");
    return text;
}
export function decodeResumeTXT(bytes: Uint8Array) {
    let text: string;
    try { text = new TextDecoder("utf-8", { fatal: true }).decode(bytes); }
    catch { return fail("utf8", "TXT must be valid UTF-8. Export it as UTF-8, paste the text, or add facts manually."); }
    // Reject disguised document/archive headers; do not treat a renamed PDF as plain text.
    if (/^(?:%PDF-|\{\\rtf|PK\x03\x04)/.test(text)) fail("unsupported", "This is not plain TXT. Choose the original supported PDF or export a UTF-8 text file.");
    return validateResumeText(text);
}
async function readBounded(file: string, signal: AbortSignal) {
    signal.throwIfAborted();
    const fd = await open(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    try {
        const before = await fd.stat();
        if (!before.isFile()) fail("not_regular", "Choose a regular PDF or TXT file; folders, links and special files are unsupported.");
        if (before.size > resumeLimits.bytes) fail("size", "File exceeds 10 MiB. Choose a smaller PDF/TXT or paste an excerpt.");
        if (before.size === 0) fail("empty_file", "This file is empty. Choose another file, paste text, or add facts manually.");
        const chunks: Buffer[] = []; let total = 0;
        while (true) {
            signal.throwIfAborted();
            const chunk = Buffer.alloc(Math.min(65536, resumeLimits.bytes + 1 - total));
            const { bytesRead } = await fd.read(chunk, 0, chunk.length, null);
            if (!bytesRead) break;
            chunks.push(chunk.subarray(0, bytesRead)); total += bytesRead;
            if (total > resumeLimits.bytes) fail("size", "File exceeds 10 MiB. Choose a smaller PDF/TXT or paste an excerpt.");
        }
        signal.throwIfAborted(); const after = await fd.stat();
        if (after.size !== total || after.size !== before.size || after.mtimeMs !== before.mtimeMs || after.ctimeMs !== before.ctimeMs) fail("changed_file", "The file changed while reading. Save it, then choose it again.");
        return Buffer.concat(chunks, total);
    } finally { await fd.close(); }
}
export interface PDFProcessOptions {
    /** Trusted in-process test/configuration only; never supplied by renderer IPC. */
    timeoutMs?: number;
    graceMs?: number;
}
export function parseResumePDF(bytes: Buffer, helper: string, signal: AbortSignal, options: PDFProcessOptions = {}): Promise<{ text: string; pages: number }> {
    signal.throwIfAborted();
    if (!bytes.subarray(0,1024).includes(Buffer.from("%PDF-"))) return Promise.reject(new ResumeImportError("invalid_pdf", "This is not a readable PDF. Export a searchable PDF/TXT, paste text, or add facts manually."));
    return new Promise((resolve, reject) => {
        const child = spawn(helper, ["--pdf"], { stdio: ["pipe", "pipe", "ignore"] });
        const chunks: Buffer[] = [];
        const timeoutMs = options.timeoutMs ?? resumeLimits.timeoutMs;
        const deadline = performance.now() + timeoutMs;
        let total = 0, closed = false, failure: Error | undefined;
        let forced: ReturnType<typeof setTimeout> | undefined;
        const terminate = (error: Error) => {
            if (closed || failure) return;
            failure = error;
            chunks.length = 0;
            child.stdin.destroy();
            child.kill("SIGTERM");
            forced = setTimeout(() => { if (!closed) child.kill("SIGKILL"); }, options.graceMs ?? 250);
            // No early rejection: the caller owns this child until 'close'.
        };
        const aborted = () => terminate(new ResumeImportError("cancelled", "Import cancelled."));
        const timeout = setTimeout(() => terminate(new ResumeImportError("timeout", "The local PDF reader exceeded its time limit. Retry with a simpler file or paste text.")), timeoutMs);
        signal.addEventListener("abort", aborted, { once: true });
        child.on("error", () => {
            failure ??= new ResumeImportError("parser", "The local PDF reader could not start. Rebuild/reinstall the app, or paste text and add facts manually.");
        });
        child.stdin.on("error", () => {});
        child.stdout.on("data", (chunk: Buffer) => {
            if (failure) return;
            total += chunk.length;
            if (total > 512*1024) terminate(new ResumeImportError("text_limit", "PDF text exceeds the supported output limit. Paste a shorter excerpt."));
            else chunks.push(chunk);
        });
        child.on("close", code => {
            closed = true;
            clearTimeout(timeout); clearTimeout(forced);
            signal.removeEventListener("abort", aborted);
            if (failure) { reject(failure); return; }
            if (performance.now() >= deadline) { reject(new ResumeImportError("timeout", "The local PDF reader exceeded its time limit. Retry with a simpler file or paste text.")); return; }
            try {
                const raw=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(Buffer.concat(chunks)));
                if (code !== 0 || raw.ok !== true) {
                    const errors: Record<string,string> = {
                        policy_unavailable:"The local PDF reader could not activate its resource policy. Paste text or use a TXT file; the current profile is unchanged.",
                        encrypted:"Encrypted/password-protected PDFs are unsupported. Export an unprotected text version, paste text, or add facts manually.",
                        pages:"PDF exceeds 20 pages. Choose a shorter document or paste an excerpt.",
                        text_limit:"PDF text exceeds 30,000 characters. Choose a shorter document or paste an excerpt; nothing was truncated.",
                        text_missing:"At least one PDF page has no extractable text. It may be blank or image-only. Check the original, then paste the relevant text or use a searchable PDF/TXT.",
                        invalid_pdf:"The PDF is corrupt or unreadable. Export a searchable PDF/TXT, paste text, or add facts manually.",
                    };
                    const key=typeof raw.code === "string" && Object.hasOwn(errors,raw.code) ? raw.code : "invalid_pdf";
                    reject(new ResumeImportError(key,errors[key])); return;
                }
                if (!Number.isSafeInteger(raw.pages) || raw.pages<1 || raw.pages>resumeLimits.pages || typeof raw.text!=="string") throw Error();
                resolve({ text:validateResumeText(raw.text),pages:raw.pages });
            } catch(error) { reject(error instanceof ResumeImportError ? error : new ResumeImportError("parser", "The local PDF reader failed. Retry with a simpler file, paste text, or add facts manually.")); }
        });
        if (signal.aborted) aborted();
        else child.stdin.end(bytes);
    });
}
export async function readResumeFile(file: string, helper: string, signal: AbortSignal): Promise<ResumeImportResult> {
    const extension=path.extname(file).toLowerCase();
    if (![".pdf",".txt"].includes(extension)) return fail("unsupported", "Choose a PDF or UTF-8 TXT file. Other formats are unsupported; paste text or add facts manually.");
    let bytes: Buffer;
    try { bytes=await readBounded(file,signal); }
    catch(error) {
        if (signal.aborted || error instanceof ResumeImportError) throw error;
        if ((error as NodeJS.ErrnoException).code === "ELOOP") return fail("not_regular", "Symbolic links are unsupported. Choose the original regular PDF/TXT file.");
        return fail("read", "The file could not be read. Check access, choose it again, paste text, or add facts manually.");
    }
    signal.throwIfAborted();
    const extracted=extension === ".pdf" ? await parseResumePDF(bytes,helper,signal) : {text:decodeResumeTXT(bytes)};
    signal.throwIfAborted();
    return {text:extracted.text,origin:{kind:extension === ".pdf" ? "pdf" : "txt",name:path.basename(file).replace(/[\u0000-\u001f\u007f]/g,"�").slice(0,255),bytes:bytes.length,sha256:createHash("sha256").update(bytes).digest("hex"),parser:extension === ".pdf" ? "PDFKit" : "UTF-8",...("pages" in extracted ? {pages:extracted.pages} : {})}};
}
