// Local, output-only speech. No microphone, capture, files, model or network API.
import Foundation
import Darwin
import AVFAudio
import CryptoKit

func emit(_ value:[String:Any]) {
    if let data=try? JSONSerialization.data(withJSONObject:value,options:[.sortedKeys]) {
        FileHandle.standardOutput.write(data);FileHandle.standardOutput.write(Data([10]))
    }
}
func voices()->[AVSpeechSynthesisVoice] {
    AVSpeechSynthesisVoice.speechVoices().filter {
        !$0.voiceTraits.contains(.isPersonalVoice) && ($0.language=="en" || $0.language.hasPrefix("en-"))
    }.sorted {$0.identifier<$1.identifier}
}
@MainActor final class Playback:NSObject,AVSpeechSynthesizerDelegate {
    let synth=AVSpeechSynthesizer()
    var requestID="",voiceID="",textHash="",begun=false,stopping=false,done=false
    var timer:DispatchSourceTimer?,signals:[DispatchSourceSignal]=[]
    func event(_ type:String,_ extra:[String:Any]=[:]) {
        var data:[String:Any]=["type":type,"requestID":requestID,"voiceID":voiceID,"textSHA256":textHash]
        for (key,value) in extra {data[key]=value};emit(data)
    }
    func finish(_ type:String,_ extra:[String:Any]=[:],_ code:Int32=0) {
        guard !done else{return};done=true;timer?.cancel()
        event(type,extra);exit(code)
    }
    func stop() {
        guard !done,!stopping else{return};stopping=true
        synth.stopSpeaking(at:.immediate)
        pollStopped(0)
    }
    func pollStopped(_ attempt:Int) {
        guard !done else{return}
        if !synth.isSpeaking {finish("stopped",["isSpeaking":false]);return}
        if attempt>=20 {finish("error",["stage":"stop_timeout"],1);return}
        DispatchQueue.main.asyncAfter(deadline:.now()+0.01){[weak self] in self?.pollStopped(attempt+1)}
    }
    func receive(_ line:Data?) {
        guard !done else{return}
        guard let line else {stop();return}
        if line==Data("stop".utf8) {stop();return}
        guard !begun,!stopping,line.count<=16384,
          let r=(try? JSONSerialization.jsonObject(with:line)) as? [String:Any],
          Set(r.keys)==Set(["command","requestID","voiceID","text"]),r["command"] as? String=="start",
          let id=r["requestID"] as? String,UUID(uuidString:id) != nil,
          let selected=r["voiceID"] as? String,selected.utf16.count<=512,
          let text=r["text"] as? String,!text.trimmingCharacters(in:.whitespacesAndNewlines).isEmpty,text.utf16.count<=2000
        else {finish("error",["stage":"invalid_command"],1);return}
        begun=true;requestID=id;voiceID=selected;textHash=SHA256.hash(data:Data(text.utf8)).map{String(format:"%02x",$0)}.joined()
        guard let voice=voices().first(where:{$0.identifier==selected}) else {finish("error",["stage":"voice_unavailable"],1);return}
        let utterance=AVSpeechUtterance(string:text);utterance.voice=voice;utterance.rate=AVSpeechUtteranceDefaultSpeechRate
        synth.speak(utterance)
    }
    func run() {
        synth.delegate=self
        for number in [SIGTERM,SIGINT] {
            signal(number,SIG_IGN)
            let source=DispatchSource.makeSignalSource(signal:number,queue:.main)
            source.setEventHandler{[weak self] in self?.stop()};source.resume();signals.append(source)
        }
        signal(SIGPIPE,SIG_IGN)
        let timeout=DispatchSource.makeTimerSource(queue:.main);timeout.schedule(deadline:.now()+60)
        timeout.setEventHandler{[weak self] in self?.synth.stopSpeaking(at:.immediate);self?.finish("error",["stage":"playback_timeout"],1)};timeout.resume();timer=timeout
        DispatchQueue.global(qos:.userInitiated).async { [weak self] in
            var pending=Data()
            while true {
                var bytes=[UInt8](repeating:0,count:1024)
                let count=Darwin.read(STDIN_FILENO,&bytes,bytes.count)
                if count<0 && errno==EINTR {continue}
                let chunk=count>0 ? Data(bytes.prefix(count)):Data()
                if chunk.isEmpty {DispatchQueue.main.async {self?.receive(nil)};return}
                pending.append(chunk)
                while let end=pending.firstIndex(of:10) {
                    let line=Data(pending[..<end]);pending.removeSubrange(...end)
                    if line.count>16384 {DispatchQueue.main.async{self?.finish("error",["stage":"invalid_command"],1)};return}
                    DispatchQueue.main.async {self?.receive(line)}
                }
                if pending.count>16384 {DispatchQueue.main.async{self?.finish("error",["stage":"invalid_command"],1)};return}
            }
        }
        emit(["type":"ready"])
    }
    nonisolated func speechSynthesizer(_ s:AVSpeechSynthesizer,didStart u:AVSpeechUtterance) {
        DispatchQueue.main.async{[weak self] in guard let self,!self.done,!self.stopping else{return};self.event("speaking")}
    }
    nonisolated func speechSynthesizer(_ s:AVSpeechSynthesizer,didFinish u:AVSpeechUtterance) {
        DispatchQueue.main.async{[weak self] in guard let self,!self.done else{return};if self.stopping{self.pollStopped(0)}else if !self.synth.isSpeaking{self.finish("finished",["isSpeaking":false])}else{self.finish("error",["stage":"unexpected_speaking"],1)}}
    }
    nonisolated func speechSynthesizer(_ s:AVSpeechSynthesizer,didCancel u:AVSpeechUtterance) {
        DispatchQueue.main.async{[weak self] in guard let self,!self.done else{return};if self.stopping{self.pollStopped(0)}else{self.finish("error",["stage":"unexpected_cancel"],1)}}
    }
}
@main struct Main {
    @MainActor static func main() {
        guard CommandLine.arguments.count==2 else{emit(["type":"error","stage":"invalid_mode"]);exit(1)}
        if CommandLine.arguments[1]=="--list" {
            emit(["type":"voices","voices":voices().map{["id":$0.identifier,"name":$0.name,"language":$0.language,"gender":$0.gender.rawValue,"quality":$0.quality.rawValue] as [String:Any]}]);return
        }
        guard CommandLine.arguments[1]=="--play" else{emit(["type":"error","stage":"invalid_mode"]);exit(1)}
        let playback=Playback();playback.run();withExtendedLifetime(playback){RunLoop.main.run()}
    }
}
