const CASHIER_SENSITIVE_FIELDS = new Set([
	"affectedvalue",
	"cost",
	"costprice",
	"cogs",
	"damagedstocklosses",
	"deadstockitemsvalue",
	"defaultinternalcost",
	"financialimpact",
	"grosscogs",
	"internalcost",
	"inventorycost",
	"inventorygainvalue",
	"inventorylosses",
	"inventoryshortagelosses",
	"lowstockitemsvalue",
	"margin",
	"marginpercent",
	"netcogs",
	"newcostprice",
	"oldcostprice",
	"purchasecost",
	"repairpartscost",
	"repairservicecost",
	"returnedcost",
	"salescogs",
	"servicecost",
	"servicescost",
	"stockcostvalue",
	"stockvaluecost",
	"totalcost",
	"totalcostimpact",
	"totalinventoryvaluecost",
	"totalloss",
	"unitinventorycost",
]);
// These legacy repair fields are customer-facing charges, despite their names.
const CASHIER_PUBLIC_REPAIR_PRICE_FIELDS = new Set(["estimatedcost", "finalcost", "laborcost", "partscost"]);

const hasOwn = (value, key) => Object.hasOwn(value, key);

export const isCashierSensitiveField = (key, owner = {}) => {
	const normalizedKey = `${key || ""}`.toLowerCase();
	if (normalizedKey.includes("profit")) {
		return true;
	}
	if (normalizedKey === "unitcost") {
		// RepairJobPart.unitCost is the sale price; inventoryCost is the protected cost price.
		const isRepairPartSalePrice =
			hasOwn(owner, "inventoryCost") && (hasOwn(owner, "partName") || hasOwn(owner, "repairJobId"));
		return !isRepairPartSalePrice;
	}
	if (normalizedKey.includes("cost")) {
		return !CASHIER_PUBLIC_REPAIR_PRICE_FIELDS.has(normalizedKey);
	}
	if (normalizedKey.includes("cogs") || normalizedKey.includes("margin") || normalizedKey.includes("loss")) {
		return true;
	}
	return CASHIER_SENSITIVE_FIELDS.has(normalizedKey);
};

export const redactCashierSensitiveData = (value) => {
	if (Array.isArray(value)) {
		for (const entry of value) {
			redactCashierSensitiveData(entry);
		}
		return value;
	}
	if (!value || typeof value !== "object" || value instanceof Date) {
		return value;
	}
	const prototype = Object.getPrototypeOf(value);
	if (prototype !== Object.prototype && prototype !== null) {
		return value;
	}
	for (const [key, nestedValue] of Object.entries(value)) {
		if (isCashierSensitiveField(key, value)) {
			delete value[key];
			continue;
		}
		redactCashierSensitiveData(nestedValue);
	}
	return value;
};

export const restrictCashierInventoryFilters = (filters = {}) => {
	if (!filters || typeof filters !== "object" || filters.sortBy !== "costPrice") {
		return filters;
	}
	return { ...filters, sortBy: "sellPrice" };
};
