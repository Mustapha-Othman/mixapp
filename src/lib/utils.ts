import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

const RepairStatus = (itemststus: string, t: any) => {
	switch (itemststus) {
		case "RECEIVED":
			return t("repairStatus.received");
		case "DIAGNOSING":
			return t("repairStatus.diagnosing");
		case "WAITING_PARTS":
			return t("repairStatus.waitingParts");
		case "IN_REPAIR":
			return t("repairStatus.inRepair");
		case "READY":
			return t("repairStatus.ready");
		case "DELIVERED":
			return t("repairStatus.delivered");
		case "CANCELLED":
			return t("repairStatus.cancelled");
	}
};

const RepairPrio = (status: string, t: any) => {
	switch (status) {
		case "LOW":
			return t("repairPriority.low");
		case "NORMAL":
			return t("repairPriority.normal");
		case "HIGH":
			return t("repairPriority.high");
		case "URGENT":
			return t("repairPriority.urgent");
		default:
			return t("repairPriority.normal");
	}
};

const invoicestatus = (status: string, t: any) => {
	switch (status) {
		case "PAID":
			return t("reportValues.paid");
		case "PARTIAL":
			return t("reportValues.partial");
		case "DRAFT":
			return t("reportValues.draft");
		case "SENT":
			return t("reportValues.sent");
		case "VOID":
			return t("reportValues.voided");
		default:
			return status;
	}
};

const cn = (...inputs: ClassValue[]) => {
	return twMerge(clsx(inputs));
};

export { cn, invoicestatus, RepairPrio, RepairStatus };
