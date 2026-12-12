import { execFileSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

if (process.platform !== "darwin" || process.arch !== "arm64") {
	throw new Error("Build the macOS app icon on the supported arm64 Mac.");
}
const root = process.cwd();
const cache = path.join(root, ".cache/app-icon");
await mkdir(cache, { recursive: true });
await mkdir("assets", { recursive: true });
const swiftc = execFileSync("xcrun", ["--find", "swiftc"], {
	encoding: "utf8",
}).trim();
const include = path.resolve(path.dirname(swiftc), "../include/swift");
const overlayArgs = [];
// Match the app build's local workaround for duplicate CLT bridging module maps.
try {
	const oldMap = path.join(include, "module.modulemap");
	const [old, current] = await Promise.all([
		readFile(oldMap, "utf8"),
		readFile(path.join(include, "bridging.modulemap"), "utf8"),
	]);
	if (/module SwiftBridging\s*\{/.test(old) && /module SwiftBridging\s*\{/.test(current)) {
		const empty = path.join(cache, "empty.modulemap");
		const overlay = path.join(cache, "swift-overlay.json");
		await writeFile(empty, "// Local icon compiler overlay; system toolchain is unchanged.\n");
		await writeFile(overlay, JSON.stringify({
			version: 0,
			// Swift and Clang can spell the same CLT directory differently.
			roots: [oldMap, oldMap.replace("/include/swift/", "/include/Swift/")].map(name => ({
				type: "file", name, "external-contents": empty,
			})),
		}));
		overlayArgs.push("-vfsoverlay", overlay, "-Xcc", "-ivfsoverlay", "-Xcc", overlay);
	}
} catch (error) {
	if (error.code !== "ENOENT") throw error;
}
const renderer = path.join(cache, "render-icon");
const iconset = path.join(cache, "AppIcon.iconset");
const sdk = execFileSync("xcrun", ["--sdk", "macosx", "--show-sdk-path"], {
	encoding: "utf8",
}).trim();
execFileSync(swiftc, [
	...overlayArgs, "-swift-version", "5", "-sdk", sdk,
	"-target", "arm64-apple-macos14.2", "-module-cache-path", cache,
	"scripts/render-icon.swift", "-o", renderer,
], { stdio: "inherit" });
execFileSync(renderer, ["assets/app-icon.svg", iconset, "assets/app-icon.png"], { stdio: "inherit" });
execFileSync("/usr/bin/iconutil", ["-c", "icns", iconset, "-o", "assets/app-icon.icns"], { stdio: "inherit" });
console.log("Built app-icon.png and app-icon.icns from the sidebar SVG (16–1024 pixels).");
