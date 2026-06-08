import { asNullableText, normalizeText, toNumber, toPlain, toPositiveInteger } from "../utils.js";

export const createStockAdjustmentService = ({
	getPrismaClient,
	stockAdjustmentReasons,
	createStockAdjustment,
	logDomainAction,
	maybeLogLowStockAlert,
	resolveAuditUser,
	roundMoney,
	systemAuditUserId,
} = {}) => {
	const assertDependencies = () => {
		for (const [name, value] of Object.entries({
			getPrismaClient,
			createStockAdjustment,
			logDomainAction,
			maybeLogLowStockAlert,
			resolveAuditUser,
			roundMoney,
		})) {
			if (typeof value !== "function") {
				throw new Error(`Stock adjustment service missing dependency: ${name}`);
			}
		}
		if (!Array.isArray(stockAdjustmentReasons)) {
			throw new Error("Stock adjustment service missing dependency: stockAdjustmentReasons");
		}
	};

	const mapInventoryAdjustmentRow = (row = {}) => ({
		id: toNumber(row.id, 0),
		inventoryItemId: toNumber(row.inventoryItemId, 0),
		product: row.product || null,
		sku: row.sku || null,
		barcode: row.barcode || null,
		adjustmentType: row.adjustmentType,
		systemQuantityBefore: toNumber(row.systemQuantityBefore, 0),
		actualQuantity: toNumber(row.actualQuantity, 0),
		differenceQuantity: toNumber(row.differenceQuantity, 0),
		unitCost: roundMoney(row.unitCost),
		totalCostImpact: roundMoney(row.totalCostImpact),
		reason: row.reason,
		notes: row.notes || "",
		userId: row.userId == null ? null : toNumber(row.userId, 0),
		userName: row.userName || null,
		createdAt: row.createdAt,
	});

	const adjustInventoryStock = async (id, adjustment, reason, note = null, metadata = {}) => {
		assertDependencies();
		const prisma = await getPrismaClient();
		const inventoryId = toPositiveInteger(id, "Inventory item id");
		const delta = Number.parseInt(`${adjustment ?? ""}`, 10);
		if (!Number.isInteger(delta) || delta === 0) {
			throw new Error("Adjustment must be a non-zero integer.");
		}

		if (!stockAdjustmentReasons.includes(reason)) {
			throw new Error("Invalid stock adjustment reason.");
		}

		const item = await prisma.$transaction(async (tx) => {
			const existing = await tx.inventoryItem.findFirst({
				where: {
					id: inventoryId,
					deletedAt: null,
				},
			});
			if (!existing) {
				throw new Error("Inventory item not found.");
			}
			const nextQuantity = existing.quantity + delta;
			if (nextQuantity < 0) {
				throw new Error("Stock cannot become negative.");
			}

			const updated = await tx.inventoryItem.update({
				where: { id: existing.id },
				data: { quantity: nextQuantity },
				include: { supplier: true },
			});
			await createStockAdjustment(tx, {
				inventoryItemId: existing.id,
				delta,
				reason,
				note,
				quantityBefore: existing.quantity,
				quantityAfter: nextQuantity,
				unitCost: existing.costPrice,
				totalCost: Math.abs(delta) * toNumber(existing.costPrice, 0),
				referenceType: "manual_stock_adjustment",
				relatedRepairJobId: metadata.relatedRepairJobId || null,
				relatedSaleId: metadata.relatedSaleId || null,
			});
			await logDomainAction(tx, {
				action: "STOCK_ADJUSTED",
				module: "Inventory",
				entityType: "product",
				entityId: updated.id,
				entityLabel: updated.name,
				oldValue: { quantity: existing.quantity },
				newValue: {
					quantity: updated.quantity,
					delta,
					reason,
					note: asNullableText(note),
				},
				details: `Stock adjusted for "${updated.name}" (${delta > 0 ? "+" : ""}${delta}).`,
				isSuspicious: Math.abs(delta) >= 20,
			});
			await maybeLogLowStockAlert(
				tx,
				updated,
				existing.quantity,
				nextQuantity,
				`Product "${updated.name}" crossed low-stock threshold after stock adjustment.`,
			);
			return updated;
		});

		return toPlain(item);
	};

	const createInventoryAdjustment = async (payload = {}) => {
		assertDependencies();
		const prisma = await getPrismaClient();
		const inventoryId = toPositiveInteger(payload.inventoryItemId || payload.productId, "Inventory item id");
		const actualQuantity = Math.floor(toNumber(payload.actualQuantity, Number.NaN));
		if (!Number.isInteger(actualQuantity) || actualQuantity < 0) {
			throw new Error("Actual quantity must be zero or a positive integer.");
		}
		const reason = normalizeText(payload.reason);
		if (!reason) {
			throw new Error("Adjustment reason is required.");
		}
		const notes = asNullableText(payload.notes);
		const auditUser = resolveAuditUser(payload);

		const created = await prisma.$transaction(async (tx) => {
			const existing = await tx.inventoryItem.findFirst({
				where: { id: inventoryId, deletedAt: null },
			});
			if (!existing) {
				throw new Error("Inventory item not found.");
			}
			const beforeQuantity = toNumber(existing.quantity, 0);
			const difference = actualQuantity - beforeQuantity;
			if (difference === 0) {
				throw new Error("Actual quantity matches system quantity. No adjustment was created.");
			}
			const adjustmentType = difference > 0 ? "increase" : "decrease";
			const unitCost = roundMoney(existing.costPrice);
			const totalCostImpact = roundMoney(Math.abs(difference) * unitCost);
			const adjustmentRows = await tx.$queryRawUnsafe(
				`INSERT INTO "InventoryAdjustment"
				 ("inventoryItemId", "adjustmentType", "systemQuantityBefore", "actualQuantity",
				  "differenceQuantity", "unitCost", "totalCostImpact", "reason", "notes",
				  "userId", "userName", "createdAt")
				 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
				 RETURNING *;`,
				existing.id,
				adjustmentType,
				beforeQuantity,
				actualQuantity,
				difference,
				unitCost,
				totalCostImpact,
				reason,
				notes,
				toNumber(auditUser.userId, systemAuditUserId),
				auditUser.userName,
			);
			const adjustment = adjustmentRows?.[0];
			await tx.inventoryItem.update({
				where: { id: existing.id },
				data: { quantity: actualQuantity },
			});
			await createStockAdjustment(tx, {
				inventoryItemId: existing.id,
				delta: difference,
				reason: difference > 0 ? "INVENTORY_ADJUSTMENT_IN" : "INVENTORY_ADJUSTMENT_OUT",
				note: [reason, notes].filter(Boolean).join(" | "),
				quantityBefore: beforeQuantity,
				quantityAfter: actualQuantity,
				unitCost,
				totalCost: totalCostImpact,
				referenceType: "inventory_adjustment",
				referenceId: adjustment.id,
				userId: auditUser.userId,
				userName: auditUser.userName,
			});
			await logDomainAction(tx, {
				action: "INVENTORY_ADJUSTMENT_CREATED",
				module: "Inventory",
				entityType: "inventory_adjustment",
				entityId: adjustment.id,
				entityLabel: existing.name,
				oldValue: { quantity: beforeQuantity },
				newValue: {
					quantity: actualQuantity,
					difference,
					unitCost,
					totalCostImpact,
					reason,
				},
				details: `Inventory adjustment for "${existing.name}" ${difference > 0 ? "+" : ""}${difference}.`,
				isSuspicious: Math.abs(difference) >= 20,
			});
			await maybeLogLowStockAlert(
				tx,
				{ ...existing, quantity: actualQuantity },
				beforeQuantity,
				actualQuantity,
				`Product "${existing.name}" crossed low-stock threshold after inventory adjustment.`,
			);
			return { ...adjustment, product: existing.name, sku: existing.sku, barcode: existing.barcode };
		});

		return mapInventoryAdjustmentRow(created);
	};

	return {
		adjustInventoryStock,
		createInventoryAdjustment,
		mapInventoryAdjustmentRow,
	};
};
