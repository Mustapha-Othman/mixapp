#!/usr/bin/env node

const expected = process.argv[2];

if (!expected) {
	console.error("Missing expected platform argument (e.g. win32, darwin).");
	process.exit(1);
}

if (process.platform !== expected) {
	console.error(
		[
			`This command must run on ${expected}.`,
			`Current host platform is ${process.platform}.`,
			"",
			"Reason: this app includes native modules (better-sqlite3 and Prisma engines),",
			"and cross-building from another OS can package incompatible binaries.",
		].join("\n"),
	);
	process.exit(1);
}

if (process.platform === "darwin" && process.arch === "x64" && process.version === "v24.17.0") {
	console.error(
		[
			"Node.js 24.17.0 on macOS x64 cannot reliably extract the Electron runtime archive.",
			"Electron Forge can remain stuck at 'Copying files' without reporting an error.",
			"",
			"Switch to the project Node.js version, then retry:",
			"  nvm install",
			"  nvm use",
			"  yarn build:mac",
		].join("\n"),
	);
	process.exit(1);
}
