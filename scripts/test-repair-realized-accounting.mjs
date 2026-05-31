import { app } from "electron";
import {
	addDebtPayment,
	closeDatabase,
	createInvoice,
	createRepair,
	getPrismaClient,
	initializeDatabase,
	updateInvoice,
	updateRepairStatus,
} from "../src/database.js";
import { createReportService } from "../src/main/reportService.js";

const assertOrThrow = (condition, message) => {
	if (!condition) throw new Error(message);
};
const money = (value) => Math.round((Number(value) || 0) * 100) / 100;

const run = async () => {
	await app.whenReady();
	await initializeDatabase();
	const prisma = await getPrismaClient();
	const reports = createReportService();
	const token = `${Date.now()}`;
	const created = {
		customerIds: [],
		repairIds: [],
		invoiceIds: [],
		partIds: [],
		inventoryIds: [],
	};

	const createCustomer = async (suffix) => {
		const customer = await prisma.customer.create({
			data: {
				name: `Repair Accounting ${suffix} ${token}`,
				phone: `+2010${token.slice(-8)}${suffix.length}`,
			},
		});
		created.customerIds.push(customer.id);
		return customer;
	};

	const createRepairCase = async ({ suffix, laborCost, finalCost, parts = [], amountPaid = 0 }) => {
		const customer = await createCustomer(suffix);
		const repair = await createRepair({
			customerId: customer.id,
			deviceBrand: "Regression",
			deviceModel: suffix,
			deviceColor: "Black",
			issueDescription: "Accounting recognition regression.",
			estimatedCost: finalCost,
			finalCost,
			deposit: 0,
			laborCost,
			status: "READY",
		});
		created.repairIds.push(repair.id);
		for (const [index, part] of parts.entries()) {
			const inventory = await prisma.inventoryItem.create({
				data: {
					name: `Accounting Part ${suffix}-${index}-${token}`,
					sku: `ACC-${suffix}-${index}-${token}`,
					category: "Regression",
					type: "BOTH",
					quantity: 10,
					minQuantity: 0,
					costPrice: part.cost,
					sellPrice: part.sale,
				},
			});
			created.inventoryIds.push(inventory.id);
			const repairPart = await prisma.repairJobPart.create({
				data: {
					repairJobId: repair.id,
					inventoryItemId: inventory.id,
					partName: inventory.name,
					quantity: 1,
					unitCost: part.sale,
					inventoryCost: part.cost,
				},
			});
			created.partIds.push(repairPart.id);
		}
		const invoice = await createInvoice({
			repairJobId: repair.id,
			subtotal: finalCost,
			taxRate: 0,
			discountAmount: 0,
			amountPaid,
			status: amountPaid > 0 ? undefined : "SENT",
		});
		created.invoiceIds.push(invoice.id);
		return { repair, invoice };
	};

	try {
		const range = {
			startDate: new Date(Date.now() - 60_000).toISOString(),
			endDate: new Date(Date.now() + 60_000).toISOString(),
		};
		const laborOnly = await createRepairCase({
			suffix: "labor-only",
			laborCost: 800,
			finalCost: 800,
		});
		let report = await reports.getRepairJobsFinancialReport(range);
		let row = report.rows.find((item) => item.repairId === laborOnly.repair.id);
		assertOrThrow(row.actualRevenue === 0, "Unpaid labor repair recognized revenue.");
		assertOrThrow(row.actualProfit === 0, "Unpaid labor repair recognized profit.");
		assertOrThrow(row.expectedRevenue === 800, "Expected revenue mismatch.");
		assertOrThrow(row.amountDue === 800, "Remaining balance mismatch.");

		await updateInvoice(laborOnly.invoice.id, { amountPaid: 300 });
		report = await reports.getRepairJobsFinancialReport(range);
		row = report.rows.find((item) => item.repairId === laborOnly.repair.id);
		assertOrThrow(row.actualRevenue === 300, "Partial labor payment revenue mismatch.");
		assertOrThrow(row.actualProfit === 300, "Partial labor payment profit mismatch.");
		assertOrThrow(row.amountDue === 500, "Partial labor payment due mismatch.");

		const withPart = await createRepairCase({
			suffix: "with-part",
			laborCost: 200,
			finalCost: 700,
			parts: [{ cost: 300, sale: 500 }],
		});
		report = await reports.getRepairJobsFinancialReport(range);
		row = report.rows.find((item) => item.repairId === withPart.repair.id);
		assertOrThrow(row.actualRevenue === 0, "Unpaid parts repair recognized revenue.");
		assertOrThrow(row.actualProfit === 0, "Unpaid parts repair recognized profit.");
		assertOrThrow(row.expectedRevenue === 700, "Parts expected revenue mismatch.");
		assertOrThrow(row.expectedProfit === 400, "Parts expected profit mismatch.");

		await updateInvoice(withPart.invoice.id, { amountPaid: 350 });
		report = await reports.getRepairJobsFinancialReport(range);
		row = report.rows.find((item) => item.repairId === withPart.repair.id);
		assertOrThrow(row.actualRevenue === 350, "Partial parts revenue mismatch.");
		assertOrThrow(row.actualProfit === 200, "Partial parts profit mismatch.");
		assertOrThrow(row.amountDue === 350, "Partial parts due mismatch.");

		const deliveredUnpaid = await createRepairCase({
			suffix: "delivered-unpaid",
			laborCost: 500,
			finalCost: 500,
		});
		await updateRepairStatus(deliveredUnpaid.repair.id, "DELIVERED");
		const deliveredInvoice = await prisma.invoice.findUnique({
			where: { id: deliveredUnpaid.invoice.id },
		});
		assertOrThrow(
			deliveredInvoice.status === "SENT" && money(deliveredInvoice.amountPaid) === 0,
			"Delivery changed unpaid invoice payment state.",
		);
		const debt = await prisma.debt.findFirst({
			where: {
				notes: { contains: `AUTO_DEBT|invoiceId=${deliveredUnpaid.invoice.id}` },
			},
		});
		assertOrThrow(debt && money(debt.remainingAmount) === 500, "Delivery debt missing.");

		await addDebtPayment(debt.id, {
			paymentAmount: 200,
			paymentMethod: "CASH",
		});
		const syncedInvoice = await prisma.invoice.findUnique({
			where: { id: deliveredUnpaid.invoice.id },
		});
		assertOrThrow(
			syncedInvoice.status === "PARTIAL" &&
				money(syncedInvoice.amountPaid) === 200 &&
				money(syncedInvoice.amountDue) === 300,
			"Debt payment did not sync invoice.",
		);
		report = await reports.getRepairJobsFinancialReport(range);
		row = report.rows.find((item) => item.repairId === deliveredUnpaid.repair.id);
		assertOrThrow(row.actualRevenue === 200, "Debt collection revenue mismatch.");
		assertOrThrow(row.actualProfit === 200, "Debt collection profit mismatch.");

		console.log("Repair realized accounting test passed.");
	} finally {
		if (created.invoiceIds.length) {
			for (const invoiceId of created.invoiceIds) {
				await prisma
					.$executeRawUnsafe(
						`DELETE FROM "DebtPayment"
					 WHERE debt_id IN (SELECT id FROM "Debt" WHERE notes LIKE ?)`,
						`%AUTO_DEBT|invoiceId=${invoiceId}%`,
					)
					.catch(() => {});
				await prisma
					.$executeRawUnsafe(`DELETE FROM "Debt" WHERE notes LIKE ?`, `%AUTO_DEBT|invoiceId=${invoiceId}%`)
					.catch(() => {});
			}
			await prisma.invoice
				.deleteMany({
					where: { id: { in: created.invoiceIds } },
				})
				.catch(() => {});
		}
		if (created.partIds.length) {
			await prisma.repairJobPart
				.deleteMany({
					where: { id: { in: created.partIds } },
				})
				.catch(() => {});
		}
		if (created.repairIds.length) {
			await prisma.repairJob
				.deleteMany({
					where: { id: { in: created.repairIds } },
				})
				.catch(() => {});
		}
		if (created.inventoryIds.length) {
			await prisma.inventoryItem
				.deleteMany({
					where: { id: { in: created.inventoryIds } },
				})
				.catch(() => {});
		}
		if (created.customerIds.length) {
			await prisma.customer
				.deleteMany({
					where: { id: { in: created.customerIds } },
				})
				.catch(() => {});
		}
		await closeDatabase();
		app.quit();
	}
};

run().catch(async (error) => {
	console.error(error);
	await closeDatabase().catch(() => {});
	app.exit(1);
});
