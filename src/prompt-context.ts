/** Bounded shapes only. Context eligibility and lifecycle belong to QuestionTurns. */
export type ContextPromptKind = "elliptical" | "declarative";
export const PROMPT_CONTEXT_MS = 15000;
export const CONTEXT_WARNING =
	"Context suggests a follow-up prompt; question intent is uncertain. Check the original wording.";

export function contextPromptKind(core: string): ContextPromptKind | undefined {
	// A pause or a generated full stop cannot replace explicit question evidence.
	if (!core.endsWith("?") || /[.!;:"“”…]|\?./.test(core)) return undefined;
	const body = core.slice(0, -1).trim();
	if (/^(?:your (?:role|responsibilities|contribution|approach|reasoning|experience|background)|the (?:outcome|result|trade[- ]?offs?|alternatives))(?: (?:is|was|are|were))?$/i.test(body))
		return "elliptical";
	const tokens = body.match(/[\p{L}\p{N}]+(?:['’][\p{L}]+)?/gu) ?? [];
	if (tokens.length < 4 || tokens.length > 40) return undefined;
	if (!/^you(?:['’](?:re|ve|d))?\s+(?:are|were|have|had|did|can|could|will|would|used|built|worked|led|chose|prefer|think|believe|want|need)\b/i.test(body)) return undefined;
	if (/\b(?:said|asked|quoted|quote|wondered|if|whether)\b/i.test(body)) return undefined;
	if (/\b(?:and|or|but|because|the|a|an|your|to|of|about|with|without|is|was|are|were|have|had|can|could|will|would|should|must)\s*$/i.test(body)) return undefined;
	return "declarative";
}

export const FOLLOW_UP_REVIEW_MS = 30000;
export const FOLLOW_UP_REVIEW_WARNING =
	"Captured from a possible follow-up. Missing question punctuation leaves intent uncertain; check the original wording.";

/** Review-only shapes: never use this result to publish an automatic question card. */
export function followUpReviewShape(core: string): boolean {
	if (/[?!;:"“”…]/.test(core) || /\.{2,}/.test(core)) return false;
	const body = core.replace(/\.$/, "").trim();
	if (/[.,]/.test(body)) return false;
	return /^(?:your (?:role|responsibilities|contribution|approach|reasoning|experience|background)|the (?:outcome|result|trade[- ]?offs?|alternatives))(?: (?:is|was|are|were))?$/i.test(body) ||
		/^you(?:['’]re| are| were) from$/i.test(body);
}
