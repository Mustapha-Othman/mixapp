import { create } from "zustand";
import { resolveInitialLanguage, type UiLanguage } from "../../lib/lang";

type StateUpdater<T> = T | ((previous: T) => T);

const withUpdater = <T>(nextValue: StateUpdater<T>, previous: T): T =>
	typeof nextValue === "function" ? (nextValue as (value: T) => T)(previous) : nextValue;

export type PageKey =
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

export type ToastType = "success" | "error" | "info";

export type ToastItem = {
	id: number;
	type: ToastType;
	message: string;
};

export type UiTheme = "dark" | "light";
export type InventoryWorkspaceTab = "stock" | "purchase-orders";
export type QuickActionRequest = {
	id: string;
	sequence: number;
};

const PAGE_KEYS: PageKey[] = [
	"dashboard",
	"repairs",
	"repair-detail",
	"customers",
	"inventory",
	"purchase-orders",
	"pos",
	"invoices",
	"refunds",
	"expenses",
	"debts",
	"electronic-services",
	"reports",
	"settings",
	"about",
];

const createEmptyTopSearchByPage = (): Record<PageKey, string> =>
	PAGE_KEYS.reduce(
		(acc, pageKey) => {
			acc[pageKey] = "";
			return acc;
		},
		{} as Record<PageKey, string>,
	);

const resolveInitialTheme = (): UiTheme => {
	if (typeof window === "undefined") {
		return "light";
	}
	const storedValue = window.localStorage.getItem("unoliteSystem.ui.theme");
	if (storedValue === "light" || storedValue === "dark") {
		return storedValue;
	}
	return "light";
};

export type UiStoreState = {
	page: PageKey;
	isLoading: boolean;
	isBootLoading: boolean;
	toasts: ToastItem[];
	topSearch: string;
	topSearchByPage: Record<PageKey, string>;
	isLowStockOpen: boolean;
	inventoryWorkspaceTab: InventoryWorkspaceTab;
	uiTheme: UiTheme;
	uiLanguage: UiLanguage;
	isCustomerModalOpen: boolean;
	isRepairModalOpen: boolean;
	isInventoryModalOpen: boolean;
	isExpenseModalOpen: boolean;
	isDebtModalOpen: boolean;
	isSetupWizardOpen: boolean;
	isSupplierModalOpen: boolean;
	isTechnicianModalOpen: boolean;
	isInvoiceModalOpen: boolean;
	quickActionRequest: QuickActionRequest | null;
	setPage: (nextValue: StateUpdater<PageKey>) => void;
	setIsLoading: (nextValue: StateUpdater<boolean>) => void;
	setIsBootLoading: (nextValue: StateUpdater<boolean>) => void;
	setToasts: (nextValue: StateUpdater<ToastItem[]>) => void;
	setTopSearch: (nextValue: StateUpdater<string>) => void;
	resetTopSearches: () => void;
	setIsLowStockOpen: (nextValue: StateUpdater<boolean>) => void;
	setInventoryWorkspaceTab: (nextValue: StateUpdater<InventoryWorkspaceTab>) => void;
	setUiTheme: (nextValue: StateUpdater<UiTheme>) => void;
	setUiLanguage: (nextValue: StateUpdater<UiLanguage>) => void;
	setIsCustomerModalOpen: (nextValue: StateUpdater<boolean>) => void;
	setIsRepairModalOpen: (nextValue: StateUpdater<boolean>) => void;
	setIsInventoryModalOpen: (nextValue: StateUpdater<boolean>) => void;
	setIsExpenseModalOpen: (nextValue: StateUpdater<boolean>) => void;
	setIsDebtModalOpen: (nextValue: StateUpdater<boolean>) => void;
	setIsSetupWizardOpen: (nextValue: StateUpdater<boolean>) => void;
	setIsSupplierModalOpen: (nextValue: StateUpdater<boolean>) => void;
	setIsTechnicianModalOpen: (nextValue: StateUpdater<boolean>) => void;
	setIsInvoiceModalOpen: (nextValue: StateUpdater<boolean>) => void;
	requestQuickAction: (id: string) => void;
	resetUiStore: () => void;
};

export const useUiStore = create<UiStoreState>((set) => ({
	page: "dashboard",
	isLoading: false,
	isBootLoading: true,
	toasts: [],
	topSearch: "",
	topSearchByPage: createEmptyTopSearchByPage(),
	isLowStockOpen: false,
	inventoryWorkspaceTab: "stock",
	uiTheme: resolveInitialTheme(),
	uiLanguage: resolveInitialLanguage(),
	isCustomerModalOpen: false,
	isRepairModalOpen: false,
	isInventoryModalOpen: false,
	isExpenseModalOpen: false,
	isDebtModalOpen: false,
	isSetupWizardOpen: false,
	isSupplierModalOpen: false,
	isTechnicianModalOpen: false,
	isInvoiceModalOpen: false,
	quickActionRequest: null,
	setPage: (nextValue) =>
		set((state) => {
			const nextPage = withUpdater(nextValue, state.page);
			if (nextPage === state.page) {
				return state;
			}
			return {
				page: nextPage,
				topSearch: state.topSearchByPage[nextPage] || "",
			};
		}),
	setIsLoading: (nextValue) => set((state) => ({ isLoading: withUpdater(nextValue, state.isLoading) })),
	setIsBootLoading: (nextValue) => set((state) => ({ isBootLoading: withUpdater(nextValue, state.isBootLoading) })),
	setToasts: (nextValue) => set((state) => ({ toasts: withUpdater(nextValue, state.toasts) })),
	setTopSearch: (nextValue) =>
		set((state) => {
			const nextTopSearch = withUpdater(nextValue, state.topSearch);
			const currentPageTopSearch = state.topSearchByPage[state.page] || "";
			if (nextTopSearch === state.topSearch && nextTopSearch === currentPageTopSearch) {
				return state;
			}
			return {
				topSearch: nextTopSearch,
				topSearchByPage: {
					...state.topSearchByPage,
					[state.page]: nextTopSearch,
				},
			};
		}),
	resetTopSearches: () =>
		set(() => ({
			topSearch: "",
			topSearchByPage: createEmptyTopSearchByPage(),
		})),
	setIsLowStockOpen: (nextValue) =>
		set((state) => ({
			isLowStockOpen: withUpdater(nextValue, state.isLowStockOpen),
		})),
	setInventoryWorkspaceTab: (nextValue) =>
		set((state) => ({
			inventoryWorkspaceTab: withUpdater(nextValue, state.inventoryWorkspaceTab),
		})),
	setUiTheme: (nextValue) => set((state) => ({ uiTheme: withUpdater(nextValue, state.uiTheme) })),
	setUiLanguage: (nextValue) => set((state) => ({ uiLanguage: withUpdater(nextValue, state.uiLanguage) })),
	setIsCustomerModalOpen: (nextValue) =>
		set((state) => ({
			isCustomerModalOpen: withUpdater(nextValue, state.isCustomerModalOpen),
		})),
	setIsRepairModalOpen: (nextValue) =>
		set((state) => ({
			isRepairModalOpen: withUpdater(nextValue, state.isRepairModalOpen),
		})),
	setIsInventoryModalOpen: (nextValue) =>
		set((state) => ({
			isInventoryModalOpen: withUpdater(nextValue, state.isInventoryModalOpen),
		})),
	setIsExpenseModalOpen: (nextValue) =>
		set((state) => ({
			isExpenseModalOpen: withUpdater(nextValue, state.isExpenseModalOpen),
		})),
	setIsDebtModalOpen: (nextValue) =>
		set((state) => ({
			isDebtModalOpen: withUpdater(nextValue, state.isDebtModalOpen),
		})),
	setIsSetupWizardOpen: (nextValue) =>
		set((state) => ({
			isSetupWizardOpen: withUpdater(nextValue, state.isSetupWizardOpen),
		})),
	setIsSupplierModalOpen: (nextValue) =>
		set((state) => ({
			isSupplierModalOpen: withUpdater(nextValue, state.isSupplierModalOpen),
		})),
	setIsTechnicianModalOpen: (nextValue) =>
		set((state) => ({
			isTechnicianModalOpen: withUpdater(nextValue, state.isTechnicianModalOpen),
		})),
	setIsInvoiceModalOpen: (nextValue) =>
		set((state) => ({
			isInvoiceModalOpen: withUpdater(nextValue, state.isInvoiceModalOpen),
		})),
	requestQuickAction: (id) =>
		set((state) => ({
			quickActionRequest: {
				id,
				sequence: (state.quickActionRequest?.sequence || 0) + 1,
			},
		})),
	resetUiStore: () =>
		set((state) => ({
			page: "dashboard",
			isLoading: false,
			isBootLoading: true,
			toasts: [],
			topSearch: "",
			topSearchByPage: createEmptyTopSearchByPage(),
			isLowStockOpen: false,
			inventoryWorkspaceTab: "stock",
			isCustomerModalOpen: false,
			isRepairModalOpen: false,
			isInventoryModalOpen: false,
			isExpenseModalOpen: false,
			isDebtModalOpen: false,
			isSetupWizardOpen: false,
			isSupplierModalOpen: false,
			isTechnicianModalOpen: false,
			isInvoiceModalOpen: false,
			quickActionRequest: null,
			uiTheme: state.uiTheme,
			uiLanguage: state.uiLanguage,
		})),
}));
