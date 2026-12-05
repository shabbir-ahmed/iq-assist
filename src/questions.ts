import type { TranscriptSegment } from "./transcript";

export interface QuestionCard {
	id: string;
	revision: number;
	text: string;
	sourceSegments: TranscriptSegment[];
	startMs: number;
	endMs: number;
	status: "ready" | "provisional";
	capturedBy: "automatic" | "manual";
	warnings: string[];
}
export interface QuestionSnapshot {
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
	parts: TranscriptSegment[];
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
	/^(?:(?:so|well|okay|ok|right|now)[,.:]?\s+)*(?:what|why|when|where|who|which|how|can you|could you|would you|will you|do you|did you|have you|are you|is there|tell me|describe|explain|walk (?:me|us) through|compare|design|implement|write|show (?:me|us)|give (?:me|us)|discuss|outline|demonstrate|talk (?:me|us) through|talk about|estimate|suppose|imagine|consider)\b/i;
const REFERENTIAL =
	/\b(?:it|its|that|this|those|these|them|their|the (?:results?|approach|solution|incident|project|bottleneck|changes?|trade[ -]?offs?|outcome)|your (?:role|approach|solution|implementation|example))\b/i;
const UNFINISHED =
	/(?:\b(?:and|or|but|because|if|while|with|without|including|such as|for example|the|a|an|to|of|about|your|how|why|what)|[,;:\-–—…])\s*[.!?"'’”]*$/i;
const overlap = (a: TranscriptSegment, b: TranscriptSegment) =>
	a.startMs < b.endMs && b.startMs < a.endMs;
const words = (text: string) =>
	text.toLowerCase().match(/[\p{L}\p{N}]+(?:['’][\p{L}]+)?/gu) ?? [];
export function meaningful(text: string): boolean {
	return words(text).some((word) => !FILLER.has(word));
}
export function questionLike(text: string): boolean {
	return (
		meaningful(text) &&
		(text.includes("?") ||
			REQUEST.test(text.replace(SWITCH, "").replace(/^[,:.\s]+/, "")) ||
			/[.!]\s+(?:what|why|how|when|where|can you|could you|tell me|describe|explain)\b/i.test(
				text,
			))
	);
}
export function complete(text: string): boolean {
	if (/^(?:why|how|when|where|what|who|which)\?$/i.test(text.trim()))
		return true;
	return (
		meaningful(text) &&
		!UNFINISHED.test(text.trim()) &&
		(/[.!?]["'’”]*$/.test(text.trim()) || words(text).length >= 3)
	);
}
function cloneCard(card: QuestionCard): QuestionCard {
	return {
		...card,
		warnings: [...card.warnings],
		sourceSegments: card.sourceSegments.map((part) => ({ ...part })),
	};
}

/** Pure audio-clock state machine. No timers, model calls, or asynchronous card writes. */
export class QuestionTurns {
	private active = false;
	private generation = 0;
	private sequence = 0;
	private cards: QuestionCard[] = [];
	private candidate?: Candidate;
	private closedThroughMs = -1;
	private audioMs = 0;
	private lastActiveMs = 0;
	private clockKnown = false;
	private stalled = false;
	private quietStart?: number;
	private quietWindows: { start: number; end: number }[] = [];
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
		this.closedThroughMs = -1;
		this.audioMs = 0;
		this.lastActiveMs = 0;
		this.clockKnown = false;
		this.stalled = false;
		this.quietStart = undefined;
		this.quietWindows = [];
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
		if (stalled || rms >= this.activityThreshold) {
			if (this.quietStart !== undefined)
				this.quietWindows.push({
					start: this.quietStart,
					end: this.audioMs,
				});
			this.quietStart = undefined;
			if (this.quietWindows.length > 100) this.quietWindows.shift();
		} else if (this.quietStart === undefined)
			this.quietStart = this.clockKnown ? this.audioMs : timeMs;
		this.audioMs = timeMs;
		this.clockKnown = true;
		this.stalled = stalled;
		if (!stalled && rms >= this.activityThreshold)
			this.lastActiveMs = timeMs;
		this.evaluate();
	}
	observeSegment(part: TranscriptSegment): void {
		if (!this.active || part.endMs <= this.closedThroughMs) return;
		const incoming = { ...part };
		const current = this.candidate;
		if (current?.cardId && !current.dirty) {
			const end = this.end(current);
			const revisesDraft = current.parts.some(
				(old) =>
					!old.final &&
					(old.id === incoming.id || overlap(old, incoming)),
			);
			if (!revisesDraft && incoming.endMs <= end) return;
			if (!revisesDraft && !meaningful(incoming.text)) return;
			if (!revisesDraft && !this.isContinuation(incoming, current))
				this.beginNext(end);
		} else if (
			current?.parts.length &&
			incoming.startMs - this.end(current) >= this.pauseMs &&
			current.parts.every((p) => p.final) &&
			complete(this.text(current)) &&
			questionLike(this.text(current)) &&
			questionLike(incoming.text) &&
			!this.isContinuation(incoming, current)
		) {
			// Separate late ASR results using their actual audio ranges, not arrival order.
			if (
				this.clockKnown &&
				!this.stalled &&
				this.hasPause(this.end(current), incoming.startMs)
			)
				this.commit("automatic");
			this.beginNext(this.end(current));
		}
		if (
			this.candidate &&
			!this.candidate.cardId &&
			!questionLike(this.text(this.candidate)) &&
			questionLike(incoming.text) &&
			incoming.startMs - this.end(this.candidate) >= this.pauseMs
		)
			this.beginNext(this.end(this.candidate));
		if (!this.candidate)
			this.candidate = { parts: [], dirty: true, overflow: false };
		const candidate = this.candidate;
		if (candidate.overflow) return;
		if (
			candidate.parts.some(
				(old) =>
					old.final &&
					(old.id === incoming.id || overlap(old, incoming)),
			)
		)
			return;
		const revised = candidate.parts.filter(
			(old) =>
				old.final ||
				(old.id !== incoming.id && !overlap(old, incoming)),
		);
		if (incoming.text.trim()) revised.push(incoming);
		revised.sort((a, b) => a.startMs - b.startMs);
		const textLength = revised.reduce((sum, p) => sum + p.text.length, 0);
		if (
			revised.length > 200 ||
			textLength > 16000 ||
			(revised.length &&
				this.endParts(revised) - revised[0].startMs > 180000)
		) {
			candidate.overflow = true;
			candidate.dirty = true;
			this.phase = "incomplete";
			this.message =
				"This turn exceeded the question buffer. Capture available wording manually or start a new session; it is incomplete.";
			return;
		}
		candidate.parts = revised;
		candidate.dirty = true;
		this.evaluate();
	}
	captureNow(): QuestionCard | undefined {
		if (!this.active)
			throw new Error(
				"Start live transcription before capturing a question.",
			);
		const candidate = this.candidate;
		if (!candidate || !meaningful(this.text(candidate))) return undefined;
		if (!candidate.dirty && candidate.cardId) {
			const card = this.cards.find(
				(card) => card.id === candidate.cardId,
			);
			return card ? cloneCard(card) : undefined;
		}
		const card = this.commit("manual");
		return card ? cloneCard(card) : undefined;
	}
	snapshot(): QuestionSnapshot {
		return {
			phase: this.phase,
			message: this.message,
			cards: this.cards.map(cloneCard),
			pauseMs: this.pauseMs,
			canCapture:
				this.active &&
				!!this.candidate &&
				meaningful(this.text(this.candidate)) &&
				this.candidate.dirty,
			updatingCurrent:
				this.active && !!this.candidate?.cardId && this.candidate.dirty,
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
	private isContinuation(
		part: TranscriptSegment,
		current: Candidate,
	): boolean {
		if (
			part.startMs - this.end(current) > 5000 ||
			SWITCH.test(part.text.trim())
		)
			return false;
		if (!complete(this.text(current))) return true;
		const text = part.text.trim();
		return CONTINUATION.test(text) || REFERENTIAL.test(text);
	}
	private hasPause(startMs: number, endMs: number): boolean {
		const windows =
			this.quietStart === undefined
				? this.quietWindows
				: [
						...this.quietWindows,
						{ start: this.quietStart, end: this.audioMs },
					];
		return windows.some(
			(w) =>
				Math.min(w.end, endMs) - Math.max(w.start, startMs) >=
				this.pauseMs,
		);
	}
	private evaluate(): void {
		if (!this.active) return;
		const candidate = this.candidate;
		if (!candidate || !candidate.parts.length) {
			this.phase = "collecting";
			this.message = "Waiting for a spoken question.";
			return;
		}
		if (!candidate.dirty) {
			this.phase = "ready";
			return;
		}
		if (candidate.overflow) {
			this.phase = "incomplete";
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
		if (candidate.parts.some((part) => !part.final)) {
			this.phase = "waiting-final";
			this.message =
				"A pause was detected; waiting for stable transcript wording. You can capture the tentative text now.";
			return;
		}
		if (!questionLike(text)) {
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
		this.commit("automatic");
	}
	private commit(
		capturedBy: QuestionCard["capturedBy"],
	): QuestionCard | undefined {
		const candidate = this.candidate;
		if (!candidate || !meaningful(this.text(candidate))) return undefined;
		const warnings: string[] = [];
		if (candidate.parts.some((part) => !part.final))
			warnings.push("Contains tentative transcript wording.");
		if (!complete(this.text(candidate)))
			warnings.push("The wording may be unfinished.");
		if (candidate.overflow)
			warnings.push(
				"Turn exceeded the buffer; available wording is incomplete.",
			);
		if (!questionLike(this.text(candidate)))
			warnings.push("Captured manually; question intent is uncertain.");
		if (this.stalled) warnings.push("Audio timing was interrupted.");
		const existing = candidate.cardId
			? this.cards.find((card) => card.id === candidate.cardId)
			: undefined;
		const card: QuestionCard = {
			id: candidate.cardId ?? `${this.generation}:${++this.sequence}`,
			revision: existing ? existing.revision + 1 : 1,
			text: this.text(candidate),
			sourceSegments: candidate.parts.map((part) => ({ ...part })),
			startMs: candidate.parts[0].startMs,
			endMs: this.end(candidate),
			status: warnings.length ? "provisional" : "ready",
			capturedBy,
			warnings,
		};
		if (existing) this.cards[this.cards.indexOf(existing)] = card;
		else this.cards.push(card);
		if (this.cards.length > 50) this.cards.shift();
		candidate.cardId = card.id;
		candidate.dirty = false;
		this.phase = "ready";
		this.message =
			card.status === "provisional"
				? "Question captured with uncertainty. Check the original wording."
				: "Question card ready. Pause boundaries are estimated; the original wording is preserved.";
		return card;
	}
}
