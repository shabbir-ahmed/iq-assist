import { execFileSync, spawn } from "node:child_process";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
const helper =
	"build/native/InterviewAudioHelper.app/Contents/MacOS/InterviewAudioHelper";
mkdirSync("build/tests", { recursive: true });
execFileSync(
	"xcrun",
	[
		"clang",
		"-std=c11",
		"-Wall",
		"-Wextra",
		"-Werror",
		"native/Meter.c",
		"tests/meter_tests.c",
		"-framework",
		"CoreAudio",
		"-o",
		"build/tests/meter-tests",
	],
	{ stdio: "inherit" },
);
execFileSync("build/tests/meter-tests", [], { stdio: "inherit" });
const run = (flag) =>
	JSON.parse(
		execFileSync(helper, [flag], {
			encoding: "utf8",
			timeout: 5000,
		}).trim(),
	);
const before = run("--inventory");
const sources = run("--list");
assert.equal(sources.type, "sources");
assert.ok(Array.isArray(sources.sources));
assert.ok(sources.output.id > 0);
assert.deepEqual(
	run("--inventory"),
	before,
	"Listing sources must not create tap/device resources.",
);
try {
	execFileSync(helper, ["--capture"], {
		input: '{"command":"start","scope":"processes","processIDs":[]}\n',
		encoding: "utf8",
		timeout: 5000,
		stdio: ["pipe", "pipe", "pipe"],
	});
	assert.fail("Empty process selection must fail before capture.");
} catch (error) {
	assert.equal(error.status, 1);
	assert.match(error.stdout, /invalid_selection/);
}
assert.deepEqual(
	run("--inventory"),
	before,
	"Rejected Start must not leak native resources.",
);
console.log(
	"PASS: actual Core Audio source discovery, inventory, invalid Start, and no pre-Start resources.",
);

execFileSync(process.execPath,["--import","tsx","scripts/test-resume-import.mjs"],{stdio:"inherit",timeout:60000});

// Practice must reject every non-Record handshake without touching input/TCC/taps.
const microphoneBefore=run("--microphone-status");
for(const input of ["", "finish\n", "stop\n", '{"command":"record"}\n']){
 try{execFileSync(helper,["--practice-microphone"],{input,encoding:"utf8",timeout:5000,stdio:["pipe","pipe","pipe"]});assert.fail("Missing explicit Record must fail");}
 catch(error){assert.equal(error.status,1);assert.match(error.stdout,/invalid_practice_command/);}
}
assert.deepEqual(run("--inventory"),before,"Practice pre-Record must not create output taps/devices");
assert.deepEqual(run("--microphone-status"),microphoneBefore,"Practice pre-Record must not request microphone permission");
console.log("PASS: Practice microphone explicit-handshake rejection, unchanged permission and no output resources.");

// Do not prompt or modify TCC. Exercise real denial only when already denied.
if([1,2].includes(microphoneBefore.authorization)){
 const result=await new Promise((resolve,reject)=>{
  const child=spawn(helper,["--practice-microphone"],{stdio:["pipe","pipe","pipe"]});let output="";const timer=setTimeout(()=>{child.kill("SIGKILL");reject(Error("Denied Practice microphone did not exit"));},5000);
  child.stdout.on("data",b=>output+=b);child.stderr.resume();child.stdin.on("error",()=>{});child.on("error",reject);child.on("close",()=>{clearTimeout(timer);resolve(output);});child.stdin.write("record\n");
 });
 assert.match(result,/microphone_permission/);assert.doesNotMatch(result,/practice_recording/);assert.deepEqual(run("--inventory"),before);
 console.log("PASS: actual preexisting microphone denial releases Practice helper without recording or output resources.");
}else console.log("NOT RUN: actual microphone denial; existing permission is not denied/restricted (no TCC modification).");

execFileSync(process.execPath,["scripts/test-guided-voice.mjs"],{stdio:"inherit",timeout:120000});
