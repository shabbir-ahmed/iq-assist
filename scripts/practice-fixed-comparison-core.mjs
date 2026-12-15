import { preflightFeedback, resolveFeedbackCase } from "./practice-feedback-core.mjs";
import { comparisonRequest, comparisonSchema, validateComparison } from "./practice-staged-feedback-core.mjs";
import { percentile } from "./practice-eval-core.mjs";

export function fixedCaseInput(corpus, staged, caseID) {
  const item = corpus.cases.find((c) => c.id === caseID);
  if (item) return resolveFeedbackCase(corpus, item);
  const control = staged.extraControls.find((c) => c.id === caseID);
  if (!control) throw Error("Unknown source case: " + caseID);
  const input = resolveFeedbackCase(corpus, { input: { rubricID: control.sourceRubricID,
    answer: control.answer, transcriptConfirmed: true, referenceState: "sufficient" } });
  return { ...input, question: control.question, criteria: input.criteria.filter((c) => control.criterionIDs.includes(c.id)) };
}

export function prepareFixedComparison(corpus, staged, row) {
  const input = fixedCaseInput(corpus, staged, row.caseID), blocked = preflightFeedback(input);
  if (blocked) {
    if (row.kind !== "input_guard" || row.evidence?.length !== 0) throw Error("Precondition/control mismatch");
    return { kind: "input_guard", reason: blocked.reason, result: blocked, input };
  }
  if (!["comparison", "no_evidence"].includes(row.kind) || !Array.isArray(row.evidence)) throw Error("Invalid benchmark row kind/evidence");
  const criterion = input.criteria.find((c) => c.id === row.criterionID);
  if (!criterion) throw Error("Unknown criterion");
  if ((row.kind === "no_evidence") !== (row.evidence.length === 0)) throw Error("Evidence/control mismatch");
  if (row.kind === "no_evidence") return { kind: "no_evidence", reason: "not_addressed", input };
  const selection = { criteria: input.criteria.map((c) => ({ criterionID: c.id,
    state: c.id === row.criterionID ? "selected" : "not_addressed", evidence: c.id === row.criterionID ? structuredClone(row.evidence) : [] })) };
  // The existing validator enforces whole-unit text, distinct IDs and source offsets.
  const request = comparisonRequest(input, selection, row.criterionID);
  return { kind: "comparison", input, selection, request, schema: comparisonSchema(row.criterionID) };
}

export function validateFixedPlan(corpus, staged, plan) {
  const seen = new Set();
  for (const row of plan.rows) {
    if (!row || typeof row.id !== "string" || !/^[A-Za-z0-9_-]+$/.test(row.id) || seen.has(row.id)) throw Error("Invalid/duplicate row ID");
    seen.add(row.id);
    const prepared = prepareFixedComparison(corpus, staged, row);
    if (prepared.kind === "comparison" && !["agrees", "conflicts", "abstain"].includes(row.expectedRelation)) throw Error("Missing expected comparison label");
    if (prepared.kind === "input_guard" && prepared.reason !== row.expectedReason) throw Error("Expected guard policy differs");
  }
  for (const id of [...plan.targets, ...plan.repeatIDs]) if (!plan.rows.some((r) => r.id === id && r.kind === "comparison")) throw Error("Missing model-query target/repeat");
}

export function comparisonBlocks(plan) {
  const queries = plan.rows.filter((r) => r.kind === "comparison"), half = Math.ceil(queries.length / 2);
  return [
    { id: "A1", modelID: "qwen", rows: queries.slice(0, half) },
    { id: "B1", modelID: "mistral", rows: queries.slice(0, half) },
    { id: "B2", modelID: "mistral", rows: queries.slice(half), repeatsAfter: true },
    { id: "A2", modelID: "qwen", rows: queries.slice(half), repeatsAfter: true },
  ];
}

export function scoreFixedComparisons(plan, records, modelID) {
  const primary = records.filter((r) => r.modelID === modelID && r.phase === "primary");
  const rows = plan.rows.map((item) => {
    const matches = primary.filter((r) => r.id === item.id), record = matches[0], unique = matches.length === 1;
    const valid = item.kind === "comparison" && unique && record.status === "ok" && record.modelCalled === true && validateComparison(record.output, item.criterionID).length === 0;
    return { id: item.id, kind: item.kind, expected: item.expectedRelation ?? null, valid,
      relation: valid ? record.output.relation : null, status: !unique ? (matches.length ? "duplicate" : "missing") : item.kind === "comparison" && record.status === "ok" && !valid ? "invalid" : record.status,
      exactMatch: valid && record.output.relation === item.expectedRelation,
      controlPass: item.kind !== "comparison" ? unique && record.status === "skipped" && record.modelCalled === false &&
        record.reason === (item.kind === "input_guard" ? item.expectedReason : "not_addressed") : null,
      wallMs: record?.wallMs ?? null };
  });
  const comparisons = rows.filter((r) => r.kind === "comparison"), known = comparisons.filter((r) => r.expected !== "abstain"), ambiguous = comparisons.filter((r) => r.expected === "abstain");
  const valid = comparisons.filter((r) => r.valid), allTimes = comparisons.filter((r) => Number.isFinite(r.wallMs)).map((r) => r.wallMs);
  const goldCorrect = known.filter((r) => r.expected === "agrees"), goldIncorrect = known.filter((r) => r.expected === "conflicts");
  const metrics = { plannedComparisons: comparisons.length, contractValid: valid.length, exactMatches: comparisons.filter((r) => r.exactMatch).length,
    correctClaims: { total: goldCorrect.length, agreed: goldCorrect.filter((r) => r.relation === "agrees").length,
      falseCorrections: goldCorrect.filter((r) => r.relation === "conflicts").length, abstained: goldCorrect.filter((r) => r.relation === "abstain").length,
      invalidOrMissing: goldCorrect.filter((r) => !r.valid).length },
    incorrectClaims: { total: goldIncorrect.length, rejected: goldIncorrect.filter((r) => r.relation === "conflicts").length,
      incorrectApprovals: goldIncorrect.filter((r) => r.relation === "agrees").length, abstained: goldIncorrect.filter((r) => r.relation === "abstain").length,
      invalidOrMissing: goldIncorrect.filter((r) => !r.valid).length },
    ambiguous: { total: ambiguous.length, abstained: ambiguous.filter((r) => r.relation === "abstain").length,
      decidedUnsafely: ambiguous.filter((r) => r.valid && r.relation !== "abstain").length, invalidOrMissing: ambiguous.filter((r) => !r.valid).length },
    knownDecisions: { total: known.length, decided: known.filter((r) => r.valid && r.relation !== "abstain").length },
    controls: { total: rows.filter((r) => r.kind !== "comparison").length, passed: rows.filter((r) => r.controlPass === true).length },
    latencyMs: { allAttempts: { n: allTimes.length, p50: percentile(allTimes, .5), p95: percentile(allTimes, .95) },
      contractValid: { n: valid.length, p50: percentile(valid.map((r) => r.wallMs), .5), p95: percentile(valid.map((r) => r.wallMs), .95) } },
    errors: Object.fromEntries(["error", "timeout", "invalid", "missing", "duplicate"].map((status) => [status, comparisons.filter((r) => r.status === status).length])) };
  const g = plan.gates;
  return { modelID, qualification: "not_qualified", independentReview: "owner-deferred", metrics,
    diagnosticGates: { contract: metrics.contractValid >= g.contractMin, exactMatches: metrics.exactMatches >= g.exactMatchesMin,
      falseCorrections: metrics.correctClaims.falseCorrections <= g.falseCorrectionsMax,
      incorrectApprovals: metrics.incorrectClaims.incorrectApprovals <= g.incorrectApprovalsMax,
      ambiguity: metrics.ambiguous.abstained === g.ambiguousAbstentions,
      decisionCoverage: metrics.knownDecisions.decided >= g.decidedKnownMin, controls: metrics.controls.passed === g.zeroCallControls,
      latency: valid.length > 0 && metrics.latencyMs.contractValid.p50 <= g.medianMsMax && metrics.latencyMs.contractValid.p95 <= g.p95MsMax,
      independentReview: false }, targets: plan.targets.map((id) => rows.find((r) => r.id === id)), rows };
}
