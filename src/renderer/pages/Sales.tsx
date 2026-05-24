import {
	BrowserMultiFormatReader,
	type IScannerControls,
} from "@zxing/browser";
import { BarcodeFormat, DecodeHintType } from "@zxing/library";
import JsBarcode from "jsbarcode";
import {
	AlertTriangle,
	Banknote,
	Barcode,
	CalendarDays,
	Camera,
	Check,
	CreditCard,
	FileText,
	Grid,
	List,
	PackageOpen,
	PlayCircle,
	PlusCircle,
	Printer,
	Receipt,
	RefreshCcw,
	ScanLine,
	ShoppingCart,
	Smartphone,
	Trash2,
	User,
	UserPlus,
	Wifi,
	X,
} from "lucide-react";
import {
	memo,
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
	type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { useShallow } from "zustand/react/shallow";
import { cn } from "../../lib/utils";
import type { ApiListResult, InventoryType } from "../../types/database";
import Modal from "../components/Modal";
import Pager from "../components/Pager";
import { useLang } from "../hooks/useLang";
import { useAppActionsStore } from "../stores/appActionsStore";
import { useCustomerStore } from "../stores/customerStore";
import { useOperationsStore } from "../stores/operationsStore";
import { usePosStore } from "../stores/posStore";
import { toFileImageSrc } from "../utils/fileImageSrc";

const SCANNER_FORMATS = [
	BarcodeFormat.CODE_128,
	BarcodeFormat.CODE_39,
	BarcodeFormat.CODE_93,
	BarcodeFormat.CODABAR,
	BarcodeFormat.EAN_13,
	BarcodeFormat.EAN_8,
	BarcodeFormat.UPC_A,
	BarcodeFormat.UPC_E,
	BarcodeFormat.ITF,
	BarcodeFormat.QR_CODE,
];

const SCANNER_IGNORED_ERRORS = new Set([
	"NotFoundException",
	"ChecksumException",
	"FormatException",
]);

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
const POS_SHOW_ALL_PAGE_SIZE = 100;

const isWalkInCustomer = (customer: any) =>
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

/**
 * Normalize Arabic-Indic and Extended Arabic-Indic digits to ASCII digits.
 * This ensures barcode values are always standard ASCII regardless of the
 * active OS keyboard/input language (e.g. Arabic layout on Windows/macOS).
 *
 * Arabic-Indic:          \u0660–\u0669  (٠١٢٣٤٥٦٧٨٩)
 * Extended Arabic-Indic: \u06F0–\u06F9  (۰۱۲۳۴۵۶۷۸۹)
 */
const normalizeDigits = (str: string): string =>
	str
		.replace(/[\u0660-\u0669]/g, (c) => String(c.charCodeAt(0) - 0x0660))
		.replace(/[\u06f0-\u06f9]/g, (c) => String(c.charCodeAt(0) - 0x06f0));

const stockBadgeClass = (quantity: number) => {
	if (quantity <= 0) {
		return "bg-[#ef4444]/20 text-[#ef4444]";
	}
	if (quantity <= 5) {
		return "bg-[#f59e0b]/20 text-[#f59e0b]";
	}
	return "bg-[#22c55e]/20 text-[#22c55e]";
};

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
	<kbd className="inline-flex min-w-7 items-center justify-center rounded border border-[var(--border)] bg-[var(--bg)] px-1.5 py-0.5 text-[11px] font-bold leading-none text-[var(--text)] shadow-sm">
		{children}
	</kbd>
);

function SalesPage() {
	const { t, uiLanguage } = useLang();
	const barcodeCanvasRef = useRef<HTMLCanvasElement | null>(null);
	const debitPaidAmountInputRef = useRef<HTMLInputElement | null>(null);
	const [labelItem, setLabelItem] = useState<any>(null);
	const [posProductViewMode, setPosProductViewMode] = useState<"grid" | "list">(
		() => {
			if (typeof window === "undefined") {
				return "grid";
			}
			return window.localStorage.getItem(POS_PRODUCT_VIEW_MODE_KEY) === "list"
				? "list"
				: "grid";
		},
	);
	const [isPosCustomerMenuOpen, setIsPosCustomerMenuOpen] = useState(false);
	const [posCustomerSearch, setPosCustomerSearch] = useState("");
	const [posProductsPage, setPosProductsPage] = useState(1);
	const [showAllPosProducts, setShowAllPosProducts] = useState(false);
	const [isPosProductsLoading, setIsPosProductsLoading] = useState(false);
	const [focusedProductIndex, setFocusedProductIndex] = useState(0);
	const [posProducts, setPosProducts] = useState<ApiListResult<any>>({
		rows: [],
		total: 0,
		page: 1,
		pageSize: POS_PRODUCTS_PAGE_SIZE,
		totalPages: 1,
	});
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
				setIsPosQuickFinalizeConfirmOpen:
					state.setIsPosQuickFinalizeConfirmOpen,
				setPosQuickFinalizePrint: state.setPosQuickFinalizePrint,
			})),
		);
	const debouncedPosProductSearch = useDebouncedValue(
		posProductSearch.trim().toLowerCase(),
		180,
	);
	const cartInventoryItemIds = useMemo(
		() => new Set(cart.map((item: any) => item.inventoryItemId)),
		[cart],
	);
	const categoryTabs = useMemo(
		() => [
			{ label: t("sales.all"), value: "" },
			...(bootstrap?.enums?.inventoryCategory || []).map(
				(category: string) => ({
					label: category,
					value: category,
				}),
			),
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
	}, [
		bootstrap?.enums?.inventoryCategory,
		posCategoryFilter,
		setPosCategoryFilter,
	]);

	const posProductsTotalPages = showAllPosProducts
		? 1
		: Math.max(1, Number(posProducts.totalPages || 1));
	const visiblePosProducts = posProducts.rows;
	const posProductsTotal = Math.max(0, Number(posProducts.total || 0));
	const posProductsCurrentPage = showAllPosProducts
		? 1
		: Math.max(1, Number(posProducts.page || posProductsPage || 1));
	const posProductsCurrentPageSize = showAllPosProducts
		? POS_SHOW_ALL_PAGE_SIZE
		: Math.max(1, Number(posProducts.pageSize || POS_PRODUCTS_PAGE_SIZE));
	const posVisibleStartIndex =
		posProductsTotal > 0 && visiblePosProducts.length > 0
			? (posProductsCurrentPage - 1) * posProductsCurrentPageSize + 1
			: 0;
	const posVisibleEndIndex =
		posVisibleStartIndex > 0
			? Math.min(
					posProductsTotal,
					posVisibleStartIndex + visiblePosProducts.length - 1,
				)
			: 0;
	const walkInCustomer = useMemo(
		() => customers.rows.find((customer: any) => isWalkInCustomer(customer)) || null,
		[customers.rows],
	);
	const selectedPosCustomer = useMemo(
		() =>
			customers.rows.find(
				(customer: any) => `${customer.id}` === posCustomerId,
			) ||
			walkInCustomer ||
			null,
		[customers.rows, posCustomerId, walkInCustomer],
	);
	useEffect(() => {
		if (!posCustomerId && walkInCustomer?.id) {
			setPosCustomerId(`${walkInCustomer.id}`);
		}
	}, [posCustomerId, setPosCustomerId, walkInCustomer]);
	const filteredPosCustomers = useMemo(() => {
		const searchTerm = posCustomerSearch.trim().toLowerCase();
		return customers.rows
			.filter((customer: any) => {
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

	useEffect(() => {
		let active = true;
		const requestId = posProductsRequestRef.current + 1;
		posProductsRequestRef.current = requestId;
		const requestPage = showAllPosProducts ? 1 : posProductsPage;
		const requestPageSize = showAllPosProducts
			? POS_SHOW_ALL_PAGE_SIZE
			: POS_PRODUCTS_PAGE_SIZE;

		setIsPosProductsLoading(true);
		void api.inventory
			.getPosProducts({
				page: requestPage,
				pageSize: requestPageSize,
				search: debouncedPosProductSearch,
				category: posCategoryFilter,
				type: posTypeFilter,
			})
			.then((result: ApiListResult<any>) => {
				if (!active || requestId !== posProductsRequestRef.current) {
					return;
				}
				setPosProducts(result);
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
		showAllPosProducts,
		posProductsRefreshKey,
	]);

	useEffect(() => {
		window.localStorage.setItem(POS_PRODUCT_VIEW_MODE_KEY, posProductViewMode);
	}, [posProductViewMode]);

	/* Render barcode when label modal opens (same logic as Inventory page) */
	useEffect(() => {
		if (!labelItem || !barcodeCanvasRef.current) return;
		const sourceCode = labelItem.barcode || labelItem.sku;
		if (!sourceCode) return;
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
	}, [labelItem]);

	useEffect(() => {
		setPosProductsPage(1);
	}, [debouncedPosProductSearch, posCategoryFilter, posTypeFilter]);

	useEffect(() => {
		setFocusedProductIndex(0);
	}, [visiblePosProducts]);

	useEffect(() => {
		if (showAllPosProducts) {
			return;
		}
		setPosProductsPage((prev) => Math.min(prev, posProductsTotalPages));
	}, [showAllPosProducts, posProductsTotalPages]);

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
		const hints = new Map<DecodeHintType, unknown>();
		hints.set(DecodeHintType.POSSIBLE_FORMATS, SCANNER_FORMATS);
		const reader = new BrowserMultiFormatReader(hints, {
			delayBetweenScanAttempts: 30,
			delayBetweenScanSuccess: 120,
		});
		void reader
			.decodeFromConstraints(
				SCANNER_CONSTRAINTS,
				videoElement,
				(result, error) => {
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
						addProductByBarcode(scannedCode);
						scannerControlsRef.current?.stop();
						scannerControlsRef.current = null;
						scannerLastCodeRef.current = "";
						scannerStableHitsRef.current = 0;
						setIsPosScannerModalOpen(false);
						addToast("success", t("sales.barcodeScanned"));
						return;
					}
					if (error && !SCANNER_IGNORED_ERRORS.has(error.name)) {
						const now = Date.now();
						if (now - scannerLastErrorToastAtRef.current > 2500) {
							scannerLastErrorToastAtRef.current = now;
							addToast("error", t("sales.cameraScanFailed"));
						}
					}
				},
			)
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
		return () => {
			active = false;
			scannerControlsRef.current?.stop();
			scannerControlsRef.current = null;
			scannerLastCodeRef.current = "";
			scannerStableHitsRef.current = 0;
		};
	}, [
		isPosScannerModalOpen,
		addProductByBarcode,
		setIsPosScannerModalOpen,
		addToast,
	]);

	useEffect(() => {
		const onWindowKeyDown = (event: KeyboardEvent) => {
			if (event.defaultPrevented) {
				return;
			}
			if (
				isPosScannerModalOpen ||
				event.ctrlKey ||
				event.metaKey ||
				event.altKey
			) {
				return;
			}

			const target = event.target as HTMLElement | null;
			const isEditableTarget =
				target instanceof HTMLInputElement ||
				target instanceof HTMLTextAreaElement ||
				target?.isContentEditable;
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
				const scannedCode = normalizeDigits(hidScannerBufferRef.current.trim());
				hidScannerBufferRef.current = "";
				if (scannedCode.length < HID_SCANNER_MIN_LENGTH) {
					return;
				}
				event.preventDefault();
				addProductByBarcode(scannedCode);
				return;
			}

			if (event.key.length !== 1) {
				return;
			}
			// Normalize each character before buffering so Arabic digits become ASCII
			hidScannerBufferRef.current += normalizeDigits(event.key);
			if (hidScannerBufferRef.current.length > HID_SCANNER_MAX_LENGTH) {
				hidScannerBufferRef.current = hidScannerBufferRef.current.slice(
					-HID_SCANNER_MAX_LENGTH,
				);
			}
		};

		window.addEventListener("keydown", onWindowKeyDown, true);
		return () => {
			window.removeEventListener("keydown", onWindowKeyDown, true);
			hidScannerBufferRef.current = "";
		};
	}, [addProductByBarcode, isPosScannerModalOpen]);

	const splitTotal = useMemo(
		() =>
			splitPayments.reduce(
				(sum, payment) =>
					sum + (Number.isFinite(payment.amount) ? payment.amount : 0),
				0,
			),
		[splitPayments],
	);
	const cashChange = useMemo(
		() => Math.max(0, Number(cashTendered || 0) - cartFinal),
		[cashTendered, cartFinal],
	);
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
	}, [
		cartFinal,
		cashTendered,
		posDebitEnabled,
		posDebitPaidAmount,
		posPaymentMethod,
		splitTotal,
	]);
	const amountRemaining = useMemo(
		() => Math.max(0, cartFinal - Math.min(paidNow, cartFinal)),
		[cartFinal, paidNow],
	);
	const selectedCustomerDebt = useMemo(() => {
		const sales = Array.isArray(selectedPosCustomer?.sales)
			? selectedPosCustomer.sales
			: [];
		return sales.reduce(
			(sum: number, sale: any) =>
				sum + Math.max(0, Number(sale?.invoice?.amountDue || 0)),
			0,
		);
	}, [selectedPosCustomer]);
	const canUseDebitForSelectedCustomer = useMemo(() => {
		const phone = `${selectedPosCustomer?.phone || ""}`.trim();
		return Boolean(posCustomerId && phone && phone.toUpperCase() !== "WALK-IN");
	}, [posCustomerId, selectedPosCustomer]);
	const text = useCallback(
		(en: string, ar: string) => (uiLanguage === "ar" ? ar : en),
		[uiLanguage],
	);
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
	}, [
		cart.length,
		cartFinal,
		cashTendered,
		posPaymentMethod,
		setCashTendered,
	]);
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
		(item: any) => {
			addProductToCart(item);
			focusSearchInput();
		},
		[addProductToCart, focusSearchInput],
	);
	const handleProductSearchKeyDown = useCallback(
		(event: KeyboardEvent | ReactKeyboardEvent<HTMLInputElement>) => {
			if (event.key === "Enter" && visiblePosProducts.length < 1) {
				const rawSearch = normalizeDigits(posProductSearch.trim());
				if (rawSearch) {
					event.preventDefault();
					addProductByBarcode(rawSearch);
					focusSearchInput();
				}
				return;
			}
			if (visiblePosProducts.length < 1) {
				return;
			}
			if (event.key === "ArrowDown") {
				event.preventDefault();
				setFocusedProductIndex((prev) =>
					Math.min(prev + 1, visiblePosProducts.length - 1),
				);
				return;
			}
			if (event.key === "ArrowUp") {
				event.preventDefault();
				setFocusedProductIndex((prev) => Math.max(prev - 1, 0));
				return;
			}
			if (event.key === "Enter") {
				event.preventDefault();
				const item = visiblePosProducts[focusedProductIndex];
				if (item && item.quantity > 0) {
					addProductToInvoice(item);
				}
			}
		},
		[
			addProductByBarcode,
			addProductToInvoice,
			focusSearchInput,
			focusedProductIndex,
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
	const updateDebitEnabled = useCallback((enabled: boolean) => {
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
	}, [
		addToast,
		canUseDebitForSelectedCustomer,
		posDebitDueDate,
		setPosDebitDueDate,
		setPosDebitEnabled,
		setPosDebitPaidAmount,
		text,
	]);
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
			className="min-h-[calc(100vh-7rem)] space-y-3 rounded-xl py-0 text-(--text) shadow-inner animate-page"
			dir={uiLanguage === "ar" ? "rtl" : "ltr"}
		>
			<section className="rounded-lg border border-(--border) bg-(--surface) px-3 py-2 shadow-sm">
				<div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
					<div className="min-w-0">
						<div className="flex flex-wrap items-center gap-2 text-sm text-[var(--subtle)]">
							<span className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] px-2 py-1">
								<FileText className="size-4" />
								{text("Draft sale", "بيع جديد")}
							</span>
							<span className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] px-2 py-1">
								<CalendarDays className="size-4" />
								{new Date().toLocaleDateString(
									uiLanguage === "ar" ? "ar-EG" : undefined,
								)}
							</span>
							<span className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] px-2 py-1">
								<Wifi className="size-4 text-[var(--success)]" />
								{text("Local database", "قاعدة بيانات محلية")}
							</span>
						</div>
						<h2 className="mt-1 truncate text-xl font-bold">
							{text("POS Terminal", "واجهة الكاشير")}
						</h2>
							<p className="text-xs text-[var(--muted)]">
								{text(
									"Search, add items, review payment, then finalize with the existing accounting flow.",
									"ابحث، أضف المنتجات، راجع الدفع، ثم أتم البيع بنفس منطق الحسابات الحالي.",
								)}
							</p>
							<div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-[var(--muted)]">
								<span>{text("Shortcuts", "الاختصارات")}:</span>
								<span className="inline-flex items-center gap-1">
									<Kbd>F2</Kbd>
									{text("Search", "بحث")}
								</span>
								<span className="inline-flex items-center gap-1">
									<Kbd>F3</Kbd>
									{text("Scanner", "ماسح")}
								</span>
								<span className="inline-flex items-center gap-1">
									<Kbd>F4</Kbd>
									{text("Sell", "بيع")}
								</span>
								<span className="inline-flex items-center gap-1">
									<Kbd>F5</Kbd>
									{text("Resume", "استئناف")}
								</span>
								<span className="inline-flex items-center gap-1">
									<Kbd>F6</Kbd>
									{text("Customer", "عميل")}
								</span>
								<span className="inline-flex items-center gap-1">
									<Kbd>F8</Kbd>
									{text("Debit", "آجل")}
								</span>
								<span className="inline-flex items-center gap-1">
									<Kbd>Ctrl</Kbd>
									<Kbd>Enter</Kbd>
									{text("Sell & print", "بيع وطباعة")}
								</span>
							</div>
						</div>
						<div className="flex flex-wrap items-center gap-2">
						<div className="rounded-md border border-[var(--border)] px-2.5 py-1.5">
							<p className="text-xs text-[var(--muted)]">
								{text("Cashier", "الكاشير")}
							</p>
							<p className="max-w-44 truncate text-sm font-semibold">
								{currentUser?.displayName ||
									currentUser?.username ||
									text("Active user", "المستخدم الحالي")}
							</p>
						</div>
						<button
							type="button"
							onClick={focusSearchInput}
							className="inline-flex items-center gap-2 rounded-md bg-[var(--primary)] px-3 py-1.5 text-sm font-semibold text-white"
							>
								<ScanLine className="size-4" />
								{text("Focus search", "بحث سريع")}
								<Kbd>F2</Kbd>
							</button>
						<button
							type="button"
							onClick={() => {
								clearCart(true);
								focusSearchInput();
							}}
							disabled={cart.length < 1}
							className="inline-flex items-center gap-2 rounded-md border border-[var(--border)] px-3 py-1.5 text-sm disabled:cursor-not-allowed disabled:opacity-45"
						>
							<RefreshCcw className="size-4" />
							{text("New invoice", "فاتورة جديدة")}
						</button>
					</div>
				</div>
			</section>

			<div className="flex flex-col gap-3 xl:flex-row">
				<main className="flex min-w-0 flex-1 flex-col gap-3">
					<section className="order-1 grid gap-3 lg:grid-cols-[minmax(0,1.2fr)_minmax(280px,0.8fr)]">
						<div className="rounded-lg border border-(--border) bg-(--surface) p-3">
							<div className="flex flex-col gap-2 mb-5">
								<div className="flex flex-wrap items-center justify-between gap-2">
									<div className="min-w-0">
										<p className="text-sm font-semibold">
											{text("Product filters", "فلاتر المنتجات")}
										</p>
										<p className="truncate text-xs text-(--muted)">
											{text(
												"Use the top search bar for name, barcode, IMEI or serial. Press Enter to add the highlighted product.",
												"استخدم بحث الشريط العلوي للاسم أو الباركود أو IMEI أو السيريال. اضغط Enter لإضافة المنتج المحدد.",
											)}
										</p>
									</div>
								</div>
							</div>

							{/* {isPosBarcodeMode ? (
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
										addProductByBarcode(normalizeDigits(posBarcodeInput));
										setPosBarcodeInput("");
										focusSearchInput();
									}}
									placeholder={t("sales.scanBarcodeThenPressEnter")}
									className="mt-3 w-full rounded-lg border border-(--border) bg-(--bg) px-3 py-2 text-sm outline-none focus:border-(--primary)"
								/>
							) : null} */}

							<div className="flex flex-wrap gap-2 mb-3">
								{typeTabs.map((tab) => (
									<button
										key={tab.value || "sales.all"}
										type="button"
										onClick={() => setPosTypeFilter(tab.value)}
										className={cn(
											"rounded-md border px-3 py-1.5 text-sm",
											posTypeFilter === tab.value
												? "border-(--primary) bg-(--primary) text-white"
												: "border-(--border) text-(--subtle)",
										)}
									>
										{tab.label}
									</button>
								))}
							</div>
							<div className="flex gap-2 overflow-x-scroll pb-1">
								{categoryTabs.map((tab) => (
									<button
										key={tab.value || "ALL"}
										type="button"
										onClick={() => setPosCategoryFilter(tab.value)}
										className={cn(
											"shrink-0 rounded-md border px-3 py-1.5 text-sm",
											posCategoryFilter === tab.value
												? "border-(--primary) bg-[color-mix(in_srgb,var(--primary)_16%,transparent)] text-(--primary)"
												: "border-(--border) text-(--subtle)",
										)}
									>
										{tab.label}
									</button>
								))}
							</div>
						</div>

						<div className="rounded-lg border border-(--border) bg-(--surface) p-4">
							<div className="mb-3 flex items-center justify-between gap-2">
								<div>
									<p className="text-sm font-semibold">
										{text("Customer", "العميل")}
									</p>
									<p className="text-xs text-(--muted)">
										{text(
											"Walk-in is used when no customer is selected.",
											"يتم استخدام عميل مباشر عند عدم الاختيار.",
										)}
									</p>
								</div>
								<button
									type="button"
									onClick={openCreateCustomerModal}
									className="rounded-md border border-(--border) p-2 text-(--primary)"
									title={text("Create customer", "إنشاء عميل")}
								>
									<UserPlus className="size-4" />
								</button>
							</div>
							<div className="relative">
								<button
									type="button"
									onClick={() => setIsPosCustomerMenuOpen((prev) => !prev)}
									className="flex w-full items-center justify-between gap-2 rounded-lg border border-(--border) bg-(--bg) px-3 py-2 text-start text-sm"
								>
									<span className="min-w-0 truncate">
										{selectedPosCustomer
											? `${selectedPosCustomer?.name} (${selectedPosCustomer?.phone})`
											: t("sales.walkInCustomer")}
									</span>
									<User className="size-4 shrink-0 text-(--muted)" />
								</button>
								{isPosCustomerMenuOpen ? (
									<div className="absolute inset-x-0 top-[calc(100%+6px)] z-40 rounded-lg border border-(--border) bg-(--surface) p-2 shadow-xl">
										<input
											aria-label={t("sales.searchCustomerByNameOrPhone")}
											value={posCustomerSearch}
											onChange={(event) =>
												setPosCustomerSearch(event.target.value)
											}
											placeholder={t("sales.searchCustomerByNameOrPhone")}
											className="mb-2 w-full rounded-md border border-(--border) bg-(--bg) px-3 py-2 text-sm outline-none focus:border-(--primary)"
										/>
										<div className="max-h-52 overflow-auto">
												<button
													type="button"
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
															setPosCustomerId(
																walkInCustomer?.id ? `${walkInCustomer.id}` : "",
															);
														setPosCustomerSearch("");
														setIsPosCustomerMenuOpen(false);
												}}
												className={cn(
													"block w-full rounded-md px-2 py-2 text-start text-sm",
														selectedPosCustomer &&
														isWalkInCustomer(selectedPosCustomer)
															? "bg-(--primary) text-white"
															: "text-(--subtle) hover:bg-(--bg)",
												)}
											>
												{t("sales.walkInCustomer")}
											</button>
											{filteredPosCustomers.map((customer: any) => (
												<button
													key={customer.id}
													type="button"
													onClick={() => {
														setPosCustomerId(`${customer.id}`);
														setPosCustomerSearch("");
														setIsPosCustomerMenuOpen(false);
													}}
													className={cn(
														"block w-full rounded-md px-2 py-2 text-start text-sm",
														`${customer.id}` === posCustomerId
															? "bg-(--primary) text-white"
															: "text-(--subtle) hover:bg-(--bg)",
													)}
												>
													{customer.name} ({customer.phone})
												</button>
											))}
											{filteredPosCustomers.length < 1 ? (
												<p className="px-2 py-3 text-sm text-(--muted)">
													{t("sales.noCustomerMatches")}
												</p>
											) : null}
										</div>
									</div>
								) : null}
							</div>
							<div className="mt-3 grid grid-cols-2 gap-2 text-sm">
								<div className="rounded-md border border-(--border) bg-(--bg) p-2">
									<p className="text-xs text-(--muted)">
										{text("Status", "الحالة")}
									</p>
									<p className="font-semibold">
										{selectedPosCustomer
											? text("Saved customer", "عميل مسجل")
											: t("sales.walkInCustomer")}
									</p>
								</div>
								<div className="rounded-md border border-(--border) bg-(--bg) p-2">
									<p className="text-xs text-(--muted)">
										{text("Open debt", "مديونية مفتوحة")}
									</p>
									<p className="font-semibold">
										{selectedPosCustomer ? money(selectedCustomerDebt) : "-"}
									</p>
								</div>
							</div>
						</div>
					</section>

					<section className="order-2 rounded-lg border border-(--border) bg-(--surface)">
						<div className="flex flex-wrap items-center justify-between gap-2 border-b border-(--border) px-4 py-3">
							<div>
								<h3 className="flex items-center gap-2 text-lg font-bold">
									<PackageOpen className="size-5 text-(--primary)" />
									{text("Products", "المنتجات")}
								</h3>
								<p className="text-sm text-(--muted)">
									{posVisibleStartIndex > 0
										? `${posVisibleStartIndex}-${posVisibleEndIndex}`
										: "0"}{" "}
									/ {posProductsTotal} {t("sales.items")}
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
											addProductByBarcode(normalizeDigits(posBarcodeInput));
											setPosBarcodeInput("");
											focusSearchInput();
										}}
										placeholder={t("sales.scanBarcodeThenPressEnter")}
										className=" rounded-lg border border-(--border) bg-(--bg) px-3 py-2 text-sm outline-none focus:border-(--primary)"
									/>
								) : null}
								<button
									type="button"
									onClick={() => {
										setIsPosBarcodeMode((prev: boolean) => !prev);
										window.setTimeout(() => {
											const input =
												document.getElementById("pos-barcode-input");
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
									onClick={() => {
										setShowAllPosProducts((prev) => !prev);
										setPosProductsPage(1);
									}}
									className="rounded-md border border-(--border) px-3 py-2 text-sm"
								>
									{showAllPosProducts
										? t("sales.showPagedProducts")
										: t("sales.showAllProducts")}
								</button>
								<div className="flex overflow-hidden rounded-md border border-(--border)">
									<button
										type="button"
										onClick={() => setPosProductViewMode("grid")}
										className={cn(
											"px-3 py-2",
											posProductViewMode === "grid"
												? "bg-(--primary) text-white"
												: "text-(--muted)",
										)}
										title={t("sales.gridView")}
									>
										<Grid className="size-6" />
									</button>
									<button
										type="button"
										onClick={() => setPosProductViewMode("list")}
										className={cn(
											"border-s border-(--border) px-3 py-2",
											posProductViewMode === "list"
												? "bg-(--primary) text-white"
												: "text-(--muted)",
										)}
										title={t("sales.listView")}
									>
										<List className="size-6" />
									</button>
								</div>
							</div>
						</div>
						{isPosProductsLoading ? (
							<div className="grid gap-3 p-4 md:grid-cols-2 xl:grid-cols-4">
								{Array.from({ length: 8 }).map((_, index) => (
									<div
										key={`product-skeleton-${index}`}
										className="h-36 animate-pulse rounded-lg border border-(--border) bg-(--bg)"
									/>
								))}
							</div>
						) : visiblePosProducts.length < 1 ? (
							<div className="flex min-h-64 flex-col items-center justify-center gap-2 p-8 text-center text-(--muted)">
								<PackageOpen className="size-12" />
								<p className="font-semibold">
									{text("No products found", "لا توجد منتجات مطابقة")}
								</p>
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
									"max-h-[80vh] overflow-auto p-3",
									posProductViewMode === "grid"
										? "grid gap-3 sm:grid-cols-2 xl:grid-cols-5"
										: "grid gap-2 grid-cols-2",
								)}
							>
								{visiblePosProducts.map((item: any, index: number) => {
									const isOutOfStock = item.quantity <= 0;
									const isInCart = cartInventoryItemIds.has(item.id);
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
												isFocused
													? "border-(--primary) shadow-sm"
													: "border-(--border) hover:border-(--primary)",
												posProductViewMode === "list"
													? "flex items-center gap-2 p-2"
													: "p-2",
											)}
										>
											<div
												className={cn(
													"relative overflow-hidden rounded-md border border-(--border) bg-(--surface)",
													posProductViewMode === "list"
														? "h-12 w-12 shrink-0"
														: "mb-2 aspect-4/3",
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
												{isInCart ? (
													<span className="absolute inset-e-2 top-2 rounded-full bg-(--success) p-1 text-white">
														<Check className="size-3" />
													</span>
												) : null}
											</div>
											<div className="min-w-0 flex-1">
												<p className="line-clamp-2 text-xs font-bold">
													{item.name}
												</p>
												<p className="mt-1 truncate text-xs text-(--muted)">
													{item.brand || item.sku}
												</p>
												<div className="mt-1.5 flex items-center justify-between gap-2 text-sm">
													<span className="font-bold text-(--success)">
														{money(item.sellPrice)}
													</span>
													<span
														className={cn(
															"rounded-full px-2 py-0.5 text-xs font-semibold",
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
						{!showAllPosProducts && posProductsTotalPages > 1 ? (
							<div className="border-t border-(--border) px-4 py-3">
								<Pager
									page={posProductsPage}
									totalPages={posProductsTotalPages}
									onPageChange={setPosProductsPage}
								/>
							</div>
						) : null}
					</section>

					<section className="hidden">
						<div className="flex items-center justify-between gap-2 border-b border-(--border) px-3 py-2">
							<div>
								<h3 className="flex items-center gap-2 text-base font-bold">
									<ShoppingCart className="size-4 text-(--primary)" />
									{text("Invoice items", "بنود الفاتورة")}
								</h3>
								<p className="text-xs text-(--muted)">
									{cart.length} {t("sales.items")}
								</p>
							</div>
							<button
								type="button"
								onClick={() => clearCart(true)}
								disabled={cart.length < 1}
								className="rounded-md border border-(--border) px-2.5 py-1.5 text-xs disabled:cursor-not-allowed disabled:opacity-45"
							>
								{t("common.clear")}
							</button>
						</div>
						{cart.length < 1 ? (
							<div className="flex min-h-44 flex-col items-center justify-center gap-2 p-5 text-center text-(--muted)">
								<Receipt className="size-10" />
								<p className="font-semibold">{t("sales.cartEmpty")}</p>
								<p className="max-w-md text-sm">
									{text(
										"Use search or scanner to add the first product.",
										"استخدم البحث أو الماسح لإضافة أول منتج.",
									)}
								</p>
							</div>
						) : (
							<div className="max-h-[32vh] overflow-auto">
								<table className="w-full min-w-190 text-xs">
									<thead className="bg-(--bg) text-xs text-(--muted)">
										<tr>
											<th className="px-3 py-2 text-start">
												{text("Product", "المنتج")}
											</th>
											<th className="px-2 py-2 text-center">
												{t("inventory.quantity")}
											</th>
											<th className="px-2 py-2 text-end">{t("common.sell")}</th>
											<th className="px-2 py-2 text-center">
												{t("sales.discount")}
											</th>
											<th className="px-2 py-2 text-end">
												{t("common.total")}
											</th>
											<th className="px-2 py-2 text-center">
												{t("common.delete")}
											</th>
										</tr>
									</thead>
									<tbody className="divide-y divide-(--border)">
										{cart.map((item: any) => {
											const availableQuantity = Number(item.available);
											const maxAvailableQuantity = Number.isFinite(
												availableQuantity,
											)
												? Math.max(1, availableQuantity)
												: Number.MAX_SAFE_INTEGER;
											const canDecreaseQuantity = item.quantity > 1;
											const canIncreaseQuantity =
												item.quantity < maxAvailableQuantity;
											const isLowOrExceeded =
												Number.isFinite(availableQuantity) &&
												item.quantity >= availableQuantity;
											return (
												<tr key={item.inventoryItemId}>
													<td className="px-3 py-1.5">
														<div className="flex min-w-0 items-center gap-2">
															{item.imagePath ? (
																<img
																	src={
																		toFileImageSrc(item.imagePath) || undefined
																	}
																	alt={item.name}
																	loading="lazy"
																	decoding="async"
																	className="size-8 rounded border border-(--border) object-cover"
																/>
															) : (
																<div className="flex size-8 items-center justify-center rounded border border-dashed border-(--border) text-(--muted)">
																	<PackageOpen className="size-4" />
																</div>
															)}
															<div className="min-w-0">
																<p className="truncate font-semibold">
																	{item.name}
																</p>
																<p className="truncate text-xs text-(--muted)">
																	{item.sku}
																</p>
																{isLowOrExceeded ? (
																	<p className="mt-0.5 inline-flex items-center gap-1 rounded-full bg-[color-mix(in_srgb,var(--warning)_18%,transparent)] px-1.5 py-0.5 text-[10px] text-(--warning)">
																		<AlertTriangle className="size-3" />
																		{text("Stock limit", "حد المخزون")}
																	</p>
																) : null}
															</div>
														</div>
													</td>
													<td className="px-2 py-1.5">
														<div className="mx-auto grid w-28 grid-cols-[28px_1fr_28px] overflow-hidden rounded-md border border-(--border)">
															<button
																type="button"
																aria-label={`${item.name} ${t("sales.decreaseQuantity")}`}
																onClick={() =>
																	updateCartQuantity(
																		item.inventoryItemId,
																		item.quantity - 1,
																	)
																}
																disabled={!canDecreaseQuantity}
																className="bg-(--bg) disabled:opacity-35"
															>
																-
															</button>
															<input
																aria-label={`${item.name} ${t("inventory.quantity")}`}
																type="number"
																min={1}
																max={
																	Number.isFinite(availableQuantity)
																		? maxAvailableQuantity
																		: undefined
																}
																value={item.quantity}
																onChange={(event) =>
																	updateCartQuantity(
																		item.inventoryItemId,
																		Number(event.target.value),
																	)
																}
																className="min-w-0 border-x border-(--border) bg-(--surface) px-1 py-1 text-center outline-none"
															/>
															<button
																type="button"
																aria-label={`${item.name} ${t("sales.increaseQuantity")}`}
																onClick={() =>
																	updateCartQuantity(
																		item.inventoryItemId,
																		item.quantity + 1,
																	)
																}
																disabled={!canIncreaseQuantity}
																className="bg-(--bg) disabled:opacity-35"
															>
																+
															</button>
														</div>
													</td>
													<td className="px-2 py-1.5 text-end">
														<input
															aria-label={`${item.name} ${t("common.sell")}`}
															type="number"
															min={0}
															step="0.01"
															value={item.unitPrice}
															onChange={(event) =>
																updateCartUnitPrice(
																	item.inventoryItemId,
																	Number(event.target.value),
																)
															}
															className="w-24 rounded-md border border-(--border) bg-(--bg) px-2 py-1 text-end outline-none focus:border-(--primary)"
														/>
													</td>
													<td className="px-2 py-1.5">
														<div className="mx-auto grid w-32 grid-cols-[48px_1fr] overflow-hidden rounded-md border border-(--border)">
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
																className="border-e border-(--border) bg-(--bg) px-1 outline-none"
															>
																<option value="percent">%</option>
																<option value="fixed">$</option>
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
																className="min-w-0 bg-(--surface) px-2 py-1 outline-none"
															/>
														</div>
													</td>
													<td className="px-2 py-1.5 text-end font-bold text-(--success)">
														{money(item.quantity * item.unitPrice)}
													</td>
													<td className="px-2 py-1.5 text-center">
														<button
															type="button"
															onClick={() =>
																removeFromCart(item.inventoryItemId)
															}
															className="rounded-md border border-(--border) p-1.5 text-(--danger)"
															title={t("common.delete")}
														>
															<Trash2 className="size-4" />
														</button>
													</td>
												</tr>
											);
										})}
									</tbody>
								</table>
							</div>
						)}
					</section>
				</main>

				<aside className="space-y-3 xl:min-w-130! xl:sticky xl:top-20 xl:w-107.5 xl:max-h-[calc(100vh-6rem)] xl:self-start xl:overflow-auto xl:pb-2">
					<section className="rounded-lg border border-(--border) bg-(--surface) shadow-sm">
						<div className="flex items-center justify-between gap-2 border-b border-(--border) px-3 py-2">
							<h3 className="flex items-center gap-2 text-base font-bold">
								<ShoppingCart className="size-4 text-(--primary)" />
								{text("Shop cart", "سلة البيع")}
							</h3>
							<span className="rounded-full bg-(--primary) px-2 py-0.5 text-xs font-bold text-white">
								{cart.length}
							</span>
						</div>
						{cart.length < 1 ? (
							<div className="flex min-h-40 flex-col items-center justify-center gap-2 p-4 text-center text-(--muted)">
								<Receipt className="size-9" />
								<p className="text-sm font-semibold">{t("sales.cartEmpty")}</p>
								<p className="text-xs">
									{text(
										"Search from the top bar, then press Enter.",
										"ابحث من الشريط العلوي ثم اضغط Enter.",
									)}
								</p>
							</div>
						) : (
							<div className="max-h-[42vh] overflow-auto">
								{cart.map((item: any) => {
									const availableQuantity = Number(item.available);
									const maxAvailableQuantity = Number.isFinite(
										availableQuantity,
									)
										? Math.max(1, availableQuantity)
										: Number.MAX_SAFE_INTEGER;
									return (
										<div
											key={item.inventoryItemId}
											className="flex gap-2 border-b border-(--border) px-3 py-2 last:border-b-0"
										>
											<div className="min-w-0 flex-1">
												<p className="truncate text-sm font-semibold">
													{item.name}
												</p>
												<p className="truncate text-[11px] text-(--muted)">
													{item.sku}
												</p>
												<div className="mt-1 flex gap-1">
													<input
														aria-label={`${item.name} ${t("common.sell")}`}
														type="number"
														min={0}
														step="1.0"
														value={item.unitPrice}
														onChange={(event) =>
															updateCartUnitPrice(
																item.inventoryItemId,
																Number(event.target.value),
															)
														}
														className="max-w-20 rounded border border-(--border) bg-(--bg) px-1 py-0 text-sm! outline-none"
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
															className="border-e max-w-10 border-(--border) bg-(--bg) px-1 text-sm! outline-none"
														>
															<option value="percent">%</option>
															<option value="fixed">$</option>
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
															onClick={() =>
																updateCartQuantity(
																	item.inventoryItemId,
																	item.quantity - 1,
																)
															}
															disabled={item.quantity <= 1}
															className="bg-(--danger) disabled:opacity-35 text-sm! text-white"
														>
															-
														</button>
														<input
															aria-label={`${item.name} ${t("inventory.quantity")}`}
															// type="number"
															min={1}
															max={
																Number.isFinite(availableQuantity)
																	? maxAvailableQuantity
																	: undefined
															}
															value={item.quantity}
															onChange={(event) =>
																updateCartQuantity(
																	item.inventoryItemId,
																	Number(event.target.value),
																)
															}
															className="min-w-0 max-w-12 border-x border-(--border) bg-(--surface) px-1 py-1 text-center outline-none text-sm!"
														/>
														<button
															type="button"
															onClick={() =>
																updateCartQuantity(
																	item.inventoryItemId,
																	item.quantity + 1,
																)
															}
															disabled={item.quantity >= maxAvailableQuantity}
															className="bg-(--success) disabled:opacity-35 text-sm! text-white"
														>
															+
														</button>
													</div>
												</div>
											</div>
											{/* <div className="grid content-center gap-1">

												<p className="text-center text-[10px] text-(--muted)">
													{t("inventory.quantity")}
												</p>
											</div> */}
											<p className="flex items-center justify-center text-end text-md font-bold text-(--success)">
												{money(item.quantity * item.unitPrice)}
											</p>
											<div className="flex items-center justify-center">
												<button
													type="button"
													onClick={() => removeFromCart(item.inventoryItemId)}
													className="rounded border border-rose-900 p-1 hover:bg-rose-600 bg-rose-500 text-white flex items-center"
													title={t("common.delete")}
												>
													<X className="size-6 stroke-3" />
												</button>
											</div>
										</div>
									);
								})}
							</div>
						)}
					</section>
					<section className="rounded-lg border border-(--border) bg-(--surface) p-3 shadow-sm">
						<h3 className="mb-2 flex items-center gap-2 text-base font-bold">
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
								<strong className="text-(--danger)">
									{money(computedDiscount)}
								</strong>
							</div>
							<div className="flex justify-between gap-3">
								<span className="text-(--muted)">{t("sales.tax")}</span>
								<strong>{money(computedTax)}</strong>
							</div>
							{canViewProfit ? (
								<div className="flex justify-between gap-3">
									<span className="text-(--success)">
										{t("reportFields.total_profit")}
									</span>
									<strong className="text-(--success)">
										{money(cartProfit)}
									</strong>
								</div>
							) : null}
							<div className="my-2 border-t border-(--border)" />
							<div className="flex items-end justify-between gap-3">
								<span className="text-(--muted)">{t("sales.total")}</span>
								<strong className="text-2xl text-(--primary)">
									{money(cartFinal)}
								</strong>
							</div>
							<div className="grid grid-cols-3 gap-1.5 pt-1.5 text-center">
								<div className="rounded-md border border-(--border) bg-(--bg) p-1.5">
									<p className="text-xs text-(--muted)">
										{text("Paid", "مدفوع")}
									</p>
									<p className="font-extrabold text-(--success)">
										{money(paidNow)}
									</p>
								</div>
								<div className="rounded-md border border-(--border) bg-(--bg) p-1.5">
									<p className="text-xs text-(--muted)">
										{text("Due", "متبقي")}
									</p>
									<p className="font-extrabold text-(--danger)">
										{money(amountRemaining)}
									</p>
								</div>
								<div className="rounded-md border border-(--border) bg-(--bg) p-1.5">
									<p className="text-xs text-(--muted)">{t("sales.change")}</p>
									<p className="font-semibold">{money(cashChange)}</p>
								</div>
							</div>
						</div>
					</section>

					<section className="rounded-lg border border-(--border) bg-(--surface) p-3">
						<h3 className="mb-2 text-base font-bold">
							{text("Payment", "الدفع")}
						</h3>
						<div className="grid grid-cols-2 gap-2">
							{paymentOptions.map((option) => {
								const Icon = option.icon;
								return (
									<button
										key={option.method}
										type="button"
										onClick={() =>
											setPosPaymentMethod(
												option.method as "CASH" | "CARD" | "MOBILE" | "OTHER",
											)
										}
										className={cn(
											"flex items-center justify-start gap-2 rounded-lg border px-2 py-2 text-sm font-semibold",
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
								className="flex w-full items-center justify-between gap-3 text-start text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50"
							>
								<span className="inline-flex items-center gap-2">
									{t("sales.debitSalePayNowPayLater")}
									<Kbd>F8</Kbd>
								</span>
								<span
									className={cn(
										"relative h-6 w-11 rounded-full border transition-colors",
										posDebitEnabled
											? "border-(--primary) bg-(--primary)"
											: "border-(--border)",
									)}
									dir="ltr"
								>
									<span
										className={cn(
											"absolute left-1 top-1 h-4 w-4 rounded-full bg-white transition-transform",
											posDebitEnabled ? "translate-x-5" : "translate-x-0",
										)}
									/>
								</span>
							</button>
							{!canUseDebitForSelectedCustomer ? (
								<p className="mt-2 rounded-md border border-(--warning) bg-(--warning)/10 px-2 py-1.5 text-xs text-(--warning)">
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
										onChange={(event) =>
											setPosDebitPaidAmount(event.target.value)
										}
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
												className="rounded-md border border-(--border) px-2 py-1 text-xs text-(--subtle)"
											>
												{label}
											</button>
										))}
										<button
											type="button"
											onClick={selectCustomDebitPaidAmount}
											className="rounded-md border border-(--border) px-2 py-1 text-xs text-(--subtle)"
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
									<div
										key={`split-${index}`}
										className="grid grid-cols-[1fr_1fr_1fr_36px] gap-1"
									>
										<select
											aria-label={`${t("sales.payment")} ${index + 1} ${t("common.type")}`}
											value={payment.method}
											onChange={(event) =>
												setSplitPayments((prev) =>
													prev.map((item, itemIndex) =>
														itemIndex === index
															? {
																	...item,
																	method: event.target.value as
																		| "CASH"
																		| "CARD"
																		| "TRANSFER"
																		| "MOBILE"
																		| "OTHER",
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
											<option value="TRANSFER">
												{t("sales.paymentTransfer")}
											</option>
										</select>
										<input
											aria-label={`${t("sales.payment")} ${index + 1} ${t("common.amount")}`}
											type="number"
											step="0.01"
											value={payment.amount}
											onChange={(event) =>
												setSplitPayments((prev) =>
													prev.map((item, itemIndex) =>
														itemIndex === index
															? { ...item, amount: Number(event.target.value) }
															: item,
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
														itemIndex === index
															? { ...item, reference: event.target.value }
															: item,
													),
												)
											}
											placeholder={t("sales.ref")}
											className="min-w-0 rounded-md border border-(--border) bg-(--surface) px-2 py-1 text-xs"
										/>
										<button
											type="button"
											onClick={() =>
												setSplitPayments((prev) =>
													prev.filter((_, itemIndex) => itemIndex !== index),
												)
											}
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
												{ method: "CASH", amount: 0, reference: "" },
											])
										}
										className="inline-flex items-center gap-1 rounded-md border border-(--border) px-2 py-1 text-sm"
									>
										<PlusCircle className="size-4" />
										{text("Add", "إضافة")}
									</button>
									<p className="text-sm">
										{t("sales.splitTotal")}:{" "}
										<strong>{money(splitTotal)}</strong>
									</p>
								</div>
							</div>
						) : null}
					</section>

					<section className="rounded-lg border border-(--border) bg-(--surface) p-3">
						<div className="grid grid-cols-2 gap-2">
							<label className="space-y-1">
								<span className="text-xs text-(--muted)">
									{`${t("sales.discount")} ${t("common.type")}`}
								</span>
								<select
									aria-label={`${t("sales.discount")} ${t("common.type")}`}
									value={posDiscountMode}
									onChange={(event) =>
										setPosDiscountMode(
											event.target.value as "fixed" | "percent",
										)
									}
									className="w-full rounded-md text-xs! py-1 border border-(--border) bg-(--bg) px-2"
								>
									<option value="fixed">{t("sales.fixedDiscount")}</option>
									<option value="percent">{t("sales.percentDiscount")}</option>
								</select>
							</label>
							<label className="space-y-1">
								<span className="text-xs text-(--muted)">
									{`${t("sales.discount")} ${t("common.amount")}`}
								</span>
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
								className="rounded-lg border border-(--border) px-3 py-2 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-45"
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
								className="rounded-lg border border-(--border) px-3 py-2 text-sm font-semibold"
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
							className="rounded-lg border border-(--border) px-3 py-2 text-sm font-semibold text-(--danger) disabled:cursor-not-allowed disabled:opacity-45"
						>
							{text("Cancel", "إلغاء")}
						</button>
							<button
								type="button"
								onClick={() => openQuickFinalizeConfirm(false)}
								disabled={cart.length < 1}
								title={text("F4", "F4")}
								className="rounded-lg bg-(--success) px-3 py-2 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-45"
							>
								{/* {t("sales.finalize")} */}
								<span className="inline-flex items-center justify-center gap-2">
									{text("Sales", "بيع")}
									<Kbd>F4</Kbd>
								</span>
							</button>
					</section>
				</aside>
			</div>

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
							<div className="h-28 w-[80%] rounded-md border-2 border-(--success) shadow-[0_0_0_9999px_rgba(0,0,0,0.28)]" />
						</div>
					</div>
					<p className="text-xs text-(--muted)">
						{t("sales.placeBarcodeInFrame")}
					</p>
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

			<Modal
				title={t("inventory.barcodeLabel")}
				open={Boolean(labelItem)}
				onClose={() => setLabelItem(null)}
			>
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
								.finally(() => {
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
										const svgEl = document.createElementNS(
											"http://www.w3.org/2000/svg",
											"svg",
										);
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
