import { packager } from "@electron/packager";
import { execFileSync, spawnSync } from "node:child_process";
import path from "node:path";

const identity = process.env.IQA_SIGN_IDENTITY;
execFileSync(process.execPath, ["scripts/install-electron.mjs"], {
	stdio: "inherit",
});
const appPaths = await packager({
	dir: ".",
	out: "dist/v0.27.0",
	name: "Interview Question Assistant",
	executableName: "Interview Question Assistant",
	appBundleId: "io.interviewquestionassistant.desktop",
	icon: path.resolve("assets/app-icon.icns"),
	platform: "darwin",
	arch: "arm64",
	overwrite: true,
	download: { cacheRoot: path.resolve(".cache/electron-download") },
	appVersion: "0.27.0",
	buildVersion: "31",
	darwinDarkModeSupport: true,
	extendInfo: {
		LSMinimumSystemVersion: "14.2",
        NSMicrophoneUsageDescription: "Transcribe your microphone locally after Record in Guided interview or Practice, or after enabling Include my microphone and pressing Start in a meeting.",
		NSAudioCaptureUsageDescription:
			"Capture your selected meeting audio and transcribe it on this Mac after you press Start. Audio is not saved or uploaded.",
	},
	extraResource: [path.resolve("build/native/GuidedVoiceHelper"), path.resolve("build/native/InterviewAudioHelper.app"), path.resolve("build/native/ResumeTextHelper")],
	ignore: [
        /^\/prototypes($|\/)/,
		/^\/\.cache($|\/)/,
		/^\/dist($|\/)/,
		/^\/docs($|\/)/,
		/^\/tests($|\/)/,
		/^\/native($|\/)/,
		/^\/scripts($|\/)/,
		/^\/src($|\/)/,
		/^\/qualification($|\/)/,
		/^\/build\/native($|\/)/,
		/^\/build\/Meter\.o$/,
		/\.map$/,
	],
	...(identity
		? {
				osxSign: {
					identity,
					hardenedRuntime: true,
					optionsForFile: () => ({
						entitlements: path.resolve("native/Entitlements.plist"),
					}),
				},
			}
		: {}),
});
if (!identity) {
	for (const directory of appPaths) {
		const app = path.join(directory, "Interview Question Assistant.app");
		for (const attribute of [
			"com.apple.FinderInfo",
			"com.apple.ResourceFork",
		]) {
			spawnSync("xattr", ["-dr", attribute, app], { stdio: "ignore" });
		}
		execFileSync("codesign", ["--force", "--deep", "--sign", "-", app], {
			stdio: "inherit",
		});
	}
}
for (const directory of appPaths) {
	const app = path.join(directory, "Interview Question Assistant.app");
	execFileSync("codesign", ["--verify", "--deep", "--strict", app], {
		stdio: "inherit",
	});
	console.log(app);
}
console.log(
	identity
		? "Developer ID signed. Notarization is a separate required release step."
		: "LOCAL DEVELOPMENT BUILD: ad-hoc signed, not Developer ID signed or notarized.",
);
