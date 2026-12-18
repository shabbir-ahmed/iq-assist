/** Only IDs and coordinator bindings cross IPC; renderer text is never spoken. */
export interface GuidedVoiceBinding {
    epoch:number; setupRevision:number; sessionID?:string; sessionRevision?:number; turnID?:string;
}
export interface NativeVoice {id:string; name:string; language:string; gender:number; quality:number}
export type VoicePurpose="preview"|"question";
export interface GuidedVoiceTarget {binding:GuidedVoiceBinding; text:string; purpose:VoicePurpose}
export interface GuidedVoiceState {
    version:number; generation:number; inventory:"idle"|"loading"|"ready"|"error";
    voices:NativeVoice[]; selectedID:string; phase:"idle"|"starting"|"speaking"|"stopping"|"finished"|"stopped"|"error";
    busy:boolean; purpose?:VoicePurpose; binding?:GuidedVoiceBinding; textSHA256?:string;
    message:string; forcedStop:boolean;
}
export interface GuidedVoiceAPI {
    getState():Promise<GuidedVoiceState>;
    refresh(version:number):Promise<GuidedVoiceState>;
    select(version:number,id:string):Promise<GuidedVoiceState>;
    play(version:number,binding:GuidedVoiceBinding,purpose:VoicePurpose):Promise<GuidedVoiceState>;
    stop(generation:number):Promise<GuidedVoiceState>;
    subscribe(callback:(state:GuidedVoiceState)=>void):()=>void;
}
export const guidedVoicePreview="Hello. I will read the interview questions. You can stop playback at any time.";
