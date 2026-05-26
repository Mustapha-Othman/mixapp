import "dotenv/config";
import { AsyncLocalStorage } from "node:async_hooks";
import { exec } from "node:child_process";
import crypto from "node:crypto";
import fssync from "node:fs";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const execAsync = promisify(exec);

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
import { getAppConfig } from "./main/configStore.js";
import {
	deleteManagedImage,
	ensureUploadsDirs,
	MEDIA_BACKUP_DIRECTORIES,
	migrateLegacyImagePaths,
	normalizeImagePathForDb,
	resolveExistingFilePath,
	resolveImagePath,
	saveImageToUploads,
	validateMediaAfterRestore,
} from "./main/mediaStorage.js";

const DEFAULT_PIN_SECRET = "unoliteSystem-local-secret";
const DEFAULT_PAGE_SIZE = 25;
const BOOTSTRAP_DATABASE_RELATIVE_PATH = path.join("prisma", "bootstrap.db");
const USER_ROLES = ["ADMIN", "CASHIER", "TECHNICIAN"];
const DEFAULT_ADMIN_USERNAME = "admin";
const DEFAULT_CASHIER_USERNAME = "cashier";
const DEFAULT_ADMIN_PASSWORD =
	process.env.UNOLITESYSTEM_DEFAULT_ADMIN_PIN || "1234";
const DEFAULT_CASHIER_PASSWORD =
	process.env.UNOLITESYSTEM_DEFAULT_CASHIER_PIN || "1111";
const DEFAULT_WALK_IN_CUSTOMER_NAME = "Walk-in customer/عميل عابر";
const DEFAULT_WALK_IN_CUSTOMER_PHONE = "WALK-IN";
const USER_PASSWORD_HASH_ALGO = "pbkdf2_sha512";
const USER_PASSWORD_HASH_ITERATIONS = 120000;
const USER_PASSWORD_HASH_BYTES = 64;
const LOYALTY_EARN_SPEND_UNIT = 10;
const LOYALTY_EARN_POINTS = 1;
const LOYALTY_REDEEM_VALUE = 0.1;
const DEFAULT_PRICE_CHANGE_REASON = "تغير سعر";
const DEFAULT_INVENTORY_CATEGORIES = [
	"اكسيسوري",
	"قطع غيار",
	"مستلزمات",
	"أجهزة",
];
const CURRENT_DATABASE_SCHEMA_VERSION = 4;
const MIGRATION_REPORTS_TABLE = "migration_reports";
const SCHEMA_MIGRATIONS_TABLE = "schema_migrations";
const REQUIRED_RUNTIME_TABLES = [
	"Customer",
	"Technician",
	"Supplier",
	"InventoryItem",
	"RepairJob",
	"RepairJobPart",
	"Sale",
	"SaleItem",
	"SalePayment",
	"LoyaltyLedger",
	"Invoice",
	"Expense",
	"StockAdjustmentLog",
	"InventoryAdjustment",
	"DamagedStock",
	"AppSetting",
	"AppUser",
	"WhatsAppMessageLog",
	"Debt",
	"DebtPayment",
	"ParkedSale",
	"PurchaseOrder",
	"PurchaseOrderItem",
	"financial_periods",
	"cash_register_sessions",
	"dashboard_status_snapshots",
	"RefundRecord",
	"RepairReturn",
	"RepairPartReturn",
	"Return",
	"ReturnItem",
	"EmployeeLedger",
	"InventoryCategoryOption",
	"InventoryItemCategoryLink",
	"ExpenseCategoryOption",
	"ElectronicServiceProviders",
	"ElectronicServiceCatalog",
	"ElectronicServiceTransactions",
	"ElectronicProviderSettlements",
	"ElectronicCashMovements",
	"audit_logs",
];
const REQUIRED_RUNTIME_COLUMNS = {
	Customer: ["whatsappOptIn", "whatsappNumber", "deletedAt"],
	AppSetting: [
		"whatsappEnabled",
		"whatsappAutoSendStatusUpdates",
		"whatsappSendOnlyOptedIn",
		"whatsappDefaultCountryCode",
		"whatsappPhoneNumberId",
		"whatsappAccessToken",
		"whatsappStatusTemplate",
	],
	AppUser: ["failedLoginAttempts", "lockedUntil"],
	Invoice: ["cashierName", "deletedAt"],
	Sale: ["cashierName"],
	SaleItem: ["unitCost"],
	RepairJobPart: ["partName", "inventoryCost"],
	StockAdjustmentLog: [
		"quantityBefore",
		"quantityAfter",
		"unitCost",
		"totalCost",
		"referenceType",
		"referenceId",
		"userId",
		"userName",
	],
	PurchaseOrder: ["amountPaid", "paymentStatus", "is_paid", "paid_at"],
	Debt: ["cancelled_at", "paid_at", "updated_at"],
	audit_logs: ["prev_hash", "entry_hash"],
};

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
	repairPriority: ["NORMAL", "URGENT"],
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
		"INVENTORY_ADJUSTMENT_IN",
		"INVENTORY_ADJUSTMENT_OUT",
		"DAMAGED_STOCK",
		"SCRAP_STOCK",
	],
	debtType: ["OWE", "OWED_TO_ME"],
	debtStatus: ["OPEN", "PARTIAL", "PAID", "CANCELLED"],
	userRole: USER_ROLES,
};

const WHATSAPP_GRAPH_API_BASE = "https://graph.facebook.com";
const WHATSAPP_GRAPH_API_VERSION = "v22.0";
const WHATSAPP_MESSAGE_STATUS = {
	SENT: "SENT",
	FAILED: "FAILED",
	SKIPPED: "SKIPPED",
};
const DEFAULT_WHATSAPP_STATUS_TEMPLATE =
	"Hello {customerName}, your repair ticket {ticketNumber} status is now {status}. {shopName}";

const LOGIN_LOCK_THRESHOLD = 3;
const LOGIN_LOCK_MINUTES = 15;
const SYSTEM_AUDIT_USER_ID = 0;
const SYSTEM_AUDIT_USER_NAME = "System";
const SYSTEM_AUDIT_USER_ROLE = "SYSTEM";
const AUDIT_HASH_VERSION = "v1";
const AUDIT_DELETED_TAG = "[FLAGGED]";
const SOFT_DELETE_MODEL_TABLES = [
	"Customer",
	"Technician",
	"Supplier",
	"InventoryItem",
	"RepairJob",
	"Expense",
	"Invoice",
];
const SOFT_DELETE_TABLES_WITH_STATUS = new Set(["RepairJob", "Invoice"]);
const auditContextStore = new AsyncLocalStorage();

let prismaClient;
let runtimeDatabasePath;
let machineAuditAddressCache = null;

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
	if (typeof value === "boolean") {
		return value ? 1 : 0;
	}
	const normalizedText = `${value ?? ""}`.trim().toLowerCase();
	if (normalizedText === "true") {
		return 1;
	}
	if (normalizedText === "false") {
		return 0;
	}
	const parsedValue = Number.parseFloat(`${value ?? ""}`);
	return Number.isFinite(parsedValue) ? parsedValue : fallback;
};

const toBoolean = (value, fallback = false) => {
	if (typeof value === "boolean") {
		return value;
	}
	if (value === null || value === undefined) {
		return fallback;
	}
	const normalizedText = `${value}`.trim().toLowerCase();
	if (normalizedText === "true") {
		return true;
	}
	if (normalizedText === "false") {
		return false;
	}
	return toNumber(value, fallback ? 1 : 0) !== 0;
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

const normalizePhoneComparisonValue = (value) => {
	const normalized = normalizeDigitsToAscii(normalizeText(value));
	const digitsOnly = normalized.replace(/\D+/g, "");
	if (digitsOnly) {
		return digitsOnly;
	}
	return normalized.replace(/\s+/g, "").toLowerCase();
};

const findExistingCustomerByPhone = async (
	prisma,
	phone,
	{ excludeCustomerId = null } = {},
) => {
	const normalizedInput = normalizeText(phone);
	const normalizedPhone = normalizePhoneComparisonValue(phone);
	if (!normalizedInput || !normalizedPhone) {
		return null;
	}
	const where = {
		deletedAt: null,
		...(Number.isInteger(excludeCustomerId) && excludeCustomerId > 0
			? { id: { not: excludeCustomerId } }
			: {}),
	};
	const exactMatch = await prisma.customer.findFirst({
		where: {
			...where,
			phone: normalizedInput,
		},
		select: {
			id: true,
			name: true,
			phone: true,
		},
	});
	if (exactMatch) {
		return exactMatch;
	}
	const candidates = await prisma.customer.findMany({
		where,
		select: {
			id: true,
			name: true,
			phone: true,
		},
	});
	return (
		candidates.find(
			(candidate) =>
				normalizePhoneComparisonValue(candidate.phone) === normalizedPhone,
		) || null
	);
};

const assertUniqueCustomerPhone = async (
	prisma,
	phone,
	{ excludeCustomerId = null } = {},
) => {
	const conflict = await findExistingCustomerByPhone(prisma, phone, {
		excludeCustomerId,
	});
	if (!conflict) {
		return;
	}
	const existingCustomerName =
		normalizeText(conflict.name) || `Customer #${toNumber(conflict.id, 0)}`;
	const existingCustomerId = toPositiveInteger(conflict.id, "Customer id");
	throw new Error(
		`Phone number "${normalizeText(phone)}" is already used by customer "${existingCustomerName}" (ID: ${existingCustomerId}).`,
	);
};

const resolveUserCashierNames = (user) => {
	const names = new Set();
	const displayName = normalizeText(user?.displayName);
	const username = normalizeText(user?.username);
	if (displayName) {
		names.add(displayName);
	}
	if (username) {
		names.add(username);
	}
	return [...names];
};

const shouldRestrictInvoicesToCashier = (user) => {
	const role = normalizeText(user?.role).toUpperCase();
	return role === "CASHIER" && Boolean(getAppConfig().cashierOwnInvoicesOnly);
};

const buildInvoiceCashierScopeWhere = (user) => {
	if (!shouldRestrictInvoicesToCashier(user)) {
		return null;
	}
	const names = resolveUserCashierNames(user);
	if (names.length < 1) {
		return { id: -1 };
	}
	return {
		cashierName: {
			in: names,
		},
	};
};

const assertValidUsername = (value) => {
	const normalizedValue = normalizeUsername(value);
	if (!/^[a-z0-9._-]{3,32}$/.test(normalizedValue)) {
		throw new Error(
			"Username must be 3-32 characters and contain only letters, numbers, dots, underscores, or dashes.",
		);
	}
	return normalizedValue;
};

const normalizeDigitsToAscii = (value) =>
	`${value ?? ""}`
		.replace(/[٠-٩]/g, (digit) => `${digit.charCodeAt(0) - 0x0660}`)
		.replace(/[۰-۹]/g, (digit) => `${digit.charCodeAt(0) - 0x06f0}`);

const INVENTORY_SKU_MAX_LENGTH = 48;
const INVENTORY_TYPE_VALUES = ["FOR_SALE", "INTERNAL_USE", "BOTH"];

const normalizeInventoryType = (value, fallback = "") => {
	const raw = normalizeText(value);
	if (!raw) {
		return fallback;
	}
	const upper = raw.toUpperCase();
	if (INVENTORY_TYPE_VALUES.includes(upper)) {
		return upper;
	}
	const lower = raw.toLowerCase();
	if (lower === "for_sale" || lower === "for sale" || lower === "forsale") {
		return "FOR_SALE";
	}
	if (
		lower === "internal_use" ||
		lower === "internal use" ||
		lower === "internal-use" ||
		lower === "internal"
	) {
		return "INTERNAL_USE";
	}
	if (lower === "both") {
		return "BOTH";
	}
	return fallback;
};

const ARABIC_TO_LATIN_MAP = {
	ء: "a",
	آ: "a",
	أ: "a",
	ؤ: "o",
	إ: "e",
	ئ: "i",
	ا: "a",
	ب: "b",
	ة: "a",
	ت: "t",
	ث: "th",
	ج: "j",
	ح: "h",
	خ: "kh",
	د: "d",
	ذ: "z",
	ر: "r",
	ز: "z",
	س: "s",
	ش: "sh",
	ص: "s",
	ض: "d",
	ط: "t",
	ظ: "z",
	ع: "a",
	غ: "gh",
	ف: "f",
	ق: "q",
	ك: "k",
	ل: "l",
	م: "m",
	ن: "n",
	ه: "h",
	و: "o",
	ى: "a",
	ي: "i",
	پ: "p",
	چ: "ch",
	ڤ: "v",
	گ: "g",
};

const transliterateArabicToAscii = (value) =>
	normalizeDigitsToAscii(`${value ?? ""}`)
		.replace(/[ًٌٍَُِّْـ]/g, "")
		.replace(/[\u0600-\u06FF]/g, (char) => ARABIC_TO_LATIN_MAP[char] ?? " ");

const buildSkuFromName = (name) => {
	const normalizedName = transliterateArabicToAscii(normalizeText(name))
		.normalize("NFKD")
		.replace(/[\u0300-\u036f]/g, "");
	const slug = normalizedName
		.toUpperCase()
		.replace(/[^A-Z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "")
		.replace(/-{2,}/g, "-")
		.slice(0, INVENTORY_SKU_MAX_LENGTH);
	if (slug) {
		return slug;
	}
	if (!normalizedName) {
		return "";
	}

	let hash = 0;
	for (const char of normalizedName) {
		hash = (Math.imul(hash, 31) + (char.codePointAt(0) || 0)) >>> 0;
	}
	return `SKU-${hash.toString(36).toUpperCase().padStart(6, "0")}`.slice(
		0,
		INVENTORY_SKU_MAX_LENGTH,
	);
};

const buildSkuWithSuffix = (baseSku, suffix) => {
	const normalizedBase = normalizeText(baseSku).replace(/-+$/g, "");
	const suffixText = `${suffix}`;
	const baseMaxLength = Math.max(
		1,
		INVENTORY_SKU_MAX_LENGTH - (suffixText.length + 1),
	);
	const trimmedBase = normalizedBase.slice(0, baseMaxLength);
	return `${trimmedBase}-${suffixText}`;
};

const resolveUniqueInventorySku = async (prisma, preferredSku) => {
	const baseSku = normalizeText(preferredSku).slice(
		0,
		INVENTORY_SKU_MAX_LENGTH,
	);
	if (!baseSku) {
		return "";
	}
	let attempt = 0;
	while (attempt < 1000) {
		const candidateSku =
			attempt === 0 ? baseSku : buildSkuWithSuffix(baseSku, attempt + 1);
		const existing = await prisma.inventoryItem.findUnique({
			where: { sku: candidateSku },
			select: { id: true },
		});
		if (!existing) {
			return candidateSku;
		}
		attempt += 1;
	}
	throw new Error("Unable to generate a unique inventory SKU.");
};

const normalizePinText = (value) =>
	normalizeDigitsToAscii(normalizeText(value));

const normalizeCountryCodeDigits = (value) =>
	normalizeDigitsToAscii(value).replace(/\D+/g, "");

const statusToReadableText = (status) =>
	normalizeText(status).replace(/_/g, " ").toLowerCase();

const applyMessageTemplate = (template, variables = {}) =>
	`${template ?? ""}`.replace(/\{([a-zA-Z0-9_]+)\}/g, (_match, key) => {
		const value = variables[key];
		return value === null || value === undefined ? "" : `${value}`;
	});

const toPositiveIntegerArray = (value, fieldName) => {
	if (!Array.isArray(value)) {
		return [];
	}
	const parsed = [];
	for (const entry of value) {
		const parsedValue = Number.parseInt(`${entry ?? ""}`, 10);
		if (!Number.isInteger(parsedValue) || parsedValue < 1) {
			throw new Error(`${fieldName} must contain only positive integers.`);
		}
		parsed.push(parsedValue);
	}
	return [...new Set(parsed)];
};

const sleep = (durationMs) =>
	new Promise((resolve) => {
		setTimeout(
			resolve,
			Math.max(0, Number.parseInt(`${durationMs ?? 0}`, 10) || 0),
		);
	});

const normalizePhoneForWhatsApp = (rawPhone, defaultCountryCode = "") => {
	const raw = normalizeDigitsToAscii(normalizeText(rawPhone));
	if (!raw) {
		return null;
	}

	const defaultCountryDigits = normalizeCountryCodeDigits(defaultCountryCode);
	const startsWithPlus = raw.startsWith("+");
	const startsWithInternationalPrefix = raw.startsWith("00");
	let digitsOnly = raw.replace(/\D+/g, "");
	if (!digitsOnly) {
		return null;
	}

	if (startsWithInternationalPrefix) {
		digitsOnly = digitsOnly.replace(/^00/, "");
	}

	if (
		!startsWithPlus &&
		!startsWithInternationalPrefix &&
		defaultCountryDigits
	) {
		const localDigits = digitsOnly.replace(/^0+/, "");
		const alreadyInternational =
			localDigits.startsWith(defaultCountryDigits) &&
			localDigits.length > defaultCountryDigits.length + 5;
		digitsOnly = alreadyInternational
			? localDigits
			: `${defaultCountryDigits}${localDigits}`;
	}

	if (digitsOnly.length < 8 || digitsOnly.length > 15) {
		return null;
	}
	return `+${digitsOnly}`;
};

const assertValidPin = (value, fieldName = "PIN") => {
	const pin = normalizePinText(value);
	if (!/^\d{4,6}$/.test(pin)) {
		throw new Error(`${fieldName} must be 4-6 digits.`);
	}
	return pin;
};

const assertValidAuthPin = (value, fieldName = "PIN") => {
	const pin = normalizePinText(value);
	if (!pin) {
		return "";
	}
	if (!/^\d{4,6}$/.test(pin)) {
		throw new Error(`${fieldName} must be 4-6 digits when provided.`);
	}
	return pin;
};

const normalizeInventoryCategoryName = (value) => {
	const category = normalizeText(value);
	if (!category) {
		throw new Error("Category name is required.");
	}
	if (category.length > 40) {
		throw new Error("Category name must be 40 characters or fewer.");
	}
	return category;
};

const normalizeInventoryCategoryKey = (value) =>
	normalizeInventoryCategoryName(value).toLowerCase();

const normalizeExpenseCategoryName = (value) => {
	const category = normalizeText(value);
	if (!category) {
		throw new Error("Category name is required.");
	}
	if (category.length > 40) {
		throw new Error("Category name must be 40 characters or fewer.");
	}
	return category;
};

const normalizeExpenseCategoryKey = (value) =>
	normalizeExpenseCategoryName(value).toLowerCase();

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

const deleteManagedInventoryImage = async (value) => {
	await deleteManagedImage(value);
};

const persistInventoryImage = async (
	sourcePathInput,
	existingImagePath = null,
) => {
	const sourcePath = resolveImagePath(sourcePathInput) || resolveExistingFilePath(sourcePathInput);
	if (!sourcePath) {
		throw new Error("Selected inventory image path does not exist.");
	}

	const sourceComparablePath = toComparablePathKey(sourcePath);
	const existingResolvedPath = resolveImagePath(existingImagePath);
	const existingComparablePath = toComparablePathKey(existingResolvedPath);
	if (
		sourceComparablePath &&
		existingComparablePath &&
		sourceComparablePath === existingComparablePath
	) {
		return normalizeImagePathForDb(existingImagePath, { kind: "products" });
	}

	const imagePath = await saveImageToUploads(sourcePath, {
		subdir: "products",
		filenamePrefix: "inventory",
		existingPath: existingImagePath,
	});

	if (existingImagePath) {
		await deleteManagedInventoryImage(existingImagePath);
	}

	return imagePath;
};

const persistExpenseReceiptImage = async (
	sourcePathInput,
	existingReceiptPath = null,
) => {
	const normalizedReceiptPath = asNullableText(sourcePathInput);
	if (!normalizedReceiptPath) {
		if (existingReceiptPath) {
			await deleteManagedImage(existingReceiptPath);
		}
		return null;
	}

	const existingRelativePath = normalizeImagePathForDb(normalizedReceiptPath, {
		kind: "receipts",
	});
	const isExternalPath =
		normalizedReceiptPath.startsWith("file://") ||
		path.isAbsolute(normalizedReceiptPath) ||
		/^[A-Za-z]:[\\/]/.test(normalizedReceiptPath) ||
		/^\\\\[^\\]+\\[^\\]+/.test(normalizedReceiptPath);
	if (
		existingRelativePath &&
		!isExternalPath &&
		resolveImagePath(normalizedReceiptPath)
	) {
		return existingRelativePath;
	}

	const receiptPath = await saveImageToUploads(normalizedReceiptPath, {
		subdir: "receipts",
		filenamePrefix: "receipt",
		existingPath: existingReceiptPath,
	});

	if (existingReceiptPath) {
		await deleteManagedImage(existingReceiptPath);
	}

	return receiptPath;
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
	runtimeDatabasePath = path.join(userDataPath, "unoliteSystem.db");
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
	let moduleDirectory = process.cwd();
	if (typeof __dirname !== "undefined") {
		moduleDirectory = __dirname;
	} else if ((import.meta || {}).url) {
		moduleDirectory = path.dirname(fileURLToPath(import.meta.url));
	}

	candidatePaths.add(
		path.resolve(process.cwd(), BOOTSTRAP_DATABASE_RELATIVE_PATH),
	);
	candidatePaths.add(
		path.resolve(moduleDirectory, "..", BOOTSTRAP_DATABASE_RELATIVE_PATH),
	);
	if (resourcesPath) {
		candidatePaths.add(
			path.join(
				resourcesPath,
				"app.asar.unpacked",
				BOOTSTRAP_DATABASE_RELATIVE_PATH,
			),
		);
		candidatePaths.add(
			path.join(resourcesPath, BOOTSTRAP_DATABASE_RELATIVE_PATH),
		);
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

const restoreRuntimeDatabaseFromBootstrap = async ({
	overwrite = false,
} = {}) => {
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
	const secret = process.env.UNOLITESYSTEM_PIN_SECRET || DEFAULT_PIN_SECRET;
	return crypto.createHash("sha256").update(secret).digest();
};

const normalizePatternValue = (value) => {
	if (!Array.isArray(value)) {
		return normalizeDigitsToAscii(normalizeText(value));
	}
	const points = value
		.map((point) => normalizeDigitsToAscii(normalizeText(point)))
		.filter(Boolean);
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
		return normalizeDigitsToAscii(normalizeText(value));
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
			return normalizeDigitsToAscii(normalizeText(plainTextCandidate));
		}

		try {
			return normalizeDigitsToAscii(normalizeText(JSON.stringify(value)));
		} catch (_error) {
			return normalizeDigitsToAscii(normalizeText(value));
		}
	}
	return normalizeDigitsToAscii(normalizeText(value));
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
	const normalizedPassword = `${password ?? ""}`;
	const salt = crypto.randomBytes(16);
	const derived = crypto.pbkdf2Sync(
		normalizedPassword,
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
	const normalizedPassword = normalizePasswordPinInput(password);
	const derived = crypto.pbkdf2Sync(
		normalizedPassword,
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

const isRefundPinConfirmationEnabled = () =>
	Boolean(getAppConfig()?.refundPinConfirmationEnabled);

const ensureRefundPinConfirmation = async (prisma, pinInput) => {
	if (!isRefundPinConfirmationEnabled()) {
		return false;
	}

	const actorId = Number.parseInt(`${getAuditContext()?.user?.id ?? ""}`, 10);
	if (!Number.isInteger(actorId) || actorId < 1) {
		throw new Error("validation.loginRequired");
	}
	const actorUser = await prisma.appUser.findUnique({
		where: { id: actorId },
	});
	if (!actorUser || !actorUser.isActive) {
		throw new Error("validation.notAllowedAction");
	}

	// Legacy data may not have a PIN hash. In that case skip the prompt requirement.
	if (!normalizeText(actorUser.passwordHash)) {
		return false;
	}

	const normalizedPin = normalizePinText(pinInput);
	if (!verifyUserPassword(normalizedPin, actorUser.passwordHash)) {
		throw new Error("validation.refundPinInvalid");
	}
	return true;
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
	const { passwordHash, failedLoginAttempts, lockedUntil, ...safeUser } = user;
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

const withNotDeletedWhere = (where = {}) => ({
	deletedAt: null,
	...where,
});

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

const getMachineAuditAddress = () => {
	if (machineAuditAddressCache) {
		return machineAuditAddressCache;
	}

	const hostname = normalizeText(os.hostname());
	const interfaces = os.networkInterfaces();
	const addresses = Object.values(interfaces || {})
		.flat()
		.filter(Boolean)
		.filter((entry) => entry.family === "IPv4" && !entry.internal)
		.map((entry) => normalizeText(entry.address))
		.filter(Boolean);
	machineAuditAddressCache = [hostname, ...addresses].filter(Boolean).join(" ");
	return machineAuditAddressCache || hostname || "localhost";
};

export const runWithAuditContext = (context = {}, callback) =>
	auditContextStore.run(context || {}, callback);

const getAuditContext = () => auditContextStore.getStore() || {};

const toSqliteLocalTimestamp = (value = new Date()) =>
	format(
		value instanceof Date ? value : new Date(value),
		"yyyy-MM-dd HH:mm:ss",
	);

const toAuditJsonText = (value) => {
	if (value === undefined) {
		return null;
	}
	try {
		return JSON.stringify(toPlain(value));
	} catch {
		try {
			return JSON.stringify(value ?? null);
		} catch {
			return JSON.stringify({ value: `${value ?? ""}` });
		}
	}
};

const parseAuditJsonText = (value) => {
	const parsed = parseJsonOr(value, null);
	if (parsed === null || parsed === undefined) {
		return null;
	}
	return parsed;
};

const withFlaggedAuditDetails = (details, isSuspicious = false) => {
	const description = normalizeText(details);
	if (!isSuspicious) {
		return description || null;
	}
	return [AUDIT_DELETED_TAG, description].filter(Boolean).join(" ").trim();
};

const isSuspiciousAuditAction = (action) => {
	const actionValue = normalizeText(action).toUpperCase();
	if (!actionValue) {
		return false;
	}
	if (
		actionValue.includes("FAILED") ||
		actionValue.includes("DELETE") ||
		actionValue.includes("CANCELLED") ||
		actionValue.includes("BACKUP_RESTORED") ||
		actionValue.includes("OVERRIDE")
	) {
		return true;
	}
	return false;
};

const isSuspiciousAuditEntry = (row) => {
	const detailsText = normalizeText(row?.details);
	if (detailsText.includes(AUDIT_DELETED_TAG)) {
		return true;
	}
	return isSuspiciousAuditAction(row?.action);
};

const asAuditUserPayload = (input = {}) => {
	const userId = toNumber(input.userId ?? input.id, SYSTEM_AUDIT_USER_ID);
	const userName =
		normalizeText(input.userName || input.username || input.displayName) ||
		SYSTEM_AUDIT_USER_NAME;
	const userRole =
		normalizeText(input.userRole || input.role) || SYSTEM_AUDIT_USER_ROLE;
	return {
		userId,
		userName,
		userRole,
	};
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

const resolveSaleHeaderPaymentMethod = (
	payments = [],
	fallbackMethod = "CASH",
) => {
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
			parts: {
				include: {
					inventoryItem: true,
				},
			},
		},
	},
	sale: {
		include: {
			items: {
				include: {
					inventoryItem: true,
				},
			},
			returns: {
				include: {
					items: true,
				},
				orderBy: {
					createdAt: "desc",
				},
			},
		},
	},
};

const mapRepairServiceRow = (row = {}) => ({
	id: toNumber(row.id, 0),
	repairJobId: toNumber(row.repairJobId ?? row.repair_job_id, 0),
	serviceCatalogId:
		row.serviceCatalogId === null || row.service_catalog_id === null
			? null
			: toNumber(row.serviceCatalogId ?? row.service_catalog_id, 0) || null,
	name: normalizeText(row.name),
	quantity: toNumber(row.quantity, 1),
	unitPrice: roundMoney(row.unitPrice ?? row.unit_price),
	internalCost: roundMoney(row.internalCost ?? row.internal_cost),
	notes: row.notes || null,
	technicianId:
		row.technicianId === null || row.technician_id === null
			? null
			: toNumber(row.technicianId ?? row.technician_id, 0) || null,
	technician:
		row.technicianName || row.technician_name
			? {
					id: toNumber(row.technicianId ?? row.technician_id, 0) || null,
					name: row.technicianName || row.technician_name,
				}
			: null,
	createdAt: row.createdAt ?? row.created_at ?? null,
	updatedAt: row.updatedAt ?? row.updated_at ?? null,
});

const mapRepairServiceCatalogRow = (row = {}) => ({
	id: toNumber(row.id, 0),
	name: normalizeText(row.name),
	defaultPrice: roundMoney(row.defaultPrice ?? row.default_price),
	defaultInternalCost: roundMoney(
		row.defaultInternalCost ?? row.default_internal_cost,
	),
	description: row.description || null,
	isActive: toBoolean(row.isActive ?? row.is_active, false),
	sortOrder: toNumber(row.sortOrder ?? row.sort_order, 0),
	createdAt: row.createdAt ?? row.created_at ?? null,
	updatedAt: row.updatedAt ?? row.updated_at ?? null,
});

const getRepairServicesForRepairIds = async (prisma, repairIds = []) => {
	const ids = [
		...new Set(
			(repairIds || []).map((id) => toNumber(id, 0)).filter((id) => id > 0),
		),
	];
	const servicesByRepairId = new Map();
	if (ids.length < 1) {
		return servicesByRepairId;
	}
	const placeholders = ids.map(() => "?").join(", ");
	const rows = await prisma.$queryRawUnsafe(
		`SELECT s."id" as id,
		        s."repairJobId" as repairJobId,
		        s."serviceCatalogId" as serviceCatalogId,
		        s."name" as name,
		        s."quantity" as quantity,
		        s."unitPrice" as unitPrice,
		        s."internalCost" as internalCost,
		        s."notes" as notes,
		        s."technicianId" as technicianId,
		        s."createdAt" as createdAt,
		        s."updatedAt" as updatedAt,
		        t."name" as technicianName
		 FROM "RepairJobService" s
		 LEFT JOIN "Technician" t ON t.id = s."technicianId"
		 WHERE s."repairJobId" IN (${placeholders})
		 ORDER BY s."createdAt" ASC, s.id ASC`,
		...ids,
	);
	for (const row of rows || []) {
		const service = mapRepairServiceRow(row);
		const list = servicesByRepairId.get(service.repairJobId) || [];
		list.push(service);
		servicesByRepairId.set(service.repairJobId, list);
	}
	return servicesByRepairId;
};

const sumRepairServices = (services = []) => ({
	serviceRevenue: roundMoney(
		(services || []).reduce(
			(sum, service) =>
				sum + toNumber(service.quantity, 1) * toNumber(service.unitPrice, 0),
			0,
		),
	),
	serviceCost: roundMoney(
		(services || []).reduce(
			(sum, service) =>
				sum + toNumber(service.quantity, 1) * toNumber(service.internalCost, 0),
			0,
		),
	),
});

const attachRepairServicesToInvoices = async (prisma, invoices = []) => {
	const invoiceList = Array.isArray(invoices) ? invoices : [invoices].filter(Boolean);
	const repairIds = [
		...new Set(
			invoiceList
				.map((invoice) => toNumber(invoice?.repairJob?.id || invoice?.repairJobId, 0))
				.filter((id) => id > 0),
		),
	];
	if (repairIds.length < 1) {
		return invoices;
	}
	const servicesByRepairId = await getRepairServicesForRepairIds(prisma, repairIds);
	for (const invoice of invoiceList) {
		if (!invoice?.repairJob) {
			continue;
		}
		const repairServices = servicesByRepairId.get(invoice.repairJob.id) || [];
		invoice.repairJob.services = repairServices;
		const totals = sumRepairServices(repairServices);
		invoice.repairJob.servicesTotal = totals.serviceRevenue;
		invoice.repairJob.servicesCost = totals.serviceCost;
	}
	return invoices;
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
				shopName: "Uno Lite System",
				invoicePrefix: "INV",
				firstLaunchCompleted: false,
			},
		});
		return;
	}
	if (normalizeText(settings.shopName) === "UnoLiteSystem") {
		await prisma.appSetting.update({
			where: { id: 1 },
			data: {
				shopName: "Uno Lite System",
			},
		});
	}
};

const isDefaultWalkInCustomer = (customer) =>
	normalizePhoneComparisonValue(customer?.phone) ===
	normalizePhoneComparisonValue(DEFAULT_WALK_IN_CUSTOMER_PHONE);

const ensureDefaultWalkInCustomer = async (prisma) => {
	const existing = await prisma.customer.findFirst({
		where: {
			phone: DEFAULT_WALK_IN_CUSTOMER_PHONE,
		},
		orderBy: {
			id: "asc",
		},
	});
	const data = {
		name: DEFAULT_WALK_IN_CUSTOMER_NAME,
		phone: DEFAULT_WALK_IN_CUSTOMER_PHONE,
		whatsappOptIn: false,
		whatsappNumber: null,
		email: null,
		address: null,
		deletedAt: null,
	};

	if (existing) {
		await prisma.customer.update({
			where: { id: existing.id },
			data,
		});
		return;
	}

	await prisma.customer.create({ data });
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
	const columns = await prisma.$queryRawUnsafe(
		`PRAGMA table_info("${tableName}");`,
	);
	return (
		Array.isArray(columns) &&
		columns.some((column) => `${column?.name ?? ""}` === `${columnName}`)
	);
};

const getColumnInfo = async (prisma, tableName, columnName) => {
	const columns = await prisma.$queryRawUnsafe(
		`PRAGMA table_info("${tableName}");`,
	);
	if (!Array.isArray(columns)) {
		return null;
	}
	return (
		columns.find((column) => `${column?.name ?? ""}` === `${columnName}`) ||
		null
	);
};

const quoteIdentifier = (value) => `"${`${value}`.replace(/"/g, '""')}"`;

const formatMigrationStamp = (date = new Date()) =>
	format(date, "yyyy-MM-dd-HH-mm");

const createDatabaseFileBackup = async (sourcePath, prefix) => {
	if (!sourcePath || sourcePath === ":memory:" || !fssync.existsSync(sourcePath)) {
		return null;
	}
	const backupPath = path.join(
		path.dirname(sourcePath),
		`${prefix}-${formatMigrationStamp()}.db`,
	);
	await fs.copyFile(sourcePath, backupPath);
	return backupPath;
};

const removeSqliteDatabaseFiles = async (databasePath) => {
	if (!databasePath || databasePath === ":memory:") {
		return;
	}
	await Promise.all(
		[databasePath, `${databasePath}-wal`, `${databasePath}-shm`].map((filePath) =>
			fs.rm(filePath, { force: true }).catch(() => {}),
		),
	);
};

const getSchemaSnapshot = async (prisma) => {
	const tableRows = await prisma.$queryRawUnsafe(
		`SELECT name, sql FROM sqlite_master
		 WHERE type = 'table'
		   AND name NOT LIKE 'sqlite_%'
		 ORDER BY name;`,
	);
	const tables = {};
	for (const tableRow of tableRows || []) {
		const tableName = `${tableRow.name}`;
		const columns = await prisma.$queryRawUnsafe(
			`PRAGMA table_info(${quoteIdentifier(tableName)});`,
		);
		const indexes = await prisma.$queryRawUnsafe(
			`PRAGMA index_list(${quoteIdentifier(tableName)});`,
		);
		tables[tableName] = {
			sql: tableRow.sql || "",
			columns: (columns || []).map((column) => ({
				name: column.name,
				type: column.type,
				notnull: toNumber(column.notnull, 0),
				defaultValue: column.dflt_value ?? null,
				primaryKey: toNumber(column.pk, 0),
			})),
			indexes: (indexes || []).map((index) => ({
				name: index.name,
				unique: toNumber(index.unique, 0),
				origin: index.origin || null,
			})),
		};
	}
	return {
		version: await getStoredSchemaVersion(prisma),
		tables,
	};
};

const diffSchemaSnapshots = (before, after) => {
	const beforeTables = before?.tables || {};
	const afterTables = after?.tables || {};
	const tablesAdded = Object.keys(afterTables).filter(
		(tableName) => !beforeTables[tableName],
	);
	const columnsAdded = [];
	const indexesAdded = [];
	for (const [tableName, tableInfo] of Object.entries(afterTables)) {
		const beforeTable = beforeTables[tableName];
		if (!beforeTable) {
			continue;
		}
		const beforeColumns = new Set(
			(beforeTable.columns || []).map((column) => column.name),
		);
		for (const column of tableInfo.columns || []) {
			if (!beforeColumns.has(column.name)) {
				columnsAdded.push(`${tableName}.${column.name}`);
			}
		}
		const beforeIndexes = new Set(
			(beforeTable.indexes || []).map((index) => index.name),
		);
		for (const index of tableInfo.indexes || []) {
			if (!beforeIndexes.has(index.name)) {
				indexesAdded.push(`${tableName}.${index.name}`);
			}
		}
	}
	return { tablesAdded, columnsAdded, indexesAdded };
};

const tableExists = async (prisma, tableName) => {
	const rows = await prisma.$queryRawUnsafe(
		`SELECT name FROM sqlite_master WHERE type = 'table' AND name = ? LIMIT 1;`,
		tableName,
	);
	return Array.isArray(rows) && rows.length > 0;
};

const getStoredSchemaVersion = async (prisma) => {
	if (!(await tableExists(prisma, SCHEMA_MIGRATIONS_TABLE))) {
		return null;
	}
	const rows = await prisma.$queryRawUnsafe(
		`SELECT version FROM "${SCHEMA_MIGRATIONS_TABLE}"
		 ORDER BY applied_at DESC, id DESC
		 LIMIT 1;`,
	);
	const version = Number.parseInt(`${rows?.[0]?.version ?? ""}`, 10);
	return Number.isInteger(version) ? version : null;
};

const databaseNeedsRuntimeMigration = async (prisma) => {
	const currentVersion = await getStoredSchemaVersion(prisma);
	if (currentVersion !== CURRENT_DATABASE_SCHEMA_VERSION) {
		return true;
	}
	for (const tableName of REQUIRED_RUNTIME_TABLES) {
		if (!(await tableExists(prisma, tableName))) {
			return true;
		}
	}
	for (const [tableName, columnNames] of Object.entries(
		REQUIRED_RUNTIME_COLUMNS,
	)) {
		if (!(await tableExists(prisma, tableName))) {
			return true;
		}
		for (const columnName of columnNames) {
			if (!(await hasColumn(prisma, tableName, columnName))) {
				return true;
			}
		}
	}
	return false;
};

const ensureMigrationMetadataSchema = async (prisma) => {
	await prisma.$executeRawUnsafe(`
		CREATE TABLE IF NOT EXISTS "${SCHEMA_MIGRATIONS_TABLE}" (
			"id" INTEGER PRIMARY KEY AUTOINCREMENT,
			"version" INTEGER NOT NULL,
			"name" TEXT NOT NULL,
			"applied_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
		);
	`);
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "schema_migrations_version_idx" ON "${SCHEMA_MIGRATIONS_TABLE}"("version");`,
	);
	await prisma.$executeRawUnsafe(`
		CREATE TABLE IF NOT EXISTS "${MIGRATION_REPORTS_TABLE}" (
			"id" INTEGER PRIMARY KEY AUTOINCREMENT,
			"started_at" DATETIME NOT NULL,
			"finished_at" DATETIME,
			"from_version" INTEGER,
			"to_version" INTEGER,
			"backup_path" TEXT,
			"summary_json" TEXT NOT NULL,
			"warnings_json" TEXT NOT NULL DEFAULT '[]',
			"errors_json" TEXT NOT NULL DEFAULT '[]'
		);
	`);
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "migration_reports_started_at_idx" ON "${MIGRATION_REPORTS_TABLE}"("started_at");`,
	);
};

const ensureRepairManualPartSchema = async (prisma) => {
	await prisma.$executeRawUnsafe(`
		CREATE TABLE IF NOT EXISTS "RepairJobPart" (
			"id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
			"repairJobId" INTEGER NOT NULL,
			"inventoryItemId" INTEGER,
			"partName" TEXT,
			"quantity" INTEGER NOT NULL,
			"unitCost" REAL NOT NULL DEFAULT 0,
			"inventoryCost" REAL NOT NULL DEFAULT 0,
			"createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY ("repairJobId") REFERENCES "RepairJob"("id") ON DELETE CASCADE,
			FOREIGN KEY ("inventoryItemId") REFERENCES "InventoryItem"("id") ON DELETE SET NULL
		);
	`);
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "RepairJobPart_repairJobId_idx" ON "RepairJobPart"("repairJobId");`,
	);
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "RepairJobPart_inventoryItemId_idx" ON "RepairJobPart"("inventoryItemId");`,
	);

	const hasPartName = await hasColumn(prisma, "RepairJobPart", "partName");
	const hasInventoryCost = await hasColumn(
		prisma,
		"RepairJobPart",
		"inventoryCost",
	);
	const inventoryItemColumn = await getColumnInfo(
		prisma,
		"RepairJobPart",
		"inventoryItemId",
	);
	const inventoryAllowsNull = toNumber(inventoryItemColumn?.notnull, 0) === 0;
	if (hasPartName && hasInventoryCost && inventoryAllowsNull) {
		return;
	}

	await prisma.$executeRawUnsafe(`DROP TABLE IF EXISTS "RepairJobPart_new";`);
	await prisma.$executeRawUnsafe(`
		CREATE TABLE "RepairJobPart_new" (
			"id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
			"repairJobId" INTEGER NOT NULL,
			"inventoryItemId" INTEGER,
			"partName" TEXT,
			"quantity" INTEGER NOT NULL,
			"unitCost" REAL NOT NULL DEFAULT 0,
			"inventoryCost" REAL NOT NULL DEFAULT 0,
			"createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY ("repairJobId") REFERENCES "RepairJob"("id") ON DELETE CASCADE,
			FOREIGN KEY ("inventoryItemId") REFERENCES "InventoryItem"("id") ON DELETE SET NULL
		);
	`);
	const partNameSel = hasPartName ? `"partName"` : `NULL`;
	const invCostSel = hasInventoryCost ? `"inventoryCost"` : `0`;
	await prisma.$executeRawUnsafe(`
		INSERT INTO "RepairJobPart_new" (
			"id",
			"repairJobId",
			"inventoryItemId",
			"partName",
			"quantity",
			"unitCost",
			"inventoryCost",
			"createdAt"
		)
		SELECT
			"id",
			"repairJobId",
			"inventoryItemId",
			${partNameSel},
			"quantity",
			"unitCost",
			${invCostSel},
			"createdAt"
		FROM "RepairJobPart";
	`);
	await prisma.$executeRawUnsafe(`DROP TABLE "RepairJobPart";`);
	await prisma.$executeRawUnsafe(
		`ALTER TABLE "RepairJobPart_new" RENAME TO "RepairJobPart";`,
	);
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "RepairJobPart_repairJobId_idx" ON "RepairJobPart"("repairJobId");`,
	);
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "RepairJobPart_inventoryItemId_idx" ON "RepairJobPart"("inventoryItemId");`,
	);
};

const ensureRepairServiceSchema = async (prisma) => {
	await prisma.$executeRawUnsafe(`
		CREATE TABLE IF NOT EXISTS "RepairServiceCatalog" (
			"id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
			"name" TEXT NOT NULL,
			"defaultPrice" DECIMAL NOT NULL DEFAULT 0,
			"defaultInternalCost" DECIMAL NOT NULL DEFAULT 0,
			"description" TEXT,
			"isActive" BOOLEAN NOT NULL DEFAULT true,
			"sortOrder" INTEGER NOT NULL DEFAULT 0,
			"createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
			"updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
		);
	`);
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "RepairServiceCatalog_name_idx" ON "RepairServiceCatalog"("name");`,
	);
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "RepairServiceCatalog_isActive_idx" ON "RepairServiceCatalog"("isActive");`,
	);
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "RepairServiceCatalog_sortOrder_idx" ON "RepairServiceCatalog"("sortOrder");`,
	);
	await prisma.$executeRawUnsafe(`
		CREATE TABLE IF NOT EXISTS "RepairJobService" (
			"id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
			"repairJobId" INTEGER NOT NULL,
			"serviceCatalogId" INTEGER,
			"name" TEXT NOT NULL,
			"quantity" DECIMAL NOT NULL DEFAULT 1,
			"unitPrice" DECIMAL NOT NULL DEFAULT 0,
			"internalCost" DECIMAL NOT NULL DEFAULT 0,
			"notes" TEXT,
			"technicianId" INTEGER,
			"createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
			"updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY ("repairJobId") REFERENCES "RepairJob"("id") ON DELETE CASCADE,
			FOREIGN KEY ("serviceCatalogId") REFERENCES "RepairServiceCatalog"("id") ON DELETE SET NULL,
			FOREIGN KEY ("technicianId") REFERENCES "Technician"("id") ON DELETE SET NULL
		);
	`);
	if (!(await hasColumn(prisma, "RepairJobService", "serviceCatalogId"))) {
		await prisma.$executeRawUnsafe(
			`ALTER TABLE "RepairJobService" ADD COLUMN "serviceCatalogId" INTEGER;`,
		);
	}

	const repairServiceCatalogColumns = await prisma.$queryRawUnsafe(
		`PRAGMA table_info("RepairServiceCatalog");`,
	);
	const repairJobServiceColumns = await prisma.$queryRawUnsafe(
		`PRAGMA table_info("RepairJobService");`,
	);
	const catalogDefaultPriceType = normalizeText(
		repairServiceCatalogColumns.find((column) => column?.name === "defaultPrice")
			?.type,
	).toUpperCase();
	const catalogDefaultInternalCostType = normalizeText(
		repairServiceCatalogColumns.find(
			(column) => column?.name === "defaultInternalCost",
		)?.type,
	).toUpperCase();
	const catalogIsActiveType = normalizeText(
		repairServiceCatalogColumns.find((column) => column?.name === "isActive")
			?.type,
	).toUpperCase();
	const jobServiceQuantityType = normalizeText(
		repairJobServiceColumns.find((column) => column?.name === "quantity")?.type,
	).toUpperCase();
	const jobServiceUnitPriceType = normalizeText(
		repairJobServiceColumns.find((column) => column?.name === "unitPrice")?.type,
	).toUpperCase();
	const jobServiceInternalCostType = normalizeText(
		repairJobServiceColumns.find((column) => column?.name === "internalCost")
			?.type,
	).toUpperCase();

	const shouldRebuildRepairServiceCatalog =
		catalogDefaultPriceType === "REAL" ||
		catalogDefaultInternalCostType === "REAL" ||
		catalogIsActiveType === "INTEGER";
	const shouldRebuildRepairJobService =
		jobServiceQuantityType === "REAL" ||
		jobServiceUnitPriceType === "REAL" ||
		jobServiceInternalCostType === "REAL";

	if (shouldRebuildRepairServiceCatalog || shouldRebuildRepairJobService) {
		await prisma.$executeRawUnsafe(`PRAGMA foreign_keys = OFF;`);
		try {
			if (shouldRebuildRepairServiceCatalog) {
				await prisma.$executeRawUnsafe(
					`DROP TABLE IF EXISTS "RepairServiceCatalog_new";`,
				);
				await prisma.$executeRawUnsafe(`
					CREATE TABLE "RepairServiceCatalog_new" (
						"id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
						"name" TEXT NOT NULL,
						"defaultPrice" DECIMAL NOT NULL DEFAULT 0,
						"defaultInternalCost" DECIMAL NOT NULL DEFAULT 0,
						"description" TEXT,
						"isActive" BOOLEAN NOT NULL DEFAULT true,
						"sortOrder" INTEGER NOT NULL DEFAULT 0,
						"createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
						"updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
					);
				`);
				await prisma.$executeRawUnsafe(`
					INSERT INTO "RepairServiceCatalog_new" (
						"id",
						"name",
						"defaultPrice",
						"defaultInternalCost",
						"description",
						"isActive",
						"sortOrder",
						"createdAt",
						"updatedAt"
					)
					SELECT
						"id",
						"name",
						COALESCE("defaultPrice", 0),
						COALESCE("defaultInternalCost", 0),
						"description",
						CASE WHEN COALESCE("isActive", 0) = 0 THEN 0 ELSE 1 END,
						COALESCE("sortOrder", 0),
						COALESCE("createdAt", CURRENT_TIMESTAMP),
						COALESCE("updatedAt", CURRENT_TIMESTAMP)
					FROM "RepairServiceCatalog";
				`);
				await prisma.$executeRawUnsafe(`DROP TABLE "RepairServiceCatalog";`);
				await prisma.$executeRawUnsafe(
					`ALTER TABLE "RepairServiceCatalog_new" RENAME TO "RepairServiceCatalog";`,
				);
			}

			if (shouldRebuildRepairJobService) {
				await prisma.$executeRawUnsafe(
					`DROP TABLE IF EXISTS "RepairJobService_new";`,
				);
				await prisma.$executeRawUnsafe(`
					CREATE TABLE "RepairJobService_new" (
						"id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
						"repairJobId" INTEGER NOT NULL,
						"serviceCatalogId" INTEGER,
						"name" TEXT NOT NULL,
						"quantity" DECIMAL NOT NULL DEFAULT 1,
						"unitPrice" DECIMAL NOT NULL DEFAULT 0,
						"internalCost" DECIMAL NOT NULL DEFAULT 0,
						"notes" TEXT,
						"technicianId" INTEGER,
						"createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
						"updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
						FOREIGN KEY ("repairJobId") REFERENCES "RepairJob"("id") ON DELETE CASCADE,
						FOREIGN KEY ("serviceCatalogId") REFERENCES "RepairServiceCatalog"("id") ON DELETE SET NULL,
						FOREIGN KEY ("technicianId") REFERENCES "Technician"("id") ON DELETE SET NULL
					);
				`);
				await prisma.$executeRawUnsafe(`
					INSERT INTO "RepairJobService_new" (
						"id",
						"repairJobId",
						"serviceCatalogId",
						"name",
						"quantity",
						"unitPrice",
						"internalCost",
						"notes",
						"technicianId",
						"createdAt",
						"updatedAt"
					)
					SELECT
						"id",
						"repairJobId",
						"serviceCatalogId",
						"name",
						COALESCE("quantity", 1),
						COALESCE("unitPrice", 0),
						COALESCE("internalCost", 0),
						"notes",
						"technicianId",
						COALESCE("createdAt", CURRENT_TIMESTAMP),
						COALESCE("updatedAt", CURRENT_TIMESTAMP)
					FROM "RepairJobService";
				`);
				await prisma.$executeRawUnsafe(`DROP TABLE "RepairJobService";`);
				await prisma.$executeRawUnsafe(
					`ALTER TABLE "RepairJobService_new" RENAME TO "RepairJobService";`,
				);
			}
		} finally {
			await prisma.$executeRawUnsafe(`PRAGMA foreign_keys = ON;`);
		}
	}

	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "RepairJobService_repairJobId_idx" ON "RepairJobService"("repairJobId");`,
	);
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "RepairJobService_serviceCatalogId_idx" ON "RepairJobService"("serviceCatalogId");`,
	);
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "RepairJobService_technicianId_idx" ON "RepairJobService"("technicianId");`,
	);
	const catalogCountRows = await prisma.$queryRawUnsafe(
		`SELECT COUNT(*) as total FROM "RepairServiceCatalog";`,
	);
	if (toNumber(catalogCountRows?.[0]?.total, 0) < 1) {
		const defaults = [
			["تنظيف بوردة", 250, 0, "تنظيف وفحص بوردة الجهاز", 10],
			["سوفت وير", 150, 0, "تثبيت أو معالجة نظام التشغيل", 20],
			["فك وتركيب", 100, 0, "فك وتركيب الجهاز", 30],
			["لحام", 200, 0, "خدمة لحام أو إعادة تثبيت", 40],
			["فحص", 100, 0, "قياس وفحص فني", 50],
			["تغيير سوكت", 250, 0, "خدمة تغيير سوكت بدون قطعة مخزنية", 60],
			["شحن خارجي", 100, 0, "شحن بطارية خارجي", 70],
		];
		for (const [name, price, internalCost, description, sortOrder] of defaults) {
			await prisma.$executeRawUnsafe(
				`INSERT INTO "RepairServiceCatalog"
				 ("name", "defaultPrice", "defaultInternalCost", "description", "isActive", "sortOrder", "createdAt", "updatedAt")
				 VALUES (?, ?, ?, ?, 1, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
				name,
				price,
				internalCost,
				description,
				sortOrder,
			);
		}
	}
};

const ensureAuditLogSchema = async (prisma) => {
	await prisma.$executeRawUnsafe(`
		CREATE TABLE IF NOT EXISTS "audit_logs" (
			"id" INTEGER PRIMARY KEY AUTOINCREMENT,
			"timestamp" TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
			"user_id" INTEGER NOT NULL,
			"user_name" TEXT NOT NULL,
			"user_role" TEXT NOT NULL,
			"action" TEXT NOT NULL,
			"module" TEXT NOT NULL,
			"entity_type" TEXT,
			"entity_id" INTEGER,
			"entity_label" TEXT,
			"old_value" TEXT,
			"new_value" TEXT,
			"details" TEXT,
			"ip_address" TEXT,
			"session_id" TEXT,
			"prev_hash" TEXT,
			"entry_hash" TEXT
		);
	`);
	if (!(await hasColumn(prisma, "audit_logs", "prev_hash"))) {
		await prisma.$executeRawUnsafe(
			`ALTER TABLE "audit_logs" ADD COLUMN "prev_hash" TEXT;`,
		);
	}
	if (!(await hasColumn(prisma, "audit_logs", "entry_hash"))) {
		await prisma.$executeRawUnsafe(
			`ALTER TABLE "audit_logs" ADD COLUMN "entry_hash" TEXT;`,
		);
	}
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "audit_logs_timestamp_idx" ON "audit_logs"("timestamp");`,
	);
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "audit_logs_user_id_idx" ON "audit_logs"("user_id");`,
	);
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "audit_logs_module_idx" ON "audit_logs"("module");`,
	);
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "audit_logs_action_idx" ON "audit_logs"("action");`,
	);
	await prisma.$executeRawUnsafe(
		`CREATE UNIQUE INDEX IF NOT EXISTS "audit_logs_entry_hash_key" ON "audit_logs"("entry_hash");`,
	);
};

const ensureSoftDeleteSchema = async (prisma) => {
	for (const tableName of SOFT_DELETE_MODEL_TABLES) {
		if (!(await hasColumn(prisma, tableName, "deletedAt"))) {
			await prisma.$executeRawUnsafe(
				`ALTER TABLE "${tableName}" ADD COLUMN "deletedAt" DATETIME;`,
			);
		}
		await prisma.$executeRawUnsafe(
			`CREATE INDEX IF NOT EXISTS "${tableName}_deletedAt_idx" ON "${tableName}"("deletedAt");`,
		);
	}
};

const ensureAuthSecuritySchema = async (prisma) => {
	if (!(await hasColumn(prisma, "AppUser", "failedLoginAttempts"))) {
		await prisma.$executeRawUnsafe(
			`ALTER TABLE "AppUser" ADD COLUMN "failedLoginAttempts" INTEGER NOT NULL DEFAULT 0;`,
		);
	}
	if (!(await hasColumn(prisma, "AppUser", "lockedUntil"))) {
		await prisma.$executeRawUnsafe(
			`ALTER TABLE "AppUser" ADD COLUMN "lockedUntil" DATETIME;`,
		);
	}
};

const mapAuditLogRow = (row) => {
	const oldValue = parseAuditJsonText(row?.old_value);
	const newValue = parseAuditJsonText(row?.new_value);
	return {
		id: toNumber(row?.id, 0),
		timestamp: row?.timestamp,
		userId: toNumber(row?.user_id, SYSTEM_AUDIT_USER_ID),
		userName: row?.user_name || SYSTEM_AUDIT_USER_NAME,
		userRole: row?.user_role || SYSTEM_AUDIT_USER_ROLE,
		action: row?.action || "UNKNOWN_ACTION",
		module: row?.module || "SYSTEM",
		entityType: row?.entity_type || null,
		entityId: row?.entity_id == null ? null : toNumber(row?.entity_id, 0),
		entityLabel: row?.entity_label || null,
		oldValue,
		newValue,
		oldValueText: row?.old_value || null,
		newValueText: row?.new_value || null,
		details: row?.details || null,
		ipAddress: row?.ip_address || null,
		sessionId: row?.session_id || null,
		prevHash: row?.prev_hash || null,
		entryHash: row?.entry_hash || null,
		isSuspicious: isSuspiciousAuditEntry(row),
	};
};

const mapRefundRecordRow = (row = {}) => ({
	id: toNumber(row.id, 0),
	refundNumber: row.refundNumber || row.refund_number || "",
	sourceType:
		normalizeText(row.sourceType || row.source_type).toUpperCase() || "SALE",
	saleId:
		row.saleId === null || row.sale_id === null
			? null
			: toNumber(row.saleId ?? row.sale_id, 0) || null,
	repairJobId:
		row.repairJobId === null || row.repair_job_id === null
			? null
			: toNumber(row.repairJobId ?? row.repair_job_id, 0) || null,
	invoiceId:
		row.invoiceId === null || row.invoice_id === null
			? null
			: toNumber(row.invoiceId ?? row.invoice_id, 0) || null,
	customerId:
		row.customerId === null || row.customer_id === null
			? null
			: toNumber(row.customerId ?? row.customer_id, 0) || null,
	amount: toNumber(row.amount, 0),
	reason: asNullableText(row.reason),
	paymentMethod: asNullableText(row.paymentMethod || row.payment_method),
	oldAmountPaid:
		row.oldAmountPaid === null || row.old_amount_paid === null
			? null
			: toNumber(row.oldAmountPaid ?? row.old_amount_paid, 0),
	newAmountPaid:
		row.newAmountPaid === null || row.new_amount_paid === null
			? null
			: toNumber(row.newAmountPaid ?? row.new_amount_paid, 0),
	oldAmountDue:
		row.oldAmountDue === null || row.old_amount_due === null
			? null
			: toNumber(row.oldAmountDue ?? row.old_amount_due, 0),
	newAmountDue:
		row.newAmountDue === null || row.new_amount_due === null
			? null
			: toNumber(row.newAmountDue ?? row.new_amount_due, 0),
	oldStatus: asNullableText(row.oldStatus || row.old_status),
	newStatus: asNullableText(row.newStatus || row.new_status),
	refundedByUserId:
		row.refundedByUserId === null || row.refunded_by_user_id === null
			? null
			: toNumber(row.refundedByUserId ?? row.refunded_by_user_id, 0) || null,
	refundedByName: asNullableText(row.refundedByName || row.refunded_by_name),
	refundedByRole: asNullableText(row.refundedByRole || row.refunded_by_role),
	metadata: parseJsonOr(row.metadataJson || row.metadata_json, null),
	customerName: asNullableText(row.customerName || row.customer_name),
	customerPhone: asNullableText(row.customerPhone || row.customer_phone),
	invoiceNumber: asNullableText(row.invoiceNumber || row.invoice_number),
	saleNumber: asNullableText(row.saleNumber || row.sale_number),
	ticketNumber: asNullableText(row.ticketNumber || row.ticket_number),
	createdAt: row.createdAt || row.created_at || null,
});

const resolveAuditUser = (payload = {}) => {
	const context = getAuditContext();
	const contextUser = context?.user || {};
	return asAuditUserPayload({
		id:
			payload.userId ??
			contextUser.id ??
			context.actorUserId ??
			SYSTEM_AUDIT_USER_ID,
		userName:
			payload.userName ??
			contextUser.displayName ??
			contextUser.username ??
			context.actorUsername ??
			SYSTEM_AUDIT_USER_NAME,
		userRole:
			payload.userRole ??
			contextUser.role ??
			context.actorRole ??
			SYSTEM_AUDIT_USER_ROLE,
	});
};

const writeAuditLog = async (prisma, payload = {}) => {
	const action = normalizeText(payload.action).toUpperCase();
	const moduleName = normalizeText(payload.module);
	if (!action || !moduleName) {
		return null;
	}

	const now = new Date();
	const timestamp = toSqliteLocalTimestamp(now);
	const context = getAuditContext();
	const auditUser = resolveAuditUser(payload);
	const sessionId = asNullableText(
		payload.sessionId ?? context.sessionId ?? context.currentSessionId,
	);
	const ipAddress = asNullableText(
		payload.ipAddress ?? context.ipAddress ?? getMachineAuditAddress(),
	);
	const entityType = asNullableText(payload.entityType);
	const entityLabel = asNullableText(payload.entityLabel);
	const entityId =
		payload.entityId === null || payload.entityId === undefined
			? null
			: toNumber(payload.entityId, 0);
	const oldValue = toAuditJsonText(payload.oldValue);
	const newValue = toAuditJsonText(payload.newValue);
	const details = withFlaggedAuditDetails(
		payload.details,
		Boolean(payload.isSuspicious),
	);
	const latestRows = await prisma.$queryRawUnsafe(
		`SELECT "entry_hash" as entry_hash
		 FROM "audit_logs"
		 ORDER BY id DESC
		 LIMIT 1;`,
	);
	const prevHash = asNullableText(latestRows?.[0]?.entry_hash);
	const hashPayload = JSON.stringify({
		timestamp,
		userId: auditUser.userId,
		userName: auditUser.userName,
		userRole: auditUser.userRole,
		action,
		moduleName,
		entityType,
		entityId,
		entityLabel,
		oldValue,
		newValue,
		details,
		ipAddress,
		sessionId,
	});
	const entryHash = crypto
		.createHash("sha256")
		.update(`${AUDIT_HASH_VERSION}|${prevHash || ""}|${hashPayload}`)
		.digest("hex");

	await prisma.$executeRawUnsafe(
		`INSERT INTO "audit_logs" (
			"timestamp",
			"user_id",
			"user_name",
			"user_role",
			"action",
			"module",
			"entity_type",
			"entity_id",
			"entity_label",
			"old_value",
			"new_value",
			"details",
			"ip_address",
			"session_id",
			"prev_hash",
			"entry_hash"
		) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
		timestamp,
		toNumber(auditUser.userId, SYSTEM_AUDIT_USER_ID),
		auditUser.userName,
		auditUser.userRole,
		action,
		moduleName,
		entityType,
		entityId,
		entityLabel,
		oldValue,
		newValue,
		details,
		ipAddress,
		sessionId,
		prevHash,
		entryHash,
	);
	return entryHash;
};

const safeWriteAuditLog = async (prisma, payload = {}) => {
	try {
		return await writeAuditLog(prisma, payload);
	} catch (error) {
		console.error("Audit log write failed:", error);
		return null;
	}
};

export const logAuditAction = async (payload = {}) => {
	const prisma = await getPrismaClient();
	await safeWriteAuditLog(prisma, payload);
	return { ok: true };
};

const ensurePosEnhancementSchema = async (prisma) => {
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
	if (!(await hasColumn(prisma, "ParkedSale", "archivedAt"))) {
		await prisma.$executeRawUnsafe(
			`ALTER TABLE "ParkedSale" ADD COLUMN "archivedAt" DATETIME;`,
		);
	}
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "ParkedSale_archivedAt_idx" ON "ParkedSale"("archivedAt");`,
	);

	await prisma.$executeRawUnsafe(`
		CREATE TABLE IF NOT EXISTS "PurchaseOrder" (
			"id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
			"poNumber" TEXT NOT NULL,
			"supplierId" INTEGER NOT NULL,
			"status" TEXT NOT NULL DEFAULT 'PENDING',
			"notes" TEXT,
			"amountPaid" REAL NOT NULL DEFAULT 0,
			"paymentStatus" TEXT NOT NULL DEFAULT 'UNPAID',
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
			"sellPrice" REAL,
			"priceChangeReason" TEXT,
			"priceChangeType" TEXT,
			"createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY ("purchaseOrderId") REFERENCES "PurchaseOrder"("id") ON DELETE CASCADE,
			FOREIGN KEY ("inventoryItemId") REFERENCES "InventoryItem"("id") ON DELETE RESTRICT
		);
	`);
	if (!(await hasColumn(prisma, "PurchaseOrderItem", "sellPrice"))) {
		await prisma.$executeRawUnsafe(
			`ALTER TABLE "PurchaseOrderItem" ADD COLUMN "sellPrice" REAL;`,
		);
	}
	if (!(await hasColumn(prisma, "PurchaseOrderItem", "priceChangeReason"))) {
		await prisma.$executeRawUnsafe(
			`ALTER TABLE "PurchaseOrderItem" ADD COLUMN "priceChangeReason" TEXT;`,
		);
	}
	if (!(await hasColumn(prisma, "PurchaseOrderItem", "priceChangeType"))) {
		await prisma.$executeRawUnsafe(
			`ALTER TABLE "PurchaseOrderItem" ADD COLUMN "priceChangeType" TEXT;`,
		);
	}
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "PurchaseOrderItem_purchaseOrderId_idx" ON "PurchaseOrderItem"("purchaseOrderId");`,
	);
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "PurchaseOrderItem_inventoryItemId_idx" ON "PurchaseOrderItem"("inventoryItemId");`,
	);

	if (!(await hasColumn(prisma, "Sale", "cashierName"))) {
		await prisma.$executeRawUnsafe(
			`ALTER TABLE "Sale" ADD COLUMN "cashierName" TEXT;`,
		);
	}
};

const ensureFinancialReportingSchema = async (prisma) => {
	await prisma.$executeRawUnsafe(`
		CREATE TABLE IF NOT EXISTS "financial_periods" (
			"id" INTEGER PRIMARY KEY AUTOINCREMENT,
			"name" TEXT,
			"period_type" TEXT,
			"start_date" TEXT NOT NULL,
			"end_date" TEXT NOT NULL,
			"is_closed" INTEGER DEFAULT 0,
			"closed_by" INTEGER,
			"closed_at" TEXT,
			"opening_cash" REAL DEFAULT 0,
			"notes" TEXT
		);
	`);
	await prisma.$executeRawUnsafe(`
		CREATE TABLE IF NOT EXISTS "cash_register_sessions" (
			"id" INTEGER PRIMARY KEY AUTOINCREMENT,
			"opened_by" INTEGER NOT NULL,
			"opened_at" TEXT NOT NULL,
			"closed_by" INTEGER,
			"closed_at" TEXT,
			"opening_float" REAL NOT NULL,
			"expected_cash" REAL,
			"actual_cash" REAL,
			"cash_difference" REAL,
			"total_cash_sales" REAL DEFAULT 0,
			"total_card_sales" REAL DEFAULT 0,
			"total_mobile_sales" REAL DEFAULT 0,
			"total_refunds" REAL DEFAULT 0,
			"notes" TEXT,
			"status" TEXT DEFAULT 'open'
		);
	`);
	await prisma.$executeRawUnsafe(`
		CREATE TABLE IF NOT EXISTS "dashboard_status_snapshots" (
			"day" TEXT PRIMARY KEY,
			"cash_position" REAL NOT NULL DEFAULT 0,
			"outstanding_repair_value" REAL NOT NULL DEFAULT 0,
			"low_stock_count" INTEGER NOT NULL DEFAULT 0,
			"low_stock_value_at_risk" REAL NOT NULL DEFAULT 0,
			"created_at" TEXT DEFAULT (datetime('now','localtime')),
			"updated_at" TEXT DEFAULT (datetime('now','localtime'))
		);
	`);

	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "financial_periods_start_date_idx" ON "financial_periods"("start_date");`,
	);
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "financial_periods_period_type_idx" ON "financial_periods"("period_type");`,
	);
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "cash_register_sessions_opened_at_idx" ON "cash_register_sessions"("opened_at");`,
	);
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "cash_register_sessions_status_idx" ON "cash_register_sessions"("status");`,
	);
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "tax_records_period_idx" ON "tax_records"("period");`,
	);
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "tax_records_sale_id_idx" ON "tax_records"("sale_id");`,
	);
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "dashboard_status_snapshots_day_idx" ON "dashboard_status_snapshots"("day");`,
	);

	if (!(await hasColumn(prisma, "PurchaseOrder", "is_paid"))) {
		await prisma.$executeRawUnsafe(
			`ALTER TABLE "PurchaseOrder" ADD COLUMN "is_paid" INTEGER NOT NULL DEFAULT 1;`,
		);
	}
	if (!(await hasColumn(prisma, "PurchaseOrder", "paid_at"))) {
		await prisma.$executeRawUnsafe(
			`ALTER TABLE "PurchaseOrder" ADD COLUMN "paid_at" DATETIME;`,
		);
	}
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "PurchaseOrder_is_paid_idx" ON "PurchaseOrder"("is_paid");`,
	);
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "PurchaseOrder_paid_at_idx" ON "PurchaseOrder"("paid_at");`,
	);

	if (!(await hasColumn(prisma, "PurchaseOrder", "amountPaid"))) {
		await prisma.$executeRawUnsafe(
			`ALTER TABLE "PurchaseOrder" ADD COLUMN "amountPaid" REAL NOT NULL DEFAULT 0;`,
		);
	}
	if (!(await hasColumn(prisma, "PurchaseOrder", "paymentStatus"))) {
		await prisma.$executeRawUnsafe(
			`ALTER TABLE "PurchaseOrder" ADD COLUMN "paymentStatus" TEXT NOT NULL DEFAULT 'UNPAID';`,
		);
	}
};

const ensureElectronicServicesSchema = async (prisma) => {
	await prisma.$executeRawUnsafe(`
		CREATE TABLE IF NOT EXISTS "ElectronicServiceProviders" (
			"id" INTEGER PRIMARY KEY AUTOINCREMENT,
			"name" TEXT NOT NULL,
			"type" TEXT NOT NULL DEFAULT 'provider',
			"currentBalance" DECIMAL NOT NULL DEFAULT 0,
			"openingBalance" DECIMAL NOT NULL DEFAULT 0,
			"creditLimit" DECIMAL NOT NULL DEFAULT 0,
			"payableBalance" DECIMAL NOT NULL DEFAULT 0,
			"allowNegativeBalance" BOOLEAN NOT NULL DEFAULT false,
			"isActive" BOOLEAN NOT NULL DEFAULT true,
			"notes" TEXT,
			"createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
			"updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
		);
	`);
	await prisma.$executeRawUnsafe(`
		CREATE TABLE IF NOT EXISTS "ElectronicServiceCatalog" (
			"id" INTEGER PRIMARY KEY AUTOINCREMENT,
			"providerId" INTEGER NOT NULL,
			"name" TEXT NOT NULL,
			"category" TEXT NOT NULL,
			"operationType" TEXT NOT NULL,
			"feeType" TEXT NOT NULL DEFAULT 'fixed',
			"feeValue" DECIMAL NOT NULL DEFAULT 0,
			"tiersJson" TEXT,
			"affectsProviderBalance" BOOLEAN NOT NULL DEFAULT true,
			"providerBalanceDirection" TEXT NOT NULL DEFAULT 'decrease',
			"cashDirection" TEXT NOT NULL DEFAULT 'increase',
			"isActive" BOOLEAN NOT NULL DEFAULT true,
			"sortOrder" INTEGER NOT NULL DEFAULT 0,
			"notes" TEXT,
			"createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
			"updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY ("providerId") REFERENCES "ElectronicServiceProviders"("id") ON DELETE CASCADE
		);
	`);
	await prisma.$executeRawUnsafe(`
		CREATE TABLE IF NOT EXISTS "ElectronicServiceTransactions" (
			"id" INTEGER PRIMARY KEY AUTOINCREMENT,
			"providerId" INTEGER NOT NULL,
			"serviceId" INTEGER NOT NULL,
			"amount" DECIMAL NOT NULL DEFAULT 0,
			"serviceFee" DECIMAL NOT NULL DEFAULT 0,
			"totalCollected" DECIMAL NOT NULL DEFAULT 0,
			"providerBalanceBefore" DECIMAL NOT NULL DEFAULT 0,
			"providerBalanceAfter" DECIMAL NOT NULL DEFAULT 0,
			"cashAmount" DECIMAL NOT NULL DEFAULT 0,
			"profitAmount" DECIMAL NOT NULL DEFAULT 0,
			"customerPhone" TEXT,
			"customerName" TEXT,
			"referenceNumber" TEXT,
			"paymentMethod" TEXT NOT NULL DEFAULT 'CASH',
			"status" TEXT NOT NULL DEFAULT 'completed',
			"employeeId" INTEGER,
			"employeeName" TEXT,
			"reversedTransactionId" INTEGER,
			"cancelledAt" DATETIME,
			"cancelledByUserId" INTEGER,
			"cancellationReason" TEXT,
			"notes" TEXT,
			"createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
			"updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY ("providerId") REFERENCES "ElectronicServiceProviders"("id") ON DELETE RESTRICT,
			FOREIGN KEY ("serviceId") REFERENCES "ElectronicServiceCatalog"("id") ON DELETE RESTRICT
		);
	`);
	await prisma.$executeRawUnsafe(`
		CREATE TABLE IF NOT EXISTS "ElectronicProviderSettlements" (
			"id" INTEGER PRIMARY KEY AUTOINCREMENT,
			"providerId" INTEGER NOT NULL,
			"type" TEXT NOT NULL,
			"amount" DECIMAL NOT NULL DEFAULT 0,
			"cashImpact" DECIMAL NOT NULL DEFAULT 0,
			"debtImpact" DECIMAL NOT NULL DEFAULT 0,
			"balanceBefore" DECIMAL NOT NULL DEFAULT 0,
			"balanceAfter" DECIMAL NOT NULL DEFAULT 0,
			"referenceNumber" TEXT,
			"notes" TEXT,
			"employeeId" INTEGER,
			"employeeName" TEXT,
			"createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY ("providerId") REFERENCES "ElectronicServiceProviders"("id") ON DELETE RESTRICT
		);
	`);
	await prisma.$executeRawUnsafe(`
		CREATE TABLE IF NOT EXISTS "ElectronicCashMovements" (
			"id" INTEGER PRIMARY KEY AUTOINCREMENT,
			"sourceType" TEXT NOT NULL,
			"sourceId" INTEGER NOT NULL,
			"direction" TEXT NOT NULL,
			"amount" DECIMAL NOT NULL DEFAULT 0,
			"profitAmount" DECIMAL NOT NULL DEFAULT 0,
			"paymentMethod" TEXT NOT NULL DEFAULT 'CASH',
			"description" TEXT,
			"employeeId" INTEGER,
			"employeeName" TEXT,
			"createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
		);
	`);

	const indexes = [
		`CREATE INDEX IF NOT EXISTS "ElectronicServiceProviders_name_idx" ON "ElectronicServiceProviders"("name");`,
		`CREATE INDEX IF NOT EXISTS "ElectronicServiceProviders_type_idx" ON "ElectronicServiceProviders"("type");`,
		`CREATE INDEX IF NOT EXISTS "ElectronicServiceProviders_isActive_idx" ON "ElectronicServiceProviders"("isActive");`,
		`CREATE INDEX IF NOT EXISTS "ElectronicServiceCatalog_providerId_idx" ON "ElectronicServiceCatalog"("providerId");`,
		`CREATE INDEX IF NOT EXISTS "ElectronicServiceCatalog_category_idx" ON "ElectronicServiceCatalog"("category");`,
		`CREATE INDEX IF NOT EXISTS "ElectronicServiceCatalog_operationType_idx" ON "ElectronicServiceCatalog"("operationType");`,
		`CREATE INDEX IF NOT EXISTS "ElectronicServiceCatalog_isActive_idx" ON "ElectronicServiceCatalog"("isActive");`,
		`CREATE INDEX IF NOT EXISTS "ElectronicServiceTransactions_providerId_idx" ON "ElectronicServiceTransactions"("providerId");`,
		`CREATE INDEX IF NOT EXISTS "ElectronicServiceTransactions_serviceId_idx" ON "ElectronicServiceTransactions"("serviceId");`,
		`CREATE INDEX IF NOT EXISTS "ElectronicServiceTransactions_status_idx" ON "ElectronicServiceTransactions"("status");`,
		`CREATE INDEX IF NOT EXISTS "ElectronicServiceTransactions_createdAt_idx" ON "ElectronicServiceTransactions"("createdAt");`,
		`CREATE INDEX IF NOT EXISTS "ElectronicProviderSettlements_providerId_idx" ON "ElectronicProviderSettlements"("providerId");`,
		`CREATE INDEX IF NOT EXISTS "ElectronicProviderSettlements_type_idx" ON "ElectronicProviderSettlements"("type");`,
		`CREATE INDEX IF NOT EXISTS "ElectronicProviderSettlements_createdAt_idx" ON "ElectronicProviderSettlements"("createdAt");`,
		`CREATE INDEX IF NOT EXISTS "ElectronicCashMovements_source_idx" ON "ElectronicCashMovements"("sourceType", "sourceId");`,
		`CREATE INDEX IF NOT EXISTS "ElectronicCashMovements_createdAt_idx" ON "ElectronicCashMovements"("createdAt");`,
	];
	for (const sql of indexes) {
		await prisma.$executeRawUnsafe(sql);
	}

	if (!(await hasColumn(prisma, "ElectronicServiceProviders", "payableBalance"))) {
		await prisma.$executeRawUnsafe(
			`ALTER TABLE "ElectronicServiceProviders" ADD COLUMN "payableBalance" DECIMAL NOT NULL DEFAULT 0;`,
		);
	}
	if (!(await hasColumn(prisma, "ElectronicServiceTransactions", "employeeName"))) {
		await prisma.$executeRawUnsafe(
			`ALTER TABLE "ElectronicServiceTransactions" ADD COLUMN "employeeName" TEXT;`,
		);
	}
	if (!(await hasColumn(prisma, "ElectronicProviderSettlements", "debtImpact"))) {
		await prisma.$executeRawUnsafe(
			`ALTER TABLE "ElectronicProviderSettlements" ADD COLUMN "debtImpact" DECIMAL NOT NULL DEFAULT 0;`,
		);
	}
};

const ensureRefundSchema = async (prisma) => {
	await prisma.$executeRawUnsafe(`
		CREATE TABLE IF NOT EXISTS "RefundRecord" (
			"id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
			"refundNumber" TEXT NOT NULL,
			"sourceType" TEXT NOT NULL,
			"saleId" INTEGER,
			"repairJobId" INTEGER,
			"invoiceId" INTEGER,
			"customerId" INTEGER,
			"amount" REAL NOT NULL DEFAULT 0,
			"reason" TEXT,
			"paymentMethod" TEXT,
			"oldAmountPaid" REAL,
			"newAmountPaid" REAL,
			"oldAmountDue" REAL,
			"newAmountDue" REAL,
			"oldStatus" TEXT,
			"newStatus" TEXT,
			"refundedByUserId" INTEGER,
			"refundedByName" TEXT,
			"refundedByRole" TEXT,
			"metadataJson" TEXT,
			"createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY ("saleId") REFERENCES "Sale"("id") ON DELETE SET NULL,
			FOREIGN KEY ("repairJobId") REFERENCES "RepairJob"("id") ON DELETE SET NULL,
			FOREIGN KEY ("invoiceId") REFERENCES "Invoice"("id") ON DELETE SET NULL,
			FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE SET NULL
		);
	`);

	await prisma.$executeRawUnsafe(
		`CREATE UNIQUE INDEX IF NOT EXISTS "RefundRecord_refundNumber_key" ON "RefundRecord"("refundNumber");`,
	);
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "RefundRecord_createdAt_idx" ON "RefundRecord"("createdAt");`,
	);
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "RefundRecord_sourceType_idx" ON "RefundRecord"("sourceType");`,
	);
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "RefundRecord_saleId_idx" ON "RefundRecord"("saleId");`,
	);
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "RefundRecord_repairJobId_idx" ON "RefundRecord"("repairJobId");`,
	);
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "RefundRecord_invoiceId_idx" ON "RefundRecord"("invoiceId");`,
	);
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "RefundRecord_refundedByName_idx" ON "RefundRecord"("refundedByName");`,
	);
};

const ensureRepairReturnSchema = async (prisma) => {
	await prisma.$executeRawUnsafe(`
		CREATE TABLE IF NOT EXISTS "RepairReturn" (
			"id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
			"repairJobId" INTEGER NOT NULL,
			"invoiceId" INTEGER,
			"refundRecordId" INTEGER,
			"returnType" TEXT NOT NULL DEFAULT 'PARTIAL',
			"cashRefundAmount" REAL NOT NULL DEFAULT 0,
			"returnedRevenue" REAL NOT NULL DEFAULT 0,
			"returnedPartsSales" REAL NOT NULL DEFAULT 0,
			"returnedPartsCost" REAL NOT NULL DEFAULT 0,
			"returnedServiceRevenue" REAL NOT NULL DEFAULT 0,
			"returnedServiceCost" REAL NOT NULL DEFAULT 0,
			"returnedLaborAmount" REAL NOT NULL DEFAULT 0,
			"reason" TEXT,
			"createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY ("repairJobId") REFERENCES "RepairJob"("id") ON DELETE CASCADE,
			FOREIGN KEY ("invoiceId") REFERENCES "Invoice"("id") ON DELETE SET NULL,
			FOREIGN KEY ("refundRecordId") REFERENCES "RefundRecord"("id") ON DELETE SET NULL
		);
	`);
	await prisma.$executeRawUnsafe(`
		CREATE TABLE IF NOT EXISTS "RepairPartReturn" (
			"id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
			"repairReturnId" INTEGER NOT NULL,
			"repairJobPartId" INTEGER NOT NULL,
			"repairJobId" INTEGER NOT NULL,
			"invoiceId" INTEGER,
			"inventoryItemId" INTEGER,
			"quantity" INTEGER NOT NULL,
			"unitSalePrice" REAL NOT NULL DEFAULT 0,
			"unitInventoryCost" REAL NOT NULL DEFAULT 0,
			"createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY ("repairReturnId") REFERENCES "RepairReturn"("id") ON DELETE CASCADE,
			FOREIGN KEY ("repairJobPartId") REFERENCES "RepairJobPart"("id") ON DELETE CASCADE,
			FOREIGN KEY ("repairJobId") REFERENCES "RepairJob"("id") ON DELETE CASCADE,
			FOREIGN KEY ("invoiceId") REFERENCES "Invoice"("id") ON DELETE SET NULL,
			FOREIGN KEY ("inventoryItemId") REFERENCES "InventoryItem"("id") ON DELETE SET NULL
		);
	`);
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "RepairReturn_repairJobId_idx" ON "RepairReturn"("repairJobId");`,
	);
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "RepairReturn_invoiceId_idx" ON "RepairReturn"("invoiceId");`,
	);
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "RepairReturn_createdAt_idx" ON "RepairReturn"("createdAt");`,
	);
	for (const [columnName, definition] of Object.entries({
		returnedServiceRevenue: "REAL NOT NULL DEFAULT 0",
		returnedServiceCost: "REAL NOT NULL DEFAULT 0",
	})) {
		if (!(await hasColumn(prisma, "RepairReturn", columnName))) {
			await prisma.$executeRawUnsafe(
				`ALTER TABLE "RepairReturn" ADD COLUMN "${columnName}" ${definition};`,
			);
		}
	}
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "RepairPartReturn_repairJobPartId_idx" ON "RepairPartReturn"("repairJobPartId");`,
	);
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "RepairPartReturn_repairJobId_idx" ON "RepairPartReturn"("repairJobId");`,
	);
};

const ensureReturnAndLedgerSchema = async (prisma) => {
	await prisma.$executeRawUnsafe(`
		CREATE TABLE IF NOT EXISTS "Return" (
			"id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
			"saleId" INTEGER NOT NULL,
			"amountRefunded" REAL NOT NULL DEFAULT 0,
			"reason" TEXT,
			"createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY ("saleId") REFERENCES "Sale"("id") ON DELETE RESTRICT ON UPDATE CASCADE
		);
	`);
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "Return_saleId_idx" ON "Return"("saleId");`,
	);

	await prisma.$executeRawUnsafe(`
		CREATE TABLE IF NOT EXISTS "ReturnItem" (
			"id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
			"returnId" INTEGER NOT NULL,
			"saleItemId" INTEGER NOT NULL,
			"quantity" INTEGER NOT NULL,
			"condition" TEXT NOT NULL DEFAULT 'RESALABLE',
			FOREIGN KEY ("returnId") REFERENCES "Return"("id") ON DELETE CASCADE ON UPDATE CASCADE,
			FOREIGN KEY ("saleItemId") REFERENCES "SaleItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE
		);
	`);
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "ReturnItem_returnId_idx" ON "ReturnItem"("returnId");`,
	);
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "ReturnItem_saleItemId_idx" ON "ReturnItem"("saleItemId");`,
	);

	await prisma.$executeRawUnsafe(`
		CREATE TABLE IF NOT EXISTS "EmployeeLedger" (
			"id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
			"technicianId" INTEGER NOT NULL,
			"repairJobId" INTEGER,
			"amount" REAL NOT NULL DEFAULT 0,
			"type" TEXT NOT NULL,
			"reason" TEXT,
			"createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY ("technicianId") REFERENCES "Technician"("id") ON DELETE CASCADE ON UPDATE CASCADE,
			FOREIGN KEY ("repairJobId") REFERENCES "RepairJob"("id") ON DELETE SET NULL ON UPDATE CASCADE
		);
	`);
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "EmployeeLedger_technicianId_idx" ON "EmployeeLedger"("technicianId");`,
	);
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "EmployeeLedger_repairJobId_idx" ON "EmployeeLedger"("repairJobId");`,
	);

	if (!(await hasColumn(prisma, "SaleItem", "unitCost"))) {
		await prisma.$executeRawUnsafe(
			`ALTER TABLE "SaleItem" ADD COLUMN "unitCost" REAL NOT NULL DEFAULT 0;`,
		);
	}
};

const ensureInventoryAdjustmentSchema = async (prisma) => {
	await prisma.$executeRawUnsafe(`
		CREATE TABLE IF NOT EXISTS "InventoryAdjustment" (
			"id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
			"inventoryItemId" INTEGER NOT NULL,
			"adjustmentType" TEXT NOT NULL,
			"systemQuantityBefore" INTEGER NOT NULL,
			"actualQuantity" INTEGER NOT NULL,
			"differenceQuantity" INTEGER NOT NULL,
			"unitCost" REAL NOT NULL DEFAULT 0,
			"totalCostImpact" REAL NOT NULL DEFAULT 0,
			"reason" TEXT NOT NULL,
			"notes" TEXT,
			"userId" INTEGER,
			"userName" TEXT,
			"createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY ("inventoryItemId") REFERENCES "InventoryItem"("id") ON DELETE RESTRICT
		);
	`);
	await prisma.$executeRawUnsafe(`
		CREATE TABLE IF NOT EXISTS "DamagedStock" (
			"id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
			"inventoryItemId" INTEGER NOT NULL,
			"quantity" INTEGER NOT NULL,
			"unitCost" REAL NOT NULL DEFAULT 0,
			"totalLoss" REAL NOT NULL DEFAULT 0,
			"reason" TEXT NOT NULL,
			"notes" TEXT,
			"userId" INTEGER,
			"userName" TEXT,
			"createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY ("inventoryItemId") REFERENCES "InventoryItem"("id") ON DELETE RESTRICT
		);
	`);

	for (const [columnName, definition] of Object.entries({
		quantityBefore: "INTEGER",
		quantityAfter: "INTEGER",
		unitCost: "REAL NOT NULL DEFAULT 0",
		totalCost: "REAL NOT NULL DEFAULT 0",
		referenceType: "TEXT",
		referenceId: "INTEGER",
		userId: "INTEGER",
		userName: "TEXT",
	})) {
		if (!(await hasColumn(prisma, "StockAdjustmentLog", columnName))) {
			await prisma.$executeRawUnsafe(
				`ALTER TABLE "StockAdjustmentLog" ADD COLUMN "${columnName}" ${definition};`,
			);
		}
	}

	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "InventoryAdjustment_inventoryItemId_idx" ON "InventoryAdjustment"("inventoryItemId");`,
	);
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "InventoryAdjustment_createdAt_idx" ON "InventoryAdjustment"("createdAt");`,
	);
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "InventoryAdjustment_adjustmentType_idx" ON "InventoryAdjustment"("adjustmentType");`,
	);
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "DamagedStock_inventoryItemId_idx" ON "DamagedStock"("inventoryItemId");`,
	);
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "DamagedStock_createdAt_idx" ON "DamagedStock"("createdAt");`,
	);
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "StockAdjustmentLog_reference_idx" ON "StockAdjustmentLog"("referenceType", "referenceId");`,
	);
};

const ensureInventoryCategorySchema = async (prisma) => {
	await prisma.$executeRawUnsafe(`
		CREATE TABLE IF NOT EXISTS "InventoryCategoryOption" (
			"id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
			"name" TEXT NOT NULL,
			"nameKey" TEXT NOT NULL,
			"deletedAt" DATETIME,
			"createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
			"updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
		);
	`);
	await prisma.$executeRawUnsafe(
		`CREATE UNIQUE INDEX IF NOT EXISTS "InventoryCategoryOption_nameKey_key" ON "InventoryCategoryOption"("nameKey");`,
	);
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "InventoryCategoryOption_name_idx" ON "InventoryCategoryOption"("name");`,
	);
	if (!(await hasColumn(prisma, "InventoryCategoryOption", "deletedAt"))) {
		await prisma.$executeRawUnsafe(
			`ALTER TABLE "InventoryCategoryOption" ADD COLUMN "deletedAt" DATETIME;`,
		);
	}
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "InventoryCategoryOption_deletedAt_idx" ON "InventoryCategoryOption"("deletedAt");`,
	);
	await prisma.$executeRawUnsafe(`
		CREATE TABLE IF NOT EXISTS "InventoryItemCategoryLink" (
			"id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
			"inventoryItemId" INTEGER NOT NULL,
			"categoryName" TEXT NOT NULL,
			"createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
			CONSTRAINT "InventoryItemCategoryLink_inventoryItemId_fkey"
				FOREIGN KEY ("inventoryItemId")
				REFERENCES "InventoryItem" ("id")
				ON DELETE CASCADE
				ON UPDATE CASCADE
		);
	`);
	await prisma.$executeRawUnsafe(
		`CREATE UNIQUE INDEX IF NOT EXISTS "InventoryItemCategoryLink_inventoryItemId_categoryName_key" ON "InventoryItemCategoryLink"("inventoryItemId", "categoryName");`,
	);
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "InventoryItemCategoryLink_categoryName_idx" ON "InventoryItemCategoryLink"("categoryName");`,
	);
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "InventoryItem_barcode_idx" ON "InventoryItem"("barcode");`,
	);
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "InventoryItem_updatedAt_idx" ON "InventoryItem"("updatedAt");`,
	);
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "InventoryItem_deletedAt_updatedAt_idx" ON "InventoryItem"("deletedAt", "updatedAt");`,
	);
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "InventoryItem_deletedAt_type_idx" ON "InventoryItem"("deletedAt", "type");`,
	);

	const categoryRows = await prisma.$queryRawUnsafe(
		`SELECT DISTINCT TRIM(COALESCE("category", '')) as name
		 FROM "InventoryItem"
		 WHERE TRIM(COALESCE("category", '')) <> '';`,
	);
	const discoveredCategories = (categoryRows || [])
		.map((row) => normalizeText(row?.name))
		.filter(Boolean);

	const seedCategories = [
		...DEFAULT_INVENTORY_CATEGORIES,
		...discoveredCategories,
	].filter(Boolean);
	const seen = new Set();
	for (const categoryName of seedCategories) {
		const name = normalizeText(categoryName);
		const key = name.toLowerCase();
		if (!name || seen.has(key)) {
			continue;
		}
		seen.add(key);
		await prisma.$executeRawUnsafe(
			`INSERT OR IGNORE INTO "InventoryCategoryOption" ("name", "nameKey", "createdAt", "updatedAt")
			 VALUES (?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);`,
			name,
			key,
		);
	}

	const existingRows = await prisma.$queryRawUnsafe(
		`SELECT id FROM "InventoryCategoryOption" LIMIT 1;`,
	);
	if (!Array.isArray(existingRows) || existingRows.length < 1) {
		for (const categoryName of DEFAULT_INVENTORY_CATEGORIES) {
			await prisma.$executeRawUnsafe(
				`INSERT INTO "InventoryCategoryOption" ("name", "nameKey", "createdAt", "updatedAt")
				 VALUES (?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);`,
				categoryName,
				categoryName.toLowerCase(),
			);
		}
	}
	await prisma.$executeRawUnsafe(
		`INSERT OR IGNORE INTO "InventoryItemCategoryLink" ("inventoryItemId", "categoryName")
		 SELECT i.id, TRIM(COALESCE(i."category", ''))
		 FROM "InventoryItem" i
		 WHERE TRIM(COALESCE(i."category", '')) <> '';`,
	);
};

const ensureExpenseCategorySchema = async (prisma) => {
	await prisma.$executeRawUnsafe(`
		CREATE TABLE IF NOT EXISTS "ExpenseCategoryOption" (
			"id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
			"name" TEXT NOT NULL,
			"nameKey" TEXT NOT NULL,
			"deletedAt" DATETIME,
			"createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
			"updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
		);
	`);
	await prisma.$executeRawUnsafe(
		`CREATE UNIQUE INDEX IF NOT EXISTS "ExpenseCategoryOption_nameKey_key" ON "ExpenseCategoryOption"("nameKey");`,
	);
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "ExpenseCategoryOption_name_idx" ON "ExpenseCategoryOption"("name");`,
	);
	if (!(await hasColumn(prisma, "ExpenseCategoryOption", "deletedAt"))) {
		await prisma.$executeRawUnsafe(
			`ALTER TABLE "ExpenseCategoryOption" ADD COLUMN "deletedAt" DATETIME;`,
		);
	}
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "ExpenseCategoryOption_deletedAt_idx" ON "ExpenseCategoryOption"("deletedAt");`,
	);

	const categoryRows = await prisma.$queryRawUnsafe(
		`SELECT DISTINCT TRIM(COALESCE("category", '')) as name
		 FROM "Expense"
		 WHERE TRIM(COALESCE("category", '')) <> '';`,
	);
	const discoveredCategories = (categoryRows || [])
		.map((row) => normalizeText(row?.name))
		.filter(Boolean);
	const seedCategories = [
		...APP_ENUMS.expenseCategory,
		...discoveredCategories,
	].filter(Boolean);
	const seen = new Set();
	for (const categoryName of seedCategories) {
		const name = normalizeText(categoryName);
		const key = name.toLowerCase();
		if (!name || seen.has(key)) {
			continue;
		}
		seen.add(key);
		await prisma.$executeRawUnsafe(
			`INSERT OR IGNORE INTO "ExpenseCategoryOption" ("name", "nameKey", "createdAt", "updatedAt")
			 VALUES (?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);`,
			name,
			key,
		);
	}

	const existingRows = await prisma.$queryRawUnsafe(
		`SELECT id FROM "ExpenseCategoryOption" LIMIT 1;`,
	);
	if (!Array.isArray(existingRows) || existingRows.length < 1) {
		for (const categoryName of APP_ENUMS.expenseCategory) {
			await prisma.$executeRawUnsafe(
				`INSERT INTO "ExpenseCategoryOption" ("name", "nameKey", "createdAt", "updatedAt")
				 VALUES (?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);`,
				categoryName,
				categoryName.toLowerCase(),
			);
		}
	}
};

const ensureWhatsAppSchema = async (prisma) => {
	if (!(await hasColumn(prisma, "Customer", "whatsappOptIn"))) {
		await prisma.$executeRawUnsafe(
			`ALTER TABLE "Customer" ADD COLUMN "whatsappOptIn" BOOLEAN NOT NULL DEFAULT false;`,
		);
	}
	if (!(await hasColumn(prisma, "Customer", "whatsappNumber"))) {
		await prisma.$executeRawUnsafe(
			`ALTER TABLE "Customer" ADD COLUMN "whatsappNumber" TEXT;`,
		);
	}
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "Customer_whatsappOptIn_idx" ON "Customer"("whatsappOptIn");`,
	);
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "Customer_whatsappNumber_idx" ON "Customer"("whatsappNumber");`,
	);

	if (!(await hasColumn(prisma, "AppSetting", "whatsappEnabled"))) {
		await prisma.$executeRawUnsafe(
			`ALTER TABLE "AppSetting" ADD COLUMN "whatsappEnabled" BOOLEAN NOT NULL DEFAULT false;`,
		);
	}
	if (
		!(await hasColumn(prisma, "AppSetting", "whatsappAutoSendStatusUpdates"))
	) {
		await prisma.$executeRawUnsafe(
			`ALTER TABLE "AppSetting" ADD COLUMN "whatsappAutoSendStatusUpdates" BOOLEAN NOT NULL DEFAULT true;`,
		);
	}
	if (!(await hasColumn(prisma, "AppSetting", "whatsappSendOnlyOptedIn"))) {
		await prisma.$executeRawUnsafe(
			`ALTER TABLE "AppSetting" ADD COLUMN "whatsappSendOnlyOptedIn" BOOLEAN NOT NULL DEFAULT true;`,
		);
	}
	if (!(await hasColumn(prisma, "AppSetting", "whatsappDefaultCountryCode"))) {
		await prisma.$executeRawUnsafe(
			`ALTER TABLE "AppSetting" ADD COLUMN "whatsappDefaultCountryCode" TEXT DEFAULT '1';`,
		);
	}
	if (!(await hasColumn(prisma, "AppSetting", "whatsappPhoneNumberId"))) {
		await prisma.$executeRawUnsafe(
			`ALTER TABLE "AppSetting" ADD COLUMN "whatsappPhoneNumberId" TEXT;`,
		);
	}
	if (!(await hasColumn(prisma, "AppSetting", "whatsappAccessToken"))) {
		await prisma.$executeRawUnsafe(
			`ALTER TABLE "AppSetting" ADD COLUMN "whatsappAccessToken" TEXT;`,
		);
	}
	if (!(await hasColumn(prisma, "AppSetting", "whatsappStatusTemplate"))) {
		await prisma.$executeRawUnsafe(
			`ALTER TABLE "AppSetting" ADD COLUMN "whatsappStatusTemplate" TEXT;`,
		);
	}

	await prisma.$executeRawUnsafe(`
		CREATE TABLE IF NOT EXISTS "WhatsAppMessageLog" (
			"id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
			"customerId" INTEGER,
			"repairJobId" INTEGER,
			"direction" TEXT NOT NULL DEFAULT 'OUTBOUND',
			"messageType" TEXT NOT NULL,
			"status" TEXT NOT NULL,
			"phoneRaw" TEXT,
			"phoneE164" TEXT,
			"messageBody" TEXT NOT NULL,
			"providerMessageId" TEXT,
			"providerResponseJson" TEXT,
			"errorMessage" TEXT,
			"attemptedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
			"createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE SET NULL,
			FOREIGN KEY ("repairJobId") REFERENCES "RepairJob"("id") ON DELETE SET NULL
		);
	`);
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "WhatsAppMessageLog_customerId_idx" ON "WhatsAppMessageLog"("customerId");`,
	);
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "WhatsAppMessageLog_repairJobId_idx" ON "WhatsAppMessageLog"("repairJobId");`,
	);
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "WhatsAppMessageLog_messageType_idx" ON "WhatsAppMessageLog"("messageType");`,
	);
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "WhatsAppMessageLog_status_idx" ON "WhatsAppMessageLog"("status");`,
	);
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "WhatsAppMessageLog_attemptedAt_idx" ON "WhatsAppMessageLog"("attemptedAt");`,
	);
};

const ensureDebtReminderSchema = async (prisma) => {
	await prisma.$executeRawUnsafe(`
		CREATE TABLE IF NOT EXISTS "Debt" (
			"id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
			"title" TEXT NOT NULL,
			"person_name" TEXT NOT NULL,
			"debt_type" TEXT NOT NULL,
			"total_amount" REAL NOT NULL DEFAULT 0,
			"remaining_amount" REAL NOT NULL DEFAULT 0,
			"created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
			"due_date" DATETIME NOT NULL,
			"status" TEXT NOT NULL DEFAULT 'OPEN',
			"notes" TEXT,
			"cancelled_at" DATETIME,
			"paid_at" DATETIME,
			"updated_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
		);
	`);
	await prisma.$executeRawUnsafe(`
		CREATE TABLE IF NOT EXISTS "DebtPayment" (
			"id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
			"debt_id" INTEGER NOT NULL,
			"payment_amount" REAL NOT NULL,
			"payment_date" DATETIME NOT NULL,
			"notes" TEXT,
			"created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY ("debt_id") REFERENCES "Debt"("id") ON DELETE RESTRICT
		);
	`);
	if (!(await hasColumn(prisma, "Debt", "cancelled_at"))) {
		await prisma.$executeRawUnsafe(
			`ALTER TABLE "Debt" ADD COLUMN "cancelled_at" DATETIME;`,
		);
	}
	if (!(await hasColumn(prisma, "Debt", "paid_at"))) {
		await prisma.$executeRawUnsafe(
			`ALTER TABLE "Debt" ADD COLUMN "paid_at" DATETIME;`,
		);
	}
	if (!(await hasColumn(prisma, "Debt", "updated_at"))) {
		await prisma.$executeRawUnsafe(
			`ALTER TABLE "Debt" ADD COLUMN "updated_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP;`,
		);
	}
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "Debt_status_due_date_idx" ON "Debt"("status", "due_date");`,
	);
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "Debt_person_name_idx" ON "Debt"("person_name");`,
	);
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "DebtPayment_debt_id_idx" ON "DebtPayment"("debt_id");`,
	);
	await prisma.$executeRawUnsafe(
		`CREATE INDEX IF NOT EXISTS "DebtPayment_payment_date_idx" ON "DebtPayment"("payment_date");`,
	);
};

const executeRepairStep = async (prisma, repairCounts, key, sql, ...params) => {
	const affected = await prisma.$executeRawUnsafe(sql, ...params);
	repairCounts[key] = (repairCounts[key] || 0) + toNumber(affected, 0);
	return affected;
};

const countRepairWarning = async (prisma, warnings, message, sql, ...params) => {
	const rows = await prisma.$queryRawUnsafe(sql, ...params);
	const count = toNumber(rows?.[0]?.count, 0);
	if (count > 0) {
		warnings.push(`${message}: ${count}`);
	}
	return count;
};

const runDatabaseRepair = async (prisma) => {
	const repairCounts = {};
	const warnings = [];

	await prisma.$transaction(async (tx) => {
		await executeRepairStep(
			tx,
			repairCounts,
			"inventoryPricesDefaulted",
			`UPDATE "InventoryItem"
			 SET "costPrice" = COALESCE("costPrice", 0),
			     "sellPrice" = COALESCE("sellPrice", 0),
			     "updatedAt" = COALESCE("updatedAt", CURRENT_TIMESTAMP)
			 WHERE "costPrice" IS NULL OR "sellPrice" IS NULL;`,
		);
		await countRepairWarning(
			tx,
			warnings,
			"منتجات لها سعر تكلفة أو بيع غير قابل للاستنتاج وتم تركه 0 للمراجعة",
			`SELECT COUNT(*) AS count
			 FROM "InventoryItem"
			 WHERE COALESCE("costPrice", 0) = 0 OR COALESCE("sellPrice", 0) = 0;`,
		);
		await countRepairWarning(
			tx,
			warnings,
			"منتجات لها كمية مخزون سالبة وتحتاج مراجعة يدوية",
			`SELECT COUNT(*) AS count FROM "InventoryItem" WHERE COALESCE("quantity", 0) < 0;`,
		);

		await executeRepairStep(
			tx,
			repairCounts,
			"saleItemCostsBackfilled",
			`UPDATE "SaleItem"
			 SET "unitCost" = COALESCE((
				 SELECT i."costPrice"
				 FROM "InventoryItem" i
				 WHERE i.id = "SaleItem"."inventoryItemId"
			 ), 0)
			 WHERE COALESCE("unitCost", 0) <= 0
			   AND EXISTS (
				 SELECT 1 FROM "InventoryItem" i
				 WHERE i.id = "SaleItem"."inventoryItemId"
				   AND COALESCE(i."costPrice", 0) > 0
			   );`,
		);
		await countRepairWarning(
			tx,
			warnings,
			"بنود بيع ما زالت بدون تكلفة بعد محاولة الاستنتاج",
			`SELECT COUNT(*) AS count
			 FROM "SaleItem"
			 WHERE COALESCE("unitCost", 0) <= 0;`,
		);

		await executeRepairStep(
			tx,
			repairCounts,
			"repairPartInventoryCostsBackfilled",
			`UPDATE "RepairJobPart"
			 SET "inventoryCost" = COALESCE((
				 SELECT i."costPrice"
				 FROM "InventoryItem" i
				 WHERE i.id = "RepairJobPart"."inventoryItemId"
			 ), COALESCE("inventoryCost", 0), 0)
			 WHERE COALESCE("inventoryCost", 0) <= 0
			   AND EXISTS (
				 SELECT 1 FROM "InventoryItem" i
				 WHERE i.id = "RepairJobPart"."inventoryItemId"
				   AND COALESCE(i."costPrice", 0) > 0
			   );`,
		);
		await executeRepairStep(
			tx,
			repairCounts,
			"repairPartSaleCostsBackfilled",
			`UPDATE "RepairJobPart"
			 SET "unitCost" = COALESCE((
				 SELECT i."sellPrice"
				 FROM "InventoryItem" i
				 WHERE i.id = "RepairJobPart"."inventoryItemId"
			 ), COALESCE("unitCost", 0), 0)
			 WHERE COALESCE("unitCost", 0) <= 0
			   AND EXISTS (
				 SELECT 1 FROM "InventoryItem" i
				 WHERE i.id = "RepairJobPart"."inventoryItemId"
				   AND COALESCE(i."sellPrice", 0) > 0
			   );`,
		);
		await countRepairWarning(
			tx,
			warnings,
			"قطع صيانة ما زالت بدون تكلفة أو سعر بيع بعد محاولة الاستنتاج",
			`SELECT COUNT(*) AS count
			 FROM "RepairJobPart"
			 WHERE COALESCE("unitCost", 0) <= 0 OR COALESCE("inventoryCost", 0) <= 0;`,
		);
		await countRepairWarning(
			tx,
			warnings,
			"طلبات صيانة لها أكثر من فاتورة مرتبطة وتحتاج مراجعة يدوية",
			`SELECT COUNT(*) AS count
			 FROM (
			   SELECT "repairJobId"
			   FROM "Invoice"
			   WHERE "repairJobId" IS NOT NULL
			   GROUP BY "repairJobId"
			   HAVING COUNT(*) > 1
			 ) duplicate_repair_invoices;`,
		);

		await executeRepairStep(
			tx,
			repairCounts,
			"saleTotalsRecalculated",
			`UPDATE "Sale"
			 SET "totalAmount" = COALESCE((
				 SELECT SUM(COALESCE(si."subtotal", COALESCE(si."quantity", 0) * COALESCE(si."unitPrice", 0)))
				 FROM "SaleItem" si
				 WHERE si."saleId" = "Sale".id
			 ), COALESCE("totalAmount", 0)),
			     "updatedAt" = COALESCE("updatedAt", CURRENT_TIMESTAMP)
			 WHERE ABS(COALESCE("totalAmount", 0) - COALESCE((
				 SELECT SUM(COALESCE(si."subtotal", COALESCE(si."quantity", 0) * COALESCE(si."unitPrice", 0)))
				 FROM "SaleItem" si
				 WHERE si."saleId" = "Sale".id
			 ), 0)) > 0.01;`,
		);
		await executeRepairStep(
			tx,
			repairCounts,
			"saleFinalAmountsRecalculated",
			`UPDATE "Sale"
			 SET "finalAmount" = COALESCE((
			         SELECT i."total"
			         FROM "Invoice" i
			         WHERE i."saleId" = "Sale".id
			         LIMIT 1
			       ), MAX(COALESCE("totalAmount", 0) - COALESCE("discountAmount", 0), 0)),
			     "updatedAt" = COALESCE("updatedAt", CURRENT_TIMESTAMP)
			 WHERE ABS(COALESCE("finalAmount", 0) - COALESCE((
			         SELECT i."total"
			         FROM "Invoice" i
			         WHERE i."saleId" = "Sale".id
			         LIMIT 1
			       ), MAX(COALESCE("totalAmount", 0) - COALESCE("discountAmount", 0), 0))) > 0.01;`,
		);

		await executeRepairStep(
			tx,
			repairCounts,
			"missingSalePaymentsBackfilled",
			`INSERT INTO "SalePayment" ("saleId", "method", "amount", "reference", "createdAt")
			 SELECT
			   s.id,
			   COALESCE(NULLIF(TRIM(s."paymentMethod"), ''), 'CASH'),
			   MAX(MIN(COALESCE(i."amountPaid", s."finalAmount", 0), COALESCE(s."finalAmount", 0)), 0),
			   'Migration repair: reconstructed from invoice amount paid',
			   COALESCE(s."paidAt", s."createdAt", CURRENT_TIMESTAMP)
			 FROM "Sale" s
			 LEFT JOIN "Invoice" i ON i."saleId" = s.id
			 WHERE NOT EXISTS (SELECT 1 FROM "SalePayment" sp WHERE sp."saleId" = s.id)
			   AND MAX(MIN(COALESCE(i."amountPaid", s."finalAmount", 0), COALESCE(s."finalAmount", 0)), 0) > 0;`,
		);

		await executeRepairStep(
			tx,
			repairCounts,
			"invoiceAmountsRecalculated",
			`UPDATE "Invoice"
			 SET "total" = MAX(COALESCE("subtotal", 0) + COALESCE("taxAmount", 0) - COALESCE("discountAmount", 0), 0),
			     "updatedAt" = COALESCE("updatedAt", CURRENT_TIMESTAMP)
			 WHERE ABS(COALESCE("total", 0) - MAX(COALESCE("subtotal", 0) + COALESCE("taxAmount", 0) - COALESCE("discountAmount", 0), 0)) > 0.01;`,
		);
		await executeRepairStep(
			tx,
			repairCounts,
			"invoicePaymentStatusRepaired",
			`UPDATE "Invoice"
			 SET "amountPaid" = MAX(COALESCE("amountPaid", 0), 0),
			     "amountDue" = CASE
			       WHEN COALESCE("status", '') = 'VOID' THEN 0
			       ELSE MAX(COALESCE("total", 0) - MAX(COALESCE("amountPaid", 0), 0), 0)
			     END,
			     "status" = CASE
			       WHEN COALESCE("status", '') = 'VOID' THEN 'VOID'
			       WHEN COALESCE("total", 0) <= 0 THEN 'PAID'
			       WHEN MAX(COALESCE("amountPaid", 0), 0) >= COALESCE("total", 0) THEN 'PAID'
			       WHEN MAX(COALESCE("amountPaid", 0), 0) > 0 THEN 'PARTIAL'
			       ELSE 'SENT'
			     END,
			     "paidAt" = CASE
			       WHEN COALESCE("status", '') = 'VOID' THEN NULL
			       WHEN MAX(COALESCE("amountPaid", 0), 0) >= COALESCE("total", 0)
			         THEN COALESCE("paidAt", "createdAt", CURRENT_TIMESTAMP)
			       ELSE "paidAt"
			     END,
			     "updatedAt" = COALESCE("updatedAt", CURRENT_TIMESTAMP)
			 WHERE "amountPaid" IS NULL
			    OR "amountDue" IS NULL
			    OR "status" IS NULL
			    OR ABS(COALESCE("amountDue", 0) - MAX(COALESCE("total", 0) - MAX(COALESCE("amountPaid", 0), 0), 0)) > 0.01;`,
		);

		await executeRepairStep(
			tx,
			repairCounts,
			"linkedDebtsCreated",
			`INSERT INTO "Debt" (
				 "title", "person_name", "debt_type", "total_amount", "remaining_amount",
				 "created_at", "due_date", "status", "notes", "updated_at"
			 )
			 SELECT
			   'Invoice ' || i."invoiceNumber",
			   COALESCE(NULLIF(TRIM(c."name"), ''), 'Customer #' || i."customerId"),
			   'OWED_TO_ME',
			   MAX(COALESCE(i."amountDue", 0), 0),
			   MAX(COALESCE(i."amountDue", 0), 0),
			   COALESCE(i."createdAt", CURRENT_TIMESTAMP),
			   COALESCE(i."dueDate", datetime(COALESCE(i."createdAt", CURRENT_TIMESTAMP), '+30 days')),
			   CASE WHEN COALESCE(i."amountPaid", 0) > 0 THEN 'PARTIAL' ELSE 'OPEN' END,
			   'Invoice: #' || i."invoiceNumber" || ' | AUTO_DEBT|invoiceId=' || i.id ||
			     CASE WHEN i."saleId" IS NOT NULL THEN '|saleId=' || i."saleId" ELSE '' END ||
			     '|customerId=' || i."customerId",
			   CURRENT_TIMESTAMP
			 FROM "Invoice" i
			 LEFT JOIN "Customer" c ON c.id = i."customerId"
			 WHERE COALESCE(i."amountDue", 0) > 0.01
			   AND i."status" <> 'VOID'
			   AND NOT EXISTS (
				 SELECT 1 FROM "Debt" d
				 WHERE d."debt_type" = 'OWED_TO_ME'
				   AND d."notes" LIKE ('%AUTO_DEBT|invoiceId=' || i.id || '%')
			   );`,
		);

		await executeRepairStep(
			tx,
			repairCounts,
			"purchaseOrderPaymentStatusRepaired",
			`UPDATE "PurchaseOrder"
			 SET "amountPaid" = MAX(COALESCE("amountPaid", 0), 0),
			     "paymentStatus" = CASE
			       WHEN COALESCE("amountPaid", 0) <= 0 THEN 'UNPAID'
			       WHEN COALESCE("amountPaid", 0) >= COALESCE((
			         SELECT SUM(COALESCE(poi."quantity", 0) * COALESCE(poi."unitCost", 0))
			         FROM "PurchaseOrderItem" poi
			         WHERE poi."purchaseOrderId" = "PurchaseOrder".id
			       ), 0) THEN 'PAID'
			       ELSE 'PARTIAL'
			     END,
			     "updatedAt" = COALESCE("updatedAt", CURRENT_TIMESTAMP)
			 WHERE "paymentStatus" IS NULL OR "amountPaid" IS NULL;`,
		);

		await executeRepairStep(
			tx,
			repairCounts,
			"missingDatesRepaired",
			`UPDATE "Customer"
			 SET "createdAt" = COALESCE("createdAt", CURRENT_TIMESTAMP),
			     "updatedAt" = COALESCE("updatedAt", "createdAt", CURRENT_TIMESTAMP)
			 WHERE "createdAt" IS NULL OR "updatedAt" IS NULL;`,
		);
		for (const tableName of [
			"Technician",
			"Supplier",
			"InventoryItem",
			"RepairJob",
			"Sale",
			"Invoice",
			"Expense",
			"AppSetting",
			"AppUser",
		]) {
			await executeRepairStep(
				tx,
				repairCounts,
				"missingDatesRepaired",
				`UPDATE ${quoteIdentifier(tableName)}
				 SET "createdAt" = COALESCE("createdAt", CURRENT_TIMESTAMP),
				     "updatedAt" = COALESCE("updatedAt", "createdAt", CURRENT_TIMESTAMP)
				 WHERE "createdAt" IS NULL OR "updatedAt" IS NULL;`,
			);
		}

		await countRepairWarning(
			tx,
			warnings,
			"مرتجعات بيع غير مربوطة بفاتورة أصلية",
			`SELECT COUNT(*) AS count
			 FROM "Return" r
			 LEFT JOIN "Sale" s ON s.id = r."saleId"
			 LEFT JOIN "Invoice" i ON i."saleId" = s.id
			 WHERE i.id IS NULL;`,
		);
		await countRepairWarning(
			tx,
			warnings,
			"سجلات تحصيل دين موجودة بدون رابط فاتورة تلقائي واضح",
			`SELECT COUNT(*) AS count
			 FROM "DebtPayment" dp
			 JOIN "Debt" d ON d.id = dp."debt_id"
			 WHERE d."debt_type" = 'OWED_TO_ME'
			   AND COALESCE(d."notes", '') NOT LIKE '%AUTO_DEBT|invoiceId=%';`,
		);
	});

	return { repairCounts, warnings };
};

const getInventoryCategoryRows = async (prisma) => {
	const rows = await prisma.$queryRawUnsafe(
		`SELECT
			 c.id,
			 c.name,
			 c.nameKey,
			 c.createdAt,
			 c.updatedAt,
			 (
				 SELECT COUNT(DISTINCT l."inventoryItemId")
				 FROM "InventoryItemCategoryLink" l
				 INNER JOIN "InventoryItem" i
						 ON i.id = l."inventoryItemId"
		 WHERE i."deletedAt" IS NULL
			   AND TRIM(COALESCE(l."categoryName", '')) = c."name"
			 ) as itemCount
		 FROM "InventoryCategoryOption" c
		 WHERE c."deletedAt" IS NULL
		 ORDER BY c."name" COLLATE NOCASE ASC;`,
	);
	return (rows || []).map((row) => ({
		id: toNumber(row.id, 0),
		name: normalizeText(row.name),
		nameKey: normalizeText(row.nameKey),
		itemCount: toNumber(row.itemCount, 0),
		createdAt: row.createdAt,
		updatedAt: row.updatedAt,
	}));
};

const getInventoryCategoryNames = async (prisma) => {
	const rows = await getInventoryCategoryRows(prisma);
	return rows.map((row) => row.name).filter(Boolean);
};

const getExpenseCategoryRows = async (prisma) => {
	const rows = await prisma.$queryRawUnsafe(
		`SELECT
			 c.id,
			 c.name,
			 c.nameKey,
			 c.createdAt,
			 c.updatedAt,
			 (
				 SELECT COUNT(1)
				 FROM "Expense" e
				 WHERE e."deletedAt" IS NULL
				   AND TRIM(COALESCE(e."category", '')) = c."name"
			 ) as expenseCount
		 FROM "ExpenseCategoryOption" c
		 WHERE c."deletedAt" IS NULL
		 ORDER BY c."name" COLLATE NOCASE ASC;`,
	);
	return (rows || []).map((row) => ({
		id: toNumber(row.id, 0),
		name: normalizeText(row.name),
		nameKey: normalizeText(row.nameKey),
		expenseCount: toNumber(row.expenseCount, 0),
		createdAt: row.createdAt,
		updatedAt: row.updatedAt,
	}));
};

const getExpenseCategoryNames = async (prisma) => {
	const rows = await getExpenseCategoryRows(prisma);
	return rows.map((row) => row.name).filter(Boolean);
};

const getDefaultExpenseCategoryName = async (prisma) => {
	const rows = await prisma.$queryRawUnsafe(
		`SELECT name
		 FROM "ExpenseCategoryOption"
		 WHERE "deletedAt" IS NULL
		 ORDER BY CASE WHEN "nameKey" = 'other' THEN 0 ELSE 1 END, "name" COLLATE NOCASE ASC
		 LIMIT 1;`,
	);
	const categoryName = normalizeText(rows?.[0]?.name);
	return categoryName || "OTHER";
};

const resolveExpenseCategoryForWrite = async (
	prisma,
	rawCategory,
	{ fallbackToDefault = false } = {},
) => {
	const normalizedValue = normalizeText(rawCategory);
	if (!normalizedValue) {
		if (!fallbackToDefault) {
			throw new Error("Category is required.");
		}
		const defaults = await getExpenseCategoryNames(prisma);
		if (defaults.length < 1) {
			throw new Error("No expense categories are configured.");
		}
		return defaults[0];
	}
	const categoryKey = normalizedValue.toLowerCase();
	const matchedRows = await prisma.$queryRawUnsafe(
		`SELECT name
		 FROM "ExpenseCategoryOption"
		 WHERE "nameKey" = ?
		   AND "deletedAt" IS NULL
		 LIMIT 1;`,
		categoryKey,
	);
	const resolvedName = normalizeText(matchedRows?.[0]?.name);
	if (!resolvedName) {
		throw new Error(
			`Category "${normalizedValue}" does not exist. Add it from Settings > Categories first.`,
		);
	}
	return resolvedName;
};

const normalizeInventoryCategoryValues = (rawCategories = [], rawCategory) => {
	const values = [];
	const pushValue = (rawValue) => {
		if (rawValue === null || rawValue === undefined) {
			return;
		}
		const parts = `${rawValue}`.split(/[|,;]/g);
		for (const part of parts) {
			const normalizedPart = normalizeText(part);
			if (normalizedPart) {
				values.push(normalizedPart);
			}
		}
	};
	if (Array.isArray(rawCategories)) {
		for (const value of rawCategories) {
			pushValue(value);
		}
	} else {
		pushValue(rawCategories);
	}
	pushValue(rawCategory);

	const uniqueValues = [];
	const seen = new Set();
	for (const value of values) {
		const key = value.toLowerCase();
		if (seen.has(key)) {
			continue;
		}
		seen.add(key);
		uniqueValues.push(value);
	}
	return uniqueValues;
};

const resolveInventoryCategoriesForWrite = async (
	prisma,
	rawCategories,
	rawCategory,
	{ fallbackToDefault = false } = {},
) => {
	const normalizedValues = normalizeInventoryCategoryValues(
		rawCategories,
		rawCategory,
	);
	if (normalizedValues.length < 1) {
		if (!fallbackToDefault) {
			throw new Error("Category is required.");
		}
		const defaults = await getInventoryCategoryNames(prisma);
		if (defaults.length < 1) {
			throw new Error("No inventory categories are configured.");
		}
		return [defaults[0]];
	}

	const keyOrder = normalizedValues.map((value) => value.toLowerCase());
	const placeholders = keyOrder.map(() => "?").join(", ");
	const matchedRows = await prisma.$queryRawUnsafe(
		`SELECT name, nameKey
		 FROM "InventoryCategoryOption"
		 WHERE "nameKey" IN (${placeholders})
		   AND "deletedAt" IS NULL;`,
		...keyOrder,
	);
	const matchedByKey = new Map();
	for (const row of matchedRows || []) {
		const rowName = normalizeText(row?.name);
		const rowKey = normalizeText(row?.nameKey).toLowerCase();
		if (!rowName || !rowKey) {
			continue;
		}
		matchedByKey.set(rowKey, rowName);
	}

	const resolved = [];
	for (const value of normalizedValues) {
		const key = value.toLowerCase();
		const matchedName = matchedByKey.get(key);
		if (!matchedName) {
			throw new Error(
				`Category "${value}" does not exist. Add it from Settings > Categories first.`,
			);
		}
		if (!resolved.includes(matchedName)) {
			resolved.push(matchedName);
		}
	}
	if (resolved.length < 1) {
		throw new Error("Category is required.");
	}
	return resolved;
};

const getInventoryItemCategoryMap = async (prisma, inventoryItemIds = []) => {
	const uniqueIds = [
		...new Set(
			(inventoryItemIds || [])
				.map((id) => toNumber(id, 0))
				.filter((id) => id > 0),
		),
	];
	if (uniqueIds.length < 1) {
		return new Map();
	}
	const placeholders = uniqueIds.map(() => "?").join(", ");
	const rows = await prisma.$queryRawUnsafe(
		`SELECT
			 "inventoryItemId" as inventoryItemId,
			 "categoryName" as categoryName
		 FROM "InventoryItemCategoryLink"
		 WHERE "inventoryItemId" IN (${placeholders})
		 ORDER BY "categoryName" COLLATE NOCASE ASC;`,
		...uniqueIds,
	);
	const map = new Map();
	for (const row of rows || []) {
		const itemId = toNumber(row?.inventoryItemId, 0);
		const categoryName = normalizeText(row?.categoryName);
		if (!itemId || !categoryName) {
			continue;
		}
		const existing = map.get(itemId) || [];
		if (!existing.includes(categoryName)) {
			existing.push(categoryName);
			map.set(itemId, existing);
		}
	}
	return map;
};

const mergeInventoryCategories = (row, linkedCategories = []) => {
	const categories = [];
	const seen = new Set();
	const pushCategory = (value) => {
		const normalizedValue = normalizeText(value);
		if (!normalizedValue) {
			return;
		}
		const key = normalizedValue.toLowerCase();
		if (seen.has(key)) {
			return;
		}
		seen.add(key);
		categories.push(normalizedValue);
	};
	pushCategory(row?.category);
	for (const category of linkedCategories) {
		pushCategory(category);
	}
	return categories;
};

const attachInventoryCategories = async (prisma, rows) => {
	const plainRows = toPlain(rows || []);
	if (plainRows.length < 1) {
		return plainRows;
	}
	const categoryMap = await getInventoryItemCategoryMap(
		prisma,
		plainRows.map((row) => toNumber(row.id, 0)),
	);
	return plainRows.map((row) => {
		const categories = mergeInventoryCategories(
			row,
			categoryMap.get(toNumber(row.id, 0)) || [],
		);
		return {
			...row,
			category: categories[0] || normalizeText(row.category),
			categories,
		};
	});
};

const syncInventoryItemCategoryLinks = async (
	prisma,
	inventoryItemId,
	categories = [],
) => {
	const itemId = toPositiveInteger(inventoryItemId, "Inventory item id");
	const normalizedCategories = normalizeInventoryCategoryValues(categories);
	await prisma.$executeRawUnsafe(
		`DELETE FROM "InventoryItemCategoryLink"
		 WHERE "inventoryItemId" = ?;`,
		itemId,
	);
	for (const categoryName of normalizedCategories) {
		await prisma.$executeRawUnsafe(
			`INSERT INTO "InventoryItemCategoryLink" ("inventoryItemId", "categoryName")
			 VALUES (?, ?);`,
			itemId,
			categoryName,
		);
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

export const getPrismaClient = async () => {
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

const createRefundRecord = async (prisma, payload = {}) => {
	const auditUser = resolveAuditUser(payload.auditUser || {});
	const refundNumber =
		normalizeText(payload.refundNumber) ||
		(await nextRawDocumentNumber(
			prisma,
			"RefundRecord",
			"refundNumber",
			"RFD",
		));
	const sourceType =
		normalizeText(payload.sourceType).toUpperCase() === "REPAIR"
			? "REPAIR"
			: "SALE";
	const metadataJsonText = toAuditJsonText(payload.metadata);
	const oldAmountPaid =
		payload.oldAmountPaid === null || payload.oldAmountPaid === undefined
			? null
			: toNumber(payload.oldAmountPaid, 0);
	const newAmountPaid =
		payload.newAmountPaid === null || payload.newAmountPaid === undefined
			? null
			: toNumber(payload.newAmountPaid, 0);
	const oldAmountDue =
		payload.oldAmountDue === null || payload.oldAmountDue === undefined
			? null
			: toNumber(payload.oldAmountDue, 0);
	const newAmountDue =
		payload.newAmountDue === null || payload.newAmountDue === undefined
			? null
			: toNumber(payload.newAmountDue, 0);

	await prisma.$executeRawUnsafe(
		`INSERT INTO "RefundRecord"
		 ("refundNumber", "sourceType", "saleId", "repairJobId", "invoiceId", "customerId",
		  "amount", "reason", "paymentMethod",
		  "oldAmountPaid", "newAmountPaid", "oldAmountDue", "newAmountDue",
		  "oldStatus", "newStatus",
		  "refundedByUserId", "refundedByName", "refundedByRole",
		  "metadataJson")
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		refundNumber,
		sourceType,
		payload.saleId ? toPositiveInteger(payload.saleId, "Sale id") : null,
		payload.repairJobId
			? toPositiveInteger(payload.repairJobId, "Repair job id")
			: null,
		payload.invoiceId
			? toPositiveInteger(payload.invoiceId, "Invoice id")
			: null,
		payload.customerId
			? toPositiveInteger(payload.customerId, "Customer id")
			: null,
		roundMoney(toNumber(payload.amount, 0)),
		asNullableText(payload.reason),
		asNullableText(payload.paymentMethod),
		oldAmountPaid,
		newAmountPaid,
		oldAmountDue,
		newAmountDue,
		asNullableText(payload.oldStatus),
		asNullableText(payload.newStatus),
		auditUser.userId,
		asNullableText(auditUser.userName),
		asNullableText(auditUser.userRole),
		metadataJsonText,
	);

	const rows = await prisma.$queryRawUnsafe(
		`SELECT rr.id,
		        rr."refundNumber" as refundNumber,
		        rr."sourceType" as sourceType,
		        rr."saleId" as saleId,
		        rr."repairJobId" as repairJobId,
		        rr."invoiceId" as invoiceId,
		        rr."customerId" as customerId,
		        rr."amount" as amount,
		        rr."reason" as reason,
		        rr."paymentMethod" as paymentMethod,
		        rr."oldAmountPaid" as oldAmountPaid,
		        rr."newAmountPaid" as newAmountPaid,
		        rr."oldAmountDue" as oldAmountDue,
		        rr."newAmountDue" as newAmountDue,
		        rr."oldStatus" as oldStatus,
		        rr."newStatus" as newStatus,
		        rr."refundedByUserId" as refundedByUserId,
		        rr."refundedByName" as refundedByName,
		        rr."refundedByRole" as refundedByRole,
		        rr."metadataJson" as metadataJson,
		        rr."createdAt" as createdAt,
		        i."invoiceNumber" as invoiceNumber,
		        s."saleNumber" as saleNumber,
		        rj."ticketNumber" as ticketNumber,
		        COALESCE(c.name, ic.name, rc.name) as customerName,
		        COALESCE(c.phone, ic.phone, rc.phone) as customerPhone
		 FROM "RefundRecord" rr
		 LEFT JOIN "Invoice" i ON i.id = rr."invoiceId"
		 LEFT JOIN "Sale" s ON s.id = rr."saleId"
		 LEFT JOIN "RepairJob" rj ON rj.id = rr."repairJobId"
		 LEFT JOIN "Customer" c ON c.id = rr."customerId"
		 LEFT JOIN "Customer" ic ON ic.id = i."customerId"
		 LEFT JOIN "Customer" rc ON rc.id = rj."customerId"
		 WHERE rr."refundNumber" = ?
		 LIMIT 1`,
		refundNumber,
	);

	return mapRefundRecordRow(rows?.[0] || { refundNumber, sourceType });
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
			deletedAt: null,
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

const createStockAdjustment = async (prisma, payload) => {
	const auditUser = resolveAuditUser(payload);
	const unitCost = roundMoney(payload.unitCost ?? 0);
	const totalCost = roundMoney(
		payload.totalCost ?? Math.abs(toNumber(payload.delta, 0)) * unitCost,
	);
	const rows = await prisma.$queryRawUnsafe(
		`INSERT INTO "StockAdjustmentLog"
		 ("inventoryItemId", "delta", "reason", "note", "relatedRepairJobId", "relatedSaleId",
		  "quantityBefore", "quantityAfter", "unitCost", "totalCost",
		  "referenceType", "referenceId", "userId", "userName", "createdAt")
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
		 RETURNING *;`,
		toPositiveInteger(payload.inventoryItemId, "Inventory item id"),
		toNumber(payload.delta, 0),
		normalizeText(payload.reason),
		asNullableText(payload.note),
		payload.relatedRepairJobId || null,
		payload.relatedSaleId || null,
		payload.quantityBefore ?? null,
		payload.quantityAfter ?? null,
		unitCost,
		totalCost,
		asNullableText(payload.referenceType),
		payload.referenceId ? toNumber(payload.referenceId, 0) : null,
		toNumber(auditUser.userId, SYSTEM_AUDIT_USER_ID),
		auditUser.userName,
	);
	const log = rows?.[0] || null;

	if (payload.reason === "DAMAGED" && payload.delta < 0) {
		const item = await prisma.inventoryItem.findUnique({
			where: { id: payload.inventoryItemId },
		});
		if (item && toNumber(item.costPrice, 0) > 0) {
			const fallbackCategory = await getDefaultExpenseCategoryName(prisma);
			await prisma.$executeRawUnsafe(
				`INSERT INTO "Expense"
				 ("description", "amount", "category", "paidAt", "notes", "createdAt", "updatedAt")
				 VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);`,
				`Inventory Shrinkage (${item.name})`,
				roundMoney(Math.abs(payload.delta) * toNumber(item.costPrice, 0)),
				fallbackCategory,
				new Date().toISOString(),
				`Manual Damage Adjustment. Item: ${item.id}`,
			);
		}
	}
	return log;
};

const logDomainAction = async (prisma, payload) =>
	safeWriteAuditLog(prisma, payload);

const getDiscountOverrideThresholdPercent = () =>
	Math.max(0, toNumber(getAppConfig()?.discountAlertThresholdPercent, 20));

const auditActionCountForEntityToday = async (
	prisma,
	action,
	entityType,
	entityId,
) => {
	const rows = await prisma.$queryRawUnsafe(
		`SELECT COUNT(*) AS total
		 FROM "audit_logs"
		 WHERE "action" = ?
		   AND COALESCE("entity_type", '') = ?
		   AND "entity_id" = ?
		   AND DATE("timestamp") = DATE('now', 'localtime');`,
		normalizeText(action).toUpperCase(),
		normalizeText(entityType),
		toNumber(entityId, 0),
	);
	return toNumber(rows?.[0]?.total, 0);
};

const maybeLogLowStockAlert = async (
	prisma,
	item,
	previousQuantity,
	nextQuantity,
	details,
) => {
	const previous = toNumber(previousQuantity, 0);
	const next = toNumber(nextQuantity, 0);
	const minimum = toNumber(item?.minQuantity, 0);
	if (previous > minimum && next <= minimum) {
		await logDomainAction(prisma, {
			action: "LOW_STOCK_ALERT",
			module: "Inventory",
			entityType: "product",
			entityId: item?.id || null,
			entityLabel: item?.name || null,
			oldValue: { quantity: previous, minQuantity: minimum },
			newValue: { quantity: next, minQuantity: minimum },
			details:
				details ||
				`Item "${item?.name || "Unknown"}" crossed low-stock threshold.`,
			isSuspicious: true,
		});
	}
};

const markRepairDeliveredInvoice = async (
	prisma,
	repairJob,
	cashierName = null,
) => {
	const existingInvoice = await prisma.invoice.findFirst({
		where: {
			repairJobId: repairJob.id,
		},
	});

	if (existingInvoice) {
		// Existing linked invoices are accounting records. Delivery must not
		// silently rewrite payment state, totals, or linked debt history.
		return existingInvoice;
	}

	const invoicePrefix = await getInvoicePrefix(prisma);
	const invoiceNumber = await nextDocumentNumber(
		prisma,
		"invoice",
		"invoiceNumber",
		invoicePrefix,
	);
	const settings = await prisma.appSetting.findUnique({ where: { id: 1 } });
	const servicesByRepairId = await getRepairServicesForRepairIds(prisma, [
		repairJob.id,
	]);
	const serviceTotals = sumRepairServices(
		servicesByRepairId.get(repairJob.id) || [],
	);
	const computedSubtotal =
		(repairJob.parts || []).reduce(
			(sum, part) =>
				sum + toNumber(part.unitCost, 0) * toNumber(part.quantity, 0),
			0,
		) +
		serviceTotals.serviceRevenue +
		toNumber(repairJob.laborCost, 0);
	const fallbackSubtotal = toNumber(
		repairJob.finalCost,
		toNumber(repairJob.estimatedCost, 0),
	);
	const subtotal = computedSubtotal > 0 ? computedSubtotal : fallbackSubtotal;
	const appConfig = getAppConfig();
	const taxEnabled = Boolean(appConfig?.taxEnabled ?? true);
	const taxRate = taxEnabled
		? Math.max(0, toNumber(settings?.defaultTaxRate, 0))
		: 0;
	const taxAmount = roundMoney(subtotal * (taxRate / 100));
	const total = roundMoney(subtotal + taxAmount);
	const amountPaid = Math.max(0, toNumber(repairJob.deposit, 0));
	const amountDue = Math.max(total - amountPaid, 0);

	try {
		return await prisma.invoice.create({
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
				deletedAt: null,
			},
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

		const fallbackInvoice = await prisma.invoice.findFirst({
			where: {
				repairJobId: repairJob.id,
			},
		});
		if (!fallbackInvoice) {
			throw error;
		}

		return fallbackInvoice;
	}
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
		const repair = await prisma.repairJob.findFirst({
			where: {
				id: repairJobId,
				deletedAt: null,
			},
			include: {
				parts: {
					select: {
						quantity: true,
						unitCost: true,
					},
				},
			},
		});
		if (!repair) {
			throw new Error("Repair job not found.");
		}
		if (!derivedCustomerId) {
			derivedCustomerId = repair.customerId;
		}
		if (derivedSubtotal == null) {
			const servicesByRepairId = await getRepairServicesForRepairIds(prisma, [
				repair.id,
			]);
			const serviceTotals = sumRepairServices(
				servicesByRepairId.get(repair.id) || [],
			);
			const computedRepairSubtotal =
				repair.parts.reduce(
					(sum, part) =>
						sum + toNumber(part.unitCost, 0) * toNumber(part.quantity, 0),
					0,
				) +
				serviceTotals.serviceRevenue +
				toNumber(repair.laborCost, 0);
			const fallbackRepairSubtotal = toNumber(
				repair.finalCost,
				toNumber(repair.estimatedCost, 0),
			);
			derivedSubtotal =
				computedRepairSubtotal > 0
					? computedRepairSubtotal
					: fallbackRepairSubtotal;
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
	const customer = await prisma.customer.findFirst({
		where: {
			id: derivedCustomerId,
			deletedAt: null,
		},
	});
	if (!customer) {
		throw new Error("Customer not found.");
	}

	if (derivedSubtotal == null) {
		throw new Error("Invoice subtotal is required.");
	}

	const taxRate = toNumber(payload.taxRate, 0);
	const taxAmount = derivedSubtotal * (taxRate / 100);
	const discountAmount = toNumber(payload.discountAmount, 0);
	const total = Math.max(derivedSubtotal + taxAmount - discountAmount, 0);
	if (derivedAmountPaid < 0) {
		throw new Error("Payment amount must be zero or greater.");
	}
	if (derivedAmountPaid > total + 0.0001) {
		throw new Error("Payment amount exceeds invoice total.");
	}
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
		? await prisma.invoice.findFirst({
				where: {
					repairJobId,
				},
			})
		: null;
	const existingSaleInvoice = saleId
		? await prisma.invoice.findFirst({
				where: {
					saleId,
				},
			})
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
	if (repairJobId && existingRepairInvoice) {
		throw new Error("Repair job already has an invoice.");
	}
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
		paidAt:
			amountDue <= 0 || derivedAmountPaid > 0
				? existingInvoice?.paidAt || new Date()
				: null,
		notes:
			payload.notes !== undefined
				? asNullableText(payload.notes)
				: (existingInvoice?.notes ?? null),
		deletedAt: null,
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
			? await prisma.invoice.findFirst({
					where: {
						repairJobId,
					},
					include: withInvoiceIncludes,
				})
			: saleId
				? await prisma.invoice.findFirst({
						where: {
							saleId,
						},
						include: withInvoiceIncludes,
					})
				: null;

		if (!fallbackInvoice) {
			throw error;
		}

		if (repairJobId && fallbackInvoice.repairJobId === repairJobId) {
			throw new Error("Repair job already has an invoice.");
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
		todayRevenueRows,
		todayRepairAggregate,
		openRepairs,
		readyRepairs,
		lowStockRows,
		pipelineRows,
		recentRepairs,
		recentSales,
		revenueRows,
		topSellingRows,
	] = await Promise.all([
		prisma.$queryRawUnsafe(
			`SELECT COALESCE(SUM(sp."amount"), 0) as total
			 FROM "SalePayment" sp
			 JOIN "Sale" s ON s.id = sp."saleId"
			 WHERE s.status = 'COMPLETED'
			   AND datetime(sp."createdAt") >= datetime(?)
			   AND datetime(sp."createdAt") <= datetime(?)`,
			todayStart.toISOString(),
			todayEnd.toISOString(),
		),
		prisma.invoice.aggregate({
			where: {
				saleId: null,
				deletedAt: null,
				status: { in: ["PAID", "PARTIAL"] },
				paidAt: {
					gte: todayStart,
					lte: todayEnd,
				},
			},
			_sum: { amountPaid: true },
		}),
		prisma.repairJob.count({
			where: {
				deletedAt: null,
				status: {
					in: ["RECEIVED", "DIAGNOSING", "WAITING_PARTS", "IN_REPAIR", "READY"],
				},
			},
		}),
		prisma.repairJob.count({
			where: {
				deletedAt: null,
				status: "READY",
			},
		}),
		prisma.$queryRawUnsafe(
			`SELECT
			   COUNT(*) as count,
			   SUM(CASE WHEN quantity <= "minQuantity" THEN 1 ELSE 0 END) as lowStockCount,
			   SUM(quantity * "costPrice") as totalCost,
			   SUM(quantity * "sellPrice") as totalRetail
			 FROM "InventoryItem"
			 WHERE "deletedAt" IS NULL`,
		),
		prisma.repairJob.groupBy({
			by: ["status"],
			where: {
				deletedAt: null,
			},
			_count: { status: true },
		}),
		prisma.repairJob.findMany({
			where: {
				deletedAt: null,
			},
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
			    SELECT DATE(sp."createdAt") as day, SUM(sp."amount") as sale_income
			    FROM "SalePayment" sp
			    JOIN "Sale" s ON s.id = sp."saleId"
			    WHERE s.status = 'COMPLETED'
			      AND datetime(sp."createdAt") >= datetime(?) AND datetime(sp."createdAt") <= datetime(?)
			    GROUP BY DATE(sp."createdAt")
			 ) s ON s.day = d.day
			 LEFT JOIN (
			    SELECT DATE("paidAt") as day, SUM("amountPaid") as repair_income
			    FROM "Invoice"
			    WHERE "saleId" IS NULL
			      AND "deletedAt" IS NULL
			      AND "status" IN ('PAID', 'PARTIAL')
			      AND datetime("paidAt") >= datetime(?) AND datetime("paidAt") <= datetime(?)
			    GROUP BY DATE("paidAt")
			 ) r ON r.day = d.day
			 LEFT JOIN (
			    SELECT DATE("paidAt") as day, SUM("amount") as expense_total
			    FROM "Expense"
			    WHERE "deletedAt" IS NULL
			      AND datetime("paidAt") >= datetime(?) AND datetime("paidAt") <= datetime(?)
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
			        SUM(
			          CASE
			            WHEN COALESCE(s."finalAmount", 0) > 0
			              THEN si.quantity * (sp.amount / s."finalAmount")
			            ELSE 0
			          END
			        ) as quantity,
			        SUM(
			          CASE
			            WHEN COALESCE(s."finalAmount", 0) > 0
			              THEN si.subtotal * (sp.amount / s."finalAmount")
			            ELSE 0
			          END
			        ) as revenue
			 FROM "SaleItem" si
			 JOIN "Sale" s ON s.id = si."saleId"
			 JOIN "SalePayment" sp ON sp."saleId" = s.id
			 JOIN "InventoryItem" ii ON ii.id = si."inventoryItemId"
			 WHERE ii."deletedAt" IS NULL
			   AND s.status = 'COMPLETED'
			   AND datetime(sp."createdAt") >= datetime(?) AND datetime(sp."createdAt") <= datetime(?)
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
			todayRevenue:
				toNumber(todayRevenueRows?.[0]?.total, 0) +
				toNumber(todayRepairAggregate?._sum?.amountPaid, 0),
			openRepairs,
			readyForPickup: readyRepairs,
			lowStockItems: toNumber(lowStockRows?.[0]?.lowStockCount, 0),
		},
		totalInventoryValueCost: toNumber(lowStockRows?.[0]?.totalCost, 0),
		totalInventoryValueRetail: toNumber(lowStockRows?.[0]?.totalRetail, 0),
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
		deletedAt: null,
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

	const [
		saleAggregateRows,
		repairAggregateRows,
		topRepairTypes,
		topSoldProducts,
	] = await Promise.all([
		prisma.$queryRawUnsafe(
			`SELECT COALESCE(SUM(amount), 0) as total
				 FROM (
				    -- POS Sale Payments
				    SELECT sp.amount
				    FROM "SalePayment" sp
				    JOIN "Sale" s ON s.id = sp."saleId"
				    WHERE s.status = 'COMPLETED'
				      AND COALESCE(sp.reference, '') NOT LIKE 'Debt payment:%'
				      ${from ? 'AND sp."createdAt" >= ?' : ""}
				      ${to ? 'AND sp."createdAt" <= ?' : ""}

				    UNION ALL

				    SELECT dp.payment_amount as amount
				    FROM "DebtPayment" dp
				    JOIN "Debt" d ON d.id = dp.debt_id
				    JOIN "Invoice" inv ON (d.notes LIKE '%Invoice: #' || inv.invoiceNumber || '%' OR d.notes LIKE '%invoiceId=' || inv.id || '%')
				    WHERE d.debt_type = 'OWED_TO_ME'
				      AND inv.saleId IS NOT NULL
				      ${from ? "AND dp.payment_date >= ?" : ""}
				      ${to ? "AND dp.payment_date <= ?" : ""}
				 )`,
			...(from ? [from.toISOString()] : []),
			...(to ? [to.toISOString()] : []),
			...(from ? [from.toISOString()] : []),
			...(to ? [to.toISOString()] : []),
		),
		prisma.$queryRawUnsafe(
			`SELECT COALESCE(SUM(amount), 0) as total
				 FROM (
				    -- Repair Deposit
				    SELECT rj.deposit as amount
				    FROM "RepairJob" rj
				    WHERE rj."deletedAt" IS NULL AND rj.deposit > 0
				      ${from ? "AND rj.receivedAt >= ?" : ""}
				      ${to ? "AND rj.receivedAt <= ?" : ""}

				    UNION ALL

				    SELECT dp.payment_amount as amount
				    FROM "DebtPayment" dp
				    JOIN "Debt" d ON d.id = dp.debt_id
				    JOIN "Invoice" inv ON (d.notes LIKE '%Invoice: #' || inv.invoiceNumber || '%' OR d.notes LIKE '%invoiceId=' || inv.id || '%')
				    WHERE d.debt_type = 'OWED_TO_ME'
				      AND inv.saleId IS NULL
				      ${from ? "AND dp.payment_date >= ?" : ""}
				      ${to ? "AND dp.payment_date <= ?" : ""}

				    UNION ALL

				    -- Balance at delivery (for non-debit repairs)
				    SELECT (rj."finalCost" - rj."deposit") as amount
				    FROM "RepairJob" rj
				    LEFT JOIN "Invoice" inv ON inv."repairJobId" = rj.id
				    WHERE rj.status = 'DELIVERED' AND rj."deletedAt" IS NULL
				      AND (inv.id IS NULL OR inv.status = 'PAID')
				      AND (rj."finalCost" - rj."deposit") > 0
				      ${from ? "AND rj.deliveredAt >= ?" : ""}
				      ${to ? "AND rj.deliveredAt <= ?" : ""}
				 )`,
			...(from ? [from.toISOString()] : []),
			...(to ? [to.toISOString()] : []),
			...(from ? [from.toISOString()] : []),
			...(to ? [to.toISOString()] : []),
			...(from ? [from.toISOString()] : []),
			...(to ? [to.toISOString()] : []),
		),
		prisma.$queryRawUnsafe(
			`SELECT rj."deviceModel" as repairType, SUM(combined.amount) as revenue
			 FROM (
			    SELECT rj.id, rj.deposit as amount FROM "RepairJob" rj WHERE rj.deposit > 0 ${from ? "AND rj.receivedAt >= ?" : ""} ${to ? "AND rj.receivedAt <= ?" : ""}
			    UNION ALL
			    SELECT rj.id, dp.payment_amount FROM "DebtPayment" dp JOIN "Debt" d ON d.id = dp.debt_id JOIN "Invoice" inv ON (d.notes LIKE '%Invoice: #' || inv.invoiceNumber || '%' OR d.notes LIKE '%invoiceId=' || inv.id || '%') JOIN "RepairJob" rj ON rj.id = inv.repairJobId WHERE d.debt_type = 'OWED_TO_ME' AND inv.saleId IS NULL ${from ? "AND dp.payment_date >= ?" : ""} ${to ? "AND dp.payment_date <= ?" : ""}
			    UNION ALL
			    SELECT rj.id, (rj."finalCost" - rj."deposit") FROM "RepairJob" rj LEFT JOIN "Invoice" inv ON inv."repairJobId" = rj.id WHERE rj.status = 'DELIVERED' AND (inv.id IS NULL OR inv.status = 'PAID') AND (rj."finalCost" - rj."deposit") > 0 ${from ? "AND rj.deliveredAt >= ?" : ""} ${to ? "AND rj.deliveredAt <= ?" : ""}
			 ) combined
			 JOIN "RepairJob" rj ON rj.id = combined.id
			 WHERE rj."deletedAt" IS NULL
			 GROUP BY rj."deviceModel"
			 ORDER BY revenue DESC
			 LIMIT 10`,
			...(from ? [from.toISOString()] : []),
			...(to ? [to.toISOString()] : []),
			...(from ? [from.toISOString()] : []),
			...(to ? [to.toISOString()] : []),
			...(from ? [from.toISOString()] : []),
			...(to ? [to.toISOString()] : []),
		),
		prisma.$queryRawUnsafe(
			`SELECT ii.name as name,
				        SUM(combined.amount) as revenue,
				        SUM(combined.quantity) as quantity
			 FROM (
			    -- POS Payments
			    SELECT si."inventoryItemId", si.subtotal * (sp.amount / s."finalAmount") as amount, si.quantity * (sp.amount / s."finalAmount") as quantity, sp."createdAt" as payment_date
			    FROM "SaleItem" si
			    JOIN "Sale" s ON s.id = si."saleId"
			    JOIN "SalePayment" sp ON sp."saleId" = s.id
			    WHERE s.status = 'COMPLETED' AND s."finalAmount" > 0
			      AND COALESCE(sp.reference, '') NOT LIKE 'Debt payment:%'

			    UNION ALL

			    -- Debt Payments
			    SELECT si."inventoryItemId", si.subtotal * (dp.payment_amount / s."finalAmount") as amount, si.quantity * (dp.payment_amount / s."finalAmount") as quantity, dp.payment_date
			    FROM "SaleItem" si
			    JOIN "Sale" s ON s.id = si."saleId"
			    JOIN "Invoice" inv ON inv."saleId" = s.id
			    JOIN "Debt" d ON (d.notes LIKE '%Invoice: #' || inv.invoiceNumber || '%' OR d.notes LIKE '%invoiceId=' || inv.id || '%')
			    JOIN "DebtPayment" dp ON dp.debt_id = d.id
			    WHERE s.status = 'COMPLETED' AND s."finalAmount" > 0
			 ) combined
			 JOIN "InventoryItem" ii ON ii.id = combined."inventoryItemId"
			 WHERE ii."deletedAt" IS NULL
			   ${from ? "AND combined.payment_date >= ?" : ""}
			   ${to ? "AND combined.payment_date <= ?" : ""}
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
		    SELECT day, SUM(amount) as sale_total
		    FROM (
		        SELECT DATE(sp."createdAt") as day, sp.amount
		        FROM "SalePayment" sp
		        JOIN "Sale" s ON s.id = sp."saleId"
		        WHERE s.status = 'COMPLETED'
		          AND COALESCE(sp.reference, '') NOT LIKE 'Debt payment:%'
		          AND datetime(sp."createdAt") >= datetime(?) AND datetime(sp."createdAt") <= datetime(?)

		        UNION ALL

		        SELECT DATE(dp.payment_date) as day, dp.payment_amount as amount
		        FROM "DebtPayment" dp
		        JOIN "Debt" d ON d.id = dp.debt_id
		        JOIN "Invoice" inv ON (d.notes LIKE '%Invoice: #' || inv.invoiceNumber || '%' OR d.notes LIKE '%invoiceId=' || inv.id || '%')
		        WHERE d.debt_type = 'OWED_TO_ME'
		          AND inv.saleId IS NOT NULL
		          AND datetime(dp.payment_date) >= datetime(?) AND datetime(dp.payment_date) <= datetime(?)
		    )
		    GROUP BY day
		 ) s ON s.day = d.day
		 LEFT JOIN (
		    SELECT day, SUM(amount) as repair_total
		    FROM (
		        SELECT DATE(rj.receivedAt) as day, rj.deposit as amount
		        FROM "RepairJob" rj
		        WHERE rj."deletedAt" IS NULL AND rj.deposit > 0
		          AND datetime(rj.receivedAt) >= datetime(?) AND datetime(rj.receivedAt) <= datetime(?)

		        UNION ALL

		        SELECT DATE(dp.payment_date) as day, dp.payment_amount as amount
		        FROM "DebtPayment" dp
		        JOIN "Debt" d ON d.id = dp.debt_id
		        JOIN "Invoice" inv ON (d.notes LIKE '%Invoice: #' || inv.invoiceNumber || '%' OR d.notes LIKE '%invoiceId=' || inv.id || '%')
		        WHERE d.debt_type = 'OWED_TO_ME'
		          AND inv.saleId IS NULL
		          AND datetime(dp.payment_date) >= datetime(?) AND datetime(dp.payment_date) <= datetime(?)

		        UNION ALL

		        SELECT DATE(rj.deliveredAt) as day, (rj."finalCost" - rj."deposit") as amount
		        FROM "RepairJob" rj
		        LEFT JOIN "Invoice" inv ON inv."repairJobId" = rj.id
		        WHERE rj.status = 'DELIVERED' AND rj."deletedAt" IS NULL
		          AND (inv.id IS NULL OR inv.status = 'PAID')
		          AND (rj."finalCost" - rj."deposit") > 0
		          AND datetime(rj.deliveredAt) >= datetime(?) AND datetime(rj.deliveredAt) <= datetime(?)
		    )
		    GROUP BY day
		 ) r ON r.day = d.day
		 ORDER BY d.day ASC`,
		...Array.from({ length: 30 }, (_, index) =>
			format(addDays(fromDate, index), "yyyy-MM-dd"),
		),
		fromDate.toISOString(),
		toDate.toISOString(),
		fromDate.toISOString(),
		toDate.toISOString(),
		fromDate.toISOString(),
		toDate.toISOString(),
		fromDate.toISOString(),
		toDate.toISOString(),
		fromDate.toISOString(),
		toDate.toISOString(),
	);

	return {
		totalRepairRevenue: toNumber(repairAggregateRows?.[0]?.total, 0),
		totalSaleRevenue: toNumber(saleAggregateRows?.[0]?.total, 0),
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
	const filterSql = [
		`"deletedAt" IS NULL`,
		...(from ? [`"paidAt" >= ?`] : []),
		...(to ? [`"paidAt" <= ?`] : []),
	].join(" AND ");
	const filterParams = [
		...(from ? [from.toISOString()] : []),
		...(to ? [to.toISOString()] : []),
	];
	const [totalRows, categoryRows, trendRows] = await Promise.all([
		prisma.$queryRawUnsafe(
			`SELECT COALESCE(SUM("amount"), 0) as total
			 FROM "Expense"
			 WHERE ${filterSql};`,
			...filterParams,
		),
		prisma.$queryRawUnsafe(
			`SELECT "category" as category, COALESCE(SUM("amount"), 0) as amount
			 FROM "Expense"
			 WHERE ${filterSql}
			 GROUP BY "category"
			 ORDER BY amount DESC;`,
			...filterParams,
		),
		prisma.$queryRawUnsafe(
			`SELECT DATE("paidAt") as date, COALESCE(SUM("amount"), 0) as amount
			 FROM "Expense"
			 WHERE ${filterSql}
			 GROUP BY DATE("paidAt")
			 ORDER BY date ASC;`,
			...filterParams,
		),
	]);

	return {
		totalExpenses: toNumber(totalRows?.[0]?.total, 0),
		byCategory: toPlain(categoryRows).map((row) => ({
			category: row.category,
			amount: toNumber(row.amount, 0),
		})),
		trend: toPlain(trendRows).map((row) => ({
			date: row.date,
			amount: toNumber(row.amount, 0),
		})),
	};
};

const getProfitLossInternal = async (prisma, dateRange = {}) => {
	const { from, to } = toDateRange(dateRange);

	const params = [
		...(from ? [from.toISOString()] : []),
		...(to ? [to.toISOString()] : []), // 1. Repair Deposit
		...(from ? [from.toISOString()] : []),
		...(to ? [to.toISOString()] : []), // 2. Debt Payment (Repairs)
		...(from ? [from.toISOString()] : []),
		...(to ? [to.toISOString()] : []), // 3. Repair Balance at Delivery
		...(from ? [from.toISOString()] : []),
		...(to ? [to.toISOString()] : []), // 4. Sale Revenue
		...(from ? [from.toISOString()] : []),
		...(to ? [to.toISOString()] : []), // 4b. Sale Revenue (Debt Payments)
		...(from ? [from.toISOString()] : []),
		...(to ? [to.toISOString()] : []), // 5. Sale Refund
		...(from ? [from.toISOString()] : []),
		...(to ? [to.toISOString()] : []), // 6. Repair COGS
		...(from ? [from.toISOString()] : []),
		...(to ? [to.toISOString()] : []), // 7. Sale COGS
		...(from ? [from.toISOString()] : []),
		...(to ? [to.toISOString()] : []), // 7b. Sale COGS (Debt Payments)
		...(from ? [from.toISOString()] : []),
		...(to ? [to.toISOString()] : []), // 8. Returned Sale COGS
		...(from ? [from.toISOString()] : []),
		...(to ? [to.toISOString()] : []), // 9. Expenses
	];

	const periodsRows = await prisma.$queryRawUnsafe(
		`SELECT
		    period,
		    SUM(revenue) as revenue,
		    SUM(cogs) as cogs,
		    SUM(expenses) as expenses
		FROM (
		    -- 1. Repair Revenue (Initial Deposit)
		    SELECT strftime('%Y-%m', "receivedAt") as period, "deposit" as revenue, 0 as cogs, 0 as expenses
		    FROM "RepairJob"
		    WHERE "deletedAt" IS NULL AND "receivedAt" IS NOT NULL AND "deposit" > 0
		      ${from ? 'AND "receivedAt" >= ?' : ""} ${to ? 'AND "receivedAt" <= ?' : ""}

		    UNION ALL

		    -- 2. Repair Revenue (Balance at Delivery or Debt Payments)
		    -- We include Debt Payments for repairs here.
		    -- Sale payments for sales are handled in branch 4.
		    SELECT strftime('%Y-%m', dp.payment_date) as period, dp.payment_amount as revenue, 0 as cogs, 0 as expenses
		    FROM "DebtPayment" dp
		    JOIN "Debt" d ON d.id = dp.debt_id
		    JOIN "Invoice" inv ON (d.notes LIKE '%Invoice: #' || inv.invoiceNumber || '%' OR d.notes LIKE '%invoiceId=' || inv.id || '%')
		    WHERE d.debt_type = 'OWED_TO_ME'
		      AND inv.saleId IS NULL
		      ${from ? "AND dp.payment_date >= ?" : ""} ${to ? "AND dp.payment_date <= ?" : ""}

		    UNION ALL

		    -- 3. Repair Revenue (At Delivery Payment - for non-debit repairs)
		    -- If a repair is delivered and wasn't a debit, the balance (final - deposit) was paid then.
		    SELECT strftime('%Y-%m', rj."deliveredAt") as period, (rj."finalCost" - rj."deposit") as revenue, 0 as cogs, 0 as expenses
		    FROM "RepairJob" rj
		    LEFT JOIN "Invoice" inv ON inv."repairJobId" = rj.id
		    WHERE rj.status = 'DELIVERED' AND rj."deletedAt" IS NULL AND rj."deliveredAt" IS NOT NULL
		      AND (inv.id IS NULL OR inv.status = 'PAID') -- If it's PAID at delivery, it's not a debit
		      AND (rj."finalCost" - rj."deposit") > 0
		      ${from ? 'AND rj."deliveredAt" >= ?' : ""} ${to ? 'AND rj."deliveredAt" <= ?' : ""}

		    UNION ALL

		    -- 4. Sale Revenue (Actual Payments)
		    SELECT strftime('%Y-%m', sp."createdAt") as period, sp."amount" as revenue, 0 as cogs, 0 as expenses
		    FROM "SalePayment" sp
		    JOIN "Sale" s ON s.id = sp."saleId"
		    WHERE s.status = 'COMPLETED' AND sp."createdAt" IS NOT NULL
		      AND COALESCE(sp.reference, '') NOT LIKE 'Debt payment:%'
		      ${from ? 'AND sp."createdAt" >= ?' : ""} ${to ? 'AND sp."createdAt" <= ?' : ""}

		    UNION ALL

		    -- 4b. Sale Revenue (Debt Payments)
		    SELECT strftime('%Y-%m', dp.payment_date) as period, dp.payment_amount as revenue, 0 as cogs, 0 as expenses
		    FROM "DebtPayment" dp
		    JOIN "Debt" d ON d.id = dp.debt_id
		    JOIN "Invoice" inv ON (d.notes LIKE '%Invoice: #' || inv.invoiceNumber || '%' OR d.notes LIKE '%invoiceId=' || inv.id || '%')
		    WHERE d.debt_type = 'OWED_TO_ME'
		      AND inv.saleId IS NOT NULL
		      ${from ? "AND dp.payment_date >= ?" : ""} ${to ? "AND dp.payment_date <= ?" : ""}

		    UNION ALL

		    -- 5. Repair Refunds (Sale refunds are handled by negative SalePayment in Branch 4)
		    SELECT strftime('%Y-%m', "createdAt") as period, -("amount") as revenue, 0 as cogs, 0 as expenses
		    FROM "RefundRecord"
		    WHERE "sourceType" = 'REPAIR' AND "createdAt" IS NOT NULL
		      ${from ? 'AND "createdAt" >= ?' : ""} ${to ? 'AND "createdAt" <= ?' : ""}

		    UNION ALL

		    -- 6. Repair COGS (Parts cost - Recognized ONLY when fully paid)
		    SELECT strftime('%Y-%m', COALESCE(inv."paidAt", rj."deliveredAt")) as period,
		           0 as revenue,
		           (SELECT SUM(rjp.quantity * rjp."inventoryCost") FROM "RepairJobPart" rjp WHERE rjp."repairJobId" = rj.id) as cogs,
		           0 as expenses
		    FROM "RepairJob" rj
		    LEFT JOIN "Invoice" inv ON inv."repairJobId" = rj.id
		    WHERE rj.status = 'DELIVERED' AND rj."deletedAt" IS NULL
		      AND (inv.id IS NULL OR inv.status = 'PAID') -- Profit recognized only when paid
		      ${from ? 'AND COALESCE(inv."paidAt", rj."deliveredAt") >= ?' : ""}
		      ${to ? 'AND COALESCE(inv."paidAt", rj."deliveredAt") <= ?' : ""}

		    UNION ALL

		    -- 7. Sale COGS (Full Cost Recovery Logic - POS Payments)
		    -- Each payment is COGS until the total price is reached, then the last payment carries the profit.
		    SELECT strftime('%Y-%m', sp."createdAt") as period,
		           0 as revenue,
		           CASE
		             -- If not yet fully paid (Current running total < Sale total), COGS = Revenue (Profit 0)
		             WHEN (SELECT COALESCE(SUM(sp2.amount), 0) FROM "SalePayment" sp2 WHERE sp2."saleId" = s.id AND COALESCE(sp2.reference, '') NOT LIKE 'Debt payment:%' AND sp2.id <= sp.id) < s."finalAmount"
		               THEN sp.amount
		             -- If this is the payment that completes the sale, COGS = Remaining Cost
		             WHEN (SELECT COALESCE(SUM(sp2.amount), 0) FROM "SalePayment" sp2 WHERE sp2."saleId" = s.id AND COALESCE(sp2.reference, '') NOT LIKE 'Debt payment:%' AND sp2.id < sp.id) < s."finalAmount"
		               THEN sp.amount - (s."finalAmount" - (SELECT SUM(si2.quantity * COALESCE(si2."unitCost", ii2."costPrice"))
		                                                   FROM "SaleItem" si2
		                                                   JOIN "InventoryItem" ii2 ON ii2.id = si2."inventoryItemId"
		                                                   WHERE si2."saleId" = s.id))
		             -- Already fully paid
		             ELSE 0
		           END as cogs,
		           0 as expenses
		    FROM "SalePayment" sp
		    JOIN "Sale" s ON s.id = sp."saleId"
		    WHERE s.status = 'COMPLETED' AND sp."createdAt" IS NOT NULL
		      AND COALESCE(sp.reference, '') NOT LIKE 'Debt payment:%'
		      ${from ? 'AND sp."createdAt" >= ?' : ""} ${to ? 'AND sp."createdAt" <= ?' : ""}

		    UNION ALL

		    -- 7b. Sale COGS (Full Cost Recovery Logic - Debt Payments)
		    SELECT strftime('%Y-%m', dp.payment_date) as period,
		           0 as revenue,
		           CASE
		             -- If running total < finalAmount, COGS = Revenue (Profit 0)
		             WHEN (COALESCE((SELECT SUM(amount) FROM "SalePayment" WHERE "saleId" = s.id AND COALESCE(reference, '') NOT LIKE 'Debt payment:%'), 0) +
		                   COALESCE((SELECT SUM(payment_amount) FROM "DebtPayment" dp2 WHERE dp2.debt_id = d.id AND dp2.id <= dp.id), 0)) < s."finalAmount"
		               THEN dp.payment_amount
		             -- If THIS payment crosses the finalAmount, COGS = remaining cost
		             WHEN (COALESCE((SELECT SUM(amount) FROM "SalePayment" WHERE "saleId" = s.id AND COALESCE(reference, '') NOT LIKE 'Debt payment:%'), 0) +
		                   COALESCE((SELECT SUM(payment_amount) FROM "DebtPayment" dp2 WHERE dp2.debt_id = d.id AND dp2.id < dp.id), 0)) < s."finalAmount"
		               THEN dp.payment_amount - (s."finalAmount" - (SELECT SUM(si2.quantity * COALESCE(si2."unitCost", ii2."costPrice"))
		                                                   FROM "SaleItem" si2
		                                                   JOIN "InventoryItem" ii2 ON ii2.id = si2."inventoryItemId"
		                                                   WHERE si2."saleId" = s.id))
		             ELSE 0
		           END as cogs,
		           0 as expenses
		    FROM "DebtPayment" dp
		    JOIN "Debt" d ON d.id = dp.debt_id
		    JOIN "Invoice" inv ON (d.notes LIKE '%Invoice: #' || inv.invoiceNumber || '%' OR d.notes LIKE '%invoiceId=' || inv.id || '%')
		    JOIN "Sale" s ON s.id = inv.saleId
		    WHERE d.debt_type = 'OWED_TO_ME' AND s.status = 'COMPLETED'
		      ${from ? "AND dp.payment_date >= ?" : ""} ${to ? "AND dp.payment_date <= ?" : ""}

		    UNION ALL

		    -- 8. Returned Sale COGS (Cost Restoration)
		    SELECT strftime('%Y-%m', r."createdAt") as period, 0 as revenue, -(ri.quantity * COALESCE(si."unitCost", 0)) as cogs, 0 as expenses
		    FROM "ReturnItem" ri
		    JOIN "Return" r ON r.id = ri."returnId"
		    JOIN "SaleItem" si ON si.id = ri."saleItemId"
		    JOIN "Sale" s ON s.id = si."saleId"
		    WHERE r."createdAt" IS NOT NULL AND s.status NOT IN ('VOIDED', 'CANCELLED')
		      ${from ? 'AND r."createdAt" >= ?' : ""} ${to ? 'AND r."createdAt" <= ?' : ""}

		    UNION ALL

		    -- 9. Expenses
		    SELECT strftime('%Y-%m', "paidAt") as period, 0 as revenue, 0 as cogs, "amount" as expenses
		    FROM "Expense"
		    WHERE "deletedAt" IS NULL AND "paidAt" IS NOT NULL
		      ${from ? 'AND "paidAt" >= ?' : ""} ${to ? 'AND "paidAt" <= ?' : ""}
		)
		WHERE period IS NOT NULL
		GROUP BY period
		ORDER BY period ASC`,
		...params, // The combined array of parameters
	);

	let totalRevenue = 0;
	let totalCOGS = 0;
	let totalExpenses = 0;

	const periods = toPlain(periodsRows).map((row) => {
		const periodRevenue = Math.max(0, toNumber(row.revenue, 0));
		const periodCogs = Math.max(0, toNumber(row.cogs, 0));
		const periodExpenses = Math.max(0, toNumber(row.expenses, 0));

		totalRevenue += periodRevenue;
		totalCOGS += periodCogs;
		totalExpenses += periodExpenses;

		const periodGrossProfit = periodRevenue - periodCogs;
		const periodNetProfit = periodGrossProfit - periodExpenses;
		return {
			period: row.period,
			revenue: periodRevenue,
			cogs: periodCogs,
			grossProfit: periodGrossProfit,
			expenses: periodExpenses,
			netProfit: periodNetProfit,
		};
	});

	const grossProfit = totalRevenue - totalCOGS;
	const netProfit = grossProfit - totalExpenses;
	const grossMarginPct =
		totalRevenue > 0 ? (grossProfit / totalRevenue) * 100 : 0;
	const netMarginPct = totalRevenue > 0 ? (netProfit / totalRevenue) * 100 : 0;

	return {
		totalRevenue,
		totalIncome: totalRevenue, // retained for backwards compatibility
		totalExpenses,
		totalCOGS,
		cogs: totalCOGS, // retained for backwards compatibility
		grossProfit,
		grossMarginPct,
		grossMarginPercent: grossMarginPct, // retained for backwards compatibility
		netProfit,
		netMarginPct,
		periods,
	};
};

const getInventoryReportInternal = async (prisma) => {
	const [stockValueRows, inventoryItems, deadStockRows, mostUsedPartsRows] =
		await Promise.all([
			prisma.$queryRawUnsafe(
				`SELECT COALESCE(SUM("costPrice" * quantity), 0) as stockValue
				 FROM "InventoryItem"
				 WHERE "deletedAt" IS NULL`,
			),
			prisma.inventoryItem.findMany({
				where: {
					deletedAt: null,
				},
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
			 WHERE ii."deletedAt" IS NULL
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
			 WHERE ii."deletedAt" IS NULL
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
			   AND "deletedAt" IS NULL
			   AND "deliveredAt" IS NOT NULL
			   ${from ? 'AND "deliveredAt" >= ?' : ""}
			   ${to ? 'AND "deliveredAt" <= ?' : ""}`,
			...(from ? [from.toISOString()] : []),
			...(to ? [to.toISOString()] : []),
		),
		prisma.repairJob.groupBy({
			by: ["status"],
			where: {
				deletedAt: null,
				...(from || to
					? {
							receivedAt: {
								...(from ? { gte: from } : {}),
								...(to ? { lte: to } : {}),
							},
						}
					: {}),
			},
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
			   AND rj."deletedAt" IS NULL
			   AND t."deletedAt" IS NULL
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

const backfillLinkedDebtSalePayments = async (prisma) => {
	try {
		await prisma.$transaction(async (tx) => {
			const rows = await tx.$queryRawUnsafe(
				`SELECT
				   dp.id as debtPaymentId,
				   dp.payment_amount as paymentAmount,
				   dp.payment_date as paymentDate,
				   d.notes as debtNotes,
				   i.id as invoiceId,
				   i."saleId" as saleId,
				   s."paymentMethod" as paymentMethod
				 FROM "DebtPayment" dp
				 JOIN "Debt" d ON d.id = dp.debt_id
				 JOIN "Invoice" i
				   ON d.notes LIKE ('%AUTO_DEBT|invoiceId=' || i.id || '%')
				  AND i."saleId" IS NOT NULL
				 JOIN "Sale" s ON s.id = i."saleId"
				 WHERE COALESCE(dp.payment_amount, 0) > 0;`,
			);

			let insertedCount = 0;
			for (const row of rows || []) {
				const link = parseAutoDebtLink(row.debtNotes);
				const invoiceId = toNumber(row.invoiceId, 0);
				const saleId = toNumber(row.saleId, 0);
				const debtPaymentId = toNumber(row.debtPaymentId, 0);
				const amount = roundMoney(row.paymentAmount);
				const paymentDate = asNullableDate(row.paymentDate);
				if (
					!link ||
					link.invoiceId !== invoiceId ||
					saleId < 1 ||
					debtPaymentId < 1 ||
					!(amount > 0) ||
					!paymentDate
				) {
					continue;
				}

				const reference = `Debt payment: debtPayment ${debtPaymentId} invoice ${invoiceId}`;
				const existingRows = await tx.$queryRawUnsafe(
					`SELECT id
					 FROM "SalePayment"
					 WHERE "saleId" = ?
					   AND (
					     reference = ?
					     OR (
					       reference LIKE 'Debt payment:%'
					       AND ABS(COALESCE(amount, 0) - ?) < 0.0001
					       AND datetime("createdAt") = datetime(?)
					     )
					   )
					 LIMIT 1;`,
					saleId,
					reference,
					amount,
					paymentDate.toISOString(),
				);
				if (existingRows?.[0]?.id) {
					continue;
				}

				await tx.salePayment.create({
					data: {
						saleId,
						method: normalizePaymentMethod(row.paymentMethod || "CASH"),
						amount,
						reference,
						createdAt: paymentDate,
					},
				});
				insertedCount += 1;
			}
			if (insertedCount > 0) {
				console.log(
					`Backfilled ${insertedCount} linked debt sale payment record(s).`,
				);
			}
		});
	} catch (error) {
		console.error("Failed to backfill linked debt sale payments:", error);
	}
};

const ensureCurrentRuntimeSchema = async (
	prisma,
	{ backupBeforeMigration = true } = {},
) => {
	const runtimePath = getRuntimeDatabasePath();
	const beforeSnapshot = await getSchemaSnapshot(prisma);
	const needsMigration = await databaseNeedsRuntimeMigration(prisma);
	const backupPath =
		backupBeforeMigration && needsMigration
			? await createDatabaseFileBackup(
					runtimePath,
					"backup-before-migration",
				)
			: null;
	const startedAt = new Date();
	const warnings = [];
	const errors = [];
	let repairCounts = {};
	let afterSnapshot = beforeSnapshot;

	try {
		await ensureMigrationMetadataSchema(prisma);
		await ensureAuthSchema(prisma);
		await ensureAuthSecuritySchema(prisma);
		await ensureInvoiceCashierColumn(prisma);
		await ensurePosEnhancementSchema(prisma);
		await ensureFinancialReportingSchema(prisma);
		await ensureElectronicServicesSchema(prisma);
		await ensureRefundSchema(prisma);
		await ensureRepairReturnSchema(prisma);
		await ensureInventoryCategorySchema(prisma);
		await ensureExpenseCategorySchema(prisma);
		await ensureWhatsAppSchema(prisma);
		await ensureDebtReminderSchema(prisma);
		await ensureSoftDeleteSchema(prisma);
		await ensureAuditLogSchema(prisma);
		await ensureRepairManualPartSchema(prisma);
		await ensureRepairServiceSchema(prisma);
		await ensureRepairPriorityMigration(prisma);
		await ensureReturnAndLedgerSchema(prisma);
		await ensureInventoryAdjustmentSchema(prisma);
		const mediaMigrationReport = await migrateStoredMediaPaths(prisma);

		const repairResult = await runDatabaseRepair(prisma);
		repairCounts = repairResult.repairCounts;
		warnings.push(...repairResult.warnings);

		await backfillLinkedDebtSalePayments(prisma);
		await ensureDefaultSettings(prisma);
		await ensureDefaultAuthUsers(prisma);
		await ensureDefaultWalkInCustomer(prisma);

		const storedVersion = await getStoredSchemaVersion(prisma);
		if (storedVersion !== CURRENT_DATABASE_SCHEMA_VERSION) {
			await prisma.$executeRawUnsafe(
				`INSERT INTO "${SCHEMA_MIGRATIONS_TABLE}" ("version", "name")
				 VALUES (?, ?);`,
				CURRENT_DATABASE_SCHEMA_VERSION,
				"runtime-schema-repair",
			);
		}

		afterSnapshot = await getSchemaSnapshot(prisma);
		const schemaDiff = diffSchemaSnapshots(beforeSnapshot, afterSnapshot);
		const repairedRecords = Object.values(repairCounts).reduce(
			(sum, value) => sum + toNumber(value, 0),
			0,
		);
		const summary = {
			fromVersion: beforeSnapshot.version,
			toVersion: CURRENT_DATABASE_SCHEMA_VERSION,
			migrationsRun:
				needsMigration || repairedRecords > 0
					? ["runtime-schema-repair"]
					: [],
			tablesAdded: schemaDiff.tablesAdded,
			columnsAdded: schemaDiff.columnsAdded,
			indexesAdded: schemaDiff.indexesAdded,
			repairCounts,
			mediaMigrationReport,
			repairedRecords,
		};

		if (
			needsMigration ||
			repairedRecords > 0 ||
			warnings.length > 0 ||
			schemaDiff.tablesAdded.length > 0 ||
			schemaDiff.columnsAdded.length > 0 ||
			schemaDiff.indexesAdded.length > 0
		) {
			await prisma.$executeRawUnsafe(
				`INSERT INTO "${MIGRATION_REPORTS_TABLE}" (
					"started_at",
					"finished_at",
					"from_version",
					"to_version",
					"backup_path",
					"summary_json",
					"warnings_json",
					"errors_json"
				) VALUES (?, ?, ?, ?, ?, ?, ?, ?);`,
				startedAt.toISOString(),
				new Date().toISOString(),
				beforeSnapshot.version,
				CURRENT_DATABASE_SCHEMA_VERSION,
				backupPath,
				JSON.stringify(summary),
				JSON.stringify(warnings),
				JSON.stringify(errors),
			);
		}

		return {
			...summary,
			backupPath,
			warnings,
			errors,
		};
	} catch (error) {
		errors.push(error?.message || "Unknown database migration error.");
		try {
			await ensureMigrationMetadataSchema(prisma);
			await prisma.$executeRawUnsafe(
				`INSERT INTO "${MIGRATION_REPORTS_TABLE}" (
					"started_at",
					"finished_at",
					"from_version",
					"to_version",
					"backup_path",
					"summary_json",
					"warnings_json",
					"errors_json"
				) VALUES (?, ?, ?, ?, ?, ?, ?, ?);`,
				startedAt.toISOString(),
				new Date().toISOString(),
				beforeSnapshot.version,
				afterSnapshot.version,
				backupPath,
				JSON.stringify({
					fromVersion: beforeSnapshot.version,
					toVersion: afterSnapshot.version,
					repairCounts,
				}),
				JSON.stringify(warnings),
				JSON.stringify(errors),
			);
		} catch (reportError) {
			console.error("Failed to write migration failure report:", reportError);
		}
		throw error;
	}
};

export const initializeDatabase = async ({
	restoreMissingSchemaFromBootstrap = true,
} = {}) => {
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
		if (!restoreMissingSchemaFromBootstrap) {
			throw error;
		}
		if (runtimePath !== ":memory:" && fssync.existsSync(runtimePath)) {
			await createDatabaseFileBackup(runtimePath, "backup-before-migration");
		}
		const restored = await restoreRuntimeDatabaseFromBootstrap({
			overwrite: true,
		});
		if (!restored) {
			throw error;
		}
		console.warn(
			"Database schema missing. Restored runtime database from bootstrap.",
		);
		prisma = await getPrismaClient();
		await verifySchema(prisma);
	}
	return ensureCurrentRuntimeSchema(prisma);
};

const ensureRepairPriorityMigration = async (prisma) => {
	// Migrate any existing LOW to NORMAL and HIGH to URGENT
	// Bypass Prisma's enum validation during migration by using raw SQL
	try {
		await prisma.$executeRawUnsafe(
			`UPDATE "RepairJob" SET "priority" = 'NORMAL' WHERE "priority" = 'LOW';`,
		);
		await prisma.$executeRawUnsafe(
			`UPDATE "RepairJob" SET "priority" = 'URGENT' WHERE "priority" = 'HIGH';`,
		);
	} catch (error) {
		console.error("Failed to migrate repair priorities:", error);
	}
};

const migrateStoredMediaPaths = async (prisma) => {
	await ensureUploadsDirs();
	const [inventoryRows, repairPhotoRows, expenseRows] = await Promise.all([
		prisma.$queryRawUnsafe(
			`SELECT id, "imagePath" as path
			 FROM "InventoryItem"
			 WHERE "imagePath" IS NOT NULL AND TRIM("imagePath") <> '';`,
		),
		prisma.$queryRawUnsafe(
			`SELECT id, "filePath" as path
			 FROM "RepairPhoto"
			 WHERE "filePath" IS NOT NULL AND TRIM("filePath") <> '';`,
		),
		prisma.$queryRawUnsafe(
			`SELECT id, "receiptPath" as path
			 FROM "Expense"
			 WHERE "receiptPath" IS NOT NULL AND TRIM("receiptPath") <> '';`,
		),
	]);

	const inventoryReport = await migrateLegacyImagePaths(
		(inventoryRows || []).map((row) => ({
			id: row.id,
			path: row.path,
			kind: "products",
		})),
		(row, nextPath) =>
			prisma.$executeRawUnsafe(
				`UPDATE "InventoryItem" SET "imagePath" = ? WHERE id = ?;`,
				nextPath,
				row.id,
			),
	);
	const repairReport = await migrateLegacyImagePaths(
		(repairPhotoRows || []).map((row) => ({
			id: row.id,
			path: row.path,
			kind: "repairs",
		})),
		(row, nextPath) =>
			prisma.$executeRawUnsafe(
				`UPDATE "RepairPhoto" SET "filePath" = ? WHERE id = ?;`,
				nextPath,
				row.id,
			),
	);
	const expenseReport = await migrateLegacyImagePaths(
		(expenseRows || []).map((row) => ({
			id: row.id,
			path: row.path,
			kind: "receipts",
		})),
		(row, nextPath) =>
			prisma.$executeRawUnsafe(
				`UPDATE "Expense" SET "receiptPath" = ? WHERE id = ?;`,
				nextPath,
				row.id,
			),
	);

	const updatedRecords =
		inventoryReport.updated + repairReport.updated + expenseReport.updated;
	if (updatedRecords > 0) {
		console.log("Migrated media paths to relative uploads paths:", {
			inventory: inventoryReport,
			repairs: repairReport,
			expenses: expenseReport,
		});
	}
	return {
		inventory: inventoryReport,
		repairs: repairReport,
		expenses: expenseReport,
	};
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

	try {
		const isWindows = process.platform === "win32";
		const tempStagingDir = path.join(
			app.getPath("temp"),
			`uno-backup-${Date.now()}`,
		);
		await fs.mkdir(tempStagingDir, { recursive: true });

		const dbSource = getRuntimeDatabasePath();
		if (fssync.existsSync(dbSource)) {
			await fs.copyFile(dbSource, path.join(tempStagingDir, "database.sqlite"));
		}

		const userDataPath = app.getPath("userData");
		for (const dir of MEDIA_BACKUP_DIRECTORIES) {
			const sourceDir = path.join(userDataPath, dir);
			if (fssync.existsSync(sourceDir)) {
				await fs.cp(sourceDir, path.join(tempStagingDir, dir), {
					recursive: true,
					force: true,
				});
			}
		}
		await fs.writeFile(
			path.join(tempStagingDir, "metadata.json"),
			JSON.stringify(
				{
					app: "Uno Lite System",
					format: "sqlite-plus-uploads",
					createdAt: new Date().toISOString(),
					mediaDirectories: MEDIA_BACKUP_DIRECTORIES,
				},
				null,
				2,
			),
			"utf8",
		);

		if (isWindows) {
			await execAsync(`tar.exe -a -c -f "${outputPath}" *`, {
				cwd: tempStagingDir,
			});
		} else {
			await execAsync(`zip -rq "${outputPath}" .`, {
				cwd: tempStagingDir,
			});
		}

		await fs
			.rm(tempStagingDir, { recursive: true, force: true })
			.catch(() => {});
	} catch (error) {
		console.error("Backup failed:", error);
		throw error;
	} finally {
		await initializeDatabase();
	}

	await logAuditAction({
		action: "BACKUP_CREATED",
		module: "Settings",
		entityType: "backup",
		entityLabel: outputPath,
		newValue: { outputPath },
		details: `Database backup created at ${outputPath}.`,
	});
	return { outputPath };
};

const withRuntimeDatabasePath = async (databasePath, callback) => {
	const previousRuntimeDatabasePath = runtimeDatabasePath;
	await closeDatabase();
	runtimeDatabasePath = databasePath;
	try {
		return await callback();
	} finally {
		await closeDatabase();
		runtimeDatabasePath = previousRuntimeDatabasePath;
	}
};

const extractRestoreCandidate = async (inputPath) => {
	const tempRestoreDir = path.join(
		app.getPath("temp"),
		`uno-restore-${Date.now()}`,
	);
	await fs.mkdir(tempRestoreDir, { recursive: true });

	if (inputPath.toLowerCase().endsWith(".zip")) {
		const isWindows = process.platform === "win32";
		if (isWindows) {
			await execAsync(`tar.exe -xf "${inputPath}" -C "${tempRestoreDir}"`);
		} else {
			await execAsync(`unzip -q -o "${inputPath}" -d "${tempRestoreDir}"`);
		}
		const extractedDbPath = path.join(tempRestoreDir, "database.sqlite");
		if (!fssync.existsSync(extractedDbPath)) {
			throw new Error("Invalid backup format: database.sqlite not found.");
		}
		return {
			tempRestoreDir,
			databasePath: extractedDbPath,
			mediaRootPath: tempRestoreDir,
		};
	}

	const candidateDbPath = path.join(tempRestoreDir, "database.sqlite");
	await fs.copyFile(inputPath, candidateDbPath);
	return {
		tempRestoreDir,
		databasePath: candidateDbPath,
		mediaRootPath: null,
	};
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
	let tempRestoreDir = null;
	let migrationReport = null;
	let mediaValidationReport = null;
	let preRestoreBackupPath = null;

	try {
		const candidate = await extractRestoreCandidate(inputPath);
		tempRestoreDir = candidate.tempRestoreDir;
		migrationReport = await withRuntimeDatabasePath(
			candidate.databasePath,
			async () =>
				initializeDatabase({ restoreMissingSchemaFromBootstrap: false }),
		);

		const targetRuntimePath = getRuntimeDatabasePath();
		preRestoreBackupPath = await createDatabaseFileBackup(
			targetRuntimePath,
			"backup-before-restore",
		);
		await closeDatabase();
		await removeSqliteDatabaseFiles(targetRuntimePath);
		await fs.copyFile(candidate.databasePath, targetRuntimePath);

		if (candidate.mediaRootPath) {
			const userDataPath = app.getPath("userData");
			for (const dir of MEDIA_BACKUP_DIRECTORIES) {
				const extractedDir = path.join(candidate.mediaRootPath, dir);
				if (fssync.existsSync(extractedDir)) {
					const targetDir = path.join(userDataPath, dir);
					await fs.mkdir(path.dirname(targetDir), { recursive: true });
					await fs.cp(extractedDir, targetDir, {
						recursive: true,
						force: true,
					});
				}
			}
		}
	} catch (error) {
		console.error("Restore failed:", error);
		throw error;
	} finally {
		if (tempRestoreDir) {
			await fs.rm(tempRestoreDir, { recursive: true, force: true }).catch(() => {});
		}
		migrationReport = await initializeDatabase();
	}
	mediaValidationReport = await validateMediaAfterRestore(await getPrismaClient());

	await logAuditAction({
		action: "BACKUP_RESTORED",
		module: "Settings",
		entityType: "backup",
		entityLabel: inputPath,
		newValue: {
			restoredFrom: inputPath,
			migrationReport,
			mediaValidationReport,
			preRestoreBackupPath,
		},
		details: `Database restored from ${inputPath}.`,
		isSuspicious: true,
	});
	return {
		restoredFrom: inputPath,
		migrationReport,
		mediaValidationReport,
		preRestoreBackupPath,
	};
};

export const resetDatabase = async () => {
	const prisma = await getPrismaClient();

	try {
		await prisma.$transaction(async (tx) => {
			const deleteRuntimeTable = async (tableName) => {
				try {
					await tx.$executeRawUnsafe(`DELETE FROM "${tableName}";`);
				} catch (_) {}
			};

			// Clear runtime SQL tables that reference core Prisma models.
			// These tables are created outside Prisma schema and can block deletes.
			await deleteRuntimeTable("RepairPartReturn");
			await deleteRuntimeTable("RepairReturn");
			await deleteRuntimeTable("PurchaseOrderItem");
			await deleteRuntimeTable("PurchaseOrder");
			await deleteRuntimeTable("InventoryItemCategoryLink");
			await deleteRuntimeTable("RefundRecord");
			await deleteRuntimeTable("DebtPayment");
			await deleteRuntimeTable("Debt");

			await tx.repairStatusHistory.deleteMany();
			await tx.repairPhoto.deleteMany();
			await tx.repairJobPart.deleteMany();
			await tx.returnItem.deleteMany();
			await tx.return.deleteMany();
			await tx.salePayment.deleteMany();
			await tx.saleItem.deleteMany();
			await tx.stockAdjustmentLog.deleteMany();
			await tx.loyaltyLedger.deleteMany();
			await tx.taxRecord.deleteMany();
			await tx.employeeLedger.deleteMany();
			await tx.whatsAppMessageLog.deleteMany();
			await tx.expense.deleteMany();
			await tx.inventoryAdjustment.deleteMany();
			await tx.damagedStock.deleteMany();
			await tx.invoice.deleteMany();
			await tx.repairJob.deleteMany();
			await tx.sale.deleteMany();

			await tx.inventoryItem.deleteMany();
			await tx.customer.deleteMany();
			await tx.technician.deleteMany();
			await tx.supplier.deleteMany();
		});
		await ensureDefaultWalkInCustomer(prisma);
	} catch (error) {
		console.error("Database reset failed:", error);
		throw error;
	}
	await logAuditAction({
		action: "DATABASE_RESET",
		module: "Settings",
		entityType: "database",
		entityLabel: "runtime",
		newValue: { resetAt: new Date().toISOString() },
		details: "Database reset to factory defaults.",
		isSuspicious: true,
	});
	return { ok: true };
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
	const credential = normalizePinText(payload?.pin ?? payload?.password);
	if (!username) {
		throw new Error("Username is required.");
	}

	const user = await prisma.appUser.findUnique({
		where: { username },
	});
	if (!user || !user.isActive) {
		await logDomainAction(prisma, {
			action: "USER_LOGIN_FAILED",
			module: "Auth",
			userId: user?.id || SYSTEM_AUDIT_USER_ID,
			userName: user?.username || username || SYSTEM_AUDIT_USER_NAME,
			userRole: user?.role || "UNKNOWN",
			entityType: "app_user",
			entityId: user?.id || null,
			entityLabel: username || null,
			newValue: { username },
			details: "Invalid username or PIN.",
			isSuspicious: true,
		});
		throw new Error("Invalid username or PIN.");
	}

	const lockExpiry = user.lockedUntil ? new Date(user.lockedUntil) : null;
	if (lockExpiry && lockExpiry.getTime() > Date.now()) {
		await logDomainAction(prisma, {
			action: "USER_LOCKED",
			module: "Auth",
			userId: user.id,
			userName: user.username,
			userRole: user.role,
			entityType: "app_user",
			entityId: user.id,
			entityLabel: user.username,
			newValue: { lockedUntil: lockExpiry.toISOString() },
			details: `Account is locked until ${lockExpiry.toLocaleString()}.`,
			isSuspicious: true,
		});
		throw new Error("Account is temporarily locked due to failed logins.");
	}

	if (!verifyUserPassword(credential, user.passwordHash)) {
		const failedLoginAttempts = toNumber(user.failedLoginAttempts, 0) + 1;
		const shouldLock = failedLoginAttempts >= LOGIN_LOCK_THRESHOLD;
		const lockedUntil = shouldLock
			? new Date(Date.now() + LOGIN_LOCK_MINUTES * 60 * 1000)
			: null;
		await prisma.appUser.update({
			where: { id: user.id },
			data: {
				failedLoginAttempts,
				lockedUntil,
			},
		});
		await logDomainAction(prisma, {
			action: "USER_LOGIN_FAILED",
			module: "Auth",
			userId: user.id,
			userName: user.username,
			userRole: user.role,
			entityType: "app_user",
			entityId: user.id,
			entityLabel: user.username,
			newValue: {
				failedLoginAttempts,
				lockedUntil: lockedUntil ? lockedUntil.toISOString() : null,
			},
			details: shouldLock
				? `Login failed. Account locked after ${failedLoginAttempts} attempts.`
				: `Login failed (${failedLoginAttempts}/${LOGIN_LOCK_THRESHOLD}).`,
			isSuspicious: failedLoginAttempts >= LOGIN_LOCK_THRESHOLD,
		});
		if (shouldLock) {
			await logDomainAction(prisma, {
				action: "USER_LOCKED",
				module: "Auth",
				userId: user.id,
				userName: user.username,
				userRole: user.role,
				entityType: "app_user",
				entityId: user.id,
				entityLabel: user.username,
				oldValue: {
					failedLoginAttempts: toNumber(user.failedLoginAttempts, 0),
					lockedUntil: user.lockedUntil
						? new Date(user.lockedUntil).toISOString()
						: null,
				},
				newValue: {
					failedLoginAttempts,
					lockedUntil: lockedUntil ? lockedUntil.toISOString() : null,
				},
				details: `Account locked for ${LOGIN_LOCK_MINUTES} minutes after repeated failures.`,
				isSuspicious: true,
			});
		}
		throw new Error("Invalid username or PIN.");
	}

	const nextUser = await prisma.appUser.update({
		where: { id: user.id },
		data: {
			lastLoginAt: new Date(),
			failedLoginAttempts: 0,
			lockedUntil: null,
		},
	});
	await logDomainAction(prisma, {
		action: "USER_LOGIN",
		module: "Auth",
		userId: nextUser.id,
		userName: nextUser.username,
		userRole: nextUser.role,
		entityType: "app_user",
		entityId: nextUser.id,
		entityLabel: nextUser.username,
		oldValue: {
			lastLoginAt: user.lastLoginAt
				? new Date(user.lastLoginAt).toISOString()
				: null,
		},
		newValue: {
			lastLoginAt: nextUser.lastLoginAt
				? new Date(nextUser.lastLoginAt).toISOString()
				: null,
		},
		details: "User logged in successfully.",
	});
	return sanitizeAuthUser(nextUser);
};

export const createAuthUser = async (payload) => {
	const prisma = await getPrismaClient();
	const username = assertValidUsername(payload?.username);
	const hasPinField = Object.hasOwn(payload || {}, "pin");
	const credentialSource = hasPinField ? payload?.pin : payload?.password;
	const password = assertValidAuthPin(credentialSource, "PIN");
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
		await logDomainAction(prisma, {
			action: "USER_CREATED",
			module: "Auth",
			entityType: "app_user",
			entityId: created.id,
			entityLabel: created.username,
			newValue: sanitizeAuthUser(created),
			details: `User "${created.username}" created.`,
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

	const hasPasswordField = Object.hasOwn(payload || {}, "password");
	const hasPinField = Object.hasOwn(payload || {}, "pin");
	const hasCredentialUpdate = hasPasswordField || hasPinField;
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
					hasPinField
						? assertValidAuthPin(payload?.pin, "PIN")
						: assertValidAuthPin(payload?.password, "PIN"),
				)
			: undefined,
	};

	try {
		const updated = await prisma.appUser.update({
			where: { id: userId },
			data,
		});
		await logDomainAction(prisma, {
			action: "USER_UPDATED",
			module: "Auth",
			entityType: "app_user",
			entityId: updated.id,
			entityLabel: updated.username,
			oldValue: sanitizeAuthUser(existingUser),
			newValue: sanitizeAuthUser(updated),
			details: `User "${updated.username}" updated.`,
			isSuspicious:
				existingUser.role !== updated.role ||
				existingUser.isActive !== updated.isActive,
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

	const updated = await prisma.appUser.update({
		where: { id: user.id },
		data: {
			isActive: false,
		},
	});
	await logDomainAction(prisma, {
		action: "USER_DELETED",
		module: "Auth",
		entityType: "app_user",
		entityId: updated.id,
		entityLabel: updated.username,
		oldValue: sanitizeAuthUser(user),
		newValue: sanitizeAuthUser(updated),
		details: `User "${updated.username}" disabled by admin.`,
		isSuspicious: true,
	});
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
			passwordHash: hashUserPassword(
				assertValidAuthPin(nextPassword, "New PIN"),
			),
			failedLoginAttempts: 0,
			lockedUntil: null,
		},
	});
	await logDomainAction(prisma, {
		action: "USER_UPDATED",
		module: "Auth",
		entityType: "app_user",
		entityId: updated.id,
		entityLabel: updated.username,
		oldValue: { passwordChanged: false },
		newValue: { passwordChanged: true },
		details: "User PIN updated.",
	});
	return sanitizeAuthUser(updated);
};

const getWhatsAppSettingsSnapshot = async (prisma) => {
	const settings = await prisma.appSetting.findUnique({ where: { id: 1 } });
	return {
		enabled: Boolean(settings?.whatsappEnabled),
		autoSendStatusUpdates: Boolean(settings?.whatsappAutoSendStatusUpdates),
		sendOnlyOptedIn: Boolean(settings?.whatsappSendOnlyOptedIn),
		defaultCountryCode: normalizeCountryCodeDigits(
			settings?.whatsappDefaultCountryCode || "",
		),
		phoneNumberId: normalizeText(settings?.whatsappPhoneNumberId),
		accessToken: normalizeText(settings?.whatsappAccessToken),
		statusTemplate:
			asNullableText(settings?.whatsappStatusTemplate) ||
			DEFAULT_WHATSAPP_STATUS_TEMPLATE,
		shopName: normalizeText(settings?.shopName) || "Our service center",
	};
};

const createWhatsAppLog = async (prisma, payload = {}) => {
	try {
		await prisma.whatsAppMessageLog.create({
			data: {
				customerId: payload.customerId || null,
				repairJobId: payload.repairJobId || null,
				direction: payload.direction || "OUTBOUND",
				messageType: payload.messageType || "CUSTOM",
				status: payload.status || WHATSAPP_MESSAGE_STATUS.FAILED,
				phoneRaw: asNullableText(payload.phoneRaw),
				phoneE164: asNullableText(payload.phoneE164),
				messageBody: normalizeText(payload.messageBody),
				providerMessageId: asNullableText(payload.providerMessageId),
				providerResponseJson: asNullableText(
					payload.providerResponseJson ||
						(payload.providerResponse
							? toJsonText(payload.providerResponse)
							: null),
				),
				errorMessage: asNullableText(payload.errorMessage),
				attemptedAt:
					payload.attemptedAt instanceof Date
						? payload.attemptedAt
						: new Date(),
			},
		});
	} catch (error) {
		console.error("Failed to write WhatsApp message log:", error);
	}
};

const sendWhatsAppGraphText = async ({
	phoneNumberId,
	accessToken,
	to,
	body,
}) => {
	const recipient = normalizeText(to).replace(/^\+/, "");
	if (!recipient) {
		throw new Error("WhatsApp recipient is required.");
	}
	const endpoint = `${WHATSAPP_GRAPH_API_BASE}/${WHATSAPP_GRAPH_API_VERSION}/${encodeURIComponent(phoneNumberId)}/messages`;
	const response = await fetch(endpoint, {
		method: "POST",
		headers: {
			Authorization: `Bearer ${accessToken}`,
			"Content-Type": "application/json",
		},
		body: JSON.stringify({
			messaging_product: "whatsapp",
			recipient_type: "individual",
			to: recipient,
			type: "text",
			text: {
				preview_url: false,
				body,
			},
		}),
	});

	let parsedPayload = null;
	try {
		parsedPayload = await response.json();
	} catch {
		parsedPayload = null;
	}

	if (!response.ok) {
		const providerErrorMessage =
			normalizeText(parsedPayload?.error?.message) ||
			normalizeText(parsedPayload?.message) ||
			`WhatsApp API error (${response.status})`;
		const error = new Error(providerErrorMessage);
		error.providerResponse = parsedPayload;
		error.providerStatus = response.status;
		throw error;
	}

	const providerMessageId =
		asNullableText(parsedPayload?.messages?.[0]?.id) ||
		asNullableText(parsedPayload?.message_id) ||
		null;
	return {
		ok: true,
		providerMessageId,
		providerResponse: parsedPayload,
	};
};

const sendWhatsAppMessageCore = async (
	prisma,
	{
		customerId = null,
		repairJobId = null,
		phoneNumber = null,
		messageBody = "",
		messageType = "CUSTOM",
		enforceOptIn = false,
		skipWhenDisabled = false,
	} = {},
) => {
	const textBody = normalizeText(messageBody);
	if (!textBody) {
		throw new Error("Message content is required.");
	}

	const settings = await getWhatsAppSettingsSnapshot(prisma);
	if (!settings.enabled) {
		if (skipWhenDisabled) {
			await createWhatsAppLog(prisma, {
				customerId,
				repairJobId,
				messageType,
				status: WHATSAPP_MESSAGE_STATUS.SKIPPED,
				phoneRaw: phoneNumber,
				messageBody: textBody,
				errorMessage: "WhatsApp integration is disabled.",
			});
			return {
				ok: false,
				skipped: true,
				reason: "disabled",
			};
		}
		throw new Error("WhatsApp integration is disabled in settings.");
	}

	if (!settings.phoneNumberId || !settings.accessToken) {
		if (skipWhenDisabled) {
			await createWhatsAppLog(prisma, {
				customerId,
				repairJobId,
				messageType,
				status: WHATSAPP_MESSAGE_STATUS.SKIPPED,
				phoneRaw: phoneNumber,
				messageBody: textBody,
				errorMessage: "WhatsApp credentials are incomplete.",
			});
			return {
				ok: false,
				skipped: true,
				reason: "missing_credentials",
			};
		}
		throw new Error(
			"WhatsApp credentials are required (phone number id and access token).",
		);
	}

	let customer = null;
	if (customerId) {
		customer = await prisma.customer.findFirst({
			where: {
				id: toPositiveInteger(customerId, "Customer id"),
				deletedAt: null,
			},
		});
		if (!customer) {
			throw new Error("Customer not found.");
		}
	}

	if (enforceOptIn && customer && !customer.whatsappOptIn) {
		await createWhatsAppLog(prisma, {
			customerId,
			repairJobId,
			messageType,
			status: WHATSAPP_MESSAGE_STATUS.SKIPPED,
			phoneRaw: phoneNumber || customer.whatsappNumber || customer.phone,
			messageBody: textBody,
			errorMessage: "Customer has not opted in for WhatsApp.",
		});
		return {
			ok: false,
			skipped: true,
			reason: "opted_out",
		};
	}

	const rawPhone =
		normalizeText(phoneNumber) ||
		normalizeText(customer?.whatsappNumber) ||
		normalizeText(customer?.phone);
	if (!rawPhone) {
		await createWhatsAppLog(prisma, {
			customerId,
			repairJobId,
			messageType,
			status: WHATSAPP_MESSAGE_STATUS.FAILED,
			messageBody: textBody,
			errorMessage: "Customer phone number is missing.",
		});
		throw new Error("Customer phone number is missing.");
	}
	const phoneE164 = normalizePhoneForWhatsApp(
		rawPhone,
		settings.defaultCountryCode,
	);
	if (!phoneE164) {
		await createWhatsAppLog(prisma, {
			customerId,
			repairJobId,
			messageType,
			status: WHATSAPP_MESSAGE_STATUS.FAILED,
			phoneRaw: rawPhone,
			messageBody: textBody,
			errorMessage:
				"Phone number is invalid for WhatsApp. Use international format (E.164).",
		});
		throw new Error(
			"Phone number is invalid for WhatsApp. Use international format (E.164).",
		);
	}

	const attemptedAt = new Date();
	try {
		const providerResult = await sendWhatsAppGraphText({
			phoneNumberId: settings.phoneNumberId,
			accessToken: settings.accessToken,
			to: phoneE164,
			body: textBody,
		});
		await createWhatsAppLog(prisma, {
			customerId,
			repairJobId,
			messageType,
			status: WHATSAPP_MESSAGE_STATUS.SENT,
			phoneRaw: rawPhone,
			phoneE164,
			messageBody: textBody,
			providerMessageId: providerResult.providerMessageId,
			providerResponse: providerResult.providerResponse,
			attemptedAt,
		});
		return {
			ok: true,
			skipped: false,
			customerId: customer?.id || null,
			phoneRaw: rawPhone,
			phoneE164,
			providerMessageId: providerResult.providerMessageId,
		};
	} catch (error) {
		const message =
			error instanceof Error ? error.message : "WhatsApp send failed.";
		const providerResponse =
			error && typeof error === "object" && "providerResponse" in error
				? error.providerResponse
				: null;
		await createWhatsAppLog(prisma, {
			customerId,
			repairJobId,
			messageType,
			status: WHATSAPP_MESSAGE_STATUS.FAILED,
			phoneRaw: rawPhone,
			phoneE164,
			messageBody: textBody,
			errorMessage: message,
			providerResponse,
			attemptedAt,
		});
		throw error;
	}
};

const maybeSendRepairStatusWhatsAppAlert = async ({
	prisma,
	repair,
	previousStatus = null,
	note = null,
}) => {
	if (!repair?.customerId) {
		return {
			ok: false,
			skipped: true,
			reason: "missing_customer",
		};
	}
	const settings = await getWhatsAppSettingsSnapshot(prisma);
	if (!settings.enabled || !settings.autoSendStatusUpdates) {
		return {
			ok: false,
			skipped: true,
			reason: "disabled",
		};
	}

	const statusText = statusToReadableText(repair.status);
	const previousStatusText = statusToReadableText(previousStatus);
	const message = applyMessageTemplate(
		settings.statusTemplate || DEFAULT_WHATSAPP_STATUS_TEMPLATE,
		{
			customerName: repair.customer?.name || "Customer",
			ticketNumber: repair.ticketNumber || "-",
			status: statusText,
			previousStatus: previousStatusText || "-",
			deviceBrand: repair.deviceBrand || "",
			deviceModel: repair.deviceModel || "",
			shopName: settings.shopName,
			note: normalizeText(note),
		},
	).trim();

	try {
		const result = await sendWhatsAppMessageCore(prisma, {
			customerId: repair.customerId,
			repairJobId: repair.id,
			messageType: "STATUS_UPDATE",
			messageBody: message,
			enforceOptIn: settings.sendOnlyOptedIn,
			skipWhenDisabled: true,
		});
		if (result?.ok) {
			await logDomainAction(prisma, {
				action: "WHATSAPP_STATUS_ALERT_SENT",
				module: "Repairs",
				entityType: "repair_job",
				entityId: repair.id,
				entityLabel: repair.ticketNumber,
				newValue: {
					status: repair.status,
					phoneE164: result.phoneE164,
					providerMessageId: result.providerMessageId,
				},
				details: `WhatsApp status alert sent for "${repair.ticketNumber}".`,
			});
		}
		return result;
	} catch (error) {
		await logDomainAction(prisma, {
			action: "WHATSAPP_STATUS_ALERT_FAILED",
			module: "Repairs",
			entityType: "repair_job",
			entityId: repair.id,
			entityLabel: repair.ticketNumber,
			newValue: {
				status: repair.status,
				error: error instanceof Error ? error.message : `${error ?? ""}`,
			},
			details: `Failed to send WhatsApp status alert for "${repair.ticketNumber}".`,
			isSuspicious: true,
		});
		return {
			ok: false,
			skipped: false,
			reason: "send_failed",
		};
	}
};

export const sendCustomerWhatsAppMessage = async (payload = {}) => {
	const prisma = await getPrismaClient();
	const customerId = toPositiveInteger(payload.customerId, "Customer id");
	const message = normalizeText(payload.message);
	if (!message) {
		throw new Error("Message content is required.");
	}
	const repairJobId = payload.repairJobId
		? toPositiveInteger(payload.repairJobId, "Repair job id")
		: null;
	const force = Boolean(payload.force);
	const settings = await getWhatsAppSettingsSnapshot(prisma);

	const result = await sendWhatsAppMessageCore(prisma, {
		customerId,
		repairJobId,
		messageBody: message,
		messageType: "CUSTOM",
		enforceOptIn: !force && settings.sendOnlyOptedIn,
	});
	if (!result?.ok) {
		if (result?.reason === "opted_out") {
			throw new Error(
				"Customer is not opted in for WhatsApp alerts. Enable opt-in on the customer profile or disable 'send only opted-in' in settings.",
			);
		}
		if (result?.reason === "disabled") {
			throw new Error("WhatsApp integration is disabled in settings.");
		}
		throw new Error("WhatsApp message was not sent.");
	}

	await logDomainAction(prisma, {
		action: "WHATSAPP_MESSAGE_SENT",
		module: "Customers",
		entityType: "customer",
		entityId: customerId,
		entityLabel: result.phoneE164 || null,
		newValue: {
			repairJobId,
			phoneE164: result.phoneE164,
			providerMessageId: result.providerMessageId,
		},
		details: `WhatsApp custom message sent to customer #${customerId}.`,
	});

	return result;
};

export const sendWhatsAppBroadcast = async (payload = {}) => {
	const prisma = await getPrismaClient();
	const message = normalizeText(payload.message);
	if (!message) {
		throw new Error("Broadcast message content is required.");
	}

	const onlyOptedIn =
		payload.onlyOptedIn === undefined ? true : Boolean(payload.onlyOptedIn);
	const customerIds = toPositiveIntegerArray(
		payload.customerIds,
		"Customer ids",
	);
	const where = withNotDeletedWhere({
		...(customerIds.length > 0 ? { id: { in: customerIds } } : {}),
		...(onlyOptedIn ? { whatsappOptIn: true } : {}),
	});
	const customers = await prisma.customer.findMany({
		where,
		select: {
			id: true,
			name: true,
			phone: true,
			whatsappNumber: true,
			whatsappOptIn: true,
		},
		orderBy: [{ id: "asc" }],
	});
	if (customers.length < 1) {
		throw new Error("No eligible customers found for WhatsApp broadcast.");
	}

	const delayMs = Math.max(0, toNumber(payload.delayMs, 120));
	let sent = 0;
	let failed = 0;
	let skipped = 0;
	const results = [];

	for (const customer of customers) {
		try {
			const sendResult = await sendWhatsAppMessageCore(prisma, {
				customerId: customer.id,
				messageBody: message,
				messageType: "BROADCAST",
				enforceOptIn: onlyOptedIn,
				skipWhenDisabled: false,
			});
			if (sendResult?.ok) {
				sent += 1;
			} else if (sendResult?.skipped) {
				skipped += 1;
			}
			results.push({
				customerId: customer.id,
				status: sendResult?.ok
					? "sent"
					: sendResult?.skipped
						? "skipped"
						: "failed",
				reason: sendResult?.reason || null,
				phoneE164: sendResult?.phoneE164 || null,
			});
		} catch (error) {
			failed += 1;
			results.push({
				customerId: customer.id,
				status: "failed",
				reason:
					error instanceof Error ? error.message : "WhatsApp send failed.",
				phoneE164: null,
			});
		}

		if (delayMs > 0) {
			await sleep(delayMs);
		}
	}

	await logDomainAction(prisma, {
		action: "WHATSAPP_BROADCAST_SENT",
		module: "Customers",
		entityType: "customer",
		entityLabel: "broadcast",
		newValue: {
			total: customers.length,
			sent,
			failed,
			skipped,
			onlyOptedIn,
		},
		details: `WhatsApp broadcast completed (${sent} sent, ${failed} failed, ${skipped} skipped).`,
		isSuspicious: failed > 0,
	});

	return {
		total: customers.length,
		sent,
		failed,
		skipped,
		results,
	};
};

export const getWhatsAppDiagnostics = async (payload = {}) => {
	const prisma = await getPrismaClient();
	const limit = Math.min(
		100,
		Math.max(1, Number.parseInt(`${payload.limit ?? 20}`, 10) || 20),
	);

	const settings = await getWhatsAppSettingsSnapshot(prisma);
	const [summaryRows, recentRows] = await Promise.all([
		prisma.$queryRawUnsafe(
			`SELECT
				 COUNT(*) as total,
				 COALESCE(SUM(CASE WHEN status = 'SENT' THEN 1 ELSE 0 END), 0) as sent,
				 COALESCE(SUM(CASE WHEN status = 'FAILED' THEN 1 ELSE 0 END), 0) as failed,
				 COALESCE(SUM(CASE WHEN status = 'SKIPPED' THEN 1 ELSE 0 END), 0) as skipped,
				 MAX("attemptedAt") as lastAttemptAt
			 FROM "WhatsAppMessageLog";`,
		),
		prisma.whatsAppMessageLog.findMany({
			take: limit,
			orderBy: { id: "desc" },
			include: {
				customer: {
					select: {
						id: true,
						name: true,
						phone: true,
					},
				},
				repairJob: {
					select: {
						id: true,
						ticketNumber: true,
						status: true,
					},
				},
			},
		}),
	]);

	const summary = {
		total: toNumber(summaryRows?.[0]?.total, 0),
		sent: toNumber(summaryRows?.[0]?.sent, 0),
		failed: toNumber(summaryRows?.[0]?.failed, 0),
		skipped: toNumber(summaryRows?.[0]?.skipped, 0),
		lastAttemptAt: summaryRows?.[0]?.lastAttemptAt || null,
	};
	const recent = toPlain(recentRows || []);
	const hasAllowedListError = recent.some((row) =>
		normalizeText(row?.errorMessage)
			.toLowerCase()
			.includes("not in allowed list"),
	);

	const recommendations = [];
	if (!settings.enabled) {
		recommendations.push("Enable WhatsApp integration in settings.");
	}
	if (!settings.phoneNumberId || !settings.accessToken) {
		recommendations.push("Provide WhatsApp Phone Number ID and Access Token.");
	}
	if (hasAllowedListError) {
		recommendations.push(
			"Meta returned 'Recipient phone number not in allowed list'. Add recipients in WhatsApp API test numbers or move account to production.",
		);
	}

	return {
		settings: {
			enabled: settings.enabled,
			autoSendStatusUpdates: settings.autoSendStatusUpdates,
			sendOnlyOptedIn: settings.sendOnlyOptedIn,
			defaultCountryCode: settings.defaultCountryCode || null,
			phoneNumberId: settings.phoneNumberId || null,
			hasAccessToken: Boolean(settings.accessToken),
			statusTemplate: settings.statusTemplate || null,
		},
		summary,
		recent,
		recommendations,
	};
};

const ELECTRONIC_PROVIDER_TYPES = ["machine", "wallet", "provider", "other"];
const ELECTRONIC_FEE_TYPES = ["fixed", "percent", "tiered", "manual"];
const ELECTRONIC_BALANCE_DIRECTIONS = ["decrease", "increase", "none"];
const ELECTRONIC_CASH_DIRECTIONS = ["increase", "decrease", "none"];
const ELECTRONIC_TRANSACTION_STATUSES = [
	"completed",
	"failed",
	"cancelled",
	"reversed",
];
const ELECTRONIC_SETTLEMENT_TYPES = [
	"recharge_balance",
	"withdraw_balance",
	"credit_increase",
	"credit_payment",
	"manual_adjustment",
];

const normalizeElectronicEnum = (value, allowed, fallback) => {
	const normalized = normalizeText(value || fallback).toLowerCase();
	return allowed.includes(normalized) ? normalized : fallback;
};

const normalizeElectronicPaymentMethod = (value) =>
	normalizePaymentMethod(value || "CASH");

const normalizeElectronicPhone = (value) => {
	const phone = normalizeDigitsToAscii(normalizeText(value));
	if (!phone) {
		return null;
	}
	if (phone.length > 40) {
		throw new Error("validation.electronicServicesInvalidPhone");
	}
	return phone;
};

const mapElectronicProviderRow = (row) => ({
	id: toNumber(row?.id, 0),
	name: row?.name || "",
	type: row?.type || "provider",
	currentBalance: roundMoney(row?.currentBalance),
	openingBalance: roundMoney(row?.openingBalance),
	creditLimit: roundMoney(row?.creditLimit),
	payableBalance: roundMoney(row?.payableBalance),
	allowNegativeBalance: toBoolean(row?.allowNegativeBalance),
	isActive: toBoolean(row?.isActive, true),
	notes: row?.notes || null,
	createdAt: row?.createdAt || null,
	updatedAt: row?.updatedAt || null,
});

const mapElectronicCatalogRow = (row) => ({
	id: toNumber(row?.id, 0),
	providerId: toNumber(row?.providerId, 0),
	providerName: row?.providerName || null,
	name: row?.name || "",
	category: row?.category || "",
	operationType: row?.operationType || "",
	feeType: row?.feeType || "fixed",
	feeValue: roundMoney(row?.feeValue),
	tiers: parseJsonOr(row?.tiersJson, []),
	tiersJson: row?.tiersJson || null,
	affectsProviderBalance: toBoolean(row?.affectsProviderBalance, true),
	providerBalanceDirection: row?.providerBalanceDirection || "decrease",
	cashDirection: row?.cashDirection || "increase",
	isActive: toBoolean(row?.isActive, true),
	sortOrder: toNumber(row?.sortOrder, 0),
	notes: row?.notes || null,
	createdAt: row?.createdAt || null,
	updatedAt: row?.updatedAt || null,
});

const mapElectronicTransactionRow = (row) => ({
	id: toNumber(row?.id, 0),
	providerId: toNumber(row?.providerId, 0),
	providerName: row?.providerName || null,
	serviceId: toNumber(row?.serviceId, 0),
	serviceName: row?.serviceName || null,
	serviceCategory: row?.serviceCategory || null,
	operationType: row?.operationType || null,
	amount: roundMoney(row?.amount),
	serviceFee: roundMoney(row?.serviceFee),
	totalCollected: roundMoney(row?.totalCollected),
	providerBalanceBefore: roundMoney(row?.providerBalanceBefore),
	providerBalanceAfter: roundMoney(row?.providerBalanceAfter),
	cashAmount: roundMoney(row?.cashAmount),
	profitAmount: roundMoney(row?.profitAmount),
	customerPhone: row?.customerPhone || null,
	customerName: row?.customerName || null,
	referenceNumber: row?.referenceNumber || null,
	paymentMethod: row?.paymentMethod || "CASH",
	status: row?.status || "completed",
	employeeId: row?.employeeId ? toNumber(row.employeeId, 0) : null,
	employeeName: row?.employeeName || null,
	reversedTransactionId: row?.reversedTransactionId
		? toNumber(row.reversedTransactionId, 0)
		: null,
	cancelledAt: row?.cancelledAt || null,
	cancelledByUserId: row?.cancelledByUserId
		? toNumber(row.cancelledByUserId, 0)
		: null,
	cancellationReason: row?.cancellationReason || null,
	notes: row?.notes || null,
	createdAt: row?.createdAt || null,
	updatedAt: row?.updatedAt || null,
});

const mapElectronicSettlementRow = (row) => ({
	id: toNumber(row?.id, 0),
	providerId: toNumber(row?.providerId, 0),
	providerName: row?.providerName || null,
	type: row?.type || "",
	amount: roundMoney(row?.amount),
	cashImpact: roundMoney(row?.cashImpact),
	debtImpact: roundMoney(row?.debtImpact),
	balanceBefore: roundMoney(row?.balanceBefore),
	balanceAfter: roundMoney(row?.balanceAfter),
	referenceNumber: row?.referenceNumber || null,
	notes: row?.notes || null,
	employeeId: row?.employeeId ? toNumber(row.employeeId, 0) : null,
	employeeName: row?.employeeName || null,
	createdAt: row?.createdAt || null,
});

const calculateElectronicServiceFee = (amount, service, manualFee = null) => {
	const normalizedAmount = roundMoney(Math.max(0, toNumber(amount, 0)));
	const feeType = normalizeElectronicEnum(
		service?.feeType,
		ELECTRONIC_FEE_TYPES,
		"fixed",
	);
	if (feeType === "manual") {
		if (manualFee === null || manualFee === undefined || manualFee === "") {
			return roundMoney(service?.feeValue || 0);
		}
		return roundMoney(Math.max(0, toNumber(manualFee, 0)));
	}
	if (feeType === "percent") {
		return roundMoney(normalizedAmount * (toNumber(service?.feeValue, 0) / 100));
	}
	if (feeType === "tiered") {
		const tiers = Array.isArray(service?.tiers)
			? service.tiers
			: parseJsonOr(service?.tiersJson, []);
		const matchedTier = tiers.find((tier) => {
			const min = toNumber(tier?.min, 0);
			const max = tier?.max === null || tier?.max === "" ? Infinity : toNumber(tier?.max, Infinity);
			return normalizedAmount >= min && normalizedAmount <= max;
		});
		return roundMoney(matchedTier?.fee ?? service?.feeValue ?? 0);
	}
	return roundMoney(Math.max(0, toNumber(service?.feeValue, 0)));
};

const getElectronicServiceByIdForTx = async (tx, serviceId) => {
	const rows = await tx.$queryRawUnsafe(
		`SELECT esc.*, esp.name as providerName, esp.type as providerType,
		        esp."currentBalance" as providerCurrentBalance,
		        esp."creditLimit" as providerCreditLimit,
		        esp."allowNegativeBalance" as providerAllowNegativeBalance,
		        esp."isActive" as providerIsActive
		 FROM "ElectronicServiceCatalog" esc
		 JOIN "ElectronicServiceProviders" esp ON esp.id = esc."providerId"
		 WHERE esc.id = ?
		 LIMIT 1`,
		serviceId,
	);
	return rows?.[0] || null;
};

const buildElectronicTransactionAccounting = ({
	amount,
	serviceFee,
	service,
	withdrawalPolicy,
}) => {
	const normalizedAmount = roundMoney(Math.max(0, toNumber(amount, 0)));
	const normalizedFee = roundMoney(Math.max(0, toNumber(serviceFee, 0)));
	const providerDirection = normalizeElectronicEnum(
		service?.providerBalanceDirection,
		ELECTRONIC_BALANCE_DIRECTIONS,
		"none",
	);
	const cashDirection = normalizeElectronicEnum(
		service?.cashDirection,
		ELECTRONIC_CASH_DIRECTIONS,
		"increase",
	);
	const affectsProviderBalance = toBoolean(
		service?.affectsProviderBalance,
		true,
	);
	const providerDelta =
		!affectsProviderBalance || providerDirection === "none"
			? 0
			: providerDirection === "increase"
				? normalizedAmount
				: -normalizedAmount;
	const normalizedPolicy =
		normalizeText(withdrawalPolicy).toUpperCase() === "FULL_AMOUNT_PLUS_FEE"
			? "FULL_AMOUNT_PLUS_FEE"
			: "NET_AMOUNT";
	const cashAmount =
		cashDirection === "none"
			? 0
			: cashDirection === "decrease"
				? normalizedPolicy === "FULL_AMOUNT_PLUS_FEE"
					? roundMoney(-normalizedAmount + normalizedFee)
					: roundMoney(-(normalizedAmount - normalizedFee))
				: roundMoney(normalizedAmount + normalizedFee);
	const totalCollected =
		cashDirection === "increase"
			? roundMoney(normalizedAmount + normalizedFee)
			: cashDirection === "decrease" && normalizedPolicy === "FULL_AMOUNT_PLUS_FEE"
				? normalizedFee
				: 0;
	return {
		amount: normalizedAmount,
		serviceFee: normalizedFee,
		providerDelta: roundMoney(providerDelta),
		cashAmount: roundMoney(cashAmount),
		totalCollected: roundMoney(totalCollected),
		profitAmount: normalizedFee,
		withdrawalPolicy: normalizedPolicy,
	};
};

const insertElectronicCashMovement = async (
	tx,
	{ sourceType, sourceId, cashAmount, profitAmount = 0, paymentMethod, description, employeeId, employeeName },
) => {
	const amount = roundMoney(cashAmount);
	if (Math.abs(amount) < 0.0001) {
		return null;
	}
	const direction = amount > 0 ? "in" : "out";
	await tx.$executeRawUnsafe(
		`INSERT INTO "ElectronicCashMovements"
		 ("sourceType", "sourceId", "direction", "amount", "profitAmount", "paymentMethod", "description", "employeeId", "employeeName", "createdAt")
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
		sourceType,
		sourceId,
		direction,
		Math.abs(amount),
		roundMoney(profitAmount),
		normalizeElectronicPaymentMethod(paymentMethod),
		asNullableText(description),
		employeeId || null,
		asNullableText(employeeName),
	);
	return { direction, amount: Math.abs(amount) };
};

export const getElectronicServiceProviders = async (filters = {}) => {
	const prisma = await getPrismaClient();
	const { page, pageSize, skip, take } = toPageInput(filters);
	const clauses = [];
	const params = [];
	const search = normalizeText(filters.search).toLowerCase();
	if (search) {
		clauses.push(`LOWER(name) LIKE ?`);
		params.push(`%${search}%`);
	}
	if (filters.isActive !== undefined && filters.isActive !== "") {
		clauses.push(`"isActive" = ?`);
		params.push(toBoolean(filters.isActive, true) ? 1 : 0);
	}
	const type = normalizeText(filters.type).toLowerCase();
	if (type) {
		clauses.push(`type = ?`);
		params.push(type);
	}
	const whereSql = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
	const [countRows, rows] = await Promise.all([
		prisma.$queryRawUnsafe(
			`SELECT COUNT(*) as total FROM "ElectronicServiceProviders" ${whereSql}`,
			...params,
		),
		prisma.$queryRawUnsafe(
			`SELECT * FROM "ElectronicServiceProviders"
			 ${whereSql}
			 ORDER BY "isActive" DESC, name ASC
			 LIMIT ? OFFSET ?`,
			...params,
			take,
			skip,
		),
	]);
	return toListResult(
		toPlain(rows || []).map(mapElectronicProviderRow),
		toNumber(countRows?.[0]?.total, 0),
		page,
		pageSize,
	);
};

export const createElectronicServiceProvider = async (payload = {}) => {
	const prisma = await getPrismaClient();
	const name = normalizeText(payload.name);
	if (!name) {
		throw new Error("validation.electronicServicesProviderRequired");
	}
	const type = normalizeElectronicEnum(
		payload.type,
		ELECTRONIC_PROVIDER_TYPES,
		"provider",
	);
	const openingBalance = roundMoney(toNumber(payload.openingBalance, 0));
	const currentBalance =
		payload.currentBalance === undefined
			? openingBalance
			: roundMoney(toNumber(payload.currentBalance, openingBalance));
	const creditLimit = roundMoney(Math.max(0, toNumber(payload.creditLimit, 0)));
	const result = await prisma.$transaction(async (tx) => {
		const duplicateRows = await tx.$queryRawUnsafe(
			`SELECT id FROM "ElectronicServiceProviders" WHERE LOWER(name) = LOWER(?) LIMIT 1`,
			name,
		);
		if (duplicateRows?.length) {
			throw new Error("validation.electronicServicesProviderDuplicate");
		}
		await tx.$executeRawUnsafe(
			`INSERT INTO "ElectronicServiceProviders"
			 ("name", "type", "currentBalance", "openingBalance", "creditLimit", "payableBalance", "allowNegativeBalance", "isActive", "notes", "createdAt", "updatedAt")
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
			name,
			type,
			currentBalance,
			openingBalance,
			creditLimit,
			roundMoney(toNumber(payload.payableBalance, 0)),
			toBoolean(payload.allowNegativeBalance) ? 1 : 0,
			payload.isActive === undefined ? 1 : toBoolean(payload.isActive, true) ? 1 : 0,
			asNullableText(payload.notes),
		);
		const rows = await tx.$queryRawUnsafe(
			`SELECT * FROM "ElectronicServiceProviders" WHERE id = last_insert_rowid()`,
		);
		await logDomainAction(tx, {
			action: "ELECTRONIC_PROVIDER_CREATED",
			module: "ElectronicServices",
			entityType: "electronic_provider",
			entityId: rows?.[0]?.id || null,
			entityLabel: name,
			newValue: rows?.[0] || null,
			details: `Electronic service provider "${name}" created.`,
		});
		return rows?.[0];
	});
	return mapElectronicProviderRow(toPlain(result));
};

export const updateElectronicServiceProvider = async (id, payload = {}) => {
	const prisma = await getPrismaClient();
	const providerId = toPositiveInteger(id, "Provider id");
	const existingRows = await prisma.$queryRawUnsafe(
		`SELECT * FROM "ElectronicServiceProviders" WHERE id = ? LIMIT 1`,
		providerId,
	);
	if (!existingRows?.length) {
		throw new Error("validation.electronicServicesProviderNotFound");
	}
	const existing = existingRows[0];
	const name = normalizeText(payload.name ?? existing.name);
	if (!name) {
		throw new Error("validation.electronicServicesProviderRequired");
	}
	await prisma.$executeRawUnsafe(
		`UPDATE "ElectronicServiceProviders"
		 SET "name" = ?, "type" = ?, "currentBalance" = ?, "openingBalance" = ?,
		     "creditLimit" = ?, "payableBalance" = ?, "allowNegativeBalance" = ?,
		     "isActive" = ?, "notes" = ?, "updatedAt" = CURRENT_TIMESTAMP
		 WHERE id = ?`,
		name,
		normalizeElectronicEnum(payload.type ?? existing.type, ELECTRONIC_PROVIDER_TYPES, "provider"),
		roundMoney(toNumber(payload.currentBalance, existing.currentBalance)),
		roundMoney(toNumber(payload.openingBalance, existing.openingBalance)),
		roundMoney(Math.max(0, toNumber(payload.creditLimit, existing.creditLimit))),
		roundMoney(toNumber(payload.payableBalance, existing.payableBalance)),
		toBoolean(payload.allowNegativeBalance ?? existing.allowNegativeBalance) ? 1 : 0,
		toBoolean(payload.isActive ?? existing.isActive, true) ? 1 : 0,
		asNullableText(payload.notes ?? existing.notes),
		providerId,
	);
	const rows = await prisma.$queryRawUnsafe(
		`SELECT * FROM "ElectronicServiceProviders" WHERE id = ? LIMIT 1`,
		providerId,
	);
	return mapElectronicProviderRow(toPlain(rows?.[0]));
};

export const getElectronicServiceCatalog = async (filters = {}) => {
	const prisma = await getPrismaClient();
	const { page, pageSize, skip, take } = toPageInput(filters);
	const clauses = [];
	const params = [];
	const search = normalizeText(filters.search).toLowerCase();
	if (search) {
		clauses.push(`(LOWER(esc.name) LIKE ? OR LOWER(esc.category) LIKE ? OR LOWER(esp.name) LIKE ?)`);
		params.push(`%${search}%`, `%${search}%`, `%${search}%`);
	}
	if (filters.providerId) {
		clauses.push(`esc."providerId" = ?`);
		params.push(toPositiveInteger(filters.providerId, "Provider id"));
	}
	if (filters.isActive !== undefined && filters.isActive !== "") {
		clauses.push(`esc."isActive" = ?`);
		params.push(toBoolean(filters.isActive, true) ? 1 : 0);
	}
	const whereSql = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
	const selectSql = `SELECT esc.*, esp.name as providerName
		FROM "ElectronicServiceCatalog" esc
		JOIN "ElectronicServiceProviders" esp ON esp.id = esc."providerId"`;
	const [countRows, rows] = await Promise.all([
		prisma.$queryRawUnsafe(
			`SELECT COUNT(*) as total
			 FROM "ElectronicServiceCatalog" esc
			 JOIN "ElectronicServiceProviders" esp ON esp.id = esc."providerId"
			 ${whereSql}`,
			...params,
		),
		prisma.$queryRawUnsafe(
			`${selectSql}
			 ${whereSql}
			 ORDER BY esc."sortOrder" ASC, esc.name ASC
			 LIMIT ? OFFSET ?`,
			...params,
			take,
			skip,
		),
	]);
	return toListResult(
		toPlain(rows || []).map(mapElectronicCatalogRow),
		toNumber(countRows?.[0]?.total, 0),
		page,
		pageSize,
	);
};

export const createElectronicServiceCatalogItem = async (payload = {}) => {
	const prisma = await getPrismaClient();
	const providerId = toPositiveInteger(payload.providerId, "Provider id");
	const name = normalizeText(payload.name);
	if (!name) {
		throw new Error("validation.electronicServicesServiceRequired");
	}
	const category = normalizeText(payload.category);
	if (!category) {
		throw new Error("validation.categoryRequired");
	}
	const providerRows = await prisma.$queryRawUnsafe(
		`SELECT id FROM "ElectronicServiceProviders" WHERE id = ? LIMIT 1`,
		providerId,
	);
	if (!providerRows?.length) {
		throw new Error("validation.electronicServicesProviderNotFound");
	}
	const tiersJson = payload.tiersJson
		? toJsonText(parseJsonOr(payload.tiersJson, []), "[]")
		: Array.isArray(payload.tiers)
			? toJsonText(payload.tiers, "[]")
			: null;
	await prisma.$executeRawUnsafe(
		`INSERT INTO "ElectronicServiceCatalog"
		 ("providerId", "name", "category", "operationType", "feeType", "feeValue", "tiersJson",
		  "affectsProviderBalance", "providerBalanceDirection", "cashDirection", "isActive", "sortOrder", "notes", "createdAt", "updatedAt")
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
		providerId,
		name,
		category,
		normalizeText(payload.operationType) || category,
		normalizeElectronicEnum(payload.feeType, ELECTRONIC_FEE_TYPES, "fixed"),
		roundMoney(toNumber(payload.feeValue, 0)),
		tiersJson,
		payload.affectsProviderBalance === undefined ? 1 : toBoolean(payload.affectsProviderBalance, true) ? 1 : 0,
		normalizeElectronicEnum(payload.providerBalanceDirection, ELECTRONIC_BALANCE_DIRECTIONS, "decrease"),
		normalizeElectronicEnum(payload.cashDirection, ELECTRONIC_CASH_DIRECTIONS, "increase"),
		payload.isActive === undefined ? 1 : toBoolean(payload.isActive, true) ? 1 : 0,
		toNumber(payload.sortOrder, 0),
		asNullableText(payload.notes),
	);
	const rows = await prisma.$queryRawUnsafe(
		`SELECT esc.*, esp.name as providerName
		 FROM "ElectronicServiceCatalog" esc
		 JOIN "ElectronicServiceProviders" esp ON esp.id = esc."providerId"
		 WHERE esc.id = last_insert_rowid()`,
	);
	return mapElectronicCatalogRow(toPlain(rows?.[0]));
};

export const updateElectronicServiceCatalogItem = async (id, payload = {}) => {
	const prisma = await getPrismaClient();
	const serviceId = toPositiveInteger(id, "Service id");
	const existingRows = await prisma.$queryRawUnsafe(
		`SELECT * FROM "ElectronicServiceCatalog" WHERE id = ? LIMIT 1`,
		serviceId,
	);
	if (!existingRows?.length) {
		throw new Error("validation.electronicServicesServiceNotFound");
	}
	const existing = existingRows[0];
	const tiersJson =
		payload.tiersJson !== undefined
			? toJsonText(parseJsonOr(payload.tiersJson, []), "[]")
			: Array.isArray(payload.tiers)
				? toJsonText(payload.tiers, "[]")
				: existing.tiersJson;
	await prisma.$executeRawUnsafe(
		`UPDATE "ElectronicServiceCatalog"
		 SET "providerId" = ?, "name" = ?, "category" = ?, "operationType" = ?,
		     "feeType" = ?, "feeValue" = ?, "tiersJson" = ?,
		     "affectsProviderBalance" = ?, "providerBalanceDirection" = ?,
		     "cashDirection" = ?, "isActive" = ?, "sortOrder" = ?, "notes" = ?,
		     "updatedAt" = CURRENT_TIMESTAMP
		 WHERE id = ?`,
		payload.providerId ? toPositiveInteger(payload.providerId, "Provider id") : toNumber(existing.providerId, 0),
		normalizeText(payload.name ?? existing.name),
		normalizeText(payload.category ?? existing.category),
		normalizeText(payload.operationType ?? existing.operationType),
		normalizeElectronicEnum(payload.feeType ?? existing.feeType, ELECTRONIC_FEE_TYPES, "fixed"),
		roundMoney(toNumber(payload.feeValue, existing.feeValue)),
		tiersJson,
		toBoolean(payload.affectsProviderBalance ?? existing.affectsProviderBalance, true) ? 1 : 0,
		normalizeElectronicEnum(payload.providerBalanceDirection ?? existing.providerBalanceDirection, ELECTRONIC_BALANCE_DIRECTIONS, "decrease"),
		normalizeElectronicEnum(payload.cashDirection ?? existing.cashDirection, ELECTRONIC_CASH_DIRECTIONS, "increase"),
		toBoolean(payload.isActive ?? existing.isActive, true) ? 1 : 0,
		toNumber(payload.sortOrder, existing.sortOrder),
		asNullableText(payload.notes ?? existing.notes),
		serviceId,
	);
	const rows = await prisma.$queryRawUnsafe(
		`SELECT esc.*, esp.name as providerName
		 FROM "ElectronicServiceCatalog" esc
		 JOIN "ElectronicServiceProviders" esp ON esp.id = esc."providerId"
		 WHERE esc.id = ? LIMIT 1`,
		serviceId,
	);
	return mapElectronicCatalogRow(toPlain(rows?.[0]));
};

export const previewElectronicServiceTransaction = async (payload = {}) => {
	const prisma = await getPrismaClient();
	const serviceId = toPositiveInteger(payload.serviceId, "Service id");
	const amount = roundMoney(Math.max(0, toNumber(payload.amount, 0)));
	if (amount <= 0) {
		throw new Error("validation.electronicServicesInvalidAmount");
	}
	const service = await getElectronicServiceByIdForTx(prisma, serviceId);
	if (!service) {
		throw new Error("validation.electronicServicesServiceNotFound");
	}
	const serviceFee = calculateElectronicServiceFee(amount, service, payload.serviceFee);
	return buildElectronicTransactionAccounting({
		amount,
		serviceFee,
		service,
		withdrawalPolicy: getAppConfig()?.electronicWalletWithdrawalPolicy,
	});
};

export const createElectronicServiceTransaction = async (payload = {}) => {
	const prisma = await getPrismaClient();
	const serviceId = toPositiveInteger(payload.serviceId, "Service id");
	const amount = roundMoney(Math.max(0, toNumber(payload.amount, 0)));
	if (amount <= 0) {
		throw new Error("validation.electronicServicesInvalidAmount");
	}
	const customerPhone = normalizeElectronicPhone(payload.customerPhone);
	const referenceNumber = asNullableText(payload.referenceNumber);
	const auditUser = resolveAuditUser(payload.auditUser || {});
	const result = await prisma.$transaction(async (tx) => {
		const service = await getElectronicServiceByIdForTx(tx, serviceId);
		if (!service) {
			throw new Error("validation.electronicServicesServiceNotFound");
		}
		if (!toBoolean(service.isActive, true)) {
			throw new Error("validation.electronicServicesServiceInactive");
		}
		if (!toBoolean(service.providerIsActive, true)) {
			throw new Error("validation.electronicServicesProviderInactive");
		}
		if (referenceNumber) {
			const duplicateRows = await tx.$queryRawUnsafe(
				`SELECT id FROM "ElectronicServiceTransactions"
				 WHERE "referenceNumber" = ? AND status IN ('completed', 'reversed')
				 LIMIT 1`,
				referenceNumber,
			);
			if (duplicateRows?.length) {
				throw new Error("validation.electronicServicesDuplicateReference");
			}
		}
		const serviceFee = calculateElectronicServiceFee(amount, service, payload.serviceFee);
		const accounting = buildElectronicTransactionAccounting({
			amount,
			serviceFee,
			service,
			withdrawalPolicy: getAppConfig()?.electronicWalletWithdrawalPolicy,
		});
		const providerBalanceBefore = roundMoney(service.providerCurrentBalance);
		const providerBalanceAfter = roundMoney(
			providerBalanceBefore + accounting.providerDelta,
		);
		const creditLimit = roundMoney(service.providerCreditLimit);
		if (
			!toBoolean(service.providerAllowNegativeBalance) &&
			providerBalanceAfter + creditLimit < -0.0001
		) {
			throw new Error("validation.electronicServicesInsufficientProviderBalance");
		}
		await tx.$executeRawUnsafe(
			`UPDATE "ElectronicServiceProviders"
			 SET "currentBalance" = ?, "updatedAt" = CURRENT_TIMESTAMP
			 WHERE id = ?`,
			providerBalanceAfter,
			toNumber(service.providerId, 0),
		);
		await tx.$executeRawUnsafe(
			`INSERT INTO "ElectronicServiceTransactions"
			 ("providerId", "serviceId", "amount", "serviceFee", "totalCollected",
			  "providerBalanceBefore", "providerBalanceAfter", "cashAmount", "profitAmount",
			  "customerPhone", "customerName", "referenceNumber", "paymentMethod", "status",
			  "employeeId", "employeeName", "notes", "createdAt", "updatedAt")
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'completed', ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
			toNumber(service.providerId, 0),
			serviceId,
			accounting.amount,
			accounting.serviceFee,
			accounting.totalCollected,
			providerBalanceBefore,
			providerBalanceAfter,
			accounting.cashAmount,
			accounting.profitAmount,
			customerPhone,
			asNullableText(payload.customerName),
			referenceNumber,
			normalizeElectronicPaymentMethod(payload.paymentMethod),
			auditUser.userId,
			auditUser.userName,
			asNullableText(payload.notes),
		);
		const transactionRows = await tx.$queryRawUnsafe(
			`SELECT id FROM "ElectronicServiceTransactions" WHERE id = last_insert_rowid()`,
		);
		const transactionId = toNumber(transactionRows?.[0]?.id, 0);
		await insertElectronicCashMovement(tx, {
			sourceType: "ElectronicServiceTransaction",
			sourceId: transactionId,
			cashAmount: accounting.cashAmount,
			profitAmount: accounting.profitAmount,
			paymentMethod: payload.paymentMethod,
			description: `${service.providerName} - ${service.name}`,
			employeeId: auditUser.userId,
			employeeName: auditUser.userName,
		});
		await logDomainAction(tx, {
			action: "ELECTRONIC_SERVICE_TRANSACTION_COMPLETED",
			module: "ElectronicServices",
			entityType: "electronic_service_transaction",
			entityId: transactionId,
			entityLabel: referenceNumber || `${transactionId}`,
			newValue: {
				amount: accounting.amount,
				serviceFee: accounting.serviceFee,
				cashAmount: accounting.cashAmount,
				profitAmount: accounting.profitAmount,
				providerBalanceBefore,
				providerBalanceAfter,
			},
			details: `Electronic service transaction completed for ${service.providerName}.`,
		});
		const rows = await tx.$queryRawUnsafe(
			`SELECT est.*, esp.name as providerName, esc.name as serviceName,
			        esc.category as serviceCategory, esc."operationType" as operationType
			 FROM "ElectronicServiceTransactions" est
			 JOIN "ElectronicServiceProviders" esp ON esp.id = est."providerId"
			 JOIN "ElectronicServiceCatalog" esc ON esc.id = est."serviceId"
			 WHERE est.id = ? LIMIT 1`,
			transactionId,
		);
		return rows?.[0];
	});
	return mapElectronicTransactionRow(toPlain(result));
};

export const getElectronicServiceTransactions = async (filters = {}) => {
	const prisma = await getPrismaClient();
	const { page, pageSize, skip, take } = toPageInput(filters);
	const clauses = [];
	const params = [];
	const search = normalizeText(filters.search).toLowerCase();
	if (search) {
		clauses.push(
			`(LOWER(COALESCE(est."customerPhone", '')) LIKE ? OR LOWER(COALESCE(est."customerName", '')) LIKE ? OR LOWER(COALESCE(est."referenceNumber", '')) LIKE ? OR LOWER(esp.name) LIKE ? OR LOWER(esc.name) LIKE ?)`,
		);
		params.push(`%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`);
	}
	if (filters.providerId) {
		clauses.push(`est."providerId" = ?`);
		params.push(toPositiveInteger(filters.providerId, "Provider id"));
	}
	if (filters.serviceId) {
		clauses.push(`est."serviceId" = ?`);
		params.push(toPositiveInteger(filters.serviceId, "Service id"));
	}
	const status = normalizeText(filters.status).toLowerCase();
	if (status) {
		clauses.push(`est.status = ?`);
		params.push(normalizeElectronicEnum(status, ELECTRONIC_TRANSACTION_STATUSES, "completed"));
	}
	const { from, to } = toDateRange(filters);
	if (from) {
		clauses.push(`datetime(est."createdAt") >= datetime(?)`);
		params.push(from.toISOString());
	}
	if (to) {
		clauses.push(`datetime(est."createdAt") <= datetime(?)`);
		params.push(to.toISOString());
	}
	const whereSql = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
	const baseSql = `FROM "ElectronicServiceTransactions" est
		JOIN "ElectronicServiceProviders" esp ON esp.id = est."providerId"
		JOIN "ElectronicServiceCatalog" esc ON esc.id = est."serviceId"
		${whereSql}`;
	const [countRows, rows] = await Promise.all([
		prisma.$queryRawUnsafe(`SELECT COUNT(*) as total ${baseSql}`, ...params),
		prisma.$queryRawUnsafe(
			`SELECT est.*, esp.name as providerName, esc.name as serviceName,
			        esc.category as serviceCategory, esc."operationType" as operationType
			 ${baseSql}
			 ORDER BY est."createdAt" DESC
			 LIMIT ? OFFSET ?`,
			...params,
			take,
			skip,
		),
	]);
	return toListResult(
		toPlain(rows || []).map(mapElectronicTransactionRow),
		toNumber(countRows?.[0]?.total, 0),
		page,
		pageSize,
	);
};

export const getElectronicServiceTransactionById = async (id) => {
	const prisma = await getPrismaClient();
	const transactionId = toPositiveInteger(id, "Transaction id");
	const rows = await prisma.$queryRawUnsafe(
		`SELECT est.*, esp.name as providerName, esc.name as serviceName,
		        esc.category as serviceCategory, esc."operationType" as operationType
		 FROM "ElectronicServiceTransactions" est
		 JOIN "ElectronicServiceProviders" esp ON esp.id = est."providerId"
		 JOIN "ElectronicServiceCatalog" esc ON esc.id = est."serviceId"
		 WHERE est.id = ? LIMIT 1`,
		transactionId,
	);
	if (!rows?.length) {
		throw new Error("validation.electronicServicesTransactionNotFound");
	}
	return mapElectronicTransactionRow(toPlain(rows[0]));
};

export const reverseElectronicServiceTransaction = async (id, payload = {}) => {
	const prisma = await getPrismaClient();
	const transactionId = toPositiveInteger(id, "Transaction id");
	const reason = normalizeText(payload.reason);
	if (!reason) {
		throw new Error("validation.electronicServicesReverseReasonRequired");
	}
	const auditUser = resolveAuditUser(payload.auditUser || {});
	const result = await prisma.$transaction(async (tx) => {
		const rows = await tx.$queryRawUnsafe(
			`SELECT est.*, esp."currentBalance" as currentProviderBalance, esp.name as providerName,
			        esc.name as serviceName
			 FROM "ElectronicServiceTransactions" est
			 JOIN "ElectronicServiceProviders" esp ON esp.id = est."providerId"
			 JOIN "ElectronicServiceCatalog" esc ON esc.id = est."serviceId"
			 WHERE est.id = ? LIMIT 1`,
			transactionId,
		);
		const original = rows?.[0];
		if (!original) {
			throw new Error("validation.electronicServicesTransactionNotFound");
		}
		if (original.status !== "completed") {
			throw new Error("validation.electronicServicesTransactionAlreadyCancelled");
		}
		const providerBalanceBefore = roundMoney(original.currentProviderBalance);
		const providerDelta = roundMoney(
			toNumber(original.providerBalanceBefore, 0) -
				toNumber(original.providerBalanceAfter, 0),
		);
		const providerBalanceAfter = roundMoney(providerBalanceBefore + providerDelta);
		await tx.$executeRawUnsafe(
			`UPDATE "ElectronicServiceProviders"
			 SET "currentBalance" = ?, "updatedAt" = CURRENT_TIMESTAMP
			 WHERE id = ?`,
			providerBalanceAfter,
			toNumber(original.providerId, 0),
		);
		await tx.$executeRawUnsafe(
			`UPDATE "ElectronicServiceTransactions"
			 SET status = 'reversed', "cancelledAt" = CURRENT_TIMESTAMP,
			     "cancelledByUserId" = ?, "cancellationReason" = ?,
			     "updatedAt" = CURRENT_TIMESTAMP
			 WHERE id = ?`,
			auditUser.userId,
			reason,
			transactionId,
		);
		await tx.$executeRawUnsafe(
			`INSERT INTO "ElectronicServiceTransactions"
			 ("providerId", "serviceId", "amount", "serviceFee", "totalCollected",
			  "providerBalanceBefore", "providerBalanceAfter", "cashAmount", "profitAmount",
			  "customerPhone", "customerName", "referenceNumber", "paymentMethod", "status",
			  "employeeId", "employeeName", "reversedTransactionId", "cancellationReason", "notes",
			  "createdAt", "updatedAt")
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'reversed', ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
			toNumber(original.providerId, 0),
			toNumber(original.serviceId, 0),
			-roundMoney(original.amount),
			-roundMoney(original.serviceFee),
			-roundMoney(original.totalCollected),
			providerBalanceBefore,
			providerBalanceAfter,
			-roundMoney(original.cashAmount),
			-roundMoney(original.profitAmount),
			original.customerPhone || null,
			original.customerName || null,
			original.referenceNumber ? `REV-${original.referenceNumber}` : `REV-${transactionId}`,
			original.paymentMethod || "CASH",
			auditUser.userId,
			auditUser.userName,
			transactionId,
			reason,
			`Reversal of electronic service transaction #${transactionId}`,
		);
		const reversalRows = await tx.$queryRawUnsafe(
			`SELECT id FROM "ElectronicServiceTransactions" WHERE id = last_insert_rowid()`,
		);
		const reversalId = toNumber(reversalRows?.[0]?.id, 0);
		await insertElectronicCashMovement(tx, {
			sourceType: "ElectronicServiceTransactionReversal",
			sourceId: reversalId,
			cashAmount: -roundMoney(original.cashAmount),
			profitAmount: -roundMoney(original.profitAmount),
			paymentMethod: original.paymentMethod || "CASH",
			description: `Reversal: ${original.providerName} - ${original.serviceName}`,
			employeeId: auditUser.userId,
			employeeName: auditUser.userName,
		});
		await logDomainAction(tx, {
			action: "ELECTRONIC_SERVICE_TRANSACTION_REVERSED",
			module: "ElectronicServices",
			entityType: "electronic_service_transaction",
			entityId: transactionId,
			entityLabel: original.referenceNumber || `${transactionId}`,
			oldValue: { status: "completed" },
			newValue: { status: "reversed", reversalId, reason },
			details: `Electronic service transaction #${transactionId} reversed.`,
			isSuspicious: true,
		});
		const mappedRows = await tx.$queryRawUnsafe(
			`SELECT est.*, esp.name as providerName, esc.name as serviceName,
			        esc.category as serviceCategory, esc."operationType" as operationType
			 FROM "ElectronicServiceTransactions" est
			 JOIN "ElectronicServiceProviders" esp ON esp.id = est."providerId"
			 JOIN "ElectronicServiceCatalog" esc ON esc.id = est."serviceId"
			 WHERE est.id = ? LIMIT 1`,
			reversalId,
		);
		return mappedRows?.[0];
	});
	return mapElectronicTransactionRow(toPlain(result));
};

export const createElectronicProviderSettlement = async (payload = {}) => {
	const prisma = await getPrismaClient();
	const providerId = toPositiveInteger(payload.providerId, "Provider id");
	const type = normalizeElectronicEnum(
		payload.type,
		ELECTRONIC_SETTLEMENT_TYPES,
		"manual_adjustment",
	);
	const amount = roundMoney(Math.max(0, toNumber(payload.amount, 0)));
	if (amount <= 0) {
		throw new Error("validation.electronicServicesInvalidAmount");
	}
	const auditUser = resolveAuditUser(payload.auditUser || {});
	const result = await prisma.$transaction(async (tx) => {
		const providerRows = await tx.$queryRawUnsafe(
			`SELECT * FROM "ElectronicServiceProviders" WHERE id = ? LIMIT 1`,
			providerId,
		);
		const provider = providerRows?.[0];
		if (!provider) {
			throw new Error("validation.electronicServicesProviderNotFound");
		}
		const balanceBefore = roundMoney(provider.currentBalance);
		let balanceDelta = 0;
		let cashImpact = 0;
		let debtImpact = 0;
		if (type === "recharge_balance") {
			balanceDelta = amount;
			cashImpact = -amount;
		} else if (type === "withdraw_balance") {
			balanceDelta = -amount;
			cashImpact = amount;
		} else if (type === "credit_increase") {
			balanceDelta = amount;
			debtImpact = amount;
		} else if (type === "credit_payment") {
			cashImpact = -amount;
			debtImpact = -amount;
		} else {
			balanceDelta = roundMoney(toNumber(payload.balanceDelta, amount));
			cashImpact = roundMoney(toNumber(payload.cashImpact, 0));
			debtImpact = roundMoney(toNumber(payload.debtImpact, 0));
		}
		const balanceAfter = roundMoney(balanceBefore + balanceDelta);
		const payableAfter = roundMoney(toNumber(provider.payableBalance, 0) + debtImpact);
		await tx.$executeRawUnsafe(
			`UPDATE "ElectronicServiceProviders"
			 SET "currentBalance" = ?, "payableBalance" = ?, "updatedAt" = CURRENT_TIMESTAMP
			 WHERE id = ?`,
			balanceAfter,
			payableAfter,
			providerId,
		);
		await tx.$executeRawUnsafe(
			`INSERT INTO "ElectronicProviderSettlements"
			 ("providerId", "type", "amount", "cashImpact", "debtImpact", "balanceBefore",
			  "balanceAfter", "referenceNumber", "notes", "employeeId", "employeeName", "createdAt")
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
			providerId,
			type,
			amount,
			cashImpact,
			debtImpact,
			balanceBefore,
			balanceAfter,
			asNullableText(payload.referenceNumber),
			asNullableText(payload.notes),
			auditUser.userId,
			auditUser.userName,
		);
		const settlementRows = await tx.$queryRawUnsafe(
			`SELECT id FROM "ElectronicProviderSettlements" WHERE id = last_insert_rowid()`,
		);
		const settlementId = toNumber(settlementRows?.[0]?.id, 0);
		await insertElectronicCashMovement(tx, {
			sourceType: "ElectronicProviderSettlement",
			sourceId: settlementId,
			cashAmount: cashImpact,
			profitAmount: 0,
			paymentMethod: payload.paymentMethod || "CASH",
			description: `${provider.name} settlement: ${type}`,
			employeeId: auditUser.userId,
			employeeName: auditUser.userName,
		});
		await logDomainAction(tx, {
			action: "ELECTRONIC_PROVIDER_SETTLEMENT_CREATED",
			module: "ElectronicServices",
			entityType: "electronic_provider_settlement",
			entityId: settlementId,
			entityLabel: provider.name,
			newValue: { type, amount, cashImpact, debtImpact, balanceBefore, balanceAfter },
			details: `Electronic provider settlement created for ${provider.name}.`,
		});
		const rows = await tx.$queryRawUnsafe(
			`SELECT eps.*, esp.name as providerName
			 FROM "ElectronicProviderSettlements" eps
			 JOIN "ElectronicServiceProviders" esp ON esp.id = eps."providerId"
			 WHERE eps.id = ? LIMIT 1`,
			settlementId,
		);
		return rows?.[0];
	});
	return mapElectronicSettlementRow(toPlain(result));
};

export const getElectronicProviderSettlements = async (filters = {}) => {
	const prisma = await getPrismaClient();
	const { page, pageSize, skip, take } = toPageInput(filters);
	const clauses = [];
	const params = [];
	if (filters.providerId) {
		clauses.push(`eps."providerId" = ?`);
		params.push(toPositiveInteger(filters.providerId, "Provider id"));
	}
	const type = normalizeText(filters.type).toLowerCase();
	if (type) {
		clauses.push(`eps.type = ?`);
		params.push(type);
	}
	const { from, to } = toDateRange(filters);
	if (from) {
		clauses.push(`datetime(eps."createdAt") >= datetime(?)`);
		params.push(from.toISOString());
	}
	if (to) {
		clauses.push(`datetime(eps."createdAt") <= datetime(?)`);
		params.push(to.toISOString());
	}
	const whereSql = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
	const baseSql = `FROM "ElectronicProviderSettlements" eps
		JOIN "ElectronicServiceProviders" esp ON esp.id = eps."providerId"
		${whereSql}`;
	const [countRows, rows] = await Promise.all([
		prisma.$queryRawUnsafe(`SELECT COUNT(*) as total ${baseSql}`, ...params),
		prisma.$queryRawUnsafe(
			`SELECT eps.*, esp.name as providerName
			 ${baseSql}
			 ORDER BY eps."createdAt" DESC
			 LIMIT ? OFFSET ?`,
			...params,
			take,
			skip,
		),
	]);
	return toListResult(
		toPlain(rows || []).map(mapElectronicSettlementRow),
		toNumber(countRows?.[0]?.total, 0),
		page,
		pageSize,
	);
};

export const getElectronicServicesDashboard = async (filters = {}) => {
	const prisma = await getPrismaClient();
	const { from, to } = toDateRange(
		filters.from || filters.to
			? filters
			: { from: startOfDay(new Date()), to: endOfDay(new Date()) },
	);
	const params = [from.toISOString(), to.toISOString()];
	const [
		summaryRows,
		topServiceRows,
		topProviderRows,
		lowBalanceRows,
		providerRows,
	] = await Promise.all([
		prisma.$queryRawUnsafe(
			`SELECT COUNT(*) as transactionCount,
			        COALESCE(SUM(CASE WHEN status = 'completed' THEN amount ELSE 0 END), 0) as totalAmount,
			        COALESCE(SUM(CASE WHEN status = 'completed' THEN "serviceFee" ELSE 0 END), 0) as totalFees,
			        COALESCE(SUM(CASE WHEN status = 'completed' THEN "profitAmount" ELSE 0 END), 0) as totalProfit,
			        COALESCE(SUM(CASE WHEN status = 'completed' AND "cashAmount" > 0 THEN "cashAmount" ELSE 0 END), 0) as cashIn,
			        COALESCE(SUM(CASE WHEN status = 'completed' AND "cashAmount" < 0 THEN ABS("cashAmount") ELSE 0 END), 0) as cashOut
			 FROM "ElectronicServiceTransactions"
			 WHERE datetime("createdAt") >= datetime(?) AND datetime("createdAt") <= datetime(?)`,
			...params,
		),
		prisma.$queryRawUnsafe(
			`SELECT esc.name, COUNT(*) as count
			 FROM "ElectronicServiceTransactions" est
			 JOIN "ElectronicServiceCatalog" esc ON esc.id = est."serviceId"
			 WHERE est.status = 'completed'
			   AND datetime(est."createdAt") >= datetime(?) AND datetime(est."createdAt") <= datetime(?)
			 GROUP BY esc.id, esc.name
			 ORDER BY count DESC
			 LIMIT 1`,
			...params,
		),
		prisma.$queryRawUnsafe(
			`SELECT esp.name, COUNT(*) as count
			 FROM "ElectronicServiceTransactions" est
			 JOIN "ElectronicServiceProviders" esp ON esp.id = est."providerId"
			 WHERE est.status = 'completed'
			   AND datetime(est."createdAt") >= datetime(?) AND datetime(est."createdAt") <= datetime(?)
			 GROUP BY esp.id, esp.name
			 ORDER BY count DESC
			 LIMIT 1`,
			...params,
		),
		prisma.$queryRawUnsafe(
			`SELECT * FROM "ElectronicServiceProviders"
			 WHERE "isActive" = 1
			   AND ("currentBalance" < 0 OR "currentBalance" <= "creditLimit")
			 ORDER BY "currentBalance" ASC
			 LIMIT 10`,
		),
		prisma.$queryRawUnsafe(
			`SELECT * FROM "ElectronicServiceProviders"
			 ORDER BY "isActive" DESC, name ASC`,
		),
	]);
	const summary = summaryRows?.[0] || {};
	return {
		period: { from: from.toISOString(), to: to.toISOString() },
		transactionCount: toNumber(summary.transactionCount, 0),
		totalAmount: roundMoney(summary.totalAmount),
		totalFees: roundMoney(summary.totalFees),
		totalProfit: roundMoney(summary.totalProfit),
		cashIn: roundMoney(summary.cashIn),
		cashOut: roundMoney(summary.cashOut),
		netCash: roundMoney(toNumber(summary.cashIn, 0) - toNumber(summary.cashOut, 0)),
		topService: topServiceRows?.[0]?.name || null,
		topProvider: topProviderRows?.[0]?.name || null,
		lowBalanceProviders: toPlain(lowBalanceRows || []).map(mapElectronicProviderRow),
		providers: toPlain(providerRows || []).map(mapElectronicProviderRow),
	};
};

export const getElectronicServicesReport = async (filters = {}) => {
	const prisma = await getPrismaClient();
	const parsedRange = toDateRange(filters);
	const from = parsedRange.from || startOfDay(subDays(new Date(), 29));
	const to = parsedRange.to || endOfDay(new Date());
	const params = [from.toISOString(), to.toISOString()];
	const [summaryRows, providerRows, categoryRows, employeeRows, settlementRows] =
		await Promise.all([
			prisma.$queryRawUnsafe(
				`SELECT COUNT(*) as transactionCount,
				        COALESCE(SUM(CASE WHEN status = 'completed' THEN amount ELSE 0 END), 0) as totalAmount,
				        COALESCE(SUM(CASE WHEN status = 'completed' THEN "serviceFee" ELSE 0 END), 0) as totalFees,
				        COALESCE(SUM(CASE WHEN status = 'completed' THEN "profitAmount" ELSE 0 END), 0) as netProfit,
				        COALESCE(AVG(CASE WHEN status = 'completed' THEN "profitAmount" ELSE NULL END), 0) as averageProfit
				 FROM "ElectronicServiceTransactions"
				 WHERE datetime("createdAt") >= datetime(?) AND datetime("createdAt") <= datetime(?)`,
				...params,
			),
			prisma.$queryRawUnsafe(
				`SELECT esp.id as providerId, esp.name as providerName,
				        esp."currentBalance" as currentBalance,
				        esp."payableBalance" as payableBalance,
				        COUNT(est.id) as transactionCount,
				        COALESCE(SUM(CASE WHEN est.status = 'completed' THEN est.amount ELSE 0 END), 0) as totalAmount,
				        COALESCE(SUM(CASE WHEN est.status = 'completed' THEN est."serviceFee" ELSE 0 END), 0) as totalFees,
				        COALESCE(SUM(CASE WHEN est.status = 'completed' THEN est."profitAmount" ELSE 0 END), 0) as netProfit
				 FROM "ElectronicServiceProviders" esp
				 LEFT JOIN "ElectronicServiceTransactions" est ON est."providerId" = esp.id
				   AND datetime(est."createdAt") >= datetime(?) AND datetime(est."createdAt") <= datetime(?)
				 GROUP BY esp.id, esp.name
				 ORDER BY netProfit DESC`,
				...params,
			),
			prisma.$queryRawUnsafe(
				`SELECT esc.category,
				        COUNT(est.id) as transactionCount,
				        COALESCE(SUM(CASE WHEN est.status = 'completed' THEN est.amount ELSE 0 END), 0) as totalAmount,
				        COALESCE(SUM(CASE WHEN est.status = 'completed' THEN est."serviceFee" ELSE 0 END), 0) as totalFees,
				        COALESCE(SUM(CASE WHEN est.status = 'completed' THEN est."profitAmount" ELSE 0 END), 0) as netProfit
				 FROM "ElectronicServiceTransactions" est
				 JOIN "ElectronicServiceCatalog" esc ON esc.id = est."serviceId"
				 WHERE datetime(est."createdAt") >= datetime(?) AND datetime(est."createdAt") <= datetime(?)
				 GROUP BY esc.category
				 ORDER BY netProfit DESC`,
				...params,
			),
			prisma.$queryRawUnsafe(
				`SELECT COALESCE(est."employeeName", 'Unknown') as employeeName,
				        est."employeeId" as employeeId,
				        COUNT(*) as transactionCount,
				        COALESCE(SUM(CASE WHEN est.status = 'completed' THEN est."profitAmount" ELSE 0 END), 0) as netProfit,
				        COALESCE(SUM(CASE WHEN est.status IN ('cancelled', 'reversed') THEN 1 ELSE 0 END), 0) as cancelledCount
				 FROM "ElectronicServiceTransactions" est
				 WHERE datetime(est."createdAt") >= datetime(?) AND datetime(est."createdAt") <= datetime(?)
				 GROUP BY est."employeeId", est."employeeName"
				 ORDER BY netProfit DESC`,
				...params,
			),
			prisma.$queryRawUnsafe(
				`SELECT eps.type,
				        COUNT(*) as count,
				        COALESCE(SUM(eps.amount), 0) as amount,
				        COALESCE(SUM(eps."cashImpact"), 0) as cashImpact,
				        COALESCE(SUM(eps."debtImpact"), 0) as debtImpact
				 FROM "ElectronicProviderSettlements" eps
				 WHERE datetime(eps."createdAt") >= datetime(?) AND datetime(eps."createdAt") <= datetime(?)
				 GROUP BY eps.type
				 ORDER BY amount DESC`,
				...params,
			),
		]);
	const summary = summaryRows?.[0] || {};
	return {
		reportType: "electronic-services",
		period: { startDate: from.toISOString(), endDate: to.toISOString() },
		summary: {
			transactionCount: toNumber(summary.transactionCount, 0),
			totalAmount: roundMoney(summary.totalAmount),
			totalFees: roundMoney(summary.totalFees),
			netProfit: roundMoney(summary.netProfit),
			averageProfit: roundMoney(summary.averageProfit),
		},
		byProvider: toPlain(providerRows || []).map((row) => ({
			providerId: toNumber(row.providerId, 0),
			providerName: row.providerName,
			transactionCount: toNumber(row.transactionCount, 0),
			totalAmount: roundMoney(row.totalAmount),
			totalFees: roundMoney(row.totalFees),
			netProfit: roundMoney(row.netProfit),
			currentBalance: roundMoney(row.currentBalance),
			payableBalance: roundMoney(row.payableBalance),
		})),
		byCategory: toPlain(categoryRows || []).map((row) => ({
			category: row.category,
			transactionCount: toNumber(row.transactionCount, 0),
			totalAmount: roundMoney(row.totalAmount),
			totalFees: roundMoney(row.totalFees),
			netProfit: roundMoney(row.netProfit),
		})),
		byEmployee: toPlain(employeeRows || []).map((row) => ({
			employeeId: row.employeeId ? toNumber(row.employeeId, 0) : null,
			employeeName: row.employeeName,
			transactionCount: toNumber(row.transactionCount, 0),
			netProfit: roundMoney(row.netProfit),
			cancelledCount: toNumber(row.cancelledCount, 0),
		})),
		settlements: toPlain(settlementRows || []).map((row) => ({
			type: row.type,
			count: toNumber(row.count, 0),
			amount: roundMoney(row.amount),
			cashImpact: roundMoney(row.cashImpact),
			debtImpact: roundMoney(row.debtImpact),
		})),
	};
};

export const getSettings = async () => {
	const prisma = await getPrismaClient();
	const settings = await prisma.appSetting.findUnique({ where: { id: 1 } });
	return toPlain(settings);
};

export const updateSettings = async (payload) => {
	const prisma = await getPrismaClient();
	const existing = await prisma.appSetting.findUnique({ where: { id: 1 } });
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
			whatsappEnabled:
				payload.whatsappEnabled !== undefined
					? Boolean(payload.whatsappEnabled)
					: undefined,
			whatsappAutoSendStatusUpdates:
				payload.whatsappAutoSendStatusUpdates !== undefined
					? Boolean(payload.whatsappAutoSendStatusUpdates)
					: undefined,
			whatsappSendOnlyOptedIn:
				payload.whatsappSendOnlyOptedIn !== undefined
					? Boolean(payload.whatsappSendOnlyOptedIn)
					: undefined,
			whatsappDefaultCountryCode:
				payload.whatsappDefaultCountryCode !== undefined
					? asNullableText(payload.whatsappDefaultCountryCode)
					: undefined,
			whatsappPhoneNumberId:
				payload.whatsappPhoneNumberId !== undefined
					? asNullableText(payload.whatsappPhoneNumberId)
					: undefined,
			whatsappAccessToken:
				payload.whatsappAccessToken !== undefined
					? asNullableText(payload.whatsappAccessToken)
					: undefined,
			whatsappStatusTemplate:
				payload.whatsappStatusTemplate !== undefined
					? asNullableText(payload.whatsappStatusTemplate)
					: undefined,
			firstLaunchCompleted:
				payload.firstLaunchCompleted !== undefined
					? Boolean(payload.firstLaunchCompleted)
					: undefined,
		},
	});
	await logDomainAction(prisma, {
		action: "SETTINGS_CHANGED",
		module: "Settings",
		entityType: "app_setting",
		entityId: 1,
		entityLabel: "Application Settings",
		oldValue: toPlain(existing),
		newValue: toPlain(updated),
		details: "Application settings updated.",
		isSuspicious: true,
	});
	if (
		existing &&
		payload.defaultTaxRate !== undefined &&
		toNumber(existing.defaultTaxRate, 0) !== toNumber(updated.defaultTaxRate, 0)
	) {
		await logDomainAction(prisma, {
			action: "TAX_RATE_CHANGED",
			module: "Settings",
			entityType: "app_setting",
			entityId: 1,
			entityLabel: "Tax Rate",
			oldValue: { defaultTaxRate: toNumber(existing.defaultTaxRate, 0) },
			newValue: { defaultTaxRate: toNumber(updated.defaultTaxRate, 0) },
			details: "Default tax rate changed.",
			isSuspicious: true,
		});
	}
	return toPlain(updated);
};

export const getCustomers = async (filters = {}) => {
	const prisma = await getPrismaClient();
	const search = normalizeText(filters.search);
	const { page, pageSize, skip, take } = toPageInput(filters);
	const where = withNotDeletedWhere(
		search
			? {
					OR: [
						...(Number.isInteger(Number(search)) && Number(search) > 0
							? [{ id: Number(search) }]
							: []),
						{ name: { contains: search } },
						{ phone: { contains: search } },
						{ email: { contains: search } },
						{ address: { contains: search } },
					],
				}
			: {},
	);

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
					where: {
						deletedAt: null,
					},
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
						status: true,
						invoice: {
							select: {
								id: true,
								status: true,
								deletedAt: true,
							},
						},
					},
				},
				invoices: {
					where: {
						deletedAt: null,
						status: {
							not: "VOID",
						},
					},
					select: {
						id: true,
						total: true,
						amountPaid: true,
					},
				},
			},
		}),
	]);

	const mappedRows = rows.map((row) => {
		const totalSpentFromInvoices = row.invoices.reduce(
			(acc, invoice) =>
				acc +
				Math.min(
					Math.max(0, toNumber(invoice.amountPaid, 0)),
					Math.max(0, toNumber(invoice.total, 0)),
				),
			0,
		);
		const totalSpentFromLegacySales = row.sales.reduce(
			(acc, sale) =>
				sale.status !== "VOIDED" && !sale.invoice?.id
					? acc + toNumber(sale.finalAmount, 0)
					: acc,
			0,
		);
		const lastVisit = row.sales
			.map((sale) => sale.paidAt)
			.concat(row.repairs.map((repair) => repair.receivedAt))
			.sort((a, b) => new Date(b).getTime() - new Date(a).getTime())[0];
		return {
			...row,
			totalRepairs: row.repairs.length,
			totalInvoices: row.invoices.length,
			totalSpent: totalSpentFromInvoices + totalSpentFromLegacySales,
			lastVisit: lastVisit || null,
		};
	});
	const outstandingDebtByCustomerId = await getOutstandingDebtByCustomerIds(
		prisma,
		mappedRows.map((row) => row.id),
	);
	const loyaltyByCustomerId = await getLoyaltyBalancesByCustomerIds(
		prisma,
		mappedRows.map((row) => row.id),
	);
	const rowsWithLoyalty = mappedRows.map((row) => ({
		...row,
		outstandingDebit: outstandingDebtByCustomerId.get(row.id) || 0,
		loyaltyPoints: loyaltyByCustomerId.get(row.id) || 0,
	}));
	const computedSorters = {
		lastVisit: (row) => (row.lastVisit ? new Date(row.lastVisit).getTime() : 0),
		totalSpent: (row) => toNumber(row.totalSpent, 0),
		outstandingDebit: (row) => toNumber(row.outstandingDebit, 0),
		totalInvoices: (row) => toNumber(row.totalInvoices, 0),
		totalRepairs: (row) => toNumber(row.totalRepairs, 0),
	};
	if (computedSorters[filters.sortBy]) {
		const direction = filters.sortOrder === "asc" ? 1 : -1;
		rowsWithLoyalty.sort(
			(a, b) =>
				(computedSorters[filters.sortBy](a) -
					computedSorters[filters.sortBy](b)) *
				direction,
		);
	}

	return toListResult(rowsWithLoyalty, total, page, pageSize);
};

export const getCustomerById = async (id) => {
	const prisma = await getPrismaClient();
	const customerId = toPositiveInteger(id, "Customer id");
	const customer = await prisma.customer.findFirst({
		where: {
			id: customerId,
			deletedAt: null,
		},
		include: {
			repairs: {
				where: {
					deletedAt: null,
				},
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
			invoices: {
				where: {
					deletedAt: null,
					status: {
						not: "VOID",
					},
				},
				select: {
					id: true,
					total: true,
					amountPaid: true,
				},
			},
		},
	});

	if (!customer) {
		throw new Error("Customer not found.");
	}

	const totalSpentFromInvoices = customer.invoices.reduce(
		(sum, invoice) =>
			sum +
			Math.min(
				Math.max(0, toNumber(invoice.amountPaid, 0)),
				Math.max(0, toNumber(invoice.total, 0)),
			),
		0,
	);
	const totalSpentFromLegacySales = customer.sales.reduce(
		(sum, sale) =>
			sale.status !== "VOIDED" && !sale.invoice?.id
				? sum + toNumber(sale.finalAmount, 0)
				: sum,
		0,
	);
	const totalSpent = totalSpentFromInvoices + totalSpentFromLegacySales;
	const lastVisit = customer.sales
		.map((sale) => sale.paidAt)
		.concat(customer.repairs.map((repair) => repair.receivedAt))
		.filter(Boolean)
		.sort((a, b) => new Date(b).getTime() - new Date(a).getTime())[0];
	const loyaltyByCustomerId = await getLoyaltyBalancesByCustomerIds(prisma, [
		customer.id,
	]);
	const outstandingDebtByCustomerId = await getOutstandingDebtByCustomerIds(prisma, [
		customer.id,
	]);

	return toPlain({
		...customer,
		totalRepairs: customer.repairs.length,
		totalInvoices: customer.invoices.length,
		totalSpent,
		lastVisit: lastVisit || null,
		outstandingDebit: outstandingDebtByCustomerId.get(customer.id) || 0,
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
	await assertUniqueCustomerPhone(prisma, phone);

	const customer = await prisma.customer.create({
		data: {
			name,
			phone,
			whatsappOptIn:
				payload.whatsappOptIn === undefined
					? false
					: Boolean(payload.whatsappOptIn),
			whatsappNumber: asNullableText(payload.whatsappNumber),
			email: asNullableText(payload.email),
			address: asNullableText(payload.address),
		},
	});
	await logDomainAction(prisma, {
		action: "CUSTOMER_CREATED",
		module: "Customers",
		entityType: "customer",
		entityId: customer.id,
		entityLabel: customer.name,
		newValue: toPlain(customer),
		details: `Customer "${customer.name}" created.`,
	});
	return toPlain(customer);
};

export const updateCustomer = async (id, payload) => {
	const prisma = await getPrismaClient();
	const customerId = toPositiveInteger(id, "Customer id");
	const existing = await prisma.customer.findFirst({
		where: {
			id: customerId,
			deletedAt: null,
		},
	});
	if (!existing) {
		throw new Error("Customer not found.");
	}
	if (isDefaultWalkInCustomer(existing)) {
		throw new Error("Default walk-in customer cannot be modified.");
	}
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
		const existingPhoneNormalized = normalizePhoneComparisonValue(
			existing.phone,
		);
		const nextPhoneNormalized = normalizePhoneComparisonValue(phone);
		if (nextPhoneNormalized !== existingPhoneNormalized) {
			await assertUniqueCustomerPhone(prisma, phone, {
				excludeCustomerId: customerId,
			});
		}
		data.phone = phone;
	}
	if (payload.whatsappOptIn !== undefined) {
		data.whatsappOptIn = Boolean(payload.whatsappOptIn);
	}
	if (payload.whatsappNumber !== undefined) {
		data.whatsappNumber = asNullableText(payload.whatsappNumber);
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
	await logDomainAction(prisma, {
		action: "CUSTOMER_UPDATED",
		module: "Customers",
		entityType: "customer",
		entityId: customer.id,
		entityLabel: customer.name,
		oldValue: toPlain(existing),
		newValue: toPlain(customer),
		details: `Customer "${customer.name}" updated.`,
	});
	return toPlain(customer);
};

export const deleteCustomer = async (id) => {
	const prisma = await getPrismaClient();
	const customerId = toPositiveInteger(id, "Customer id");
	const existing = await prisma.customer.findFirst({
		where: {
			id: customerId,
			deletedAt: null,
		},
	});
	if (!existing) {
		throw new Error("Customer not found.");
	}
	if (isDefaultWalkInCustomer(existing)) {
		throw new Error("Default walk-in customer cannot be deleted.");
	}
	const [repairCount, invoiceCount] = await Promise.all([
		prisma.repairJob.count({
			where: {
				customerId,
				deletedAt: null,
			},
		}),
		prisma.invoice.count({
			where: {
				customerId,
				deletedAt: null,
			},
		}),
	]);
	if (repairCount > 0 || invoiceCount > 0) {
		throw new Error(
			"Cannot delete customer with linked repair jobs or invoices. Delete linked repairs and invoices first.",
		);
	}
	const customer = await prisma.customer.update({
		where: { id: customerId },
		data: { deletedAt: new Date() },
	});
	await logDomainAction(prisma, {
		action: "CUSTOMER_DELETED",
		module: "Customers",
		entityType: "customer",
		entityId: customer.id,
		entityLabel: customer.name,
		oldValue: toPlain(existing),
		newValue: toPlain(customer),
		details: `Customer "${customer.name}" soft deleted.`,
		isSuspicious: true,
	});
	return { ok: true };
};

export const getTechnicians = async (filters = {}) => {
	const prisma = await getPrismaClient();
	const search = normalizeText(filters.search);
	const { page, pageSize, skip, take } = toPageInput(filters);
	const where = withNotDeletedWhere(
		search
			? {
					OR: [
						{ name: { contains: search } },
						{ phone: { contains: search } },
						{ specialty: { contains: search } },
					],
				}
			: {},
	);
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
	await logDomainAction(prisma, {
		action: "USER_CREATED",
		module: "Repairs",
		entityType: "technician",
		entityId: technician.id,
		entityLabel: technician.name,
		newValue: toPlain(technician),
		details: `Technician "${technician.name}" created.`,
	});
	return toPlain(technician);
};

export const updateTechnician = async (id, payload) => {
	const prisma = await getPrismaClient();
	const technicianId = toPositiveInteger(id, "Technician id");
	const existing = await prisma.technician.findFirst({
		where: {
			id: technicianId,
			deletedAt: null,
		},
	});
	if (!existing) {
		throw new Error("Technician not found.");
	}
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
	await logDomainAction(prisma, {
		action: "USER_UPDATED",
		module: "Repairs",
		entityType: "technician",
		entityId: technician.id,
		entityLabel: technician.name,
		oldValue: toPlain(existing),
		newValue: toPlain(technician),
		details: `Technician "${technician.name}" updated.`,
	});
	return toPlain(technician);
};

export const deleteTechnician = async (id) => {
	const prisma = await getPrismaClient();
	const technicianId = toPositiveInteger(id, "Technician id");
	const existing = await prisma.technician.findFirst({
		where: {
			id: technicianId,
			deletedAt: null,
		},
	});
	if (!existing) {
		throw new Error("Technician not found.");
	}
	const technician = await prisma.technician.update({
		where: { id: technicianId },
		data: { deletedAt: new Date() },
	});
	await logDomainAction(prisma, {
		action: "USER_DELETED",
		module: "Repairs",
		entityType: "technician",
		entityId: technician.id,
		entityLabel: technician.name,
		oldValue: toPlain(existing),
		newValue: toPlain(technician),
		details: `Technician "${technician.name}" soft deleted.`,
		isSuspicious: true,
	});
	return { ok: true };
};

export const getSuppliers = async (filters = {}) => {
	const prisma = await getPrismaClient();
	const search = normalizeText(filters.search);
	const { page, pageSize, skip, take } = toPageInput(filters);
	const where = withNotDeletedWhere(
		search
			? {
					OR: [
						{ name: { contains: search } },
						{ contactPerson: { contains: search } },
						{ phone: { contains: search } },
					],
				}
			: {},
	);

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
	await logDomainAction(prisma, {
		action: "SUPPLIER_CREATED",
		module: "Suppliers",
		entityType: "supplier",
		entityId: supplier.id,
		entityLabel: supplier.name,
		newValue: toPlain(supplier),
		details: `Supplier "${supplier.name}" created.`,
	});
	return toPlain(supplier);
};

export const updateSupplier = async (id, payload) => {
	const prisma = await getPrismaClient();
	const supplierId = toPositiveInteger(id, "Supplier id");
	const existing = await prisma.supplier.findFirst({
		where: {
			id: supplierId,
			deletedAt: null,
		},
	});
	if (!existing) {
		throw new Error("Supplier not found.");
	}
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
	await logDomainAction(prisma, {
		action: "SUPPLIER_UPDATED",
		module: "Suppliers",
		entityType: "supplier",
		entityId: supplier.id,
		entityLabel: supplier.name,
		oldValue: toPlain(existing),
		newValue: toPlain(supplier),
		details: `Supplier "${supplier.name}" updated.`,
	});
	return toPlain(supplier);
};

export const deleteSupplier = async (id) => {
	const prisma = await getPrismaClient();
	const supplierId = toPositiveInteger(id, "Supplier id");
	const existing = await prisma.supplier.findFirst({
		where: {
			id: supplierId,
			deletedAt: null,
		},
	});
	if (!existing) {
		throw new Error("Supplier not found.");
	}
	const supplier = await prisma.supplier.update({
		where: { id: supplierId },
		data: { deletedAt: new Date() },
	});
	await logDomainAction(prisma, {
		action: "SUPPLIER_DELETED",
		module: "Suppliers",
		entityType: "supplier",
		entityId: supplier.id,
		entityLabel: supplier.name,
		oldValue: toPlain(existing),
		newValue: toPlain(supplier),
		details: `Supplier "${supplier.name}" soft deleted.`,
		isSuspicious: true,
	});
	return { ok: true };
};

export const getInventoryCategories = async () => {
	const prisma = await getPrismaClient();
	return getInventoryCategoryRows(prisma);
};

export const createInventoryCategory = async (payload) => {
	const prisma = await getPrismaClient();
	const categoryName = normalizeInventoryCategoryName(payload?.name);
	const categoryKey = normalizeInventoryCategoryKey(payload?.name);

	// Check if an active (non-deleted) category with the same key already exists.
	const activeRows = await prisma.$queryRawUnsafe(
		`SELECT id
		 FROM "InventoryCategoryOption"
		 WHERE "nameKey" = ?
		   AND "deletedAt" IS NULL
		 LIMIT 1;`,
		categoryKey,
	);
	if (Array.isArray(activeRows) && activeRows.length > 0) {
		throw new Error("Category already exists.");
	}

	// Check if a soft-deleted category with the same nameKey exists. If so,
	// restore it instead of inserting a new row (the DB has a hard UNIQUE index
	// on nameKey, so a second INSERT would violate the constraint).
	const deletedRows = await prisma.$queryRawUnsafe(
		`SELECT id
		 FROM "InventoryCategoryOption"
		 WHERE "nameKey" = ?
		   AND "deletedAt" IS NOT NULL
		 LIMIT 1;`,
		categoryKey,
	);
	if (Array.isArray(deletedRows) && deletedRows.length > 0) {
		const deletedId = deletedRows[0].id;
		await prisma.$executeRawUnsafe(
			`UPDATE "InventoryCategoryOption"
			 SET "name"      = ?,
			     "deletedAt" = NULL,
			     "updatedAt" = CURRENT_TIMESTAMP
			 WHERE id = ?;`,
			categoryName,
			deletedId,
		);
	} else {
		await prisma.$executeRawUnsafe(
			`INSERT INTO "InventoryCategoryOption" ("name", "nameKey", "createdAt", "updatedAt")
			 VALUES (?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);`,
			categoryName,
			categoryKey,
		);
	}

	const rows = await getInventoryCategoryRows(prisma);
	const created = rows.find((row) => row.nameKey === categoryKey) || null;
	if (created) {
		await logDomainAction(prisma, {
			action: "SETTINGS_CHANGED",
			module: "Inventory",
			entityType: "category",
			entityId: created.id,
			entityLabel: created.name,
			newValue: created,
			details: `Inventory category "${created.name}" created.`,
		});
	}
	return created;
};

export const updateInventoryCategory = async (id, payload) => {
	const prisma = await getPrismaClient();
	const categoryId = toPositiveInteger(id, "Category id");
	const nextName = normalizeInventoryCategoryName(payload?.name);
	const nextKey = normalizeInventoryCategoryKey(payload?.name);

	const existingRows = await prisma.$queryRawUnsafe(
		`SELECT id, name, nameKey
		 FROM "InventoryCategoryOption"
		 WHERE id = ?
		   AND "deletedAt" IS NULL
		 LIMIT 1;`,
		categoryId,
	);
	const existing = Array.isArray(existingRows) ? existingRows[0] : null;
	if (!existing) {
		throw new Error("Category not found.");
	}
	const currentName = normalizeText(existing.name);
	const currentKey = normalizeText(existing.nameKey);
	if (currentKey === nextKey) {
		if (currentName !== nextName) {
			await prisma.$executeRawUnsafe(
				`UPDATE "InventoryCategoryOption"
				 SET "name" = ?,
				     "updatedAt" = CURRENT_TIMESTAMP
				 WHERE id = ?;`,
				nextName,
				categoryId,
			);
			await prisma.$executeRawUnsafe(
				`UPDATE "InventoryItem"
				 SET "category" = ?,
				     "updatedAt" = CURRENT_TIMESTAMP
				 WHERE TRIM(COALESCE("category", '')) = ?;`,
				nextName,
				currentName,
			);
			await prisma.$executeRawUnsafe(
				`UPDATE "InventoryItemCategoryLink"
				 SET "categoryName" = ?
				 WHERE TRIM(COALESCE("categoryName", '')) = ?;`,
				nextName,
				currentName,
			);
		}
		const rows = await getInventoryCategoryRows(prisma);
		const updated = rows.find((row) => row.id === categoryId) || null;
		if (updated) {
			await logDomainAction(prisma, {
				action: "SETTINGS_CHANGED",
				module: "Inventory",
				entityType: "category",
				entityId: updated.id,
				entityLabel: updated.name,
				oldValue: { name: currentName, nameKey: currentKey },
				newValue: updated,
				details: `Inventory category renamed from "${currentName}" to "${updated.name}".`,
			});
		}
		return updated;
	}

	const duplicateRows = await prisma.$queryRawUnsafe(
		`SELECT id
		 FROM "InventoryCategoryOption"
		 WHERE "nameKey" = ?
		   AND "deletedAt" IS NULL
		 LIMIT 1;`,
		nextKey,
	);
	if (Array.isArray(duplicateRows) && duplicateRows.length > 0) {
		throw new Error("Another category with this name already exists.");
	}

	// If a soft-deleted row occupies the same nameKey, hard-delete it first.
	// The DB has a unique index on nameKey so the UPDATE below would fail
	// otherwise (SQLITE_CONSTRAINT_UNIQUE).
	await prisma.$executeRawUnsafe(
		`DELETE FROM "InventoryCategoryOption"
		 WHERE "nameKey" = ?
		   AND "deletedAt" IS NOT NULL;`,
		nextKey,
	);

	await prisma.$transaction(async (tx) => {
		await tx.$executeRawUnsafe(
			`UPDATE "InventoryCategoryOption"
			 SET "name" = ?,
			     "nameKey" = ?,
			     "updatedAt" = CURRENT_TIMESTAMP
			 WHERE id = ?;`,
			nextName,
			nextKey,
			categoryId,
		);
		await tx.$executeRawUnsafe(
			`UPDATE "InventoryItem"
			 SET "category" = ?,
			     "updatedAt" = CURRENT_TIMESTAMP
			 WHERE TRIM(COALESCE("category", '')) = ?;`,
			nextName,
			currentName,
		);
		await tx.$executeRawUnsafe(
			`UPDATE "InventoryItemCategoryLink"
			 SET "categoryName" = ?
			 WHERE TRIM(COALESCE("categoryName", '')) = ?;`,
			nextName,
			currentName,
		);
	});

	const rows = await getInventoryCategoryRows(prisma);
	const updated = rows.find((row) => row.id === categoryId) || null;
	if (updated) {
		await logDomainAction(prisma, {
			action: "SETTINGS_CHANGED",
			module: "Inventory",
			entityType: "category",
			entityId: updated.id,
			entityLabel: updated.name,
			oldValue: { name: currentName, nameKey: currentKey },
			newValue: updated,
			details: `Inventory category renamed from "${currentName}" to "${updated.name}".`,
		});
	}
	return updated;
};

export const deleteInventoryCategory = async (id) => {
	const prisma = await getPrismaClient();
	const categoryId = toPositiveInteger(id, "Category id");
	const rows = await getInventoryCategoryRows(prisma);
	const category = rows.find((row) => row.id === categoryId);
	if (!category) {
		throw new Error("Category not found.");
	}
	if (rows.length <= 1) {
		throw new Error("At least one category is required.");
	}
	if (toNumber(category.itemCount, 0) > 0) {
		throw new Error(
			`Category "${category.name}" is in use by ${category.itemCount} item(s). Reassign those products before deleting this category.`,
		);
	}
	await prisma.$executeRawUnsafe(
		`UPDATE "InventoryCategoryOption"
		 SET "deletedAt" = CURRENT_TIMESTAMP,
		     "updatedAt" = CURRENT_TIMESTAMP
		 WHERE id = ?;`,
		categoryId,
	);
	await logDomainAction(prisma, {
		action: "SETTINGS_CHANGED",
		module: "Inventory",
		entityType: "category",
		entityId: categoryId,
		entityLabel: category.name,
		oldValue: category,
		newValue: null,
		details: `Inventory category "${category.name}" deleted.`,
		isSuspicious: true,
	});
	return { ok: true };
};

export const getExpenseCategories = async () => {
	const prisma = await getPrismaClient();
	return getExpenseCategoryRows(prisma);
};

export const createExpenseCategory = async (payload) => {
	const prisma = await getPrismaClient();
	const categoryName = normalizeExpenseCategoryName(payload?.name);
	const categoryKey = normalizeExpenseCategoryKey(payload?.name);

	const activeRows = await prisma.$queryRawUnsafe(
		`SELECT id
		 FROM "ExpenseCategoryOption"
		 WHERE "nameKey" = ?
		   AND "deletedAt" IS NULL
		 LIMIT 1;`,
		categoryKey,
	);
	if (Array.isArray(activeRows) && activeRows.length > 0) {
		throw new Error("Category already exists.");
	}

	const deletedRows = await prisma.$queryRawUnsafe(
		`SELECT id
		 FROM "ExpenseCategoryOption"
		 WHERE "nameKey" = ?
		   AND "deletedAt" IS NOT NULL
		 LIMIT 1;`,
		categoryKey,
	);
	if (Array.isArray(deletedRows) && deletedRows.length > 0) {
		await prisma.$executeRawUnsafe(
			`UPDATE "ExpenseCategoryOption"
			 SET "name" = ?,
			     "deletedAt" = NULL,
			     "updatedAt" = CURRENT_TIMESTAMP
			 WHERE id = ?;`,
			categoryName,
			deletedRows[0].id,
		);
	} else {
		await prisma.$executeRawUnsafe(
			`INSERT INTO "ExpenseCategoryOption" ("name", "nameKey", "createdAt", "updatedAt")
			 VALUES (?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);`,
			categoryName,
			categoryKey,
		);
	}

	const rows = await getExpenseCategoryRows(prisma);
	const created = rows.find((row) => row.nameKey === categoryKey) || null;
	if (created) {
		await logDomainAction(prisma, {
			action: "SETTINGS_CHANGED",
			module: "Expenses",
			entityType: "category",
			entityId: created.id,
			entityLabel: created.name,
			newValue: created,
			details: `Expense category "${created.name}" created.`,
		});
	}
	return created;
};

export const updateExpenseCategory = async (id, payload) => {
	const prisma = await getPrismaClient();
	const categoryId = toPositiveInteger(id, "Category id");
	const nextName = normalizeExpenseCategoryName(payload?.name);
	const nextKey = normalizeExpenseCategoryKey(payload?.name);

	const existingRows = await prisma.$queryRawUnsafe(
		`SELECT id, name, nameKey
		 FROM "ExpenseCategoryOption"
		 WHERE id = ?
		   AND "deletedAt" IS NULL
		 LIMIT 1;`,
		categoryId,
	);
	const existing = Array.isArray(existingRows) ? existingRows[0] : null;
	if (!existing) {
		throw new Error("Category not found.");
	}
	const currentName = normalizeText(existing.name);
	const currentKey = normalizeText(existing.nameKey);

	if (currentKey === nextKey) {
		if (currentName !== nextName) {
			await prisma.$transaction(async (tx) => {
				await tx.$executeRawUnsafe(
					`UPDATE "ExpenseCategoryOption"
					 SET "name" = ?,
					     "updatedAt" = CURRENT_TIMESTAMP
					 WHERE id = ?;`,
					nextName,
					categoryId,
				);
				await tx.$executeRawUnsafe(
					`UPDATE "Expense"
					 SET "category" = ?,
					     "updatedAt" = CURRENT_TIMESTAMP
					 WHERE TRIM(COALESCE("category", '')) = ?;`,
					nextName,
					currentName,
				);
			});
		}
		const rows = await getExpenseCategoryRows(prisma);
		const updated = rows.find((row) => row.id === categoryId) || null;
		if (updated) {
			await logDomainAction(prisma, {
				action: "SETTINGS_CHANGED",
				module: "Expenses",
				entityType: "category",
				entityId: updated.id,
				entityLabel: updated.name,
				oldValue: { name: currentName, nameKey: currentKey },
				newValue: updated,
				details: `Expense category renamed from "${currentName}" to "${updated.name}".`,
			});
		}
		return updated;
	}

	const duplicateRows = await prisma.$queryRawUnsafe(
		`SELECT id
		 FROM "ExpenseCategoryOption"
		 WHERE "nameKey" = ?
		   AND "deletedAt" IS NULL
		 LIMIT 1;`,
		nextKey,
	);
	if (Array.isArray(duplicateRows) && duplicateRows.length > 0) {
		throw new Error("Another category with this name already exists.");
	}

	await prisma.$executeRawUnsafe(
		`DELETE FROM "ExpenseCategoryOption"
		 WHERE "nameKey" = ?
		   AND "deletedAt" IS NOT NULL;`,
		nextKey,
	);

	await prisma.$transaction(async (tx) => {
		await tx.$executeRawUnsafe(
			`UPDATE "ExpenseCategoryOption"
			 SET "name" = ?,
			     "nameKey" = ?,
			     "updatedAt" = CURRENT_TIMESTAMP
			 WHERE id = ?;`,
			nextName,
			nextKey,
			categoryId,
		);
		await tx.$executeRawUnsafe(
			`UPDATE "Expense"
			 SET "category" = ?,
			     "updatedAt" = CURRENT_TIMESTAMP
			 WHERE TRIM(COALESCE("category", '')) = ?;`,
			nextName,
			currentName,
		);
	});

	const rows = await getExpenseCategoryRows(prisma);
	const updated = rows.find((row) => row.id === categoryId) || null;
	if (updated) {
		await logDomainAction(prisma, {
			action: "SETTINGS_CHANGED",
			module: "Expenses",
			entityType: "category",
			entityId: updated.id,
			entityLabel: updated.name,
			oldValue: { name: currentName, nameKey: currentKey },
			newValue: updated,
			details: `Expense category renamed from "${currentName}" to "${updated.name}".`,
		});
	}
	return updated;
};

export const deleteExpenseCategory = async (id) => {
	const prisma = await getPrismaClient();
	const categoryId = toPositiveInteger(id, "Category id");
	const rows = await getExpenseCategoryRows(prisma);
	const category = rows.find((row) => row.id === categoryId);
	if (!category) {
		throw new Error("Category not found.");
	}
	if (rows.length <= 1) {
		throw new Error("At least one category is required.");
	}
	if (toNumber(category.expenseCount, 0) > 0) {
		throw new Error(
			`Category "${category.name}" is in use by ${category.expenseCount} expense(s). Reassign those expenses before deleting this category.`,
		);
	}
	await prisma.$executeRawUnsafe(
		`UPDATE "ExpenseCategoryOption"
		 SET "deletedAt" = CURRENT_TIMESTAMP,
		     "updatedAt" = CURRENT_TIMESTAMP
		 WHERE id = ?;`,
		categoryId,
	);
	await logDomainAction(prisma, {
		action: "SETTINGS_CHANGED",
		module: "Expenses",
		entityType: "category",
		entityId: categoryId,
		entityLabel: category.name,
		oldValue: category,
		newValue: null,
		details: `Expense category "${category.name}" deleted.`,
		isSuspicious: true,
	});
	return { ok: true };
};

const INVENTORY_SORT_COLUMNS = {
	sku: `i."sku"`,
	name: `i."name"`,
	quantity: `i."quantity"`,
	createdAt: `i."createdAt"`,
	updatedAt: `i."updatedAt"`,
};

const resolveInventorySort = (filters = {}) => {
	const requestedSortBy = normalizeText(filters.sortBy);
	const sortColumn =
		INVENTORY_SORT_COLUMNS[requestedSortBy] || INVENTORY_SORT_COLUMNS.updatedAt;
	const sortOrder =
		normalizeText(filters.sortOrder).toLowerCase() === "asc" ? "ASC" : "DESC";
	return { sortColumn, sortOrder };
};

const resolveInventoryStockState = (value) => {
	const normalized = normalizeText(value).toUpperCase();
	if (normalized === "OUT" || normalized === "REFILL" || normalized === "LOW") {
		return normalized;
	}
	return "";
};

const buildInventoryTypeFilterSql = (rawType) => {
	const type = normalizeText(rawType).toUpperCase();
	if (type === "FOR_SALE") {
		return {
			sql: `i."type" IN ('for_sale', 'both')`,
			params: [],
		};
	}
	if (type === "INTERNAL_USE") {
		return {
			sql: `i."type" IN ('internal_use', 'both')`,
			params: [],
		};
	}
	if (type === "BOTH") {
		return {
			sql: `i."type" = 'both'`,
			params: [],
		};
	}
	return {
		sql: "",
		params: [],
	};
};

const buildInventoryFilterSql = (
	filters = {},
	{ includeStockState = true } = {},
) => {
	const params = [];
	const whereClauses = [`i."deletedAt" IS NULL`];
	const search = normalizeText(filters.search);
	const categoryFilter = normalizeText(filters.category);
	const typeFilter = buildInventoryTypeFilterSql(filters.type);
	const stockState = resolveInventoryStockState(filters.stockState);

	if (search) {
		const pattern = `%${search}%`;
		whereClauses.push(
			`(
				COALESCE(i."sku", '') LIKE ?
				OR COALESCE(i."name", '') LIKE ?
				OR COALESCE(i."brand", '') LIKE ?
				OR COALESCE(i."model", '') LIKE ?
			)`,
		);
		params.push(pattern, pattern, pattern, pattern);
	}

	if (categoryFilter) {
		whereClauses.push(
			`(
				i."category" = ?
				OR EXISTS (
					SELECT 1
					FROM "InventoryItemCategoryLink" l
					WHERE l."inventoryItemId" = i.id
					  AND l."categoryName" = ?
				)
			)`,
		);
		params.push(categoryFilter, categoryFilter);
	}

	if (typeFilter.sql) {
		whereClauses.push(typeFilter.sql);
		params.push(...typeFilter.params);
	}

	if (filters.supplierId) {
		whereClauses.push(`i."supplierId" = ?`);
		params.push(toPositiveInteger(filters.supplierId, "Supplier id"));
	}

	if (includeStockState) {
		if (stockState === "OUT") {
			whereClauses.push(`i."quantity" = 0`);
		} else if (stockState === "REFILL") {
			whereClauses.push(`i."quantity" <= i."minQuantity"`);
		} else if (stockState === "LOW") {
			whereClauses.push(`i."quantity" > 0 AND i."quantity" <= i."minQuantity"`);
		}
	}

	return {
		whereSql:
			whereClauses.length > 0 ? `WHERE ${whereClauses.join(" AND ")}` : "",
		params,
	};
};

const mapInventoryListRow = (row = {}) => {
	const quantity = toNumber(row.quantity, 0);
	const minQuantity = toNumber(row.minQuantity, 0);
	const normalizedType = normalizeInventoryType(row.type, "BOTH");
	let stockStatus = "OK";
	if (quantity <= 0) {
		stockStatus = "OUT";
	} else if (quantity <= minQuantity) {
		stockStatus = "LOW";
	}

	const supplierIdRaw = row.supplier_id;
	const supplierId =
		supplierIdRaw === null || supplierIdRaw === undefined
			? null
			: toNumber(supplierIdRaw, 0);
	const supplier =
		supplierId && supplierId > 0
			? {
					id: supplierId,
					name: row.supplier_name || "",
					contactPerson: row.supplier_contactPerson || "",
					phone: row.supplier_phone || "",
					email: row.supplier_email || null,
					address: row.supplier_address || null,
					deletedAt: row.supplier_deletedAt || null,
					createdAt: row.supplier_createdAt || null,
					updatedAt: row.supplier_updatedAt || null,
				}
			: null;

	return {
		id: toNumber(row.id, 0),
		name: row.name || "",
		sku: row.sku || "",
		barcode: row.barcode || null,
		imagePath: row.imagePath || null,
		category: row.category || "",
		type: normalizedType,
		brand: row.brand || null,
		model: row.model || null,
		costPrice: row.costPrice,
		sellPrice: row.sellPrice,
		quantity,
		minQuantity,
		supplierId: supplierId && supplierId > 0 ? supplierId : null,
		deletedAt: row.deletedAt || null,
		createdAt: row.createdAt,
		updatedAt: row.updatedAt,
		lastPriceChangedAt: row.last_price_changed_at || null,
		lastPriceChangedByName: row.last_price_changed_by_name || null,
		lastPriceChangedByRole: row.last_price_changed_by_role || null,
		stockStatus,
		supplier,
	};
};

export const getInventoryStockCounts = async (filters = {}) => {
	const prisma = await getPrismaClient();
	const { whereSql, params } = buildInventoryFilterSql(filters, {
		includeStockState: false,
	});
	const rows = await prisma.$queryRawUnsafe(
		`SELECT
			 COALESCE(SUM(CASE WHEN i."quantity" <= i."minQuantity" THEN 1 ELSE 0 END), 0) as refillCount,
			 COALESCE(SUM(CASE WHEN i."quantity" = 0 THEN 1 ELSE 0 END), 0) as outCount
		 FROM "InventoryItem" i
		 ${whereSql};`,
		...params,
	);

	return {
		refill: Math.max(0, toNumber(rows?.[0]?.refillCount, 0)),
		out: Math.max(0, toNumber(rows?.[0]?.outCount, 0)),
	};
};

export const getInventory = async (filters = {}) => {
	const prisma = await getPrismaClient();
	const { page, pageSize, skip, take } = toPageInput(filters);
	const { whereSql, params } = buildInventoryFilterSql(filters, {
		includeStockState: true,
	});
	const { sortColumn, sortOrder } = resolveInventorySort(filters);

	const [countRows, rows] = await Promise.all([
		prisma.$queryRawUnsafe(
			`SELECT COUNT(*) as total
			 FROM "InventoryItem" i
			 ${whereSql};`,
			...params,
		),
		prisma.$queryRawUnsafe(
			`SELECT
				 i."id" as id,
				 i."name" as name,
				 i."sku" as sku,
				 i."barcode" as barcode,
				 i."imagePath" as imagePath,
				 i."category" as category,
				 i."type" as type,
				 i."brand" as brand,
				 i."model" as model,
				 i."costPrice" as costPrice,
				 i."sellPrice" as sellPrice,
				 i."quantity" as quantity,
				 i."minQuantity" as minQuantity,
				 i."supplierId" as supplierId,
				 i."deletedAt" as deletedAt,
				 i."createdAt" as createdAt,
				 i."updatedAt" as updatedAt,
				 (
				 	SELECT a."timestamp"
				 	FROM "audit_logs" a
				 	WHERE a."module" = 'Inventory'
				 	  AND a."entity_type" = 'product'
				 	  AND a."entity_id" = i."id"
				 	  AND a."action" = 'PRICE_CHANGED'
				 	ORDER BY a."id" DESC
				 	LIMIT 1
				 ) as last_price_changed_at,
				 (
				 	SELECT a."user_name"
				 	FROM "audit_logs" a
				 	WHERE a."module" = 'Inventory'
				 	  AND a."entity_type" = 'product'
				 	  AND a."entity_id" = i."id"
				 	  AND a."action" = 'PRICE_CHANGED'
				 	ORDER BY a."id" DESC
				 	LIMIT 1
				 ) as last_price_changed_by_name,
				 (
				 	SELECT a."user_role"
				 	FROM "audit_logs" a
				 	WHERE a."module" = 'Inventory'
				 	  AND a."entity_type" = 'product'
				 	  AND a."entity_id" = i."id"
				 	  AND a."action" = 'PRICE_CHANGED'
				 	ORDER BY a."id" DESC
				 	LIMIT 1
				 ) as last_price_changed_by_role,
				 s."id" as supplier_id,
				 s."name" as supplier_name,
				 s."contactPerson" as supplier_contactPerson,
				 s."phone" as supplier_phone,
				 s."email" as supplier_email,
				 s."address" as supplier_address,
				 s."deletedAt" as supplier_deletedAt,
				 s."createdAt" as supplier_createdAt,
				 s."updatedAt" as supplier_updatedAt
			 FROM "InventoryItem" i
			 LEFT JOIN "Supplier" s ON s."id" = i."supplierId"
			 ${whereSql}
			 ORDER BY ${sortColumn} ${sortOrder}
			 LIMIT ? OFFSET ?;`,
			...params,
			take,
			skip,
		),
	]);

	const mappedRows = toPlain(rows || []).map((row) => mapInventoryListRow(row));

	const mappedRowsWithCategories = await attachInventoryCategories(
		prisma,
		mappedRows,
	);
	return toListResult(
		mappedRowsWithCategories,
		toNumber(countRows?.[0]?.total, 0),
		page,
		pageSize,
	);
};

const buildPosInventoryTypeFilterSql = buildInventoryTypeFilterSql;

export const getPosInventoryProducts = async (filters = {}) => {
	const prisma = await getPrismaClient();
	const { page, pageSize, skip, take } = toPageInput(filters);
	const search = normalizeText(filters.search);
	const categoryFilter = normalizeText(filters.category);
	const whereClauses = [`i."deletedAt" IS NULL`];
	const params = [];
	const typeFilter = buildPosInventoryTypeFilterSql(filters.type);

	if (search) {
		const pattern = `%${search}%`;
		whereClauses.push(
			`(
				COALESCE(i."sku", '') LIKE ?
				OR COALESCE(i."name", '') LIKE ?
				OR COALESCE(i."brand", '') LIKE ?
				OR COALESCE(i."model", '') LIKE ?
				OR COALESCE(i."barcode", '') LIKE ?
			)`,
		);
		params.push(pattern, pattern, pattern, pattern, pattern);
	}

	if (categoryFilter) {
		whereClauses.push(
			`(
				i."category" = ?
				OR EXISTS (
					SELECT 1
					FROM "InventoryItemCategoryLink" l
					WHERE l."inventoryItemId" = i.id
					  AND l."categoryName" = ?
				)
			)`,
		);
		params.push(categoryFilter, categoryFilter);
	}

	if (typeFilter.sql) {
		whereClauses.push(typeFilter.sql);
		params.push(...typeFilter.params);
	}

	const whereSql = `WHERE ${whereClauses.join(" AND ")}`;

	const [countRows, rows] = await Promise.all([
		prisma.$queryRawUnsafe(
			`SELECT COUNT(*) as total
			 FROM "InventoryItem" i
			 ${whereSql};`,
			...params,
		),
		prisma.$queryRawUnsafe(
			`SELECT
				 i."id" as id,
				 i."name" as name,
				 i."sku" as sku,
				 i."barcode" as barcode,
				 i."imagePath" as imagePath,
				 i."category" as category,
				 i."type" as type,
				 i."brand" as brand,
				 i."model" as model,
				 i."costPrice" as costPrice,
				 i."sellPrice" as sellPrice,
				 i."quantity" as quantity,
				 i."minQuantity" as minQuantity,
				 i."supplierId" as supplierId,
				 i."deletedAt" as deletedAt,
				 i."createdAt" as createdAt,
				 i."updatedAt" as updatedAt
			 FROM "InventoryItem" i
			 ${whereSql}
			 ORDER BY i."updatedAt" DESC
			 LIMIT ? OFFSET ?;`,
			...params,
			take,
			skip,
		),
	]);

	return toListResult(
		toPlain(rows || []).map((row) => mapInventoryListRow(row)),
		toNumber(countRows?.[0]?.total, 0),
		page,
		pageSize,
	);
};

export const getInventoryByCode = async (rawCode) => {
	const prisma = await getPrismaClient();
	const code = normalizeText(rawCode);
	if (!code) {
		return null;
	}

	const rows = await prisma.$queryRawUnsafe(
		`SELECT
			 i."id" as id,
			 i."name" as name,
			 i."sku" as sku,
			 i."barcode" as barcode,
			 i."imagePath" as imagePath,
			 i."category" as category,
			 i."type" as type,
			 i."brand" as brand,
			 i."model" as model,
			 i."costPrice" as costPrice,
			 i."sellPrice" as sellPrice,
			 i."quantity" as quantity,
			 i."minQuantity" as minQuantity,
			 i."supplierId" as supplierId,
			 i."deletedAt" as deletedAt,
			 i."createdAt" as createdAt,
			 i."updatedAt" as updatedAt
		 FROM "InventoryItem" i
		 WHERE i."deletedAt" IS NULL
		   AND (
				i."barcode" = ? COLLATE NOCASE
				OR i."sku" = ? COLLATE NOCASE
		   )
		 ORDER BY
			 CASE
				WHEN i."barcode" = ? COLLATE NOCASE THEN 0
				ELSE 1
			 END,
			 i."updatedAt" DESC
		 LIMIT 1;`,
		code,
		code,
		code,
	);
	const row = toPlain(rows || [])[0];
	return row ? mapInventoryListRow(row) : null;
};

export const getInventoryById = async (id) => {
	const prisma = await getPrismaClient();
	const inventoryId = toPositiveInteger(id, "Inventory item id");
	const inventoryItem = await prisma.inventoryItem.findFirst({
		where: {
			id: inventoryId,
			deletedAt: null,
		},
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
	const withCategories = await attachInventoryCategories(prisma, [
		inventoryItem,
	]);
	return withCategories[0] || toPlain(inventoryItem);
};

export const createInventoryItem = async (payload) => {
	const prisma = await getPrismaClient();
	const name = normalizeText(payload.name);
	if (!name) {
		throw new Error("Inventory item name and SKU are required.");
	}
	const requestedSku = normalizeText(payload.sku);
	const sku =
		requestedSku ||
		(await resolveUniqueInventorySku(prisma, buildSkuFromName(name)));
	if (!sku) {
		throw new Error("Inventory item name and SKU are required.");
	}
	const inventoryType = normalizeInventoryType(payload.type, "BOTH");

	const quantity =
		payload.quantity !== undefined
			? toNonNegativeInteger(payload.quantity, "Quantity")
			: 1;
	const minQuantity = toPositiveInteger(
		payload.minQuantity || 1,
		"Minimum quantity",
	);
	const imagePath = payload.imagePath
		? await persistInventoryImage(payload.imagePath)
		: null;
	const supplierId = payload.supplierId
		? toPositiveInteger(payload.supplierId, "Supplier id")
		: null;
	if (supplierId) {
		const supplier = await prisma.supplier.findFirst({
			where: {
				id: supplierId,
				deletedAt: null,
			},
		});
		if (!supplier) {
			throw new Error("Supplier not found.");
		}
	}
	const categoryNames = await resolveInventoryCategoriesForWrite(
		prisma,
		payload.categories,
		payload.category,
		{ fallbackToDefault: true },
	);
	/* Pre-check for duplicate SKU / name before inserting */
	const existingBySku = await prisma.inventoryItem.findFirst({
		where: { sku, deletedAt: null },
		select: { id: true },
	});
	if (existingBySku) {
		throw new Error(`An inventory item with SKU "${sku}" already exists.`);
	}
	const existingByName = await prisma.inventoryItem.findFirst({
		where: { name, deletedAt: null },
		select: { id: true },
	});
	if (existingByName) {
		throw new Error(
			`An inventory item with the name "${name}" already exists.`,
		);
	}

	const item = await prisma.inventoryItem.create({
		data: {
			name,
			sku,
			barcode: asNullableText(payload.barcode),
			imagePath,
			category: categoryNames[0],
			type: inventoryType,
			brand: asNullableText(payload.brand),
			model: asNullableText(payload.model),
			costPrice: toNumber(payload.costPrice, 0),
			sellPrice: toNumber(payload.sellPrice, 0),
			quantity,
			minQuantity,
			supplierId,
		},
		include: {
			supplier: true,
		},
	});
	await syncInventoryItemCategoryLinks(prisma, item.id, categoryNames);
	await logDomainAction(prisma, {
		action: "PRODUCT_CREATED",
		module: "Inventory",
		entityType: "product",
		entityId: item.id,
		entityLabel: item.name,
		newValue: toPlain(item),
		details: `Product "${item.name}" created.`,
	});

	if (quantity > 0) {
		await createStockAdjustment(prisma, {
			inventoryItemId: item.id,
			delta: quantity,
			reason: "RECEIVED_SHIPMENT",
			note: "Initial stock",
		});
		await logDomainAction(prisma, {
			action: "STOCK_RECEIVED",
			module: "Inventory",
			entityType: "product",
			entityId: item.id,
			entityLabel: item.name,
			newValue: {
				delta: quantity,
				reason: "RECEIVED_SHIPMENT",
				quantity: item.quantity,
			},
			details: `Initial stock added (${quantity}).`,
		});
	}
	await maybeLogLowStockAlert(
		prisma,
		item,
		Math.max(0, quantity + 1),
		quantity,
		`Product "${item.name}" started at or below low-stock threshold.`,
	);

	const withCategories = await attachInventoryCategories(prisma, [item]);
	return withCategories[0] || toPlain(item);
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
	const inventoryType =
		payload.type !== undefined
			? normalizeInventoryType(payload.type, "")
			: undefined;
	if (payload.type !== undefined && !inventoryType) {
		throw new Error("Invalid inventory type.");
	}
	const categoryNames =
		payload.category !== undefined || payload.categories !== undefined
			? await resolveInventoryCategoriesForWrite(
					prisma,
					payload.categories,
					payload.category,
					{
						fallbackToDefault: false,
					},
				)
			: undefined;

	const item = await prisma.$transaction(async (tx) => {
		const existing = await tx.inventoryItem.findFirst({
			where: {
				id: inventoryId,
				deletedAt: null,
			},
		});
		if (!existing) {
			throw new Error("Inventory item not found.");
		}
		const existingCostPrice = toNumber(existing.costPrice, 0);
		const existingSellPrice = toNumber(existing.sellPrice, 0);
		const nextCostPrice =
			payload.costPrice !== undefined
				? toNumber(payload.costPrice, 0)
				: existingCostPrice;
		const nextSellPrice =
			payload.sellPrice !== undefined
				? toNumber(payload.sellPrice, 0)
				: existingSellPrice;
		const hasPriceChanged =
			existingCostPrice !== nextCostPrice ||
			existingSellPrice !== nextSellPrice;
		const priceChangeReason = hasPriceChanged
			? normalizeText(payload.priceChangeReason) || DEFAULT_PRICE_CHANGE_REASON
			: "";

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
		let nextSupplierId;
		if (payload.supplierId === null) {
			nextSupplierId = null;
		} else if (payload.supplierId) {
			nextSupplierId = toPositiveInteger(payload.supplierId, "Supplier id");
			const supplier = await tx.supplier.findFirst({
				where: {
					id: nextSupplierId,
					deletedAt: null,
				},
			});
			if (!supplier) {
				throw new Error("Supplier not found.");
			}
		}

		/* Pre-check for duplicate SKU / name (exclude self) */
		if (sku) {
			const existingBySku = await tx.inventoryItem.findFirst({
				where: { sku, id: { not: inventoryId }, deletedAt: null },
				select: { id: true },
			});
			if (existingBySku) {
				throw new Error(`An inventory item with SKU "${sku}" already exists.`);
			}
		}
		if (name) {
			const existingByName = await tx.inventoryItem.findFirst({
				where: { name, id: { not: inventoryId }, deletedAt: null },
				select: { id: true },
			});
			if (existingByName) {
				throw new Error(
					`An inventory item with the name "${name}" already exists.`,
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
				category: categoryNames ? categoryNames[0] : undefined,
				type: inventoryType || undefined,
				brand:
					payload.brand !== undefined
						? asNullableText(payload.brand)
						: undefined,
				model:
					payload.model !== undefined
						? asNullableText(payload.model)
						: undefined,
				costPrice: payload.costPrice !== undefined ? nextCostPrice : undefined,
				sellPrice: payload.sellPrice !== undefined ? nextSellPrice : undefined,
				quantity,
				minQuantity:
					payload.minQuantity !== undefined
						? toPositiveInteger(payload.minQuantity, "Minimum quantity")
						: undefined,
				supplierId: nextSupplierId,
			},
			include: {
				supplier: true,
			},
		});
		if (categoryNames) {
			await syncInventoryItemCategoryLinks(tx, updated.id, categoryNames);
		}

		if (quantity !== undefined && quantity !== existing.quantity) {
			await createStockAdjustment(tx, {
				inventoryItemId: existing.id,
				delta: quantity - existing.quantity,
				reason: "MANUAL_CORRECTION",
				note: "Adjusted via inventory item update",
			});
		}
		await logDomainAction(tx, {
			action: "PRODUCT_UPDATED",
			module: "Inventory",
			entityType: "product",
			entityId: updated.id,
			entityLabel: updated.name,
			oldValue: toPlain(existing),
			newValue: toPlain(updated),
			details: `Product "${updated.name}" updated.`,
		});
		if (hasPriceChanged) {
			const priceChangedToday = await auditActionCountForEntityToday(
				tx,
				"PRICE_CHANGED",
				"product",
				updated.id,
			);
			await logDomainAction(tx, {
				action: "PRICE_CHANGED",
				module: "Inventory",
				entityType: "product",
				entityId: updated.id,
				entityLabel: updated.name,
				oldValue: {
					costPrice: toNumber(existing.costPrice, 0),
					sellPrice: toNumber(existing.sellPrice, 0),
				},
				newValue: {
					costPrice: toNumber(updated.costPrice, 0),
					sellPrice: toNumber(updated.sellPrice, 0),
					reason: priceChangeReason,
				},
				details: `Price changed for "${updated.name}". Reason: ${priceChangeReason}.`,
				isSuspicious: priceChangedToday >= 1,
			});
		}
		await maybeLogLowStockAlert(
			tx,
			updated,
			existing.quantity,
			updated.quantity,
			`Product "${updated.name}" crossed low-stock threshold after update.`,
		);

		return updated;
	});
	const withCategories = await attachInventoryCategories(prisma, [item]);
	return withCategories[0] || toPlain(item);
};

export const deleteInventoryItem = async (id) => {
	const prisma = await getPrismaClient();
	const inventoryId = toPositiveInteger(id, "Inventory item id");
	const existing = await prisma.inventoryItem.findFirst({
		where: {
			id: inventoryId,
			deletedAt: null,
		},
	});
	if (!existing) {
		throw new Error("Inventory item not found.");
	}
	try {
		await prisma.inventoryItem.update({
			where: { id: inventoryId },
			data: {
				deletedAt: new Date(),
			},
		});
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
	await logDomainAction(prisma, {
		action: "PRODUCT_DELETED",
		module: "Inventory",
		entityType: "product",
		entityId: existing.id,
		entityLabel: existing.name,
		oldValue: toPlain(existing),
		newValue: { deletedAt: new Date().toISOString() },
		details: `Product "${existing.name}" soft deleted.`,
		isSuspicious: true,
	});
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
		const existing = await tx.inventoryItem.findFirst({
			where: {
				id: inventoryId,
				deletedAt: null,
			},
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
			quantityBefore: existing.quantity,
			quantityAfter: nextQuantity,
			unitCost: existing.costPrice,
			totalCost: Math.abs(delta) * toNumber(existing.costPrice, 0),
			referenceType: "manual_stock_adjustment",
			relatedRepairJobId: metadata.relatedRepairJobId || null,
			relatedSaleId: metadata.relatedSaleId || null,
		});
		await logDomainAction(tx, {
			action: "STOCK_ADJUSTED",
			module: "Inventory",
			entityType: "product",
			entityId: updated.id,
			entityLabel: updated.name,
			oldValue: { quantity: existing.quantity },
			newValue: {
				quantity: updated.quantity,
				delta,
				reason,
				note: asNullableText(note),
			},
			details: `Stock adjusted for "${updated.name}" (${delta > 0 ? "+" : ""}${delta}).`,
			isSuspicious: Math.abs(delta) >= 20,
		});
		await maybeLogLowStockAlert(
			tx,
			updated,
			existing.quantity,
			nextQuantity,
			`Product "${updated.name}" crossed low-stock threshold after stock adjustment.`,
		);
		return updated;
	});

	return toPlain(item);
};

const mapInventoryAdjustmentRow = (row = {}) => ({
	id: toNumber(row.id, 0),
	inventoryItemId: toNumber(row.inventoryItemId, 0),
	product: row.product || null,
	sku: row.sku || null,
	barcode: row.barcode || null,
	adjustmentType: row.adjustmentType,
	systemQuantityBefore: toNumber(row.systemQuantityBefore, 0),
	actualQuantity: toNumber(row.actualQuantity, 0),
	differenceQuantity: toNumber(row.differenceQuantity, 0),
	unitCost: roundMoney(row.unitCost),
	totalCostImpact: roundMoney(row.totalCostImpact),
	reason: row.reason,
	notes: row.notes || "",
	userId: row.userId == null ? null : toNumber(row.userId, 0),
	userName: row.userName || null,
	createdAt: row.createdAt,
});

const mapDamagedStockRow = (row = {}) => ({
	id: toNumber(row.id, 0),
	inventoryItemId: toNumber(row.inventoryItemId, 0),
	product: row.product || null,
	sku: row.sku || null,
	barcode: row.barcode || null,
	quantity: toNumber(row.quantity, 0),
	unitCost: roundMoney(row.unitCost),
	totalLoss: roundMoney(row.totalLoss),
	reason: row.reason,
	notes: row.notes || "",
	userId: row.userId == null ? null : toNumber(row.userId, 0),
	userName: row.userName || null,
	createdAt: row.createdAt,
});

export const createInventoryAdjustment = async (payload = {}) => {
	const prisma = await getPrismaClient();
	const inventoryId = toPositiveInteger(
		payload.inventoryItemId || payload.productId,
		"Inventory item id",
	);
	const actualQuantity = Math.floor(
		toNumber(payload.actualQuantity, Number.NaN),
	);
	if (!Number.isInteger(actualQuantity) || actualQuantity < 0) {
		throw new Error("Actual quantity must be zero or a positive integer.");
	}
	const reason = normalizeText(payload.reason);
	if (!reason) {
		throw new Error("Adjustment reason is required.");
	}
	const notes = asNullableText(payload.notes);
	const auditUser = resolveAuditUser(payload);

	const created = await prisma.$transaction(async (tx) => {
		const existing = await tx.inventoryItem.findFirst({
			where: { id: inventoryId, deletedAt: null },
		});
		if (!existing) {
			throw new Error("Inventory item not found.");
		}
		const beforeQuantity = toNumber(existing.quantity, 0);
		const difference = actualQuantity - beforeQuantity;
		if (difference === 0) {
			throw new Error("Actual quantity matches system quantity. No adjustment was created.");
		}
		const adjustmentType = difference > 0 ? "increase" : "decrease";
		const unitCost = roundMoney(existing.costPrice);
		const totalCostImpact = roundMoney(Math.abs(difference) * unitCost);
		const adjustmentRows = await tx.$queryRawUnsafe(
			`INSERT INTO "InventoryAdjustment"
			 ("inventoryItemId", "adjustmentType", "systemQuantityBefore", "actualQuantity",
			  "differenceQuantity", "unitCost", "totalCostImpact", "reason", "notes",
			  "userId", "userName", "createdAt")
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
			 RETURNING *;`,
			existing.id,
			adjustmentType,
			beforeQuantity,
			actualQuantity,
			difference,
			unitCost,
			totalCostImpact,
			reason,
			notes,
			toNumber(auditUser.userId, SYSTEM_AUDIT_USER_ID),
			auditUser.userName,
		);
		const adjustment = adjustmentRows?.[0];
		await tx.inventoryItem.update({
			where: { id: existing.id },
			data: { quantity: actualQuantity },
		});
		await createStockAdjustment(tx, {
			inventoryItemId: existing.id,
			delta: difference,
			reason:
				difference > 0
					? "INVENTORY_ADJUSTMENT_IN"
					: "INVENTORY_ADJUSTMENT_OUT",
			note: [reason, notes].filter(Boolean).join(" | "),
			quantityBefore: beforeQuantity,
			quantityAfter: actualQuantity,
			unitCost,
			totalCost: totalCostImpact,
			referenceType: "inventory_adjustment",
			referenceId: adjustment.id,
			userId: auditUser.userId,
			userName: auditUser.userName,
		});
		await logDomainAction(tx, {
			action: "INVENTORY_ADJUSTMENT_CREATED",
			module: "Inventory",
			entityType: "inventory_adjustment",
			entityId: adjustment.id,
			entityLabel: existing.name,
			oldValue: { quantity: beforeQuantity },
			newValue: {
				quantity: actualQuantity,
				difference,
				unitCost,
				totalCostImpact,
				reason,
			},
			details: `Inventory adjustment for "${existing.name}" ${difference > 0 ? "+" : ""}${difference}.`,
			isSuspicious: Math.abs(difference) >= 20,
		});
		await maybeLogLowStockAlert(
			tx,
			{ ...existing, quantity: actualQuantity },
			beforeQuantity,
			actualQuantity,
			`Product "${existing.name}" crossed low-stock threshold after inventory adjustment.`,
		);
		return { ...adjustment, product: existing.name, sku: existing.sku, barcode: existing.barcode };
	});

	return mapInventoryAdjustmentRow(created);
};

export const createDamagedStock = async (payload = {}) => {
	const prisma = await getPrismaClient();
	const inventoryId = toPositiveInteger(
		payload.inventoryItemId || payload.productId,
		"Inventory item id",
	);
	const quantity = Math.floor(toNumber(payload.quantity, Number.NaN));
	if (!Number.isInteger(quantity) || quantity <= 0) {
		throw new Error("Damaged quantity must be a positive integer.");
	}
	const reason = normalizeText(payload.reason);
	if (!reason) {
		throw new Error("Damaged stock reason is required.");
	}
	const notes = asNullableText(payload.notes);
	const auditUser = resolveAuditUser(payload);

	const created = await prisma.$transaction(async (tx) => {
		const existing = await tx.inventoryItem.findFirst({
			where: { id: inventoryId, deletedAt: null },
		});
		if (!existing) {
			throw new Error("Inventory item not found.");
		}
		const beforeQuantity = toNumber(existing.quantity, 0);
		if (quantity > beforeQuantity) {
			throw new Error("Damaged quantity cannot exceed available stock.");
		}
		const afterQuantity = beforeQuantity - quantity;
		const unitCost = roundMoney(existing.costPrice);
		const totalLoss = roundMoney(quantity * unitCost);
		const damagedRows = await tx.$queryRawUnsafe(
			`INSERT INTO "DamagedStock"
			 ("inventoryItemId", "quantity", "unitCost", "totalLoss", "reason", "notes",
			  "userId", "userName", "createdAt")
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
			 RETURNING *;`,
			existing.id,
			quantity,
			unitCost,
			totalLoss,
			reason,
			notes,
			toNumber(auditUser.userId, SYSTEM_AUDIT_USER_ID),
			auditUser.userName,
		);
		const damaged = damagedRows?.[0];
		await tx.inventoryItem.update({
			where: { id: existing.id },
			data: { quantity: afterQuantity },
		});
		await createStockAdjustment(tx, {
			inventoryItemId: existing.id,
			delta: -quantity,
			reason: "DAMAGED_STOCK",
			note: [reason, notes].filter(Boolean).join(" | "),
			quantityBefore: beforeQuantity,
			quantityAfter: afterQuantity,
			unitCost,
			totalCost: totalLoss,
			referenceType: "damaged_stock",
			referenceId: damaged.id,
			userId: auditUser.userId,
			userName: auditUser.userName,
		});
		await logDomainAction(tx, {
			action: "DAMAGED_STOCK_CREATED",
			module: "Inventory",
			entityType: "damaged_stock",
			entityId: damaged.id,
			entityLabel: existing.name,
			oldValue: { quantity: beforeQuantity },
			newValue: { quantity: afterQuantity, damagedQuantity: quantity, unitCost, totalLoss, reason },
			details: `Damaged stock recorded for "${existing.name}" (-${quantity}).`,
			isSuspicious: totalLoss >= 1000 || quantity >= 10,
		});
		await maybeLogLowStockAlert(
			tx,
			{ ...existing, quantity: afterQuantity },
			beforeQuantity,
			afterQuantity,
			`Product "${existing.name}" crossed low-stock threshold after damaged stock entry.`,
		);
		return { ...damaged, product: existing.name, sku: existing.sku, barcode: existing.barcode };
	});

	return mapDamagedStockRow(created);
};

const buildInventoryLossFilterSql = (filters = {}, tableAlias = "r") => {
	const where = [];
	const params = [];
	if (filters.inventoryItemId || filters.productId) {
		where.push(`${tableAlias}."inventoryItemId" = ?`);
		params.push(toPositiveInteger(filters.inventoryItemId || filters.productId, "Inventory item id"));
	}
	if (filters.from || filters.startDate) {
		where.push(`datetime(${tableAlias}."createdAt") >= datetime(?)`);
		params.push(new Date(filters.from || filters.startDate).toISOString());
	}
	if (filters.to || filters.endDate) {
		where.push(`datetime(${tableAlias}."createdAt") <= datetime(?)`);
		params.push(new Date(filters.to || filters.endDate).toISOString());
	}
	return {
		whereSql: where.length ? `WHERE ${where.join(" AND ")}` : "",
		params,
	};
};

export const getInventoryAdjustments = async (filters = {}) => {
	const prisma = await getPrismaClient();
	const { page, pageSize, skip, take } = toPageInput(filters);
	const { whereSql, params } = buildInventoryLossFilterSql(filters, "ia");
	const typeClause = filters.adjustmentType
		? `${whereSql ? " AND" : "WHERE"} ia."adjustmentType" = ?`
		: "";
	const allParams = filters.adjustmentType
		? [...params, normalizeText(filters.adjustmentType)]
		: params;
	const [countRows, rows] = await Promise.all([
		prisma.$queryRawUnsafe(
			`SELECT COUNT(*) as total FROM "InventoryAdjustment" ia ${whereSql} ${typeClause};`,
			...allParams,
		),
		prisma.$queryRawUnsafe(
			`SELECT ia.*, ii.name as product, ii.sku, ii.barcode
			 FROM "InventoryAdjustment" ia
			 JOIN "InventoryItem" ii ON ii.id = ia."inventoryItemId"
			 ${whereSql} ${typeClause}
			 ORDER BY ia."createdAt" DESC
			 LIMIT ? OFFSET ?;`,
			...allParams,
			take,
			skip,
		),
	]);
	return toListResult(
		(rows || []).map((row) => mapInventoryAdjustmentRow(row)),
		toNumber(countRows?.[0]?.total, 0),
		page,
		pageSize,
	);
};

export const getDamagedStock = async (filters = {}) => {
	const prisma = await getPrismaClient();
	const { page, pageSize, skip, take } = toPageInput(filters);
	const { whereSql, params } = buildInventoryLossFilterSql(filters, "ds");
	const [countRows, rows] = await Promise.all([
		prisma.$queryRawUnsafe(
			`SELECT COUNT(*) as total FROM "DamagedStock" ds ${whereSql};`,
			...params,
		),
		prisma.$queryRawUnsafe(
			`SELECT ds.*, ii.name as product, ii.sku, ii.barcode
			 FROM "DamagedStock" ds
			 JOIN "InventoryItem" ii ON ii.id = ds."inventoryItemId"
			 ${whereSql}
			 ORDER BY ds."createdAt" DESC
			 LIMIT ? OFFSET ?;`,
			...params,
			take,
			skip,
		),
	]);
	return toListResult(
		(rows || []).map((row) => mapDamagedStockRow(row)),
		toNumber(countRows?.[0]?.total, 0),
		page,
		pageSize,
	);
};

export const getLowStockItems = async () => {
	const prisma = await getPrismaClient();
	const rows = await prisma.$queryRawUnsafe(
		`SELECT
			 i."id" as id,
			 i."name" as name,
			 i."sku" as sku,
			 i."barcode" as barcode,
			 i."imagePath" as imagePath,
			 i."category" as category,
			 i."type" as type,
			 i."brand" as brand,
			 i."model" as model,
			 i."costPrice" as costPrice,
			 i."sellPrice" as sellPrice,
			 i."quantity" as quantity,
			 i."minQuantity" as minQuantity,
			 i."supplierId" as supplierId,
			 i."deletedAt" as deletedAt,
			 i."createdAt" as createdAt,
			 i."updatedAt" as updatedAt,
			 s."id" as supplier_id,
			 s."name" as supplier_name,
			 s."contactPerson" as supplier_contactPerson,
			 s."phone" as supplier_phone,
			 s."email" as supplier_email,
			 s."address" as supplier_address,
			 s."deletedAt" as supplier_deletedAt,
			 s."createdAt" as supplier_createdAt,
			 s."updatedAt" as supplier_updatedAt
		 FROM "InventoryItem" i
		 LEFT JOIN "Supplier" s ON s."id" = i."supplierId"
		 WHERE i."deletedAt" IS NULL
		   AND i."quantity" <= i."minQuantity"
		 ORDER BY i."quantity" ASC, i."updatedAt" DESC;`,
	);
	return toPlain(rows || []).map((row) => mapInventoryListRow(row));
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

const extractPriceFromAuditValue = (value, key) => {
	if (!value || typeof value !== "object") {
		return null;
	}
	if (!(key in value)) {
		return null;
	}
	const rawValue = value[key];
	if (rawValue === null || rawValue === undefined) {
		return null;
	}
	const parsed = toNumber(rawValue, Number.NaN);
	if (!Number.isFinite(parsed)) {
		return null;
	}
	return roundMoney(parsed);
};

const extractPriceChangeReason = (parsedLog) => {
	const directReason =
		asNullableText(parsedLog?.newValue?.reason) ||
		asNullableText(parsedLog?.newValue?.priceChangeReason) ||
		asNullableText(parsedLog?.oldValue?.reason) ||
		asNullableText(parsedLog?.oldValue?.priceChangeReason);
	if (directReason) {
		return directReason;
	}
	const details = asNullableText(parsedLog?.details);
	if (!details) {
		return null;
	}
	const match = details.match(/Reason:\s*(.+)$/i);
	return match ? asNullableText(match[1]) : null;
};

export const getInventoryPriceHistory = async (
	inventoryItemId,
	filters = {},
) => {
	const prisma = await getPrismaClient();
	const itemId = toPositiveInteger(inventoryItemId, "Inventory item id");
	const limit = Math.max(
		1,
		Math.min(1000, Math.round(toNumber(filters.limit, 25))),
	);
	const rows = await prisma.$queryRawUnsafe(
		`SELECT id,
		        "timestamp" as timestamp,
		        "user_name" as user_name,
		        "user_role" as user_role,
		        action,
		        "old_value" as old_value,
		        "new_value" as new_value,
		        details
		 FROM "audit_logs"
		 WHERE module = 'Inventory'
		   AND "entity_type" = 'product'
		   AND "entity_id" = ?
		   AND action IN ('PRICE_CHANGED', 'PRODUCT_CREATED')
		 ORDER BY id DESC
		 LIMIT ?;`,
		itemId,
		Math.max(limit * 4, limit),
	);

	const history = [];
	for (const row of rows || []) {
		const parsedLog = mapAuditLogRow(row);
		const oldCostPrice = extractPriceFromAuditValue(
			parsedLog.oldValue,
			"costPrice",
		);
		const newCostPrice = extractPriceFromAuditValue(
			parsedLog.newValue,
			"costPrice",
		);
		const oldSellPrice = extractPriceFromAuditValue(
			parsedLog.oldValue,
			"sellPrice",
		);
		const newSellPrice = extractPriceFromAuditValue(
			parsedLog.newValue,
			"sellPrice",
		);
		const changedCostPrice = oldCostPrice !== newCostPrice;
		const changedSellPrice = oldSellPrice !== newSellPrice;
		if (
			parsedLog.action !== "PRODUCT_CREATED" &&
			!changedCostPrice &&
			!changedSellPrice
		) {
			continue;
		}
		if (
			parsedLog.action === "PRODUCT_CREATED" &&
			newCostPrice === null &&
			newSellPrice === null
		) {
			continue;
		}
		history.push({
			id: parsedLog.id,
			timestamp: parsedLog.timestamp || new Date().toISOString(),
			changedByName: parsedLog.userName || SYSTEM_AUDIT_USER_NAME,
			changedByRole: parsedLog.userRole || SYSTEM_AUDIT_USER_ROLE,
			entryType: parsedLog.action === "PRODUCT_CREATED" ? "INITIAL" : "UPDATED",
			oldCostPrice,
			newCostPrice,
			oldSellPrice,
			newSellPrice,
			reason: extractPriceChangeReason(parsedLog),
			details: asNullableText(parsedLog.details),
		});
		if (history.length >= limit) {
			break;
		}
	}

	return history;
};

export const getRepairs = async (filters = {}) => {
	const prisma = await getPrismaClient();
	const { page, pageSize, skip, take } = toPageInput(filters);
	const search = normalizeText(filters.search);
	const { from, to } = toDateRange(filters);
	const paymentState = normalizeText(filters.paymentState).toLowerCase();
	const paymentWhere =
		paymentState === "paid"
			? {
					invoice: {
						is: {
							amountDue: { lte: 0 },
						},
					},
				}
			: paymentState === "partial"
				? {
						invoice: {
							is: {
								amountPaid: { gt: 0 },
								amountDue: { gt: 0 },
							},
						},
					}
				: paymentState === "unpaid"
					? {
							OR: [
								{ invoice: { is: null } },
								{
									invoice: {
										is: {
											amountPaid: { lte: 0 },
										},
									},
								},
							],
						}
					: null;

	const where = withNotDeletedWhere({
		...(paymentWhere ? { AND: [paymentWhere] } : {}),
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
	});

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
	const repairJob = await prisma.repairJob.findFirst({
		where: {
			id: repairId,
			deletedAt: null,
		},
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
	const servicesByRepairId = await getRepairServicesForRepairIds(prisma, [
		repairJob.id,
	]);
	const services = servicesByRepairId.get(repairJob.id) || [];
	const serviceTotals = sumRepairServices(services);

	return toPlain({
		...repairJob,
		services,
		hasPasswordPin: Boolean(repairJob.passwordPin),
		passwordPin: null,
		partsCost,
		servicesTotal: serviceTotals.serviceRevenue,
		servicesCost: serviceTotals.serviceCost,
		totalCost:
			partsCost + serviceTotals.serviceRevenue + toNumber(repairJob.laborCost, 0),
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
	const customer = await prisma.customer.findFirst({
		where: {
			id: customerId,
			deletedAt: null,
		},
	});
	if (!customer) {
		throw new Error("Customer not found.");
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
	await logDomainAction(prisma, {
		action: "JOB_CREATED",
		module: "Repairs",
		entityType: "repair_job",
		entityId: repair.id,
		entityLabel: repair.ticketNumber,
		newValue: toPlain(repair),
		details: `Repair job "${repair.ticketNumber}" created.`,
	});
	if (repair.assignedTechnicianId) {
		await logDomainAction(prisma, {
			action: "JOB_ASSIGNED",
			module: "Repairs",
			entityType: "repair_job",
			entityId: repair.id,
			entityLabel: repair.ticketNumber,
			newValue: {
				assignedTechnicianId: repair.assignedTechnicianId,
			},
			details: `Repair "${repair.ticketNumber}" assigned to technician.`,
		});
	}

	return toPlain({
		...repair,
		hasPasswordPin: Boolean(repair.passwordPin),
		passwordPin: null,
	});
};

export const updateRepair = async (id, payload) => {
	const prisma = await getPrismaClient();
	const repairId = toPositiveInteger(id, "Repair job id");
	const existing = await prisma.repairJob.findFirst({
		where: {
			id: repairId,
			deletedAt: null,
		},
		include: {
			parts: true,
			invoice: true,
		},
	});
	if (!existing) {
		throw new Error("Repair job not found.");
	}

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
	if (data.customerId !== undefined) {
		const customer = await prisma.customer.findFirst({
			where: {
				id: data.customerId,
				deletedAt: null,
			},
		});
		if (!customer) {
			throw new Error("Customer not found.");
		}
	}
	const touchesRepairPricing =
		payload.estimatedCost !== undefined ||
		payload.finalCost !== undefined ||
		payload.laborCost !== undefined;

	const repair = await prisma.$transaction(async (tx) => {
		const current = await tx.repairJob.findFirst({
			where: {
				id: repairId,
				deletedAt: null,
			},
			include: {
				parts: true,
				invoice: true,
			},
		});
		if (!current) {
			throw new Error("Repair job not found.");
		}

		const nextLaborCost =
			data.laborCost !== undefined
				? toNumber(data.laborCost, 0)
				: toNumber(current.laborCost, 0);
		const nextEstimatedCost =
			data.estimatedCost !== undefined
				? toNumber(data.estimatedCost, 0)
				: toNumber(current.estimatedCost, 0);
		const requestedFinalCost =
			data.finalCost !== undefined
				? toNumber(data.finalCost, 0)
				: toNumber(current.finalCost, nextEstimatedCost);
		const partsSalesTotal = roundMoney(
			(current.parts || []).reduce(
				(sum, part) =>
					sum +
					toNumber(part.quantity, 0) * Math.max(0, toNumber(part.unitCost, 0)),
				0,
			),
		);
		const servicesByRepairId = await getRepairServicesForRepairIds(tx, [
			current.id,
		]);
		const serviceTotals = sumRepairServices(
			servicesByRepairId.get(current.id) || [],
		);
		const recalculatedRepairTotal = roundMoney(
			partsSalesTotal + serviceTotals.serviceRevenue + nextLaborCost,
		);
		if (touchesRepairPricing) {
			data.finalCost =
				recalculatedRepairTotal > 0 ? recalculatedRepairTotal : requestedFinalCost;
		}

		const updatedRepair = await tx.repairJob.update({
			where: { id: repairId },
			data,
			include: withRepairIncludes,
		});

		const linkedInvoice =
			updatedRepair.invoice && !updatedRepair.invoice.deletedAt
				? updatedRepair.invoice
				: null;
		if (touchesRepairPricing && linkedInvoice && linkedInvoice.status !== "VOID") {
			const repairReturnRows = await tx.$queryRawUnsafe(
				`SELECT COUNT(*) as total
				 FROM "RepairReturn"
				 WHERE "repairJobId" = ?`,
				updatedRepair.id,
			);
			if (toNumber(repairReturnRows?.[0]?.total, 0) > 0) {
				throw new Error(
					"Cannot change repair pricing after returns or cancellations exist.",
				);
			}
			const nextInvoiceSubtotal = roundMoney(
				Math.max(0, toNumber(updatedRepair.finalCost, nextEstimatedCost)),
			);
			const nextInvoiceTaxRate = Math.max(0, toNumber(linkedInvoice.taxRate, 0));
			const nextInvoiceDiscountAmount = roundMoney(
				Math.max(0, toNumber(linkedInvoice.discountAmount, 0)),
			);
			const nextInvoiceTaxAmount = roundMoney(
				nextInvoiceSubtotal * (nextInvoiceTaxRate / 100),
			);
			const nextInvoiceTotal = roundMoney(
				Math.max(
					nextInvoiceSubtotal + nextInvoiceTaxAmount - nextInvoiceDiscountAmount,
					0,
				),
			);
			const currentAmountPaid = roundMoney(
				Math.max(0, toNumber(linkedInvoice.amountPaid, 0)),
			);
			if (nextInvoiceTotal + 0.0001 < currentAmountPaid) {
				throw new Error(
					"Cannot reduce repair total below the amount already paid on its invoice.",
				);
			}
			const nextInvoiceAmountDue = roundMoney(
				Math.max(nextInvoiceTotal - currentAmountPaid, 0),
			);
			const nextInvoiceStatus =
				nextInvoiceAmountDue <= 0
					? "PAID"
					: currentAmountPaid > 0
						? "PARTIAL"
						: "SENT";
			const updatedInvoice = await tx.invoice.update({
				where: { id: linkedInvoice.id },
				data: {
					subtotal: nextInvoiceSubtotal,
					taxAmount: nextInvoiceTaxAmount,
					total: nextInvoiceTotal,
					amountDue: nextInvoiceAmountDue,
					status: nextInvoiceStatus,
					paidAt:
						nextInvoiceStatus === "PAID"
							? linkedInvoice.paidAt || new Date()
							: currentAmountPaid > 0
								? linkedInvoice.paidAt || linkedInvoice.createdAt
								: null,
				},
			});
			await syncLinkedDebtForInvoice(tx, updatedInvoice, new Date());
		}

		return tx.repairJob.findFirst({
			where: {
				id: repairId,
				deletedAt: null,
			},
			include: withRepairIncludes,
		});
	});
	await logDomainAction(prisma, {
		action: "JOB_UPDATED",
		module: "Repairs",
		entityType: "repair_job",
		entityId: repair.id,
		entityLabel: repair.ticketNumber,
		oldValue: toPlain(existing),
		newValue: toPlain(repair),
		details: `Repair "${repair.ticketNumber}" updated.`,
	});
	if (existing.assignedTechnicianId !== repair.assignedTechnicianId) {
		await logDomainAction(prisma, {
			action: "JOB_ASSIGNED",
			module: "Repairs",
			entityType: "repair_job",
			entityId: repair.id,
			entityLabel: repair.ticketNumber,
			oldValue: { assignedTechnicianId: existing.assignedTechnicianId },
			newValue: { assignedTechnicianId: repair.assignedTechnicianId },
			details: `Technician assignment changed for "${repair.ticketNumber}".`,
		});
	}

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
	let previousStatus = null;

	const repair = await prisma.$transaction(async (tx) => {
		const existing = await tx.repairJob.findFirst({
			where: {
				id: repairId,
				deletedAt: null,
			},
		});
		if (!existing) {
			throw new Error("Repair job not found.");
		}
		previousStatus = existing.status;
		if (status === "CANCELLED" && existing.status === "CANCELLED") {
			throw new Error("Repair return has already been processed for this job.");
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
			const deliveredInvoice = await markRepairDeliveredInvoice(
				tx,
				updated,
				cashierName,
			);
			// Delivery confirms the receivable, but it is not a payment event.
			// Keep any unpaid balance as linked debt without changing invoice payment state.
			await syncLinkedDebtForInvoice(
				tx,
				deliveredInvoice,
				deliveredInvoice.paidAt || updated.deliveredAt || new Date(),
			);
		}
		if (status === "CANCELLED") {
			await applyRepairCancellationAccounting(tx, updated);
		}

		return updated;
	});
	await logDomainAction(prisma, {
		action: "JOB_STATUS_CHANGED",
		module: "Repairs",
		entityType: "repair_job",
		entityId: repair.id,
		entityLabel: repair.ticketNumber,
		oldValue: { status: previousStatus },
		newValue: { status: repair.status, note: asNullableText(note) },
		details: `Repair "${repair.ticketNumber}" status changed: ${previousStatus || "-"} -> ${repair.status}.`,
	});
	if (repair.status === "DELIVERED" || repair.status === "READY") {
		await logDomainAction(prisma, {
			action: "JOB_COMPLETED",
			module: "Repairs",
			entityType: "repair_job",
			entityId: repair.id,
			entityLabel: repair.ticketNumber,
			newValue: { status: repair.status },
			details: `Repair "${repair.ticketNumber}" marked ${repair.status}.`,
		});
	}
	await maybeSendRepairStatusWhatsAppAlert({
		prisma,
		repair,
		previousStatus,
		note,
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
	let deletedRepairSnapshot = null;
	await prisma.$transaction(async (tx) => {
		const repair = await tx.repairJob.findFirst({
			where: {
				id: repairId,
				deletedAt: null,
			},
			include: {
				invoice: true,
				parts: true,
			},
		});
		if (!repair) {
			throw new Error("Repair job not found.");
		}

		const returnedQuantityRows = await tx.$queryRawUnsafe(
			`SELECT "repairJobPartId" as repairJobPartId,
			        COALESCE(SUM(quantity), 0) as returnedQuantity
			 FROM "RepairPartReturn"
			 WHERE "repairJobId" = ?
			 GROUP BY "repairJobPartId"`,
			repair.id,
		);
		const returnedQuantityByPartId = new Map(
			(returnedQuantityRows || []).map((row) => [
				toNumber(row.repairJobPartId, 0),
				toNumber(row.returnedQuantity, 0),
			]),
		);
		const partsToRestore = (repair.parts || [])
			.map((part) => ({
				part,
				quantity: Math.max(
					0,
					toNumber(part.quantity, 0) -
						toNumber(returnedQuantityByPartId.get(part.id), 0),
				),
			}))
			.filter((entry) => entry.quantity > 0);

		const linkedInvoice = repair.invoice && !repair.invoice.deletedAt
			? repair.invoice
			: null;
		const invoiceAmountPaid = roundMoney(
			Math.max(0, toNumber(linkedInvoice?.amountPaid, 0)),
		);
		const invoiceAmountDue = roundMoney(
			Math.max(0, toNumber(linkedInvoice?.amountDue, 0)),
		);
		const invoiceWasPaid = invoiceAmountPaid > 0.0001;
		const invoiceTotal = roundMoney(Math.max(0, toNumber(linkedInvoice?.total, 0)));
		const originalPartsSales = roundMoney(
			(repair.parts || []).reduce(
				(sum, part) =>
					sum +
					Math.max(0, toNumber(part.unitCost, 0)) *
						Math.max(0, toNumber(part.quantity, 0)),
				0,
			),
		);
		const originalPartsCost = roundMoney(
			(repair.parts || []).reduce(
				(sum, part) =>
					sum +
					Math.max(0, toNumber(part.inventoryCost, 0)) *
						Math.max(0, toNumber(part.quantity, 0)),
				0,
			),
		);
		const serviceTotals = sumRepairServices(
			(await getRepairServicesForRepairIds(tx, [repair.id])).get(repair.id) || [],
		);
		const recognizedRatio =
			invoiceTotal > 0 ? Math.min(1, invoiceAmountPaid / invoiceTotal) : 0;
		const returnedRevenue = invoiceAmountPaid;
		const returnedPartsSales = roundMoney(originalPartsSales * recognizedRatio);
		const returnedPartsCost = roundMoney(originalPartsCost * recognizedRatio);
		const returnedServiceRevenue = roundMoney(
			serviceTotals.serviceRevenue * recognizedRatio,
		);
		const returnedServiceCost = roundMoney(
			serviceTotals.serviceCost * recognizedRatio,
		);
		const returnedLaborAmount = roundMoney(
			Math.max(0, returnedRevenue - returnedPartsSales - returnedServiceRevenue),
		);
		const previousInvoiceSnapshot = linkedInvoice
			? {
					status: linkedInvoice.status,
					total: roundMoney(linkedInvoice.total),
					amountPaid: invoiceAmountPaid,
					amountDue: invoiceAmountDue,
				}
			: null;
		let nextInvoiceSnapshot = null;
		let repairReturnId = null;

		if (linkedInvoice && linkedInvoice.status !== "VOID") {
			if (invoiceWasPaid) {
				const refundRecord = await createRefundRecord(tx, {
					sourceType: "REPAIR",
					repairJobId: repair.id,
					invoiceId: linkedInvoice.id,
					customerId: repair.customerId,
					amount: invoiceAmountPaid,
					reason: "Repair cancelled",
					paymentMethod: null,
					oldAmountPaid: invoiceAmountPaid,
					newAmountPaid: 0,
					oldAmountDue: invoiceAmountDue,
					newAmountDue: 0,
					oldStatus: linkedInvoice.status,
					newStatus: "VOID",
					metadata: {
						ticketNumber: repair.ticketNumber,
						invoiceNumber: linkedInvoice.invoiceNumber,
						returnType:
							invoiceAmountDue > 0.0001 ? "PARTIAL_CANCEL" : "FULL_CANCEL",
						cashRefundAmount: invoiceAmountPaid,
						cancelledUnpaidAmount: invoiceAmountDue,
						returnedRevenue,
						returnedPartsSales,
						returnedPartsCost,
						returnedServiceRevenue,
						returnedServiceCost,
						returnedLaborAmount,
					},
				});
				await tx.$executeRawUnsafe(
					`INSERT INTO "RepairReturn"
					 ("repairJobId", "invoiceId", "refundRecordId", "returnType",
					  "cashRefundAmount", "returnedRevenue", "returnedPartsSales",
					  "returnedPartsCost", "returnedServiceRevenue", "returnedServiceCost",
					  "returnedLaborAmount", "reason")
					 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
					repair.id,
					linkedInvoice.id,
					refundRecord.id || null,
					invoiceAmountDue > 0.0001 ? "PARTIAL" : "FULL",
					invoiceAmountPaid,
					returnedRevenue,
					returnedPartsSales,
					returnedPartsCost,
					returnedServiceRevenue,
					returnedServiceCost,
					returnedLaborAmount,
					"Repair cancelled",
				);
			} else {
				await tx.$executeRawUnsafe(
					`INSERT INTO "RepairReturn"
					 ("repairJobId", "invoiceId", "refundRecordId", "returnType",
					  "cashRefundAmount", "returnedRevenue", "returnedPartsSales",
					  "returnedPartsCost", "returnedServiceRevenue", "returnedServiceCost",
					  "returnedLaborAmount", "reason")
					 VALUES (?, ?, NULL, 'CANCELLED', 0, 0, 0, 0, 0, 0, 0, ?)`,
					repair.id,
					linkedInvoice.id,
					"Repair cancelled before payment",
				);
			}
			const returnRows = await tx.$queryRawUnsafe(
				`SELECT last_insert_rowid() as id`,
			);
			repairReturnId = toPositiveInteger(
				returnRows?.[0]?.id,
				"Repair return id",
			);
			const updatedInvoice = await tx.invoice.update({
				where: { id: linkedInvoice.id },
				data: {
					status: "VOID",
					amountPaid: 0,
					amountDue: 0,
					paidAt: null,
					notes: [linkedInvoice.notes, "Repair cancelled"]
						.filter(Boolean)
						.join("\n"),
				},
			});
			await settleInvoiceLinkedDebts(tx, updatedInvoice.id, "repair cancelled");
			nextInvoiceSnapshot = {
				status: updatedInvoice.status,
				total: roundMoney(updatedInvoice.total),
				amountPaid: roundMoney(updatedInvoice.amountPaid),
				amountDue: roundMoney(updatedInvoice.amountDue),
			};
		}

		// Restore only quantities that have not already been returned, so repeated
		// repair-side actions cannot duplicate stock restoration.
		for (const { part, quantity } of partsToRestore) {
			const partInventoryItemId = toNumber(part.inventoryItemId, 0);
			if (partInventoryItemId < 1) {
				continue;
			}
			await tx.inventoryItem.update({
				where: { id: partInventoryItemId },
				data: {
					quantity: {
						increment: toPositiveInteger(quantity, "Part quantity"),
					},
				},
			});
			await createStockAdjustment(tx, {
				inventoryItemId: partInventoryItemId,
				delta: toPositiveInteger(quantity, "Part quantity"),
				reason: "RETURN",
				note: `Restored from cancelled repair ${repair.ticketNumber}`,
				relatedRepairJobId: repair.id,
			});
			if (repairReturnId) {
				await tx.$executeRawUnsafe(
					`INSERT INTO "RepairPartReturn"
					 ("repairReturnId", "repairJobPartId", "repairJobId", "invoiceId",
					  "inventoryItemId", "quantity", "unitSalePrice", "unitInventoryCost")
					 VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
					repairReturnId,
					part.id,
					repair.id,
					linkedInvoice?.id || null,
					partInventoryItemId,
					toPositiveInteger(quantity, "Part quantity"),
					roundMoney(Math.max(0, toNumber(part.unitCost, 0))),
					roundMoney(Math.max(0, toNumber(part.inventoryCost, 0))),
				);
			}
		}

		const deletedAt = new Date();
		const previousStatus = repair.status;
		await tx.repairJob.update({
			where: { id: repair.id },
			data: {
				status: "CANCELLED",
				deletedAt,
				internalNotes: [repair.internalNotes, "Soft deleted"]
					.filter(Boolean)
					.join("\n"),
			},
		});
		deletedRepairSnapshot = {
			...toPlain(repair),
			previousStatus,
			status: "CANCELLED",
			deletedAt: deletedAt.toISOString(),
			previousInvoice: previousInvoiceSnapshot,
			nextInvoice: nextInvoiceSnapshot,
		};
	});
	if (deletedRepairSnapshot) {
		await logDomainAction(prisma, {
			action: "JOB_CANCELLED",
			module: "Repairs",
			entityType: "repair_job",
			entityId: deletedRepairSnapshot.id,
			entityLabel: deletedRepairSnapshot.ticketNumber,
			oldValue: {
				status: deletedRepairSnapshot.previousStatus,
				deletedAt: null,
			},
			newValue: deletedRepairSnapshot,
			details: `Repair "${deletedRepairSnapshot.ticketNumber}" cancelled and soft deleted.`,
			isSuspicious: true,
		});
	}
	return { ok: true };
};

const syncRepairInvoiceForPricing = async (tx, repairId) => {
	const repair = await tx.repairJob.findFirst({
		where: {
			id: toPositiveInteger(repairId, "Repair job id"),
			deletedAt: null,
		},
		include: {
			parts: true,
			invoice: true,
		},
	});
	if (!repair || !repair.invoice || repair.invoice.deletedAt || repair.invoice.status === "VOID") {
		return;
	}
	const returnRows = await tx.$queryRawUnsafe(
		`SELECT COUNT(*) as total
		 FROM "RepairReturn"
		 WHERE "repairJobId" = ?`,
		repair.id,
	);
	if (toNumber(returnRows?.[0]?.total, 0) > 0) {
		throw new Error("Cannot change repair pricing after returns or cancellations exist.");
	}
	const partsSales = roundMoney(
		(repair.parts || []).reduce(
			(sum, part) =>
				sum + toNumber(part.quantity, 0) * Math.max(0, toNumber(part.unitCost, 0)),
			0,
		),
	);
	const serviceTotals = sumRepairServices(
		(await getRepairServicesForRepairIds(tx, [repair.id])).get(repair.id) || [],
	);
	const subtotal = roundMoney(
		partsSales + serviceTotals.serviceRevenue + toNumber(repair.laborCost, 0),
	);
	const taxRate = Math.max(0, toNumber(repair.invoice.taxRate, 0));
	const discountAmount = roundMoney(Math.max(0, toNumber(repair.invoice.discountAmount, 0)));
	const taxAmount = roundMoney(subtotal * (taxRate / 100));
	const total = roundMoney(Math.max(subtotal + taxAmount - discountAmount, 0));
	const amountPaid = roundMoney(Math.max(0, toNumber(repair.invoice.amountPaid, 0)));
	if (total + 0.0001 < amountPaid) {
		throw new Error("Cannot reduce repair total below the amount already paid on its invoice.");
	}
	const amountDue = roundMoney(Math.max(total - amountPaid, 0));
	const status = amountDue <= 0 ? "PAID" : amountPaid > 0 ? "PARTIAL" : "SENT";
	const updatedInvoice = await tx.invoice.update({
		where: { id: repair.invoice.id },
		data: {
			subtotal,
			taxAmount,
			total,
			amountDue,
			status,
			paidAt:
				status === "PAID"
					? repair.invoice.paidAt || new Date()
					: amountPaid > 0
						? repair.invoice.paidAt || repair.invoice.createdAt
						: null,
		},
	});
	await tx.repairJob.update({
		where: { id: repair.id },
		data: { finalCost: subtotal },
	});
	await syncLinkedDebtForInvoice(tx, updatedInvoice, new Date());
};

const applyRepairCancellationAccounting = async (tx, repair) => {
	const linkedInvoice =
		repair.invoice && !repair.invoice.deletedAt ? repair.invoice : null;
	const returnedQuantityRows = await tx.$queryRawUnsafe(
		`SELECT "repairJobPartId" as repairJobPartId,
		        COALESCE(SUM(quantity), 0) as returnedQuantity
		 FROM "RepairPartReturn"
		 WHERE "repairJobId" = ?
		 GROUP BY "repairJobPartId"`,
		repair.id,
	);
	const returnedQuantityByPartId = new Map(
		(returnedQuantityRows || []).map((row) => [
			toNumber(row.repairJobPartId, 0),
			toNumber(row.returnedQuantity, 0),
		]),
	);
	const partsToRestore = (repair.parts || [])
		.map((part) => ({
			part,
			quantity: Math.max(
				0,
				toNumber(part.quantity, 0) -
					toNumber(returnedQuantityByPartId.get(part.id), 0),
			),
		}))
		.filter((entry) => entry.quantity > 0);

	let repairReturnId = null;
	if (linkedInvoice && linkedInvoice.status !== "VOID") {
		const amountPaid = roundMoney(
			Math.max(0, toNumber(linkedInvoice.amountPaid, 0)),
		);
		const amountDue = roundMoney(
			Math.max(0, toNumber(linkedInvoice.amountDue, 0)),
		);
		const invoiceTotal = roundMoney(
			Math.max(0, toNumber(linkedInvoice.total, 0)),
		);
		const partsSales = roundMoney(
			(repair.parts || []).reduce(
				(sum, part) =>
					sum +
					Math.max(0, toNumber(part.unitCost, 0)) *
						Math.max(0, toNumber(part.quantity, 0)),
				0,
			),
		);
		const partsCost = roundMoney(
			(repair.parts || []).reduce(
				(sum, part) =>
					sum +
					Math.max(0, toNumber(part.inventoryCost, 0)) *
						Math.max(0, toNumber(part.quantity, 0)),
				0,
			),
		);
		const serviceTotals = sumRepairServices(
			(await getRepairServicesForRepairIds(tx, [repair.id])).get(repair.id) || [],
		);
		const recognizedRatio =
			invoiceTotal > 0 ? Math.min(1, amountPaid / invoiceTotal) : 0;
		const returnedRevenue = amountPaid;
		const returnedPartsSales = roundMoney(partsSales * recognizedRatio);
		const returnedPartsCost = roundMoney(partsCost * recognizedRatio);
		const returnedServiceRevenue = roundMoney(
			serviceTotals.serviceRevenue * recognizedRatio,
		);
		const returnedServiceCost = roundMoney(
			serviceTotals.serviceCost * recognizedRatio,
		);
		const returnedLaborAmount = roundMoney(
			Math.max(0, returnedRevenue - returnedPartsSales - returnedServiceRevenue),
		);

		if (amountPaid > 0.0001) {
			const refundRecord = await createRefundRecord(tx, {
				sourceType: "REPAIR",
				repairJobId: repair.id,
				invoiceId: linkedInvoice.id,
				customerId: repair.customerId,
				amount: amountPaid,
				reason: "Repair cancelled",
				paymentMethod: null,
				oldAmountPaid: amountPaid,
				newAmountPaid: 0,
				oldAmountDue: amountDue,
				newAmountDue: 0,
				oldStatus: linkedInvoice.status,
				newStatus: "VOID",
				metadata: {
					ticketNumber: repair.ticketNumber,
					invoiceNumber: linkedInvoice.invoiceNumber,
					returnType: amountDue > 0.0001 ? "PARTIAL_CANCEL" : "FULL_CANCEL",
					cashRefundAmount: amountPaid,
					cancelledUnpaidAmount: amountDue,
					returnedRevenue,
					returnedPartsSales,
					returnedPartsCost,
					returnedServiceRevenue,
					returnedServiceCost,
					returnedLaborAmount,
				},
			});
			await tx.$executeRawUnsafe(
				`INSERT INTO "RepairReturn"
				 ("repairJobId", "invoiceId", "refundRecordId", "returnType",
				  "cashRefundAmount", "returnedRevenue", "returnedPartsSales",
				  "returnedPartsCost", "returnedServiceRevenue", "returnedServiceCost",
				  "returnedLaborAmount", "reason")
				 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
				repair.id,
				linkedInvoice.id,
				refundRecord.id || null,
				amountDue > 0.0001 ? "PARTIAL" : "FULL",
				amountPaid,
				returnedRevenue,
				returnedPartsSales,
				returnedPartsCost,
				returnedServiceRevenue,
				returnedServiceCost,
				returnedLaborAmount,
				"Repair cancelled",
			);
		} else {
			await tx.$executeRawUnsafe(
				`INSERT INTO "RepairReturn"
				 ("repairJobId", "invoiceId", "refundRecordId", "returnType",
				  "cashRefundAmount", "returnedRevenue", "returnedPartsSales",
				  "returnedPartsCost", "returnedServiceRevenue", "returnedServiceCost",
				  "returnedLaborAmount", "reason")
				 VALUES (?, ?, NULL, 'CANCELLED', 0, 0, 0, 0, 0, 0, 0, ?)`,
				repair.id,
				linkedInvoice.id,
				"Repair cancelled before payment",
			);
		}
		const returnRows = await tx.$queryRawUnsafe(
			`SELECT last_insert_rowid() as id`,
		);
		repairReturnId = toPositiveInteger(
			returnRows?.[0]?.id,
			"Repair return id",
		);
		const updatedInvoice = await tx.invoice.update({
			where: { id: linkedInvoice.id },
			data: {
				status: "VOID",
				amountPaid: 0,
				amountDue: 0,
				paidAt: null,
				notes: [linkedInvoice.notes, "Repair cancelled"]
					.filter(Boolean)
					.join("\n"),
			},
		});
		await settleInvoiceLinkedDebts(tx, updatedInvoice.id, "repair cancelled");
	} else if (!linkedInvoice && partsToRestore.length > 0) {
		await tx.$executeRawUnsafe(
			`INSERT INTO "RepairReturn"
			 ("repairJobId", "invoiceId", "refundRecordId", "returnType",
			  "cashRefundAmount", "returnedRevenue", "returnedPartsSales",
			  "returnedPartsCost", "returnedServiceRevenue", "returnedServiceCost",
			  "returnedLaborAmount", "reason")
			 VALUES (?, NULL, NULL, 'CANCELLED', 0, 0, 0, 0, 0, 0, 0, ?)`,
			repair.id,
			"Repair cancelled without invoice",
		);
		const returnRows = await tx.$queryRawUnsafe(
			`SELECT last_insert_rowid() as id`,
		);
		repairReturnId = toPositiveInteger(
			returnRows?.[0]?.id,
			"Repair return id",
		);
	}

	for (const { part, quantity } of partsToRestore) {
		const inventoryItemId = toNumber(part.inventoryItemId, 0);
		if (inventoryItemId < 1) continue;
		await tx.inventoryItem.update({
			where: { id: inventoryItemId },
			data: { quantity: { increment: toPositiveInteger(quantity, "Part quantity") } },
		});
		await createStockAdjustment(tx, {
			inventoryItemId,
			delta: toPositiveInteger(quantity, "Part quantity"),
			reason: "RETURN",
			note: `Restored from cancelled repair ${repair.ticketNumber}`,
			relatedRepairJobId: repair.id,
		});
		if (repairReturnId) {
			await tx.$executeRawUnsafe(
				`INSERT INTO "RepairPartReturn"
				 ("repairReturnId", "repairJobPartId", "repairJobId", "invoiceId",
				  "inventoryItemId", "quantity", "unitSalePrice", "unitInventoryCost")
				 VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
				repairReturnId,
				part.id,
				repair.id,
				linkedInvoice?.id || null,
				inventoryItemId,
				toPositiveInteger(quantity, "Part quantity"),
				roundMoney(Math.max(0, toNumber(part.unitCost, 0))),
				roundMoney(Math.max(0, toNumber(part.inventoryCost, 0))),
			);
		}
	}
};

export const revealRepairPin = async (id) => {
	const prisma = await getPrismaClient();
	const repairId = toPositiveInteger(id, "Repair job id");
	const repair = await prisma.repairJob.findFirst({
		where: {
			id: repairId,
			deletedAt: null,
		},
	});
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
	partName = null,
) => {
	const prisma = await getPrismaClient();
	const parsedRepairId = toPositiveInteger(repairId, "Repair job id");
	const parsedQuantity = toPositiveInteger(quantity, "Quantity");
	const parsedItemId = normalizeText(inventoryItemId)
		? toPositiveInteger(inventoryItemId, "Inventory item id")
		: null;
	const normalizedPartName = normalizeText(partName);
	if (!parsedItemId && !normalizedPartName) {
		throw new Error("validation.repairPartSelectionRequired");
	}
	if (parsedItemId && normalizedPartName) {
		throw new Error("Inventory repair parts must use the selected product name.");
	}

	const part = await prisma.$transaction(async (tx) => {
		const repair = await tx.repairJob.findFirst({
			where: {
				id: parsedRepairId,
				deletedAt: null,
			},
		});
		if (!repair) {
			throw new Error("Repair job not found.");
		}

		if (!parsedItemId) {
			const created = await tx.repairJobPart.create({
				data: {
					repairJobId: parsedRepairId,
					inventoryItemId: null,
					partName: normalizedPartName,
					quantity: parsedQuantity,
					unitCost: roundMoney(Math.max(0, toNumber(unitCost, 0))),
					inventoryCost: 0,
				},
				include: {
					inventoryItem: true,
				},
			});
			await logDomainAction(tx, {
				action: "JOB_PART_ADDED",
				module: "Repairs",
				entityType: "repair_job",
				entityId: repair.id,
				entityLabel: repair.ticketNumber,
				newValue: {
					partName: normalizedPartName,
					quantity: parsedQuantity,
					unitCost: roundMoney(Math.max(0, toNumber(unitCost, 0))),
					source: "manual",
				},
				details: `Manual part "${normalizedPartName}" added to repair "${repair.ticketNumber}".`,
			});
			return created;
		}

		const item = await tx.inventoryItem.findFirst({
			where: {
				id: parsedItemId,
				deletedAt: null,
			},
		});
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
				partName: null,
				quantity: parsedQuantity,
				unitCost: roundMoney(
					Math.max(0, toNumber(unitCost, toNumber(item.sellPrice, 0))),
				),
				inventoryCost: roundMoney(Math.max(0, toNumber(item.costPrice, 0))),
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
		await logDomainAction(tx, {
			action: "JOB_PART_ADDED",
			module: "Repairs",
			entityType: "repair_job",
			entityId: repair.id,
			entityLabel: repair.ticketNumber,
			newValue: {
				inventoryItemId: item.id,
				inventoryItemName: item.name,
				quantity: parsedQuantity,
			},
			details: `Part "${item.name}" added to repair "${repair.ticketNumber}".`,
		});
		await maybeLogLowStockAlert(
			tx,
			item,
			item.quantity,
			item.quantity - parsedQuantity,
			`Part "${item.name}" crossed low-stock threshold after being used in repair.`,
		);

		return created;
	});

	return toPlain(part);
};

export const addRepairService = async (repairId, payload = {}) => {
	const prisma = await getPrismaClient();
	const parsedRepairId = toPositiveInteger(repairId, "Repair job id");
	const name = normalizeText(payload.name);
	const quantity = Math.max(0.0001, toNumber(payload.quantity, 1));
	const unitPrice = roundMoney(Math.max(0, toNumber(payload.unitPrice ?? payload.price, 0)));
	const internalCost = roundMoney(Math.max(0, toNumber(payload.internalCost, 0)));
	const serviceCatalogId =
		payload.serviceCatalogId != null
			? toPositiveInteger(payload.serviceCatalogId, "Service catalog id")
			: null;
	const technicianId = payload.technicianId
		? toPositiveInteger(payload.technicianId, "Technician id")
		: null;
	if (!name) {
		throw new Error("Service name is required.");
	}
	const service = await prisma.$transaction(async (tx) => {
		const repair = await tx.repairJob.findFirst({
			where: { id: parsedRepairId, deletedAt: null },
			include: { invoice: true },
		});
		if (!repair) {
			throw new Error("Repair job not found.");
		}
		if (["DELIVERED", "CANCELLED"].includes(repair.status)) {
			throw new Error("Cannot add services to delivered or cancelled repairs.");
		}
		if (serviceCatalogId) {
			const catalogRows = await tx.$queryRawUnsafe(
				`SELECT id FROM "RepairServiceCatalog" WHERE id = ? LIMIT 1`,
				serviceCatalogId,
			);
			if (!catalogRows?.[0]) {
				throw new Error("Service catalog item not found.");
			}
		}
		const rows = await tx.$queryRawUnsafe(
			`INSERT INTO "RepairJobService"
			 ("repairJobId", "serviceCatalogId", "name", "quantity", "unitPrice", "internalCost", "notes", "technicianId", "createdAt", "updatedAt")
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
			 RETURNING *`,
			repair.id,
			serviceCatalogId,
			name,
			quantity,
			unitPrice,
			internalCost,
			asNullableText(payload.notes),
			technicianId,
		);
		await syncRepairInvoiceForPricing(tx, repair.id);
		await logDomainAction(tx, {
			action: "JOB_SERVICE_ADDED",
			module: "Repairs",
			entityType: "repair_job",
			entityId: repair.id,
			entityLabel: repair.ticketNumber,
			newValue: { name, quantity, unitPrice, internalCost, technicianId, serviceCatalogId },
			details: `Service "${name}" added to repair "${repair.ticketNumber}".`,
		});
		return mapRepairServiceRow(rows?.[0] || {});
	});
	return toPlain(service);
};

export const updateRepairService = async (serviceId, payload = {}) => {
	const prisma = await getPrismaClient();
	const parsedServiceId = toPositiveInteger(serviceId, "Repair service id");
	const service = await prisma.$transaction(async (tx) => {
		const rows = await tx.$queryRawUnsafe(
			`SELECT s.*, r."status" as repairStatus, r."ticketNumber" as ticketNumber,
			        COALESCE(inv."amountPaid", 0) as invoiceAmountPaid
			 FROM "RepairJobService" s
			 JOIN "RepairJob" r ON r.id = s."repairJobId"
			 LEFT JOIN "Invoice" inv ON inv."repairJobId" = r.id AND inv."deletedAt" IS NULL AND inv.status != 'VOID'
			 WHERE s.id = ? AND r."deletedAt" IS NULL
			 LIMIT 1`,
			parsedServiceId,
		);
		const existing = rows?.[0];
		if (!existing) {
			throw new Error("Repair service not found.");
		}
		if (["DELIVERED", "CANCELLED"].includes(existing.repairStatus)) {
			throw new Error("Cannot edit services on delivered or cancelled repairs.");
		}
		if (toNumber(existing.invoiceAmountPaid, 0) > 0) {
			throw new Error("Cannot change repair services after invoice payment.");
		}
		const nextName =
			payload.name !== undefined ? normalizeText(payload.name) : normalizeText(existing.name);
		const nextQuantity =
			payload.quantity !== undefined
				? Math.max(0.0001, toNumber(payload.quantity, 1))
				: toNumber(existing.quantity, 1);
		const nextUnitPrice =
			payload.unitPrice !== undefined || payload.price !== undefined
				? roundMoney(Math.max(0, toNumber(payload.unitPrice ?? payload.price, 0)))
				: roundMoney(existing.unitPrice);
		const nextInternalCost =
			payload.internalCost !== undefined
				? roundMoney(Math.max(0, toNumber(payload.internalCost, 0)))
				: roundMoney(existing.internalCost);
		const nextTechnicianId =
			payload.technicianId === null
				? null
				: payload.technicianId !== undefined
					? toPositiveInteger(payload.technicianId, "Technician id")
					: existing.technicianId || null;
		if (!nextName) {
			throw new Error("Service name is required.");
		}
		const updatedRows = await tx.$queryRawUnsafe(
			`UPDATE "RepairJobService"
			 SET "name" = ?,
			     "quantity" = ?,
			     "unitPrice" = ?,
			     "internalCost" = ?,
			     "notes" = ?,
			     "technicianId" = ?,
			     "updatedAt" = CURRENT_TIMESTAMP
			 WHERE id = ?
			 RETURNING *`,
			nextName,
			nextQuantity,
			nextUnitPrice,
			nextInternalCost,
			payload.notes !== undefined ? asNullableText(payload.notes) : existing.notes,
			nextTechnicianId,
			parsedServiceId,
		);
		await syncRepairInvoiceForPricing(tx, toNumber(existing.repairJobId, 0));
		return mapRepairServiceRow(updatedRows?.[0] || {});
	});
	return toPlain(service);
};

export const deleteRepairService = async (serviceId) => {
	const prisma = await getPrismaClient();
	const parsedServiceId = toPositiveInteger(serviceId, "Repair service id");
	const service = await prisma.$transaction(async (tx) => {
		const rows = await tx.$queryRawUnsafe(
			`SELECT s.*, r."status" as repairStatus, r."ticketNumber" as ticketNumber,
			        COALESCE(inv."amountPaid", 0) as invoiceAmountPaid
			 FROM "RepairJobService" s
			 JOIN "RepairJob" r ON r.id = s."repairJobId"
			 LEFT JOIN "Invoice" inv ON inv."repairJobId" = r.id AND inv."deletedAt" IS NULL AND inv.status != 'VOID'
			 WHERE s.id = ? AND r."deletedAt" IS NULL
			 LIMIT 1`,
			parsedServiceId,
		);
		const existing = rows?.[0];
		if (!existing) {
			throw new Error("Repair service not found.");
		}
		if (["DELIVERED", "CANCELLED"].includes(existing.repairStatus)) {
			throw new Error("Cannot delete services from delivered or cancelled repairs.");
		}
		if (toNumber(existing.invoiceAmountPaid, 0) > 0) {
			throw new Error("Cannot change repair services after invoice payment.");
		}
		await tx.$executeRawUnsafe(`DELETE FROM "RepairJobService" WHERE id = ?`, parsedServiceId);
		await syncRepairInvoiceForPricing(tx, toNumber(existing.repairJobId, 0));
		return mapRepairServiceRow(existing);
	});
	return toPlain(service);
};

export const getRepairServiceCatalog = async (filters = {}) => {
	const prisma = await getPrismaClient();
	const includeInactive = Boolean(filters.includeInactive);
	const rows = await prisma.$queryRawUnsafe(
		`SELECT * FROM "RepairServiceCatalog"
		 ${includeInactive ? "" : `WHERE "isActive" = 1`}
		 ORDER BY "sortOrder" ASC, "name" COLLATE NOCASE ASC, id ASC`,
	);
	return toPlain((rows || []).map(mapRepairServiceCatalogRow));
};

export const createRepairServiceCatalogItem = async (payload = {}) => {
	const prisma = await getPrismaClient();
	const name = normalizeText(payload.name);
	if (!name) {
		throw new Error("Service name is required.");
	}
	const defaultPrice = roundMoney(Math.max(0, toNumber(payload.defaultPrice ?? payload.price, 0)));
	const defaultInternalCost = roundMoney(
		Math.max(0, toNumber(payload.defaultInternalCost ?? payload.internalCost, 0)),
	);
	const sortOrder = Math.max(0, Math.round(toNumber(payload.sortOrder, 0)));
	const isActive = payload.isActive === undefined ? true : Boolean(payload.isActive);
	const rows = await prisma.$queryRawUnsafe(
		`INSERT INTO "RepairServiceCatalog"
		 ("name", "defaultPrice", "defaultInternalCost", "description", "isActive", "sortOrder", "createdAt", "updatedAt")
		 VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
		 RETURNING *`,
		name,
		defaultPrice,
		defaultInternalCost,
		asNullableText(payload.description ?? payload.notes),
		isActive ? 1 : 0,
		sortOrder,
	);
	await logDomainAction(prisma, {
		action: "SERVICE_CATALOG_CREATED",
		module: "Repairs",
		entityType: "repair_service_catalog",
		entityId: rows?.[0]?.id || null,
		entityLabel: name,
		newValue: { name, defaultPrice, defaultInternalCost, sortOrder, isActive },
		details: `Repair service catalog item "${name}" created.`,
	});
	return toPlain(mapRepairServiceCatalogRow(rows?.[0] || {}));
};

export const updateRepairServiceCatalogItem = async (id, payload = {}) => {
	const prisma = await getPrismaClient();
	const parsedId = toPositiveInteger(id, "Service catalog id");
	const existingRows = await prisma.$queryRawUnsafe(
		`SELECT * FROM "RepairServiceCatalog" WHERE id = ? LIMIT 1`,
		parsedId,
	);
	const existing = existingRows?.[0];
	if (!existing) {
		throw new Error("Service catalog item not found.");
	}
	const nextName =
		payload.name !== undefined ? normalizeText(payload.name) : normalizeText(existing.name);
	if (!nextName) {
		throw new Error("Service name is required.");
	}
	const nextDefaultPrice =
		payload.defaultPrice !== undefined || payload.price !== undefined
			? roundMoney(Math.max(0, toNumber(payload.defaultPrice ?? payload.price, 0)))
			: roundMoney(existing.defaultPrice);
	const nextDefaultInternalCost =
		payload.defaultInternalCost !== undefined || payload.internalCost !== undefined
			? roundMoney(
					Math.max(0, toNumber(payload.defaultInternalCost ?? payload.internalCost, 0)),
				)
			: roundMoney(existing.defaultInternalCost);
	const nextDescription =
		payload.description !== undefined || payload.notes !== undefined
			? asNullableText(payload.description ?? payload.notes)
			: existing.description;
	const nextIsActive =
		payload.isActive !== undefined
			? toBoolean(payload.isActive, true)
			: toBoolean(existing.isActive, true);
	const nextSortOrder =
		payload.sortOrder !== undefined
			? Math.max(0, Math.round(toNumber(payload.sortOrder, 0)))
			: toNumber(existing.sortOrder, 0);
	const rows = await prisma.$queryRawUnsafe(
		`UPDATE "RepairServiceCatalog"
		 SET "name" = ?,
		     "defaultPrice" = ?,
		     "defaultInternalCost" = ?,
		     "description" = ?,
		     "isActive" = ?,
		     "sortOrder" = ?,
		     "updatedAt" = CURRENT_TIMESTAMP
		 WHERE id = ?
		 RETURNING *`,
		nextName,
		nextDefaultPrice,
		nextDefaultInternalCost,
		nextDescription,
		nextIsActive ? 1 : 0,
		nextSortOrder,
		parsedId,
	);
	await logDomainAction(prisma, {
		action: "SERVICE_CATALOG_UPDATED",
		module: "Repairs",
		entityType: "repair_service_catalog",
		entityId: parsedId,
		entityLabel: nextName,
		oldValue: mapRepairServiceCatalogRow(existing),
		newValue: mapRepairServiceCatalogRow(rows?.[0] || {}),
		details: `Repair service catalog item "${nextName}" updated.`,
	});
	return toPlain(mapRepairServiceCatalogRow(rows?.[0] || {}));
};

export const deleteRepairPart = async (repairPartId) => {
	const prisma = await getPrismaClient();
	const parsedRepairPartId = toPositiveInteger(repairPartId, "Repair part id");

	const deletedPart = await prisma.$transaction(async (tx) => {
		const repairPart = await tx.repairJobPart.findFirst({
			where: {
				id: parsedRepairPartId,
				repairJob: {
					deletedAt: null,
				},
			},
			include: {
				repairJob: true,
				inventoryItem: true,
			},
		});
		if (!repairPart) {
			throw new Error("validation.repairPartNotFound");
		}

		const partInventoryItemId = toNumber(repairPart.inventoryItemId, 0);
		const partQuantity = toPositiveInteger(
			repairPart.quantity,
			"Part quantity",
		);
		if (partInventoryItemId > 0) {
			const inventoryItem = await tx.inventoryItem.findUnique({
				where: {
					id: partInventoryItemId,
				},
			});
			if (inventoryItem) {
				await tx.inventoryItem.update({
					where: { id: inventoryItem.id },
					data: {
						quantity: inventoryItem.quantity + partQuantity,
					},
				});
				await createStockAdjustment(tx, {
					inventoryItemId: inventoryItem.id,
					delta: partQuantity,
					reason: "RETURN",
					note: `Returned from repair ${repairPart.repairJob.ticketNumber} after part removal`,
					relatedRepairJobId: repairPart.repairJobId,
				});
			}
		}

		await tx.repairJobPart.delete({
			where: { id: repairPart.id },
		});

		const removedPartName =
			repairPart.inventoryItem?.name ||
			normalizeText(repairPart.partName) ||
			"Unknown part";
		await logDomainAction(tx, {
			action: "JOB_PART_REMOVED",
			module: "Repairs",
			entityType: "repair_job",
			entityId: repairPart.repairJob.id,
			entityLabel: repairPart.repairJob.ticketNumber,
			oldValue: {
				repairPartId: repairPart.id,
				inventoryItemId: repairPart.inventoryItemId,
				partName: repairPart.partName,
				quantity: repairPart.quantity,
				unitCost: repairPart.unitCost,
			},
			details: `Part "${removedPartName}" removed from repair "${repairPart.repairJob.ticketNumber}".`,
		});

		return repairPart;
	});

	return toPlain(deletedPart);
};

export const addRepairPhoto = async (payload) => {
	const prisma = await getPrismaClient();
	const repairId = toPositiveInteger(payload.repairJobId, "Repair job id");
	const repair = await prisma.repairJob.findFirst({
		where: {
			id: repairId,
			deletedAt: null,
		},
	});
	if (!repair) {
		throw new Error("Repair job not found.");
	}
	const sourcePath = resolveImagePath(payload.sourcePath) || resolveExistingFilePath(payload.sourcePath);
	if (!sourcePath) {
		throw new Error("Selected photo path does not exist.");
	}

	const filePath = await saveImageToUploads(sourcePath, {
		subdir: path.posix.join("repairs", `${repairId}`),
		filenamePrefix: "repair",
	});

	const photo = await prisma.repairPhoto.create({
		data: {
			repairJobId: repairId,
			filePath,
			caption: asNullableText(payload.caption),
		},
	});
	await logDomainAction(prisma, {
		action: "JOB_UPDATED",
		module: "Repairs",
		entityType: "repair_job",
		entityId: repair.id,
		entityLabel: repair.ticketNumber,
		newValue: toPlain(photo),
		details: `Photo added to repair "${repair.ticketNumber}".`,
	});

	return toPlain(photo);
};

export const deleteRepairPhoto = async (id) => {
	const prisma = await getPrismaClient();
	const photoId = toPositiveInteger(id, "Repair photo id");
	const photo = await prisma.repairPhoto.findUnique({
		where: { id: photoId },
		include: { repairJob: true },
	});
	if (!photo) {
		throw new Error("Repair photo not found.");
	}

	if (photo.filePath) {
		await deleteManagedImage(photo.filePath).catch((err) => {
			console.error("Failed to delete photo file:", err);
		});
	}

	await prisma.repairPhoto.delete({
		where: { id: photoId },
	});

	if (photo.repairJob) {
		await logDomainAction(prisma, {
			action: "JOB_UPDATED",
			module: "Repairs",
			entityType: "repair_job",
			entityId: photo.repairJob.id,
			entityLabel: photo.repairJob.ticketNumber,
			oldValue: toPlain(photo),
			details: `Photo removed from repair "${photo.repairJob.ticketNumber}".`,
		});
	}

	return { ok: true };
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
		let customerId;
		let selectedCustomer = null;
		if (payload.customerId) {
			customerId = toPositiveInteger(payload.customerId, "Customer id");
			const customer = await tx.customer.findFirst({
				where: {
					id: customerId,
					deletedAt: null,
				},
			});
			if (!customer) {
				throw new Error("Customer not found.");
			}
			selectedCustomer = customer;
		} else {
			selectedCustomer = await findOrCreateWalkInCustomer(tx);
			customerId = selectedCustomer.id;
		}
		if (payload.debitEnabled) {
			const customerPhone = normalizeText(selectedCustomer?.phone);
			if (!payload.customerId || !customerPhone || customerPhone === "WALK-IN") {
				throw new Error(
					"Debit sale requires a saved customer with a phone number.",
				);
			}
		}
		await logDomainAction(tx, {
			action: "SALE_STARTED",
			module: "POS",
			entityType: "sale",
			entityLabel: saleNumber,
			newValue: {
				customerId,
				items: parsedItems.length,
			},
			details: `Sale "${saleNumber}" started.`,
		});

		let totalAmount = 0;
		const lineItems = [];

		for (const item of parsedItems) {
			const inventoryItem = await tx.inventoryItem.findFirst({
				where: {
					id: item.inventoryItemId,
					deletedAt: null,
				},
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
				unitCost: toNumber(inventoryItem.costPrice, 0),
				subtotal,
			});
		}

		const discountAmount = roundMoney(
			Math.max(0, toNumber(payload.discountAmount, 0)),
		);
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
		const redeemedPoints = Math.min(
			requestedRedeemedPoints,
			availableLoyaltyPoints,
		);
		const loyaltyDiscountAmount = roundMoney(
			redeemedPoints * LOYALTY_REDEEM_VALUE,
		);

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
		const totalDiscountAmount = roundMoney(
			discountAmount + loyaltyDiscountAmount,
		);
		const discountPercent =
			totalAmount > 0 ? (totalDiscountAmount / totalAmount) * 100 : 0;
		const discountOverrideThreshold = getDiscountOverrideThresholdPercent();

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
				: payload.debitEnabled
					? []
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
		const appliedPaidAmount = roundMoney(Math.min(paidAmount, finalAmount));
		const amountDue = roundMoney(Math.max(finalAmount - appliedPaidAmount, 0));
		const isFullyPaid = amountDue <= 0.0001;
		const changeDue = roundMoney(Math.max(paidAmount - finalAmount, 0));
		const headerPaymentMethod = resolveSaleHeaderPaymentMethod(
			payments,
			payload.paymentMethod || "CASH",
		);
		const paidAtInput = asNullableDate(payload.paidAt) || new Date();
		const salePaidAt = paidAtInput;
		const invoiceStatus = isFullyPaid
			? "PAID"
			: appliedPaidAmount > 0
				? "PARTIAL"
				: "SENT";
		const loyaltyEarnedPoints =
			Math.floor(finalAmount / LOYALTY_EARN_SPEND_UNIT) * LOYALTY_EARN_POINTS;

		const saleBaseData = {
			saleNumber,
			status: "COMPLETED",
			totalAmount: roundMoney(totalAmount),
			discountAmount: totalDiscountAmount,
			finalAmount,
			paymentMethod: headerPaymentMethod,
			cashierName: asNullableText(payload.cashierName),
			paidAt: salePaidAt,
			notes: asNullableText(payload.notes),
			items: {
				create: lineItems.map((item) => ({
					inventoryItemId: item.inventoryItem.id,
					quantity: item.quantity,
					unitPrice: item.unitPrice,
					unitCost: item.unitCost,
					subtotal: item.subtotal,
				})),
			},
		};
		let createdSale;
		try {
			createdSale = await tx.sale.create({
				data: {
					...saleBaseData,
					customerId,
				},
				include: withSaleIncludes,
			});
		} catch (error) {
			const message = `${error?.message || ""}`;
			if (!message.includes("Unknown argument `customerId`")) {
				throw error;
			}
			createdSale = await tx.sale.create({
				data: {
					...saleBaseData,
					customer: {
						connect: { id: customerId },
					},
				},
				include: withSaleIncludes,
			});
		}
		for (const item of lineItems) {
			await logDomainAction(tx, {
				action: "SALE_ITEM_ADDED",
				module: "POS",
				entityType: "sale",
				entityId: createdSale.id,
				entityLabel: createdSale.saleNumber,
				newValue: {
					inventoryItemId: item.inventoryItem.id,
					productName: item.inventoryItem.name,
					quantity: item.quantity,
					unitPrice: item.unitPrice,
				},
				details: `${item.quantity} x ${item.inventoryItem.name} added to sale.`,
			});
		}
		if (totalDiscountAmount > 0) {
			await logDomainAction(tx, {
				action: "SALE_DISCOUNT_APPLIED",
				module: "POS",
				entityType: "sale",
				entityId: createdSale.id,
				entityLabel: createdSale.saleNumber,
				newValue: {
					discountAmount: totalDiscountAmount,
					discountPercent: roundMoney(discountPercent),
					orderDiscountAmount: discountAmount,
					loyaltyDiscountAmount,
				},
				details: `Discount applied to sale (${roundMoney(discountPercent).toFixed(2)}%).`,
				isSuspicious: discountPercent > discountOverrideThreshold,
			});
			if (discountPercent > discountOverrideThreshold) {
				await logDomainAction(tx, {
					action: "DISCOUNT_OVERRIDE",
					module: "POS",
					entityType: "sale",
					entityId: createdSale.id,
					entityLabel: createdSale.saleNumber,
					newValue: {
						discountPercent: roundMoney(discountPercent),
						threshold: discountOverrideThreshold,
					},
					details: `Discount exceeded configured threshold (${discountOverrideThreshold}%).`,
					isSuspicious: true,
				});
			}
		}

		for (const payment of payments) {
			await tx.salePayment.create({
				data: {
					saleId: createdSale.id,
					method: payment.method,
					amount: payment.amount,
					reference: payment.reference,
				},
			});
			await logDomainAction(tx, {
				action: "PAYMENT_PROCESSED",
				module: "POS",
				entityType: "sale",
				entityId: createdSale.id,
				entityLabel: createdSale.saleNumber,
				newValue: payment,
				details: `Payment processed via ${payment.method}.`,
			});
		}

		for (const item of lineItems) {
			const updatedItem = await tx.inventoryItem.update({
				where: { id: item.inventoryItem.id },
				data: {
					quantity: { decrement: item.quantity },
				},
			});
			await createStockAdjustment(tx, {
				inventoryItemId: item.inventoryItem.id,
				delta: -item.quantity,
				reason: "SALE",
				note: `Sold in ${saleNumber}`,
				relatedSaleId: createdSale.id,
			});
			await maybeLogLowStockAlert(
				tx,
				updatedItem,
				item.inventoryItem.quantity,
				updatedItem.quantity,
				`Item "${item.inventoryItem.name}" crossed low-stock threshold after sale ${saleNumber}.`,
			);
		}

		if (redeemedPoints > 0) {
			await tx.loyaltyLedger.create({
				data: {
					customerId,
					saleId: createdSale.id,
					points: -redeemedPoints,
					reason: "REDEEM_SALE",
				},
			});
			await logDomainAction(tx, {
				action: "LOYALTY_POINTS_REDEEMED",
				module: "Customers",
				entityType: "customer",
				entityId: customerId,
				entityLabel: `${customerId}`,
				newValue: {
					points: redeemedPoints,
					saleId: createdSale.id,
				},
				details: `${redeemedPoints} loyalty points redeemed.`,
			});
		}

		if (loyaltyEarnedPoints > 0) {
			await tx.loyaltyLedger.create({
				data: {
					customerId,
					saleId: createdSale.id,
					points: loyaltyEarnedPoints,
					reason: "EARN_SALE",
				},
			});
			await logDomainAction(tx, {
				action: "LOYALTY_POINTS_ADDED",
				module: "Customers",
				entityType: "customer",
				entityId: customerId,
				entityLabel: `${customerId}`,
				newValue: {
					points: loyaltyEarnedPoints,
					saleId: createdSale.id,
				},
				details: `${loyaltyEarnedPoints} loyalty points earned.`,
			});
		}

		const invoicePrefix = await getInvoicePrefix(tx);
		const invoiceNumber = await nextDocumentNumber(
			tx,
			"invoice",
			"invoiceNumber",
			invoicePrefix,
		);
		const createdInvoice = await tx.invoice.create({
			data: {
				invoiceNumber,
				customerId,
				saleId: createdSale.id,
				cashierName: asNullableText(payload.cashierName),
				subtotal: roundMoney(totalAmount),
				taxRate,
				taxAmount,
				discountAmount: totalDiscountAmount,
				total: finalAmount,
				amountPaid: appliedPaidAmount,
				amountDue,
				status: invoiceStatus,
				paidAt:
					invoiceStatus === "PAID" || invoiceStatus === "PARTIAL"
						? paidAtInput
						: null,
				dueDate: amountDue > 0 ? asNullableDate(payload.debitDueDate) : null,
				notes: [
					settings?.invoiceNotesTemplate || "Auto-generated from POS sale",
					amountDue > 0 ? "DEBIT_LINKED" : null,
					changeDue > 0 ? `Change due: ${changeDue}` : null,
				]
					.filter(Boolean)
					.join("\n"),
			},
		});
		if (amountDue > 0) {
			const customer = await tx.customer.findUnique({
				where: { id: customerId },
				select: { name: true },
			});
			const dueDate =
				asNullableDate(payload.debitDueDate) ||
				new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
			await tx.$executeRawUnsafe(
				`INSERT INTO "Debt" (
					 "title", "person_name", "debt_type", "total_amount", "remaining_amount",
					 "created_at", "due_date", "status", "notes", "updated_at"
				 )
				 VALUES (?, ?, 'OWED_TO_ME', ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
				`Invoice ${invoiceNumber} - ${saleNumber}`,
				normalizeText(customer?.name) || `Customer #${customerId}`,
				amountDue,
				amountDue,
				paidAtInput.toISOString(),
				dueDate.toISOString(),
				appliedPaidAmount > 0 ? "PARTIAL" : "OPEN",
				`Invoice: #${invoiceNumber} | AUTO_DEBT|invoiceId=${createdInvoice.id}|saleId=${createdSale.id}|customerId=${customerId}`,
			);
		}

		await tx.taxRecord.create({
			data: {
				saleId: createdSale.id,
				period: format(paidAtInput, "yyyy-MM"),
				taxName: normalizeText(getAppConfig()?.taxName) || "Sales Tax",
				taxRate,
				taxableAmount: roundMoney(taxableAmount),
				taxAmount: roundMoney(taxAmount),
				createdAt: paidAtInput,
			},
		});

		const latestSale = await tx.sale.findUnique({
			where: { id: createdSale.id },
			include: withSaleIncludes,
		});
		await logDomainAction(tx, {
			action: "SALE_COMPLETED",
			module: "POS",
			entityType: "sale",
			entityId: createdSale.id,
			entityLabel: createdSale.saleNumber,
			newValue: {
				totalAmount: roundMoney(totalAmount),
				discountAmount: totalDiscountAmount,
				taxAmount,
				finalAmount,
				paymentMethod: headerPaymentMethod,
				paidAmount,
				changeDue,
				loyaltyEarnedPoints,
				loyaltyRedeemedPoints: redeemedPoints,
			},
			details: `Sale "${createdSale.saleNumber}" completed.`,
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

export const voidSale = async (id, options = {}) => {
	const prisma = await getPrismaClient();
	const saleId = toPositiveInteger(id, "Sale id");
	let paymentLegCount = 0;
	let previousStatus = null;
	const pinConfirmed = await ensureRefundPinConfirmation(prisma, options.pin);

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
		previousStatus = sale.status;

		if (sale.status === "VOIDED") {
			return sale;
		}
		paymentLegCount = await tx.salePayment.count({
			where: { saleId: sale.id },
		});

		const returnedQuantityRows = await tx.$queryRawUnsafe(
			`SELECT ri."saleItemId" as saleItemId,
			        COALESCE(SUM(ri.quantity), 0) as returnedQuantity
			 FROM "ReturnItem" ri
			 JOIN "Return" r ON r.id = ri."returnId"
			 WHERE r."saleId" = ?
			 GROUP BY ri."saleItemId"`,
			sale.id,
		);
		const returnedQuantityBySaleItemId = new Map(
			toPlain(returnedQuantityRows || []).map((row) => [
				toNumber(row.saleItemId, 0),
				toNumber(row.returnedQuantity, 0),
			]),
		);

		for (const lineItem of sale.items) {
			const inventoryItem = await tx.inventoryItem.findUnique({
				where: { id: lineItem.inventoryItemId },
			});
			if (!inventoryItem) {
				continue;
			}

			const previouslyReturned =
				returnedQuantityBySaleItemId.get(toNumber(lineItem.id, 0)) || 0;
			const remainingQuantity = Math.max(
				0,
				toNumber(lineItem.quantity, 0) - previouslyReturned,
			);

			if (remainingQuantity > 0) {
				await tx.inventoryItem.update({
					where: { id: inventoryItem.id },
					data: { quantity: { increment: remainingQuantity } },
				});

				await createStockAdjustment(tx, {
					inventoryItemId: inventoryItem.id,
					delta: remainingQuantity,
					reason: "RETURN",
					note: `Restored from voided sale ${sale.saleNumber} (excluding ${previouslyReturned} already returned)`,
					relatedSaleId: sale.id,
				});
			}
		}

		if (sale.invoice) {
			await tx.invoice.update({
				where: { id: sale.invoice.id },
				data: {
					status: "VOID",
					amountPaid: 0,
					amountDue: 0,
					paidAt: null,
				},
			});
			await settleInvoiceLinkedDebts(tx, sale.invoice.id, "VOIDED");
		}

		const loyaltyEntries = await tx.loyaltyLedger.findMany({
			where: { saleId: sale.id },
		});
		for (const entry of loyaltyEntries || []) {
			const points = toNumber(entry.points, 0);
			if (points === 0) {
				continue;
			}
			await tx.loyaltyLedger.create({
				data: {
					customerId: entry.customerId,
					saleId: sale.id,
					points: -points,
					reason: "VOID_REVERSAL",
				},
			});
		}

		// Offset the cash drawer if anything was actually paid
		const amountToRefund = sale.invoice
			? Math.max(0, toNumber(sale.invoice.amountPaid, 0))
			: 0;
		if (amountToRefund > 0) {
			await tx.salePayment.create({
				data: {
					saleId: sale.id,
					method: sale.paymentMethod || "CASH",
					amount: -amountToRefund,
					reference: "Void Refund",
				},
			});
		}

		const invoiceAmountPaid = sale.invoice
			? Math.max(0, toNumber(sale.invoice.amountPaid, 0))
			: null;
		await createRefundRecord(tx, {
			sourceType: "SALE",
			saleId: sale.id,
			invoiceId: sale.invoice?.id || null,
			customerId: sale.customerId || sale.invoice?.customerId || null,
			amount:
				invoiceAmountPaid !== null
					? invoiceAmountPaid
					: Math.max(0, toNumber(sale.finalAmount, 0)),
			reason: "Sale voided",
			paymentMethod: sale.paymentMethod,
			oldAmountPaid: invoiceAmountPaid,
			newAmountPaid: sale.invoice ? 0 : null,
			oldAmountDue: sale.invoice ? toNumber(sale.invoice.amountDue, 0) : null,
			newAmountDue: sale.invoice ? 0 : null,
			oldStatus: sale.invoice?.status || null,
			newStatus: sale.invoice ? "VOID" : null,
			metadata: {
				saleNumber: sale.saleNumber,
				paymentLegCount,
			},
		});

		return tx.sale.update({
			where: { id: sale.id },
			data: {
				status: "VOIDED",
				totalAmount: 0,
				discountAmount: 0,
				finalAmount: 0,
				notes: [sale.notes, "VOIDED"].filter(Boolean).join("\n"),
			},
			include: withSaleIncludes,
		});
	});
	await logDomainAction(prisma, {
		action: "REFUND_ISSUED",
		module: "POS",
		entityType: "sale",
		entityId: result.id,
		entityLabel: result.saleNumber,
		oldValue: { status: previousStatus },
		newValue: toPlain(result),
		details: pinConfirmed
			? "Sale voided/refunded after PIN confirmation."
			: "Sale voided/refunded without PIN confirmation.",
	});
	if (paymentLegCount > 0) {
		await logDomainAction(prisma, {
			action: "SALE_CANCELLED",
			module: "POS",
			entityType: "sale",
			entityId: result.id,
			entityLabel: result.saleNumber,
			newValue: {
				paymentLegCount,
				status: result.status,
			},
			details: "Sale cancelled after payment was entered.",
			isSuspicious: true,
		});
	}

	return toPlain(result);
};

export const createReturn = async (payload) => {
	const prisma = await getPrismaClient();
	const saleId = toPositiveInteger(payload.saleId, "Sale id");
	const items = Array.isArray(payload.items) ? payload.items : [];
	if (items.length < 1)
		throw new Error("A return must include at least one item.");
	const pinConfirmed = await ensureRefundPinConfirmation(prisma, payload.pin);

	const parsedItems = items.map((item) => ({
		saleItemId: toPositiveInteger(item.saleItemId, "Sale item id"),
		quantity: toPositiveInteger(item.quantity, "Quantity"),
		condition: normalizeText(item.condition) || "RESALABLE",
	}));

	const result = await prisma.$transaction(async (tx) => {
		const sale = await tx.sale.findUnique({
			where: { id: saleId },
			include: { items: true, payments: true, invoice: true },
		});
		if (!sale) throw new Error("Sale not found.");
		if (sale.status === "VOIDED")
			throw new Error("Cannot return items for a voided sale.");

		const returnedQuantityRows = await tx.$queryRawUnsafe(
			`SELECT ri."saleItemId" as saleItemId,
			        COALESCE(SUM(ri.quantity), 0) as returnedQuantity
			 FROM "ReturnItem" ri
			 JOIN "Return" r ON r.id = ri."returnId"
			 WHERE r."saleId" = ?
			 GROUP BY ri."saleItemId"`,
			sale.id,
		);
		const returnedQuantityBySaleItemId = new Map(
			toPlain(returnedQuantityRows || []).map((row) => [
				toNumber(row.saleItemId, 0),
				toNumber(row.returnedQuantity, 0),
			]),
		);

		let totalRefund = 0;
		let refundSubtotal = 0;
		const returnItems = [];
		let previousInvoiceSnapshot = null;
		let nextInvoiceSnapshot = null;

		for (const reqItem of parsedItems) {
			const saleItem = sale.items.find((i) => i.id === reqItem.saleItemId);
			if (!saleItem) throw new Error("Sale item not found.");
			const previouslyReturnedQuantity =
				returnedQuantityBySaleItemId.get(saleItem.id) || 0;
			const availableToReturn = Math.max(
				0,
				toNumber(saleItem.quantity, 0) - previouslyReturnedQuantity,
			);
			if (availableToReturn < reqItem.quantity) {
				throw new Error("Return quantity exceeds available quantity.");
			}

			const refundAmount = toNumber(saleItem.unitPrice, 0) * reqItem.quantity;
			totalRefund += refundAmount;
			refundSubtotal += refundAmount;

			returnItems.push({
				saleItemId: saleItem.id,
				quantity: reqItem.quantity,
				condition: reqItem.condition,
			});

			// Always add back to inventory and skip expense creation as per user requirement
			await tx.inventoryItem.update({
				where: { id: saleItem.inventoryItemId },
				data: { quantity: { increment: reqItem.quantity } },
			});

			await createStockAdjustment(tx, {
				inventoryItemId: saleItem.inventoryItemId,
				delta: reqItem.quantity,
				reason: "RETURN",
				note: `Returned from sale ${sale.saleNumber} (${reqItem.condition})`,
				relatedSaleId: sale.id,
			});
		}

		refundSubtotal = roundMoney(refundSubtotal);
		totalRefund = refundSubtotal;
		if (sale.invoice) {
			const oldSubtotal = roundMoney(
				Math.max(0, toNumber(sale.invoice.subtotal, 0)),
			);
			const oldDiscountAmount = roundMoney(
				Math.max(0, toNumber(sale.invoice.discountAmount, 0)),
			);
			const oldTaxRate = Math.max(0, toNumber(sale.invoice.taxRate, 0));
			const oldTotal = roundMoney(Math.max(0, toNumber(sale.invoice.total, 0)));
			const oldAmountPaid = roundMoney(
				Math.max(0, toNumber(sale.invoice.amountPaid, 0)),
			);
			const refundRatio =
				oldSubtotal > 0 ? Math.min(1, refundSubtotal / oldSubtotal) : 0;
			const refundedDiscountAmount = roundMoney(
				oldDiscountAmount * refundRatio,
			);
			const nextSubtotal = roundMoney(
				Math.max(0, oldSubtotal - refundSubtotal),
			);
			const nextDiscountAmount = roundMoney(
				Math.max(0, oldDiscountAmount - refundedDiscountAmount),
			);
			const nextTaxableAmount = Math.max(0, nextSubtotal - nextDiscountAmount);
			const nextTaxAmount = roundMoney(nextTaxableAmount * (oldTaxRate / 100));
			const nextTotal = roundMoney(
				Math.max(nextSubtotal + nextTaxAmount - nextDiscountAmount, 0),
			);
			totalRefund = roundMoney(Math.max(0, oldTotal - nextTotal));
			const nextAmountPaid = roundMoney(Math.min(oldAmountPaid, nextTotal));
			const nextAmountDue = roundMoney(Math.max(nextTotal - nextAmountPaid, 0));
			const nextStatus =
				nextTotal <= 0
					? "VOID"
					: nextAmountDue <= 0
						? "PAID"
						: nextAmountPaid > 0
							? "PARTIAL"
							: "SENT";
			const nextPaidAt =
				nextStatus === "VOID"
					? null
					: nextStatus === "PAID" || nextStatus === "PARTIAL"
						? sale.invoice.paidAt || new Date()
						: null;
			const refundNote = payload.reason
				? `Item refund ${totalRefund.toFixed(2)} (${payload.reason})`
				: `Item refund ${totalRefund.toFixed(2)}`;
			const nextNotes = [sale.invoice.notes, refundNote]
				.filter(Boolean)
				.join("\n");
			previousInvoiceSnapshot = {
				status: sale.invoice.status,
				total: oldTotal,
				amountPaid: oldAmountPaid,
				amountDue: roundMoney(Math.max(0, toNumber(sale.invoice.amountDue, 0))),
			};
			const updatedInvoice = await tx.invoice.update({
				where: { id: sale.invoice.id },
				data: {
					subtotal: nextSubtotal,
					discountAmount: nextDiscountAmount,
					taxAmount: nextTaxAmount,
					total: nextTotal,
					amountPaid: nextAmountPaid,
					amountDue: nextAmountDue,
					status: nextStatus,
					paidAt: nextPaidAt,
					notes: nextNotes,
				},
			});

			if (nextStatus === "VOID" || nextAmountDue <= 0) {
				await settleInvoiceLinkedDebts(tx, sale.invoice.id, "FULLY_RETURNED");
			} else {
				await syncLinkedDebtForInvoice(tx, updatedInvoice, new Date());
			}

			nextInvoiceSnapshot = {
				status: updatedInvoice.status,
				total: roundMoney(Math.max(0, toNumber(updatedInvoice.total, 0))),
				amountPaid: roundMoney(
					Math.max(0, toNumber(updatedInvoice.amountPaid, 0)),
				),
				amountDue: roundMoney(
					Math.max(0, toNumber(updatedInvoice.amountDue, 0)),
				),
				refundSubtotal,
				refundAmount: totalRefund,
				nextInvoiceTotal: nextTotal,
			};

			// Update the sale record to match the invoice totals
			await tx.sale.update({
				where: { id: sale.id },
				data: {
					totalAmount: nextSubtotal,
					discountAmount: nextDiscountAmount,
					finalAmount: nextTotal,
				},
			});
		}

		const returnDoc = await tx.return.create({
			data: {
				saleId: sale.id,
				amountRefunded: roundMoney(totalRefund),
				reason: asNullableText(payload.reason) || "Customer return",
				items: {
					create: returnItems,
				},
			},
		});

		// Offset the cash drawer with the actual cash given back (if any)
		const cashToRefund = roundMoney(
			Math.max(
				0,
				(previousInvoiceSnapshot?.amountPaid || 0) -
					(nextInvoiceSnapshot?.amountPaid || 0),
			),
		);
		if (cashToRefund > 0) {
			await tx.salePayment.create({
				data: {
					saleId: sale.id,
					method:
						normalizeText(payload.paymentMethod) ||
						sale.paymentMethod ||
						"CASH",
					amount: -cashToRefund,
					reference: `Refund: ${returnDoc.id}`,
				},
			});
		}

		await createRefundRecord(tx, {
			sourceType: "SALE",
			saleId: sale.id,
			invoiceId: sale.invoice?.id || null,
			customerId: sale.customerId || sale.invoice?.customerId || null,
			amount: totalRefund,
			reason: asNullableText(payload.reason) || "Customer return",
			paymentMethod:
				normalizeText(payload.paymentMethod) || sale.paymentMethod || "CASH",
			oldAmountPaid: previousInvoiceSnapshot?.amountPaid ?? null,
			newAmountPaid: nextInvoiceSnapshot?.amountPaid ?? null,
			oldAmountDue: previousInvoiceSnapshot?.amountDue ?? null,
			newAmountDue: nextInvoiceSnapshot?.amountDue ?? null,
			oldStatus:
				previousInvoiceSnapshot?.status ?? sale.invoice?.status ?? null,
			newStatus: nextInvoiceSnapshot?.status ?? sale.invoice?.status ?? null,
			metadata: {
				saleNumber: sale.saleNumber,
				returnId: returnDoc.id,
				items: returnItems.map((item) => {
					const saleItem = sale.items.find(
						(entry) => entry.id === item.saleItemId,
					);
					const previouslyReturnedQuantity =
						returnedQuantityBySaleItemId.get(item.saleItemId) || 0;
					const purchasedQuantity = Math.max(
						0,
						toNumber(saleItem?.quantity, 0),
					);
					return {
						...item,
						itemSubtotal: roundMoney(
							toNumber(saleItem?.unitPrice, 0) * toNumber(item.quantity, 0),
						),
						previouslyReturnedQuantity,
						remainingQuantityBeforeReturn: Math.max(
							0,
							purchasedQuantity - previouslyReturnedQuantity,
						),
					};
				}),
				refundSubtotal,
				refundAmount: totalRefund,
				previousInvoiceTotal: previousInvoiceSnapshot?.total ?? null,
				nextInvoiceTotal: nextInvoiceSnapshot?.total ?? null,
			},
			auditUser: payload.auditUser || null,
		});

		return returnDoc;
	});

	await logDomainAction(prisma, {
		action: "REFUND_ISSUED",
		module: "POS",
		entityType: "sale",
		entityId: saleId,
		entityLabel: `${saleId}`,
		newValue: toPlain(result),
		details: pinConfirmed
			? "Sale item refund processed after PIN confirmation."
			: "Sale item refund processed without PIN confirmation.",
	});

	return toPlain(result);
};

export const payTechnicianCommission = async (
	repairJobId,
	amount,
	reason = "Commission for completed job",
) => {
	const prisma = await getPrismaClient();
	const result = await prisma.$transaction(async (tx) => {
		const repair = await tx.repairJob.findUnique({
			where: { id: repairJobId },
		});
		if (!repair || !repair.assignedTechnicianId) return null;

		return tx.employeeLedger.create({
			data: {
				technicianId: repair.assignedTechnicianId,
				repairJobId: repair.id,
				amount: roundMoney(amount),
				type: "EARN",
				reason,
			},
		});
	});
	return toPlain(result);
};

export const clawbackTechnicianCommission = async (
	repairJobId,
	amount,
	reason = "Clawback for returned job",
) => {
	const prisma = await getPrismaClient();
	const result = await prisma.$transaction(async (tx) => {
		const repair = await tx.repairJob.findUnique({
			where: { id: repairJobId },
		});
		if (!repair || !repair.assignedTechnicianId) return null;

		return tx.employeeLedger.create({
			data: {
				technicianId: repair.assignedTechnicianId,
				repairJobId: repair.id,
				amount: roundMoney(-amount),
				type: "CLAWBACK",
				reason,
			},
		});
	});
	return toPlain(result);
};

export const getParkedSales = async (filters = {}) => {
	const prisma = await getPrismaClient();
	const { page, pageSize, skip, take } = toPageInput(filters);
	const search = normalizeText(filters.search).toLowerCase();
	const whereFragments = [`ps."archivedAt" IS NULL`];
	const params = [];
	if (search) {
		whereFragments.push(
			`(LOWER(ps.reference) LIKE ? OR LOWER(COALESCE(c.name, '')) LIKE ? OR LOWER(COALESCE(ps.notes, '')) LIKE ?)`,
		);
		params.push(`%${search}%`, `%${search}%`, `%${search}%`);
	}
	const whereSql = `WHERE ${whereFragments.join(" AND ")}`;

	const [countRows, rows] = await Promise.all([
		prisma.$queryRawUnsafe(
			`SELECT COUNT(*) as total
			 FROM "ParkedSale" ps
			 LEFT JOIN "Customer" c ON c.id = ps.customerId AND c."deletedAt" IS NULL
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
			 LEFT JOIN "Customer" c ON c.id = ps.customerId AND c."deletedAt" IS NULL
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
		createdByUserId: row.createdByUserId
			? toNumber(row.createdByUserId, 0)
			: null,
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
	if (customerId) {
		const customer = await prisma.customer.findFirst({
			where: {
				id: customerId,
				deletedAt: null,
			},
		});
		if (!customer) {
			throw new Error("Customer not found.");
		}
	}
	const createdByUserId = payload?.createdByUserId
		? toPositiveInteger(payload.createdByUserId, "User id")
		: null;
	await prisma.$executeRawUnsafe(
		`INSERT INTO "ParkedSale"
		 ("reference", "customerId", "cartJson", "paymentDraftJson", "discountMode", "discountValue", "discountAmount", "notes", "createdByUserId", "createdAt", "updatedAt")
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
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
	const result = await getParkedSales({
		page: 1,
		pageSize: 1,
		search: reference,
	});
	const row = result.rows.find((item) => item.id === parkedId);
	if (!row) {
		throw new Error("Failed to hold sale.");
	}
	await logDomainAction(prisma, {
		action: "SALE_HELD",
		module: "POS",
		entityType: "parked_sale",
		entityId: row.id,
		entityLabel: row.reference,
		newValue: row,
		details: `Sale "${row.reference}" parked.`,
	});
	return row;
};

export const deleteParkedSale = async (id) => {
	const prisma = await getPrismaClient();
	const parkedId = toPositiveInteger(id, "Parked sale id");
	const rows = await prisma.$queryRawUnsafe(
		`SELECT * FROM "ParkedSale" WHERE id = ? AND "archivedAt" IS NULL LIMIT 1`,
		parkedId,
	);
	const parked = rows?.[0];
	if (!parked) {
		throw new Error("Held sale not found.");
	}
	const paymentDraft = parseJsonOr(parked.paymentDraftJson, null);
	const splitPayments = Array.isArray(paymentDraft?.split)
		? paymentDraft.split
		: [];
	const hasPaymentInput =
		toNumber(paymentDraft?.cashTendered, 0) > 0 ||
		splitPayments.some((payment) => toNumber(payment?.amount, 0) > 0);
	await prisma.$executeRawUnsafe(
		`UPDATE "ParkedSale"
		 SET "archivedAt" = CURRENT_TIMESTAMP,
		     "updatedAt" = CURRENT_TIMESTAMP
		 WHERE id = ?`,
		parkedId,
	);
	await logDomainAction(prisma, {
		action: "SALE_CANCELLED",
		module: "POS",
		entityType: "parked_sale",
		entityId: parkedId,
		entityLabel: parked.reference || null,
		oldValue: {
			cart: parseJsonOr(parked.cartJson, []),
			paymentDraft,
		},
		newValue: null,
		details: hasPaymentInput
			? "Held sale cancelled after payment was entered."
			: "Held sale cancelled.",
		isSuspicious: hasPaymentInput,
	});
	return { ok: true };
};

export const resumeParkedSale = async (id) => {
	const prisma = await getPrismaClient();
	const parkedId = toPositiveInteger(id, "Parked sale id");
	const rows = await prisma.$queryRawUnsafe(
		`SELECT *
		 FROM "ParkedSale"
		 WHERE id = ?
		   AND "archivedAt" IS NULL
		 LIMIT 1`,
		parkedId,
	);
	const parked = rows?.[0];
	if (!parked) {
		throw new Error("Held sale not found.");
	}
	await prisma.$executeRawUnsafe(
		`UPDATE "ParkedSale"
		 SET "archivedAt" = CURRENT_TIMESTAMP,
		     "updatedAt" = CURRENT_TIMESTAMP
		 WHERE id = ?`,
		parkedId,
	);
	const resumed = {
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
	await logDomainAction(prisma, {
		action: "SALE_RESUMED",
		module: "POS",
		entityType: "parked_sale",
		entityId: resumed.id,
		entityLabel: resumed.reference,
		newValue: resumed,
		details: `Held sale "${resumed.reference}" resumed.`,
	});
	return resumed;
};

const normalizePurchasePriceChangeType = (value, fallback = "manual") => {
	const normalized = normalizeText(value).toLowerCase();
	if (["increase", "decrease", "manual"].includes(normalized)) {
		return normalized;
	}
	return fallback;
};

const inferPurchasePriceChangeType = (costDifference, saleDifference) => {
	if (costDifference > 0 || saleDifference > 0) return "increase";
	if (costDifference < 0 || saleDifference < 0) return "decrease";
	return "manual";
};

const calculateWeightedAverageCost = (
	currentQuantity,
	currentUnitCost,
	incomingQuantity,
	incomingUnitCost,
) => {
	const existingQuantity = Math.max(0, toNumber(currentQuantity, 0));
	const newQuantity = Math.max(0, toNumber(incomingQuantity, 0));
	const totalQuantity = existingQuantity + newQuantity;
	if (totalQuantity <= 0) return roundMoney(incomingUnitCost);
	return roundMoney(
		(existingQuantity * Math.max(0, toNumber(currentUnitCost, 0)) +
			newQuantity * Math.max(0, toNumber(incomingUnitCost, 0))) /
			totalQuantity,
	);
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
		whereParts.push(
			`(LOWER(po.poNumber) LIKE ? OR LOWER(COALESCE(s.name, '')) LIKE ?)`,
		);
		params.push(`%${search}%`, `%${search}%`);
	}
	const whereSql =
		whereParts.length > 0 ? `WHERE ${whereParts.join(" AND ")}` : "";

	const [countRows, rows] = await Promise.all([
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
			        po.amountPaid,
			        po.paymentStatus,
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
	]);
	const pagePurchaseOrderIds = toPlain(rows || [])
		.map((row) => toNumber(row.id, 0))
		.filter((id) => id > 0);
	const itemRows =
		pagePurchaseOrderIds.length > 0
			? await prisma.$queryRawUnsafe(
					`SELECT poi.id,
					        poi.purchaseOrderId,
					        poi.inventoryItemId,
					        poi.quantity,
					        poi.unitCost,
					        poi.sellPrice,
					        poi.priceChangeReason,
					        poi.priceChangeType,
					        ii.name as itemName,
					        ii.sku as itemSku
					 FROM "PurchaseOrderItem" poi
					 JOIN "InventoryItem" ii ON ii.id = poi.inventoryItemId
					 WHERE poi.purchaseOrderId IN (${pagePurchaseOrderIds.map(() => "?").join(", ")})
					 ORDER BY poi.id ASC`,
					...pagePurchaseOrderIds,
				)
			: [];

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
			sellPrice:
				itemRow.sellPrice === null || itemRow.sellPrice === undefined
					? null
					: roundMoney(itemRow.sellPrice),
			priceChangeReason: itemRow.priceChangeReason || null,
			priceChangeType: itemRow.priceChangeType || null,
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
		amountPaid: toNumber(row.amountPaid, 0),
		paymentStatus: row.paymentStatus || "UNPAID",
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
		inventoryItemId: toPositiveInteger(
			item.inventoryItemId,
			"Inventory item id",
		),
		quantity: toPositiveInteger(item.quantity, "Quantity"),
		unitCost: roundMoney(Math.max(0, toNumber(item.unitCost, 0))),
		sellPrice:
			item.sellPrice === null || item.sellPrice === undefined || item.sellPrice === ""
				? null
				: roundMoney(Math.max(0, toNumber(item.sellPrice, 0))),
		priceChangeReason: asNullableText(item.priceChangeReason),
		priceChangeType: normalizePurchasePriceChangeType(item.priceChangeType),
	}));

	const totalCost = parsedItems.reduce(
		(sum, item) => sum + item.quantity * item.unitCost,
		0,
	);
	const rawAmountPaid = toNumber(payload?.amountPaid, 0);
	const clampedAmountPaid = roundMoney(Math.min(rawAmountPaid, totalCost));
	const paymentStatus =
		clampedAmountPaid >= totalCost
			? "PAID"
			: clampedAmountPaid > 0
				? "PARTIAL"
				: "UNPAID";

	const createdId = await prisma.$transaction(async (tx) => {
		const supplier = await tx.supplier.findFirst({
			where: {
				id: supplierId,
				deletedAt: null,
			},
		});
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
			`INSERT INTO "PurchaseOrder" (
				 "poNumber",
				 "supplierId",
				 "status",
				 "amountPaid",
				 "paymentStatus",
				 "notes",
				 "expectedDate",
				 "createdAt",
				 "updatedAt"
			 )
			 VALUES (?, ?, 'PENDING', ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
			poNumber,
			supplierId,
			clampedAmountPaid,
			paymentStatus,
			asNullableText(payload?.notes),
			asNullableDate(payload?.expectedDate),
		);
		const poRow = await tx.$queryRawUnsafe(
			`SELECT id FROM "PurchaseOrder" WHERE poNumber = ? LIMIT 1`,
			poNumber,
		);
		const purchaseOrderId = toPositiveInteger(
			poRow?.[0]?.id,
			"Purchase order id",
		);
		for (const item of parsedItems) {
			const inventoryItem = await tx.inventoryItem.findFirst({
				where: {
					id: item.inventoryItemId,
					deletedAt: null,
				},
			});
			if (!inventoryItem) {
				throw new Error(
					`Inventory item ${item.inventoryItemId} not found for purchase order.`,
				);
			}
			await tx.$executeRawUnsafe(
				`INSERT INTO "PurchaseOrderItem" (
					 "purchaseOrderId",
					 "inventoryItemId",
					 "quantity",
					 "unitCost",
					 "sellPrice",
					 "priceChangeReason",
					 "priceChangeType"
				 )
				 VALUES (?, ?, ?, ?, ?, ?, ?)`,
				purchaseOrderId,
				item.inventoryItemId,
				item.quantity,
				item.unitCost,
				item.sellPrice,
				item.priceChangeReason,
				item.priceChangeType,
			);
		}
		return purchaseOrderId;
	});

	const rows = await getPurchaseOrders({ page: 1, pageSize: 1 });
	const exact = rows.rows.find((row) => row.id === createdId);
	if (exact) {
		await logDomainAction(prisma, {
			action: "PO_CREATED",
			module: "Suppliers",
			entityType: "purchase_order",
			entityId: exact.id,
			entityLabel: exact.poNumber,
			newValue: exact,
			details: `Purchase order "${exact.poNumber}" created.`,
		});
		return exact;
	}
	const fallback = await getPurchaseOrders({ page: 1, pageSize: 50 });
	const row = fallback.rows.find((item) => item.id === createdId);
	if (!row) {
		throw new Error("Purchase order created but could not be loaded.");
	}
	await logDomainAction(prisma, {
		action: "PO_CREATED",
		module: "Suppliers",
		entityType: "purchase_order",
		entityId: row.id,
		entityLabel: row.poNumber,
		newValue: row,
		details: `Purchase order "${row.poNumber}" created.`,
	});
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
			`SELECT * FROM "PurchaseOrderItem" WHERE "purchaseOrderId" = ?`,
			purchaseOrderId,
		);
		for (const item of toPlain(items || [])) {
			const inventoryItemId = toPositiveInteger(
				item.inventoryItemId,
				"Inventory item id",
			);
			const quantity = toPositiveInteger(item.quantity, "Quantity");
			const inventoryBefore = await tx.inventoryItem.findFirst({
				where: {
					id: inventoryItemId,
					deletedAt: null,
				},
			});
			if (!inventoryBefore) {
				throw new Error(`Inventory item ${inventoryItemId} not found.`);
			}
			const incomingUnitCost = roundMoney(Math.max(0, toNumber(item.unitCost, 0)));
			const incomingSellPrice =
				item.sellPrice === null || item.sellPrice === undefined
					? null
					: roundMoney(Math.max(0, toNumber(item.sellPrice, 0)));
			const oldCostPrice = roundMoney(toNumber(inventoryBefore.costPrice, 0));
			const oldSellPrice = roundMoney(toNumber(inventoryBefore.sellPrice, 0));
			const nextCostPrice = calculateWeightedAverageCost(
				inventoryBefore.quantity,
				oldCostPrice,
				quantity,
				incomingUnitCost,
			);
			const nextSellPrice =
				incomingSellPrice === null ? oldSellPrice : incomingSellPrice;
			const costDifference = roundMoney(nextCostPrice - oldCostPrice);
			const saleDifference = roundMoney(nextSellPrice - oldSellPrice);
			const hasPriceChanged = costDifference !== 0 || saleDifference !== 0;
			const priceChangeReason =
				asNullableText(item.priceChangeReason) ||
				(hasPriceChanged ? DEFAULT_PRICE_CHANGE_REASON : null);
			const priceChangeType = normalizePurchasePriceChangeType(
				item.priceChangeType,
				inferPurchasePriceChangeType(costDifference, saleDifference),
			);
			const inventoryAfter = await tx.inventoryItem.update({
				where: { id: inventoryItemId },
				data: {
					quantity: { increment: quantity },
					costPrice: nextCostPrice,
					sellPrice: nextSellPrice,
				},
			});
			await createStockAdjustment(tx, {
				inventoryItemId,
				delta: quantity,
				reason: "RECEIVED_SHIPMENT",
				note: `PO received (${purchaseOrder.poNumber})`,
				unitCost: incomingUnitCost,
				totalCost: roundMoney(quantity * incomingUnitCost),
			});
			await logDomainAction(tx, {
				action: "STOCK_RECEIVED",
				module: "Inventory",
				entityType: "product",
				entityId: inventoryAfter.id,
				entityLabel: inventoryAfter.name,
				oldValue: {
					quantity: inventoryBefore.quantity,
					costPrice: oldCostPrice,
					sellPrice: oldSellPrice,
				},
				newValue: {
					quantity: inventoryAfter.quantity,
					delta: quantity,
					purchaseOrderId,
					supplierId: toNumber(purchaseOrder.supplierId, 0),
					unitCost: incomingUnitCost,
					weightedAverageCost: nextCostPrice,
				},
				details: `Stock received from ${purchaseOrder.poNumber}.`,
			});
			if (hasPriceChanged) {
				await logDomainAction(tx, {
					action: "PRICE_CHANGED",
					module: "Inventory",
					entityType: "product",
					entityId: inventoryAfter.id,
					entityLabel: inventoryAfter.name,
					oldValue: {
						costPrice: oldCostPrice,
						sellPrice: oldSellPrice,
						quantity: inventoryBefore.quantity,
					},
					newValue: {
						costPrice: nextCostPrice,
						sellPrice: nextSellPrice,
						purchaseOrderId,
						purchaseInvoiceId: purchaseOrderId,
						supplierId: toNumber(purchaseOrder.supplierId, 0),
						oldCostPrice,
						newCostPrice: nextCostPrice,
						oldSalePrice: oldSellPrice,
						newSalePrice: nextSellPrice,
						oldSellPrice,
						newSellPrice: nextSellPrice,
						differenceCost: costDifference,
						differenceSale: saleDifference,
						changeType: priceChangeType,
						reason: priceChangeReason,
						incomingUnitCost,
						incomingQuantity: quantity,
						weightedAverageCost: nextCostPrice,
					},
					details: `Price changed from purchase order "${purchaseOrder.poNumber}". Reason: ${priceChangeReason}.`,
				});
			}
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
	await logDomainAction(prisma, {
		action: "PO_RECEIVED",
		module: "Suppliers",
		entityType: "purchase_order",
		entityId: row.id,
		entityLabel: row.poNumber,
		newValue: row,
		details: `Purchase order "${row.poNumber}" marked as received.`,
	});
	return row;
};

export const payPurchaseOrder = async (id, amount) => {
	const prisma = await getPrismaClient();
	const purchaseOrderId = toPositiveInteger(id, "Purchase order id");
	const paymentAmount = roundMoney(Math.max(0, toNumber(amount, 0)));

	await prisma.$transaction(async (tx) => {
		const rows = await tx.$queryRawUnsafe(
			`SELECT * FROM "PurchaseOrder" WHERE id = ? LIMIT 1`,
			purchaseOrderId,
		);
		const purchaseOrder = rows?.[0];
		if (!purchaseOrder) {
			throw new Error("Purchase order not found.");
		}

		const items = await tx.$queryRawUnsafe(
			`SELECT * FROM "PurchaseOrderItem" WHERE "purchaseOrderId" = ?`,
			purchaseOrderId,
		);
		const totalCost = toPlain(items || []).reduce(
			(sum, item) =>
				sum + toNumber(item.quantity, 0) * toNumber(item.unitCost, 0),
			0,
		);

		const currentAmountPaid = toNumber(purchaseOrder.amountPaid, 0);
		const nextAmountPaid = roundMoney(
			Math.min(currentAmountPaid + paymentAmount, totalCost),
		);
		const paymentStatus =
			nextAmountPaid >= totalCost
				? "PAID"
				: nextAmountPaid > 0
					? "PARTIAL"
					: "UNPAID";

		await tx.$executeRawUnsafe(
			`UPDATE "PurchaseOrder"
			 SET "amountPaid" = ?,
			     "paymentStatus" = ?,
			     updatedAt = CURRENT_TIMESTAMP
			 WHERE id = ?`,
			nextAmountPaid,
			paymentStatus,
			purchaseOrderId,
		);
	});

	const result = await getPurchaseOrders({ page: 1, pageSize: 200 });
	const row = result.rows.find((item) => item.id === purchaseOrderId);
	if (!row) {
		throw new Error("Purchase order paid but could not be loaded.");
	}
	await logDomainAction(prisma, {
		action: "PO_PAID",
		module: "Suppliers",
		entityType: "purchase_order",
		entityId: row.id,
		entityLabel: row.poNumber,
		newValue: row,
		details: `Payment of ${paymentAmount} applied to Purchase order "${row.poNumber}".`,
	});
	return row;
};

export const deletePurchaseOrder = async (id) => {
	const prisma = await getPrismaClient();
	const purchaseOrderId = toPositiveInteger(id, "Purchase order id");
	const [rows, itemRows] = await Promise.all([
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
			 LEFT JOIN "Supplier" s ON s.id = po.supplierId
			 WHERE po.id = ?
			 LIMIT 1`,
			purchaseOrderId,
		),
		prisma.$queryRawUnsafe(
			`SELECT poi.id,
			        poi."purchaseOrderId" as purchaseOrderId,
			        poi."inventoryItemId" as inventoryItemId,
			        poi.quantity,
			        poi."unitCost" as unitCost,
			        poi."sellPrice" as sellPrice,
			        poi."priceChangeReason" as priceChangeReason,
			        poi."priceChangeType" as priceChangeType,
			        ii.name as itemName,
			        ii.sku as itemSku
			 FROM "PurchaseOrderItem" poi
			 LEFT JOIN "InventoryItem" ii ON ii.id = poi."inventoryItemId"
			 WHERE poi."purchaseOrderId" = ?
			 ORDER BY poi.id ASC`,
			purchaseOrderId,
		),
	]);
	const purchaseOrder = toPlain(rows?.[0] || null);
	if (!purchaseOrder) {
		throw new Error("Purchase order not found.");
	}
	const isReceived =
		normalizeText(purchaseOrder.status).toUpperCase() === "RECEIVED";

	const snapshot = {
		id: toNumber(purchaseOrder.id, 0),
		poNumber: purchaseOrder.poNumber,
		supplierId: toNumber(purchaseOrder.supplierId, 0),
		supplierName: purchaseOrder.supplierName || null,
		status: purchaseOrder.status,
		notes: purchaseOrder.notes || null,
		expectedDate: purchaseOrder.expectedDate || null,
		receivedAt: purchaseOrder.receivedAt || null,
		createdAt: purchaseOrder.createdAt,
		updatedAt: purchaseOrder.updatedAt,
		items: toPlain(itemRows || []).map((item) => ({
			id: toNumber(item.id, 0),
			purchaseOrderId: toNumber(item.purchaseOrderId, 0),
			inventoryItemId: toNumber(item.inventoryItemId, 0),
			quantity: toNumber(item.quantity, 0),
			unitCost: roundMoney(item.unitCost),
			sellPrice:
				item.sellPrice === null || item.sellPrice === undefined
					? null
					: roundMoney(item.sellPrice),
			priceChangeReason: item.priceChangeReason || null,
			priceChangeType: item.priceChangeType || null,
			itemName: item.itemName || null,
			itemSku: item.itemSku || null,
		})),
	};

	await prisma.$transaction(async (tx) => {
		if (isReceived) {
			for (const item of snapshot.items) {
				const quantityToRollback = toPositiveInteger(item.quantity, "Quantity");
				const inventoryItemId = toPositiveInteger(
					item.inventoryItemId,
					"Inventory item id",
				);
				const inventoryBefore = await tx.inventoryItem.findFirst({
					where: {
						id: inventoryItemId,
						deletedAt: null,
					},
				});
				if (!inventoryBefore) {
					throw new Error(`Inventory item ${inventoryItemId} not found.`);
				}
				const nextQuantity =
					toNumber(inventoryBefore.quantity, 0) - quantityToRollback;
				if (nextQuantity < 0) {
					throw new Error(
						`Cannot delete delivered purchase order. Item "${inventoryBefore.name}" has insufficient stock to rollback.`,
					);
				}
				const inventoryAfter = await tx.inventoryItem.update({
					where: { id: inventoryItemId },
					data: { quantity: nextQuantity },
				});
				await createStockAdjustment(tx, {
					inventoryItemId,
					delta: -quantityToRollback,
					reason: "RETURN",
					note: `PO deleted (${snapshot.poNumber})`,
				});
				await logDomainAction(tx, {
					action: "STOCK_ADJUSTED",
					module: "Inventory",
					entityType: "product",
					entityId: inventoryAfter.id,
					entityLabel: inventoryAfter.name,
					oldValue: { quantity: inventoryBefore.quantity },
					newValue: {
						quantity: inventoryAfter.quantity,
						delta: -quantityToRollback,
						reason: "RETURN",
						note: `PO deleted (${snapshot.poNumber})`,
					},
					details: `Stock rolled back after deleting purchase order "${snapshot.poNumber}" (${quantityToRollback}).`,
					isSuspicious: Math.abs(quantityToRollback) >= 20,
				});
				await maybeLogLowStockAlert(
					tx,
					inventoryAfter,
					inventoryBefore.quantity,
					nextQuantity,
					`Product "${inventoryAfter.name}" crossed low-stock threshold after deleting purchase order "${snapshot.poNumber}".`,
				);
			}
		}

		await tx.$executeRawUnsafe(
			`DELETE FROM "PurchaseOrderItem" WHERE "purchaseOrderId" = ?`,
			purchaseOrderId,
		);
		await tx.$executeRawUnsafe(
			`DELETE FROM "PurchaseOrder" WHERE id = ?`,
			purchaseOrderId,
		);
	});

	await logDomainAction(prisma, {
		action: "PO_DELETED",
		module: "Suppliers",
		entityType: "purchase_order",
		entityId: snapshot.id,
		entityLabel: snapshot.poNumber,
		oldValue: snapshot,
		newValue: {
			rolledBackInventory: isReceived,
		},
		details: isReceived
			? `Delivered purchase order "${snapshot.poNumber}" deleted and inventory rolled back.`
			: `Purchase order "${snapshot.poNumber}" deleted.`,
		isSuspicious: true,
	});
	return { ok: true };
};

export const importInventoryCsvRecords = async (records = [], options = {}) => {
	const prisma = await getPrismaClient();
	if (!Array.isArray(records) || records.length < 1) {
		return { total: 0, created: 0, updated: 0, skipped: 0, errors: [] };
	}
	const availableCategories = await getInventoryCategoryNames(prisma);
	const defaultInventoryCategory =
		availableCategories[0] || DEFAULT_INVENTORY_CATEGORIES[0];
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
			category: normalizeText(
				record.category || record.Category || defaultInventoryCategory,
			),
			categories: normalizeText(record.categories || record.Categories || ""),
			type: normalizeText(record.type || record.Type || "BOTH").toUpperCase(),
			brand: asNullableText(record.brand || record.Brand),
			model: asNullableText(record.model || record.Model),
			quantity: Math.max(
				0,
				Math.floor(toNumber(record.quantity || record.Qty, 0)),
			),
			minQuantity: Math.max(
				1,
				Math.floor(
					toNumber(
						record.minQuantity || record.MinQty,
						options.defaultMinQuantity || 1,
					),
				),
			),
			costPrice: roundMoney(record.costPrice || record.CostPrice || 0),
			sellPrice: roundMoney(record.sellPrice || record.SellPrice || 0),
			priceChangeReason: "Updated through CSV import",
		};

		try {
			const existing = await prisma.inventoryItem.findUnique({
				where: { sku },
			});
			if (existing && !existing.deletedAt) {
				await updateInventoryItem(existing.id, nextPayload);
				updated += 1;
			} else if (!existing) {
				await createInventoryItem(nextPayload);
				created += 1;
			} else {
				skipped += 1;
				errors.push(
					`Row ${index + 1}: SKU "${sku}" belongs to a deleted product. Restore it first.`,
				);
			}
		} catch (error) {
			skipped += 1;
			errors.push(
				`Row ${index + 1}: ${error instanceof Error ? error.message : "Invalid data."}`,
			);
		}
	}
	const summary = { total: records.length, created, updated, skipped, errors };
	await logDomainAction(prisma, {
		action: "PRODUCT_IMPORTED",
		module: "Inventory",
		entityType: "inventory_import",
		entityLabel: "CSV Import",
		newValue: summary,
		details: `Inventory CSV import completed: ${created} created, ${updated} updated, ${skipped} skipped.`,
		isSuspicious: errors.length > 0,
	});
	return summary;
};

export const exportInventoryCsvRecords = async () => {
	const prisma = await getPrismaClient();
	const rows = await prisma.inventoryItem.findMany({
		where: {
			deletedAt: null,
		},
		orderBy: [{ category: "asc" }, { name: "asc" }],
	});
	const rowsWithCategories = await attachInventoryCategories(prisma, rows);
	return rowsWithCategories.map((row) => ({
		sku: row.sku,
		name: row.name,
		barcode: row.barcode || "",
		category: row.category,
		categories: (row.categories || []).join(" | "),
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
	const balance = await getLoyaltyBalancesByCustomerIds(prisma, [
		parsedCustomerId,
	]);
	return {
		customerId: parsedCustomerId,
		points: balance.get(parsedCustomerId) || 0,
	};
};

export const getRefunds = async (filters = {}, options = {}) => {
	const prisma = await getPrismaClient();
	const { page, pageSize, skip, take } = toPageInput(filters);
	const search = normalizeText(filters.search).toLowerCase();
	const { from, to } = toDateRange(filters);
	const sourceTypeRaw = normalizeText(filters.sourceType).toUpperCase();
	const sourceType =
		sourceTypeRaw === "SALE" || sourceTypeRaw === "REPAIR"
			? sourceTypeRaw
			: null;
	const sortByRaw = normalizeText(filters.sortBy);
	const sortOrder =
		normalizeText(filters.sortOrder).toLowerCase() === "asc" ? "ASC" : "DESC";
	const sortableColumns = {
		createdAt: `rr."createdAt"`,
		amount: `rr."amount"`,
		refundNumber: `rr."refundNumber"`,
		sourceType: `rr."sourceType"`,
	};
	const sortColumn = sortableColumns[sortByRaw] || sortableColumns.createdAt;

	const whereFragments = ["1 = 1"];
	const whereParams = [];
	if (sourceType) {
		whereFragments.push(`rr."sourceType" = ?`);
		whereParams.push(sourceType);
	}
	if (from) {
		whereFragments.push(`datetime(rr."createdAt") >= datetime(?)`);
		whereParams.push(toSqliteLocalTimestamp(from));
	}
	if (to) {
		whereFragments.push(`datetime(rr."createdAt") <= datetime(?)`);
		whereParams.push(toSqliteLocalTimestamp(to));
	}
	if (search) {
		const pattern = `%${search}%`;
		whereFragments.push(
			`(
				LOWER(COALESCE(rr."refundNumber", '')) LIKE ?
				OR LOWER(COALESCE(rr."reason", '')) LIKE ?
				OR LOWER(COALESCE(i."invoiceNumber", '')) LIKE ?
				OR LOWER(COALESCE(s."saleNumber", '')) LIKE ?
				OR LOWER(COALESCE(rj."ticketNumber", '')) LIKE ?
				OR LOWER(COALESCE(c.name, ic.name, rc.name, '')) LIKE ?
				OR LOWER(COALESCE(rr."refundedByName", '')) LIKE ?
			)`,
		);
		whereParams.push(
			pattern,
			pattern,
			pattern,
			pattern,
			pattern,
			pattern,
			pattern,
		);
	}

	if (shouldRestrictInvoicesToCashier(options?.user)) {
		const cashierNames = resolveUserCashierNames(options?.user);
		if (cashierNames.length < 1) {
			return {
				...toListResult([], 0, page, pageSize),
				summary: {
					totalCount: 0,
					totalAmount: 0,
					saleAmount: 0,
					repairAmount: 0,
				},
			};
		}
		whereFragments.push(
			`i."cashierName" IN (${cashierNames.map(() => "?").join(", ")})`,
		);
		whereParams.push(...cashierNames);
	}

	const whereSql = `WHERE ${whereFragments.join(" AND ")}`;
	const baseFromSql = `
		FROM "RefundRecord" rr
		LEFT JOIN "Invoice" i ON i.id = rr."invoiceId"
		LEFT JOIN "Sale" s ON s.id = rr."saleId"
		LEFT JOIN "RepairJob" rj ON rj.id = rr."repairJobId"
		LEFT JOIN "Customer" c ON c.id = rr."customerId"
		LEFT JOIN "Customer" ic ON ic.id = i."customerId"
		LEFT JOIN "Customer" rc ON rc.id = rj."customerId"
	`;

	const [countRows, rows, summaryRows] = await Promise.all([
		prisma.$queryRawUnsafe(
			`SELECT COUNT(*) as total
			 ${baseFromSql}
			 ${whereSql}`,
			...whereParams,
		),
		prisma.$queryRawUnsafe(
			`SELECT rr.id,
			        rr."refundNumber" as refundNumber,
			        rr."sourceType" as sourceType,
			        rr."saleId" as saleId,
			        rr."repairJobId" as repairJobId,
			        rr."invoiceId" as invoiceId,
			        rr."customerId" as customerId,
			        rr."amount" as amount,
			        rr."reason" as reason,
			        rr."paymentMethod" as paymentMethod,
			        rr."oldAmountPaid" as oldAmountPaid,
			        rr."newAmountPaid" as newAmountPaid,
			        rr."oldAmountDue" as oldAmountDue,
			        rr."newAmountDue" as newAmountDue,
			        rr."oldStatus" as oldStatus,
			        rr."newStatus" as newStatus,
			        rr."refundedByUserId" as refundedByUserId,
			        rr."refundedByName" as refundedByName,
			        rr."refundedByRole" as refundedByRole,
			        rr."metadataJson" as metadataJson,
			        rr."createdAt" as createdAt,
			        i."invoiceNumber" as invoiceNumber,
			        s."saleNumber" as saleNumber,
			        rj."ticketNumber" as ticketNumber,
			        COALESCE(c.name, ic.name, rc.name) as customerName,
			        COALESCE(c.phone, ic.phone, rc.phone) as customerPhone
			 ${baseFromSql}
			 ${whereSql}
			 ORDER BY ${sortColumn} ${sortOrder}
			 LIMIT ?
			 OFFSET ?`,
			...whereParams,
			take,
			skip,
		),
		prisma.$queryRawUnsafe(
			`SELECT COUNT(*) as totalCount,
			        COALESCE(SUM(rr."amount"), 0) as totalAmount,
			        COALESCE(SUM(CASE WHEN rr."sourceType" = 'SALE' THEN rr."amount" ELSE 0 END), 0) as saleAmount,
			        COALESCE(SUM(CASE WHEN rr."sourceType" = 'REPAIR' THEN rr."amount" ELSE 0 END), 0) as repairAmount
			 ${baseFromSql}
			 ${whereSql}`,
			...whereParams,
		),
	]);

	const total = toNumber(countRows?.[0]?.total, 0);
	const summaryRow = summaryRows?.[0] || {};
	return {
		...toListResult(
			toPlain(rows).map((row) => mapRefundRecordRow(row)),
			total,
			page,
			pageSize,
		),
		summary: {
			totalCount: toNumber(summaryRow.totalCount, 0),
			totalAmount: toNumber(summaryRow.totalAmount, 0),
			saleAmount: toNumber(summaryRow.saleAmount, 0),
			repairAmount: toNumber(summaryRow.repairAmount, 0),
		},
	};
};

export const getRefundById = async (id, options = {}) => {
	const prisma = await getPrismaClient();
	const refundId = toPositiveInteger(id, "Refund id");
	const whereFragments = [`rr.id = ?`];
	const whereParams = [refundId];

	if (shouldRestrictInvoicesToCashier(options?.user)) {
		const cashierNames = resolveUserCashierNames(options?.user);
		if (cashierNames.length < 1) {
			throw new Error("Refund not found.");
		}
		whereFragments.push(
			`i."cashierName" IN (${cashierNames.map(() => "?").join(", ")})`,
		);
		whereParams.push(...cashierNames);
	}

	const whereSql = `WHERE ${whereFragments.join(" AND ")}`;
	const rows = await prisma.$queryRawUnsafe(
		`SELECT rr.id,
		        rr."refundNumber" as refundNumber,
		        rr."sourceType" as sourceType,
		        rr."saleId" as saleId,
		        rr."repairJobId" as repairJobId,
		        rr."invoiceId" as invoiceId,
		        rr."customerId" as customerId,
		        rr."amount" as amount,
		        rr."reason" as reason,
		        rr."paymentMethod" as paymentMethod,
		        rr."oldAmountPaid" as oldAmountPaid,
		        rr."newAmountPaid" as newAmountPaid,
		        rr."oldAmountDue" as oldAmountDue,
		        rr."newAmountDue" as newAmountDue,
		        rr."oldStatus" as oldStatus,
		        rr."newStatus" as newStatus,
		        rr."refundedByUserId" as refundedByUserId,
		        rr."refundedByName" as refundedByName,
		        rr."refundedByRole" as refundedByRole,
		        rr."metadataJson" as metadataJson,
		        rr."createdAt" as createdAt,
		        i."invoiceNumber" as invoiceNumber,
		        s."saleNumber" as saleNumber,
		        rj."ticketNumber" as ticketNumber,
		        COALESCE(c.name, ic.name, rc.name) as customerName,
		        COALESCE(c.phone, ic.phone, rc.phone) as customerPhone
		 FROM "RefundRecord" rr
		 LEFT JOIN "Invoice" i ON i.id = rr."invoiceId"
		 LEFT JOIN "Sale" s ON s.id = rr."saleId"
		 LEFT JOIN "RepairJob" rj ON rj.id = rr."repairJobId"
		 LEFT JOIN "Customer" c ON c.id = rr."customerId"
		 LEFT JOIN "Customer" ic ON ic.id = i."customerId"
		 LEFT JOIN "Customer" rc ON rc.id = rj."customerId"
		 ${whereSql}
		 LIMIT 1`,
		...whereParams,
	);
	const row = rows?.[0];
	if (!row) {
		throw new Error("Refund not found.");
	}
	return mapRefundRecordRow(toPlain(row));
};

export const getInvoices = async (filters = {}, options = {}) => {
	const prisma = await getPrismaClient();
	const { page, pageSize, skip, take } = toPageInput(filters);
	const search = normalizeText(filters.search);
	const invoiceNumberSearch = normalizeText(filters.invoiceNumber);
	const customerNameSearch = normalizeText(filters.customerName);
	const { from, to } = toDateRange(filters);
	const cashierScopeWhere = buildInvoiceCashierScopeWhere(options?.user);
	const saleRelationFilter = {
		...(filters.paymentMethod
			? { paymentMethod: normalizePaymentMethod(filters.paymentMethod) }
			: {}),
		...(filters.refundedOnly
			? {
					returns: {
						some: {},
					},
				}
			: {}),
	};
	const where = withNotDeletedWhere({
		...(cashierScopeWhere || {}),
		...(search
			? {
					OR: [
						{ invoiceNumber: { contains: search } },
						{ customer: { name: { contains: search } } },
					],
				}
			: {}),
		...(invoiceNumberSearch
			? { invoiceNumber: { contains: invoiceNumberSearch } }
			: {}),
		...(customerNameSearch
			? { customer: { name: { contains: customerNameSearch } } }
			: {}),
		...(filters.status ? { status: filters.status } : {}),
		...(filters.type === "repair"
			? { repairJobId: { not: null } }
			: filters.type === "sale"
				? { saleId: { not: null } }
				: {}),
		...(Object.keys(saleRelationFilter).length > 0
			? {
					sale: {
						is: saleRelationFilter,
					},
				}
			: {}),
		...(filters.dueOnly ? { amountDue: { gt: 0 } } : {}),
		...(from || to
			? {
					createdAt: {
						...(from ? { gte: from } : {}),
						...(to ? { lte: to } : {}),
					},
				}
			: {}),
	});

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
	await attachRepairServicesToInvoices(prisma, rows);
	return toListResult(rows, total, page, pageSize);
};

export const getInvoiceById = async (id, options = {}) => {
	const prisma = await getPrismaClient();
	const invoiceId = toPositiveInteger(id, "Invoice id");
	const cashierScopeWhere = buildInvoiceCashierScopeWhere(options?.user);
	const invoice = await prisma.invoice.findFirst({
		where: {
			id: invoiceId,
			deletedAt: null,
			...(cashierScopeWhere || {}),
		},
		include: withInvoiceIncludes,
	});
	if (!invoice) {
		throw new Error("Invoice not found.");
	}
	await attachRepairServicesToInvoices(prisma, invoice);
	return toPlain(invoice);
};

export const getInvoicePdfData = async (id, options = {}) =>
	getInvoiceById(id, options);

export const getRepairTicketData = async (id) => getRepairById(id);

export const createInvoice = async (payload) => {
	const prisma = await getPrismaClient();
	const invoice = await prisma.$transaction(async (tx) => {
		const created = await createRepairInvoiceOnDemand(tx, payload);
		await syncLinkedDebtForInvoice(tx, created, created.paidAt || new Date());
		return created;
	});
	await logDomainAction(prisma, {
		action: "SETTINGS_CHANGED",
		module: "Invoices",
		entityType: "invoice",
		entityId: invoice.id,
		entityLabel: invoice.invoiceNumber,
		newValue: toPlain(invoice),
		details: `Invoice "${invoice.invoiceNumber}" created/linked.`,
	});
	return toPlain(invoice);
};

export const updateInvoice = async (id, payload, options = {}) => {
	const prisma = await getPrismaClient();
	const invoiceId = toPositiveInteger(id, "Invoice id");
	const cashierScopeWhere = buildInvoiceCashierScopeWhere(options?.user);
	const existingInvoice = await prisma.invoice.findFirst({
		where: {
			id: invoiceId,
			deletedAt: null,
			...(cashierScopeWhere || {}),
		},
		include: withInvoiceIncludes,
	});
	if (!existingInvoice) {
		throw new Error("Invoice not found.");
	}

	if (
		payload.status !== undefined &&
		!APP_ENUMS.invoiceStatus.includes(payload.status)
	) {
		throw new Error("Invalid invoice status.");
	}

	const invoice = await prisma.$transaction(async (tx) => {
		const existingInvoice = await tx.invoice.findFirst({
			where: {
				id: invoiceId,
				deletedAt: null,
			},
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
		const changesInvoiceTotal =
			payload.subtotal !== undefined ||
			payload.taxRate !== undefined ||
			payload.discountAmount !== undefined;
		if (
			changesInvoiceTotal &&
			toNumber(existingInvoice.amountPaid, 0) > 0.0001
		) {
			throw new Error("Cannot change invoice total after payments exist.");
		}

		let amountPaid =
			payload.amountPaid !== undefined
				? Math.max(0, toNumber(payload.amountPaid, 0))
				: toNumber(existingInvoice.amountPaid, 0);
		if (
			payload.amountPaid !== undefined &&
			amountPaid + 0.0001 < toNumber(existingInvoice.amountPaid, 0)
		) {
			throw new Error("Cannot reduce invoice paid amount after payments exist.");
		}
		if (amountPaid > total + 0.0001) {
			throw new Error("Payment amount exceeds invoice total.");
		}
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
		const previousAmountPaid = toNumber(existingInvoice.amountPaid, 0);
		const paidAtInput =
			payload.paidAt !== undefined ? asNullableDate(payload.paidAt) : undefined;
		const hasNewPayment = amountPaid > previousAmountPaid + 0.0001;
		const nextPaidAt =
			status === "PAID"
				? paidAtInput || existingInvoice.paidAt || new Date()
				: status === "PARTIAL" && amountPaid > 0
					? paidAtInput ||
						(hasNewPayment
							? new Date()
							: existingInvoice.paidAt || existingInvoice.createdAt)
					: null;

		const updatedInvoice = await tx.invoice.update({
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
				paidAt: nextPaidAt,
				notes:
					payload.notes !== undefined
						? asNullableText(payload.notes)
						: existingInvoice.notes,
			},
			include: withInvoiceIncludes,
		});
		if (updatedInvoice.saleId) {
			await tx.sale.update({
				where: { id: updatedInvoice.saleId },
				data: {
					paidAt:
						updatedInvoice.status === "PAID"
							? updatedInvoice.paidAt || new Date()
							: existingInvoice.paidAt || updatedInvoice.paidAt || new Date(),
				},
			});
		}
		await recordInvoicePaymentDelta(
			tx,
			existingInvoice,
			updatedInvoice,
			nextPaidAt || new Date(),
			payload.paymentMethod || updatedInvoice.sale?.paymentMethod || "CASH",
		);
		await syncLinkedDebtForInvoice(
			tx,
			updatedInvoice,
			nextPaidAt || new Date(),
		);
		return updatedInvoice;
	});
	await logDomainAction(prisma, {
		action: "SETTINGS_CHANGED",
		module: "Invoices",
		entityType: "invoice",
		entityId: invoice.id,
		entityLabel: invoice.invoiceNumber,
		oldValue: toPlain(existingInvoice),
		newValue: toPlain(invoice),
		details: `Invoice "${invoice.invoiceNumber}" updated.`,
	});

	return toPlain(invoice);
};

export const updateInvoiceStatus = async (id, status, options = {}) => {
	const prisma = await getPrismaClient();
	const invoiceId = toPositiveInteger(id, "Invoice id");
	if (!APP_ENUMS.invoiceStatus.includes(status)) {
		throw new Error("Invalid invoice status.");
	}
	const cashierScopeWhere = buildInvoiceCashierScopeWhere(options?.user);
	const existingInvoice = await prisma.invoice.findFirst({
		where: {
			id: invoiceId,
			deletedAt: null,
			...(cashierScopeWhere || {}),
		},
	});
	if (!existingInvoice) {
		throw new Error("Invoice not found.");
	}
	if (status === "VOID" && existingInvoice.saleId) {
		throw new Error(
			"لا يمكن إلغاء فاتورة بيع من حالة الفاتورة مباشرة. استخدم إلغاء/مرتجع البيع حتى يتم تحديث المخزون والديون والتقارير معاً.",
		);
	}

	const total = toNumber(existingInvoice.total, 0);
	const nextInvoice = await prisma.$transaction(async (tx) => {
		const current = await tx.invoice.findUnique({
			where: { id: invoiceId },
			include: withInvoiceIncludes,
		});
		if (!current) {
			throw new Error("Invoice not found.");
		}
		const updated = await tx.invoice.update({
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
		if (updated.saleId) {
			await tx.sale.update({
				where: { id: updated.saleId },
				data: {
					paidAt:
						updated.status === "PAID"
							? updated.paidAt || new Date()
							: existingInvoice.paidAt || updated.paidAt || new Date(),
				},
			});
		}
		await recordInvoicePaymentDelta(
			tx,
			current,
			updated,
			updated.paidAt || new Date(),
			updated.sale?.paymentMethod || "CASH",
		);
		await syncLinkedDebtForInvoice(tx, updated, updated.paidAt || new Date());
		return updated;
	});
	await logDomainAction(prisma, {
		action: "SETTINGS_CHANGED",
		module: "Invoices",
		entityType: "invoice",
		entityId: nextInvoice.id,
		entityLabel: nextInvoice.invoiceNumber,
		oldValue: toPlain(existingInvoice),
		newValue: toPlain(nextInvoice),
		details: `Invoice status changed to ${status}.`,
	});

	return toPlain(nextInvoice);
};

export const refundRepairPayment = async (id, payload = {}) => {
	const prisma = await getPrismaClient();
	const repairId = toPositiveInteger(id, "Repair job id");
	const reason = asNullableText(payload.reason);
	const pinConfirmed = await ensureRefundPinConfirmation(prisma, payload.pin);
	let refundAmount = 0;
	let returnedRevenue = 0;
	let returnedPartsCost = 0;
	let returnedPartsSales = 0;
	let returnedServiceRevenue = 0;
	let returnedServiceCost = 0;
	let returnedLaborAmount = 0;
	let previousInvoiceSnapshot = null;
	let nextInvoiceSnapshot = null;
	let previousRepairStatus = null;
	let nextRepairStatus = null;

	const repair = await prisma.$transaction(async (tx) => {
		const existingRepair = await tx.repairJob.findFirst({
			where: {
				id: repairId,
				deletedAt: null,
			},
			include: {
				invoice: true,
				parts: {
					include: {
						inventoryItem: true,
					},
				},
			},
		});
		if (!existingRepair) {
			throw new Error("Repair job not found.");
		}
		if (!existingRepair.invoice || existingRepair.invoice.deletedAt) {
			throw new Error("Repair invoice not found.");
		}
		previousRepairStatus = existingRepair.status;
		nextRepairStatus = existingRepair.status;

		const invoice = existingRepair.invoice;
		if (invoice.status === "VOID") {
			throw new Error("Cannot refund a void invoice.");
		}
		const currentAmountPaid = Math.max(0, toNumber(invoice.amountPaid, 0));

		const hasAmountInPayload =
			payload.amount !== undefined &&
			payload.amount !== null &&
			`${payload.amount}`.trim() !== "";
		const requestedRefundAmount = hasAmountInPayload
			? toNumber(payload.amount, Number.NaN)
			: currentAmountPaid;
		const explicitPartRequests = Array.isArray(payload.parts)
			? payload.parts
			: [];
		const hasExplicitLaborAmount =
			payload.laborAmount !== undefined &&
			payload.laborAmount !== null &&
			`${payload.laborAmount}`.trim() !== "";
		const requestedLaborAmount = hasExplicitLaborAmount
			? toNumber(payload.laborAmount, Number.NaN)
			: null;
		const isFullReturnRequest =
			payload.fullReturn === true ||
			(explicitPartRequests.length < 1 &&
				!hasExplicitLaborAmount &&
				currentAmountPaid > 0 &&
				Math.abs(requestedRefundAmount - currentAmountPaid) < 0.0001);
		const hasAccountingReturnRequest =
			isFullReturnRequest ||
			explicitPartRequests.length > 0 ||
			hasExplicitLaborAmount;

		if (
			!Number.isFinite(requestedRefundAmount) ||
			(requestedRefundAmount <= 0 && !hasAccountingReturnRequest)
		) {
			throw new Error("Refund amount must be greater than zero.");
		}
		if (requestedRefundAmount > currentAmountPaid + 0.0001) {
			throw new Error("Refund amount cannot exceed amount paid.");
		}
		if (currentAmountPaid <= 0 && !hasAccountingReturnRequest) {
			throw new Error("No paid amount is available to refund.");
		}

		const returnedQuantityRows = await tx.$queryRawUnsafe(
			`SELECT "repairJobPartId" as repairJobPartId,
			        COALESCE(SUM(quantity), 0) as returnedQuantity
			 FROM "RepairPartReturn"
			 WHERE "repairJobId" = ?
			 GROUP BY "repairJobPartId"`,
			existingRepair.id,
		);
		const returnedQuantityByPartId = new Map(
			(returnedQuantityRows || []).map((row) => [
				toNumber(row.repairJobPartId, 0),
				toNumber(row.returnedQuantity, 0),
			]),
		);
		const previousReturnRows = await tx.$queryRawUnsafe(
			`SELECT COALESCE(SUM("returnedRevenue"), 0) as returnedRevenue,
			        COALESCE(SUM("returnedPartsSales"), 0) as returnedPartsSales,
			        COALESCE(SUM("returnedPartsCost"), 0) as returnedPartsCost,
			        COALESCE(SUM("returnedServiceRevenue"), 0) as returnedServiceRevenue,
			        COALESCE(SUM("returnedServiceCost"), 0) as returnedServiceCost,
			        COALESCE(SUM("returnedLaborAmount"), 0) as returnedLaborAmount,
			        COALESCE(SUM(CASE WHEN "returnType" = 'FULL' THEN 1 ELSE 0 END), 0) as fullReturns
			 FROM "RepairReturn"
			 WHERE "repairJobId" = ?`,
			existingRepair.id,
		);
		const previousReturns = previousReturnRows?.[0] || {};
		if (toNumber(previousReturns.fullReturns, 0) > 0) {
			throw new Error("Cannot refund a repair invoice that was already fully returned.");
		}

		const total = Math.max(0, toNumber(invoice.total, 0));
		const originalPartsSales = roundMoney(
			(existingRepair.parts || []).reduce(
				(sum, part) =>
					sum +
					toNumber(part.quantity, 0) * Math.max(0, toNumber(part.unitCost, 0)),
				0,
			),
		);
		const serviceTotals = sumRepairServices(
			(await getRepairServicesForRepairIds(tx, [existingRepair.id])).get(
				existingRepair.id,
			) || [],
		);
		const originalServiceRevenue = serviceTotals.serviceRevenue;
		const originalServiceCost = serviceTotals.serviceCost;
		const originalLaborAmount = roundMoney(
			Math.max(0, total - originalPartsSales - originalServiceRevenue),
		);
		const remainingRevenueBeforeReturn = roundMoney(
			Math.max(0, total - toNumber(previousReturns.returnedRevenue, 0)),
		);
		const remainingServiceRevenueBeforeReturn = roundMoney(
			Math.max(
				0,
				originalServiceRevenue -
					toNumber(previousReturns.returnedServiceRevenue, 0),
			),
		);
		const remainingLaborBeforeReturn = roundMoney(
			Math.max(
				0,
				originalLaborAmount - toNumber(previousReturns.returnedLaborAmount, 0),
			),
		);

		const partsToReturn = [];
		if (isFullReturnRequest) {
			for (const part of existingRepair.parts || []) {
				const usedQuantity = toPositiveInteger(part.quantity, "Part quantity");
				const alreadyReturned = returnedQuantityByPartId.get(part.id) || 0;
				const availableQuantity = Math.max(0, usedQuantity - alreadyReturned);
				if (availableQuantity > 0) {
					partsToReturn.push({ part, quantity: availableQuantity });
				}
			}
		} else {
			for (const request of explicitPartRequests) {
				const repairJobPartId = toPositiveInteger(
					request.repairJobPartId || request.id,
					"Repair part id",
				);
				const quantity = toPositiveInteger(request.quantity, "Return quantity");
				const part = (existingRepair.parts || []).find(
					(candidate) => toNumber(candidate.id, 0) === repairJobPartId,
				);
				if (!part) {
					throw new Error("validation.repairPartNotFound");
				}
				const alreadyReturned = returnedQuantityByPartId.get(part.id) || 0;
				const availableQuantity = Math.max(
					0,
					toNumber(part.quantity, 0) - alreadyReturned,
				);
				if (quantity > availableQuantity) {
					throw new Error("Repair return quantity exceeds the quantity used.");
				}
				partsToReturn.push({ part, quantity });
			}
		}

		returnedPartsSales = roundMoney(
			partsToReturn.reduce(
				(sum, entry) =>
					sum + entry.quantity * Math.max(0, toNumber(entry.part.unitCost, 0)),
				0,
			),
		);
		returnedPartsCost = roundMoney(
			partsToReturn.reduce(
				(sum, entry) =>
					sum +
					entry.quantity * Math.max(0, toNumber(entry.part.inventoryCost, 0)),
				0,
			),
		);
		const requestedNonPartReturn = roundMoney(
			isFullReturnRequest
				? remainingServiceRevenueBeforeReturn + remainingLaborBeforeReturn
				: hasExplicitLaborAmount
					? Math.min(
							Math.max(0, requestedLaborAmount || 0),
							remainingServiceRevenueBeforeReturn + remainingLaborBeforeReturn,
						)
					: explicitPartRequests.length > 0
						? 0
						: Math.min(
								Math.max(0, requestedRefundAmount),
								remainingServiceRevenueBeforeReturn + remainingLaborBeforeReturn,
							),
		);
		if (isFullReturnRequest) {
			returnedServiceRevenue = remainingServiceRevenueBeforeReturn;
			returnedLaborAmount = remainingLaborBeforeReturn;
		} else {
			const remainingNonPart = roundMoney(
				remainingServiceRevenueBeforeReturn + remainingLaborBeforeReturn,
			);
			const serviceRatio =
				remainingNonPart > 0
					? remainingServiceRevenueBeforeReturn / remainingNonPart
					: 0;
			returnedServiceRevenue = roundMoney(requestedNonPartReturn * serviceRatio);
			returnedLaborAmount = roundMoney(
				Math.max(0, requestedNonPartReturn - returnedServiceRevenue),
			);
		}
		returnedServiceCost = roundMoney(
			originalServiceRevenue > 0
				? originalServiceCost * Math.min(1, returnedServiceRevenue / originalServiceRevenue)
				: 0,
		);
		returnedRevenue = roundMoney(
			Math.min(
				remainingRevenueBeforeReturn,
				isFullReturnRequest
					? remainingRevenueBeforeReturn
					: returnedPartsSales + returnedServiceRevenue + returnedLaborAmount,
			),
		);
		if (returnedRevenue <= 0 && partsToReturn.length < 1) {
			throw new Error("Refund amount must be greater than zero.");
		}

		refundAmount = roundMoney(Math.min(requestedRefundAmount, currentAmountPaid));
		const nextTotal = roundMoney(Math.max(0, total - returnedRevenue));
		const rawNextAmountPaid = roundMoney(
			Math.max(0, currentAmountPaid - refundAmount),
		);
		const customerCreditAmount = roundMoney(
			Math.max(0, rawNextAmountPaid - nextTotal),
		);
		const nextAmountPaid = roundMoney(Math.min(rawNextAmountPaid, nextTotal));
		const nextAmountDue = roundMoney(Math.max(0, nextTotal - nextAmountPaid));
		const isFullRefund = nextTotal <= 0.0001 || isFullReturnRequest;
		const nextStatus = isFullRefund
			? "VOID"
			: nextAmountDue <= 0
				? "PAID"
				: nextAmountPaid > 0
					? "PARTIAL"
					: "SENT";
		const nextPaidAt =
			nextStatus === "PAID"
				? invoice.paidAt || new Date()
				: nextStatus === "PARTIAL"
					? invoice.paidAt || new Date()
					: null;
		const refundNote = reason
			? `Refund ${refundAmount.toFixed(2)} (${reason})`
			: `Refund ${refundAmount.toFixed(2)}`;
		const nextNotes = [invoice.notes, refundNote].filter(Boolean).join("\n");

		previousInvoiceSnapshot = {
			invoiceId: invoice.id,
			invoiceNumber: invoice.invoiceNumber,
			repairStatus: existingRepair.status,
			status: invoice.status,
			total: toNumber(invoice.total, 0),
			amountPaid: currentAmountPaid,
			amountDue: toNumber(invoice.amountDue, 0),
		};
		const updatedInvoice = await tx.invoice.update({
			where: { id: invoice.id },
			data: {
				subtotal: nextStatus === "VOID" ? invoice.subtotal : nextTotal,
				taxAmount: nextStatus === "VOID" ? invoice.taxAmount : 0,
				discountAmount:
					nextStatus === "VOID" ? invoice.discountAmount : 0,
				total: nextStatus === "VOID" ? invoice.total : nextTotal,
				status: nextStatus,
				amountPaid: nextAmountPaid,
				amountDue: nextStatus === "VOID" ? 0 : nextAmountDue,
				paidAt: nextPaidAt,
				notes: nextNotes,
			},
		});
		nextInvoiceSnapshot = {
			invoiceId: updatedInvoice.id,
			invoiceNumber: updatedInvoice.invoiceNumber,
			repairStatus: nextRepairStatus,
			status: updatedInvoice.status,
			total: toNumber(updatedInvoice.total, 0),
			amountPaid: toNumber(updatedInvoice.amountPaid, 0),
			amountDue: toNumber(updatedInvoice.amountDue, 0),
			refundAmount,
			returnedRevenue,
			returnedPartsSales,
			returnedPartsCost,
			returnedServiceRevenue,
			returnedServiceCost,
			returnedLaborAmount,
			customerCreditAmount,
			reason,
		};
		const refundRecord = await createRefundRecord(tx, {
			sourceType: "REPAIR",
			repairJobId: existingRepair.id,
			invoiceId: updatedInvoice.id,
			customerId: existingRepair.customerId,
			amount: refundAmount,
			reason: reason || "Repair return",
			paymentMethod: null,
			oldAmountPaid: previousInvoiceSnapshot.amountPaid,
			newAmountPaid: nextInvoiceSnapshot.amountPaid,
			oldAmountDue: previousInvoiceSnapshot.amountDue,
			newAmountDue: nextInvoiceSnapshot.amountDue,
			oldStatus: previousInvoiceSnapshot.status,
			newStatus: nextInvoiceSnapshot.status,
			metadata: {
				ticketNumber: existingRepair.ticketNumber,
				invoiceNumber: updatedInvoice.invoiceNumber,
				returnType: isFullRefund ? "FULL" : "PARTIAL",
				cashRefundAmount: refundAmount,
				returnedRevenue,
				returnedPartsSales,
				returnedPartsCost,
				returnedServiceRevenue,
				returnedServiceCost,
				returnedLaborAmount,
				customerCreditAmount,
			},
		});
		await tx.$executeRawUnsafe(
			`INSERT INTO "RepairReturn"
			 ("repairJobId", "invoiceId", "refundRecordId", "returnType",
			  "cashRefundAmount", "returnedRevenue", "returnedPartsSales",
			  "returnedPartsCost", "returnedServiceRevenue", "returnedServiceCost",
			  "returnedLaborAmount", "reason")
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
			existingRepair.id,
			updatedInvoice.id,
			refundRecord.id || null,
			isFullRefund ? "FULL" : "PARTIAL",
			refundAmount,
			returnedRevenue,
			returnedPartsSales,
			returnedPartsCost,
			returnedServiceRevenue,
			returnedServiceCost,
			returnedLaborAmount,
			reason || null,
		);
		const repairReturnRows = await tx.$queryRawUnsafe(
			`SELECT last_insert_rowid() as id`,
		);
		const repairReturnId = toPositiveInteger(
			repairReturnRows?.[0]?.id,
			"Repair return id",
		);
		for (const entry of partsToReturn) {
			const partInventoryItemId = toNumber(entry.part.inventoryItemId, 0);
			await tx.$executeRawUnsafe(
				`INSERT INTO "RepairPartReturn"
				 ("repairReturnId", "repairJobPartId", "repairJobId", "invoiceId",
				  "inventoryItemId", "quantity", "unitSalePrice", "unitInventoryCost")
				 VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
				repairReturnId,
				entry.part.id,
				existingRepair.id,
				updatedInvoice.id,
				partInventoryItemId > 0 ? partInventoryItemId : null,
				entry.quantity,
				roundMoney(Math.max(0, toNumber(entry.part.unitCost, 0))),
				roundMoney(Math.max(0, toNumber(entry.part.inventoryCost, 0))),
			);
			if (partInventoryItemId > 0) {
				await tx.inventoryItem.update({
					where: { id: partInventoryItemId },
					data: {
						quantity: {
							increment: entry.quantity,
						},
					},
				});
				await createStockAdjustment(tx, {
					inventoryItemId: partInventoryItemId,
					delta: entry.quantity,
					reason: "RETURN",
					note: `repair_return | مرتجع صيانة | invoice ${updatedInvoice.invoiceNumber} | ticket ${existingRepair.ticketNumber} | qty ${entry.quantity} | unit cost ${roundMoney(Math.max(0, toNumber(entry.part.inventoryCost, 0)))}`,
					relatedRepairJobId: existingRepair.id,
				});
			}
		}
		if (nextStatus === "VOID" && existingRepair.status !== "CANCELLED") {
			await tx.repairJob.update({
				where: { id: existingRepair.id },
				data: { status: "CANCELLED" },
			});
			await tx.repairStatusHistory.create({
				data: {
					repairJobId: existingRepair.id,
					fromStatus: existingRepair.status,
					toStatus: "CANCELLED",
					note: "Refund completed and invoice voided.",
				},
			});
			nextRepairStatus = "CANCELLED";
			nextInvoiceSnapshot.repairStatus = nextRepairStatus;
		}
		if (nextStatus === "VOID") {
			await settleInvoiceLinkedDebts(tx, updatedInvoice.id, "repair return");
		} else {
			await tx.$executeRawUnsafe(
				`UPDATE "Debt"
				 SET "remaining_amount" = ?,
				     "status" = ?,
				     "paid_at" = NULL,
				     "updated_at" = CURRENT_TIMESTAMP,
				     "notes" = COALESCE("notes", '') || ?
				 WHERE "debt_type" = 'OWED_TO_ME'
				   AND "status" NOT IN ('PAID', 'CANCELLED')
				   AND "notes" LIKE ?`,
				Math.max(0, nextAmountDue),
				nextAmountDue > 0 ? (nextAmountPaid > 0 ? "PARTIAL" : "OPEN") : "PAID",
				`\n[Adjusted by repair return for invoice ${updatedInvoice.id}]`,
				`%AUTO_DEBT|invoiceId=${updatedInvoice.id}%`,
			);
		}

		return tx.repairJob.findFirst({
			where: {
				id: repairId,
				deletedAt: null,
			},
			include: withRepairIncludes,
		});
	});
	if (!repair) {
		throw new Error("Repair job not found.");
	}

	await logDomainAction(prisma, {
		action: "REFUND_ISSUED",
		module: "Repairs",
		entityType: "repair_job",
		entityId: repair.id,
		entityLabel: repair.ticketNumber,
		oldValue: previousInvoiceSnapshot,
		newValue: nextInvoiceSnapshot,
		details: reason
			? `Repair refund issued for "${repair.ticketNumber}": ${refundAmount.toFixed(2)} (${reason}). ${nextRepairStatus !== previousRepairStatus ? `Repair status ${previousRepairStatus || "-"} -> ${nextRepairStatus}. ` : ""}${pinConfirmed ? "PIN confirmed." : "No PIN confirmation."}`
			: `Repair refund issued for "${repair.ticketNumber}": ${refundAmount.toFixed(2)}. ${nextRepairStatus !== previousRepairStatus ? `Repair status ${previousRepairStatus || "-"} -> ${nextRepairStatus}. ` : ""}${pinConfirmed ? "PIN confirmed." : "No PIN confirmation."}`,
	});

	return toPlain({
		...repair,
		hasPasswordPin: Boolean(repair.passwordPin),
		passwordPin: null,
	});
};

export const deleteInvoice = async (id) => {
	const prisma = await getPrismaClient();
	const invoiceId = toPositiveInteger(id, "Invoice id");
	const existing = await prisma.invoice.findFirst({
		where: {
			id: invoiceId,
			deletedAt: null,
		},
	});
	if (!existing) {
		throw new Error("Invoice not found.");
	}
	if (existing.saleId) {
		throw new Error(
			"لا يمكن حذف فاتورة بيع مباشرة. استخدم إلغاء/مرتجع البيع حتى يتم تحديث المخزون والديون والتقارير معاً.",
		);
	}

	const invoice = await prisma.$transaction(async (tx) => {
		if (existing.saleId) {
			const sale = await tx.sale.findUnique({
				where: { id: toPositiveInteger(existing.saleId, "Sale id") },
			});
			if (sale) {
				await tx.sale.update({
					where: { id: sale.id },
					data: {
						status: "VOIDED",
						totalAmount: 0,
						discountAmount: 0,
						taxAmount: 0,
						finalAmount: 0,
						receivedAmount: 0,
						changeDue: 0,
						notes: [sale.notes, "INVOICE_DELETED"].filter(Boolean).join("\n"),
					},
				});
			}
		}

		return tx.invoice.update({
			where: { id: invoiceId },
			data: {
				status: "VOID",
				amountPaid: 0,
				amountDue: 0,
				paidAt: null,
				deletedAt: new Date(),
			},
		});
	});
	await logDomainAction(prisma, {
		action: "SETTINGS_CHANGED",
		module: "Invoices",
		entityType: "invoice",
		entityId: invoice.id,
		entityLabel: invoice.invoiceNumber,
		oldValue: toPlain(existing),
		newValue: toPlain(invoice),
		details: `Invoice "${invoice.invoiceNumber}" soft deleted.`,
		isSuspicious: true,
	});
	return { ok: true };
};

export const getExpenses = async (filters = {}) => {
	const prisma = await getPrismaClient();
	const { page, pageSize, skip, take } = toPageInput(filters);
	const search = normalizeText(filters.search);
	const { from, to } = toDateRange(filters);
	const params = [];
	const whereParts = [`e."deletedAt" IS NULL`];
	if (search) {
		whereParts.push(
			`(LOWER(COALESCE(e."description", '')) LIKE ? OR LOWER(COALESCE(e."notes", '')) LIKE ?)`,
		);
		params.push(`%${search.toLowerCase()}%`, `%${search.toLowerCase()}%`);
	}
	if (normalizeText(filters.category)) {
		whereParts.push(`TRIM(COALESCE(e."category", '')) = ?`);
		params.push(normalizeText(filters.category));
	}
	if (from) {
		whereParts.push(`e."paidAt" >= ?`);
		params.push(from.toISOString());
	}
	if (to) {
		whereParts.push(`e."paidAt" <= ?`);
		params.push(to.toISOString());
	}
	const whereSql = `WHERE ${whereParts.join(" AND ")}`;
	const expenseSortColumns = {
		paidAt: `e."paidAt"`,
		amount: `e."amount"`,
		createdAt: `e."createdAt"`,
	};
	const sortBy = normalizeText(filters.sortBy);
	const sortColumn = expenseSortColumns[sortBy] || expenseSortColumns.paidAt;
	const sortOrder =
		normalizeText(filters.sortOrder).toLowerCase() === "asc" ? "ASC" : "DESC";
	const [countRows, summaryRows, categoryRows, rows] = await Promise.all([
		prisma.$queryRawUnsafe(
			`SELECT COUNT(*) as total
			 FROM "Expense" e
			 ${whereSql};`,
			...params,
		),
		prisma.$queryRawUnsafe(
			`SELECT
				 COALESCE(SUM(e."amount"), 0) as totalAmount,
				 COUNT(*) as totalCount,
				 COALESCE(AVG(e."amount"), 0) as averageAmount
			 FROM "Expense" e
			 ${whereSql};`,
			...params,
		),
		prisma.$queryRawUnsafe(
			`SELECT
				 TRIM(COALESCE(e."category", 'OTHER')) as category,
				 COALESCE(SUM(e."amount"), 0) as total,
				 COUNT(*) as count
			 FROM "Expense" e
			 ${whereSql}
			 GROUP BY TRIM(COALESCE(e."category", 'OTHER'))
			 ORDER BY total DESC;`,
			...params,
		),
		prisma.$queryRawUnsafe(
			`SELECT
				 e.id,
				 e."description",
				 e."amount",
				 e."category",
				 e."paidAt",
				 e."notes",
				 e."receiptPath",
				 e."createdAt",
				 e."updatedAt"
			 FROM "Expense" e
			 ${whereSql}
			 ORDER BY ${sortColumn} ${sortOrder}
			 LIMIT ? OFFSET ?;`,
			...params,
			take,
			skip,
		),
	]);
	const mappedRows = toPlain(rows || []).map((row) => ({
		id: toNumber(row.id, 0),
		description: normalizeText(row.description),
		amount: toNumber(row.amount, 0),
		category: normalizeText(row.category),
		paidAt: row.paidAt,
		notes: row.notes ?? null,
		receiptPath: row.receiptPath ?? null,
		createdAt: row.createdAt,
		updatedAt: row.updatedAt,
	}));
	const summaryBase = summaryRows?.[0] || {};
	const totalAmount = roundMoney(toNumber(summaryBase.totalAmount, 0));
	const categories = toPlain(categoryRows || []).map((row) => {
		const total = roundMoney(toNumber(row.total, 0));
		return {
			category: normalizeText(row.category) || "OTHER",
			total,
			count: toNumber(row.count, 0),
			percent: totalAmount > 0 ? roundMoney((total / totalAmount) * 100) : 0,
		};
	});
	const result = toListResult(
		mappedRows,
		toNumber(countRows?.[0]?.total, 0),
		page,
		pageSize,
	);
	return {
		...result,
		summary: {
			totalAmount,
			totalCount: toNumber(summaryBase.totalCount, 0),
			averageAmount: roundMoney(toNumber(summaryBase.averageAmount, 0)),
			topCategory: categories[0] || null,
			categories,
		},
	};
};

export const createExpense = async (payload) => {
	const prisma = await getPrismaClient();
	const description = normalizeText(payload.description);
	if (!description) {
		throw new Error("Expense description is required.");
	}
	const category = await resolveExpenseCategoryForWrite(
		prisma,
		payload.category,
		{
			fallbackToDefault: true,
		},
	);
	const amount = toNumber(payload.amount, 0);
	if (amount <= 0) {
		throw new Error("Amount must be greater than zero.");
	}
	const paidAt = asNullableDate(payload.paidAt) || new Date();
	const notes = asNullableText(payload.notes);
	const receiptPath = await persistExpenseReceiptImage(payload.receiptPath);
	const expense = await prisma.$transaction(async (tx) => {
		await tx.$executeRawUnsafe(
			`INSERT INTO "Expense"
			 ("description", "amount", "category", "paidAt", "notes", "receiptPath", "createdAt", "updatedAt")
			 VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);`,
			description,
			amount,
			category,
			paidAt.toISOString(),
			notes,
			receiptPath,
		);
		const idRows = await tx.$queryRawUnsafe(
			`SELECT last_insert_rowid() as id;`,
		);
		const insertedId = toNumber(idRows?.[0]?.id, 0);
		const insertedRows = await tx.$queryRawUnsafe(
			`SELECT
				 id,
				 "description",
				 "amount",
				 "category",
				 "paidAt",
				 "notes",
				 "receiptPath",
				 "createdAt",
				 "updatedAt"
			 FROM "Expense"
			 WHERE id = ?
			 LIMIT 1;`,
			insertedId,
		);
		return toPlain(insertedRows?.[0] || null);
	});
	if (!expense) {
		throw new Error("Failed to create expense.");
	}
	await logDomainAction(prisma, {
		action: "EXPENSE_CREATED",
		module: "Expenses",
		entityType: "expense",
		entityId: toNumber(expense.id, 0),
		entityLabel: normalizeText(expense.description),
		newValue: toPlain(expense),
		details: `Expense "${normalizeText(expense.description)}" created.`,
	});
	return toPlain(expense);
};

export const updateExpense = async (id, payload) => {
	const prisma = await getPrismaClient();
	const expenseId = toPositiveInteger(id, "Expense id");
	const existingRows = await prisma.$queryRawUnsafe(
		`SELECT
			 id,
			 "description",
			 "amount",
			 "category",
			 "paidAt",
			 "notes",
			 "receiptPath",
			 "createdAt",
			 "updatedAt"
		 FROM "Expense"
		 WHERE id = ?
		   AND "deletedAt" IS NULL
		 LIMIT 1;`,
		expenseId,
	);
	const existing = toPlain(existingRows?.[0] || null);
	if (!existing) {
		throw new Error("Expense not found.");
	}
	const nextDescription =
		payload.description !== undefined
			? normalizeText(payload.description)
			: normalizeText(existing.description);
	if (!nextDescription) {
		throw new Error("Expense description is required.");
	}
	const nextAmount =
		payload.amount !== undefined
			? toNumber(payload.amount, 0)
			: toNumber(existing.amount, 0);
	if (nextAmount <= 0) {
		throw new Error("Amount must be greater than zero.");
	}
	const nextCategory =
		payload.category !== undefined
			? await resolveExpenseCategoryForWrite(prisma, payload.category, {
					fallbackToDefault: true,
				})
			: normalizeText(existing.category);
	const nextPaidAt =
		payload.paidAt !== undefined
			? asNullableDate(payload.paidAt) || asNullableDate(existing.paidAt)
			: asNullableDate(existing.paidAt);
	const nextReceiptPath =
		payload.receiptPath !== undefined
			? await persistExpenseReceiptImage(payload.receiptPath, existing.receiptPath)
			: (existing.receiptPath ?? null);
	await prisma.$executeRawUnsafe(
		`UPDATE "Expense"
		 SET "description" = ?,
		     "amount" = ?,
		     "category" = ?,
		     "paidAt" = ?,
		     "notes" = ?,
		     "receiptPath" = ?,
		     "updatedAt" = CURRENT_TIMESTAMP
		 WHERE id = ?;`,
		nextDescription,
		nextAmount,
		nextCategory,
		(nextPaidAt || new Date()).toISOString(),
		payload.notes !== undefined
			? asNullableText(payload.notes)
			: (existing.notes ?? null),
		nextReceiptPath,
		expenseId,
	);
	const updatedRows = await prisma.$queryRawUnsafe(
		`SELECT
			 id,
			 "description",
			 "amount",
			 "category",
			 "paidAt",
			 "notes",
			 "receiptPath",
			 "createdAt",
			 "updatedAt"
		 FROM "Expense"
		 WHERE id = ?
		 LIMIT 1;`,
		expenseId,
	);
	const expense = toPlain(updatedRows?.[0] || null);
	if (!expense) {
		throw new Error("Expense not found.");
	}
	await logDomainAction(prisma, {
		action: "EXPENSE_UPDATED",
		module: "Expenses",
		entityType: "expense",
		entityId: toNumber(expense.id, 0),
		entityLabel: normalizeText(expense.description),
		oldValue: toPlain(existing),
		newValue: toPlain(expense),
		details: `Expense "${normalizeText(expense.description)}" updated.`,
	});
	return toPlain(expense);
};

export const deleteExpense = async (id) => {
	const prisma = await getPrismaClient();
	const expenseId = toPositiveInteger(id, "Expense id");
	const existingRows = await prisma.$queryRawUnsafe(
		`SELECT
			 id,
			 "description",
			 "amount",
			 "category",
			 "paidAt",
			 "notes",
			 "receiptPath",
			 "createdAt",
			 "updatedAt"
		 FROM "Expense"
		 WHERE id = ?
		   AND "deletedAt" IS NULL
		 LIMIT 1;`,
		expenseId,
	);
	const existing = toPlain(existingRows?.[0] || null);
	if (!existing) {
		throw new Error("Expense not found.");
	}
	await prisma.$executeRawUnsafe(
		`UPDATE "Expense"
		 SET "deletedAt" = CURRENT_TIMESTAMP,
		     "updatedAt" = CURRENT_TIMESTAMP
		 WHERE id = ?;`,
		expenseId,
	);
	await logDomainAction(prisma, {
		action: "EXPENSE_DELETED",
		module: "Expenses",
		entityType: "expense",
		entityId: toNumber(existing.id, 0),
		entityLabel: normalizeText(existing.description),
		oldValue: toPlain(existing),
		newValue: null,
		details: `Expense "${normalizeText(existing.description)}" soft deleted.`,
		isSuspicious: true,
	});
	return { ok: true };
};

const normalizeDebtType = (value, fallback = null) => {
	const normalized = normalizeText(value).toUpperCase();
	if (!normalized) {
		return fallback;
	}
	if (!APP_ENUMS.debtType.includes(normalized)) {
		throw new Error("Invalid debt type.");
	}
	return normalized;
};

const normalizeDebtStatus = (value, fallback = null) => {
	const normalized = normalizeText(value).toUpperCase();
	if (!normalized) {
		return fallback;
	}
	if (!APP_ENUMS.debtStatus.includes(normalized)) {
		throw new Error("Invalid debt status.");
	}
	return normalized;
};

const parseDebtInvoiceLink = (notes) => {
	const text = normalizeText(notes);
	if (!text.includes("AUTO_DEBT|")) {
		return null;
	}
	const invoiceMatch = text.match(/invoiceId=(\d+)/i);
	const saleMatch = text.match(/saleId=(\d+)/i);
	const customerMatch = text.match(/customerId=(\d+)/i);
	const invoiceId = invoiceMatch ? toNumber(invoiceMatch[1], 0) : 0;
	if (invoiceId < 1) {
		return null;
	}
	return {
		invoiceId,
		saleId: saleMatch ? toNumber(saleMatch[1], 0) : 0,
		customerId: customerMatch ? toNumber(customerMatch[1], 0) : 0,
	};
};

const mapDebtRow = (row = {}) => ({
	id: toNumber(row.id, 0),
	title: normalizeText(row.title),
	personName: normalizeText(row.person_name),
	debtType: normalizeDebtType(row.debt_type, "OWE"),
	totalAmount: roundMoney(row.total_amount),
	remainingAmount: roundMoney(row.remaining_amount),
	createdAt: row.created_at || null,
	dueDate: row.due_date || null,
	status: normalizeDebtStatus(row.status, "OPEN"),
	notes: row.notes || null,
	cancelledAt: row.cancelled_at || null,
	paidAt: row.paid_at || null,
	updatedAt: row.updated_at || null,
	isLinkedInvoiceDebt: Boolean(parseDebtInvoiceLink(row.notes)?.invoiceId),
	linkedInvoiceId: parseDebtInvoiceLink(row.notes)?.invoiceId || null,
	linkedSaleId: parseDebtInvoiceLink(row.notes)?.saleId || null,
	linkedCustomerId: parseDebtInvoiceLink(row.notes)?.customerId || null,
});

const mapDebtPaymentRow = (row = {}) => ({
	id: toNumber(row.id, 0),
	debtId: toNumber(row.debt_id, 0),
	paymentAmount: roundMoney(row.payment_amount),
	paymentDate: row.payment_date || null,
	notes: row.notes || null,
	createdAt: row.created_at || null,
});

const getOutstandingDebtByCustomerIds = async (prisma, customerIds = []) => {
	const uniqueIds = [...new Set((customerIds || []).map((id) => toNumber(id, 0)).filter((id) => id > 0))];
	const totals = new Map();
	if (uniqueIds.length < 1) {
		return totals;
	}
	const debtRows = await prisma.$queryRawUnsafe(
		`SELECT id, notes, remaining_amount, status, debt_type
		 FROM "Debt"
		 WHERE status IN ('OPEN', 'PARTIAL')
		   AND debt_type = 'OWED_TO_ME'
		   AND remaining_amount > 0`,
	);
	for (const row of debtRows || []) {
		const linkedCustomerId = parseDebtInvoiceLink(row.notes)?.customerId || 0;
		if (!uniqueIds.includes(linkedCustomerId)) {
			continue;
		}
		totals.set(
			linkedCustomerId,
			roundMoney((totals.get(linkedCustomerId) || 0) + toNumber(row.remaining_amount, 0)),
		);
	}
	return totals;
};

const getDebtByIdInternal = async (prisma, debtId) => {
	const [debtRows, paymentRows] = await Promise.all([
		prisma.$queryRawUnsafe(
			`SELECT d.*
			 FROM "Debt" d
			 WHERE d.id = ?
			 LIMIT 1`,
			debtId,
		),
		prisma.$queryRawUnsafe(
			`SELECT p.*
			 FROM "DebtPayment" p
			 WHERE p.debt_id = ?
			 ORDER BY p.payment_date ASC, p.id ASC`,
			debtId,
		),
	]);
	const debt = debtRows?.[0];
	if (!debt) {
		return null;
	}
	const mappedDebt = mapDebtRow(debt);
	return {
		...mappedDebt,
		paidAmount: roundMoney(mappedDebt.totalAmount - mappedDebt.remainingAmount),
		payments: (paymentRows || []).map((row) => mapDebtPaymentRow(row)),
	};
};

const buildDebtSummary = async (prisma, upcomingDays = 7) => {
	const safeUpcomingDays = Math.min(
		365,
		Math.max(1, Number.parseInt(`${upcomingDays ?? 7}`, 10) || 7),
	);
	const summaryRows = await prisma.$queryRawUnsafe(
		`SELECT
		   COALESCE(SUM(CASE WHEN d.status IN ('OPEN', 'PARTIAL') THEN d.remaining_amount ELSE 0 END), 0) as total_remaining,
		   COALESCE(SUM(CASE WHEN d.status IN ('OPEN', 'PARTIAL') AND d.debt_type = 'OWED_TO_ME' THEN d.remaining_amount ELSE 0 END), 0) as total_owed_to_me,
		   COALESCE(SUM(CASE WHEN d.status IN ('OPEN', 'PARTIAL') AND d.debt_type = 'OWE' THEN d.remaining_amount ELSE 0 END), 0) as total_owe,
		   COALESCE(SUM(CASE WHEN d.status IN ('OPEN', 'PARTIAL', 'PAID') THEN MAX(d.total_amount - d.remaining_amount, 0) ELSE 0 END), 0) as total_paid_amount,
		   COALESCE(SUM(CASE WHEN d.status IN ('OPEN', 'PARTIAL') AND d.debt_type = 'OWED_TO_ME' THEN 1 ELSE 0 END), 0) as count_owed_to_me,
		   COALESCE(SUM(CASE WHEN d.status IN ('OPEN', 'PARTIAL') AND d.debt_type = 'OWE' THEN 1 ELSE 0 END), 0) as count_owe,
		   COALESCE(SUM(CASE WHEN d.status = 'PAID' THEN 1 ELSE 0 END), 0) as paid_count,
		   COALESCE(SUM(CASE WHEN d.status = 'PAID' THEN d.total_amount ELSE 0 END), 0) as paid_total,
		   COALESCE(SUM(CASE WHEN d.status = 'CANCELLED' THEN 1 ELSE 0 END), 0) as cancelled_count,
		   COALESCE(SUM(CASE WHEN d.status IN ('OPEN', 'PARTIAL')
		                      AND DATE(d.due_date) >= DATE('now', 'localtime')
		                      AND DATE(d.due_date) <= DATE('now', 'localtime', '+' || ? || ' days')
		                     THEN d.remaining_amount ELSE 0 END), 0) as upcoming_remaining,
		   COALESCE(SUM(CASE WHEN d.status IN ('OPEN', 'PARTIAL')
		                      AND DATE(d.due_date) < DATE('now', 'localtime')
		                     THEN d.remaining_amount ELSE 0 END), 0) as overdue_remaining,
		   COALESCE(SUM(CASE WHEN d.status IN ('OPEN', 'PARTIAL')
		                      AND DATE(d.due_date) >= DATE('now', 'localtime')
		                      AND DATE(d.due_date) <= DATE('now', 'localtime', '+' || ? || ' days')
		                     THEN 1 ELSE 0 END), 0) as upcoming_count,
		   COALESCE(SUM(CASE WHEN d.status IN ('OPEN', 'PARTIAL')
		                      AND DATE(d.due_date) < DATE('now', 'localtime')
		                     THEN 1 ELSE 0 END), 0) as overdue_count
		 FROM "Debt" d`,
		safeUpcomingDays,
		safeUpcomingDays,
	);
	const row = summaryRows?.[0] || {};
	return {
		totalRemaining: roundMoney(row.total_remaining),
		totalOwedToMeRemaining: roundMoney(row.total_owed_to_me),
		totalOweRemaining: roundMoney(row.total_owe),
		totalPaidAmount: roundMoney(row.total_paid_amount),
		owedToMeCount: toNumber(row.count_owed_to_me, 0),
		oweCount: toNumber(row.count_owe, 0),
		paidCount: toNumber(row.paid_count, 0),
		paidTotal: roundMoney(row.paid_total),
		cancelledCount: toNumber(row.cancelled_count, 0),
		upcomingRemaining: roundMoney(row.upcoming_remaining),
		overdueRemaining: roundMoney(row.overdue_remaining),
		upcomingCount: toNumber(row.upcoming_count, 0),
		overdueCount: toNumber(row.overdue_count, 0),
		upcomingDays: safeUpcomingDays,
	};
};

const normalizeDebtScope = (value) => {
	const normalized = normalizeText(value).toUpperCase();
	if (!normalized) {
		return null;
	}
	if (["UPCOMING", "OVERDUE", "ACTIVE", "ALL"].includes(normalized)) {
		return normalized;
	}
	throw new Error("Invalid debt scope.");
};

export const getDebts = async (filters = {}) => {
	const prisma = await getPrismaClient();
	const { page, pageSize, skip, take } = toPageInput(filters);
	const search = normalizeText(filters.search).toLowerCase();
	const debtTypeFilter = normalizeDebtType(filters.debtType, null);
	const statusFilter = normalizeDebtStatus(filters.status, null);
	const scope = normalizeDebtScope(filters.scope);
	const createdFrom = asNullableDate(filters.createdFrom || filters.created_from);
	const createdTo = asNullableDate(filters.createdTo || filters.created_to);
	const dueFrom = asNullableDate(filters.dueFrom || filters.due_from);
	const dueTo = asNullableDate(filters.dueTo || filters.due_to);
	const remainingOnly = Boolean(filters.remainingOnly || filters.remaining_only);
	const safeUpcomingDays = Math.min(
		365,
		Math.max(1, Number.parseInt(`${filters.upcomingDays ?? 7}`, 10) || 7),
	);
	const whereParts = [];
	const params = [];

	if (search) {
		whereParts.push(
			`(LOWER(COALESCE(d.title, '')) LIKE ? OR LOWER(COALESCE(d.person_name, '')) LIKE ? OR LOWER(COALESCE(d.notes, '')) LIKE ?)`,
		);
		params.push(`%${search}%`, `%${search}%`, `%${search}%`);
	}
	if (debtTypeFilter) {
		whereParts.push(`d.debt_type = ?`);
		params.push(debtTypeFilter);
	}
	if (statusFilter) {
		whereParts.push(`d.status = ?`);
		params.push(statusFilter);
	}
	if (createdFrom) {
		whereParts.push(`DATE(d.created_at) >= DATE(?)`);
		params.push(createdFrom.toISOString());
	}
	if (createdTo) {
		whereParts.push(`DATE(d.created_at) <= DATE(?)`);
		params.push(createdTo.toISOString());
	}
	if (dueFrom) {
		whereParts.push(`DATE(d.due_date) >= DATE(?)`);
		params.push(dueFrom.toISOString());
	}
	if (dueTo) {
		whereParts.push(`DATE(d.due_date) <= DATE(?)`);
		params.push(dueTo.toISOString());
	}
	if (remainingOnly) {
		whereParts.push(`d.status IN ('OPEN', 'PARTIAL') AND d.remaining_amount > 0`);
	}
	if (scope === "ACTIVE") {
		whereParts.push(`d.status IN ('OPEN', 'PARTIAL')`);
	}
	if (scope === "UPCOMING") {
		whereParts.push(
			`d.status IN ('OPEN', 'PARTIAL')
			 AND DATE(d.due_date) >= DATE('now', 'localtime')
			 AND DATE(d.due_date) <= DATE('now', 'localtime', '+' || ? || ' days')`,
		);
		params.push(safeUpcomingDays);
	}
	if (scope === "OVERDUE") {
		whereParts.push(
			`d.status IN ('OPEN', 'PARTIAL')
			 AND DATE(d.due_date) < DATE('now', 'localtime')`,
		);
	}
	const whereSql =
		whereParts.length > 0 ? `WHERE ${whereParts.join(" AND ")}` : "";

	const [countRows, rows, summary] = await Promise.all([
		prisma.$queryRawUnsafe(
			`SELECT COUNT(*) as total
			 FROM "Debt" d
			 ${whereSql}`,
			...params,
		),
		prisma.$queryRawUnsafe(
			`SELECT d.*
			 FROM "Debt" d
			 ${whereSql}
			 ORDER BY d.created_at DESC, d.id DESC
			 LIMIT ? OFFSET ?`,
			...params,
			take,
			skip,
		),
		buildDebtSummary(prisma, safeUpcomingDays),
	]);

	return {
		...toListResult(
			(rows || []).map((row) => ({
				...mapDebtRow(row),
				paidAmount: roundMoney(
					toNumber(row.total_amount, 0) - toNumber(row.remaining_amount, 0),
				),
			})),
			toNumber(countRows?.[0]?.total, 0),
			page,
			pageSize,
		),
		summary,
	};
};

export const getDebtById = async (id) => {
	const prisma = await getPrismaClient();
	const debtId = toPositiveInteger(id, "Debt id");
	const debt = await getDebtByIdInternal(prisma, debtId);
	if (!debt) {
		throw new Error("Debt not found.");
	}
	return debt;
};

export const createDebt = async (payload = {}) => {
	const prisma = await getPrismaClient();
	const title = normalizeText(payload.title || payload.description);
	const personName = normalizeText(payload.personName || payload.person_name);
	const debtType = normalizeDebtType(payload.debtType || payload.debt_type);
	const totalAmount = roundMoney(
		toNumber(payload.totalAmount ?? payload.total_amount, 0),
	);
	const createdAt =
		asNullableDate(payload.createdAt || payload.created_at) || new Date();
	const dueDate = asNullableDate(payload.dueDate || payload.due_date);
	const notes = asNullableText(payload.notes);

	if (!title) {
		throw new Error("Debt title is required.");
	}
	if (!personName) {
		throw new Error("Person or company name is required.");
	}
	if (!debtType) {
		throw new Error("Debt type is required.");
	}
	if (!(totalAmount > 0)) {
		throw new Error("Debt amount must be greater than zero.");
	}
	if (!dueDate) {
		throw new Error("Due date is required.");
	}
	if (dueDate.getTime() < createdAt.getTime()) {
		throw new Error("Due date cannot be before creation date.");
	}

	const createdDebtId = await prisma.$transaction(async (tx) => {
		await tx.$executeRawUnsafe(
			`INSERT INTO "Debt" (
				 "title", "person_name", "debt_type", "total_amount", "remaining_amount",
				 "created_at", "due_date", "status", "notes", "updated_at"
			 )
			 VALUES (?, ?, ?, ?, ?, ?, ?, 'OPEN', ?, CURRENT_TIMESTAMP)`,
			title,
			personName,
			debtType,
			totalAmount,
			totalAmount,
			createdAt.toISOString(),
			dueDate.toISOString(),
			notes,
		);
		const idRows = await tx.$queryRawUnsafe(
			`SELECT id
			 FROM "Debt"
			 ORDER BY id DESC
			 LIMIT 1`,
		);
		return toPositiveInteger(idRows?.[0]?.id, "Debt id");
	});

	const debt = await getDebtByIdInternal(prisma, createdDebtId);
	if (!debt) {
		throw new Error("Debt created but could not be loaded.");
	}
	await logDomainAction(prisma, {
		action: "DEBT_CREATED",
		module: "Debts",
		entityType: "debt",
		entityId: debt.id,
		entityLabel: debt.title,
		newValue: debt,
		details: `Debt "${debt.title}" created for "${debt.personName}".`,
	});
	return debt;
};

export const updateDebt = async (id, payload = {}) => {
	const prisma = await getPrismaClient();
	const debtId = toPositiveInteger(id, "Debt id");
	const existingRows = await prisma.$queryRawUnsafe(
		`SELECT *
		 FROM "Debt"
		 WHERE id = ?
		 LIMIT 1`,
		debtId,
	);
	const existingRow = existingRows?.[0];
	if (!existingRow) {
		throw new Error("Debt not found.");
	}
	const existing = mapDebtRow(existingRow);
	const paidAmount = roundMoney(
		existing.totalAmount - existing.remainingAmount,
	);
	const linkedInvoice = parseAutoDebtLink(existing.notes);

	const nextTitle =
		payload.title !== undefined || payload.description !== undefined
			? normalizeText(payload.title || payload.description)
			: existing.title;
	const nextPersonName =
		payload.personName !== undefined || payload.person_name !== undefined
			? normalizeText(payload.personName || payload.person_name)
			: existing.personName;
	const nextDebtType =
		payload.debtType !== undefined || payload.debt_type !== undefined
			? normalizeDebtType(payload.debtType || payload.debt_type)
			: existing.debtType;
	const hasTotalOverride =
		payload.totalAmount !== undefined || payload.total_amount !== undefined;
	const nextTotalAmount = hasTotalOverride
		? roundMoney(toNumber(payload.totalAmount ?? payload.total_amount, 0))
		: existing.totalAmount;
	const nextCreatedAt =
		payload.createdAt !== undefined || payload.created_at !== undefined
			? asNullableDate(payload.createdAt || payload.created_at)
			: new Date(existing.createdAt);
	const nextDueDate =
		payload.dueDate !== undefined || payload.due_date !== undefined
			? asNullableDate(payload.dueDate || payload.due_date)
			: new Date(existing.dueDate);
	const nextNotes =
		payload.notes !== undefined
			? asNullableText(payload.notes)
			: existing.notes;

	if (!nextTitle) {
		throw new Error("Debt title is required.");
	}
	if (!nextPersonName) {
		throw new Error("Person or company name is required.");
	}
	if (!(nextTotalAmount > 0)) {
		throw new Error("Debt amount must be greater than zero.");
	}
	if (!nextCreatedAt || Number.isNaN(nextCreatedAt.getTime())) {
		throw new Error("Creation date is required.");
	}
	if (!nextDueDate || Number.isNaN(nextDueDate.getTime())) {
		throw new Error("Due date is required.");
	}
	if (nextDueDate.getTime() < nextCreatedAt.getTime()) {
		throw new Error("Due date cannot be before creation date.");
	}
	if (nextTotalAmount < paidAmount) {
		throw new Error("Total amount cannot be less than already paid amount.");
	}
	if (linkedInvoice?.invoiceId && (hasTotalOverride || nextDebtType !== existing.debtType)) {
		throw new Error("Linked invoice debts cannot be re-priced from debts.");
	}

	let nextRemainingAmount = roundMoney(nextTotalAmount - paidAmount);
	let nextStatus = existing.status;
	let nextPaidAt = existing.paidAt;
	if (existing.status !== "CANCELLED") {
		if (nextRemainingAmount <= 0) {
			nextRemainingAmount = 0;
			nextStatus = "PAID";
			nextPaidAt = existing.paidAt || new Date().toISOString();
		} else if (paidAmount > 0) {
			nextStatus = "PARTIAL";
			nextPaidAt = null;
		} else {
			nextStatus = "OPEN";
			nextPaidAt = null;
		}
	}

	await prisma.$executeRawUnsafe(
		`UPDATE "Debt"
		 SET "title" = ?,
		     "person_name" = ?,
		     "debt_type" = ?,
		     "total_amount" = ?,
		     "remaining_amount" = ?,
		     "created_at" = ?,
		     "due_date" = ?,
		     "status" = ?,
		     "notes" = ?,
		     "paid_at" = ?,
		     "updated_at" = CURRENT_TIMESTAMP
		 WHERE id = ?`,
		nextTitle,
		nextPersonName,
		nextDebtType,
		nextTotalAmount,
		nextRemainingAmount,
		nextCreatedAt.toISOString(),
		nextDueDate.toISOString(),
		nextStatus,
		nextNotes,
		nextPaidAt ? new Date(nextPaidAt).toISOString() : null,
		debtId,
	);

	const updated = await getDebtByIdInternal(prisma, debtId);
	if (!updated) {
		throw new Error("Debt updated but could not be loaded.");
	}
	await logDomainAction(prisma, {
		action: "DEBT_UPDATED",
		module: "Debts",
		entityType: "debt",
		entityId: updated.id,
		entityLabel: updated.title,
		oldValue: existing,
		newValue: updated,
		details: `Debt "${updated.title}" updated.`,
	});
	return updated;
};

export const cancelDebt = async (id, payload = {}) => {
	const prisma = await getPrismaClient();
	const debtId = toPositiveInteger(id, "Debt id");
	const existing = await getDebtByIdInternal(prisma, debtId);
	if (!existing) {
		throw new Error("Debt not found.");
	}
	if (existing.status === "CANCELLED") {
		return existing;
	}
	if (existing.status === "PAID") {
		throw new Error("Cannot cancel a fully paid debt.");
	}
	if (existing.isLinkedInvoiceDebt || existing.linkedInvoiceId) {
		throw new Error(
			"هذا الدين مرتبط بفاتورة بيع، يجب تعديل أو إلغاء الفاتورة نفسها أو تسجيل دفعة/مرتجع.",
		);
	}
	const notesSuffix = asNullableText(payload?.reason || payload?.notes);
	const nextNotes =
		[existing.notes, notesSuffix].filter(Boolean).join("\n") || null;
	await prisma.$executeRawUnsafe(
		`UPDATE "Debt"
		 SET "status" = 'CANCELLED',
		     "cancelled_at" = CURRENT_TIMESTAMP,
		     "notes" = ?,
		     "updated_at" = CURRENT_TIMESTAMP
		 WHERE id = ?`,
		nextNotes,
		debtId,
	);
	const updated = await getDebtByIdInternal(prisma, debtId);
	if (!updated) {
		throw new Error("Debt cancelled but could not be loaded.");
	}
	await logDomainAction(prisma, {
		action: "DEBT_CANCELLED",
		module: "Debts",
		entityType: "debt",
		entityId: updated.id,
		entityLabel: updated.title,
		oldValue: existing,
		newValue: updated,
		details: `Debt "${updated.title}" cancelled.`,
		isSuspicious: true,
	});
	return updated;
};

const parseAutoDebtLink = (notes) => {
	return parseDebtInvoiceLink(notes);
};

const settleInvoiceLinkedDebts = async (
	tx,
	invoiceId,
	reason = "Invoice fully returned or voided",
) => {
	const debts = await tx.$queryRawUnsafe(
		`SELECT id, title FROM "Debt"
		 WHERE "status" NOT IN ('PAID', 'CANCELLED')
		   AND ("notes" LIKE ? OR "notes" LIKE ? OR "notes" LIKE ?)`,
		`%invoiceId=${invoiceId}%`,
		`%|invoiceId=${invoiceId}|%`,
		`%invoiceId=${invoiceId}|%`,
	);

	if (debts && Array.isArray(debts) && debts.length > 0) {
		const now = new Date().toISOString();
		for (const d of debts) {
			await tx.$executeRawUnsafe(
				`UPDATE "Debt"
				 SET "status" = 'CANCELLED',
				     "remaining_amount" = 0,
				     "paid_at" = NULL,
				     "cancelled_at" = ?,
				     "updated_at" = ?,
				     "notes" = COALESCE("notes", '') || ?
				 WHERE id = ?`,
				now,
				now,
				`\n[Cancelled with linked invoice: ${reason} at ${now}]`,
				d.id,
			);
			await logDomainAction(tx, {
				action: "DEBT_CANCELLED",
				module: "Debts",
				entityType: "debt",
				entityId: d.id,
				entityLabel: d.title,
				details: `Debt "${d.title}" automatically cancelled because linked invoice #${invoiceId} was ${reason}.`,
			});
		}
	}
};

const findLinkedDebtForInvoice = async (tx, invoiceId) => {
	const debtRows = await tx.$queryRawUnsafe(
		`SELECT *
		 FROM "Debt"
		 WHERE notes LIKE ?
		 ORDER BY id DESC
		 LIMIT 1`,
		`%AUTO_DEBT|invoiceId=${invoiceId}%`,
	);
	return debtRows?.[0] ? mapDebtRow(debtRows[0]) : null;
};

const createLinkedDebtForInvoice = async (
	tx,
	invoice,
	remainingAmount,
	effectiveDate = new Date(),
) => {
	const invoiceId = toNumber(invoice?.id, 0);
	const amount = roundMoney(Math.max(0, toNumber(remainingAmount, 0)));
	if (invoiceId < 1 || amount <= 0.0001) {
		return null;
	}
	const customerId = toNumber(invoice.customerId, 0);
	const customer =
		invoice.customer ||
		(customerId > 0
			? await tx.customer.findUnique({
					where: { id: customerId },
					select: { name: true },
				})
			: null);
	const dueDate =
		asNullableDate(invoice.dueDate) ||
		new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
	await tx.$executeRawUnsafe(
		`INSERT INTO "Debt" (
			 "title", "person_name", "debt_type", "total_amount", "remaining_amount",
			 "created_at", "due_date", "status", "notes", "updated_at"
		 )
		 VALUES (?, ?, 'OWED_TO_ME', ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
		`Invoice ${invoice.invoiceNumber}`,
		normalizeText(customer?.name) || `Customer #${customerId}`,
		amount,
		amount,
		(effectiveDate || new Date()).toISOString(),
		dueDate.toISOString(),
		toNumber(invoice.amountPaid, 0) > 0 ? "PARTIAL" : "OPEN",
		`Invoice: #${invoice.invoiceNumber} | AUTO_DEBT|invoiceId=${invoiceId}${
			invoice.saleId ? `|saleId=${invoice.saleId}` : ""
		}|customerId=${customerId}`,
	);
	return findLinkedDebtForInvoice(tx, invoiceId);
};

const ensureLinkedDebtForInvoice = async (
	tx,
	invoice,
	remainingAmount,
	effectiveDate = new Date(),
) => {
	const invoiceId = toNumber(invoice?.id, 0);
	if (invoiceId < 1) {
		return null;
	}
	const existing = await findLinkedDebtForInvoice(tx, invoiceId);
	if (existing) {
		return existing;
	}
	return createLinkedDebtForInvoice(tx, invoice, remainingAmount, effectiveDate);
};

const createLinkedSalePaymentForDebtPayment = async (
	tx,
	invoice,
	paymentAmount,
	paymentDate,
	paymentMethod = "CASH",
	sourceDebtPaymentId = null,
) => {
	const saleId = toNumber(invoice?.saleId, 0);
	const invoiceId = toNumber(invoice?.id, 0);
	const amount = roundMoney(paymentAmount);
	if (saleId < 1 || invoiceId < 1 || amount <= 0.0001) {
		return;
	}
	const reference =
		toNumber(sourceDebtPaymentId, 0) > 0
			? `Debt payment: debtPayment ${toNumber(sourceDebtPaymentId, 0)} invoice ${invoiceId}`
			: `Debt payment: invoice ${invoiceId} ${paymentDate.getTime()}`;
	const existingRows = await tx.$queryRawUnsafe(
		`SELECT id
		 FROM "SalePayment"
		 WHERE "saleId" = ?
		   AND (
		     reference = ?
		     OR (
		       reference LIKE 'Debt payment:%'
		       AND ABS(COALESCE(amount, 0) - ?) < 0.0001
		       AND datetime("createdAt") = datetime(?)
		     )
		   )
		 LIMIT 1`,
		saleId,
		reference,
		amount,
		paymentDate.toISOString(),
	);
	if (existingRows?.[0]?.id) {
		return;
	}
	await tx.salePayment.create({
		data: {
			saleId,
			method: normalizePaymentMethod(paymentMethod),
			amount,
			reference,
			createdAt: paymentDate,
		},
	});
};

const recordInvoicePaymentDelta = async (
	tx,
	previousInvoice,
	updatedInvoice,
	paymentDate = new Date(),
	paymentMethod = "CASH",
) => {
	const previousPaid = roundMoney(toNumber(previousInvoice?.amountPaid, 0));
	const nextPaid = roundMoney(toNumber(updatedInvoice?.amountPaid, 0));
	const paymentAmount = roundMoney(nextPaid - previousPaid);
	if (paymentAmount <= 0.0001) {
		return;
	}
	const previousRemaining = roundMoney(
		Math.max(0, toNumber(previousInvoice?.amountDue, 0)),
	);
	const debt = await ensureLinkedDebtForInvoice(
		tx,
		updatedInvoice,
		Math.max(previousRemaining, paymentAmount),
		paymentDate,
	);
	if (!debt || debt.status === "CANCELLED") {
		return;
	}
	if (paymentAmount > toNumber(debt.remainingAmount, 0) + 0.0001) {
		throw new Error(
			`Payment amount exceeds remaining balance (${debt.remainingAmount}).`,
		);
	}
	await tx.$executeRawUnsafe(
		`INSERT INTO "DebtPayment" ("debt_id", "payment_amount", "payment_date", "notes")
		 VALUES (?, ?, ?, ?)`,
		debt.id,
		paymentAmount,
		paymentDate.toISOString(),
		`Invoice payment recorded for invoice ${updatedInvoice.id}.`,
	);
	const createdPaymentRows = await tx.$queryRawUnsafe(
		`SELECT last_insert_rowid() as id;`,
	);
	const createdDebtPaymentId = toNumber(createdPaymentRows?.[0]?.id, 0);
	const nextRemainingAmount = roundMoney(
		Math.max(0, toNumber(debt.remainingAmount, 0) - paymentAmount),
	);
	await tx.$executeRawUnsafe(
		`UPDATE "Debt"
		 SET "remaining_amount" = ?,
		     "status" = ?,
		     "paid_at" = ?,
		     "updated_at" = CURRENT_TIMESTAMP
		 WHERE id = ?`,
		nextRemainingAmount,
		nextRemainingAmount <= 0.0001 ? "PAID" : "PARTIAL",
		nextRemainingAmount <= 0.0001 ? paymentDate.toISOString() : null,
		debt.id,
	);
	await createLinkedSalePaymentForDebtPayment(
		tx,
		updatedInvoice,
		paymentAmount,
		paymentDate,
		paymentMethod,
		createdDebtPaymentId,
	);
};

const syncLinkedDebtForInvoice = async (
	tx,
	invoice,
	effectivePaymentDate = new Date(),
) => {
	const invoiceId = toNumber(invoice?.id, 0);
	if (invoiceId < 1) {
		return;
	}
	let debt = await findLinkedDebtForInvoice(tx, invoiceId);
	const invoiceAmountDue = roundMoney(
		Math.max(0, toNumber(invoice.amountDue, 0)),
	);
	if (!debt) {
		debt = await createLinkedDebtForInvoice(
			tx,
			invoice,
			invoiceAmountDue,
			effectivePaymentDate,
		);
		if (!debt) {
			return;
		}
	}
	if (debt.status === "CANCELLED") {
		return;
	}
	const debtPaymentRows = await tx.$queryRawUnsafe(
		`SELECT COALESCE(SUM("payment_amount"), 0) as paid
		 FROM "DebtPayment"
		 WHERE "debt_id" = ?`,
		debt.id,
	);
	const linkedDebtPaidAmount = roundMoney(
		Math.max(0, toNumber(debtPaymentRows?.[0]?.paid, 0)),
	);
	const isSettled = invoiceAmountDue <= 0.0001;
	if (isSettled) {
		await tx.$executeRawUnsafe(
			`UPDATE "Debt"
			 SET "total_amount" = ?,
			     "remaining_amount" = 0,
			     "status" = 'PAID',
			     "paid_at" = ?,
			     "updated_at" = CURRENT_TIMESTAMP
			 WHERE id = ?`,
			linkedDebtPaidAmount,
			(invoice.paidAt || effectivePaymentDate || new Date()).toISOString(),
			debt.id,
		);
		return;
	}
	const nextDebtTotalAmount = roundMoney(
		linkedDebtPaidAmount + invoiceAmountDue,
	);
	await tx.$executeRawUnsafe(
		`UPDATE "Debt"
		 SET "total_amount" = ?,
		     "remaining_amount" = ?,
		     "status" = ?,
		     "paid_at" = NULL,
		     "updated_at" = CURRENT_TIMESTAMP
		 WHERE id = ?`,
		nextDebtTotalAmount,
		invoiceAmountDue,
		linkedDebtPaidAmount > 0 ? "PARTIAL" : "OPEN",
		debt.id,
	);
};

const syncLinkedInvoiceForDebtPayment = async (
	tx,
	debtNotes,
	paymentAmount,
	paymentDate,
	paymentMethod = "CASH",
	sourceDebtPaymentId = null,
) => {
	const link = parseAutoDebtLink(debtNotes);
	if (!link?.invoiceId) {
		return;
	}
	const invoice = await tx.invoice.findUnique({
		where: { id: link.invoiceId },
	});
	if (!invoice || invoice.status === "VOID") {
		return;
	}
	const total = Math.max(0, toNumber(invoice.total, 0));
	const currentPaid = Math.max(0, toNumber(invoice.amountPaid, 0));
	const nextPaid = roundMoney(Math.min(total, currentPaid + paymentAmount));
	const nextDue = roundMoney(Math.max(total - nextPaid, 0));
	const nextStatus = nextDue <= 0 ? "PAID" : nextPaid > 0 ? "PARTIAL" : "SENT";
	const updatedInvoice = await tx.invoice.update({
		where: { id: invoice.id },
		data: {
			amountPaid: nextPaid,
			amountDue: nextDue,
			status: nextStatus,
			paidAt:
				nextStatus === "PAID" ? paymentDate : invoice.paidAt || paymentDate,
		},
	});
	if (updatedInvoice.saleId) {
		await tx.sale.update({
			where: { id: updatedInvoice.saleId },
			data: {
				paidAt:
					updatedInvoice.status === "PAID"
						? updatedInvoice.paidAt || paymentDate
					: invoice.paidAt || paymentDate,
			},
		});
		await createLinkedSalePaymentForDebtPayment(
			tx,
			updatedInvoice,
			paymentAmount,
			paymentDate,
			paymentMethod,
			sourceDebtPaymentId,
		);
	}
	await syncLinkedDebtForInvoice(tx, updatedInvoice, paymentDate);
};

export const addDebtPayment = async (debtIdValue, payload = {}) => {
	const prisma = await getPrismaClient();
	const debtId = toPositiveInteger(debtIdValue, "Debt id");
	const paymentAmount = roundMoney(
		toNumber(payload.paymentAmount ?? payload.payment_amount, 0),
	);
	const paymentDate =
		asNullableDate(payload.paymentDate || payload.payment_date) || new Date();
	const paymentMethod = normalizePaymentMethod(payload.paymentMethod || "CASH");
	const paymentNotes = asNullableText(payload.notes);
	if (!(paymentAmount > 0)) {
		throw new Error("Payment amount must be greater than zero.");
	}

	await prisma.$transaction(async (tx) => {
		const debtRows = await tx.$queryRawUnsafe(
			`SELECT *
			 FROM "Debt"
			 WHERE id = ?
			 LIMIT 1`,
			debtId,
		);
		const debtRow = debtRows?.[0];
		if (!debtRow) {
			throw new Error("Debt not found.");
		}
		const debt = mapDebtRow(debtRow);
		if (debt.status === "PAID") {
			throw new Error("Debt is already fully paid.");
		}
		if (debt.status === "CANCELLED") {
			throw new Error("Cannot add payment to a cancelled debt.");
		}
		if (paymentAmount > debt.remainingAmount) {
			throw new Error(
				`Payment amount exceeds remaining balance (${debt.remainingAmount}).`,
			);
		}

		await tx.$executeRawUnsafe(
			`INSERT INTO "DebtPayment" ("debt_id", "payment_amount", "payment_date", "notes")
			 VALUES (?, ?, ?, ?)`,
			debtId,
			paymentAmount,
			paymentDate.toISOString(),
			paymentNotes,
		);
		const createdPaymentRows = await tx.$queryRawUnsafe(
			`SELECT last_insert_rowid() as id;`,
		);
		const createdDebtPaymentId = toNumber(createdPaymentRows?.[0]?.id, 0);

		const nextRemainingAmount = roundMoney(
			debt.remainingAmount - paymentAmount,
		);
		const settled = nextRemainingAmount <= 0;
		await tx.$executeRawUnsafe(
			`UPDATE "Debt"
			 SET "remaining_amount" = ?,
			     "status" = ?,
			     "paid_at" = ?,
			     "updated_at" = CURRENT_TIMESTAMP
			 WHERE id = ?`,
			settled ? 0 : nextRemainingAmount,
			settled ? "PAID" : "PARTIAL",
			settled ? paymentDate.toISOString() : null,
			debtId,
		);
		await syncLinkedInvoiceForDebtPayment(
			tx,
			debt.notes,
			paymentAmount,
			paymentDate,
			paymentMethod,
			createdDebtPaymentId,
		);
	});

	const updated = await getDebtByIdInternal(prisma, debtId);
	if (!updated) {
		throw new Error("Debt payment added but debt could not be loaded.");
	}
	await logDomainAction(prisma, {
		action: "DEBT_PAYMENT_ADDED",
		module: "Debts",
		entityType: "debt",
		entityId: updated.id,
		entityLabel: updated.title,
		newValue: {
			debtId: updated.id,
			paymentAmount,
			paymentDate: paymentDate.toISOString(),
			remainingAmount: updated.remainingAmount,
		},
		details: `Payment ${paymentAmount} added to debt "${updated.title}".`,
	});
	return updated;
};

export const markDebtAsPaid = async (debtIdValue, payload = {}) => {
	const prisma = await getPrismaClient();
	const debtId = toPositiveInteger(debtIdValue, "Debt id");
	const markPaidDate =
		asNullableDate(payload.paymentDate || payload.payment_date) || new Date();
	const paymentMethod = normalizePaymentMethod(payload.paymentMethod || "CASH");
	const markPaidNotes = asNullableText(payload.notes);
	const createBalancingPayment =
		payload.createBalancingPayment === undefined
			? true
			: Boolean(payload.createBalancingPayment);

	await prisma.$transaction(async (tx) => {
		const debtRows = await tx.$queryRawUnsafe(
			`SELECT *
			 FROM "Debt"
			 WHERE id = ?
			 LIMIT 1`,
			debtId,
		);
		const debtRow = debtRows?.[0];
		if (!debtRow) {
			throw new Error("Debt not found.");
		}
		const debt = mapDebtRow(debtRow);
		if (debt.status === "CANCELLED") {
			throw new Error("Cannot mark a cancelled debt as paid.");
		}
		if (debt.status === "PAID") {
			return;
		}
		const linkedInvoice = parseAutoDebtLink(debt.notes);
		if (linkedInvoice?.invoiceId) {
			throw new Error(
				"هذا الدين مرتبط بفاتورة بيع، استخدم إضافة دفعة بقيمة المتبقي أو عدّل الفاتورة نفسها.",
			);
		}

		if (createBalancingPayment && debt.remainingAmount > 0) {
			await tx.$executeRawUnsafe(
				`INSERT INTO "DebtPayment" ("debt_id", "payment_amount", "payment_date", "notes")
				 VALUES (?, ?, ?, ?)`,
				debtId,
				debt.remainingAmount,
				markPaidDate.toISOString(),
				markPaidNotes || "Manual mark as fully paid.",
			);
		}
		const createdPaymentRows =
			createBalancingPayment && debt.remainingAmount > 0
				? await tx.$queryRawUnsafe(`SELECT last_insert_rowid() as id;`)
				: [];
		const createdDebtPaymentId = toNumber(createdPaymentRows?.[0]?.id, 0);
		await tx.$executeRawUnsafe(
			`UPDATE "Debt"
			 SET "remaining_amount" = 0,
			     "status" = 'PAID',
			     "paid_at" = ?,
			     "updated_at" = CURRENT_TIMESTAMP
			 WHERE id = ?`,
			markPaidDate.toISOString(),
			debtId,
		);
		if (debt.remainingAmount > 0) {
			await syncLinkedInvoiceForDebtPayment(
				tx,
				debt.notes,
				debt.remainingAmount,
				markPaidDate,
				paymentMethod,
				createdDebtPaymentId,
			);
		}
	});

	const updated = await getDebtByIdInternal(prisma, debtId);
	if (!updated) {
		throw new Error("Debt marked as paid but could not be loaded.");
	}
	await logDomainAction(prisma, {
		action: "DEBT_MARKED_PAID",
		module: "Debts",
		entityType: "debt",
		entityId: updated.id,
		entityLabel: updated.title,
		newValue: updated,
		details: `Debt "${updated.title}" marked as fully paid.`,
	});
	return updated;
};

const buildAuditWhereClause = (filters = {}) => {
	const { from, to } = toDateRange(filters);
	const clauses = ["1 = 1"];
	const params = [];

	if (from) {
		clauses.push(`datetime("timestamp") >= datetime(?)`);
		params.push(toSqliteLocalTimestamp(from));
	}
	if (to) {
		clauses.push(`datetime("timestamp") <= datetime(?)`);
		params.push(toSqliteLocalTimestamp(to));
	}
	if (filters.userId) {
		clauses.push(`"user_id" = ?`);
		params.push(toPositiveInteger(filters.userId, "User id"));
	}
	if (filters.module) {
		clauses.push(`UPPER("module") = ?`);
		params.push(normalizeText(filters.module).toUpperCase());
	}
	if (filters.action) {
		clauses.push(`UPPER("action") = ?`);
		params.push(normalizeText(filters.action).toUpperCase());
	}

	const search = normalizeText(filters.search).toLowerCase();
	if (search) {
		clauses.push(
			`(
				LOWER(COALESCE("entity_label", '')) LIKE ?
				OR LOWER(COALESCE("details", '')) LIKE ?
				OR LOWER(COALESCE("user_name", '')) LIKE ?
				OR LOWER(COALESCE("action", '')) LIKE ?
			)`,
		);
		params.push(`%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`);
	}

	return {
		whereSql: `WHERE ${clauses.join(" AND ")}`,
		params,
	};
};

export const getAuditLogs = async (filters = {}) => {
	const prisma = await getPrismaClient();
	const { page, pageSize, skip, take } = toPageInput(filters);
	const { whereSql, params } = buildAuditWhereClause(filters);

	const [countRows, rows] = await Promise.all([
		prisma.$queryRawUnsafe(
			`SELECT COUNT(*) AS total
			 FROM "audit_logs"
			 ${whereSql};`,
			...params,
		),
		prisma.$queryRawUnsafe(
			`SELECT *
			 FROM "audit_logs"
			 ${whereSql}
			 ORDER BY id DESC
			 LIMIT ? OFFSET ?;`,
			...params,
			take,
			skip,
		),
	]);
	return toListResult(
		(rows || []).map((row) => mapAuditLogRow(row)),
		toNumber(countRows?.[0]?.total, 0),
		page,
		pageSize,
	);
};

export const getAuditLogFilters = async () => {
	const prisma = await getPrismaClient();
	const [users, modules, actions] = await Promise.all([
		prisma.$queryRawUnsafe(
			`SELECT "user_id" as userId,
			        MAX("user_name") as userName,
			        MAX("user_role") as userRole
			 FROM "audit_logs"
			 GROUP BY "user_id"
			 ORDER BY userName ASC;`,
		),
		prisma.$queryRawUnsafe(
			`SELECT DISTINCT "module" as value
			 FROM "audit_logs"
			 ORDER BY value ASC;`,
		),
		prisma.$queryRawUnsafe(
			`SELECT DISTINCT "action" as value
			 FROM "audit_logs"
			 ORDER BY value ASC;`,
		),
	]);
	return {
		users: (users || []).map((row) => ({
			userId: toNumber(row.userId, SYSTEM_AUDIT_USER_ID),
			userName: row.userName || SYSTEM_AUDIT_USER_NAME,
			userRole: row.userRole || SYSTEM_AUDIT_USER_ROLE,
		})),
		modules: (modules || []).map((row) => row.value).filter(Boolean),
		actions: (actions || []).map((row) => row.value).filter(Boolean),
	};
};

export const getAuditLogSummary = async () => {
	const prisma = await getPrismaClient();
	const [todayRows, weekRows, mostActiveRows, lastLoginRows] =
		await Promise.all([
			prisma.$queryRawUnsafe(
				`SELECT COUNT(*) AS total
			 FROM "audit_logs"
			 WHERE DATE("timestamp") = DATE('now', 'localtime');`,
			),
			prisma.$queryRawUnsafe(
				`SELECT COUNT(*) AS total
			 FROM "audit_logs"
			 WHERE datetime("timestamp") >= datetime('now', 'localtime', '-6 days');`,
			),
			prisma.$queryRawUnsafe(
				`SELECT "user_id" as userId,
			        "user_name" as userName,
			        COUNT(*) as total
			 FROM "audit_logs"
			 WHERE DATE("timestamp") = DATE('now', 'localtime')
			 GROUP BY "user_id", "user_name"
			 ORDER BY total DESC
			 LIMIT 1;`,
			),
			prisma.$queryRawUnsafe(
				`SELECT "user_id" as userId,
			        "user_name" as userName,
			        MAX("timestamp") as lastLoginAt
			 FROM "audit_logs"
			 WHERE "action" = 'USER_LOGIN'
			 GROUP BY "user_id", "user_name"
			 ORDER BY userName ASC;`,
			),
		]);

	return {
		totalActionsToday: toNumber(todayRows?.[0]?.total, 0),
		totalActionsWeek: toNumber(weekRows?.[0]?.total, 0),
		mostActiveUserToday: mostActiveRows?.[0]
			? {
					userId: toNumber(mostActiveRows[0].userId, SYSTEM_AUDIT_USER_ID),
					userName: mostActiveRows[0].userName || SYSTEM_AUDIT_USER_NAME,
					totalActions: toNumber(mostActiveRows[0].total, 0),
				}
			: null,
		lastLoginPerUser: (lastLoginRows || []).map((row) => ({
			userId: toNumber(row.userId, SYSTEM_AUDIT_USER_ID),
			userName: row.userName || SYSTEM_AUDIT_USER_NAME,
			lastLoginAt: row.lastLoginAt || null,
		})),
	};
};

export const getCashierActivityDashboard = async () => {
	const prisma = await getPrismaClient();
	const users = await prisma.appUser.findMany({
		where: {
			role: {
				in: ["ADMIN", "CASHIER", "TECHNICIAN"],
			},
		},
		orderBy: [{ role: "asc" }, { username: "asc" }],
	});
	const earliestDate = toSqliteLocalTimestamp(
		subDays(startOfDay(new Date()), 45),
	);
	const logs = await prisma.$queryRawUnsafe(
		`SELECT *
		 FROM "audit_logs"
		 WHERE datetime("timestamp") >= datetime(?)
		 ORDER BY id DESC;`,
		earliestDate,
	);
	const parsedLogs = (logs || []).map((row) => mapAuditLogRow(row));
	const now = new Date();
	const todayStart = startOfDay(now);
	const weekStart = subDays(todayStart, 6);
	const monthStart = startOfMonth(now);

	const byUserId = new Map();
	for (const user of users || []) {
		byUserId.set(user.id, {
			userId: user.id,
			username: user.username,
			displayName: user.displayName || null,
			role: user.role,
			salesToday: 0,
			salesWeek: 0,
			salesMonth: 0,
			revenueHandled: 0,
			discountCount: 0,
			discountAmount: 0,
			refundCount: 0,
			repairJobsCreated: 0,
			repairJobsCompleted: 0,
			loginLogoutTimes: [],
			suspiciousActions: [],
		});
	}

	for (const log of parsedLogs) {
		const row = byUserId.get(log.userId);
		if (!row) {
			continue;
		}
		const logDate = new Date(`${log.timestamp}`.replace(" ", "T"));
		const isToday = logDate >= todayStart;
		const isWeek = logDate >= weekStart;
		const isMonth = logDate >= monthStart;
		const nextValue = log.newValue || {};

		if (log.action === "SALE_COMPLETED") {
			if (isToday) {
				row.salesToday += 1;
			}
			if (isWeek) {
				row.salesWeek += 1;
			}
			if (isMonth) {
				row.salesMonth += 1;
			}
			row.revenueHandled += toNumber(nextValue.finalAmount, 0);
		}
		if (log.action === "SALE_DISCOUNT_APPLIED") {
			row.discountCount += 1;
			row.discountAmount += toNumber(nextValue.discountAmount, 0);
		}
		if (log.action === "REFUND_ISSUED") {
			row.refundCount += 1;
		}
		if (log.action === "JOB_CREATED") {
			row.repairJobsCreated += 1;
		}
		if (log.action === "JOB_COMPLETED") {
			row.repairJobsCompleted += 1;
		}
		if (log.action === "USER_LOGIN" || log.action === "USER_LOGOUT") {
			row.loginLogoutTimes.push({
				action: log.action,
				timestamp: log.timestamp,
			});
		}
		if (log.isSuspicious) {
			row.suspiciousActions.push({
				action: log.action,
				timestamp: log.timestamp,
				details: log.details,
			});
		}
	}

	return {
		rows: [...byUserId.values()].map((row) => ({
			...row,
			revenueHandled: roundMoney(row.revenueHandled),
			discountAmount: roundMoney(row.discountAmount),
		})),
	};
};

export const getAuditLogsForExport = async (filters = {}) => {
	const prisma = await getPrismaClient();
	const { whereSql, params } = buildAuditWhereClause(filters);
	const rows = await prisma.$queryRawUnsafe(
		`SELECT *
		 FROM "audit_logs"
		 ${whereSql}
		 ORDER BY id DESC;`,
		...params,
	);
	return (rows || []).map((row) => mapAuditLogRow(row));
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
	const [
		settings,
		dashboard,
		lowStockItems,
		inventoryCategories,
		expenseCategories,
	] = await Promise.all([
		getSettings(),
		buildDashboardOverview(prisma),
		getLowStockItems(),
		getInventoryCategoryNames(prisma),
		getExpenseCategoryNames(prisma),
	]);

	return {
		settings,
		dashboard,
		lowStockCount: lowStockItems.length,
		setupRequired: !settings?.firstLaunchCompleted,
		enums: {
			...APP_ENUMS,
			inventoryCategory: inventoryCategories,
			expenseCategory: expenseCategories,
		},
	};
};
