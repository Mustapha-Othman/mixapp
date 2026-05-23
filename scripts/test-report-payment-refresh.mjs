import { app } from "electron";
import {
	closeDatabase,
	createInvoice,
	createRepair,
	getPrismaClient,
	initializeDatabase,
	updateInvoice,
	updateInvoiceStatus,
} from "../src/database.js";
import { ReportService } from "../src/main/reportService.js";

const roundMoney = (value) => Math.round(Number.parseFloat(`${value ?? 0}`) * 100) / 100;
const toNumber = (value) => Number.parseFloat(`${value ?? 0}`) || 0;

const approxEqual = (left, right, tolerance = 0.06) =>
	Math.abs(roundMoney(left) - roundMoney(right)) <= tolerance;

const assertOrThrow = (condition, message) => {
	if (!condition) {
		throw new Error(message);
	}
};

const buildRangePayload = (startDate, endDate) => ({
	startDate: startDate.toISOString(),
	endDate: endDate.toISOString(),
	filters: {},
});

const run = async () => {
	await app.whenReady();
	await initializeDatabase();

	const prisma = await getPrismaClient();
	const reportService = new ReportService();
	const token = `${Date.now()}`;
	const now = new Date();
	const reportRange = buildRangePayload(
		new Date(now.getTime() - 10 * 60 * 1000),
		new Date(now.getTime() + 10 * 60 * 1000),
	);

	let customerId = null;
	let repairId = null;
	const invoiceIds = [];

	try {
		const customer = await prisma.customer.create({
			data: {
				name: `Payment Refresh ${token}`,
				phone: `+1555${token.slice(-7)}`,
				email: `payment-refresh-${token}@example.com`,
			},
			select: { id: true },
		});
		customerId = customer.id;

		const repair = await createRepair({
			customerId,
			deviceBrand: "Regression",
			deviceModel: `Model-${token}`,
			deviceColor: "Black",
			issueDescription: "Verify invoice payment refreshes dashboard and reports.",
			estimatedCost: 200,
			finalCost: 200,
			deposit: 0,
			laborCost: 0,
			status: "IN_REPAIR",
			receivedAt: now.toISOString(),
		});
		repairId = repair.id;

		const invoice = await createInvoice({
			repairJobId: repairId,
			subtotal: 200,
			taxRate: 0,
			discountAmount: 0,
			amountPaid: 0,
			status: "SENT",
			notes: `payment-refresh-${token}`,
		});
		invoiceIds.push(invoice.id);
		const invoiceTotal = roundMoney(toNumber(invoice.total, 0));
		const partialPayment = roundMoney(Math.max(1, invoiceTotal * 0.3));

		const getSnapshots = async () => {
			const [dashboard, daily] = await Promise.all([
				reportService.getFinancialDashboard({}, {}),
				reportService.getDailySalesSummary(reportRange, {}),
			]);
			return {
				dashboardRevenue: roundMoney(dashboard?.topRow?.todayRevenue || 0),
				dailyRevenue: roundMoney(
					toNumber(
						daily?.salesOverview?.totalRevenueIncludingRepairs,
						daily?.salesOverview?.netRevenue,
					),
				),
				dailyTransactions: toNumber(
					daily?.salesOverview?.totalTransactionsIncludingRepairs,
					daily?.salesOverview?.transactionsCount,
				),
			};
		};

		const before = await getSnapshots();

		await updateInvoice(invoice.id, {
			amountPaid: partialPayment,
		});
		const afterPartialInvoice = await prisma.invoice.findUnique({
			where: { id: invoice.id },
			select: {
				status: true,
				amountPaid: true,
				amountDue: true,
				paidAt: true,
			},
		});
		assertOrThrow(Boolean(afterPartialInvoice), "Invoice not found after partial payment.");
		assertOrThrow(
			afterPartialInvoice.status === "PARTIAL",
			`Expected PARTIAL after partial payment, got ${afterPartialInvoice.status}.`,
		);
		assertOrThrow(
			approxEqual(toNumber(afterPartialInvoice.amountPaid, 0), partialPayment),
			`Partial amountPaid mismatch. expected=${partialPayment}, actual=${toNumber(
				afterPartialInvoice.amountPaid,
				0,
			)}`,
		);
		assertOrThrow(
			Boolean(afterPartialInvoice.paidAt),
			"Partial payment should set paidAt for report/dash date calculations.",
		);

		const afterPartial = await getSnapshots();
		const partialDashboardDelta = roundMoney(
			afterPartial.dashboardRevenue - before.dashboardRevenue,
		);
		const partialDailyDelta = roundMoney(
			afterPartial.dailyRevenue - before.dailyRevenue,
		);
		const partialTransactionsDelta = toNumber(
			afterPartial.dailyTransactions - before.dailyTransactions,
		);

		assertOrThrow(
			approxEqual(partialDashboardDelta, partialPayment),
			`Dashboard revenue delta after partial payment mismatch. expected=${partialPayment}, actual=${partialDashboardDelta}`,
		);
		assertOrThrow(
			approxEqual(partialDailyDelta, partialPayment),
			`Daily report revenue delta after partial payment mismatch. expected=${partialPayment}, actual=${partialDailyDelta}`,
		);
		assertOrThrow(
			partialTransactionsDelta === 1,
			`Daily report transactions delta after partial payment mismatch. expected=1, actual=${partialTransactionsDelta}`,
		);

		await updateInvoiceStatus(invoice.id, "PAID");
		const afterPaidInvoice = await prisma.invoice.findUnique({
			where: { id: invoice.id },
			select: {
				status: true,
				amountPaid: true,
				amountDue: true,
				paidAt: true,
			},
		});
		assertOrThrow(Boolean(afterPaidInvoice), "Invoice not found after paid update.");
		assertOrThrow(
			afterPaidInvoice.status === "PAID",
			`Expected PAID after status update, got ${afterPaidInvoice.status}.`,
		);
		assertOrThrow(
			approxEqual(toNumber(afterPaidInvoice.amountPaid, 0), invoiceTotal),
			`Paid amountPaid mismatch. expected=${invoiceTotal}, actual=${toNumber(
				afterPaidInvoice.amountPaid,
				0,
			)}`,
		);
		assertOrThrow(
			approxEqual(toNumber(afterPaidInvoice.amountDue, 0), 0),
			`Paid amountDue mismatch. expected=0, actual=${toNumber(
				afterPaidInvoice.amountDue,
				0,
			)}`,
		);
		assertOrThrow(Boolean(afterPaidInvoice.paidAt), "PAID invoice should have paidAt.");

		const afterPaid = await getSnapshots();
		const paidDashboardDelta = roundMoney(
			afterPaid.dashboardRevenue - before.dashboardRevenue,
		);
		const paidDailyDelta = roundMoney(afterPaid.dailyRevenue - before.dailyRevenue);
		const paidTransactionsDelta = toNumber(
			afterPaid.dailyTransactions - before.dailyTransactions,
		);
		const incrementalPaidRevenue = roundMoney(
			afterPaid.dailyRevenue - afterPartial.dailyRevenue,
		);

		assertOrThrow(
			approxEqual(paidDashboardDelta, invoiceTotal),
			`Dashboard revenue delta after full payment mismatch. expected=${invoiceTotal}, actual=${paidDashboardDelta}`,
		);
		assertOrThrow(
			approxEqual(paidDailyDelta, invoiceTotal),
			`Daily report revenue delta after full payment mismatch. expected=${invoiceTotal}, actual=${paidDailyDelta}`,
		);
		assertOrThrow(
			paidTransactionsDelta === 1,
			`Daily report transactions should count one paid repair invoice. expected=1, actual=${paidTransactionsDelta}`,
		);
		assertOrThrow(
			approxEqual(incrementalPaidRevenue, roundMoney(invoiceTotal - partialPayment)),
			`Incremental revenue from PARTIAL -> PAID mismatch. expected=${roundMoney(
				invoiceTotal - partialPayment,
			)}, actual=${incrementalPaidRevenue}`,
		);

		const manualInvoice = await createInvoice({
			customerId,
			subtotal: 150,
			taxRate: 0,
			discountAmount: 0,
			amountPaid: 0,
			status: "SENT",
			notes: `manual-payment-refresh-${token}`,
		});
		invoiceIds.push(manualInvoice.id);
		const manualInvoiceTotal = roundMoney(toNumber(manualInvoice.total, 0));

		const beforeManualPaid = await getSnapshots();
		await updateInvoiceStatus(manualInvoice.id, "PAID");
		const afterManualInvoice = await prisma.invoice.findUnique({
			where: { id: manualInvoice.id },
			select: {
				status: true,
				amountPaid: true,
				amountDue: true,
				paidAt: true,
			},
		});
		assertOrThrow(Boolean(afterManualInvoice), "Manual invoice not found after paid update.");
		assertOrThrow(
			afterManualInvoice.status === "PAID",
			`Expected manual invoice status PAID, got ${afterManualInvoice.status}.`,
		);
		assertOrThrow(
			approxEqual(toNumber(afterManualInvoice.amountPaid, 0), manualInvoiceTotal),
			`Manual invoice amountPaid mismatch. expected=${manualInvoiceTotal}, actual=${toNumber(
				afterManualInvoice.amountPaid,
				0,
			)}`,
		);
		assertOrThrow(
			approxEqual(toNumber(afterManualInvoice.amountDue, 0), 0),
			`Manual invoice amountDue mismatch. expected=0, actual=${toNumber(
				afterManualInvoice.amountDue,
				0,
			)}`,
		);
		assertOrThrow(Boolean(afterManualInvoice.paidAt), "Manual PAID invoice should have paidAt.");

		const afterManualPaid = await getSnapshots();
		const manualDashboardDelta = roundMoney(
			afterManualPaid.dashboardRevenue - beforeManualPaid.dashboardRevenue,
		);
		const manualDailyDelta = roundMoney(
			afterManualPaid.dailyRevenue - beforeManualPaid.dailyRevenue,
		);
		const manualTransactionsDelta = toNumber(
			afterManualPaid.dailyTransactions - beforeManualPaid.dailyTransactions,
		);
		assertOrThrow(
			approxEqual(manualDashboardDelta, manualInvoiceTotal),
			`Dashboard delta for manual invoice payment mismatch. expected=${manualInvoiceTotal}, actual=${manualDashboardDelta}`,
		);
		assertOrThrow(
			approxEqual(manualDailyDelta, manualInvoiceTotal),
			`Daily report delta for manual invoice payment mismatch. expected=${manualInvoiceTotal}, actual=${manualDailyDelta}`,
		);
		assertOrThrow(
			manualTransactionsDelta === 1,
			`Transactions delta for manual invoice payment mismatch. expected=1, actual=${manualTransactionsDelta}`,
		);

		console.log("Report payment refresh test passed.");
		console.log(
			JSON.stringify(
				{
					invoiceTotal,
					partialPayment,
					manualInvoiceTotal,
					partialDashboardDelta,
					partialDailyDelta,
					paidDashboardDelta,
					paidDailyDelta,
					paidTransactionsDelta,
					manualDashboardDelta,
					manualDailyDelta,
					manualTransactionsDelta,
				},
				null,
				2,
			),
		);
	} finally {
		if (invoiceIds.length > 0) {
			await prisma.invoice
				.deleteMany({ where: { id: { in: invoiceIds } } })
				.catch(() => {});
		}
		if (repairId) {
			await prisma.repairJob.deleteMany({ where: { id: repairId } }).catch(() => {});
		}
		if (customerId) {
			await prisma.customer.deleteMany({ where: { id: customerId } }).catch(() => {});
		}
	}
};

run()
	.catch((error) => {
		console.error("Report payment refresh test failed:", error);
		process.exitCode = 1;
	})
	.finally(async () => {
		await closeDatabase().catch(() => {});
		app.exit(process.exitCode || 0);
	});
