import { readFile, writeFile, appendFile, mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { performance } from "node:perf_hooks";
import path from "node:path";
import { prepareFixedComparison, validateFixedPlan, comparisonBlocks, scoreFixedComparisons } from "./practice-fixed-comparison-core.mjs";
import { comparisonInstructions, validateComparison } from "./practice-staged-feedback-core.mjs";
import { canonical } from "./practice-eval-core.mjs";

const args = process.argv.slice(2), get = (key, fallback) => args.includes(key) ? args[args.indexOf(key) + 1] : fallback;
const out = get("--out"), endpoint = new URL(get("--url", "http://127.0.0.1:11439"));
if (!out) throw Error("Use --out <new local directory> [--url http://127.0.0.1:11439]");
if (endpoint.protocol !== "http:" || endpoint.hostname !== "127.0.0.1" || endpoint.username || endpoint.password || endpoint.pathname !== "/" || endpoint.search || endpoint.hash)
  throw Error("Only a literal loopback HTTP origin is allowed");
const sha = (value) => createHash("sha256").update(value).digest("hex"), same = (a, b) => JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));
const baseBytes = await readFile("tests/fixtures/practice-feedback-v1.json"), corpus = JSON.parse(baseBytes);
const stagedBytes = await readFile("tests/fixtures/practice-staged-feedback-v1.json"), staged = JSON.parse(stagedBytes);
const planBytes = await readFile("tests/fixtures/practice-fixed-comparison-v1.json"), plan = JSON.parse(planBytes);
if (plan.baseCorpusSHA256 !== sha(baseBytes) || plan.stagedManifestSHA256 !== sha(stagedBytes)) throw Error("Source corpus/manifest differs from fixed plan");
validateFixedPlan(corpus, staged, plan);
for (const model of plan.models) if (!/^[a-f0-9]{64}$/.test(model.digest)) throw Error("Finalize full model digests before inference");
const prepared = new Map(plan.rows.map((row) => [row.id, prepareFixedComparison(corpus, staged, row)]));
const protocolBytes = await readFile("docs/PRACTICE_COMPARISON_PROTOCOL.md");
await mkdir(path.dirname(path.resolve(out)), { recursive: true }); await mkdir(out);
async function metadata(route, body) {
  const response = await fetch(new URL(route, endpoint), { method: body ? "POST" : "GET", redirect: "error", signal: AbortSignal.timeout(30000),
    headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  if (!response.ok) throw Error("Local model API " + response.status); return response.json();
}
const tags = await metadata("/api/tags"), models = [];
for (const model of plan.models) {
  const actual = tags.models?.find((m) => m.name === model.tag);
  if (actual?.digest !== model.digest) throw Error("Pinned model missing/changed: " + model.tag);
  models.push({ ...model, metadata: actual, show: await metadata("/api/show", { model: model.tag }) });
}
const sourceHashes = {};
for (const name of ["practice-comparison-benchmark.mjs", "practice-fixed-comparison-core.mjs", "practice-staged-feedback-core.mjs", "practice-feedback-core.mjs", "practice-eval-core.mjs"])
  sourceHashes[name] = sha(await readFile(new URL(name, import.meta.url)));
const inputHashes = Object.fromEntries([...prepared].filter(([, p]) => p.kind === "comparison").map(([id, p]) => [id, { request: sha(JSON.stringify(p.request)), schema: sha(JSON.stringify(p.schema)) }]));
const freeze = { startedAt: new Date().toISOString(), planSHA256: sha(planBytes), corpusSHA256: sha(baseBytes), stagedManifestSHA256: sha(stagedBytes),
  protocolSHA256: sha(protocolBytes), comparisonInstructionsSHA256: sha(comparisonInstructions), sourceHashes, models,
  version: await metadata("/api/version"), node: process.version, arch: process.arch,
  os: execFileSync("sw_vers", [], { encoding: "utf8" }).trim(),
  hardware: { ramBytes: Number(execFileSync("sysctl", ["-n", "hw.memsize"], { encoding: "utf8" }).trim()),
    cpu: execFileSync("sysctl", ["-n", "machdep.cpu.brand_string"], { encoding: "utf8" }).trim() },
  configuration: { endpoint: endpoint.origin, temperature: 0, seed: 42, context: 4096, responseTokens: 200, thinking: false,
    requestTimeoutMs: 60000, oneLoadedModel: true, freshConversationPerRequest: true, noRepairRetryOrFallback: true },
  ordering: comparisonBlocks(plan).map((b) => ({ id: b.id, modelID: b.modelID, rows: b.rows.map((r) => r.id) })),
  inputHashes, expectedCounts: { plannedPerModel: 42, primaryModelCallsPerModel: 30, controlsPerModel: 12, warmupsPerModel: 2, repeatsPerModel: 5 },
  qualification: "not_qualified", independentReview: "owner-deferred", scope: "Fixed source-checked author evidence; inspected regression comparison only" };
await writeFile(path.join(out, "freeze.json"), JSON.stringify(freeze, null, 2) + "\n", { flag: "wx" });
await writeFile(path.join(out, "fixed-inputs.json"), JSON.stringify(Object.fromEntries([...prepared].map(([id, p]) => [id, p.kind === "comparison" ?
  { kind: p.kind, request: p.request, schema: p.schema } : { kind: p.kind, reason: p.reason }])), null, 2) + "\n", { flag: "wx" });
const records = [], residency = [];
async function run(modelID, row, phase, block) {
  const started = performance.now(), model = models.find((m) => m.id === modelID), p = prepared.get(row.id);
  const record = { modelID, id: row.id, phase, block, modelCalled: false };
  if (p.kind !== "comparison") { record.status = "skipped"; record.reason = p.reason; }
  else {
    record.requestSHA256 = inputHashes[row.id].request; record.schemaSHA256 = inputHashes[row.id].schema;
    const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 60000);
    try {
      // Log exact common inputs before invoking either model. Raw chat envelopes differ only by tag.
      const body = { model: model.tag, stream: false, think: false, format: p.schema, keep_alive: "2m",
        options: { temperature: 0, seed: 42, num_ctx: 4096, num_predict: 200 },
        messages: [{ role: "system", content: p.request.instructions }, { role: "user", content: p.request.prompt }] };
      record.envelopeSHA256 = sha(JSON.stringify(body)); record.modelCalled = true;
      const response = await fetch(new URL("/api/chat", endpoint), { method: "POST", redirect: "error", signal: controller.signal,
        headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (!response.ok) throw Error("Local inference API " + response.status);
      record.raw = await response.json();
      if (record.raw.error || record.raw.done_reason === "length") throw Error(record.raw.error ?? "Generation token limit");
      record.output = JSON.parse(record.raw.message?.content);
      record.errors = validateComparison(record.output, row.criterionID); record.status = record.errors.length ? "invalid" : "ok";
    } catch (error) { record.status = controller.signal.aborted ? "timeout" : "error"; record.error = String(error?.message ?? error).slice(0, 1000); }
    finally { clearTimeout(timer); }
  }
  record.wallMs = performance.now() - started;
  await appendFile(path.join(out, "records.jsonl"), JSON.stringify(record) + "\n"); records.push(record);
  console.log(`${block} ${modelID} ${phase} ${row.id}: ${record.status} ${Math.round(record.wallMs)}ms`);
}
let currentModel;
for (const block of comparisonBlocks(plan)) {
  if (currentModel !== block.modelID) {
    for (const loaded of (await metadata("/api/ps")).models ?? []) {
      if (!models.some((m) => m.tag === loaded.name)) throw Error("Unexpected model on the dedicated study server");
      await metadata("/api/generate", { model: loaded.name, keep_alive: 0, stream: false });
    }
    if (((await metadata("/api/ps")).models ?? []).length) throw Error("Previous model did not unload");
    currentModel = block.modelID;
  }
  await run(block.modelID, plan.rows.find((r) => r.id === "f01-C1"), "warmup", block.id);
  const observedAfterWarmup = await metadata("/api/ps");
  const expectedTag = models.find((m) => m.id === block.modelID).tag;
  if (observedAfterWarmup.models?.length !== 1 || observedAfterWarmup.models[0].name !== expectedTag)
    throw Error("Requested model was not the sole resident after warmup");
  residency.push({ block: block.id, modelID: block.modelID, observedAfterWarmup });
  for (const row of block.rows) await run(block.modelID, row, "primary", block.id);
  if (block.repeatsAfter) for (const id of plan.repeatIDs) await run(block.modelID, plan.rows.find((r) => r.id === id), "repeat", block.id);
}
for (const model of models) for (const row of plan.rows.filter((r) => r.kind !== "comparison")) await run(model.id, row, "primary", "controls");
const scores = models.map((m) => scoreFixedComparisons(plan, records, m.id));
const pairs = plan.rows.filter((r) => r.kind === "comparison").map((row) => {
  const pair = models.map((m) => records.find((r) => r.modelID === m.id && r.id === row.id && r.phase === "primary"));
  return { id: row.id, identicalRequestAndSchema: pair.every((r) => r.requestSHA256 === pair[0].requestSHA256 && r.schemaSHA256 === pair[0].schemaSHA256) };
});
const report = { completedAt: new Date().toISOString(), qualification: "not_qualified", productionEngineSelected: false,
  independentReview: "owner-deferred", freeze, models: scores, pairedInputAudit: pairs, residency,
  totalInferenceCalls: records.filter((r) => r.modelCalled).length, totalObservations: records.length,
  repeats: models.map((m) => ({ modelID: m.id, rows: records.filter((r) => r.modelID === m.id && r.phase === "repeat").map((r) => {
    const original = records.find((p) => p.modelID === m.id && p.id === r.id && p.phase === "primary");
    return { id: r.id, primaryStatus: original?.status ?? "missing", repeatStatus: r.status,
      canonicalOutputMatch: original?.status === "ok" && r.status === "ok" && same(original.output, r.output) };
  }) })), rawRecordsSHA256: sha(await readFile(path.join(out, "records.jsonl"))) };
await writeFile(path.join(out, "report.json"), JSON.stringify(report, null, 2) + "\n", { flag: "wx" });
console.log(JSON.stringify({ report: path.join(out, "report.json"), models: scores.map(({ modelID, metrics }) => ({ modelID, metrics })), qualification: report.qualification }, null, 2));
