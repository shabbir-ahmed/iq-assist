// Compiled ONLY into the separate qualification service. Never a runtime app API.
import Foundation
import Darwin
func runProbe(_ bytes: Data, output: FileHandle) -> [String: Any]? {
    guard let value = String(data: bytes, encoding: .utf8), value.hasPrefix("PROBE:") else { return nil }
    let fields = value.components(separatedBy: "\n"), mode = String(fields[0].dropFirst(6))
    switch mode {
    case "cpu":
        while true { _ = Darwin.getpid() }
    case "memory":
        var buffers: [UnsafeMutableRawPointer] = []
        while true {
            guard let p = malloc(1024 * 1024) else { return ["allocationFailed": true] }
            memset(p, 0x5a, 1024 * 1024); buffers.append(p)
            usleep(5000) // Bounded growth makes measured overshoot reproducible.
        }
    case "hang":
        while true { usleep(100000) }
    case "output":
        for _ in 0..<80 { try? output.write(contentsOf: Data(repeating: 65, count: 8192)) }
        return [:]
    case "crash":
        _exit(71)
    case "permissions":
        guard fields.count == 4 else { return ["invalidProbe": true] }
        let readFD = open(fields[1], O_RDONLY); let readErrno = readFD < 0 ? errno : 0
        if readFD >= 0 { close(readFD) }
        let writeFD = open(fields[2], O_WRONLY | O_CREAT, 0o600); let writeErrno = writeFD < 0 ? errno : 0
        if writeFD >= 0 { close(writeFD) }
        let socketFD = socket(AF_INET, SOCK_STREAM, 0)
        let socketErrno = socketFD < 0 ? errno : 0
        var address = sockaddr_in(); address.sin_len = UInt8(MemoryLayout<sockaddr_in>.size); address.sin_family = sa_family_t(AF_INET)
        address.sin_port = UInt16(fields[3])!.bigEndian; address.sin_addr.s_addr = inet_addr("127.0.0.1")
        let connected = withUnsafePointer(to: &address) { p in p.withMemoryRebound(to: sockaddr.self, capacity: 1) { connect(socketFD, $0, socklen_t(MemoryLayout<sockaddr_in>.size)) } }
        let networkErrno = socketFD < 0 ? socketErrno : (connected < 0 ? errno : 0); if socketFD >= 0 { close(socketFD) }
        var child: pid_t = 0
        let executable = strdup("/usr/bin/true")!
        var argv: [UnsafeMutablePointer<CChar>?] = [executable, nil]
        let forkErrno = argv.withUnsafeMutableBufferPointer { posix_spawn(&child, executable, nil, nil, $0.baseAddress!, environ) }
        free(executable)
        if forkErrno == 0 { var status: Int32 = 0; waitpid(child, &status, 0) }
        return ["readDenied": readFD < 0, "writeDenied": writeFD < 0, "networkDenied": connected < 0, "forkDenied": forkErrno != 0, "readErrno": readErrno, "writeErrno": writeErrno, "networkErrno": networkErrno, "forkErrno": forkErrno]
    default: return ["invalidProbe": true]
    }
}
