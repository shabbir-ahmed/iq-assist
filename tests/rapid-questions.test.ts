import test from "node:test";
import assert from "node:assert/strict";
import { QuestionTurns, complete, clauses } from "../src/questions";
import type { TranscriptSegment } from "../src/transcript";
const source = (
	text: string,
	startMs = 0,
	endMs = 2000,
	final = true,
): TranscriptSegment => ({ id: String(startMs), text, startMs, endMs, final });
function setup() {
	const q = new QuestionTurns();
	q.reset(1, true);
	q.observeAudio(0, 0.02);
	return q;
}
const texts = (q: QuestionTurns) => q.snapshot().cards.map((c) => c.text);
const first = [
	"is Lucy Bella Simpkins.",
	"How is your first name spelt?",
	"L U C Y. Lucy.",
	"Who chose your name?",
	"I think my mum did. I haven't actually asked that question before.",
	"Where were you born?",
	"I was born in Milton Keynes in England.",
	"Is it a city or a town?",
	"I think it's a city. They always refer to it as a city.",
	"Do you have...?",
];
const expectedFirst = [
	"How is your first name spelt?",
	"Who chose your name?",
	"Where were you born?",
	"Is it a city or a town?",
];
const second = [
	"I have a favorite color. Yes, my favorite color is orange.",
	"What kind of music do you listen to?",
	"I don't really listen to too much music. Whatever's in the charts.",
	"Do you have a favorite musical artist?",
	"I love Taylor Swift.",
	"What was the last concert you went to?",
];
const expectedSecond = [
	"What kind of music do you listen to?",
	"Do you have a favorite musical artist?",
	"What was the last concert you went to?",
];

test("screenshot 1: rapid final segments produce four question-only cards and hold the incomplete question", () => {
	const q = setup();
	first.forEach((text, i) => {
		q.observeAudio(i * 2000 + 2000, 0.02);
		q.observeSegment(source(text, i * 2000, (i + 1) * 2000));
	});
	q.observeAudio(23000, 0);
	assert.deepEqual(texts(q), expectedFirst);
	assert.equal(q.snapshot().phase, "incomplete");
});
test("screenshot 1: several questions and answers inside a single ASR final are split without fabricated audio ranges", () => {
	const q = setup();
	const raw = source(first.join(" "), 0, 26000);
	q.observeAudio(26000, 0.02);
	q.observeSegment(raw);
	q.observeAudio(28000, 0);
	assert.deepEqual(texts(q), expectedFirst);
	for (const card of q.snapshot().cards) {
		assert.deepEqual(card.sourceSegments, [raw]);
		assert.equal(card.startMs, 0);
		assert.equal(card.endMs, 26000);
		assert.equal(
			card.sourceSlices
				.map((slice) =>
					raw.text.slice(slice.startOffset, slice.endOffset),
				)
				.join(" "),
			card.text,
		);
	}
});
test("screenshot 2: a tentative answer cannot block earlier finalized questions, including immediately before Stop", () => {
	const q = setup();
	q.observeAudio(20000, 0.02);
	q.observeSegment(source(second.join(" "), 0, 20000));
	q.observeSegment(source("The last.", 20000, 21000, false));
	assert.deepEqual(texts(q), expectedSecond);
	const before = q.snapshot().cards;
	q.stop();
	assert.deepEqual(q.snapshot().cards, before);
	q.observeSegment(
		source("The last concert was yesterday.", 20000, 24000, true),
	);
	assert.deepEqual(q.snapshot().cards, before);
});
test("a distinct finalized question closes its predecessor without a one-second pause", () => {
	const q = setup();
	q.observeSegment(source("Where were you born?", 0, 2000));
	q.observeAudio(2100, 0.02);
	q.observeSegment(source("What is your favorite color?", 2050, 4000));
	assert.deepEqual(texts(q), ["Where were you born?"]);
	q.observeSegment(source("My favorite color is orange.", 4000, 5000, false));
	assert.deepEqual(texts(q), [
		"Where were you born?",
		"What is your favorite color?",
	]);
});
test("an answer is a barrier even if the following question contains a contextual pronoun", () => {
	const q = setup();
	q.observeSegment(
		source(
			"Where were you born? I was born in England. Is it a city or a town? I think it is a city.",
		),
	);
	assert.deepEqual(texts(q), [
		"Where were you born?",
		"Is it a city or a town?",
	]);
});
test("an earlier answer never prefixes the next question", () => {
	const q = setup();
	q.observeSegment(
		source(
			"My favorite color is orange. What music do you listen to? I like jazz.",
		),
	);
	assert.deepEqual(texts(q), ["What music do you listen to?"]);
});
test("related multipart requests and constraints remain one card, then an answer closes the turn", () => {
	const q = setup();
	q.observeSegment(
		source(
			"Describe a production incident. Explain your role, the cause, and the outcome. Use at most 100 MB and do not use Redis. I worked on an API.",
		),
	);
	assert.deepEqual(texts(q), [
		"Describe a production incident. Explain your role, the cause, and the outcome. Use at most 100 MB and do not use Redis.",
	]);
});
test("finalized fragments can finish an unpunctuated question across ASR segments", () => {
	const q = setup();
	q.observeSegment(source("What kind of", 0, 1000));
	q.observeSegment(source("music do you listen to?", 1000, 2000));
	q.observeSegment(source("I prefer jazz.", 2000, 3000));
	assert.deepEqual(texts(q), ["What kind of music do you listen to?"]);
});
test("a related question clause stays with the multipart request when no answer intervenes", () => {
	const q = setup();
	q.observeSegment(
		source(
			"Describe an incident. What was your role? And how did you find the cause? I restarted the service.",
		),
	);
	assert.deepEqual(texts(q), [
		"Describe an incident. What was your role? And how did you find the cause?",
	]);
});
test("incomplete requests and ASCII/Unicode ellipses do not become ready cards", () => {
	for (const text of [
		"Do you have...?",
		"Do you have…?",
		"Could you...?",
		"Tell me about…",
		"What kind of?",
		"Do you have?",
	]) {
		assert.equal(complete(text), false, text);
		const q = setup();
		q.observeSegment(source(text));
		q.observeAudio(6000, 0);
		assert.deepEqual(texts(q), [], text);
		assert.equal(q.captureNow()?.status, "provisional");
	}
});
test("a draft containing a question is never auto-published until finalized", () => {
	const q = setup();
	const raw = "What music do you listen to? I prefer jazz.";
	q.observeSegment(source(raw, 0, 3000, false));
	q.observeAudio(6000, 0);
	assert.deepEqual(texts(q), []);
	q.observeSegment(source(raw, 0, 3000, true));
	assert.deepEqual(texts(q), ["What music do you listen to?"]);
});
test("a final question followed by an unrelated tentative new question does not merge the two", () => {
	const q = setup();
	q.observeSegment(source("Where were you born?", 0, 1000));
	q.observeSegment(source("What is your favorite color?", 1000, 2000, false));
	q.observeAudio(6000, 0);
	assert.deepEqual(texts(q), []);
	q.observeSegment(source("What is your favorite color?", 1000, 2000, true));
	assert.deepEqual(texts(q), [
		"Where were you born?",
		"What is your favorite color?",
	]);
});
test("source slices preserve decimals, abbreviations, question spelling, and safe plain-text data", () => {
	const q = setup();
	const raw = source(
		"Dr. Smith is here. Can you design an API with a 1.5 second timeout? I can.",
	);
	const split = clauses(raw);
	assert.equal(split.length, 3);
	q.observeSegment(raw);
	assert.deepEqual(texts(q), [
		"Can you design an API with a 1.5 second timeout?",
	]);
	const card = q.snapshot().cards[0];
	card.sourceSlices[0].startOffset = 99;
	assert.notEqual(q.snapshot().cards[0].sourceSlices[0].startOffset, 99);
});
test("empty and repeated finals cannot duplicate already extracted cards", () => {
	const q = setup();
	const raw = source("Where were you born? I was born in England.");
	q.observeSegment(raw);
	q.observeSegment(raw);
	assert.deepEqual(texts(q), ["Where were you born?"]);
});
test("stalled audio defers semantic publication, resumes in order, and Stop discards the pending publication", () => {
	const q = setup();
	q.observeAudio(2000, 0, true);
	q.observeSegment(source("Where were you born? I was born in England."));
	assert.deepEqual(texts(q), []);
	q.observeAudio(2200, 0.02);
	assert.deepEqual(texts(q), ["Where were you born?"]);
	const stopped = setup();
	stopped.observeAudio(2000, 0, true);
	stopped.observeSegment(
		source("Where were you born? I was born in England."),
	);
	stopped.stop();
	stopped.observeAudio(3000, 0);
	assert.deepEqual(texts(stopped), []);
});
test("rapid extraction still bounds history to the latest fifty independent questions", () => {
	const q = setup();
	for (let i = 0; i < 60; i++)
		q.observeSegment(
			source(
				`What is topic ${i}? My answer is here.`,
				i * 2000,
				(i + 1) * 2000,
			),
		);
	assert.equal(texts(q).length, 50);
	assert.equal(texts(q)[0], "What is topic 10?");
});

test("manual capture selects question wording from an interim batch and exposes tentative sources", () => {
	const q = setup();
	q.observeSegment(
		source(
			"Where were you born? I was born in England. What music do you listen to? I prefer jazz.",
			0,
			5000,
			false,
		),
	);
	const card = q.captureNow()!;
	assert.equal(card.text, "What music do you listen to?");
	assert.equal(card.status, "provisional");
	assert.equal(card.sourceSegments[0].final, false);
	assert.equal(q.captureNow()!.id, card.id);
	assert.equal(q.snapshot().cards.length, 1);
});

test("an unrecognized answer draft cannot hold a completed question hostage", () => {
	const q = setup();
	q.observeSegment(source("What color do you like?", 0, 1000));
	q.observeSegment(source("Orange.", 1000, 2000, false));
	assert.deepEqual(texts(q), ["What color do you like?"]);
});

test("an abandoned incomplete question cannot be completed using the next answer", () => {
	const q = setup();
	q.observeSegment(
		source(
			"Do you have...? My favorite color is orange. What music do you listen to? I prefer jazz.",
		),
	);
	assert.deepEqual(texts(q), ["What music do you listen to?"]);
});

test("manual capture of the latest question keeps its ID when an entire interim batch finalizes", () => {
	const q = setup();
	const text =
		"Where were you born? I was born in England. What music do you listen to? I prefer jazz.";
	q.observeSegment(source(text, 0, 5000, false));
	const manual = q.captureNow()!;
	q.observeSegment(source(text, 0, 5000, true));
	assert.deepEqual(texts(q), [
		"Where were you born?",
		"What music do you listen to?",
	]);
	assert.equal(q.snapshot().cards[1].id, manual.id);
});

test("manual reconciliation distinguishes questions that share the same opening words", () => {
	const q = setup();
	const text =
		"What is the first topic? I like music. What is the next topic? I like art.";
	q.observeSegment(source(text, 0, 5000, false));
	const manual = q.captureNow()!;
	q.observeSegment(source(text, 0, 5000, true));
	assert.deepEqual(texts(q), [
		"What is the first topic?",
		"What is the next topic?",
	]);
	assert.equal(q.snapshot().cards[1].id, manual.id);
});

test("fine-grained confidence results retain function words and whole multipart constraints", () => {
	const q = setup();
	const pieces = [
		"Describe an API you",
		"built.",
		"Explain your",
		"role in the",
		"outcome.",
		"Use",
		"it",
		"most 100 megabytes and do not use",
		"redis.",
	];
	pieces.forEach((text, i) => {
		q.observeAudio((i + 1) * 500, 0.02);
		q.observeSegment(source(text, i * 500, (i + 1) * 500));
	});
	q.observeAudio(7000, 0);
	assert.deepEqual(texts(q), [
		"Describe an API you built. Explain your role in the outcome. Use it most 100 megabytes and do not use redis.",
	]);
	const card = q.snapshot().cards[0];
	assert.equal(card.sourceSlices.length, pieces.length);
	assert.ok(card.warnings.some((w) => w.includes("misrecognition")));
});

test("in-sentence question words and pronouns never split a fine-grained finalized clause", () => {
	for (const pieces of [
		["Please explain to me", "what that means."],
		["Why would you think", "I would use that design?"],
	]) {
		const q = setup();
		pieces.forEach((text, i) =>
			q.observeSegment(source(text, i * 1000, (i + 1) * 1000)),
		);
		q.observeAudio(5000, 0);
		assert.deepEqual(texts(q), [pieces.join(" ")]);
	}
});

test("late word finals after captured silence settle as clauses instead of flushing each old word", () => {
	const q = setup();
	q.observeAudio(12000, 0);
	const pieces = [
		"Describe an API you",
		"built.",
		"Explain your",
		"role in the",
		"outcome.",
		"Use",
		"it",
		"most 100",
		"megabytes and",
		"do not use",
		"redis.",
	];
	pieces.forEach((text, i) =>
		q.observeSegment(source(text, i * 500, (i + 1) * 500)),
	);
	q.observeAudio(12500, 0);
	assert.deepEqual(texts(q), [pieces.join(" ")]);
});
test("an answer-looking interim word cannot close a pending finalized constraint clause", () => {
	const q = setup();
	q.observeSegment(source("Describe a cache.", 0, 1000));
	q.observeAudio(12000, 0);
	q.observeSegment(source("Use", 1000, 1500));
	q.observeSegment(source("it", 1500, 2000, false));
	q.observeSegment(source("it", 1500, 2000, true));
	q.observeSegment(source("for at most 100 requests.", 2000, 3000));
	q.observeAudio(12500, 0);
	assert.deepEqual(texts(q), [
		"Describe a cache. Use it for at most 100 requests.",
	]);
});

test("incomplete finalized request prefixes remain pending even when recognition trails audio by seconds", () => {
	const q = setup();
	q.observeAudio(12000, 0);
	q.observeSegment(source("Describe an API you built.", 0, 2000));
	q.observeSegment(source("Explain your", 2000, 3000));
	q.observeAudio(12500, 0);
	q.observeSegment(source("role in the", 3000, 4000));
	q.observeAudio(13000, 0);
	q.observeSegment(source("outcome.", 4000, 5000));
	q.observeAudio(13500, 0);
	assert.deepEqual(texts(q), [
		"Describe an API you built. Explain your role in the outcome.",
	]);
});
test("question punctuation alone does not turn a spelled-name response into an automatic question", () => {
	const q = setup();
	q.observeSegment(
		source(
			"How is your first name spelt? L-U-C-Y, Lucy? Who chose your name? My mum did.",
		),
	);
	q.observeAudio(10000, 0);
	assert.deepEqual(texts(q), [
		"How is your first name spelt?",
		"Who chose your name?",
	]);
	const actual = setup();
	actual.observeSegment(source("Is Redis durable? Yes."));
	assert.deepEqual(texts(actual), ["Is Redis durable?"]);
});
