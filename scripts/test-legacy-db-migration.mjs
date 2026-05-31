import assert from "node:assert/strict";
import fssync from "node:fs";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { app } from "electron";

const sourcePath = process.argv[2];
if (!sourcePath) {
	throw new Error("Usage: electron scripts/test-legacy-db-migration.mjs /path/to/database.sqlite");
}

const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "uno-legacy-db-"));
const testDbPath = path.join(tempDir, "database.sqlite");
await fs.copyFile(sourcePath, testDbPath);
process.env.DATABASE_URL = `file:${testDbPath}`;

await app.whenReady();
console.log("legacy-migration: app-ready");

const database = await import("../src/database.js");
const {
	initializeDatabase,
	closeDatabase,
	getPrismaClient,
	getSales,
	getRepairs,
	getInventory,
	getDashboardData,
	getIncomeReport,
	getInventoryReport,
	getRepairPerformance,
	createReturn,
	refundRepairPayment,
	runWithAuditContext,
} = database;

try {
	const migrationReport = await initializeDatabase();
	console.log("legacy-migration: initialized");
	const prisma = await getPrismaClient();

	const requiredTables = [
		"Debt",
		"DebtPayment",
		"RepairReturn",
		"RepairPartReturn",
		"InventoryAdjustment",
		"DamagedStock",
		"ExpenseCategoryOption",
		"schema_migrations",
		"migration_reports",
	];
	for (const tableName of requiredTables) {
		const rows = await prisma.$queryRawUnsafe(
			`SELECT name FROM sqlite_master WHERE type = 'table' AND name = ? LIMIT 1;`,
			tableName,
		);
		assert.equal(rows.length, 1, `${tableName} should exist after migration`);
	}

	const integrityRows = await prisma.$queryRawUnsafe(`PRAGMA integrity_check;`);
	assert.equal(integrityRows?.[0]?.integrity_check, "ok");
	const foreignKeyRows = await prisma.$queryRawUnsafe(`PRAGMA foreign_key_check;`);
	assert.equal(foreignKeyRows.length, 0);

	await getSales({ page: 1, pageSize: 10 });
	await getRepairs({ page: 1, pageSize: 10 });
	await getInventory({ page: 1, pageSize: 10 });
	await getDashboardData();
	await getIncomeReport({});
	await getInventoryReport();
	await getRepairPerformance({});
	console.log("legacy-migration: core-reads-ok");

	const saleRows = await prisma.$queryRawUnsafe(
		`SELECT s.id, si.id AS saleItemId, si.quantity
		 FROM "Sale" s
		 JOIN "SaleItem" si ON si."saleId" = s.id
		 WHERE s.status = 'COMPLETED'
		 LIMIT 1;`,
	);
	const adminRows = await prisma.$queryRawUnsafe(
		`SELECT id, username, role FROM "AppUser" WHERE username = 'admin' LIMIT 1;`,
	);
	const auditContext = {
		user: {
			id: adminRows?.[0]?.id || 1,
			username: adminRows?.[0]?.username || "admin",
			role: adminRows?.[0]?.role || "ADMIN",
		},
	};

	if (saleRows?.[0]) {
		await runWithAuditContext(auditContext, () =>
			createReturn({
				saleId: saleRows[0].id,
				items: [{ saleItemId: saleRows[0].saleItemId, quantity: 1 }],
				reason: "Migration smoke test",
				pin: "1234",
			}),
		);
	}
	console.log("legacy-migration: sale-return-ok");

	const repairRows = await prisma.$queryRawUnsafe(
		`SELECT r.id, i."amountPaid"
		 FROM "RepairJob" r
		 JOIN "Invoice" i ON i."repairJobId" = r.id
		 WHERE i.status <> 'VOID'
			   AND COALESCE(i."amountPaid", 0) > 0
		 LIMIT 1;`,
	);
	if (repairRows?.[0]) {
		await runWithAuditContext(auditContext, () =>
			refundRepairPayment(repairRows[0].id, {
				amount: 1,
				reason: "Migration smoke test",
				pin: "1234",
			}),
		);
	}
	console.log("legacy-migration: repair-refund-ok");

	const badNumberRows = await prisma.$queryRawUnsafe(
		`SELECT
		   (SELECT COUNT(*) FROM "Sale" WHERE "finalAmount" IS NULL OR "totalAmount" IS NULL) +
		   (SELECT COUNT(*) FROM "Invoice" WHERE "total" IS NULL OR "amountDue" IS NULL OR "amountPaid" IS NULL) AS count;`,
	);
	assert.equal(badNumberRows?.[0]?.count, 0);

	console.log(
		JSON.stringify(
			{
				testDbPath,
				migrationReport,
			},
			null,
			2,
		),
	);
} finally {
	await closeDatabase().catch(() => {});
	if (fssync.existsSync(tempDir)) {
		await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
	}
	app.exit(0);
}
