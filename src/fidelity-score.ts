/** Evaluation only: scoring normalization never changes displayed recognition text. */
export interface FidelityCase {
	id: string;
	split: "development" | "held-out";
	text: string;
	checks: { id: string; category: string; pattern: string }[];
	forbidden: string[];
}
export function checkText(text: string): string {
	return text
		// Evaluation-only equivalence: currency symbols carry a unit, not just a number.
		.replace(/€\s*(\d+(?:[.,]\d+)?)/g, "$1 euros")
		.replace(/(\d+(?:[.,]\d+)?)\s*€/g, "$1 euros")
		.replace(/\bMB\b/g, "megabytes")
		.replace(/\bMb\b/g, "megabits")
		.replace(/\bGB\b/g, "gigabytes")
		.replace(/\bGb\b/g, "gigabits")
		.toLowerCase()
		.replace(/[’]/g, "'")
		.replace(/\bdon't\b/g, "do not")
		.replace(/\bcan't\b/g, "cannot")
		.replace(/%/g, " percent")
		.replace(/[^\p{L}\p{N}.\s]/gu, " ")
		.replace(/\.(?!\d)/g, " ")
		.replace(/\s+/g, " ")
		.trim();
}
export function wordErrors(reference: string, hypothesis: string) {
	const tokens = (s: string) =>
		s.toLowerCase().match(/[\p{L}\p{N}]+(?:[.'’][\p{L}\p{N}]+)*/gu) ?? [];
	const expected = tokens(reference),
		actual = tokens(hypothesis);
	let previous = Array.from({ length: actual.length + 1 }, (_, i) => i);
	for (let i = 1; i <= expected.length; i++) {
		const row = [i];
		for (let j = 1; j <= actual.length; j++)
			row[j] = Math.min(
				previous[j] + 1,
				row[j - 1] + 1,
				previous[j - 1] + (expected[i - 1] === actual[j - 1] ? 0 : 1),
			);
		previous = row;
	}
	const errors = previous[actual.length];
	return {
		errors,
		referenceWords: expected.length,
		wer: expected.length ? errors / expected.length : null,
	};
}
export function scoreFidelity(fixture: FidelityCase, hypothesis: string) {
	const normalized = checkText(hypothesis);
	const checks = fixture.checks.map((check) => ({
		...check,
		passed: new RegExp(check.pattern, "i").test(normalized),
	}));
	const violations = fixture.forbidden.filter((pattern) =>
		new RegExp(pattern, "i").test(normalized),
	);
	return {
		checks,
		violations,
		passed: checks.filter((c) => c.passed).length,
		total: checks.length,
		complete: checks.every((c) => c.passed) && violations.length === 0,
		...wordErrors(fixture.text, hypothesis),
	};
}
export function summarizeFidelity(
	rows: { split: string; score: ReturnType<typeof scoreFidelity> }[],
) {
	const passed = rows.reduce((n, r) => n + r.score.passed, 0),
		total = rows.reduce((n, r) => n + r.score.total, 0);
	const errors = rows.reduce((n, r) => n + r.score.errors, 0),
		referenceWords = rows.reduce((n, r) => n + r.score.referenceWords, 0);
	const categories: Record<string, { passed: number; total: number }> = {};
	for (const row of rows)
		for (const check of row.score.checks) {
			const entry = (categories[check.category] ??= {
				passed: 0,
				total: 0,
			});
			entry.total++;
			entry.passed += Number(check.passed);
		}
	return {
		samples: rows.length,
		passed,
		total,
		criticalRecall: total ? passed / total : null,
		completeSamples: rows.filter((r) => r.score.complete).length,
		forbiddenViolations: rows.reduce(
			(n, r) => n + r.score.violations.length,
			0,
		),
		errors,
		referenceWords,
		wer: referenceWords ? errors / referenceWords : null,
		categories,
	};
}
