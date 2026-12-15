import { practiceTakeBusy, type PracticeSpeechBinding, type PracticeSpeechTake, type PracticeSpeechPhase } from "./practice-speech-types";
import type { TranscriptSegment } from "./transcript";
import type { RememberedProfile } from "./practice-records";
import type { ResumeBinding, ResumeImportResult, ResumeOrigin } from "./resume-import-types";
import { practiceTemplates, practiceBankVersion, type FactKind, type PracticeTopic, type PracticeReference } from "./practice-bank";
export interface PracticeSpan { start: number; end: number; quote: string }
export interface PracticeFact { id: string; kind: FactKind; text: string; included: boolean; confirmed: boolean; revision: number; source?: PracticeSpan & { resumeRevision: number; origin?: ResumeOrigin }; sourceText?: string }
export type SelfChoice = "not_reviewed" | "covered" | "work" | "unsure";
export interface PracticeAssessment { partID: string; choice: SelfChoice; note: string; excerpt?: PracticeSpan }
export interface PracticeQuestion { id: string; key: string; templateID: string; bankVersion: string; profileRevision: number; text: string; parts: { id: string; text: string }[]; grounding: PracticeFact[]; reference: PracticeReference; help: [string,string,string,string] }
export interface PracticeAnswerRevision { id: number; text: string; assessments: PracticeAssessment[]; confirmedAt: string }
export interface PracticeAttempt { speech?:PracticeSpeechTake; id: string; questionID: string; stage: "answer" | "review" | "guidance" | "complete" | "skipped"; workingText: string; draftSequence: number; original?: string; revisions: PracticeAnswerRevision[]; help: { level: number; at: string; answerRevision: number | null }[]; repeatAfterGuidance: boolean }
export interface PracticeSession { id: string; phase: "active" | "stopped" | "completed"; topic: PracticeTopic; questions: PracticeQuestion[]; attempts: PracticeAttempt[]; exhausted: boolean; message: string }
export interface PracticeState { version: number; epoch: number; nextID: number; profile: { revision: number; resumeRevision: number; resumeText: string; loadedProfileID?: string; origin?: ResumeOrigin; facts: PracticeFact[] }; retention: {rememberProfile:boolean;saveSession:boolean}; session?: PracticeSession }
export interface PracticeCommand { epoch: number; attemptID?: string; answerRevision?: number; profileRevision?: number; action: Record<string, unknown> & { type: string } }
export interface PracticeAPI { getState(): Promise<PracticeState>; act(command: PracticeCommand): Promise<PracticeState>; openReference(id: string): Promise<void>; subscribe(callback: (state: PracticeState) => void): () => void }
const initial = (): PracticeState => ({ version: 0, epoch: 0, nextID: 1, retention: {rememberProfile:false,saveSession:false}, profile: { revision: 0, resumeRevision: 0, resumeText: "", facts: [] } });
const str = (value: unknown, max: number, empty = false): string => { if (typeof value !== "string" || value.length > max || (!empty && !value.trim())) throw Error(`Enter ${empty ? "text" : "nonempty text"} within ${max} characters.`); return value; };
const integer = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v) && v >= 0;
function factKind(v: unknown): FactKind { if (!["project","skill","role"].includes(v as string)) throw Error("Choose a supported fact type."); return v as FactKind; }
export function validPracticeSpan(text: string, raw: unknown): PracticeSpan {
    const s = raw as PracticeSpan;
    if (!s || !integer(s.start) || !integer(s.end) || s.end <= s.start || s.end > text.length || typeof s.quote !== "string" || !s.quote.trim() || text.slice(s.start,s.end) !== s.quote ||
        (s.start > 0 && /[\uD800-\uDBFF]/.test(text[s.start-1]) && /[\uDC00-\uDFFF]/.test(text[s.start])) ||
        (s.end < text.length && /[\uD800-\uDBFF]/.test(text[s.end-1]) && /[\uDC00-\uDFFF]/.test(text[s.end]))) throw Error("Select an exact, complete-character excerpt from the current wording.");
    return { start: s.start, end: s.end, quote: s.quote };
}
export function currentPractice(state: PracticeState) {
    const session = state.session, attempt = session?.attempts.at(-1), question = session?.questions.find(q => q.id === attempt?.questionID);
    return { session, attempt, question, answer: attempt?.revisions.at(-1) };
}
function eligible(state: PracticeState, topic: PracticeTopic) {
    const facts = state.profile.facts.filter(f => f.included && f.confirmed);
    const offered: { template: typeof practiceTemplates[number]; fact?: PracticeFact; key: string }[] = [];
    for (const template of practiceTemplates) {
        if (topic === "general-js") { if (template.topic === "javascript") offered.push({ template, key: template.id+":general" }); continue; }
        for (const fact of facts) if (fact.kind === template.kind && (!template.topic || fact.text.trim().toLowerCase() === template.topic))
            offered.push({ template, fact, key: `${template.id}:${fact.id}:${fact.revision}` });
    }
    return offered;
}
export class PracticeController {
    private state = initial();
    constructor(private changed: (state: PracticeState) => void = () => {}, private canStart: () => boolean = () => true) {}
    snapshot() { return structuredClone(this.state); }
    applyImportedResume(result: ResumeImportResult, binding: ResumeBinding, replaceConfirmed: boolean) {
        const next=this.snapshot(), origin=result.origin;
        if (next.epoch !== binding.epoch || next.profile.revision !== binding.profileRevision) throw Error("The profile changed. Choose the file again.");
        if (this.active) throw Error("Stop Practice before replacing resume text.");
        if (next.profile.facts.length && !replaceConfirmed) throw Error("Confirm replacement of the existing profile facts first.");
        if (!origin || !["pdf","txt"].includes(origin.kind) || typeof origin.name!=="string" || !origin.name || origin.name.length>255 || !Number.isSafeInteger(origin.bytes) || origin.bytes<1 || origin.bytes>10*1024*1024 || !/^[a-f0-9]{64}$/.test(origin.sha256) || origin.parser!==(origin.kind==="pdf" ? "PDFKit" : "UTF-8") || (origin.kind==="pdf" && (!Number.isSafeInteger(origin.pages) || (origin.pages ?? 0)<1 || (origin.pages ?? 0)>20))) throw Error("Invalid resume provenance.");
        delete next.profile.loadedProfileID; next.profile.resumeText=str(result.text,30000);next.profile.resumeRevision++;next.profile.revision++;next.profile.facts=[];next.profile.origin=structuredClone(origin);
        return this.commit(next);
    }
    loadRememberedProfile(profile: RememberedProfile, binding: ResumeBinding, replaceConfirmed: boolean) {
        const next=this.snapshot();
        if(!binding||next.epoch!==binding.epoch||next.profile.revision!==binding.profileRevision) throw Error("Practice changed. Select the profile again.");
        if(next.session) throw Error("End/clear the current Practice session before loading a remembered profile.");
        if((next.profile.facts.length||next.profile.resumeText)&&!replaceConfirmed) throw Error("Confirm replacement of the current profile first.");
        next.profile={revision:next.profile.revision+1,resumeRevision:next.profile.resumeRevision+1,resumeText:"",loadedProfileID:profile.id,facts:profile.facts.map(f=>({...structuredClone(f),id:`fact-${next.nextID++}`,confirmed:false,included:true}))};
        next.epoch++; return this.commit(next);
    }
    private speechTarget(next:PracticeState,b:PracticeSpeechBinding,generation?:number){
        const {session,attempt}=currentPractice(next);
        if(!b||next.epoch!==b.epoch||session?.phase!=="active"||session.id!==b.sessionID||!attempt||attempt.id!==b.attemptID||(attempt.revisions.at(-1)?.id??0)!==b.answerRevision)throw Error("This microphone action belongs to an older Practice attempt.");
        if(generation!==undefined&&(!attempt.speech||attempt.speech.generation!==generation||!practiceTakeBusy(attempt.speech)))throw Error("This microphone take is no longer active.");
        return attempt;
    }
    beginSpeech(binding:PracticeSpeechBinding,generation:number){
        const next=this.snapshot(),at=this.speechTarget(next,binding);
        if(at.stage!=="answer"||at.speech||at.original!==undefined||at.workingText.trim()||at.revisions.length)throw Error("Record into an empty new attempt. Review the current answer, or skip/retry before recording again.");
        at.speech={generation,source:"microphone",status:"starting",recognitionMode:"accurate",segments:[],originalText:"",unfinished:true,truncated:false,message:"Starting the microphone…"};return this.commit(next);
    }
    speechRecording(binding:PracticeSpeechBinding,generation:number){const next=this.snapshot(),at=this.speechTarget(next,binding,generation);at.speech!.status="recording";at.speech!.message="Recording your microphone locally.";return this.commit(next);}
    speechTranscript(binding:PracticeSpeechBinding,generation:number,segments:TranscriptSegment[]){
        const next=this.snapshot(),at=this.speechTarget(next,binding,generation);at.speech!.segments=structuredClone(segments);at.speech!.originalText=segments.map(s=>s.text).join(" ");at.workingText=at.speech!.originalText;return this.commit(next);
    }
    sealSpeech(binding:PracticeSpeechBinding,generation:number,status:PracticeSpeechPhase,message:string,incomplete:boolean,truncated:boolean){
        const next=this.snapshot(),at=this.speechTarget(next,binding,generation),take=at.speech!;take.status=status;take.message=message;take.unfinished=status==="finishing"||incomplete||take.segments.some(s=>!s.final)||truncated;take.truncated=truncated;
        if(status!=="finishing"){take.originalText=take.segments.map(s=>s.text).join(" ");at.workingText=take.originalText;if(take.originalText.trim()){at.original??=take.originalText;at.stage="review";}}
        return this.commit(next);
    }
    get active() { return this.state.session?.phase === "active"; }
    stop(reason = "Practice stopped. Your accepted draft remains in memory.") {
        const next = this.snapshot(); const at=currentPractice(next).attempt;
        if(at?.speech&&practiceTakeBusy(at.speech)){at.speech.status="stopped";at.speech.unfinished=true;at.speech.message="Practice stopped. Recognition is frozen; the tail may be unfinished.";if(at.speech.originalText.trim()){at.original??=at.speech.originalText;at.stage="review";}}
        next.epoch++;
        if (next.session?.phase === "active") { next.session.phase = "stopped"; next.session.message = reason; }
        return this.commit(next);
    }
    private commit(next: PracticeState) { next.version = this.state.version+1; this.state = next; const copy = this.snapshot(); this.changed(copy); return copy; }
    command(raw: unknown): PracticeState {
        const command = raw as PracticeCommand;
        if (!command || !integer(command.epoch) || command.epoch !== this.state.epoch || !command.action || typeof command.action !== "object" || Array.isArray(command.action)) throw Error("Practice changed or stopped. Review the current state and try again.");
        const next = this.snapshot(), a = command.action, { session, attempt, question, answer } = currentPractice(next);
        const active = () => { if (session?.phase !== "active") throw Error("Resume Practice before editing this attempt."); };
        const target = () => { active(); if (!attempt || !question || command.attemptID !== attempt.id) throw Error("This action belongs to an older attempt."); if (command.answerRevision !== (answer?.id ?? 0)) throw Error("The answer revision changed. Review the current wording."); return { attempt, question }; };
        const id = (prefix: string) => `${prefix}-${next.nextID++}`;
        const pose = () => {
            if (!next.session) throw Error("Start Practice first.");
            if (next.session.attempts.length >= 24) throw Error("This prototype is limited to 24 attempts. End this session first.");
            if (next.session.questions.length >= 12) throw Error("This prototype is limited to 12 questions per session. End and start a new session.");
            const available = eligible(next,next.session.topic).find(q => !next.session!.questions.some(old => old.key === q.key));
            if (!available) { next.session.exhausted = true; next.session.message = "No more eligible questions. Confirm additional profile facts, retry a question, or end Practice."; return; }
            const { template, fact, key } = available;
            const q: PracticeQuestion = { id: id("question"), key, templateID: template.id, bankVersion: practiceBankVersion, profileRevision: next.profile.revision,
                text: template.prompt.replace("{fact}", () => fact?.text ?? "").replace("{lead}", () => fact ? `You listed “${fact.text}”. ` : "General topic chosen by you. "),
                parts: template.parts.map((text,i) => ({ id: `part-${i+1}`, text })), grounding: fact ? [structuredClone(fact)] : [], reference: structuredClone(template.reference), help: [...template.help] };
            next.session.questions.push(q); next.session.exhausted = false; next.session.message = "Answer in your own words, then review and confirm the wording.";
            next.session.attempts.push({ id: id("attempt"), questionID: q.id, stage: "answer", workingText: "", draftSequence: 0, revisions: [], help: [], repeatAfterGuidance: false });
        };
        if (["resume-text", "fact-add", "fact-update", "fact-remove", "profile-confirm", "start"].includes(a.type) && command.profileRevision !== next.profile.revision) throw Error("The profile changed. Review its current facts first.");
        if(practiceTakeBusy(attempt?.speech)&&!["help","end"].includes(a.type))throw Error("Finish or Stop microphone recording before changing this answer/profile.");
        switch (a.type) {
            case "retention":
                if(session) throw Error("Saving choices are fixed before Start. Clear the session summary to change them.");
                if(typeof a.rememberProfile!=="boolean"||typeof a.saveSession!=="boolean")throw Error("Choose both saving options explicitly.");
                next.retention={rememberProfile:a.rememberProfile,saveSession:a.saveSession};break;
            case "resume-text": {
                delete next.profile.loadedProfileID; delete next.profile.origin; next.profile.resumeText = str(a.text,30000,true); next.profile.resumeRevision++; next.profile.revision++; next.profile.facts = []; break;
            }
            case "fact-add": {
                if (next.profile.facts.length >= 20) throw Error("Use at most 20 profile facts in this prototype.");
                const fact: PracticeFact = { id: id("fact"), kind: factKind(a.kind), text: str(a.text,500).trim(), included: true, confirmed: false, revision: 1 };
                if (a.source !== undefined) {
                    const source = a.source as PracticeSpan & { resumeRevision: number };
                    if (source.resumeRevision !== next.profile.resumeRevision) throw Error("The pasted resume changed. Select its current excerpt.");
                    fact.source = { ...validPracticeSpan(next.profile.resumeText,source), resumeRevision: source.resumeRevision, ...(next.profile.origin ? {origin:structuredClone(next.profile.origin)} : {}) }; fact.sourceText = fact.source.quote;
                }
                next.profile.facts.push(fact); next.profile.revision++; break;
            }
            case "fact-update": {
                const fact = next.profile.facts.find(f => f.id === a.id); if (!fact) throw Error("Unknown profile fact.");
                if (typeof a.included !== "boolean") throw Error("Choose whether to include this fact.");
                fact.kind = factKind(a.kind); fact.text = str(a.text,500).trim(); fact.included = a.included; fact.confirmed = false; fact.revision++; next.profile.revision++; break;
            }
            case "fact-remove": if (!next.profile.facts.some(f=>f.id===a.id)) throw Error("Unknown profile fact."); next.profile.facts = next.profile.facts.filter(f => f.id !== a.id); next.profile.revision++; break;
            case "profile-confirm":
                if (!next.profile.facts.some(f => f.included)) throw Error("Include at least one fact, or explicitly choose general-topic practice.");
                next.profile.facts.forEach(f => { f.confirmed = f.included; }); next.profile.revision++; break;
            case "start": {
                if (session) throw Error("Clear the previous session summary before starting another.");
                if (!this.canStart()) throw Error("Stop meeting capture, pending Start, test playback and model preparation before Practice.");
                if (a.topic !== "profile" && a.topic !== "general-js") throw Error("Choose a supported practice topic.");
                if(next.retention.rememberProfile&&!next.profile.facts.some(f=>f.included&&f.confirmed))throw Error("Confirm facts before remembering a profile, or turn off Remember this profile.");
                if (!eligible(next,a.topic).length) throw Error("Confirm a project, role or JavaScript skill, or explicitly choose general JavaScript practice.");
                next.epoch++; next.session = { id: id("practice"), phase: "active", topic: a.topic, questions: [], attempts: [], exhausted: false, message: "" }; pose(); break;
            }
            case "resume":
                if (session?.phase !== "stopped" || !this.canStart()) throw Error("Stop other operations before resuming Practice.");
                next.epoch++; session.phase = "active"; session.message = "Practice resumed. Recording stays off until an explicit Record into a fresh attempt."; break;
            case "draft": {
                const { attempt } = target(); if (!["answer","review"].includes(attempt.stage)) throw Error("Choose Edit answer before changing confirmed wording.");
                if (a.stage !== attempt.stage) throw Error("The answer review stage changed.");
                if (!integer(a.sequence) || a.sequence <= attempt.draftSequence) return this.snapshot();
                attempt.workingText = str(a.text,16000,true); attempt.draftSequence = a.sequence; break;
            }
            case "review": {
                const { attempt } = target(); if (attempt.stage !== "answer") throw Error("This attempt is already in review.");
                attempt.workingText = str(a.text,4000); attempt.original ??= attempt.workingText; attempt.stage = "review"; break;
            }
            case "confirm": {
                const { attempt,question } = target(); if (attempt.stage !== "review") throw Error("Review the answer before confirming it.");
                if (attempt.revisions.length >= 8) throw Error("This attempt has eight revisions. Try a new attempt to continue.");
                const text = str(a.text,4000); attempt.workingText = text;
                attempt.revisions.push({ id: attempt.revisions.length+1, text, confirmedAt: new Date().toISOString(), assessments: question.parts.map(p => ({ partID:p.id,choice:"not_reviewed",note:"" })) });
                attempt.stage = "guidance"; break;
            }
            case "edit-answer": target(); if (attempt!.revisions.length >= 8) throw Error("This attempt has eight revisions. Retry this question to continue."); if (!["guidance", "complete"].includes(attempt!.stage)) throw Error("This answer is already being edited."); if (!answer) throw Error("Confirm an answer first."); attempt!.workingText = answer.text; attempt!.stage = "review"; break;
            case "help": {
                const { attempt } = target(); if (!integer(a.level) || a.level > 3) throw Error("Unknown help level.");
                if (!attempt.help.some(h => h.level === a.level)) attempt.help.push({ level:a.level,at:new Date().toISOString(),answerRevision:answer?.id ?? null }); break;
            }
            case "assess": {
                const { attempt,question } = target(); if (!answer || command.answerRevision !== answer.id || !["guidance","complete"].includes(attempt.stage)) throw Error("Confirm the current answer before self-assessment.");
                if (!Array.isArray(a.parts) || a.parts.length !== question.parts.length) throw Error("Review each requested part.");
                const seen = new Set<string>();
                const parts = a.parts.map(raw => {
                    const part = raw as PracticeAssessment;
                    if (!part || !question.parts.some(p => p.id === part.partID) || seen.has(part.partID) || !["not_reviewed","covered","work","unsure"].includes(part.choice)) throw Error("Invalid self-assessment part.");
                    seen.add(part.partID);
                    return { partID:part.partID,choice:part.choice,note:str(part.note,1000,true), ...(part.excerpt ? {excerpt:validPracticeSpan(answer.text,part.excerpt)} : {}) };
                }); answer.assessments = parts; attempt.stage = "complete"; break;
            }
            case "skip": target(); if (answer) throw Error("Use self-assessment or End for an already confirmed answer."); attempt!.stage = "skipped"; break;
            case "next": target(); if (!["complete","skipped"].includes(attempt!.stage)) throw Error("Finish self-assessment or skip this question first."); pose(); break;
            case "retry": {
                const { question } = target(); if (!["guidance", "complete", "skipped"].includes(attempt!.stage) || (!answer && attempt!.stage !== "skipped")) throw Error("Confirm or skip the current answer first.");
                if (session!.attempts.length >= 24) throw Error("This prototype is limited to 24 attempts. End this session first.");
                if (attempt!.stage === "guidance") attempt!.stage = "complete";
                session!.attempts.push({ id:id("attempt"),questionID:question.id,stage:"answer",workingText:"",draftSequence:0,revisions:[],help:[],repeatAfterGuidance:session!.attempts.some(at => at.questionID === question.id && at.help.length > 0) }); break;
            }
            case "end": if (!session || session.phase === "completed") throw Error("There is no unfinished Practice session.");
                if(attempt?.speech&&practiceTakeBusy(attempt.speech)){target();attempt.speech.status="stopped";attempt.speech.unfinished=true;attempt.speech.message="Practice ended. Recognition is frozen; the tail may be unfinished.";if(attempt.speech.originalText.trim()){attempt.original??=attempt.speech.originalText;attempt.stage="review";}}
                session.phase = "completed"; session.message = "Practice ended. This summary stays in memory until cleared or the app quits."; next.epoch++; break;
            case "reset-session": if (session?.phase === "active") throw Error("Stop or end Practice before clearing it."); delete next.session; next.epoch++; break;
            case "clear": if (session?.phase === "active") throw Error("Stop or end Practice before clearing it."); next.profile = initial().profile; next.retention=initial().retention; delete next.session; next.epoch++; break;
            default: throw Error("Unknown Practice action.");
        }
        return this.commit(next);
    }
}
