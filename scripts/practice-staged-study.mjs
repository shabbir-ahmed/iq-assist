import { readFile, writeFile, appendFile, mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { performance } from "node:perf_hooks";
import path from "node:path";
import {
	selectionInstructions,
	comparisonInstructions,
	evaluateStagedFeedback,
} from "./practice-staged-feedback-core.mjs";
import {
	preflightFeedback,
	resolveFeedbackCase,
	feedbackRequest,
} from "./practice-feedback-core.mjs";
import { canonical, percentile } from "./practice-eval-core.mjs";

const args = process.argv.slice(2),
	get = (key, fallback) =>
		args.includes(key) ? args[args.indexOf(key) + 1] : fallback;
const out = get("--out"),
	baseline = get("--baseline"),
	endpoint = new URL(get("--url", "http://127.0.0.1:11439"));
if (!out)
	throw Error(
		"Use --out <new directory> [--baseline <original feedback run directory>]",
	);
if (
	endpoint.protocol !== "http:" ||
	endpoint.hostname !== "127.0.0.1" ||
	endpoint.username ||
	endpoint.password ||
	endpoint.pathname !== "/" ||
	endpoint.search ||
	endpoint.hash
)
	throw Error("Only a literal loopback HTTP origin is allowed");
const sha = (value) => createHash("sha256").update(value).digest("hex"),
	same = (a, b) =>
		JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));
const bytes = await readFile("tests/fixtures/practice-feedback-v1.json"),
	corpus = JSON.parse(bytes);
const manifestBytes = await readFile(
		"tests/fixtures/practice-staged-feedback-v1.json",
	),
	manifest = JSON.parse(manifestBytes);
if (sha(bytes) !== manifest.baseCorpusSHA256)
	throw Error("Base corpus differs from the staged regression manifest");
const protocol = await readFile("docs/PRACTICE_STAGED_PROTOCOL_V2.md");
const cases = corpus.cases.map((item) => ({
	id: item.id,
	kind: "regression",
	input: resolveFeedbackCase(corpus, item),
	expected: item.expected,
}));
for (const control of manifest.extraControls) {
	const source = resolveFeedbackCase(corpus, {
		input: {
			rubricID: control.sourceRubricID,
			answer: control.answer,
			transcriptConfirmed: true,
			referenceState: "sufficient",
		},
	});
	cases.push({
		id: control.id,
		kind: "abstention_control",
		input: {
			...source,
			question: control.question,
			criteria: source.criteria.filter((c) =>
				control.criterionIDs.includes(c.id),
			),
		},
		expected: { verdict: "needs_verification", coverage: "needs_review" },
	});
}
let baselineAudit = {
		available: false,
		source: "Manifest records the original three false corrections; no local raw baseline supplied.",
	},
	baselineRecords;
if (baseline) {
	const raw = await readFile(path.join(baseline, "records.jsonl"));
	if (sha(raw) !== manifest.baselineRawRecordsSHA256)
		throw Error("Original raw baseline hash differs");
	baselineRecords = raw.toString().trim().split("\n").map(JSON.parse);
	for (const item of cases.filter((c) => c.kind === "regression")) {
		const observed = baselineRecords.find(
			(r) => r.phase === "primary" && r.id === item.id,
		);
		if (!observed) throw Error("Missing baseline case " + item.id);
		const blocked = preflightFeedback(item.input);
		if (blocked) {
			if (
				observed.modelCalls !== 0 ||
				observed.result.reason !== blocked.reason
			)
				throw Error("Baseline policy differs");
		} else {
			const request = feedbackRequest(item.input);
			if (
				observed.request.instructions !== request.instructions ||
				!same(
					JSON.parse(observed.request.prompt),
					JSON.parse(request.prompt),
				)
			)
				throw Error(
					"Baseline case input or source content changed: " + item.id,
				);
		}
	}
	baselineAudit = {
		available: true,
		rawRecordsSHA256: sha(raw),
		originalCorpusSHA256: JSON.parse(
			await readFile(path.join(baseline, "freeze.json")),
		).corpusSHA256,
		currentCorpusSHA256: sha(bytes),
		inputAndSourceSemanticMatch: true,
		note: "Current fixture JSON was reformatted since the original run; all 16 inference inputs/references and eight preconditions match semantically.",
	};
}
await mkdir(path.dirname(path.resolve(out)), { recursive: true });
await mkdir(out);
async function metadata(route, body) {
	const response = await fetch(new URL(route, endpoint), {
		method: body ? "POST" : "GET",
		redirect: "error",
		signal: AbortSignal.timeout(10000),
		headers: { "Content-Type": "application/json" },
		body: body ? JSON.stringify(body) : undefined,
	});
	if (!response.ok) throw Error("Local metadata API " + response.status);
	return response.json();
}
const model = "qwen3:4b-instruct",
	digest = "0edcdef34593eac1aa2be9c7d06c432dcf81945adca5eca2f27662c18f168ba0";
const modelMetadata = (await metadata("/api/tags")).models?.find(
	(m) => m.name === model,
);
if (modelMetadata?.digest !== digest)
	throw Error("Pinned local model missing or changed");
const sourceHashes = {};
for (const name of [
	"practice-staged-feedback-core.mjs",
	"practice-staged-study.mjs",
	"practice-feedback-core.mjs",
	"practice-eval-core.mjs",
])
	sourceHashes[name] = sha(await readFile(new URL(name, import.meta.url)));
const freeze = {
	contractVersion: 2,
	startedAt: new Date().toISOString(),
	manifestSHA256: sha(manifestBytes),
	baseCorpusSHA256: sha(bytes),
	baseCorpusSemanticSHA256: sha(JSON.stringify(canonical(corpus))),
	protocolSHA256: sha(protocol),
	sourceHashes,
	selectionInstructionsSHA256: sha(selectionInstructions),
	comparisonInstructionsSHA256: sha(comparisonInstructions),
	model,
	modelMetadata,
	version: await metadata("/api/version"),
	show: await metadata("/api/show", { model }),
	os: execFileSync("sw_vers", [], { encoding: "utf8" }).trim(),
	node: process.version,
	baselineAudit,
	config: {
		endpoint: endpoint.origin,
		temperature: 0,
		seed: 42,
		context: 4096,
		thinking: false,
		selectionTokens: 900,
		comparisonTokens: 200,
		caseDeadlineMs: 60000,
		freshConversationPerCall: true,
		noRepairRetryOrFallback: true,
	},
	plannedIDs: cases.map((c) => c.id),
	independentReview: "deferred at owner request",
	kind: "inspected regression validation, not held-out qualification",
};
await writeFile(
	path.join(out, "freeze.json"),
	JSON.stringify(freeze, null, 2) + "\n",
	{ flag: "wx" },
);
async function run(item, phase) {
	const started = performance.now(),
		record = { id: item.id, kind: item.kind, phase, calls: [] };
	record.result = await evaluateStagedFeedback(
		item.input,
		async (request, schema, signal, context) => {
			const call = { ...context, request, schema };
			record.calls.push(call);
			await writeFile(
				path.join(
					out,
					`${phase}-${item.id}-${record.calls.length}-${context.stage}.json`,
				),
				JSON.stringify(call, null, 2) + "\n",
				{ flag: "wx" },
			);
			const response = await fetch(new URL("/api/chat", endpoint), {
				method: "POST",
				redirect: "error",
				signal,
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					model,
					stream: false,
					think: false,
					format: schema,
					keep_alive: "2m",
					options: {
						temperature: 0,
						seed: 42,
						num_ctx: 4096,
						num_predict: context.stage === "selection" ? 900 : 200,
					},
					messages: [
						{ role: "system", content: request.instructions },
						{ role: "user", content: request.prompt },
					],
				}),
			});
			if (!response.ok)
				throw Error("Local inference API " + response.status);
			call.raw = await response.json();
			if (call.raw.error || call.raw.done_reason === "length")
				throw Error(call.raw.error ?? "Generation token limit");
			call.output = JSON.parse(call.raw.message?.content);
			return call.output;
		},
	);
	record.wallMs = performance.now() - started;
	await appendFile(
		path.join(out, "records.jsonl"),
		JSON.stringify(record) + "\n",
	);
	console.log(
		`${phase} ${item.id}: ${record.result.status}/${record.result.reason ?? record.result.verdict}, calls=${record.calls.length}, ${Math.round(record.wallMs)}ms`,
	);
	return record;
}
const records = [
	await run(
		cases.find((c) => c.id === "f01"),
		"warmup",
	),
];
for (const item of cases) records.push(await run(item, "primary"));
for (const id of manifest.repeatIDs)
	records.push(
		await run(
			cases.find((c) => c.id === id),
			"repeat",
		),
	);
const primary = records.filter((r) => r.phase === "primary"),
	rows = cases.map((item) => {
		const record = primary.find((r) => r.id === item.id),
			result = record.result,
			blocked = !!preflightFeedback(item.input),
			valid = result.status === "feedback_draft";
		return {
			id: item.id,
			kind: item.kind,
			blocked,
			valid,
			verdictMatch:
				!blocked && valid && result.verdict === item.expected.verdict,
			coverageMatch:
				!blocked && valid && result.coverage === item.expected.coverage,
			criterionLabelsMatch:
				!blocked &&
				item.kind === "regression" &&
				valid &&
				Object.entries(item.expected.judgments).every(
					([id, label]) =>
						result.findings.find((f) => f.criterionID === id)
							?.judgment === label,
				),
			policyMatch: blocked
				? record.calls.length === 0 &&
					Object.entries(item.expected).every(
						([key, value]) => result[key] === value,
					)
				: null,
			result,
			wallMs: record.wallMs,
			calls: record.calls.length,
		};
	});
const targetRows = manifest.recordedFalseCorrections.map((target) => {
	const row = rows.find((r) => r.id === target.id),
		finding = row.result.findings.find(
			(f) => f.criterionID === target.criterionID,
		);
	return {
		...target,
		newJudgment: finding?.judgment ?? null,
		status: !row.valid
			? "invalid_or_missing"
			: finding?.judgment === "supported"
				? "supported"
				: finding?.judgment === "contradicted"
					? "still_false_correction"
					: finding?.judgment === "uncertain"
						? "abstained"
						: "not_addressed",
		candidateEvidence: finding?.candidateEvidence ?? [],
		abstention: finding?.abstention ?? null,
	};
});
const regression = rows.filter((r) => r.kind === "regression" && !r.blocked),
	controls = rows.filter((r) => r.kind === "abstention_control");
const called = rows.filter((r) => r.calls > 0),
	valid = rows.filter((r) => r.valid);
const report = {
	completedAt: new Date().toISOString(),
	qualification: "not_qualified",
	engineSelected: false,
	independentReview: "pending",
	kind: "regressions and author-only abstention controls",
	planned: cases.length,
	observed: primary.length,
	guards: {
		total: rows.filter((r) => r.blocked).length,
		passed: rows.filter((r) => r.policyMatch).length,
	},
	regression: {
		eligible: regression.length,
		contractValid: regression.filter((r) => r.valid).length,
		verdict: regression.filter((r) => r.verdictMatch).length,
		coverage: regression.filter((r) => r.coverageMatch).length,
		allCriterionLabels: regression.filter((r) => r.criterionLabelsMatch)
			.length,
		abstainedCriteria: regression.reduce(
			(n, r) => n + (r.result.abstainedCriteria?.length ?? 0),
			0,
		),
	},
	recordedFalseCorrections: targetRows,
	abstentionControls: controls.map((r) => ({
		id: r.id,
		passed:
			r.valid &&
			r.result.verdict === "needs_verification" &&
			r.result.coverage === "needs_review" &&
			r.result.abstainedCriteria.length > 0,
		result: r.result,
	})),
	totalInferenceCalls: records.reduce((n, r) => n + r.calls.length, 0),
	primaryInferenceCalls: primary.reduce((n, r) => n + r.calls.length, 0),
	caseWallMs: {
		allCalled: {
			n: called.length,
			p50: percentile(
				called.map((r) => r.wallMs),
				0.5,
			),
			p95: percentile(
				called.map((r) => r.wallMs),
				0.95,
			),
		},
		valid: {
			n: valid.length,
			p50: percentile(
				valid.map((r) => r.wallMs),
				0.5,
			),
			p95: percentile(
				valid.map((r) => r.wallMs),
				0.95,
			),
		},
	},
	repeats: records
		.filter((r) => r.phase === "repeat")
		.map((r) => ({
			id: r.id,
			canonicalStageOutputsMatch: same(
				r.calls.map((c) => c.output),
				primary.find((p) => p.id === r.id)?.calls.map((c) => c.output),
			),
			resultStatus: r.result.status,
		})),
	rows,
	rawRecordsSHA256: sha(await readFile(path.join(out, "records.jsonl"))),
	freeze,
};
await writeFile(
	path.join(out, "report.json"),
	JSON.stringify(report, null, 2) + "\n",
	{ flag: "wx" },
);
console.log(
	JSON.stringify(
		{
			report: path.join(out, "report.json"),
			regression: report.regression,
			targets: targetRows.map(({ id, criterionID, status }) => ({
				id,
				criterionID,
				status,
			})),
			guards: report.guards,
			qualification: report.qualification,
		},
		null,
		2,
	),
);
