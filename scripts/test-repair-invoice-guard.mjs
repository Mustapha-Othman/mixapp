import { app } from "electron";
import {
	closeDatabase,
	createInvoice,
	createRepair,
	getPrismaClient,
	initializeDatabase,
	updateInvoice,
	updateInvoiceStatus,
	updateRepairStatus,
} from "../src/database.js";

const toNumber = (value) => Number.parseFloat(`${value ?? 0}`) || 0;
const assertOrThrow = (condition, message) => {
	if (!condition) throw new Error(message);
};

const countLinkedDebts = async (prisma, invoiceId) =>
	toNumber(
		(
			await prisma.$queryRawUnsafe(
				`SELECT COUNT(*) AS total FROM "Debt" WHERE notes LIKE ?`,
				`%AUTO_DEBT|invoiceId=${invoiceId}%`,
			)
		)?.[0]?.total,
	);

const snapshotInvoice = async (prisma, invoiceId) =>
	prisma.invoice.findUnique({
		where: { id: invoiceId },
		select: {
			id: true,
			status: true,
			amountPaid: true,
			amountDue: true,
			total: true,
			paidAt: true,
		},
	});

const run = async () => {
	await app.whenReady();
	await initializeDatabase();
	const prisma = await getPrismaClient();
	const token = `${Date.now()}`;
	let customerId = null;
	const repairIds = [];
	const invoiceIds = [];

	try {
		const customer = await prisma.customer.create({
			data: {
				name: `Repair Invoice Guard ${token}`,
				phone: `+2011${token.slice(-8)}`,
			},
			select: { id: true },
		});
		customerId = customer.id;

		const makeRepair = async (suffix) => {
			const repair = await createRepair({
				customerId,
				deviceBrand: "Regression",
				deviceModel: `Guard-${suffix}-${token}`,
				deviceColor: "Black",
				issueDescription: "Verify one invoice per repair.",
				estimatedCost: 200,
				finalCost: 200,
				deposit: 0,
				laborCost: 0,
				status: "IN_REPAIR",
			});
			repairIds.push(repair.id);
			return repair;
		};

		const unpaidRepair = await makeRepair("unpaid");
		const unpaidInvoice = await createInvoice({
			repairJobId: unpaidRepair.id,
			subtotal: 200,
			taxRate: 0,
			discountAmount: 0,
			amountPaid: 0,
			status: "SENT",
		});
		invoiceIds.push(unpaidInvoice.id);
		assertOrThrow(unpaidInvoice.status === "SENT", "Expected unpaid invoice.");

		const beforeDuplicate = await snapshotInvoice(prisma, unpaidInvoice.id);
		const debtsBeforeDuplicate = await countLinkedDebts(prisma, unpaidInvoice.id);
		let duplicateBlocked = false;
		try {
			await createInvoice({
				repairJobId: unpaidRepair.id,
				subtotal: 200,
				taxRate: 0,
				discountAmount: 0,
				amountPaid: 0,
			});
		} catch (error) {
			duplicateBlocked =
				error instanceof Error &&
				error.message === "Repair job already has an invoice.";
		}
		assertOrThrow(duplicateBlocked, "Duplicate repair invoice was not blocked.");
		const afterDuplicate = await snapshotInvoice(prisma, unpaidInvoice.id);
		const debtsAfterDuplicate = await countLinkedDebts(prisma, unpaidInvoice.id);
		assertOrThrow(
			JSON.stringify(afterDuplicate) === JSON.stringify(beforeDuplicate),
			"Duplicate create mutated the existing invoice.",
		);
		assertOrThrow(
			debtsAfterDuplicate === debtsBeforeDuplicate,
			"Duplicate create changed linked debt count.",
		);

		const partialRepair = await makeRepair("partial");
		const partialInvoice = await createInvoice({
			repairJobId: partialRepair.id,
			subtotal: 200,
			taxRate: 0,
			discountAmount: 0,
			amountPaid: 50,
		});
		invoiceIds.push(partialInvoice.id);
		const partialBeforeDelivery = await snapshotInvoice(prisma, partialInvoice.id);
		await updateRepairStatus(partialRepair.id, "DELIVERED");
		const partialAfterDelivery = await snapshotInvoice(prisma, partialInvoice.id);
		assertOrThrow(
			JSON.stringify(partialAfterDelivery) === JSON.stringify(partialBeforeDelivery),
			"Delivery changed a partial linked invoice.",
		);

		const paidRepair = await makeRepair("paid");
		const paidInvoice = await createInvoice({
			repairJobId: paidRepair.id,
			subtotal: 200,
			taxRate: 0,
			discountAmount: 0,
			amountPaid: 0,
		});
		invoiceIds.push(paidInvoice.id);
		await updateInvoiceStatus(paidInvoice.id, "PAID");
		const paidBeforeDelivery = await snapshotInvoice(prisma, paidInvoice.id);
		await updateRepairStatus(paidRepair.id, "DELIVERED");
		const paidAfterDelivery = await snapshotInvoice(prisma, paidInvoice.id);
		assertOrThrow(
			JSON.stringify(paidAfterDelivery) === JSON.stringify(paidBeforeDelivery),
			"Delivery changed a paid linked invoice.",
		);

		await updateInvoice(unpaidInvoice.id, { amountPaid: 25 });
		const unpaidAfterPayment = await snapshotInvoice(prisma, unpaidInvoice.id);
		assertOrThrow(
			unpaidAfterPayment.status === "PARTIAL",
			"Explicit payment should still update invoice status.",
		);

		console.log("Repair invoice guard test passed.");
	} finally {
		for (const invoiceId of invoiceIds) {
			await prisma.$executeRawUnsafe(
				`DELETE FROM "DebtPayment" WHERE debt_id IN (SELECT id FROM "Debt" WHERE notes LIKE ?)`,
				`%AUTO_DEBT|invoiceId=${invoiceId}%`,
			).catch(() => {});
			await prisma.$executeRawUnsafe(
				`DELETE FROM "Debt" WHERE notes LIKE ?`,
				`%AUTO_DEBT|invoiceId=${invoiceId}%`,
			).catch(() => {});
		}
		if (invoiceIds.length) {
			await prisma.invoice.deleteMany({ where: { id: { in: invoiceIds } } }).catch(() => {});
		}
		if (repairIds.length) {
			await prisma.repairJob.deleteMany({ where: { id: { in: repairIds } } }).catch(() => {});
		}
		if (customerId) {
			await prisma.customer.deleteMany({ where: { id: customerId } }).catch(() => {});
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
