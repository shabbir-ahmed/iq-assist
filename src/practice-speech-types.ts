import type {TranscriptSegment} from "./transcript";
export interface PracticeSpeechBinding {epoch:number;sessionID:string;attemptID:string;answerRevision:number}
export type PracticeSpeechPhase="starting"|"recording"|"finishing"|"finished"|"stopped"|"error"|"limit";
export interface PracticeSpeechTake {
 generation:number;source:"microphone";status:PracticeSpeechPhase;recognitionMode:"accurate";
 segments:TranscriptSegment[];originalText:string;unfinished:boolean;truncated:boolean;message:string;
}
export interface PracticeSpeechStatus {version:number;generation:number;phase:"idle"|PracticeSpeechPhase;busy:boolean;peak:number;rms:number;message:string;forcedStop?:boolean}
export interface PracticeSpeechAPI {
 status():Promise<PracticeSpeechStatus>;record(binding:PracticeSpeechBinding):Promise<void>;finish(binding:PracticeSpeechBinding):Promise<void>;stop(binding:PracticeSpeechBinding):Promise<void>;
 subscribe(callback:(state:PracticeSpeechStatus)=>void):()=>void;
}
export const practiceTakeBusy=(take?:PracticeSpeechTake)=>!!take&&["starting","recording","finishing"].includes(take.status);
