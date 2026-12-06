import { execFileSync, spawn } from "node:child_process";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import path from "node:path";
const require = createRequire(import.meta.url);
const {
	scoreFidelity,
	summarizeFidelity,
} = require("../src/fidelity-score.ts");
const root = process.cwd(),
	corpus = JSON.parse(
		await readFile("tests/fixtures/fidelity-corpus.json", "utf8"),
	);
const probe =
	process.env.IQA_FIDELITY_PROBE ??
	(await readFile(".cache/fidelity/probe-path.txt", "utf8")).trim();
const profiles = (
	process.env.IQA_FIDELITY_PROFILES ?? "baseline,accurate"
).split(",");
if (
	!profiles.length ||
	profiles.some(
		(profile) => !["baseline", "review", "accurate"].includes(profile),
	)
)
	throw new Error("Choose baseline, review, or accurate fidelity profiles.");
const directory =
	process.env.IQA_FIDELITY_DIRECTORY ??
	path.join(
		root,
		"qualification/local/fidelity-" +
			new Date().toISOString().replace(/[:.]/g, "-"),
	);
await mkdir(directory, { recursive: true });
const wavDir = path.join(directory, "fixtures");
await mkdir(wavDir, { recursive: true });
const corpusSHA256 = createHash("sha256")
	.update(JSON.stringify(corpus))
	.digest("hex");
const report = {
	startedAt: new Date().toISOString(),
	scope: "Identical synthetic audio files per configuration. File recognition comparison, not streaming latency, live meeting accuracy or a diverse human corpus.",
	corpusSHA256,
	profiles,
	os: execFileSync("sw_vers", [], { encoding: "utf8" }).trim(),
	probeSHA256: createHash("sha256")
		.update(await readFile(probe))
		.digest("hex"),
	corpusVersion: corpus.version,
	rows: [],
};
const runProbe = (args) =>
	new Promise((resolve, reject) => {
		const child = spawn(probe, args, { stdio: ["ignore", "pipe", "pipe"] });
		let stdout = "",
			stderr = "";
		const timer = setTimeout(() => child.kill("SIGKILL"), 60000);
		child.stdout.on("data", (data) => (stdout += data));
		child.stderr.on("data", (data) => {
			if (stderr.length < 2048) stderr += data;
		});
		child.on("error", reject);
		child.on("close", (code, signal) => {
			clearTimeout(timer);
			let events;
			try {
				events = stdout
					.split("\n")
					.filter(Boolean)
					.map((s) => JSON.parse(s));
			} catch (error) {
				reject(error);
				return;
			}
			resolve({
				events,
				code,
				signal,
				stderr: code ? stderr : undefined,
			});
		});
	});
try {
	for (const fixture of corpus.cases)
		for (const voice of corpus.voices) {
			const stem = path.join(wavDir, fixture.id + "-" + voice),
				file = stem + ".wav";
			try {
				await readFile(file);
			} catch {
				execFileSync(
					"/usr/bin/say",
					[
						"-v",
						voice,
						"-r",
						String(corpus.rate),
						"-o",
						stem + ".aiff",
						fixture.text,
					],
					{ timeout: 30000 },
				);
				execFileSync("/usr/bin/afconvert", [
					"-f",
					"WAVE",
					"-d",
					"LEI16@24000",
					"-c",
					"1",
					stem + ".aiff",
					file,
				]);
			}
			const audioSHA256 = createHash("sha256")
				.update(await readFile(file))
				.digest("hex");
			for (const profile of profiles) {
				const start = Date.now();
				const result = await runProbe([profile, "en-US", file]);
				const finals = result.events.filter(
					(e) => e.type === "result" && e.final,
				);
				const hypothesis = finals.map((e) => e.primary.text).join(" ");
				const row = {
					id: fixture.id,
					split: fixture.split,
					voice,
					profile,
					audioSHA256,
					elapsedMs: Date.now() - start,
					hypothesis,
					score: scoreFidelity(fixture, hypothesis),
					events: result.events,
					error:
						result.code !== 0
							? {
									code: result.code,
									signal: result.signal,
									stderr: result.stderr,
								}
							: undefined,
				};
				report.rows.push(row);
				console.log(
					`${profile} ${fixture.id}/${voice}: ${row.score.passed}/${row.score.total}${row.error ? " ERROR" : ""}`,
				);
				await writeFile(
					path.join(directory, "results.json"),
					JSON.stringify(report, null, 2) + "\n",
					{ mode: 0o600 },
				);
			}
		}
	report.summaries = Object.fromEntries(
		profiles.map((profile) => [
			profile,
			Object.fromEntries(
				["all", "development", "held-out"].map((split) => [
					split,
					summarizeFidelity(
						report.rows.filter(
							(r) =>
								r.profile === profile &&
								(split === "all" || r.split === split),
						),
					),
				]),
			),
		]),
	);
	if (report.rows.some((r) => r.error)) process.exitCode = 1;
	report.status = report.rows.some((r) => r.error)
		? "INCOMPLETE — recognition failures included in scores"
		: "COMPLETE — evaluation, not a universal quality pass";
} catch (error) {
	report.status = "FAILED";
	report.error = error.message;
	process.exitCode = 1;
} finally {
	report.completedAt = new Date().toISOString();
	await writeFile(
		path.join(directory, "results.json"),
		JSON.stringify(report, null, 2) + "\n",
		{ mode: 0o600 },
	);
	console.log("Fidelity evidence: " + path.join(directory, "results.json"));
}
