import type { CaptureState } from "./shared";

interface CapturePort {
    snapshot(): CaptureState;
    start(selection: unknown): CaptureState;
    stop(): Promise<CaptureState>;
}

/** A Stop invalidates source validation as well as an already-started helper. */
export class StartRequests {
    private sequence = 0;
    private pending?: number;
    constructor(private capture: CapturePort, private changed: () => void) {}

    get pendingStart(): boolean { return this.pending !== undefined; }

    begin(): number {
        if (this.pendingStart || this.capture.snapshot().resourcesActive || ["starting", "waiting-audio", "listening", "stopping"].includes(this.capture.snapshot().phase))
            throw new Error("Stop the current request before starting another.");
        const request = ++this.sequence;
        this.pending = request;
        this.changed();
        return request;
    }

    start(selection: unknown, request: unknown): CaptureState {
        this.validate(request);
        // Cancellation is a normal result, not a new Start or an inference error.
        if (request !== this.pending) return this.capture.snapshot();
        try { return this.capture.start(selection); }
        finally { this.pending = undefined; this.changed(); }
    }

    cancel(request: unknown): void {
        this.validate(request);
        if (request !== this.pending) return;
        this.pending = undefined;
        this.changed();
    }

    stop(): Promise<CaptureState> {
        this.pending = undefined;
        this.changed();
        return this.capture.stop();
    }

    private validate(request: unknown): asserts request is number {
        if (!Number.isSafeInteger(request) || (request as number) <= 0)
            throw new Error("Invalid Start request.");
    }
}
