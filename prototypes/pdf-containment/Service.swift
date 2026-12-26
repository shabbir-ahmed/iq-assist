import Foundation
import PDFKit
import Darwin

func installLimits() -> Bool {
    for (kind, value) in [(RLIMIT_CPU, PDFBudget.cpu), (RLIMIT_CORE, UInt64(0)), (RLIMIT_FSIZE, UInt64(0)), (RLIMIT_NPROC, UInt64(0))] {
        var limit = rlimit(rlim_cur: value, rlim_max: value)
        guard setrlimit(kind, &limit) == 0 else { return false }
        var actual = rlimit()
        guard getrlimit(kind, &actual) == 0, actual.rlim_cur == value, actual.rlim_max == value else { return false }
    }
    return true
}
func extracted(_ data: Data) -> [String: Any] {
    guard data.count <= PDFBudget.input, !data.isEmpty, let document = PDFDocument(data: data) else { return ["ok": false, "code": "invalid_pdf"] }
    guard !document.isEncrypted, !document.isLocked else { return ["ok": false, "code": "encrypted"] }
    guard document.pageCount > 0, document.pageCount <= 20 else { return ["ok": false, "code": "pages"] }
    var text = ""
    for index in 0..<document.pageCount {
        let page = autoreleasepool { document.page(at: index)?.string ?? "" }
        guard !page.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { return ["ok": false, "code": "text_missing"] }
        let separator = index == 0 ? "" : "\n\n"
        guard text.utf16.count + separator.utf16.count + page.utf16.count <= 30000 else { return ["ok": false, "code": "text_limit"] }
        text += separator + page
    }
    return ["ok": true, "pages": document.pageCount, "text": text]
}
final class Parser: NSObject, PDFContainmentService {
    private var prepared = false
    private var used = false
    func prepare(withReply reply: @escaping (Bool) -> Void) {
        guard !prepared else { reply(false); return }
        prepared = installLimits()
        reply(prepared)
    }
    func extract(_ bytes: Data, output: FileHandle, withReply reply: @escaping (Bool) -> Void) {
        guard prepared, !used, bytes.count <= PDFBudget.input else { reply(false); return }
        used = true
        // Leave the XPC queue free: peer invalidation must terminate even a stuck parser.
        DispatchQueue.global().async {
            defer { try? output.close(); reply(true) }
            #if CONTAINMENT_PROBE
            if let result = runProbe(bytes, output: output) {
                if let data = try? JSONSerialization.data(withJSONObject: result, options: [.sortedKeys]) { try? output.write(contentsOf: data) }
                return
            }
            #endif
            guard let data = try? JSONSerialization.data(withJSONObject: extracted(bytes), options: [.sortedKeys]), data.count <= PDFBudget.output else { return }
            try? output.write(contentsOf: data)
        }
    }
}
final class ParserDelegate: NSObject, NSXPCListenerDelegate {
    private var accepted = false
    func listener(_ listener: NSXPCListener, shouldAcceptNewConnection connection: NSXPCConnection) -> Bool {
        guard !accepted, connection.effectiveUserIdentifier == getuid() else { return false }
        accepted = true
        connection.exportedInterface = NSXPCInterface(with: PDFContainmentService.self)
        connection.exportedObject = Parser()
        connection.invalidationHandler = { _exit(0) }
        connection.interruptionHandler = { _exit(0) }
        connection.resume()
        return true
    }
}
@main struct Main {
    static func main() {
        // Independent worker wall bound survives an abruptly killed broker.
        DispatchQueue.global().asyncAfter(deadline: .now() + PDFBudget.wall + 2) { _exit(124) }
        let delegate = ParserDelegate(), listener = NSXPCListener.service()
        listener.delegate = delegate
        listener.resume()
    }
}
