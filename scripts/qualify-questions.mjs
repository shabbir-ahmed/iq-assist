import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { readFile, writeFile, mkdir } from "node:fs/promises";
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
	scope: "Generated English speech captured from an explicitly selected process, local Apple transcription, actual packaged React UI. No live meeting, speaker separation, or accuracy benchmark.",
	checks: [],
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
	console.log(`PASS: ${name}`);
};
const phrases = [
	"Describe a production incident.",
	"And explain your role, how you found the cause, and how you prevented it from happening again.",
	"What is the difference between a process and a thread?",
	"We use distributed services.",
];
let desktop, playback;
try {
	const files = [];
	for (let i = 0; i < phrases.length; i++) {
		const aiff = path.join(out, `question-${run}-${i}.aiff`),
			wav = aiff + ".wav";
		execFileSync(
			"/usr/bin/say",
			["-v", "Samantha", "-r", "155", "-o", aiff, phrases[i]],
			{ timeout: 30000 },
		);
		execFileSync("/usr/bin/afconvert", [
			"-f",
			"WAVE",
			"-d",
			"LEI16",
			aiff,
			wav,
		]);
		files.push(wav);
	}
	const fixture = path.join(out, `question-turns-${run}.wav`);
	// Retain generated (non-user) fixtures for reproducibility; no meeting audio is saved.
	execFileSync("/usr/bin/python3", [
		"-c",
		`import wave,sys
files=sys.argv[2:]
with wave.open(sys.argv[1],'wb') as dest:
 for i,file in enumerate(files):
  with wave.open(file,'rb') as source:
   if i==0: dest.setparams(source.getparams())
   assert source.getnchannels()==dest.getnchannels() and source.getframerate()==dest.getframerate()
   dest.writeframes(source.readframes(source.getnframes()))
  gap=[.45,3.5,6,4][i]
  dest.writeframes(b'\\0'*int(dest.getframerate()*gap)*dest.getnchannels()*dest.getsampwidth())`,
		fixture,
		...files,
	]);
	desktop = await openDesktop(
		bundle,
		path.join(root, ".cache/question-test-runtime"),
	);
	const { evaluate, call } = desktop;
	assert.equal((await evaluate("window.capture.getState()")).phase, "idle");
	assert.equal(
		await evaluate(
			'document.querySelector("[data-testid=capture-question]").disabled',
		),
		true,
	);
	record("Question capture starts idle with manual control disabled");
	const support = await evaluate("window.capture.speechSupport()");
	assert.equal(support.ready, true, support.message);
	playback = spawn(helper, ["--play-fixture", fixture], {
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
		"Fixture audio source not available",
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
		`document.querySelector('[data-source-id="${source.id}"] input').click()`,
	);
	await waitFor(
		() =>
			evaluate('!document.querySelector("[data-testid=start]").disabled'),
		5000,
		"Start unavailable",
	);
	await evaluate('document.querySelector("[data-testid=start]").click()');
	await waitFor(
		async () => {
			const s = await evaluate("window.capture.getState()");
			if (s.phase === "error") throw Error(s.message);
			return s.transcription?.status === "listening" && s.signalObserved;
		},
		120000,
		"Capture did not become ready",
	);
	playback.stdin.write("play\n");
	let first,
		firstVisible,
		last,
		interimSeen = false,
		stableChecks = 0;
	await waitFor(
		async () => {
			const s = await evaluate("window.capture.getState()");
			last = s;
			if (s.phase === "error" || s.transcription?.status === "error")
				throw Error(s.message + " " + s.transcription?.message);
			interimSeen ||= s.transcript.segments.some((p) => !p.final);
			const all = s.questions.cards;
			if (all[0]?.text.toLowerCase().includes("again") && !first) {
				first = all[0];
				firstVisible = await evaluate(
					`document.querySelector('[data-card-id="${first.id}"] [data-testid=question-text]').textContent`,
				);
			}
			if (first) {
				assert.deepEqual(
					all[0],
					first,
					"Settled first question changed while another turn arrived",
				);
				stableChecks++;
			}
			return (
				all.length >= 2 && all[1].text.toLowerCase().includes("thread")
			);
		},
		70000,
		"Two completed questions did not appear",
	);
	assert.ok(interimSeen);
	assert.ok(first);
	assert.match(firstVisible.toLowerCase(), /production/);
	for (const term of ["production", "incident", "role", "cause", "again"])
		assert.ok(first.text.toLowerCase().includes(term), `Missing ${term}`);
	assert.equal(
		first.sourceSegments.every((p) => p.final),
		true,
	);
	assert.equal(last.questions.cards.length, 2);
	assert.ok(
		first.status === "ready" ||
			(first.status === "provisional" && first.warnings.length > 0),
	);
	assert.ok(
		last.questions.cards[1].status === "ready" ||
			(last.questions.cards[1].status === "provisional" &&
				last.questions.cards[1].warnings.length > 0),
	);
	record(
		"Multipart question and short hesitation produce one complete finalized card",
		{ first, interimSeen },
	);
	record(
		"Distinct follow-up produces a second card; first card stays unchanged",
		{ second: last.questions.cards[1], stableChecks },
	);
	assert.equal(
		await evaluate(
			'document.querySelector(".question-history summary").textContent.includes("1")',
		),
		true,
	);
	await evaluate(
		'document.getElementById("question-heading").scrollIntoView({block:"start"})',
	);
	const automaticScreenshot = await call("Page.captureScreenshot", {
		format: "png",
	});
	await writeFile(
		path.join(out, `questions-${run}-automatic.png`),
		Buffer.from(automaticScreenshot.data, "base64"),
	);
	// The final standalone statement is ambiguous and requires manual capture.
	await waitFor(
		async () => {
			const s = await evaluate("window.capture.getState()");
			return (
				s.questions.canCapture &&
				s.transcript.segments
					.filter((p) => p.final)
					.map((p) => p.text)
					.join(" ")
					.toLowerCase()
					.includes("distributed services")
			);
		},
		30000,
		"Ambiguous statement did not become available for manual capture",
	);
	await evaluate(
		'document.querySelector("[data-testid=capture-question]").click()',
	);
	const manual = await waitFor(
		async () => {
			const s = await evaluate("window.capture.getState()");
			return s.questions.cards.length === 3 ? s : false;
		},
		5000,
		"Manual control did not add card",
	);
	assert.equal(manual.questions.cards[2].status, "provisional");
	assert.equal(manual.questions.cards[2].capturedBy, "manual");
	assert.match(
		manual.questions.cards[2].text.toLowerCase(),
		/distributed services/,
	);
	await evaluate("window.capture.captureQuestion()");
	assert.equal(
		(await evaluate("window.capture.getState()")).questions.cards.length,
		3,
	);
	record("Manual UI capture marks ambiguous wording and is idempotent", {
		manual: manual.questions.cards[2],
	});
	const screenshot = await call("Page.captureScreenshot", { format: "png" });
	await writeFile(
		path.join(out, `questions-${run}.png`),
		Buffer.from(screenshot.data, "base64"),
	);
	await evaluate(
		'document.querySelector("[data-testid=question-pause]").value="1500"; document.querySelector("[data-testid=question-pause]").dispatchEvent(new Event("change",{bubbles:true}))',
	);
	await waitFor(
		async () =>
			(await evaluate("window.capture.getState()")).questions.pauseMs ===
			1500,
		3000,
		"Pause setting was not applied",
	);
	record("Pause setting is changed through the packaged UI");
	await evaluate(
		'document.querySelector("[data-testid=question-stop]").click()',
	);
	const stopped = await waitFor(
		async () => {
			const s = await evaluate("window.capture.getState()");
			return ["stopped", "error"].includes(s.phase) ? s : false;
		},
		3000,
		"Stop did not complete",
	);
	assert.deepEqual(stopped.cleanupErrors, []);
	assert.equal(stopped.forcedStop, false);
	assert.ok(stopped.stopDurationMs < 500);
	const frozen = JSON.stringify(stopped.questions);
	await delay(1200);
	assert.equal(
		JSON.stringify((await evaluate("window.capture.getState()")).questions),
		frozen,
	);
	assert.equal(
		await evaluate(
			'document.querySelector("[data-testid=capture-question]").disabled',
		),
		true,
	);
	record(
		"Stop beside the question card freezes cards and confirms clean helper exit",
		{ stopDurationMs: stopped.stopDurationMs },
	);
	await evaluate("window.capture.clearTranscript()");
	const cleared = await evaluate("window.capture.getState()");
	assert.equal(cleared.questions.cards.length, 0);
	assert.equal(cleared.transcript.segments.length, 0);
	record("Explicit clear after Stop removes both transcript and cards");
	report.status = "PASS — completed-question functional qualification";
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
	const dest = path.join(out, `questions-${run}.json`);
	await writeFile(dest, JSON.stringify(report, null, 2) + "\n", {
		mode: 0o600,
	});
	console.log(`Qualification evidence: ${dest}`);
}
