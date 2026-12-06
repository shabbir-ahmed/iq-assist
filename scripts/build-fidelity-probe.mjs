import { execFileSync } from "node:child_process";
import { mkdtemp, mkdir, writeFile, copyFile } from "node:fs/promises";
import path from "node:path";
import os from "node:os";
const directory = await mkdtemp(path.join(os.tmpdir(), "iqa-fidelity-"));
const contents = path.join(directory, "FidelityProbe.app/Contents");
await mkdir(path.join(contents, "MacOS"), { recursive: true });
const empty = path.join(directory, "empty.modulemap"),
	overlay = path.join(directory, "overlay.json");
await writeFile(empty, "// local obsolete CLT module map overlay");
await writeFile(
	overlay,
	JSON.stringify({
		version: 0,
		roots: [
			{
				type: "file",
				name: "/Library/Developer/CommandLineTools/usr/include/swift/module.modulemap",
				"external-contents": empty,
			},
		],
	}),
);
const executable = path.join(contents, "MacOS/FidelityProbe");
execFileSync(
	"xcrun",
	[
		"swiftc",
		"-swift-version",
		"5",
		"-O",
		"-parse-as-library",
		"-target",
		"arm64-apple-macos26",
		"-module-cache-path",
		path.resolve(".cache/fidelity/swift"),
		"-vfsoverlay",
		overlay,
		"-Xcc",
		"-ivfsoverlay",
		"-Xcc",
		overlay,
		"native/FidelityProbe.swift",
		"-o",
		executable,
	],
	{ stdio: "inherit" },
);
await writeFile(
	path.join(contents, "Info.plist"),
	'<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict><key>CFBundleIdentifier</key><string>io.interviewquestionassistant.fidelity-probe</string><key>CFBundleExecutable</key><string>FidelityProbe</string><key>CFBundleName</key><string>Fidelity Probe</string><key>CFBundlePackageType</key><string>APPL</string><key>LSUIElement</key><true/></dict></plist>',
);
execFileSync(
	"codesign",
	["--force", "--sign", "-", path.join(directory, "FidelityProbe.app")],
	{ stdio: "inherit" },
);
execFileSync(
	"codesign",
	["--verify", "--strict", path.join(directory, "FidelityProbe.app")],
	{ stdio: "inherit" },
);
await mkdir(".cache/fidelity", { recursive: true });
await writeFile(".cache/fidelity/probe-path.txt", executable + "\n");
console.log(executable);
