import { normalizeDigitsToAscii, normalizeText, toNumber, toPlain } from "../utils.js";
import {
	buildInventoryCategoryFilterClause,
	buildInventoryFilterSql,
	buildInventoryTypeFilterSql,
	resolveInventorySort,
} from "./inventoryFilters.js";
import { mapInventoryListRow } from "./inventoryMapper.js";

const toPageInput = (filters = {}) => {
	const page = Math.max(1, Number.parseInt(`${filters.page ?? 1}`, 10) || 1);
	const pageSize = Math.min(
		100,
		Math.max(1, Number.parseInt(`${filters.pageSize ?? filters.limit ?? 25}`, 10) || 25),
	);
	return { page, pageSize, skip: (page - 1) * pageSize, take: pageSize };
};

const toListResult = (rows, total, page, pageSize) => ({
	rows: toPlain(rows),
	total,
	page,
	pageSize,
	totalPages: Math.max(1, Math.ceil(total / pageSize)),
});

const LOCALIZED_DIGIT_REPLACEMENTS = [
	["٠", "0"],
	["١", "1"],
	["٢", "2"],
	["٣", "3"],
	["٤", "4"],
	["٥", "5"],
	["٦", "6"],
	["٧", "7"],
	["٨", "8"],
	["٩", "9"],
	["۰", "0"],
	["۱", "1"],
	["۲", "2"],
	["۳", "3"],
	["۴", "4"],
	["۵", "5"],
	["۶", "6"],
	["۷", "7"],
	["۸", "8"],
	["۹", "9"],
];

const normalizeSqlDigitsToAscii = (columnSql) =>
	LOCALIZED_DIGIT_REPLACEMENTS.reduce(
		(expression, [localizedDigit, asciiDigit]) => `REPLACE(${expression}, '${localizedDigit}', '${asciiDigit}')`,
		columnSql,
	);

const NORMALIZED_INVENTORY_BARCODE_SQL = normalizeSqlDigitsToAscii(`COALESCE(i."barcode", '')`);

const selectInventoryByCode = async (prisma, matchSql, params, orderSql = `i."updatedAt" DESC`) => {
	const rows = await prisma.$queryRawUnsafe(
		`SELECT
			 i."id" as id,
			 i."name" as name,
			 i."sku" as sku,
			 i."barcode" as barcode,
			 i."imagePath" as imagePath,
			 i."category" as category,
			 i."type" as type,
			 i."brand" as brand,
			 i."model" as model,
			 i."costPrice" as costPrice,
			 i."sellPrice" as sellPrice,
			 i."quantity" as quantity,
			 i."minQuantity" as minQuantity,
			 i."supplierId" as supplierId,
			 i."deletedAt" as deletedAt,
			 i."createdAt" as createdAt,
			 i."updatedAt" as updatedAt
		 FROM "InventoryItem" i
		 WHERE i."deletedAt" IS NULL
		   AND (${matchSql})
		 ORDER BY ${orderSql}
		 LIMIT 1;`,
		...params,
	);
	return toPlain(rows || [])[0] || null;
};

const getInventoryItemCategoryMap = async (prisma, inventoryItemIds = []) => {
	const uniqueIds = [...new Set((inventoryItemIds || []).map((id) => toNumber(id, 0)).filter((id) => id > 0))];
	if (uniqueIds.length < 1) {
		return new Map();
	}
	const placeholders = uniqueIds.map(() => "?").join(", ");
	const rows = await prisma.$queryRawUnsafe(
		`SELECT
			 "inventoryItemId" as inventoryItemId,
			 "categoryName" as categoryName
		 FROM "InventoryItemCategoryLink"
		 WHERE "inventoryItemId" IN (${placeholders})
		 ORDER BY "categoryName" COLLATE NOCASE ASC;`,
		...uniqueIds,
	);
	const map = new Map();
	for (const row of rows || []) {
		const itemId = toNumber(row?.inventoryItemId, 0);
		const categoryName = normalizeText(row?.categoryName);
		if (!itemId || !categoryName) {
			continue;
		}
		const existing = map.get(itemId) || [];
		if (!existing.includes(categoryName)) {
			existing.push(categoryName);
			map.set(itemId, existing);
		}
	}
	return map;
};

const mergeInventoryCategories = (row, linkedCategories = []) => {
	const categories = [];
	const seen = new Set();
	const pushCategory = (value) => {
		const normalizedValue = normalizeText(value);
		if (!normalizedValue) {
			return;
		}
		const key = normalizedValue.toLowerCase();
		if (seen.has(key)) {
			return;
		}
		seen.add(key);
		categories.push(normalizedValue);
	};
	pushCategory(row?.category);
	for (const category of linkedCategories) {
		pushCategory(category);
	}
	return categories;
};

export const attachInventoryCategories = async (prisma, rows) => {
	const plainRows = toPlain(rows || []);
	if (plainRows.length < 1) {
		return plainRows;
	}
	const categoryMap = await getInventoryItemCategoryMap(
		prisma,
		plainRows.map((row) => toNumber(row.id, 0)),
	);
	return plainRows.map((row) => {
		const categories = mergeInventoryCategories(row, categoryMap.get(toNumber(row.id, 0)) || []);
		return {
			...row,
			category: categories[0] || normalizeText(row.category),
			categories,
		};
	});
};

export const getInventoryStockCounts = async (prisma, filters = {}) => {
	const { whereSql, params } = buildInventoryFilterSql(filters, {
		includeStockState: false,
	});
	const rows = await prisma.$queryRawUnsafe(
		`SELECT
			 COALESCE(SUM(CASE WHEN i."quantity" <= i."minQuantity" THEN 1 ELSE 0 END), 0) as refillCount,
			 COALESCE(SUM(CASE WHEN i."quantity" = 0 THEN 1 ELSE 0 END), 0) as outCount
		 FROM "InventoryItem" i
		 ${whereSql};`,
		...params,
	);

	return {
		refill: Math.max(0, toNumber(rows?.[0]?.refillCount, 0)),
		out: Math.max(0, toNumber(rows?.[0]?.outCount, 0)),
	};
};

export const getInventory = async (prisma, filters = {}) => {
	const { page, pageSize, skip, take } = toPageInput(filters);
	const { whereSql, params } = buildInventoryFilterSql(filters, {
		includeStockState: true,
	});
	const { sortColumn, sortOrder } = resolveInventorySort(filters);

	const [countRows, rows] = await Promise.all([
		prisma.$queryRawUnsafe(
			`SELECT COUNT(*) as total
			 FROM "InventoryItem" i
			 ${whereSql};`,
			...params,
		),
		prisma.$queryRawUnsafe(
			`SELECT
				 i."id" as id,
				 i."name" as name,
				 i."sku" as sku,
				 i."barcode" as barcode,
				 i."imagePath" as imagePath,
				 i."category" as category,
				 i."type" as type,
				 i."brand" as brand,
				 i."model" as model,
				 i."costPrice" as costPrice,
				 i."sellPrice" as sellPrice,
				 i."quantity" as quantity,
				 i."minQuantity" as minQuantity,
				 i."supplierId" as supplierId,
				 i."deletedAt" as deletedAt,
				 i."createdAt" as createdAt,
				 i."updatedAt" as updatedAt,
				 priceAudit."timestamp" as last_price_changed_at,
				 priceAudit."user_name" as last_price_changed_by_name,
				 priceAudit."user_role" as last_price_changed_by_role,
				 s."id" as supplier_id,
				 s."name" as supplier_name,
				 s."contactPerson" as supplier_contactPerson,
				 s."phone" as supplier_phone,
				 s."email" as supplier_email,
				 s."address" as supplier_address,
				 s."deletedAt" as supplier_deletedAt,
				 s."createdAt" as supplier_createdAt,
				 s."updatedAt" as supplier_updatedAt
			 FROM "InventoryItem" i
			 LEFT JOIN "Supplier" s ON s."id" = i."supplierId"
			 LEFT JOIN (
			 	SELECT a.*
			 	FROM "audit_logs" a
			 	INNER JOIN (
			 		SELECT "entity_id", MAX("id") as last_id
			 		FROM "audit_logs"
			 		WHERE "module" = 'Inventory'
			 		  AND "entity_type" = 'product'
			 		  AND "action" = 'PRICE_CHANGED'
			 		GROUP BY "entity_id"
			 	) latestPriceAudit ON latestPriceAudit.last_id = a."id"
			 ) priceAudit ON priceAudit."entity_id" = i."id"
			 ${whereSql}
			 ORDER BY ${sortColumn} ${sortOrder}
			 LIMIT ? OFFSET ?;`,
			...params,
			take,
			skip,
		),
	]);

	const mappedRows = toPlain(rows || []).map((row) => mapInventoryListRow(row));
	const mappedRowsWithCategories = await attachInventoryCategories(prisma, mappedRows);
	return toListResult(mappedRowsWithCategories, toNumber(countRows?.[0]?.total, 0), page, pageSize);
};

export const getPosInventoryProducts = async (prisma, filters = {}) => {
	const { page, pageSize, skip, take } = toPageInput(filters);
	const search = normalizeText(normalizeDigitsToAscii(filters.search));
	const categoryFilter = normalizeText(filters.category);
	const whereClauses = [`i."deletedAt" IS NULL`];
	const params = [];
	const typeFilter = buildInventoryTypeFilterSql(filters.type);

	if (search) {
		const pattern = `%${search}%`;
		whereClauses.push(
			`(
				COALESCE(i."sku", '') LIKE ?
				OR COALESCE(i."name", '') LIKE ?
				OR COALESCE(i."brand", '') LIKE ?
				OR COALESCE(i."model", '') LIKE ?
				OR COALESCE(i."barcode", '') LIKE ?
				OR ${NORMALIZED_INVENTORY_BARCODE_SQL} LIKE ?
			)`,
		);
		params.push(pattern, pattern, pattern, pattern, pattern, pattern);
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

	const whereSql = `WHERE ${whereClauses.join(" AND ")}`;

	const [countRows, rows] = await Promise.all([
		prisma.$queryRawUnsafe(
			`SELECT COUNT(*) as total
			 FROM "InventoryItem" i
			 ${whereSql};`,
			...params,
		),
		prisma.$queryRawUnsafe(
			`SELECT
				 i."id" as id,
				 i."name" as name,
				 i."sku" as sku,
				 i."barcode" as barcode,
				 i."imagePath" as imagePath,
				 i."category" as category,
				 i."type" as type,
				 i."brand" as brand,
				 i."model" as model,
				 i."costPrice" as costPrice,
				 i."sellPrice" as sellPrice,
				 i."quantity" as quantity,
				 i."minQuantity" as minQuantity,
				 i."supplierId" as supplierId,
				 i."deletedAt" as deletedAt,
				 i."createdAt" as createdAt,
				 i."updatedAt" as updatedAt
			 FROM "InventoryItem" i
			 ${whereSql}
			 ORDER BY i."updatedAt" DESC
			 LIMIT ? OFFSET ?;`,
			...params,
			take,
			skip,
		),
	]);

	return toListResult(
		toPlain(rows || []).map((row) => mapInventoryListRow(row)),
		toNumber(countRows?.[0]?.total, 0),
		page,
		pageSize,
	);
};

export const getInventoryByCode = async (prisma, rawCode) => {
	const code = normalizeText(normalizeDigitsToAscii(rawCode));
	if (!code) {
		return null;
	}

	const exactRow = await selectInventoryByCode(
		prisma,
		`i."barcode" = ? COLLATE NOCASE OR i."sku" = ? COLLATE NOCASE`,
		[code, code, code],
		`CASE WHEN i."barcode" = ? COLLATE NOCASE THEN 0 ELSE 1 END, i."updatedAt" DESC`,
	);
	if (exactRow) {
		return mapInventoryListRow(exactRow);
	}

	const legacyRow = await selectInventoryByCode(prisma, `${NORMALIZED_INVENTORY_BARCODE_SQL} = ? COLLATE NOCASE`, [code]);
	return legacyRow ? mapInventoryListRow(legacyRow) : null;
};
