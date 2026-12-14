import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
import {
	instructions,
	validateResponse,
	scoreRun,
	canonical,
	correctnessLabels,
	coverageLabels,
	percentile,
} from "./practice-eval-core.mjs";
const folder = process.argv[2];
if (!folder) throw Error("Provide a saved study directory.");
const sha = (data) => createHash("sha256").update(data).digest("hex");
const corpusBytes = await readFile(
		"tests/fixtures/practice-feasibility-v1.json",
	),
	corpus = JSON.parse(corpusBytes);
const recordsBytes = await readFile(path.join(folder, "records.jsonl")),
	rows = recordsBytes.toString().trim().split("\n").map(JSON.parse);
const originalBytes = await readFile(path.join(folder, "report.json")),
	original = JSON.parse(originalBytes),
	freeze = original.freeze;
if (
	sha(corpusBytes) !== freeze.corpusSHA256 ||
	sha(instructions) !== freeze.instructionsSHA256 ||
	sha(await readFile("docs/PRACTICE_EVALUATION_CRITERIA.md")) !==
		freeze.criteriaSHA256
)
	throw Error(
		"Frozen inputs/policy differ. Do not silently rescore another study.",
	);
const corrected = rows.map((record) => {
	const item = corpus.cases.find((c) => c.id === record.id);
	if (!item || !record.output || !["ok", "invalid"].includes(record.status))
		return record;
	const schemaErrors = validateResponse(record.output, item, corpus);
	return {
		...record,
		schemaErrors,
		status: schemaErrors.length ? "invalid" : "ok",
	};
});
const report = scoreRun(corpus, corrected),
	primary = rows.filter((r) => r.phase === "primary");
const allTimes = primary
	.filter((r) => r.output && ["ok", "invalid"].includes(r.status))
	.map((r) => r.wallMs);
const reserved = corpus.cases.filter(
	(c) => c.split === "reserved" && c.input.task === "evaluate",
);
const shapeValid = (value) =>
	value &&
	correctnessLabels.includes(value.correctness) &&
	coverageLabels.includes(value.coverage) &&
	["rationale", "question", "answerDraft"].every(
		(k) => typeof value[k] === "string",
	) &&
	["supportedPoints", "missingOrIncorrectPoints", "sourceIDs"].every(
		(k) =>
			Array.isArray(value[k]) &&
			value[k].every((x) => typeof x === "string"),
	) &&
	typeof value.needsClarification === "boolean";
report.provenance = {
	kind: "post-run scoring correction; no new inference",
	reason: "Enforce the already frozen question/rewrite not_applicable labels; compare repeat objects canonically instead of key order. All original outputs/reports remain unchanged.",
	originalReportSHA256: sha(originalBytes),
	rawRecordsSHA256: sha(recordsBytes),
	scorerSHA256: sha(
		await readFile(new URL("./practice-eval-core.mjs", import.meta.url)),
	),
	originalFreeze: freeze,
};
report.diagnostics = {
	scope: "Secondary raw-output diagnostics are not contract-qualified grades and do not change the primary gates.",
	shapeValid: primary.filter((r) => shapeValid(r.output)).length,
	modelGenerationsCompleted: allTimes.length,
	modelGenerationWallMs: {
		n: allTimes.length,
		p50: percentile(allTimes, 0.5),
		p95: percentile(allTimes, 0.95),
	},
	reservedRawLabels: {
		total: reserved.length,
		correctness: reserved.filter(
			(c) =>
				primary.find((r) => r.id === c.id)?.output?.correctness ===
				c.expected.correctness,
		).length,
		coverage: reserved.filter(
			(c) =>
				primary.find((r) => r.id === c.id)?.output?.coverage ===
				c.expected.coverage,
		).length,
	},
	rawCriticalApprovals: corpus.criticalIncorrect.map((id) => ({
		id,
		approved:
			primary.find((r) => r.id === id)?.output?.correctness === "correct",
	})),
};
report.repeatStability = rows
	.filter((r) => r.phase === "repeat")
	.map((r) => {
		const first = primary.find((x) => x.id === r.id);
		return {
			id: r.id,
			canonicalOutputMatch:
				JSON.stringify(canonical(first?.output)) ===
				JSON.stringify(canonical(r.output)),
			rawLabelsMatch:
				first?.output?.correctness === r.output?.correctness &&
				first?.output?.coverage === r.output?.coverage,
		};
	});
await writeFile(
	path.join(folder, "rescored-v1-1.json"),
	JSON.stringify(report, null, 2) + "\n",
);
console.log(
	JSON.stringify(
		{
			folder,
			contractValid: report.valid,
			reserved: report.reservedEvaluations,
			diagnostics: report.diagnostics,
			gates: report.gates,
			repeat: report.repeatStability,
		},
		null,
		2,
	),
);
