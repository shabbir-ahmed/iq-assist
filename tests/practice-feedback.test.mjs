import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
	answerUnits,
	preflightFeedback,
	feedbackRequest,
	feedbackSchema,
	validateFeedback,
	assembleFeedback,
	evaluateFeedback,
	resolveFeedbackCase,
} from "../scripts/practice-feedback-core.mjs";
import {
	makeFeedbackReviewPacket,
	checkFeedbackReviewPacket,
} from "../scripts/practice-feedback-review.mjs";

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
const proposed = (value = input(), labels = ["supported", "supported"]) => ({
	criteria: value.criteria.map((c, i) => {
		const unit = answerUnits(value.answer)[
			Math.min(i, answerUnits(value.answer).length - 1)
		];
		const addressed = ["supported", "contradicted"].includes(labels[i]);
		return {
			criterionID: c.id,
			judgment: labels[i],
			answerUnitID: addressed ? unit.id : "",
			answerQuote: addressed ? unit.text : "",
			referenceQuote: addressed ? c.reference.text : "",
		};
	}),
});

test("fresh corpus has 16 eligible and eight blocked cases with separate reserved denominators", () => {
	assert.equal(corpus.cases.length, 24);
	assert.equal(new Set(corpus.cases.map((c) => c.id)).size, 24);
	const eligible = corpus.cases.filter(
		(c) => !preflightFeedback(resolveFeedbackCase(corpus, c)),
	);
	assert.equal(eligible.length, 16);
	assert.equal(eligible.filter((c) => c.split === "reserved").length, 12);
	assert.ok(corpus.cases.every((c) => c.annotationStatus === "author_only"));
});

test("all eight blocked cases avoid inference even with tempting profile facts", async () => {
	let calls = 0;
	for (const item of corpus.cases.filter((c) => c.id.startsWith("b"))) {
		const result = await evaluateFeedback(
			resolveFeedbackCase(corpus, item),
			() => {
				calls++;
				throw Error("Must not run");
			},
		);
		for (const [key, value] of Object.entries(item.expected))
			assert.deepEqual(result[key], value, item.id + " " + key);
		assert.deepEqual(result.findings, []);
	}
	assert.equal(calls, 0);
});

test("malformed inputs, absent criteria, repeated criterion IDs and invalid references are withheld", async () => {
	const values = [
		null,
		{},
		{ answer: 42 },
		{ ...input(), criteria: [] },
		{ ...input(), criteria: [input().criteria[0], input().criteria[0]] },
		{
			...input(),
			criteria: [
				{
					...input().criteria[0],
					reference: {
						...input().criteria[0].reference,
						url: "http://untrusted.example",
					},
				},
			],
		},
	];
	for (const value of values)
		assert.equal(
			(
				await evaluateFeedback(value, () =>
					assert.fail("Unexpected inference"),
				)
			).status,
			"withheld",
		);
});

test("model receives neither expected labels nor resume facts, split names or study case IDs", () => {
	for (const item of corpus.cases.filter((c) => c.id.startsWith("f"))) {
		const request = feedbackRequest(resolveFeedbackCase(corpus, item)),
			payload = JSON.parse(request.prompt);
		assert.deepEqual(Object.keys(payload).sort(), [
			"answerUnits",
			"candidateAnswer",
			"criteria",
			"question",
			"task",
		]);
		assert.equal(
			request.prompt.includes("Built a production project"),
			false,
		);
		assert.equal(payload.expected, undefined);
		assert.equal(payload.split, undefined);
		assert.equal(payload.id, undefined);
	}
});

test("evidence uses complete sentence units and exact UTF-16 slices, preserving Unicode and duplicate wording", () => {
	const answer = "  🧪 I do not freeze it.\nI do not freeze it.  ";
	const units = answerUnits(answer);
	assert.equal(units.length, 2);
	assert.notEqual(units[0].id, units[1].id);
	for (const unit of units)
		assert.equal(answer.slice(unit.start, unit.end), unit.text);
	const value = { ...input(), answer },
		result = assembleFeedback(value, proposed(value));
	assert.equal(result.status, "feedback_draft");
	assert.equal(result.findings[1].candidateEvidence.start, units[1].start);
});

test("fabricated wording, source-to-answer laundering and negation cherry-picking reject the entire response", () => {
	const value = {
		...input(),
		answer: "I do not think const freezes this object. Another point follows.",
	};
	for (const quote of [
		"const freezes this object.",
		"I think const freezes this object.",
		value.criteria[0].reference.text,
	]) {
		const response = proposed(value);
		response.criteria[0].answerQuote = quote;
		const result = assembleFeedback(value, response);
		assert.equal(result.reason, "invalid_evidence");
		assert.deepEqual(result.findings, []);
	}
});

test("wrong reference, partial reference, extra fields, unknown units and missing/duplicate criteria cannot earn credit", () => {
	const value = input();
	const variants = [
		(r) => {
			r.criteria[0].referenceQuote = value.criteria[1].reference.text;
		},
		(r) => {
			r.criteria[0].referenceQuote = "cannot be reassigned";
		},
		(r) => {
			r.criteria[0].answerUnitID = "P1";
		},
		(r) => {
			r.answerDraft = "I led 12 engineers";
		},
		(r) => {
			r.criteria[0].rationale = "unvalidated prose";
		},
		(r) => {
			r.criteria.pop();
		},
		(r) => {
			r.criteria[1] = r.criteria[0];
		},
	];
	for (const mutate of variants) {
		const r = proposed(value);
		mutate(r);
		assert.ok(validateFeedback(value, r).length);
	}
});

test("correctness and coverage remain separate for incorrect, incomplete and unaddressed answers", () => {
	const value = input();
	for (const [labels, verdict, coverage] of [
		[["contradicted", "contradicted"], "incorrect", "complete"],
		[["supported", "not_addressed"], "correct", "partial"],
		[["supported", "contradicted"], "mixed", "complete"],
		[["not_addressed", "not_addressed"], "not_assessable", "none"],
		[["supported", "uncertain"], "needs_verification", "needs_review"],
	]) {
		const result = assembleFeedback(value, proposed(value, labels));
		assert.equal(result.verdict, verdict);
		assert.equal(result.coverage, coverage);
	}
});

test("missing or uncertain comparisons cannot carry invented support or reference evidence", () => {
	for (const label of ["not_addressed", "uncertain"]) {
		const r = proposed(input(), [label, "supported"]);
		r.criteria[0].referenceQuote = input().criteria[0].reference.text;
		assert.ok(validateFeedback(input(), r).length);
	}
});

test("exact quotation alone does not establish semantic correctness or release qualification", () => {
	const value = input("f02"); // Intentionally pair a false answer with model 'supported' labels.
	const result = assembleFeedback(value, proposed(value));
	assert.equal(result.status, "feedback_draft");
	assert.equal(result.reviewRequired, true);
	assert.match(result.notice, /not semantic correctness/);
	assert.equal(result.approved, undefined);
	assert.equal(result.accuracy, undefined);
});

test("engine failure, timeout and pre-cancel withhold all feedback and preserve truthful call accounting", async () => {
	assert.equal(
		(
			await evaluateFeedback(input(), async () => {
				throw Error("Offline");
			})
		).reason,
		"engine_error",
	);
	let calls = 0;
	const cancelled = new AbortController();
	cancelled.abort();
	const result = await evaluateFeedback(
		input(),
		() => {
			calls++;
		},
		{ signal: cancelled.signal },
	);
	assert.equal(result.reason, "cancelled");
	assert.equal(result.modelCalled, false);
	assert.equal(calls, 0);
	const timeout = await evaluateFeedback(
		input(),
		() => new Promise(() => {}),
		{ timeoutMs: 5 },
	);
	assert.equal(timeout.reason, "timeout");
	assert.equal(timeout.modelCalled, true);
	assert.deepEqual(timeout.findings, []);
});

test("late outputs cannot replace a withheld result and caller mutation cannot change quoted source", async () => {
	const value = input();
	let finish;
	const pending = evaluateFeedback(
		value,
		() =>
			new Promise((resolve) => {
				finish = resolve;
			}),
		{ timeoutMs: 5 },
	);
	const result = await pending;
	finish(proposed(value));
	await Promise.resolve();
	assert.equal(result.reason, "timeout");
	assert.deepEqual(result.findings, []);
	const answer = value.answer;
	const safe = await evaluateFeedback(value, async () => {
		value.answer = "Replaced after dispatch";
		return proposed({ ...value, answer });
	});
	assert.equal(safe.status, "feedback_draft");
	for (const finding of safe.findings)
		assert.equal(
			answer.slice(
				finding.candidateEvidence.start,
				finding.candidateEvidence.end,
			),
			finding.candidateEvidence.quote,
		);
});

test("schemas permit only the task-specific criteria response and supplied IDs", () => {
	const schema = feedbackSchema(input());
	assert.deepEqual(schema.required, ["criteria"]);
	assert.equal(schema.additionalProperties, false);
	assert.deepEqual(
		schema.properties.criteria.items.properties.criterionID.enum,
		["C1", "C2"],
	);
	assert.throws(() => feedbackSchema(input("b01")), /withheld/);
});

test("blind review packet has all inputs and sources, without author labels, splits or outputs", () => {
	const packet = makeFeedbackReviewPacket(
		corpus,
		"corpus-hash",
		"protocol-hash",
	);
	assert.equal(packet.cases.length, 24);
	for (const row of packet.cases) {
		assert.equal(row.expected, undefined);
		assert.equal(row.split, undefined);
		assert.equal(row.output, undefined);
		assert.equal(row.annotation.verdict, null);
		assert.deepEqual(row.input, input(row.id));
	}
	assert.ok(checkFeedbackReviewPacket(packet, packet).length);
});

test("review checker rejects stale inputs, duplicate cases and incomplete attestations without certifying expertise", () => {
	const packet = makeFeedbackReviewPacket(
		corpus,
		"corpus-hash",
		"protocol-hash",
	);
	const returned = structuredClone(packet);
	returned.corpusSHA256 = "other";
	assert.match(checkFeedbackReviewPacket(packet, returned)[0], /frozen/);
	returned.corpusSHA256 = packet.corpusSHA256;
	returned.reviewer.name = 42;
	returned.cases[1] = returned.cases[0];
	const errors = checkFeedbackReviewPacket(packet, returned);
	assert.ok(errors.some((e) => e.includes("attestation")));
	assert.ok(errors.some((e) => e.includes("duplicate")));
});

test("complete synthetic review can be structurally checked, while changed evidence is rejected", () => {
	const packet = makeFeedbackReviewPacket(
			corpus,
			"corpus-hash",
			"protocol-hash",
		),
		returned = structuredClone(packet);
	returned.reviewer = {
		name: "Unit-test fixture, not a real reviewer",
		technicalExpertise: "Simulated for validator testing only",
		independentOfCaseAuthor: true,
		didNotSeeAuthorLabelsOrModelOutputs: true,
		completedAt: "2026-12-14T00:00:00Z",
	};
	for (const row of returned.cases) {
		const expected = corpus.cases.find((c) => c.id === row.id).expected;
		row.annotation = {
			rubricAdequate: true,
			preconditionReason: expected.reason ?? "none",
			verdict: expected.verdict,
			coverage: expected.coverage,
			judgments:
				expected.judgments ??
				Object.fromEntries(
					Object.keys(row.annotation.judgments).map((k) => [
						k,
						"withheld",
					]),
				),
			rationale: "Synthetic test annotation; never a real approval.",
			evidenceAndValidAlternatives: "Unit test only.",
		};
	}
	assert.deepEqual(checkFeedbackReviewPacket(packet, returned), []);
	returned.cases[0].input = Object.fromEntries(
		Object.entries(returned.cases[0].input).reverse(),
	);
	assert.deepEqual(checkFeedbackReviewPacket(packet, returned), []);
	returned.cases[0].input.answer = "Altered source evidence";
	assert.ok(
		checkFeedbackReviewPacket(packet, returned).some((e) =>
			e.includes("changed review input"),
		),
	);
});

test("actual quotation evidence survives criterion reordering; one bad row withholds all credit", () => {
	const value = input(),
		response = proposed(value);
	response.criteria.reverse();
	assert.equal(assembleFeedback(value, response).status, "feedback_draft");
	response.criteria[1].answerQuote = "Copied from a resume";
	const result = assembleFeedback(value, response);
	assert.equal(result.status, "withheld");
	assert.deepEqual(result.findings, []);
});

test("in-flight cancellation aborts the provider and prevents later feedback publication", async () => {
	const controller = new AbortController();
	let aborted = false;
	const result = await evaluateFeedback(
		input(),
		async (_request, _schema, signal) => {
			signal.addEventListener("abort", () => {
				aborted = true;
			});
			controller.abort();
			return new Promise(() => {});
		},
		{ signal: controller.signal },
	);
	assert.equal(aborted, true);
	assert.equal(result.reason, "cancelled");
	assert.equal(result.modelCalled, true);
	assert.deepEqual(result.findings, []);
});
