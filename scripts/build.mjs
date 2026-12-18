import { build } from "esbuild";
import { mkdir, copyFile, writeFile, readFile } from "node:fs/promises";
import { execFileSync, spawnSync } from "node:child_process";
import path from "node:path";

if (process.platform !== "darwin" || process.arch !== "arm64") {
	throw new Error(
		"This milestone is qualified for an arm64 Mac. Intel builds need separate qualification.",
	);
}
const root = process.cwd();
execFileSync(process.execPath, ["scripts/build-icon.mjs"], { stdio: "inherit" });
const native = path.join(
	root,
	"build/native/InterviewAudioHelper.app/Contents",
);
await mkdir(path.join(native, "MacOS"), { recursive: true });
await mkdir("build/ui", { recursive: true });
await mkdir(".cache/clang", { recursive: true });
await mkdir(".cache/swift", { recursive: true });
const sdk = execFileSync("xcrun", ["--sdk", "macosx", "--show-sdk-path"], {
	encoding: "utf8",
}).trim();
const swiftc = execFileSync("xcrun", ["--find", "swiftc"], {
	encoding: "utf8",
}).trim();
const includes = path.resolve(path.dirname(swiftc), "../include/swift");
const swiftOverlay = [];
// Some CLT upgrades leave an obsolete duplicate module map. Hide only that file
// from this compiler invocation using a local VFS overlay; never alter the toolchain.
try {
	const oldMap = path.join(includes, "module.modulemap");
	const old = await readFile(oldMap, "utf8");
	const current = await readFile(
		path.join(includes, "bridging.modulemap"),
		"utf8",
	);
	if (
		/module SwiftBridging\s*\{/.test(old) &&
		/module SwiftBridging\s*\{/.test(current)
	) {
		const empty = path.join(root, ".cache/empty.modulemap");
		const overlay = path.join(root, ".cache/swift-overlay.json");
		await writeFile(
			empty,
			"// Locally hidden obsolete duplicate module map.\n",
		);
		await writeFile(
			overlay,
			JSON.stringify({
				version: 0,
				roots: [
					{ type: "file", name: oldMap, "external-contents": empty },
				],
			}),
		);
		swiftOverlay.push(
			"-vfsoverlay",
			overlay,
			"-Xcc",
			"-ivfsoverlay",
			"-Xcc",
			overlay,
		);
		console.log(
			"Using a local VFS overlay for a duplicate CLT SwiftBridging module map.",
		);
	}
} catch (error) {
	if (error.code !== "ENOENT") throw error;
}
execFileSync(
	"xcrun",
	[
		"clang",
		"-std=c11",
		"-O2",
		"-Wall",
		"-Wextra",
		"-Werror",
		"-target",
		"arm64-apple-macos14.2",
		"-isysroot",
		sdk,
		"-c",
		"native/Meter.c",
		"-o",
		"build/Meter.o",
	],
	{ stdio: "inherit" },
);
execFileSync(
	"xcrun",
	[
		"swiftc",
		...swiftOverlay,
		"-swift-version",
		"5",
		"-O",
		"-target",
		"arm64-apple-macos14.2",
		"-sdk",
		sdk,
		"-module-cache-path",
		path.join(root, ".cache/swift"),
		"-import-objc-header",
		"native/Meter.h",
		"native/CaptureHelper.swift",
		"build/Meter.o",
		"-framework",
		"CoreAudio",
		"-framework",
		"AudioToolbox",
		"-framework",
		"AVFoundation",
		"-framework",
		"AppKit",
		"-framework",
		"Speech",
		"-Xlinker",
		"-sectcreate",
		"-Xlinker",
		"__TEXT",
		"-Xlinker",
		"__info_plist",
		"-Xlinker",
		path.join(root, "native/Info.plist"),
		"-o",
		path.join(native, "MacOS/InterviewAudioHelper"),
	],
	{ stdio: "inherit" },
);
execFileSync("xcrun", ["swiftc", ...swiftOverlay, "-swift-version", "5", "-O", "-target", "arm64-apple-macos14.2", "-sdk", sdk,
    "-module-cache-path", path.join(root,".cache/swift"), "native/ResumeTextHelper.swift", "-framework", "PDFKit", "-o", "build/native/ResumeTextHelper"], {stdio:"inherit"});
execFileSync("codesign", ["--force", "--sign", "-", "build/native/ResumeTextHelper"], {stdio:"inherit"});
execFileSync("xcrun",["swiftc",...swiftOverlay,"-parse-as-library","-swift-version","5","-warnings-as-errors","-O","-target","arm64-apple-macos14.2","-sdk",sdk,"-module-cache-path",path.join(root,".cache/swift"),"native/GuidedVoiceHelper.swift","-framework","AVFAudio","-o","build/native/GuidedVoiceHelper"],{stdio:"inherit"});
execFileSync("codesign",["--force","--sign","-","build/native/GuidedVoiceHelper"],{stdio:"inherit"});
await copyFile("native/Info.plist", path.join(native, "Info.plist"));
for (const attribute of ["com.apple.FinderInfo", "com.apple.ResourceFork"]) {
	// Strip build-artifact Finder metadata only; preserve quarantine/security attributes.
	spawnSync("xattr", ["-dr", attribute, path.dirname(native)], {
		stdio: "ignore",
	});
}
// Ad-hoc signing is sufficient only for local development, never notarized release qualification.
execFileSync("codesign", ["--force", "--sign", "-", path.dirname(native)], {
	stdio: "inherit",
});
await build({
	entryPoints: ["src/main.ts"],
	bundle: true,
	platform: "node",
	target: "node22",
	format: "cjs",
	outfile: "build/main.cjs",
	external: ["electron"],
	sourcemap: true,
});
await build({
	entryPoints: ["src/preload.ts"],
	bundle: true,
	platform: "node",
	target: "node22",
	format: "cjs",
	outfile: "build/preload.cjs",
	external: ["electron"],
});
await build({
	entryPoints: ["src/ui/App.tsx"],
	bundle: true,
	platform: "browser",
	target: "chrome145",
	format: "iife",
	outfile: "build/ui/renderer.js",
	jsx: "automatic",
    loader: { ".svg": "dataurl" },
	minify: false,
});
await copyFile("src/ui/index.html", "build/ui/index.html");
await writeFile(
	"build/build-info.json",
	JSON.stringify(
		{
			version: "0.20.0",
			arch: process.arch,
			builtAt: new Date().toISOString(),
			sdk,
			nativeMinimumOS: "14.2",
			signing: "ad-hoc-development",
		},
		null,
		2,
	),
);
console.log("Built native helper and Electron application.");
