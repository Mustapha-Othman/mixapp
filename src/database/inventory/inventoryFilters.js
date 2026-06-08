import { normalizeText, toPositiveInteger } from "../utils.js";

const INVENTORY_SORT_COLUMNS = {
	sku: `i."sku"`,
	name: `i."name"`,
	quantity: `i."quantity"`,
	createdAt: `i."createdAt"`,
	updatedAt: `i."updatedAt"`,
};

export const resolveInventorySort = (filters = {}) => {
	const requestedSortBy = normalizeText(filters.sortBy);
	const sortColumn = INVENTORY_SORT_COLUMNS[requestedSortBy] || INVENTORY_SORT_COLUMNS.updatedAt;
	const sortOrder = normalizeText(filters.sortOrder).toLowerCase() === "asc" ? "ASC" : "DESC";
	return { sortColumn, sortOrder };
};

export const resolveInventoryStockState = (value) => {
	const normalized = normalizeText(value).toUpperCase();
	if (normalized === "OUT" || normalized === "REFILL" || normalized === "LOW") {
		return normalized;
	}
	return "";
};

export const buildInventoryTypeFilterSql = (rawType) => {
	const type = normalizeText(rawType).toUpperCase();
	if (type === "FOR_SALE") {
		return {
			sql: `i."type" IN ('for_sale', 'both')`,
			params: [],
		};
	}
	if (type === "INTERNAL_USE") {
		return {
			sql: `i."type" IN ('internal_use', 'both')`,
			params: [],
		};
	}
	if (type === "BOTH") {
		return {
			sql: `i."type" = 'both'`,
			params: [],
		};
	}
	return {
		sql: "",
		params: [],
	};
};

export const buildInventoryCategoryFilterClause = (categoryFilter) => ({
	sql: `(
				i."category" = ?
				OR EXISTS (
					SELECT 1
					FROM "InventoryItemCategoryLink" l
					WHERE l."inventoryItemId" = i.id
					  AND l."categoryName" = ?
				)
			)`,
	params: [categoryFilter, categoryFilter],
});

export const buildInventoryFilterSql = (filters = {}, { includeStockState = true } = {}) => {
	const params = [];
	const whereClauses = [`i."deletedAt" IS NULL`];
	const search = normalizeText(filters.search);
	const categoryFilter = normalizeText(filters.category);
	const typeFilter = buildInventoryTypeFilterSql(filters.type);
	const stockState = resolveInventoryStockState(filters.stockState);

	if (search) {
		const pattern = `%${search}%`;
		whereClauses.push(
			`(
				COALESCE(i."sku", '') LIKE ?
				OR COALESCE(i."name", '') LIKE ?
				OR COALESCE(i."brand", '') LIKE ?
				OR COALESCE(i."model", '') LIKE ?
			)`,
		);
		params.push(pattern, pattern, pattern, pattern);
	}

	if (categoryFilter) {
		const categoryClause = buildInventoryCategoryFilterClause(categoryFilter);
		whereClauses.push(categoryClause.sql);
		params.push(...categoryClause.params);
	}

	if (typeFilter.sql) {
		whereClauses.push(typeFilter.sql);
		params.push(...typeFilter.params);
	}

	if (filters.supplierId) {
		whereClauses.push(`i."supplierId" = ?`);
		params.push(toPositiveInteger(filters.supplierId, "Supplier id"));
	}

	if (includeStockState) {
		if (stockState === "OUT") {
			whereClauses.push(`i."quantity" = 0`);
		} else if (stockState === "REFILL") {
			whereClauses.push(`i."quantity" <= i."minQuantity"`);
		} else if (stockState === "LOW") {
			whereClauses.push(`i."quantity" > 0 AND i."quantity" <= i."minQuantity"`);
		}
	}

	return {
		whereSql: whereClauses.length > 0 ? `WHERE ${whereClauses.join(" AND ")}` : "",
		params,
	};
};
