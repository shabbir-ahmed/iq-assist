import {PracticeSpeech,type PracticeSpeechDependencies} from "./practice-speech";
import {practiceTakeBusy,type PracticeSpeechBinding,type PracticeSpeechStatus} from "./practice-speech-types";
import type {GuidedAnswerBinding} from "./guided-speech-types";
import type {GuidedInterviewController,GuidedState} from "./guided-interview";
interface Dependencies {
 coordinator:GuidedInterviewController;
 spawn:PracticeSpeechDependencies["spawn"];
 canRecord():boolean;
 changed(state:PracticeSpeechStatus):void;
 limits?:Pick<PracticeSpeechDependencies,"startupMs"|"finishMs"|"recordMs"|"killMs">;
}
/** Scoped adapter over the existing native microphone/ASR driver, with no auto-start path. */
export class GuidedSpeech {
 private driver:PracticeSpeech;private binding?:PracticeSpeechBinding;
 constructor(private deps:Dependencies){
  this.driver=new PracticeSpeech({
   spawn:deps.spawn,canRecord:deps.canRecord,changed:deps.changed,context:"Guided interview",...deps.limits,
   begin:(b,g)=>{deps.coordinator.beginSpeech(b,g);this.binding={...b};},
   recording:(b,g)=>{deps.coordinator.speechRecording(b,g);},
   transcript:(b,g,segments)=>{deps.coordinator.speechTranscript(b,g,segments);},
   seal:(b,g,p,m,incomplete,truncated)=>{deps.coordinator.sealSpeech(b,g,p,m,incomplete,truncated);}
  });
 }
 get busy(){return this.driver.busy;}
 snapshot(){return this.driver.snapshot();}
 record(raw:GuidedAnswerBinding){const b=this.deps.coordinator.speechBinding(raw);this.driver.record(b);}
 finish(raw:GuidedAnswerBinding){const b=this.deps.coordinator.speechBinding(raw);this.driver.finish(b);}
 stop(raw:GuidedAnswerBinding){const b=this.deps.coordinator.speechBinding(raw);this.driver.stop(b);}
 interrupt(){this.driver.stop();}
 release(){return this.driver.release();}
 observe(state:GuidedState){
  if(!this.driver.busy||!this.binding)return;
  const b=this.binding,s=state.session,t=s?.turns.at(-1),take=t?.speech;
  if(state.epoch!==b.epoch||s?.phase!=="active"||s.id!==b.sessionID||t?.id!==b.attemptID||t.answerRevision!==b.answerRevision||!practiceTakeBusy(take)||take?.generation!==this.driver.snapshot().generation)this.driver.stop();
 }
}
