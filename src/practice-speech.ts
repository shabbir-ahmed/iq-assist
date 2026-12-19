import type {ChildProcessWithoutNullStreams} from "node:child_process";
import {TranscriptStore} from "./transcript";
import type {PracticeSpeechBinding,PracticeSpeechStatus,PracticeSpeechPhase} from "./practice-speech-types";
export interface PracticeSpeechDependencies {
 spawn():ChildProcessWithoutNullStreams;canRecord():boolean;
 begin(binding:PracticeSpeechBinding,generation:number):void;
 recording(binding:PracticeSpeechBinding,generation:number):void;
 transcript(binding:PracticeSpeechBinding,generation:number,segments:ReturnType<TranscriptStore["snapshot"]>["segments"]):void;
 seal(binding:PracticeSpeechBinding,generation:number,status:PracticeSpeechPhase,message:string,incomplete:boolean,truncated:boolean):void;
 changed(state:PracticeSpeechStatus):void;
 context?:"Practice"|"Guided interview";finishMs?:number;startupMs?:number;recordMs?:number;killMs?:number;
}
/** One microphone-only child; finalization accepts scoped results, Stop does not. */
export class PracticeSpeech {
 private state:PracticeSpeechStatus={version:0,generation:0,phase:"idle",busy:false,peak:0,rms:0,message:"Microphone off."};
 private child?:ChildProcessWithoutNullStreams;private binding?:PracticeSpeechBinding;private accepting=false;private transcript=new TranscriptStore();
 private timer?:ReturnType<typeof setTimeout>;private killTimer?:ReturnType<typeof setTimeout>;private finishDeadline=0;
 constructor(private deps:PracticeSpeechDependencies){}
 snapshot(){return {...this.state};} get busy(){return !!this.child;}
 private publish(patch:Partial<PracticeSpeechStatus>){this.state={...this.state,...patch,busy:this.busy,version:this.state.version+1};this.deps.changed(this.snapshot());}
 private current(child:ChildProcessWithoutNullStreams,generation:number){return this.child===child&&this.state.generation===generation;}
 private same(b:PracticeSpeechBinding){return !!b&&!!this.binding&&b.epoch===this.binding.epoch&&b.sessionID===this.binding.sessionID&&b.attemptID===this.binding.attemptID&&b.answerRevision===this.binding.answerRevision;}
 record(binding:PracticeSpeechBinding){
  if(this.busy||!this.deps.canRecord())throw Error(`Finish/stop the current operation before recording a ${this.deps.context??"Practice"} answer.`);
  const generation=this.state.generation+1;
  this.deps.begin(binding,generation);this.state={...this.state,generation};this.binding={...binding};this.transcript.clear();this.accepting=true;this.finishDeadline=0;
  let child:ChildProcessWithoutNullStreams;
  try{child=this.deps.spawn();this.child=child;}catch{this.closeTake("error","The microphone helper could not start. Use typed entry or retry explicitly.",true);return;}
  this.publish({generation,phase:"starting",peak:0,rms:0,forcedStop:false,message:"Starting microphone. Allow access if macOS asks; Cancel/Stop stays available."});
  child.stdout.setEncoding("utf8");
  let buffer="";
  child.stdout.on("data",chunk=>{
   if(!this.current(child,generation)||!this.accepting)return;
   buffer+=chunk.toString("utf8");
   if(buffer.length>256*1024){this.closeTake("error","Microphone protocol exceeded its bound. Available wording is incomplete.",true);return;}
   let end:number;while((end=buffer.indexOf("\n"))>=0){const line=buffer.slice(0,end);buffer=buffer.slice(end+1);if(!this.accepting)return;
    try{if(Buffer.byteLength(line)>64*1024)throw Error();this.event(JSON.parse(line));}catch{this.closeTake("error","Invalid microphone event. Available wording is incomplete; use typed entry.",true);return;}
   }
  });
  child.stderr.resume();child.stdin.on("error",()=>{});
  child.on("error",()=>{if(this.current(child,generation))this.closeTake("error","The microphone helper failed. Available wording remains reviewable.",true);});
  child.on("close",()=>{if(!this.current(child,generation))return;if(this.accepting)this.closeTake("error","The microphone helper ended unexpectedly. Available wording is unfinished.",true);clearTimeout(this.killTimer);this.killTimer=undefined;this.child=undefined;this.publish({});});
  this.timer=setTimeout(()=>this.closeTake("error","Microphone startup timed out. Check permission/assets, then retry or type the answer.",true),this.deps.startupMs??30000);
  child.stdin.write("record\n");
 }
 private event(raw:any){
  if(!raw||typeof raw!=="object")throw Error();
  if(this.state.phase==="finishing"&&performance.now()>=this.finishDeadline){this.closeTake("stopped","Finalization timed out. Available wording is unfinished; review it before confirming.",true);return;}
  const binding=this.binding!,generation=this.state.generation;
  if(raw.type==="practice_recording"){
   if(this.state.phase!=="starting"||raw.source!=="microphone")throw Error();clearTimeout(this.timer);this.deps.recording(binding,generation);this.publish({phase:"recording",message:"Recording your default microphone locally. Finish to review; Stop freezes available wording."});
   this.timer=setTimeout(()=>this.closeTake("limit","Five-minute recording limit reached. Available wording is incomplete; review or retry explicitly.",true),this.deps.recordMs??300000);
  }else if(raw.type==="transcript"){
   if(raw.source!=="microphone"||!["recording","finishing"].includes(this.state.phase))throw Error();
   const previous=this.transcript.snapshot();this.transcript.apply(raw);const next=this.transcript.snapshot();
   if(next.truncated||next.segments.map(s=>s.text).join(" ").length>16000){this.transcript.clear();for(const s of previous.segments)this.transcript.apply({...s});this.closeTake("limit","Recognized text exceeded its bound. Earlier wording is retained; the tail is incomplete. Shorten it yourself before confirmation.",true,true);return;}
   this.deps.transcript(binding,generation,next.segments);
  }else if(raw.type==="microphone_meter"){
   if(this.state.phase!=="recording")return;
   if(!Number.isFinite(raw.rms)||!Number.isFinite(raw.peak)||raw.rms<0||raw.peak<0||raw.rms>16||raw.peak>16)throw Error();this.publish({rms:raw.rms,peak:raw.peak});
  }else if(raw.type==="practice_finished"){
   if(this.state.phase!=="finishing"||raw.source!=="microphone"||typeof raw.complete!=="boolean")throw Error();this.closeTake("finished",raw.complete?"Recording finished. Review original and tentative wording before confirmation.":"Finalization was incomplete. Review available wording before confirmation.",!raw.complete);
  }else if(raw.type==="practice_stopped"){
   this.closeTake(raw.reason==="recording_limit"?"limit":"error",raw.reason==="recording_limit"?"Five-minute limit reached. Available wording is incomplete.":"The microphone stopped or changed. Available wording is unfinished; check the input and retry or type.",true);
  }else if(raw.type==="error"||raw.type==="transcription_status"&&raw.status==="error"){
   const message=raw.stage==="microphone_permission"?"Microphone access was denied/restricted. Enable it in macOS Privacy & Security or use typed entry.":raw.stage==="speech_model_missing"?`The local English model is not installed. Stop ${this.deps.context??"Practice"} and prepare it in Audio setup, or use typed entry.`:"Local microphone transcription failed or is unavailable. Check the input/model and retry, or use typed entry.";
   this.closeTake("error",message,true);
  }else if(raw.type!=="transcription_status")throw Error();
 }
 finish(binding:PracticeSpeechBinding){
  if(!this.same(binding)||!this.accepting||this.state.phase!=="recording")throw Error("Only the current recording can be finished.");
  clearTimeout(this.timer);this.finishDeadline=performance.now()+(this.deps.finishMs??2000);this.publish({phase:"finishing",message:"Microphone is closing; finalizing available text for up to two seconds…"});
  this.deps.seal(binding,this.state.generation,"finishing",this.state.message,false,false);
  this.timer=setTimeout(()=>this.closeTake("stopped","Finalization timed out. Available wording is unfinished; review before confirmation.",true),this.deps.finishMs??2000);
  this.child?.stdin.write("finish\n");
 }
 stop(binding?:PracticeSpeechBinding){if(binding&&!this.same(binding))throw Error("This Stop belongs to an older recording.");if(this.accepting)this.closeTake("stopped","Recording stopped. Available wording is unfinished; review or use typed entry.",true);}
 async release(){this.stop();const child=this.child;if(!child)return;await new Promise<void>(resolve=>{const timer=setTimeout(()=>{if(this.child===child)child.kill("SIGKILL");resolve();},350);child.once("close",()=>{clearTimeout(timer);resolve();});});}
 private closeTake(status:PracticeSpeechPhase,message:string,incomplete:boolean,truncated=false){
  if(!this.accepting)return;this.accepting=false;clearTimeout(this.timer);this.timer=undefined;
  try{this.deps.seal(this.binding!,this.state.generation,status,message,incomplete,truncated);}catch{/* A concurrent global Stop may already have sealed/invalidated this take. */}finally{
   this.publish({phase:status,rms:0,peak:0,message});const child=this.child;
   if(child){child.stdin.write("stop\n");this.killTimer=setTimeout(()=>{if(this.child===child){child.kill("SIGKILL");this.publish({forcedStop:true});}},this.deps.killMs??300);}
  }
 }
}
