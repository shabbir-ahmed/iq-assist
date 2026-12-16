// Study-only local voice inventory/render/play probe. No microphone or app IPC.
import Foundation
import AVFAudio

func emit(_ value:[String:Any]) {
    if let data=try? JSONSerialization.data(withJSONObject:value,options:[.sortedKeys]),let text=String(data:data,encoding:.utf8){print(text);fflush(stdout)}
}
func stockVoices()->[AVSpeechSynthesisVoice] {
    AVSpeechSynthesisVoice.speechVoices().filter { !$0.voiceTraits.contains(.isPersonalVoice) }.sorted {$0.identifier<$1.identifier}
}
@MainActor final class VoiceProbe:NSObject,AVSpeechSynthesizerDelegate {
    let synth=AVSpeechSynthesizer()
    var started=DispatchTime.now().uptimeNanoseconds
    var firstBuffer:Double?,firstSignal:Double?,delegateStart:Double?,stopRequested:Double?
    var frames:Int64=0,rate:Double=0,peak:Float=0,mode="",output:String?,voiceID=""
    var terminalCallback=""
    var file:AVAudioFile?,done=false,timer:DispatchSourceTimer?,stopMs:Double?
    func ms()->Double {Double(DispatchTime.now().uptimeNanoseconds-started)/1_000_000}
    func finish(_ status:String,_ error:String?=nil) {
        guard !done else{return};done=true;timer?.cancel();file=nil
        var result:[String:Any]=["type":"voice_result","status":status,"mode":mode,"voiceID":voiceID,"wallMs":ms(),"frames":frames,"sampleRate":rate,"peak":peak,"durationMs":rate>0 ? Double(frames)/rate*1000:0,"isSpeaking":synth.isSpeaking,"terminalCallback":terminalCallback]
        if let v=firstBuffer{result["firstBufferMs"]=v};if let v=firstSignal{result["firstSignalMs"]=v}
        if let v=delegateStart{result["delegateStartMs"]=v};if let v=stopRequested{result["stopRequestMs"]=v;result["stopCallbackMs"]=ms()-v}
        if let error{result["error"]=error};emit(result);exit(status=="error" ? 1:0)
    }
    func start(_ request:[String:Any]) {
        guard let text=request["text"] as? String,!text.trimmingCharacters(in:.whitespacesAndNewlines).isEmpty,text.utf16.count<=2000,
          let id=request["voiceID"] as? String,let voice=stockVoices().first(where:{$0.identifier==id}),
          let requested=request["mode"] as? String,["render","play"].contains(requested) else {finish("error","Invalid voice/text/mode; stock installed voice required");return}
        mode=requested;voiceID=id;output=request["output"] as? String
        if mode=="render" && (output==nil || FileManager.default.fileExists(atPath:output!)){finish("error","Render requires a new output path");return}
        if let stop=request["stopAfterMs"] as? Double {guard mode=="play",stop>=50,stop<=2000 else{finish("error","Invalid playback stop bound");return};stopMs=stop}
        synth.delegate=self;started=DispatchTime.now().uptimeNanoseconds
        let timeout=DispatchSource.makeTimerSource(queue:.main);timeout.schedule(deadline:.now()+30);timeout.setEventHandler{[weak self] in self?.synth.stopSpeaking(at:.immediate);self?.finish("error","Voice timeout")};timer=timeout;timeout.resume()
        let utterance=AVSpeechUtterance(string:text);utterance.voice=voice;utterance.rate=AVSpeechUtteranceDefaultSpeechRate
        if mode=="play" {synth.speak(utterance)} else {
            synth.write(utterance){[weak self] buffer in
                guard let pcm=buffer as? AVAudioPCMBuffer else{return}
                DispatchQueue.main.async {self?.consume(pcm)}
            }
        }
    }
    func consume(_ pcm:AVAudioPCMBuffer) {
        guard !done else{return};if pcm.frameLength==0{finish(frames>0 && peak>0 ? "rendered":"error",frames>0 && peak>0 ? nil:"No non-silent PCM");return}
        if firstBuffer==nil {firstBuffer=ms()};rate=pcm.format.sampleRate
        if let channels=pcm.floatChannelData {for c in 0..<Int(pcm.format.channelCount){for i in 0..<Int(pcm.frameLength){peak=max(peak,abs(channels[c][i]))}}}
        else if let channels=pcm.int16ChannelData {for c in 0..<Int(pcm.format.channelCount){for i in 0..<Int(pcm.frameLength){peak=max(peak,Float(abs(Int32(channels[c][i])))/32768)}}}
        if peak>0.000001 && firstSignal==nil{firstSignal=ms()}
        do {if file==nil{file=try AVAudioFile(forWriting:URL(fileURLWithPath:output!),settings:pcm.format.settings)};try file!.write(from:pcm);frames+=Int64(pcm.frameLength)}
        catch{finish("error","PCM file write failed")}
    }
    nonisolated func speechSynthesizer(_ s:AVSpeechSynthesizer,didStart u:AVSpeechUtterance){DispatchQueue.main.async{[weak self] in self?.didStartPlayback()}}
    nonisolated func speechSynthesizer(_ s:AVSpeechSynthesizer,didFinish u:AVSpeechUtterance){DispatchQueue.main.async{[weak self] in guard let self,self.mode=="play" else{return};self.terminalCallback="didFinish";if self.stopMs==nil{self.finish("played")}else if self.stopRequested != nil && !self.synth.isSpeaking{self.finish("stopped")}else{self.finish("error","Unexpected finish before a confirmed Stop")}}}
    nonisolated func speechSynthesizer(_ s:AVSpeechSynthesizer,didCancel u:AVSpeechUtterance){DispatchQueue.main.async{[weak self] in guard let self,self.mode=="play" else{return};self.terminalCallback="didCancel";self.finish(self.stopRequested != nil && !self.synth.isSpeaking ? "stopped":"error")}}
    private func didStartPlayback(){
        guard mode=="play" else{return};delegateStart=ms();emit(["type":"voice_started","voiceID":voiceID,"delegateStartMs":delegateStart!])
        if let stopMs {DispatchQueue.main.asyncAfter(deadline:.now()+stopMs/1000){[weak self] in guard let self,!self.done else{return};self.stopRequested=self.ms();if !self.synth.stopSpeaking(at:.immediate){self.finish("error","Playback stop refused")}}}
    }
}
@main struct Main {
    @MainActor static func main(){
        if CommandLine.arguments.contains("--list"){
            emit(["type":"voices","voices":stockVoices().map{["id":$0.identifier,"name":$0.name,"language":$0.language,"gender":$0.gender.rawValue,"quality":$0.quality.rawValue] as [String:Any]}]);return
        }
        guard let line=readLine(),line.utf8.count<=16384,let data=line.data(using:.utf8),let request=(try? JSONSerialization.jsonObject(with:data)) as? [String:Any] else {emit(["status":"error","error":"Invalid bounded input"]);exit(1)}
        let probe=VoiceProbe();probe.start(request);withExtendedLifetime(probe){RunLoop.main.run()}
    }
}
