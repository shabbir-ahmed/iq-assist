import { contextBridge, ipcRenderer } from "electron";
import type { CaptureAPI, CaptureSelection, CaptureState } from "./shared";

const api: CaptureAPI = {
	listSources: () => ipcRenderer.invoke("capture:sources"),
	start: (selection: CaptureSelection) =>
		ipcRenderer.invoke("capture:start", selection),
	stop: () => ipcRenderer.invoke("capture:stop"),
	getState: () => ipcRenderer.invoke("capture:state"),
	openPrivacySettings: () => ipcRenderer.invoke("capture:privacy"),
	playTestTone: () => ipcRenderer.invoke("capture:tone"),
	stopTestTone: () => ipcRenderer.invoke("capture:stop-tone"),
	speechSupport: () => ipcRenderer.invoke("speech:support"),
	prepareSpeech: () => ipcRenderer.invoke("speech:prepare"),
	clearTranscript: () => ipcRenderer.invoke("speech:clear"),
	captureQuestion: () => ipcRenderer.invoke("question:capture"),
	captureFollowUpReview: (id) => ipcRenderer.invoke("question:capture-review", id),
	dismissFollowUpReview: (id) => ipcRenderer.invoke("question:dismiss-review", id),
	setQuestionPause: (milliseconds) =>
		ipcRenderer.invoke("question:pause", milliseconds),
	subscribe: (callback) => {
		const listener = (_event: unknown, state: CaptureState) =>
			callback(state);
		ipcRenderer.on("capture:changed", listener);
		return () => {
			ipcRenderer.removeListener("capture:changed", listener);
		};
	},
};
contextBridge.exposeInMainWorld("capture", api);
