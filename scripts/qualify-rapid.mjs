import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { openDesktop, waitFor } from "./desktop-test.mjs";
const root = process.cwd(),
	version = JSON.parse(await readFile("package.json", "utf8")).version;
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
// Two local voices, 180 ms gaps: faster exchanges than the configured pause threshold.
const turns = [
	["Samantha", "How is your first name spelt?"],
	["Daniel", "L U C Y. Lucy."],
	["Samantha", "Who chose your name?"],
	[
		"Daniel",
		"I think my mum did. I have not actually asked that question before.",
	],
	["Samantha", "Where were you born?"],
	["Daniel", "I was born in Milton Keynes in England."],
	["Samantha", "Is it a city or a town?"],
	["Daniel", "I think it is a city. They always refer to it as a city."],
	["Samantha", "Do you have"],
	["Daniel", "My favorite color is orange."],
	["Samantha", "What kind of music do you listen to?"],
	[
		"Daniel",
		"I do not really listen to too much music. Whatever is in the charts.",
	],
	["Samantha", "Do you have a favorite musical artist?"],
	["Daniel", "I love Taylor Swift."],
	["Samantha", "What was the last concert you went to?"],
	["Daniel", "The last concert I went to was in London last summer."],
	[
		"Samantha",
		"Describe an API you built. Explain your role and the outcome. Use at most one hundred megabytes and do not use Redis.",
	],
	["Daniel", "I built an endpoint for a booking system."],
];
const patterns = [
	/(?:first|1st) name/i,
	/chose your name/i,
	/where were you born/i,
	/city or a town/i,
	/music do you listen/i,
	/favo[u]?rite musical artist/i,
	/last concert/i,
	/describe an api/i,
];
const report = {
	version,
	startedAt: new Date().toISOString(),
	os: execFileSync("sw_vers", [], { encoding: "utf8" }).trim(),
	scope: "Generated two-voice conversation through actual process audio capture, Apple local recognition and packaged UI. No private meeting, live-client compatibility, or broad accuracy benchmark.",
	turns,
	gapMs: 180,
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
	console.log("PASS: " + name);
};
let desktop, playback;
try {
	const files = [];
	for (let i = 0; i < turns.length; i++) {
		const file = path.join(out, `rapid-${run}-${i}.aiff`),
			wav = file + ".wav";
		execFileSync(
			"/usr/bin/say",
			["-v", turns[i][0], "-r", "180", "-o", file, turns[i][1]],
			{ timeout: 30000 },
		);
		execFileSync("/usr/bin/afconvert", [
			"-f",
			"WAVE",
			"-d",
			"LEI16@24000",
			"-c",
			"1",
			file,
			wav,
		]);
		files.push(wav);
	}
	const fixture = path.join(out, `rapid-${run}.wav`);
	execFileSync("/usr/bin/python3", [
		"-c",
		`import wave,sys
with wave.open(sys.argv[1],'wb') as dest:
 for i,file in enumerate(sys.argv[2:]):
  with wave.open(file,'rb') as src:
   if i==0: dest.setparams(src.getparams())
   assert src.getframerate()==dest.getframerate() and src.getnchannels()==dest.getnchannels()
   dest.writeframes(src.readframes(src.getnframes()))
  gap=1.4 if i==8 else .18
  dest.writeframes(b'\\0'*int(dest.getframerate()*gap)*dest.getnchannels()*dest.getsampwidth())
 dest.writeframes(b'\\0'*dest.getframerate()*5*dest.getnchannels()*dest.getsampwidth())`,
		fixture,
		...files,
	]);
	desktop = await openDesktop(
		bundle,
		path.join(root, ".cache/rapid-test-runtime"),
	);
	const { evaluate, call } = desktop;
	assert.equal((await evaluate("window.capture.getState()")).phase, "idle");
	assert.equal(
		(await evaluate("window.capture.speechSupport()")).ready,
		true,
	);
	record("Packaged app starts idle with local English model ready");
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
		"Generated conversation source unavailable",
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
		"Source not rendered",
	);
	await evaluate(
		`document.querySelector('[data-source-id="${source.id}"] input').click()`,
	);
	await waitFor(
		() =>
			evaluate('!document.querySelector("[data-testid=start]").disabled'),
		5000,
		"Start not ready",
	);
	await evaluate('document.querySelector("[data-testid=start]").click()');
	await waitFor(
		async () => {
			const s = await evaluate("window.capture.getState()");
			if (s.phase === "error") throw Error(s.message);
			return s.transcription?.status === "listening" && s.signalObserved;
		},
		120000,
		"Native capture not ready",
	);
	playback.stdin.write("play\n");
	let last,
		first,
		stableChecks = 0,
		interimSeen = false;
	await waitFor(
		async () => {
			const s = await evaluate("window.capture.getState()");
			last = s;
			if (s.phase === "error" || s.transcription?.status === "error")
				throw Error(s.message + " " + s.transcription?.message);
			interimSeen ||= s.transcript.segments.some((p) => !p.final);
			if (s.questions.cards.length > 0 && !first)
				first = s.questions.cards[0];
			if (first) {
				assert.deepEqual(
					s.questions.cards[0],
					first,
					"First completed card changed during answers",
				);
				stableChecks++;
			}
			assert.ok(s.questions.cards.length <= 8, "Unexpected extra card");
			return (
				s.questions.cards.length === 8 &&
				/redis/i.test(s.questions.cards[7].text)
			);
		},
		120000,
		"Expected eight question-only cards did not appear",
	);
	const cards = last.questions.cards;
	for (let i = 0; i < patterns.length; i++)
		assert.match(cards[i].text, patterns[i]);
	for (const card of cards) {
		assert.ok(
			card.status === "ready" ||
				(card.status === "provisional" && card.warnings.length > 0),
		);
		assert.ok(card.sourceSegments.every((p) => p.final));
		assert.doesNotMatch(
			card.text,
			/I think|I was born|my mum|Taylor Swift|charts|last summer|I built|my favorite color|Do you have[.?!…]*$/i,
		);
		const originals = new Map(
			card.sourceSegments.map((p) => [p.id, p.text]),
		);
		assert.equal(
			card.sourceSlices
				.map((slice) =>
					originals
						.get(slice.sourceId)
						.slice(slice.startOffset, slice.endOffset),
				)
				.join(" "),
			card.text,
		);
	}
	record("Rapid two-voice questions are separated from answers", {
		cards,
		interimSeen,
		gapMs: 180,
	});
	record(
		"Abandoned incomplete question is absent and multipart constraints remain together",
		{ multipart: cards[7].text },
	);
	record(
		"Completed first card stays unchanged while later answers and questions arrive",
		{ stableChecks },
	);
	await evaluate(
		'document.getElementById("question-heading").scrollIntoView({block:"start"})',
	);
	await delay(150);
	const image = await call("Page.captureScreenshot", { format: "png" });
	await writeFile(
		path.join(out, `rapid-${run}.png`),
		Buffer.from(image.data, "base64"),
	);
	await evaluate(
		'document.querySelector("[data-testid=question-stop]").click()',
	);
	const stopped = await waitFor(
		async () => {
			const s = await evaluate("window.capture.getState()");
			return ["stopped", "error"].includes(s.phase) ? s : false;
		},
		3000,
		"Stop not confirmed",
	);
	assert.equal(stopped.forcedStop, false);
	assert.deepEqual(stopped.cleanupErrors, []);
	assert.ok(stopped.stopDurationMs < 500);
	const frozen = JSON.stringify(stopped.questions.cards);
	await delay(1200);
	assert.equal(
		JSON.stringify(
			(await evaluate("window.capture.getState()")).questions.cards,
		),
		frozen,
	);
	record("Stop freezes all extracted cards and releases native capture", {
		stopDurationMs: stopped.stopDurationMs,
	});
	report.status = "PASS — rapid conversation functional qualification";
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
	const dest = path.join(out, `rapid-${run}.json`);
	await writeFile(dest, JSON.stringify(report, null, 2) + "\n", {
		mode: 0o600,
	});
	console.log("Qualification evidence: " + dest);
}
