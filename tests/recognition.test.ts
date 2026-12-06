import test from "node:test";
import assert from "node:assert/strict";
import {
	parseRecognition,
	reviewRecognition,
	criticalSpans,
} from "../src/recognition";
import { TranscriptStore } from "../src/transcript";
import { QuestionTurns } from "../src/questions";
const raw = {
	text: " Use it most 100 MB. ",
	startMs: 0,
	endMs: 2000,
	final: true,
	recognition: {
		alternatives: [" Use at most 100 MB. "],
		confidence: [{ startOffset: 5, endOffset: 7, value: 0.4 }],
	},
};
test("recognition ranges use UTF-16 positions and are rebased when displayed text is trimmed", () => {
	const metadata = parseRecognition(raw.recognition, raw.text)!;
	assert.deepEqual(metadata.confidence, [
		{ startOffset: 4, endOffset: 6, value: 0.4 },
	]);
	assert.equal(metadata.alternatives[0], "Use at most 100 MB.");
	const emoji = parseRecognition(
		{
			alternatives: [],
			confidence: [{ startOffset: 3, endOffset: 5, value: 0.2 }],
		},
		"😀 it",
	)!;
	assert.equal(emoji.confidence[0].startOffset, 3);
});
test("oversized, nonfinite and out-of-range confidence metadata is rejected", () => {
	for (const value of [
		null,
		{ alternatives: ["x".repeat(2049)], confidence: [] },
		{ alternatives: Array(4).fill("x"), confidence: [] },
		{
			alternatives: [],
			confidence: [{ startOffset: 0, endOffset: 50, value: 0.2 }],
		},
		{
			alternatives: [],
			confidence: [{ startOffset: 0, endOffset: 2, value: NaN }],
		},
		{
			alternatives: [],
			confidence: [{ startOffset: 0, endOffset: 2, value: 1.5 }],
		},
	])
		assert.throws(() => parseRecognition(value, "text"));
});
test("low-confidence or suspicious critical wording is flagged without applying a reference-aware replacement", () => {
	const store = new TranscriptStore();
	store.apply(raw);
	const source = store.snapshot().segments[0];
	const review = reviewRecognition(
		source.text,
		[source],
		[
			{
				sourceId: source.id,
				startOffset: 0,
				endOffset: source.text.length,
			},
		],
	);
	assert.ok(
		review.warnings.some((w) => w.includes("Low recognition confidence")),
	);
	assert.ok(
		review.warnings.some((w) => w.includes("Possible misrecognition")),
	);
	assert.equal(source.text, "Use it most 100 MB.");
	assert.ok(criticalSpans(source.text).length > 0);
});
test("low confidence in an answer does not make an independently extracted question uncertain", () => {
	const text = "What is a cache? I do not know.";
	const source = {
		id: "0",
		text,
		startMs: 0,
		endMs: 2000,
		final: true,
		recognition: {
			alternatives: [],
			confidence: [
				{ startOffset: 17, endOffset: text.length, value: 0.1 },
			],
		},
	};
	const review = reviewRecognition(
		"What is a cache?",
		[source],
		[{ sourceId: "0", startOffset: 0, endOffset: 16 }],
	);
	assert.deepEqual(review.warnings, []);
});
test("transcript and card snapshots deeply clone confidence and alternatives", () => {
	const store = new TranscriptStore();
	store.apply(raw);
	const source = store.snapshot().segments[0];
	source.recognition!.alternatives[0] = "Changed";
	source.recognition!.confidence[0].value = 1;
	assert.equal(
		store.snapshot().segments[0].recognition!.confidence[0].value,
		0.4,
	);
	const q = new QuestionTurns();
	q.reset(1, true);
	q.observeSegment({
		...store.snapshot().segments[0],
		text: "Design a cache with at most 100 MB.",
		recognition: {
			alternatives: [],
			confidence: [{ startOffset: 20, endOffset: 22, value: 0.2 }],
		},
	});
	q.observeAudio(4000, 0);
	const card = q.snapshot().cards[0];
	assert.equal(card.status, "provisional");
	card.sourceSegments[0].recognition!.confidence[0].value = 1;
	assert.equal(
		q.snapshot().cards[0].sourceSegments[0].recognition!.confidence[0]
			.value,
		0.2,
	);
});
test("missing confidence never becomes an invented confidence score or claimed verification", () => {
	assert.equal(parseRecognition(undefined, "at most 100 MB"), undefined);
	assert.deepEqual(
		reviewRecognition(
			"Use at most 100 MB.",
			[
				{
					id: "0",
					text: "Use at most 100 MB.",
					startMs: 0,
					endMs: 2000,
					final: true,
				},
			],
			[{ sourceId: "0", startOffset: 0, endOffset: 19 }],
		).warnings,
		[],
	);
});
