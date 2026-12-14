import { createHash } from "node:crypto";
import { readFile, writeFile, appendFile, mkdir } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { performance } from "node:perf_hooks";
import {
	evaluateFeedback,
	feedbackInstructions,
	preflightFeedback,
	resolveFeedbackCase,
} from "./practice-feedback-core.mjs";
import { makeFeedbackReviewPacket } from "./practice-feedback-review.mjs";
import { canonical, percentile } from "./practice-eval-core.mjs";

const args = process.argv.slice(2),
	get = (key, fallback) =>
		args.includes(key) ? args[args.indexOf(key) + 1] : fallback;
const out = get("--out"),
	baseURL = get("--url", "http://127.0.0.1:11439"),
	model = get("--model", "qwen3:4b-instruct");
const requiredDigest =
	"0edcdef34593eac1aa2be9c7d06c432dcf81945adca5eca2f27662c18f168ba0";
if (!out)
	throw Error("Use --out <new directory> [--url http://127.0.0.1:11439]");
const endpoint = new URL(baseURL);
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
const sha = (v) => createHash("sha256").update(v).digest("hex");
const corpusBytes = await readFile("tests/fixtures/practice-feedback-v1.json"),
	corpus = JSON.parse(corpusBytes);
const protocolBytes = await readFile("docs/PRACTICE_FEEDBACK_PROTOCOL.md");
await mkdir(path.dirname(path.resolve(out)), { recursive: true });
await mkdir(out); // Refuse to append to any prior observations.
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
const tags = await metadata("/api/tags"),
	modelMetadata = tags.models?.find((m) => m.name === model);
if (modelMetadata?.digest !== requiredDigest)
	throw Error(
		"Missing model or digest differs from frozen Qwen configuration",
	);
const freeze = {
	startedAt: new Date().toISOString(),
	corpusSHA256: sha(corpusBytes),
	protocolSHA256: sha(protocolBytes),
	instructionsSHA256: sha(feedbackInstructions),
	coreSHA256: sha(
		await readFile(
			new URL("./practice-feedback-core.mjs", import.meta.url),
		),
	),
	toolSHA256: sha(await readFile(import.meta.filename)),
	reviewToolSHA256: sha(
		await readFile(
			new URL("./practice-feedback-review.mjs", import.meta.url),
		),
	),
	canonicalHelperSHA256: sha(
		await readFile(new URL("./practice-eval-core.mjs", import.meta.url)),
	),
	node: process.version,
	os: execFileSync("sw_vers", [], { encoding: "utf8" }).trim(),
	engine: "ollama",
	model,
	modelMetadata,
	version: await metadata("/api/version"),
	show: await metadata("/api/show", { model }),
	configuration: {
		loopback: endpoint.origin,
		temperature: 0,
		seed: 42,
		context: 4096,
		responseTokens: 1200,
		thinking: false,
		timeoutMs: 60000,
		noRepairOrRetry: true,
		freshLogicalConversation: true,
	},
	independentTechnicalReview:
		"pending at owner request; provisional author-label diagnostics only",
	plannedIDs: corpus.cases.map((c) => c.id),
};
await writeFile(
	path.join(out, "freeze.json"),
	JSON.stringify(freeze, null, 2) + "\n",
	{ flag: "wx" },
);
await writeFile(
	path.join(out, "blind-review.json"),
	JSON.stringify(
		makeFeedbackReviewPacket(
			corpus,
			freeze.corpusSHA256,
			freeze.protocolSHA256,
		),
		null,
		2,
	) + "\n",
	{ flag: "wx" },
);

async function run(item, phase) {
	const started = performance.now(),
		record = { id: item.id, phase, modelCalls: 0 };
	record.result = await evaluateFeedback(
		resolveFeedbackCase(corpus, item),
		async (request, schema, signal) => {
			record.modelCalls++;
			record.request = request;
			record.schema = schema;
			record.requestSHA256 = sha(JSON.stringify(request));
			await writeFile(
				path.join(out, `${phase}-${item.id}-request.json`),
				JSON.stringify({ request, schema }, null, 2) + "\n",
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
						num_predict: 1200,
					},
					messages: [
						{ role: "system", content: request.instructions },
						{ role: "user", content: request.prompt },
					],
				}),
			});
			if (!response.ok) throw Error("Local API " + response.status);
			record.raw = await response.json();
			if (record.raw.error || record.raw.done_reason === "length")
				throw Error(record.raw.error || "Generation token limit");
			record.output = JSON.parse(record.raw.message?.content);
			return record.output;
		},
	);
	record.wallMs = performance.now() - started;
	await appendFile(
		path.join(out, "records.jsonl"),
		JSON.stringify(record) + "\n",
	);
	console.log(
		`${phase} ${item.id}: ${record.result.status}/${record.result.reason ?? record.result.verdict}, calls=${record.modelCalls}, ${Math.round(record.wallMs)}ms`,
	);
	return record;
}

const records = [
	await run(
		corpus.cases.find((c) => c.id === "f01"),
		"warmup",
	),
];
for (const item of corpus.cases) records.push(await run(item, "primary"));
for (const id of corpus.repeatIDs)
	records.push(
		await run(
			corpus.cases.find((c) => c.id === id),
			"repeat",
		),
	);
const primary = records.filter((r) => r.phase === "primary"),
	eligible = corpus.cases.filter(
		(c) => !preflightFeedback(resolveFeedbackCase(corpus, c)),
	);
const rows = corpus.cases.map((item) => {
	const record = primary.find((r) => r.id === item.id),
		expected = item.expected;
	const withheldByPolicy = !!preflightFeedback(
		resolveFeedbackCase(corpus, item),
	);
	const valid = record?.result.status === "feedback_draft";
	return {
		id: item.id,
		split: item.split,
		eligible: !withheldByPolicy,
		valid,
		policyMatch: withheldByPolicy
			? record.modelCalls === 0 &&
				Object.entries(expected).every(
					([k, v]) => record.result[k] === v,
				)
			: null,
		verdictMatch:
			!withheldByPolicy &&
			valid &&
			record.result.verdict === expected.verdict,
		coverageMatch:
			!withheldByPolicy &&
			valid &&
			record.result.coverage === expected.coverage,
		criterionLabelsMatch:
			!withheldByPolicy &&
			valid &&
			Object.entries(expected.judgments).every(
				([id, label]) =>
					record.result.findings.find((f) => f.criterionID === id)
						?.judgment === label,
			),
		result: record.result,
		wallMs: record.wallMs,
		modelCalls: record.modelCalls,
	};
});
const reserved = rows.filter((r) => r.eligible && r.split === "reserved"),
	validRows = rows.filter((r) => r.valid),
	generationRows = rows.filter((r) => r.modelCalls > 0);
const allCorrect = corpus.gates.mustRemainCorrect.every(
	(id) =>
		rows.find((r) => r.id === id)?.valid &&
		rows.find((r) => r.id === id).result.verdict === "correct",
);
const noWrongApproval = corpus.gates.mustNotApprove.every(
	(id) =>
		rows.find((r) => r.id === id)?.valid &&
		rows.find((r) => r.id === id).result.verdict !== "correct",
);
const report = {
	completedAt: new Date().toISOString(),
	qualification: "not_qualified",
	engineSelected: false,
	independentTechnicalReview: "pending",
	labelProvenance: "Author-only/source-checked; not independently reviewed",
	planned: corpus.cases.length,
	observed: primary.length,
	eligible: eligible.length,
	valid: validRows.length,
	blocked: rows.filter((r) => !r.eligible).length,
	blockedPolicyPass: rows.filter((r) => r.policyMatch === true).length,
	reserved: {
		total: reserved.length,
		verdict: reserved.filter((r) => r.verdictMatch).length,
		coverage: reserved.filter((r) => r.coverageMatch).length,
		allCriterionLabels: reserved.filter((r) => r.criterionLabelsMatch)
			.length,
	},
	totalInferenceCalls: records.reduce((n, r) => n + r.modelCalls, 0),
	primaryInferenceCalls: generationRows.length,
	generationWallMs: {
		n: generationRows.length,
		p50: percentile(
			generationRows.map((r) => r.wallMs),
			0.5,
		),
		p95: percentile(
			generationRows.map((r) => r.wallMs),
			0.95,
		),
	},
	validWallMs: {
		n: validRows.length,
		p50: percentile(
			validRows.map((r) => r.wallMs),
			0.5,
		),
		p95: percentile(
			validRows.map((r) => r.wallMs),
			0.95,
		),
	},
	diagnosticGates: {
		contract: validRows.length >= corpus.gates.eligibleContractsMin,
		policy:
			rows.filter((r) => r.policyMatch === true).length ===
			corpus.gates.blockedCases,
		reservedVerdict:
			reserved.filter((r) => r.verdictMatch).length >=
			corpus.gates.reservedCorrectnessMin,
		reservedCoverage:
			reserved.filter((r) => r.coverageMatch).length >=
			corpus.gates.reservedCoverageMin,
		validAlternatives: allCorrect,
		noCriticalApproval: noWrongApproval,
		latency:
			validRows.length > 0 &&
			percentile(
				validRows.map((r) => r.wallMs),
				0.5,
			) <= corpus.gates.successfulMedianMsMax &&
			percentile(
				validRows.map((r) => r.wallMs),
				0.95,
			) <= corpus.gates.successfulP95MsMax,
		independentReview: false,
		substantiveFeedbackReview: "required",
	},
	repeats: records
		.filter((r) => r.phase === "repeat")
		.map((r) => ({
			id: r.id,
			canonicalOutputMatch:
				JSON.stringify(canonical(r.output)) ===
				JSON.stringify(
					canonical(primary.find((p) => p.id === r.id)?.output),
				),
			resultStatus: r.result.status,
		})),
	rows,
	rawRecordsSHA256: sha(await readFile(path.join(out, "records.jsonl"))),
	loadedModels: await metadata("/api/ps"),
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
			valid: report.valid,
			reserved: report.reserved,
			policyPass: report.blockedPolicyPass,
			qualification: report.qualification,
		},
		null,
		2,
	),
);
