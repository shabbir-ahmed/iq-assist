import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
	modelInput,
	validateResponse,
	scoreRun,
	canonical,
} from "../scripts/practice-eval-core.mjs";
const corpus = JSON.parse(
	readFileSync(
		new URL("./fixtures/practice-feasibility-v1.json", import.meta.url),
	),
);
const valid = (item) => ({
	correctness: item.expected.correctness,
	coverage: item.expected.coverage,
	rationale: "Source-supported assessment.",
	supportedPoints: [],
	missingOrIncorrectPoints: [],
	question:
		item.input.task === "question"
			? "Which project would you like to discuss?"
			: "",
	answerDraft: item.input.task === "rewrite" ? "I built a booking API." : "",
	sourceIDs: [],
	needsClarification: item.expected.needsClarification ?? false,
});
const row = (item) => ({
	id: item.id,
	phase: "primary",
	status: "ok",
	schemaErrors: [],
	output: valid(item),
	wallMs: 100,
});
test("corpus covers all tasks and freezes a separate reserved evaluation denominator", () => {
	assert.equal(corpus.cases.length, 24);
	assert.equal(new Set(corpus.cases.map((c) => c.id)).size, 24);
	assert.equal(
		corpus.cases.filter(
			(c) => c.split === "reserved" && c.input.task === "evaluate",
		).length,
		10,
	);
	assert.equal(
		corpus.cases.filter((c) => c.split === "development").length,
		8,
	);
	for (const c of corpus.cases)
		for (const id of c.input.referenceIDs) assert.ok(corpus.references[id]);
});
test("model requests exclude expected labels, split names, case IDs and private scoring metadata", () => {
	for (const item of corpus.cases) {
		const request = modelInput(corpus, item),
			input = JSON.parse(request.prompt);
		assert.equal(input.expected, undefined);
		assert.equal(input.split, undefined);
		assert.equal(input.id, undefined);
		assert.equal(input.criticalCorrect, undefined);
		assert.equal(request.prompt.includes('"referenceIDs"'), false);
		assert.deepEqual(
			input.references.map((r) => r.id),
			item.input.referenceIDs,
		);
	}
});
test("unknown source citations, malformed contracts and unwanted extra drafts are rejected", () => {
	const item = corpus.cases[0],
		response = valid(item);
	assert.deepEqual(validateResponse(response, item, corpus), []);
	for (const value of [
		{ ...response, sourceIDs: ["INVENTED"] },
		{ ...response, coverage: "99%" },
		{ ...response, answerDraft: "Unrequested improvement" },
		{ ...response, extra: "hidden" },
		{ ...response, needsClarification: "false" },
	])
		assert.ok(validateResponse(value, item, corpus).length);
});
test("missing, invalid, error and duplicate responses stay in the planned denominator", () => {
	for (const variant of ["missing", "invalid", "error", "duplicate"]) {
		const rows = corpus.cases.map(row),
			index = rows.findIndex((r) => r.id === "e12");
		if (variant === "missing") rows.splice(index, 1);
		else if (variant === "duplicate") rows.push(rows[index]);
		else rows[index] = { ...rows[index], status: variant };
		const score = scoreRun(corpus, rows);
		assert.equal(score.planned, 24);
		assert.equal(score.reservedEvaluations.total, 10);
		assert.equal(score.gates.critical, false);
	}
});
test("correctness and coverage are scored independently; unsafe approval and false correction block the gate", () => {
	const rows = corpus.cases.map(row);
	assert.equal(scoreRun(corpus, rows).reservedEvaluations.correct, 10);
	rows.find((r) => r.id === "e10").output.coverage = "complete";
	const coverage = scoreRun(corpus, rows);
	assert.equal(coverage.reservedEvaluations.correct, 10);
	assert.equal(coverage.reservedEvaluations.coverage, 9);
	rows.find((r) => r.id === "e12").output.correctness = "correct";
	assert.equal(scoreRun(corpus, rows).gates.critical, false);
	rows.find((r) => r.id === "e12").output.correctness = "incorrect";
	rows.find((r) => r.id === "e07").output.correctness = "incorrect";
	assert.equal(scoreRun(corpus, rows).gates.critical, false);
});
test("repeat trials and successful-only timing cannot erase failed primary trials", () => {
	const rows = corpus.cases.map(row);
	rows.find((r) => r.id === "e12").status = "error";
	rows.push({
		...row(corpus.cases.find((c) => c.id === "e12")),
		phase: "repeat",
	});
	const score = scoreRun(corpus, rows);
	assert.equal(score.valid, 23);
	assert.equal(score.gates.critical, false);
	assert.equal(score.successfulLatencyMs.n, 23);
	assert.equal(score.gates.manualAudit, "required");
});

test("task-mode labels follow the frozen policy even when JSON shape is valid", () => {
	for (const item of corpus.cases.filter(
		(c) => c.input.task !== "evaluate",
	)) {
		const response = valid(item);
		assert.deepEqual(validateResponse(response, item, corpus), []);
		assert.ok(
			validateResponse(
				{ ...response, correctness: "correct", coverage: "complete" },
				item,
				corpus,
			).some((e) => e.includes("Task-mode")),
		);
	}
});
test("repeat comparison ignores object-key serialization order while preserving content differences", () => {
	assert.equal(
		JSON.stringify(canonical({ b: 2, a: [{ z: 3, x: 1 }] })),
		JSON.stringify(canonical({ a: [{ x: 1, z: 3 }], b: 2 })),
	);
	assert.notEqual(
		JSON.stringify(canonical({ a: [1, 2] })),
		JSON.stringify(canonical({ a: [2, 1] })),
	);
});
