import fssync from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { app } from "electron";

export const UPLOADS_DIRECTORY = "uploads";
export const LEGACY_MEDIA_DIRECTORIES = [
	"inventory-images",
	"repair-photos",
	"settings",
];
export const MEDIA_BACKUP_DIRECTORIES = [
	UPLOADS_DIRECTORY,
	...LEGACY_MEDIA_DIRECTORIES,
];

const IMAGE_EXTENSIONS = new Set([
	".jpg",
	".jpeg",
	".png",
	".webp",
	".gif",
	".bmp",
	".heic",
	".heif",
]);

const normalizeText = (value) => `${value ?? ""}`.trim();

const toForwardSlashes = (value) => normalizeText(value).replace(/\\/g, "/");

const isWindowsAbsolutePath = (value) =>
	/^[A-Za-z]:[\\/]/.test(value) || /^\\\\[^\\]+\\[^\\]+/.test(value);

const isAbsoluteLikePath = (value) =>
	path.isAbsolute(value) || isWindowsAbsolutePath(value);

const stripUploadsPrefix = (value) =>
	toForwardSlashes(value).replace(/^uploads\/+/i, "");

const sanitizeRelativeMediaPath = (value) => {
	const normalizedValue = stripUploadsPrefix(value);
	if (!normalizedValue || isAbsoluteLikePath(normalizedValue)) {
		return null;
	}
	const normalizedPath = path.posix.normalize(normalizedValue);
	if (
		!normalizedPath ||
		normalizedPath === "." ||
		normalizedPath.startsWith("../") ||
		normalizedPath === ".."
	) {
		return null;
	}
	return normalizedPath;
};

export const getUploadsRootPath = () =>
	path.join(app.getPath("userData"), UPLOADS_DIRECTORY);

export const ensureUploadsDirs = async () => {
	const uploadsRoot = getUploadsRootPath();
	await Promise.all(
		["products", "repairs", "receipts"].map((dir) =>
			fs.mkdir(path.join(uploadsRoot, dir), { recursive: true }),
		),
	);
	return uploadsRoot;
};

export const checkImageExists = (value) => {
	const resolvedPath = resolveImagePath(value);
	return Boolean(resolvedPath && fssync.existsSync(resolvedPath));
};

export const resolveExistingFilePath = (value) => {
	const normalizedValue = normalizeText(value);
	if (!normalizedValue) {
		return null;
	}

	let parsedValue = normalizedValue;
	if (
		(parsedValue.startsWith('"') && parsedValue.endsWith('"')) ||
		(parsedValue.startsWith("'") && parsedValue.endsWith("'"))
	) {
		parsedValue = parsedValue.slice(1, -1).trim();
	}

	const candidatePaths = new Set();
	candidatePaths.add(parsedValue);

	if (parsedValue.startsWith("file://")) {
		try {
			candidatePaths.add(fileURLToPath(parsedValue));
		} catch {
			// Keep fallbacks below.
		}
	}

	if (parsedValue === "~") {
		candidatePaths.add(app.getPath("home"));
	} else if (parsedValue.startsWith("~/") || parsedValue.startsWith("~\\")) {
		candidatePaths.add(path.join(app.getPath("home"), parsedValue.slice(2)));
	}

	for (const candidate of candidatePaths) {
		if (!candidate) {
			continue;
		}

		const absoluteCandidate = path.isAbsolute(candidate)
			? candidate
			: path.resolve(process.cwd(), candidate);

		if (!fssync.existsSync(absoluteCandidate)) {
			continue;
		}

		const stats = fssync.statSync(absoluteCandidate);
		if (stats.isFile()) {
			return absoluteCandidate;
		}
	}

	return null;
};

export const isPathInsideDirectory = (targetPath, directoryPath) => {
	const relativePath = path.relative(directoryPath, targetPath);
	return (
		relativePath === "" ||
		(!relativePath.startsWith("..") && !path.isAbsolute(relativePath))
	);
};

const findByBasename = (fileName) => {
	const safeName = path.posix.basename(toForwardSlashes(fileName || ""));
	if (!safeName) {
		return null;
	}
	const roots = [
		getUploadsRootPath(),
		...LEGACY_MEDIA_DIRECTORIES.map((dir) =>
			path.join(app.getPath("userData"), dir),
		),
	];
	const stack = roots.filter((dir) => fssync.existsSync(dir));
	while (stack.length > 0) {
		const currentDir = stack.pop();
		let entries = [];
		try {
			entries = fssync.readdirSync(currentDir, { withFileTypes: true });
		} catch {
			continue;
		}
		for (const entry of entries) {
			const entryPath = path.join(currentDir, entry.name);
			if (entry.isDirectory()) {
				stack.push(entryPath);
			} else if (entry.isFile() && entry.name === safeName) {
				return entryPath;
			}
		}
	}
	return null;
};

export const resolveImagePath = (value) => {
	const normalizedValue = normalizeText(value);
	if (!normalizedValue) {
		return null;
	}

	const existingPath = resolveExistingFilePath(normalizedValue);
	if (existingPath) {
		return existingPath;
	}

	const relativePath = sanitizeRelativeMediaPath(normalizedValue);
	if (relativePath) {
		const uploadsPath = path.normalize(path.join(getUploadsRootPath(), relativePath));
		if (fssync.existsSync(uploadsPath)) {
			return uploadsPath;
		}

		for (const legacyDir of LEGACY_MEDIA_DIRECTORIES) {
			const legacyPrefix = `${legacyDir}/`;
			if (toForwardSlashes(normalizedValue).startsWith(legacyPrefix)) {
				const legacyPath = path.normalize(
					path.join(app.getPath("userData"), relativePath),
				);
				if (fssync.existsSync(legacyPath)) {
					return legacyPath;
				}
			}
		}
	}

	return findByBasename(normalizedValue);
};

const legacyRelativeFromKnownPath = (value, kind) => {
	const normalized = toForwardSlashes(value);
	const basename = path.basename(normalized);
	if (!basename) {
		return null;
	}
	const mappings = [
		{ marker: "/inventory-images/", target: "products" },
		{ marker: "inventory-images/", target: "products" },
		{ marker: "/repair-photos/", target: "repairs" },
		{ marker: "repair-photos/", target: "repairs" },
		{ marker: "/expense-receipts/", target: "receipts" },
		{ marker: "expense-receipts/", target: "receipts" },
	];
	for (const mapping of mappings) {
		const index = normalized.toLowerCase().indexOf(mapping.marker);
		if (index < 0) {
			continue;
		}
		const afterMarker = normalized.slice(index + mapping.marker.length);
		const safeTail = sanitizeRelativeMediaPath(afterMarker);
		if (!safeTail) {
			return `${mapping.target}/${basename}`;
		}
		return `${mapping.target}/${safeTail}`;
	}
	return kind ? `${kind}/${basename}` : null;
};

export const normalizeImagePathForDb = (value, { kind = null } = {}) => {
	let normalizedValue = normalizeText(value);
	if (!normalizedValue) {
		return null;
	}
	if (normalizedValue.startsWith("file://")) {
		try {
			normalizedValue = fileURLToPath(normalizedValue);
		} catch {
			// Keep the original value for legacy pattern matching.
		}
	}

	const relativePath = sanitizeRelativeMediaPath(normalizedValue);
	if (relativePath) {
		if (["products", "repairs", "receipts"].some((dir) => relativePath === dir || relativePath.startsWith(`${dir}/`))) {
			return relativePath;
		}
	}

	const legacyRelative = legacyRelativeFromKnownPath(normalizedValue, kind);
	if (legacyRelative) {
		return legacyRelative;
	}

	return null;
};

const uniqueFileName = (prefix, extension) =>
	`${prefix}-${Date.now()}-${Math.round(Math.random() * 1_000_000)}${extension}`;

export const saveImageToUploads = async (
	sourcePathInput,
	{ subdir, filenamePrefix = "image", existingPath = null } = {},
) => {
	const sourcePath = resolveImagePath(sourcePathInput) || resolveExistingFilePath(sourcePathInput);
	if (!sourcePath) {
		throw new Error("Selected image path does not exist.");
	}
	const safeSubdir = sanitizeRelativeMediaPath(subdir);
	if (!safeSubdir) {
		throw new Error("Invalid media directory.");
	}

	await ensureUploadsDirs();
	const destinationDirectory = path.join(getUploadsRootPath(), safeSubdir);
	await fs.mkdir(destinationDirectory, { recursive: true });

	const existingResolvedPath = resolveImagePath(existingPath);
	if (
		existingResolvedPath &&
		path.normalize(existingResolvedPath) === path.normalize(sourcePath) &&
		isPathInsideDirectory(existingResolvedPath, getUploadsRootPath())
	) {
		return normalizeImagePathForDb(existingPath, {
			kind: safeSubdir.split("/")[0],
		});
	}

	const sourceExtension = path.extname(sourcePath).toLowerCase();
	const extension = IMAGE_EXTENSIONS.has(sourceExtension) ? sourceExtension : ".jpg";
	const destinationPath = path.join(
		destinationDirectory,
		uniqueFileName(filenamePrefix, extension),
	);
	await fs.copyFile(sourcePath, destinationPath);
	return path.posix.join(safeSubdir, path.basename(destinationPath));
};

export const deleteManagedImage = async (value) => {
	const resolvedPath = resolveImagePath(value);
	if (!resolvedPath) {
		return;
	}
	const allowedRoots = [
		getUploadsRootPath(),
		...LEGACY_MEDIA_DIRECTORIES.map((dir) =>
			path.join(app.getPath("userData"), dir),
		),
	];
	if (!allowedRoots.some((root) => isPathInsideDirectory(resolvedPath, root))) {
		return;
	}
	await fs.unlink(resolvedPath).catch(() => {});
};

export const migrateLegacyImagePaths = async (records, updateRecord) => {
	await ensureUploadsDirs();
	const report = {
		checked: 0,
		updated: 0,
		copied: 0,
		missing: 0,
		unchanged: 0,
	};

	for (const record of records || []) {
		report.checked += 1;
		const currentPath = normalizeText(record.path);
		if (!currentPath) {
			report.unchanged += 1;
			continue;
		}
		const nextRelativePath = normalizeImagePathForDb(currentPath, {
			kind: record.kind,
		});
		if (!nextRelativePath) {
			report.missing += 1;
			continue;
		}

		const targetPath = path.join(getUploadsRootPath(), nextRelativePath);
		const sourcePath = resolveImagePath(currentPath);
		if (sourcePath && !fssync.existsSync(targetPath)) {
			await fs.mkdir(path.dirname(targetPath), { recursive: true });
			await fs.copyFile(sourcePath, targetPath).catch(() => {});
			if (fssync.existsSync(targetPath)) {
				report.copied += 1;
			}
		}

		if (currentPath !== nextRelativePath && (sourcePath || fssync.existsSync(targetPath))) {
			await updateRecord(record, nextRelativePath);
			report.updated += 1;
		} else if (!sourcePath && !fssync.existsSync(targetPath)) {
			report.missing += 1;
		} else {
			report.unchanged += 1;
		}
	}

	return report;
};

export const validateMediaAfterRestore = async (prisma) => {
	const [productRows, repairRows] = await Promise.all([
		prisma.$queryRawUnsafe(
			`SELECT id, "imagePath" as path FROM "InventoryItem" WHERE "imagePath" IS NOT NULL AND TRIM("imagePath") <> '';`,
		),
		prisma.$queryRawUnsafe(
			`SELECT id, "filePath" as path FROM "RepairPhoto" WHERE "filePath" IS NOT NULL AND TRIM("filePath") <> '';`,
		),
	]);
	const productImages = productRows || [];
	const repairImages = repairRows || [];
	const missingProductImages = productImages.filter((row) => !checkImageExists(row.path));
	const missingRepairImages = repairImages.filter((row) => !checkImageExists(row.path));
	const report = {
		productImages: productImages.length,
		repairImages: repairImages.length,
		missingProductImages: missingProductImages.length,
		missingRepairImages: missingRepairImages.length,
		missingImages: missingProductImages.length + missingRepairImages.length,
	};
	if (report.missingImages > 0) {
		console.warn("Media restore validation found missing images:", report);
	} else {
		console.log("Media restore validation completed:", report);
	}
	return report;
};
