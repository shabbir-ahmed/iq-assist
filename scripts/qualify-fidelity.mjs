import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { openDesktop, waitFor } from "./desktop-test.mjs";
const require = createRequire(import.meta.url);
const { scoreFidelity } = require("../src/fidelity-score.ts");
const root = process.cwd(),
	version = JSON.parse(await readFile("package.json", "utf8")).version;
const bundle = path.join(
		root,
		`dist/v${version}/Interview Question Assistant-darwin-arm64/Interview Question Assistant.app`,
	),
	helper = path.join(
		bundle,
		"Contents/Resources/InterviewAudioHelper.app/Contents/MacOS/InterviewAudioHelper",
	);
const corpus = JSON.parse(
		await readFile("tests/fixtures/fidelity-corpus.json", "utf8"),
	),
	fixture = corpus.cases.find((c) => c.id === "at-most-regression");
const out = path.join(root, "qualification/local");
await mkdir(out, { recursive: true });
const run = new Date().toISOString().replace(/[:.]/g, "-");
const file = path.join(out, `fidelity-ui-${run}.wav`),
	aiff = file + ".aiff";
execFileSync("/usr/bin/say", [
	"-v",
	"Samantha",
	"-r",
	String(corpus.rate),
	"-o",
	aiff,
	fixture.text,
]);
execFileSync("/usr/bin/afconvert", [
	"-f",
	"WAVE",
	"-d",
	"LEI16@24000",
	"-c",
	"1",
	aiff,
	file,
]);
const durationMs = Number(
	execFileSync(
		"/usr/bin/python3",
		[
			"-c",
			"import wave,sys\nwith wave.open(sys.argv[1]) as f: print(f.getnframes()/f.getframerate()*1000)",
			file,
		],
		{ encoding: "utf8" },
	),
);
const report = {
	version,
	startedAt: new Date().toISOString(),
	scope: "Packaged live capture of one repeated synthetic constraint fixture in both local modes. Functional review checks, not a corpus-wide streaming accuracy or latency benchmark.",
	audioSHA256: createHash("sha256")
		.update(await readFile(file))
		.digest("hex"),
	checks: [],
	modes: [],
};
report.artifactsSHA256 = Object.fromEntries(
	await Promise.all(
		[
			"Contents/Info.plist",
			"Contents/Resources/app.asar",
			"Contents/Resources/InterviewAudioHelper.app/Contents/MacOS/InterviewAudioHelper",
		].map(async (relative) => [
			relative,
			createHash("sha256")
				.update(await readFile(path.join(bundle, relative)))
				.digest("hex"),
		]),
	),
);
const record = (name, details) => {
	report.checks.push({ name, status: "PASS", details });
	console.log("PASS: " + name);
};
let desktop, playback;
try {
	desktop = await openDesktop(
		bundle,
		path.join(root, ".cache/fidelity-ui-runtime"),
	);
	const { evaluate, call } = desktop;
	assert.equal(
		await evaluate(
			'document.querySelector("[data-testid=recognition-mode]").value',
		),
		"accurate",
	);
	record("Accuracy first is the default and no capture begins before Start");
	for (const mode of ["fast", "accurate"]) {
		playback = spawn(helper, ["--play-fixture", file], {
			stdio: ["pipe", "pipe", "pipe"],
		});
		playback.stdout.resume();
		playback.stderr.resume();
		const source = await waitFor(
			async () =>
				(await evaluate("window.capture.listSources()")).sources.find(
					(s) => s.pid === playback.pid && s.running,
				),
			10000,
			"Fixture source unavailable",
		);
		// Exercise both priority choices through the actual packaged form.
		await evaluate(
			`document.querySelector('[data-testid=recognition-mode]').value=${JSON.stringify(mode)};document.querySelector('[data-testid=recognition-mode]').dispatchEvent(new Event('change',{bubbles:true}))`,
		);
		await evaluate(
			'Array.from(document.querySelectorAll("button")).find(b=>b.textContent==="Refresh sources").click()',
		);
		await waitFor(
			() =>
				evaluate(
					`Boolean(document.querySelector('[data-source-id="${source.id}"] input'))`,
				),
			5000,
			"Fixture source not rendered",
		);
		await evaluate(
			`(()=>{for (const input of document.querySelectorAll('[data-source-id] input:checked')) { if(input.closest('[data-source-id]').getAttribute('data-source-id') !== '${source.id}') input.click(); } const input=document.querySelector('[data-source-id="${source.id}"] input'); if(!input.checked) input.click();})()`,
		);
		await waitFor(
			() =>
				evaluate(
					'!document.querySelector("[data-testid=start]").disabled',
				),
			5000,
			"Start unavailable",
		);
		await evaluate('document.querySelector("[data-testid=start]").click()');
		await waitFor(
			async () => {
				const s = await evaluate("window.capture.getState()");
				if (s.phase === "error") throw Error(s.message);
				return (
					s.transcription?.status === "listening" && s.signalObserved
				);
			},
			120000,
			"Local recognition not ready",
		);
		assert.equal(
			await evaluate(
				'document.querySelector("[data-testid=recognition-mode]").disabled',
			),
			true,
		);
		const began = Date.now();
		playback.stdin.write("play\n");
		let interimSeen = false,
			firstInterimMs,
			firstFinalMs;
		// Fixed same-audio observation window; latency here is not aligned to a human-annotated word end.
		while (Date.now() - began < durationMs + 7000) {
			const s = await evaluate("window.capture.getState()");
			if (s.phase === "error" || s.transcription?.status === "error")
				throw Error(s.message + " " + s.transcription?.message);
			if (s.transcript.segments.some((p) => !p.final)) {
				interimSeen = true;
				firstInterimMs ??= Date.now() - began;
			}
			if (s.transcript.segments.some((p) => p.final))
				firstFinalMs ??= Date.now() - began;
			await delay(100);
		}
		const state = await evaluate("window.capture.getState()"),
			finals = state.transcript.segments.filter((p) => p.final),
			hypothesis = finals.map((p) => p.text).join(" ");
		assert.ok(interimSeen);
		assert.ok(finals.length);
		assert.ok(finals.some((p) => p.recognition?.confidence.length > 0));
		assert.match(
			state.transcription.message,
			mode === "fast" ? /faster captions/ : /accuracy first/,
		);
		const card = state.questions.cards.find((c) =>
			/megabytes/i.test(c.text),
		);
		assert.ok(card, "Constraint card not extracted");
		assert.equal(
			card.sourceSlices
				.map((slice) =>
					card.sourceSegments
						.find((s) => s.id === slice.sourceId)
						.text.slice(slice.startOffset, slice.endOffset),
				)
				.join(" "),
			card.text,
		);
		const score = scoreFidelity(fixture, hypothesis);
		report.modes.push({
			mode,
			hypothesis,
			score,
			interimSeen,
			firstInterimMs,
			firstFinalMs,
			card,
		});
		record(
			`${mode}: real capture delivers unchanged recognized wording, confidence and source-linked cards`,
			{
				criticalPassed: score.passed,
				total: score.total,
				firstInterimMs,
				firstFinalMs,
			},
		);
		assert.ok(
			await evaluate(
				'document.querySelectorAll("[data-testid=question-card] mark").length>0',
			),
		);
		assert.ok(
			await evaluate(
				'Boolean(document.querySelector("[data-testid=critical-review]"))',
			),
		);
		if (card.warnings.length)
			assert.ok(
				await evaluate(
					'document.querySelector("[data-testid=question-card]").textContent.includes("Check wording")',
				),
			);
		if (mode === "accurate") {
			await evaluate(
				'document.getElementById("question-heading").scrollIntoView({block:"start"})',
			);
			await delay(100);
			const screenshot = await call("Page.captureScreenshot", {
				format: "png",
			});
			await writeFile(
				path.join(out, `fidelity-${run}.png`),
				Buffer.from(screenshot.data, "base64"),
			);
		}
		await evaluate(
			'document.querySelector("[data-testid=question-stop]").click()',
		);
		const stopped = await waitFor(
			async () => {
				const s = await evaluate("window.capture.getState()");
				return ["stopped", "error"].includes(s.phase) ? s : false;
			},
			3000,
			"Stop did not finish",
		);
		assert.equal(stopped.forcedStop, false);
		assert.deepEqual(stopped.cleanupErrors, []);
		assert.ok(stopped.stopDurationMs < 500);
		const frozen = JSON.stringify(stopped.questions.cards);
		await delay(800);
		assert.equal(
			JSON.stringify(
				(await evaluate("window.capture.getState()")).questions.cards,
			),
			frozen,
		);
		playback.kill("SIGTERM");
		playback = undefined;
	}
	const fast = report.modes.find((m) => m.mode === "fast"),
		accurate = report.modes.find((m) => m.mode === "accurate");
	assert.ok(
		accurate.score.passed >= fast.score.passed,
		"Accuracy-first regressed on this live synthetic sample",
	);
	assert.equal(accurate.score.violations.length, 0);
	record(
		"Critical review highlights are visible and neither mode rewrites words using the expected fixture",
	);
	record("Both modes stop cleanly and preserve displayed cards");
	report.status =
		"PASS — packaged mode and review qualification; measured fidelity scores are not a universal accuracy claim";
} catch (error) {
	report.status = "FAIL";
	report.error = error.message;
	process.exitCode = 1;
	console.error(error.stack);
	if (desktop)
		try {
			report.failureState = await desktop.evaluate(
				"window.capture.getState()",
			);
		} catch {}
} finally {
	playback?.kill("SIGTERM");
	if (desktop) await desktop.close();
	report.completedAt = new Date().toISOString();
	const destination = path.join(out, `fidelity-ui-${run}.json`);
	await writeFile(destination, JSON.stringify(report, null, 2) + "\n", {
		mode: 0o600,
	});
	console.log("Qualification evidence: " + destination);
}
