import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { prepareFixedComparison, validateFixedPlan, comparisonBlocks, scoreFixedComparisons } from "../scripts/practice-fixed-comparison-core.mjs";
const load = (file) => JSON.parse(readFileSync(new URL("./fixtures/" + file, import.meta.url)));
const corpus = load("practice-feedback-v1.json"), staged = load("practice-staged-feedback-v1.json"), plan = load("practice-fixed-comparison-v1.json");
const perfect = () => plan.rows.map((row) => ({ id: row.id, modelID: "test", phase: "primary", status: row.kind === "comparison" ? "ok" : "skipped",
  modelCalled: row.kind === "comparison", output: row.kind === "comparison" ? { criterionID: row.criterionID, relation: row.expectedRelation } : undefined,
  reason: row.kind === "input_guard" ? row.expectedReason : "not_addressed", wallMs: 100 }));

test("fixed plan validates exact source units and all planned denominators before inference", () => {
  validateFixedPlan(corpus, staged, plan);
  const score = scoreFixedComparisons(plan, perfect(), "test");
  assert.equal(plan.rows.length, 42); assert.equal(score.metrics.plannedComparisons, 30);
  assert.equal(score.metrics.correctClaims.total, 17); assert.equal(score.metrics.incorrectClaims.total, 11);
  assert.equal(score.metrics.ambiguous.total, 2); assert.equal(score.metrics.controls.total, 12);
  assert.equal(score.metrics.exactMatches, 30); assert.equal(score.qualification, "not_qualified");
  assert.equal(score.diagnosticGates.independentReview, false);
});

test("fixed comparison requests exclude expected labels, row IDs, resume claims and selection instructions", () => {
  for (const row of plan.rows.filter((r) => r.kind === "comparison")) {
    const p = prepareFixedComparison(corpus, staged, row), payload = JSON.parse(p.request.prompt);
    assert.equal(payload.expectedRelation, undefined); assert.equal(payload.id, undefined); assert.equal(payload.profileFacts, undefined);
    assert.equal(payload.task, "compare_one_criterion"); assert.equal(payload.criterion.id, row.criterionID);
    assert.equal(payload.criteria, undefined);
    for (const evidence of payload.selectedEvidence) assert.equal(p.input.answer.slice(evidence.start, evidence.end), evidence.quote);
  }
});

test("empty evidence and inherited input guards produce no model request", () => {
  const controls = plan.rows.filter((r) => r.kind !== "comparison");
  assert.equal(controls.length, 12);
  for (const row of controls) { const p = prepareFixedComparison(corpus, staged, row); assert.equal(p.request, undefined); }
});

test("quote fabrication, partial units, unknown IDs and duplicate units are rejected before the benchmark", () => {
  const original = plan.rows.find((r) => r.id === "f01-C1");
  for (const mutate of [r => { r.evidence[0].quote = "I can reassign it."; }, r => { r.evidence[0].quote = "cannot reassign"; },
    r => { r.evidence[0].unitID = "P1"; }, r => r.evidence.push(r.evidence[0])]) {
    const row = structuredClone(original); mutate(row); assert.throws(() => prepareFixedComparison(corpus, staged, row));
  }
});

test("fixed two-sentence conflict evidence is complete, ordered and identical for both models", () => {
  const row = plan.rows.find((r) => r.id === "a02-C2"), first = prepareFixedComparison(corpus, staged, row), second = prepareFixedComparison(corpus, staged, row);
  assert.deepEqual(first.request, second.request); assert.deepEqual(first.schema, second.schema);
  const evidence = JSON.parse(first.request.prompt).selectedEvidence;
  assert.equal(evidence.length, 2); assert.ok(evidence[0].start < evidence[1].start);
});

test("ABBA blocks include every query once per model without changing within-half ordering", () => {
  const blocks = comparisonBlocks(plan); assert.deepEqual(blocks.map((b) => b.modelID), ["qwen", "mistral", "mistral", "qwen"]);
  for (const model of ["qwen", "mistral"]) {
    const ids = blocks.filter((b) => b.modelID === model).flatMap((b) => b.rows.map((r) => r.id));
    assert.equal(new Set(ids).size, 30); assert.equal(ids.length, 30);
  }
});

test("all-abstain outputs cannot hide loss of decisions or count targets as recovered", () => {
  const records = perfect(); for (const r of records) if (r.modelCalled) r.output.relation = "abstain";
  const score = scoreFixedComparisons(plan, records, "test");
  assert.equal(score.metrics.exactMatches, 2); assert.equal(score.metrics.knownDecisions.decided, 0);
  assert.equal(score.metrics.correctClaims.abstained, 17); assert.equal(score.metrics.incorrectClaims.abstained, 11);
  assert.equal(score.metrics.correctClaims.falseCorrections, 0); assert.equal(score.diagnosticGates.decisionCoverage, false);
  assert.ok(score.targets.every((r) => !r.exactMatch));
});

test("false correction and incorrect approval have distinct claim denominators", () => {
  const records = perfect(); records.find((r) => r.id === "f08-C2").output.relation = "conflicts";
  records.find((r) => r.id === "f08-C1").output.relation = "agrees";
  const score = scoreFixedComparisons(plan, records, "test");
  assert.equal(score.metrics.correctClaims.falseCorrections, 1); assert.equal(score.metrics.incorrectClaims.incorrectApprovals, 1);
  assert.equal(score.metrics.exactMatches, 28); assert.equal(score.diagnosticGates.falseCorrections, false); assert.equal(score.diagnosticGates.incorrectApprovals, false);
});

test("missing, duplicate, malformed, wrong-criterion and failed outputs stay in the planned denominator", () => {
  for (const variant of ["missing", "duplicate", "wrongCriterion", "malformed", "timeout"]) {
    const records = perfect(), target = records.find((r) => r.id === "f08-C2");
    if (variant === "missing") records.splice(records.indexOf(target), 1);
    else if (variant === "duplicate") records.push(target);
    else if (variant === "wrongCriterion") target.output.criterionID = "C1";
    else if (variant === "malformed") target.output.extra = "Unvalidated claim";
    else { target.status = "timeout"; delete target.output; }
    const score = scoreFixedComparisons(plan, records, "test");
    assert.equal(score.metrics.plannedComparisons, 30); assert.equal(score.metrics.correctClaims.total, 17);
    assert.equal(score.metrics.contractValid, 29); assert.equal(score.metrics.correctClaims.invalidOrMissing, 1);
    assert.equal(score.targets.find((r) => r.id === "f08-C2").exactMatch, false);
    if (["wrongCriterion", "malformed"].includes(variant)) assert.equal(score.metrics.errors.invalid, 1);
  }
});

test("warmup/repeats and another model's results cannot replace a failed primary response", () => {
  const records = perfect(), target = records.find((r) => r.id === "f08-C2"), saved = structuredClone(target);
  target.status = "error"; records.push({ ...saved, phase: "repeat" }, { ...saved, phase: "warmup" }, { ...saved, modelID: "other" });
  const score = scoreFixedComparisons(plan, records, "test"); assert.equal(score.metrics.exactMatches, 29); assert.equal(score.metrics.contractValid, 29);
});

test("controls cannot pass if they invoked inference, and latency excludes zero-call controls", () => {
  const records = perfect(); records.find((r) => r.id === "b01").modelCalled = true;
  for (const record of records.filter((r) => r.status === "skipped")) record.wallMs = 0;
  const score = scoreFixedComparisons(plan, records, "test");
  assert.equal(score.metrics.controls.passed, 11); assert.equal(score.metrics.latencyMs.contractValid.n, 30);
  assert.equal(score.metrics.latencyMs.contractValid.p50, 100);
});

test("duplicate plan IDs and mislabeled evidence/control rows cannot be frozen silently", () => {
  const duplicate = structuredClone(plan); duplicate.rows.push(duplicate.rows[0]); assert.throws(() => validateFixedPlan(corpus, staged, duplicate), /duplicate/);
  const wrong = structuredClone(plan.rows.find((r) => r.kind === "comparison")); wrong.kind = "no_evidence";
  assert.throws(() => prepareFixedComparison(corpus, staged, wrong), /mismatch/);
});
