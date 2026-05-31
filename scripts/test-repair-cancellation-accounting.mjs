import { app } from "electron";
import {
	closeDatabase,
	createInvoice,
	createRepair,
	deleteRepair,
	getPrismaClient,
	initializeDatabase,
	updateRepairStatus,
} from "../src/database.js";

const assertOrThrow = (condition, message) => {
	if (!condition) throw new Error(message);
};
const number = (value) => Number.parseFloat(`${value ?? 0}`) || 0;

const run = async () => {
	await app.whenReady();
	await initializeDatabase();
	const prisma = await getPrismaClient();
	const token = `${Date.now()}`;
	const ids = {
		customers: [],
		repairs: [],
		invoices: [],
		inventory: [],
		parts: [],
	};

	const createCase = async (suffix, amountPaid) => {
		const customer = await prisma.customer.create({
			data: {
				name: `Repair cancel ${suffix} ${token}`,
				phone: `+2012${token.slice(-8)}${suffix.length}`,
			},
		});
		ids.customers.push(customer.id);
		const inventory = await prisma.inventoryItem.create({
			data: {
				name: `Cancel Part ${suffix} ${token}`,
				sku: `CAN-${suffix}-${token}`,
				category: "Regression",
				type: "BOTH",
				quantity: 9,
				minQuantity: 0,
				costPrice: 100,
				sellPrice: 150,
			},
		});
		ids.inventory.push(inventory.id);
		const repair = await createRepair({
			customerId: customer.id,
			deviceBrand: "Regression",
			deviceModel: suffix,
			deviceColor: "Black",
			issueDescription: "Cancellation accounting regression.",
			estimatedCost: 300,
			finalCost: 300,
			deposit: 0,
			laborCost: 150,
			status: "READY",
		});
		ids.repairs.push(repair.id);
		const part = await prisma.repairJobPart.create({
			data: {
				repairJobId: repair.id,
				inventoryItemId: inventory.id,
				partName: inventory.name,
				quantity: 1,
				unitCost: 150,
				inventoryCost: 100,
			},
		});
		ids.parts.push(part.id);
		const invoice = await createInvoice({
			repairJobId: repair.id,
			subtotal: 300,
			taxRate: 0,
			discountAmount: 0,
			amountPaid,
			status: amountPaid > 0 ? undefined : "SENT",
		});
		ids.invoices.push(invoice.id);
		return { repair, invoice, inventory };
	};

	try {
		const unpaid = await createCase("unpaid", 0);
		await deleteRepair(unpaid.repair.id);
		const unpaidInvoice = await prisma.invoice.findUnique({
			where: { id: unpaid.invoice.id },
		});
		const unpaidRefunds = number(
			(
				await prisma.$queryRawUnsafe(
					`SELECT COUNT(*) as total FROM "RefundRecord" WHERE "invoiceId" = ?`,
					unpaid.invoice.id,
				)
			)?.[0]?.total,
		);
		assertOrThrow(unpaidInvoice.status === "VOID", "Unpaid invoice was not voided.");
		assertOrThrow(unpaidRefunds === 0, "Unpaid invoice created financial refund.");

		const partial = await createCase("partial", 120);
		await deleteRepair(partial.repair.id);
		const partialInvoice = await prisma.invoice.findUnique({
			where: { id: partial.invoice.id },
		});
		const partialRefund = (
			await prisma.$queryRawUnsafe(
				`SELECT amount FROM "RefundRecord" WHERE "invoiceId" = ? ORDER BY id DESC LIMIT 1`,
				partial.invoice.id,
			)
		)?.[0];
		assertOrThrow(partialInvoice.status === "VOID", "Partial invoice was not voided.");
		assertOrThrow(number(partialRefund?.amount) === 120, "Partial refund amount mismatch.");

		const paid = await createCase("paid", 300);
		await updateRepairStatus(paid.repair.id, "CANCELLED");
		const paidInvoice = await prisma.invoice.findUnique({
			where: { id: paid.invoice.id },
		});
		const paidRefund = (
			await prisma.$queryRawUnsafe(
				`SELECT amount FROM "RefundRecord" WHERE "invoiceId" = ? ORDER BY id DESC LIMIT 1`,
				paid.invoice.id,
			)
		)?.[0];
		assertOrThrow(paidInvoice.status === "VOID", "Paid invoice was not voided.");
		assertOrThrow(number(paidRefund?.amount) === 300, "Full refund amount mismatch.");

		const legacyCancelled = await createCase("legacy-cancelled", 300);
		await prisma.repairJob.update({
			where: { id: legacyCancelled.repair.id },
			data: { status: "CANCELLED" },
		});
		await updateRepairStatus(legacyCancelled.repair.id, "CANCELLED");
		const legacyRefund = (
			await prisma.$queryRawUnsafe(
				`SELECT amount FROM "RefundRecord" WHERE "invoiceId" = ? ORDER BY id DESC LIMIT 1`,
				legacyCancelled.invoice.id,
			)
		)?.[0];
		assertOrThrow(
			number(legacyRefund?.amount) === 300,
			"Re-applying cancelled status did not repair legacy invoice state.",
		);

		for (const inventoryId of ids.inventory) {
			const restored = await prisma.inventoryItem.findUnique({
				where: { id: inventoryId },
			});
			assertOrThrow(number(restored.quantity) === 10, "Stock was not restored once.");
		}

		console.log("Repair cancellation accounting test passed.");
	} finally {
		for (const invoiceId of ids.invoices) {
			await prisma
				.$executeRawUnsafe(
					`DELETE FROM "DebtPayment" WHERE debt_id IN (
				   SELECT id FROM "Debt" WHERE notes LIKE ?
				 )`,
					`%AUTO_DEBT|invoiceId=${invoiceId}%`,
				)
				.catch(() => {});
			await prisma
				.$executeRawUnsafe(`DELETE FROM "Debt" WHERE notes LIKE ?`, `%AUTO_DEBT|invoiceId=${invoiceId}%`)
				.catch(() => {});
			await prisma.$executeRawUnsafe(`DELETE FROM "RepairPartReturn" WHERE "invoiceId" = ?`, invoiceId).catch(() => {});
			await prisma.$executeRawUnsafe(`DELETE FROM "RepairReturn" WHERE "invoiceId" = ?`, invoiceId).catch(() => {});
		}
		for (const invoiceId of ids.invoices) {
			await prisma.$executeRawUnsafe(`DELETE FROM "RefundRecord" WHERE "invoiceId" = ?`, invoiceId).catch(() => {});
		}
		await prisma.invoice.deleteMany({ where: { id: { in: ids.invoices } } }).catch(() => {});
		await prisma.repairJobPart.deleteMany({ where: { id: { in: ids.parts } } }).catch(() => {});
		await prisma.repairJob.deleteMany({ where: { id: { in: ids.repairs } } }).catch(() => {});
		await prisma.inventoryItem.deleteMany({ where: { id: { in: ids.inventory } } }).catch(() => {});
		await prisma.customer.deleteMany({ where: { id: { in: ids.customers } } }).catch(() => {});
		await closeDatabase();
		app.quit();
	}
};

run().catch(async (error) => {
	console.error(error);
	await closeDatabase().catch(() => {});
	app.exit(1);
});
