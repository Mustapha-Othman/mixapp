import type { IScannerControls } from "@zxing/browser";
import {
	AlertTriangle,
	Banknote,
	Barcode,
	Calculator,
	Camera,
	Check,
	Copy,
	CreditCard,
	Grid,
	List,
	PackageOpen,
	PlayCircle,
	PlusCircle,
	Receipt,
	RefreshCcw,
	ShoppingCart,
	Smartphone,
	Trash2,
	User,
	UserPlus,
} from "lucide-react";
import {
	memo,
	type KeyboardEvent as ReactKeyboardEvent,
	useCallback,
	useEffect,
	useMemo,
	useReducer,
	useRef,
	useState,
} from "react";
import { useShallow } from "zustand/react/shallow";
import { cn } from "../../lib/utils";
import type { ApiListResult, Customer, InventoryItem, InventoryType, Sale } from "../../types/database";
import Modal from "../components/Modal";
import Pager from "../components/Pager";
import { useLang } from "../hooks/useLang";
import { useAppActionsStore } from "../stores/appActionsStore";
import { useCustomerStore } from "../stores/customerStore";
import { useOperationsStore } from "../stores/operationsStore";
import { type CartItem, usePosStore } from "../stores/posStore";
import { toFileImageSrc } from "../utils/fileImageSrc";
import {
	canUseVisibleProductAfterBarcodeMiss,
	normalizeBarcodeCode,
	normalizeBarcodeDigits,
} from "../utils/posBarcode";
import {
	formatCalculatorDisplay,
	INITIAL_POS_CALCULATOR_STATE,
	posCalculatorReducer,
	type PosCalculatorAction,
} from "../utils/posCalculator";

const SCANNER_IGNORED_ERRORS = new Set(["NotFoundException", "ChecksumException", "FormatException"]);

const SCANNER_CONSTRAINTS: MediaStreamConstraints = {
	audio: false,
	video: {
		facingMode: { ideal: "environment" },
		width: { ideal: 1920 },
		height: { ideal: 1080 },
	},
};

const HID_SCANNER_RESET_MS = 120;
const HID_SCANNER_MIN_LENGTH = 4;
const HID_SCANNER_MAX_LENGTH = 64;
const POS_PRODUCT_VIEW_MODE_KEY = "unoliteSystem.pos.productViewMode";
const POS_PRODUCTS_PAGE_SIZE = 32;
const POS_PRODUCTS_LARGE_PAGE_SIZE = 100;

const CALCULATOR_KEYS: Array<{
	label: string;
	ariaLabelEn: string;
	ariaLabelAr: string;
	action: PosCalculatorAction;
	tone?: "danger" | "operator" | "equals";
	wide?: boolean;
}> = [
	{ label: "C", ariaLabelEn: "Clear calculator", ariaLabelAr: "مسح الحاسبة", action: { type: "clear" }, tone: "danger" },
	{ label: "⌫", ariaLabelEn: "Backspace", ariaLabelAr: "حذف الرقم الأخير", action: { type: "backspace" } },
	{ label: "%", ariaLabelEn: "Percent", ariaLabelAr: "نسبة مئوية", action: { type: "percent" }, tone: "operator" },
	{ label: "÷", ariaLabelEn: "Divide", ariaLabelAr: "قسمة", action: { type: "operator", operator: "÷" }, tone: "operator" },
	{ label: "7", ariaLabelEn: "Seven", ariaLabelAr: "سبعة", action: { type: "digit", digit: "7" } },
	{ label: "8", ariaLabelEn: "Eight", ariaLabelAr: "ثمانية", action: { type: "digit", digit: "8" } },
	{ label: "9", ariaLabelEn: "Nine", ariaLabelAr: "تسعة", action: { type: "digit", digit: "9" } },
	{ label: "×", ariaLabelEn: "Multiply", ariaLabelAr: "ضرب", action: { type: "operator", operator: "×" }, tone: "operator" },
	{ label: "4", ariaLabelEn: "Four", ariaLabelAr: "أربعة", action: { type: "digit", digit: "4" } },
	{ label: "5", ariaLabelEn: "Five", ariaLabelAr: "خمسة", action: { type: "digit", digit: "5" } },
	{ label: "6", ariaLabelEn: "Six", ariaLabelAr: "ستة", action: { type: "digit", digit: "6" } },
	{ label: "−", ariaLabelEn: "Subtract", ariaLabelAr: "طرح", action: { type: "operator", operator: "−" }, tone: "operator" },
	{ label: "1", ariaLabelEn: "One", ariaLabelAr: "واحد", action: { type: "digit", digit: "1" } },
	{ label: "2", ariaLabelEn: "Two", ariaLabelAr: "اثنان", action: { type: "digit", digit: "2" } },
	{ label: "3", ariaLabelEn: "Three", ariaLabelAr: "ثلاثة", action: { type: "digit", digit: "3" } },
	{ label: "+", ariaLabelEn: "Add", ariaLabelAr: "جمع", action: { type: "operator", operator: "+" }, tone: "operator" },
	{ label: "0", ariaLabelEn: "Zero", ariaLabelAr: "صفر", action: { type: "digit", digit: "0" }, wide: true },
	{ label: ".", ariaLabelEn: "Decimal point", ariaLabelAr: "علامة عشرية", action: { type: "decimal" } },
	{ label: "=", ariaLabelEn: "Equals", ariaLabelAr: "يساوي", action: { type: "equals" }, tone: "equals" },
];

const createSplitPaymentClientId = () =>
	typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
		? crypto.randomUUID()
		: `split-${Date.now()}-${Math.random().toString(36).slice(2)}`;

const isWalkInCustomer = (customer: Customer | null | undefined) =>
	`${customer?.phone || ""}`.trim().toUpperCase() === "WALK-IN" ||
	`${customer?.name || ""}`.trim().toLowerCase() === "walk-in customer";

const formatDateInputValue = (date: Date) => {
	const year = date.getFullYear();
	const month = `${date.getMonth() + 1}`.padStart(2, "0");
	const day = `${date.getDate()}`.padStart(2, "0");
	return `${year}-${month}-${day}`;
};

const getDefaultDebitDueDate = () => {
	const date = new Date();
	date.setDate(date.getDate() + 7);
	return formatDateInputValue(date);
};

const getCartItemDiscountAmount = (item: CartItem) => {
	const lineSubtotal = Math.max(0, item.quantity * item.unitPrice);
	const rawDiscount = Math.max(0, Number(item.discountValue || 0));
	const discount = item.discountMode === "percent" ? lineSubtotal * (Math.min(100, rawDiscount) / 100) : rawDiscount;
	return Math.min(lineSubtotal, discount);
};

const getCartItemNetTotal = (item: CartItem) =>
	Math.max(0, item.quantity * item.unitPrice - getCartItemDiscountAmount(item));

const PRODUCT_SKELETON_KEYS = Array.from({ length: 8 }, (_, index) => `product-skeleton-${index + 1}`);

const useDebouncedValue = <T,>(value: T, delayMs: number) => {
	const [debouncedValue, setDebouncedValue] = useState(value);

	useEffect(() => {
		const timeoutId = window.setTimeout(() => {
			setDebouncedValue(value);
		}, delayMs);

		return () => {
			window.clearTimeout(timeoutId);
		};
	}, [value, delayMs]);

	return debouncedValue;
};

const Kbd = ({ children }: { children: React.ReactNode }) => (
	<kbd className="inline-flex min-w-7 items-center justify-center rounded border border-(--border) bg-(--bg) px-1.5 py-0.5 font-bold text-(--text) text-[11px] leading-none shadow-sm">
		{children}
	</kbd>
);

function SalesPage() {
	const { t, uiLanguage } = useLang();
	const barcodeCanvasRef = useRef<HTMLCanvasElement | null>(null);
	const debitPaidAmountInputRef = useRef<HTMLInputElement | null>(null);
	const posCustomerSearchInputRef = useRef<HTMLInputElement | null>(null);
	const [labelItem, setLabelItem] = useState<InventoryItem | null>(null);
	const [posProductViewMode, setPosProductViewMode] = useState<"grid" | "list">(() => {
		if (typeof window === "undefined") {
			return "grid";
		}
		return window.localStorage.getItem(POS_PRODUCT_VIEW_MODE_KEY) === "list" ? "list" : "grid";
	});
	const [isPosCustomerMenuOpen, setIsPosCustomerMenuOpen] = useState(false);
	const [isPosCalculatorOpen, setIsPosCalculatorOpen] = useState(false);
	const [calculatorState, dispatchCalculator] = useReducer(posCalculatorReducer, INITIAL_POS_CALCULATOR_STATE);
	const [posCustomerSearch, setPosCustomerSearch] = useState("");
	const [posProductsPage, setPosProductsPage] = useState(1);
	const [posProductsPageSize, setPosProductsPageSize] = useState<32 | 100>(POS_PRODUCTS_PAGE_SIZE);
	const [isPosProductsLoading, setIsPosProductsLoading] = useState(false);
	const [posProductsError, setPosProductsError] = useState(false);
	const [posProductsRetryKey, setPosProductsRetryKey] = useState(0);
	const [focusedProductIndex, setFocusedProductIndex] = useState(0);
	const [posProducts, setPosProducts] = useState<ApiListResult<InventoryItem>>({
		rows: [],
		total: 0,
		page: 1,
		pageSize: POS_PRODUCTS_PAGE_SIZE,
		totalPages: 1,
	});
	const [loadedPosProductSearch, setLoadedPosProductSearch] = useState("");
	const posProductsRequestRef = useRef(0);
	const scannerVideoRef = useRef<HTMLVideoElement | null>(null);
	const scannerControlsRef = useRef<IScannerControls | null>(null);
	const scannerLastCodeRef = useRef("");
	const scannerStableHitsRef = useRef(0);
	const scannerLastErrorToastAtRef = useRef(0);
	const hidScannerBufferRef = useRef("");
	const hidScannerLastInputAtRef = useRef(0);
	const autoCashTenderedRef = useRef(false);
	const { customers } = useCustomerStore(
		useShallow((state) => ({
			customers: state.customers,
		})),
	);
	const { bootstrap } = useOperationsStore(
		useShallow((state) => ({
			bootstrap: state.bootstrap,
		})),
	);
	const {
		posProductSearch,
		posBarcodeInput,
		setPosBarcodeInput,
		isPosBarcodeMode,
		setIsPosBarcodeMode,
		posCategoryFilter,
		setPosCategoryFilter,
		posTypeFilter,
		setPosTypeFilter,
		posCustomerId,
		setPosCustomerId,
		posPaymentMethod,
		setPosPaymentMethod,
		posDiscountMode,
		setPosDiscountMode,
		posDiscountValue,
		setPosDiscountValue,
		posTaxEnabled,
		setPosTaxEnabled,
		posTaxRate,
		setPosTaxRate,
		cashTendered,
		setCashTendered,
		splitPayments,
		setSplitPayments,
		posNotes,
		setPosNotes,
		posDebitEnabled,
		setPosDebitEnabled,
		posDebitPaidAmount,
		setPosDebitPaidAmount,
		posDebitDueDate,
		setPosDebitDueDate,
		cart,
		posProductsRefreshKey,
		isPosScannerModalOpen,
		setIsPosScannerModalOpen,
		setIsPosQuickFinalizeConfirmOpen,
		setPosQuickFinalizePrint,
	} = usePosStore(
		useShallow((state) => ({
			posProductSearch: state.posProductSearch,
			posBarcodeInput: state.posBarcodeInput,
			setPosBarcodeInput: state.setPosBarcodeInput,
			isPosBarcodeMode: state.isPosBarcodeMode,
			setIsPosBarcodeMode: state.setIsPosBarcodeMode,
			posCategoryFilter: state.posCategoryFilter,
			setPosCategoryFilter: state.setPosCategoryFilter,
			posTypeFilter: state.posTypeFilter,
			setPosTypeFilter: state.setPosTypeFilter,
			posCustomerId: state.posCustomerId,
			setPosCustomerId: state.setPosCustomerId,
			posPaymentMethod: state.posPaymentMethod,
			setPosPaymentMethod: state.setPosPaymentMethod,
			posDiscountMode: state.posDiscountMode,
			setPosDiscountMode: state.setPosDiscountMode,
			posDiscountValue: state.posDiscountValue,
			setPosDiscountValue: state.setPosDiscountValue,
			posTaxEnabled: state.posTaxEnabled,
			setPosTaxEnabled: state.setPosTaxEnabled,
			posTaxRate: state.posTaxRate,
			setPosTaxRate: state.setPosTaxRate,
			cashTendered: state.cashTendered,
			setCashTendered: state.setCashTendered,
			splitPayments: state.splitPayments,
			setSplitPayments: state.setSplitPayments,
			posNotes: state.posNotes,
			setPosNotes: state.setPosNotes,
			posDebitEnabled: state.posDebitEnabled,
			setPosDebitEnabled: state.setPosDebitEnabled,
			posDebitPaidAmount: state.posDebitPaidAmount,
			setPosDebitPaidAmount: state.setPosDebitPaidAmount,
			posDebitDueDate: state.posDebitDueDate,
			setPosDebitDueDate: state.setPosDebitDueDate,
			cart: state.cart,
			posProductsRefreshKey: state.posProductsRefreshKey,
			isPosScannerModalOpen: state.isPosScannerModalOpen,
			setIsPosScannerModalOpen: state.setIsPosScannerModalOpen,
			setIsPosQuickFinalizeConfirmOpen: state.setIsPosQuickFinalizeConfirmOpen,
			setPosQuickFinalizePrint: state.setPosQuickFinalizePrint,
		})),
	);
	const debouncedPosProductSearch = useDebouncedValue(posProductSearch.trim().toLowerCase(), 180);
	const cartQuantityByInventoryItemId = useMemo(
		() => new Map(cart.map((item: CartItem) => [item.inventoryItemId, item.quantity])),
		[cart],
	);
	const categoryTabs = useMemo(
		() => [
			{ label: t("sales.all"), value: "" },
			...(bootstrap?.enums?.inventoryCategory || []).map((category: string) => ({
				label: category,
				value: category,
			})),
		],
		[bootstrap?.enums?.inventoryCategory, t],
	);
	const typeTabs = useMemo(
		() => [
			{ label: t("sales.all"), value: "" as InventoryType | "" },
			{
				label: t("inventory.typeForSale"),
				value: "FOR_SALE" as InventoryType | "",
			},
			{
				label: t("inventory.typeInternalUse"),
				value: "INTERNAL_USE" as InventoryType | "",
			},
		],
		[t],
	);

	useEffect(() => {
		if (!posCategoryFilter) {
			return;
		}
		const categories = bootstrap?.enums?.inventoryCategory || [];
		if (categories.includes(posCategoryFilter)) {
			return;
		}
		setPosCategoryFilter("");
	}, [bootstrap?.enums?.inventoryCategory, posCategoryFilter, setPosCategoryFilter]);

	const posProductsTotalPages = Math.max(1, Number(posProducts.totalPages || 1));
	const visiblePosProducts = posProducts.rows;
	const posProductsTotal = Math.max(0, Number(posProducts.total || 0));
	const posProductsCurrentPage = Math.max(1, Number(posProducts.page || posProductsPage || 1));
	const posProductsCurrentPageSize = Math.max(1, Number(posProducts.pageSize || posProductsPageSize));
	const posVisibleStartIndex =
		posProductsTotal > 0 && visiblePosProducts.length > 0
			? (posProductsCurrentPage - 1) * posProductsCurrentPageSize + 1
			: 0;
	const posVisibleEndIndex =
		posVisibleStartIndex > 0 ? Math.min(posProductsTotal, posVisibleStartIndex + visiblePosProducts.length - 1) : 0;
	const walkInCustomer = useMemo(
		() => customers.rows.find((customer: Customer) => isWalkInCustomer(customer)) || null,
		[customers.rows],
	);
	const selectedPosCustomer = useMemo(
		() => customers.rows.find((customer: Customer) => `${customer.id}` === posCustomerId) || walkInCustomer || null,
		[customers.rows, posCustomerId, walkInCustomer],
	);
	const isSelectedPosCustomerWalkIn = !selectedPosCustomer || isWalkInCustomer(selectedPosCustomer);
	useEffect(() => {
		if (!posCustomerId && walkInCustomer?.id) {
			setPosCustomerId(`${walkInCustomer.id}`);
		}
	}, [posCustomerId, setPosCustomerId, walkInCustomer]);
	const filteredPosCustomers = useMemo(() => {
		const searchTerm = posCustomerSearch.trim().toLowerCase();
		return customers.rows
			.filter((customer: Customer) => {
				if (isWalkInCustomer(customer)) {
					return false;
				}
				if (!searchTerm) {
					return true;
				}
				const haystack = `${customer.name} ${customer.phone}`.toLowerCase();
				return haystack.includes(searchTerm);
			})
			.slice(0, 8);
	}, [customers.rows, posCustomerSearch]);

	const {
		addProductToCart,
		addProductByBarcode,
		api,
		money,
		removeFromCart,
		updateCartQuantity,
		updateCartUnitPrice,
		updateCartItemDiscount,
		cartSubtotal,
		cartProfit,
		computedDiscount,
		computedTax,
		cartFinal,
		clearCart,
		holdSale,
		openParkedSales,
		openCreateCustomerModal,
		addToast,
		currentUser,
	} = useAppActionsStore(
		useShallow((state) => ({
			addProductToCart: state.actions.addProductToCart,
			addProductByBarcode: state.actions.addProductByBarcode,
			api: state.actions.api,
			money: state.actions.money,
			removeFromCart: state.actions.removeFromCart,
			updateCartQuantity: state.actions.updateCartQuantity,
			updateCartUnitPrice: state.actions.updateCartUnitPrice,
			updateCartItemDiscount: state.actions.updateCartItemDiscount,
			cartSubtotal: state.actions.cartSubtotal,
			cartProfit: state.actions.cartProfit,
			computedDiscount: state.actions.computedDiscount,
			computedTax: state.actions.computedTax,
			cartFinal: state.actions.cartFinal,
			clearCart: state.actions.clearCart,
			holdSale: state.actions.holdSale,
			openParkedSales: state.actions.openParkedSales,
			openCreateCustomerModal: state.actions.openCreateCustomerModal,
			addToast: state.actions.addToast,
			currentUser: state.actions.currentUser,
		})),
	);
	const currencyLabel = useMemo(
		() => money(0).replace(/[0-9٠-٩۰-۹.,٬٫\s-]/g, "") || t("sales.fixedDiscount"),
		[money, t],
	);

	useEffect(() => {
		void posProductsRefreshKey;
		void posProductsRetryKey;
		let active = true;
		const requestId = posProductsRequestRef.current + 1;
		posProductsRequestRef.current = requestId;
		const requestPage = posProductsPage;
		const requestPageSize = posProductsPageSize;
		const requestSearch = debouncedPosProductSearch;

		setIsPosProductsLoading(true);
		setPosProductsError(false);
		void api.inventory
			.getPosProducts({
				page: requestPage,
				pageSize: requestPageSize,
				search: debouncedPosProductSearch,
				category: posCategoryFilter,
				type: posTypeFilter,
			})
			.then((result: ApiListResult<InventoryItem>) => {
				if (!active || requestId !== posProductsRequestRef.current) {
					return;
				}
				setPosProducts(result);
				setLoadedPosProductSearch(requestSearch);
			})
			.catch(() => {
				if (!active || requestId !== posProductsRequestRef.current) {
					return;
				}
				setPosProducts({
					rows: [],
					total: 0,
					page: requestPage,
					pageSize: requestPageSize,
					totalPages: 1,
				});
				setPosProductsError(true);
			})
			.finally(() => {
				if (!active || requestId !== posProductsRequestRef.current) {
					return;
				}
				setIsPosProductsLoading(false);
			});

		return () => {
			active = false;
		};
	}, [
		api,
		debouncedPosProductSearch,
		posCategoryFilter,
		posTypeFilter,
		posProductsPage,
		posProductsPageSize,
		posProductsRefreshKey,
		posProductsRetryKey,
	]);

	useEffect(() => {
		window.localStorage.setItem(POS_PRODUCT_VIEW_MODE_KEY, posProductViewMode);
	}, [posProductViewMode]);

	useEffect(() => {
		if (!splitPayments.some((payment) => !payment.clientId)) {
			return;
		}
		setSplitPayments((current) =>
			current.map((payment) => (payment.clientId ? payment : { ...payment, clientId: createSplitPaymentClientId() })),
		);
	}, [setSplitPayments, splitPayments]);

	/* Render barcode when label modal opens (same logic as Inventory page) */
	useEffect(() => {
		if (!labelItem || !barcodeCanvasRef.current) return;
		const sourceCode = labelItem.barcode || labelItem.sku;
		if (!sourceCode) return;
		void import("jsbarcode").then(({ default: JsBarcode }) => {
			if (!barcodeCanvasRef.current) return;
			try {
				JsBarcode(barcodeCanvasRef.current, sourceCode, {
					format: sourceCode.length === 13 ? "EAN13" : "CODE128",
					width: 2,
					height: 50,
					displayValue: true,
					fontSize: 14,
					margin: 8,
				});
			} catch {
				/* keep modal open */
			}
		});
	}, [labelItem]);

	useEffect(() => {
		void debouncedPosProductSearch;
		void posCategoryFilter;
		void posTypeFilter;
		setPosProductsPage(1);
	}, [debouncedPosProductSearch, posCategoryFilter, posTypeFilter]);

	useEffect(() => {
		void visiblePosProducts;
		setFocusedProductIndex(0);
	}, [visiblePosProducts]);

	useEffect(() => {
		setPosProductsPage((prev) => Math.min(prev, posProductsTotalPages));
	}, [posProductsTotalPages]);

	useEffect(() => {
		if (!isPosCustomerMenuOpen) {
			return;
		}
		requestAnimationFrame(() => posCustomerSearchInputRef.current?.focus());
		const closeOnEscape = (event: KeyboardEvent) => {
			if (event.key === "Escape") {
				event.preventDefault();
				setIsPosCustomerMenuOpen(false);
			}
		};
		window.addEventListener("keydown", closeOnEscape);
		return () => window.removeEventListener("keydown", closeOnEscape);
	}, [isPosCustomerMenuOpen]);

	useEffect(() => {
		if (!isPosScannerModalOpen) {
			scannerControlsRef.current?.stop();
			scannerControlsRef.current = null;
			scannerLastCodeRef.current = "";
			scannerStableHitsRef.current = 0;
			return;
		}
		const videoElement = scannerVideoRef.current;
		if (!videoElement) {
			return;
		}
		let active = true;
		void Promise.all([import("@zxing/browser"), import("@zxing/library")]).then(([browser, library]) => {
			if (!active) return;
			const { BrowserMultiFormatReader } = browser;
			const { BarcodeFormat, DecodeHintType } = library;
			const hints = new Map();
			hints.set(DecodeHintType.POSSIBLE_FORMATS, [
				BarcodeFormat.CODE_128, BarcodeFormat.CODE_39, BarcodeFormat.CODE_93, BarcodeFormat.CODABAR,
				BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E,
				BarcodeFormat.ITF, BarcodeFormat.QR_CODE,
			]);
			const reader = new BrowserMultiFormatReader(hints, {
				delayBetweenScanAttempts: 30,
				delayBetweenScanSuccess: 120,
			});
			return reader.decodeFromConstraints(SCANNER_CONSTRAINTS, videoElement, (result, error) => {
				if (!active) {
					return;
				}
				if (result) {
					const scannedCode = `${result.getText() || ""}`.trim();
					if (!scannedCode) {
						return;
					}
					if (scannedCode === scannerLastCodeRef.current) {
						scannerStableHitsRef.current += 1;
					} else {
						scannerLastCodeRef.current = scannedCode;
						scannerStableHitsRef.current = 1;
					}
					if (scannerStableHitsRef.current < 2) {
						return;
					}
					scannerControlsRef.current?.stop();
					scannerControlsRef.current = null;
					scannerLastCodeRef.current = "";
					scannerStableHitsRef.current = 0;
					setIsPosScannerModalOpen(false);
					void addProductByBarcode(scannedCode).then((result) => {
						if (result === "added") {
							addToast("success", t("sales.barcodeScanned"));
						}
					});
					return;
				}
				if (error && !SCANNER_IGNORED_ERRORS.has(error.name)) {
					const now = Date.now();
					if (now - scannerLastErrorToastAtRef.current > 2500) {
						scannerLastErrorToastAtRef.current = now;
						addToast("error", t("sales.cameraScanFailed"));
					}
				}
			})
			.then((controls) => {
				if (!active) {
					controls.stop();
					return;
				}
				scannerControlsRef.current = controls;
			})
			.catch(() => {
				if (!active) {
					return;
				}
				addToast("error", t("sales.unableToStartCameraScanner"));
				setIsPosScannerModalOpen(false);
			});
		}).catch(() => undefined);
		return () => {
			active = false;
			scannerControlsRef.current?.stop();
			scannerControlsRef.current = null;
			scannerLastCodeRef.current = "";
			scannerStableHitsRef.current = 0;
		};
	}, [isPosScannerModalOpen, addProductByBarcode, setIsPosScannerModalOpen, addToast, t]);

	useEffect(() => {
		const onWindowKeyDown = (event: KeyboardEvent) => {
			if (event.defaultPrevented) {
				return;
			}
			if (isPosScannerModalOpen || isPosCalculatorOpen || event.ctrlKey || event.metaKey || event.altKey) {
				return;
			}

			const target = event.target as HTMLElement | null;
			const isEditableTarget =
				target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target?.isContentEditable;
			if (isEditableTarget) {
				return;
			}

			const now = performance.now();
			if (now - hidScannerLastInputAtRef.current > HID_SCANNER_RESET_MS) {
				hidScannerBufferRef.current = "";
			}
			hidScannerLastInputAtRef.current = now;

			if (event.key === "Enter" || event.key === "Tab") {
				// Normalize Arabic-Indic digits to ASCII before product lookup
				const scannedCode = normalizeBarcodeCode(hidScannerBufferRef.current);
				hidScannerBufferRef.current = "";
				if (scannedCode.length < HID_SCANNER_MIN_LENGTH) {
					return;
				}
				event.preventDefault();
				void addProductByBarcode(scannedCode);
				return;
			}

			if (event.key.length !== 1) {
				return;
			}
			// Normalize each character before buffering so Arabic digits become ASCII
			hidScannerBufferRef.current += normalizeBarcodeDigits(event.key);
			if (hidScannerBufferRef.current.length > HID_SCANNER_MAX_LENGTH) {
				hidScannerBufferRef.current = hidScannerBufferRef.current.slice(-HID_SCANNER_MAX_LENGTH);
			}
		};

		window.addEventListener("keydown", onWindowKeyDown, true);
		return () => {
			window.removeEventListener("keydown", onWindowKeyDown, true);
			hidScannerBufferRef.current = "";
		};
	}, [addProductByBarcode, isPosCalculatorOpen, isPosScannerModalOpen]);

	useEffect(() => {
		if (!isPosCalculatorOpen) {
			return;
		}
		const onCalculatorKeyDown = (event: KeyboardEvent) => {
			if (event.ctrlKey || event.metaKey || event.altKey) {
				return;
			}
			let action: PosCalculatorAction | null = null;
			const normalizedKey = normalizeBarcodeDigits(event.key);
			if (/^\d$/.test(normalizedKey)) {
				action = { type: "digit", digit: normalizedKey };
			} else if ([".", ",", "٫"].includes(event.key)) {
				action = { type: "decimal" };
			} else if (event.key === "+") {
				action = { type: "operator", operator: "+" };
			} else if (event.key === "-" || event.key === "−") {
				action = { type: "operator", operator: "−" };
			} else if (event.key === "*" || event.key.toLowerCase() === "x" || event.key === "×") {
				action = { type: "operator", operator: "×" };
			} else if (event.key === "/" || event.key === "÷") {
				action = { type: "operator", operator: "÷" };
			} else if (event.key === "%") {
				action = { type: "percent" };
			} else if (event.key === "Enter" || event.key === "=") {
				action = { type: "equals" };
			} else if (event.key === "Backspace") {
				action = { type: "backspace" };
			} else if (event.key === "Delete" || event.key.toLowerCase() === "c") {
				action = { type: "clear" };
			}
			if (!action) {
				return;
			}
			event.preventDefault();
			dispatchCalculator(action);
		};
		window.addEventListener("keydown", onCalculatorKeyDown);
		return () => window.removeEventListener("keydown", onCalculatorKeyDown);
	}, [isPosCalculatorOpen]);

	const splitTotal = useMemo(
		() => splitPayments.reduce((sum, payment) => sum + (Number.isFinite(payment.amount) ? payment.amount : 0), 0),
		[splitPayments],
	);
	const splitOverpayment = useMemo(() => Math.max(0, splitTotal - cartFinal), [cartFinal, splitTotal]);
	const cashChange = useMemo(() => Math.max(0, Number(cashTendered || 0) - cartFinal), [cashTendered, cartFinal]);
	const canViewProfit = currentUser?.role === "ADMIN";
	const paidNow = useMemo(() => {
		if (posPaymentMethod === "OTHER") {
			return splitTotal;
		}
		if (posDebitEnabled) {
			return Math.max(0, Number(posDebitPaidAmount || 0));
		}
		if (posPaymentMethod === "CASH" && Number(cashTendered || 0) > 0) {
			return Math.min(Number(cashTendered || 0), cartFinal);
		}
		return cartFinal;
	}, [cartFinal, cashTendered, posDebitEnabled, posDebitPaidAmount, posPaymentMethod, splitTotal]);
	const amountRemaining = useMemo(() => Math.max(0, cartFinal - Math.min(paidNow, cartFinal)), [cartFinal, paidNow]);
	const selectedCustomerDebt = useMemo(() => {
		const sales = Array.isArray(selectedPosCustomer?.sales) ? selectedPosCustomer.sales : [];
		return sales.reduce((sum: number, sale: Sale) => sum + Math.max(0, Number(sale?.invoice?.amountDue || 0)), 0);
	}, [selectedPosCustomer]);
	const canUseDebitForSelectedCustomer = useMemo(() => {
		const phone = `${selectedPosCustomer?.phone || ""}`.trim();
		return Boolean(posCustomerId && phone && phone.toUpperCase() !== "WALK-IN");
	}, [posCustomerId, selectedPosCustomer]);
	const text = useCallback((en: string, ar: string) => (uiLanguage === "ar" ? ar : en), [uiLanguage]);
	const copyCalculatorResult = useCallback(() => {
		if (calculatorState.hasError) {
			return;
		}
		const copyTask = navigator.clipboard?.writeText(calculatorState.display);
		if (!copyTask) {
			addToast("error", text("Could not copy the calculator result.", "تعذر نسخ نتيجة الحاسبة."));
			return;
		}
		void copyTask
			.then(() => addToast("success", text("Calculator result copied.", "تم نسخ نتيجة الحاسبة.")))
			.catch(() => addToast("error", text("Could not copy the calculator result.", "تعذر نسخ نتيجة الحاسبة.")));
	}, [addToast, calculatorState.display, calculatorState.hasError, text]);
	const paymentOptions = useMemo(
		() => [
			{
				method: "CASH",
				label: t("sales.paymentCash"),
				icon: Banknote,
			},
			{
				method: "MOBILE",
				label: text("Vodafone Cash", "فودافون كاش"),
				icon: Smartphone,
			},
			{
				method: "CARD",
				label: t("sales.paymentCard"),
				icon: CreditCard,
			},
			{
				method: "OTHER",
				label: t("sales.split"),
				icon: Receipt,
			},
		],
		[t, text],
	);
	const focusSearchInput = useCallback(() => {
		requestAnimationFrame(() => {
			const searchInput = document.getElementById("topbar-search");
			if (searchInput instanceof HTMLInputElement) {
				searchInput.focus();
				searchInput.select();
			}
		});
	}, []);
	useEffect(() => {
		if (posPaymentMethod !== "CASH" || cart.length < 1) {
			autoCashTenderedRef.current = false;
			return;
		}
		if (!cashTendered || autoCashTenderedRef.current) {
			autoCashTenderedRef.current = true;
			setCashTendered(`${cartFinal}`);
		}
	}, [cart.length, cartFinal, cashTendered, posPaymentMethod, setCashTendered]);
	useEffect(() => {
		const onWindowShortcut = (event: KeyboardEvent) => {
			if (event.key !== "F6") {
				return;
			}
			event.preventDefault();
			setIsPosCustomerMenuOpen(true);
		};
		window.addEventListener("keydown", onWindowShortcut);
		return () => {
			window.removeEventListener("keydown", onWindowShortcut);
		};
	}, []);
	const addProductToInvoice = useCallback(
		(item: InventoryItem) => {
			addProductToCart(item);
			focusSearchInput();
		},
		[addProductToCart, focusSearchInput],
	);
	const handleProductSearchKeyDown = useCallback(
		(event: KeyboardEvent | ReactKeyboardEvent<HTMLInputElement>) => {
			if (event.defaultPrevented) {
				return;
			}
			if (event.key === "Enter") {
				const inputValue = event.target instanceof HTMLInputElement ? event.target.value : posProductSearch;
				const rawSearch = normalizeBarcodeCode(inputValue);
				if (rawSearch) {
					event.preventDefault();
					const canUseVisibleProduct =
						visiblePosProducts.length > 0 &&
						canUseVisibleProductAfterBarcodeMiss(rawSearch, loadedPosProductSearch);
					void addProductByBarcode(rawSearch, {
						silentNotFound: canUseVisibleProduct,
					}).then((result) => {
						if (result === "added") {
							focusSearchInput();
							return;
						}
						if (result !== "not-found" || !canUseVisibleProduct) {
							return;
						}
						const item = visiblePosProducts[focusedProductIndex];
						if (item && item.quantity > 0) {
							addProductToInvoice(item);
						}
					});
					return;
				}
				if (visiblePosProducts.length > 0) {
					event.preventDefault();
					const item = visiblePosProducts[focusedProductIndex];
					if (item && item.quantity > 0) {
						addProductToInvoice(item);
					}
				}
				return;
			}
			if (visiblePosProducts.length < 1) {
				return;
			}
			if (event.key === "ArrowDown") {
				event.preventDefault();
				setFocusedProductIndex((prev) => Math.min(prev + 1, visiblePosProducts.length - 1));
				return;
			}
			if (event.key === "ArrowUp") {
				event.preventDefault();
				setFocusedProductIndex((prev) => Math.max(prev - 1, 0));
				return;
			}
		},
		[
			addProductByBarcode,
			addProductToInvoice,
			focusSearchInput,
			focusedProductIndex,
			loadedPosProductSearch,
			posProductSearch,
			visiblePosProducts,
		],
	);
	useEffect(() => {
		const searchInput = document.getElementById("topbar-search");
		if (!(searchInput instanceof HTMLInputElement)) {
			return;
		}
		const onTopbarSearchKeyDown = (event: KeyboardEvent) => {
			handleProductSearchKeyDown(event);
		};
		searchInput.addEventListener("keydown", onTopbarSearchKeyDown);
		return () => {
			searchInput.removeEventListener("keydown", onTopbarSearchKeyDown);
		};
	}, [handleProductSearchKeyDown]);
	const setDebitPaidFraction = (fraction: number) => {
		setPosDebitPaidAmount(`${Math.round(cartFinal * fraction * 100) / 100}`);
	};
	const selectCustomDebitPaidAmount = () => {
		setPosDebitPaidAmount("");
		requestAnimationFrame(() => debitPaidAmountInputRef.current?.focus());
	};
	const openQuickFinalizeConfirm = useCallback(
		(print = false) => {
			setPosQuickFinalizePrint(print);
			setIsPosQuickFinalizeConfirmOpen(true);
		},
		[setIsPosQuickFinalizeConfirmOpen, setPosQuickFinalizePrint],
	);
	const updateDebitEnabled = useCallback(
		(enabled: boolean) => {
			if (enabled && !canUseDebitForSelectedCustomer) {
				addToast(
					"error",
					text(
						"Credit sale requires a saved customer with a phone number.",
						"البيع الآجل يتطلب اختيار عميل مسجل برقم هاتف.",
					),
				);
				setIsPosCustomerMenuOpen(true);
				return;
			}
			setPosDebitEnabled(enabled);
			if (enabled) {
				setPosDebitPaidAmount("0");
			}
			if (enabled && !posDebitDueDate) {
				setPosDebitDueDate(getDefaultDebitDueDate());
			}
			if (enabled) {
				requestAnimationFrame(() => debitPaidAmountInputRef.current?.focus());
			}
		},
		[
			addToast,
			canUseDebitForSelectedCustomer,
			posDebitDueDate,
			setPosDebitDueDate,
			setPosDebitEnabled,
			setPosDebitPaidAmount,
			text,
		],
	);
	useEffect(() => {
		const onWindowDebitShortcut = (event: KeyboardEvent) => {
			if (event.key !== "F8") {
				return;
			}
			event.preventDefault();
			updateDebitEnabled(!usePosStore.getState().posDebitEnabled);
		};
		window.addEventListener("keydown", onWindowDebitShortcut);
		return () => {
			window.removeEventListener("keydown", onWindowDebitShortcut);
		};
	}, [updateDebitEnabled]);

	return (
		<div
			className="app-page-fill flex min-h-0 flex-1 animate-page flex-col rounded-xl py-0 text-(--text) shadow-inner"
			dir={uiLanguage === "ar" ? "rtl" : "ltr"}
		>
			<div className="app-pos-layout grid min-h-0 flex-1 gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(420px,460px)]">
				<main className="flex min-w-0 flex-1 flex-col gap-3">
					<section className="app-table-panel rounded-lg border border-(--border) bg-(--surface)">
						<div className="flex flex-wrap items-center justify-between gap-2 border-(--border) border-b px-4 py-3">
							<div>
								<h3 className="flex items-center gap-2 font-bold text-lg">
									<PackageOpen className="size-5 text-(--primary)" />
									{text("Products", "المنتجات")}
								</h3>
								<p className="text-(--muted) text-sm">
									{posVisibleStartIndex > 0 ? `${posVisibleStartIndex}-${posVisibleEndIndex}` : "0"} /{" "}
									{posProductsTotal} {t("sales.items")}
								</p>
							</div>
							<div className="flex flex-wrap items-center gap-2">
								{isPosBarcodeMode ? (
									<input
										id="pos-barcode-input"
										aria-label={t("sales.scanBarcodeThenPressEnter")}
										value={posBarcodeInput}
										onChange={(event) => setPosBarcodeInput(event.target.value)}
										onKeyDown={(event) => {
											if (event.key !== "Enter") {
												return;
											}
											event.preventDefault();
											void addProductByBarcode(normalizeBarcodeCode(posBarcodeInput));
											setPosBarcodeInput("");
											focusSearchInput();
										}}
										placeholder={t("sales.scanBarcodeThenPressEnter")}
										className="rounded-lg border border-(--border) bg-(--bg) px-3 py-2 text-sm outline-none focus:border-(--primary)"
									/>
								) : null}
								<button
									type="button"
									aria-pressed={isPosBarcodeMode}
									onClick={() => {
										setIsPosBarcodeMode((prev: boolean) => !prev);
										window.setTimeout(() => {
											const input = document.getElementById("pos-barcode-input");
											if (input instanceof HTMLInputElement) {
												input.focus();
											}
										}, 0);
									}}
									className={cn(
										"inline-flex items-center gap-2 rounded-md border px-3 py-2 text-sm",
										isPosBarcodeMode
											? "border-(--primary) bg-[color-mix(in_srgb,var(--primary)_12%,transparent)] text-(--primary)"
											: "border-(--border)",
									)}
								>
									<Barcode className="size-4" />
									{text("Barcode", "باركود")}
								</button>
								<button
									type="button"
									onClick={() => setIsPosScannerModalOpen(true)}
									className="inline-flex items-center gap-2 rounded-md border border-(--border) px-3 py-2 text-sm"
								>
									<Camera className="size-4" />
									{text("Camera", "كاميرا")}
								</button>
								<button
									type="button"
									aria-haspopup="dialog"
									aria-expanded={isPosCalculatorOpen}
									onClick={() => setIsPosCalculatorOpen(true)}
									className="inline-flex items-center gap-2 rounded-md border border-(--border) px-3 py-2 text-sm"
								>
									<Calculator className="size-4" />
									{text("Calculator", "الحاسبة")}
								</button>

								<button
									type="button"
									onClick={() => {
										setPosProductsPageSize((current) =>
											current === POS_PRODUCTS_PAGE_SIZE ? POS_PRODUCTS_LARGE_PAGE_SIZE : POS_PRODUCTS_PAGE_SIZE,
										);
										setPosProductsPage(1);
									}}
									className="rounded-md border border-(--border) px-3 py-2 text-sm"
								>
									{posProductsPageSize === POS_PRODUCTS_PAGE_SIZE
										? t("sales.itemsPerPage100")
										: t("sales.itemsPerPage32")}
								</button>
								<div className="flex overflow-hidden rounded-md border border-(--border)">
									<button
										type="button"
										aria-label={t("sales.gridView")}
										aria-pressed={posProductViewMode === "grid"}
										onClick={() => setPosProductViewMode("grid")}
										className={cn(
											"px-3 py-2",
											posProductViewMode === "grid" ? "bg-(--primary) text-white" : "text-(--muted)",
										)}
										title={t("sales.gridView")}
									>
										<Grid className="size-6" />
									</button>
									<button
										type="button"
										aria-label={t("sales.listView")}
										aria-pressed={posProductViewMode === "list"}
										onClick={() => setPosProductViewMode("list")}
										className={cn(
											"border-(--border) border-s px-3 py-2",
											posProductViewMode === "list" ? "bg-(--primary) text-white" : "text-(--muted)",
										)}
										title={t("sales.listView")}
									>
										<List className="size-6" />
									</button>
								</div>
							</div>
						</div>
						<div className="space-y-2 border-(--border) border-b bg-(--bg)/30 px-4 py-3">
							<div className="flex flex-wrap items-center gap-2">
								{typeTabs.map((tab) => (
									<button
										key={tab.value || "sales.all"}
										type="button"
										aria-pressed={posTypeFilter === tab.value}
										onClick={() => setPosTypeFilter(tab.value)}
										className={cn(
											"min-h-10 rounded-md border px-3 py-1.5 text-sm focus-visible:outline-none focus-visible:ring-(--primary) focus-visible:ring-2",
											posTypeFilter === tab.value
												? "border-(--primary) bg-(--primary) text-white"
												: "border-(--border) text-(--subtle) hover:border-(--primary)",
										)}
									>
										{tab.label}
									</button>
								))}
								<details className="ms-auto text-(--muted) text-xs">
									<summary className="cursor-pointer rounded-md px-2 py-1.5 hover:bg-(--surface)">
										{t("sales.keyboardShortcuts")}
									</summary>
									<div className="mt-2 flex flex-wrap justify-end gap-2 rounded-md border border-(--border) bg-(--surface) p-2">
										<span>
											<Kbd>F2</Kbd> {text("Search", "بحث")}
										</span>
										<span>
											<Kbd>F3</Kbd> {text("Scanner", "ماسح")}
										</span>
										<span>
											<Kbd>F4</Kbd> {text("Sell", "بيع")}
										</span>
										<span>
											<Kbd>F5</Kbd> {text("Resume", "استئناف")}
										</span>
										<span>
											<Kbd>F6</Kbd> {text("Customer", "عميل")}
										</span>
										<span>
											<Kbd>F8</Kbd> {text("Debit", "آجل")}
										</span>
										<span>
											<Kbd>Ctrl</Kbd> + <Kbd>Enter</Kbd> {text("Sell & print", "بيع وطباعة")}
										</span>
									</div>
								</details>
							</div>
							<div className="flex gap-2 overflow-x-auto pb-1">
								{categoryTabs.map((tab) => (
									<button
										key={tab.value || "ALL"}
										type="button"
										aria-pressed={posCategoryFilter === tab.value}
										onClick={() => setPosCategoryFilter(tab.value)}
										className={cn(
											"min-h-10 shrink-0 rounded-md border px-3 py-1.5 text-sm focus-visible:outline-none focus-visible:ring-(--primary) focus-visible:ring-2",
											posCategoryFilter === tab.value
												? "border-(--primary) bg-[color-mix(in_srgb,var(--primary)_16%,transparent)] text-(--primary)"
												: "border-(--border) text-(--subtle) hover:border-(--primary)",
										)}
									>
										{tab.label}
									</button>
								))}
							</div>
						</div>
						{isPosProductsLoading ? (
							<div className="grid gap-3 p-4 md:grid-cols-2 xl:grid-cols-4">
								{PRODUCT_SKELETON_KEYS.map((skeletonKey) => (
									<div key={skeletonKey} className="h-36 animate-pulse rounded-lg border border-(--border) bg-(--bg)" />
								))}
							</div>
						) : posProductsError ? (
							<div className="flex min-h-64 flex-col items-center justify-center gap-3 p-8 text-center">
								<AlertTriangle className="size-12 text-(--danger)" />
								<div>
									<p className="font-semibold">{t("sales.productsLoadFailed")}</p>
									<p className="mt-1 text-(--muted) text-sm">{t("sales.productsLoadFailedHint")}</p>
								</div>
								<button
									type="button"
									onClick={() => setPosProductsRetryKey((current) => current + 1)}
									className="inline-flex min-h-11 items-center gap-2 rounded-md bg-(--primary) px-4 py-2 font-semibold text-sm text-white focus-visible:outline-none focus-visible:ring-(--primary) focus-visible:ring-2"
								>
									<RefreshCcw className="size-4" />
									{t("sales.retryProducts")}
								</button>
							</div>
						) : visiblePosProducts.length < 1 ? (
							<div className="flex min-h-64 flex-col items-center justify-center gap-2 p-8 text-center text-(--muted)">
								<PackageOpen className="size-12" />
								<p className="font-semibold">{text("No products found", "لا توجد منتجات مطابقة")}</p>
								<p className="max-w-md text-sm">
									{text(
										"Try another name, SKU, barcode, IMEI or serial.",
										"جرّب اسمًا أو SKU أو باركود أو IMEI أو سيريال آخر.",
									)}
								</p>
							</div>
						) : (
							<div
								className={cn(
									"app-pos-products-scroll flex-1 overflow-auto p-3",
									posProductViewMode === "grid"
										? "grid grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-3"
										: "grid grid-cols-1 gap-2",
								)}
							>
								{visiblePosProducts.map((item: InventoryItem, index: number) => {
									const isOutOfStock = item.quantity <= 0;
									const quantityInCart = cartQuantityByInventoryItemId.get(item.id) || 0;
									const isFocused = index === focusedProductIndex;
									return (
										<button
											key={item.id}
											type="button"
											disabled={isOutOfStock}
											onClick={() => addProductToInvoice(item)}
											onMouseEnter={() => setFocusedProductIndex(index)}
											className={cn(
												"group w-full rounded-lg border bg-(--bg) text-start transition disabled:cursor-not-allowed disabled:opacity-50",
												isFocused ? "border-(--primary) shadow-sm" : "border-(--border) hover:border-(--primary)",
												posProductViewMode === "list" ? "flex items-center gap-2 p-2" : "p-2",
											)}
										>
											<div
												className={cn(
													"relative overflow-hidden rounded-md border border-(--border) bg-(--surface)",
													posProductViewMode === "list" ? "h-12 w-12 shrink-0" : "mb-2 aspect-4/3",
												)}
											>
												{item.imagePath ? (
													<img
														src={toFileImageSrc(item.imagePath) || undefined}
														alt={item.name}
														loading="lazy"
														decoding="async"
														className="h-full w-full object-cover"
													/>
												) : (
													<div className="flex h-full w-full items-center justify-center text-(--muted)">
														<PackageOpen className="size-8" />
													</div>
												)}
												{quantityInCart > 0 ? (
													<span className="absolute inset-e-2 top-2 inline-flex min-h-6 min-w-6 items-center justify-center gap-1 rounded-full bg-(--success) px-1.5 font-bold text-white text-xs">
														<Check className="size-3" /> {quantityInCart}
													</span>
												) : null}
											</div>
											<div className="min-w-0 flex-1">
												<p className="line-clamp-2 font-bold text-xs">{item.name}</p>
												<p className="mt-1 truncate text-(--muted) text-xs">{item.brand || item.sku}</p>
												<div className="mt-1.5 flex items-center justify-between gap-2 text-sm">
													<span className="font-bold text-(--success)">{money(item.sellPrice)}</span>
													<span
														className={cn(
															"rounded-full px-2 py-0.5 font-semibold text-xs",
															isOutOfStock
																? "bg-[color-mix(in_srgb,var(--danger)_16%,transparent)] text-(--danger)"
																: item.quantity <= 5
																	? "bg-[color-mix(in_srgb,var(--warning)_18%,transparent)] text-(--warning)"
																	: "bg-[color-mix(in_srgb,var(--success)_16%,transparent)] text-(--success)",
														)}
													>
														{t("sales.stock")} {item.quantity}
													</span>
												</div>
											</div>
										</button>
									);
								})}
							</div>
						)}
						{posProductsTotalPages > 1 ? (
							<div className="border-(--border) border-t px-4 py-3">
								<Pager page={posProductsPage} totalPages={posProductsTotalPages} onPageChange={setPosProductsPage} />
							</div>
						) : null}
					</section>
				</main>

				<aside className="space-y-3 lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:self-start lg:overflow-auto lg:pb-2">
					<section className="rounded-lg border border-(--border) bg-(--surface) p-3 shadow-sm">
						<div className="flex items-center justify-between gap-2">
							<div className="min-w-0">
								<p className="font-semibold text-sm">{text("Customer", "العميل")}</p>
								<p className="truncate text-(--muted) text-xs">
									{isSelectedPosCustomerWalkIn
										? t("sales.walkInCustomer")
										: `${selectedPosCustomer?.name} (${selectedPosCustomer?.phone})`}
								</p>
							</div>
							<div className="flex items-center gap-2">
								<button
									type="button"
									onClick={openCreateCustomerModal}
									className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-md border border-(--border) text-(--primary) focus-visible:outline-none focus-visible:ring-(--primary) focus-visible:ring-2"
									title={text("Create customer", "إنشاء عميل")}
									aria-label={text("Create customer", "إنشاء عميل")}
								>
									<UserPlus className="size-4" />
								</button>
								<button
									type="button"
									aria-expanded={isPosCustomerMenuOpen}
									aria-controls="pos-customer-options"
									onClick={() => setIsPosCustomerMenuOpen((prev) => !prev)}
									className="inline-flex min-h-10 items-center gap-2 rounded-md border border-(--border) px-3 text-sm focus-visible:outline-none focus-visible:ring-(--primary) focus-visible:ring-2"
								>
									<User className="size-4 text-(--primary)" />
									{text("Change", "تغيير")}
									<Kbd>F6</Kbd>
								</button>
							</div>
						</div>
						{isPosCustomerMenuOpen ? (
							<div id="pos-customer-options" className="mt-3 rounded-md border border-(--border) bg-(--bg) p-2">
								<input
									ref={posCustomerSearchInputRef}
									aria-label={t("sales.searchCustomerByNameOrPhone")}
									value={posCustomerSearch}
									onChange={(event) => setPosCustomerSearch(event.target.value)}
									placeholder={t("sales.searchCustomerByNameOrPhone")}
									className="mb-2 min-h-11 w-full rounded-md border border-(--border) bg-(--surface) px-3 py-2 text-sm outline-none focus:border-(--primary) focus:ring-(--primary)/20 focus:ring-2"
								/>
								<div className="max-h-52 space-y-1 overflow-auto" role="listbox">
									<button
										type="button"
										role="option"
										aria-selected={isSelectedPosCustomerWalkIn}
										onClick={() => {
											if (posDebitEnabled) {
												addToast(
													"error",
													text(
														"Credit sale requires a saved customer with a phone number.",
														"البيع الآجل يتطلب اختيار عميل مسجل برقم هاتف.",
													),
												);
												return;
											}
											setPosCustomerId(walkInCustomer?.id ? `${walkInCustomer.id}` : "");
											setPosCustomerSearch("");
											setIsPosCustomerMenuOpen(false);
										}}
										className={cn(
											"block min-h-10 w-full rounded-md px-2 py-2 text-start text-sm focus-visible:outline-none focus-visible:ring-(--primary) focus-visible:ring-2",
											isSelectedPosCustomerWalkIn
												? "bg-(--primary) text-white"
												: "text-(--subtle) hover:bg-(--surface)",
										)}
									>
										{t("sales.walkInCustomer")}
									</button>
									{filteredPosCustomers.map((customer: Customer) => (
										<button
											key={customer.id}
											type="button"
											role="option"
											aria-selected={`${customer.id}` === posCustomerId}
											onClick={() => {
												setPosCustomerId(`${customer.id}`);
												setPosCustomerSearch("");
												setIsPosCustomerMenuOpen(false);
											}}
											className={cn(
												"block min-h-10 w-full rounded-md px-2 py-2 text-start text-sm focus-visible:outline-none focus-visible:ring-(--primary) focus-visible:ring-2",
												`${customer.id}` === posCustomerId
													? "bg-(--primary) text-white"
													: "text-(--subtle) hover:bg-(--surface)",
											)}
										>
											{customer.name} ({customer.phone})
										</button>
									))}
									{filteredPosCustomers.length < 1 ? (
										<p className="px-2 py-3 text-(--muted) text-sm">{t("sales.noCustomerMatches")}</p>
									) : null}
								</div>
							</div>
						) : null}
						<div className="mt-3 grid grid-cols-2 gap-2 text-sm">
							<div className="rounded-md border border-(--border) bg-(--bg) p-2">
								<p className="text-(--muted) text-xs">{text("Status", "الحالة")}</p>
								<p className="font-semibold">
									{isSelectedPosCustomerWalkIn ? t("sales.walkInCustomer") : text("Saved customer", "عميل مسجل")}
								</p>
							</div>
							<div className="rounded-md border border-(--border) bg-(--bg) p-2">
								<p className="text-(--muted) text-xs">{text("Open debt", "مديونية مفتوحة")}</p>
								<p className="font-semibold">{isSelectedPosCustomerWalkIn ? "-" : money(selectedCustomerDebt)}</p>
							</div>
						</div>
					</section>
					<section className="rounded-lg border border-(--border) bg-(--surface) shadow-sm">
						<div className="flex items-center justify-between gap-2 border-(--border) border-b px-3 py-2">
							<h3 className="flex items-center gap-2 font-bold text-base">
								<ShoppingCart className="size-4 text-(--primary)" />
								{text("Shop cart", "سلة البيع")}
							</h3>
							<span className="rounded-full bg-(--primary) px-2 py-0.5 font-bold text-white text-xs">
								{cart.length}
							</span>
						</div>
						{cart.length < 1 ? (
							<div className="flex min-h-40 flex-col items-center justify-center gap-2 p-4 text-center text-(--muted)">
								<Receipt className="size-9" />
								<p className="font-semibold text-sm">{t("sales.cartEmpty")}</p>
								<p className="text-xs">
									{text("Search from the top bar, then press Enter.", "ابحث من الشريط العلوي ثم اضغط Enter.")}
								</p>
							</div>
						) : (
							<div className="app-pos-cart-scroll max-h-[42vh] overflow-auto">
								{cart.map((item: CartItem) => {
									const availableQuantity = Number(item.available);
									const maxAvailableQuantity = Number.isFinite(availableQuantity)
										? Math.max(1, availableQuantity)
										: Number.MAX_SAFE_INTEGER;
									const lineNetTotal = getCartItemNetTotal(item);
									const hasLineDiscount = getCartItemDiscountAmount(item) > 0;
									return (
										<div
											key={item.inventoryItemId}
											className="grid grid-cols-[minmax(0,1fr)_auto_auto] gap-2 border-(--border) border-b px-3 py-3 last:border-b-0"
										>
											<div className="min-w-0 flex-1">
												<p className="truncate font-semibold text-sm">{item.name}</p>
												<p className="truncate text-(--muted) text-[11px]">{item.sku}</p>
												<div className="mt-2 grid grid-cols-[minmax(76px,0.8fr)_minmax(104px,1fr)_minmax(104px,1fr)] gap-2">
													<input
														aria-label={`${item.name} ${t("common.sell")}`}
														type="number"
														min={0}
														step="0.01"
														value={item.unitPrice}
														onChange={(event) => updateCartUnitPrice(item.inventoryItemId, Number(event.target.value))}
														className="min-h-10 min-w-0 rounded border border-(--border) bg-(--bg) px-2 py-1 text-sm! outline-none focus:border-(--primary)"
													/>
													<div className="grid grid-cols-[44px_1fr] overflow-hidden rounded border border-(--border)">
														<select
															aria-label={`${item.name} ${t("sales.discount")} ${t("common.type")}`}
															value={item.discountMode}
															onChange={(event) =>
																updateCartItemDiscount(
																	item.inventoryItemId,
																	event.target.value as "fixed" | "percent",
																	item.discountValue,
																)
															}
															className="max-w-10 border-(--border) border-e bg-(--bg) px-1 text-sm! outline-none"
														>
															<option value="percent">%</option>
															<option value="fixed">{currencyLabel}</option>
														</select>
														<input
															aria-label={`${item.name} ${t("sales.discount")} ${t("common.amount")}`}
															type="number"
															min={0}
															value={item.discountValue}
															onChange={(event) =>
																updateCartItemDiscount(
																	item.inventoryItemId,
																	item.discountMode,
																	Number(event.target.value),
																)
															}
															className="min-w-0 max-w-14 bg-(--surface) px-1 py-0 text-sm! outline-none"
														/>
													</div>
													<div className="grid grid-cols-[24px_1fr_24px] overflow-hidden rounded border border-(--border) text-xs">
														<button
															type="button"
															aria-label={`${item.name} ${t("sales.decreaseQuantity")}`}
															onClick={() => updateCartQuantity(item.inventoryItemId, item.quantity - 1)}
															disabled={item.quantity <= 1}
															className="bg-(--bg) font-bold text-(--text) text-sm! hover:bg-(--border) disabled:opacity-35"
														>
															-
														</button>
														<input
															aria-label={`${item.name} ${t("inventory.quantity")}`}
															type="number"
															min={1}
															max={Number.isFinite(availableQuantity) ? maxAvailableQuantity : undefined}
															value={item.quantity}
															onChange={(event) => updateCartQuantity(item.inventoryItemId, Number(event.target.value))}
															className="min-w-0 max-w-12 border-(--border) border-x bg-(--surface) px-1 py-1 text-center text-sm! outline-none"
														/>
														<button
															type="button"
															aria-label={`${item.name} ${t("sales.increaseQuantity")}`}
															onClick={() => updateCartQuantity(item.inventoryItemId, item.quantity + 1)}
															disabled={item.quantity >= maxAvailableQuantity}
															className="bg-(--bg) font-bold text-(--text) text-sm! hover:bg-(--border) disabled:opacity-35"
														>
															+
														</button>
													</div>
												</div>
											</div>
											<div className="flex flex-col items-end justify-center text-end">
												<p className="font-bold text-(--success) text-md">{money(lineNetTotal)}</p>
												{hasLineDiscount ? (
													<p className="text-(--muted) text-[10px] line-through">
														{money(item.quantity * item.unitPrice)}
													</p>
												) : null}
											</div>
											<div className="flex items-center justify-center">
												<button
													type="button"
													aria-label={`${t("common.delete")} ${item.name}`}
													onClick={() => removeFromCart(item.inventoryItemId)}
													className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-md border border-(--danger) text-(--danger) hover:bg-[color-mix(in_srgb,var(--danger)_12%,transparent)] focus-visible:outline-none focus-visible:ring-(--danger) focus-visible:ring-2"
													title={t("common.delete")}
												>
													<Trash2 className="size-4" />
												</button>
											</div>
										</div>
									);
								})}
							</div>
						)}
					</section>
					<section className="rounded-lg border border-(--border) bg-(--surface) p-3 shadow-sm">
						<h3 className="mb-2 flex items-center gap-2 font-bold text-base">
							<Receipt className="size-4 text-(--primary)" />
							{text("Invoice summary", "ملخص الفاتورة")}
						</h3>
						<div className="space-y-1.5 text-sm">
							<div className="flex justify-between gap-3">
								<span className="text-(--muted)">{t("sales.subtotal")}</span>
								<strong>{money(cartSubtotal)}</strong>
							</div>
							<div className="flex justify-between gap-3">
								<span className="text-(--danger)">{t("sales.discount")}</span>
								<strong className="text-(--danger)">{money(computedDiscount)}</strong>
							</div>
							<div className="flex justify-between gap-3">
								<span className="text-(--muted)">{t("sales.tax")}</span>
								<strong>{money(computedTax)}</strong>
							</div>
							{canViewProfit ? (
								<div className="flex justify-between gap-3">
									<span className="text-(--success)">{t("reportFields.total_profit")}</span>
									<strong className="text-(--success)">{money(cartProfit)}</strong>
								</div>
							) : null}
							<div className="my-2 border-(--border) border-t" />
							<div className="flex items-end justify-between gap-3">
								<span className="text-(--muted)">{t("sales.total")}</span>
								<strong className="text-(--primary) text-2xl">{money(cartFinal)}</strong>
							</div>
							<div className="grid grid-cols-3 gap-1.5 pt-1.5 text-center">
								<div className="rounded-md border border-(--border) bg-(--bg) p-1.5">
									<p className="text-(--muted) text-xs">{text("Paid", "مدفوع")}</p>
									<p className="font-extrabold text-(--success)">{money(paidNow)}</p>
								</div>
								<div className="rounded-md border border-(--border) bg-(--bg) p-1.5">
									<p className="text-(--muted) text-xs">{text("Due", "متبقي")}</p>
									<p className="font-extrabold text-(--danger)">{money(amountRemaining)}</p>
								</div>
								<div className="rounded-md border border-(--border) bg-(--bg) p-1.5">
									<p className="text-(--muted) text-xs">{t("sales.change")}</p>
									<p className="font-semibold">{money(cashChange)}</p>
								</div>
							</div>
						</div>
					</section>

					<section className="rounded-lg border border-(--border) bg-(--surface) p-3">
						<h3 className="mb-2 font-bold text-base">{text("Payment", "الدفع")}</h3>
						<div className="grid grid-cols-2 gap-2">
							{paymentOptions.map((option) => {
								const Icon = option.icon;
								return (
									<button
										key={option.method}
										type="button"
										aria-pressed={posPaymentMethod === option.method}
										onClick={() => setPosPaymentMethod(option.method as "CASH" | "CARD" | "MOBILE" | "OTHER")}
										className={cn(
											"flex min-h-11 items-center justify-start gap-2 rounded-lg border px-2 py-2 font-semibold text-sm focus-visible:outline-none focus-visible:ring-(--primary) focus-visible:ring-2",
											posPaymentMethod === option.method
												? "border-(--primary) bg-(--primary) text-white"
												: "border-(--border) text-(--subtle)",
										)}
									>
										<Icon className="size-4" />
										{option.label}
									</button>
								);
							})}
						</div>

						{posPaymentMethod === "CASH" ? (
							<div className="mt-2 grid grid-cols-2 gap-2">
								<input
									aria-label={t("sales.amountTendered")}
									type="number"
									step="0.01"
									value={cashTendered}
									onChange={(event) => {
										autoCashTenderedRef.current = false;
										setCashTendered(event.target.value);
									}}
									onKeyDown={(event) => {
										if (event.key === "Enter") {
											event.preventDefault();
											openQuickFinalizeConfirm(false);
										}
									}}
									placeholder={t("sales.amountTendered")}
									className="rounded-md border border-(--border) bg-(--bg) px-2 py-1.5 text-sm outline-none focus:border-(--primary)"
								/>
								<div className="rounded-md border border-(--border) bg-(--bg) px-2 py-1.5 text-sm">
									<span className="text-(--muted)">{t("sales.change")}: </span>
									<strong>{money(cashChange)}</strong>
								</div>
							</div>
						) : null}

						<div className="mt-2 rounded-lg border border-(--border) bg-(--bg) p-2">
							<button
								type="button"
								role="switch"
								aria-checked={posDebitEnabled}
								onClick={() => updateDebitEnabled(!posDebitEnabled)}
								disabled={!posDebitEnabled && !canUseDebitForSelectedCustomer}
								className="flex w-full items-center justify-between gap-3 text-start font-semibold text-sm disabled:cursor-not-allowed disabled:opacity-50"
							>
								<span className="inline-flex items-center gap-2">
									{t("sales.debitSalePayNowPayLater")}
									<Kbd>F8</Kbd>
								</span>
								<span
									className={cn(
										"relative h-6 w-11 rounded-full border transition-colors",
										posDebitEnabled ? "border-(--primary) bg-(--primary)" : "border-(--border)",
									)}
									dir="ltr"
								>
									<span
										className={cn(
											"absolute top-1 left-1 h-4 w-4 rounded-full bg-white transition-transform",
											posDebitEnabled ? "translate-x-5" : "translate-x-0",
										)}
									/>
								</span>
							</button>
							{!canUseDebitForSelectedCustomer ? (
								<p className="mt-2 rounded-md border border-(--warning) bg-(--warning)/10 px-2 py-1.5 text-(--warning) text-xs">
									{text(
										"Select a saved customer with a phone number before enabling credit sale.",
										"اختر عميلًا مسجلًا برقم هاتف قبل تفعيل البيع الآجل.",
									)}
								</p>
							) : null}
							{posDebitEnabled ? (
								<div className="mt-3 grid grid-cols-2 gap-2">
									<input
										ref={debitPaidAmountInputRef}
										type="number"
										step="0.01"
										min={0}
										value={posDebitPaidAmount}
										onChange={(event) => setPosDebitPaidAmount(event.target.value)}
										aria-label={t("sales.debitPaidNowPlaceholder")}
										placeholder={t("sales.debitPaidNowPlaceholder")}
										className="rounded-md border border-(--border) bg-(--surface) px-3 py-2 text-sm outline-none focus:border-(--primary)"
									/>
									<input
										type="date"
										value={posDebitDueDate}
										onChange={(event) => setPosDebitDueDate(event.target.value)}
										aria-label={t("sales.debitDueDate")}
										className="rounded-md border border-(--border) bg-(--surface) px-3 py-2 text-sm outline-none focus:border-(--primary)"
									/>
									<div className="col-span-2 flex flex-wrap gap-1">
										{[
											[1 / 3, t("sales.oneThird")],
											[0.25, t("sales.quarter")],
											[0.5, t("sales.half")],
											[2 / 3, t("sales.twoThirds")],
										].map(([fraction, label]) => (
											<button
												key={`${fraction}`}
												type="button"
												onClick={() => setDebitPaidFraction(Number(fraction))}
												className="rounded-md border border-(--border) px-2 py-1 text-(--subtle) text-xs"
											>
												{label}
											</button>
										))}
										<button
											type="button"
											onClick={selectCustomDebitPaidAmount}
											className="rounded-md border border-(--border) px-2 py-1 text-(--subtle) text-xs"
										>
											{t("sales.customAmount")}
										</button>
									</div>
								</div>
							) : null}
						</div>

						{posPaymentMethod === "OTHER" ? (
							<div className="mt-3 space-y-2 rounded-lg border border-(--border) bg-(--bg) p-3">
								{splitPayments.map((payment, index) => (
									<div key={payment.clientId} className="grid grid-cols-[1fr_1fr_1fr_36px] gap-1">
										<select
											aria-label={`${t("sales.payment")} ${index + 1} ${t("common.type")}`}
											value={payment.method}
											onChange={(event) =>
												setSplitPayments((prev) =>
													prev.map((item, itemIndex) =>
														itemIndex === index
															? {
																	...item,
																	method: event.target.value as "CASH" | "CARD" | "TRANSFER" | "MOBILE" | "OTHER",
																}
															: item,
													),
												)
											}
											className="min-w-0 rounded-md border border-(--border) bg-(--surface) px-2 py-1 text-xs"
										>
											<option value="CASH">{t("sales.paymentCash")}</option>
											<option value="CARD">{t("sales.paymentCard")}</option>
											<option value="MOBILE">{t("sales.paymentMobile")}</option>
											<option value="TRANSFER">{t("sales.paymentTransfer")}</option>
										</select>
										<input
											aria-label={`${t("sales.payment")} ${index + 1} ${t("common.amount")}`}
											type="number"
											step="0.01"
											value={payment.amount}
											onChange={(event) =>
												setSplitPayments((prev) =>
													prev.map((item, itemIndex) =>
														itemIndex === index ? { ...item, amount: Number(event.target.value) } : item,
													),
												)
											}
											className="min-w-0 rounded-md border border-(--border) bg-(--surface) px-2 py-1 text-xs"
										/>
										<input
											aria-label={`${t("sales.payment")} ${index + 1} ${t("sales.ref")}`}
											value={payment.reference}
											onChange={(event) =>
												setSplitPayments((prev) =>
													prev.map((item, itemIndex) =>
														itemIndex === index ? { ...item, reference: event.target.value } : item,
													),
												)
											}
											placeholder={t("sales.ref")}
											className="min-w-0 rounded-md border border-(--border) bg-(--surface) px-2 py-1 text-xs"
										/>
										<button
											type="button"
											onClick={() => setSplitPayments((prev) => prev.filter((_, itemIndex) => itemIndex !== index))}
											className="rounded-md border border-(--border) text-(--danger)"
										>
											×
										</button>
									</div>
								))}
								<div className="flex items-center justify-between gap-2">
									<button
										type="button"
										onClick={() =>
											setSplitPayments((prev) => [
												...prev,
												{ clientId: createSplitPaymentClientId(), method: "CASH", amount: 0, reference: "" },
											])
										}
										className="inline-flex items-center gap-1 rounded-md border border-(--border) px-2 py-1 text-sm"
									>
										<PlusCircle className="size-4" />
										{text("Add", "إضافة")}
									</button>
									<p className="text-sm">
										{t("sales.splitTotal")}: <strong>{money(splitTotal)}</strong>
									</p>
								</div>
								<div className="grid grid-cols-2 gap-2 text-sm">
									<div className="rounded-md border border-(--border) bg-(--surface) px-2 py-1.5">
										<span className="text-(--muted)">{t("sales.splitRemaining")}: </span>
										<strong className={amountRemaining > 0 ? "text-(--danger)" : "text-(--success)"}>
											{money(amountRemaining)}
										</strong>
									</div>
									<div className="rounded-md border border-(--border) bg-(--surface) px-2 py-1.5">
										<span className="text-(--muted)">{t("sales.splitOverpayment")}: </span>
										<strong>{money(splitOverpayment)}</strong>
									</div>
								</div>
							</div>
						) : null}
					</section>

					<section className="rounded-lg border border-(--border) bg-(--surface) p-3">
						<div className="grid grid-cols-2 gap-2">
							<label className="space-y-1">
								<span className="text-(--muted) text-xs">{`${t("sales.discount")} ${t("common.type")}`}</span>
								<select
									aria-label={`${t("sales.discount")} ${t("common.type")}`}
									value={posDiscountMode}
									onChange={(event) => setPosDiscountMode(event.target.value as "fixed" | "percent")}
									className="w-full rounded-md border border-(--border) bg-(--bg) px-2 py-1 text-xs!"
								>
									<option value="fixed">{t("sales.fixedDiscount")}</option>
									<option value="percent">{t("sales.percentDiscount")}</option>
								</select>
							</label>
							<label className="space-y-1">
								<span className="text-(--muted) text-xs">{`${t("sales.discount")} ${t("common.amount")}`}</span>
								<input
									aria-label={`${t("sales.discount")} ${t("common.amount")}`}
									type="number"
									value={posDiscountValue}
									onChange={(event) => setPosDiscountValue(event.target.value)}
									className="w-full rounded-md border border-(--border) bg-(--bg) px-2 py-2 text-xs!"
								/>
							</label>
						</div>
						<div className="mt-2 grid grid-cols-[120px_1fr] gap-2">
							<label className="flex items-center gap-2 rounded-md border border-(--border) bg-(--bg) px-2 py-2 text-sm">
								<input
									type="checkbox"
									checked={posTaxEnabled}
									onChange={(event) => setPosTaxEnabled(event.target.checked)}
									className="text-xs!"
								/>
								{t("sales.tax")}
							</label>
							<input
								aria-label={t("sales.taxRatePlaceholder")}
								type="number"
								value={posTaxRate}
								onChange={(event) => setPosTaxRate(event.target.value)}
								disabled={!posTaxEnabled}
								placeholder={t("sales.taxRatePlaceholder")}
								className="rounded-md border border-(--border) bg-(--bg) px-2 py-2 text-xs! disabled:opacity-45"
							/>
						</div>
						<textarea
							aria-label={t("common.notes")}
							value={posNotes}
							rows={2}
							onChange={(event) => setPosNotes(event.target.value)}
							placeholder={t("common.notes")}
							className="mt-2 w-full resize-none rounded-md border border-(--border) bg-(--bg) px-3 py-1.5 text-sm outline-none focus:border-(--primary)"
						/>
					</section>

					<section className="sticky bottom-0 z-20 grid grid-cols-2 gap-2 rounded-lg border border-(--border) bg-(--surface) p-3 shadow-lg">
						<button
							type="button"
							onClick={holdSale}
							disabled={cart.length < 1}
							className="rounded-lg border border-(--border) px-3 py-2 font-semibold text-sm disabled:cursor-not-allowed disabled:opacity-45"
						>
							<span className="inline-flex items-center justify-center gap-2">
								{t("sales.hold")}
								<Kbd>F7</Kbd>
							</span>
						</button>
						<button
							type="button"
							onClick={openParkedSales}
							title={text("F5", "F5")}
							className="rounded-lg border border-(--border) px-3 py-2 font-semibold text-sm"
						>
							<span className="inline-flex items-center justify-center gap-2">
								{t("sales.resume")}
								<Kbd>F5</Kbd>
							</span>
						</button>
						<button
							type="button"
							onClick={() => clearCart(true)}
							disabled={cart.length < 1}
							className="rounded-lg border border-(--border) px-3 py-2 font-semibold text-(--danger) text-sm disabled:cursor-not-allowed disabled:opacity-45"
						>
							{text("Cancel", "إلغاء")}
						</button>
						<button
							type="button"
							onClick={() => openQuickFinalizeConfirm(false)}
							disabled={cart.length < 1}
							title={text("F4", "F4")}
							className="rounded-lg bg-(--success) px-3 py-2 font-bold text-sm text-white disabled:cursor-not-allowed disabled:opacity-45"
						>
							<span className="inline-flex items-center justify-center gap-2">
								{text("Sales", "بيع")}
								<Kbd>F4</Kbd>
							</span>
						</button>
					</section>
				</aside>
			</div>

			<Modal
				title={text("Calculator", "الآلة الحاسبة")}
				open={isPosCalculatorOpen}
				onClose={() => setIsPosCalculatorOpen(false)}
				size="max-w-sm"
				submitOnEnter={false}
				closeOnEscape
				closeVariant="icon"
			>
				<div className="space-y-3">
					<div
						className="flex min-h-28 flex-col items-end justify-end rounded-lg border border-(--border) bg-(--bg) px-4 py-3 text-end tabular-nums"
						dir="ltr"
						aria-live="polite"
					>
						<p className="min-h-5 max-w-full truncate text-(--muted) text-sm">
							{calculatorState.expression || "\u00A0"}
						</p>
						<p
							className={cn(
								"max-w-full truncate font-bold text-4xl",
								calculatorState.hasError ? "text-(--danger)" : "text-(--text)",
							)}
						>
							{calculatorState.hasError
								? text("Error", "خطأ")
								: formatCalculatorDisplay(calculatorState.display)}
						</p>
					</div>

					<div className="grid grid-cols-4 gap-2" dir="ltr">
						{CALCULATOR_KEYS.map((key) => (
							<button
								key={key.label}
								type="button"
								// biome-ignore lint/a11y/noAutofocus: opening a modal must move focus inside it
								autoFocus={key.label === "C"}
								aria-label={text(key.ariaLabelEn, key.ariaLabelAr)}
								onClick={() => dispatchCalculator(key.action)}
								className={cn(
									"min-h-12 rounded-md border border-(--border) bg-(--surface) font-semibold text-lg tabular-nums hover:bg-(--bg) focus-visible:outline-none focus-visible:ring-(--primary) focus-visible:ring-2",
									key.wide && "col-span-2",
									key.tone === "danger" && "text-(--danger)",
									key.tone === "operator" && "text-(--primary)",
									key.tone === "equals" &&
										"border-(--primary) bg-(--primary) text-white hover:bg-(--primary) hover:opacity-90",
								)}
							>
								{key.label}
							</button>
						))}
					</div>

					<button
						type="button"
						onClick={copyCalculatorResult}
						disabled={calculatorState.hasError}
						className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-md border border-(--border) bg-(--surface) px-3 font-semibold text-sm hover:bg-(--bg) focus-visible:outline-none focus-visible:ring-(--primary) focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-50"
					>
						<Copy className="size-4" />
						{text("Copy result", "نسخ النتيجة")}
					</button>
					<p className="text-pretty text-center text-(--muted) text-xs">
						{text("Press Esc to close", "Esc للإغلاق")}
					</p>
				</div>
			</Modal>

			<Modal
				title={t("sales.webcamBarcodeScanner")}
				open={isPosScannerModalOpen}
				onClose={() => setIsPosScannerModalOpen(false)}
			>
				<div className="space-y-3">
					<div className="relative overflow-hidden rounded-lg border border-(--border) bg-black">
						{/** biome-ignore lint/a11y/useMediaCaption: video */}
						<video ref={scannerVideoRef} className="h-72 w-full object-cover" />
						<div className="pointer-events-none absolute inset-0 flex items-center justify-center">
							<div className="h-28 w-[80%] rounded-md border-(--success) border-2 shadow-[0_0_0_9999px_rgba(0,0,0,0.28)]" />
						</div>
					</div>
					<p className="text-(--muted) text-xs">{t("sales.placeBarcodeInFrame")}</p>
					<button
						type="button"
						onClick={() => setIsPosScannerModalOpen(false)}
						className="inline-flex items-center gap-2 rounded-md border border-(--border) px-3 py-1.5 text-xs"
					>
						<PlayCircle className="h-3.5 w-3.5" />
						{t("sales.closeScanner")}
					</button>
				</div>
			</Modal>

			<Modal title={t("inventory.barcodeLabel")} open={Boolean(labelItem)} onClose={() => setLabelItem(null)}>
				<div className="space-y-3 text-xs">
					<p className="text-md">
						{labelItem?.name} ({labelItem?.sku})
					</p>
					<div className="rounded border border-(--border) bg-white p-4">
						<canvas ref={barcodeCanvasRef} />
					</div>
					<button
						type="button"
						onClick={() => {
							void api.inventory
								.barcodePrinted({
									inventoryItemId: labelItem?.id || null,
									name: labelItem?.name || null,
									sku: labelItem?.sku || null,
									barcode: labelItem?.barcode || null,
								})
								.catch(() => undefined)
								.finally(async () => {
									const { default: JsBarcode } = await import("jsbarcode");
									if (!barcodeCanvasRef.current) return;
									const wrapper = document.createElement("div");
									wrapper.className = "print-only-content";
									const inner = document.createElement("div");
									inner.className = "barcode-print-single";
									const nameEl = document.createElement("p");
									nameEl.className = "barcode-label-name";
									nameEl.textContent = labelItem?.name || "";
									inner.appendChild(nameEl);

									const code = labelItem?.barcode || labelItem?.sku;
									if (code) {
										const svgEl = document.createElementNS("http://www.w3.org/2000/svg", "svg");
										try {
											JsBarcode(svgEl, code, {
												format: code.length === 13 ? "EAN13" : "CODE128",
												width: 2,
												height: 50,
												displayValue: true,
												fontSize: 14,
												margin: 8,
											});
											svgEl.style.maxWidth = "100%";
											svgEl.style.height = "auto";
											inner.appendChild(svgEl);
										} catch {}
									}

									wrapper.appendChild(inner);
									document.body.appendChild(wrapper);
									const cleanup = () => {
										wrapper.remove();
										window.removeEventListener("afterprint", cleanup);
									};
									window.addEventListener("afterprint", cleanup);
									window.print();
								});
						}}
						className="rounded border border-(--border) px-3 py-1"
					>
						{t("inventory.printLabel")}
					</button>
				</div>
			</Modal>
		</div>
	);
}

export default memo(SalesPage);
