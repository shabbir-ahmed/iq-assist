import Foundation
import FoundationModels

func responseSchema() throws -> GenerationSchema {
    let text = DynamicGenerationSchema(type: String.self)
    let strings = DynamicGenerationSchema(arrayOf: text, maximumElements: 8)
    let root = DynamicGenerationSchema(name: "PracticeOutput", properties: [
        .init(name: "correctness", schema: DynamicGenerationSchema(name: "Correctness", anyOf: ["correct", "incorrect", "mixed", "needs_verification", "not_assessable", "not_applicable"])),
        .init(name: "coverage", schema: DynamicGenerationSchema(name: "Coverage", anyOf: ["complete", "partial", "none", "not_assessable", "not_applicable"])),
        .init(name: "rationale", schema: text),
        .init(name: "supportedPoints", schema: strings),
        .init(name: "missingOrIncorrectPoints", schema: strings),
        .init(name: "question", schema: text),
        .init(name: "answerDraft", schema: text),
        .init(name: "sourceIDs", schema: strings),
        .init(name: "needsClarification", schema: DynamicGenerationSchema(type: Bool.self))
    ])
    return try GenerationSchema(root: root, dependencies: [])
}

@main struct Probe {
    static func main() async {
        if CommandLine.arguments.contains("--schema") {
            do { print(String(data: try JSONEncoder().encode(responseSchema()), encoding: .utf8)!) }
            catch { print("{\"error\":\"Could not export generation schema\"}") }
            return
        }
        let model = SystemLanguageModel.default
        guard case .available = model.availability else {
            report(["status": "unavailable", "availability": String(describing: model.availability)]); return
        }
        guard let line = readLine(), let data = line.data(using: .utf8),
              let input = try? JSONSerialization.jsonObject(with: data) as? [String: String],
              let instructions = input["instructions"], let prompt = input["prompt"] else {
            report(["status": "error", "error": "Invalid study input"]); return
        }
        let started = DispatchTime.now().uptimeNanoseconds
        do {
            let session = LanguageModelSession(model: model, instructions: instructions)
            let response = try await session.respond(to: prompt, schema: responseSchema(),
                options: GenerationOptions(sampling: .greedy, maximumResponseTokens: 900))
            report(["status": "ok", "text": response.content.jsonString,
                    "elapsedMs": Double(DispatchTime.now().uptimeNanoseconds - started) / 1_000_000])
        } catch {
            report(["status": "error", "error": String(describing: error),
                    "elapsedMs": Double(DispatchTime.now().uptimeNanoseconds - started) / 1_000_000])
        }
    }
    static func report(_ value: [String: Any]) {
        guard let data = try? JSONSerialization.data(withJSONObject: value, options: [.sortedKeys]) else { return }
        print(String(data: data, encoding: .utf8)!)
    }
}
