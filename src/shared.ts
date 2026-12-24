export interface AudioSource {
	id: number;
	pid: number;
	name: string;
	bundleID: string;
	running: boolean;
}
export interface SourceList {
	sources: AudioSource[];
	output: { id: number; name: string; uid: string; sampleRate: number };
}
import type { QuestionSnapshot } from "./questions";
import type { TranscriptSnapshot } from "./transcript";
export type CaptureSelection = {
	scope: "processes" | "system";
	processIDs: number[];
	transcribe?: boolean;
    microphone?: boolean;
    saveHistory?: boolean;
	recognitionMode?: "accurate" | "fast";
};
export interface SpeechSupport {
	available: boolean;
	ready: boolean;
	message: string;
	locale?: string;
	assetStatus?: string;
}
export type CapturePhase =
	| "idle"
	| "starting"
	| "waiting-audio"
	| "listening"
	| "stopping"
	| "stopped"
	| "error";
export interface CaptureState {
    health?:import("./meeting-health").MeetingHealth;
    resourcesActive?:boolean;
    retainedQuestion?:import("./questions").QuestionCard;
	phase: CapturePhase;
	message: string;
	generation: number;
	peak: number;
	rms: number;
	callbacks: number;
	samples: number;
	signalObserved: boolean;
	cleanupErrors: string[];
	stopDurationMs?: number;
	forcedStop?: boolean;
	sampleRate?: number;
	channels?: number;
	reason?: string;
	nativeStage?: string;
	nativeCode?: number;
	transcript?: TranscriptSnapshot;
    microphoneTranscript?: TranscriptSnapshot;
    microphone?: { status: "preparing" | "listening" | "error" | "stopped"; message: string; peak: number; rms: number };
	questions?: QuestionSnapshot;
	transcription?: {
		status: "disabled" | "preparing" | "listening" | "error" | "stopped";
		message: string;
	};
}
export interface WindowView {
    mode: "full" | "compact";
    pinned: boolean;
    revision: number;
}
export interface WindowAPI {
    getState(): Promise<WindowView>;
    setMode(mode: WindowView["mode"]): Promise<WindowView>;
    setPinned(value: boolean): Promise<WindowView>;
    setPickerOpen(value: boolean): Promise<void>;
    subscribeError(callback: (message: string) => void): () => void;
    subscribe(callback: (state: WindowView) => void): () => void;
}
export interface CaptureAPI {
	listSources(): Promise<SourceList>;
    beginStart(): Promise<number>;
    cancelStart(request: number): Promise<void>;
    start(selection: CaptureSelection, request?: number): Promise<CaptureState>;
    subscribeStop(callback: () => void): () => void;
	stop(): Promise<CaptureState>;
	getState(): Promise<CaptureState>;
	openPrivacySettings(): Promise<void>;
	playTestTone(): Promise<{ pid: number }>;
	stopTestTone(): Promise<void>;
	microphoneSupport(): Promise<{ authorization: number }>;
	speechSupport(): Promise<SpeechSupport>;
	prepareSpeech(): Promise<SpeechSupport>;
	clearTranscript(): Promise<CaptureState>;
	captureQuestion(): Promise<CaptureState>;
	captureFollowUpReview(id: string): Promise<CaptureState>;
	dismissFollowUpReview(id: string): Promise<CaptureState>;
	setQuestionPause(milliseconds: number): Promise<CaptureState>;
	subscribe(callback: (state: CaptureState) => void): () => void;
}
declare global {
	interface Window {
        guidedHistory: import("./guided-records").GuidedHistoryAPI;
		capture: CaptureAPI;
        guidedSpeech: import("./guided-speech-types").GuidedSpeechAPI;
        guidedVoice: import("./guided-voice-types").GuidedVoiceAPI;
        guided: import("./guided-interview").GuidedAPI;
        guidedImport: Pick<import("./resume-import-types").ResumeImportAPI,"getState"|"choose"|"cancel"|"subscribe"> & {confirm(requestID:number,review:import("./guided-interview").GuidedProfileReview):Promise<import("./guided-interview").GuidedState>};
        practice: import("./practice").PracticeAPI;
        practiceSpeech: import("./practice-speech-types").PracticeSpeechAPI;
        practiceHistory: import("./practice-records").PracticeHistoryAPI;
        resumeImport: import("./resume-import-types").ResumeImportAPI;
        presentation: WindowAPI;
        meetings: import("./meeting-history").MeetingHistoryAPI;
	}
}
