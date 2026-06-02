import { spawnSync } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { fileURLToPath } from "node:url";

import { app } from "electron";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const bootstrapPath = path.join(projectRoot, "prisma", "bootstrap.db");
const temporaryPath = path.join(projectRoot, "prisma", `.bootstrap.production.${process.pid}.tmp.db`);
const databaseUrl = pathToFileURL(temporaryPath).href;
const prismaCliPath = path.join(projectRoot, "node_modules", "prisma", "build", "index.js");

const REQUIRED_TABLES = [
	"AppSetting",
	"AppUser",
	"Customer",
	"ElectronicCashMovements",
	"ElectronicProviderSettlements",
	"ElectronicServiceCatalog",
	"ElectronicServiceProviders",
	"ElectronicServiceTransactions",
	"ExpenseCategoryOption",
	"InventoryCategoryOption",
	"RepairJobService",
	"RepairServiceCatalog",
	"audit_logs",
	"migration_reports",
	"schema_migrations",
];

const EMPTY_OPERATIONAL_TABLES = [
	"Customer",
	"DamagedStock",
	"Debt",
	"DebtPayment",
	"ElectronicCashMovements",
	"ElectronicProviderSettlements",
	"ElectronicServiceTransactions",
	"EmployeeLedger",
	"Expense",
	"InventoryAdjustment",
	"InventoryItem",
	"InventoryItemCategoryLink",
	"Invoice",
	"LoyaltyLedger",
	"ParkedSale",
	"PurchaseOrder",
	"PurchaseOrderItem",
	"RefundRecord",
	"RepairJob",
	"RepairJobPart",
	"RepairJobService",
	"RepairPartReturn",
	"RepairPhoto",
	"RepairReturn",
	"Return",
	"ReturnItem",
	"Sale",
	"SaleItem",
	"SalePayment",
	"StockAdjustmentLog",
	"Supplier",
	"Technician",
	"WhatsAppMessageLog",
	"audit_logs",
	"cash_register_sessions",
	"dashboard_status_snapshots",
	"financial_periods",
	"tax_records",
];

const removeTemporaryFiles = async () => {
	await Promise.all([
		fs.rm(temporaryPath, { force: true }),
		fs.rm(`${temporaryPath}-shm`, { force: true }),
		fs.rm(`${temporaryPath}-wal`, { force: true }),
	]);
};

const removeBootstrapSidecars = async () => {
	await Promise.all([
		fs.rm(`${bootstrapPath}-shm`, { force: true }),
		fs.rm(`${bootstrapPath}-wal`, { force: true }),
	]);
};

const resolveNodeCommand = () => {
	const candidates = [process.env.NODE, process.platform === "win32" ? "node.exe" : "node", "node"].filter(Boolean);
	for (const candidate of candidates) {
		const result = spawnSync(candidate, ["--version"], {
			cwd: projectRoot,
			stdio: "ignore",
		});
		if (!result.error && result.status === 0) {
			return candidate;
		}
	}
	throw new Error("Unable to find a working Node.js executable for Prisma bootstrap generation.");
};

const runPrismaPush = () => {
	const nodeCommand = resolveNodeCommand();
	const result = spawnSync(
		nodeCommand,
		[prismaCliPath, "db", "push", "--url", databaseUrl, "--accept-data-loss"],
		{
			cwd: projectRoot,
			env: {
				...process.env,
				DATABASE_URL: databaseUrl,
			},
			stdio: "inherit",
		},
	);
	if (result.error) {
		throw result.error;
	}
	if (result.status !== 0) {
		throw new Error(`Prisma bootstrap schema generation failed with exit code ${result.status}.`);
	}
};

const getCount = async (prisma, tableName) => {
	const rows = await prisma.$queryRawUnsafe(`SELECT COUNT(*) AS count FROM "${tableName}";`);
	return Number(rows?.[0]?.count || 0);
};

const verifyProductionTemplate = async (prisma) => {
	const tableRows = await prisma.$queryRawUnsafe("SELECT name FROM sqlite_master WHERE type = 'table';");
	const tableNames = new Set((tableRows || []).map((row) => row.name));
	const missingTables = REQUIRED_TABLES.filter((tableName) => !tableNames.has(tableName));
	if (missingTables.length > 0) {
		throw new Error(`Production bootstrap is missing required tables: ${missingTables.join(", ")}`);
	}

	const nonEmptyTables = [];
	for (const tableName of EMPTY_OPERATIONAL_TABLES) {
		const rowCount = await getCount(prisma, tableName);
		const expectedCount = tableName === "Customer" ? 1 : 0;
		if (rowCount !== expectedCount) {
			nonEmptyTables.push(`${tableName}=${rowCount}`);
		}
	}
	if (nonEmptyTables.length > 0) {
		throw new Error(`Production bootstrap contains operational data: ${nonEmptyTables.join(", ")}`);
	}

	const walkInRows = await prisma.$queryRawUnsafe(`SELECT phone FROM "Customer";`);
	if (walkInRows?.[0]?.phone !== "WALK-IN") {
		throw new Error("Production bootstrap must contain only the default walk-in customer.");
	}

	const appUserCount = await getCount(prisma, "AppUser");
	const appSettingCount = await getCount(prisma, "AppSetting");
	if (appUserCount !== 2 || appSettingCount !== 1) {
		throw new Error(
			`Production bootstrap defaults are invalid: AppUser=${appUserCount}, AppSetting=${appSettingCount}.`,
		);
	}
};

const run = async () => {
	await app.whenReady();
	await removeTemporaryFiles();
	await fs.writeFile(temporaryPath, "");
	runPrismaPush();
	process.env.DATABASE_URL = databaseUrl;

	const { closeDatabase, getPrismaClient, initializeDatabase } = await import("../src/database.js");
	try {
		const report = await initializeDatabase({
			restoreMissingSchemaFromBootstrap: false,
			backupBeforeMigration: false,
		});
		const prisma = await getPrismaClient();
		await verifyProductionTemplate(prisma);
		await prisma.$queryRawUnsafe("PRAGMA wal_checkpoint(TRUNCATE);");
		await closeDatabase();
		await removeBootstrapSidecars();
		await fs.copyFile(temporaryPath, bootstrapPath);
		console.log(
			JSON.stringify(
				{
					bootstrapPath,
					schemaVersion: report.toVersion,
					tablesAdded: report.tablesAdded,
					columnsAdded: report.columnsAdded,
					indexesAdded: report.indexesAdded,
				},
				null,
				2,
			),
		);
	} finally {
		await closeDatabase().catch(() => {});
		await removeTemporaryFiles();
	}
};

run()
	.then(() => app.exit(0))
	.catch(async (error) => {
		console.error("Production bootstrap generation failed:", error);
		await removeTemporaryFiles().catch(() => {});
		app.exit(1);
	});
