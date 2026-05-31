import { app } from "electron";
import {
	addDebtPayment,
	closeDatabase,
	createSale,
	getPrismaClient,
	initializeDatabase,
	updateInvoice,
} from "../src/database.js";

const roundMoney = (value) => Math.round(Number.parseFloat(`${value ?? 0}`) * 100) / 100;
const toNumber = (value) => Number.parseFloat(`${value ?? 0}`) || 0;
const approxEqual = (left, right, tolerance = 0.01) => Math.abs(roundMoney(left) - roundMoney(right)) <= tolerance;
const assertOrThrow = (condition, message) => {
	if (!condition) {
		throw new Error(message);
	}
};

const sumRows = async (prisma, sql, ...params) => {
	const rows = await prisma.$queryRawUnsafe(sql, ...params);
	return roundMoney(rows?.[0]?.total || 0);
};

const run = async () => {
	await app.whenReady();
	await initializeDatabase();
	const prisma = await getPrismaClient();
	const token = `${Date.now()}`;

	let customerId = null;
	let inventoryItemId = null;
	let saleId = null;
	let invoiceId = null;
	let debtId = null;

	try {
		const customer = await prisma.customer.create({
			data: {
				name: `Credit Accounting ${token}`,
				phone: `+2010${token.slice(-8)}`,
				email: `credit-accounting-${token}@example.com`,
			},
			select: { id: true },
		});
		customerId = customer.id;

		const item = await prisma.inventoryItem.create({
			data: {
				name: `Credit Test Item ${token}`,
				sku: `CREDIT-${token}`,
				category: "Regression",
				type: "FOR_SALE",
				costPrice: 400,
				sellPrice: 1000,
				quantity: 5,
				minQuantity: 0,
			},
			select: { id: true },
		});
		inventoryItemId = item.id;

		const sale = await createSale({
			customerId,
			items: [{ inventoryItemId, quantity: 1, unitPrice: 1000 }],
			payments: [{ method: "CASH", amount: 500 }],
			paymentMethod: "CASH",
			taxEnabled: false,
			debitDueDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
		});
		saleId = sale.id;
		invoiceId = sale.invoice?.id;
		assertOrThrow(invoiceId, "Sale did not create a linked invoice.");

		let invoice = await prisma.invoice.findUnique({ where: { id: invoiceId } });
		assertOrThrow(invoice.status === "PARTIAL", `Expected PARTIAL, got ${invoice.status}.`);
		assertOrThrow(approxEqual(invoice.amountPaid, 500), "Initial paid amount should be 500.");
		assertOrThrow(approxEqual(invoice.amountDue, 500), "Initial due amount should be 500.");

		let debtRows = await prisma.$queryRawUnsafe(
			`SELECT * FROM "Debt" WHERE notes LIKE ? LIMIT 1`,
			`%AUTO_DEBT|invoiceId=${invoiceId}%`,
		);
		debtId = toNumber(debtRows?.[0]?.id, 0);
		assertOrThrow(debtId > 0, "Linked debt was not created.");
		assertOrThrow(approxEqual(debtRows[0].remaining_amount, 500), "Debt remaining should be 500.");

		await updateInvoice(invoiceId, { amountPaid: 800, paymentMethod: "CASH" });
		invoice = await prisma.invoice.findUnique({ where: { id: invoiceId } });
		assertOrThrow(approxEqual(invoice.amountPaid, 800), "Invoice paid after invoice payment should be 800.");
		assertOrThrow(approxEqual(invoice.amountDue, 200), "Invoice due after invoice payment should be 200.");

		let debtPaymentTotal = await sumRows(
			prisma,
			`SELECT COALESCE(SUM(payment_amount), 0) as total FROM "DebtPayment" WHERE debt_id = ?`,
			debtId,
		);
		assertOrThrow(approxEqual(debtPaymentTotal, 300), `Expected debt payments 300, got ${debtPaymentTotal}.`);

		await addDebtPayment(debtId, { paymentAmount: 200, paymentMethod: "CASH" });
		invoice = await prisma.invoice.findUnique({ where: { id: invoiceId } });
		debtRows = await prisma.$queryRawUnsafe(`SELECT * FROM "Debt" WHERE id = ?`, debtId);
		assertOrThrow(invoice.status === "PAID", `Expected PAID after final debt payment, got ${invoice.status}.`);
		assertOrThrow(approxEqual(invoice.amountPaid, 1000), "Final invoice paid should be 1000.");
		assertOrThrow(approxEqual(invoice.amountDue, 0), "Final invoice due should be 0.");
		assertOrThrow(debtRows[0].status === "PAID", `Expected linked debt PAID, got ${debtRows[0].status}.`);
		assertOrThrow(approxEqual(debtRows[0].remaining_amount, 0), "Final debt remaining should be 0.");

		debtPaymentTotal = await sumRows(
			prisma,
			`SELECT COALESCE(SUM(payment_amount), 0) as total FROM "DebtPayment" WHERE debt_id = ?`,
			debtId,
		);
		const salePaymentTotal = await sumRows(
			prisma,
			`SELECT COALESCE(SUM(amount), 0) as total FROM "SalePayment" WHERE "saleId" = ?`,
			saleId,
		);
		assertOrThrow(approxEqual(debtPaymentTotal, 500), `Expected debt payments 500, got ${debtPaymentTotal}.`);
		assertOrThrow(
			approxEqual(salePaymentTotal, 1000),
			`Expected collected sale payments 1000, got ${salePaymentTotal}.`,
		);

		console.log("Credit invoice accounting test passed.");
	} finally {
		if (debtId) {
			await prisma.$executeRawUnsafe(`DELETE FROM "DebtPayment" WHERE debt_id = ?`, debtId).catch(() => {});
			await prisma.$executeRawUnsafe(`DELETE FROM "Debt" WHERE id = ?`, debtId).catch(() => {});
		}
		if (saleId) {
			await prisma.$executeRawUnsafe(`DELETE FROM "SalePayment" WHERE "saleId" = ?`, saleId).catch(() => {});
			await prisma.sale.deleteMany({ where: { id: saleId } }).catch(() => {});
		}
		if (invoiceId) {
			await prisma.invoice.deleteMany({ where: { id: invoiceId } }).catch(() => {});
		}
		if (inventoryItemId) {
			await prisma.inventoryItem.deleteMany({ where: { id: inventoryItemId } }).catch(() => {});
		}
		if (customerId) {
			await prisma.customer.deleteMany({ where: { id: customerId } }).catch(() => {});
		}
		await closeDatabase().catch(() => {});
	}
};

run().catch(async (error) => {
	console.error(error);
	await closeDatabase().catch(() => {});
	process.exit(1);
});
