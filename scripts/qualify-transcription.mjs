import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { openDesktop, waitFor } from "./desktop-test.mjs";

const root = process.cwd();
const version = JSON.parse(await readFile("package.json", "utf8")).version;
const bundle = path.join(
	root,
	`dist/v${version}/Interview Question Assistant-darwin-arm64/Interview Question Assistant.app`,
);
const helper = path.join(
	bundle,
	"Contents/Resources/InterviewAudioHelper.app/Contents/MacOS/InterviewAudioHelper",
);
const out = path.join(root, "qualification/local");
await mkdir(out, { recursive: true });
const run = new Date().toISOString().replace(/[:.]/g, "-");
const report = {
	version,
	startedAt: new Date().toISOString(),
	os: execFileSync("sw_vers", [], { encoding: "utf8" }).trim(),
	engine: "Apple SpeechAnalyzer / SpeechTranscriber, on-device English",
	checks: [],
	scope: "Synthetic spoken fixture through actual output capture; not a live meeting or performance/accuracy benchmark.",
};
report.artifactsSHA256 = Object.fromEntries(
	[
		"Contents/Info.plist",
		"Contents/Resources/app.asar",
		"Contents/Resources/InterviewAudioHelper.app/Contents/MacOS/InterviewAudioHelper",
	].map((relative) => [
		relative,
		createHash("sha256")
			.update(readFileSync(path.join(bundle, relative)))
			.digest("hex"),
	]),
);
const record = (name, details) => {
	report.checks.push({ name, status: "PASS", details });
	console.log(`PASS: ${name}`);
};
let desktop, playback;
const expected =
	"Describe a production incident. Explain your role, how you found the cause, and how you prevented it from happening again.";
try {
	desktop = await openDesktop(
		bundle,
		path.join(root, ".cache/transcription-test-runtime"),
	);
	const { evaluate, call } = desktop;
	assert.equal((await evaluate("window.capture.getState()")).phase, "idle");
	record("Transcription UI starts idle without capturing audio");
	let support = await evaluate("window.capture.speechSupport()");
	assert.equal(support.available, true, support.message);
	if (!support.ready) {
		console.log(
			"Preparing the free English model through the packaged app; Apple may download model assets.",
		);
		support = await evaluate("window.capture.prepareSpeech()", 600000);
	}
	assert.equal(support.ready, true, support.message);
	record(
		"On-device English model prepared without a provider key or paid API",
	);
	// Refresh React's setup state using a reload; this never captures audio.
	await call("Page.reload");
	await waitFor(
		() =>
			evaluate(
				'Boolean(window.capture && document.querySelector("[data-testid=enable-transcription]"))',
			),
		10000,
		"Reload did not finish",
	);
	const fixture = path.join(out, `spoken-question-${run}.aiff`);
	execFileSync(
		"/usr/bin/say",
		["-v", "Samantha", "-r", "155", "-o", fixture, expected],
		{ timeout: 30000 },
	);
	playback = spawn(helper, ["--play-fixture", fixture], {
		stdio: ["pipe", "pipe", "pipe"],
	});
	playback.stdout.resume();
	playback.stderr.resume();
	const source = await waitFor(
		async () => {
			const list = await evaluate("window.capture.listSources()");
			return list.sources.find(
				(source) => source.pid === playback.pid && source.running,
			);
		},
		10000,
		"Synthetic speech playback process not available",
	);
	await evaluate(
		'Array.from(document.querySelectorAll("button")).find(button => button.textContent === "Refresh sources").click()',
	);
	await waitFor(
		() =>
			evaluate(
				`Boolean(document.querySelector('[data-source-id="${source.id}"] input'))`,
			),
		5000,
		"Speech source not visible",
	);
	await evaluate(
		`document.querySelector('[data-source-id="${source.id}"] input').click()`,
	);
	await waitFor(
		() =>
			evaluate('!document.querySelector("[data-testid=start]").disabled'),
		5000,
		"Start control did not become enabled",
	);
	await evaluate('document.querySelector("[data-testid=start]").click()');
	console.log(
		"START_REQUESTED: only the generated speech playback process is selected.",
	);
	await waitFor(
		async () => {
			const state = await evaluate("window.capture.getState()");
			if (state.phase === "error") throw new Error(state.message);
			return (
				state.transcription?.status === "listening" &&
				state.signalObserved
			);
		},
		120000,
		"On-device transcription did not become ready; check audio access/model setup",
	);
	playback.stdin.write("play\n");
	let interimSeen = false,
		finalSeen = false;
	let transcript;
	await waitFor(
		async () => {
			const state = await evaluate("window.capture.getState()");
			if (state.transcription?.status === "error")
				throw new Error(state.transcription.message);
			transcript = state.transcript;
			interimSeen ||= transcript.segments.some(
				(segment) => !segment.final && segment.text.length > 0,
			);
			finalSeen ||= transcript.segments.some(
				(segment) => segment.final && segment.text.length > 0,
			);
			return (
				interimSeen &&
				finalSeen &&
				transcript.segments
					.filter((segment) => segment.final)
					.map((segment) => segment.text)
					.join(" ")
					.toLowerCase()
					.includes("again")
			);
		},
		60000,
		"Expected interim and finalized recognition of the spoken question did not arrive",
	);
	const finalText = transcript.segments
		.filter((segment) => segment.final)
		.map((segment) => segment.text)
		.join(" ");
	for (const word of ["production", "incident", "role", "cause", "again"])
		assert.ok(
			finalText.toLowerCase().includes(word),
			`Missing fixture term: ${word}`,
		);
	record(
		"Actual speech produces interim updates and finalized text through native capture",
		{ interimSeen, finalSeen, finalText, expected },
	);
	assert.equal(
		new Set(transcript.segments.map((segment) => segment.id)).size,
		transcript.segments.length,
	);
	const visible = await evaluate(
		'document.querySelector("[data-testid=transcript-final]").textContent',
	);
	assert.ok(visible.toLowerCase().includes("production"));
	record(
		"Finalized transcript rendered in the packaged React UI without duplicate segment IDs",
	);
	await evaluate(
		'document.getElementById("transcript-heading").scrollIntoView({block:"start"})',
	);
	const screenshot = await call("Page.captureScreenshot", { format: "png" });
	await writeFile(
		path.join(out, `transcription-${run}.png`),
		Buffer.from(screenshot.data, "base64"),
	);
	await evaluate(
		'document.querySelector("[data-testid=transcript-stop]").click()',
	);
	const stopped = await waitFor(
		async () => {
			const state = await evaluate("window.capture.getState()");
			return ["stopped", "error"].includes(state.phase) ? state : false;
		},
		3000,
		"UI Stop did not complete",
	);
	assert.equal(stopped.forcedStop, false);
	assert.deepEqual(stopped.cleanupErrors, []);
	assert.ok(
		stopped.stopDurationMs < 500,
		`Stop exceeded 500 ms: ${stopped.stopDurationMs}`,
	);
	const frozen = JSON.stringify(stopped.transcript);
	await delay(1000);
	assert.equal(
		JSON.stringify(
			(await evaluate("window.capture.getState()")).transcript,
		),
		frozen,
	);
	record(
		"Stop freezes text, cancels recognition, and confirms clean helper exit",
		{ stopDurationMs: stopped.stopDurationMs },
	);
	await evaluate("window.capture.clearTranscript()");
	assert.equal(
		(await evaluate("window.capture.getState()")).transcript.segments
			.length,
		0,
	);
	record("Clear transcript removes the in-memory session text after Stop");
	report.status =
		"PASS — local streaming transcription functional qualification";
} catch (error) {
	report.status = "FAIL";
	report.error = error.message;
	process.exitCode = 1;
	console.error(error.message);
} finally {
	playback?.kill("SIGTERM");
	if (desktop) await desktop.close();
	report.completedAt = new Date().toISOString();
	const destination = path.join(out, `transcription-${run}.json`);
	await writeFile(destination, JSON.stringify(report, null, 2) + "\n", {
		mode: 0o600,
	});
	console.log(`Qualification evidence: ${destination}`);
}
