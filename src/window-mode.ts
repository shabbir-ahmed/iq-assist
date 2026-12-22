import type { WindowView } from "./shared";

export interface Bounds { x: number; y: number; width: number; height: number }
export interface WindowPort {
    getNormalBounds(): Bounds;
    isMaximized(): boolean;
    isFullScreen(): boolean;
    unmaximize(): void;
    maximize(): void;
    setBounds(bounds: Bounds): void;
    setMinimumSize(width: number, height: number): void;
    setMaximizable(value: boolean): void;
    setFullScreenable(value: boolean): void;
    setAlwaysOnTop(value: boolean): void;
    isAlwaysOnTop(): boolean;
    isVisible(): boolean;
    isMinimized(): boolean;
    setTitle(title: string): void;
}

// Window presentation only: no capture, recognition, focus or renderer reload.
export class WindowModeController {
    private mode: WindowView["mode"] = "full";
    private revision = 0;
    private fullBounds?: Bounds;
    private compactBounds?: Bounds;
    private wasMaximized = false;
    private pinRequested = false;
    private writingPin = false;
    private recoveries: number[] = [];

    constructor(private window: WindowPort, private workArea: (bounds: Bounds) => Bounds,
        private changed: (state: WindowView) => void, private now: () => number = () => performance.now()) {}

    snapshot(): WindowView {
        return { mode: this.mode, pinned: this.window.isAlwaysOnTop(), revision: this.revision };
    }

    setMode(mode: unknown): WindowView {
        if (mode !== "full" && mode !== "compact") throw new Error("Invalid window mode.");
        if (mode === this.mode) return this.snapshot();
        if (this.window.isFullScreen()) throw new Error("Exit full screen before switching window views.");
        // Revoke the old visit before bounds/style changes can emit native events.
        this.pinRequested = false;
        this.recoveries = [];
        if (mode === "compact") {
            this.fullBounds = this.window.getNormalBounds();
            this.wasMaximized = this.window.isMaximized();
            if (this.wasMaximized) this.window.unmaximize();
            this.window.setMinimumSize(320, 300);
            this.window.setMaximizable(false);
            this.window.setFullScreenable(false);
            const bounds = this.compactBounds ?? {
                x: this.fullBounds.x + this.fullBounds.width - 440,
                y: this.fullBounds.y, width: 440, height: 460,
            };
            this.window.setBounds(this.visibleBounds(bounds));
            this.window.setTitle("Interview Question Assistant — Compact");
        } else {
            this.compactBounds = this.window.getNormalBounds();
            this.window.setMinimumSize(760, 650);
            this.window.setMaximizable(true);
            this.window.setFullScreenable(true);
            if (this.fullBounds) this.window.setBounds(this.visibleBounds(this.fullBounds));
            if (this.wasMaximized) this.window.maximize();
            this.window.setTitle("Interview Question Assistant — Live Transcript");
        }
        // Pinning is opt-in for each compact visit and never leaks into full view.
        this.writePin(false);
        this.mode = mode;
        return this.publish();
    }

    setPinned(value: unknown): WindowView {
        if (typeof value !== "boolean") throw new Error("Pin must be true or false.");
        if (this.mode !== "compact") throw new Error("Pinning is available in Compact view.");
        if (value === this.pinRequested && value === this.window.isAlwaysOnTop()) return this.snapshot();
        this.pinRequested = value;
        this.recoveries = [];
        this.writePin(value);
        return this.publish();
    }

    /** Repair native drift only under the current visit's explicit Pin request.
     * Reads stay native-backed and pure. No show/focus, media dispatch or timer. */
    reconcilePin(): void {
        if (this.writingPin || this.mode !== "compact" || !this.pinRequested ||
            !this.window.isVisible() || this.window.isMinimized() || this.window.isAlwaysOnTop()) return;
        const now = this.now();
        this.recoveries = this.recoveries.filter(at => now - at < 2000);
        if (this.recoveries.length >= 3) {
            this.pinRequested = false;
            this.publish();
            throw new Error("Pin could not stay enabled. Choose Pin again to retry; Stop remains available.");
        }
        this.recoveries.push(now);
        this.writePin(true);
        this.publish();
    }

    private writePin(value: boolean): void {
        this.writingPin = true;
        try {
            this.window.setAlwaysOnTop(value);
            if (value && !this.window.isAlwaysOnTop())
                throw new Error("macOS did not enable Pin. Choose Pin again to retry; Stop remains available.");
        } catch (error) {
            this.pinRequested = false;
            this.publish();
            throw error;
        } finally {
            this.writingPin = false;
        }
    }

    private publish(): WindowView {
        this.revision++;
        const state = this.snapshot();
        this.changed(state);
        return state;
    }

    private visibleBounds(bounds: Bounds): Bounds {
        const area = this.workArea(bounds);
        const width = Math.min(bounds.width, area.width), height = Math.min(bounds.height, area.height);
        return { width, height, x: Math.max(area.x, Math.min(bounds.x, area.x + area.width - width)),
            y: Math.max(area.y, Math.min(bounds.y, area.y + area.height - height)) };
    }
}
