import type { MenuItemConstructorOptions } from "electron";
import type { CapturePhase, WindowView } from "./shared";

export type AppCommand = "compact" | "full" | "stop";
export function menuState(input: { phase: CapturePhase; pendingStart: boolean; view: WindowView["mode"]; pickerOpen: boolean; fullScreen: boolean; ready: boolean; quitting: boolean; practiceActive?: boolean; importPending?: boolean }) {
    const usable = input.ready && !input.quitting;
    const switchable = usable && !input.pickerOpen && !input.fullScreen;
    return {
        compact: { enabled: switchable && !input.practiceActive && input.view !== "compact", checked: input.view === "compact" },
        full: { enabled: switchable && input.view !== "full", checked: input.view === "full" },
        stop: { enabled: usable && input.phase !== "stopping" && (input.importPending || input.practiceActive || input.pendingStart || ["starting", "waiting-audio", "listening"].includes(input.phase)) },
    };
}

export function appMenuTemplate(run: (command: AppCommand) => void, development = false): MenuItemConstructorOptions[] {
    return [
        { role: "appMenu" },
        { label: "File", submenu: [{ role: "close" }] },
        { role: "editMenu" },
        { label: "View", submenu: [
            { id: "view-compact", label: "Compact view", type: "radio", accelerator: "CommandOrControl+Shift+M", click: () => run("compact") },
            { id: "view-full", label: "Return to full app", type: "radio", accelerator: "CommandOrControl+Shift+F", click: () => run("full") },
            { type: "separator" }, { role: "resetZoom" }, { role: "zoomIn" }, { role: "zoomOut" },
            { type: "separator" }, { role: "togglefullscreen" },
            ...(development ? [{ type: "separator" as const }, { role: "toggleDevTools" as const }] : []),
        ] },
        { label: "Session", submenu: [
            { id: "session-stop", label: "Stop session", accelerator: "CommandOrControl+Shift+S", click: () => run("stop") },
        ] },
        { role: "windowMenu" },
    ];
}
