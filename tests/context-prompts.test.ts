import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { QuestionTurns, type QuestionCard } from "../src/questions";
import type { TranscriptSegment } from "../src/transcript";
import { CONTEXT_WARNING } from "../src/prompt-context";
const fixture = JSON.parse(readFileSync(new URL("./fixtures/context-prompts.json", import.meta.url), "utf8"));
const segment = (text: string, startMs = 0, endMs = startMs + 1000, final = true): TranscriptSegment =>
	({ id: `${startMs}:${endMs}`, text, startMs, endMs, final });
function setup() { const q = new QuestionTurns(); q.reset(1, true); q.observeAudio(0, .02); return q; }
function anchor(q: QuestionTurns) {
	q.observeSegment(segment(fixture.anchor));
	q.observeSegment(segment(fixture.response, 1000));
	return q.snapshot().cards[0];
}
function quiet(q: QuestionTurns, at = 6000) { q.observeAudio(at, 0); q.observeAudio(at + 500, 0); }
function verifySources(card: QuestionCard) {
	assert.equal(card.text, card.sourceSlices.map(slice => card.sourceSegments.find(s => s.id === slice.sourceId)!.text.slice(slice.startOffset, slice.endOffset)).join(" "));
}
for (const c of fixture.cases) test(`context policy: ${c.id} ${c.target}`, () => {
	const q = setup(), first = anchor(q);
	q.observeSegment(segment(c.target, 2000)); quiet(q);
	const cards = q.snapshot().cards;
	assert.deepEqual(cards[0], first);
	if (c.label === "contextual-provisional") {
		assert.equal(cards.length, 2, c.target);
		const card = cards[1];
		assert.equal(card.text, c.target); assert.equal(card.status, "provisional");
		assert.equal(card.capturedBy, "automatic");
		assert.deepEqual(card.promptContext, { anchorCardId: first.id, kind: c.kind });
		assert.ok(card.warnings.includes(CONTEXT_WARNING)); verifySources(card);
	} else assert.equal(cards.length, 1, c.target);
});
test("context is unavailable without a direct automatic anchor, including a manual statement", () => {
	for (const manual of [false, true]) { const q = setup();
		if (manual) { q.observeSegment(segment("We built an API.")); q.captureNow(); }
		q.observeSegment(segment("Your role?", 2000)); quiet(q);
		assert.equal(q.snapshot().cards.length, Number(manual));
		assert.equal(q.captureNow()!.status, "provisional");
	}
});
test("manual capture of a direct question does not arm contextual inference", () => {
	const q = setup(); q.observeSegment(segment("Describe a project.")); q.captureNow();
	q.observeSegment(segment("I built an API.", 1000));
	q.observeSegment(segment("Your role?", 2000)); quiet(q);
	assert.equal(q.snapshot().cards.length, 1);
});
test("15-second anchor expiry and overlapping source clocks are conservative", () => {
	for (const [start, expected] of [[16000,2],[16001,1],[500,1]]) {
		const q = setup(); anchor(q); q.observeSegment(segment("Your role?", start)); quiet(q, 21000);
		assert.equal(q.snapshot().cards.length, expected, String(start));
	}
});
test("same-source batched question, answer and prompt use offsets without inventing word times", () => {
	for (const [end, expected] of [[15000,2],[15001,1]]) {
		const q = setup(); q.observeSegment(segment("Describe a project. I built an API. Your role?", 0, end)); quiet(q, 19000);
		const cards = q.snapshot().cards; assert.equal(cards.length, expected);
		cards.forEach(verifySources);
	}
});
test("a contextual card consumes its anchor and cannot chain another inferred prompt", () => {
	const q = setup(); anchor(q); q.observeSegment(segment("Your role?", 2000));
	q.observeSegment(segment("The outcome?", 3000)); quiet(q);
	assert.deepEqual(q.snapshot().cards.map(c=>c.text), [fixture.anchor,"Your role?"]);
});
test("explicit topic switches invalidate old context even when followed by an ordinary statement", () => {
	const q = setup(); anchor(q); q.observeSegment(segment("Moving on, we need a break.", 2000));
	q.observeSegment(segment("Your role?", 3000)); quiet(q);
	assert.equal(q.snapshot().cards.length, 1);
});
test("a newer direct question supplies the anchor instead of a stale previous question", () => {
	const q = setup(); anchor(q); q.observeSegment(segment("What is the next project?", 2000));
	q.observeSegment(segment("I built a compiler.",3000)); const second = q.snapshot().cards[1];
	q.observeSegment(segment("Your contribution?",4000)); quiet(q,8000);
	assert.equal(q.snapshot().cards[2].promptContext?.anchorCardId,second.id);
});
test("fragmented finalized prompt text retains every source slice", () => {
	const q=setup(); anchor(q); q.observeSegment(segment("And your",2000,2500)); q.observeSegment(segment("role is?",2500,3000)); quiet(q);
	const card=q.snapshot().cards[1]; assert.equal(card.text,"And your role is?"); assert.equal(card.sourceSlices.length,2); verifySources(card);
});
test("tentative wording never automatically publishes and a final correction may remove question punctuation", () => {
	const q=setup(); anchor(q); q.observeSegment(segment("Your role?",2000,3000,false)); quiet(q);
	assert.equal(q.snapshot().cards.length,1);
	q.observeSegment(segment("Your role is engineering.",2000)); quiet(q,8000);
	assert.equal(q.snapshot().cards.length,1);
});
test("late finals use source audio time, not delivery time, and stalled audio defers publication", () => {
	const q=setup(); anchor(q); q.observeAudio(20000,0,true); q.observeSegment(segment("Your role?",2000));
	assert.equal(q.snapshot().cards.length,1); q.observeAudio(20500,0);
	assert.equal(q.snapshot().cards.length,2);
});
test("Stop freezes contextual cards, rejects late events and reset clears the anchor", () => {
	const q=setup(); anchor(q); q.observeSegment(segment("Your role?",2000)); quiet(q);
	const before=q.snapshot().cards; q.stop(); q.observeSegment(segment("You built another API?",4000)); quiet(q,10000);
	assert.deepEqual(q.snapshot().cards,before); assert.throws(()=>q.captureNow());
	q.reset(2,true); q.observeSegment(segment("Your role?")); quiet(q);
	assert.equal(q.snapshot().cards.length,0);
});
test("context metadata in snapshots cannot mutate internal evidence", () => {
	const q=setup(); anchor(q); q.observeSegment(segment("Your role?",2000)); quiet(q);
	q.snapshot().cards[1].promptContext!.anchorCardId="changed";
	assert.notEqual(q.snapshot().cards[1].promptContext!.anchorCardId,"changed");
});

test("finalizing a manually captured draft does not turn it into a context anchor", () => {
 const q=setup(); q.observeSegment(segment("Describe a project.",0,1000,false)); q.captureNow();
 q.observeSegment(segment("Describe a project.",0,1000,true)); q.observeSegment(segment("I built an API.",1000));
 q.observeSegment(segment("Your role?",2000)); quiet(q);
 assert.equal(q.snapshot().cards.length,1);
});

test("a topic switch cannot rearm the question it closes before the first quiet interval", () => {
 const q=setup(); q.observeSegment(segment("Describe a project."));
 q.observeSegment(segment("Moving on, we need a break.",1000));
 q.observeSegment(segment("Your role?",2000)); quiet(q);
 assert.deepEqual(q.snapshot().cards.map(c=>c.text),["Describe a project."]);
});
test("a newer unpublished direct request disarms an older anchor", () => {
 const q=setup(); anchor(q); q.observeSegment(segment("What is the next project?",2000));
 q.observeSegment(segment("You built another API?",3000)); quiet(q,8000);
 assert.equal(q.snapshot().cards.some(c=>c.promptContext),false);
});
