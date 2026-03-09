import { create } from "zustand";
import { resolveInitialLanguage, type UiLanguage } from "../../lib/lang";

type StateUpdater<T> = T | ((previous: T) => T);

const withUpdater = <T,>(nextValue: StateUpdater<T>, previous: T): T =>
	typeof nextValue === "function"
		? (nextValue as (value: T) => T)(previous)
		: nextValue;

export type PageKey =
	| "dashboard"
	| "repairs"
	| "repair-detail"
	| "customers"
	| "inventory"
	| "pos"
	| "invoices"
	| "expenses"
	| "reports"
	| "settings";

export type ToastType = "success" | "error" | "info";

export type ToastItem = {
	id: number;
	type: ToastType;
	message: string;
};

export type UiTheme = "dark" | "light";

const resolveInitialTheme = (): UiTheme => {
	if (typeof window === "undefined") {
		return "dark";
	}
	const storedValue = window.localStorage.getItem("phonefixpro.ui.theme");
	if (storedValue === "light" || storedValue === "dark") {
		return storedValue;
	}
	return window.matchMedia?.("(prefers-color-scheme: light)")?.matches
		? "light"
		: "dark";
};

export type UiStoreState = {
	page: PageKey;
	isLoading: boolean;
	isBootLoading: boolean;
	toasts: ToastItem[];
	topSearch: string;
	isLowStockOpen: boolean;
	uiTheme: UiTheme;
	uiLanguage: UiLanguage;
	isCustomerModalOpen: boolean;
	isRepairModalOpen: boolean;
	isInventoryModalOpen: boolean;
	isExpenseModalOpen: boolean;
	isSetupWizardOpen: boolean;
	isSupplierModalOpen: boolean;
	isTechnicianModalOpen: boolean;
	isInvoiceModalOpen: boolean;
	setPage: (nextValue: StateUpdater<PageKey>) => void;
	setIsLoading: (nextValue: StateUpdater<boolean>) => void;
	setIsBootLoading: (nextValue: StateUpdater<boolean>) => void;
	setToasts: (nextValue: StateUpdater<ToastItem[]>) => void;
	setTopSearch: (nextValue: StateUpdater<string>) => void;
	setIsLowStockOpen: (nextValue: StateUpdater<boolean>) => void;
	setUiTheme: (nextValue: StateUpdater<UiTheme>) => void;
	setUiLanguage: (nextValue: StateUpdater<UiLanguage>) => void;
	setIsCustomerModalOpen: (nextValue: StateUpdater<boolean>) => void;
	setIsRepairModalOpen: (nextValue: StateUpdater<boolean>) => void;
	setIsInventoryModalOpen: (nextValue: StateUpdater<boolean>) => void;
	setIsExpenseModalOpen: (nextValue: StateUpdater<boolean>) => void;
	setIsSetupWizardOpen: (nextValue: StateUpdater<boolean>) => void;
	setIsSupplierModalOpen: (nextValue: StateUpdater<boolean>) => void;
	setIsTechnicianModalOpen: (nextValue: StateUpdater<boolean>) => void;
	setIsInvoiceModalOpen: (nextValue: StateUpdater<boolean>) => void;
	resetUiStore: () => void;
};

export const useUiStore = create<UiStoreState>((set) => ({
	page: "dashboard",
	isLoading: false,
	isBootLoading: true,
	toasts: [],
	topSearch: "",
	isLowStockOpen: false,
	uiTheme: resolveInitialTheme(),
	uiLanguage: resolveInitialLanguage(),
	isCustomerModalOpen: false,
	isRepairModalOpen: false,
	isInventoryModalOpen: false,
	isExpenseModalOpen: false,
	isSetupWizardOpen: false,
	isSupplierModalOpen: false,
	isTechnicianModalOpen: false,
	isInvoiceModalOpen: false,
	setPage: (nextValue) =>
		set((state) => ({ page: withUpdater(nextValue, state.page) })),
	setIsLoading: (nextValue) =>
		set((state) => ({ isLoading: withUpdater(nextValue, state.isLoading) })),
	setIsBootLoading: (nextValue) =>
		set((state) => ({ isBootLoading: withUpdater(nextValue, state.isBootLoading) })),
	setToasts: (nextValue) =>
		set((state) => ({ toasts: withUpdater(nextValue, state.toasts) })),
	setTopSearch: (nextValue) =>
		set((state) => ({ topSearch: withUpdater(nextValue, state.topSearch) })),
	setIsLowStockOpen: (nextValue) =>
		set((state) => ({
			isLowStockOpen: withUpdater(nextValue, state.isLowStockOpen),
		})),
	setUiTheme: (nextValue) =>
		set((state) => ({ uiTheme: withUpdater(nextValue, state.uiTheme) })),
	setUiLanguage: (nextValue) =>
		set((state) => ({ uiLanguage: withUpdater(nextValue, state.uiLanguage) })),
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
	resetUiStore: () =>
		set((state) => ({
			page: "dashboard",
			isLoading: false,
			isBootLoading: true,
			toasts: [],
			topSearch: "",
			isLowStockOpen: false,
			isCustomerModalOpen: false,
			isRepairModalOpen: false,
			isInventoryModalOpen: false,
			isExpenseModalOpen: false,
			isSetupWizardOpen: false,
			isSupplierModalOpen: false,
			isTechnicianModalOpen: false,
			isInvoiceModalOpen: false,
			uiTheme: state.uiTheme,
			uiLanguage: state.uiLanguage,
		})),
}));
