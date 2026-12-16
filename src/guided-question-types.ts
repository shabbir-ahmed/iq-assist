import type { PracticeFact } from "./practice";
export interface PlannerAnswer {
    id: string;
    revision: number;
    text: string;
    source: "typed" | "microphone";
    status: "confirmed" | "captured";
    unfinished: boolean;
}
/** Main-process-owned snapshot. No raw resume, model prose or renderer commands. */
export interface GuidedPlannerContext {
    sessionID: string;
    epoch: number;
    revision: number;
    profileRevision: number;
    turnID: string;
    attemptID: string;
    phase: "ready" | "thinking" | "speaking" | "listening" | "finalizing" | "paused" | "stopped" | "expired";
    deadlineMs: number;
    role: string;
    facts: PracticeFact[];
    answer?: PlannerAnswer;
    askedKeys: string[];
}
export interface PlannerToken {
    sessionID: string;
    epoch: number;
    revision: number;
    profileRevision: number;
    turnID: string;
    attemptID: string;
    answerRevision: number;
    sourceHash: string;
}
export type PlannerIntent = "project-involvement" | "role-context" | "skill-context" | "javascript-const" | "javascript-promises" | "abort-controller" | "work-checks" | "outcome-evidence" | "contribution-clarification" | "claim-clarification";
export interface GuidedPlannerRequest {
    token: PlannerToken;
    mode: "opening" | "follow_up";
    factID?: string;
    intent?: PlannerIntent;
}
export type PlannerEvidence = {
    kind: "fact";
    id: string;
    revision: number;
    text: string;
    status: "candidate_confirmed";
    cvSource?: PracticeFact["source"];
} | {
    kind: "answer";
    id: string;
    revision: number;
    source: PlannerAnswer["source"];
    status: "candidate_confirmed" | "captured_unconfirmed";
    unfinished: boolean;
    start: number;
    end: number;
    quote: string;
    textHash: string;
};
export interface GuidedQuestionPlan {
    version: "guided-planner-v1";
    id: string;
    key: string;
    action: "ask" | "clarify" | "hold";
    templateID: string;
    question: string | null;
    reason: string;
    evidence: PlannerEvidence[];
    contentReview: "author_draft";
    modelCalled: false;
    request: GuidedPlannerRequest;
}
