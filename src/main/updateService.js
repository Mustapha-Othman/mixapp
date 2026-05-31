import crypto from "node:crypto";
import fssync from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";
import { spawn } from "node:child_process";

import { app, BrowserWindow, dialog, net } from "electron";

const UPDATE_CHANNEL = "stable";
const UPDATE_BASE_URL = "https://devmustapha.vercel.app/unolitesystem/stable";
const UPDATE_MANIFEST_URL = `${UPDATE_BASE_URL}/latest.json`;
const INSTALLER_EXTENSION = ".exe";

const STATUS_CHANNEL = "update:status";
const PROGRESS_CHANNEL = "update:progress";

const ARABIC_ERROR_MESSAGES = {
	NETWORK: "تعذر الاتصال بخادم التحديثات. تحقق من الإنترنت وحاول مرة أخرى.",
	MANIFEST_INVALID: "ملف التحديث غير صالح. يرجى التواصل مع الدعم الفني.",
	NO_UPDATE: "لا يوجد تحديث جديد متاح حالياً.",
	DOWNLOAD_IN_PROGRESS: "يتم تنزيل التحديث بالفعل. يرجى الانتظار.",
	CHECK_IN_PROGRESS: "يتم فحص التحديثات حالياً. يرجى الانتظار.",
	NO_UPDATE_AVAILABLE: "لا يوجد تحديث متاح للتنزيل.",
	FILE_MISSING: "ملف التحديث غير موجود بعد التنزيل. حاول تنزيله مرة أخرى.",
	CHECKSUM_FAILED: "فشل التحقق من سلامة ملف التحديث. تم إيقاف التثبيت لحماية بياناتك.",
	BACKUP_FAILED: "فشل إنشاء نسخة احتياطية قبل التحديث. تم إيقاف التثبيت لحماية بياناتك.",
	UNSAFE_USER_DATA_PATH:
		"مسار بيانات المستخدم داخل مجلد تثبيت البرنامج. يجب نقل البيانات إلى مجلد بيانات المستخدم الآمن قبل التحديث.",
	INSTALLER_LAUNCH_FAILED: "تعذر تشغيل مثبت التحديث. حاول تشغيل الملف يدوياً أو تواصل مع الدعم الفني.",
	UNSUPPORTED_PLATFORM: "التحديث التلقائي متاح حالياً لإصدار ويندوز فقط.",
};

const initialStatus = () => ({
	state: "idle",
	channel: UPDATE_CHANNEL,
	updateServerUrl: UPDATE_BASE_URL,
	manifestUrl: UPDATE_MANIFEST_URL,
	currentVersion: app.getVersion(),
	latestVersion: null,
	updateAvailable: false,
	manifest: null,
	downloadedFilePath: null,
	downloadedSha256: null,
	backupPath: null,
	error: null,
	userDataPath: app.getPath("userData"),
	userDataSafe: true,
	migrationPlan: null,
	checkedAt: null,
	updatedAt: new Date().toISOString(),
});

const normalizeText = (value) => `${value ?? ""}`.trim();

const safeError = (code, message = null, details = null) => ({
	code,
	message: message || ARABIC_ERROR_MESSAGES[code] || ARABIC_ERROR_MESSAGES.NETWORK,
	details,
	at: new Date().toISOString(),
});

const parseVersion = (version) => {
	const normalized = normalizeText(version).replace(/^v/i, "");
	const [mainPart, prereleasePart = ""] = normalized.split("-", 2);
	const parts = mainPart.split(".");
	if (parts.length < 1 || parts.length > 3) {
		return null;
	}
	const numbers = parts.map((part) => {
		if (!/^\d+$/.test(part)) {
			return null;
		}
		return Number.parseInt(part, 10);
	});
	if (numbers.some((part) => part === null)) {
		return null;
	}
	while (numbers.length < 3) {
		numbers.push(0);
	}
	return {
		major: numbers[0],
		minor: numbers[1],
		patch: numbers[2],
		prerelease: prereleasePart,
	};
};

const compareSemver = (left, right) => {
	const leftVersion = parseVersion(left);
	const rightVersion = parseVersion(right);
	if (!leftVersion || !rightVersion) {
		throw new Error("Invalid semantic version.");
	}
	for (const key of ["major", "minor", "patch"]) {
		if (leftVersion[key] > rightVersion[key]) return 1;
		if (leftVersion[key] < rightVersion[key]) return -1;
	}
	if (leftVersion.prerelease && !rightVersion.prerelease) return -1;
	if (!leftVersion.prerelease && rightVersion.prerelease) return 1;
	return leftVersion.prerelease.localeCompare(rightVersion.prerelease);
};

const isPathInsideDirectory = (targetPath, directoryPath) => {
	const relativePath = path.relative(path.normalize(directoryPath), path.normalize(targetPath));
	return relativePath === "" || (!relativePath.startsWith("..") && !path.isAbsolute(relativePath));
};

const buildMigrationPlan = (userDataPath) => ({
	reason: "userData is inside the app installation directory",
	targetUserDataPath: app.getPath("userData"),
	steps: [
		"Close Uno Lite System.",
		`Copy the current data folder to ${app.getPath("userData")}.`,
		"Verify database, license, settings, uploads, product images, and repair images exist in the new location.",
		"Restart the app and confirm data is visible before installing updates.",
	],
	currentUserDataPath: userDataPath,
});

const checkUserDataSafety = () => {
	const userDataPath = app.getPath("userData");
	const installRoots = [path.dirname(app.getPath("exe")), process.resourcesPath, app.getAppPath()].filter(Boolean);
	const unsafeRoot = installRoots.find((root) => isPathInsideDirectory(userDataPath, root));
	return {
		userDataPath,
		userDataSafe: !unsafeRoot,
		migrationPlan: unsafeRoot ? buildMigrationPlan(userDataPath) : null,
	};
};

const assertInstallerUrl = (urlValue) => {
	const parsedUrl = new URL(urlValue);
	if (parsedUrl.protocol !== "https:") {
		throw new Error("Installer URL must use HTTPS.");
	}
	if (!parsedUrl.pathname.toLowerCase().endsWith(INSTALLER_EXTENSION)) {
		throw new Error("Installer URL must point to an .exe file.");
	}
	return parsedUrl.toString();
};

const validateManifest = (payload) => {
	if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
		throw new Error("Manifest must be an object.");
	}
	const version = normalizeText(payload.version);
	const url = normalizeText(payload.url);
	const releaseNotes = normalizeText(payload.releaseNotes);
	const sha256 = normalizeText(payload.sha256).toLowerCase() || null;
	if (!parseVersion(version)) {
		throw new Error("Manifest version must be valid semver.");
	}
	if (!url) {
		throw new Error("Manifest URL is required.");
	}
	if (sha256 && !/^[a-f0-9]{64}$/.test(sha256)) {
		throw new Error("Manifest sha256 must be a 64-character hex string.");
	}
	return {
		version,
		url: assertInstallerUrl(url),
		releaseNotes,
		sha256,
	};
};

const copyIfExists = async (sourcePath, targetPath) => {
	if (!fssync.existsSync(sourcePath)) {
		return false;
	}
	await fs.mkdir(path.dirname(targetPath), { recursive: true });
	const stats = await fs.stat(sourcePath);
	if (stats.isDirectory()) {
		await fs.cp(sourcePath, targetPath, { recursive: true, force: true });
		return true;
	}
	if (stats.isFile()) {
		await fs.copyFile(sourcePath, targetPath);
		return true;
	}
	return false;
};

const ensureUpdateBackup = async ({ backupDatabaseTo }) => {
	const stamp = new Date().toISOString().replace(/[:.]/g, "-");
	const backupRoot = path.join(app.getPath("userData"), "backups", "updates", `before-update-${stamp}`);
	await fs.mkdir(backupRoot, { recursive: true });

	await backupDatabaseTo(path.join(backupRoot, "database-and-uploads.zip"));

	const userDataPath = app.getPath("userData");
	const copied = [];
	const copyTargets = [
		["app-config.json", "settings/app-config.json"],
		["config.json", "settings/config.json"],
		["security", "license/security"],
		["license", "license/files"],
		["settings", "settings/files"],
		["uploads", "uploads"],
		["inventory-images", "product-images"],
		["repair-photos", "repair-images"],
	];
	for (const [source, target] of copyTargets) {
		if (await copyIfExists(path.join(userDataPath, source), path.join(backupRoot, target))) {
			copied.push(source);
		}
	}

	await fs.writeFile(
		path.join(backupRoot, "metadata.json"),
		JSON.stringify(
			{
				app: "Uno Lite System",
				purpose: "pre-update backup",
				createdAt: new Date().toISOString(),
				userDataPath,
				databasePath: null,
				copied,
			},
			null,
			2,
		),
		"utf8",
	);
	return backupRoot;
};

export const createUpdateService = ({ backupDatabaseTo }) => {
	let status = initialStatus();
	let checkingPromise = null;
	let downloadPromise = null;

	const emitStatus = () => {
		status = {
			...status,
			currentVersion: app.getVersion(),
			...checkUserDataSafety(),
			updatedAt: new Date().toISOString(),
		};
		for (const window of BrowserWindow.getAllWindows()) {
			if (!window.isDestroyed()) {
				window.webContents.send(STATUS_CHANNEL, status);
			}
		}
		return status;
	};

	const setStatus = (patch) => {
		status = {
			...status,
			...patch,
			error: patch.error === undefined ? status.error : patch.error,
		};
		return emitStatus();
	};

	const emitProgress = (progress) => {
		for (const window of BrowserWindow.getAllWindows()) {
			if (!window.isDestroyed()) {
				window.webContents.send(PROGRESS_CHANNEL, progress);
			}
		}
	};

	const checkForUpdates = async () => {
		if (checkingPromise) {
			throw safeError("CHECK_IN_PROGRESS");
		}
		checkingPromise = (async () => {
			setStatus({ state: "checking", error: null });
			try {
				const response = await net.fetch(UPDATE_MANIFEST_URL, {
					cache: "no-store",
				});
				if (!response.ok) {
					throw new Error(`Manifest request failed: ${response.status}`);
				}
				const manifest = validateManifest(await response.json());
				const updateAvailable = compareSemver(manifest.version, app.getVersion()) > 0;
				return setStatus({
					state: updateAvailable ? "available" : "not-available",
					latestVersion: manifest.version,
					updateAvailable,
					manifest,
					checkedAt: new Date().toISOString(),
					error: null,
				});
			} catch (error) {
				const details = error instanceof Error ? error.message : `${error ?? ""}`;
				const isManifestInvalid =
					error instanceof SyntaxError || /manifest|semantic version|installer url|sha256/i.test(details);
				const updateError = safeError(
					isManifestInvalid ? "MANIFEST_INVALID" : "NETWORK",
					isManifestInvalid ? ARABIC_ERROR_MESSAGES.MANIFEST_INVALID : null,
					details,
				);
				setStatus({ state: "error", error: updateError });
				throw updateError;
			} finally {
				checkingPromise = null;
			}
		})();
		return checkingPromise;
	};

	const downloadUpdate = async () => {
		if (downloadPromise) {
			throw safeError("DOWNLOAD_IN_PROGRESS");
		}
		if (!status.manifest || !status.updateAvailable) {
			throw safeError("NO_UPDATE_AVAILABLE");
		}
		downloadPromise = (async () => {
			const manifest = status.manifest;
			const updatesDir = path.join(app.getPath("temp"), "unolitesystem-updates");
			await fs.mkdir(updatesDir, { recursive: true });
			const fileName = path.basename(new URL(manifest.url).pathname);
			const targetPath = path.join(updatesDir, fileName);
			const tempPath = `${targetPath}.download`;
			setStatus({ state: "downloading", downloadedFilePath: null, downloadedSha256: null, error: null });
			emitProgress({
				percent: 0,
				transferredBytes: 0,
				totalBytes: null,
				bytesPerSecond: null,
				filePath: null,
			});

			try {
				const response = await net.fetch(manifest.url, { cache: "no-store" });
				if (!response.ok) {
					throw new Error(`Installer request failed: ${response.status}`);
				}
				const totalBytesHeader = response.headers.get("content-length");
				const totalBytes = totalBytesHeader ? Number.parseInt(totalBytesHeader, 10) : null;
				const hash = crypto.createHash("sha256");
				let transferredBytes = 0;
				const startedAt = Date.now();
				const fileHandle = await fs.open(tempPath, "w");
				try {
					if (response.body) {
						const reader = response.body.getReader();
						while (true) {
							const readResult = await reader.read();
							if (readResult.done) {
								break;
							}
							const chunk = Buffer.from(readResult.value);
							await fileHandle.write(chunk);
							hash.update(chunk);
							transferredBytes += chunk.length;
							const elapsedSeconds = Math.max(1, (Date.now() - startedAt) / 1000);
							emitProgress({
								percent: totalBytes ? Math.min(100, (transferredBytes / totalBytes) * 100) : null,
								transferredBytes,
								totalBytes,
								bytesPerSecond: Math.round(transferredBytes / elapsedSeconds),
								filePath: null,
							});
						}
					} else {
						const arrayBuffer = await response.arrayBuffer();
						const buffer = Buffer.from(arrayBuffer);
						await fileHandle.write(buffer);
						hash.update(buffer);
						transferredBytes = buffer.length;
					}
				} finally {
					await fileHandle.close();
				}

				await fs.rename(tempPath, targetPath);
				if (!fssync.existsSync(targetPath)) {
					throw new Error("Downloaded installer does not exist.");
				}
				const downloadedSha256 = hash.digest("hex");
				if (manifest.sha256 && downloadedSha256 !== manifest.sha256) {
					await fs.rm(targetPath, { force: true }).catch(() => undefined);
					throw safeError("CHECKSUM_FAILED");
				}
				emitProgress({
					percent: 100,
					transferredBytes,
					totalBytes: totalBytes || transferredBytes,
					bytesPerSecond: null,
					filePath: targetPath,
				});
				return setStatus({
					state: "downloaded",
					downloadedFilePath: targetPath,
					downloadedSha256,
					error: null,
				});
			} catch (error) {
				await fs.rm(tempPath, { force: true }).catch(() => undefined);
				const updateError =
					error && typeof error === "object" && "code" in error
						? error
						: safeError("NETWORK", null, error instanceof Error ? error.message : `${error ?? ""}`);
				setStatus({ state: "error", error: updateError });
				throw updateError;
			} finally {
				downloadPromise = null;
			}
		})();
		return downloadPromise;
	};

	const installDownloadedUpdate = async () => {
		if (process.platform !== "win32") {
			throw safeError("UNSUPPORTED_PLATFORM");
		}
		if (!status.downloadedFilePath || !fssync.existsSync(status.downloadedFilePath)) {
			throw safeError("FILE_MISSING");
		}
		if (!status.userDataSafe) {
			throw safeError("UNSAFE_USER_DATA_PATH");
		}

		const confirmation = await dialog.showMessageBox(BrowserWindow.getFocusedWindow() || null, {
			type: "question",
			buttons: ["تثبيت وإعادة تشغيل", "إلغاء"],
			defaultId: 0,
			cancelId: 1,
			message: "هل تريد تثبيت التحديث الآن؟",
			detail: "سيتم إنشاء نسخة احتياطية ثم تشغيل مثبت ويندوز غير الصامت وإغلاق البرنامج بأمان.",
			noLink: true,
		});
		if (confirmation.response !== 0) {
			return setStatus({ state: "downloaded" });
		}

		try {
			setStatus({ state: "backing-up", error: null });
			const backupPath = await ensureUpdateBackup({ backupDatabaseTo });
			setStatus({ state: "ready-to-install", backupPath, error: null });
			try {
				const child = spawn(status.downloadedFilePath, [], {
					detached: true,
					stdio: "ignore",
					windowsHide: false,
				});
				child.unref();
			} catch (error) {
				throw safeError("INSTALLER_LAUNCH_FAILED", null, error instanceof Error ? error.message : `${error ?? ""}`);
			}
			setStatus({ state: "installing", backupPath, error: null });
			setTimeout(() => app.quit(), 500);
			return status;
		} catch (error) {
			const updateError =
				error && typeof error === "object" && "code" in error
					? error
					: safeError("BACKUP_FAILED", null, error instanceof Error ? error.message : `${error ?? ""}`);
			setStatus({ state: "error", error: updateError });
			throw updateError;
		}
	};

	return {
		checkForUpdates,
		downloadUpdate,
		installDownloadedUpdate,
		getUpdateStatus: () => emitStatus(),
	};
};
