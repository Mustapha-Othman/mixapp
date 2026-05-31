import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { app } from "electron";

const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "uno-po-price-"));
process.env.DATABASE_URL = `file:${path.join(tempDir, "po-price.sqlite")}`;

const {
	closeDatabase,
	createPurchaseOrder,
	createSale,
	getInventoryPriceHistory,
	getPrismaClient,
	initializeDatabase,
	receivePurchaseOrder,
} = await import("../src/database.js");

const roundMoney = (value) => Math.round(Number.parseFloat(`${value ?? 0}`) * 100) / 100;
const approxEqual = (left, right, tolerance = 0.01) => Math.abs(roundMoney(left) - roundMoney(right)) <= tolerance;
const assertOrThrow = (condition, message) => {
	if (!condition) throw new Error(message);
};

const createReceivedPurchaseOrder = async ({
	supplierId,
	inventoryItemId,
	quantity,
	unitCost,
	sellPrice = null,
	priceChangeReason = "تعديل يدوي",
	priceChangeType = "manual",
}) => {
	const purchaseOrder = await createPurchaseOrder({
		supplierId,
		items: [
			{
				inventoryItemId,
				quantity,
				unitCost,
				sellPrice,
				priceChangeReason,
				priceChangeType,
			},
		],
		amountPaid: 0,
		notes: "PO price update regression",
	});
	await receivePurchaseOrder(purchaseOrder.id);
	return purchaseOrder;
};

const run = async () => {
	await app.whenReady();
	await initializeDatabase({ restoreMissingSchemaFromBootstrap: false });
	const prisma = await getPrismaClient();
	const token = `${Date.now()}`;

	const supplier = await prisma.supplier.create({
		data: {
			name: `PO Price Supplier ${token}`,
			contactPerson: "Accounting",
			phone: `+2010${token.slice(-8)}`,
		},
	});
	const customer = await prisma.customer.create({
		data: {
			name: `PO Price Customer ${token}`,
			phone: `+2011${token.slice(-8)}`,
		},
	});
	const item = await prisma.inventoryItem.create({
		data: {
			name: `PO Price Item ${token}`,
			sku: `POPRICE-${token}`,
			category: "Regression",
			type: "FOR_SALE",
			costPrice: 0,
			sellPrice: 0,
			quantity: 0,
			minQuantity: 0,
		},
	});

	await createReceivedPurchaseOrder({
		supplierId: supplier.id,
		inventoryItemId: item.id,
		quantity: 10,
		unitCost: 100,
		sellPrice: 150,
		priceChangeReason: "تعديل يدوي",
		priceChangeType: "manual",
	});
	let current = await prisma.inventoryItem.findUnique({ where: { id: item.id } });
	assertOrThrow(current.quantity === 10, "Initial purchase should add quantity.");
	assertOrThrow(approxEqual(current.costPrice, 100), "Initial purchase should set cost to 100.");
	assertOrThrow(approxEqual(current.sellPrice, 150), "Initial purchase should set sale price to 150.");
	let history = await getInventoryPriceHistory(item.id, { limit: 20 });
	assertOrThrow(history.length >= 1, "Initial price history should be created.");

	const historyBeforeSameCost = history.length;
	await createReceivedPurchaseOrder({
		supplierId: supplier.id,
		inventoryItemId: item.id,
		quantity: 2,
		unitCost: 100,
		sellPrice: 150,
		priceChangeReason: "تعديل يدوي",
		priceChangeType: "manual",
	});
	current = await prisma.inventoryItem.findUnique({ where: { id: item.id } });
	assertOrThrow(current.quantity === 12, "Same-cost purchase should increase quantity only.");
	assertOrThrow(approxEqual(current.costPrice, 100), "Same-cost purchase should keep weighted cost.");
	history = await getInventoryPriceHistory(item.id, { limit: 20 });
	assertOrThrow(
		history.length === historyBeforeSameCost,
		"Same-cost purchase should not create unnecessary price history.",
	);

	await createReceivedPurchaseOrder({
		supplierId: supplier.id,
		inventoryItemId: item.id,
		quantity: 5,
		unitCost: 130,
		sellPrice: 150,
		priceChangeReason: "زيادة من المورد",
		priceChangeType: "increase",
	});
	current = await prisma.inventoryItem.findUnique({ where: { id: item.id } });
	assertOrThrow(approxEqual(current.costPrice, 108.82), `Expected weighted cost 108.82, got ${current.costPrice}.`);
	history = await getInventoryPriceHistory(item.id, { limit: 20 });
	assertOrThrow(history[0]?.reason === "زيادة من المورد", "Supplier increase reason should be recorded.");

	await createReceivedPurchaseOrder({
		supplierId: supplier.id,
		inventoryItemId: item.id,
		quantity: 5,
		unitCost: 80,
		sellPrice: 150,
		priceChangeReason: "انخفاض من المورد",
		priceChangeType: "decrease",
	});
	current = await prisma.inventoryItem.findUnique({ where: { id: item.id } });
	assertOrThrow(approxEqual(current.costPrice, 102.27), `Expected weighted cost 102.27, got ${current.costPrice}.`);
	history = await getInventoryPriceHistory(item.id, { limit: 20 });
	assertOrThrow(history[0]?.reason === "انخفاض من المورد", "Supplier decrease reason should be recorded.");

	const costBeforeSalePriceChange = roundMoney(current.costPrice);
	await createReceivedPurchaseOrder({
		supplierId: supplier.id,
		inventoryItemId: item.id,
		quantity: 1,
		unitCost: costBeforeSalePriceChange,
		sellPrice: 180,
		priceChangeReason: "تعديل يدوي",
		priceChangeType: "manual",
	});
	current = await prisma.inventoryItem.findUnique({ where: { id: item.id } });
	assertOrThrow(
		approxEqual(current.costPrice, costBeforeSalePriceChange),
		"Sale-only price change should not alter weighted cost.",
	);
	assertOrThrow(approxEqual(current.sellPrice, 180), "Sale-only price change should update sell price.");
	history = await getInventoryPriceHistory(item.id, { limit: 20 });
	assertOrThrow(history[0]?.reason === "تعديل يدوي", "Manual sale price reason should be recorded.");

	const sale = await createSale({
		customerId: customer.id,
		items: [{ inventoryItemId: item.id, quantity: 1, unitPrice: 180 }],
		payments: [{ method: "CASH", amount: 180 }],
		paymentMethod: "CASH",
		taxEnabled: false,
	});
	const saleItem = await prisma.saleItem.findFirst({ where: { saleId: sale.id } });
	assertOrThrow(approxEqual(saleItem.unitCost, current.costPrice), "Sale COGS should use current weighted cost.");

	const oldSaleItemCost = roundMoney(saleItem.unitCost);
	await createReceivedPurchaseOrder({
		supplierId: supplier.id,
		inventoryItemId: item.id,
		quantity: 3,
		unitCost: 200,
		sellPrice: 180,
		priceChangeReason: "زيادة من المورد",
		priceChangeType: "increase",
	});
	const unchangedSaleItem = await prisma.saleItem.findUnique({ where: { id: saleItem.id } });
	assertOrThrow(
		approxEqual(unchangedSaleItem.unitCost, oldSaleItemCost),
		"Old sale item COGS should remain unchanged.",
	);

	const valuation = await prisma.inventoryItem.findUnique({ where: { id: item.id } });
	assertOrThrow(
		roundMoney(Number(valuation.quantity) * Number(valuation.costPrice)) > 0,
		"Inventory valuation should remain positive.",
	);

	console.log("Purchase order price update regression test passed.");
};

run()
	.catch((error) => {
		console.error(error);
		process.exitCode = 1;
	})
	.finally(async () => {
		await closeDatabase().catch(() => {});
		await app.quit();
	});
