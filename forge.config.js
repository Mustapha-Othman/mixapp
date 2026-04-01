const { FusesPlugin } = require("@electron-forge/plugin-fuses");
const { FuseV1Options, FuseVersion } = require("@electron/fuses");

const LICENSE_RUNTIME_FILES = new Set([
	"/license/public-key.pem",
	"/license/keys/public.pem",
]);

const shouldIgnoreFile = (filePath) => {
	if (!filePath) {
		return false;
	}

	if (filePath === "/package.json") {
		return false;
	}

	if (filePath === "/.vite" || filePath.startsWith("/.vite/")) {
		return false;
	}

	if (filePath === "/license" || filePath === "/license/keys") {
		return false;
	}

	if (filePath === "/prisma" || filePath === "/prisma/bootstrap.db" || filePath === "/prisma/schema.prisma") {
		return false;
	}

	if (filePath.startsWith("/license/")) {
		return !LICENSE_RUNTIME_FILES.has(filePath);
	}

	// Keep only runtime dependencies needed by Prisma and better-sqlite3.
	if (filePath === "/node_modules" || filePath === "/node_modules/@prisma") {
		return false;
	}

	if (filePath.startsWith("/node_modules/@prisma/")) {
		return false;
	}

	if (
		filePath === "/node_modules/.prisma" ||
		filePath.startsWith("/node_modules/.prisma/")
	) {
		return false;
	}

	if (
		filePath === "/node_modules/better-sqlite3" ||
		filePath.startsWith("/node_modules/better-sqlite3/") ||
		filePath === "/node_modules/bindings" ||
		filePath.startsWith("/node_modules/bindings/") ||
		filePath === "/node_modules/file-uri-to-path" ||
		filePath.startsWith("/node_modules/file-uri-to-path/")
	) {
		return false;
	}

	return true;
};

const isWindowsHost = process.platform === "win32";

const winMaker = isWindowsHost
	? {
			name: "@electron-forge/maker-wix",
			platforms: ["win32"],
			config: {
				name: "Uno Lite System",
				manufacturer: "Mustapha Othman",
				exe: "uno-lite-system.exe",
				shortName: "UnoLiteSystem",
				ui: {
					chooseDirectory: true,
				},
			},
		}
	: {
			// Wix requires WiX Toolset on non-Windows hosts, which usually isn't present
			// Use a portable ZIP for cross-platform Windows builds.
			name: "@electron-forge/maker-zip",
			platforms: ["win32"],
		};

module.exports = {
	packagerConfig: {
		asar: {
			unpack:
				"{**/node_modules/.prisma/client/*.node,**/node_modules/better-sqlite3/build/Release/*.node}",
		},
		icon:
			process.platform === "darwin"
				? "./public/icons/mac/icon"
				: "./public/icons/win/icon",
		appBundleId: "com.mustapha.unolitesystem",
		executableName: "uno-lite-system",
		ignore: shouldIgnoreFile,
	},
	rebuildConfig: {},
	makers: [
		winMaker,
		{
			name: "@electron-forge/maker-dmg",
			platforms: ["darwin"],
			config: {
				format: "ULFO",
			},
		},
	],
	plugins: [
		{
			name: "@electron-forge/plugin-vite",
			config: {
				// `build` can specify multiple entry builds, which can be Main process, Preload scripts, Worker process, etc.
				// If you are familiar with Vite configuration, it will look really familiar.
				build: [
					{
						// `entry` is just an alias for `build.lib.entry` in the corresponding file of `config`.
						entry: "src/main/main.js",
						config: "vite.main.config.mjs",
						target: "main",
					},
					{
						entry: "src/preload/preload.js",
						config: "vite.preload.config.mjs",
						target: "preload",
					},
				],
				renderer: [
					{
						name: "main_window",
						config: "vite.renderer.config.mjs",
					},
				],
			},
		},
		// Fuses are used to enable/disable various Electron functionality
		// at package time, before code signing the application
		new FusesPlugin({
			version: FuseVersion.V1,
			[FuseV1Options.RunAsNode]: false,
			[FuseV1Options.EnableCookieEncryption]: true,
			[FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false,
			[FuseV1Options.EnableNodeCliInspectArguments]: false,
			[FuseV1Options.EnableEmbeddedAsarIntegrityValidation]: true,
			[FuseV1Options.OnlyLoadAppFromAsar]: true,
		}),
	],
};
