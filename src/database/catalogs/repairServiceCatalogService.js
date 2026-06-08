import { asNullableText, normalizeText, toBoolean, toNumber, toPlain, toPositiveInteger } from "../utils.js";

const mapRepairServiceCatalogRow = (row = {}, { roundMoney }) => ({
	id: toNumber(row.id, 0),
	name: normalizeText(row.name),
	defaultPrice: roundMoney(row.defaultPrice ?? row.default_price),
	defaultInternalCost: roundMoney(row.defaultInternalCost ?? row.default_internal_cost),
	description: row.description || null,
	isActive: toBoolean(row.isActive ?? row.is_active, false),
	sortOrder: toNumber(row.sortOrder ?? row.sort_order, 0),
	createdAt: row.createdAt ?? row.created_at ?? null,
	updatedAt: row.updatedAt ?? row.updated_at ?? null,
});

export const createRepairServiceCatalogService = ({ logDomainAction, roundMoney }) => {
	const mapRow = (row = {}) => mapRepairServiceCatalogRow(row, { roundMoney });

	const getRepairServiceCatalog = async (prisma, filters = {}) => {
		const includeInactive = Boolean(filters.includeInactive);
		const rows = await prisma.$queryRawUnsafe(
			`SELECT * FROM "RepairServiceCatalog"
			 ${includeInactive ? "" : `WHERE "isActive" = 1`}
			 ORDER BY "sortOrder" ASC, "name" COLLATE NOCASE ASC, id ASC`,
		);
		return toPlain((rows || []).map(mapRow));
	};

	const createRepairServiceCatalogItem = async (prisma, payload = {}) => {
		const name = normalizeText(payload.name);
		if (!name) {
			throw new Error("Service name is required.");
		}
		const defaultPrice = roundMoney(Math.max(0, toNumber(payload.defaultPrice ?? payload.price, 0)));
		const defaultInternalCost = roundMoney(Math.max(0, toNumber(payload.defaultInternalCost ?? payload.internalCost, 0)));
		const sortOrder = Math.max(0, Math.round(toNumber(payload.sortOrder, 0)));
		const isActive = payload.isActive === undefined ? true : Boolean(payload.isActive);
		const rows = await prisma.$queryRawUnsafe(
			`INSERT INTO "RepairServiceCatalog"
			 ("name", "defaultPrice", "defaultInternalCost", "description", "isActive", "sortOrder", "createdAt", "updatedAt")
			 VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
			 RETURNING *`,
			name,
			defaultPrice,
			defaultInternalCost,
			asNullableText(payload.description ?? payload.notes),
			isActive ? 1 : 0,
			sortOrder,
		);
		await logDomainAction(prisma, {
			action: "SERVICE_CATALOG_CREATED",
			module: "Repairs",
			entityType: "repair_service_catalog",
			entityId: rows?.[0]?.id || null,
			entityLabel: name,
			newValue: { name, defaultPrice, defaultInternalCost, sortOrder, isActive },
			details: `Repair service catalog item "${name}" created.`,
		});
		return toPlain(mapRow(rows?.[0] || {}));
	};

	const updateRepairServiceCatalogItem = async (prisma, id, payload = {}) => {
		const parsedId = toPositiveInteger(id, "Service catalog id");
		const existingRows = await prisma.$queryRawUnsafe(
			`SELECT * FROM "RepairServiceCatalog" WHERE id = ? LIMIT 1`,
			parsedId,
		);
		const existing = existingRows?.[0];
		if (!existing) {
			throw new Error("Service catalog item not found.");
		}
		const nextName = payload.name !== undefined ? normalizeText(payload.name) : normalizeText(existing.name);
		if (!nextName) {
			throw new Error("Service name is required.");
		}
		const nextDefaultPrice =
			payload.defaultPrice !== undefined || payload.price !== undefined
				? roundMoney(Math.max(0, toNumber(payload.defaultPrice ?? payload.price, 0)))
				: roundMoney(existing.defaultPrice);
		const nextDefaultInternalCost =
			payload.defaultInternalCost !== undefined || payload.internalCost !== undefined
				? roundMoney(Math.max(0, toNumber(payload.defaultInternalCost ?? payload.internalCost, 0)))
				: roundMoney(existing.defaultInternalCost);
		const nextDescription =
			payload.description !== undefined || payload.notes !== undefined
				? asNullableText(payload.description ?? payload.notes)
				: existing.description;
		const nextIsActive =
			payload.isActive !== undefined ? toBoolean(payload.isActive, true) : toBoolean(existing.isActive, true);
		const nextSortOrder =
			payload.sortOrder !== undefined
				? Math.max(0, Math.round(toNumber(payload.sortOrder, 0)))
				: toNumber(existing.sortOrder, 0);
		const rows = await prisma.$queryRawUnsafe(
			`UPDATE "RepairServiceCatalog"
			 SET "name" = ?,
			     "defaultPrice" = ?,
			     "defaultInternalCost" = ?,
			     "description" = ?,
			     "isActive" = ?,
			     "sortOrder" = ?,
			     "updatedAt" = CURRENT_TIMESTAMP
			 WHERE id = ?
			 RETURNING *`,
			nextName,
			nextDefaultPrice,
			nextDefaultInternalCost,
			nextDescription,
			nextIsActive ? 1 : 0,
			nextSortOrder,
			parsedId,
		);
		await logDomainAction(prisma, {
			action: "SERVICE_CATALOG_UPDATED",
			module: "Repairs",
			entityType: "repair_service_catalog",
			entityId: parsedId,
			entityLabel: nextName,
			oldValue: mapRow(existing),
			newValue: mapRow(rows?.[0] || {}),
			details: `Repair service catalog item "${nextName}" updated.`,
		});
		return toPlain(mapRow(rows?.[0] || {}));
	};

	return {
		getRepairServiceCatalog,
		createRepairServiceCatalogItem,
		updateRepairServiceCatalogItem,
	};
};
