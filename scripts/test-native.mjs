import { execFileSync } from "node:child_process";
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
