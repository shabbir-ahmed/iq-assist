import { execFileSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
if (process.platform !== "darwin" || process.arch !== "arm64")
	throw Error(
		"The study probe targets an Apple silicon Mac with a macOS 26 SDK.",
	);
const cache = path.resolve(".cache/practice-feasibility");
await mkdir(cache, { recursive: true });
const compiler = execFileSync("xcrun", ["--find", "swiftc"], {
		encoding: "utf8",
	}).trim(),
	sdk = execFileSync("xcrun", ["--sdk", "macosx", "--show-sdk-path"], {
		encoding: "utf8",
	}).trim();
const oldMap = path.resolve(
		path.dirname(compiler),
		"../include/swift/module.modulemap",
	),
	flags = [];
try {
	const old = await readFile(oldMap, "utf8"),
		current = await readFile(
			path.join(path.dirname(oldMap), "bridging.modulemap"),
			"utf8",
		);
	if (
		/module SwiftBridging\s*\{/.test(old) &&
		/module SwiftBridging\s*\{/.test(current)
	) {
		const empty = path.join(cache, "empty.modulemap"),
			overlay = path.join(cache, "overlay.json");
		await writeFile(
			empty,
			"// Study-local duplicate module-map workaround.\n",
		);
		await writeFile(
			overlay,
			JSON.stringify({
				version: 0,
				roots: [oldMap, oldMap.replace("/swift/", "/Swift/")].map(
					(name) => ({
						type: "file",
						name,
						"external-contents": empty,
					}),
				),
			}),
		);
		flags.push(
			"-vfsoverlay",
			overlay,
			"-Xcc",
			"-ivfsoverlay",
			"-Xcc",
			overlay,
		);
	}
} catch (error) {
	if (error.code !== "ENOENT") throw error;
}
const binary = path.join(cache, "practice-afm");
execFileSync(
	compiler,
	[
		"-parse-as-library",
		"-swift-version",
		"5",
		"-sdk",
		sdk,
		"-module-cache-path",
		cache,
		...flags,
		"scripts/practice-afm.swift",
		"-o",
		binary,
	],
	{ stdio: "inherit" },
);
await writeFile(
	path.join(cache, "response-schema.json"),
	execFileSync(binary, ["--schema"]),
);
console.log("Built study-only probe and schema in " + cache);
