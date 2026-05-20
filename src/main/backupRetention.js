import fs from "node:fs/promises";
import path from "node:path";

const DAY_MS = 24 * 60 * 60 * 1000;
const MIN_BACKUPS_TO_KEEP = 2;
const BACKUP_FILE_PATTERN =
	/^uno(?:lite|Lite)System-backup(?:-close)?-\d{8}-\d{6}\.zip$/i;

const normalizePath = (value) => path.resolve(`${value ?? ""}`);

const getBackupFileDate = (stats) => {
	const timestamps = [stats.mtimeMs, stats.birthtimeMs, stats.ctimeMs];
	const selected = timestamps.find(
		(value) => Number.isFinite(value) && value > 0,
	);
	return new Date(selected || Date.now());
};

export const isUnoLiteBackupFileName = (fileName) =>
	BACKUP_FILE_PATTERN.test(`${fileName ?? ""}`);

export const applyBackupRetention = async ({
	folderPath,
	currentBackupPath,
	retentionDays,
	logger = console,
	onBackupDeleted,
	onBackupDeleteFailed,
} = {}) => {
	const normalizedFolderPath = normalizePath(folderPath);
	const normalizedCurrentBackupPath = currentBackupPath
		? normalizePath(currentBackupPath)
		: "";
	const days = Number(retentionDays);

	if (!Number.isFinite(days) || days <= 0) {
		return { deleted: 0, failed: 0, skipped: true, reason: "keep-forever" };
	}

	let entries = [];
	try {
		entries = await fs.readdir(normalizedFolderPath, { withFileTypes: true });
	} catch (error) {
		logger.error?.("Backup retention scan failed:", error);
		return { deleted: 0, failed: 1, skipped: true, reason: "scan-failed" };
	}

	const backups = [];
	await Promise.all(
		entries.map(async (entry) => {
			if (!entry.isFile() || !isUnoLiteBackupFileName(entry.name)) {
				return;
			}
			const filePath = path.join(normalizedFolderPath, entry.name);
			try {
				const stats = await fs.stat(filePath);
				backups.push({
					filePath,
					fileName: entry.name,
					timestampMs: getBackupFileDate(stats).getTime(),
				});
			} catch (error) {
				logger.error?.(`Failed to inspect backup: ${filePath}`, error);
			}
		}),
	);

	if (backups.length <= MIN_BACKUPS_TO_KEEP) {
		return { deleted: 0, failed: 0, skipped: true, reason: "minimum-backups" };
	}

	const cutoffMs = Date.now() - days * DAY_MS;
	const newestProtected = new Set(
		[...backups]
			.sort((a, b) => b.timestampMs - a.timestampMs)
			.slice(0, MIN_BACKUPS_TO_KEEP)
			.map((backup) => normalizePath(backup.filePath)),
	);

	let deleted = 0;
	let failed = 0;
	for (const backup of backups) {
		const normalizedBackupPath = normalizePath(backup.filePath);
		if (
			normalizedBackupPath === normalizedCurrentBackupPath ||
			newestProtected.has(normalizedBackupPath) ||
			backup.timestampMs >= cutoffMs
		) {
			continue;
		}

		try {
			await fs.unlink(backup.filePath);
			deleted += 1;
			logger.log?.(`Old backup deleted: ${backup.filePath}`);
			await onBackupDeleted?.(backup);
		} catch (error) {
			failed += 1;
			logger.error?.(`Failed to delete backup: ${backup.filePath}`, error);
			await onBackupDeleteFailed?.(backup, error);
		}
	}

	return { deleted, failed, skipped: false };
};
