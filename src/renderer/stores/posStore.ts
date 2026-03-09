import { create } from "zustand";
import type { PaymentMethod } from "../../types/database";

type StateUpdater<T> = T | ((previous: T) => T);

const withUpdater = <T,>(nextValue: StateUpdater<T>, previous: T): T =>
	typeof nextValue === "function"
		? (nextValue as (value: T) => T)(previous)
		: nextValue;

type CartItem = {
	inventoryItemId: number;
	name: string;
	sku: string;
	imagePath: string | null;
	quantity: number;
	unitPrice: number;
	discountMode: "fixed" | "percent";
	discountValue: number;
	available: number;
};

export type SplitPayment = {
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
	posCustomerId: string;
	posPaymentMethod: PaymentMethod;
	posDiscountMode: "fixed" | "percent";
	posDiscountValue: string;
	posTaxEnabled: boolean;
	posTaxRate: string;
	posNotes: string;
	posBarcodeInput: string;
	isPosBarcodeMode: boolean;
	isPosScannerModalOpen: boolean;
	isPosFinalizeModalOpen: boolean;
	isPosPostSaleModalOpen: boolean;
	isPosHoldListModalOpen: boolean;
	cashTendered: string;
	splitPayments: SplitPayment[];
	lastPosSale: LastPosSale | null;
	cart: CartItem[];
	setPosProductSearch: (nextValue: StateUpdater<string>) => void;
	setPosCategoryFilter: (nextValue: StateUpdater<string>) => void;
	setPosCustomerId: (nextValue: StateUpdater<string>) => void;
	setPosPaymentMethod: (nextValue: StateUpdater<PaymentMethod>) => void;
	setPosDiscountMode: (nextValue: StateUpdater<"fixed" | "percent">) => void;
	setPosDiscountValue: (nextValue: StateUpdater<string>) => void;
	setPosTaxEnabled: (nextValue: StateUpdater<boolean>) => void;
	setPosTaxRate: (nextValue: StateUpdater<string>) => void;
	setPosNotes: (nextValue: StateUpdater<string>) => void;
	setPosBarcodeInput: (nextValue: StateUpdater<string>) => void;
	setIsPosBarcodeMode: (nextValue: StateUpdater<boolean>) => void;
	setIsPosScannerModalOpen: (nextValue: StateUpdater<boolean>) => void;
	setIsPosFinalizeModalOpen: (nextValue: StateUpdater<boolean>) => void;
	setIsPosPostSaleModalOpen: (nextValue: StateUpdater<boolean>) => void;
	setIsPosHoldListModalOpen: (nextValue: StateUpdater<boolean>) => void;
	setCashTendered: (nextValue: StateUpdater<string>) => void;
	setSplitPayments: (nextValue: StateUpdater<SplitPayment[]>) => void;
	setLastPosSale: (nextValue: StateUpdater<LastPosSale | null>) => void;
	setCart: (nextValue: StateUpdater<CartItem[]>) => void;
	resetPosStore: () => void;
};

export const usePosStore = create<PosStoreState>((set) => ({
	posProductSearch: "",
	posCategoryFilter: "",
	posCustomerId: "",
	posPaymentMethod: "CASH",
	posDiscountMode: "fixed",
	posDiscountValue: "0",
	posTaxEnabled: true,
	posTaxRate: "0",
	posNotes: "",
	posBarcodeInput: "",
	isPosBarcodeMode: false,
	isPosScannerModalOpen: false,
	isPosFinalizeModalOpen: false,
	isPosPostSaleModalOpen: false,
	isPosHoldListModalOpen: false,
	cashTendered: "",
	splitPayments: [],
	lastPosSale: null,
	cart: [],
	setPosProductSearch: (nextValue) =>
		set((state) => ({
			posProductSearch: withUpdater(nextValue, state.posProductSearch),
		})),
	setPosCategoryFilter: (nextValue) =>
		set((state) => ({
			posCategoryFilter: withUpdater(nextValue, state.posCategoryFilter),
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
	setPosNotes: (nextValue) =>
		set((state) => ({ posNotes: withUpdater(nextValue, state.posNotes) })),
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
	setIsPosPostSaleModalOpen: (nextValue) =>
		set((state) => ({
			isPosPostSaleModalOpen: withUpdater(
				nextValue,
				state.isPosPostSaleModalOpen,
			),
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
	setLastPosSale: (nextValue) =>
		set((state) => ({ lastPosSale: withUpdater(nextValue, state.lastPosSale) })),
	setCart: (nextValue) =>
		set((state) => ({ cart: withUpdater(nextValue, state.cart) })),
	resetPosStore: () =>
		set({
			posProductSearch: "",
			posCategoryFilter: "",
			posCustomerId: "",
			posPaymentMethod: "CASH",
			posDiscountMode: "fixed",
			posDiscountValue: "0",
			posTaxEnabled: true,
			posTaxRate: "0",
			posNotes: "",
			posBarcodeInput: "",
			isPosBarcodeMode: false,
			isPosScannerModalOpen: false,
			isPosFinalizeModalOpen: false,
			isPosPostSaleModalOpen: false,
			isPosHoldListModalOpen: false,
			cashTendered: "",
			splitPayments: [],
			lastPosSale: null,
			cart: [],
		}),
}));
