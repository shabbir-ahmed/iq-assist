import test from "node:test";
import assert from "node:assert/strict";
import { QuestionTurns } from "../src/questions";
import type { TranscriptSegment } from "../src/transcript";
const part = (
	text: string,
	startMs = 0,
	endMs = 1000,
	final = true,
): TranscriptSegment => ({ id: String(startMs), text, startMs, endMs, final });
const setup = () => {
	const q = new QuestionTurns();
	q.reset(1, true);
	return q;
};
const cards = (q: QuestionTurns) => q.snapshot().cards;

test("a question needs finalized wording and a full quiet interval", () => {
	const q = setup();
	q.observeAudio(1000, 0.02);
	q.observeSegment(part("What is an API?", 0, 1000, false));
	q.observeAudio(2500, 0);
	assert.equal(cards(q).length, 0);
	assert.equal(q.snapshot().phase, "waiting-final");
	q.observeSegment(part("What is an API?"));
	assert.equal(cards(q).length, 1);
});
test("short hesitation preserves multi-part wording and constraints", () => {
	const q = setup();
	q.observeAudio(1000, 0.02);
	q.observeSegment(part("Design a cache.", 0, 1000));
	q.observeAudio(1500, 0);
	assert.equal(cards(q).length, 0);
	q.observeAudio(2000, 0.02);
	q.observeSegment(
		part("With at most 100 MB and no external database.", 1600, 3000),
	);
	q.observeAudio(4000, 0);
	assert.equal(cards(q).length, 1);
	assert.match(cards(q)[0].text, /at most 100 MB and no external database/);
	assert.equal(cards(q)[0].sourceSegments.length, 2);
});
test("incomplete wording and dangling conjunctions do not auto-publish", () => {
	for (const text of [
		"Tell me about your",
		"What would you do if",
		"Describe the design and",
	]) {
		const q = setup();
		q.observeSegment(part(text));
		q.observeAudio(5000, 0);
		assert.equal(cards(q).length, 0);
		assert.equal(q.snapshot().phase, "incomplete");
	}
	const q = setup();
	q.observeSegment(part("Why?"));
	q.observeAudio(2100, 0);
	assert.equal(cards(q).length, 1);
});
test("unpunctuated wording waits longer; noise and a stalled clock prevent auto capture", () => {
	const q = setup();
	q.observeSegment(part("Describe a production incident"));
	q.observeAudio(2000, 0);
	assert.equal(cards(q).length, 0);
	q.observeAudio(2800, 0);
	assert.equal(cards(q).length, 1);
	const noisy = setup();
	noisy.observeSegment(part("Describe a cache."));
	noisy.observeAudio(10000, 0.01);
	assert.equal(cards(noisy).length, 0);
	const stalled = setup();
	stalled.observeSegment(part("Describe a cache."));
	stalled.observeAudio(10000, 0, true);
	assert.equal(cards(stalled).length, 0);
	assert.equal(stalled.captureNow()?.status, "provisional");
});
test("published text stays unchanged until a continuation is settled", () => {
	const q = setup();
	q.observeSegment(part("Describe an incident."));
	q.observeAudio(2000, 0);
	const first = cards(q)[0];
	q.observeAudio(2600, 0.02);
	q.observeSegment(part("And explain your", 2500, 3000, false));
	assert.deepEqual(cards(q)[0], first);
	assert.equal(q.snapshot().updatingCurrent, true);
	q.observeSegment(
		part("And explain your role and the outcome.", 2500, 4000),
	);
	q.observeAudio(5000, 0);
	assert.equal(cards(q).length, 1);
	assert.equal(cards(q)[0].id, first.id);
	assert.equal(cards(q)[0].revision, 2);
	assert.match(cards(q)[0].text, /outcome/);
});
test("a distinct follow-up creates a new card without rewriting the previous card", () => {
	const q = setup();
	q.observeSegment(part("Describe a cache."));
	q.observeAudio(2000, 0);
	const first = cards(q)[0];
	q.observeSegment(part("What is a thread?", 3000, 4000));
	q.observeAudio(5000, 0);
	assert.equal(cards(q).length, 2);
	assert.deepEqual(cards(q)[0], first);
	assert.notEqual(cards(q)[1].id, first.id);
});
test("late batched finals separate distinct questions by their audio ranges", () => {
	const q = setup();
	q.observeAudio(0, 0);
	q.observeAudio(10000, 0);
	q.observeSegment(part("What is a cache?", 0, 1000));
	q.observeSegment(part("What is a thread?", 4000, 5000));
	assert.equal(cards(q).length, 2);
});
test("manual capture is idempotent and tentative wording reconciles in the same card", () => {
	const q = setup();
	q.observeSegment(part("Tell me about", 0, 1000, false));
	const first = q.captureNow()!;
	assert.equal(first.status, "provisional");
	q.captureNow();
	q.observeAudio(4000, 0);
	assert.equal(cards(q).length, 1);
	q.observeSegment(part("Tell me about your work.", 0, 2000));
	assert.equal(cards(q).length, 1);
	assert.equal(cards(q)[0].id, first.id);
	assert.equal(cards(q)[0].status, "ready");
	assert.equal(cards(q)[0].revision, 2);
});
test("manual capture works for ambiguous wording and the next question does not include it", () => {
	const q = setup();
	q.observeSegment(part("We use distributed services."));
	q.observeAudio(3000, 0);
	assert.equal(cards(q).length, 0);
	assert.equal(q.snapshot().canCapture, true);
	assert.equal(q.captureNow()?.status, "provisional");
	q.observeSegment(part("What is a thread?", 6001, 7000));
	q.observeAudio(8000, 0);
	assert.equal(cards(q)[1].text, "What is a thread?");
});
test("filler and silence do not fabricate a question", () => {
	const q = setup();
	q.observeAudio(5000, 0);
	q.observeSegment(part("Um, okay."));
	q.observeAudio(6000, 0);
	assert.equal(q.captureNow(), undefined);
	assert.equal(cards(q).length, 0);
});
test("Stop and transcription faults freeze cards and reject manual capture", () => {
	for (const failed of [false, true]) {
		const q = setup();
		q.observeSegment(part("What is an API?"));
		q.observeAudio(2000, 0);
		q.stop(failed);
		const frozen = cards(q);
		q.observeSegment(part("What is a thread?", 3000, 4000));
		q.observeAudio(5000, 0);
		assert.deepEqual(cards(q), frozen);
		assert.throws(() => q.captureNow());
	}
});
test("new sessions clear cards but preserve pause preference; snapshots cannot mutate cards", () => {
	const q = setup();
	q.setPause(1500);
	q.observeSegment(part("What is an API?"));
	q.observeAudio(2500, 0);
	q.captureNow()!.sourceSegments[0].text = "Changed";
	cards(q)[0].warnings.push("Changed");
	assert.equal(cards(q)[0].sourceSegments[0].text, "What is an API?");
	assert.equal(cards(q)[0].warnings.length, 0);
	q.reset(2, true);
	assert.equal(cards(q).length, 0);
	assert.equal(q.snapshot().pauseMs, 1500);
	for (const bad of [0, Infinity, 999.5, 2600])
		assert.throws(() => q.setPause(bad));
});
test("history is bounded to fifty cards with unique session IDs", () => {
	const q = setup();
	for (let i = 0; i < 60; i++) {
		q.observeSegment(
			part(`What is topic ${i}?`, i * 10000, i * 10000 + 1000),
		);
		q.observeAudio(i * 10000 + 2000, 0);
	}
	assert.equal(cards(q).length, 50);
	assert.equal(new Set(cards(q).map((c) => c.id)).size, 50);
});
test("oversized turns surface incomplete state and retain manual fallback without unbounded storage", () => {
	const q = setup();
	q.observeSegment(part("Describe " + "data ".repeat(3100), 0, 1000));
	q.observeSegment(part("and " + "data ".repeat(500), 1000, 2000));
	q.observeAudio(5000, 0);
	assert.equal(cards(q).length, 0);
	assert.equal(q.snapshot().phase, "incomplete");
	const card = q.captureNow()!;
	assert.equal(card.status, "provisional");
	assert.ok(card.text.length <= 16000);
	assert.match(card.warnings.join(" "), /buffer/);
});
test("empty ASR final removes a manual draft rather than leaving a false automatic question", () => {
	const q = setup();
	q.observeSegment(part("What is an API?", 0, 1000, false));
	q.observeSegment(part("", 0, 1000, true));
	q.observeAudio(5000, 0);
	assert.equal(cards(q).length, 0);
});

test("distinct finalized questions create a semantic boundary even with continuous background audio", () => {
	const q = setup();
	q.observeAudio(10000, 0.01);
	q.observeSegment(part("What is a cache?", 0, 1000));
	q.observeSegment(part("What is a thread?", 4000, 5000));
	assert.equal(cards(q).length, 1);
	assert.equal(cards(q)[0].text, "What is a cache?");
});

test("a standalone statement after a card is not silently added to the question", () => {
	const q = setup();
	q.observeSegment(part("What is a cache?"));
	q.observeAudio(2000, 0);
	const first = cards(q)[0];
	q.observeSegment(part("We use distributed services.", 3000, 4000));
	q.observeAudio(6000, 0);
	assert.deepEqual(cards(q)[0], first);
	assert.equal(cards(q).length, 1);
	q.captureNow();
	assert.equal(cards(q).length, 2);
	assert.equal(cards(q)[1].status, "provisional");
});

test("Stop clears the continuation indicator without changing the displayed card", () => {
	const q = setup();
	q.observeSegment(part("Describe a cache."));
	q.observeAudio(2000, 0);
	q.observeSegment(part("And explain your", 2500, 3000, false));
	assert.equal(q.snapshot().updatingCurrent, true);
	const before = cards(q);
	q.stop();
	assert.equal(q.snapshot().updatingCurrent, false);
	assert.deepEqual(cards(q), before);
});
