import Foundation
import Darwin

final class Supervisor {
    let queue = DispatchQueue(label: "pdf.containment.supervision")
    #if CONTAINMENT_PROBE
    let connection = NSXPCConnection(serviceName: "io.interviewquestionassistant.pdf-containment.probe")
    #else
    let connection = NSXPCConnection(serviceName: "io.interviewquestionassistant.pdf-containment.worker")
    #endif
    let pipe = Pipe()
    var pid: pid_t = 0
    var exitSource: DispatchSourceProcess?
    var timer: DispatchSourceTimer?
    var signals: [DispatchSourceSignal] = []
    var stopping = false, exited = false
    var failure: String?
    var bytes = Data()
    var peak: UInt64 = 0, peakCPU: UInt64 = 0
    var started = DispatchTime.now().uptimeNanoseconds
    var startIdentity: UInt64 = 0
    var cancelRequested = false
    var timebase = mach_timebase_info_data_t()
    init() { mach_timebase_info(&timebase) }
    func diagnostic(_ fields: [String: Any]) {
        if let data = try? JSONSerialization.data(withJSONObject: fields, options: [.sortedKeys]) {
            FileHandle.standardError.write(data + Data([10]))
        }
    }
    func usage() -> rusage_info_v4? {
        var value = rusage_info_v4()
        let result = withUnsafeMutablePointer(to: &value) { pointer in
            pointer.withMemoryRebound(to: rusage_info_t?.self, capacity: 1) { proc_pid_rusage(pid, RUSAGE_INFO_V4, $0) }
        }
        return result == 0 ? value : nil
    }
    func finish(_ reason: String?) {
        guard !stopping else { return }
        stopping = true; failure = reason
        try? pipe.fileHandleForWriting.close()
        timer?.cancel()
        if pid > 1 && !exited {
            // Prototype PID signalling is checked against the kernel start identity.
            // There is still a check/signal race; it is NOT an atomic pidfd guarantee.
            if let stat = usage(), stat.ri_proc_start_abstime == startIdentity { kill(pid, SIGKILL) }
        }
        connection.invalidate()
        if pid == 0 || exited { complete() }
        else {
            // Refuse to report release without a kernel process-exit event.
            queue.asyncAfter(deadline: .now()+2) {
                guard !self.exited else { return }
                self.diagnostic(["event":"cleanup_unconfirmed","pid":self.pid])
                // Remain alive/owned; outer supervisor may stop this broker explicitly.
            }
        }
    }
    func complete() -> Never {
        diagnostic(["event":"closed","pid":pid,"reason":failure ?? "success","peakFootprint":peak,"cpuTicks":peakCPU,"cpuNanoseconds":Double(peakCPU)*Double(timebase.numer)/Double(timebase.denom),"timebaseNumer":timebase.numer,"timebaseDenom":timebase.denom,"elapsedMs":Double(DispatchTime.now().uptimeNanoseconds-started)/1_000_000])
        if let failure = failure {
            let result = try! JSONSerialization.data(withJSONObject:["ok":false,"code":failure],options:[.sortedKeys])
            FileHandle.standardOutput.write(result); _exit(1)
        }
        FileHandle.standardOutput.write(bytes); _exit(0)
    }
    func start(_ input: Data) {
        connection.remoteObjectInterface = NSXPCInterface(with: PDFContainmentService.self)
        connection.interruptionHandler = { self.queue.async { if !self.stopping { self.finish("worker_exit") } } }
        connection.invalidationHandler = { self.queue.async { if !self.stopping { self.finish("worker_unavailable") } } }
        for number in [SIGTERM, SIGINT] {
            signal(number, SIG_IGN)
            let source = DispatchSource.makeSignalSource(signal: number, queue: queue)
            source.setEventHandler { self.cancelRequested = true; self.finish("cancelled") }; source.resume(); signals.append(source)
        }
        connection.resume()
        let proxy = connection.remoteObjectProxyWithErrorHandler { _ in self.queue.async { self.finish("worker_unavailable") } } as! PDFContainmentService
        proxy.prepare { ready in self.queue.async {
            guard !self.stopping else { return }
            self.pid = self.connection.processIdentifier
            guard self.pid > 1 else { self.pid = 0; self.finish("policy_unavailable"); return }
            self.startIdentity = self.usage()?.ri_proc_start_abstime ?? 0
            let source = DispatchSource.makeProcessSource(identifier: self.pid, eventMask: .exit, queue: self.queue)
            source.setEventHandler {
                self.exited = true
                if self.stopping { self.complete() }
                else { self.finish("worker_exit") }
            }
            self.exitSource = source; source.resume()
            guard ready, self.startIdentity != 0 else { self.finish("policy_unavailable"); return }
            self.diagnostic(["event":"ready","pid":self.pid,"cpuSeconds":PDFBudget.cpu,"memoryThreshold":PDFBudget.memory,"wallSeconds":PDFBudget.wall])
            let timer = DispatchSource.makeTimerSource(queue: self.queue)
            timer.schedule(deadline: .now(), repeating: .milliseconds(20))
            timer.setEventHandler {
                guard !self.stopping else { return }
                guard let current = self.usage(), current.ri_proc_start_abstime == self.startIdentity else { self.finish("monitor_unavailable"); return }
                self.peak = max(self.peak, current.ri_phys_footprint)
                self.peakCPU = max(self.peakCPU, current.ri_user_time+current.ri_system_time)
                if current.ri_phys_footprint > PDFBudget.memory { self.finish("memory_limit") }
            }
            self.timer = timer; timer.resume()
            DispatchQueue.global().async {
                while true {
                    guard let chunk = try? self.pipe.fileHandleForReading.read(upToCount:8192), !chunk.isEmpty else { break }
                    self.queue.sync {
                        guard !self.stopping else { return }
                        if self.bytes.count + chunk.count > PDFBudget.output { self.finish("output_limit") }
                        else { self.bytes.append(chunk) }
                    }
                }
                self.queue.async { if !self.stopping { self.finish(nil) } }
            }
            proxy.extract(input, output: self.pipe.fileHandleForWriting) { _ in try? self.pipe.fileHandleForWriting.close() }
        } }

    }
}
@main struct Main {
    static func main() {
        guard CommandLine.arguments.count == 2, CommandLine.arguments[1] == "--pdf" else { _exit(64) }
        let supervisor = Supervisor()
        supervisor.queue.asyncAfter(deadline: .now()+PDFBudget.wall) { supervisor.finish("timeout") }
        var input = Data()
        while true {
            let chunk = FileHandle.standardInput.readData(ofLength: min(65536,PDFBudget.input+1-input.count))
            if chunk.isEmpty { break }; input.append(chunk)
            if input.count > PDFBudget.input { _exit(65) }
        }
        supervisor.start(input)
        RunLoop.current.run()
    }
}
