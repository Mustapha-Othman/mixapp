import "dotenv/config";
import crypto from "node:crypto";
import fssync from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "@prisma/client";
import {
	addDays,
	endOfDay,
	endOfMonth,
	format,
	startOfDay,
	startOfMonth,
	subDays,
} from "date-fns";
import { app } from "electron";

const DEFAULT_PIN_SECRET = "phonefixpro-local-secret";
const DEFAULT_PAGE_SIZE = 25;
const INVENTORY_IMAGE_DIRECTORY = "inventory-images";
const BOOTSTRAP_DATABASE_RELATIVE_PATH = path.join("prisma", "bootstrap.db");
const USER_ROLES = ["ADMIN", "CASHIER", "TECHNICIAN"];
const DEFAULT_ADMIN_USERNAME = "admin";
const DEFAULT_CASHIER_USERNAME = "cashier";
const DEFAULT_ADMIN_PASSWORD = process.env.PHONEFIXPRO_DEFAULT_ADMIN_PIN || "1234";
const DEFAULT_CASHIER_PASSWORD =
	process.env.PHONEFIXPRO_DEFAULT_CASHIER_PIN || "1111";
const USER_PASSWORD_HASH_ALGO = "pbkdf2_sha512";
const USER_PASSWORD_HASH_ITERATIONS = 120000;
const USER_PASSWORD_HASH_BYTES = 64;
const LOYALTY_EARN_SPEND_UNIT = 10;
const LOYALTY_EARN_POINTS = 1;
const LOYALTY_REDEEM_VALUE = 0.1;

const APP_ENUMS = {
	repairStatus: [
		"RECEIVED",
		"DIAGNOSING",
		"WAITING_PARTS",
		"IN_REPAIR",
		"READY",
		"DELIVERED",
		"CANCELLED",
	],
	repairPriority: ["LOW", "NORMAL", "HIGH", "URGENT"],
	inventoryCategory: ["SPARE_PART", "ACCESSORY", "DEVICE", "SUPPLY"],
	inventoryType: ["FOR_SALE", "INTERNAL_USE", "BOTH"],
	paymentMethod: ["CASH", "CARD", "TRANSFER", "MOBILE", "OTHER"],
	saleStatus: ["COMPLETED", "VOIDED"],
	invoiceStatus: ["DRAFT", "SENT", "PAID", "PARTIAL", "VOID"],
	expenseCategory: [
		"RENT",
		"UTILITIES",
		"SUPPLIES",
		"SALARY",
		"EQUIPMENT",
		"MARKETING",
		"OTHER",
	],
	stockAdjustmentReason: [
		"RECEIVED_SHIPMENT",
		"DAMAGED",
		"USED_IN_REPAIR",
		"SALE",
		"RETURN",
		"MANUAL_CORRECTION",
	],
	userRole: USER_ROLES,
};

let prismaClient;
let runtimeDatabasePath;

const toPlain = (value) =>
	JSON.parse(
		JSON.stringify(value, (_key, nestedValue) => {
			if (typeof nestedValue === "bigint") {
				const asNumber = Number(nestedValue);
				return Number.isSafeInteger(asNumber)
					? asNumber
					: nestedValue.toString();
			}
			return nestedValue;
		}),
	);

const toNumber = (value, fallback = 0) => {
	const parsedValue = Number.parseFloat(`${value ?? ""}`);
	return Number.isFinite(parsedValue) ? parsedValue : fallback;
};

const toPositiveInteger = (value, fieldName) => {
	const parsedValue = Number.parseInt(`${value ?? ""}`, 10);
	if (!Number.isInteger(parsedValue) || parsedValue < 1) {
		throw new Error(`${fieldName} must be a positive integer.`);
	}
	return parsedValue;
};

const toNonNegativeInteger = (value, fieldName) => {
	const parsedValue = Number.parseInt(`${value ?? ""}`, 10);
	if (!Number.isInteger(parsedValue) || parsedValue < 0) {
		throw new Error(`${fieldName} must be a non-negative integer.`);
	}
	return parsedValue;
};

const normalizeText = (value) => `${value ?? ""}`.trim();

const normalizeUsername = (value) => normalizeText(value).toLowerCase();

const assertValidUsername = (value) => {
	const normalizedValue = normalizeUsername(value);
	if (!/^[a-z0-9._-]{3,32}$/.test(normalizedValue)) {
		throw new Error(
			"Username must be 3-32 characters and contain only letters, numbers, dots, underscores, or dashes.",
		);
	}
	return normalizedValue;
};

const assertValidPassword = (value, fieldName = "Password") => {
	const text = `${value ?? ""}`;
	if (text.length < 4) {
		throw new Error(`${fieldName} must be at least 4 characters.`);
	}
	return text;
};

const assertValidPin = (value, fieldName = "PIN") => {
	const pin = normalizeText(value);
	if (!/^\d{4,6}$/.test(pin)) {
		throw new Error(`${fieldName} must be 4-6 digits.`);
	}
	return pin;
};

const resolveExistingFilePath = (value) => {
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

const toComparablePathKey = (value) => {
	const normalizedValue = normalizeText(value);
	if (!normalizedValue) {
		return null;
	}
	const absolutePath = path.resolve(normalizedValue).replace(/\\/g, "/");
	return process.platform === "win32"
		? absolutePath.toLowerCase()
		: absolutePath;
};

const isPathInsideDirectory = (targetPath, directoryPath) => {
	const relativePath = path.relative(directoryPath, targetPath);
	return (
		relativePath === "" ||
		(!relativePath.startsWith("..") && !path.isAbsolute(relativePath))
	);
};

const deleteManagedInventoryImage = async (value) => {
	const imagePath = resolveExistingFilePath(value);
	if (!imagePath) {
		return;
	}
	const imageDirectory = path.join(
		app.getPath("userData"),
		INVENTORY_IMAGE_DIRECTORY,
	);
	if (!isPathInsideDirectory(imagePath, imageDirectory)) {
		return;
	}
	await fs.unlink(imagePath).catch(() => {});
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
		app.getPath("userData"),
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

	if (existingImagePath) {
		await deleteManagedInventoryImage(existingImagePath);
	}

	return destinationPath;
};

const asNullableText = (value) => {
	const normalizedValue = normalizeText(value);
	return normalizedValue ? normalizedValue : null;
};

const asNullableDate = (value) => {
	if (!value) {
		return null;
	}
	const parsedDate = new Date(value);
	if (Number.isNaN(parsedDate.getTime())) {
		throw new Error("Invalid date value provided.");
	}
	return parsedDate;
};

const resolveEnvDatabasePath = () => {
	const configuredUrl = process.env.DATABASE_URL;
	if (!configuredUrl?.startsWith("file:")) {
		return null;
	}

	const rawPath = configuredUrl.slice("file:".length).trim();
	if (!rawPath) {
		return null;
	}

	if (rawPath === ":memory:") {
		return ":memory:";
	}

	return path.isAbsolute(rawPath)
		? rawPath
		: path.resolve(process.cwd(), rawPath);
};

const getRuntimeDatabasePath = () => {
	if (runtimeDatabasePath) {
		return runtimeDatabasePath;
	}

	if (!app.isPackaged) {
		const envPath = resolveEnvDatabasePath();
		if (envPath && envPath !== ":memory:") {
			const envDirectory = path.dirname(envPath);
			fssync.mkdirSync(envDirectory, { recursive: true });
			runtimeDatabasePath = envPath;
			return runtimeDatabasePath;
		}
	}

	const userDataPath = app.getPath("userData");
	fssync.mkdirSync(userDataPath, { recursive: true });
	runtimeDatabasePath = path.join(userDataPath, "phonefixpro.db");
	return runtimeDatabasePath;
};

export const getDatabaseFilePath = () => getRuntimeDatabasePath();

const getDatabaseUrl = () => {
	const runtimePath = getRuntimeDatabasePath();
	return runtimePath === ":memory:" ? "file::memory:" : `file:${runtimePath}`;
};

const getBootstrapDatabasePath = () => {
	const candidatePaths = new Set();
	const resourcesPath = process.resourcesPath || "";
	const moduleDirectory = path.dirname(fileURLToPath(import.meta.url));

	candidatePaths.add(path.resolve(process.cwd(), BOOTSTRAP_DATABASE_RELATIVE_PATH));
	candidatePaths.add(path.resolve(moduleDirectory, "..", BOOTSTRAP_DATABASE_RELATIVE_PATH));
	if (resourcesPath) {
		candidatePaths.add(
			path.join(resourcesPath, "app.asar.unpacked", BOOTSTRAP_DATABASE_RELATIVE_PATH),
		);
		candidatePaths.add(path.join(resourcesPath, BOOTSTRAP_DATABASE_RELATIVE_PATH));
		candidatePaths.add(
			path.join(resourcesPath, "app.asar", BOOTSTRAP_DATABASE_RELATIVE_PATH),
		);
	}

	for (const candidatePath of candidatePaths) {
		if (!candidatePath || !fssync.existsSync(candidatePath)) {
			continue;
		}
		const stats = fssync.statSync(candidatePath);
		if (stats.isFile()) {
			return candidatePath;
		}
	}

	return null;
};

const restoreRuntimeDatabaseFromBootstrap = async ({ overwrite = false } = {}) => {
	const runtimePath = getRuntimeDatabasePath();
	if (runtimePath === ":memory:") {
		return false;
	}
	if (!overwrite && fssync.existsSync(runtimePath)) {
		return false;
	}

	const bootstrapPath = getBootstrapDatabasePath();
	if (!bootstrapPath) {
		return false;
	}

	await closeDatabase();
	await fs.mkdir(path.dirname(runtimePath), { recursive: true });
	await fs.copyFile(bootstrapPath, runtimePath);
	return true;
};

const getPinKey = () => {
	const secret = process.env.PHONEFIXPRO_PIN_SECRET || DEFAULT_PIN_SECRET;
	return crypto.createHash("sha256").update(secret).digest();
};

const normalizePatternValue = (value) => {
	if (!Array.isArray(value)) {
		return normalizeText(value);
	}
	const points = value.map((point) => normalizeText(point)).filter(Boolean);
	return points.join("-");
};

const normalizePasswordPinInput = (value) => {
	if (value === undefined || value === null) {
		return "";
	}
	if (
		typeof value === "string" ||
		typeof value === "number" ||
		typeof value === "bigint" ||
		typeof value === "boolean"
	) {
		return normalizeText(value);
	}
	if (Array.isArray(value)) {
		return normalizePatternValue(value);
	}
	if (typeof value === "object") {
		const patternCandidate = value.pattern ?? value.path ?? value.points;
		if (patternCandidate !== undefined) {
			const normalizedPattern = normalizePatternValue(patternCandidate);
			if (normalizedPattern) {
				return normalizedPattern;
			}
		}

		const plainTextCandidate =
			value.password ?? value.pin ?? value.code ?? value.value;
		if (plainTextCandidate !== undefined) {
			return normalizeText(plainTextCandidate);
		}

		try {
			return normalizeText(JSON.stringify(value));
		} catch (_error) {
			return normalizeText(value);
		}
	}
	return normalizeText(value);
};

const encryptPasswordPin = (pin) => {
	const normalizedPin = normalizePasswordPinInput(pin);
	if (!normalizedPin) {
		return null;
	}

	const iv = crypto.randomBytes(12);
	const cipher = crypto.createCipheriv("aes-256-gcm", getPinKey(), iv);
	const encrypted = Buffer.concat([
		cipher.update(normalizedPin, "utf8"),
		cipher.final(),
	]);
	const authTag = cipher.getAuthTag();
	return `v1:${iv.toString("hex")}:${authTag.toString("hex")}:${encrypted.toString("hex")}`;
};

const decryptPasswordPin = (encryptedValue) => {
	if (!encryptedValue) {
		return null;
	}
	const rawValue = `${encryptedValue}`;
	const parts = rawValue.split(":");
	if (parts.length !== 4 || parts[0] !== "v1") {
		return rawValue;
	}

	const [, ivHex, authTagHex, encryptedHex] = parts;
	try {
		const decipher = crypto.createDecipheriv(
			"aes-256-gcm",
			getPinKey(),
			Buffer.from(ivHex, "hex"),
		);
		decipher.setAuthTag(Buffer.from(authTagHex, "hex"));
		const decrypted = Buffer.concat([
			decipher.update(Buffer.from(encryptedHex, "hex")),
			decipher.final(),
		]);
		return decrypted.toString("utf8");
	} catch (_error) {
		return rawValue;
	}
};

const hashUserPassword = (password) => {
	const validatedPassword = assertValidPassword(password);
	const salt = crypto.randomBytes(16);
	const derived = crypto.pbkdf2Sync(
		validatedPassword,
		salt,
		USER_PASSWORD_HASH_ITERATIONS,
		USER_PASSWORD_HASH_BYTES,
		"sha512",
	);
	return `${USER_PASSWORD_HASH_ALGO}$${USER_PASSWORD_HASH_ITERATIONS}$${salt.toString(
		"hex",
	)}$${derived.toString("hex")}`;
};

const verifyUserPassword = (password, storedHash) => {
	const [algo, iterationText, saltHex, hashHex] = `${storedHash ?? ""}`.split(
		"$",
	);
	if (
		algo !== USER_PASSWORD_HASH_ALGO ||
		!iterationText ||
		!saltHex ||
		!hashHex
	) {
		return false;
	}

	const iterations = Number.parseInt(iterationText, 10);
	if (!Number.isInteger(iterations) || iterations < 1000) {
		return false;
	}

	const expectedHash = Buffer.from(hashHex, "hex");
	const derived = crypto.pbkdf2Sync(
		`${password ?? ""}`,
		Buffer.from(saltHex, "hex"),
		iterations,
		expectedHash.length,
		"sha512",
	);
	return (
		derived.length === expectedHash.length &&
		crypto.timingSafeEqual(derived, expectedHash)
	);
};

const isUserRole = (value) => USER_ROLES.includes(value);

const toUserRole = (value, fallback = "CASHIER") => {
	if (value === undefined || value === null || value === "") {
		return fallback;
	}
	if (!isUserRole(value)) {
		throw new Error("Invalid user role.");
	}
	return value;
};

const sanitizeAuthUser = (user) => {
	if (!user) {
		return null;
	}
	const { passwordHash, ...safeUser } = user;
	return toPlain(safeUser);
};

const toPageInput = (filters = {}) => {
	const page = Math.max(1, Number.parseInt(`${filters.page ?? 1}`, 10) || 1);
	const pageSize = Math.min(
		100,
		Math.max(
			1,
			Number.parseInt(
				`${filters.pageSize ?? filters.limit ?? DEFAULT_PAGE_SIZE}`,
				10,
			) || DEFAULT_PAGE_SIZE,
		),
	);
	return { page, pageSize, skip: (page - 1) * pageSize, take: pageSize };
};

const toListResult = (rows, total, page, pageSize) => ({
	rows: toPlain(rows),
	total,
	page,
	pageSize,
	totalPages: Math.max(1, Math.ceil(total / pageSize)),
});

const toDateRange = (input = {}) => {
	const fromDate = asNullableDate(input.from || input.start || input.dateFrom);
	const toDate = asNullableDate(input.to || input.end || input.dateTo);
	return {
		from: fromDate ? startOfDay(fromDate) : null,
		to: toDate ? endOfDay(toDate) : null,
	};
};

const toIsoOrNull = (value) => (value ? new Date(value).toISOString() : null);

const sortObject = (
	filters = {},
	allowedSortFields = [],
	fallbackField = "createdAt",
) => {
	const sortBy = allowedSortFields.includes(filters.sortBy)
		? filters.sortBy
		: fallbackField;
	const sortOrder = filters.sortOrder === "asc" ? "asc" : "desc";
	return { [sortBy]: sortOrder };
};

const toJsonText = (value, fallback = "{}") => {
	try {
		return JSON.stringify(value ?? JSON.parse(fallback));
	} catch {
		return fallback;
	}
};

const parseJsonOr = (value, fallback) => {
	if (!value) {
		return fallback;
	}
	try {
		return JSON.parse(`${value}`);
	} catch {
		return fallback;
	}
};

const roundMoney = (value) => Math.round(toNumber(value, 0) * 100) / 100;

const normalizePaymentMethod = (method) => {
	const normalizedMethod = normalizeText(method || "CASH").toUpperCase();
	if (normalizedMethod === "MOBILE") {
		return "TRANSFER";
	}
	return APP_ENUMS.paymentMethod.includes(normalizedMethod)
		? normalizedMethod
		: "OTHER";
};

const resolveSaleHeaderPaymentMethod = (payments = [], fallbackMethod = "CASH") => {
	if (!Array.isArray(payments) || payments.length < 1) {
		return normalizePaymentMethod(fallbackMethod);
	}
	if (payments.length > 1) {
		return "OTHER";
	}
	return normalizePaymentMethod(payments[0]?.method || fallbackMethod);
};

const withRepairIncludes = {
	customer: true,
	assignedTechnician: true,
	parts: {
		include: {
			inventoryItem: true,
		},
	},
	statusHistory: {
		orderBy: {
			changedAt: "desc",
		},
	},
	photos: {
		orderBy: {
			createdAt: "desc",
		},
	},
	invoice: true,
};

const withSaleIncludes = {
	customer: true,
	items: {
		include: {
			inventoryItem: true,
		},
	},
	invoice: true,
};

const withInvoiceIncludes = {
	customer: true,
	repairJob: {
		include: {
			customer: true,
		},
	},
	sale: {
		include: {
			items: {
				include: {
					inventoryItem: true,
				},
			},
		},
	},
};

const getSalePaymentsBySaleIds = async (prisma, saleIds) => {
	const uniqueSaleIds = [...new Set((saleIds || []).filter(Boolean))];
	if (uniqueSaleIds.length < 1) {
		return new Map();
	}
	const placeholders = uniqueSaleIds.map(() => "?").join(", ");
	const rows = await prisma.$queryRawUnsafe(
		`SELECT id, saleId, method, amount, reference, createdAt
		 FROM "SalePayment"
		 WHERE saleId IN (${placeholders})
		 ORDER BY id ASC`,
		...uniqueSaleIds,
	);
	const map = new Map();
	for (const row of rows || []) {
		const saleId = toNumber(row.saleId, 0);
		const collection = map.get(saleId) || [];
		collection.push({
			id: toNumber(row.id, 0),
			saleId,
			method: row.method,
			amount: roundMoney(row.amount),
			reference: row.reference || null,
			createdAt: row.createdAt,
		});
		map.set(saleId, collection);
	}
	return map;
};

const withSalePayments = async (prisma, rows) => {
	const plainRows = toPlain(rows || []);
	if (plainRows.length < 1) {
		return plainRows;
	}
	const paymentsBySaleId = await getSalePaymentsBySaleIds(
		prisma,
		plainRows.map((row) => row.id),
	);
	return plainRows.map((row) => ({
		...row,
		payments: paymentsBySaleId.get(row.id) || [],
	}));
};

const getLoyaltyBalancesByCustomerIds = async (prisma, customerIds = []) => {
	const uniqueCustomerIds = [...new Set(customerIds.filter(Boolean))];
	if (uniqueCustomerIds.length < 1) {
		return new Map();
	}
	const placeholders = uniqueCustomerIds.map(() => "?").join(", ");
	const rows = await prisma.$queryRawUnsafe(
		`SELECT customerId, COALESCE(SUM(points), 0) AS points
		 FROM "LoyaltyLedger"
		 WHERE customerId IN (${placeholders})
		 GROUP BY customerId`,
		...uniqueCustomerIds,
	);
	const map = new Map();
	for (const row of rows || []) {
		map.set(toNumber(row.customerId, 0), Math.round(toNumber(row.points, 0)));
	}
	return map;
};

const verifySchema = async (prisma) => {
	const tables = await prisma.$queryRawUnsafe(
		"SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'Customer';",
	);

	if (!Array.isArray(tables) || tables.length < 1) {
		throw new Error("Database schema is missing.");
	}
};

const ensureDefaultSettings = async (prisma) => {
	const settings = await prisma.appSetting.findUnique({ where: { id: 1 } });
	if (!settings) {
		await prisma.appSetting.create({
			data: {
				id: 1,
				shopName: "PhoneFixPro",
				invoicePrefix: "INV",
				firstLaunchCompleted: false,
			},
		});
	}
};

const ensureInvoiceCashierColumn = async (prisma) => {
	const columns = await prisma.$queryRawUnsafe(`PRAGMA table_info("Invoice");`);
	const hasCashierNameColumn =
		Array.isArray(columns) &&
		columns.some((column) => column?.name === "cashierName");
	if (!hasCashierNameColumn) {
		await prisma.$executeRawUnsafe(
			`ALTER TABLE "Invoice" ADD COLUMN "cashierName" TEXT;`,
		);
	}
};

const ensureAuthSchema = async (prisma) => {
	await prisma.$executeRawUnsafe(`
		CREATE TABLE IF NOT EXISTS "AppUser" (
			"id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
			"username" TEXT NOT NULL,
			"passwordHash" TEXT NOT NULL,
			"displayName" TEXT,
			"role" TEXT NOT NULL DEFAULT 'CASHIER',
			"isActive" BOOLEAN NOT NULL DEFAULT true,
			"lastLoginAt" DATETIME,
			"createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
			"updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
		);
	`);
	await prisma.$executeRawUnsafe(
		`CREATE UNIQUE INDEX IF NOT EXISTS "AppUser_username_key" ON "AppUser"("username");`,
	);
};

const hasColumn = async (prisma, tableName, columnName) => {
	const columns = await prisma.$queryRawUnsafe(`PRAGMA table_info("${tableName}");`);
	return (
		Array.isArray(columns) &&
		columns.some((column) => `${column?.name ?? ""}` === `${columnName}`)
	);
};

const ensurePosEnhancementSchema = async (prisma) => {
	await prisma.$executeRawUnsafe(`
		CREATE TABLE IF NOT EXISTS "SalePayment" (
			"id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
			"saleId" INTEGER NOT NULL,
			"method" TEXT NOT NULL,
			"amount" REAL NOT NULL DEFAULT 0,
			"reference" TEXT,
			"createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY ("saleId") REFERENCES "Sale"("id") ON DELETE CASCADE
		);
	`);
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "SalePayment_saleId_idx" ON "SalePayment"("saleId");`,
	);

	await prisma.$executeRawUnsafe(`
		CREATE TABLE IF NOT EXISTS "ParkedSale" (
			"id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
			"reference" TEXT NOT NULL,
			"customerId" INTEGER,
			"cartJson" TEXT NOT NULL,
			"paymentDraftJson" TEXT,
			"discountMode" TEXT,
			"discountValue" REAL NOT NULL DEFAULT 0,
			"discountAmount" REAL NOT NULL DEFAULT 0,
			"notes" TEXT,
			"createdByUserId" INTEGER,
			"createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
			"updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE SET NULL,
			FOREIGN KEY ("createdByUserId") REFERENCES "AppUser"("id") ON DELETE SET NULL
		);
	`);
	await prisma.$executeRawUnsafe(
		`CREATE UNIQUE INDEX IF NOT EXISTS "ParkedSale_reference_key" ON "ParkedSale"("reference");`,
	);
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "ParkedSale_createdAt_idx" ON "ParkedSale"("createdAt");`,
	);

	await prisma.$executeRawUnsafe(`
		CREATE TABLE IF NOT EXISTS "PurchaseOrder" (
			"id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
			"poNumber" TEXT NOT NULL,
			"supplierId" INTEGER NOT NULL,
			"status" TEXT NOT NULL DEFAULT 'PENDING',
			"notes" TEXT,
			"expectedDate" DATETIME,
			"receivedAt" DATETIME,
			"createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
			"updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE RESTRICT
		);
	`);
	await prisma.$executeRawUnsafe(
		`CREATE UNIQUE INDEX IF NOT EXISTS "PurchaseOrder_poNumber_key" ON "PurchaseOrder"("poNumber");`,
	);
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "PurchaseOrder_supplierId_idx" ON "PurchaseOrder"("supplierId");`,
	);

	await prisma.$executeRawUnsafe(`
		CREATE TABLE IF NOT EXISTS "PurchaseOrderItem" (
			"id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
			"purchaseOrderId" INTEGER NOT NULL,
			"inventoryItemId" INTEGER NOT NULL,
			"quantity" INTEGER NOT NULL,
			"unitCost" REAL NOT NULL DEFAULT 0,
			"createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY ("purchaseOrderId") REFERENCES "PurchaseOrder"("id") ON DELETE CASCADE,
			FOREIGN KEY ("inventoryItemId") REFERENCES "InventoryItem"("id") ON DELETE RESTRICT
		);
	`);
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "PurchaseOrderItem_purchaseOrderId_idx" ON "PurchaseOrderItem"("purchaseOrderId");`,
	);
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "PurchaseOrderItem_inventoryItemId_idx" ON "PurchaseOrderItem"("inventoryItemId");`,
	);

	await prisma.$executeRawUnsafe(`
		CREATE TABLE IF NOT EXISTS "LoyaltyLedger" (
			"id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
			"customerId" INTEGER NOT NULL,
			"saleId" INTEGER,
			"points" INTEGER NOT NULL,
			"reason" TEXT NOT NULL,
			"createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE CASCADE,
			FOREIGN KEY ("saleId") REFERENCES "Sale"("id") ON DELETE SET NULL
		);
	`);
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "LoyaltyLedger_customerId_idx" ON "LoyaltyLedger"("customerId");`,
	);

	if (!(await hasColumn(prisma, "Sale", "cashierName"))) {
		await prisma.$executeRawUnsafe(`ALTER TABLE "Sale" ADD COLUMN "cashierName" TEXT;`);
	}
};

const ensureDefaultAuthUsers = async (prisma) => {
	const existingUsers = await prisma.appUser.count();
	if (existingUsers > 0) {
		return;
	}

	await prisma.appUser.create({
		data: {
			username: DEFAULT_ADMIN_USERNAME,
			displayName: "System Admin",
			role: "ADMIN",
			isActive: true,
			passwordHash: hashUserPassword(DEFAULT_ADMIN_PASSWORD),
		},
	});

	await prisma.appUser.create({
		data: {
			username: DEFAULT_CASHIER_USERNAME,
			displayName: "Default Cashier",
			role: "CASHIER",
			isActive: true,
			passwordHash: hashUserPassword(DEFAULT_CASHIER_PASSWORD),
		},
	});
};

const getPrismaClient = async () => {
	if (!prismaClient) {
		const adapter = new PrismaBetterSqlite3({ url: getDatabaseUrl() });
		prismaClient = new PrismaClient({ adapter });
		await prismaClient.$connect();
		await prismaClient.$executeRawUnsafe("PRAGMA foreign_keys = ON;");
	}
	return prismaClient;
};

const nextDocumentNumber = async (prisma, delegateName, fieldName, prefix) => {
	const currentYear = new Date().getFullYear();
	const documentPrefix = `${prefix}-${currentYear}-`;
	const latest = await prisma[delegateName].findFirst({
		where: {
			[fieldName]: {
				startsWith: documentPrefix,
			},
		},
		orderBy: {
			[fieldName]: "desc",
		},
		select: {
			[fieldName]: true,
		},
	});

	const latestValue = latest?.[fieldName] ?? "";
	const latestSequence = Number.parseInt(
		`${latestValue}`.split("-").at(-1) ?? "0",
		10,
	);
	const nextSequence = Number.isFinite(latestSequence) ? latestSequence + 1 : 1;
	return `${documentPrefix}${String(nextSequence).padStart(4, "0")}`;
};

const nextRawDocumentNumber = async (prisma, tableName, fieldName, prefix) => {
	const currentYear = new Date().getFullYear();
	const documentPrefix = `${prefix}-${currentYear}-`;
	const rows = await prisma.$queryRawUnsafe(
		`SELECT "${fieldName}" as value
		 FROM "${tableName}"
		 WHERE "${fieldName}" LIKE ?
		 ORDER BY "${fieldName}" DESC
		 LIMIT 1`,
		`${documentPrefix}%`,
	);
	const latestValue = rows?.[0]?.value ?? "";
	const latestSequence = Number.parseInt(
		`${latestValue}`.split("-").at(-1) ?? "0",
		10,
	);
	const nextSequence = Number.isFinite(latestSequence) ? latestSequence + 1 : 1;
	return `${documentPrefix}${String(nextSequence).padStart(4, "0")}`;
};

const getInvoicePrefix = async (prisma) => {
	const settings = await prisma.appSetting.findUnique({ where: { id: 1 } });
	const prefix = normalizeText(settings?.invoicePrefix);
	return prefix || "INV";
};

const findOrCreateWalkInCustomer = async (prisma) => {
	const existing = await prisma.customer.findFirst({
		where: {
			name: "Walk-in Customer",
			phone: "WALK-IN",
		},
	});
	if (existing) {
		return existing;
	}
	return prisma.customer.create({
		data: {
			name: "Walk-in Customer",
			phone: "WALK-IN",
			email: null,
			address: null,
		},
	});
};

const createStockAdjustment = async (prisma, payload) =>
	prisma.stockAdjustmentLog.create({
		data: {
			inventoryItemId: payload.inventoryItemId,
			delta: payload.delta,
			reason: payload.reason,
			note: asNullableText(payload.note),
			relatedRepairJobId: payload.relatedRepairJobId || null,
			relatedSaleId: payload.relatedSaleId || null,
		},
	});

const markRepairDeliveredInvoice = async (
	prisma,
	repairJob,
	cashierName = null,
) => {
	const existingInvoice = await prisma.invoice.findUnique({
		where: { repairJobId: repairJob.id },
	});

	if (existingInvoice) {
		return prisma.invoice.update({
			where: { id: existingInvoice.id },
			data: {
				status: "PAID",
				amountPaid: existingInvoice.total,
				amountDue: 0,
				paidAt: new Date(),
				cashierName: existingInvoice.cashierName || asNullableText(cashierName),
			},
		});
	}

	const invoicePrefix = await getInvoicePrefix(prisma);
	const invoiceNumber = await nextDocumentNumber(
		prisma,
		"invoice",
		"invoiceNumber",
		invoicePrefix,
	);
	const settings = await prisma.appSetting.findUnique({ where: { id: 1 } });
	const subtotal = toNumber(
		repairJob.finalCost,
		toNumber(repairJob.estimatedCost, 0),
	);
	const taxRate = toNumber(settings?.defaultTaxRate, 0);
	const taxAmount = subtotal * (taxRate / 100);
	const total = subtotal + taxAmount;
	const amountPaid = Math.max(0, toNumber(repairJob.deposit, 0));
	const amountDue = Math.max(total - amountPaid, 0);

	return prisma.invoice.create({
		data: {
			invoiceNumber,
			customerId: repairJob.customerId,
			repairJobId: repairJob.id,
			subtotal,
			taxRate,
			taxAmount,
			discountAmount: 0,
			total,
			amountPaid,
			amountDue,
			status: amountDue <= 0 ? "PAID" : amountPaid > 0 ? "PARTIAL" : "SENT",
			paidAt: amountDue <= 0 ? new Date() : null,
			cashierName: asNullableText(cashierName),
			notes: settings?.invoiceNotesTemplate || null,
		},
	});
};

const createRepairInvoiceOnDemand = async (prisma, payload) => {
	const repairJobId = payload.repairJobId
		? toPositiveInteger(payload.repairJobId, "Repair job id")
		: null;
	const saleId = payload.saleId
		? toPositiveInteger(payload.saleId, "Sale id")
		: null;

	if (!repairJobId && !saleId && !payload.customerId) {
		throw new Error(
			"Provide repairJobId, saleId, or customerId for invoice creation.",
		);
	}

	let derivedCustomerId = payload.customerId
		? toPositiveInteger(payload.customerId, "Customer id")
		: null;
	let derivedSubtotal =
		payload.subtotal != null ? toNumber(payload.subtotal, 0) : null;
	let derivedAmountPaid = toNumber(payload.amountPaid, 0);

	if (repairJobId) {
		const repair = await prisma.repairJob.findUnique({
			where: { id: repairJobId },
		});
		if (!repair) {
			throw new Error("Repair job not found.");
		}
		if (!derivedCustomerId) {
			derivedCustomerId = repair.customerId;
		}
		if (derivedSubtotal == null) {
			derivedSubtotal = toNumber(
				repair.finalCost,
				toNumber(repair.estimatedCost, 0),
			);
		}
		if (!payload.amountPaid) {
			derivedAmountPaid = Math.max(
				derivedAmountPaid,
				toNumber(repair.deposit, 0),
			);
		}
	}

	if (saleId) {
		const sale = await prisma.sale.findUnique({ where: { id: saleId } });
		if (!sale) {
			throw new Error("Sale not found.");
		}
		if (!derivedCustomerId) {
			if (sale.customerId) {
				derivedCustomerId = sale.customerId;
			} else {
				const walkIn = await findOrCreateWalkInCustomer(prisma);
				derivedCustomerId = walkIn.id;
			}
		}
		if (derivedSubtotal == null) {
			derivedSubtotal = toNumber(sale.finalAmount, 0);
		}
	}

	if (!derivedCustomerId) {
		throw new Error("Customer could not be resolved for invoice.");
	}

	if (derivedSubtotal == null) {
		throw new Error("Invoice subtotal is required.");
	}

	const taxRate = toNumber(payload.taxRate, 0);
	const taxAmount = derivedSubtotal * (taxRate / 100);
	const discountAmount = toNumber(payload.discountAmount, 0);
	const total = Math.max(derivedSubtotal + taxAmount - discountAmount, 0);
	const amountDue = Math.max(total - derivedAmountPaid, 0);
	const requestedStatus =
		payload.status && APP_ENUMS.invoiceStatus.includes(payload.status)
			? payload.status
			: null;
	const status =
		amountDue <= 0
			? "PAID"
			: derivedAmountPaid > 0
				? "PARTIAL"
				: requestedStatus || "SENT";

	const existingRepairInvoice = repairJobId
		? await prisma.invoice.findUnique({ where: { repairJobId } })
		: null;
	const existingSaleInvoice = saleId
		? await prisma.invoice.findUnique({ where: { saleId } })
		: null;

	if (
		existingRepairInvoice &&
		existingSaleInvoice &&
		existingRepairInvoice.id !== existingSaleInvoice.id
	) {
		throw new Error(
			"Repair and sale are already linked to different invoices.",
		);
	}

	const existingInvoice = existingRepairInvoice || existingSaleInvoice;
	const linkedRepairJobId = repairJobId ?? existingInvoice?.repairJobId ?? null;
	const linkedSaleId = saleId ?? existingInvoice?.saleId ?? null;
	const resolvedCashierName =
		payload.cashierName !== undefined
			? asNullableText(payload.cashierName)
			: (existingInvoice?.cashierName ?? null);
	const invoiceData = {
		customerId: derivedCustomerId,
		repairJobId: linkedRepairJobId,
		saleId: linkedSaleId,
		cashierName: resolvedCashierName,
		subtotal: derivedSubtotal,
		taxRate,
		taxAmount,
		discountAmount,
		total,
		amountPaid: derivedAmountPaid,
		amountDue,
		status,
		dueDate:
			payload.dueDate !== undefined
				? asNullableDate(payload.dueDate)
				: (existingInvoice?.dueDate ?? null),
		paidAt: amountDue <= 0 ? existingInvoice?.paidAt || new Date() : null,
		notes:
			payload.notes !== undefined
				? asNullableText(payload.notes)
				: (existingInvoice?.notes ?? null),
	};

	if (existingInvoice) {
		return prisma.invoice.update({
			where: { id: existingInvoice.id },
			data: invoiceData,
			include: withInvoiceIncludes,
		});
	}

	const invoicePrefix = await getInvoicePrefix(prisma);
	const invoiceNumber = await nextDocumentNumber(
		prisma,
		"invoice",
		"invoiceNumber",
		invoicePrefix,
	);

	try {
		return prisma.invoice.create({
			data: {
				invoiceNumber,
				...invoiceData,
			},
			include: withInvoiceIncludes,
		});
	} catch (error) {
		const isUniqueViolation =
			Boolean(error) &&
			typeof error === "object" &&
			"code" in error &&
			error.code === "P2002";

		if (!isUniqueViolation) {
			throw error;
		}

		const fallbackInvoice = repairJobId
			? await prisma.invoice.findUnique({
					where: { repairJobId },
					include: withInvoiceIncludes,
				})
			: saleId
				? await prisma.invoice.findUnique({
						where: { saleId },
						include: withInvoiceIncludes,
					})
				: null;

		if (!fallbackInvoice) {
			throw error;
		}

		return prisma.invoice.update({
			where: { id: fallbackInvoice.id },
			data: invoiceData,
			include: withInvoiceIncludes,
		});
	}
};

const buildDashboardOverview = async (prisma) => {
	const now = new Date();
	const todayStart = startOfDay(now);
	const todayEnd = endOfDay(now);
	const monthStart = startOfMonth(now);
	const monthEnd = endOfMonth(now);
	const chartStart = subDays(todayStart, 29);

	const [
		todayRevenueAggregate,
		openRepairs,
		readyRepairs,
		lowStockRows,
		pipelineRows,
		recentRepairs,
		recentSales,
		revenueRows,
		topSellingRows,
	] = await Promise.all([
		prisma.sale.aggregate({
			where: {
				paidAt: {
					gte: todayStart,
					lte: todayEnd,
				},
			},
			_sum: { finalAmount: true },
		}),
		prisma.repairJob.count({
			where: {
				status: {
					in: ["RECEIVED", "DIAGNOSING", "WAITING_PARTS", "IN_REPAIR", "READY"],
				},
			},
		}),
		prisma.repairJob.count({
			where: {
				status: "READY",
			},
		}),
		prisma.$queryRawUnsafe(
			`SELECT COUNT(*) as count FROM "InventoryItem" WHERE "quantity" <= "minQuantity"`,
		),
		prisma.repairJob.groupBy({
			by: ["status"],
			_count: { status: true },
		}),
		prisma.repairJob.findMany({
			take: 10,
			orderBy: { receivedAt: "desc" },
			include: {
				customer: true,
			},
		}),
		prisma.sale.findMany({
			take: 10,
			orderBy: { paidAt: "desc" },
			include: {
				customer: true,
			},
		}),
		prisma.$queryRawUnsafe(
			`SELECT d.day as day,
			        COALESCE(s.sale_income, 0) + COALESCE(r.repair_income, 0) as income,
			        COALESCE(e.expense_total, 0) as expenses
			 FROM (
			    SELECT DATE(?) as day
			    UNION ALL
			    SELECT DATE(?, '+1 day')
			    UNION ALL
			    SELECT DATE(?, '+2 day')
			    UNION ALL
			    SELECT DATE(?, '+3 day')
			    UNION ALL
			    SELECT DATE(?, '+4 day')
			    UNION ALL
			    SELECT DATE(?, '+5 day')
			    UNION ALL
			    SELECT DATE(?, '+6 day')
			    UNION ALL
			    SELECT DATE(?, '+7 day')
			    UNION ALL
			    SELECT DATE(?, '+8 day')
			    UNION ALL
			    SELECT DATE(?, '+9 day')
			    UNION ALL
			    SELECT DATE(?, '+10 day')
			    UNION ALL
			    SELECT DATE(?, '+11 day')
			    UNION ALL
			    SELECT DATE(?, '+12 day')
			    UNION ALL
			    SELECT DATE(?, '+13 day')
			    UNION ALL
			    SELECT DATE(?, '+14 day')
			    UNION ALL
			    SELECT DATE(?, '+15 day')
			    UNION ALL
			    SELECT DATE(?, '+16 day')
			    UNION ALL
			    SELECT DATE(?, '+17 day')
			    UNION ALL
			    SELECT DATE(?, '+18 day')
			    UNION ALL
			    SELECT DATE(?, '+19 day')
			    UNION ALL
			    SELECT DATE(?, '+20 day')
			    UNION ALL
			    SELECT DATE(?, '+21 day')
			    UNION ALL
			    SELECT DATE(?, '+22 day')
			    UNION ALL
			    SELECT DATE(?, '+23 day')
			    UNION ALL
			    SELECT DATE(?, '+24 day')
			    UNION ALL
			    SELECT DATE(?, '+25 day')
			    UNION ALL
			    SELECT DATE(?, '+26 day')
			    UNION ALL
			    SELECT DATE(?, '+27 day')
			    UNION ALL
			    SELECT DATE(?, '+28 day')
			    UNION ALL
			    SELECT DATE(?, '+29 day')
			 ) d
			 LEFT JOIN (
			    SELECT DATE("paidAt") as day, SUM("finalAmount") as sale_income
			    FROM "Sale"
			    WHERE "paidAt" >= ? AND "paidAt" <= ?
			    GROUP BY DATE("paidAt")
			 ) s ON s.day = d.day
			 LEFT JOIN (
			    SELECT DATE("createdAt") as day, SUM("total") as repair_income
			    FROM "Invoice"
			    WHERE "repairJobId" IS NOT NULL
			      AND "status" != 'VOID'
			      AND "createdAt" >= ? AND "createdAt" <= ?
			    GROUP BY DATE("createdAt")
			 ) r ON r.day = d.day
			 LEFT JOIN (
			    SELECT DATE("paidAt") as day, SUM("amount") as expense_total
			    FROM "Expense"
			    WHERE "paidAt" >= ? AND "paidAt" <= ?
			    GROUP BY DATE("paidAt")
			 ) e ON e.day = d.day
			 ORDER BY d.day ASC`,
			...Array.from({ length: 30 }, (_, index) =>
				format(addDays(chartStart, index), "yyyy-MM-dd"),
			),
			chartStart.toISOString(),
			todayEnd.toISOString(),
			chartStart.toISOString(),
			todayEnd.toISOString(),
			chartStart.toISOString(),
			todayEnd.toISOString(),
		),
		prisma.$queryRawUnsafe(
			`SELECT ii.id as id,
			        ii.name as name,
			        SUM(si.quantity) as quantity,
			        SUM(si.subtotal) as revenue
			 FROM "SaleItem" si
			 JOIN "Sale" s ON s.id = si."saleId"
			 JOIN "InventoryItem" ii ON ii.id = si."inventoryItemId"
			 WHERE s."paidAt" >= ? AND s."paidAt" <= ?
			 GROUP BY ii.id, ii.name
			 ORDER BY revenue DESC
			 LIMIT 8`,
			monthStart.toISOString(),
			monthEnd.toISOString(),
		),
	]);

	const recentActivity = [...recentRepairs, ...recentSales]
		.map((entry) => {
			if (entry.ticketNumber) {
				return {
					type: "repair",
					timestamp: entry.receivedAt,
					title: `${entry.ticketNumber} - ${entry.deviceBrand} ${entry.deviceModel}`,
					subtitle: `${entry.customer?.name || "Unknown customer"} • ${entry.status}`,
				};
			}
			return {
				type: "sale",
				timestamp: entry.paidAt,
				title: `${entry.saleNumber} - ${entry.customer?.name || "Walk-in"}`,
				subtitle: `Sale total ${toNumber(entry.finalAmount).toFixed(2)}`,
			};
		})
		.sort(
			(a, b) =>
				new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
		)
		.slice(0, 10);

	return {
		kpis: {
			todayRevenue: toNumber(todayRevenueAggregate?._sum?.finalAmount, 0),
			openRepairs,
			readyForPickup: readyRepairs,
			lowStockItems: toNumber(lowStockRows?.[0]?.count, 0),
		},
		repairPipeline: APP_ENUMS.repairStatus.map((status) => ({
			status,
			count:
				pipelineRows.find((row) => row.status === status)?._count?.status || 0,
		})),
		recentActivity,
		revenueChart: toPlain(revenueRows || []).map((row) => ({
			date: row.day,
			income: toNumber(row.income, 0),
			expenses: toNumber(row.expenses, 0),
		})),
		topSellingItems: toPlain(topSellingRows || []).map((row) => ({
			id: toPositiveInteger(row.id, "Inventory id"),
			name: row.name,
			quantity: toNumber(row.quantity, 0),
			revenue: toNumber(row.revenue, 0),
		})),
	};
};

const getIncomeReportInternal = async (prisma, dateRange = {}) => {
	const { from, to } = toDateRange(dateRange);
	const whereSale = {
		...(from || to
			? {
					paidAt: {
						...(from ? { gte: from } : {}),
						...(to ? { lte: to } : {}),
					},
				}
			: {}),
	};
	const whereRepairInvoices = {
		repairJobId: { not: null },
		status: { not: "VOID" },
		...(from || to
			? {
					createdAt: {
						...(from ? { gte: from } : {}),
						...(to ? { lte: to } : {}),
					},
				}
			: {}),
	};

	const [saleAggregate, repairAggregate, topRepairTypes, topSoldProducts] =
		await Promise.all([
			prisma.sale.aggregate({ where: whereSale, _sum: { finalAmount: true } }),
			prisma.invoice.aggregate({
				where: whereRepairInvoices,
				_sum: { total: true },
			}),
			prisma.$queryRawUnsafe(
				`SELECT rj."deviceModel" as repairType, SUM(inv."total") as revenue
			 FROM "Invoice" inv
			 JOIN "RepairJob" rj ON rj.id = inv."repairJobId"
			 WHERE inv."repairJobId" IS NOT NULL
			   AND inv."status" != 'VOID'
			   ${from ? 'AND inv."createdAt" >= ?' : ""}
			   ${to ? 'AND inv."createdAt" <= ?' : ""}
			 GROUP BY rj."deviceModel"
			 ORDER BY revenue DESC
			 LIMIT 10`,
				...(from ? [from.toISOString()] : []),
				...(to ? [to.toISOString()] : []),
			),
			prisma.$queryRawUnsafe(
				`SELECT ii.name as name, SUM(si.subtotal) as revenue, SUM(si.quantity) as quantity
			 FROM "SaleItem" si
			 JOIN "InventoryItem" ii ON ii.id = si."inventoryItemId"
			 JOIN "Sale" s ON s.id = si."saleId"
			 WHERE 1=1
			   ${from ? 'AND s."paidAt" >= ?' : ""}
			   ${to ? 'AND s."paidAt" <= ?' : ""}
			 GROUP BY ii.name
			 ORDER BY revenue DESC
			 LIMIT 10`,
				...(from ? [from.toISOString()] : []),
				...(to ? [to.toISOString()] : []),
			),
		]);

	const fromDate = from || subDays(startOfDay(new Date()), 29);
	const toDate = to || endOfDay(new Date());
	const dayRows = await prisma.$queryRawUnsafe(
		`SELECT d.day as day,
		        COALESCE(s.sale_total, 0) as salesRevenue,
		        COALESCE(r.repair_total, 0) as repairsRevenue
		 FROM (
		    SELECT DATE(?) as day
		    UNION ALL SELECT DATE(?, '+1 day')
		    UNION ALL SELECT DATE(?, '+2 day')
		    UNION ALL SELECT DATE(?, '+3 day')
		    UNION ALL SELECT DATE(?, '+4 day')
		    UNION ALL SELECT DATE(?, '+5 day')
		    UNION ALL SELECT DATE(?, '+6 day')
		    UNION ALL SELECT DATE(?, '+7 day')
		    UNION ALL SELECT DATE(?, '+8 day')
		    UNION ALL SELECT DATE(?, '+9 day')
		    UNION ALL SELECT DATE(?, '+10 day')
		    UNION ALL SELECT DATE(?, '+11 day')
		    UNION ALL SELECT DATE(?, '+12 day')
		    UNION ALL SELECT DATE(?, '+13 day')
		    UNION ALL SELECT DATE(?, '+14 day')
		    UNION ALL SELECT DATE(?, '+15 day')
		    UNION ALL SELECT DATE(?, '+16 day')
		    UNION ALL SELECT DATE(?, '+17 day')
		    UNION ALL SELECT DATE(?, '+18 day')
		    UNION ALL SELECT DATE(?, '+19 day')
		    UNION ALL SELECT DATE(?, '+20 day')
		    UNION ALL SELECT DATE(?, '+21 day')
		    UNION ALL SELECT DATE(?, '+22 day')
		    UNION ALL SELECT DATE(?, '+23 day')
		    UNION ALL SELECT DATE(?, '+24 day')
		    UNION ALL SELECT DATE(?, '+25 day')
		    UNION ALL SELECT DATE(?, '+26 day')
		    UNION ALL SELECT DATE(?, '+27 day')
		    UNION ALL SELECT DATE(?, '+28 day')
		    UNION ALL SELECT DATE(?, '+29 day')
		 ) d
		 LEFT JOIN (
		    SELECT DATE("paidAt") as day, SUM("finalAmount") as sale_total
		    FROM "Sale"
		    WHERE "paidAt" >= ? AND "paidAt" <= ?
		    GROUP BY DATE("paidAt")
		 ) s ON s.day = d.day
		 LEFT JOIN (
		    SELECT DATE("createdAt") as day, SUM("total") as repair_total
		    FROM "Invoice"
		    WHERE "repairJobId" IS NOT NULL
		      AND "status" != 'VOID'
		      AND "createdAt" >= ? AND "createdAt" <= ?
		    GROUP BY DATE("createdAt")
		 ) r ON r.day = d.day
		 ORDER BY d.day ASC`,
		...Array.from({ length: 30 }, (_, index) =>
			format(addDays(fromDate, index), "yyyy-MM-dd"),
		),
		fromDate.toISOString(),
		toDate.toISOString(),
		fromDate.toISOString(),
		toDate.toISOString(),
	);

	return {
		totalRepairRevenue: toNumber(repairAggregate?._sum?.total, 0),
		totalSaleRevenue: toNumber(saleAggregate?._sum?.finalAmount, 0),
		breakdown: toPlain(dayRows).map((row) => ({
			date: row.day,
			repairsRevenue: toNumber(row.repairsRevenue, 0),
			salesRevenue: toNumber(row.salesRevenue, 0),
			totalRevenue:
				toNumber(row.repairsRevenue, 0) + toNumber(row.salesRevenue, 0),
		})),
		topRepairTypes: toPlain(topRepairTypes).map((row) => ({
			repairType: row.repairType || "Unknown",
			revenue: toNumber(row.revenue, 0),
		})),
		topSoldProducts: toPlain(topSoldProducts).map((row) => ({
			name: row.name,
			revenue: toNumber(row.revenue, 0),
			quantity: toNumber(row.quantity, 0),
		})),
	};
};

const getExpenseReportInternal = async (prisma, dateRange = {}) => {
	const { from, to } = toDateRange(dateRange);
	const where = {
		...(from || to
			? {
					paidAt: {
						...(from ? { gte: from } : {}),
						...(to ? { lte: to } : {}),
					},
				}
			: {}),
	};

	const [totalAggregate, categoryRows, trendRows] = await Promise.all([
		prisma.expense.aggregate({ where, _sum: { amount: true } }),
		prisma.expense.groupBy({
			by: ["category"],
			where,
			_sum: { amount: true },
		}),
		prisma.$queryRawUnsafe(
			`SELECT DATE("paidAt") as date, SUM("amount") as amount
			 FROM "Expense"
			 WHERE 1=1
			   ${from ? 'AND "paidAt" >= ?' : ""}
			   ${to ? 'AND "paidAt" <= ?' : ""}
			 GROUP BY DATE("paidAt")
			 ORDER BY date ASC`,
			...(from ? [from.toISOString()] : []),
			...(to ? [to.toISOString()] : []),
		),
	]);

	return {
		totalExpenses: toNumber(totalAggregate?._sum?.amount, 0),
		byCategory: categoryRows.map((row) => ({
			category: row.category,
			amount: toNumber(row._sum.amount, 0),
		})),
		trend: toPlain(trendRows).map((row) => ({
			date: row.date,
			amount: toNumber(row.amount, 0),
		})),
	};
};

const getProfitLossInternal = async (prisma, dateRange = {}) => {
	const incomeReport = await getIncomeReportInternal(prisma, dateRange);
	const expenseReport = await getExpenseReportInternal(prisma, dateRange);
	const { from, to } = toDateRange(dateRange);

	const cogsRows = await prisma.$queryRawUnsafe(
		`SELECT COALESCE(SUM(rjp.quantity * rjp."unitCost"), 0) as cogs
		 FROM "RepairJobPart" rjp
		 JOIN "RepairJob" rj ON rj.id = rjp."repairJobId"
		 WHERE rj.status = 'DELIVERED'
		   ${from ? 'AND rj."deliveredAt" >= ?' : ""}
		   ${to ? 'AND rj."deliveredAt" <= ?' : ""}`,
		...(from ? [from.toISOString()] : []),
		...(to ? [to.toISOString()] : []),
	);

	const totalIncome =
		incomeReport.totalRepairRevenue + incomeReport.totalSaleRevenue;
	const totalExpenses = expenseReport.totalExpenses;
	const cogs = toNumber(cogsRows?.[0]?.cogs, 0);
	const netProfit = totalIncome - (totalExpenses + cogs);
	const grossMarginPercent =
		totalIncome > 0 ? ((totalIncome - cogs) / totalIncome) * 100 : 0;

	return {
		totalIncome,
		totalExpenses,
		cogs,
		netProfit,
		grossMarginPercent,
	};
};

const getInventoryReportInternal = async (prisma) => {
	const [stockValueRows, inventoryItems, deadStockRows, mostUsedPartsRows] =
		await Promise.all([
			prisma.$queryRawUnsafe(
				`SELECT COALESCE(SUM("costPrice" * quantity), 0) as stockValue FROM "InventoryItem"`,
			),
			prisma.inventoryItem.findMany({
				orderBy: {
					quantity: "asc",
				},
			}),
			prisma.$queryRawUnsafe(
				`SELECT ii.id as id,
			        ii.name as name,
			        ii.sku as sku,
			        ii.quantity as quantity
			 FROM "InventoryItem" ii
			 LEFT JOIN "SaleItem" si ON si."inventoryItemId" = ii.id
			 GROUP BY ii.id, ii.name, ii.sku, ii.quantity
			 HAVING COALESCE(SUM(si.quantity), 0) = 0
			 ORDER BY ii.name ASC`,
			),
			prisma.$queryRawUnsafe(
				`SELECT ii.id as id,
			        ii.name as name,
			        SUM(rjp.quantity) as quantityUsed
			 FROM "RepairJobPart" rjp
			 JOIN "InventoryItem" ii ON ii.id = rjp."inventoryItemId"
			 GROUP BY ii.id, ii.name
			 ORDER BY quantityUsed DESC
			 LIMIT 10`,
			),
		]);

	return {
		stockValue: toNumber(stockValueRows?.[0]?.stockValue, 0),
		lowStockItems: toPlain(
			inventoryItems.filter((item) => item.quantity <= item.minQuantity),
		),
		deadStockItems: toPlain(deadStockRows).map((row) => ({
			id: toNumber(row.id, 0),
			name: row.name,
			sku: row.sku,
			quantity: toNumber(row.quantity, 0),
		})),
		mostUsedParts: toPlain(mostUsedPartsRows).map((row) => ({
			id: toNumber(row.id, 0),
			name: row.name,
			quantityUsed: toNumber(row.quantityUsed, 0),
		})),
	};
};

const getRepairPerformanceInternal = async (prisma, dateRange = {}) => {
	const { from, to } = toDateRange(dateRange);

	const [avgTurnaroundRows, statusRows, technicianRows] = await Promise.all([
		prisma.$queryRawUnsafe(
			`SELECT AVG((julianday("deliveredAt") - julianday("receivedAt")) * 24.0) as avgHours
			 FROM "RepairJob"
			 WHERE status = 'DELIVERED'
			   AND "deliveredAt" IS NOT NULL
			   ${from ? 'AND "deliveredAt" >= ?' : ""}
			   ${to ? 'AND "deliveredAt" <= ?' : ""}`,
			...(from ? [from.toISOString()] : []),
			...(to ? [to.toISOString()] : []),
		),
		prisma.repairJob.groupBy({
			by: ["status"],
			where:
				from || to
					? {
							receivedAt: {
								...(from ? { gte: from } : {}),
								...(to ? { lte: to } : {}),
							},
						}
					: undefined,
			_count: { status: true },
		}),
		prisma.$queryRawUnsafe(
			`SELECT t.id as technicianId,
			        t.name as technicianName,
			        COUNT(rj.id) as jobsCompleted,
			        AVG((julianday(rj."deliveredAt") - julianday(rj."receivedAt")) * 24.0) as avgHours
			 FROM "Technician" t
			 JOIN "RepairJob" rj ON rj."assignedTechnicianId" = t.id
			 WHERE rj.status = 'DELIVERED'
			   ${from ? 'AND rj."deliveredAt" >= ?' : ""}
			   ${to ? 'AND rj."deliveredAt" <= ?' : ""}
			 GROUP BY t.id, t.name
			 ORDER BY jobsCompleted DESC`,
			...(from ? [from.toISOString()] : []),
			...(to ? [to.toISOString()] : []),
		),
	]);

	return {
		avgTurnaroundHours: toNumber(avgTurnaroundRows?.[0]?.avgHours, 0),
		repairsByStatus: statusRows.map((row) => ({
			status: row.status,
			count: row._count.status,
		})),
		technicianPerformance: toPlain(technicianRows).map((row) => ({
			technicianId: toNumber(row.technicianId, 0),
			technicianName: row.technicianName,
			jobsCompleted: toNumber(row.jobsCompleted, 0),
			avgTurnaroundHours: toNumber(row.avgHours, 0),
		})),
	};
};

export const initializeDatabase = async () => {
	const runtimePath = getRuntimeDatabasePath();
	if (runtimePath !== ":memory:" && !fssync.existsSync(runtimePath)) {
		const restoredFromBootstrap = await restoreRuntimeDatabaseFromBootstrap();
		if (restoredFromBootstrap) {
			console.log("Runtime database initialized from bootstrap template.");
		}
	}

	let prisma = await getPrismaClient();
	try {
		await verifySchema(prisma);
	} catch (error) {
		const restored = await restoreRuntimeDatabaseFromBootstrap({ overwrite: true });
		if (!restored) {
			throw error;
		}
		console.warn("Database schema missing. Restored runtime database from bootstrap.");
		prisma = await getPrismaClient();
		await verifySchema(prisma);
	}
	await ensureAuthSchema(prisma);
	await ensureInvoiceCashierColumn(prisma);
	await ensurePosEnhancementSchema(prisma);
	await ensureDefaultSettings(prisma);
	await ensureDefaultAuthUsers(prisma);
};

export const closeDatabase = async () => {
	if (!prismaClient) {
		return;
	}
	await prismaClient.$disconnect();
	prismaClient = undefined;
};

export const backupDatabaseTo = async (targetPath) => {
	const outputPath = normalizeText(targetPath);
	if (!outputPath) {
		throw new Error("Backup output path is required.");
	}

	await closeDatabase();
	await fs.copyFile(getRuntimeDatabasePath(), outputPath);
	await initializeDatabase();
	return { outputPath };
};

export const restoreDatabaseFrom = async (sourcePath) => {
	const inputPath = normalizeText(sourcePath);
	if (!inputPath) {
		throw new Error("Restore source path is required.");
	}
	if (!fssync.existsSync(inputPath)) {
		throw new Error("Restore file does not exist.");
	}

	await closeDatabase();
	await fs.copyFile(inputPath, getRuntimeDatabasePath());
	await initializeDatabase();
	return { restoredFrom: inputPath };
};

const ensureAnotherActiveAdminExists = async (prisma, excludedUserId) => {
	const adminCount = await prisma.appUser.count({
		where: {
			role: "ADMIN",
			isActive: true,
			id: { not: excludedUserId },
		},
	});
	if (adminCount < 1) {
		throw new Error("At least one active admin user is required.");
	}
};

export const getAuthUserById = async (id) => {
	const prisma = await getPrismaClient();
	const userId = toPositiveInteger(id, "User id");
	const user = await prisma.appUser.findUnique({
		where: { id: userId },
	});
	return sanitizeAuthUser(user);
};

export const getAuthUsers = async () => {
	const prisma = await getPrismaClient();
	const users = await prisma.appUser.findMany({
		orderBy: [{ role: "asc" }, { username: "asc" }],
	});
	return users.map((user) => sanitizeAuthUser(user));
};

export const authenticateAppUser = async (payload) => {
	const prisma = await getPrismaClient();
	const username = normalizeUsername(payload?.username);
	const credential = normalizeText(payload?.pin ?? payload?.password);
	if (!username || !credential) {
		throw new Error("Username and PIN are required.");
	}

	const user = await prisma.appUser.findUnique({
		where: { username },
	});
	if (!user || !user.isActive) {
		throw new Error("Invalid username or PIN.");
	}
	if (!verifyUserPassword(credential, user.passwordHash)) {
		throw new Error("Invalid username or PIN.");
	}

	const nextUser = await prisma.appUser.update({
		where: { id: user.id },
		data: {
			lastLoginAt: new Date(),
		},
	});
	return sanitizeAuthUser(nextUser);
};

export const createAuthUser = async (payload) => {
	const prisma = await getPrismaClient();
	const username = assertValidUsername(payload?.username);
	const credentialSource =
		payload?.pin !== undefined ? assertValidPin(payload.pin) : payload?.password;
	const password = assertValidPassword(credentialSource, "PIN");
	const role = toUserRole(payload?.role, "CASHIER");

	try {
		const created = await prisma.appUser.create({
			data: {
				username,
				passwordHash: hashUserPassword(password),
				displayName: asNullableText(payload?.displayName),
				role,
				isActive:
					payload?.isActive === undefined ? true : Boolean(payload?.isActive),
			},
		});
		return sanitizeAuthUser(created);
	} catch (error) {
		if (error?.code === "P2002") {
			throw new Error("Username already exists.");
		}
		throw error;
	}
};

export const updateAuthUser = async (id, payload) => {
	const prisma = await getPrismaClient();
	const userId = toPositiveInteger(id, "User id");
	const existingUser = await prisma.appUser.findUnique({
		where: { id: userId },
	});
	if (!existingUser) {
		throw new Error("User not found.");
	}

	const hasCredentialUpdate =
		(payload?.password !== undefined && `${payload.password}`.trim().length > 0) ||
		(payload?.pin !== undefined && `${payload.pin}`.trim().length > 0);
	const nextRole =
		payload?.role !== undefined
			? toUserRole(payload.role, existingUser.role)
			: existingUser.role;
	const nextIsActive =
		payload?.isActive !== undefined
			? Boolean(payload.isActive)
			: existingUser.isActive;

	if (
		existingUser.role === "ADMIN" &&
		existingUser.isActive &&
		(nextRole !== "ADMIN" || !nextIsActive)
	) {
		await ensureAnotherActiveAdminExists(prisma, existingUser.id);
	}

	const data = {
		username:
			payload?.username !== undefined
				? assertValidUsername(payload.username)
				: undefined,
		displayName:
			payload?.displayName !== undefined
				? asNullableText(payload.displayName)
				: undefined,
		role: payload?.role !== undefined ? nextRole : undefined,
		isActive: payload?.isActive !== undefined ? nextIsActive : undefined,
		passwordHash: hasCredentialUpdate
			? hashUserPassword(
					payload?.pin !== undefined
						? assertValidPin(payload.pin)
						: assertValidPassword(payload.password, "PIN"),
				)
			: undefined,
	};

	try {
		const updated = await prisma.appUser.update({
			where: { id: userId },
			data,
		});
		return sanitizeAuthUser(updated);
	} catch (error) {
		if (error?.code === "P2002") {
			throw new Error("Username already exists.");
		}
		throw error;
	}
};

export const deleteAuthUser = async (id, actorUserId = null) => {
	const prisma = await getPrismaClient();
	const userId = toPositiveInteger(id, "User id");
	const user = await prisma.appUser.findUnique({ where: { id: userId } });
	if (!user) {
		throw new Error("User not found.");
	}
	if (actorUserId && user.id === actorUserId) {
		throw new Error("You cannot delete your own account while logged in.");
	}

	if (user.role === "ADMIN" && user.isActive) {
		await ensureAnotherActiveAdminExists(prisma, user.id);
	}

	await prisma.appUser.delete({ where: { id: user.id } });
	return { ok: true };
};

export const changeAuthPassword = async (
	userId,
	currentPassword,
	nextPassword,
) => {
	const prisma = await getPrismaClient();
	const parsedUserId = toPositiveInteger(userId, "User id");
	const user = await prisma.appUser.findUnique({
		where: { id: parsedUserId },
	});
	if (!user) {
		throw new Error("User not found.");
	}
	if (!verifyUserPassword(currentPassword, user.passwordHash)) {
		throw new Error("Current PIN is invalid.");
	}
	const updated = await prisma.appUser.update({
		where: { id: user.id },
		data: {
			passwordHash: hashUserPassword(assertValidPin(nextPassword)),
		},
	});
	return sanitizeAuthUser(updated);
};

export const getSettings = async () => {
	const prisma = await getPrismaClient();
	const settings = await prisma.appSetting.findUnique({ where: { id: 1 } });
	return toPlain(settings);
};

export const updateSettings = async (payload) => {
	const prisma = await getPrismaClient();
	const updated = await prisma.appSetting.update({
		where: { id: 1 },
		data: {
			shopName:
				payload.shopName !== undefined
					? asNullableText(payload.shopName)
					: undefined,
			address:
				payload.address !== undefined
					? asNullableText(payload.address)
					: undefined,
			phone:
				payload.phone !== undefined ? asNullableText(payload.phone) : undefined,
			email:
				payload.email !== undefined ? asNullableText(payload.email) : undefined,
			logoPath:
				payload.logoPath !== undefined
					? asNullableText(payload.logoPath)
					: undefined,
			defaultTaxRate:
				payload.defaultTaxRate !== undefined
					? toNumber(payload.defaultTaxRate, 0)
					: undefined,
			invoicePrefix:
				payload.invoicePrefix !== undefined
					? normalizeText(payload.invoicePrefix || "INV")
					: undefined,
			invoiceNotesTemplate:
				payload.invoiceNotesTemplate !== undefined
					? asNullableText(payload.invoiceNotesTemplate)
					: undefined,
			firstLaunchCompleted:
				payload.firstLaunchCompleted !== undefined
					? Boolean(payload.firstLaunchCompleted)
					: undefined,
		},
	});
	return toPlain(updated);
};

export const getCustomers = async (filters = {}) => {
	const prisma = await getPrismaClient();
	const search = normalizeText(filters.search);
	const { page, pageSize, skip, take } = toPageInput(filters);
	const where = search
		? {
				OR: [
					{ name: { contains: search } },
					{ phone: { contains: search } },
					{ email: { contains: search } },
				],
			}
		: {};

	const [total, rows] = await Promise.all([
		prisma.customer.count({ where }),
		prisma.customer.findMany({
			where,
			skip,
			take,
			orderBy: sortObject(
				filters,
				["name", "createdAt", "updatedAt"],
				"createdAt",
			),
			include: {
				repairs: {
					select: {
						id: true,
						receivedAt: true,
						invoice: {
							select: {
								total: true,
							},
						},
					},
				},
				sales: {
					select: {
						id: true,
						finalAmount: true,
						paidAt: true,
					},
				},
			},
		}),
	]);

	const mappedRows = rows.map((row) => {
		const totalSpentFromSales = row.sales.reduce(
			(acc, sale) => acc + toNumber(sale.finalAmount, 0),
			0,
		);
		const totalSpentFromRepairs = row.repairs.reduce(
			(acc, repair) => acc + toNumber(repair.invoice?.total, 0),
			0,
		);
		const lastVisit = row.sales
			.map((sale) => sale.paidAt)
			.concat(row.repairs.map((repair) => repair.receivedAt))
			.sort((a, b) => new Date(b).getTime() - new Date(a).getTime())[0];
		return {
			...row,
			totalRepairs: row.repairs.length,
			totalSpent: totalSpentFromSales + totalSpentFromRepairs,
			lastVisit: lastVisit || null,
		};
	});
	const loyaltyByCustomerId = await getLoyaltyBalancesByCustomerIds(
		prisma,
		mappedRows.map((row) => row.id),
	);
	const rowsWithLoyalty = mappedRows.map((row) => ({
		...row,
		loyaltyPoints: loyaltyByCustomerId.get(row.id) || 0,
	}));

	return toListResult(rowsWithLoyalty, total, page, pageSize);
};

export const getCustomerById = async (id) => {
	const prisma = await getPrismaClient();
	const customerId = toPositiveInteger(id, "Customer id");
	const customer = await prisma.customer.findUnique({
		where: { id: customerId },
		include: {
			repairs: {
				include: {
					assignedTechnician: true,
					invoice: true,
				},
				orderBy: {
					receivedAt: "desc",
				},
			},
			sales: {
				include: {
					items: {
						include: {
							inventoryItem: true,
						},
					},
					invoice: true,
				},
				orderBy: {
					paidAt: "desc",
				},
			},
		},
	});

	if (!customer) {
		throw new Error("Customer not found.");
	}

	const totalSpent = customer.sales.reduce(
		(sum, sale) => sum + toNumber(sale.finalAmount, 0),
		0,
	);
	const loyaltyByCustomerId = await getLoyaltyBalancesByCustomerIds(prisma, [
		customer.id,
	]);

	return toPlain({
		...customer,
		totalRepairs: customer.repairs.length,
		totalSpent,
		loyaltyPoints: loyaltyByCustomerId.get(customer.id) || 0,
	});
};

export const createCustomer = async (payload) => {
	const prisma = await getPrismaClient();
	const name = normalizeText(payload.name);
	const phone = normalizeText(payload.phone);
	if (!name) {
		throw new Error("Customer name is required.");
	}
	if (!phone) {
		throw new Error("Customer phone is required.");
	}

	const customer = await prisma.customer.create({
		data: {
			name,
			phone,
			email: asNullableText(payload.email),
			address: asNullableText(payload.address),
		},
	});
	return toPlain(customer);
};

export const updateCustomer = async (id, payload) => {
	const prisma = await getPrismaClient();
	const customerId = toPositiveInteger(id, "Customer id");
	const data = {};
	if (payload.name !== undefined) {
		const name = normalizeText(payload.name);
		if (!name) {
			throw new Error("Customer name cannot be empty.");
		}
		data.name = name;
	}
	if (payload.phone !== undefined) {
		const phone = normalizeText(payload.phone);
		if (!phone) {
			throw new Error("Customer phone cannot be empty.");
		}
		data.phone = phone;
	}
	if (payload.email !== undefined) {
		data.email = asNullableText(payload.email);
	}
	if (payload.address !== undefined) {
		data.address = asNullableText(payload.address);
	}

	if (Object.keys(data).length < 1) {
		throw new Error("No customer fields were provided for update.");
	}

	const customer = await prisma.customer.update({
		where: { id: customerId },
		data,
	});
	return toPlain(customer);
};

export const deleteCustomer = async (id) => {
	const prisma = await getPrismaClient();
	const customerId = toPositiveInteger(id, "Customer id");
	await prisma.customer.delete({ where: { id: customerId } });
	return { ok: true };
};

export const getTechnicians = async (filters = {}) => {
	const prisma = await getPrismaClient();
	const search = normalizeText(filters.search);
	const { page, pageSize, skip, take } = toPageInput(filters);
	const where = search
		? {
				OR: [
					{ name: { contains: search } },
					{ phone: { contains: search } },
					{ specialty: { contains: search } },
				],
			}
		: {};
	const [total, rows] = await Promise.all([
		prisma.technician.count({ where }),
		prisma.technician.findMany({
			where,
			skip,
			take,
			orderBy: sortObject(filters, ["name", "createdAt"], "createdAt"),
		}),
	]);
	return toListResult(rows, total, page, pageSize);
};

export const createTechnician = async (payload) => {
	const prisma = await getPrismaClient();
	const name = normalizeText(payload.name);
	const phone = normalizeText(payload.phone);
	const specialty = normalizeText(payload.specialty);
	if (!name || !phone || !specialty) {
		throw new Error("Technician name, phone, and specialty are required.");
	}
	const technician = await prisma.technician.create({
		data: {
			name,
			phone,
			specialty,
		},
	});
	return toPlain(technician);
};

export const updateTechnician = async (id, payload) => {
	const prisma = await getPrismaClient();
	const technicianId = toPositiveInteger(id, "Technician id");
	const technician = await prisma.technician.update({
		where: { id: technicianId },
		data: {
			name:
				payload.name !== undefined ? normalizeText(payload.name) : undefined,
			phone:
				payload.phone !== undefined ? normalizeText(payload.phone) : undefined,
			specialty:
				payload.specialty !== undefined
					? normalizeText(payload.specialty)
					: undefined,
		},
	});
	return toPlain(technician);
};

export const deleteTechnician = async (id) => {
	const prisma = await getPrismaClient();
	const technicianId = toPositiveInteger(id, "Technician id");
	await prisma.technician.delete({ where: { id: technicianId } });
	return { ok: true };
};

export const getSuppliers = async (filters = {}) => {
	const prisma = await getPrismaClient();
	const search = normalizeText(filters.search);
	const { page, pageSize, skip, take } = toPageInput(filters);
	const where = search
		? {
				OR: [
					{ name: { contains: search } },
					{ contactPerson: { contains: search } },
					{ phone: { contains: search } },
				],
			}
		: {};

	const [total, rows] = await Promise.all([
		prisma.supplier.count({ where }),
		prisma.supplier.findMany({
			where,
			skip,
			take,
			orderBy: sortObject(filters, ["name", "createdAt"], "createdAt"),
		}),
	]);
	return toListResult(rows, total, page, pageSize);
};

export const createSupplier = async (payload) => {
	const prisma = await getPrismaClient();
	const name = normalizeText(payload.name);
	const contactPerson = normalizeText(payload.contactPerson);
	const phone = normalizeText(payload.phone);
	if (!name || !contactPerson || !phone) {
		throw new Error("Supplier name, contact person, and phone are required.");
	}

	const supplier = await prisma.supplier.create({
		data: {
			name,
			contactPerson,
			phone,
			email: asNullableText(payload.email),
			address: asNullableText(payload.address),
		},
	});
	return toPlain(supplier);
};

export const updateSupplier = async (id, payload) => {
	const prisma = await getPrismaClient();
	const supplierId = toPositiveInteger(id, "Supplier id");
	const supplier = await prisma.supplier.update({
		where: { id: supplierId },
		data: {
			name:
				payload.name !== undefined ? normalizeText(payload.name) : undefined,
			contactPerson:
				payload.contactPerson !== undefined
					? normalizeText(payload.contactPerson)
					: undefined,
			phone:
				payload.phone !== undefined ? normalizeText(payload.phone) : undefined,
			email:
				payload.email !== undefined ? asNullableText(payload.email) : undefined,
			address:
				payload.address !== undefined
					? asNullableText(payload.address)
					: undefined,
		},
	});
	return toPlain(supplier);
};

export const deleteSupplier = async (id) => {
	const prisma = await getPrismaClient();
	const supplierId = toPositiveInteger(id, "Supplier id");
	await prisma.supplier.delete({ where: { id: supplierId } });
	return { ok: true };
};

export const getInventory = async (filters = {}) => {
	const prisma = await getPrismaClient();
	const { page, pageSize, skip, take } = toPageInput(filters);
	const search = normalizeText(filters.search);
	const where = {
		...(search
			? {
					OR: [
						{ sku: { contains: search } },
						{ name: { contains: search } },
						{ brand: { contains: search } },
						{ model: { contains: search } },
					],
				}
			: {}),
		...(filters.category ? { category: filters.category } : {}),
		...(filters.type ? { type: filters.type } : {}),
		...(filters.supplierId
			? { supplierId: toPositiveInteger(filters.supplierId, "Supplier id") }
			: {}),
	};

	const [total, rows] = await Promise.all([
		prisma.inventoryItem.count({ where }),
		prisma.inventoryItem.findMany({
			where,
			skip,
			take,
			orderBy: sortObject(
				filters,
				["sku", "name", "quantity", "createdAt", "updatedAt"],
				"updatedAt",
			),
			include: {
				supplier: true,
			},
		}),
	]);

	const mappedRows = rows.map((row) => {
		const quantity = row.quantity;
		const minQuantity = row.minQuantity;
		let stockStatus = "OK";
		if (quantity <= 0) {
			stockStatus = "OUT";
		} else if (quantity <= minQuantity) {
			stockStatus = "LOW";
		}
		return {
			...row,
			stockStatus,
		};
	});

	return toListResult(mappedRows, total, page, pageSize);
};

export const getInventoryById = async (id) => {
	const prisma = await getPrismaClient();
	const inventoryId = toPositiveInteger(id, "Inventory item id");
	const inventoryItem = await prisma.inventoryItem.findUnique({
		where: { id: inventoryId },
		include: {
			supplier: true,
			stockAdjustments: {
				orderBy: {
					createdAt: "desc",
				},
				take: 100,
			},
		},
	});
	if (!inventoryItem) {
		throw new Error("Inventory item not found.");
	}
	return toPlain(inventoryItem);
};

export const createInventoryItem = async (payload) => {
	const prisma = await getPrismaClient();
	const name = normalizeText(payload.name);
	const sku = normalizeText(payload.sku);
	if (!name || !sku) {
		throw new Error("Inventory item name and SKU are required.");
	}

	const quantity = toPositiveInteger(payload.quantity || 1, "Quantity");
	const minQuantity = toPositiveInteger(
		payload.minQuantity || 1,
		"Minimum quantity",
	);
	const imagePath = payload.imagePath
		? await persistInventoryImage(payload.imagePath)
		: null;
	const item = await prisma.inventoryItem.create({
		data: {
			name,
			sku,
			barcode: asNullableText(payload.barcode),
			imagePath,
			category: payload.category || "SPARE_PART",
			type: payload.type || "BOTH",
			brand: asNullableText(payload.brand),
			model: asNullableText(payload.model),
			costPrice: toNumber(payload.costPrice, 0),
			sellPrice: toNumber(payload.sellPrice, 0),
			quantity,
			minQuantity,
			supplierId: payload.supplierId
				? toPositiveInteger(payload.supplierId, "Supplier id")
				: null,
		},
		include: {
			supplier: true,
		},
	});

	if (quantity > 0) {
		await createStockAdjustment(prisma, {
			inventoryItemId: item.id,
			delta: quantity,
			reason: "RECEIVED_SHIPMENT",
			note: "Initial stock",
		});
	}

	return toPlain(item);
};

export const updateInventoryItem = async (id, payload) => {
	const prisma = await getPrismaClient();
	const inventoryId = toPositiveInteger(id, "Inventory item id");
	const name =
		payload.name !== undefined ? normalizeText(payload.name) : undefined;
	const sku =
		payload.sku !== undefined ? normalizeText(payload.sku) : undefined;
	if (payload.name !== undefined && !name) {
		throw new Error("Inventory item name cannot be empty.");
	}
	if (payload.sku !== undefined && !sku) {
		throw new Error("Inventory item SKU cannot be empty.");
	}

	const quantity =
		payload.quantity !== undefined
			? toNonNegativeInteger(payload.quantity, "Quantity")
			: undefined;

	const item = await prisma.$transaction(async (tx) => {
		const existing = await tx.inventoryItem.findUnique({
			where: { id: inventoryId },
		});
		if (!existing) {
			throw new Error("Inventory item not found.");
		}

		let imagePath;
		if (payload.imagePath !== undefined) {
			const normalizedImagePath = asNullableText(payload.imagePath);
			if (!normalizedImagePath) {
				imagePath = null;
				if (existing.imagePath) {
					await deleteManagedInventoryImage(existing.imagePath);
				}
			} else {
				imagePath = await persistInventoryImage(
					normalizedImagePath,
					existing.imagePath,
				);
			}
		}

		const updated = await tx.inventoryItem.update({
			where: { id: inventoryId },
			data: {
				name,
				sku,
				barcode:
					payload.barcode !== undefined
						? asNullableText(payload.barcode)
						: undefined,
				imagePath: payload.imagePath !== undefined ? imagePath : undefined,
				category: payload.category !== undefined ? payload.category : undefined,
				type: payload.type !== undefined ? payload.type : undefined,
				brand:
					payload.brand !== undefined
						? asNullableText(payload.brand)
						: undefined,
				model:
					payload.model !== undefined
						? asNullableText(payload.model)
						: undefined,
				costPrice:
					payload.costPrice !== undefined
						? toNumber(payload.costPrice, 0)
						: undefined,
				sellPrice:
					payload.sellPrice !== undefined
						? toNumber(payload.sellPrice, 0)
						: undefined,
				quantity,
				minQuantity:
					payload.minQuantity !== undefined
						? toPositiveInteger(payload.minQuantity, "Minimum quantity")
						: undefined,
				supplierId:
					payload.supplierId === null
						? null
						: payload.supplierId
							? toPositiveInteger(payload.supplierId, "Supplier id")
							: undefined,
			},
			include: {
				supplier: true,
			},
		});

		if (quantity !== undefined && quantity !== existing.quantity) {
			await createStockAdjustment(tx, {
				inventoryItemId: existing.id,
				delta: quantity - existing.quantity,
				reason: "MANUAL_CORRECTION",
				note: "Adjusted via inventory item update",
			});
		}

		return updated;
	});
	return toPlain(item);
};

export const deleteInventoryItem = async (id) => {
	const prisma = await getPrismaClient();
	const inventoryId = toPositiveInteger(id, "Inventory item id");
	const existing = await prisma.inventoryItem.findUnique({
		where: { id: inventoryId },
		select: { imagePath: true },
	});
	try {
		await prisma.inventoryItem.delete({ where: { id: inventoryId } });
	} catch (error) {
		const isForeignKeyViolation =
			Boolean(error) &&
			typeof error === "object" &&
			"code" in error &&
			error.code === "P2003";
		if (isForeignKeyViolation) {
			throw new Error(
				"Cannot delete this inventory item because it is already used in repairs or sales.",
			);
		}
		throw error;
	}
	if (existing?.imagePath) {
		await deleteManagedInventoryImage(existing.imagePath);
	}
	return { ok: true };
};

export const adjustInventoryStock = async (
	id,
	adjustment,
	reason,
	note = null,
	metadata = {},
) => {
	const prisma = await getPrismaClient();
	const inventoryId = toPositiveInteger(id, "Inventory item id");
	const delta = Number.parseInt(`${adjustment ?? ""}`, 10);
	if (!Number.isInteger(delta) || delta === 0) {
		throw new Error("Adjustment must be a non-zero integer.");
	}

	if (!APP_ENUMS.stockAdjustmentReason.includes(reason)) {
		throw new Error("Invalid stock adjustment reason.");
	}

	const item = await prisma.$transaction(async (tx) => {
		const existing = await tx.inventoryItem.findUnique({
			where: { id: inventoryId },
		});
		if (!existing) {
			throw new Error("Inventory item not found.");
		}
		const nextQuantity = existing.quantity + delta;
		if (nextQuantity < 0) {
			throw new Error("Stock cannot become negative.");
		}

		const updated = await tx.inventoryItem.update({
			where: { id: existing.id },
			data: { quantity: nextQuantity },
			include: { supplier: true },
		});
		await createStockAdjustment(tx, {
			inventoryItemId: existing.id,
			delta,
			reason,
			note,
			relatedRepairJobId: metadata.relatedRepairJobId || null,
			relatedSaleId: metadata.relatedSaleId || null,
		});
		return updated;
	});

	return toPlain(item);
};

export const getLowStockItems = async () => {
	const prisma = await getPrismaClient();
	const rows = await prisma.inventoryItem.findMany({
		orderBy: {
			quantity: "asc",
		},
		include: {
			supplier: true,
		},
	});
	const filtered = rows.filter((item) => item.quantity <= item.minQuantity);
	return toPlain(filtered);
};

export const getStockAdjustments = async (filters = {}) => {
	const prisma = await getPrismaClient();
	const { page, pageSize, skip, take } = toPageInput(filters);
	const where = {
		...(filters.inventoryItemId
			? {
					inventoryItemId: toPositiveInteger(
						filters.inventoryItemId,
						"Inventory item id",
					),
				}
			: {}),
		...(filters.reason ? { reason: filters.reason } : {}),
	};
	const [total, rows] = await Promise.all([
		prisma.stockAdjustmentLog.count({ where }),
		prisma.stockAdjustmentLog.findMany({
			where,
			skip,
			take,
			orderBy: {
				createdAt: "desc",
			},
			include: {
				inventoryItem: true,
				relatedRepairJob: true,
				relatedSale: true,
			},
		}),
	]);
	return toListResult(rows, total, page, pageSize);
};

export const getRepairs = async (filters = {}) => {
	const prisma = await getPrismaClient();
	const { page, pageSize, skip, take } = toPageInput(filters);
	const search = normalizeText(filters.search);
	const { from, to } = toDateRange(filters);

	const where = {
		...(search
			? {
					OR: [
						{ ticketNumber: { contains: search } },
						{ deviceModel: { contains: search } },
						{ deviceBrand: { contains: search } },
						{ customer: { name: { contains: search } } },
					],
				}
			: {}),
		...(filters.status ? { status: filters.status } : {}),
		...(filters.priority ? { priority: filters.priority } : {}),
		...(filters.technicianId
			? {
					assignedTechnicianId: toPositiveInteger(
						filters.technicianId,
						"Technician id",
					),
				}
			: {}),
		...(from || to
			? {
					receivedAt: {
						...(from ? { gte: from } : {}),
						...(to ? { lte: to } : {}),
					},
				}
			: {}),
	};

	const [total, rows] = await Promise.all([
		prisma.repairJob.count({ where }),
		prisma.repairJob.findMany({
			where,
			skip,
			take,
			orderBy: sortObject(
				filters,
				[
					"receivedAt",
					"ticketNumber",
					"status",
					"priority",
					"estimatedCompletionDate",
				],
				"receivedAt",
			),
			include: {
				customer: true,
				assignedTechnician: true,
				invoice: true,
			},
		}),
	]);

	return toListResult(
		rows.map((row) => ({
			...row,
			hasPasswordPin: Boolean(row.passwordPin),
			passwordPin: null,
		})),
		total,
		page,
		pageSize,
	);
};

export const getRepairById = async (id) => {
	const prisma = await getPrismaClient();
	const repairId = toPositiveInteger(id, "Repair job id");
	const repairJob = await prisma.repairJob.findUnique({
		where: { id: repairId },
		include: withRepairIncludes,
	});
	if (!repairJob) {
		throw new Error("Repair job not found.");
	}

	const partsCost = repairJob.parts.reduce(
		(sum, part) =>
			sum + toNumber(part.unitCost, 0) * toNumber(part.quantity, 0),
		0,
	);

	return toPlain({
		...repairJob,
		hasPasswordPin: Boolean(repairJob.passwordPin),
		passwordPin: null,
		partsCost,
		totalCost: partsCost + toNumber(repairJob.laborCost, 0),
	});
};

export const createRepair = async (payload) => {
	const prisma = await getPrismaClient();
	const customerId = payload.customerId
		? toPositiveInteger(payload.customerId, "Customer id")
		: null;
	if (!customerId) {
		throw new Error("Customer is required for new repair tickets.");
	}

	const deviceBrand = normalizeText(payload.deviceBrand);
	const deviceModel = normalizeText(payload.deviceModel);
	const deviceColor = normalizeText(payload.deviceColor);
	const issueDescription = normalizeText(payload.issueDescription);
	if (!deviceBrand || !deviceModel || !deviceColor || !issueDescription) {
		throw new Error("Device info and issue description are required.");
	}

	const repair = await prisma.$transaction(async (tx) => {
		const ticketNumber = await nextDocumentNumber(
			tx,
			"repairJob",
			"ticketNumber",
			"TKT",
		);
		const created = await tx.repairJob.create({
			data: {
				ticketNumber,
				customerId,
				deviceBrand,
				deviceModel,
				deviceColor,
				serialNumber: asNullableText(payload.serialNumber),
				passwordPin: encryptPasswordPin(payload.passwordPin),
				issueDescription,
				diagnosis: asNullableText(payload.diagnosis),
				status: payload.status || "RECEIVED",
				priority: payload.priority || "NORMAL",
				estimatedCost: toNumber(payload.estimatedCost, 0),
				finalCost:
					payload.finalCost != null ? toNumber(payload.finalCost, 0) : null,
				deposit: toNumber(payload.deposit, 0),
				laborCost: toNumber(payload.laborCost, 0),
				assignedTechnicianId: payload.assignedTechnicianId
					? toPositiveInteger(payload.assignedTechnicianId, "Technician id")
					: null,
				receivedAt: asNullableDate(payload.receivedAt) || new Date(),
				estimatedCompletionDate: asNullableDate(
					payload.estimatedCompletionDate,
				),
				internalNotes: asNullableText(payload.internalNotes),
			},
			include: withRepairIncludes,
		});

		await tx.repairStatusHistory.create({
			data: {
				repairJobId: created.id,
				fromStatus: null,
				toStatus: created.status,
				note: "Repair ticket created",
			},
		});

		return created;
	});

	return toPlain({
		...repair,
		hasPasswordPin: Boolean(repair.passwordPin),
		passwordPin: null,
	});
};

export const updateRepair = async (id, payload) => {
	const prisma = await getPrismaClient();
	const repairId = toPositiveInteger(id, "Repair job id");

	const data = {
		customerId:
			payload.customerId !== undefined
				? toPositiveInteger(payload.customerId, "Customer id")
				: undefined,
		deviceBrand:
			payload.deviceBrand !== undefined
				? normalizeText(payload.deviceBrand)
				: undefined,
		deviceModel:
			payload.deviceModel !== undefined
				? normalizeText(payload.deviceModel)
				: undefined,
		deviceColor:
			payload.deviceColor !== undefined
				? normalizeText(payload.deviceColor)
				: undefined,
		serialNumber:
			payload.serialNumber !== undefined
				? asNullableText(payload.serialNumber)
				: undefined,
		issueDescription:
			payload.issueDescription !== undefined
				? normalizeText(payload.issueDescription)
				: undefined,
		diagnosis:
			payload.diagnosis !== undefined
				? asNullableText(payload.diagnosis)
				: undefined,
		priority: payload.priority !== undefined ? payload.priority : undefined,
		estimatedCost:
			payload.estimatedCost !== undefined
				? toNumber(payload.estimatedCost, 0)
				: undefined,
		finalCost:
			payload.finalCost !== undefined
				? toNumber(payload.finalCost, 0)
				: undefined,
		deposit:
			payload.deposit !== undefined ? toNumber(payload.deposit, 0) : undefined,
		laborCost:
			payload.laborCost !== undefined
				? toNumber(payload.laborCost, 0)
				: undefined,
		assignedTechnicianId:
			payload.assignedTechnicianId === null
				? null
				: payload.assignedTechnicianId
					? toPositiveInteger(payload.assignedTechnicianId, "Technician id")
					: undefined,
		estimatedCompletionDate:
			payload.estimatedCompletionDate !== undefined
				? asNullableDate(payload.estimatedCompletionDate)
				: undefined,
		internalNotes:
			payload.internalNotes !== undefined
				? asNullableText(payload.internalNotes)
				: undefined,
	};

	if (payload.passwordPin !== undefined) {
		data.passwordPin = encryptPasswordPin(payload.passwordPin);
	}

	const repair = await prisma.repairJob.update({
		where: { id: repairId },
		data,
		include: withRepairIncludes,
	});

	return toPlain({
		...repair,
		hasPasswordPin: Boolean(repair.passwordPin),
		passwordPin: null,
	});
};

export const updateRepairStatus = async (
	id,
	status,
	note = null,
	cashierName = null,
) => {
	const prisma = await getPrismaClient();
	const repairId = toPositiveInteger(id, "Repair job id");
	if (!APP_ENUMS.repairStatus.includes(status)) {
		throw new Error("Invalid repair status.");
	}

	const repair = await prisma.$transaction(async (tx) => {
		const existing = await tx.repairJob.findUnique({ where: { id: repairId } });
		if (!existing) {
			throw new Error("Repair job not found.");
		}

		const updates = {
			status,
			completedAt:
				status === "READY" && !existing.completedAt
					? new Date()
					: existing.completedAt,
			deliveredAt:
				status === "DELIVERED" && !existing.deliveredAt
					? new Date()
					: existing.deliveredAt,
		};

		const updated = await tx.repairJob.update({
			where: { id: repairId },
			data: updates,
			include: withRepairIncludes,
		});

		await tx.repairStatusHistory.create({
			data: {
				repairJobId: repairId,
				fromStatus: existing.status,
				toStatus: status,
				note: asNullableText(note),
			},
		});

		if (status === "DELIVERED") {
			await markRepairDeliveredInvoice(tx, updated, cashierName);
		}

		return updated;
	});

	return toPlain({
		...repair,
		hasPasswordPin: Boolean(repair.passwordPin),
		passwordPin: null,
	});
};

export const deleteRepair = async (id) => {
	const prisma = await getPrismaClient();
	const repairId = toPositiveInteger(id, "Repair job id");
	await prisma.$transaction(async (tx) => {
		const repair = await tx.repairJob.findUnique({
			where: { id: repairId },
			include: {
				parts: true,
			},
		});
		if (!repair) {
			throw new Error("Repair job not found.");
		}

		// Restore part quantities deducted from inventory when the repair consumed parts.
		for (const part of repair.parts) {
			await tx.inventoryItem.update({
				where: { id: part.inventoryItemId },
				data: {
					quantity: {
						increment: toPositiveInteger(part.quantity, "Part quantity"),
					},
				},
			});
			await createStockAdjustment(tx, {
				inventoryItemId: part.inventoryItemId,
				delta: toPositiveInteger(part.quantity, "Part quantity"),
				reason: "RETURN",
				note: `Restored from deleted repair ${repair.ticketNumber}`,
				relatedRepairJobId: repair.id,
			});
		}

		await tx.repairJob.delete({
			where: { id: repair.id },
		});
	});
	return { ok: true };
};

export const revealRepairPin = async (id) => {
	const prisma = await getPrismaClient();
	const repairId = toPositiveInteger(id, "Repair job id");
	const repair = await prisma.repairJob.findUnique({ where: { id: repairId } });
	if (!repair) {
		throw new Error("Repair job not found.");
	}
	return {
		id: repair.id,
		passwordPin: decryptPasswordPin(repair.passwordPin),
	};
};

export const addRepairPart = async (
	repairId,
	inventoryItemId,
	quantity,
	unitCost = null,
) => {
	const prisma = await getPrismaClient();
	const parsedRepairId = toPositiveInteger(repairId, "Repair job id");
	const parsedItemId = toPositiveInteger(inventoryItemId, "Inventory item id");
	const parsedQuantity = toPositiveInteger(quantity, "Quantity");

	const part = await prisma.$transaction(async (tx) => {
		const [repair, item] = await Promise.all([
			tx.repairJob.findUnique({ where: { id: parsedRepairId } }),
			tx.inventoryItem.findUnique({ where: { id: parsedItemId } }),
		]);
		if (!repair) {
			throw new Error("Repair job not found.");
		}
		if (!item) {
			throw new Error("Inventory item not found.");
		}
		if (item.quantity < parsedQuantity) {
			throw new Error("Not enough stock available.");
		}

		const created = await tx.repairJobPart.create({
			data: {
				repairJobId: parsedRepairId,
				inventoryItemId: parsedItemId,
				quantity: parsedQuantity,
				unitCost: toNumber(unitCost, toNumber(item.costPrice, 0)),
			},
			include: {
				inventoryItem: true,
			},
		});

		await tx.inventoryItem.update({
			where: { id: item.id },
			data: {
				quantity: item.quantity - parsedQuantity,
			},
		});

		await createStockAdjustment(tx, {
			inventoryItemId: item.id,
			delta: -parsedQuantity,
			reason: "USED_IN_REPAIR",
			note: `Consumed in repair ${repair.ticketNumber}`,
			relatedRepairJobId: repair.id,
		});

		return created;
	});

	return toPlain(part);
};

export const addRepairPhoto = async (payload) => {
	const prisma = await getPrismaClient();
	const repairId = toPositiveInteger(payload.repairJobId, "Repair job id");
	const sourcePath = resolveExistingFilePath(payload.sourcePath);
	if (!sourcePath) {
		throw new Error("Selected photo path does not exist.");
	}

	const extension = path.extname(sourcePath) || ".jpg";
	const photoDirectory = path.join(
		app.getPath("userData"),
		"repair-photos",
		`${repairId}`,
	);
	await fs.mkdir(photoDirectory, { recursive: true });
	const destinationPath = path.join(
		photoDirectory,
		`${Date.now()}${extension}`,
	);
	await fs.copyFile(sourcePath, destinationPath);

	const photo = await prisma.repairPhoto.create({
		data: {
			repairJobId: repairId,
			filePath: destinationPath,
			caption: asNullableText(payload.caption),
		},
	});

	return toPlain(photo);
};

export const getSales = async (filters = {}) => {
	const prisma = await getPrismaClient();
	const { page, pageSize, skip, take } = toPageInput(filters);
	const search = normalizeText(filters.search);
	const { from, to } = toDateRange(filters);
	const customerId = filters.customerId
		? toPositiveInteger(filters.customerId, "Customer id")
		: null;
	const where = {
		...(search
			? {
					OR: [
						{ saleNumber: { contains: search } },
						{ customer: { name: { contains: search } } },
					],
				}
			: {}),
		...(customerId ? { customerId } : {}),
		...(filters.status ? { status: filters.status } : {}),
		...(filters.paymentMethod
			? { paymentMethod: normalizePaymentMethod(filters.paymentMethod) }
			: {}),
		...(from || to
			? {
					paidAt: {
						...(from ? { gte: from } : {}),
						...(to ? { lte: to } : {}),
					},
				}
			: {}),
	};

	const [total, rows] = await Promise.all([
		prisma.sale.count({ where }),
		prisma.sale.findMany({
			where,
			skip,
			take,
			orderBy: sortObject(
				filters,
				["paidAt", "saleNumber", "finalAmount"],
				"paidAt",
			),
			include: withSaleIncludes,
		}),
	]);
	const rowsWithPayments = await withSalePayments(prisma, rows);
	return toListResult(rowsWithPayments, total, page, pageSize);
};

export const getSaleById = async (id) => {
	const prisma = await getPrismaClient();
	const saleId = toPositiveInteger(id, "Sale id");
	const sale = await prisma.sale.findUnique({
		where: { id: saleId },
		include: withSaleIncludes,
	});
	if (!sale) {
		throw new Error("Sale not found.");
	}
	const salesWithPayments = await withSalePayments(prisma, [sale]);
	return salesWithPayments[0];
};

export const createSale = async (payload) => {
	const prisma = await getPrismaClient();
	const items = Array.isArray(payload.items) ? payload.items : [];
	if (items.length < 1) {
		throw new Error("A sale must include at least one item.");
	}

	const parsedItems = items.map((item) => ({
		inventoryItemId: toPositiveInteger(
			item.inventoryItemId,
			"Inventory item id",
		),
		quantity: toPositiveInteger(item.quantity, "Quantity"),
		unitPrice: item.unitPrice,
	}));

	const sale = await prisma.$transaction(async (tx) => {
		const saleNumber = await nextDocumentNumber(
			tx,
			"sale",
			"saleNumber",
			"SAL",
		);
		const customerId = payload.customerId
			? toPositiveInteger(payload.customerId, "Customer id")
			: (await findOrCreateWalkInCustomer(tx)).id;

		let totalAmount = 0;
		const lineItems = [];

		for (const item of parsedItems) {
			const inventoryItem = await tx.inventoryItem.findUnique({
				where: { id: item.inventoryItemId },
			});
			if (!inventoryItem) {
				throw new Error(
					"One of the selected inventory items no longer exists.",
				);
			}
			if (inventoryItem.quantity < item.quantity) {
				throw new Error(`Insufficient stock for ${inventoryItem.name}.`);
			}
			const unitPrice = toNumber(
				item.unitPrice,
				toNumber(inventoryItem.sellPrice, 0),
			);
			const subtotal = unitPrice * item.quantity;
			totalAmount += subtotal;
			lineItems.push({
				inventoryItem,
				quantity: item.quantity,
				unitPrice,
				subtotal,
			});
		}

		const discountAmount = roundMoney(Math.max(0, toNumber(payload.discountAmount, 0)));
		const requestedRedeemedPoints = Math.max(
			0,
			Math.floor(toNumber(payload.loyaltyRedeemedPoints, 0)),
		);
		const loyaltyRows = await tx.$queryRawUnsafe(
			`SELECT COALESCE(SUM(points), 0) AS points
			 FROM "LoyaltyLedger"
			 WHERE customerId = ?`,
			customerId,
		);
		const availableLoyaltyPoints = Math.max(
			0,
			Math.floor(toNumber(loyaltyRows?.[0]?.points, 0)),
		);
		const redeemedPoints = Math.min(requestedRedeemedPoints, availableLoyaltyPoints);
		const loyaltyDiscountAmount = roundMoney(redeemedPoints * LOYALTY_REDEEM_VALUE);

		const taxableAmount = Math.max(
			totalAmount - discountAmount - loyaltyDiscountAmount,
			0,
		);
		const settings = await tx.appSetting.findUnique({ where: { id: 1 } });
		const taxEnabled =
			payload.taxEnabled === undefined ? true : Boolean(payload.taxEnabled);
		const taxRate = taxEnabled
			? Math.max(
					0,
					toNumber(
						payload.taxRate !== undefined
							? payload.taxRate
							: settings?.defaultTaxRate,
						0,
					),
				)
			: 0;
		const taxAmount = roundMoney(taxableAmount * (taxRate / 100));
		const finalAmount = roundMoney(Math.max(taxableAmount + taxAmount, 0));

		const normalizedPayments = Array.isArray(payload.payments)
			? payload.payments
					.map((payment) => ({
						method: normalizePaymentMethod(payment?.method),
						amount: roundMoney(Math.max(0, toNumber(payment?.amount, 0))),
						reference: asNullableText(payment?.reference),
					}))
					.filter((payment) => payment.amount > 0)
			: [];
		const payments =
			normalizedPayments.length > 0
				? normalizedPayments
				: [
						{
							method: normalizePaymentMethod(payload.paymentMethod || "CASH"),
							amount: finalAmount,
							reference: null,
						},
					];
		const paidAmount = roundMoney(
			payments.reduce((sum, payment) => sum + payment.amount, 0),
		);
		if (paidAmount + 0.0001 < finalAmount) {
			throw new Error("Total received amount is lower than the sale total.");
		}
		const changeDue = roundMoney(Math.max(paidAmount - finalAmount, 0));
		const headerPaymentMethod = resolveSaleHeaderPaymentMethod(
			payments,
			payload.paymentMethod || "CASH",
		);
		const loyaltyEarnedPoints = Math.floor(
			finalAmount / LOYALTY_EARN_SPEND_UNIT,
		) * LOYALTY_EARN_POINTS;

		const createdSale = await tx.sale.create({
			data: {
				saleNumber,
				customerId,
				status: "COMPLETED",
				totalAmount: roundMoney(totalAmount),
				discountAmount: roundMoney(discountAmount + loyaltyDiscountAmount),
				finalAmount,
				paymentMethod: headerPaymentMethod,
				paidAt: asNullableDate(payload.paidAt) || new Date(),
				notes: asNullableText(payload.notes),
				items: {
					create: lineItems.map((item) => ({
						inventoryItemId: item.inventoryItem.id,
						quantity: item.quantity,
						unitPrice: item.unitPrice,
						subtotal: item.subtotal,
					})),
				},
			},
			include: withSaleIncludes,
		});

		for (const payment of payments) {
			await tx.$executeRawUnsafe(
				`INSERT INTO "SalePayment" ("saleId", "method", "amount", "reference")
				 VALUES (?, ?, ?, ?)`,
				createdSale.id,
				payment.method,
				payment.amount,
				payment.reference,
			);
		}

		for (const item of lineItems) {
			await tx.inventoryItem.update({
				where: { id: item.inventoryItem.id },
				data: {
					quantity: item.inventoryItem.quantity - item.quantity,
				},
			});
			await createStockAdjustment(tx, {
				inventoryItemId: item.inventoryItem.id,
				delta: -item.quantity,
				reason: "SALE",
				note: `Sold in ${saleNumber}`,
				relatedSaleId: createdSale.id,
			});
		}

		if (redeemedPoints > 0) {
			await tx.$executeRawUnsafe(
				`INSERT INTO "LoyaltyLedger" ("customerId", "saleId", "points", "reason")
				 VALUES (?, ?, ?, ?)`,
				customerId,
				createdSale.id,
				-redeemedPoints,
				"REDEEM_SALE",
			);
		}

		if (loyaltyEarnedPoints > 0) {
			await tx.$executeRawUnsafe(
				`INSERT INTO "LoyaltyLedger" ("customerId", "saleId", "points", "reason")
				 VALUES (?, ?, ?, ?)`,
				customerId,
				createdSale.id,
				loyaltyEarnedPoints,
				"EARN_SALE",
			);
		}

		const invoicePrefix = await getInvoicePrefix(tx);
		const invoiceNumber = await nextDocumentNumber(
			tx,
			"invoice",
			"invoiceNumber",
			invoicePrefix,
		);
		await tx.invoice.create({
			data: {
				invoiceNumber,
				customerId,
				saleId: createdSale.id,
				cashierName: asNullableText(payload.cashierName),
				subtotal: roundMoney(totalAmount),
				taxRate,
				taxAmount,
				discountAmount: roundMoney(discountAmount + loyaltyDiscountAmount),
				total: finalAmount,
				amountPaid: finalAmount,
				amountDue: 0,
				status: "PAID",
				paidAt: new Date(),
				notes: [
					settings?.invoiceNotesTemplate || "Auto-generated from POS sale",
					changeDue > 0 ? `Change due: ${changeDue}` : null,
				]
					.filter(Boolean)
					.join("\n"),
			},
		});

		const latestSale = await tx.sale.findUnique({
			where: { id: createdSale.id },
			include: withSaleIncludes,
		});
		return {
			...toPlain(latestSale),
			loyaltyEarnedPoints,
			loyaltyRedeemedPoints: redeemedPoints,
			changeDue,
		};
	});

	const [enrichedSale] = await withSalePayments(prisma, [sale]);
	return enrichedSale;
};

export const voidSale = async (id) => {
	const prisma = await getPrismaClient();
	const saleId = toPositiveInteger(id, "Sale id");

	const result = await prisma.$transaction(async (tx) => {
		const sale = await tx.sale.findUnique({
			where: { id: saleId },
			include: {
				items: true,
				invoice: true,
			},
		});

		if (!sale) {
			throw new Error("Sale not found.");
		}

		if (sale.status === "VOIDED") {
			return sale;
		}

		for (const lineItem of sale.items) {
			const inventoryItem = await tx.inventoryItem.findUnique({
				where: { id: lineItem.inventoryItemId },
			});
			if (!inventoryItem) {
				continue;
			}

			const restoredQuantity = inventoryItem.quantity + lineItem.quantity;
			await tx.inventoryItem.update({
				where: { id: inventoryItem.id },
				data: { quantity: restoredQuantity },
			});

			await createStockAdjustment(tx, {
				inventoryItemId: inventoryItem.id,
				delta: lineItem.quantity,
				reason: "RETURN",
				note: `Restored from voided sale ${sale.saleNumber}`,
				relatedSaleId: sale.id,
			});
		}

		if (sale.invoice) {
			await tx.invoice.update({
				where: { id: sale.invoice.id },
				data: {
					status: "VOID",
					amountDue: 0,
					paidAt: null,
				},
			});
		}

		await tx.$executeRawUnsafe(
			`DELETE FROM "LoyaltyLedger" WHERE "saleId" = ?`,
			sale.id,
		);
		await tx.$executeRawUnsafe(
			`DELETE FROM "SalePayment" WHERE "saleId" = ?`,
			sale.id,
		);

		return tx.sale.update({
			where: { id: sale.id },
			data: {
				status: "VOIDED",
				notes: [sale.notes, "VOIDED"].filter(Boolean).join("\n"),
			},
			include: withSaleIncludes,
		});
	});

	return toPlain(result);
};

export const getParkedSales = async (filters = {}) => {
	const prisma = await getPrismaClient();
	const { page, pageSize, skip, take } = toPageInput(filters);
	const search = normalizeText(filters.search).toLowerCase();
	const whereFragments = [];
	const params = [];
	if (search) {
		whereFragments.push(
			`(LOWER(ps.reference) LIKE ? OR LOWER(COALESCE(c.name, '')) LIKE ? OR LOWER(COALESCE(ps.notes, '')) LIKE ?)`,
		);
		params.push(`%${search}%`, `%${search}%`, `%${search}%`);
	}
	const whereSql =
		whereFragments.length > 0 ? `WHERE ${whereFragments.join(" AND ")}` : "";

	const [countRows, rows] = await Promise.all([
		prisma.$queryRawUnsafe(
			`SELECT COUNT(*) as total
			 FROM "ParkedSale" ps
			 LEFT JOIN "Customer" c ON c.id = ps.customerId
			 ${whereSql}`,
			...params,
		),
		prisma.$queryRawUnsafe(
			`SELECT ps.id,
			        ps.reference,
			        ps.customerId,
			        ps.cartJson,
			        ps.paymentDraftJson,
			        ps.discountMode,
			        ps.discountValue,
			        ps.discountAmount,
			        ps.notes,
			        ps.createdByUserId,
			        ps.createdAt,
			        ps.updatedAt,
			        c.name as customerName,
			        c.phone as customerPhone,
			        au.username as createdByUsername
			 FROM "ParkedSale" ps
			 LEFT JOIN "Customer" c ON c.id = ps.customerId
			 LEFT JOIN "AppUser" au ON au.id = ps.createdByUserId
			 ${whereSql}
			 ORDER BY ps.createdAt DESC
			 LIMIT ? OFFSET ?`,
			...params,
			take,
			skip,
		),
	]);

	const mappedRows = toPlain(rows || []).map((row) => ({
		id: toNumber(row.id, 0),
		reference: row.reference,
		customerId: row.customerId ? toNumber(row.customerId, 0) : null,
		customerName: row.customerName || null,
		customerPhone: row.customerPhone || null,
		cart: parseJsonOr(row.cartJson, []),
		paymentDraft: parseJsonOr(row.paymentDraftJson, null),
		discountMode: row.discountMode || "fixed",
		discountValue: roundMoney(row.discountValue),
		discountAmount: roundMoney(row.discountAmount),
		notes: row.notes || null,
		createdByUserId: row.createdByUserId ? toNumber(row.createdByUserId, 0) : null,
		createdByUsername: row.createdByUsername || null,
		createdAt: row.createdAt,
		updatedAt: row.updatedAt,
	}));

	return toListResult(
		mappedRows,
		toNumber(countRows?.[0]?.total, 0),
		page,
		pageSize,
	);
};

export const parkSale = async (payload) => {
	const prisma = await getPrismaClient();
	const cart = Array.isArray(payload?.cart) ? payload.cart : [];
	if (cart.length < 1) {
		throw new Error("Cannot hold an empty sale.");
	}
	const reference =
		normalizeText(payload?.reference) ||
		`HOLD-${format(new Date(), "yyyyMMdd-HHmmss")}-${Math.floor(Math.random() * 900 + 100)}`;
	const customerId = payload?.customerId
		? toPositiveInteger(payload.customerId, "Customer id")
		: null;
	const createdByUserId = payload?.createdByUserId
		? toPositiveInteger(payload.createdByUserId, "User id")
		: null;
	await prisma.$executeRawUnsafe(
		`INSERT INTO "ParkedSale"
		 ("reference", "customerId", "cartJson", "paymentDraftJson", "discountMode", "discountValue", "discountAmount", "notes", "createdByUserId")
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		reference,
		customerId,
		toJsonText(cart, "[]"),
		payload?.paymentDraft ? toJsonText(payload.paymentDraft, "{}") : null,
		normalizeText(payload?.discountMode || "fixed"),
		roundMoney(payload?.discountValue),
		roundMoney(payload?.discountAmount),
		asNullableText(payload?.notes),
		createdByUserId,
	);
	const parked = await prisma.$queryRawUnsafe(
		`SELECT id FROM "ParkedSale" WHERE reference = ? ORDER BY id DESC LIMIT 1`,
		reference,
	);
	const parkedId = toPositiveInteger(parked?.[0]?.id, "Parked sale id");
	const result = await getParkedSales({ page: 1, pageSize: 1, search: reference });
	const row = result.rows.find((item) => item.id === parkedId);
	if (!row) {
		throw new Error("Failed to hold sale.");
	}
	return row;
};

export const deleteParkedSale = async (id) => {
	const prisma = await getPrismaClient();
	const parkedId = toPositiveInteger(id, "Parked sale id");
	await prisma.$executeRawUnsafe(`DELETE FROM "ParkedSale" WHERE id = ?`, parkedId);
	return { ok: true };
};

export const resumeParkedSale = async (id) => {
	const prisma = await getPrismaClient();
	const parkedId = toPositiveInteger(id, "Parked sale id");
	const rows = await prisma.$queryRawUnsafe(
		`SELECT *
		 FROM "ParkedSale"
		 WHERE id = ?
		 LIMIT 1`,
		parkedId,
	);
	const parked = rows?.[0];
	if (!parked) {
		throw new Error("Held sale not found.");
	}
	await prisma.$executeRawUnsafe(`DELETE FROM "ParkedSale" WHERE id = ?`, parkedId);
	return {
		id: toNumber(parked.id, 0),
		reference: parked.reference,
		customerId: parked.customerId ? toNumber(parked.customerId, 0) : null,
		cart: parseJsonOr(parked.cartJson, []),
		paymentDraft: parseJsonOr(parked.paymentDraftJson, null),
		discountMode: parked.discountMode || "fixed",
		discountValue: roundMoney(parked.discountValue),
		discountAmount: roundMoney(parked.discountAmount),
		notes: parked.notes || "",
		createdAt: parked.createdAt,
	};
};

export const getPurchaseOrders = async (filters = {}) => {
	const prisma = await getPrismaClient();
	const { page, pageSize, skip, take } = toPageInput(filters);
	const search = normalizeText(filters.search).toLowerCase();
	const params = [];
	const whereParts = [];
	if (filters.status) {
		whereParts.push(`po.status = ?`);
		params.push(normalizeText(filters.status).toUpperCase());
	}
	if (filters.supplierId) {
		whereParts.push(`po.supplierId = ?`);
		params.push(toPositiveInteger(filters.supplierId, "Supplier id"));
	}
	if (search) {
		whereParts.push(`(LOWER(po.poNumber) LIKE ? OR LOWER(COALESCE(s.name, '')) LIKE ?)`);
		params.push(`%${search}%`, `%${search}%`);
	}
	const whereSql = whereParts.length > 0 ? `WHERE ${whereParts.join(" AND ")}` : "";

	const [countRows, rows, itemRows] = await Promise.all([
		prisma.$queryRawUnsafe(
			`SELECT COUNT(*) as total
			 FROM "PurchaseOrder" po
			 JOIN "Supplier" s ON s.id = po.supplierId
			 ${whereSql}`,
			...params,
		),
		prisma.$queryRawUnsafe(
			`SELECT po.id,
			        po.poNumber,
			        po.supplierId,
			        po.status,
			        po.notes,
			        po.expectedDate,
			        po.receivedAt,
			        po.createdAt,
			        po.updatedAt,
			        s.name as supplierName
			 FROM "PurchaseOrder" po
			 JOIN "Supplier" s ON s.id = po.supplierId
			 ${whereSql}
			 ORDER BY po.createdAt DESC
			 LIMIT ? OFFSET ?`,
			...params,
			take,
			skip,
		),
		prisma.$queryRawUnsafe(
			`SELECT poi.id,
			        poi.purchaseOrderId,
			        poi.inventoryItemId,
			        poi.quantity,
			        poi.unitCost,
			        ii.name as itemName,
			        ii.sku as itemSku
			 FROM "PurchaseOrderItem" poi
			 JOIN "InventoryItem" ii ON ii.id = poi.inventoryItemId
			 ORDER BY poi.id ASC`,
		),
	]);

	const itemsByPoId = new Map();
	for (const itemRow of toPlain(itemRows || [])) {
		const poId = toNumber(itemRow.purchaseOrderId, 0);
		const existing = itemsByPoId.get(poId) || [];
		existing.push({
			id: toNumber(itemRow.id, 0),
			purchaseOrderId: poId,
			inventoryItemId: toNumber(itemRow.inventoryItemId, 0),
			quantity: toPositiveInteger(itemRow.quantity, "PO quantity"),
			unitCost: roundMoney(itemRow.unitCost),
			itemName: itemRow.itemName,
			itemSku: itemRow.itemSku,
		});
		itemsByPoId.set(poId, existing);
	}

	const mappedRows = toPlain(rows || []).map((row) => ({
		id: toNumber(row.id, 0),
		poNumber: row.poNumber,
		supplierId: toNumber(row.supplierId, 0),
		supplierName: row.supplierName || null,
		status: row.status,
		notes: row.notes || null,
		expectedDate: row.expectedDate || null,
		receivedAt: row.receivedAt || null,
		createdAt: row.createdAt,
		updatedAt: row.updatedAt,
		items: itemsByPoId.get(toNumber(row.id, 0)) || [],
	}));

	return toListResult(
		mappedRows,
		toNumber(countRows?.[0]?.total, 0),
		page,
		pageSize,
	);
};

export const createPurchaseOrder = async (payload) => {
	const prisma = await getPrismaClient();
	const supplierId = toPositiveInteger(payload?.supplierId, "Supplier id");
	const items = Array.isArray(payload?.items) ? payload.items : [];
	if (items.length < 1) {
		throw new Error("Purchase order must contain at least one item.");
	}
	const parsedItems = items.map((item) => ({
		inventoryItemId: toPositiveInteger(item.inventoryItemId, "Inventory item id"),
		quantity: toPositiveInteger(item.quantity, "Quantity"),
		unitCost: roundMoney(Math.max(0, toNumber(item.unitCost, 0))),
	}));

	const createdId = await prisma.$transaction(async (tx) => {
		const supplier = await tx.supplier.findUnique({ where: { id: supplierId } });
		if (!supplier) {
			throw new Error("Supplier not found.");
		}
		const poNumber = await nextRawDocumentNumber(
			tx,
			"PurchaseOrder",
			"poNumber",
			"PO",
		);
		await tx.$executeRawUnsafe(
			`INSERT INTO "PurchaseOrder" ("poNumber", "supplierId", "status", "notes", "expectedDate")
			 VALUES (?, ?, 'PENDING', ?, ?)`,
			poNumber,
			supplierId,
			asNullableText(payload?.notes),
			asNullableDate(payload?.expectedDate),
		);
		const poRow = await tx.$queryRawUnsafe(
			`SELECT id FROM "PurchaseOrder" WHERE poNumber = ? LIMIT 1`,
			poNumber,
		);
		const purchaseOrderId = toPositiveInteger(poRow?.[0]?.id, "Purchase order id");
		for (const item of parsedItems) {
			await tx.$executeRawUnsafe(
				`INSERT INTO "PurchaseOrderItem" ("purchaseOrderId", "inventoryItemId", "quantity", "unitCost")
				 VALUES (?, ?, ?, ?)`,
				purchaseOrderId,
				item.inventoryItemId,
				item.quantity,
				item.unitCost,
			);
		}
		return purchaseOrderId;
	});

	const rows = await getPurchaseOrders({ page: 1, pageSize: 1 });
	const exact = rows.rows.find((row) => row.id === createdId);
	if (exact) {
		return exact;
	}
	const fallback = await getPurchaseOrders({ page: 1, pageSize: 50 });
	const row = fallback.rows.find((item) => item.id === createdId);
	if (!row) {
		throw new Error("Purchase order created but could not be loaded.");
	}
	return row;
};

export const receivePurchaseOrder = async (id) => {
	const prisma = await getPrismaClient();
	const purchaseOrderId = toPositiveInteger(id, "Purchase order id");
	await prisma.$transaction(async (tx) => {
		const rows = await tx.$queryRawUnsafe(
			`SELECT * FROM "PurchaseOrder" WHERE id = ? LIMIT 1`,
			purchaseOrderId,
		);
		const purchaseOrder = rows?.[0];
		if (!purchaseOrder) {
			throw new Error("Purchase order not found.");
		}
		if (`${purchaseOrder.status}`.toUpperCase() === "RECEIVED") {
			return;
		}
		const items = await tx.$queryRawUnsafe(
			`SELECT * FROM "PurchaseOrderItem" WHERE purchaseOrderId = ?`,
			purchaseOrderId,
		);
		for (const item of toPlain(items || [])) {
			const inventoryItemId = toPositiveInteger(
				item.inventoryItemId,
				"Inventory item id",
			);
			const quantity = toPositiveInteger(item.quantity, "Quantity");
			await tx.inventoryItem.update({
				where: { id: inventoryItemId },
				data: { quantity: { increment: quantity } },
			});
			await createStockAdjustment(tx, {
				inventoryItemId,
				delta: quantity,
				reason: "RECEIVED_SHIPMENT",
				note: `PO received (${purchaseOrder.poNumber})`,
			});
		}
		await tx.$executeRawUnsafe(
			`UPDATE "PurchaseOrder"
			 SET status = 'RECEIVED',
			     receivedAt = CURRENT_TIMESTAMP,
			     updatedAt = CURRENT_TIMESTAMP
			 WHERE id = ?`,
			purchaseOrderId,
		);
	});

	const result = await getPurchaseOrders({ page: 1, pageSize: 200 });
	const row = result.rows.find((item) => item.id === purchaseOrderId);
	if (!row) {
		throw new Error("Purchase order received but could not be loaded.");
	}
	return row;
};

export const importInventoryCsvRecords = async (records = [], options = {}) => {
	const prisma = await getPrismaClient();
	if (!Array.isArray(records) || records.length < 1) {
		return { total: 0, created: 0, updated: 0, skipped: 0, errors: [] };
	}
	let created = 0;
	let updated = 0;
	let skipped = 0;
	const errors = [];

	for (let index = 0; index < records.length; index += 1) {
		const record = records[index] || {};
		const sku = normalizeText(record.sku || record.SKU);
		const name = normalizeText(record.name || record.Name);
		if (!sku || !name) {
			skipped += 1;
			errors.push(`Row ${index + 1}: Missing SKU or name.`);
			continue;
		}

		const nextPayload = {
			sku,
			name,
			barcode: asNullableText(record.barcode || record.Barcode),
			category: normalizeText(record.category || record.Category || "ACCESSORY")
				.toUpperCase(),
			type: normalizeText(record.type || record.Type || "BOTH").toUpperCase(),
			brand: asNullableText(record.brand || record.Brand),
			model: asNullableText(record.model || record.Model),
			quantity: Math.max(0, Math.floor(toNumber(record.quantity || record.Qty, 0))),
			minQuantity: Math.max(
				1,
				Math.floor(toNumber(record.minQuantity || record.MinQty, options.defaultMinQuantity || 1)),
			),
			costPrice: roundMoney(record.costPrice || record.CostPrice || 0),
			sellPrice: roundMoney(record.sellPrice || record.SellPrice || 0),
		};

		try {
			const existing = await prisma.inventoryItem.findUnique({ where: { sku } });
			if (existing) {
				await updateInventoryItem(existing.id, nextPayload);
				updated += 1;
			} else {
				await createInventoryItem(nextPayload);
				created += 1;
			}
		} catch (error) {
			skipped += 1;
			errors.push(
				`Row ${index + 1}: ${error instanceof Error ? error.message : "Invalid data."}`,
			);
		}
	}

	return { total: records.length, created, updated, skipped, errors };
};

export const exportInventoryCsvRecords = async () => {
	const prisma = await getPrismaClient();
	const rows = await prisma.inventoryItem.findMany({
		orderBy: [{ category: "asc" }, { name: "asc" }],
	});
	return toPlain(rows).map((row) => ({
		sku: row.sku,
		name: row.name,
		barcode: row.barcode || "",
		category: row.category,
		type: row.type,
		brand: row.brand || "",
		model: row.model || "",
		quantity: row.quantity,
		minQuantity: row.minQuantity,
		costPrice: toNumber(row.costPrice, 0),
		sellPrice: toNumber(row.sellPrice, 0),
	}));
};

export const getCustomerLoyaltyBalance = async (customerId) => {
	const prisma = await getPrismaClient();
	const parsedCustomerId = toPositiveInteger(customerId, "Customer id");
	const balance = await getLoyaltyBalancesByCustomerIds(prisma, [parsedCustomerId]);
	return {
		customerId: parsedCustomerId,
		points: balance.get(parsedCustomerId) || 0,
	};
};

export const getInvoices = async (filters = {}) => {
	const prisma = await getPrismaClient();
	const { page, pageSize, skip, take } = toPageInput(filters);
	const search = normalizeText(filters.search);
	const { from, to } = toDateRange(filters);
	const where = {
		...(search
			? {
					OR: [
						{ invoiceNumber: { contains: search } },
						{ customer: { name: { contains: search } } },
					],
				}
			: {}),
		...(filters.status ? { status: filters.status } : {}),
		...(filters.type === "repair"
			? { repairJobId: { not: null } }
			: filters.type === "sale"
				? { saleId: { not: null } }
				: {}),
		...(from || to
			? {
					createdAt: {
						...(from ? { gte: from } : {}),
						...(to ? { lte: to } : {}),
					},
				}
			: {}),
	};

	const [total, rows] = await Promise.all([
		prisma.invoice.count({ where }),
		prisma.invoice.findMany({
			where,
			skip,
			take,
			orderBy: sortObject(
				filters,
				["createdAt", "invoiceNumber", "total", "status"],
				"createdAt",
			),
			include: withInvoiceIncludes,
		}),
	]);
	return toListResult(rows, total, page, pageSize);
};

export const getInvoiceById = async (id) => {
	const prisma = await getPrismaClient();
	const invoiceId = toPositiveInteger(id, "Invoice id");
	const invoice = await prisma.invoice.findUnique({
		where: { id: invoiceId },
		include: withInvoiceIncludes,
	});
	if (!invoice) {
		throw new Error("Invoice not found.");
	}
	return toPlain(invoice);
};

export const getInvoicePdfData = async (id) => getInvoiceById(id);

export const getRepairTicketData = async (id) => getRepairById(id);

export const createInvoice = async (payload) => {
	const prisma = await getPrismaClient();
	const invoice = await prisma.$transaction((tx) =>
		createRepairInvoiceOnDemand(tx, payload),
	);
	return toPlain(invoice);
};

export const updateInvoice = async (id, payload) => {
	const prisma = await getPrismaClient();
	const invoiceId = toPositiveInteger(id, "Invoice id");

	if (
		payload.status !== undefined &&
		!APP_ENUMS.invoiceStatus.includes(payload.status)
	) {
		throw new Error("Invalid invoice status.");
	}

	const invoice = await prisma.$transaction(async (tx) => {
		const existingInvoice = await tx.invoice.findUnique({
			where: { id: invoiceId },
		});
		if (!existingInvoice) {
			throw new Error("Invoice not found.");
		}

		const subtotal =
			payload.subtotal !== undefined
				? toNumber(payload.subtotal, 0)
				: toNumber(existingInvoice.subtotal, 0);
		const taxRate =
			payload.taxRate !== undefined
				? toNumber(payload.taxRate, 0)
				: toNumber(existingInvoice.taxRate, 0);
		const discountAmount =
			payload.discountAmount !== undefined
				? toNumber(payload.discountAmount, 0)
				: toNumber(existingInvoice.discountAmount, 0);
		const taxAmount = subtotal * (taxRate / 100);
		const total = Math.max(subtotal + taxAmount - discountAmount, 0);

		let amountPaid =
			payload.amountPaid !== undefined
				? Math.max(0, toNumber(payload.amountPaid, 0))
				: toNumber(existingInvoice.amountPaid, 0);
		let amountDue = Math.max(total - amountPaid, 0);
		let status =
			payload.status ||
			(amountDue <= 0 ? "PAID" : amountPaid > 0 ? "PARTIAL" : "SENT");

		if (status === "PAID") {
			amountPaid = Math.max(total, amountPaid);
			amountDue = 0;
		} else {
			amountDue = Math.max(total - amountPaid, 0);
			if (amountDue <= 0) {
				status = "PAID";
				amountPaid = Math.max(total, amountPaid);
			} else if (amountPaid > 0 && status === "SENT") {
				status = "PARTIAL";
			} else if (amountPaid <= 0 && status === "PARTIAL") {
				status = "SENT";
			}
		}

		const customerId =
			payload.customerId !== undefined
				? toPositiveInteger(payload.customerId, "Customer id")
				: existingInvoice.customerId;

		return tx.invoice.update({
			where: { id: invoiceId },
			data: {
				customerId,
				subtotal,
				taxRate,
				taxAmount,
				discountAmount,
				total,
				amountPaid,
				amountDue,
				status,
				dueDate:
					payload.dueDate !== undefined
						? asNullableDate(payload.dueDate)
						: existingInvoice.dueDate,
				paidAt:
					status === "PAID"
						? payload.paidAt !== undefined
							? asNullableDate(payload.paidAt) || new Date()
							: existingInvoice.paidAt || new Date()
						: null,
				notes:
					payload.notes !== undefined
						? asNullableText(payload.notes)
						: existingInvoice.notes,
			},
			include: withInvoiceIncludes,
		});
	});

	return toPlain(invoice);
};

export const updateInvoiceStatus = async (id, status) => {
	const prisma = await getPrismaClient();
	const invoiceId = toPositiveInteger(id, "Invoice id");
	if (!APP_ENUMS.invoiceStatus.includes(status)) {
		throw new Error("Invalid invoice status.");
	}
	const existingInvoice = await prisma.invoice.findUnique({
		where: { id: invoiceId },
	});
	if (!existingInvoice) {
		throw new Error("Invoice not found.");
	}

	const total = toNumber(existingInvoice.total, 0);
	const nextInvoice = await prisma.invoice.update({
		where: { id: invoiceId },
		data: {
			status,
			amountPaid: status === "PAID" ? total : existingInvoice.amountPaid,
			amountDue:
				status === "PAID"
					? 0
					: Math.max(total - toNumber(existingInvoice.amountPaid, 0), 0),
			paidAt: status === "PAID" ? new Date() : existingInvoice.paidAt,
		},
		include: withInvoiceIncludes,
	});

	return toPlain(nextInvoice);
};

export const deleteInvoice = async (id) => {
	const prisma = await getPrismaClient();
	const invoiceId = toPositiveInteger(id, "Invoice id");
	await prisma.invoice.delete({ where: { id: invoiceId } });
	return { ok: true };
};

export const getExpenses = async (filters = {}) => {
	const prisma = await getPrismaClient();
	const { page, pageSize, skip, take } = toPageInput(filters);
	const search = normalizeText(filters.search);
	const { from, to } = toDateRange(filters);
	const where = {
		...(search
			? {
					OR: [
						{ description: { contains: search } },
						{ notes: { contains: search } },
					],
				}
			: {}),
		...(filters.category ? { category: filters.category } : {}),
		...(from || to
			? {
					paidAt: {
						...(from ? { gte: from } : {}),
						...(to ? { lte: to } : {}),
					},
				}
			: {}),
	};

	const [total, rows] = await Promise.all([
		prisma.expense.count({ where }),
		prisma.expense.findMany({
			where,
			skip,
			take,
			orderBy: sortObject(filters, ["paidAt", "amount", "createdAt"], "paidAt"),
		}),
	]);
	return toListResult(rows, total, page, pageSize);
};

export const createExpense = async (payload) => {
	const prisma = await getPrismaClient();
	const description = normalizeText(payload.description);
	if (!description) {
		throw new Error("Expense description is required.");
	}
	const expense = await prisma.expense.create({
		data: {
			description,
			amount: toNumber(payload.amount, 0),
			category: payload.category || "OTHER",
			paidAt: asNullableDate(payload.paidAt) || new Date(),
			notes: asNullableText(payload.notes),
			receiptPath: asNullableText(payload.receiptPath),
		},
	});
	return toPlain(expense);
};

export const updateExpense = async (id, payload) => {
	const prisma = await getPrismaClient();
	const expenseId = toPositiveInteger(id, "Expense id");
	const expense = await prisma.expense.update({
		where: { id: expenseId },
		data: {
			description:
				payload.description !== undefined
					? normalizeText(payload.description)
					: undefined,
			amount:
				payload.amount !== undefined ? toNumber(payload.amount, 0) : undefined,
			category: payload.category !== undefined ? payload.category : undefined,
			paidAt:
				payload.paidAt !== undefined
					? asNullableDate(payload.paidAt)
					: undefined,
			notes:
				payload.notes !== undefined ? asNullableText(payload.notes) : undefined,
			receiptPath:
				payload.receiptPath !== undefined
					? asNullableText(payload.receiptPath)
					: undefined,
		},
	});
	return toPlain(expense);
};

export const deleteExpense = async (id) => {
	const prisma = await getPrismaClient();
	const expenseId = toPositiveInteger(id, "Expense id");
	await prisma.expense.delete({ where: { id: expenseId } });
	return { ok: true };
};

export const getDashboardData = async () => {
	const prisma = await getPrismaClient();
	return buildDashboardOverview(prisma);
};

export const getIncomeReport = async (dateRange) => {
	const prisma = await getPrismaClient();
	return getIncomeReportInternal(prisma, dateRange);
};

export const getExpenseReport = async (dateRange) => {
	const prisma = await getPrismaClient();
	return getExpenseReportInternal(prisma, dateRange);
};

export const getProfitLoss = async (dateRange) => {
	const prisma = await getPrismaClient();
	return getProfitLossInternal(prisma, dateRange);
};

export const getInventoryReport = async () => {
	const prisma = await getPrismaClient();
	return getInventoryReportInternal(prisma);
};

export const getRepairPerformance = async (dateRange) => {
	const prisma = await getPrismaClient();
	return getRepairPerformanceInternal(prisma, dateRange);
};

export const getReportExportPayload = async (type, dateRange) => {
	switch (type) {
		case "income":
			return getIncomeReport(dateRange);
		case "expenses":
			return getExpenseReport(dateRange);
		case "profit-loss":
			return getProfitLoss(dateRange);
		case "inventory":
			return getInventoryReport();
		case "repair-performance":
			return getRepairPerformance(dateRange);
		default:
			throw new Error("Unsupported report type for export.");
	}
};

export const getBootstrapData = async () => {
	const prisma = await getPrismaClient();
	const [settings, dashboard, lowStockItems] = await Promise.all([
		getSettings(),
		buildDashboardOverview(prisma),
		getLowStockItems(),
	]);

	return {
		settings,
		dashboard,
		lowStockCount: lowStockItems.length,
		setupRequired: !settings?.firstLaunchCompleted,
		enums: APP_ENUMS,
	};
};
