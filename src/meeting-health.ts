/** Main-process monotonic observations. Silence is not evidence of denied access,
 * an exited process, a muted participant, or a failed recognizer. */
export const meetingHealthLimits={quietMs:5000,stalledMs:3000,pollMs:250,activityRMS:0.0006} as const;
export type MeetingHealthStatus="starting"|"receiving"|"quiet"|"stalled"|"source-exited"|"source-changed"|"interrupted";
export interface MeetingHealth {
 status:MeetingHealthStatus;
 title:string;
 message:string;
 recovery:"none"|"restart"|"replace-source";
}
export const startingHealth=():MeetingHealth=>({status:"starting",title:"Checking audio",message:"Waiting for capture to initialize. Stop remains available while macOS requests permission.",recovery:"none"});
export function interruptedHealth(reason:string):MeetingHealth {
 if(reason==="stream_stalled")return {status:"stalled",title:"Audio stream stalled",message:"Audio callbacks or meter updates stopped progressing. The cause is uncertain. Check meeting playback, output routing and system-audio access, then explicitly restart or replace the source. The last question is retained.",recovery:"restart"};
 if(reason==="source_lost")return {status:"source-exited",title:"Selected process no longer available",message:"A selected audio-process identity disappeared; it may have exited or been recreated. Refresh sources and explicitly choose its replacement before Start. The last question is retained.",recovery:"replace-source"};
 if(["source_processes_changed","source_unavailable","output_route_changed","audio_format_changed"].includes(reason))return {status:"source-changed",title:"Audio source needs review",message:"The selected processes, output route or audio format changed or became unavailable. Review the source and route before an explicit Start. The last question is retained.",recovery:"replace-source"};
 return {status:"interrupted",title:"Capture interrupted",message:"Capture ended unexpectedly. Check the session error and audio setup before explicitly restarting. The last question is retained.",recovery:"restart"};
}
export class MeetingHealthMonitor {
 private readyAt?:number;
 private meterAt?:number;
 private progressAt?:number;
 private signalAt?:number;
 private callbacks=0;
 private samples=0;
 private nativeStalled=false;
 ready(now:number){if(this.readyAt===undefined){this.readyAt=now;this.progressAt=now;this.signalAt=now;}}
 meter(now:number,event:{callbacks:number;samples:number;rms:number;stalled?:boolean}){
  this.ready(now);
  if(event.callbacks<this.callbacks||event.samples<this.samples)throw Error("Audio counters moved backwards.");
  const progress=event.callbacks>this.callbacks&&event.samples>this.samples;
  if(progress){this.progressAt=now;if(event.rms>=meetingHealthLimits.activityRMS)this.signalAt=now;}
  this.callbacks=event.callbacks;this.samples=event.samples;this.meterAt=now;this.nativeStalled=event.stalled===true;
  return this.poll(now);
 }
 poll(now:number):MeetingHealth {
  if(this.readyAt===undefined)return startingHealth();
  if(this.nativeStalled||now-(this.meterAt??this.readyAt)>=meetingHealthLimits.stalledMs||now-this.progressAt!>=meetingHealthLimits.stalledMs)return interruptedHealth("stream_stalled");
  if(this.callbacks===0||this.samples===0)return startingHealth();
  if(now-this.signalAt!>=meetingHealthLimits.quietMs)return {status:"quiet",title:"Quiet audio",message:"Audio callbacks are progressing with little or no signal. The meeting may be silent. Check playback and the selected output if speech is expected; silence alone does not identify a permission or source problem.",recovery:"none"};
  return {status:"receiving",title:"Audio stream responding",message:"Audio callbacks are progressing. This does not verify the meeting source or transcription accuracy.",recovery:"none"};
 }
}
