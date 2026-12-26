import Foundation
@objc protocol PDFContainmentService {
    func prepare(withReply reply: @escaping (Bool) -> Void)
    func extract(_ bytes: Data, output: FileHandle, withReply reply: @escaping (Bool) -> Void)
}
// Candidate policy. The probe target changes only budgets and test workloads.
enum PDFBudget {
    static let input = 10 * 1024 * 1024
    static let output = 512 * 1024
    #if CONTAINMENT_PROBE
    static let cpu: UInt64 = 1
    static let memory: UInt64 = 64 * 1024 * 1024
    static let wall: Double = 4
    #else
    static let cpu: UInt64 = 8
    static let memory: UInt64 = 128 * 1024 * 1024
    static let wall: Double = 10
    #endif
}
