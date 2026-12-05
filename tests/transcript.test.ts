import test from "node:test";
import assert from "node:assert/strict";
import { TranscriptStore } from "../src/transcript";
const event = (text: string, final = false, startMs = 0, endMs = 1000) => ({
	text,
	final,
	startMs,
	endMs,
});

test("interim revisions replace text instead of appending duplicates", () => {
	const store = new TranscriptStore();
	store.apply(event("Tell me"));
	store.apply(event("Tell me about an API"));
	assert.deepEqual(
		store.snapshot().segments.map((s) => s.text),
		["Tell me about an API"],
	);
});
test("final segments are immutable and repeated finals are idempotent", () => {
	const store = new TranscriptStore();
	store.apply(event("at most"));
	store.apply(event("At most 100 ms.", true));
	assert.equal(store.apply(event("At most 100 ms.", true)), false);
	assert.equal(store.apply(event("At least 100 ms.")), false);
	assert.equal(store.snapshot().segments[0].text, "At most 100 ms.");
});
test("finalized subranges remove an overlapping draft and preserve later segments", () => {
	const store = new TranscriptStore();
	store.apply(event("Tell me about caching", false, 0, 3000));
	store.apply(event("Tell me", true, 0, 1000));
	store.apply(event("about caching", false, 1000, 3000));
	store.apply(event("about caching.", true, 1000, 3000));
	assert.deepEqual(
		store.snapshot().segments.map((s) => s.text),
		["Tell me", "about caching."],
	);
});
test("range replacement and stable ordering preserve separate utterances", () => {
	const store = new TranscriptStore();
	store.apply(event("Second", true, 1000, 2000));
	store.apply(event("First", true, 0, 1000));
	assert.deepEqual(
		store.snapshot().segments.map((s) => s.text),
		["First", "Second"],
	);
});
test("invalid times, finality, and oversized text are rejected", () => {
	const store = new TranscriptStore();
	for (const raw of [
		event("x", false, -1),
		event("x", false, 10, 0),
		event("x", false, NaN),
		{ ...event("x"), final: "yes" },
		event("x".repeat(16385)),
	])
		assert.throws(() => store.apply(raw));
});
test("empty final text removes its draft without fabricating a segment", () => {
	const store = new TranscriptStore();
	store.apply(event("um"));
	store.apply(event(" ", true));
	assert.equal(store.snapshot().segments.length, 0);
});
test("session storage stays bounded and exposes truncation", () => {
	const store = new TranscriptStore();
	for (let i = 0; i < 250; i++)
		store.apply(event(`Phrase ${i}`, true, i * 1000, (i + 1) * 1000));
	assert.equal(store.snapshot().segments.length, 200);
	assert.equal(store.snapshot().truncated, true);
});
test("clearing resets retention and snapshots cannot mutate stored text", () => {
	const store = new TranscriptStore();
	store.apply(event("Original", true));
	store.snapshot().segments[0].text = "Changed";
	assert.equal(store.snapshot().segments[0].text, "Original");
	store.clear();
	assert.deepEqual(store.snapshot(), { segments: [], truncated: false });
});
