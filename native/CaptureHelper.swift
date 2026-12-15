import Foundation
import AppKit
import CoreAudio
import AudioToolbox
@preconcurrency import AVFoundation
import Speech
import CoreMedia
import Darwin

let resourcePrefix = "io.interviewquestionassistant.capture."
let eventOutputLock = NSLock()

func emit(_ payload: [String: Any]) {
    guard let data = try? JSONSerialization.data(withJSONObject: payload, options: [.sortedKeys]) else { return }
    var line = data; line.append(10)
    eventOutputLock.lock(); defer { eventOutputLock.unlock() }
    FileHandle.standardOutput.write(line)
}

@available(macOS 26.0, *)
func speechSupport(prepare: Bool = false) async -> [String: Any] {
    guard SpeechTranscriber.isAvailable,
          let locale = await SpeechTranscriber.supportedLocale(equivalentTo: Locale(identifier: "en-US")) else {
        return ["type": "speech_support", "available": false, "ready": false, "message": "On-device English transcription is unavailable on this Mac."]
    }
    let module = SpeechTranscriber(locale: locale, preset: .progressiveTranscription)
    do {
        if prepare {
            // false means it was already reserved; that is still a successful setup.
            _ = try await AssetInventory.reserve(locale: locale)
            if let request = try await AssetInventory.assetInstallationRequest(supporting: [module]) {
                try await request.downloadAndInstall()
            }
        }
        let status = await AssetInventory.status(forModules: [module])
        return ["type": "speech_support", "available": true, "ready": status == .installed,
                "locale": locale.identifier, "assetStatus": String(describing: status),
                "message": status == .installed ? "On-device English transcription is ready." : "Prepare the free English model before starting transcription."]
    } catch {
        return ["type": "speech_support", "available": true, "ready": false,
                "message": "The English model could not be prepared. Check your connection and free disk space, then retry."]
    }
}

@available(macOS 26.0, *)
func fidelityModule(locale: Locale, mode: String) -> SpeechTranscriber {
    var reporting: Set<SpeechTranscriber.ReportingOption> = [.volatileResults, .alternativeTranscriptions]
    if mode == "fast" { reporting.insert(.fastResults) }
    return SpeechTranscriber(locale: locale, transcriptionOptions: SpeechTranscriber.Preset.progressiveTranscription.transcriptionOptions,
                             reportingOptions: reporting, attributeOptions: [.transcriptionConfidence])
}

@available(macOS 26.0, *)
func recognitionMetadata(text: AttributedString, alternatives: [AttributedString]) -> [String: Any] {
    let primary = String(text.characters).trimmingCharacters(in: .whitespacesAndNewlines)
    var variants: [String] = []
    for alternative in alternatives {
        let value = String(alternative.characters).trimmingCharacters(in: .whitespacesAndNewlines)
        if !value.isEmpty, value != primary, value.utf16.count <= 2048, !variants.contains(value), variants.count < 3 { variants.append(value) }
    }
    var confidence: [[String: Any]] = []
    for run in text.runs {
        guard confidence.count < 128, let value = run.transcriptionConfidence, value.isFinite, value >= 0, value <= 1 else { continue }
        let start = String(text[text.startIndex..<run.range.lowerBound].characters).utf16.count
        let length = String(text[run.range].characters).utf16.count
        if length > 0 { confidence.append(["startOffset": start, "endOffset": start + length, "value": value]) }
    }
    return ["alternatives": variants, "confidence": confidence]
}

@MainActor protocol LocalRecognitionSession {
    var audioTimeMs: Double { get }
    func feed(meter: OpaquePointer)
    func stop()
}

@available(macOS 26.0, *)
@MainActor final class LocalSpeech: LocalRecognitionSession {
    private var active = true
    var isRunning: Bool { active }
    private let mode: String
    private let source: String
    private let practice: Bool
    private var finishing = false
    var timelineOffsetMs: Double = 0
    init(mode: String, source: String = "meeting", practice: Bool = false) { self.mode = mode; self.source = source; self.practice = practice }
    private func report(_ payload: [String: Any]) {
        var event = payload
        if source == "microphone" { event["source"] = source }
        emit(event)
    }
    private var analyzer: SpeechAnalyzer?
    private var continuation: AsyncStream<AnalyzerInput>.Continuation?
    private var resultsTask: Task<Void, Never>?
    private var inputFormat: AVAudioFormat?
    private var outputFormat: AVAudioFormat?
    private var converter: AVAudioConverter?
    private var inputCapacity: AVAudioFrameCount = 0
    private var outputFrames: Int64 = 0
    var audioTimeMs: Double { Double(outputFrames) / (outputFormat?.sampleRate ?? 1) * 1000 }

    func prepare(sampleRate: Double) async throws {
        report(["type": "transcription_status", "status": "preparing", "message": "Preparing on-device English transcription…"])
        guard SpeechTranscriber.isAvailable,
              let locale = await SpeechTranscriber.supportedLocale(equivalentTo: Locale(identifier: "en-US")) else {
            throw AudioFailure(stage: "speech_unavailable", status: -1)
        }
        let inventoryModule = SpeechTranscriber(locale: locale, preset: .progressiveTranscription)
        guard await AssetInventory.status(forModules: [inventoryModule]) == .installed else {
            throw AudioFailure(stage: "speech_model_missing", status: -1)
        }
        let module = fidelityModule(locale: locale, mode: mode)
        guard active,
              let source = AVAudioFormat(commonFormat: .pcmFormatFloat32, sampleRate: sampleRate, channels: 1, interleaved: false),
              let destination = await SpeechAnalyzer.bestAvailableAudioFormat(compatibleWith: [module], considering: source) else {
            throw AudioFailure(stage: "speech_audio_format", status: -1)
        }
        inputFormat = source; outputFormat = destination
        inputCapacity = AVAudioFrameCount(sampleRate / 10)
        if !source.isEqual(destination) {
            guard let conversion = AVAudioConverter(from: source, to: destination) else { throw AudioFailure(stage: "speech_converter", status: -1) }
            converter = conversion
        }
        let pair = AsyncStream<AnalyzerInput>.makeStream(bufferingPolicy: .bufferingOldest(20))
        continuation = pair.continuation
        let analyzer = SpeechAnalyzer(modules: [module])
        self.analyzer = analyzer
        try await analyzer.prepareToAnalyze(in: destination)
        guard active else { await analyzer.cancelAndFinishNow(); return }
        resultsTask = Task { [weak self] in
            do {
                for try await result in module.results {
                    guard let self, self.active, !Task.isCancelled else { return }
                    let start = CMTimeGetSeconds(result.range.start) * 1000
                    let end = CMTimeGetSeconds(CMTimeRangeGetEnd(result.range)) * 1000
                    let text = String(result.text.characters)
                    guard start.isFinite, end.isFinite, end > start else { continue }
                    if text.utf16.count > 16384 {
                        if self.practice { self.fail("A recognized phrase exceeded the input limit. Available wording is incomplete; use typed entry.") }
                        continue
                    }
                    report(["type": "transcript", "startMs": max(0, start + self.timelineOffsetMs), "endMs": end + self.timelineOffsetMs, "text": text, "final": result.isFinal,
                          "recognition": recognitionMetadata(text: result.text, alternatives: result.alternatives)])
                }
                if let self, self.active, !self.finishing { self.fail("On-device recognition ended. Stop and Start again to resume.") }
            } catch {
                if let self, self.active { self.fail("On-device recognition failed. Stop and Start again to retry.") }
            }
        }
        try await analyzer.start(inputSequence: pair.stream)
        guard active else { await analyzer.cancelAndFinishNow(); return }
        report(["type": "transcription_status", "status": "listening", "message": "Transcribing English on this Mac (\(mode == "fast" ? "faster captions" : "accuracy first"))."])
    }

    func feed(meter: OpaquePointer) {
        guard active, let source = inputFormat, let destination = outputFormat, let continuation else { return }
        guard iq_meter_dropped_frames(meter) == 0 else {
            fail("Transcription fell behind and audio was dropped. Stop and Start again; the transcript is incomplete."); return
        }
        // Runs on the helper control queue, never on Core Audio's real-time callback.
        for _ in 0..<3 {
            guard let input = AVAudioPCMBuffer(pcmFormat: source, frameCapacity: inputCapacity), let channel = input.floatChannelData?[0] else {
                fail("Could not allocate the speech input buffer."); return
            }
            let count = iq_meter_read_mono(meter, channel, inputCapacity)
            if count == 0 { return }
            input.frameLength = count
            let output: AVAudioPCMBuffer
            if let converter {
                let capacity = AVAudioFrameCount(ceil(Double(count) * destination.sampleRate / source.sampleRate)) + 64
                guard let converted = AVAudioPCMBuffer(pcmFormat: destination, frameCapacity: capacity) else { fail("Could not allocate the speech conversion buffer."); return }
                var supplied = false
                var error: NSError?
                let status = converter.convert(to: converted, error: &error) { _, inputStatus in
                    if supplied { inputStatus.pointee = .noDataNow; return nil }
                    supplied = true; inputStatus.pointee = .haveData; return input
                }
                if status == .error || error != nil { fail("Audio conversion failed. Stop and Start again."); return }
                output = converted
            } else { output = input }
            if output.frameLength == 0 { continue }
            let start = CMTime(value: outputFrames, timescale: CMTimeScale(destination.sampleRate.rounded()))
            outputFrames += Int64(output.frameLength)
            switch continuation.yield(AnalyzerInput(buffer: output, bufferStartTime: start)) {
            case .enqueued: break
            case .dropped: fail("Recognition could not keep up. Stop and Start again; the transcript is incomplete."); return
            case .terminated: fail("Recognition stopped receiving audio. Stop and Start again."); return
            @unknown default: fail("Recognition input is unavailable."); return
            }
        }
    }
    private func fail(_ message: String) {
        guard active else { return }
        stop()
        report(["type": "transcription_status", "status": "error", "message": message])
    }
    // Practice-only graceful finalization; ordinary meeting Stop keeps cancelling.
    func finish() async -> Bool {
        guard active, let analyzer else { return false }
        finishing = true
        continuation?.finish(); continuation = nil
        do {
            try await analyzer.finalizeAndFinishThroughEndOfInput()
            await resultsTask?.value
            guard active else { return false }
            active = false; resultsTask = nil; self.analyzer = nil; converter = nil
            return true
        } catch { stop(); return false }
    }
    func stop() {
        active = false
        continuation?.finish(); continuation = nil
        resultsTask?.cancel(); resultsTask = nil
        if let analyzer { Task { await analyzer.cancelAndFinishNow() } }
        analyzer = nil; converter = nil
    }
}


@MainActor protocol MicrophoneSession {
    func start(sessionStart: UInt64) throws
    func poll() -> Bool
    func stop()
}

// A separate input ring and recognizer preserve source attribution. No mic audio
// enters question extraction or the meeting-output meter.
@available(macOS 26.0, *)
@MainActor final class LocalMicrophone: MicrophoneSession {
    private var active = true
    private var engine: AVAudioEngine?
    private var tapInstalled = false
    private var inputDevice: AudioObjectID = 0
    private var meter: OpaquePointer?
    private var speech: LocalSpeech?
    private var format: AVAudioFormat?
    private var previousCallbacks: UInt64 = 0
    private var stagnantTicks = 0

    func prepare(mode: String, practice: Bool = false) async throws {
        emit(["type": "transcription_status", "source": "microphone", "status": "preparing",
              "message": "Allow microphone access to transcribe your answers on this Mac."])
        let allowed: Bool
        switch AVCaptureDevice.authorizationStatus(for: .audio) {
        case .authorized: allowed = true
        case .notDetermined: allowed = await AVCaptureDevice.requestAccess(for: .audio)
        default: allowed = false
        }
        guard active else { return }
        guard allowed else { throw AudioFailure(stage: "microphone_permission", status: -1) }
        inputDevice = try scalar(AudioObjectID(kAudioObjectSystemObject), kAudioHardwarePropertyDefaultInputDevice, initial: AudioObjectID(0))
        let engine = AVAudioEngine()
        self.engine = engine
        let input = engine.inputNode
        let format = input.outputFormat(forBus: 0)
        guard format.commonFormat == .pcmFormatFloat32, format.channelCount > 0,
              format.sampleRate >= 8000, format.sampleRate <= 192000 else {
            throw AudioFailure(stage: "microphone_format", status: -1)
        }
        self.format = format
        guard let meter = iq_meter_create() else { throw AudioFailure(stage: "microphone_ring", status: -1) }
        self.meter = meter
        guard iq_meter_configure_stream(meter, UInt32(format.sampleRate)) else {
            throw AudioFailure(stage: "microphone_ring", status: -1)
        }
        let recognizer = LocalSpeech(mode: mode, source: "microphone", practice: practice)
        speech = recognizer
        try await recognizer.prepare(sampleRate: format.sampleRate)
        guard active else { return }
        input.installTap(onBus: 0, bufferSize: 1024, format: format) { buffer, _ in
            var timestamp = AudioTimeStamp()
            withUnsafePointer(to: &timestamp) { time in
                _ = iq_audio_callback(0, time, buffer.audioBufferList, time,
                    UnsafeMutablePointer(mutating: buffer.audioBufferList), time, UnsafeMutableRawPointer(meter))
            }
        }
        tapInstalled = true
    }
    func start(sessionStart: UInt64) throws {
        guard active, let engine, let meter else { return }
        speech?.timelineOffsetMs = Double(DispatchTime.now().uptimeNanoseconds - sessionStart) / 1_000_000
        iq_meter_enable(meter)
        try engine.start()
    }
    func poll() -> Bool {
        guard active, let meter, let engine, let format else { return false }
        let current = engine.inputNode.outputFormat(forBus: 0)
        guard engine.isRunning, current.isEqual(format), speech?.isRunning == true,
              (try? scalar(AudioObjectID(kAudioObjectSystemObject), kAudioHardwarePropertyDefaultInputDevice, initial: AudioObjectID(0))) == inputDevice else { return false }
        speech?.feed(meter: meter)
        let snapshot = iq_meter_snapshot(meter)
        stagnantTicks = snapshot.callbacks == previousCallbacks ? stagnantTicks + 1 : 0
        previousCallbacks = snapshot.callbacks
        emit(["type": "microphone_meter", "peak": snapshot.peak, "rms": snapshot.rms])
        return stagnantTicks < 30
    }
    // Disable/remove input before awaiting recognition. At most two seconds of
    // ring audio can remain; bounded feeds drain it without any disk IO.
    func finish() async -> Bool {
        guard active else { return false }
        active = false
        if let meter { iq_meter_disable(meter) }
        engine?.stop()
        if tapInstalled { engine?.inputNode.removeTap(onBus: 0); tapInstalled = false }
        engine = nil
        if let meter { for _ in 0..<10 { speech?.feed(meter: meter) }; iq_meter_destroy(meter) }
        meter = nil
        let recognizer = speech; speech = nil
        return await recognizer?.finish() ?? false
    }
    func stop() {
        guard active else { return }
        active = false
        if let meter { iq_meter_disable(meter) }
        engine?.stop()
        if tapInstalled { engine?.inputNode.removeTap(onBus: 0); tapInstalled = false }
        engine = nil
        speech?.stop(); speech = nil
        if let meter { iq_meter_destroy(meter) }; meter = nil
    }
}

// This command owns only a default-input AVAudioEngine. It never constructs
// Capture, CATapDescription, an aggregate output device, or a playback stream.
@available(macOS 26.0, *)
@MainActor final class PracticeMicrophoneRunner {
    let microphone = LocalMicrophone()
    var signals: [DispatchSourceSignal] = []
    private var timer: DispatchSourceTimer?
    private var finished = false
    private var finalizing = false
    private var startTime: UInt64 = 0
    func start() async {
        do {
            try await microphone.prepare(mode: "accurate", practice: true)
            guard !finished else { return }
            startTime = DispatchTime.now().uptimeNanoseconds
            try microphone.start(sessionStart: startTime)
            emit(["type":"practice_recording", "source":"microphone"])
            let timer = DispatchSource.makeTimerSource(queue: .main)
            timer.schedule(deadline: .now(), repeating: .milliseconds(100))
            timer.setEventHandler { [weak self] in
                guard let self, !self.finished, !self.finalizing else { return }
                if DispatchTime.now().uptimeNanoseconds - self.startTime >= 300_000_000_000 {
                    self.stop(reason: "recording_limit"); return
                }
                if !self.microphone.poll() { self.stop(reason:"microphone_unavailable") }
            }
            self.timer = timer; timer.resume()
        } catch { errorEvent(error); stop(reason:"start_failed") }
    }
    func finish() {
        guard !finished, !finalizing, startTime > 0 else { return }
        finalizing = true; timer?.cancel(); timer = nil
        Task { @MainActor in
            let complete = await microphone.finish()
            guard !finished else { return }
            finished = true
            emit(["type":"practice_finished", "source":"microphone", "complete":complete])
            exit(0)
        }
    }
    func stop(reason:String) {
        guard !finished else { return }; finished = true
        timer?.cancel(); timer = nil; microphone.stop()
        emit(["type":"practice_stopped", "source":"microphone", "reason":reason])
        exit(0)
    }
}

struct AudioFailure: Error {
    let stage: String
    let status: OSStatus
}
func checked(_ status: OSStatus, _ stage: String) throws {
    if status != noErr { throw AudioFailure(stage: stage, status: status) }
}
func address(_ selector: AudioObjectPropertySelector, scope: AudioObjectPropertyScope = kAudioObjectPropertyScopeGlobal) -> AudioObjectPropertyAddress {
    AudioObjectPropertyAddress(mSelector: selector, mScope: scope, mElement: kAudioObjectPropertyElementMain)
}
func scalar<T: BitwiseCopyable>(_ object: AudioObjectID, _ selector: AudioObjectPropertySelector, initial: T) throws -> T {
    var property = address(selector)
    var size = UInt32(MemoryLayout<T>.size)
    var result = initial
    try checked(AudioObjectGetPropertyData(object, &property, 0, nil, &size, &result), "read_property")
    return result
}
func stringProperty(_ object: AudioObjectID, _ selector: AudioObjectPropertySelector) -> String {
    var property = address(selector)
    var size = UInt32(MemoryLayout<Unmanaged<CFString>?>.size)
    var result: Unmanaged<CFString>?
    guard AudioObjectGetPropertyData(object, &property, 0, nil, &size, &result) == noErr,
          let result else { return "" }
    return result.takeRetainedValue() as String
}
func objects(_ object: AudioObjectID, _ selector: AudioObjectPropertySelector,
             scope: AudioObjectPropertyScope = kAudioObjectPropertyScopeGlobal) throws -> [AudioObjectID] {
    var property = address(selector, scope: scope)
    var size: UInt32 = 0
    try checked(AudioObjectGetPropertyDataSize(object, &property, 0, nil, &size), "list_property")
    guard size > 0 else { return [] }
    var result = [AudioObjectID](repeating: 0, count: Int(size) / MemoryLayout<AudioObjectID>.stride)
    try checked(result.withUnsafeMutableBytes {
        AudioObjectGetPropertyData(object, &property, 0, nil, &size, $0.baseAddress!)
    }, "list_property")
    return result
}

struct Source {
    let id: AudioObjectID
    let pid: pid_t
    let bundleID: String
    let name: String
    let running: Bool
    var json: [String: Any] {
        ["id": id, "pid": pid, "bundleID": bundleID, "name": name, "running": running]
    }
}
func sources() throws -> [Source] {
    try objects(AudioObjectID(kAudioObjectSystemObject), kAudioHardwarePropertyProcessObjectList).compactMap { id in
        guard let pid: pid_t = try? scalar(id, kAudioProcessPropertyPID, initial: pid_t(0)), pid > 0 else { return nil }
        let app = NSRunningApplication(processIdentifier: pid)
        let bundleID = stringProperty(id, kAudioProcessPropertyBundleID)
        let name = app?.localizedName ?? (bundleID.isEmpty ? "Audio process" : bundleID)
        let running: UInt32 = (try? scalar(id, kAudioProcessPropertyIsRunningOutput, initial: UInt32(0))) ?? 0
        return Source(id: id, pid: pid, bundleID: bundleID, name: name, running: running != 0)
    }.sorted { ($0.name, $0.pid) < ($1.name, $1.pid) }
}
func defaultOutput() throws -> [String: Any] {
    let device: AudioObjectID = try scalar(AudioObjectID(kAudioObjectSystemObject), kAudioHardwarePropertyDefaultOutputDevice, initial: AudioObjectID(0))
    guard device != 0 else { throw AudioFailure(stage: "no_output_device", status: -1) }
    let rate: Float64 = (try? scalar(device, kAudioDevicePropertyNominalSampleRate, initial: Float64(0))) ?? 0
    return ["id": device, "name": stringProperty(device, kAudioObjectPropertyName),
            "uid": stringProperty(device, kAudioDevicePropertyDeviceUID), "sampleRate": rate]
}
func routeFingerprint(_ selected: [AudioObjectID]) throws -> String {
    let output = try defaultOutput()
    var parts = ["\(output["id"]!)@\(output["sampleRate"]!)"]
    for process in selected.sorted() {
        let devices = try objects(process, kAudioProcessPropertyDevices, scope: kAudioObjectPropertyScopeOutput)
        for device in devices.sorted() {
            let rate: Float64 = try scalar(device, kAudioDevicePropertyNominalSampleRate, initial: Float64(0))
            parts.append("\(process):\(device)@\(rate)")
        }
    }
    return parts.joined(separator: ";")
}
func inventory() -> [String: Any] {
    let taps = (try? objects(AudioObjectID(kAudioObjectSystemObject), kAudioHardwarePropertyTapList)) ?? []
    let devices = (try? objects(AudioObjectID(kAudioObjectSystemObject), kAudioHardwarePropertyDevices)) ?? []
    return ["type": "inventory",
        "ownedTaps": taps.filter { stringProperty($0, kAudioObjectPropertyName).hasPrefix(resourcePrefix) },
        "ownedDevices": devices.filter { stringProperty($0, kAudioDevicePropertyDeviceUID).hasPrefix(resourcePrefix) }]
}

@MainActor final class Capture {
    var tap: AudioObjectID = 0
    var aggregate: AudioObjectID = 0
    var ioProc: AudioDeviceIOProcID?
    var meter: OpaquePointer?
    var timer: DispatchSourceTimer?
    var started = false
    var selected: [AudioObjectID] = []
    var identities: [AudioObjectID: pid_t] = [:]
    var selectionBundles: Set<String> = []
    var knownProcessesAtStart: Set<AudioObjectID> = []
    var initialRoute = ""
    var ticks = 0
    var previousCallbacks: UInt64 = 0
    var stagnantTicks = 0
    var stopping = false
    var speech: (any LocalRecognitionSession)?
    var microphone: (any MicrophoneSession)?
    var signalSources: [DispatchSourceSignal] = []

    func start(scope: String, ids: [AudioObjectID], transcribe: Bool, recognitionMode: String, includeMicrophone: Bool = false) async throws {
        emit(["type": "starting", "message": "Waiting for system audio access and incoming audio."])
        let available = try sources()
        knownProcessesAtStart = Set(available.map(\.id))
        selected = ids
        if scope == "processes" {
            guard !ids.isEmpty, ids.count <= 64, Set(ids).count == ids.count else {
                throw AudioFailure(stage: "invalid_selection", status: -1)
            }
            for id in ids {
                guard let source = available.first(where: { $0.id == id }) else {
                    throw AudioFailure(stage: "source_missing", status: -1)
                }
                identities[id] = source.pid
                if !source.bundleID.isEmpty { selectionBundles.insert(source.bundleID) }
            }
        } else if scope != "system" { throw AudioFailure(stage: "invalid_scope", status: -1) }

        initialRoute = try routeFingerprint(selected)
        let description = scope == "system"
            ? CATapDescription(stereoGlobalTapButExcludeProcesses: available.filter { $0.pid == getpid() }.map(\.id))
            : CATapDescription(stereoMixdownOfProcesses: ids)
        description.name = resourcePrefix + UUID().uuidString
        description.isPrivate = true
        description.muteBehavior = .unmuted
        try checked(AudioHardwareCreateProcessTap(description, &tap), "create_tap")

        let format: AudioStreamBasicDescription = try scalar(tap, kAudioTapPropertyFormat, initial: AudioStreamBasicDescription())
        guard format.mFormatID == kAudioFormatLinearPCM,
              format.mFormatFlags & kAudioFormatFlagIsFloat != 0,
              format.mBitsPerChannel == 32,
              format.mSampleRate > 0 else {
            throw AudioFailure(stage: "unsupported_audio_format", status: -1)
        }
        let uid = stringProperty(tap, kAudioTapPropertyUID)
        guard !uid.isEmpty else { throw AudioFailure(stage: "tap_uid", status: -1) }
        let configuration: [String: Any] = [
            kAudioAggregateDeviceNameKey: "Interview Audio Capture",
            kAudioAggregateDeviceUIDKey: resourcePrefix + UUID().uuidString,
            kAudioAggregateDeviceIsPrivateKey: true,
            kAudioAggregateDeviceTapAutoStartKey: true,
            kAudioAggregateDeviceTapListKey: [[kAudioSubTapUIDKey: uid, kAudioSubTapDriftCompensationKey: true]]
        ]
        try checked(AudioHardwareCreateAggregateDevice(configuration as CFDictionary, &aggregate), "create_aggregate")
        guard let newMeter = iq_meter_create() else { throw AudioFailure(stage: "meter_allocation", status: -1) }
        meter = newMeter
        try checked(AudioDeviceCreateIOProcID(aggregate, iq_audio_callback, UnsafeMutableRawPointer(newMeter), &ioProc), "create_io")
        if transcribe {
            if #available(macOS 26.0, *) {
                guard iq_meter_configure_stream(newMeter, UInt32(format.mSampleRate)) else { throw AudioFailure(stage: "speech_ring_allocation", status: -1) }
                if includeMicrophone {
                    let mic = LocalMicrophone(); microphone = mic
                    try await mic.prepare(mode: recognitionMode)
                    guard !stopping else { return }
                }
                let recognizer = LocalSpeech(mode: recognitionMode); speech = recognizer
                try await recognizer.prepare(sampleRate: format.mSampleRate)
                guard !stopping else { return }
            } else { throw AudioFailure(stage: "speech_requires_macos26", status: -1) }
        }
        iq_meter_enable(newMeter)
        let sessionStart = DispatchTime.now().uptimeNanoseconds
        try checked(AudioDeviceStart(aggregate, ioProc), "start_audio")
        started = true
        try microphone?.start(sessionStart: sessionStart)
        emit(["type": "ready", "sampleRate": format.mSampleRate, "channels": format.mChannelsPerFrame,
              "scope": scope, "tapID": tap, "aggregateID": aggregate,
              "message": "Capture initialized. Audio access is confirmed only when a signal arrives."])
        let timer = DispatchSource.makeTimerSource(queue: .main)
        timer.schedule(deadline: .now(), repeating: .milliseconds(100))
        timer.setEventHandler { [weak self] in MainActor.assumeIsolated { self?.poll() } }
        self.timer = timer
        timer.resume()
    }

    func poll() {
        guard !stopping, let meter else { return }
        if let microphone, !microphone.poll() { finish(reason: "microphone_unavailable"); return }
        speech?.feed(meter: meter)
        let snapshot = iq_meter_snapshot(meter)
        ticks += 1
        stagnantTicks = snapshot.callbacks == previousCallbacks ? stagnantTicks + 1 : 0
        previousCallbacks = snapshot.callbacks
        var measurement: [String: Any] = ["type": "meter", "peak": snapshot.peak, "rms": snapshot.rms,
              "callbacks": snapshot.callbacks, "samples": snapshot.samples,
              "lastCallbackTicks": String(snapshot.last_callback_ticks), "stalled": stagnantTicks >= 30]
        if let speech { measurement["audioTimeMs"] = speech.audioTimeMs }
        emit(measurement)
        if ticks % 5 == 0 {
            do {
                let available = try sources()
                for (id, pid) in identities {
                    guard available.contains(where: { $0.id == id && $0.pid == pid }) else {
                        finish(reason: "source_lost"); return
                    }
                }
                if available.contains(where: { $0.pid != getpid() && selectionBundles.contains($0.bundleID) && !knownProcessesAtStart.contains($0.id) && $0.running }) {
                    finish(reason: "source_processes_changed"); return
                }
                guard try routeFingerprint(selected) == initialRoute else { finish(reason: "output_route_changed"); return }
                let current: AudioStreamBasicDescription = try scalar(tap, kAudioTapPropertyFormat, initial: AudioStreamBasicDescription())
                guard current.mFormatID == kAudioFormatLinearPCM,
                      current.mFormatFlags & kAudioFormatFlagIsFloat != 0, current.mBitsPerChannel == 32 else {
                    finish(reason: "audio_format_changed"); return
                }
            } catch { finish(reason: "source_unavailable") }
        }
    }

    func cleanup() -> [String] {
        stopping = true
        timer?.cancel(); timer = nil
        speech?.stop(); speech = nil
        microphone?.stop(); microphone = nil
        signalSources.forEach { $0.cancel() }; signalSources = []
        if let meter { iq_meter_disable(meter) }
        var errors: [String] = []
        if started, let ioProc {
            let status = AudioDeviceStop(aggregate, ioProc)
            if status != noErr { errors.append("stop_audio:\(status)") }
        }
        started = false
        if let ioProc {
            let status = AudioDeviceDestroyIOProcID(aggregate, ioProc)
            if status != noErr { errors.append("destroy_io:\(status)") }
            self.ioProc = nil
        }
        if aggregate != 0 {
            let status = AudioHardwareDestroyAggregateDevice(aggregate)
            if status != noErr { errors.append("destroy_aggregate:\(status)") }
            aggregate = 0
        }
        if tap != 0 {
            let status = AudioHardwareDestroyProcessTap(tap)
            if status != noErr { errors.append("destroy_tap:\(status)") }
            tap = 0
        }
        // If IO destruction failed, keep callback storage alive until process exit.
        if let meter, !errors.contains(where: { $0.hasPrefix("destroy_io:") }) {
            iq_meter_destroy(meter); self.meter = nil
        }
        return errors
    }
    func finish(reason: String) {
        guard !stopping else { return }
        let errors = cleanup()
        emit(["type": "stopped", "reason": reason, "cleanupErrors": errors, "atNanoseconds": String(DispatchTime.now().uptimeNanoseconds)])
        exit(errors.isEmpty ? 0 : 1)
    }
}

func errorEvent(_ error: Error) {
    if let failure = error as? AudioFailure {
        emit(["type": "error", "stage": failure.stage, "code": failure.status,
              "message": failure.stage == "microphone_permission" ? "Microphone access was denied. Allow it in Privacy & Security, or turn off Include my microphone before Start." :
                failure.stage.hasPrefix("microphone_") ? "The microphone could not start. Check the macOS input device and permission, then Start again." :
                failure.stage == "speech_model_missing" ? "Prepare the free English model, then Start again." :
                failure.stage == "speech_requires_macos26" ? "Live transcription requires macOS 26 or later. Turn it off to use audio capture only." :
                failure.stage.hasPrefix("speech_") ? "On-device transcription could not start. Check model setup, then retry." :
                "macOS could not complete audio capture. Check System Settings > Privacy & Security and the selected source."])
    } else {
        emit(["type": "error", "stage": "unexpected", "message": "The capture helper could not complete the request."])
    }
}

// Generated playback is a separate explicit qualification action, never a microphone stream.
func playTone(seconds: Double, silent: Bool = false) throws {
    let engine = AVAudioEngine()
    let format = AVAudioFormat(standardFormatWithSampleRate: 48_000, channels: 2)!
    var phase = 0.0
    let oscillator = AVAudioSourceNode { _, _, frames, list -> OSStatus in
        for frame in 0..<Int(frames) {
            let value = Float(sin(phase) * (silent ? 0 : 0.05))
            phase += 2 * Double.pi * 440 / 48_000
            if phase > 2 * Double.pi { phase -= 2 * Double.pi }
            for buffer in UnsafeMutableAudioBufferListPointer(list) {
                buffer.mData?.assumingMemoryBound(to: Float.self)[frame] = value
            }
        }
        return noErr
    }
    engine.attach(oscillator)
    engine.connect(oscillator, to: engine.mainMixerNode, format: format)
    try engine.start()
    emit(["type": "tone", "pid": getpid(), "durationSeconds": seconds])
    DispatchQueue.main.asyncAfter(deadline: .now() + seconds) { engine.stop(); exit(0) }
    RunLoop.main.run()
}

// Explicit qualification playback; accepts local synthetic or licensed human fixtures.
func playFixture(path: String, benchmark: Bool = false) throws {
    let file = try AVAudioFile(forReading: URL(fileURLWithPath: path))
    let engine = AVAudioEngine()
    let player = AVAudioPlayerNode()
    let pilot = AVAudioPlayerNode()
    engine.attach(player)
    engine.attach(pilot)
    engine.connect(player, to: engine.mainMixerNode, format: file.processingFormat)
    let pilotFormat = AVAudioFormat(standardFormatWithSampleRate: file.processingFormat.sampleRate, channels: 1)!
    engine.connect(pilot, to: engine.mainMixerNode, format: pilotFormat)
    let pilotFrames = AVAudioFrameCount(pilotFormat.sampleRate / 10)
    let pilotBuffer = AVAudioPCMBuffer(pcmFormat: pilotFormat, frameCapacity: pilotFrames)!
    pilotBuffer.frameLength = pilotFrames
    for i in 0..<Int(pilotFrames) { pilotBuffer.floatChannelData![0][i] = Float(sin(Double(i) * 2 * Double.pi * 440 / pilotFormat.sampleRate) * 0.02) }
    pilot.scheduleBuffer(pilotBuffer, at: nil, options: .loops)
    player.scheduleFile(file, at: nil)
    try engine.start()
    pilot.play()
    emit(["type": "fixture_ready", "pid": getpid()])
    DispatchQueue.global().async {
        while let command = readLine() {
            if benchmark && command.hasPrefix("clock ") {
                let token = String(command.dropFirst(6).prefix(64))
                emit(["type": "benchmark_clock", "id": token,
                      "monotonicNs": String(DispatchTime.now().uptimeNanoseconds)])
            } else if command == "play" {
                DispatchQueue.main.async {
                    pilot.stop()
                    if benchmark {
                        // The anchor is the player's rendered sample zero, not stdin receipt.
                        let scheduled = mach_absolute_time() + AVAudioTime.hostTime(forSeconds: 0.3)
                        player.play(at: AVAudioTime(hostTime: scheduled))
                        for index in 0..<5 {
                            DispatchQueue.main.asyncAfter(deadline: .now() + 0.5 + Double(index) * 0.1) {
                                guard let render = player.lastRenderTime, render.isHostTimeValid,
                                      let position = player.playerTime(forNodeTime: render), position.isSampleTimeValid,
                                      position.sampleTime >= 0 else { return }
                                let elapsedTicks = AVAudioTime.hostTime(forSeconds: Double(position.sampleTime) / position.sampleRate)
                                guard render.hostTime >= elapsedTicks else { return }
                                let origin = render.hostTime - elapsedTicks
                                emit(["type": "benchmark_anchor", "index": index,
                                      "originNs": String(UInt64(AVAudioTime.seconds(forHostTime: origin) * 1_000_000_000)),
                                      "scheduledNs": String(UInt64(AVAudioTime.seconds(forHostTime: scheduled) * 1_000_000_000)),
                                      "outputPresentationLatencyMs": engine.outputNode.presentationLatency * 1000,
                                      "sampleRate": position.sampleRate,
                                      "nativeNowNs": String(DispatchTime.now().uptimeNanoseconds)])
                            }
                        }
                    } else { player.play() }
                    DispatchQueue.main.asyncAfter(deadline: .now() + Double(file.length) / file.processingFormat.sampleRate + 10) {
                        engine.stop(); exit(0)
                    }
                }
            }
        }
    }
    RunLoop.main.run()
}

if #available(macOS 14.2, *) {
    signal(SIGPIPE, SIG_IGN)
    let args = CommandLine.arguments
    do {
        if let activation = args.first(where: { $0.hasPrefix("--benchmark-activate=") }),
           let pid = Int32(activation.dropFirst(21)), pid > 0 {
            let activated = NSRunningApplication(processIdentifier: pid)?.activate(options: []) ?? false
            emit(["type": "benchmark_activation", "activated": activated])
        } else if args.contains("--list") {
            emit(["type": "sources", "sources": try sources().map(\.json), "output": try defaultOutput()])
        } else if args.contains("--inventory") {
            emit(inventory())
        } else if args.contains("--microphone-status") {
            emit(["type": "microphone_status", "authorization": AVCaptureDevice.authorizationStatus(for: .audio).rawValue])
        } else if args.contains("--speech-status") || args.contains("--prepare-speech") {
            if #available(macOS 26.0, *) {
                Task { emit(await speechSupport(prepare: args.contains("--prepare-speech"))); exit(0) }
                RunLoop.main.run()
            } else {
                emit(["type": "speech_support", "available": false, "ready": false, "message": "On-device transcription requires macOS 26 or later. Audio capture remains available."])
            }
        } else if args.contains("--tone") || args.contains("--tone-silent") {
            let requestedDuration = args.first(where: { $0.hasPrefix("--duration=") }).flatMap { Double($0.dropFirst(11)) } ?? 30
            guard requestedDuration >= 1, requestedDuration <= 180 else { throw AudioFailure(stage: "invalid_duration", status: -1) }
            try playTone(seconds: requestedDuration, silent: args.contains("--tone-silent"))
        } else if let index = args.firstIndex(of: "--benchmark-fixture"), args.indices.contains(index + 1) {
            try playFixture(path: args[index + 1], benchmark: true)
        } else if let index = args.firstIndex(of: "--play-fixture"), args.indices.contains(index + 1) {
            try playFixture(path: args[index + 1])
        } else if args.contains("--practice-microphone") {
            // No microphone or permission request before the parent Record handshake.
            guard readLine() == "record" else { throw AudioFailure(stage:"invalid_practice_command", status:-1) }
            if #available(macOS 26.0, *) {
                Task { @MainActor in
                    let runner = PracticeMicrophoneRunner()
                    DispatchQueue.global(qos:.userInitiated).async {
                        while let input = readLine() {
                            if input == "finish" { DispatchQueue.main.async { runner.finish() } }
                            else if input == "stop" { DispatchQueue.main.async { runner.stop(reason:"user_stop") }; return }
                        }
                        DispatchQueue.main.async { runner.stop(reason:"parent_closed") }
                    }
                    signal(SIGTERM,SIG_IGN); signal(SIGINT,SIG_IGN)
                    let term = DispatchSource.makeSignalSource(signal:SIGTERM,queue:.main)
                    term.setEventHandler { runner.stop(reason:"terminated") }; term.resume()
                    let interrupt = DispatchSource.makeSignalSource(signal:SIGINT,queue:.main)
                    interrupt.setEventHandler { runner.stop(reason:"interrupted") }; interrupt.resume()
                    runner.signals = [term,interrupt]
                    await runner.start()
                }
                RunLoop.main.run()
            } else { throw AudioFailure(stage:"speech_unavailable",status:-1) }
        } else if args.contains("--capture") {
            guard let line = readLine(), line.utf8.count <= 8192,
                  let data = line.data(using: .utf8),
                  let command = try JSONSerialization.jsonObject(with: data) as? [String: Any],
                  command["command"] as? String == "start",
                  let scope = command["scope"] as? String else {
                throw AudioFailure(stage: "invalid_command", status: -1)
            }
            let includeMicrophone = command["microphone"] as? Bool ?? false
            guard !includeMicrophone || command["transcribe"] as? Bool == true else { throw AudioFailure(stage: "invalid_microphone_selection", status: -1) }
            let recognitionMode = command["recognitionMode"] as? String ?? "accurate"
            guard ["accurate", "fast"].contains(recognitionMode) else { throw AudioFailure(stage: "invalid_recognition_mode", status: -1) }
            let rawIDs = command["processIDs"] as? [NSNumber] ?? []
            guard rawIDs.count <= 64, rawIDs.allSatisfy({ $0.doubleValue > 0 && $0.doubleValue <= Double(UInt32.max) && $0.doubleValue.rounded() == $0.doubleValue }) else {
                throw AudioFailure(stage: "invalid_selection", status: -1)
            }
            Task { @MainActor in
            let capture = Capture()
            // stdin EOF is also an emergency stop when the Electron parent exits.
            DispatchQueue.global(qos: .userInitiated).async {
                while let input = readLine() {
                    if input == "stop" { DispatchQueue.main.async { capture.finish(reason: "user_stop") }; return }
                }
                DispatchQueue.main.async { capture.finish(reason: "parent_closed") }
            }
            signal(SIGTERM, SIG_IGN); signal(SIGINT, SIG_IGN)
            let term = DispatchSource.makeSignalSource(signal: SIGTERM, queue: .main)
            term.setEventHandler { capture.finish(reason: "terminated") }; term.resume()
            let interrupt = DispatchSource.makeSignalSource(signal: SIGINT, queue: .main)
            interrupt.setEventHandler { capture.finish(reason: "interrupted") }; interrupt.resume()
            capture.signalSources = [term, interrupt]
            do { try await capture.start(scope: scope, ids: rawIDs.map { $0.uint32Value }, transcribe: command["transcribe"] as? Bool ?? false, recognitionMode: recognitionMode, includeMicrophone: includeMicrophone) }
            catch { errorEvent(error); let errors = capture.cleanup(); emit(["type": "stopped", "reason": "start_failed", "cleanupErrors": errors]); exit(1) }
            }
            RunLoop.main.run()
        } else {
            throw AudioFailure(stage: "unknown_command", status: -1)
        }
    } catch { errorEvent(error); exit(1) }
} else {
    emit(["type": "error", "stage": "unsupported_os", "message": "macOS 14.2 or later is required for this capture API."])
    exit(1)
}
