import type { TranscriptSegment } from "./transcript";
export interface RecognitionMetadata {
	alternatives: string[];
	confidence: { startOffset: number; endOffset: number; value: number }[];
}
export function cloneRecognition(
	value: RecognitionMetadata,
): RecognitionMetadata {
	return {
		alternatives: [...value.alternatives],
		confidence: value.confidence.map((span) => ({ ...span })),
	};
}
export function parseRecognition(
	raw: unknown,
	text: string,
): RecognitionMetadata | undefined {
	if (raw === undefined) return undefined;
	if (!raw || typeof raw !== "object")
		throw Error("Invalid recognition metadata.");
	const { alternatives, confidence } = raw as Record<string, unknown>;
	if (
		!Array.isArray(alternatives) ||
		alternatives.length > 3 ||
		alternatives.some((v) => typeof v !== "string" || v.length > 2048) ||
		!Array.isArray(confidence) ||
		confidence.length > 128
	)
		throw Error("Invalid recognition metadata bounds.");
	const shift = text.length - text.trimStart().length,
		trimmed = text.trim();
	const spans = confidence
		.map((item) => {
			if (!item || typeof item !== "object")
				throw Error("Invalid recognition confidence.");
			const { startOffset, endOffset, value } = item as Record<
				string,
				unknown
			>;
			if (
				typeof startOffset !== "number" ||
				typeof endOffset !== "number" ||
				!Number.isInteger(startOffset) ||
				!Number.isInteger(endOffset) ||
				startOffset < 0 ||
				endOffset <= startOffset ||
				endOffset > text.length ||
				typeof value !== "number" ||
				!Number.isFinite(value) ||
				value < 0 ||
				value > 1
			)
				throw Error("Invalid recognition confidence.");
			return {
				startOffset: Math.max(0, startOffset - shift),
				endOffset: Math.min(trimmed.length, endOffset - shift),
				value,
			};
		})
		.filter((span) => span.endOffset > span.startOffset);
	return {
		alternatives: [
			...new Set(
				(alternatives as string[])
					.map((s) => s.trim())
					.filter((s) => s && s !== trimmed),
			),
		],
		confidence: spans,
	};
}
export interface SourceSlice {
	sourceId: string;
	startOffset: number;
	endOffset: number;
}
export function criticalSpans(text: string): { start: number; end: number }[] {
	const expression =
		/\b(?:at most|at least|no more than|no less than|do not|don['’]t|never|without|exactly|between|below|under|it most|it least|\d+(?:\.\d+)?\s*(?:%|[a-z]+)?|redis|postgresql|kubernetes|typescript|graphql)\b/gi;
	return [...text.matchAll(expression)].map((match) => ({
		start: match.index!,
		end: match.index! + match[0].length,
	}));
}
export function reviewRecognition(
	text: string,
	sources: TranscriptSegment[],
	slices: SourceSlice[],
): { warnings: string[]; critical: boolean } {
	const critical = criticalSpans(text),
		warnings: string[] = [],
		words: string[] = [];
	let position = 0,
		disagreement = false;
	const near = (start: number, end: number) =>
		critical.some(
			(span) => start <= span.end + 24 && end >= span.start - 24,
		);
	for (const slice of slices) {
		const source = sources.find((s) => s.id === slice.sourceId);
		if (!source) continue;
		for (const span of source.recognition?.confidence ?? []) {
			const start = Math.max(span.startOffset, slice.startOffset),
				end = Math.min(span.endOffset, slice.endOffset);
			if (
				end > start &&
				span.value < 0.65 &&
				near(
					position + start - slice.startOffset,
					position + end - slice.startOffset,
				)
			)
				words.push(source.text.slice(start, end).trim().slice(0, 48));
		}
		if (
			source.recognition?.alternatives.some(
				(a) =>
					a
						.toLowerCase()
						.replace(/[.,?!]/g, "")
						.trim() !==
					source.text
						.toLowerCase()
						.replace(/[.,?!]/g, "")
						.trim(),
			) &&
			near(position, position + slice.endOffset - slice.startOffset)
		)
			disagreement = true;
		position += slice.endOffset - slice.startOffset + 1;
	}
	if (words.length)
		warnings.push(
			`Low recognition confidence near critical wording: ${[
				...new Set(words),
			]
				.slice(0, 4)
				.map((word) => `“${word}”`)
				.join(", ")}. Check what was said.`,
		);
	if (/\bit (?:most|least)\b/i.test(text))
		warnings.push(
			"Possible misrecognition near a limit. Check the original wording; no correction was applied.",
		);
	if (disagreement)
		warnings.push(
			"The recognizer offered alternative wording near critical content. Review the source alternatives.",
		);
	return { warnings, critical: critical.length > 0 };
}
