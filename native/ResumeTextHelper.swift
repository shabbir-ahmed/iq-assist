import Foundation
import PDFKit
import Darwin

// Data-only PDF extraction in its own process. No view, document actions, OCR,
// networking, user paths or write APIs. The parent imposes a wall-clock timeout.
func emit(_ value: [String: Any], _ status: Int32) -> Never {
    if let data = try? JSONSerialization.data(withJSONObject: value, options: [.sortedKeys]) {
        FileHandle.standardOutput.write(data)
    }
    exit(status)
}
func reject(_ code: String) -> Never { emit(["ok": false, "code": code], 1) }
guard CommandLine.arguments == [CommandLine.arguments[0], "--pdf"] else { reject("invalid_pdf") }
var cpu = rlimit(rlim_cur: 8, rlim_max: 8)
guard setrlimit(RLIMIT_CPU, &cpu) == 0 else { reject("policy_unavailable") }
var verifiedCPU = rlimit()
guard getrlimit(RLIMIT_CPU, &verifiedCPU) == 0, verifiedCPU.rlim_cur == 8, verifiedCPU.rlim_max == 8 else { reject("policy_unavailable") }
var core = rlimit(rlim_cur: 0, rlim_max: 0)
guard setrlimit(RLIMIT_CORE, &core) == 0 else { reject("policy_unavailable") }
// Independent watchdog and parent identity survive loss of the Electron supervisor.
let owner = getppid()
DispatchQueue.global().asyncAfter(deadline: .now() + 10) { _exit(124) }
let ownerWatch = DispatchSource.makeTimerSource(queue: .global())
ownerWatch.schedule(deadline: .now(), repeating: .milliseconds(200))
ownerWatch.setEventHandler { if getppid() != owner { _exit(125) } }
ownerWatch.resume()
let maximumBytes = 10 * 1024 * 1024
var input = Data()
while true {
    let chunk = FileHandle.standardInput.readData(ofLength: min(65536, maximumBytes + 1 - input.count))
    if chunk.isEmpty { break }
    input.append(chunk)
    if input.count > maximumBytes { reject("invalid_pdf") }
}
guard !input.isEmpty, let document = PDFDocument(data: input) else { reject("invalid_pdf") }
guard !document.isEncrypted && !document.isLocked else { reject("encrypted") }
guard document.pageCount > 0 else { reject("invalid_pdf") }
guard document.pageCount <= 20 else { reject("pages") }
var text = ""
for index in 0..<document.pageCount {
    let pageText: String = autoreleasepool {
        document.page(at: index)?.string ?? ""
    }
    // Reject incomplete image/blank-page extraction rather than claim completeness.
    guard !pageText.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { reject("text_missing") }
    let separator = index == 0 ? "" : "\n\n"
    guard text.utf16.count + separator.utf16.count + pageText.utf16.count <= 30000 else { reject("text_limit") }
    text += separator + pageText
}
emit(["ok": true, "text": text, "pages": document.pageCount], 0)
