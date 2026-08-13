import {
	normalizeInventoryCategoryValues,
	resolveInventoryCategoriesForWrite,
} from "../catalogs/categoryService.js";
import {
	asNullableText,
	normalizeDigitsToAscii,
	normalizeText,
	toNonNegativeInteger,
	toNumber,
	toPlain,
	toPositiveInteger,
} from "../utils.js";
import { attachInventoryCategories } from "./inventoryLookupService.js";
import {
	buildSkuFromName,
	normalizeInventoryType,
	resolveUniqueInventorySku,
} from "./inventoryValidation.js";

const DEFAULT_PRICE_CHANGE_REASON = "تغير سعر";
const INTERNAL_BARCODE_PREFIX = "2";
const INTERNAL_BARCODE_LENGTH = 8;
const INTERNAL_BARCODE_CAPACITY = 10 ** (INTERNAL_BARCODE_LENGTH - 1);

const buildInternalBarcodeCandidate = (sequence) =>
	`${INTERNAL_BARCODE_PREFIX}${sequence.toString().padStart(INTERNAL_BARCODE_LENGTH - 1, "0")}`;

const assertUniqueInventoryBarcode = async (prisma, barcode, excludedInventoryItemId = null) => {
	if (!barcode) {
		return;
	}
	const duplicateRows = await prisma.$queryRawUnsafe(
		`SELECT "id"
		 FROM "InventoryItem"
		 WHERE TRIM(COALESCE("barcode", '')) = ? COLLATE NOCASE
		   AND (? IS NULL OR "id" <> ?)
		 LIMIT 1;`,
		barcode,
		excludedInventoryItemId,
		excludedInventoryItemId,
	);
	if (Array.isArray(duplicateRows) && duplicateRows.length > 0) {
		throw new Error(`An inventory item with barcode "${barcode}" already exists.`);
	}
};

const resolveUniqueInternalBarcode = async (prisma, inventoryItemId) => {
	const itemId = toPositiveInteger(inventoryItemId, "Inventory item id");
	for (let offset = 0; offset < INTERNAL_BARCODE_CAPACITY; offset += 1) {
		const sequence = ((itemId - 1 + offset) % INTERNAL_BARCODE_CAPACITY) + 1;
		const barcode = buildInternalBarcodeCandidate(sequence);
		const existing = await prisma.inventoryItem.findFirst({
			where: { barcode },
			select: { id: true },
		});
		if (!existing || existing.id === itemId) {
			return barcode;
		}
	}
	throw new Error("No internal barcode numbers are available.");
};

const syncInventoryItemCategoryLinks = async (prisma, inventoryItemId, categories = []) => {
	const itemId = toPositiveInteger(inventoryItemId, "Inventory item id");
	const normalizedCategories = normalizeInventoryCategoryValues(categories);
	await prisma.$executeRawUnsafe(
		`DELETE FROM "InventoryItemCategoryLink"
		 WHERE "inventoryItemId" = ?;`,
		itemId,
	);
	for (const categoryName of normalizedCategories) {
		await prisma.$executeRawUnsafe(
			`INSERT INTO "InventoryItemCategoryLink" ("inventoryItemId", "categoryName")
			 VALUES (?, ?);`,
			itemId,
			categoryName,
		);
	}
};

export const createInventoryCrudService = ({
	getPrismaClient,
	persistInventoryImage,
	deleteManagedInventoryImage,
	createStockAdjustment,
	logDomainAction,
	auditActionCountForEntityToday,
	maybeLogLowStockAlert,
} = {}) => {
	const assertDependencies = () => {
		for (const [name, value] of Object.entries({
			getPrismaClient,
			persistInventoryImage,
			deleteManagedInventoryImage,
			createStockAdjustment,
			logDomainAction,
			auditActionCountForEntityToday,
			maybeLogLowStockAlert,
		})) {
			if (typeof value !== "function") {
				throw new Error(`Inventory CRUD service missing dependency: ${name}`);
			}
		}
	};

	const createInventoryItem = async (payload) => {
		assertDependencies();
		const prisma = await getPrismaClient();
		const name = normalizeText(payload.name);
		if (!name) {
			throw new Error("Inventory item name and SKU are required.");
		}
		const requestedSku = normalizeText(payload.sku);
		const sku = requestedSku || (await resolveUniqueInventorySku(prisma, buildSkuFromName(name)));
		if (!sku) {
			throw new Error("Inventory item name and SKU are required.");
		}
		const inventoryType = normalizeInventoryType(payload.type, "BOTH");
		const requestedBarcode = asNullableText(normalizeDigitsToAscii(payload.barcode));

		const quantity = payload.quantity !== undefined ? toNonNegativeInteger(payload.quantity, "Quantity") : 1;
		const minQuantity = toPositiveInteger(payload.minQuantity || 1, "Minimum quantity");
		const imagePath = payload.imagePath ? await persistInventoryImage(payload.imagePath) : null;
		const supplierId = payload.supplierId ? toPositiveInteger(payload.supplierId, "Supplier id") : null;
		if (supplierId) {
			const supplier = await prisma.supplier.findFirst({
				where: {
					id: supplierId,
					deletedAt: null,
				},
			});
			if (!supplier) {
				throw new Error("Supplier not found.");
			}
		}
		const categoryNames = await resolveInventoryCategoriesForWrite(prisma, payload.categories, payload.category, {
			fallbackToDefault: true,
		});
		/* Pre-check for duplicate SKU / name before inserting */
		const existingBySku = await prisma.inventoryItem.findFirst({
			where: { sku, deletedAt: null },
			select: { id: true },
		});
		if (existingBySku) {
			throw new Error(`An inventory item with SKU "${sku}" already exists.`);
		}
		const existingByName = await prisma.inventoryItem.findFirst({
			where: { name, deletedAt: null },
			select: { id: true },
		});
		if (existingByName) {
			throw new Error(`An inventory item with the name "${name}" already exists.`);
		}
		await assertUniqueInventoryBarcode(prisma, requestedBarcode);

		let item = await prisma.inventoryItem.create({
			data: {
				name,
				sku,
				barcode: requestedBarcode,
				imagePath,
				category: categoryNames[0],
				type: inventoryType,
				brand: asNullableText(payload.brand),
				model: asNullableText(payload.model),
				costPrice: toNumber(payload.costPrice, 0),
				sellPrice: toNumber(payload.sellPrice, 0),
				quantity,
				minQuantity,
				supplierId,
			},
			include: {
				supplier: true,
			},
		});
		if (!requestedBarcode) {
			const barcode = await resolveUniqueInternalBarcode(prisma, item.id);
			item = await prisma.inventoryItem.update({
				where: { id: item.id },
				data: { barcode },
				include: { supplier: true },
			});
		}
		await syncInventoryItemCategoryLinks(prisma, item.id, categoryNames);
		await logDomainAction(prisma, {
			action: "PRODUCT_CREATED",
			module: "Inventory",
			entityType: "product",
			entityId: item.id,
			entityLabel: item.name,
			newValue: toPlain(item),
			details: `Product "${item.name}" created.`,
		});

		if (quantity > 0) {
			await createStockAdjustment(prisma, {
				inventoryItemId: item.id,
				delta: quantity,
				reason: "RECEIVED_SHIPMENT",
				note: "Initial stock",
			});
			await logDomainAction(prisma, {
				action: "STOCK_RECEIVED",
				module: "Inventory",
				entityType: "product",
				entityId: item.id,
				entityLabel: item.name,
				newValue: {
					delta: quantity,
					reason: "RECEIVED_SHIPMENT",
					quantity: item.quantity,
				},
				details: `Initial stock added (${quantity}).`,
			});
		}
		await maybeLogLowStockAlert(
			prisma,
			item,
			Math.max(0, quantity + 1),
			quantity,
			`Product "${item.name}" started at or below low-stock threshold.`,
		);

		const withCategories = await attachInventoryCategories(prisma, [item]);
		return withCategories[0] || toPlain(item);
	};

	const updateInventoryItem = async (id, payload) => {
		assertDependencies();
		const prisma = await getPrismaClient();
		const inventoryId = toPositiveInteger(id, "Inventory item id");
		const name = payload.name !== undefined ? normalizeText(payload.name) : undefined;
		const sku = payload.sku !== undefined ? normalizeText(payload.sku) : undefined;
		const barcode =
			payload.barcode !== undefined ? asNullableText(normalizeDigitsToAscii(payload.barcode)) : undefined;
		if (payload.name !== undefined && !name) {
			throw new Error("Inventory item name cannot be empty.");
		}
		if (payload.sku !== undefined && !sku) {
			throw new Error("Inventory item SKU cannot be empty.");
		}

		const quantity = payload.quantity !== undefined ? toNonNegativeInteger(payload.quantity, "Quantity") : undefined;
		const inventoryType = payload.type !== undefined ? normalizeInventoryType(payload.type, "") : undefined;
		if (payload.type !== undefined && !inventoryType) {
			throw new Error("Invalid inventory type.");
		}
		const categoryNames =
			payload.category !== undefined || payload.categories !== undefined
				? await resolveInventoryCategoriesForWrite(prisma, payload.categories, payload.category, {
						fallbackToDefault: false,
					})
				: undefined;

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
			const existingCostPrice = toNumber(existing.costPrice, 0);
			const existingSellPrice = toNumber(existing.sellPrice, 0);
			const nextCostPrice = payload.costPrice !== undefined ? toNumber(payload.costPrice, 0) : existingCostPrice;
			const nextSellPrice = payload.sellPrice !== undefined ? toNumber(payload.sellPrice, 0) : existingSellPrice;
			const hasPriceChanged = existingCostPrice !== nextCostPrice || existingSellPrice !== nextSellPrice;
			const priceChangeReason = hasPriceChanged
				? normalizeText(payload.priceChangeReason) || DEFAULT_PRICE_CHANGE_REASON
				: "";

			let imagePath;
			if (payload.imagePath !== undefined) {
				const normalizedImagePath = asNullableText(payload.imagePath);
				if (!normalizedImagePath) {
					imagePath = null;
					if (existing.imagePath) {
						await deleteManagedInventoryImage(existing.imagePath);
					}
				} else {
					imagePath = await persistInventoryImage(normalizedImagePath, existing.imagePath);
				}
			}
			let nextSupplierId;
			if (payload.supplierId === null) {
				nextSupplierId = null;
			} else if (payload.supplierId) {
				nextSupplierId = toPositiveInteger(payload.supplierId, "Supplier id");
				const supplier = await tx.supplier.findFirst({
					where: {
						id: nextSupplierId,
						deletedAt: null,
					},
				});
				if (!supplier) {
					throw new Error("Supplier not found.");
				}
			}

			/* Pre-check for duplicate SKU / name (exclude self) */
			if (sku) {
				const existingBySku = await tx.inventoryItem.findFirst({
					where: { sku, id: { not: inventoryId }, deletedAt: null },
					select: { id: true },
				});
				if (existingBySku) {
					throw new Error(`An inventory item with SKU "${sku}" already exists.`);
				}
			}
			if (name) {
				const existingByName = await tx.inventoryItem.findFirst({
					where: { name, id: { not: inventoryId }, deletedAt: null },
					select: { id: true },
				});
				if (existingByName) {
					throw new Error(`An inventory item with the name "${name}" already exists.`);
				}
			}
			const nextBarcode =
				barcode === undefined
					? existing.barcode
					: barcode || (await resolveUniqueInternalBarcode(tx, inventoryId));
			if (barcode) await assertUniqueInventoryBarcode(tx, barcode, inventoryId);

			const updated = await tx.inventoryItem.update({
				where: { id: inventoryId },
				data: {
					name,
					sku,
					barcode: nextBarcode,
					imagePath: payload.imagePath !== undefined ? imagePath : undefined,
					category: categoryNames ? categoryNames[0] : undefined,
					type: inventoryType || undefined,
					brand: payload.brand !== undefined ? asNullableText(payload.brand) : undefined,
					model: payload.model !== undefined ? asNullableText(payload.model) : undefined,
					costPrice: payload.costPrice !== undefined ? nextCostPrice : undefined,
					sellPrice: payload.sellPrice !== undefined ? nextSellPrice : undefined,
					quantity,
					minQuantity:
						payload.minQuantity !== undefined ? toPositiveInteger(payload.minQuantity, "Minimum quantity") : undefined,
					supplierId: nextSupplierId,
				},
				include: {
					supplier: true,
				},
			});
			if (categoryNames) {
				await syncInventoryItemCategoryLinks(tx, updated.id, categoryNames);
			}

			if (quantity !== undefined && quantity !== existing.quantity) {
				await createStockAdjustment(tx, {
					inventoryItemId: existing.id,
					delta: quantity - existing.quantity,
					reason: "MANUAL_CORRECTION",
					note: "Adjusted via inventory item update",
				});
			}
			await logDomainAction(tx, {
				action: "PRODUCT_UPDATED",
				module: "Inventory",
				entityType: "product",
				entityId: updated.id,
				entityLabel: updated.name,
				oldValue: toPlain(existing),
				newValue: toPlain(updated),
				details: `Product "${updated.name}" updated.`,
			});
			if (hasPriceChanged) {
				const priceChangedToday = await auditActionCountForEntityToday(tx, "PRICE_CHANGED", "product", updated.id);
				await logDomainAction(tx, {
					action: "PRICE_CHANGED",
					module: "Inventory",
					entityType: "product",
					entityId: updated.id,
					entityLabel: updated.name,
					oldValue: {
						costPrice: toNumber(existing.costPrice, 0),
						sellPrice: toNumber(existing.sellPrice, 0),
					},
					newValue: {
						costPrice: toNumber(updated.costPrice, 0),
						sellPrice: toNumber(updated.sellPrice, 0),
						reason: priceChangeReason,
					},
					details: `Price changed for "${updated.name}". Reason: ${priceChangeReason}.`,
					isSuspicious: priceChangedToday >= 1,
				});
			}
			await maybeLogLowStockAlert(
				tx,
				updated,
				existing.quantity,
				updated.quantity,
				`Product "${updated.name}" crossed low-stock threshold after update.`,
			);

			return updated;
		});
		const withCategories = await attachInventoryCategories(prisma, [item]);
		return withCategories[0] || toPlain(item);
	};

	const ensureInventoryItemBarcode = async (id) => {
		assertDependencies();
		const prisma = await getPrismaClient();
		const inventoryId = toPositiveInteger(id, "Inventory item id");
		const item = await prisma.$transaction(async (tx) => {
			const existing = await tx.inventoryItem.findFirst({
				where: { id: inventoryId, deletedAt: null },
				include: { supplier: true },
			});
			if (!existing) throw new Error("Inventory item not found.");
			if (existing.barcode) return existing;

			const barcode = await resolveUniqueInternalBarcode(tx, inventoryId);
			const updated = await tx.inventoryItem.update({
				where: { id: inventoryId },
				data: { barcode },
				include: { supplier: true },
			});
			await logDomainAction(tx, {
				action: "PRODUCT_BARCODE_GENERATED",
				module: "Inventory",
				entityType: "product",
				entityId: updated.id,
				entityLabel: updated.name,
				oldValue: { barcode: null },
				newValue: { barcode },
				details: `Internal barcode generated for "${updated.name}".`,
			});
			return updated;
		});
		const withCategories = await attachInventoryCategories(prisma, [item]);
		return withCategories[0] || toPlain(item);
	};

	const deleteInventoryItem = async (id) => {
		assertDependencies();
		const prisma = await getPrismaClient();
		const inventoryId = toPositiveInteger(id, "Inventory item id");
		const existing = await prisma.inventoryItem.findFirst({
			where: {
				id: inventoryId,
				deletedAt: null,
			},
		});
		if (!existing) {
			throw new Error("Inventory item not found.");
		}
		try {
			await prisma.inventoryItem.update({
				where: { id: inventoryId },
				data: {
					deletedAt: new Date(),
				},
			});
		} catch (error) {
			const isForeignKeyViolation =
				Boolean(error) && typeof error === "object" && "code" in error && error.code === "P2003";
			if (isForeignKeyViolation) {
				throw new Error("Cannot delete this inventory item because it is already used in repairs or sales.");
			}
			throw error;
		}
		await logDomainAction(prisma, {
			action: "PRODUCT_DELETED",
			module: "Inventory",
			entityType: "product",
			entityId: existing.id,
			entityLabel: existing.name,
			oldValue: toPlain(existing),
			newValue: { deletedAt: new Date().toISOString() },
			details: `Product "${existing.name}" soft deleted.`,
			isSuspicious: true,
		});
		if (existing?.imagePath) {
			await deleteManagedInventoryImage(existing.imagePath);
		}
		return { ok: true };
	};

	return {
		createInventoryItem,
		updateInventoryItem,
		ensureInventoryItemBarcode,
		deleteInventoryItem,
	};
};
