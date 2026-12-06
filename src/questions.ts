import { contextPromptKind, PROMPT_CONTEXT_MS, CONTEXT_WARNING, type ContextPromptKind, followUpReviewShape, FOLLOW_UP_REVIEW_MS, FOLLOW_UP_REVIEW_WARNING } from "./prompt-context";
import { reviewRecognition } from "./recognition";
import { cloneSegment, type TranscriptSegment } from "./transcript";

interface PromptContext {
	anchorCardId: string;
	kind: ContextPromptKind;
}
export interface QuestionCard {
	promptContext?: PromptContext;
	id: string;
	revision: number;
	text: string;
	sourceSegments: TranscriptSegment[];
	sourceSlices: {
		sourceId: string;
		startOffset: number;
		endOffset: number;
	}[];
	startMs: number;
	endMs: number;
	status: "ready" | "provisional";
	capturedBy: "automatic" | "manual";
	warnings: string[];
}
export interface FollowUpReview extends Pick<QuestionCard, "text" | "sourceSegments" | "sourceSlices" | "startMs" | "endMs"> {
	id: string;
	anchorCardId: string;
	reason: string;
}
export interface QuestionSnapshot {
	followUpReview?: FollowUpReview;
	canCaptureFollowUp: boolean;
	phase:
		| "idle"
		| "collecting"
		| "waiting-pause"
		| "waiting-final"
		| "incomplete"
		| "ready"
		| "stopped"
		| "unavailable";
	message: string;
	cards: QuestionCard[];
	pauseMs: number;
	canCapture: boolean;
	updatingCurrent: boolean;
}
interface Candidate {
	reviewOnly?: boolean;
	manualOrigin?: boolean;
	promptContext?: PromptContext;
	parts: Fragment[];
	cardId?: string;
	dirty: boolean;
	overflow: boolean;
}
const FILLER = new Set([
	"um",
	"uh",
	"erm",
	"er",
	"hmm",
	"mm",
	"mhm",
	"okay",
	"ok",
	"right",
	"yeah",
	"yes",
	"yep",
	"nope",
	"thanks",
	"thank",
	"you",
	"great",
	"sure",
	"alright",
	"got",
	"it",
]);
const CONTINUATION =
	/^(?:and|also|plus|but|or|because|with|without|including|especially|specifically|for example|in addition|as well|such as|using)\b/i;
const SWITCH =
	/^(?:next question|another question|new question|moving on|switching (?:topics|gears)|separately|different topic|now let['’]s)\b/i;
const REQUEST =
	/^(?:(?:so|well|okay|ok|right|now|please)[,.:]?\s+)*(?:what|why|when|where|who|which|how|can you|could you|would you|will you|do you|does|did you|have you|are you|tell me|describe|explain|walk (?:me|us) through|compare|design|implement|write|show (?:me|us)|give (?:me|us)|discuss|outline|demonstrate|talk (?:me|us) through|talk about|estimate|suppose|imagine|consider)\b/i;
const INVERTED =
	/^(?:is|are|was|were|has|have|had|can|could|will|would|should|must|do|does|did)\s+(?:you|we|they|he|she|it|there|this|that|a|an|the)\b/i;
const ANSWER =
	/^(?:I(?:['’]m|['’]ve|['’]d|['’]ll)?\b|we(?:['’]re|['’]ve|['’]d|['’]ll)?\b|my\b|our\b|yes\b|no\b|yeah\b|nope\b|it (?:is|was|has)\b|it['’]s\b|the last\b)/i;
const REFERENTIAL =
	/\b(?:that|this|those|these|them|their|the (?:results?|approach|solution|incident|project|bottleneck|changes?|trade[ -]?offs?|outcome|cause)|your (?:role|approach|solution|implementation|example))\b/i;
const CONSTRAINT =
	/^(?:with|without|using|including|especially|specifically|for example|for (?:each|every)|your (?:role|approach|solution)|in addition|as well|such as|use|include|exclude|limit|assume|focus|at (?:most|least)|do not|don['’]t|it (?:must|should)|the (?:solution|system|design) (?:must|should)|you (?:must|should|may|might|can|cannot|could))\b/i;
const UNFINISHED =
	/(?:\b(?:and|or|but|because|if|while|including|such as|for example|the|a|an|your|how|why|what)|[,;:\-–—])\s*[.!?"'’”]*$/i;
const ELLIPSIS_END = /(?:\.{2,}|…)\s*[?!"'’”]*$/;
const BARE_REQUEST =
	/^(?:(?:so|well|please)[,.:]?\s+)*(?:(?:do|did|does) you have|(?:can|could|would|will|have|are) you|(?:what|which) kind of|tell me(?: about)?|what about)\s*[.!?"'’”]*$/i;
const overlap = (
	a: Pick<TranscriptSegment, "startMs" | "endMs">,
	b: Pick<TranscriptSegment, "startMs" | "endMs">,
) => a.startMs < b.endMs && b.startMs < a.endMs;
const words = (text: string) =>
	text.toLowerCase().match(/[\p{L}\p{N}]+(?:['’][\p{L}]+)?/gu) ?? [];
interface Fragment extends TranscriptSegment {
	source: TranscriptSegment;
	offset: number;
}
export function meaningful(text: string): boolean {
	return words(text).some((word) => !FILLER.has(word));
}
// Classification views only: never use these strings as card wording or source offsets.
const LEAD_IN = /^(?:I mean|so|well|okay|ok|right|now|please|um|uh|erm|er|hmm|mm|and|but|also)[,.:]?\s+/i;
function intentText(text: string): string {
    let core = text.trim().replace(SWITCH, '').replace(/^[,:.\s]+/, '');
    for (let i = 0; i < 6; i++) {
        const next = core.replace(LEAD_IN, '');
        if (next === core) break;
        core = next;
    }
    return core;
}
function directQuestion(text: string): boolean {
    if (/^(?:why|how|when|where|what|who|which)\?$/i.test(text)) return true;
    // Temporal/location clauses ("and when the service recovers, I ...") need inversion.
    if (/^(?:when|where)\b/i.test(text) && !/^(?:when|where)(?:\s+(?:exactly|roughly|approximately))?\s+(?:is|are|was|were|has|have|had|can|could|will|would|should|must|do|does|did)\b/i.test(text)) return false;
    // These are content clauses/exclamations, not a direct WH request.
    if (/^(?:(?:what|which|who|where|when|why|how)\s+(?:I|we|he|she|they|you|it|this|that)\b|what\s+(?:a|an)\b)/i.test(text)) return false;
    return REQUEST.test(text) || INVERTED.test(text) ||
        (/[?]["'’”]*$/.test(text) && /^(?:is|are|was|were|has|have|had|can|could|will|would|should|must|do|does|did)\s+\S+/i.test(text));
}
function topicalQuestion(text: string): string | undefined {
    const core = intentText(text);
    const validHead = (head: string) => {
        const count = words(head).length;
        return count > 0 && count <= 10 && meaningful(head) && !directQuestion(head) &&
            !/[?!."“”]/.test(head) &&
            !/\b(?:I|we|you|he|she|they|said|says|say|asked|asks|asking|told|reported|quoted|quote|question|answer|phrase|wonder|wondered|wondering|remember|remembered|know|knew|think|thought)\b/i.test(head);
    };
    // Nominal topics have an explicit separator; never scan arbitrary answer text for a question.
    for (const separator of core.slice(0, 160).matchAll(/[,;:—–]|\s-\s/g)) {
        const head = core.slice(0, separator.index).trim();
        const tail = intentText(core.slice(separator.index! + separator[0].length));
        if (validHead(head) && directQuestion(tail)) return tail;
    }
    // ASR sometimes omits the comma in a spoken restart: "the price is is that ...".
    const restart = /\b(is|are|was|were|has|have|had|can|could|will|would|should|must|do|does|did)\s+\1\b/i.exec(core.slice(0, 160));
    if (restart) {
        const split = restart.index + restart[1].length;
        const tail = core.slice(split).trimStart();
        if (validHead(core.slice(0, split)) && INVERTED.test(tail)) return tail;
    }
    return undefined;
}
export function questionLike(text: string): boolean {
    const core = intentText(text);
    return meaningful(core) && (directQuestion(core) || topicalQuestion(core) !== undefined);
}
export function complete(text: string): boolean {
	const core = intentText(text);
    const cleaned = topicalQuestion(core) ?? core;
	if (/^(?:why|how|when|where|what|who|which)\?$/i.test(cleaned)) return true;
	if (
		!meaningful(cleaned) ||
		ELLIPSIS_END.test(cleaned) ||
		UNFINISHED.test(cleaned) ||
		BARE_REQUEST.test(cleaned)
	)
		return false;
	if (
		!/[?]["'’”]*$/.test(cleaned) &&
		/\b(?:you|we|they|he|she|it|use|using|must|should|will|would|can|could)\s*$/i.test(
			cleaned,
		)
	)
		return false;
	// Stranded prepositions are valid in complete questions ("What music do you listen to?").
	if (
		/\b(?:to|of|about|with|without)\s*[.!?"'’”]*$/i.test(cleaned) &&
		!cleaned.endsWith("?")
	)
		return false;
	return /[.!?]["'’”]*$/.test(cleaned) || words(cleaned).length >= 3;
}
function terminated(text: string): boolean {
	return /[.!?]["'’”]*$/.test(text.trim()) && !ELLIPSIS_END.test(text.trim());
}

/** Select clauses without inventing word-level audio times. Every slice retains its full original source. */
export function clauses(source: TranscriptSegment): Fragment[] {
	const text = source.text;
	const result: Fragment[] = [];
	let start = 0;
	const add = (end: number) => {
		const raw = text.slice(start, end),
			offset = start + raw.length - raw.trimStart().length;
		if (raw.trim())
			result.push({
				...source,
				id: `${source.id}@${offset}`,
				text: raw.trim(),
				source: cloneSegment(source),
				offset,
			});
		start = end;
	};
	for (let i = 0; i < text.length; i++) {
		if (!/[.!?]/.test(text[i])) continue;
		if (text[i] === ".") {
			if (text[i + 1] === "." || text[i - 1] === ".") continue;
			if (/\d/.test(text[i - 1] ?? "") && /\d/.test(text[i + 1] ?? ""))
				continue;
			if (
				/(?:\b(?:Mr|Mrs|Ms|Dr|Prof|vs|etc)|\be\.g|\bi\.e)$/i.test(
					text.slice(start, i),
				)
			)
				continue;
			if (
				/[A-Za-z]\.[A-Za-z]$/.test(text.slice(start, i)) ||
				(/^[A-Z]$/.test(text.slice(start, i).trim()) &&
					/[A-Z]\./.test(text.slice(i + 1).trimStart()))
			)
				continue;
			if (
				/[A-Za-z]/.test(text[i - 1] ?? "") &&
				/[A-Za-z]\./.test(text.slice(i + 1, i + 3))
			)
				continue;
		}
		let end = i + 1;
		while (end < text.length && /[?!"'’”]/.test(text[end])) end++;
		if (end < text.length && !/\s/.test(text[end])) continue;
		add(end);
		i = end - 1;
	}
	add(text.length);
	return result;
}
function cloneCard(card: QuestionCard): QuestionCard {
	return {
		...card,
		promptContext: card.promptContext ? { ...card.promptContext } : undefined,
		warnings: [...card.warnings],
		sourceSlices: card.sourceSlices.map((slice) => ({ ...slice })),
		sourceSegments: card.sourceSegments.map(cloneSegment),
	};
}

/** Pure audio-clock state machine. No timers, model calls, or asynchronous card writes. */
export class QuestionTurns {
	private active = false;
	private generation = 0;
	private sequence = 0;
	private cards: QuestionCard[] = [];
	private candidate?: Candidate;
	private promptAnchor?: QuestionCard;
	private followUp?: { id: string; anchorCardId: string; candidate: Candidate; visible: boolean; boundary: boolean; expiresAtMs: number };
	private reviewSequence = 0;
	private acceptedReview?: { id: string; cardId: string };
	private closedThroughMs = -1;
	private drafts: TranscriptSegment[] = [];
	private pendingClause: Fragment[] = [];
	private pendingOverflow = false;
	private pendingUpdatedAtMs = 0;
	private finals: Pick<TranscriptSegment, "id" | "startMs" | "endMs">[] = [];
	private sealed: Candidate[] = [];
	private audioMs = 0;
	private lastActiveMs = 0;
	private clockKnown = false;
	private stalled = false;

	private phase: QuestionSnapshot["phase"] = "idle";
	private message = "Enable live transcription to capture questions.";
	private pauseMs = 1000;
	constructor(private readonly activityThreshold = 0.0006) {}

	reset(generation: number, enabled: boolean): void {
		this.active = enabled;
		this.generation = generation;
		this.sequence = 0;
		this.cards = [];
		this.candidate = undefined;
		this.promptAnchor = undefined;
		this.followUp = undefined;
		this.reviewSequence = 0;
		this.acceptedReview = undefined;
		this.closedThroughMs = -1;
		this.drafts = [];
		this.pendingClause = [];
		this.pendingOverflow = false;
		this.pendingUpdatedAtMs = 0;
		this.finals = [];
		this.sealed = [];
		this.audioMs = 0;
		this.lastActiveMs = 0;
		this.clockKnown = false;
		this.stalled = false;

		this.phase = enabled ? "collecting" : "idle";
		this.message = enabled
			? "Waiting for a spoken question."
			: "Enable live transcription to capture questions.";
	}
	setPause(milliseconds: number): void {
		if (
			!Number.isInteger(milliseconds) ||
			milliseconds < 600 ||
			milliseconds > 2500
		)
			throw new Error("Pause must be between 600 and 2500 milliseconds.");
		this.pauseMs = milliseconds;
		this.evaluate();
	}
	stop(unavailable = false): void {
		unavailable ||= this.phase === "unavailable";
		this.active = false;
		this.phase = unavailable ? "unavailable" : "stopped";
		this.message = unavailable
			? "Question detection paused because transcription or audio failed. Existing cards are preserved."
			: "Question capture is stopped. Existing cards are unchanged.";
	}
	observeAudio(timeMs: number, rms: number, stalled = false): void {
		if (!this.active) return;
		if (
			!Number.isFinite(timeMs) ||
			timeMs < this.audioMs ||
			!Number.isFinite(rms) ||
			rms < 0
		)
			throw new Error("Invalid question audio clock.");
		this.audioMs = timeMs;
		this.clockKnown = true;
		this.stalled = stalled;
		if (!stalled && rms >= this.activityThreshold)
			this.lastActiveMs = timeMs;
		this.evaluate();
	}
	observeSegment(part: TranscriptSegment): void {
		if (!this.active || part.endMs <= this.closedThroughMs) return;
		if (this.finals.some((old) => old.id === part.id || overlap(old, part)))
			return;
		const replacingDraft = this.candidate?.cardId
			? this.candidate.parts.find(
					(old) => !old.final && overlap(old, part),
				)
			: undefined;
		const finalClauses = part.final ? clauses(part) : [];
		const prefix = replacingDraft
			? words(replacingDraft.text).slice(0, 3).join(" ")
			: "";
		let restoreAt =
			replacingDraft && part.final
				? finalClauses.findIndex(
						(fragment) => fragment.offset === replacingDraft.offset,
					)
				: -1;
		if (restoreAt < 0 && replacingDraft && part.final) {
			restoreAt =
				finalClauses
					.map((fragment, index) => ({ fragment, index }))
					.filter(
						({ fragment }) =>
							prefix &&
							words(fragment.text).slice(0, 3).join(" ") ===
								prefix,
					)
					.sort(
						(a, b) =>
							Math.abs(
								a.fragment.offset - replacingDraft.offset,
							) -
							Math.abs(b.fragment.offset - replacingDraft.offset),
					)[0]?.index ?? -1;
		}
		this.drafts = this.drafts.filter(
			(old) => old.id !== part.id && !overlap(old, part),
		);
		if (this.candidate) {
			const before = this.candidate.parts.length;
			this.candidate.parts = this.candidate.parts.filter(
				(old) =>
					old.final ||
					(!overlap(old, part) && old.source.id !== part.id),
			);
			if (before !== this.candidate.parts.length)
				this.candidate.dirty = true;
		}
		if (!part.final) {
			if (part.text.trim()) this.drafts.push({ ...part });
			this.drafts.sort((a, b) => a.startMs - b.startMs);
			while (
				this.drafts.length > 200 ||
				this.drafts.reduce((n, p) => n + p.text.length, 0) > 16000
			)
				this.drafts.shift();
			// An answer draft cannot hold an already finalized question hostage.
			const first = clauses(part)[0];
			if (
				first &&
				this.candidate &&
				this.pendingClause.length === 0 &&
				this.questionComplete(this.candidate) &&
				!questionLike(first.text) &&
				!this.isContinuation(first, this.candidate) &&
				(ANSWER.test(first.text) ||
					terminated(first.text) ||
					words(first.text).length >= 3)
			)
				this.closeQuestion();
		} else {
			this.finals.push({
				id: part.id,
				startMs: part.startMs,
				endMs: part.endMs,
			});
			if (this.finals.length > 200) this.finals.shift();
			// A manual card may select a later question from one broad interim result.
			// Process preceding clauses normally without overwriting that selected card's identity.
			const suspended =
				replacingDraft && !this.candidate?.parts.length
					? this.candidate
					: undefined;
			if (suspended) this.candidate = undefined;
			for (let index = 0; index < finalClauses.length; index++) {
				if (suspended && index === restoreAt) {
					if (this.candidate) this.closeQuestion();
					this.candidate = suspended;
				}
				this.queueClause(finalClauses[index]);
			}
		}
		this.evaluate();
	}
	private flushClause(): void {
		if (!this.pendingClause.length || this.pendingOverflow) return;
		const parts = this.pendingClause;
		this.pendingClause = [];
		const fragment = {
			...parts[0],
			text: parts.map((p) => p.text).join(" "),
			endMs: this.endParts(parts),
		};
		this.acceptClause(fragment, parts);
	}
	private queueClause(fragment: Fragment): void {
		if (this.pendingOverflow) return;
		if (this.pendingClause.length && (ANSWER.test(intentText(fragment.text)) || questionLike(fragment.text))) {
			const pending = this.pendingFragment();
			if (pending && this.reviewAnchorFor(pending)) this.flushClause();
		}
		const parts = [...this.pendingClause, fragment];
		if (
			parts.length > 200 ||
			parts.reduce((n, p) => n + p.text.length, 0) > 16000 ||
			[
				...new Map(
					parts.map((p) => [p.source.id, p.source.text.length]),
				).values(),
			].reduce((n, c) => n + c, 0) > 64000 ||
			this.endParts(parts) - parts[0].startMs > 180000
		) {
			this.pendingOverflow = true;
			return;
		}
		this.pendingClause = parts;
		this.pendingUpdatedAtMs = this.audioMs;
		if (terminated(fragment.text) || ELLIPSIS_END.test(fragment.text))
			this.flushClause();
	}
	private acceptClause(
		fragment: Fragment,
		parts: Fragment[] = [fragment],
	): void {
		let current = this.candidate;
		const core = intentText(fragment.text);
		if (SWITCH.test(fragment.text.trim()) || questionLike(fragment.text)) this.followUp = undefined;
		if (this.followUp && meaningful(fragment.text)) {
			const repair = /^(?:I mean|sorry|rather|actually|that is)\b/i.test(fragment.text.trim());
			if (!this.followUp.boundary && fragment.startMs - this.end(this.followUp.candidate) <= 3000 &&
				(repair || !ANSWER.test(core))) this.followUp = undefined;
			else if (ANSWER.test(core)) this.followUp.boundary = true;
		}
		if (current?.reviewOnly && meaningful(fragment.text)) {
			this.beginNext(this.end(current)); current = undefined;
		}
		const reviewAnchor = this.reviewAnchorFor(fragment);
		if (SWITCH.test(fragment.text.trim())) this.promptAnchor = undefined;
		const promptContext = this.contextFor(fragment);
		if (promptContext) this.promptAnchor = undefined;
		if (!meaningful(fragment.text)) {
			if (current && this.questionComplete(current)) this.closeQuestion();
			return;
		}
		const asks = !!promptContext || !!reviewAnchor || questionLike(fragment.text);
		if (current?.parts.length) {
			const currentAsks = !!current.promptContext || questionLike(this.text(current));
			const related =
				currentAsks && !promptContext && !reviewAnchor && this.isContinuation(fragment, current);
			if (asks && !related) {
				if (currentAsks && complete(this.text(current)))
					this.closeQuestion();
				else this.beginNext(this.end(current));
			} else if (
				!asks &&
				currentAsks &&
				!related &&
				ANSWER.test(fragment.text) &&
				!complete(this.text(current))
			) {
				// A response cannot supply the missing words of an abandoned request.
				this.beginNext(this.end(current));
			} else if (
				!asks &&
				currentAsks &&
				!related &&
				this.questionComplete(current)
			) {
				// A completed question followed by a statement is a semantic boundary, even without silence.
				this.closeQuestion();
			} else if (
				!asks &&
				!currentAsks &&
				terminated(this.text(current))
			) {
				this.beginNext(this.end(current));
			}
		}
		// Closing the previous question above may have armed it. A topic switch,
		// a new direct request or a consumed contextual prompt must disarm it again.
		if (promptContext || reviewAnchor || SWITCH.test(fragment.text.trim()) || questionLike(fragment.text))
			this.promptAnchor = undefined;
		if (!this.candidate)
			this.candidate = { parts: [], dirty: true, overflow: false, promptContext, reviewOnly: !!reviewAnchor };
		const candidate = this.candidate;
		if (candidate.overflow) return;
		const revised = [...candidate.parts, ...parts];
		if (
			revised.length > 200 ||
			revised.reduce((n, p) => n + p.text.length, 0) > 16000 ||
			[
				...new Map(
					revised.map((part) => [
						part.source.id,
						part.source.text.length,
					]),
				).values(),
			].reduce((n, length) => n + length, 0) > 64000 ||
			this.endParts(revised) - revised[0].startMs > 180000
		) {
			candidate.overflow = true;
			candidate.dirty = true;
			return;
		}
		candidate.parts = revised;
		candidate.dirty = true;
		if (reviewAnchor) this.followUp = {
			id: `review:${this.generation}:${++this.reviewSequence}`, anchorCardId: reviewAnchor.id,
			candidate, visible: false, boundary: false,
			expiresAtMs: Math.max(this.audioMs, this.end(candidate)) + FOLLOW_UP_REVIEW_MS,
		};
	}
	private orderedAnchor(fragment: Fragment): QuestionCard | undefined {
		const anchor = this.promptAnchor;
		if (!anchor || SWITCH.test(fragment.text.trim())) return undefined;
		const last = anchor.sourceSlices.at(-1);
		const ordered = last?.sourceId === fragment.source.id
			? last.endOffset <= fragment.offset && fragment.source.endMs - fragment.source.startMs <= PROMPT_CONTEXT_MS
			: fragment.startMs >= anchor.endMs && fragment.startMs - anchor.endMs <= PROMPT_CONTEXT_MS;
		return ordered ? anchor : undefined;
	}
	private contextFor(fragment: Fragment): PromptContext | undefined {
		const anchor = this.orderedAnchor(fragment), kind = contextPromptKind(intentText(fragment.text));
		return anchor && kind ? { anchorCardId: anchor.id, kind } : undefined;
	}
	private reviewAnchorFor(fragment: Fragment): QuestionCard | undefined {
		return fragment.final && followUpReviewShape(intentText(fragment.text)) ? this.orderedAnchor(fragment) : undefined;
	}
	private pendingFragment(): Fragment | undefined {
		const parts = this.pendingClause;
		return parts.length ? { ...parts[0], text: parts.map(p => p.text).join(" "), endMs: this.endParts(parts) } : undefined;
	}
	private evaluateFollowUp(): void {
		const review = this.followUp;
		if (!review) return;
		if (this.audioMs > review.expiresAtMs) { this.followUp = undefined; return; }
		if (this.clockKnown && !this.stalled && (review.boundary ||
			this.audioMs - Math.max(this.lastActiveMs, this.end(review.candidate)) >= Math.max(1800, this.pauseMs)))
			review.visible = true;
	}
	private followUpSnapshot(): FollowUpReview | undefined {
		const review = this.followUp;
		if (!review?.visible) return undefined;
		return { id: review.id, anchorCardId: review.anchorCardId,
			text: this.text(review.candidate), startMs: review.candidate.parts[0].startMs, endMs: this.end(review.candidate),
			reason: "Question punctuation is missing. This may be a follow-up or an unfinished statement. Check before capturing.",
			sourceSegments: [...new Map(review.candidate.parts.map(p => [p.source.id, cloneSegment(p.source)])).values()],
			sourceSlices: review.candidate.parts.map(p => ({ sourceId: p.source.id, startOffset: p.offset, endOffset: p.offset + p.text.length })),
		};
	}
	captureFollowUpReview(id: unknown): QuestionCard | undefined {
		if (!this.active) throw Error("Start live transcription before capturing a follow-up.");
		if (typeof id !== "string" || id.length > 120) throw Error("Invalid follow-up review ID.");
		if (id === this.acceptedReview?.id) {
			const accepted = this.cards.find(c => c.id === this.acceptedReview!.cardId);
			if (!accepted) throw Error("This possible follow-up is no longer available.");
			return cloneCard(accepted);
		}
		const review = this.followUp;
		if (!review?.visible || review.id !== id) throw Error("This possible follow-up is no longer available.");
		return this.acceptFollowUp(review);
	}
	private acceptFollowUp(review: NonNullable<QuestionTurns["followUp"]>): QuestionCard | undefined {
		const card = this.commit("manual", review.candidate);
		this.followUp = undefined;
		if (card) this.acceptedReview = { id: review.id, cardId: card.id };
		if (this.candidate === review.candidate) this.beginNext(this.end(review.candidate));
		return card ? cloneCard(card) : undefined;
	}
	dismissFollowUpReview(id: unknown): void {
		if (!this.active || typeof id !== "string" || this.followUp?.id !== id || !this.followUp.visible)
			throw Error("This possible follow-up is no longer available.");
		this.followUp = undefined;
	}
	private questionComplete(candidate: Candidate): boolean {
		return (
			!candidate.reviewOnly && candidate.parts.length > 0 &&
			candidate.parts.every((p) => p.final) &&
			(!!candidate.promptContext || questionLike(this.text(candidate))) &&
			complete(this.text(candidate)) &&
			!candidate.overflow
		);
	}
	private closeQuestion(): void {
		const candidate = this.candidate;
		if (!candidate) return;
		if (this.questionComplete(candidate) && candidate.dirty) {
			if (this.stalled) {
				this.sealed.push(candidate);
				if (this.sealed.length > 50) this.sealed.shift();
			} else this.commit("automatic", candidate);
		}
		this.beginNext(this.end(candidate));
	}
	private view(): Candidate | undefined {
		const candidate = this.candidate;
		const drafts = [...this.pendingClause, ...this.drafts.flatMap(clauses)];
		if (!drafts.length) return candidate;
		// Manual capture selects a question from an interim batch, not its trailing answers.
		let selected: Fragment[] = [];
		let answerSeen = false;
		for (const fragment of drafts) {
			const context: Candidate = {
				parts: selected,
				dirty: true,
				overflow: false,
			};
			if (questionLike(fragment.text)) {
				selected =
					selected.length &&
					!answerSeen &&
					this.isContinuation(fragment, context)
						? [...selected, fragment]
						: [fragment];
				answerSeen = false;
			} else if (
				selected.length &&
				!answerSeen &&
				this.isContinuation(fragment, context)
			)
				selected.push(fragment);
			else if (selected.length && complete(this.text(context)))
				answerSeen = true;
		}
		const chosen = selected.length ? selected : drafts;
		const finals = candidate?.parts.filter((p) => p.final) ?? [];
		let base = candidate;
		if (finals.length) {
			const context = { ...candidate!, parts: finals };
			if (
				!questionLike(this.text(context)) &&
				questionLike(chosen[0].text)
			)
				base = undefined;
			else if (
				questionLike(this.text(context)) &&
				!this.isContinuation(chosen[0], context)
			) {
				if (questionLike(chosen[0].text)) base = undefined;
				else return context;
			}
		}
		const parts = [
			...(base?.parts.filter((p) => p.final) ?? []),
			...chosen,
		];
		const bounded: Fragment[] = [];
		let length = 0;
		let originalLength = 0;
		const sourceIDs = new Set<string>();
		for (const part of parts) {
			if (
				bounded.length === 200 ||
				length + part.text.length > 16000 ||
				originalLength +
					(sourceIDs.has(part.source.id)
						? 0
						: part.source.text.length) >
					64000 ||
				(bounded.length > 0 && part.endMs - bounded[0].startMs > 180000)
			)
				break;
			bounded.push(part);
			length += part.text.length;
			if (!sourceIDs.has(part.source.id)) {
				sourceIDs.add(part.source.id);
				originalLength += part.source.text.length;
			}
		}
		return {
			...base,
			parts: bounded,
			dirty: true,
			overflow:
				!!base?.overflow ||
				this.pendingOverflow ||
				bounded.length !== parts.length,
		};
	}
	captureNow(): QuestionCard | undefined {
		if (!this.active)
			throw new Error(
				"Start live transcription before capturing a question.",
			);
		if (this.followUp && this.candidate === this.followUp.candidate) return this.acceptFollowUp(this.followUp);
		const view = this.view();
		if (!view || !meaningful(this.text(view))) return undefined;
		const old = view.cardId
			? this.cards.find((card) => card.id === view.cardId)
			: undefined;
		if (
			old &&
			this.text(view) === old.text &&
			view.parts.every((p) => p.final) ===
				old.sourceSegments.every((p) => p.final) &&
			!this.candidate?.dirty
		)
			return cloneCard(old);
		this.pendingClause = [];
		this.pendingOverflow = false;
		this.candidate = view;
		const card = this.commit("manual", view);
		return card ? cloneCard(card) : undefined;
	}
	snapshot(): QuestionSnapshot {
		const view = this.view();
		const existing = view?.cardId
			? this.cards.find((c) => c.id === view.cardId)
			: undefined;
		const changed =
			!!view &&
			(!existing ||
				this.text(view) !== existing.text ||
				!!this.candidate?.dirty);
		return {
			followUpReview: this.followUpSnapshot(),
			canCaptureFollowUp: this.active && !!this.followUp?.visible,
			phase: this.phase,
			message: this.message,
			cards: this.cards.map(cloneCard),
			pauseMs: this.pauseMs,
			canCapture:
				this.active && !!view && meaningful(this.text(view)) && changed,
			updatingCurrent:
				this.active &&
				!!this.candidate?.cardId &&
				(this.candidate.dirty || (changed && !!this.drafts.length)),
		};
	}
	private beginNext(endMs: number): void {
		this.closedThroughMs = Math.max(this.closedThroughMs, endMs);
		this.candidate = undefined;
	}
	private text(candidate: Candidate): string {
		return candidate.parts
			.map((part) => part.text.trim())
			.filter(Boolean)
			.join(" ");
	}
	private endParts(parts: TranscriptSegment[]): number {
		return Math.max(0, ...parts.map((part) => part.endMs));
	}
	private end(candidate: Candidate): number {
		return this.endParts(candidate.parts);
	}
	private isContinuation(part: Fragment, current: Candidate): boolean {
		if (current.promptContext || current.reviewOnly) return false;
		const raw = part.text.trim();
        const text = intentText(raw);
		if (part.startMs - this.end(current) > 5000 || SWITCH.test(raw))
			return false;
		if (topicalQuestion(text) !== undefined) return false;
        if (CONSTRAINT.test(text)) return true;
		if (ANSWER.test(text)) return false;
		if (!terminated(this.text(current)) && !questionLike(text)) return true;
		if (
			!complete(this.text(current)) &&
			!questionLike(text)
		)
			return true;
		return (
			(CONTINUATION.test(raw) && questionLike(text)) ||
            CONTINUATION.test(text) ||
			(questionLike(text) && REFERENTIAL.test(text))
		);
	}
	private evaluate(): void {
		if (!this.active) return;
		this.evaluateFollowUp();
		if (this.pendingOverflow) {
			this.phase = "incomplete";
			this.message =
				"This turn exceeded the question buffer. Capture available wording manually or start a new session; it is incomplete.";
			return;
		}
		if (
			this.pendingClause.length &&
			this.audioMs - this.pendingUpdatedAtMs >= 200 &&
			this.clockKnown &&
			!this.stalled &&
			this.audioMs -
				Math.max(
					this.lastActiveMs,
					this.endParts(this.pendingClause),
				) >=
				this.pauseMs
		) {
			if (complete(this.pendingClause.map((part) => part.text).join(" ")) || this.reviewAnchorFor(this.pendingFragment()!))
				this.flushClause();
			else {
				this.phase = "incomplete";
				this.message =
					"The finalized clause is still unfinished. Waiting for its continuation; manual capture remains available.";
				return;
			}
		}
		this.evaluateFollowUp();
		if (!this.stalled && this.sealed.length) {
			for (const candidate of this.sealed)
				this.commit("automatic", candidate);
			this.sealed = [];
		}
		const candidate = this.candidate;
		if (!candidate || !candidate.parts.length) {
			this.phase = this.drafts.length ? "waiting-final" : "collecting";
			this.message = this.drafts.length
				? "Waiting for stable transcript wording; existing cards stay visible."
				: "Waiting for a spoken question.";
			return;
		}
		if (
			!candidate.dirty &&
			!this.drafts.length &&
			!this.pendingClause.length
		) {
			this.phase = "ready";
			return;
		}
		if (candidate.overflow) {
			this.phase = "incomplete";
			this.message =
				"This turn exceeded the question buffer. Capture available wording manually or start a new session; it is incomplete.";
			return;
		}
		const text = this.text(candidate);
		if (!this.clockKnown || this.stalled) {
			this.phase = "waiting-pause";
			this.message =
				"Waiting for a healthy audio clock. Manual capture remains available.";
			return;
		}
		const silence =
			this.audioMs - Math.max(this.lastActiveMs, this.end(candidate));
		if (silence < this.pauseMs) {
			this.phase = "waiting-pause";
			this.message = "Collecting the question and waiting for a pause…";
			return;
		}
		if (!meaningful(text)) {
			this.beginNext(this.end(candidate));
			this.phase = "collecting";
			this.message = "Waiting for a spoken question.";
			return;
		}
		if (
			candidate.parts.some((part) => !part.final) ||
			this.drafts.length > 0 ||
			this.pendingClause.length > 0
		) {
			this.phase = "waiting-final";
			this.message =
				"A pause was detected; waiting for stable transcript wording. You can capture the tentative text now.";
			return;
		}
		if (candidate.reviewOnly || (!candidate.promptContext && !questionLike(text))) {
			this.phase = "incomplete";
			this.message =
				"No clear question detected. Manual capture can be used for ambiguous wording.";
			return;
		}
		if (!complete(text)) {
			this.phase = "incomplete";
			this.message =
				"The wording appears unfinished. Waiting for a continuation, or capture it manually.";
			return;
		}
		const threshold = /[.!?]["'’”]*$/.test(text)
			? this.pauseMs
			: Math.max(1800, this.pauseMs);
		if (silence < threshold) {
			this.phase = "waiting-pause";
			this.message =
				"Waiting a little longer for an unpunctuated question…";
			return;
		}
		if (candidate.dirty) this.commit("automatic", candidate);
	}
	private commit(
		capturedBy: QuestionCard["capturedBy"],
		candidate = this.candidate,
	): QuestionCard | undefined {
		if (!candidate || !meaningful(this.text(candidate))) return undefined;
		if (!candidate.dirty && candidate.cardId)
			return this.cards.find((card) => card.id === candidate.cardId);
		if (capturedBy === "manual") candidate.manualOrigin = true;
		const warnings: string[] = [];
		if (candidate.reviewOnly) warnings.push(FOLLOW_UP_REVIEW_WARNING);
		if (candidate.promptContext) warnings.push(CONTEXT_WARNING);
		if (candidate.parts.some((part) => !part.final))
			warnings.push("Contains tentative transcript wording.");
		if (!complete(this.text(candidate)))
			warnings.push("The wording may be unfinished.");
		if (candidate.overflow)
			warnings.push(
				"Turn exceeded the buffer; available wording is incomplete.",
			);
		if (!candidate.promptContext && !questionLike(this.text(candidate)))
			warnings.push("Captured manually; question intent is uncertain.");
		if (this.stalled) warnings.push("Audio timing was interrupted.");
		const existing = candidate.cardId
			? this.cards.find((card) => card.id === candidate.cardId)
			: undefined;
		const card: QuestionCard = {
			promptContext: candidate.promptContext ? { ...candidate.promptContext } : undefined,
			id: candidate.cardId ?? `${this.generation}:${++this.sequence}`,
			revision: existing ? existing.revision + 1 : 1,
			text: this.text(candidate),
			sourceSegments: [
				...new Map(
					candidate.parts.map((part) => [
						part.source.id,
						cloneSegment(part.source),
					]),
				).values(),
			],
			sourceSlices: candidate.parts.map((part) => ({
				sourceId: part.source.id,
				startOffset: part.offset,
				endOffset: part.offset + part.text.length,
			})),
			startMs: candidate.parts[0].startMs,
			endMs: this.end(candidate),
			status: warnings.length ? "provisional" : "ready",
			capturedBy,
			warnings,
		};
		const review = reviewRecognition(
			card.text,
			card.sourceSegments,
			card.sourceSlices,
		);
		card.warnings.push(...review.warnings);
		if (review.warnings.length) card.status = "provisional";
		if (existing) this.cards[this.cards.indexOf(existing)] = card;
		else this.cards.push(card);
		this.cards.sort(
			(a, b) =>
				a.startMs - b.startMs ||
				(a.sourceSlices[0]?.startOffset ?? 0) -
					(b.sourceSlices[0]?.startOffset ?? 0),
		);
		if (this.cards.length > 50) this.cards.shift();
		// Only a direct automatic finalized question arms context; manual/contextual cards do not chain.
		this.promptAnchor = capturedBy === "automatic" && !candidate.manualOrigin && !candidate.promptContext &&
			this.questionComplete(candidate) ? cloneCard(card) : undefined;
		candidate.cardId = card.id;
		candidate.dirty = false;
		this.phase = "ready";
		this.message =
			card.status === "provisional"
				? "Question captured with uncertainty. Check the original wording."
				: "Question card ready. Turn boundaries are estimated; the original wording is preserved.";
		return card;
	}
}
