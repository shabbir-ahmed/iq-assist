import Foundation
import Speech
@preconcurrency import AVFoundation
import CoreMedia

func output(_ value: [String: Any]) {
 guard let data = try? JSONSerialization.data(withJSONObject:value,options:[.sortedKeys]) else { return }
 FileHandle.standardOutput.write(data); FileHandle.standardOutput.write(Data([10]))
}
func details(_ text: AttributedString) -> [String: Any] {
 let runs = text.runs.map { run -> [String: Any] in
  var item: [String:Any] = ["text":String(text[run.range].characters)]
  if let confidence = run.transcriptionConfidence, confidence.isFinite { item["confidence"] = confidence }
  return item
 }
 return ["text":String(text.characters),"runs":runs]
}
@main struct Probe {
 static func main() async {
  do {
   let args = CommandLine.arguments
   guard args.count >= 4 else { throw NSError(domain:"usage: probe profile locale file",code:1) }
   let profile=args[1],locale=Locale(identifier:args[2]);let file=try AVAudioFile(forReading:URL(fileURLWithPath:args[3]))
   if profile.hasPrefix("dictation") {
    guard let supported = await DictationTranscriber.supportedLocale(equivalentTo:locale) else { throw NSError(domain:"unsupported locale",code:1) }
    let module=DictationTranscriber(locale:supported,contentHints:[],transcriptionOptions:[.punctuation],reportingOptions:[.volatileResults,.alternativeTranscriptions],attributeOptions:[.transcriptionConfidence])
    let status=await AssetInventory.status(forModules:[module]);output(["type":"status","assetStatus":String(describing:status)])
    guard status == .installed else { throw NSError(domain:"dictation assets not installed",code:2) }
    let analyzer=SpeechAnalyzer(modules:[module]);let context=AnalysisContext()
    if profile == "dictation-context" {context.contextualStrings[.general]=["at most","at least","Redis","PostgreSQL","Kubernetes","TypeScript","GraphQL","megabytes","milliseconds"]}
    try await analyzer.setContext(context)
    let task=Task { for try await result in module.results { output(["type":"result","final":result.isFinal,"startMs":CMTimeGetSeconds(result.range.start)*1000,"endMs":CMTimeGetSeconds(CMTimeRangeGetEnd(result.range))*1000,"primary":details(result.text),"alternatives":result.alternatives.map(details)]) } }
    try await analyzer.start(inputAudioFile:file,finishAfterFile:true);try await task.value
   } else {
    guard let supported = await SpeechTranscriber.supportedLocale(equivalentTo:locale) else { throw NSError(domain:"unsupported locale",code:1) }
    let preset=SpeechTranscriber.Preset.progressiveTranscription
    output(["type":"configuration","presetReporting":preset.reportingOptions.map{String(describing:$0)},"presetAttributes":preset.attributeOptions.map{String(describing:$0)}])
    var reporting=preset.reportingOptions
    if profile != "baseline" { reporting.insert(.alternativeTranscriptions) }
    if profile == "accurate" { reporting.remove(.fastResults) }
    let module=SpeechTranscriber(locale:supported,transcriptionOptions:preset.transcriptionOptions,reportingOptions:reporting,attributeOptions: profile == "baseline" ? preset.attributeOptions : [.transcriptionConfidence])
    _ = try await AssetInventory.reserve(locale:supported)
    let status=await AssetInventory.status(forModules:[module]);output(["type":"status","locale":supported.identifier,"assetStatus":String(describing:status),"installedLocales":await SpeechTranscriber.installedLocales.map{$0.identifier}]);
    let analyzer=SpeechAnalyzer(modules:[module]);let task=Task { for try await result in module.results { output(["type":"result","final":result.isFinal,"startMs":CMTimeGetSeconds(result.range.start)*1000,"endMs":CMTimeGetSeconds(CMTimeRangeGetEnd(result.range))*1000,"primary":details(result.text),"alternatives":result.alternatives.map(details)]) } }
    try await analyzer.start(inputAudioFile:file,finishAfterFile:true);try await task.value
   }
   output(["type":"complete"])
  }catch{ output(["type":"error","message":String(describing:error)]);exit(1) }
 }
}
