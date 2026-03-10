import { app } from "electron";
import {
	closeDatabase,
	createSale,
	getAuthUsers,
	getPrismaClient,
	initializeDatabase,
} from "../src/database.js";
import { ReportService } from "../src/main/reportService.js";

const roundMoney = (value) => Math.round(Number.parseFloat(`${value ?? 0}`) * 100) / 100;
const toNumber = (value) => Number.parseFloat(`${value ?? 0}`) || 0;
const normalizeText = (value) => `${value ?? ""}`.trim();

const minutesFrom = (baseDate, deltaMinutes) =>
	new Date(baseDate.getTime() + deltaMinutes * 60 * 1000);

const approxEqual = (left, right, tolerance = 0.06) =>
	Math.abs(roundMoney(left) - roundMoney(right)) <= tolerance;

const assertOrThrow = (condition, message) => {
	if (!condition) {
		throw new Error(message);
	}
};

const findUserByUsername = (users, username) =>
	users.find(
		(user) => normalizeText(user?.username).toLowerCase() === username.toLowerCase(),
	);

const buildRangePayload = (startDate, endDate) => ({
	startDate: startDate.toISOString(),
	endDate: endDate.toISOString(),
	filters: {},
});

const run = async () => {
	await app.whenReady();
	await initializeDatabase();

	const prisma = await getPrismaClient();
	const users = await getAuthUsers();
	const adminUser = findUserByUsername(users, "admin");
	const cashierUser = findUserByUsername(users, "cashier");
	assertOrThrow(Boolean(adminUser), "Admin user not found.");
	assertOrThrow(Boolean(cashierUser), "Cashier user not found.");

	const reportService = new ReportService();
	const now = new Date();
	const rangeStart = minutesFrom(now, -2);
	const rangeEnd = minutesFrom(now, 2);
	const reportPayload = buildRangePayload(rangeStart, rangeEnd);

	const [adminBefore, cashierBefore] = await Promise.all([
		reportService.getDailySalesSummary(reportPayload, { user: adminUser }),
		reportService.getDailySalesSummary(reportPayload, { user: cashierUser }),
	]);

	const token = `${Date.now()}`;
	const testItem = await prisma.inventoryItem.create({
		data: {
			name: `Scope Test Item ${token}`,
			sku: `SCOPE-${token}`,
			category: "ACCESSORY",
			type: "FOR_SALE",
			costPrice: 3,
			sellPrice: 50,
			quantity: 200,
			minQuantity: 1,
		},
		select: { id: true },
	});

	const adminSaleAmount = 50;
	const cashierSaleAmount = 30;
	const adminSale = await createSale({
		cashierName: adminUser.username,
		paidAt: minutesFrom(now, -0.6).toISOString(),
		paymentMethod: "CASH",
		payments: [{ method: "CASH", amount: adminSaleAmount }],
		taxEnabled: false,
		taxRate: 0,
		discountAmount: 0,
		items: [{ inventoryItemId: testItem.id, quantity: 1, unitPrice: adminSaleAmount }],
		notes: `report-scope-admin-${token}`,
	});
	const cashierSale = await createSale({
		cashierName: cashierUser.username,
		paidAt: minutesFrom(now, -0.5).toISOString(),
		paymentMethod: "CASH",
		payments: [{ method: "CASH", amount: cashierSaleAmount }],
		taxEnabled: false,
		taxRate: 0,
		discountAmount: 0,
		items: [{ inventoryItemId: testItem.id, quantity: 1, unitPrice: cashierSaleAmount }],
		notes: `report-scope-cashier-${token}`,
	});
	await prisma.$executeRawUnsafe(
		`UPDATE "Sale" SET "cashierName" = ? WHERE id = ?`,
		adminUser.username,
		adminSale.id,
	);
	await prisma.$executeRawUnsafe(
		`UPDATE "Sale" SET "cashierName" = ? WHERE id = ?`,
		cashierUser.username,
		cashierSale.id,
	);

	const openedAt = minutesFrom(now, -0.4).toISOString();
	const closedAt = minutesFrom(now, -0.2).toISOString();
	await prisma.$executeRawUnsafe(
		`INSERT INTO "cash_register_sessions"
		 ("opened_by", "opened_at", "closed_by", "closed_at", "opening_float", "expected_cash", "actual_cash", "cash_difference", "total_cash_sales", "total_card_sales", "total_mobile_sales", "total_refunds", "notes", "status")
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		adminUser.id,
		openedAt,
		adminUser.id,
		closedAt,
		100,
		150,
		150,
		0,
		adminSaleAmount,
		0,
		0,
		0,
		`report-scope-session-admin-${token}`,
		"closed",
	);
	await prisma.$executeRawUnsafe(
		`INSERT INTO "cash_register_sessions"
		 ("opened_by", "opened_at", "closed_by", "closed_at", "opening_float", "expected_cash", "actual_cash", "cash_difference", "total_cash_sales", "total_card_sales", "total_mobile_sales", "total_refunds", "notes", "status")
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		cashierUser.id,
		openedAt,
		cashierUser.id,
		closedAt,
		70,
		100,
		100,
		0,
		cashierSaleAmount,
		0,
		0,
		0,
		`report-scope-session-cashier-${token}`,
		"closed",
	);

	const [adminAfter, cashierAfter] = await Promise.all([
		reportService.getDailySalesSummary(reportPayload, { user: adminUser }),
		reportService.getDailySalesSummary(reportPayload, { user: cashierUser }),
	]);

	const adminNetDelta = roundMoney(
		adminAfter.salesOverview.netRevenue - adminBefore.salesOverview.netRevenue,
	);
	const cashierNetDelta = roundMoney(
		cashierAfter.salesOverview.netRevenue - cashierBefore.salesOverview.netRevenue,
	);
	const expectedAdminNetDelta = roundMoney(
		toNumber(adminSale.finalAmount) + toNumber(cashierSale.finalAmount),
	);
	const expectedCashierNetDelta = roundMoney(toNumber(cashierSale.finalAmount));

	assertOrThrow(
		approxEqual(adminNetDelta, expectedAdminNetDelta),
		`Admin net delta mismatch. expected=${expectedAdminNetDelta}, actual=${adminNetDelta}`,
	);
	assertOrThrow(
		approxEqual(cashierNetDelta, expectedCashierNetDelta),
		`Cashier net delta mismatch. expected=${expectedCashierNetDelta}, actual=${cashierNetDelta}`,
	);

	const adminOpeningDelta = roundMoney(
		adminAfter.cashRegisterReconciliation.openingFloat -
			adminBefore.cashRegisterReconciliation.openingFloat,
	);
	const cashierOpeningDelta = roundMoney(
		cashierAfter.cashRegisterReconciliation.openingFloat -
			cashierBefore.cashRegisterReconciliation.openingFloat,
	);
	assertOrThrow(
		approxEqual(adminOpeningDelta, 170),
		`Admin opening float delta mismatch. expected=170, actual=${adminOpeningDelta}`,
	);
	assertOrThrow(
		approxEqual(cashierOpeningDelta, 70),
		`Cashier opening float delta mismatch. expected=70, actual=${cashierOpeningDelta}`,
	);

	const allowedCashierNames = new Set(
		[cashierUser.username, cashierUser.displayName]
			.map((entry) => normalizeText(entry).toLowerCase())
			.filter(Boolean),
	);
	const invalidCashierRows = (cashierAfter.staffPerformance || []).filter((row) => {
		const rowName = normalizeText(row.cashier).toLowerCase();
		return rowName && !allowedCashierNames.has(rowName);
	});
	assertOrThrow(
		invalidCashierRows.length === 0,
		`Cashier staff performance leaked rows for other users: ${invalidCashierRows
			.map((row) => row.cashier)
			.join(", ")}`,
	);

	console.log("Report scope test passed.");
	console.log(
		JSON.stringify(
			{
				adminNetDelta,
				cashierNetDelta,
				expectedAdminNetDelta,
				expectedCashierNetDelta,
				adminOpeningDelta,
				cashierOpeningDelta,
			},
			null,
			2,
		),
	);
};

run()
	.catch((error) => {
		console.error("Report scope test failed:", error);
		process.exitCode = 1;
	})
	.finally(async () => {
		await closeDatabase().catch(() => {});
		app.exit(process.exitCode || 0);
	});
