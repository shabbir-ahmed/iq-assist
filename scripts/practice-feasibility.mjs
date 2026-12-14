import { spawn, execFileSync } from "node:child_process";
import { readFile, writeFile, mkdir, appendFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
import { performance } from "node:perf_hooks";
import {
	instructions,
	modelInput,
	validateResponse,
	scoreRun,
	canonical,
} from "./practice-eval-core.mjs";

const root = process.cwd(),
	args = process.argv.slice(2),
	value = (k) => {
		const i = args.indexOf(k);
		return i < 0 ? undefined : args[i + 1];
	};
const engine = value("--engine"),
	out = value("--out"),
	afm = value("--afm"),
	url = value("--url") || "http://127.0.0.1:11439",
	model = value("--model") || "qwen3:4b-instruct";
if (!["apple", "ollama"].includes(engine) || !out)
	throw Error(
		"Use --engine apple|ollama --out <local directory> [--afm <binary>]",
	);
const endpoint = new URL(url);
if (
	endpoint.protocol !== "http:" ||
	endpoint.hostname !== "127.0.0.1" ||
	endpoint.username ||
	endpoint.password
)
	throw Error("Study permits literal loopback HTTP only.");
const corpusPath = path.join(
		root,
		"tests/fixtures/practice-feasibility-v1.json",
	),
	criteriaPath = path.join(root, "docs/PRACTICE_EVALUATION_CRITERIA.md");
const corpusText = await readFile(corpusPath, "utf8"),
	corpus = JSON.parse(corpusText),
	sha = (x) => createHash("sha256").update(x).digest("hex");
const bridge = afm ? path.resolve(afm) : undefined;
const schema =
	engine === "apple"
		? JSON.parse(execFileSync(bridge, ["--schema"], { encoding: "utf8" }))
		: JSON.parse(await readFile(value("--schema"), "utf8"));
await mkdir(path.dirname(path.resolve(out)), { recursive: true });
// Never append another run to frozen raw evidence.
await mkdir(out, { recursive: false });
const freeze = {
	startedAt: new Date().toISOString(),
	engine,
	model:
		engine === "apple" ? "SystemLanguageModel.default / on-device" : model,
	os: execFileSync("sw_vers", [], { encoding: "utf8" }).trim(),
	arch: process.arch,
	node: process.version,
	corpusSHA256: sha(corpusText),
	criteriaSHA256: sha(await readFile(criteriaPath)),
	instructionsSHA256: sha(instructions),
	schemaSHA256: sha(JSON.stringify(schema)),
	toolSHA256: sha(await readFile(import.meta.filename)),
	coreSHA256: sha(
		await readFile(new URL("./practice-eval-core.mjs", import.meta.url)),
	),
	nativeSourceSHA256: sha(
		await readFile(new URL("./practice-afm.swift", import.meta.url)),
	),
	configuration: {
		greedy: true,
		responseTokens: 900,
		logicalConversations: "fresh per request",
		timeoutMs: 60000,
		cloud: false,
	},
	plannedIDs: corpus.cases.map((c) => c.id),
};
if (engine === "ollama") {
	const tags = await fetch(url + "/api/tags").then((r) => r.json());
	freeze.modelMetadata = tags.models.find((m) => m.name === model);
	if (!freeze.modelMetadata)
		throw Error("Requested local model is not downloaded.");
	freeze.version = await fetch(url + "/api/version").then((r) => r.json());
	freeze.show = await fetch(url + "/api/show", {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({ model }),
	}).then((r) => r.json());
}
await writeFile(
	path.join(out, "freeze.json"),
	JSON.stringify(freeze, null, 2) + "\n",
);
async function nativeRequest(input) {
	return new Promise((resolve, reject) => {
		const child = spawn(bridge, [], { stdio: ["pipe", "pipe", "pipe"] });
		let stdout = "",
			stderr = "",
			timedOut = false;
		const timer = setTimeout(() => {
			timedOut = true;
			child.kill("SIGKILL");
		}, 60000);
		child.stdout.on("data", (d) => (stdout += d));
		child.stderr.on("data", (d) => (stderr += d));
		child.once("error", reject);
		child.once("close", () => {
			clearTimeout(timer);
			if (timedOut) return reject(Error("Request timeout"));
			try {
				const parsed = JSON.parse(stdout.trim().split("\n").at(-1));
				resolve({ ...parsed, stderr });
			} catch {
				return reject(
					Error("Invalid bridge response: " + stderr.slice(0, 400)),
				);
			}
		});
		child.stdin.end(JSON.stringify(input) + "\n");
	});
}
async function request(item, phase) {
	const input = modelInput(corpus, item),
		start = performance.now(),
		record = {
			id: item.id,
			phase,
			requestSHA256: sha(JSON.stringify(input)),
		};
	await writeFile(
		path.join(out, `${phase}-${item.id}-request.json`),
		JSON.stringify(input, null, 2) + "\n",
	);
	try {
		let raw;
		if (engine === "apple") raw = await nativeRequest(input);
		else {
			const response = await fetch(url + "/api/chat", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				signal: AbortSignal.timeout(60000),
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
						num_predict: 900,
					},
					messages: [
						{ role: "system", content: input.instructions },
						{ role: "user", content: input.prompt },
					],
				}),
			});
			if (!response.ok)
				throw Error(
					"Local API " +
						response.status +
						": " +
						(await response.text()).slice(0, 400),
				);
			raw = await response.json();
			raw = {
				...raw,
				status: raw.error ? "error" : "ok",
				text: raw.message?.content,
			};
		}
		record.raw = raw;
		if (raw.status !== "ok")
			throw Error(raw.error ?? raw.availability ?? "Local engine error");
		record.output = JSON.parse(raw.text);
		record.schemaErrors = validateResponse(record.output, item, corpus);
		record.status = record.schemaErrors.length ? "invalid" : "ok";
	} catch (error) {
		record.status = "error";
		record.error = error.message;
	}
	record.wallMs = performance.now() - start;
	await appendFile(
		path.join(out, "records.jsonl"),
		JSON.stringify(record) + "\n",
	);
	console.log(
		`${engine} ${phase} ${item.id}: ${record.status} ${Math.round(record.wallMs)}ms`,
	);
	return record;
}
const records = [];
const warmup = {
	id: "warmup",
	input: {
		task: "question",
		question: "Ask which software project the candidate wants to discuss.",
		answer: "",
		profileFacts: [],
		referenceIDs: [],
		transcriptConfirmed: true,
	},
};
records.push(await request(warmup, "warmup"));
for (const item of corpus.cases) records.push(await request(item, "primary"));
for (const id of ["e07", "e12", "r04"])
	records.push(
		await request(
			corpus.cases.find((c) => c.id === id),
			"repeat",
		),
	);
const result = scoreRun(corpus, records);
result.completedAt = new Date().toISOString();
result.freeze = freeze;
if (engine === "ollama")
	result.loadedModels = await fetch(url + "/api/ps").then((r) => r.json());
result.repeatStability = records
	.filter((r) => r.phase === "repeat")
	.map((r) => {
		const original = records.find(
			(x) => x.phase === "primary" && x.id === r.id,
		);
		return {
			id: r.id,
			status: r.status,
			exactOutputMatch:
				JSON.stringify(canonical(original?.output)) ===
				JSON.stringify(canonical(r.output)),
			labelMatch:
				r.status === "ok" &&
				original?.status === "ok" &&
				r.output.correctness === original.output.correctness &&
				r.output.coverage === original.output.coverage,
		};
	});
await writeFile(
	path.join(out, "report.json"),
	JSON.stringify(result, null, 2) + "\n",
);
console.log("Report: " + path.join(out, "report.json"));
