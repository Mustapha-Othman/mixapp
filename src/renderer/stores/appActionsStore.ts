import { create } from "zustand";
import type { AuthUser, Customer, InventoryItem, Invoice, RepairJob, UnoLiteSystemApi } from "../../types/database";

type ToastType = "success" | "error" | "info";
type SortOrder = "asc" | "desc";
type PageKey =
	| "dashboard"
	| "repairs"
	| "repair-detail"
	| "customers"
	| "inventory"
	| "purchase-orders"
	| "pos"
	| "invoices"
	| "refunds"
	| "expenses"
	| "debts"
	| "electronic-services"
	| "reports"
	| "settings"
	| "about";
type StateSetter<T> = (value: T | ((previous: T) => T)) => void;
type SortableQuery = { sortBy: string; sortOrder: SortOrder };
type JsonPrimitive = string | number | boolean | null;
type JsonValue = JsonPrimitive | JsonValue[] | { [key: string]: JsonValue };
type ChartData = { labels: string[]; datasets: Array<{ [key: string]: JsonValue }> };
type ExpenseCategoryTotals = Record<string, number>;

export type AppActions = {
	addToast: (type: ToastType, message: string) => void;
	addProductByBarcode: (rawCode: string) => void;
	addProductToCart: (item: InventoryItem) => void;
	api: UnoLiteSystemApi;
	cartFinal: number;
	cartSubtotal: number;
	cartProfit: number;
	chartGridColor: string;
	chartLabelColor: string;
	chartLineData: ChartData;
	chartMutedColor: string;
	chartSubtleColor: string;
	clearCart: (requireConfirmation?: boolean) => void;
	changeMyPassword: () => void;
	closeInventoryModal: () => void;
	computedDiscount: number;
	computedTax: number;
	createUserAccount: () => void;
	currentUser: AuthUser | null;
	deleteUserAccount: (user: AuthUser) => void;
	expenseDonutData: ChartData;
	expensesByCategory: ExpenseCategoryTotals;
	exportReport: (formatType: "pdf" | "csv") => void;
	finalizeSale: () => void;
	quickFinalizeSale: (options?: { print?: boolean }) => void;
	holdSale: () => void;
	getDeliveryRemainingClass: (repair: RepairJob) => string;
	getDeliveryRemainingLabel: (repair: RepairJob) => string;
	getRepairDurationClass: (repair: RepairJob) => string;
	getRepairDurationLabel: (repair: RepairJob) => string;
	isAdmin: boolean;
	loadCustomers: () => Promise<void>;
	loadExpenses: () => Promise<void>;
	loadInventory: (pageSizeOverride?: number) => Promise<void>;
	loadInvoiceDetail: (invoiceId: number) => Promise<void>;
	loadInvoices: () => Promise<void>;
	loadSales: () => Promise<void>;
	loadReports: (force?: boolean) => Promise<void>;
	loadRepairDetail: (repairId: number) => Promise<void>;
	loadRepairs: () => Promise<void>;
	loadSettingsLists: () => Promise<void>;
	money: (value: unknown) => string;
	openCreateCustomerModal: () => void;
	openCreateInventoryModal: () => void;
	openCreateInvoiceModal: (defaults?: Record<string, string>) => void;
	openCreateRepairModal: () => void;
	openEditCustomerModal: (customer: Customer) => void;
	openEditInventoryModal: (item: InventoryItem) => void;
	openEditInvoiceModal: (invoice: Invoice) => void;
	openEditRepairModal: (repair: RepairJob) => void;
	openParkedSales: () => void;
	openPosWebcamScanner: () => void;
	openRepairDetail: (repairId: number) => void;
	removeFromCart: (inventoryItemId: number) => void;
	refreshBootstrap: () => Promise<void>;
	refreshLowStock: () => Promise<void>;
	runTask: <T>(task: () => Promise<T>, successMessage?: string) => Promise<T | undefined>;
	safeDateLabel: (value?: string | null) => string;
	saveSettings: () => void;
	setPage: (page: PageKey) => void;
	setSort: <T extends SortableQuery>(setter: StateSetter<T>, field: string) => void;
	t: (key: string) => string;
	toggleUserActivation: (user: AuthUser) => void;
	toggleSelectedRepairPinVisibility: () => void;
	toNumber: (value: unknown, fallback?: number) => number;
	topSellingChartData: ChartData;
	updateCartQuantity: (inventoryItemId: number, quantity: number) => void;
	updateCartItemDiscount: (inventoryItemId: number, discountMode: "fixed" | "percent", discountValue: number) => void;
	updateCartUnitPrice: (inventoryItemId: number, unitPrice: number) => void;
};

export type AppActionFunctions = Omit<
	AppActions,
	| "api"
	| "cartFinal"
	| "cartSubtotal"
	| "cartProfit"
	| "chartGridColor"
	| "chartLabelColor"
	| "chartLineData"
	| "chartMutedColor"
	| "chartSubtleColor"
	| "computedDiscount"
	| "computedTax"
	| "currentUser"
	| "expenseDonutData"
	| "expensesByCategory"
	| "isAdmin"
	| "topSellingChartData"
>;

const unavailableApi = new Proxy(
	{},
	{
		get() {
			throw new Error("validation.apiUnavailable");
		},
	},
) as UnoLiteSystemApi;

const noop = () => undefined;
const noopAsync = async () => undefined;

const shallowEqualActions = (left: AppActions, right: AppActions) => {
	if (left === right) {
		return true;
	}
	const leftKeys = Object.keys(left) as Array<keyof AppActions>;
	const rightKeys = Object.keys(right) as Array<keyof AppActions>;
	if (leftKeys.length !== rightKeys.length) {
		return false;
	}
	for (const key of leftKeys) {
		if (!Object.hasOwn(right, key) || !Object.is(left[key], right[key])) {
			return false;
		}
	}
	return true;
};

const mergeActionPatch = (current: AppActions, patch: Partial<AppActions>): AppActions | null => {
	let hasChanges = false;
	const next = { ...current };
	for (const key of Object.keys(patch) as Array<keyof AppActions>) {
		const value = patch[key];
		if (!Object.is(current[key], value)) {
			Object.assign(next, { [key]: value });
			hasChanges = true;
		}
	}
	return hasChanges ? next : null;
};

const defaultActions: AppActions = {
	addToast: noop,
	addProductByBarcode: noop,
	addProductToCart: noop,
	api: unavailableApi,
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
	money: (value) => `${value ?? 0}`,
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
	runTask: async <T>(task: () => Promise<T>) => {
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
	toNumber: (value, fallback = 0) => Number(value ?? fallback) || fallback,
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
	setActions: (actions) => set((state) => (shallowEqualActions(state.actions, actions) ? state : { actions })),
	patchActions: (patch) =>
		set((state) => {
			const merged = mergeActionPatch(state.actions, patch);
			return merged ? { actions: merged } : state;
		}),
}));
