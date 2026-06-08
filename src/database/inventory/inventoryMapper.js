import { toNumber } from "../utils.js";
import { normalizeInventoryType } from "./inventoryValidation.js";

export const mapInventoryListRow = (row = {}) => {
	const quantity = toNumber(row.quantity, 0);
	const minQuantity = toNumber(row.minQuantity, 0);
	const normalizedType = normalizeInventoryType(row.type, "BOTH");
	let stockStatus = "OK";
	if (quantity <= 0) {
		stockStatus = "OUT";
	} else if (quantity <= minQuantity) {
		stockStatus = "LOW";
	}

	const supplierIdRaw = row.supplier_id;
	const supplierId = supplierIdRaw === null || supplierIdRaw === undefined ? null : toNumber(supplierIdRaw, 0);
	const supplier =
		supplierId && supplierId > 0
			? {
					id: supplierId,
					name: row.supplier_name || "",
					contactPerson: row.supplier_contactPerson || "",
					phone: row.supplier_phone || "",
					email: row.supplier_email || null,
					address: row.supplier_address || null,
					deletedAt: row.supplier_deletedAt || null,
					createdAt: row.supplier_createdAt || null,
					updatedAt: row.supplier_updatedAt || null,
				}
			: null;

	return {
		id: toNumber(row.id, 0),
		name: row.name || "",
		sku: row.sku || "",
		barcode: row.barcode || null,
		imagePath: row.imagePath || null,
		category: row.category || "",
		type: normalizedType,
		brand: row.brand || null,
		model: row.model || null,
		costPrice: row.costPrice,
		sellPrice: row.sellPrice,
		quantity,
		minQuantity,
		supplierId: supplierId && supplierId > 0 ? supplierId : null,
		deletedAt: row.deletedAt || null,
		createdAt: row.createdAt,
		updatedAt: row.updatedAt,
		lastPriceChangedAt: row.last_price_changed_at || null,
		lastPriceChangedByName: row.last_price_changed_by_name || null,
		lastPriceChangedByRole: row.last_price_changed_by_role || null,
		stockStatus,
		supplier,
	};
};
