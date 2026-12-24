/** Main-owned IPC admission, before domain handlers. This is not user-gesture
 * attestation or isolation from a compromised, authorized main renderer. */
export const ipcLimits = { bytes: 256 * 1024, stringBytes: 128 * 1024, nodes: 20000, depth: 16 } as const;
type Argument = "object" | "string" | "number" | "boolean";
const none = [] as const, object = ["object"] as const, string = ["string"] as const, number = ["number"] as const;
export const ipcContracts = {
    "guided-speech:status": none, "guided-speech:record": object, "guided-speech:finish": object, "guided-speech:stop": object,
    "guided-voice:state": none, "guided-voice:refresh": number, "guided-voice:select": ["number", "string"], "guided-voice:play": ["number", "object", "string"], "guided-voice:stop": number,
    "guided:reference": string, "guided:state": none, "guided:action": object, "guided:confirm-pasted": ["object", "string", "object"],
    "guided-import:state": none, "guided-import:choose": object, "guided-import:cancel": none, "guided-import:confirm": ["number", "object"],
    "resume-import:state": none, "resume-import:choose": object, "resume-import:cancel": none, "resume-import:apply": ["number", "boolean"],
    "guided-history:status": none, "guided-history:list": none, "guided-history:session": string, "guided-history:plan-delete": string, "guided-history:remove": string, "guided-history:folder": none,
    "practice-history:status": none, "practice-history:list": none, "practice-history:session": string, "practice-history:profile": string, "practice-history:plan-delete": ["string", "string"], "practice-history:remove": ["string", "string"], "practice-history:load-profile": ["string", "object", "boolean"], "practice-history:folder": none,
    "practice-speech:status": none, "practice-speech:record": object, "practice-speech:finish": object, "practice-speech:stop": object,
    "practice:state": none, "practice:action": object, "practice:reference": string,
    "meetings:list": none, "meetings:get": string, "meetings:remove": string, "meetings:status": none, "meetings:folder": none,
    "window:state": none, "window:mode": string, "window:pin": ["boolean"], "window:picker": ["boolean"],
    "capture:sources": none, "capture:state": none, "capture:begin-start": none, "capture:cancel-start": number, "capture:start": ["object", "number"], "capture:stop": none, "capture:privacy": none, "capture:stop-tone": none, "capture:microphone-status": none,
    "speech:support": none, "speech:prepare": none, "speech:clear": none,
    "question:capture": none, "question:capture-review": string, "question:dismiss-review": string, "question:pause": number, "capture:tone": none,
} as const satisfies Record<string, readonly Argument[]>;
export type IPCChannel = keyof typeof ipcContracts;
const invalid = (): never => {
    throw Error("Invalid IPC request.");
};
function record(v: unknown): v is Record<string, unknown> {
    if (!v || typeof v !== "object" || Array.isArray(v)) return false;
    const prototype = Object.getPrototypeOf(v);
    return prototype === Object.prototype || prototype === null;
}
/** Limit work after Electron has decoded the message, not transport allocation. */
export function validateIPCRequest(channel: IPCChannel, args: unknown[]): void {
    if (!Object.hasOwn(ipcContracts, channel))
        return invalid();
    const spec = ipcContracts[channel];
    if (!Array.isArray(args) || args.length !== spec.length)
        return invalid();
    for (const [i, type] of spec.entries())
        if (type === "object" ? !record(args[i]) : typeof args[i] !== type)
            return invalid();
    let nodes = 0, bytes = 0;
    const ancestors = new WeakSet<object>();
    const visit = (value: unknown, depth: number): void => {
        if (++nodes > ipcLimits.nodes || depth > ipcLimits.depth)
            return invalid();
        if (typeof value === "string") {
            if (value.length > ipcLimits.stringBytes || /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(value))
                return invalid();
            const size = Buffer.byteLength(value, "utf8");
            if (size > ipcLimits.stringBytes)
                return invalid();
            bytes += size;
        }
        else if (typeof value === "number") {
            if (!Number.isFinite(value))
                return invalid();
            bytes += 8;
        }
        else if (value === null || typeof value === "boolean")
            bytes += 4;
        // Existing optional action fields can be undefined; values are never evaluated.
        else if (value === undefined)
            bytes += 1;
        else if (typeof value === "object") {
            if ((Array.isArray(value) && value.length > ipcLimits.nodes) || ancestors.has(value) || (!Array.isArray(value) && !record(value)))
                return invalid();
            ancestors.add(value);
            const keys = Reflect.ownKeys(value);
            if (keys.length > ipcLimits.nodes || nodes + keys.length > ipcLimits.nodes)
                return invalid();
            for (const key of keys) {
                if (typeof key !== "string" || ["__proto__", "prototype", "constructor"].includes(key))
                    return invalid();
                if (Array.isArray(value) && key === "length")
                    continue;
                const descriptor = Object.getOwnPropertyDescriptor(value, key)!;
                if (descriptor.get || descriptor.set)
                    return invalid();
                // Property names are input strings too: apply Unicode/size/node bounds.
                visit(key, depth + 1);
                bytes += 4;
                if (bytes > ipcLimits.bytes)
                    return invalid();
                visit(descriptor.value, depth + 1);
            }
            ancestors.delete(value);
        }
        else
            return invalid();
        if (bytes > ipcLimits.bytes)
            return invalid();
    };
    for (const arg of args)
        visit(arg, 0);
    // Native chooser bindings are capability identifiers, never file-path envelopes.
    if (channel === "resume-import:choose" || channel === "guided-import:choose") {
        const binding = args[0] as Record<string, unknown>;
        if (Object.keys(binding).some(k => !["epoch", "profileRevision"].includes(k)) || ![binding.epoch, binding.profileRevision].every(v => Number.isSafeInteger(v) && Number(v) >= 0))
            return invalid();
    }
    if (channel === "capture:start") {
        const selection = args[0] as Record<string, unknown>;
        if (Object.keys(selection).some(k => !["scope", "processIDs", "transcribe", "recognitionMode", "microphone", "saveHistory"].includes(k)))
            return invalid();
    }
}
interface Frame {
    url: string;
}
interface Contents {
    mainFrame: Frame;
    isDestroyed(): boolean;
    getURL(): string;
}
interface Window {
    webContents: Contents;
    isDestroyed(): boolean;
}
interface Event {
    sender: unknown;
    senderFrame: Frame | null;
}
function sameDocument(value: string, expected: string): boolean {
    const url = new URL(value), document = new URL(expected);
    url.hash = "";
    document.hash = "";
    return url.href === document.href;
}
export function trustedIPCHandler(channel: IPCChannel, getWindow: () => Window | undefined, documentURL: string, handler: (...args: any[]) => unknown) {
    if (!Object.hasOwn(ipcContracts, channel))
        throw Error("Unregistered IPC contract.");
    return (event: Event, ...args: unknown[]): unknown => {
        let authorized = false;
        try {
            const w = getWindow();
            authorized = !!w && !w.isDestroyed() && !w.webContents.isDestroyed()
                && event.sender === w.webContents
                && event.senderFrame === w.webContents.mainFrame && !!event.senderFrame
                && sameDocument(event.senderFrame.url, documentURL)
                && sameDocument(w.webContents.getURL(), documentURL);
        }
        catch {
            authorized = false;
        }
        if (!authorized)
            throw Error("Unauthorized window.");
        validateIPCRequest(channel, args);
        return handler(...args);
    };
}
