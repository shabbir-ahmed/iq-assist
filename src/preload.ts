import { contextBridge, ipcRenderer } from "electron";
import type { CaptureAPI, CaptureSelection, CaptureState, WindowAPI, WindowView } from "./shared";

const api: CaptureAPI = {
	listSources: () => ipcRenderer.invoke("capture:sources"),
    beginStart: () => ipcRenderer.invoke("capture:begin-start"),
    cancelStart: request => ipcRenderer.invoke("capture:cancel-start", request),
    start: async (selection: CaptureSelection, request?: number) => {
        const ticket = request ?? await ipcRenderer.invoke("capture:begin-start");
        try { return await ipcRenderer.invoke("capture:start", selection, ticket); }
        finally { await ipcRenderer.invoke("capture:cancel-start", ticket); }
    },
    subscribeStop: callback => {
        const listener = () => callback();
        ipcRenderer.on("capture:stop-requested", listener);
        return () => ipcRenderer.removeListener("capture:stop-requested", listener);
    },
	stop: () => ipcRenderer.invoke("capture:stop"),
	getState: () => ipcRenderer.invoke("capture:state"),
	openPrivacySettings: () => ipcRenderer.invoke("capture:privacy"),
	playTestTone: () => ipcRenderer.invoke("capture:tone"),
	stopTestTone: () => ipcRenderer.invoke("capture:stop-tone"),
	microphoneSupport: () => ipcRenderer.invoke("capture:microphone-status"),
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

const presentation: WindowAPI = {
    getState: () => ipcRenderer.invoke("window:state"),
    setMode: mode => ipcRenderer.invoke("window:mode", mode),
    setPinned: pinned => ipcRenderer.invoke("window:pin", pinned),
    setPickerOpen: open => ipcRenderer.invoke("window:picker", open),
    subscribeError: callback => {
        const listener = (_event: unknown, message: string) => callback(message);
        ipcRenderer.on("window:command-error", listener);
        return () => ipcRenderer.removeListener("window:command-error", listener);
    },
    subscribe: callback => {
        const listener = (_event: unknown, state: WindowView) => callback(state);
        ipcRenderer.on("window:changed", listener);
        return () => ipcRenderer.removeListener("window:changed", listener);
    },
};
contextBridge.exposeInMainWorld("presentation", presentation);

const meetings: import("./meeting-history").MeetingHistoryAPI = {
    list: () => ipcRenderer.invoke("meetings:list"),
    get: id => ipcRenderer.invoke("meetings:get", id),
    remove: id => ipcRenderer.invoke("meetings:remove", id),
    status: () => ipcRenderer.invoke("meetings:status"),
    openFolder: () => ipcRenderer.invoke("meetings:folder"),
    subscribe: callback => {
        const listener = (_event: unknown, status: import("./meeting-history").HistoryStatus) => callback(status);
        ipcRenderer.on("meetings:changed", listener);
        return () => ipcRenderer.removeListener("meetings:changed", listener);
    },
};
contextBridge.exposeInMainWorld("meetings", meetings);

const practice: import("./practice").PracticeAPI = {
    getState: () => ipcRenderer.invoke("practice:state"),
    act: command => ipcRenderer.invoke("practice:action", command),
    openReference: id => ipcRenderer.invoke("practice:reference", id),
    subscribe: callback => {
        const listener = (_event: unknown, state: import("./practice").PracticeState) => callback(state);
        ipcRenderer.on("practice:changed", listener);
        return () => ipcRenderer.removeListener("practice:changed", listener);
    },
};
contextBridge.exposeInMainWorld("practice", practice);

const resumeImport: import("./resume-import-types").ResumeImportAPI = {
    getState:()=>ipcRenderer.invoke("resume-import:state"),
    choose:binding=>ipcRenderer.invoke("resume-import:choose",binding),
    cancel:()=>ipcRenderer.invoke("resume-import:cancel"),
    apply:(requestID,replace)=>ipcRenderer.invoke("resume-import:apply",requestID,replace),
    subscribe:callback=>{
        const listener=(_event:unknown,state:import("./resume-import-types").ResumeImportState)=>callback(state);
        ipcRenderer.on("resume-import:changed",listener);
        return ()=>ipcRenderer.removeListener("resume-import:changed",listener);
    },
};
contextBridge.exposeInMainWorld("resumeImport",resumeImport);

const practiceHistory: import("./practice-records").PracticeHistoryAPI = {
    status:()=>ipcRenderer.invoke("practice-history:status"),list:()=>ipcRenderer.invoke("practice-history:list"),
    session:id=>ipcRenderer.invoke("practice-history:session",id),profile:id=>ipcRenderer.invoke("practice-history:profile",id),
    loadProfile:(id,binding,replace)=>ipcRenderer.invoke("practice-history:load-profile",id,binding,replace),
    planDelete:(kind,id)=>ipcRenderer.invoke("practice-history:plan-delete",kind,id),remove:(token,scope)=>ipcRenderer.invoke("practice-history:remove",token,scope),
    openFolder:()=>ipcRenderer.invoke("practice-history:folder"),
    subscribe:callback=>{const listener=(_e:unknown,status:import("./practice-records").PracticeStorageStatus)=>callback(status);ipcRenderer.on("practice-history:changed",listener);return ()=>ipcRenderer.removeListener("practice-history:changed",listener);},
};
contextBridge.exposeInMainWorld("practiceHistory",practiceHistory);

const practiceSpeech:import("./practice-speech-types").PracticeSpeechAPI={
 status:()=>ipcRenderer.invoke("practice-speech:status"),record:b=>ipcRenderer.invoke("practice-speech:record",b),finish:b=>ipcRenderer.invoke("practice-speech:finish",b),stop:b=>ipcRenderer.invoke("practice-speech:stop",b),
 subscribe:callback=>{const listener=(_e:unknown,s:import("./practice-speech-types").PracticeSpeechStatus)=>callback(s);ipcRenderer.on("practice-speech:changed",listener);return ()=>ipcRenderer.removeListener("practice-speech:changed",listener);},
};contextBridge.exposeInMainWorld("practiceSpeech",practiceSpeech);

const guided:import("./guided-interview").GuidedAPI={
 openReference:id=>ipcRenderer.invoke("guided:reference",id),
 getState:()=>ipcRenderer.invoke("guided:state"),act:command=>ipcRenderer.invoke("guided:action",command),
 confirmPasted:(binding,text,review)=>ipcRenderer.invoke("guided:confirm-pasted",binding,text,review),
 subscribe:callback=>{const listener=(_e:unknown,state:import("./guided-interview").GuidedState)=>callback(state);ipcRenderer.on("guided:changed",listener);return()=>ipcRenderer.removeListener("guided:changed",listener);}
};contextBridge.exposeInMainWorld("guided",guided);
const guidedImport={
 getState:()=>ipcRenderer.invoke("guided-import:state"),choose:(binding:import("./resume-import-types").ResumeBinding)=>ipcRenderer.invoke("guided-import:choose",binding),cancel:()=>ipcRenderer.invoke("guided-import:cancel"),
 confirm:(requestID:number,review:import("./guided-interview").GuidedProfileReview)=>ipcRenderer.invoke("guided-import:confirm",requestID,review),
 subscribe:(callback:(state:import("./resume-import-types").ResumeImportState)=>void)=>{const listener=(_e:unknown,state:import("./resume-import-types").ResumeImportState)=>callback(state);ipcRenderer.on("guided-import:changed",listener);return()=>ipcRenderer.removeListener("guided-import:changed",listener);}
};contextBridge.exposeInMainWorld("guidedImport",guidedImport);

const guidedVoice:import("./guided-voice-types").GuidedVoiceAPI={
 getState:()=>ipcRenderer.invoke("guided-voice:state"),refresh:version=>ipcRenderer.invoke("guided-voice:refresh",version),select:(version,id)=>ipcRenderer.invoke("guided-voice:select",version,id),
 play:(version,binding,purpose)=>ipcRenderer.invoke("guided-voice:play",version,binding,purpose),stop:generation=>ipcRenderer.invoke("guided-voice:stop",generation),
 subscribe:callback=>{const listener=(_e:unknown,state:import("./guided-voice-types").GuidedVoiceState)=>callback(state);ipcRenderer.on("guided-voice:changed",listener);return()=>ipcRenderer.removeListener("guided-voice:changed",listener);}
};contextBridge.exposeInMainWorld("guidedVoice",guidedVoice);

const guidedSpeech:import("./guided-speech-types").GuidedSpeechAPI={
 status:()=>ipcRenderer.invoke("guided-speech:status"),record:b=>ipcRenderer.invoke("guided-speech:record",b),finish:b=>ipcRenderer.invoke("guided-speech:finish",b),stop:b=>ipcRenderer.invoke("guided-speech:stop",b),
 subscribe:callback=>{const listener=(_e:unknown,s:import("./practice-speech-types").PracticeSpeechStatus)=>callback(s);ipcRenderer.on("guided-speech:changed",listener);return()=>ipcRenderer.removeListener("guided-speech:changed",listener);}
};contextBridge.exposeInMainWorld("guidedSpeech",guidedSpeech);

const guidedHistory:import("./guided-records").GuidedHistoryAPI={
 status:()=>ipcRenderer.invoke("guided-history:status"),list:()=>ipcRenderer.invoke("guided-history:list"),session:id=>ipcRenderer.invoke("guided-history:session",id),
 planDelete:id=>ipcRenderer.invoke("guided-history:plan-delete",id),remove:token=>ipcRenderer.invoke("guided-history:remove",token),openFolder:()=>ipcRenderer.invoke("guided-history:folder"),
 subscribe:callback=>{const listener=(_e:unknown,s:import("./guided-records").GuidedStorageStatus)=>callback(s);ipcRenderer.on("guided-history:changed",listener);return()=>ipcRenderer.removeListener("guided-history:changed",listener);}
};contextBridge.exposeInMainWorld("guidedHistory",guidedHistory);
