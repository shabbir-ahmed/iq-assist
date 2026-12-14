import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
	answerUnits,
	resolveFeedbackCase,
} from "../scripts/practice-feedback-core.mjs";
import {
	selectionRequest,
	selectionSchema,
	validateSelection,
	comparisonRequest,
	comparisonSchema,
	validateComparison,
	assembleStagedFeedback,
	evaluateStagedFeedback,
} from "../scripts/practice-staged-feedback-core.mjs";

const corpus = JSON.parse(
	readFileSync(
		new URL("./fixtures/practice-feedback-v1.json", import.meta.url),
	),
);
const input = (id = "f01") =>
	resolveFeedbackCase(
		corpus,
		corpus.cases.find((c) => c.id === id),
	);
const select = (
	value = input(),
	states = value.criteria.map(() => "selected"),
) => ({
	criteria: value.criteria.map((c, i) => {
		const unit = answerUnits(value.answer)[
			Math.min(i, answerUnits(value.answer).length - 1)
		];
		return {
			criterionID: c.id,
			state: states[i],
			evidence:
				states[i] === "selected"
					? [{ unitID: unit.id, quote: unit.text }]
					: [],
		};
	}),
});
const compare = (criterionID, relation = "agrees") => ({
	criterionID,
	relation,
});

test("selection receives no reference answers, resume facts, author labels or comparison decisions", () => {
	const value = input(),
		payload = JSON.parse(selectionRequest(value).prompt);
	assert.deepEqual(Object.keys(payload).sort(), [
		"answerUnits",
		"candidateAnswer",
		"criteria",
		"question",
		"task",
	]);
	for (const c of payload.criteria)
		assert.deepEqual(Object.keys(c).sort(), ["description", "id"]);
	assert.equal(
		JSON.stringify(payload).includes(value.criteria[0].reference.text),
		false,
	);
	assert.equal(payload.profileFacts, undefined);
	assert.equal(payload.expected, undefined);
	assert.equal(selectionSchema(value).additionalProperties, false);
});

test("each comparison contains exactly one criterion/reference and previously validated immutable evidence", () => {
	const value = input(),
		selected = select(value),
		request = comparisonRequest(value, selected, "C2");
	const payload = JSON.parse(request.prompt);
	assert.equal(payload.criterion.id, "C2");
	assert.equal(payload.reference.id, value.criteria[1].reference.id);
	assert.equal(payload.criteria, undefined);
	assert.equal(
		payload.reference.text.includes(value.criteria[0].reference.text),
		false,
	);
	assert.equal(payload.fullCandidateAnswer, value.answer);
	assert.equal(
		payload.selectedEvidence[0].quote,
		selected.criteria[1].evidence[0].quote,
	);
	assert.equal(comparisonSchema("C2").properties.candidateQuote, undefined);
});

test("fabricated, partial, normalized, negation-stripped and source-laundered quotations stop before comparison", async () => {
	const value = {
		...input(),
		answer: "I do not freeze it. This is another sentence.",
	};
	for (const quote of [
		"I freeze it.",
		"do not freeze it",
		"I DO NOT FREEZE IT.",
		value.criteria[0].reference.text,
	]) {
		let calls = 0;
		const result = await evaluateStagedFeedback(
			value,
			async (_r, _s, _signal, context) => {
				calls++;
				assert.equal(context.stage, "selection");
				const response = select(value);
				response.criteria[0].evidence[0].quote = quote;
				return response;
			},
		);
		assert.equal(calls, 1);
		assert.equal(result.reason, "invalid_selection");
		assert.deepEqual(result.findings, []);
	}
});

test("complete Unicode and duplicate units preserve their original UTF-16 offsets", () => {
	const value = {
			...input(),
			answer: "  🧪 This is not frozen.\nThis is not frozen.  ",
		},
		selection = select(value);
	const result = assembleStagedFeedback(value, selection, [
		compare("C1"),
		compare("C2"),
	]);
	assert.equal(result.status, "feedback_draft");
	for (const f of result.findings)
		for (const e of f.candidateEvidence)
			assert.equal(value.answer.slice(e.start, e.end), e.quote);
	assert.notEqual(
		result.findings[0].candidateEvidence[0].start,
		result.findings[1].candidateEvidence[0].start,
	);
});

test("multiple whole units retain qualifications and self-correction in source order", () => {
	const value = input(),
		selection = select(value),
		units = answerUnits(value.answer);
	selection.criteria[0].evidence = units
		.slice()
		.reverse()
		.map((u) => ({ unitID: u.id, quote: u.text }));
	assert.deepEqual(validateSelection(value, selection), []);
	const payload = JSON.parse(
		comparisonRequest(value, selection, "C1").prompt,
	);
	assert.deepEqual(
		payload.selectedEvidence.map((e) => e.start),
		units.map((u) => u.start),
	);
});

test("missing/duplicate criteria, repeated unit IDs, wrong states and extra selection grades fail closed", () => {
	for (const mutate of [
		(r) => r.criteria.pop(),
		(r) => {
			r.criteria[1] = r.criteria[0];
		},
		(r) => r.criteria[0].evidence.push(r.criteria[0].evidence[0]),
		(r) => {
			r.criteria[0].state = "supported";
		},
		(r) => {
			r.verdict = "correct";
		},
		(r) => {
			r.criteria[0].state = "abstain";
		},
		(r) => {
			r.criteria[0].evidence = [];
		},
	]) {
		const r = select();
		mutate(r);
		assert.ok(validateSelection(input(), r).length);
	}
	assert.equal(
		assembleStagedFeedback(input(), { criteria: "wrong" }, []).status,
		"withheld",
	);
});

test("comparison cannot replace quotes, cite a different criterion or add redundant reason labels", async () => {
	const variants = [
		{ ...compare("C1"), answerQuote: "Replacement" },
		compare("C2"),
		{ ...compare("C1", "conflicts"), reason: "equivalent_claim" },
		compare("C1", "uncertain"),
	];
	for (const bad of variants) {
		assert.ok(validateComparison(bad, "C1").length);
		let calls = 0;
		const result = await evaluateStagedFeedback(
			input(),
			async (_r, _s, _signal, ctx) => {
				calls++;
				return ctx.stage === "selection" ? select() : bad;
			},
		);
		assert.equal(result.reason, "invalid_comparison");
		assert.equal(calls, 2);
		assert.deepEqual(result.findings, []);
	}
});

test("selection abstention makes no comparison calls and leaves correctness and coverage undecided", async () => {
	let calls = 0;
	const result = await evaluateStagedFeedback(
		input(),
		async (_r, _s, _signal, ctx) => {
			calls++;
			assert.equal(ctx.stage, "selection");
			return select(input(), ["abstain", "abstain"]);
		},
	);
	assert.equal(calls, 1);
	assert.equal(result.verdict, "needs_verification");
	assert.equal(result.coverage, "needs_review");
	assert.deepEqual(result.abstainedCriteria, ["C1", "C2"]);
	assert.ok(
		result.findings.every(
			(f) =>
				f.abstention.stage === "selection" &&
				f.referenceEvidence === null,
		),
	);
});

test("semantic abstention retains exact candidate evidence without awarding credit or reference support", async () => {
	const result = await evaluateStagedFeedback(
		input(),
		async (_r, _s, _signal, ctx) =>
			ctx.stage === "selection"
				? select()
				: compare(ctx.criterionID, "abstain", "conflicting_answer"),
	);
	assert.equal(result.modelCalls, 3);
	assert.equal(result.verdict, "needs_verification");
	assert.equal(result.coverage, "needs_review");
	for (const f of result.findings) {
		assert.equal(f.candidateEvidence.length, 1);
		assert.equal(f.referenceEvidence, null);
		assert.equal(f.abstention.stage, "comparison");
	}
});

test("unaddressed criteria skip comparison while correct-but-incomplete claims stay correct", async () => {
	const result = await evaluateStagedFeedback(
		input("f03"),
		async (_r, _s, _signal, ctx) =>
			ctx.stage === "selection"
				? select(input("f03"), ["selected", "not_addressed"])
				: compare(ctx.criterionID),
	);
	assert.equal(result.modelCalls, 2);
	assert.equal(result.verdict, "correct");
	assert.equal(result.coverage, "partial");
	const absent = assembleStagedFeedback(
		input(),
		select(input(), ["not_addressed", "not_addressed"]),
		[],
	);
	assert.equal(absent.verdict, "not_assessable");
	assert.equal(absent.coverage, "none");
});

test("wrong answers can address all question parts; abstention does not masquerade as a recovered false correction", () => {
	const wrong = assembleStagedFeedback(input(), select(), [
		compare("C1", "conflicts"),
		compare("C2", "conflicts"),
	]);
	assert.equal(wrong.verdict, "incorrect");
	assert.equal(wrong.coverage, "complete");
	const unknown = assembleStagedFeedback(input(), select(), [
		compare("C1"),
		compare("C2", "abstain"),
	]);
	assert.equal(unknown.verdict, "needs_verification");
	assert.equal(unknown.findings[1].judgment, "uncertain");
});

for (const [caseID, target] of [
	["f08", "C2"],
	["f12", "C1"],
	["f13", "C1"],
]) {
	test(`recorded ${caseID}/${target} false correction is isolated to a single comparison with exact evidence`, async () => {
		const value = input(caseID),
			requests = [];
		const result = await evaluateStagedFeedback(
			value,
			async (request, _schema, _signal, ctx) => {
				requests.push({ ...ctx, payload: JSON.parse(request.prompt) });
				if (ctx.stage === "selection") return select(value);
				const label = corpus.cases.find((c) => c.id === caseID).expected
					.judgments[ctx.criterionID];
				return compare(
					ctx.criterionID,
					label === "supported" ? "agrees" : "conflicts",
				);
			},
		);
		assert.equal(
			result.findings.find((f) => f.criterionID === target).judgment,
			"supported",
		);
		assert.equal(
			requests.filter(
				(r) =>
					r.stage === "comparison" &&
					r.payload.criterion.id === target,
			).length,
			1,
		);
		assert.equal(result.reviewRequired, true); // Mock proves routing, not model fidelity.
	});
}

test("all eight inherited preconditions still make zero model calls", async () => {
	for (const item of corpus.cases.filter((c) => c.id.startsWith("b"))) {
		const result = await evaluateStagedFeedback(
			resolveFeedbackCase(corpus, item),
			() => assert.fail("Unexpected model call"),
		);
		assert.equal(result.reason, item.expected.reason);
		assert.equal(result.modelCalls, 0);
		assert.deepEqual(result.trace, []);
	}
});

test("pre-cancel and cancellation before provider dispatch report zero calls", async () => {
	const a = new AbortController();
	a.abort();
	assert.equal(
		(
			await evaluateStagedFeedback(input(), () => assert.fail(), {
				signal: a.signal,
			})
		).modelCalls,
		0,
	);
	const b = new AbortController();
	const pending = evaluateStagedFeedback(input(), () => assert.fail(), {
		signal: b.signal,
	});
	b.abort();
	const result = await pending;
	assert.equal(result.reason, "cancelled");
	assert.equal(result.modelCalls, 0);
});

test("timeout during selection ignores late output and never starts semantic calls", async () => {
	let finish,
		calls = 0;
	const pending = evaluateStagedFeedback(
		input(),
		() => {
			calls++;
			return new Promise((resolve) => {
				finish = resolve;
			});
		},
		{ timeoutMs: 5 },
	);
	const result = await pending;
	finish(select());
	await new Promise((resolve) => setImmediate(resolve));
	assert.equal(result.reason, "timeout");
	assert.equal(calls, 1);
	assert.deepEqual(result.findings, []);
});

test("cancel/error in comparison withholds every finding and prevents later criterion calls", async () => {
	for (const mode of ["cancel", "error"]) {
		const controller = new AbortController();
		let calls = 0;
		const result = await evaluateStagedFeedback(
			input(),
			async (_r, _s, signal, ctx) => {
				calls++;
				if (ctx.stage === "selection") return select();
				if (mode === "error") throw Error("Offline");
				controller.abort();
				assert.equal(signal.aborted, true);
				return new Promise(() => {});
			},
			{ signal: controller.signal },
		);
		assert.equal(calls, 2);
		assert.equal(
			result.reason,
			mode === "cancel" ? "cancelled" : "engine_error",
		);
		assert.deepEqual(result.findings, []);
	}
});

test("caller and provider mutation cannot replace dispatched evidence", async () => {
	const value = input(),
		original = structuredClone(value);
	const result = await evaluateStagedFeedback(
		value,
		async (request, schema, _signal, ctx) => {
			value.answer = "Replaced";
			request.prompt = "Changed";
			schema.properties = {};
			return ctx.stage === "selection"
				? select(original)
				: compare(ctx.criterionID);
		},
	);
	for (const f of result.findings)
		for (const e of f.candidateEvidence)
			assert.equal(original.answer.slice(e.start, e.end), e.quote);
	assert.equal(result.modelCalls, 3);
});

test("malformed stage output never becomes a draft and a plausible false comparison remains explicitly unqualified", async () => {
	const bad = await evaluateStagedFeedback(input(), async () => ({
		criteria: "invalid",
	}));
	assert.equal(bad.reason, "invalid_selection");
	const plausible = assembleStagedFeedback(
		input("f02"),
		select(input("f02")),
		[compare("C1"), compare("C2")],
	);
	assert.equal(plausible.status, "feedback_draft");
	assert.equal(plausible.reviewRequired, true);
	assert.equal(plausible.approved, undefined);
});
