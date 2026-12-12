import {
	app,
	BrowserWindow,
	ipcMain,
	powerMonitor,
    screen,
	session,
	shell,
} from "electron";
import {
	execFile,
	spawn,
	type ChildProcessWithoutNullStreams,
} from "node:child_process";
import { mkdirSync, appendFileSync } from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { CaptureController } from "./controller";
import { WindowModeController } from "./window-mode";
import type { SourceList, SpeechSupport } from "./shared";

const exec = promisify(execFile);
if (process.env.IQA_RUNTIME_DIR) {
	if (!path.isAbsolute(process.env.IQA_RUNTIME_DIR))
		throw new Error("Runtime directory must be absolute.");
	mkdirSync(process.env.IQA_RUNTIME_DIR, { recursive: true });
	app.setPath("userData", process.env.IQA_RUNTIME_DIR);
}
const helper = app.isPackaged
	? path.join(
			process.resourcesPath,
			"InterviewAudioHelper.app",
			"Contents",
			"MacOS",
			"InterviewAudioHelper",
		)
	: path.join(
			app.getAppPath(),
			"build",
			"native",
			"InterviewAudioHelper.app",
			"Contents",
			"MacOS",
			"InterviewAudioHelper",
		);
const controller = new CaptureController(() =>
	spawn(helper, ["--capture"], { stdio: ["pipe", "pipe", "pipe"] }),
);
let window: BrowserWindow | undefined;
let quitting = false;
let windowMode: WindowModeController;
let tone: ChildProcessWithoutNullStreams | undefined;
let preparation: ReturnType<typeof execFile> | undefined;
const qualificationPath = process.env.IQA_QUALIFICATION_LOG;
let qualificationLogging = Boolean(qualificationPath);
// Qualification logs are opt-in, metadata-only, and never contain source names or audio.
if (qualificationPath && !path.isAbsolute(qualificationPath))
	throw new Error("Qualification log must be an absolute path.");
function sendToWindow(channel: string, state: unknown): void {
    if (window && !window.isDestroyed() && !window.webContents.isDestroyed())
        window.webContents.send(channel, state);
}
controller.on("state", (state) => {
    sendToWindow("capture:changed", state);
	if (qualificationPath && qualificationLogging) {
		const {
			phase,
			generation,
			peak,
			rms,
			callbacks,
			samples,
			stopDurationMs,
			forcedStop,
			cleanupErrors,
			reason,
		} = state;
		try {
			appendFileSync(
				qualificationPath,
				JSON.stringify({
					monotonicMs: performance.now(),
					phase,
					generation,
					peak,
					rms,
					callbacks,
					samples,
					stopDurationMs,
					forcedStop,
					cleanupErrors,
					reason,
				}) + "\n",
				{ mode: 0o600 },
			);
		} catch {
			qualificationLogging = false;
			console.error(
				"Qualification logging failed; audio controls remain available.",
			);
		}
	}
});

async function listSources(): Promise<SourceList> {
	const { stdout } = await exec(helper, ["--list"], {
		timeout: 5000,
		maxBuffer: 2 * 1024 * 1024,
	});
	const result = JSON.parse(stdout.trim());
	if (
		result.type !== "sources" ||
		!Array.isArray(result.sources) ||
		!result.output
	)
		throw new Error("Could not read audio sources.");
	return { sources: result.sources, output: result.output };
}
function stopTone(): void {
	tone?.kill("SIGTERM");
	tone = undefined;
}
async function speechSupport(prepare = false): Promise<SpeechSupport> {
	if (
		prepare &&
		["starting", "waiting-audio", "listening", "stopping"].includes(
			controller.snapshot().phase,
		)
	)
		throw new Error("Stop listening before preparing the model.");
	if (prepare && preparation)
		throw new Error("Model preparation is already running.");
	const operation = exec(
		helper,
		[prepare ? "--prepare-speech" : "--speech-status"],
		{ timeout: prepare ? 600000 : 15000, maxBuffer: 128 * 1024 },
	);
	if (prepare) preparation = operation.child;
	try {
		const { stdout } = await operation;
		const result = JSON.parse(stdout.trim());
		if (
			result.type !== "speech_support" ||
			typeof result.available !== "boolean" ||
			typeof result.ready !== "boolean"
		)
			throw new Error("Invalid model status.");
		return result;
	} catch {
		throw new Error(
			"Could not check or prepare the local English model. Check your connection and retry.",
		);
	} finally {
		if (prepare) preparation = undefined;
	}
}
function registerIPC(): void {
	const handle = (channel: string, fn: (...args: any[]) => unknown) => {
		ipcMain.handle(channel, (event, ...args) => {
			if (
				!window ||
				event.sender !== window.webContents ||
				event.senderFrame !== window.webContents.mainFrame
			) {
				throw new Error("Unauthorized window.");
			}
			return fn(...args);
		});
	};
    handle("window:state", () => windowMode.snapshot());
    handle("window:mode", mode => windowMode.setMode(mode));
    handle("window:pin", pinned => windowMode.setPinned(pinned));
	handle("capture:sources", listSources);
	handle("capture:state", () => controller.snapshot());
	handle("capture:start", (selection) => {
		if (preparation)
			throw new Error("Wait for English model preparation to finish.");
		return controller.start(selection);
	});
	handle("capture:stop", () => controller.stop());
	handle("capture:privacy", () =>
		shell.openExternal(
			"x-apple.systempreferences:com.apple.preference.security",
		),
	);
	handle("capture:stop-tone", stopTone);
	handle("speech:support", () => speechSupport());
	handle("speech:prepare", () => speechSupport(true));
	handle("speech:clear", () => controller.clearTranscript());
	handle("question:capture", () => controller.captureQuestion());
	handle("question:capture-review", (id) => controller.captureFollowUpReview(id));
	handle("question:dismiss-review", (id) => controller.dismissFollowUpReview(id));
	handle("question:pause", (value) => controller.setQuestionPause(value));
	handle("capture:tone", async () => {
		if (tone) return { pid: tone.pid };
		const child = spawn(helper, ["--tone"], {
			stdio: ["pipe", "pipe", "pipe"],
		});
		tone = child;
		child.stdout.resume();
		child.stderr.resume();
		child.on("error", () => {
			if (tone === child) tone = undefined;
		});
		child.on("close", () => {
			if (tone === child) tone = undefined;
		});
		return { pid: child.pid };
	});
}

function createWindow(): void {
	window = new BrowserWindow({
		width: 1040,
		height: 820,
		minWidth: 760,
		minHeight: 650,
		title: "Interview Question Assistant — Live Transcript",
		backgroundColor: "#f4f5f7",
		webPreferences: {
			preload: path.join(__dirname, "preload.cjs"),
			contextIsolation: true,
			nodeIntegration: false,
			sandbox: true,
			webSecurity: true,
			devTools: !app.isPackaged,
		},
	});
    windowMode = new WindowModeController(window, bounds => screen.getDisplayMatching(bounds).workArea,
        state => sendToWindow("window:changed", state));
	window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
	window.webContents.on("will-navigate", (event) => event.preventDefault());
	window.on("close", (event) => {
		if (!quitting) {
			event.preventDefault();
            if (windowMode.snapshot().mode === "compact") {
                // Let the native close callback unwind before resizing its window.
                setImmediate(() => {
                    if (!quitting && window && !window.isDestroyed() && windowMode.snapshot().mode === "compact")
                        windowMode.setMode("full");
                });
            } else app.quit();
		}
	});
	void window.loadFile(path.join(__dirname, "ui", "index.html"));
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
	app.on("second-instance", () => {
		window?.show();
		window?.focus();
	});
	app.whenReady().then(() => {
		session.defaultSession.setPermissionRequestHandler(
			(_webContents, _permission, callback) => callback(false),
		);
		session.defaultSession.setPermissionCheckHandler(() => false);
		registerIPC();
		createWindow();
		powerMonitor.on("suspend", () => {
			void controller.stop();
			stopTone();
		});
		powerMonitor.on("lock-screen", () => {
			void controller.stop();
			stopTone();
		});
	});
	app.on("before-quit", (event) => {
		if (quitting) return;
		event.preventDefault();
		quitting = true;
		stopTone();
		preparation?.kill("SIGTERM");
		preparation = undefined;
		void controller.stop().finally(() => app.quit());
	});
	app.on("window-all-closed", () => app.quit());
}
