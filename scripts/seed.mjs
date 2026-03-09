import { PrismaClient } from "@prisma/client";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";

const databaseUrl = process.env.DATABASE_URL?.startsWith("file:")
	? process.env.DATABASE_URL
	: "file:./dev.db";
const adapter = new PrismaBetterSqlite3({ url: databaseUrl });
const prisma = new PrismaClient({ adapter });

const numberText = (value) => `${value}`.padStart(4, "0");

const run = async () => {
	const now = new Date();
	const year = now.getFullYear();
	const saleNumber = `SAL-${year}-${numberText(1)}`;
	const invoiceNumber = `INV-${year}-${numberText(1)}`;
	const repairTicketNumber = `RPR-${year}-${numberText(1)}`;

	const supplierPayload = {
		name: "Mobile Parts Hub",
		contactPerson: "Ahmed Salem",
		phone: "+1 555-200-1000",
		email: "orders@mobilepartshub.example",
		address: "102 Repair Ave, Austin, TX",
	};
	const existingSupplier = await prisma.supplier.findFirst({
		where: { name: supplierPayload.name },
		select: { id: true },
	});
	const supplier = existingSupplier
		? await prisma.supplier.update({
				where: { id: existingSupplier.id },
				data: supplierPayload,
			})
		: await prisma.supplier.create({ data: supplierPayload });

	const customerPayload = {
		name: "Michael Reyes",
		phone: "+1-555-0101",
		email: "michael.reyes@example.com",
		address: "212 Green St, Dallas, TX",
	};
	const existingCustomer = await prisma.customer.findFirst({
		where: { phone: customerPayload.phone },
		select: { id: true },
	});
	const customer = existingCustomer
		? await prisma.customer.update({
				where: { id: existingCustomer.id },
				data: customerPayload,
			})
		: await prisma.customer.create({ data: customerPayload });

	const accessoryItem = await prisma.inventoryItem.upsert({
		where: { sku: "ACC-USB-C-30W" },
		update: {
			name: "USB-C 30W Fast Charger",
			category: "ACCESSORY",
			type: "FOR_SALE",
			brand: "Voltix",
			model: "VC30",
			costPrice: 8.5,
			sellPrice: 19.99,
			quantity: 35,
			minQuantity: 5,
			supplierId: supplier.id,
		},
		create: {
			name: "USB-C 30W Fast Charger",
			sku: "ACC-USB-C-30W",
			barcode: "1234567890128",
			category: "ACCESSORY",
			type: "FOR_SALE",
			brand: "Voltix",
			model: "VC30",
			costPrice: 8.5,
			sellPrice: 19.99,
			quantity: 35,
			minQuantity: 5,
			supplierId: supplier.id,
		},
	});

	const repairPartItem = await prisma.inventoryItem.upsert({
		where: { sku: "PRT-IP13-BATT" },
		update: {
			name: "iPhone 13 Battery",
			category: "SPARE_PART",
			type: "BOTH",
			brand: "PowerCell",
			model: "IP13-BATT",
			costPrice: 15,
			sellPrice: 39.99,
			quantity: 18,
			minQuantity: 4,
			supplierId: supplier.id,
		},
		create: {
			name: "iPhone 13 Battery",
			sku: "PRT-IP13-BATT",
			barcode: "2234567890124",
			category: "SPARE_PART",
			type: "BOTH",
			brand: "PowerCell",
			model: "IP13-BATT",
			costPrice: 15,
			sellPrice: 39.99,
			quantity: 18,
			minQuantity: 4,
			supplierId: supplier.id,
		},
	});

	const sale = await prisma.sale.upsert({
		where: { saleNumber },
		update: {
			customerId: customer.id,
			totalAmount: 39.98,
			discountAmount: 2,
			finalAmount: 40.38,
			paymentMethod: "CARD",
			paidAt: now,
			notes: "Sample seeded sale",
		},
		create: {
			saleNumber,
			customerId: customer.id,
			status: "COMPLETED",
			totalAmount: 39.98,
			discountAmount: 2,
			finalAmount: 40.38,
			paymentMethod: "CARD",
			paidAt: now,
			notes: "Sample seeded sale",
		},
	});

	await prisma.saleItem.deleteMany({ where: { saleId: sale.id } });
	await prisma.saleItem.createMany({
		data: [
			{
				saleId: sale.id,
				inventoryItemId: accessoryItem.id,
				quantity: 2,
				unitPrice: 19.99,
				subtotal: 39.98,
			},
		],
	});

	await prisma.invoice.upsert({
		where: { saleId: sale.id },
		update: {
			invoiceNumber,
			customerId: customer.id,
			subtotal: 39.98,
			taxRate: 6,
			taxAmount: 2.4,
			discountAmount: 2,
			total: 40.38,
			amountPaid: 40.38,
			amountDue: 0,
			status: "PAID",
			paidAt: now,
			notes: "Sample seeded invoice from sale",
		},
		create: {
			invoiceNumber,
			customerId: customer.id,
			saleId: sale.id,
			subtotal: 39.98,
			taxRate: 6,
			taxAmount: 2.4,
			discountAmount: 2,
			total: 40.38,
			amountPaid: 40.38,
			amountDue: 0,
			status: "PAID",
			paidAt: now,
			notes: "Sample seeded invoice from sale",
		},
	});

	await prisma.repairJob.upsert({
		where: { ticketNumber: repairTicketNumber },
		update: {
			customerId: customer.id,
			deviceBrand: "Apple",
			deviceModel: "iPhone 13",
			deviceColor: "Midnight",
			issueDescription: "Battery drains quickly and device overheats.",
			status: "IN_REPAIR",
			priority: "HIGH",
			estimatedCost: 69.99,
			deposit: 20,
			laborCost: 25,
			internalNotes: "Battery replacement in progress.",
		},
		create: {
			ticketNumber: repairTicketNumber,
			customerId: customer.id,
			deviceBrand: "Apple",
			deviceModel: "iPhone 13",
			deviceColor: "Midnight",
			issueDescription: "Battery drains quickly and device overheats.",
			status: "IN_REPAIR",
			priority: "HIGH",
			estimatedCost: 69.99,
			deposit: 20,
			laborCost: 25,
			internalNotes: "Battery replacement in progress.",
		},
	});

	console.log("Seed completed:");
	console.log(`- Customer: ${customer.name}`);
	console.log(`- Inventory: ${accessoryItem.sku}, ${repairPartItem.sku}`);
	console.log(`- Sale: ${saleNumber}`);
	console.log(`- Active Repair: ${repairTicketNumber}`);
};

run()
	.catch((error) => {
		console.error("Seed failed:", error);
		process.exitCode = 1;
	})
	.finally(async () => {
		await prisma.$disconnect();
	});
