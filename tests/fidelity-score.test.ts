import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
	checkText,
	scoreFidelity,
	wordErrors,
	summarizeFidelity,
	type FidelityCase,
} from "../src/fidelity-score";
const corpus = JSON.parse(
	readFileSync(
		new URL("./fixtures/fidelity-corpus.json", import.meta.url),
		"utf8",
	),
).cases as FidelityCase[];
const get = (id: string) => corpus.find((c) => c.id === id)!;
test("fidelity corpus contains frozen development and held-out cases with valid scoring expressions", () => {
	assert.equal(new Set(corpus.map((c) => c.id)).size, corpus.length);
	assert.equal(corpus.filter((c) => c.split === "held-out").length, 4);
	for (const fixture of corpus) {
		const score = scoreFidelity(fixture, fixture.text);
		assert.equal(score.complete, true, fixture.id);
	}
});
test("critical comparator substitutions and dropped negation fail even if the other words match", () => {
	const fixture = get("at-most-regression");
	for (const text of [
		fixture.text.replace("at most", "it most"),
		fixture.text.replace("at most", "at least"),
		fixture.text.replace("do not use Redis", "use Redis"),
	])
		assert.equal(scoreFidelity(fixture, text).complete, false, text);
});
test("format equivalents are accepted without rewriting the supplied hypothesis", () => {
	const text = "Use at most 100 MB and don’t use Redis.";
	const before = text;
	assert.equal(scoreFidelity(get("at-most-regression"), text).complete, true);
	assert.equal(text, before);
	assert.equal(
		scoreFidelity(
			get("decimal-limits"),
			"Keep the error rate below 0.5% and latency under 1.5 seconds.",
		).complete,
		true,
	);
});
test("unit scoring distinguishes bits and bytes rather than lowercasing the distinction away", () => {
	assert.notEqual(checkText("16 MB"), checkText("16 Mb"));
	assert.equal(
		scoreFidelity(get("unit-contrast"), "Allocate 16 Mb, not 16 GB.")
			.complete,
		false,
	);
});
test("positive controls catch invented negation; empty recognitions count as failures", () => {
	const fixture = get("positive-control");
	assert.equal(
		scoreFidelity(
			fixture,
			"Do not use caching and do not send data to the server.",
		).complete,
		false,
	);
	const missing = scoreFidelity(fixture, "");
	assert.equal(missing.passed, 0);
	assert.equal(missing.wer, 1);
});
test("WER and corpus aggregation retain failed utterances in the denominator", () => {
	assert.deepEqual(wordErrors("one two three", "one four three"), {
		errors: 1,
		referenceWords: 3,
		wer: 1 / 3,
	});
	assert.equal(wordErrors("one", "one two").wer, 1);
	assert.equal(wordErrors("one two", "one").wer, 0.5);
	const fixture = get("positive-control");
	const result = summarizeFidelity([
		{ split: fixture.split, score: scoreFidelity(fixture, fixture.text) },
		{ split: fixture.split, score: scoreFidelity(fixture, "") },
	]);
	assert.equal(result.samples, 2);
	assert.equal(result.criticalRecall, 0.5);
	assert.equal(result.completeSamples, 1);
});
