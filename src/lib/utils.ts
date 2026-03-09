const RepairStatus = (itemststus: string, t: any) => {
	switch (itemststus) {
		case "RECEIVED":
			return t("RECEIVED.devices");
		case "DIAGNOSING":
			return t("DIAGNOSING.devices");
		case "WAITING_PARTS":
			return t("WAITING_PARTS.devices");
		case "IN_REPAIR":
			return t("IN_REPAIR.devices");
		case "READY":
			return t("READY.devices");
		case "DELIVERED":
			return t("DELIVERED.devices");
		case "CANCELLED":
			return t("CANCELLED.devices");
	}
};

const RepairPrio = (status: string, t: any) => {
	switch (status) {
		case "LOW":
			return t("low.prio");
		case "NORMAL":
			return t("normal.prio");
		case "HIGH":
			return t("high.prio");
		case "URGENT":
			return t("urgent.prio");
	}
};

export { RepairStatus, RepairPrio };
