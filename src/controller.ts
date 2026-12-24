import {MeetingHealthMonitor,startingHealth,interruptedHealth,meetingHealthLimits} from "./meeting-health";
import { EventEmitter } from "node:events";
import { performance } from "node:perf_hooks";
import type { ChildProcessWithoutNullStreams } from "node:child_process";
import type { CaptureSelection, CaptureState } from "./shared";
import { QuestionTurns } from "./questions";
import { TranscriptStore, readTranscriptSegment } from "./transcript";

export const MAX_PROTOCOL_LINE = 64 * 1024;
export function validateSelection(value: unknown): CaptureSelection {
	if (!value || typeof value !== "object")
		throw new Error("Choose an audio source.");
	const { scope, processIDs, transcribe, recognitionMode, microphone, saveHistory } = value as Record<
		string,
		unknown
	>;
	if (transcribe !== undefined && typeof transcribe !== "boolean")
		throw new Error("Invalid transcription selection.");
	if (
		recognitionMode !== undefined &&
		recognitionMode !== "accurate" &&
		recognitionMode !== "fast"
	)
		throw new Error("Invalid recognition mode.");
    for (const flag of [microphone, saveHistory]) {
        if (flag !== undefined && typeof flag !== "boolean") throw new Error("Invalid meeting recording option.");
    }
    if ((microphone || saveHistory) && transcribe !== true) throw new Error("Enable live transcription before microphone capture or local saving.");
	if (scope !== "processes" && scope !== "system")
		throw new Error("Invalid capture scope.");
	if (
		!Array.isArray(processIDs) ||
		processIDs.length > 64 ||
		processIDs.some(
			(id) => !Number.isInteger(id) || id <= 0 || id > 0xffffffff,
		) ||
		new Set(processIDs).size !== processIDs.length ||
		(scope === "processes" && processIDs.length === 0) ||
		(scope === "system" && processIDs.length !== 0)
	) {
		throw new Error(
			"Select valid audio processes, or explicitly choose all system audio.",
		);
	}
	return {
		scope,
		processIDs: [...processIDs],
		...(transcribe !== undefined ? { transcribe } : {}),
        ...(microphone !== undefined ? { microphone: microphone as boolean } : {}),
        ...(saveHistory !== undefined ? { saveHistory: saveHistory as boolean } : {}),
		...(recognitionMode !== undefined ? { recognitionMode } : {}),
	};
}

const stoppedMessages: Record<string, string> = {
    microphone_unavailable: "The microphone stopped or changed. Check the input device, then press Start again.",
	user_stop: "Listening stopped. Audio resources released.",
	output_route_changed:
		"Audio output changed. Check the route, then press Start again.",
	source_lost:
		"The selected audio process closed. Refresh sources, then Start again.",
	source_processes_changed:
		"The meeting audio processes changed. Refresh and review your selection.",
	source_unavailable:
		"The audio source is unavailable. Refresh sources, then Start again.",
	audio_format_changed:
		"The audio format changed. Check the output, then Start again.",
	parent_closed: "Listening stopped because the application closed.",
	terminated: "Listening stopped.",
	interrupted: "Listening stopped.",
};

// Owns the session generation. Native callbacks can never revive a stopped session.
export class CaptureController extends EventEmitter {
	private child?: ChildProcessWithoutNullStreams;
    private healthMonitor = new MeetingHealthMonitor();
    private healthTimer?:ReturnType<typeof setInterval>;
	private stopOperation?: Promise<CaptureState>;
	private transcript = new TranscriptStore();
    private microphoneTranscript = new TranscriptStore();
	private questions = new QuestionTurns();
	private state: CaptureState = {
		phase: "idle",
		message: "Listening is off. Choose a source to begin.",
		generation: 0,
		peak: 0,
		rms: 0,
		callbacks: 0,
		samples: 0,
		signalObserved: false,
		cleanupErrors: [],
	};
	constructor(
		private spawnHelper: () => ChildProcessWithoutNullStreams,
		private stopKillMs = 300,
        private healthClock:()=>number = ()=>performance.now(),
	) {
		super();
	}
	snapshot(): CaptureState {
        const questions=this.questions.snapshot();
		return {
			...this.state,
            resourcesActive:!!this.child||!!this.stopOperation,
            health:this.state.health?{...this.state.health}:undefined,
            retainedQuestion:questions.cards.length?undefined:this.state.retainedQuestion?structuredClone(this.state.retainedQuestion):undefined,
			cleanupErrors: [...this.state.cleanupErrors],
			transcript: this.transcript.snapshot(),
            microphoneTranscript: this.microphoneTranscript.snapshot(),
            microphone: this.state.microphone ? { ...this.state.microphone } : undefined,
			questions,
			transcription: this.state.transcription
				? { ...this.state.transcription }
				: undefined,
		};
	}
	captureQuestion(): CaptureState {
		this.questions.captureNow();
		this.publish({});
		return this.snapshot();
	}
	captureFollowUpReview(id: unknown): CaptureState {
		this.questions.captureFollowUpReview(id);
		this.publish({});
		return this.snapshot();
	}
	dismissFollowUpReview(id: unknown): CaptureState {
		this.questions.dismissFollowUpReview(id);
		this.publish({});
		return this.snapshot();
	}
	setQuestionPause(value: unknown): CaptureState {
		if (typeof value !== "number")
			throw new Error("Invalid question pause.");
		this.questions.setPause(value);
		this.publish({});
		return this.snapshot();
	}
	clearTranscript(): CaptureState {
		if (this.child || this.stopOperation)
			throw new Error("Stop listening before clearing the transcript.");
		this.transcript.clear();
        this.microphoneTranscript.clear();
		this.questions.reset(this.state.generation, false);
        this.state.retainedQuestion=undefined;
		this.publish({});
		return this.snapshot();
	}
	private haltTranscription(): void {
		this.questions.stop();
        if (this.state.microphone && this.state.microphone.status !== "error") this.state.microphone = { ...this.state.microphone, status: "stopped", message: "Microphone stopped. Unfinished wording remains marked.", peak: 0, rms: 0 };
		if (
			this.state.transcription &&
			this.state.transcription.status !== "disabled" &&
			this.state.transcription.status !== "error"
		) {
			this.state.transcription = {
				status: "stopped",
				message:
					"Transcription stopped. Tentative text remains marked as unfinished.",
			};
		}
	}
    private stopHealthTimer(){if(this.healthTimer)clearInterval(this.healthTimer);this.healthTimer=undefined;}
    private beginHealthTimer(){
        if(this.healthTimer)return;const generation=this.state.generation;
        this.healthTimer=setInterval(()=>this.checkHealth(generation),meetingHealthLimits.pollMs);this.healthTimer.unref();
    }
    /** Main-owned watchdog; monotonic time and generation fence queued ticks. No IPC. */
    checkHealth(generation=this.state.generation):void {
        if(generation!==this.state.generation||!this.child||!["starting","waiting-audio","listening"].includes(this.state.phase))return;
        const health=this.healthMonitor.poll(this.healthClock());
        if(health.status==="stalled"){void this.interruptStream();return;}
        if(health.status!==this.state.health?.status)this.publish({health});
    }
    private async interruptStream(){
        if(!this.child||!["starting","waiting-audio","listening"].includes(this.state.phase))return;
        this.stopHealthTimer();this.questions.stop(true);
        this.publish({reason:"stream_stalled",health:interruptedHealth("stream_stalled")});
        await this.stop();
    }
	private publish(patch: Partial<CaptureState>): void {
		this.state = { ...this.state, ...patch };
        if(this.state.retainedQuestion&&this.questions.snapshot().cards.length)this.state.retainedQuestion=undefined;
		this.emit("state", this.snapshot());
	}
	start(raw: unknown): CaptureState {
		const selection = validateSelection(raw);
		if (this.child || this.stopOperation)
			throw new Error(
				"Stop the current capture before starting another.",
			);
		const generation = this.state.generation + 1;
        const retainedQuestion=this.state.health?.recovery!==undefined&&this.state.health.recovery!=="none"?(this.questions.snapshot().cards.at(-1)??this.state.retainedQuestion):this.state.retainedQuestion;
        this.stopHealthTimer();this.healthMonitor=new MeetingHealthMonitor();
		this.transcript.clear();
        this.microphoneTranscript.clear();
		this.questions.reset(generation, !!selection.transcribe);
		this.state = {
			phase: "starting",
            health:startingHealth(),retainedQuestion:retainedQuestion?structuredClone(retainedQuestion):undefined,
			message:
				"Starting audio capture. Allow system audio access if macOS asks.",
			generation,
			peak: 0,
			rms: 0,
			callbacks: 0,
			samples: 0,
			signalObserved: false,
			cleanupErrors: [],
            microphone: selection.microphone ? { status: "preparing", message: "Preparing microphone transcription…", peak: 0, rms: 0 } : undefined,
			transcription: {
				status: selection.transcribe ? "preparing" : "disabled",
				message: selection.transcribe
					? "Preparing on-device English transcription…"
					: "Live transcription is off.",
			},
		};
        this.emit("session-start", { generation, selection });
		this.publish({});
		let child: ChildProcessWithoutNullStreams;
		try {
			child = this.spawnHelper();
		} catch {
			this.questions.stop(true);
			this.publish({
				phase: "error",
				message: "The audio helper could not launch.",health:interruptedHealth("helper_error"),
			});
			return this.snapshot();
		}
		this.child = child;
		let pending = "";
		let ended = false;
		const valid = () =>
			!ended &&
			this.child === child &&
			this.state.generation === generation &&
			["starting","waiting-audio","listening"].includes(this.state.phase);
		child.stdout.setEncoding("utf8");
		child.stderr.resume(); // Never persist native diagnostics or audio content.
		child.stdout.on("data", (chunk: string) => {
			if (!valid()) return;
			pending += chunk;
			let newline: number;
			while ((newline = pending.indexOf("\n")) !== -1) {
                if (newline > MAX_PROTOCOL_LINE) { void this.failAndStop("The audio helper returned an oversized event."); return; }
				const line = pending.slice(0, newline);
				pending = pending.slice(newline + 1);
				try {
					this.handleEvent(JSON.parse(line), valid);
				} catch {
					void this.failAndStop(
						"The audio helper returned an invalid event.",
					);
					return;
				}
			}
            if (pending.length > MAX_PROTOCOL_LINE) void this.failAndStop("The audio helper returned an oversized event.");
		});
		child.stdin.on("error", () => {
			if (valid())
				void this.failAndStop("The audio helper disconnected.");
		});
		child.on("error", () => {
			if (valid()) {
				this.stopHealthTimer();this.questions.stop(true);
				this.publish({
                    health:interruptedHealth("helper_error"),
					phase: "error",
					peak: 0,
					rms: 0,
					message:
						"The audio helper could not launch. Rebuild the native helper.",
				});
			}
		});
		child.on("close", (code, signal) => {
			ended = true;
			if (this.child !== child) return;
			this.child = undefined;
            this.stopHealthTimer();
			this.haltTranscription();
			if (this.state.phase === "stopping") return; // stop() publishes confirmed termination.
			if (
				this.state.phase !== "error" &&
				this.state.phase !== "stopped"
			) {
				this.publish({
					phase: "error",
					peak: 0,
					rms: 0,
					message: `The audio helper exited unexpectedly (${signal ?? code ?? "unknown"}). Press Start to retry.`,health:interruptedHealth("helper_exit"),
				});
			}else this.publish({});
		});
		child.stdin.write(
			JSON.stringify({ command: "start", ...selection }) + "\n",
		);
		return this.snapshot();
	}
	private handleEvent(raw: unknown, valid: () => boolean): void {
		if (!valid()) return;
		if (!raw || typeof raw !== "object") throw new Error("invalid event");
		const event = raw as Record<string, unknown>;
		switch (event.type) {
			case "transcription_status":
                if (event.source !== undefined && event.source !== "meeting" && event.source !== "microphone") throw new Error("Invalid transcript source.");
                if (event.source === "microphone") {
                    if (!this.state.microphone) break;
                    if (!["preparing", "listening", "error"].includes(String(event.status)) || typeof event.message !== "string") throw new Error("Invalid microphone status.");
                    this.publish({ microphone: { ...this.state.microphone, status: event.status as "preparing" | "listening" | "error", message: event.message.slice(0, 600) } });
                    break;
                }
				if (this.state.transcription?.status === "disabled") break;
				if (
					!["preparing", "listening", "error"].includes(
						String(event.status),
					) ||
					typeof event.message !== "string"
				)
					throw new Error("invalid transcription status");
				if (event.status === "error") this.questions.stop(true);
				this.publish({
					transcription: {
						status: event.status as
							| "preparing"
							| "listening"
							| "error",
						message: event.message.slice(0, 600),
					},
				});
				break;
            case "transcript": {
                if (event.source !== undefined && event.source !== "meeting" && event.source !== "microphone") throw new Error("Invalid transcript source.");
                const source = event.source === "microphone" ? "microphone" : "meeting";
                const status = source === "microphone" ? this.state.microphone?.status : this.state.transcription?.status;
                if (status !== "listening" || !["starting", "waiting-audio", "listening"].includes(this.state.phase)) break;
                const store = source === "microphone" ? this.microphoneTranscript : this.transcript;
                if (store.apply(event)) {
                    const segment = readTranscriptSegment(event);
                    if (source === "meeting") this.questions.observeSegment(segment);
                    this.emit("transcript-segment", { generation: this.state.generation, source, segment });
                    this.publish({});
                }
                break;
            }
            case "microphone_meter": {
                if (!this.state.microphone) break;
                if ([event.peak, event.rms].some(v => typeof v !== "number" || !Number.isFinite(v) || v < 0)) throw new Error("Invalid microphone meter.");
                this.publish({ microphone: { ...this.state.microphone, peak: Math.min(1, event.peak as number), rms: Math.min(1, event.rms as number) } });
                break;
            }
			case "starting":
				break;
			case "ready":
                this.healthMonitor.ready(this.healthClock());this.beginHealthTimer();
				this.publish({
                    health:this.healthMonitor.poll(this.healthClock()),
					phase: "waiting-audio",
					message:
						"Waiting for audio. Play meeting audio and check system-audio permission if no signal arrives.",
					sampleRate: Number(event.sampleRate),
					channels: Number(event.channels),
				});
				break;
			case "meter": {
				const values = [
					event.peak,
					event.rms,
					event.callbacks,
					event.samples,
				];
				if (
					values.some(
						(value) =>
							typeof value !== "number" ||
							!Number.isFinite(value) ||
							value < 0,
					)
				)
					throw new Error("invalid meter");
				if(!Number.isSafeInteger(event.callbacks)||!Number.isSafeInteger(event.samples)||(event.stalled!==undefined&&typeof event.stalled!=="boolean"))throw Error("Invalid audio progress.");
                const health=this.healthMonitor.meter(this.healthClock(),{callbacks:event.callbacks as number,samples:event.samples as number,rms:event.rms as number,stalled:event.stalled as boolean|undefined});this.beginHealthTimer();
                if(health.status==="stalled"){void this.interruptStream();break;}
                const signal =
					(event.peak as number) > 0.00001 &&
					(event.callbacks as number) > 0;
				const signalObserved = this.state.signalObserved || signal;
				const stalled = event.stalled === true;
				if (event.audioTimeMs !== undefined) {
					if (typeof event.audioTimeMs !== "number")
						throw new Error("Invalid audio clock.");
					this.questions.observeAudio(
						event.audioTimeMs,
						event.rms as number,
						stalled,
					);
				}
				this.publish({
                    health,
					phase:
						signalObserved && !stalled
							? "listening"
							: "waiting-audio",
					message:
						signalObserved && !stalled
							? "Listening. Audio stays on this Mac."
							: "No incoming audio. Check playback, the selected source, and system-audio permission. Silence alone cannot identify the cause.",
					peak: Math.min(1, event.peak as number),
					rms: Math.min(1, event.rms as number),
					callbacks: event.callbacks as number,
					samples: event.samples as number,
					signalObserved,
				});
				break;
			}
			case "error":
                this.stopHealthTimer();this.state.health=interruptedHealth("helper_error");
                if (this.state.microphone) this.state.microphone = { ...this.state.microphone, status: "error", message: "Microphone stopped because capture failed. Check the session error before retrying.", peak: 0, rms: 0 };
				this.questions.stop(true);
				this.publish({
					phase: "error",
					peak: 0,
					rms: 0,
					message:
						typeof event.message === "string"
							? event.message.slice(0, 600)
							: "Audio capture failed.",
					nativeStage:
						typeof event.stage === "string"
							? event.stage
							: undefined,
					nativeCode:
						typeof event.code === "number" ? event.code : undefined,
				});
				break;
			case "stopped": {
                this.stopHealthTimer();
				this.haltTranscription();
				const errors = Array.isArray(event.cleanupErrors)
					? event.cleanupErrors.filter(
							(v): v is string => typeof v === "string",
						)
					: [];
				const reason =
					typeof event.reason === "string" ? event.reason : "unknown";
                const health=reason!=="user_stop"?interruptedHealth(reason):this.state.health?.recovery!=="none"?this.state.health:undefined;
				this.publish({
					phase:
						errors.length || reason === "start_failed"
							? "error"
							: "stopped",
					peak: 0,
					rms: 0,
					reason,health,
					cleanupErrors: errors,
					message:
						reason === "start_failed"
							? this.state.message
							: errors.length
								? "Capture ended, but native cleanup reported an error. Restart the app before retrying."
								: (stoppedMessages[reason] ??
									"Listening stopped. Review the source before restarting."),
				});
				break;
			}
			default:
				throw new Error("unknown event");
		}
	}
	private async failAndStop(message: string): Promise<void> {
        // Preserve the failure through the intermediate stopped snapshot so
        // persistence cannot finalize it as a successful user Stop.
        this.stopHealthTimer();this.publish({ reason: "helper_error",health:interruptedHealth("helper_error") });
		await this.stop();
		this.publish({ phase: "error", message });
	}
	stop(): Promise<CaptureState> {
		if (this.stopOperation) return this.stopOperation;
        this.stopHealthTimer();
        if(this.state.health?.recovery==="none")this.state.health=undefined;
		const child = this.child;
		// Invalidate all queued/native events synchronously before any await.
		const generation = this.state.generation + 1;
		this.haltTranscription();
		if (!child) {
			this.publish({
				phase: "stopped",
				generation,
				peak: 0,
				rms: 0,
				message: "Listening is off.",
			});
			return Promise.resolve(this.snapshot());
		}
		const startedAt = performance.now();
		this.publish({
			phase: "stopping",
			generation,
			peak: 0,
			rms: 0,
			message: "Stopping audio capture…",
		});
		this.stopOperation = new Promise<CaptureState>((resolve) => {
			let forced = false;
			let acknowledged = false;
			let cleanupErrors: string[] = [];
			let buffer = "";
			// Capture only cleanup acknowledgement during stop; never publish meter data.
			const onData = (chunk: string) => {
				buffer += chunk;
				if (buffer.length > MAX_PROTOCOL_LINE) {
					buffer = "";
					return;
				}
				let newline: number;
				while ((newline = buffer.indexOf("\n")) !== -1) {
					const line = buffer.slice(0, newline);
					buffer = buffer.slice(newline + 1);
					try {
						const event = JSON.parse(line);
						if (
							event.type === "stopped" &&
							Array.isArray(event.cleanupErrors)
						) {
							acknowledged = true;
							cleanupErrors = event.cleanupErrors.filter(
								(v: unknown): v is string =>
									typeof v === "string",
							);
						}
					} catch {
						/* close/kill still confirms termination */
					}
				}
			};
			child.stdout.on("data", onData);
			const killTimer = setTimeout(() => {
				forced = true;
				child.kill("SIGKILL");
			}, this.stopKillMs);
			child.once("close", (code, signal) => {
				clearTimeout(killTimer);
				child.stdout.off("data", onData);
				this.child = undefined;
				if (!forced && (!acknowledged || code !== 0 || signal))
					cleanupErrors.push("unconfirmed_clean_shutdown");
				const stopDurationMs = performance.now() - startedAt;
                this.stopOperation=undefined;
				this.publish({
					phase: forced || cleanupErrors.length || this.state.health?.status==="stalled" ? "error" : "stopped",
					peak: 0,
					rms: 0,
					stopDurationMs,
					forcedStop: forced,
					cleanupErrors,
					message: forced
						? "Capture process was force-stopped. Review audio resources before retrying."
						: cleanupErrors.length
							? "Capture ended with a native cleanup error. Restart before retrying."
							: this.state.health?.recovery&&this.state.health.recovery!=="none"?this.state.health.message:"Listening stopped. Audio resources released.",
				});
				this.stopOperation = undefined;
				resolve(this.snapshot());
			});
			if (!child.stdin.destroyed) child.stdin.write("stop\n");
			else child.kill("SIGTERM");
		});
		return this.stopOperation;
	}
}
