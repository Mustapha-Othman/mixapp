import path from "node:path";
import fs from "node:fs/promises";
import fssync from "node:fs";

const INVENTORY_IMAGE_DIRECTORY = "inventory-images";

const normalizeText = (value) => `${value ?? ""}`.trim();

const resolveExistingFilePath = (value) => {
	const normalizedValue = normalizeText(value);
	if (!normalizedValue) return null;

	let parsedValue = normalizedValue;
	if (
		(parsedValue.startsWith('"') && parsedValue.endsWith('"')) ||
		(parsedValue.startsWith("'") && parsedValue.endsWith("'"))
	) {
		parsedValue = parsedValue.slice(1, -1).trim();
	}

	const candidatePaths = new Set();
	candidatePaths.add(parsedValue);

	// Mock fileURLToPath handling
	if (parsedValue.startsWith("file://")) {
		try {
			const { fileURLToPath } = require("url");
			candidatePaths.add(fileURLToPath(parsedValue));
		} catch {}
	}

	for (const candidate of candidatePaths) {
		if (!candidate) continue;
		const absoluteCandidate = path.isAbsolute(candidate)
			? candidate
			: path.resolve(process.cwd(), candidate);

		if (!fssync.existsSync(absoluteCandidate)) continue;
		const stats = fssync.statSync(absoluteCandidate);
		if (stats.isFile()) return absoluteCandidate;
	}
	return null;
};

const toComparablePathKey = (value) => {
	const normalizedValue = normalizeText(value);
	if (!normalizedValue) return null;
	const absolutePath = path.resolve(normalizedValue).replace(/\\/g, "/");
	return process.platform === "win32" ? absolutePath.toLowerCase() : absolutePath;
};

const persistInventoryImage = async (
	sourcePathInput,
	existingImagePath = null,
) => {
	const sourcePath = resolveExistingFilePath(sourcePathInput);
	if (!sourcePath) {
		throw new Error("Selected inventory image path does not exist.");
	}

	const imageDirectory = path.join(
		process.cwd(), // mocked app.getPath("userData")
		INVENTORY_IMAGE_DIRECTORY,
	);
	await fs.mkdir(imageDirectory, { recursive: true });

	const sourceComparablePath = toComparablePathKey(sourcePath);
	const existingComparablePath = toComparablePathKey(existingImagePath);
	if (
		sourceComparablePath &&
		existingComparablePath &&
		sourceComparablePath === existingComparablePath
	) {
		return existingImagePath;
	}

	const extension = path.extname(sourcePath) || ".jpg";
	const destinationPath = path.join(
		imageDirectory,
		`inventory-${Date.now()}-${Math.round(Math.random() * 1_000_000)}${extension}`,
	);
	await fs.copyFile(sourcePath, destinationPath);
	return destinationPath;
};

async function test() {
	try {
        const tempImage = path.join(process.cwd(), "test_temp_img.jpg");
        await fs.writeFile(tempImage, "fake image");
		const result = await persistInventoryImage(tempImage, null);
		console.log("Success:", result);
	} catch(e) {
		console.error("Error:", e);
	}
}

test();
