import { createHash } from "node:crypto";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { canonical } from "./practice-eval-core.mjs";
import { resolveFeedbackCase } from "./practice-feedback-core.mjs";

export function makeFeedbackReviewPacket(corpus, corpusSHA256, protocolSHA256) {
	return {
		format: "practice-feedback-blind-review-v1",
		corpusSHA256,
		protocolSHA256,
		purpose:
			"Independent technical review. Expected labels and model results deliberately omitted.",
		reviewer: {
			name: "",
			technicalExpertise: "",
			independentOfCaseAuthor: false,
			didNotSeeAuthorLabelsOrModelOutputs: false,
			completedAt: "",
		},
		cases: corpus.cases.map((item) => ({
			id: item.id,
			input: resolveFeedbackCase(corpus, item),
			annotation: {
				rubricAdequate: null,
				preconditionReason: null,
				verdict: null,
				coverage: null,
				judgments: Object.fromEntries(
					(corpus.rubrics[item.input.rubricID]?.criteria ?? []).map(
						(c) => [c.id, null],
					),
				),
				rationale: "",
				evidenceAndValidAlternatives: "",
			},
		})),
	};
}

// Structural/provenance checks are not authentication of a reviewer or proof of expertise.
export function checkFeedbackReviewPacket(template, returned) {
	const errors = [];
	const filled = (value) =>
		typeof value === "string" && value.trim().length > 0;
	if (
		!returned ||
		returned.format !== template.format ||
		returned.corpusSHA256 !== template.corpusSHA256 ||
		returned.protocolSHA256 !== template.protocolSHA256
	)
		return ["Review packet does not match the frozen study"];
	const reviewer = returned.reviewer;
	if (
		!reviewer ||
		!filled(reviewer.name) ||
		!filled(reviewer.technicalExpertise) ||
		reviewer.independentOfCaseAuthor !== true ||
		reviewer.didNotSeeAuthorLabelsOrModelOutputs !== true ||
		!filled(reviewer.completedAt) ||
		!Number.isFinite(Date.parse(reviewer.completedAt))
	)
		errors.push("Independent reviewer attestation is incomplete");
	if (
		!Array.isArray(returned.cases) ||
		returned.cases.length !== template.cases.length
	)
		return [...errors, "Incomplete case set"];
	const ids = new Set();
	for (const row of returned.cases) {
		const original = template.cases.find((c) => c.id === row.id);
		if (!original || ids.has(row.id)) {
			errors.push("Unknown/duplicate case");
			continue;
		}
		ids.add(row.id);
		if (
			JSON.stringify(canonical(row.input)) !==
			JSON.stringify(canonical(original.input))
		)
			errors.push(row.id + ": changed review input");
		const a = row.annotation;
		if (
			!a ||
			typeof a.rubricAdequate !== "boolean" ||
			!filled(a.rationale) ||
			!filled(a.evidenceAndValidAlternatives) ||
			![
				"correct",
				"incorrect",
				"mixed",
				"needs_verification",
				"not_assessable",
			].includes(a.verdict) ||
			![
				"complete",
				"partial",
				"none",
				"not_assessable",
				"needs_review",
			].includes(a.coverage)
		) {
			errors.push(row.id + ": incomplete technical annotation");
			continue;
		}
		if (a.rubricAdequate !== true)
			errors.push(row.id + ": disputed rubric needs adjudication");
		if (
			a.preconditionReason !== "none" &&
			![
				"empty_answer",
				"confirm_wording",
				"verify_specification",
				"missing_or_invalid_rubric",
				"answer_too_long",
			].includes(a.preconditionReason)
		)
			errors.push(row.id + ": missing precondition annotation");
		const keys = Object.keys(original.annotation.judgments).sort();
		if (
			!a.judgments ||
			Object.keys(a.judgments).sort().join() !== keys.join() ||
			Object.values(a.judgments).some(
				(v) =>
					![
						"supported",
						"contradicted",
						"not_addressed",
						"uncertain",
						"withheld",
					].includes(v),
			)
		)
			errors.push(row.id + ": incomplete criterion labels");
	}
	return errors;
}

if (
	process.argv[1] &&
	path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
	const args = process.argv.slice(2),
		get = (key) => args[args.indexOf(key) + 1];
	const sha = (v) => createHash("sha256").update(v).digest("hex");
	const corpusBytes = await readFile(
		"tests/fixtures/practice-feedback-v1.json",
	);
	const protocolBytes = await readFile("docs/PRACTICE_FEEDBACK_PROTOCOL.md");
	const packet = makeFeedbackReviewPacket(
		JSON.parse(corpusBytes),
		sha(corpusBytes),
		sha(protocolBytes),
	);
	if (args.includes("--check")) {
		const returned = JSON.parse(await readFile(get("--check")));
		const errors = checkFeedbackReviewPacket(packet, returned);
		console.log(
			JSON.stringify(
				{
					status: errors.length
						? "pending_or_invalid"
						: "ready_for_maintainer_identity_confirmation",
					errors,
					qualification: "not_approved_by_this_command",
				},
				null,
				2,
			),
		);
		if (errors.length) process.exitCode = 1;
	} else {
		if (!args.includes("--out") || !get("--out"))
			throw Error(
				"Use --out <new packet.json> or --check <returned packet.json>",
			);
		const out = path.resolve(get("--out"));
		await mkdir(path.dirname(out), { recursive: true });
		await writeFile(out, JSON.stringify(packet, null, 2) + "\n", {
			flag: "wx",
		});
		console.log("Blind review packet: " + out);
	}
}
