import {createHash,randomUUID} from "node:crypto";
import type {ChildProcessWithoutNullStreams} from "node:child_process";
import type {GuidedState} from "./guided-interview";
import type {GuidedVoiceBinding,GuidedVoiceState,GuidedVoiceTarget,NativeVoice,VoicePurpose} from "./guided-voice-types";

interface Dependencies {
    list(signal:AbortSignal):Promise<unknown>;
    spawn():ChildProcessWithoutNullStreams;
    resolve(binding:GuidedVoiceBinding,purpose:VoicePurpose):GuidedVoiceTarget;
    changed(state:GuidedVoiceState):void;
    startupMs?:number; playbackMs?:number; killMs?:number;
}
const digest=(text:string)=>createHash("sha256").update(text).digest("hex");
const same=(a:GuidedVoiceBinding,b:GuidedVoiceBinding)=>a.epoch===b.epoch&&a.setupRevision===b.setupRevision&&a.sessionID===b.sessionID&&a.sessionRevision===b.sessionRevision&&a.turnID===b.turnID;
function inventory(raw:any):NativeVoice[] {
    if(!raw||raw.type!=="voices"||!Array.isArray(raw.voices)||raw.voices.length>1024)throw Error("Invalid voice inventory.");
    const ids=new Set<string>();
    return raw.voices.map((v:any)=>{
        if(!v||typeof v.id!=="string"||!v.id||v.id.length>512||ids.has(v.id)||typeof v.name!=="string"||!v.name||v.name.length>128||typeof v.language!=="string"||!/^en(?:-[A-Za-z0-9]+)*$/.test(v.language)||!Number.isInteger(v.gender)||v.gender<0||v.gender>2||!Number.isInteger(v.quality)||v.quality<0||v.quality>1000)throw Error("Invalid voice metadata.");
        ids.add(v.id);return {id:v.id,name:v.name,language:v.language,gender:v.gender,quality:v.quality};
    });
}
/** One output-only child at a time. Busy remains true until actual process close. */
export class GuidedVoice {
    private state:GuidedVoiceState={version:0,generation:0,inventory:"idle",voices:[],selectedID:"",phase:"idle",busy:false,message:"Load available English voices or continue with typed answers.",forcedStop:false};
    private child?:ChildProcessWithoutNullStreams;
    private accepting=false;private sent=false;private requestID="";
    private timer?:ReturnType<typeof setTimeout>;private killTimer?:ReturnType<typeof setTimeout>;
    private inventoryToken=0;private inventoryAbort?:AbortController;
    constructor(private deps:Dependencies){}
    get busy(){return !!this.child;}
    snapshot(){return structuredClone(this.state);}
    private publish(patch:Partial<GuidedVoiceState>){this.state={...this.state,...patch,busy:this.busy,version:this.state.version+1};this.deps.changed(this.snapshot());}
    private version(raw:unknown){if(!Number.isSafeInteger(raw)||raw!==this.state.version)throw Error("Voice controls changed. Use the current selection and retry explicitly.");}
    async refresh(version:unknown){
        this.version(version);if(this.busy||this.state.inventory==="loading")throw Error("Stop playback or wait for voice discovery before refreshing.");
        const token=++this.inventoryToken,abort=new AbortController();this.inventoryAbort=abort;
        this.publish({inventory:"loading",message:"Checking available native English voices locally…"});
        try {
            const voices=inventory(await this.deps.list(abort.signal));if(token!==this.inventoryToken)return this.snapshot();
            let selectedID=this.state.selectedID;
            if(!selectedID)selectedID=voices.find(v=>v.name==="Samantha"&&v.language==="en-US")?.id??"";
            this.publish({inventory:"ready",voices,selectedID,message:!voices.length?"No available English voice was found. Use typed answers; manage voices in macOS settings and refresh.":selectedID&&!voices.some(v=>v.id===selectedID)?"The selected voice is unavailable. Choose another voice explicitly; none was substituted.":"Choose a voice and Preview voice or Play question. Nothing plays automatically."});
        }catch{if(token===this.inventoryToken)this.publish({inventory:"error",voices:[],message:"Native voice discovery failed. Retry Refresh voices or continue with typed answers."});}
        finally{if(token===this.inventoryToken)this.inventoryAbort=undefined;}
        return this.snapshot();
    }
    select(version:unknown,id:unknown){
        this.version(version);if(this.busy||this.state.inventory!=="ready"||typeof id!=="string"||!this.state.voices.some(v=>v.id===id))throw Error("Choose an available voice after playback stops. Refresh if it is missing.");
        this.publish({selectedID:id,message:"Voice selected for your next explicit playback. No audio started."});return this.snapshot();
    }
    play(version:unknown,binding:GuidedVoiceBinding,purpose:VoicePurpose){
        this.version(version);if(this.busy)throw Error("Wait for playback to stop before starting another utterance.");
        if(!["preview","question"].includes(purpose)||this.state.inventory!=="ready"||!this.state.voices.some(v=>v.id===this.state.selectedID))throw Error("Select an available English voice. Refresh voices if the selection is unavailable; typed answers remain available.");
        // Main-owned target only, resolved synchronously before claiming the output child.
        const target=this.deps.resolve(binding,purpose);
        if(target.purpose!==purpose||!same(target.binding,binding)||!target.text.trim()||target.text.length>2000)throw Error("Question playback is no longer current.");
        this.requestID=randomUUID();this.sent=false;this.accepting=true;
        this.state={...this.state,generation:this.state.generation+1,binding:structuredClone(target.binding),purpose,textSHA256:digest(target.text),forcedStop:false};
        let child:ChildProcessWithoutNullStreams;
        try{child=this.deps.spawn();this.child=child;}catch{this.accepting=false;this.publish({phase:"error",message:"Native speech could not start. Retry explicitly or use the displayed question."});return this.snapshot();}
        const generation=this.state.generation,current=()=>this.child===child&&this.state.generation===generation;
        this.publish({phase:"starting",message:purpose==="preview"?"Starting voice preview… Microphone is off.":"Starting the displayed question… Microphone is off."});
        let buffer="";child.stdout.setEncoding("utf8");
        child.stdout.on("data",chunk=>{
            if(!current()||!this.accepting)return;buffer+=chunk;
            if(Buffer.byteLength(buffer)>64*1024){this.fail("Native speech returned excessive output. Retry or read the question.");return;}
            let end:number;
            while((end=buffer.indexOf("\n"))>=0){
                const line=buffer.slice(0,end);buffer=buffer.slice(end+1);if(!this.accepting)return;
                try{this.event(JSON.parse(line),target);}catch{this.fail("Invalid native speech reply. Playback stopped; use the displayed question.");return;}
            }
        });
        child.stderr.resume();child.stdin.on("error",()=>{if(current()&&this.accepting)this.fail("Native speech input closed. Retry playback explicitly.");});
        child.on("error",()=>{if(current())this.fail("Native speech failed. Use the displayed question or retry explicitly.");});
        child.on("close",()=>{
            if(!current())return;
            if(this.accepting)this.fail("Native speech ended unexpectedly. Use the displayed question or retry explicitly.");
            clearTimeout(this.timer);clearTimeout(this.killTimer);this.timer=undefined;this.killTimer=undefined;this.child=undefined;
            this.publish(this.state.phase==="stopping"?{phase:"stopped",message:"Playback stopped. It stays off until another explicit Preview or Play action."}:{});
        });
        this.timer=setTimeout(()=>this.fail("Native speech startup timed out. Refresh voices or use the displayed question."),this.deps.startupMs??5000);
        return this.snapshot();
    }
    private event(raw:any,target:GuidedVoiceTarget){
        if(!raw||typeof raw!=="object")throw Error();
        if(raw.type==="ready"){
            if(this.sent||this.state.phase!=="starting")throw Error();
            // The child can become ready after Pause/Stop/expiry. Revalidate before any speech.
            let current:GuidedVoiceTarget;
            try{current=this.deps.resolve(target.binding,target.purpose);}catch{this.stop();return;}
            if(!this.accepting)return;
            if(!same(current.binding,target.binding)||current.text!==target.text||current.purpose!==target.purpose){this.stop();return;}
            this.sent=true;
            this.child!.stdin.write(JSON.stringify({command:"start",requestID:this.requestID,voiceID:this.state.selectedID,text:current.text})+"\n");return;
        }
        if(!this.sent||raw.requestID!==this.requestID||raw.voiceID!==this.state.selectedID||raw.textSHA256!==this.state.textSHA256)throw Error();
        if(raw.type==="speaking"||raw.type==="finished"){
            try{const current=this.deps.resolve(target.binding,target.purpose);if(!same(current.binding,target.binding)||current.text!==target.text){this.stop();return;}}catch{this.stop();return;}
            if(!this.accepting)return;
        }
        if(raw.type==="speaking"){
            if(this.state.phase!=="starting")throw Error();clearTimeout(this.timer);
            this.publish({phase:"speaking",message:this.state.purpose==="preview"?"Playing voice preview. Microphone is off.":"Reading the displayed question. Microphone is off; answering never records automatically."});
            this.timer=setTimeout(()=>this.fail("Playback exceeded its limit and stopped. Use the displayed question."),this.deps.playbackMs??60000);
        }else if(raw.type==="finished"){
            if(this.state.phase!=="speaking"||raw.isSpeaking!==false)throw Error();
            this.accepting=false;clearTimeout(this.timer);this.publish({phase:"finished",message:"Playback finished. Continue typing; no microphone was started."});this.awaitClose();
        }else if(raw.type==="error"){
            this.fail(raw.stage==="voice_unavailable"?"The selected voice is unavailable. Refresh and choose a voice explicitly; no voice was substituted.":"Local playback failed. Refresh voices or use the displayed question.");
        }else throw Error();
    }
    private awaitClose(){
        const child=this.child;if(!child)return;
        clearTimeout(this.killTimer);this.killTimer=setTimeout(()=>{if(this.child===child){this.publish({forcedStop:true});child.kill("SIGKILL");}},this.deps.killMs??350);
    }
    private fail(message:string){
        if(!this.accepting)return;this.accepting=false;clearTimeout(this.timer);this.publish({phase:"error",message});
        this.child?.stdin.write("stop\n");this.child?.kill("SIGTERM");this.awaitClose();
    }
    stop(generation?:unknown){
        if(generation!==undefined&&generation!==this.state.generation)throw Error("This Stop belongs to an older playback.");
        if(this.accepting){this.accepting=false;clearTimeout(this.timer);this.publish({phase:"stopping",message:"Stopping local playback. Resume or another question never starts speech automatically."});this.child?.stdin.write("stop\n");this.child?.kill("SIGTERM");this.awaitClose();}
        return this.snapshot();
    }
    observe(state:GuidedState){
        const b=this.state.binding;if(!this.accepting||!b)return;
        const s=state.session,t=s?.turns.at(-1),current={epoch:state.epoch,setupRevision:state.setup.revision,sessionID:s?.id,sessionRevision:s?.revision,turnID:t?.id};
        if(!same(b,current)||(this.state.purpose==="question"?s?.phase!=="active":!!s))this.stop();
    }
    cancelAll(){
        ++this.inventoryToken;this.inventoryAbort?.abort();this.inventoryAbort=undefined;
        if(this.state.inventory==="loading")this.publish({inventory:"idle",message:"Voice discovery canceled. Refresh explicitly when ready."});
        this.stop();
    }
    async release(){
        this.cancelAll();const child=this.child;if(!child)return;
        await new Promise<void>((resolve,reject)=>{
            const timer=setTimeout(()=>{child.kill("SIGKILL");reject(Error("Native speech teardown did not complete. Quit to release it."));},1000);
            child.once("close",()=>{clearTimeout(timer);resolve();});
        });
    }
}
