export type FactKind = "project" | "skill" | "role";
export type PracticeTopic = "profile" | "general-js";
export const practiceBankVersion = "practice-draft-v1";
export interface PracticeReference { id: string; title: string; publisher: string; url?: string; version: string; note: string; review: "author_draft" }
export interface PracticeTemplate { id: string; kind: FactKind | "general"; topic?: "javascript"; prompt: string; parts: string[]; reference: PracticeReference; help: [string, string, string, string] }
const structure: PracticeReference = { id: "project-structure", title: "Project discussion outline", publisher: "Application author", version: practiceBankVersion,
    review: "author_draft", note: "Describe your own role, a constraint, the action or trade-off, and what you observed. Say when an outcome is unknown. This structure does not verify personal experience." };
const constRef: PracticeReference = { id: "js-const", title: "const — JavaScript", publisher: "MDN", url: "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Statements/const",
    version: "Author paraphrase · fixed P1 note v1 · 15 December 2026", review: "author_draft", note: "A const binding cannot be reassigned. Declaring an object with const does not freeze its properties or nested objects." };
const promiseRef: PracticeReference = { id: "js-promise-all", title: "Promise.all — JavaScript", publisher: "MDN", url: "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise/all",
    version: "Author paraphrase · fixed P1 note v1 · 15 December 2026", review: "author_draft", note: "Fulfillment values follow input order, regardless of completion order. Rejection of Promise.all does not automatically cancel the other operations." };
export const practiceTemplates: readonly PracticeTemplate[] = [
    { id: "project-role", kind: "project", prompt: "You mentioned “{fact}”. What was your role, and which trade-off did you consider?", parts: ["Your own role", "A trade-off and its context"], reference: structure,
        help: ["Separate your contribution from the wider project.", "Outline: context → your action → trade-off → observation or uncertainty.", structure.note, "Hypothetical outline: Given constraint X, compare options A and B, then describe what you would check. Replace placeholders only with your own facts."] },
    { id: "project-checks", kind: "project", prompt: "For “{fact}”, how did you check your work, and what remains uncertain?", parts: ["Checks you actually used", "Limitations or unknowns"], reference: structure,
        help: ["Think of evidence you actually observed.", "Name a check, its scope, and something it could not establish.", structure.note, "Hypothetical outline: A check covered case X; case Y remained untested. This is an example structure, not a claim about your experience."] },
    { id: "role-responsibilities", kind: "role", prompt: "For the role you listed, “{fact}”, which responsibilities would you discuss, and what would you need to learn?", parts: ["Responsibilities you would discuss", "A learning need"], reference: structure,
        help: ["Distinguish experience you have from skills you want to build.", "Use one concrete example, then describe an honest learning need.", structure.note, "Hypothetical outline: I can discuss X from my own experience; I would need to learn Y. Do not turn the placeholders into invented experience."] },
    { id: "js-const", kind: "skill", topic: "javascript", prompt: "{lead}For an object declared with const, explain binding reassignment and property mutation.", parts: ["Binding reassignment", "Property mutation"], reference: constRef,
        help: ["Separate the variable binding from the object it refers to.", "Discuss reassignment and mutation as separate operations.", constRef.note, "Hypothetical example: a const-bound object can have a property updated while assigning a different object to the same binding is forbidden."] },
    { id: "js-promise", kind: "skill", topic: "javascript", prompt: "{lead}Explain Promise.all result ordering and whether rejection automatically cancels other operations.", parts: ["Result ordering", "Cancellation behavior"], reference: promiseRef,
        help: ["Separate completion time from result positions.", "Discuss ordering first, then the lifetime of the other operations.", promiseRef.note, "Hypothetical example: the second input finishes first; its value still occupies the second result position. Other operations need their own cancellation mechanism."] },
];
export function practiceReference(id: string) { return practiceTemplates.find(t => t.reference.id === id)?.reference; }
