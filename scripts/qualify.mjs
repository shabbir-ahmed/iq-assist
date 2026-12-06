import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const root = process.cwd();
const bundle = path.join(
	root,
	"dist/v0.5.1/Interview Question Assistant-darwin-arm64/Interview Question Assistant.app",
);
const executable = path.join(
	bundle,
	"Contents/MacOS/Interview Question Assistant",
);
const helper = path.join(
	bundle,
	"Contents/Resources/InterviewAudioHelper.app/Contents/MacOS/InterviewAudioHelper",
);
const out = path.join(root, "qualification/local");
await mkdir(out, { recursive: true });
const runID = new Date().toISOString().replace(/[:.]/g, "-");
const resultPath = path.join(out, `capture-${runID}.json`);
const report = {
	startedAt: new Date().toISOString(),
	os: execFileSync("sw_vers", [], { encoding: "utf8" }).trim(),
	arch: process.arch,
	executableSHA256: createHash("sha256")
		.update(readFileSync(executable))
		.digest("hex"),
	signing: "local-development-build; notarization not qualified",
	checks: [],
	stopDurationsMs: [],
	scope: "Synthetic process audio on this machine only. Live meetings, hardware matrix, permission denial/revocation, and release signing require separate qualification.",
};
report.artifactsSHA256 = Object.fromEntries(
	[
		"Contents/Info.plist",
		"Contents/MacOS/Interview Question Assistant",
		"Contents/Resources/app.asar",
		"Contents/Resources/InterviewAudioHelper.app/Contents/MacOS/InterviewAudioHelper",
		"Contents/Resources/InterviewAudioHelper.app/Contents/Info.plist",
	].map((relative) => [
		relative,
		createHash("sha256")
			.update(readFileSync(path.join(bundle, relative)))
			.digest("hex"),
	]),
);
function record(name, details) {
	report.checks.push({ name, status: "PASS", details });
	console.log(`PASS: ${name}`);
}
const port = await new Promise((resolve) => {
	const server = createServer();
	server.listen(0, "127.0.0.1", () => {
		const port = server.address().port;
		server.close(() => resolve(port));
	});
});
const nativeChildren = [];
const app = spawn(executable, [`--remote-debugging-port=${port}`], {
	env: {
		...process.env,
		IQA_RUNTIME_DIR: path.join(root, ".cache/qualification-runtime"),
		IQA_QUALIFICATION_LOG: path.join(out, `events-${runID}.jsonl`),
	},
	stdio: ["ignore", "pipe", "pipe"],
});
let appExit;
app.once("close", (code, signal) => {
	appExit = { code, signal };
});
app.stdout.resume();
app.stderr.resume();
let socket;
let id = 0;
const pending = new Map();
const deadline = async (fn, milliseconds, message) => {
	const end = Date.now() + milliseconds;
	let last;
	while (Date.now() < end) {
		if (appExit)
			throw new Error(
				`Qualification app exited (${appExit.signal ?? appExit.code ?? "unknown"}) before the check completed.`,
			);
		try {
			const result = await fn();
			if (result) return result;
		} catch (error) {
			last = error;
		}
		await delay(100);
	}
	throw new Error(`${message}${last ? `: ${last.message}` : ""}`);
};
function call(method, params = {}) {
	const request = ++id;
	return new Promise((resolve, reject) => {
		const timer = setTimeout(() => {
			pending.delete(request);
			reject(new Error(`CDP timeout: ${method}`));
		}, 10000);
		pending.set(request, {
			resolve: (result) => {
				clearTimeout(timer);
				resolve(result);
			},
			reject,
		});
		socket.send(JSON.stringify({ id: request, method, params }));
	});
}
async function evaluate(expression) {
	const result = await call("Runtime.evaluate", {
		expression,
		awaitPromise: true,
		returnByValue: true,
	});
	if (result.exceptionDetails) throw new Error(result.exceptionDetails.text);
	return result.result.value;
}
const state = () => evaluate("window.capture.getState()");
const selection = (ids) =>
	JSON.stringify({ scope: "processes", processIDs: ids });
async function startIDs(ids) {
	return evaluate(`window.capture.start(${selection(ids)})`);
}
async function stop() {
	const stopped = await evaluate("window.capture.stop()");
	assert.equal(
		stopped.forcedStop,
		false,
		"A forced termination is a qualification failure.",
	);
	assert.deepEqual(stopped.cleanupErrors, []);
	assert.ok(
		stopped.stopDurationMs < 500,
		`Stop exceeded 500 ms: ${stopped.stopDurationMs}`,
	);
	report.stopDurationsMs.push(stopped.stopDurationMs);
	return stopped;
}
async function inventory() {
	return JSON.parse(
		execFileSync(helper, ["--inventory"], {
			encoding: "utf8",
			timeout: 5000,
		}).trim(),
	);
}
async function tone(silent = false) {
	const child = spawn(
		helper,
		[silent ? "--tone-silent" : "--tone", "--duration=180"],
		{ stdio: ["ignore", "pipe", "pipe"] },
	);
	nativeChildren.push(child);
	child.stdout.resume();
	child.stderr.resume();
	const source = await deadline(
		async () => {
			const list = await evaluate("window.capture.listSources()");
			return list.sources.find(
				(source) => source.pid === child.pid && source.running,
			);
		},
		10000,
		"Generated tone did not become an audio source",
	);
	return { child, source };
}
try {
	const target = await deadline(
		async () => {
			const targets = await (
				await fetch(`http://127.0.0.1:${port}/json/list`)
			).json();
			return targets.find(
				(target) =>
					target.type === "page" && target.url.startsWith("file:"),
			);
		},
		20000,
		"Packaged app did not expose its test window",
	);
	socket = new WebSocket(target.webSocketDebuggerUrl);
	await new Promise((resolve, reject) => {
		socket.addEventListener("open", resolve, { once: true });
		socket.addEventListener("error", reject, { once: true });
	});
	socket.addEventListener("message", (event) => {
		const message = JSON.parse(event.data);
		const request = pending.get(message.id);
		if (request) {
			pending.delete(message.id);
			message.error
				? request.reject(new Error(message.error.message))
				: request.resolve(message.result);
		}
	});
	await deadline(
		() =>
			evaluate(
				'Boolean(window.capture && document.querySelector("[data-testid=start]"))',
			),
		10000,
		"UI did not load",
	);
	await evaluate(
		'if (document.querySelector("[data-testid=enable-transcription]")?.checked) document.querySelector("[data-testid=enable-transcription]").click()',
	);
	const initialInventory = await inventory();
	assert.equal((await state()).phase, "idle");
	assert.equal(await evaluate("typeof window.require"), "undefined");
	assert.equal(await evaluate("typeof window.process"), "undefined");
	await delay(300);
	assert.deepEqual(await inventory(), initialInventory);
	record(
		"Packaged UI starts off, renderer is isolated, and no pre-Start resources exist",
	);

	const audible = await tone();
	await evaluate(
		'Array.from(document.querySelectorAll("button")).find(b => b.textContent === "Refresh sources").click()',
	);
	await deadline(
		() =>
			evaluate(
				`Boolean(document.querySelector('[data-source-id="${audible.source.id}"]'))`,
			),
		5000,
		"Tone source not listed",
	);
	await evaluate(
		`document.querySelector('[data-source-id="${audible.source.id}"] input').click()`,
	);
	await deadline(
		() =>
			evaluate('!document.querySelector("[data-testid=start]").disabled'),
		10000,
		"Start control did not become enabled after selecting the refreshed source",
	);
	await evaluate('document.querySelector("[data-testid=start]").click()');
	console.log(
		"START_REQUESTED: approve the macOS system-audio permission prompt if it appears. Only the generated tone process is selected.",
	);
	await deadline(
		async () => {
			const current = await state();
			if (current.phase === "error") throw new Error(current.message);
			return current.signalObserved && current.samples > 0;
		},
		120000,
		"No generated-tone signal observed; check system-audio permission and playback",
	);
	record(
		"UI Start captures real generated process audio without opening a microphone",
		{ sampleRate: (await state()).sampleRate, rms: (await state()).rms },
	);
	await evaluate('document.querySelector("[data-testid=stop]").click()');
	await deadline(
		async () => ["stopped", "error"].includes((await state()).phase),
		3000,
		"UI Stop did not complete",
	);
	const firstStop = await state();
	assert.equal(firstStop.forcedStop, false);
	assert.deepEqual(firstStop.cleanupErrors, []);
	assert.ok(firstStop.stopDurationMs < 500);
	report.stopDurationsMs.push(firstStop.stopDurationMs);
	record("UI Stop confirms helper exit within 500 ms");
	assert.deepEqual(await inventory(), initialInventory);

	for (let cycle = 0; cycle < 20; cycle++) {
		await startIDs([audible.source.id]);
		await deadline(
			async () => (await state()).signalObserved,
			5000,
			`No signal on cycle ${cycle + 1}`,
		);
		await stop();
	}
	assert.deepEqual(await inventory(), initialInventory);
	record("20 real capture Start/Stop cycles with clean native inventories");

	const silent = await tone(true);
	await startIDs([silent.source.id]);
	await deadline(
		async () => (await state()).callbacks > 5,
		5000,
		"Silent selected process produced no buffers",
	);
	await delay(1000);
	const isolated = await state();
	assert.equal(
		isolated.signalObserved,
		false,
		"Unselected audible tone leaked into selected silent source.",
	);
	assert.ok(isolated.peak < 0.00001);
	await stop();
	record(
		"Selected-process isolation: unselected audible tone excluded from silent selected process",
	);

	await startIDs([audible.source.id]);
	await deadline(
		async () => (await state()).signalObserved,
		5000,
		"No signal before source-loss test",
	);
	audible.child.kill("SIGTERM");
	await deadline(
		async () => (await state()).reason === "source_lost",
		5000,
		"Source loss did not stop capture",
	);
	await delay(300);
	assert.deepEqual(await inventory(), initialInventory);
	record("Selected process exit stops capture without broadening scope");
	const shot = await call("Page.captureScreenshot", { format: "png" });
	await writeFile(
		path.join(out, `capture-${runID}.png`),
		Buffer.from(shot.data, "base64"),
	);
	report.status = "PASS — local synthetic capture qualification only";
} catch (error) {
	report.status = "FAIL";
	report.error = error.message;
	console.error(error.message);
	process.exitCode = 1;
} finally {
	try {
		if (socket?.readyState === WebSocket.OPEN) {
			await evaluate("window.capture.stop()");
			socket.close();
		}
	} catch {}
	for (const child of nativeChildren) child.kill("SIGTERM");
	app.kill("SIGTERM");
	report.completedAt = new Date().toISOString();
	await writeFile(resultPath, JSON.stringify(report, null, 2) + "\n", {
		mode: 0o600,
	});
	console.log(`Qualification evidence: ${resultPath}`);
}
