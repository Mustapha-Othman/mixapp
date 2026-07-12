import { create } from "zustand";
import type { InventoryType, PaymentMethod } from "../../types/database";

type StateUpdater<T> = T | ((previous: T) => T);

const POS_CART_STORAGE_KEY = "unoliteSystem.pos.cart";
let pendingCartWrite: number | null = null;

const withUpdater = <T>(nextValue: StateUpdater<T>, previous: T): T =>
	typeof nextValue === "function" ? (nextValue as (value: T) => T)(previous) : nextValue;

export type CartItem = {
	inventoryItemId: number;
	name: string;
	sku: string;
	imagePath: string | null;
	quantity: number;
	unitPrice: number;
	costPrice: number;
	discountMode: "fixed" | "percent";
	discountValue: number;
	available: number;
};

const readStoredCart = (): CartItem[] => {
	if (typeof window === "undefined") {
		return [];
	}
	try {
		const raw = window.localStorage.getItem(POS_CART_STORAGE_KEY);
		if (!raw) {
			return [];
		}
		const parsed = JSON.parse(raw);
		return Array.isArray(parsed) ? (parsed as CartItem[]) : [];
	} catch {
		return [];
	}
};

const writeStoredCart = (cart: CartItem[]) => {
	if (typeof window === "undefined") {
		return;
	}
	if (pendingCartWrite !== null) {
		window.clearTimeout(pendingCartWrite);
	}
	const cartSnapshot = cart.map((item) => ({ ...item }));
	pendingCartWrite = window.setTimeout(() => {
		pendingCartWrite = null;
		writeStoredCartNow(cartSnapshot);
	}, 80);
};

const writeStoredCartNow = (cart: CartItem[]) => {
	if (typeof window === "undefined") {
		return;
	}
	try {
		if (cart.length < 1) {
			window.localStorage.removeItem(POS_CART_STORAGE_KEY);
			return;
		}
		window.localStorage.setItem(POS_CART_STORAGE_KEY, JSON.stringify(cart));
	} catch {
		// Ignore localStorage write failures (quota/private mode).
	}
};

export type SplitPayment = {
	clientId?: string;
	method: PaymentMethod;
	amount: number;
	reference: string;
};

type LastPosSale = {
	saleId: number;
	saleNumber: string;
	invoiceId: number | null;
};

export type PosStoreState = {
	posProductSearch: string;
	posCategoryFilter: string;
	posTypeFilter: InventoryType | "";
	posCustomerId: string;
	posPaymentMethod: PaymentMethod;
	posDiscountMode: "fixed" | "percent";
	posDiscountValue: string;
	posTaxEnabled: boolean;
	posTaxRate: string;
	posNotes: string;
	posDebitEnabled: boolean;
	posDebitPaidAmount: string;
	posDebitDueDate: string;
	posBarcodeInput: string;
	isPosBarcodeMode: boolean;
	isPosScannerModalOpen: boolean;
	isPosFinalizeModalOpen: boolean;
	isPosQuickFinalizeConfirmOpen: boolean;
	posQuickFinalizePrint: boolean;
	isPosPostSaleModalOpen: boolean;
	isPosHoldListModalOpen: boolean;
	cashTendered: string;
	splitPayments: SplitPayment[];
	lastPosSale: LastPosSale | null;
	cart: CartItem[];
	posProductsRefreshKey: number;
	setPosProductSearch: (nextValue: StateUpdater<string>) => void;
	setPosCategoryFilter: (nextValue: StateUpdater<string>) => void;
	setPosTypeFilter: (nextValue: StateUpdater<InventoryType | "">) => void;
	setPosCustomerId: (nextValue: StateUpdater<string>) => void;
	setPosPaymentMethod: (nextValue: StateUpdater<PaymentMethod>) => void;
	setPosDiscountMode: (nextValue: StateUpdater<"fixed" | "percent">) => void;
	setPosDiscountValue: (nextValue: StateUpdater<string>) => void;
	setPosTaxEnabled: (nextValue: StateUpdater<boolean>) => void;
	setPosTaxRate: (nextValue: StateUpdater<string>) => void;
	setPosNotes: (nextValue: StateUpdater<string>) => void;
	setPosDebitEnabled: (nextValue: StateUpdater<boolean>) => void;
	setPosDebitPaidAmount: (nextValue: StateUpdater<string>) => void;
	setPosDebitDueDate: (nextValue: StateUpdater<string>) => void;
	setPosBarcodeInput: (nextValue: StateUpdater<string>) => void;
	setIsPosBarcodeMode: (nextValue: StateUpdater<boolean>) => void;
	setIsPosScannerModalOpen: (nextValue: StateUpdater<boolean>) => void;
	setIsPosFinalizeModalOpen: (nextValue: StateUpdater<boolean>) => void;
	setIsPosQuickFinalizeConfirmOpen: (nextValue: StateUpdater<boolean>) => void;
	setPosQuickFinalizePrint: (nextValue: StateUpdater<boolean>) => void;
	setIsPosPostSaleModalOpen: (nextValue: StateUpdater<boolean>) => void;
	setIsPosHoldListModalOpen: (nextValue: StateUpdater<boolean>) => void;
	setCashTendered: (nextValue: StateUpdater<string>) => void;
	setSplitPayments: (nextValue: StateUpdater<SplitPayment[]>) => void;
	setLastPosSale: (nextValue: StateUpdater<LastPosSale | null>) => void;
	setCart: (nextValue: StateUpdater<CartItem[]>) => void;
	triggerPosProductsRefresh: () => void;
	resetPosStore: () => void;
};

export const usePosStore = create<PosStoreState>((set) => ({
	posProductSearch: "",
	posCategoryFilter: "",
	posTypeFilter: "FOR_SALE",
	posCustomerId: "",
	posPaymentMethod: "CASH",
	posDiscountMode: "percent",
	posDiscountValue: "0",
	posTaxEnabled: false,
	posTaxRate: "0",
	posNotes: "",
	posDebitEnabled: false,
	posDebitPaidAmount: "",
	posDebitDueDate: "",
	posBarcodeInput: "",
	isPosBarcodeMode: false,
	isPosScannerModalOpen: false,
	isPosFinalizeModalOpen: false,
	isPosQuickFinalizeConfirmOpen: false,
	posQuickFinalizePrint: false,
	isPosPostSaleModalOpen: false,
	isPosHoldListModalOpen: false,
	cashTendered: "",
	splitPayments: [],
	lastPosSale: null,
	cart: readStoredCart(),
	posProductsRefreshKey: 0,
	setPosProductSearch: (nextValue) =>
		set((state) => ({
			posProductSearch: withUpdater(nextValue, state.posProductSearch),
		})),
	setPosCategoryFilter: (nextValue) =>
		set((state) => ({
			posCategoryFilter: withUpdater(nextValue, state.posCategoryFilter),
		})),
	setPosTypeFilter: (nextValue) =>
		set((state) => ({
			posTypeFilter: withUpdater(nextValue, state.posTypeFilter),
		})),
	setPosCustomerId: (nextValue) =>
		set((state) => ({
			posCustomerId: withUpdater(nextValue, state.posCustomerId),
		})),
	setPosPaymentMethod: (nextValue) =>
		set((state) => ({
			posPaymentMethod: withUpdater(nextValue, state.posPaymentMethod),
		})),
	setPosDiscountMode: (nextValue) =>
		set((state) => ({
			posDiscountMode: withUpdater(nextValue, state.posDiscountMode),
		})),
	setPosDiscountValue: (nextValue) =>
		set((state) => ({
			posDiscountValue: withUpdater(nextValue, state.posDiscountValue),
		})),
	setPosTaxEnabled: (nextValue) =>
		set((state) => ({
			posTaxEnabled: withUpdater(nextValue, state.posTaxEnabled),
		})),
	setPosTaxRate: (nextValue) =>
		set((state) => ({
			posTaxRate: withUpdater(nextValue, state.posTaxRate),
		})),
	setPosNotes: (nextValue) => set((state) => ({ posNotes: withUpdater(nextValue, state.posNotes) })),
	setPosDebitEnabled: (nextValue) =>
		set((state) => ({
			posDebitEnabled: withUpdater(nextValue, state.posDebitEnabled),
		})),
	setPosDebitPaidAmount: (nextValue) =>
		set((state) => ({
			posDebitPaidAmount: withUpdater(nextValue, state.posDebitPaidAmount),
		})),
	setPosDebitDueDate: (nextValue) =>
		set((state) => ({
			posDebitDueDate: withUpdater(nextValue, state.posDebitDueDate),
		})),
	setPosBarcodeInput: (nextValue) =>
		set((state) => ({
			posBarcodeInput: withUpdater(nextValue, state.posBarcodeInput),
		})),
	setIsPosBarcodeMode: (nextValue) =>
		set((state) => ({
			isPosBarcodeMode: withUpdater(nextValue, state.isPosBarcodeMode),
		})),
	setIsPosScannerModalOpen: (nextValue) =>
		set((state) => ({
			isPosScannerModalOpen: withUpdater(nextValue, state.isPosScannerModalOpen),
		})),
	setIsPosFinalizeModalOpen: (nextValue) =>
		set((state) => ({
			isPosFinalizeModalOpen: withUpdater(nextValue, state.isPosFinalizeModalOpen),
		})),
	setIsPosQuickFinalizeConfirmOpen: (nextValue) =>
		set((state) => ({
			isPosQuickFinalizeConfirmOpen: withUpdater(nextValue, state.isPosQuickFinalizeConfirmOpen),
		})),
	setPosQuickFinalizePrint: (nextValue) =>
		set((state) => ({
			posQuickFinalizePrint: withUpdater(nextValue, state.posQuickFinalizePrint),
		})),
	setIsPosPostSaleModalOpen: (nextValue) =>
		set((state) => ({
			isPosPostSaleModalOpen: withUpdater(nextValue, state.isPosPostSaleModalOpen),
		})),
	setIsPosHoldListModalOpen: (nextValue) =>
		set((state) => ({
			isPosHoldListModalOpen: withUpdater(nextValue, state.isPosHoldListModalOpen),
		})),
	setCashTendered: (nextValue) =>
		set((state) => ({
			cashTendered: withUpdater(nextValue, state.cashTendered),
		})),
	setSplitPayments: (nextValue) =>
		set((state) => ({
			splitPayments: withUpdater(nextValue, state.splitPayments),
		})),
	setLastPosSale: (nextValue) => set((state) => ({ lastPosSale: withUpdater(nextValue, state.lastPosSale) })),
	setCart: (nextValue) =>
		set((state) => {
			const nextCart = withUpdater(nextValue, state.cart);
			writeStoredCart(nextCart);
			if (nextCart.length < 1) {
				return {
					cart: nextCart,
					cashTendered: "",
					splitPayments: [],
					posDebitPaidAmount: "",
				};
			}
			return { cart: nextCart };
		}),
	triggerPosProductsRefresh: () => set((state) => ({ posProductsRefreshKey: state.posProductsRefreshKey + 1 })),
	resetPosStore: () =>
		set(() => {
			writeStoredCart([]);
			return {
				posProductSearch: "",
				posCategoryFilter: "",
				posTypeFilter: "FOR_SALE",
				posCustomerId: "",
				posPaymentMethod: "CASH",
				posDiscountMode: "percent",
				posDiscountValue: "0",
				posTaxEnabled: false,
				posTaxRate: "0",
				posNotes: "",
				posDebitEnabled: false,
				posDebitPaidAmount: "",
				posDebitDueDate: "",
				posBarcodeInput: "",
				isPosBarcodeMode: false,
				isPosScannerModalOpen: false,
				isPosFinalizeModalOpen: false,
				isPosQuickFinalizeConfirmOpen: false,
				posQuickFinalizePrint: false,
				isPosPostSaleModalOpen: false,
				isPosHoldListModalOpen: false,
				cashTendered: "",
				splitPayments: [],
				lastPosSale: null,
				cart: [],
				posProductsRefreshKey: 0,
			};
		}),
}));
