import { trustedIPCHandler, type IPCChannel } from "./ipc-security";
import { pathToFileURL } from "node:url";
import {guidedReviewReference} from "./guided-review";
import {
	app,
	BrowserWindow,
    dialog,
	ipcMain,
    Menu,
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
import { ResumeImporter } from "./resume-import";
import { readResumeFile } from "./resume-reader";
import { GuidedSpeech } from "./guided-speech";
import { GuidedVoice } from "./guided-voice";
import { GuidedInterviewController } from "./guided-interview";
import { PracticeSpeech } from "./practice-speech";
import { GuidedHistory } from "./guided-history";
import { PracticeHistory } from "./practice-history";
import { PracticeController } from "./practice";
import { practiceReference } from "./practice-bank";
import { MeetingHistory } from "./meeting-history";
import { CaptureController } from "./controller";
import { WindowModeController } from "./window-mode";
import { StartRequests } from "./start-requests";
import { appMenuTemplate, menuState, type AppCommand } from "./app-menu";
import type { CapturePhase, SourceList, SpeechSupport } from "./shared";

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
let applicationMenu: Menu | undefined;
let lastMenuState = "";
let pickerOpen = false;
let capturePhase: CapturePhase = "idle";
let interruptionReason: string | undefined;
const startRequests = new StartRequests(controller, () => refreshMenu());
let tone: ChildProcessWithoutNullStreams | undefined;
let preparation: ReturnType<typeof execFile> | undefined;
const practice = new PracticeController(state => { practiceHistory.observe(state); sendToWindow("practice:changed", state); refreshMenu(); },
    () => !quitting && !guidedSpeech.busy && !guidedVoice.busy && !guided.ownsSession && !guidedResume.pending && !practiceSpeech.busy && !practiceHistory.busy && !guidedHistory.busy && !pickerOpen && !resumeImport.pending && !tone && !preparation && !startRequests.pendingStart &&
        !["starting", "waiting-audio", "listening", "stopping"].includes(capturePhase) && windowMode?.snapshot().mode === "full");
const practiceSpeech = new PracticeSpeech({
    spawn:()=>spawn(helper,["--practice-microphone"],{stdio:["pipe","pipe","pipe"]}),
    canRecord:()=>!quitting&&!guidedSpeech.busy && !guidedVoice.busy && !guided.ownsSession&&!guidedResume.pending&&!pickerOpen&&!resumeImport.pending&&!practiceHistory.busy && !guidedHistory.busy&&!tone&&!preparation&&!startRequests.pendingStart&&
        !["starting","waiting-audio","listening","stopping"].includes(capturePhase)&&windowMode?.snapshot().mode==="full",
    begin:(binding,generation)=>{practice.beginSpeech(binding,generation);},
    recording:(binding,generation)=>{practice.speechRecording(binding,generation);},
    transcript:(binding,generation,segments)=>{practice.speechTranscript(binding,generation,segments);},
    seal:(binding,generation,status,message,incomplete,truncated)=>{practice.sealSpeech(binding,generation,status,message,incomplete,truncated);},
    changed:state=>sendToWindow("practice-speech:changed",state),
});
const resumeParser = app.isPackaged ? path.join(process.resourcesPath, "ResumeTextHelper") : path.join(app.getAppPath(), "build/native/ResumeTextHelper");
function canImportResume() {
    return !!window && !quitting && !guidedSpeech.busy && !guidedVoice.busy && !guided.ownsSession && !guidedResume.pending && !practiceSpeech.busy && !practiceHistory.busy && !guidedHistory.busy && !practice.active && !pickerOpen && !tone && !preparation && !startRequests.pendingStart &&
        !["starting","waiting-audio","listening","stopping"].includes(capturePhase) && windowMode?.snapshot().mode === "full";
}
const resumeImport = new ResumeImporter({
    chooseFile: async () => {
        const selection=await dialog.showOpenDialog(window!, { title:"Import resume locally", buttonLabel:"Preview text", properties:["openFile"], filters:[{name:"Resume documents",extensions:["pdf","txt"]}] });
        return selection.canceled ? undefined : selection.filePaths[0];
    },
    extract:(file,signal)=>readResumeFile(file,resumeParser,signal),
    binding:()=>{const s=practice.snapshot();return {epoch:s.epoch,profileRevision:s.profile.revision};},
    canChoose:canImportResume,
    apply:(result,binding,replace)=>{practice.applyImportedResume(result,binding,replace);},
    changed:state=>{sendToWindow("resume-import:changed",state);refreshMenu();},
});
function guidedFree() {
    return !guidedSpeech.busy && !guidedVoice.busy && !quitting && !practice.active && !practiceSpeech.busy && !practiceHistory.busy && !guidedHistory.busy && !resumeImport.pending && !pickerOpen && !tone && !preparation && !startRequests.pendingStart &&
        !["starting","waiting-audio","listening","stopping"].includes(capturePhase) && windowMode?.snapshot().mode === "full";
}
const guided = new GuidedInterviewController(state=>{guidedVoice.observe(state);guidedSpeech.observe(state);guidedHistory.observe(state);sendToWindow("guided:changed",state);refreshMenu();},guidedFree);
const guidedResume = new ResumeImporter({
    chooseFile:async()=>{const selection=await dialog.showOpenDialog(window!,{title:"Import CV for guided interview",buttonLabel:"Review CV",properties:["openFile"],filters:[{name:"Resume documents",extensions:["pdf","txt"]}]});return selection.canceled?undefined:selection.filePaths[0];},
    extract:(file,signal)=>readResumeFile(file,resumeParser,signal),
    binding:()=>guided.binding(),canChoose:()=>!guided.hasSession&&guidedFree(),
    apply:()=>{throw Error("Use the guided one-screen confirmation.");},
    changed:state=>{sendToWindow("guided-import:changed",state);refreshMenu();}
});
const voiceHelper=app.isPackaged?path.join(process.resourcesPath,"GuidedVoiceHelper"):path.join(app.getAppPath(),"build/native/GuidedVoiceHelper");
const guidedVoice=new GuidedVoice({
    list:async signal=>{const {stdout}=await exec(voiceHelper,["--list"],{signal,timeout:5000,maxBuffer:256*1024});return JSON.parse(stdout.trim());},
    spawn:()=>spawn(voiceHelper,["--play"],{stdio:["pipe","pipe","pipe"]}),
    resolve:(binding,purpose)=>{
        // Playback owns output only. A session may already own the text coordinator.
        if(quitting||guidedSpeech.busy||practice.active||practiceSpeech.busy||guidedHistory.busy||practiceHistory.busy||resumeImport.pending||guidedResume.pending||pickerOpen||tone||preparation||startRequests.pendingStart||["starting","waiting-audio","listening","stopping"].includes(capturePhase)||windowMode?.snapshot().mode!=="full")throw Error("Stop competing sessions or setup before voice playback.");
        return guided.playbackTarget(binding,purpose);
    },
    changed:state=>{sendToWindow("guided-voice:changed",state);refreshMenu();}
});
const guidedSpeech=new GuidedSpeech({
    coordinator:guided,spawn:()=>spawn(helper,["--practice-microphone"],{stdio:["pipe","pipe","pipe"]}),
    canRecord:()=>!quitting&&!guidedVoice.busy&&!practice.active&&!practiceSpeech.busy&&!practiceHistory.busy && !guidedHistory.busy&&!resumeImport.pending&&!guidedResume.pending&&!pickerOpen&&!tone&&!preparation&&!startRequests.pendingStart&&!["starting","waiting-audio","listening","stopping"].includes(capturePhase)&&windowMode?.snapshot().mode==="full",
    changed:state=>{sendToWindow("guided-speech:changed",state);refreshMenu();}
});
const guidedTimer=setInterval(()=>guided.tick(),250);guidedTimer.unref();
const guidedHistory = new GuidedHistory(path.join(app.getPath("userData"),"guided"),status=>sendToWindow("guided-history:changed",status));
const practiceHistory = new PracticeHistory(path.join(app.getPath("userData"),"practice"),status=>sendToWindow("practice-history:changed",status));
const history = new MeetingHistory(path.join(app.getPath("userData"), "meetings"), status => sendToWindow("meetings:changed", status));
controller.on("session-start", ({ generation, selection }) => { interruptionReason = undefined; history.begin(generation, selection); });
controller.on("transcript-segment", ({ generation, source, segment }) => history.append(generation, { source, segment }));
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
    capturePhase = state.resourcesActive&&["stopped","error"].includes(state.phase)?"waiting-audio":state.phase;
    maintainCompactPin();
    if (["stopped", "error"].includes(state.phase)) {
        history.finish(interruptionReason ?? state.message,
            !!interruptionReason || state.phase === "error" || !!state.forcedStop || state.cleanupErrors.length > 0 || state.transcription?.status === "error" || state.microphone?.status === "error" || (!!state.reason && state.reason !== "user_stop"));
        interruptionReason = undefined;
    }
    sendToWindow("capture:changed", state);
    refreshMenu();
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

function maintainCompactPin(): void {
    if (quitting || !window || window.isDestroyed() || !windowMode) return;
    try { windowMode.reconcilePin(); }
    catch (error) { sendToWindow("window:command-error", error instanceof Error ? error.message : "Pin could not be maintained. Choose Pin again to retry; Stop remains available."); }
}

function commandState() {
    const ready = !!window && !window.isDestroyed() && !window.webContents.isDestroyed();
    return menuState({ phase: capturePhase, pendingStart: startRequests.pendingStart,
        view: ready ? windowMode.snapshot().mode : "full", pickerOpen:pickerOpen || resumeImport.pending || guidedResume.pending,
        fullScreen: ready ? window!.isFullScreen() : false, ready, quitting, practiceActive: practice.active || guided.ownsSession || guidedVoice.busy || guidedSpeech.busy, importPending:resumeImport.pending || guidedResume.pending });
}
function refreshMenu(): void {
    if (!applicationMenu) return;
    const state = commandState(), signature = JSON.stringify(state);
    if (signature === lastMenuState) return;
    lastMenuState = signature;
    for (const [id, value] of [["view-compact", state.compact], ["view-full", state.full], ["session-stop", state.stop]] as const) {
        const item = applicationMenu.getMenuItemById(id);
        if (item) {
            item.enabled = value.enabled;
            // Selecting the current radio item clears its sibling natively.
            // Assigning false to its sibling can select that sibling on macOS.
            if ("checked" in value && value.checked) item.checked = true;
        }
    }
}
function stopSession(reason?: string) {
    guidedVoice.cancelAll();
    guidedSpeech.interrupt();
    guided.stop(reason ? "Guided interview interrupted. Accepted wording is frozen; start a new interview explicitly." : undefined);
    if (guidedResume.pending) guidedResume.cancel();
    practiceSpeech.stop();
    if (resumeImport.pending) resumeImport.cancel();
    practice.stop(reason ? "Practice interrupted. Review your accepted draft, then explicitly Resume when ready." : undefined);
    if (reason) interruptionReason = reason;
    const operation = startRequests.stop();
    // Invalidate renderer-side source validation immediately as well.
    sendToWindow("capture:stop-requested", null);
    return Promise.all([operation,practiceSpeech.release(),guidedVoice.release(),guidedSpeech.release(),resumeImport.whenReleased(),guidedResume.whenReleased()]).then(([state])=>state);
}
function runMenuCommand(command: AppCommand): void {
    if (!commandState()[command].enabled) { lastMenuState = ""; refreshMenu(); return; }
    if (command === "stop") {
        void stopSession().catch(() => sendToWindow("window:command-error", "Could not stop cleanly. Quit the app to terminate its helper."));
        return;
    }
    try { windowMode.setMode(command === "compact" ? "compact" : "full"); }
    catch { sendToWindow("window:command-error", "Could not change window view. Exit full screen and try again."); }
    finally { refreshMenu(); }
}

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
    if (prepare && (guidedSpeech.busy||guidedVoice.busy||guided.ownsSession||guidedResume.pending)) throw Error("End the guided interview or discard its CV preview before preparing assets.");
    if (prepare && resumeImport.pending) throw new Error("Apply or cancel the resume import before preparing the speech model.");
    if (prepare && (practice.active||practiceSpeech.busy)) throw new Error("Stop Practice before preparing the speech model.");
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
	const documentURL = pathToFileURL(path.join(__dirname, "ui", "index.html")).href;
	const handle = (channel: IPCChannel, fn: (...args: any[]) => unknown) => {
		ipcMain.handle(channel, trustedIPCHandler(channel, () => window, documentURL, fn));
	};
    handle("guided-speech:status",()=>guidedSpeech.snapshot());
    handle("guided-speech:record",binding=>{if(quitting)throw Error("The app is quitting.");return guidedSpeech.record(binding);});
    handle("guided-speech:finish",binding=>guidedSpeech.finish(binding));
    handle("guided-speech:stop",binding=>guidedSpeech.stop(binding));
    handle("guided-voice:state",()=>guidedVoice.snapshot());
    handle("guided-voice:refresh",version=>{if(quitting)throw Error("The app is quitting.");return guidedVoice.refresh(version);});
    handle("guided-voice:select",(version,id)=>{if(quitting)throw Error("The app is quitting.");return guidedVoice.select(version,id);});
    handle("guided-voice:play",(version,binding,purpose)=>guidedVoice.play(version,binding,purpose));
    handle("guided-voice:stop",generation=>{if(!Number.isSafeInteger(generation)||generation<0)throw Error("Use Stop for the current playback.");return guidedVoice.stop(generation);});
    handle("guided:reference",async id=>{
        const reference=guidedReviewReference(id);if(!reference?.url.startsWith("https://"))throw Error("Unknown Guided review reference.");
        await shell.openExternal(reference.url);
    });
    handle("guided:state",()=>guided.snapshot());
    handle("guided:action",command=>{
        if(quitting)throw Error("The app is quitting.");
        if(["start","resume"].includes(command?.action?.type)&&guidedResume.pending)throw Error("Confirm or discard the guided CV preview first.");
        return guided.act(command);
    });
    handle("guided:confirm-pasted",(binding,text,review)=>{
        if(guidedResume.pending)throw Error("Discard the import preview before confirming pasted text.");
        return guided.confirmSource({text},binding,review);
    });
    handle("guided-import:state",()=>guidedResume.snapshot());
    handle("guided-import:choose",binding=>guidedResume.choose(binding));
    handle("guided-import:cancel",()=>guidedResume.cancel());
    handle("guided-import:confirm",(requestID,review)=>{
        guidedResume.consume(requestID,(result,binding)=>{guided.confirmSource(result,binding,review);});
        return guided.snapshot();
    });
    handle("resume-import:state",()=>resumeImport.snapshot());
    handle("resume-import:choose",binding=>resumeImport.choose(binding));
    handle("resume-import:cancel",()=>resumeImport.cancel());
    handle("resume-import:apply",(requestID,replace)=>resumeImport.apply(requestID,replace));
    handle("guided-history:status",()=>guidedHistory.status());
    handle("guided-history:list",()=>guidedHistory.list());
    handle("guided-history:session",id=>guidedHistory.session(id));
    handle("guided-history:plan-delete",id=>guidedHistory.planDelete(id));
    handle("guided-history:remove",token=>guidedHistory.remove(token));
    handle("guided-history:folder",async()=>{await guidedHistory.flush();const error=await shell.openPath(guidedHistory.directory);if(error)throw Error("Could not open the Guided folder.");});
    handle("practice-history:status",()=>practiceHistory.status());
    handle("practice-history:list",()=>practiceHistory.list());
    handle("practice-history:session",id=>practiceHistory.session(id));
    handle("practice-history:profile",id=>practiceHistory.profile(id));
    handle("practice-history:plan-delete",(kind,id)=>practiceHistory.planDelete(kind,id));
    handle("practice-history:remove",(token,scope)=>practiceHistory.remove(token,scope));
    handle("practice-history:load-profile",async(id,binding,replace)=>{
        if(quitting||guidedSpeech.busy||guidedVoice.busy||guided.ownsSession||guidedResume.pending||practice.active||practiceSpeech.busy||resumeImport.pending||guidedHistory.busy||practiceHistory.busy)throw Error("Stop Practice and finish/cancel pending import/storage work before loading a profile.");
        if(typeof replace!=="boolean")throw Error("Confirm replacement explicitly.");
        const epoch=practiceHistory.deletionEpoch,profile=await practiceHistory.profile(id);
        if(epoch!==practiceHistory.deletionEpoch||guidedHistory.busy||practiceHistory.busy||practiceSpeech.busy||guidedSpeech.busy||guidedVoice.busy||guided.ownsSession||guidedResume.pending||resumeImport.pending||quitting)throw Error("Practice history changed. Select the profile again.");
        practice.loadRememberedProfile(profile,binding,replace);
    });
    handle("practice-history:folder",async()=>{await practiceHistory.flush();const error=await shell.openPath(practiceHistory.directory);if(error)throw Error("Could not open the Practice folder.");});
    handle("practice-speech:status",()=>practiceSpeech.snapshot());
    handle("practice-speech:record",binding=>practiceSpeech.record(binding));
    handle("practice-speech:finish",binding=>practiceSpeech.finish(binding));
    handle("practice-speech:stop",binding=>practiceSpeech.stop(binding));
    handle("practice:state", () => practice.snapshot());
    handle("practice:action", command => {if(quitting)throw Error("The app is quitting.");if(guidedSpeech.busy||guidedVoice.busy||guided.ownsSession||guidedResume.pending)throw Error("End the guided interview or discard its import before changing manual Practice.");const state=practice.command(command);if(command?.action?.type==="end")practiceSpeech.stop();return state;});
    handle("practice:reference", async id => {
        if (typeof id !== "string") throw new Error("Unknown reference.");
        const reference = practiceReference(id);
        if (!reference?.url || !reference.url.startsWith("https://")) throw new Error("This note has no external source.");
        await shell.openExternal(reference.url);
    });
    handle("meetings:list", () => history.list());
    handle("meetings:get", id => history.get(id));
    handle("meetings:remove", id => history.remove(id));
    handle("meetings:status", () => history.status());
    handle("meetings:folder", async () => {
        await history.flush();
        const error = await shell.openPath(history.directory);
        if (error) throw new Error("Could not open the local meeting folder.");
    });
    handle("window:state", () => windowMode.snapshot());
    handle("window:mode", mode => {
        if (mode === "compact" && (guidedSpeech.busy||guidedVoice.busy||guided.ownsSession||guidedResume.pending)) throw Error("End the guided interview or discard its CV preview before Compact view.");
        if (mode === "compact" && resumeImport.pending) throw new Error("Apply or cancel the resume import before opening Compact view.");
        if (mode === "compact" && (practice.active||practiceSpeech.busy)) throw new Error("Stop Practice before opening the meeting Compact view.");
        return windowMode.setMode(mode);
    });
    handle("window:pin", pinned => windowMode.setPinned(pinned));
    handle("window:picker", open => {
        if (typeof open !== "boolean") throw new Error("Invalid picker state.");
        if (open && (guidedSpeech.busy||guidedVoice.busy||guided.ownsSession||guidedResume.pending)) throw Error("End the guided interview or discard its CV preview before selecting audio processes.");
        if (open && resumeImport.pending) throw new Error("Apply or cancel the resume import before choosing audio processes.");
        pickerOpen = open;
        refreshMenu();
    });
	handle("capture:sources", listSources);
	handle("capture:state", () => controller.snapshot());
    handle("capture:begin-start", () => {
        if (guidedSpeech.busy||guidedVoice.busy||guided.ownsSession||guidedResume.pending) throw new Error("End the guided interview or discard its CV preview before meeting capture.");
        if (resumeImport.pending) throw new Error("Apply or cancel the resume import before starting meeting capture.");
        if (practice.active||practiceSpeech.busy) throw new Error("Stop Practice and wait for microphone teardown before starting meeting capture.");
        if (quitting) throw new Error("The app is quitting.");
        if (preparation) throw new Error("Wait for English model preparation to finish.");
        if (pickerOpen) throw new Error("Close the audio process picker before starting.");
        return startRequests.begin();
    });
    handle("capture:cancel-start", request => startRequests.cancel(request));
    handle("capture:start", (selection, request) => {
        if (guidedSpeech.busy||guidedVoice.busy||guided.ownsSession||guidedResume.pending) throw new Error("End the guided interview or discard its CV preview before meeting capture.");
        if (resumeImport.pending) throw new Error("Apply or cancel the resume import before starting meeting capture.");
        if (practice.active||practiceSpeech.busy) throw new Error("Stop Practice and wait for microphone teardown before starting meeting capture.");
        if (preparation) throw new Error("Wait for English model preparation to finish.");
        if (pickerOpen) throw new Error("Close the audio process picker before starting.");
        return startRequests.start(selection, request);
    });
    handle("capture:stop", () => stopSession());
	handle("capture:privacy", () =>
		shell.openExternal(
			"x-apple.systempreferences:com.apple.preference.security",
		),
	);
	handle("capture:stop-tone", stopTone);
    handle("capture:microphone-status", async () => {
        const { stdout } = await exec(helper, ["--microphone-status"], { timeout: 5000 });
        return JSON.parse(stdout);
    });
	handle("speech:support", () => speechSupport());
	handle("speech:prepare", () => speechSupport(true));
	handle("speech:clear", () => controller.clearTranscript());
	handle("question:capture", () => controller.captureQuestion());
	handle("question:capture-review", (id) => controller.captureFollowUpReview(id));
	handle("question:dismiss-review", (id) => controller.dismissFollowUpReview(id));
	handle("question:pause", (value) => controller.setQuestionPause(value));
	handle("capture:tone", async () => {
        if (guidedSpeech.busy||guidedVoice.busy||guided.ownsSession||guidedResume.pending) throw new Error("End the guided interview or discard its CV preview before test playback.");
        if (resumeImport.pending) throw new Error("Apply or cancel the resume import before test playback.");
        if (practice.active||practiceSpeech.busy) throw new Error("Stop Practice before playing a test tone.");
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
        state => { sendToWindow("window:changed", state); refreshMenu(); });
    // Native z-order changes need not originate from a renderer command. Capture
    // state also checks drift because not every platform reset emits a pin event.
    window.on("always-on-top-changed", maintainCompactPin);
    window.on("blur", maintainCompactPin);
    window.on("focus", maintainCompactPin);
    window.on("show", maintainCompactPin);
    window.on("restore", maintainCompactPin);
    window.on("move", maintainCompactPin);
    window.on("resize", maintainCompactPin);
    window.on("enter-full-screen", refreshMenu);
    window.on("leave-full-screen", refreshMenu);
    window.webContents.on("render-process-gone", () => { pickerOpen = false; void stopSession("The renderer stopped unexpectedly. The meeting transcript may be incomplete."); });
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
        if (!app.isPackaged) app.dock?.setIcon(path.join(app.getAppPath(), "assets", "app-icon.png"));
		session.defaultSession.setPermissionRequestHandler(
			(_webContents, _permission, callback) => callback(false),
		);
		session.defaultSession.setPermissionCheckHandler(() => false);
		registerIPC();
		createWindow();
        applicationMenu = Menu.buildFromTemplate(appMenuTemplate(runMenuCommand, !app.isPackaged));
        Menu.setApplicationMenu(applicationMenu);
        refreshMenu();
		powerMonitor.on("suspend", () => {
			void stopSession("The Mac entered sleep. The meeting transcript may be incomplete.");
			stopTone();
		});
		powerMonitor.on("lock-screen", () => {
			void stopSession("The Mac was locked. The meeting transcript may be incomplete.");
			stopTone();
		});
	});
	app.on("before-quit", (event) => {
		if (quitting) return;
		event.preventDefault();
		quitting = true;
        clearInterval(guidedTimer);
		stopTone();
		preparation?.kill("SIGTERM");
		preparation = undefined;
		void stopSession().finally(async () => { await Promise.all([history.flush(),practiceHistory.flush(),guidedHistory.flush()]); app.quit(); });
	});
	app.on("window-all-closed", () => app.quit());
}
