import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import { CaptureController, validateSelection } from "../src/controller";
import type { ChildProcessWithoutNullStreams } from "node:child_process";

class FakeHelper extends EventEmitter {
	stdout = new PassThrough();
	stderr = new PassThrough();
	stdin = new PassThrough();
	kills: string[] = [];
	graceful = true;
	constructor() {
		super();
		this.stdin.on("data", (data) => {
			if (data.toString() === "stop\n" && this.graceful) {
				setImmediate(() => {
					this.send({
						type: "stopped",
						cleanupErrors: [],
						reason: "user_stop",
					});
					this.emit("close", 0, null);
				});
			}
		});
	}
	send(event: unknown) {
		this.stdout.write(JSON.stringify(event) + "\n");
	}
	kill(signal: string) {
		this.kills.push(signal);
		setImmediate(() => this.emit("close", null, signal));
		return true;
	}
	get asChild() {
		return this as unknown as ChildProcessWithoutNullStreams;
	}
}
const selection = { scope: "processes", processIDs: [42] };
const meter = {
	type: "meter",
	peak: 0.1,
	rms: 0.05,
	callbacks: 1,
	samples: 256,
};

test("selection validation rejects empty, duplicates, invalid IDs, and hidden system scope", () => {
	for (const value of [
		null,
		{},
		{ scope: "processes", processIDs: [] },
		{ scope: "processes", processIDs: [1, 1] },
		{ scope: "processes", processIDs: [NaN] },
		{ scope: "processes", processIDs: [0x100000000] },
		{ scope: "system", processIDs: [1] },
	]) {
		assert.throws(() => validateSelection(value));
	}
	assert.deepEqual(validateSelection(selection), selection);
	assert.deepEqual(validateSelection({ scope: "system", processIDs: [] }), {
		scope: "system",
		processIDs: [],
	});
});
test("startup is off and no helper is created before explicit Start", () => {
	let spawned = 0;
	const controller = new CaptureController(() => {
		spawned++;
		return new FakeHelper().asChild;
	});
	assert.equal(controller.snapshot().phase, "idle");
	assert.equal(spawned, 0);
	assert.throws(() =>
		controller.start({ scope: "processes", processIDs: [] }),
	);
	assert.equal(spawned, 0);
});
test("native readiness and silent frames never claim confirmed incoming audio", async () => {
	const helper = new FakeHelper();
	const controller = new CaptureController(() => helper.asChild);
	controller.start(selection);
	helper.send({ type: "ready", sampleRate: 48000, channels: 2 });
	assert.equal(controller.snapshot().phase, "waiting-audio");
	helper.send({ ...meter, peak: 0, rms: 0 });
	assert.equal(controller.snapshot().signalObserved, false);
	helper.send(meter);
	assert.equal(controller.snapshot().phase, "listening");
	helper.send({ ...meter, peak: 0, rms: 0 });
	assert.equal(
		controller.snapshot().phase,
		"listening",
		"ordinary silence after signal remains a valid session",
	);
	helper.send({ ...meter, stalled: true });
	assert.equal(controller.snapshot().health?.status,"stalled");
    assert.equal(controller.snapshot().phase,"stopping");
	await controller.stop();
});
test("Stop synchronously invalidates meters, waits for close, and ignores late callbacks", async () => {
	const helper = new FakeHelper();
	const controller = new CaptureController(() => helper.asChild);
	controller.start(selection);
	helper.send(meter);
	const stop = controller.stop();
	assert.equal(controller.snapshot().peak, 0);
	helper.send({ ...meter, peak: 0.9 });
	assert.equal(controller.snapshot().peak, 0);
	const result = await stop;
	assert.equal(result.phase, "stopped");
	assert.equal(result.forcedStop, false);
	assert.ok(result.stopDurationMs! < 500);
	helper.send(meter);
	assert.equal(controller.snapshot().phase, "stopped");
});
test("unresponsive helper is force-terminated within the stop budget", async () => {
	const helper = new FakeHelper();
	helper.graceful = false;
	const controller = new CaptureController(() => helper.asChild, 25);
	controller.start(selection);
	const result = await controller.stop();
	assert.deepEqual(helper.kills, ["SIGKILL"]);
	assert.equal(result.forcedStop, true);
	assert.equal(result.phase, "error");
	assert.ok(result.stopDurationMs! < 500);
});
test("concurrent Stops share one operation and Start cannot overlap", async () => {
	const helper = new FakeHelper();
	const controller = new CaptureController(() => helper.asChild);
	controller.start(selection);
	const a = controller.stop();
	const b = controller.stop();
	assert.equal(a, b);
	assert.throws(() => controller.start(selection));
	await a;
});
test("old helper events cannot contaminate a new session", async () => {
	const first = new FakeHelper();
	const second = new FakeHelper();
	let count = 0;
	const controller = new CaptureController(
		() => (++count === 1 ? first : second).asChild,
	);
	controller.start(selection);
	await controller.stop();
	controller.start(selection);
	first.send(meter);
	assert.equal(controller.snapshot().signalObserved, false);
	second.send(meter);
	assert.equal(controller.snapshot().signalObserved, true);
	await controller.stop();
});
test("native source loss stops without broadening capture", async () => {
	const helper = new FakeHelper();
	const controller = new CaptureController(() => helper.asChild);
	controller.start(selection);
	helper.send({ type: "stopped", reason: "source_lost", cleanupErrors: [] });
	helper.emit("close", 0, null);
	assert.equal(controller.snapshot().phase, "stopped");
	assert.match(controller.snapshot().message, /Refresh/);
});
test("abnormal helper exit is actionable and does not auto-restart", () => {
	let count = 0;
	const helper = new FakeHelper();
	const controller = new CaptureController(() => {
		count++;
		return helper.asChild;
	});
	controller.start(selection);
	helper.emit("close", null, "SIGSEGV");
	assert.equal(controller.snapshot().phase, "error");
	assert.equal(count, 1);
});
test("malformed protocol terminates the helper and returns an error", async () => {
	const helper = new FakeHelper();
	const controller = new CaptureController(() => helper.asChild);
	controller.start(selection);
	helper.stdout.write("not-json\n");
	await new Promise((resolve) => setTimeout(resolve, 30));
	assert.equal(controller.snapshot().phase, "error");
	assert.equal(controller.snapshot().peak, 0);
});
test("Stop reports missing cleanup acknowledgement instead of claiming a clean shutdown", async () => {
	const helper = new FakeHelper();
	helper.graceful = false;
	const controller = new CaptureController(() => helper.asChild);
	controller.start(selection);
	const stopping = controller.stop();
	setImmediate(() => helper.emit("close", 1, null));
	const result = await stopping;
	assert.equal(result.phase, "error");
	assert.ok(result.cleanupErrors.includes("unconfirmed_clean_shutdown"));
});
test("permission-related native failure exposes the stage without inventing permission state", () => {
	const helper = new FakeHelper();
	const controller = new CaptureController(() => helper.asChild);
	controller.start(selection);
	helper.send({
		type: "error",
		stage: "start_audio",
		code: -1,
		message: "Check system-audio permission and the selected source.",
	});
	helper.send({ type: "stopped", reason: "start_failed", cleanupErrors: [] });
	helper.emit("close", 1, null);
	const result = controller.snapshot();
	assert.equal(result.phase, "error");
	assert.equal(result.signalObserved, false);
	assert.equal(result.nativeStage, "start_audio");
	assert.equal(result.nativeCode, -1);
});
test("split protocol lines preserve one valid measurement", async () => {
	const helper = new FakeHelper();
	const controller = new CaptureController(() => helper.asChild);
	controller.start(selection);
	const line = JSON.stringify(meter) + "\n";
	helper.stdout.write(line.slice(0, 12));
	helper.stdout.write(line.slice(12));
	assert.equal(controller.snapshot().callbacks, 1);
	await controller.stop();
});
test("transcription follows Start/Stop and late words cannot change stopped text", async () => {
	const helper = new FakeHelper();
	const controller = new CaptureController(() => helper.asChild);
	controller.start({ ...selection, transcribe: true });
	helper.send({
		type: "transcription_status",
		status: "listening",
		message: "On-device recognition",
	});
	helper.send({ type: "ready", sampleRate: 48000, channels: 2 });
	helper.send({
		type: "transcript",
		text: "Tell",
		startMs: 0,
		endMs: 1000,
		final: false,
	});
	helper.send({
		type: "transcript",
		text: "Tell me about an API.",
		startMs: 0,
		endMs: 2000,
		final: true,
	});
	assert.equal(controller.snapshot().transcript!.segments.length, 1);
	assert.throws(() => controller.clearTranscript());
	const stopping = controller.stop();
	helper.send({
		type: "transcript",
		text: "Late text",
		startMs: 2000,
		endMs: 3000,
		final: true,
	});
	await stopping;
	assert.deepEqual(
		controller.snapshot().transcript!.segments.map((s) => s.text),
		["Tell me about an API."],
	);
	assert.equal(controller.snapshot().transcription!.status, "stopped");
	controller.clearTranscript();
	assert.equal(controller.snapshot().transcript!.segments.length, 0);
});
test("capture-only mode ignores transcript payloads and validates the opt-in flag", async () => {
	const helper = new FakeHelper();
	const controller = new CaptureController(() => helper.asChild);
	assert.throws(() => controller.start({ ...selection, transcribe: "true" }));
	controller.start(selection);
	helper.send({
		type: "transcription_status",
		status: "listening",
		message: "unexpected",
	});
	helper.send({
		type: "transcript",
		text: "Unexpected",
		startMs: 0,
		endMs: 1000,
		final: true,
	});
	assert.equal(controller.snapshot().transcript!.segments.length, 0);
	await controller.stop();
});

function questionSession() {
	const helper = new FakeHelper();
	const controller = new CaptureController(() => helper.asChild);
	controller.start({ ...selection, transcribe: true });
	helper.send({
		type: "transcription_status",
		status: "listening",
		message: "On-device recognition",
	});
	helper.send({ type: "ready", sampleRate: 48000, channels: 2 });
	return { helper, controller };
}
test("question cards use the native audio clock, preserve constraints, and freeze synchronously on Stop", async () => {
	const { helper, controller } = questionSession();
	helper.send({
		type: "transcript",
		text: "Design a cache with at most 100 MB and no database.",
		startMs: 0,
		endMs: 2000,
		final: true,
	});
	helper.send({ ...meter, audioTimeMs: 2000 });
	helper.send({ ...meter, rms: 0, peak: 0, audioTimeMs: 2999 });
	assert.equal(controller.snapshot().questions!.cards.length, 0);
	helper.send({ ...meter, rms: 0, peak: 0, audioTimeMs: 3000 });
	const before = controller.snapshot().questions!.cards;
	assert.equal(before.length, 1);
	assert.match(before[0].text, /at most 100 MB and no database/);
	const stopping = controller.stop();
	helper.send({
		type: "transcript",
		text: "What is a thread?",
		startMs: 4000,
		endMs: 5000,
		final: true,
	});
	helper.send({ ...meter, rms: 0, peak: 0, audioTimeMs: 9000 });
	assert.deepEqual(controller.snapshot().questions!.cards, before);
	assert.throws(() => controller.captureQuestion());
	await stopping;
	controller.clearTranscript();
	assert.equal(controller.snapshot().questions!.cards.length, 0);
});
test("manual question capture is validated, idempotent, and does not require final wording", async () => {
	const { helper, controller } = questionSession();
	assert.throws(() => controller.setQuestionPause("1000"));
	assert.throws(() => controller.setQuestionPause(-1));
	controller.setQuestionPause(1500);
	helper.send({
		type: "transcript",
		text: "Tell me about",
		startMs: 0,
		endMs: 1000,
		final: false,
	});
	controller.captureQuestion();
	controller.captureQuestion();
	assert.equal(controller.snapshot().questions!.cards.length, 1);
	assert.equal(
		controller.snapshot().questions!.cards[0].status,
		"provisional",
	);
	await controller.stop();
});
test("transcription failure and native source loss cannot publish additional cards", async () => {
	const { helper, controller } = questionSession();
	helper.send({
		type: "transcript",
		text: "What is a cache?",
		startMs: 0,
		endMs: 1000,
		final: true,
	});
	helper.send({
		type: "transcription_status",
		status: "error",
		message: "Model failed",
	});
	helper.send({ ...meter, rms: 0, peak: 0, audioTimeMs: 6000 });
	assert.equal(controller.snapshot().questions!.cards.length, 0);
	assert.equal(controller.snapshot().questions!.phase, "unavailable");
	assert.throws(() => controller.captureQuestion());
	await controller.stop();
	const other = questionSession();
	other.helper.send({
		type: "stopped",
		reason: "source_lost",
		cleanupErrors: [],
	});
	other.helper.send({ ...meter, rms: 0, peak: 0, audioTimeMs: 6000 });
	assert.equal(other.controller.snapshot().questions!.canCapture, false);
	other.helper.emit("close", 0, null);
});

test("an old helper error cannot disable question detection in the new generation", async () => {
	const first = new FakeHelper(),
		second = new FakeHelper();
	let calls = 0;
	const controller = new CaptureController(
		() => (++calls === 1 ? first : second).asChild,
	);
	controller.start({ ...selection, transcribe: true });
	await controller.stop();
	controller.start({ ...selection, transcribe: true });
	first.emit("error", new Error("late error"));
	second.send({
		type: "transcription_status",
		status: "listening",
		message: "Ready",
	});
	second.send({ type: "ready", sampleRate: 48000, channels: 2 });
	second.send({
		type: "transcript",
		text: "What is a cache?",
		startMs: 0,
		endMs: 1000,
		final: true,
	});
	second.send({ ...meter, peak: 0, rms: 0, audioTimeMs: 3000 });
	assert.equal(controller.snapshot().questions!.cards.length, 1);
	await controller.stop();
});

test("rapid question extraction crosses actual controller protocol and Stop preserves the finalized cards", async () => {
	const { helper, controller } = questionSession();
	helper.send({ ...meter, audioTimeMs: 20000 });
	helper.send({
		type: "transcript",
		text: "I have a favorite color. Yes, my favorite color is orange. What kind of music do you listen to? I do not listen to much music. Do you have a favorite musical artist? I love Taylor Swift. What was the last concert you went to?",
		startMs: 0,
		endMs: 20000,
		final: true,
	});
	helper.send({
		type: "transcript",
		text: "The last.",
		startMs: 20000,
		endMs: 21000,
		final: false,
	});
	const cards = controller.snapshot().questions!.cards;
	assert.deepEqual(
		cards.map((c) => c.text),
		[
			"What kind of music do you listen to?",
			"Do you have a favorite musical artist?",
			"What was the last concert you went to?",
		],
	);
	assert.equal(controller.snapshot().transcript!.segments.length, 2);
	const stop = controller.stop();
	helper.send({
		type: "transcript",
		text: "The last concert was yesterday.",
		startMs: 20000,
		endMs: 25000,
		final: true,
	});
	await stop;
	assert.deepEqual(controller.snapshot().questions!.cards, cards);
});

test("recognition mode is constrained and recognition metadata reaches cards without mutating primary words", async () => {
	assert.throws(() =>
		validateSelection({ ...selection, recognitionMode: "cloud" }),
	);
	assert.equal(
		validateSelection({ ...selection, recognitionMode: "accurate" })
			.recognitionMode,
		"accurate",
	);
	const { helper, controller } = questionSession();
	helper.send({
		type: "transcript",
		text: "Use it most 100 MB.",
		startMs: 0,
		endMs: 2000,
		final: true,
		recognition: {
			alternatives: ["Use at most 100 MB."],
			confidence: [{ startOffset: 4, endOffset: 6, value: 0.4 }],
		},
	});
	helper.send({ ...meter, peak: 0, rms: 0, audioTimeMs: 4000 });
	// This imperative is intentionally ambiguous to the turn detector; manual capture must still preserve its wording and signals.
	controller.captureQuestion();
	const card = controller.snapshot().questions!.cards[0];
	assert.equal(card.text, "Use it most 100 MB.");
	assert.equal(card.status, "provisional");
	assert.ok(card.sourceSegments[0].recognition);
	await controller.stop();
});

test("follow-up actions preserve the chosen source and reject stale or stopped IDs", async () => {
 const {helper,controller}=questionSession();
 for(const [i,text] of ["Describe a project.","I built an API.","Your role is.","I was the architect."].entries())helper.send({type:"transcript",text,startMs:i*1000,endMs:(i+1)*1000,final:true});
 helper.send({...meter,rms:0,peak:0,audioTimeMs:8000});
 const review=controller.snapshot().questions!.followUpReview!;
 assert.ok(review);assert.throws(()=>controller.captureFollowUpReview({}));assert.throws(()=>controller.captureFollowUpReview("stale"));
 const captured=controller.captureFollowUpReview(review.id).questions!.cards.at(-1)!;
 assert.equal(captured.text,"Your role is.");assert.equal(captured.capturedBy,"manual");assert.equal(captured.status,"provisional");
 assert.equal(controller.captureFollowUpReview(review.id).questions!.cards.length,2);
 await controller.stop();assert.throws(()=>controller.captureFollowUpReview(review.id));assert.throws(()=>controller.dismissFollowUpReview(review.id));
});
test("controller dismissal and clear remove review state without creating cards", async () => {
 const {helper,controller}=questionSession();
 for(const [i,text] of ["Describe a project.","I built an API.","Your role is."].entries())helper.send({type:"transcript",text,startMs:i*1000,endMs:(i+1)*1000,final:true});
 helper.send({...meter,rms:0,peak:0,audioTimeMs:8000});
 const id=controller.snapshot().questions!.followUpReview!.id;controller.dismissFollowUpReview(id);
 assert.equal(controller.snapshot().questions!.followUpReview,undefined);assert.equal(controller.snapshot().questions!.cards.length,1);assert.throws(()=>controller.captureFollowUpReview(id));
 await controller.stop();controller.clearTranscript();assert.equal(controller.snapshot().questions!.followUpReview,undefined);
});

test("microphone is explicit, requires transcription, and keeps its words out of meeting cards", async () => {
    for (const invalid of [{ microphone: "yes" }, { saveHistory: 1 }, { microphone: true }, { saveHistory: true }])
        assert.throws(() => validateSelection({ ...selection, ...invalid }));
    const helper = new FakeHelper(), controller = new CaptureController(() => helper.asChild);
    const archived: any[] = [];
    controller.on('transcript-segment', value => archived.push(value));
    controller.start({ ...selection, transcribe: true, microphone: true, saveHistory: true });
    helper.send({ type: 'transcription_status', status: 'listening', message: 'Meeting ready' });
    helper.send({ type: 'transcription_status', source: 'microphone', status: 'listening', message: 'Mic ready' });
    const phrase = { type: 'transcript', startMs: 0, endMs: 1000, text: 'What did you implement?', final: true };
    helper.send({ ...phrase, source: 'microphone' });
    assert.equal(controller.snapshot().transcript!.segments.length, 0);
    assert.equal(controller.snapshot().microphoneTranscript!.segments.length, 1);
    assert.equal(controller.snapshot().questions!.canCapture, false);
    helper.send(phrase);
    assert.equal(controller.snapshot().transcript!.segments.length, 1);
    assert.deepEqual(archived.map(e => e.source), ['microphone', 'meeting']);
    await controller.stop();
    const frozen = JSON.stringify(controller.snapshot().microphoneTranscript);
    helper.send({ ...phrase, source: 'microphone', startMs: 1001, endMs: 2000 });
    assert.equal(JSON.stringify(controller.snapshot().microphoneTranscript), frozen);
    assert.equal(controller.snapshot().microphone!.status, 'stopped');
});
test("microphone events cannot enable or capture an unselected microphone", async () => {
    const helper = new FakeHelper(), controller = new CaptureController(() => helper.asChild);
    controller.start({ ...selection, transcribe: true });
    helper.send({ type: 'transcription_status', source: 'microphone', status: 'listening', message: 'Mic ready' });
    helper.send({ type: 'transcript', source: 'microphone', startMs: 0, endMs: 1000, text: 'Local voice', final: true });
    assert.equal(controller.snapshot().microphone, undefined);
    assert.deepEqual(controller.snapshot().microphoneTranscript!.segments, []);
    await controller.stop();
});

test("coalesced meeting and microphone lines are bounded individually rather than rejecting a valid batch", async () => {
    const helper = new FakeHelper(), controller = new CaptureController(() => helper.asChild);
    controller.start({ ...selection, transcribe: true, microphone: true });
    helper.send({ type: 'transcription_status', status: 'listening', message: 'Ready' });
    helper.send({ type: 'transcription_status', source: 'microphone', status: 'listening', message: 'Ready' });
    const events = Array.from({ length: 6 }, (_, i) => JSON.stringify({ type: 'transcript', source: i % 2 ? 'microphone' : 'meeting', startMs: i * 1000, endMs: i * 1000 + 999, text: 'x'.repeat(14000), final: true })).join('\n') + '\n';
    helper.stdout.write(events);
    assert.equal(controller.snapshot().phase, 'starting');
    assert.equal(controller.snapshot().transcript!.segments.length, 3);
    assert.equal(controller.snapshot().microphoneTranscript!.segments.length, 3);
    await controller.stop();
});
test("accepted meeting and microphone events remain archivable after live-view eviction", async () => {
    const helper = new FakeHelper(), controller = new CaptureController(() => helper.asChild);
    const archived: any[] = [];
    controller.on('transcript-segment', value => archived.push(value));
    controller.start({ ...selection, transcribe: true, microphone: true, saveHistory: true });
    for (const source of ['meeting', 'microphone']) helper.send({ type: 'transcription_status', source, status: 'listening', message: 'Ready' });
    for (let i = 0; i < 350; i++) for (const source of ['meeting', 'microphone'])
        helper.send({ type: 'transcript', source, startMs: i * 1000, endMs: i * 1000 + 999, text: `Words ${i}`, final: true });
    assert.equal(archived.length, 700);
    assert.equal(archived[0].segment.text, 'Words 0');
    assert.equal(controller.snapshot().transcript!.segments.length, 200);
    assert.equal(controller.snapshot().microphoneTranscript!.segments.length, 200);
    assert.equal(controller.snapshot().transcript!.truncated, true);
    await controller.stop();
});
