import type { ExpenseCategory } from "../../types/database";

type Translate = (key: string) => string;

export const translateExpenseCategory = (
	category: ExpenseCategory | string,
	t: Translate,
): string => {
	switch (category) {
		case "RENT":
			return t("expenses.categoryRent");
		case "UTILITIES":
			return t("expenses.categoryUtilities");
		case "SUPPLIES":
			return t("expenses.categorySupplies");
		case "SALARY":
			return t("expenses.categorySalary");
		case "EQUIPMENT":
			return t("expenses.categoryEquipment");
		case "MARKETING":
			return t("expenses.categoryMarketing");
		case "OTHER":
			return t("expenses.categoryOther");
		default:
			return category;
	}
};
