import type {GuidedVoiceBinding} from "./guided-voice-types";
import type {PracticeSpeechStatus,PracticeSpeechTake} from "./practice-speech-types";
export interface GuidedAnswerBinding extends GuidedVoiceBinding {sessionID:string;sessionRevision:number;turnID:string;answerRevision:number}
export interface GuidedAnswerDraft {answerRevision:number;workingText:string;original?:string;speech?:PracticeSpeechTake;stage:"answer"|"review"}
export interface GuidedSpeechAPI {
 status():Promise<PracticeSpeechStatus>;
 record(binding:GuidedAnswerBinding):Promise<void>;
 finish(binding:GuidedAnswerBinding):Promise<void>;
 stop(binding:GuidedAnswerBinding):Promise<void>;
 subscribe(callback:(state:PracticeSpeechStatus)=>void):()=>void;
}
