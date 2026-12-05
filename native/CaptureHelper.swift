import Foundation
import AppKit
import CoreAudio
import AudioToolbox
import AVFoundation
import Darwin

let resourcePrefix = "io.interviewquestionassistant.capture."

func emit(_ payload: [String: Any]) {
    guard let data = try? JSONSerialization.data(withJSONObject: payload, options: [.sortedKeys]) else { return }
    FileHandle.standardOutput.write(data)
    FileHandle.standardOutput.write(Data([10]))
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

final class Capture {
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

    func start(scope: String, ids: [AudioObjectID]) throws {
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
        iq_meter_enable(newMeter)
        try checked(AudioDeviceStart(aggregate, ioProc), "start_audio")
        started = true
        emit(["type": "ready", "sampleRate": format.mSampleRate, "channels": format.mChannelsPerFrame,
              "scope": scope, "tapID": tap, "aggregateID": aggregate,
              "message": "Capture initialized. Audio access is confirmed only when a signal arrives."])
        let timer = DispatchSource.makeTimerSource(queue: .main)
        timer.schedule(deadline: .now(), repeating: .milliseconds(100))
        timer.setEventHandler { [weak self] in self?.poll() }
        self.timer = timer
        timer.resume()
    }

    func poll() {
        guard !stopping, let meter else { return }
        let snapshot = iq_meter_snapshot(meter)
        ticks += 1
        stagnantTicks = snapshot.callbacks == previousCallbacks ? stagnantTicks + 1 : 0
        previousCallbacks = snapshot.callbacks
        emit(["type": "meter", "peak": snapshot.peak, "rms": snapshot.rms,
              "callbacks": snapshot.callbacks, "samples": snapshot.samples,
              "lastCallbackTicks": String(snapshot.last_callback_ticks), "stalled": stagnantTicks >= 30])
        if ticks % 5 == 0 {
            do {
                let available = try sources()
                for (id, pid) in identities {
                    guard available.contains(where: { $0.id == id && $0.pid == pid }) else {
                        finish(reason: "source_lost"); return
                    }
                }
                if available.contains(where: { selectionBundles.contains($0.bundleID) && !knownProcessesAtStart.contains($0.id) && $0.running }) {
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
              "message": "macOS could not complete audio capture. Check System Settings > Privacy & Security and the selected source."])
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

if #available(macOS 14.2, *) {
    signal(SIGPIPE, SIG_IGN)
    let args = CommandLine.arguments
    do {
        if args.contains("--list") {
            emit(["type": "sources", "sources": try sources().map(\.json), "output": try defaultOutput()])
        } else if args.contains("--inventory") {
            emit(inventory())
        } else if args.contains("--tone") || args.contains("--tone-silent") {
            let requestedDuration = args.first(where: { $0.hasPrefix("--duration=") }).flatMap { Double($0.dropFirst(11)) } ?? 30
            guard requestedDuration >= 1, requestedDuration <= 180 else { throw AudioFailure(stage: "invalid_duration", status: -1) }
            try playTone(seconds: requestedDuration, silent: args.contains("--tone-silent"))
        } else if args.contains("--capture") {
            guard let line = readLine(), line.utf8.count <= 8192,
                  let data = line.data(using: .utf8),
                  let command = try JSONSerialization.jsonObject(with: data) as? [String: Any],
                  command["command"] as? String == "start",
                  let scope = command["scope"] as? String else {
                throw AudioFailure(stage: "invalid_command", status: -1)
            }
            let rawIDs = command["processIDs"] as? [NSNumber] ?? []
            guard rawIDs.count <= 64, rawIDs.allSatisfy({ $0.doubleValue > 0 && $0.doubleValue <= Double(UInt32.max) && $0.doubleValue.rounded() == $0.doubleValue }) else {
                throw AudioFailure(stage: "invalid_selection", status: -1)
            }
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
            do { try capture.start(scope: scope, ids: rawIDs.map { $0.uint32Value }) }
            catch { errorEvent(error); let errors = capture.cleanup(); emit(["type": "stopped", "reason": "start_failed", "cleanupErrors": errors]); exit(1) }
            RunLoop.main.run()
            withExtendedLifetime((capture, term, interrupt)) {}
        } else {
            throw AudioFailure(stage: "unknown_command", status: -1)
        }
    } catch { errorEvent(error); exit(1) }
} else {
    emit(["type": "error", "stage": "unsupported_os", "message": "macOS 14.2 or later is required for this capture API."])
    exit(1)
}
