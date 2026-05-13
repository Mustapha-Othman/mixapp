import type { InventoryType } from "../../types/database";

type Translate = (key: string) => string;

export const translateInventoryType = (
	type: InventoryType | string,
	t: Translate,
): string => {
	switch (type) {
		case "FOR_SALE":
		case "for_sale":
			return t("inventory.typeForSale");
		case "INTERNAL_USE":
		case "internal_use":
			return t("inventory.typeInternalUse");
		case "BOTH":
		case "both":
			return t("inventory.typeForSaleAndInternalUse");
		default:
			return type;
	}
};
