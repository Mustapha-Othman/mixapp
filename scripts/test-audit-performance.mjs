import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { app } from "electron";

let tempDir = "";
let database;

const toSqliteTimestamp = (date) => {
	const pad = (value) => `${value}`.padStart(2, "0");
	return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(
		date.getMinutes(),
	)}:${pad(date.getSeconds())}`;
};

const run = async () => {
	tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "uno-audit-performance-"));
	const databasePath = path.join(tempDir, "database.sqlite");
	await fs.copyFile(path.resolve("prisma/bootstrap.db"), databasePath);
	process.env.DATABASE_URL = `file:${databasePath}`;
	await app.whenReady();
	database = await import("../src/database.js");
	await database.initializeDatabase({ backupBeforeMigration: false });
	const fastPathReport = await database.initializeDatabase({ backupBeforeMigration: false });
	assert.equal(fastPathReport.maintenanceMode, "fast");
	const prisma = await database.getPrismaClient();
	const user = await prisma.appUser.findFirst({ where: { role: "ADMIN" } });
	assert.ok(user, "default admin should exist");
	const { ReportService } = await import("../src/main/reportService.js");
	const [bootstrap, dashboard] = await Promise.all([
		database.getBootstrapData(),
		new ReportService().getFinancialDashboard({}, { user }),
	]);
	const bootstrapResponse = { ...bootstrap, dashboard };
	assert.ok(bootstrapResponse.dashboard.topRow, "bootstrap should include the financial dashboard top row");
	assert.ok(bootstrapResponse.dashboard.middleRow, "bootstrap should include the financial dashboard middle row");
	assert.ok(bootstrapResponse.dashboard.bottomRow, "bootstrap should include the financial dashboard bottom row");
	assert.ok(Array.isArray(bootstrapResponse.lowStockPreview), "bootstrap should include low-stock preview rows");
	const dashboardFocus = await database.getDashboardFocus();
	assert.ok(dashboardFocus.activeDebts, "dashboard focus should include active debts");
	assert.ok(Array.isArray(dashboardFocus.openRepairs), "dashboard focus should include repair rows");
	const timestamp = toSqliteTimestamp(new Date());
	const insert = async (action, newValue = null, details = null) =>
		prisma.$executeRawUnsafe(
			`INSERT INTO audit_logs
			 (timestamp, user_id, user_name, user_role, action, module, new_value, details)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?);`,
			timestamp,
			user.id,
			user.username,
			user.role,
			action,
			"PerformanceTest",
			newValue,
			details,
		);

	await insert("SALE_COMPLETED", JSON.stringify({ finalAmount: 100 }));
	await insert("USER_LOGIN");
	await insert("DELETE_TEST", null, "[FLAGGED] performance test");

	const summary = await database.getAuditLogSummary();
	assert.equal(summary.totalActionsToday, 3);
	const activity = await database.getCashierActivityDashboard();
	const admin = activity.rows.find((row) => row.userId === user.id);
	assert.ok(admin, "admin activity row should exist");
	assert.equal(admin.salesToday, 1);
	assert.equal(admin.revenueHandled, 100);
	assert.equal(admin.loginLogoutTimes.length, 1);
	assert.equal(admin.suspiciousActions.length, 1);

	console.log("Audit performance regression test passed.");
};

run()
	.catch((error) => {
		console.error("Audit performance regression test failed:", error);
		process.exitCode = 1;
	})
	.finally(async () => {
		if (database) {
			await database.closeDatabase().catch(() => undefined);
		}
		if (tempDir) {
			await fs.rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
		}
		app.exit(process.exitCode || 0);
	});
