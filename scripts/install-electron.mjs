import { execFileSync } from "node:child_process";
import path from "node:path";
execFileSync(
	process.execPath,
	[path.resolve("node_modules/electron/install.js")],
	{
		stdio: "inherit",
		env: {
			...process.env,
			electron_config_cache: path.resolve(".cache/electron-download"),
		},
	},
);
