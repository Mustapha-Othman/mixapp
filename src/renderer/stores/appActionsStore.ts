import { create } from "zustand";

type AppActions = Record<string, any>;

const noop = () => undefined;
const noopAsync = async () => undefined;

const shallowEqualActions = (left: AppActions, right: AppActions) => {
	if (left === right) {
		return true;
	}
	const leftKeys = Object.keys(left);
	const rightKeys = Object.keys(right);
	if (leftKeys.length !== rightKeys.length) {
		return false;
	}
	for (const key of leftKeys) {
		if (
			!Object.hasOwn(right, key) ||
			!Object.is(left[key], right[key])
		) {
			return false;
		}
	}
	return true;
};

const mergeActionPatch = (
	current: AppActions,
	patch: Partial<AppActions>,
): AppActions | null => {
	let hasChanges = false;
	const next = { ...current };
	for (const [key, value] of Object.entries(patch)) {
		if (!Object.is(current[key], value)) {
			next[key] = value;
			hasChanges = true;
		}
	}
	return hasChanges ? next : null;
};

const defaultActions: AppActions = {
	addToast: noop,
	addProductByBarcode: noop,
	addProductToCart: noop,
	api: {} as any,
	cartFinal: 0,
	cartSubtotal: 0,
	cartProfit: 0,
	chartGridColor: "#2a2a35",
	chartLabelColor: "#f1f1f3",
	chartLineData: { labels: [], datasets: [] },
	chartMutedColor: "#6b7280",
	chartSubtleColor: "#9ca3af",
	clearCart: noop,
	changeMyPassword: noop,
	closeInventoryModal: noop,
	computedDiscount: 0,
	computedTax: 0,
	createUserAccount: noop,
	currentUser: null,
	deleteUserAccount: noop,
	expenseDonutData: { labels: [], datasets: [{ data: [] }] },
	expensesByCategory: {},
	exportReport: noop,
	finalizeSale: noop,
	quickFinalizeSale: noop,
	holdSale: noop,
	getDeliveryRemainingClass: () => "",
	getDeliveryRemainingLabel: () => "-",
	getRepairDurationClass: () => "",
	getRepairDurationLabel: () => "-",
	isAdmin: false,
	loadCustomers: noopAsync,
	loadExpenses: noopAsync,
	loadInventory: noopAsync,
	loadInvoiceDetail: noopAsync,
	loadInvoices: noopAsync,
	loadSales: noopAsync,
	loadReports: noopAsync,
	loadRepairDetail: noopAsync,
	loadRepairs: noopAsync,
	loadSettingsLists: noopAsync,
	money: (value: any) => `${value ?? 0}`,
	openCreateCustomerModal: noop,
	openCreateInventoryModal: noop,
	openCreateInvoiceModal: noop,
	openCreateRepairModal: noop,
	openEditCustomerModal: noop,
	openEditInventoryModal: noop,
	openEditInvoiceModal: noop,
	openEditRepairModal: noop,
	openParkedSales: noop,
	openPosWebcamScanner: noop,
	openRepairDetail: noop,
	removeFromCart: noop,
	refreshBootstrap: noopAsync,
	refreshLowStock: noopAsync,
	runTask: async (task: () => Promise<any>) => {
		try {
			return await task();
		} catch {
			return undefined;
		}
	},
	safeDateLabel: () => "-",
	saveSettings: noop,
	setPage: noop,
	setSort: noop,
	t: (key: string) => key,
	toggleUserActivation: noop,
	toggleSelectedRepairPinVisibility: noop,
	toNumber: (value: any, fallback = 0) => Number(value ?? fallback) || fallback,
	topSellingChartData: { labels: [], datasets: [] },
	updateCartQuantity: noop,
	updateCartItemDiscount: noop,
	updateCartUnitPrice: noop,
};

type AppActionsStoreState = {
	actions: AppActions;
	setActions: (actions: AppActions) => void;
	patchActions: (patch: Partial<AppActions>) => void;
};

export const useAppActionsStore = create<AppActionsStoreState>((set) => ({
	actions: defaultActions,
	setActions: (actions) =>
		set((state) =>
			shallowEqualActions(state.actions, actions) ? state : { actions },
		),
	patchActions: (patch) =>
		set((state) => {
			const merged = mergeActionPatch(state.actions, patch);
			return merged ? { actions: merged } : state;
		}),
}));
