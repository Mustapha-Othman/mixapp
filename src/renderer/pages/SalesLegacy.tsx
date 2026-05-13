import {
	BrowserMultiFormatReader,
	type IScannerControls,
} from "@zxing/browser";
import { BarcodeFormat, DecodeHintType } from "@zxing/library";
import JsBarcode from "jsbarcode";
import {
	Barcode,
	Camera,
	Check,
	Grid,
	List,
	PackageOpen,
	PlayCircle,
	PlusCircle,
	Printer,
	ShoppingCart,
	UserPlus,
} from "lucide-react";
import {
	memo,
	useEffect,
	useMemo,
	useRef,
	useState,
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
		setPosProductSearch,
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
	} = usePosStore(
		useShallow((state) => ({
			posProductSearch: state.posProductSearch,
			setPosProductSearch: state.setPosProductSearch,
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
	const selectedPosCustomer = useMemo(
		() =>
			customers.rows.find(
				(customer: any) => `${customer.id}` === posCustomerId,
			) || null,
		[customers.rows, posCustomerId],
	);
	const filteredPosCustomers = useMemo(() => {
		const searchTerm = posCustomerSearch.trim().toLowerCase();
		return customers.rows
			.filter((customer: any) => {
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
		finalizeSale,
		clearCart,
		holdSale,
		openParkedSales,
		openCreateCustomerModal,
		addToast,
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
			finalizeSale: state.actions.finalizeSale,
			clearCart: state.actions.clearCart,
			holdSale: state.actions.holdSale,
			openParkedSales: state.actions.openParkedSales,
			openCreateCustomerModal: state.actions.openCreateCustomerModal,
			addToast: state.actions.addToast,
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
	const setDebitPaidFraction = (fraction: number) => {
		setPosDebitPaidAmount(`${Math.round(cartFinal * fraction * 100) / 100}`);
	};
	const selectCustomDebitPaidAmount = () => {
		setPosDebitPaidAmount("");
		requestAnimationFrame(() => debitPaidAmountInputRef.current?.focus());
	};
	const updateDebitEnabled = (enabled: boolean) => {
		setPosDebitEnabled(enabled);
		if (enabled && !posDebitPaidAmount) {
			setPosDebitPaidAmount(`${cartFinal}`);
		}
		if (enabled && !posDebitDueDate) {
			setPosDebitDueDate(getDefaultDebitDueDate());
		}
	};

	return (
		<div className="grid grid-cols-1 gap-4 xl:grid-cols-5 animate-page">
			<div className="space-y-4 xl:col-span-3">
				<div className="flex flex-wrap items-end gap-1">
					<div className="min-w-[200px] relative flex-1 space-y-1 flex gap-2 items-center">
						{/* <Search className="pointer-events-none absolute left-2 top-2.5 stroke-3 h-8 w-8 text-[#6b7280]" />
						<input
							id="pos-product-search"
							aria-label={t("sales.searchByNameSkuBarcode")}
							value={posProductSearch}
							onChange={(event) => setPosProductSearch(event.target.value)}
							placeholder={t("sales.searchByNameSkuBarcode")}
							className="w-full rounded-md border border-[#2a2a35] bg-[#1a1a1f] py-2 pl-7 pr-3 text-xs"
						/> */}
						{typeTabs.map((tab) => (
							<button
								key={tab.value || "sales.all"}
								type="button"
								onClick={() => setPosTypeFilter(tab.value)}
								className={cn(
									"rounded-md text-black dark:text-white px-5 py-1 text-lg!",
									{
										"bg-[#6366f1] dark:bg-[#6366f1] text-white":
											posTypeFilter === tab.value,
										"border border-[#2a2a35] dark:bg-black/30 bg-white":
											posTypeFilter !== tab.value,
									},
								)}
							>
								{tab.label}
							</button>
						))}
						{isPosBarcodeMode ? (
							<label className="flex-1">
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
										// Normalize Arabic-Indic digits typed into the barcode input field
										addProductByBarcode(normalizeDigits(posBarcodeInput));
										setPosBarcodeInput("");
									}}
									placeholder={t("sales.scanBarcodeThenPressEnter")}
									className="w-full rounded-md border border-[#2a2a35] bg-[#1a1a1f] px-3 py-2 text-sm!"
								/>
							</label>
						) : null}
					</div>
					<button
						type="button"
						onClick={() => {
							setIsPosBarcodeMode((prev: boolean) => !prev);
							window.setTimeout(() => {
								const input = document.getElementById("pos-barcode-input");
								if (input instanceof HTMLInputElement) {
									input.focus();
								}
							}, 0);
						}}
						className={`rounded-md border px-3 py-2 bg-white dark:bg-black/10 text-sm! ${
							isPosBarcodeMode
								? "border-[#6366f1]  text-[#6366f1]"
								: "border-[#2a2a35]"
						}`}
					>
						<Barcode className="size-5" />
					</button>
					<button
						type="button"
						onClick={() => setIsPosScannerModalOpen(true)}
						className="rounded-md border border-[#2a2a35] bg-white dark:bg-black/10 px-3 py-2 text-xs"
					>
						<Camera className="size-5" />
					</button>
					<div className="flex bg-white dark:bg-black/10 overflow-hidden rounded-md border border-[#2a2a35]">
						<button
							type="button"
							onClick={() => setPosProductViewMode("grid")}
							className={`px-3 py-2 text-sm! flex gap-1 items-center ${
								posProductViewMode === "grid"
									? "bg-[#6366f1] text-white"
									: "bg-transparent text-[#9ca3af]"
							}`}
						>
							{t("sales.gridView")}
							<Grid className="size-5" />
						</button>
						<button
							type="button"
							onClick={() => setPosProductViewMode("list")}
							className={`border-l border-[#2a2a35] px-3 py-2 text-sm! flex gap-1 items-center ${
								posProductViewMode === "list"
									? "bg-[#6366f1] text-white"
									: "bg-transparent text-[#9ca3af]"
							}`}
						>
							{t("sales.listView")}
							<List className="size-5" />
						</button>
					</div>
				</div>

				<div className="flex flex-wrap gap-2">
					{categoryTabs.map((tab) => (
						<button
							key={tab.value || "ALL"}
							type="button"
							onClick={() => setPosCategoryFilter(tab.value)}
							className={cn(
								`rounded-md text-black dark:text-white px-5 py-1 text-lg! drop-shadow-xs drop-shadow-black/30`,
								{
									"bg-[#6366f1] dark:bg-[#6366f1] text-white":
										posCategoryFilter === tab.value,
									"border border-[#2a2a35] dark:bg-black/30 bg-white":
										posCategoryFilter !== tab.value,
								},
							)}
						>
							{tab.label}
						</button>
					))}
				</div>
				{/* <div className="flex flex-wrap gap-2">
					{typeTabs.map((tab) => (
						<button
							key={tab.value || "sales.all"}
							type="button"
							onClick={() => setPosTypeFilter(tab.value)}
							className={cn(
								"rounded-md text-black dark:text-white px-5 py-1 text-lg!",
								{
									"bg-[#6366f1] dark:bg-[#6366f1] text-white":
										posTypeFilter === tab.value,
									"border border-[#2a2a35] dark:bg-black/30 bg-white":
										posTypeFilter !== tab.value,
								},
							)}
						>
							{tab.label}
						</button>
					))}
				</div> */}

				<div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#9ca3af]">
					<p className="text-md">
						{posVisibleStartIndex > 0
							? `${posVisibleStartIndex}-${posVisibleEndIndex}`
							: "0"}{" "}
						/ {posProductsTotal} {t("sales.items")}
					</p>
					<button
						type="button"
						onClick={() => {
							setShowAllPosProducts((prev) => !prev);
							setPosProductsPage(1);
						}}
						className="rounded-md bg-white dark:bg-main text-black dark:text-white border border-[#2a2a35] px-2 py-1 text-sm!"
					>
						{showAllPosProducts
							? t("sales.showPagedProducts")
							: t("sales.showAllProducts")}
					</button>
				</div>
				{isPosProductsLoading ? (
					<p className="text-xs text-[#9ca3af]">{t("app.loading")}</p>
				) : null}
				{showAllPosProducts && posProductsTotal > POS_SHOW_ALL_PAGE_SIZE ? (
					<p className="text-xs text-[#f59e0b]">
						{`${t("sales.items")}: ${POS_SHOW_ALL_PAGE_SIZE} / ${posProductsTotal}`}
					</p>
				) : null}

				<div
					className={
						posProductViewMode === "grid"
							? "grid grid-cols-2 gap-x-3 gap-y-2 md:grid-cols-3 xl:grid-cols-4"
							: " grid grid-cols-2 gap-2"
					}
				>
					{visiblePosProducts.map((item: any) => {
						const isOutOfStock = item.quantity <= 0;
						const isInCart = cartInventoryItemIds.has(item.id);
						return (
							<div key={item.id} className="group relative">
								<button
									type="button"
									disabled={isOutOfStock}
									onClick={() => addProductToCart(item)}
									className={cn(
										`border border-[#2a2a35] drop-shadow-md drop-shadow-black/20 relative transition-all duration-100 scale-100 bg-[#1a1a1f] rounded-lg!  transition`,
										isOutOfStock
											? "cursor-not-allowed! opacity-45 bg-red-900/50"
											: "hover:border-[#6366f1] hover:scale-98",
										posProductViewMode === "grid"
											? "rounded-lg p-3 w-full"
											: "flex w-full items-center gap-3 rounded-sm p-2",
										uiLanguage === "ar" ? "text-right" : "text-left",
									)}
								>
									{posProductViewMode === "grid" ? (
										<>
											<div className="mb-2 h-40  overflow-hidden relative rounded-md border border-[#2a2a35] bg-[#0f0f10]">
												{item.imagePath ? (
													<img
														src={toFileImageSrc(item.imagePath) || undefined}
														alt={item.name}
														loading="lazy"
														decoding="async"
														className="h-full w-full object-cover"
													/>
												) : (
													<div className="h-full w-full flex justify-center place-items-center">
														<PackageOpen className="h-20! w-20! text-gray-600" />
													</div>
												)}
												{isInCart && (
													<div className="absolute top-2 right-2 bg-green-500 text-white rounded-full p-1 shadow-lg z-10">
														<Check className="h-4 w-4 stroke-3" />
													</div>
												)}
											</div>
											<p
												className={cn(
													"line-clamp-2 text-md font-bold text-[#f1f1f3]",
												)}
											>
												{item.name}
											</p>
											<p className={cn("text-md text-[#9ca3af]")}>
												{item.brand || item.sku}
											</p>
											<p
												className={cn(
													"mt-1 text-lg font-bold text-[#22c55e]",
													uiLanguage === "ar" ? "text-right" : "text-left",
												)}
											>
												{money(item.sellPrice)}
											</p>
											<div className="mt-1 flex items-center justify-between gap-1">
												<span
													className={`inline-flex rounded-full px-2 py-0.5 text-sm ${stockBadgeClass(
														item.quantity,
													)}`}
												>
													{t("sales.stock")} {item.quantity}
												</span>
												<button
													type="button"
													onClick={(e) => {
														e.stopPropagation();
														setLabelItem(item);
													}}
													className="rounded border border-[#2a2a35] px-1.5 py-0.5 hover:border-[#6366f1] transition-colors"
													title={t("inventory.printLabel")}
												>
													<Printer className="size-4" />
												</button>
											</div>
										</>
									) : (
										<>
											<div className="h-14 w-14  flex-shrink-0 relative overflow-hidden rounded-md border border-[#2a2a35] bg-[#0f0f10]">
												{item.imagePath ? (
													<img
														src={toFileImageSrc(item.imagePath) || undefined}
														alt={item.name}
														loading="lazy"
														decoding="async"
														className="h-full w-full object-cover"
													/>
												) : (
													<div className="h-full w-full" />
												)}
												{isInCart && (
													<div className="absolute top-0 right-0 bg-green-500 text-white rounded-bl-md p-0.5 shadow-sm z-10">
														<Check className="h-3 w-3 stroke-3" />
													</div>
												)}
											</div>
											<div
												className={`min-w-0 flex-1 ${
													uiLanguage === "ar" ? "text-right" : "text-left"
												}`}
												dir={uiLanguage === "ar" ? "rtl" : "ltr"}
											>
												<p className="truncate text-xl font-medium text-[#f1f1f3]">
													{item.name}
												</p>
												<p className="truncate text-md text-[#9ca3af]">
													{item.brand || item.sku}
												</p>
											</div>
											<div
												className={`relative h-full! ${
													uiLanguage === "ar" ? "text-left" : "text-right"
												}`}
											>
												<p className="text-lg font-bold text-main">
													{money(item.sellPrice)}
												</p>
												<div className="mt-1 flex items-center gap-2">
													<span
														className={`inline-flex rounded-full px-2 py-0.5 text-sm ${stockBadgeClass(
															item.quantity,
														)}`}
													>
														{t("sales.stock")} {item.quantity}
													</span>
													<button
														type="button"
														onClick={(e) => {
															e.stopPropagation();
															setLabelItem(item);
														}}
														className="rounded border border-[#2a2a35] px-1.5 py-0.5 hover:border-[#6366f1] transition-colors"
														title={t("inventory.printLabel")}
													>
														<Printer className="size-4" />
													</button>
												</div>
											</div>
										</>
									)}
								</button>
								{isOutOfStock ? (
									<div
										dir={uiLanguage === "ar" ? "rtl" : "ltr"}
										className="pointer-events-none absolute left-1/2 top-1 z-20 hidden -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-md border border-[#ef4444]/60 bg-[#111116] px-2 py-1 text-xl text-[#fca5a5] shadow-lg group-hover:block"
									>
										{t("sales.outOfStockNeedRefill")}
									</div>
								) : null}
							</div>
						);
					})}
				</div>
				{!showAllPosProducts && posProductsTotalPages > 1 ? (
					<Pager
						page={posProductsPage}
						totalPages={posProductsTotalPages}
						onPageChange={setPosProductsPage}
					/>
				) : null}
			</div>

			<div className="xl:col-span-2 flex items-start ">
				<div className="rounded-xl max-h-fit w-full! drop-shadow-lg border border-[#2a2a35] bg-[#1a1a1f] p-4 sticky top-20">
					<h3 className="mb-2 flex gap-2 items-center text-2xl font-semibold dark:text-yellow-400 text-main">
						<div className="relative">
							<ShoppingCart className="stroke-3 fill-main dark:fill-yellow-400" />
							{cart.length > 0 && (
								<span className="absolute -top-2 -right-2 flex h-5 w-5 items-center justify-center rounded-full bg-red-600 text-[10px] font-bold text-white shadow-sm animate-in zoom-in">
									{cart.length}
								</span>
							)}
						</div>
						{t("sales.currentSale")}
					</h3>
					<div
						className={cn(
							"max-h-58 space-y-1",
							cart.length > 1 && "overflow-auto",
						)}
					>
						{cart.length < 1 ? (
							<p className="text-md text-red-400">{t("sales.cartEmpty")}</p>
						) : (
							cart.map((item: any, index: number) => {
								const availableQuantity = Number(item.available);
								const maxAvailableQuantity = Number.isFinite(availableQuantity)
									? Math.max(1, availableQuantity)
									: Number.MAX_SAFE_INTEGER;
								const canDecreaseQuantity = item.quantity > 1;
								const canIncreaseQuantity =
									item.quantity < maxAvailableQuantity;
								return (
									<div
										key={item.inventoryItemId}
										className={`rounded-md border border-[#2a2a35] px-2 py-2 text-xs ${
											index % 2 === 0
												? "dark:bg-[#0f0f10] bg-gray-200"
												: "dark:bg-[#1f1f26] bg-white"
										}`}
									>
										<div className="flex items-start justify-between gap-2">
											<div className="flex items-center gap-2">
												{item.imagePath ? (
													<img
														src={toFileImageSrc(item.imagePath) || undefined}
														alt={item.name}
														loading="lazy"
														decoding="async"
														className="h-8 w-8 rounded-md border border-[#2a2a35] object-cover"
													/>
												) : (
													<div className="h-8 w-8 rounded-md border border-dashed border-[#2a2a35]" />
												)}
												<div>
													<p className="text-[#f1f1f3] text-lg">{item.name}</p>
													<p className="text-xs text-[#6b7280]">{item.sku}</p>
												</div>
											</div>
											<button
												type="button"
												onClick={() => removeFromCart(item.inventoryItemId)}
												className="text-[#ef4444] text-4xl! font-extrabold!"
											>
												×
											</button>
										</div>
										<div className="mt-1 grid grid-cols-6 gap-x-4 gap-y-1">
											<p className="text-xs text-[#9ca3af]">
												{t("inventory.quantity")}
											</p>
											<p className="text-xs text-[#9ca3af]">
												{t("common.sell")}
											</p>
											<p className="text-xs text-[#9ca3af]">
												{t("common.type")}
											</p>
											<p className="text-xs text-[#9ca3af]">
												{t("sales.discount")}
											</p>
											<p className="col-span-2 text-left! text-xs text-[#9ca3af]">
												{t("common.total")}
											</p>
											<div className="flex items-center gap-1">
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
													className="h-6 w-20 rounded border border-[#2a2a35] bg-red-700 text-sm text-[#f1f1f3] disabled:cursor-not-allowed disabled:opacity-40"
												>
													-
												</button>
												<input
													aria-label={`${item.name} ${t("inventory.quantity")}`}
													type="text"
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
													className="w-20 h-6 min-w-0 rounded border border-yellow-400 bg-[#1a1a1f] px-0 py-1 text-center"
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
													className="h-6 w-20 rounded border border-[#2a2a35] bg-green-500 dark:bg-green-500 text-sm! text-[#f1f1f3] disabled:cursor-not-allowed disabled:opacity-40"
												>
													+
												</button>
											</div>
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
												className="rounded py-0! h-7 border border-[#2a2a35] bg-[#1a1a1f] px-2 py-1 text-right"
											/>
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
												className="rounded border py-0! h-7 border-[#2a2a35] bg-[#1a1a1f] px-2 py-1"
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
												className="rounded border py-0! h-7 border-[#2a2a35] bg-[#1a1a1f] px-2 py-1"
											/>
											<div className="col-span-2 text-lg font-bold flex items-center justify-end text-green-600">
												{money(item.quantity * item.unitPrice)}
											</div>
										</div>
									</div>
								);
							})
						)}
					</div>

					<div className="mt-3 space-y-4 text-xs">
						<div className="flex gap-2">
							<div className="w-full space-y-1">
								<div className="relative">
									<button
										type="button"
										onClick={() => setIsPosCustomerMenuOpen((prev) => !prev)}
										className={cn(
											"w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-2 py-2 text-sm!",
											uiLanguage === "ar" ? "text-right" : "text-left",
										)}
									>
										{selectedPosCustomer
											? `${selectedPosCustomer.name} (${selectedPosCustomer.phone})`
											: t("sales.walkInCustomer")}
									</button>
									{isPosCustomerMenuOpen ? (
										<div className="absolute left-0 right-0 top-[calc(100%+6px)] z-30 space-y-2 rounded-md border border-[#2a2a35] bg-[#0f0f10] p-2 shadow-lg">
											<label className="flex flex-col gap-1 text-sm text-[#9ca3af]">
												<input
													aria-label={t("sales.searchCustomerByNameOrPhone")}
													value={posCustomerSearch}
													onChange={(event) =>
														setPosCustomerSearch(event.target.value)
													}
													placeholder={t("sales.searchCustomerByNameOrPhone")}
													className="w-full rounded-md border border-[#2a2a35] bg-main text-white!   px-3 py-2 text-md! dark:bg-black/10"
												/>
											</label>
											<div className="max-h-36 overflow-auto rounded-md border border-[#2a2a35] dark:bg-[#121218] p-1 bg-gray-200">
												<button
													type="button"
													onClick={() => {
														setPosCustomerId("");
														setPosCustomerSearch("");
														setIsPosCustomerMenuOpen(false);
													}}
													className={cn(
														"block w-full rounded px-2 py-1 text-md!",
														uiLanguage === "ar" ? "text-right" : "text-left",
														!posCustomerId
															? "bg-main text-white"
															: "text-[#9ca3af] hover:bg-main/50 hover:text-white!",
													)}
												>
													{t("sales.walkInCustomer")}
												</button>
												{filteredPosCustomers.length < 1 ? (
													<p className="px-2 py-1 text-lg! text-[#6b7280]">
														{t("sales.noCustomerMatches")}
													</p>
												) : (
													filteredPosCustomers.map((customer: any) => (
														<button
															key={customer.id}
															type="button"
															onClick={() => {
																setPosCustomerId(`${customer.id}`);
																setPosCustomerSearch("");
																setIsPosCustomerMenuOpen(false);
															}}
															className={cn(
																"block w-full rounded px-2 py-1 text-md!",
																uiLanguage === "ar"
																	? "text-right"
																	: "text-left",
																`${customer.id}` === posCustomerId
																	? "bg-main text-white"
																	: "text-[#9ca3af] hover:bg-main/50 hover:text-white!",
															)}
														>
															{customer.name} ({customer.phone})
														</button>
													))
												)}
											</div>
											<div className="flex justify-between">
												<button
													type="button"
													onClick={() => {
														setPosCustomerId("");
														setPosCustomerSearch("");
														setIsPosCustomerMenuOpen(false);
													}}
													disabled={!posCustomerId}
													className="rounded border border-[#2a2a35] px-2 py-1 text-md! disabled:opacity-50"
												>
													{t("common.clear")}
												</button>
												<button
													type="button"
													onClick={() => {
														setPosCustomerSearch("");
														setIsPosCustomerMenuOpen(false);
													}}
													className="rounded border border-[#2a2a35] px-2 py-1 text-md!"
												>
													{t("common.close")}
												</button>
											</div>
										</div>
									) : null}
								</div>
							</div>
							<button
								type="button"
								onClick={openCreateCustomerModal}
								className="rounded-md border border-[#2a2a35] px-2 py-1"
							>
								<UserPlus className="text-md stroke-2 text-main dark:text-yellow-400" />
							</button>
						</div>

						<div className="grid grid-cols-4 gap-1">
							{["CASH", "CARD", "MOBILE", "OTHER"].map((method) => (
								<button
									key={method}
									type="button"
									onClick={() =>
										setPosPaymentMethod(
											method as "CASH" | "CARD" | "MOBILE" | "OTHER",
										)
									}
									className={`rounded-md px-2 py-1 text-md! ${
										posPaymentMethod === method
											? "bg-[#6366f1] text-white"
											: "border border-[#2a2a35] text-[#9ca3af]"
									}`}
								>
									{method === "CASH"
										? t("sales.paymentCash")
										: method === "CARD"
											? t("sales.paymentCard")
											: method === "MOBILE"
												? t("sales.paymentMobile")
												: t("sales.split")}
								</button>
							))}
						</div>

						{posPaymentMethod === "CASH" ? (
							<div className="grid grid-cols-2 gap-2">
								<label className="space-y-1">
									<input
										aria-label={t("sales.amountTendered")}
										type="number"
										step="0.01"
										value={cashTendered}
										onChange={(event) => setCashTendered(event.target.value)}
										placeholder={t("sales.amountTendered")}
										className="w-full text-md! rounded-md border border-[#2a2a35] bg-[#0f0f10] px-2 py-1"
									/>
								</label>
								<div className="rounded-md text-md! border border-[#2a2a35] bg-[#0f0f10] px-2 py-1">
									{t("sales.change")}:{" "}
									<span className="text-main font-bold">
										{money(cashChange)}
									</span>
								</div>
							</div>
						) : null}

						{posPaymentMethod === "OTHER" ? (
							<div className="space-y-2 rounded-md border border-[#2a2a35] bg-[#0f0f10] p-2">
								<div className="grid grid-cols-12 gap-1 text-[10px] text-[#9ca3af]">
									<p className="col-span-4">{t("common.type")}</p>
									<p className="col-span-4">{t("common.amount")}</p>
									<p className="col-span-3">{t("sales.ref")}</p>
									<p className="col-span-1">{t("common.delete")}</p>
								</div>
								{splitPayments.map((payment, index) => (
									<div
										key={`split-${index}`}
										className="grid grid-cols-12 gap-1"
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
											className="col-span-4 rounded border border-[#2a2a35] bg-[#1a1a1f] px-2 py-1"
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
											className="col-span-4 rounded border border-[#2a2a35] bg-[#1a1a1f] px-2 py-1"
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
											className="col-span-3 rounded border border-[#2a2a35] bg-[#1a1a1f] px-2 py-1"
										/>
										<button
											type="button"
											onClick={() =>
												setSplitPayments((prev) =>
													prev.filter((_, itemIndex) => itemIndex !== index),
												)
											}
											className="col-span-1 rounded border border-[#ef4444]/60 text-[#ef4444]"
										>
											×
										</button>
									</div>
								))}
								<div className="flex items-center justify-between">
									<button
										type="button"
										onClick={() =>
											setSplitPayments((prev) => [
												...prev,
												{ method: "CASH", amount: 0, reference: "" },
											])
										}
										className="rounded border border-[#2a2a35] px-2 py-1"
									>
										<PlusCircle className="h-3.5 w-3.5" />
									</button>
									<p>
										{t("sales.splitTotal")}: {money(splitTotal)}
									</p>
								</div>
							</div>
						) : null}
						<div
							className={cn(
								"space-y-2 rounded-md border p-2 transition-colors",
								posDebitEnabled
									? "border-main/70 bg-main/10"
									: "border-[#2a2a35] bg-[#0f0f10]",
							)}
						>
							<button
								type="button"
								role="switch"
								aria-checked={posDebitEnabled}
								onClick={() => updateDebitEnabled(!posDebitEnabled)}
								className="flex w-full cursor-pointer items-center justify-start gap-3 rounded-md px-1 py-1 text-md! text-[#f1f1f3]"
								dir={uiLanguage === "ar" ? "rtl" : "ltr"}
							>
								<span
									className={cn(
										"relative h-6 w-11 shrink-0 rounded-full border transition-colors",
										posDebitEnabled
											? "border-main bg-main/80"
											: "border-[#3f3f46] bg-[#1f1f25]",
									)}
									dir="ltr"
									aria-hidden="true"
								>
									<span
										className={cn(
											"absolute left-1 top-1 h-4 w-4 rounded-full bg-white shadow transition-transform",
											posDebitEnabled ? "translate-x-5" : "translate-x-0",
										)}
									/>
								</span>
								<span className="text-md flex items-center font-bold">
									{t("sales.debitSalePayNowPayLater")}
								</span>
							</button>
							{posDebitEnabled ? (
								<div className="grid grid-cols-2 gap-2">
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
										className="w-full rounded-md border border-[#2a2a35] bg-[#1a1a1f] px-2 py-1 text-md!"
									/>
									<input
										type="date"
										value={posDebitDueDate}
										onChange={(event) => setPosDebitDueDate(event.target.value)}
										aria-label={t("sales.debitDueDate")}
										className="w-full rounded-md border border-[#2a2a35] bg-[#1a1a1f] px-2 py-1 text-md!"
									/>
									<div className="col-span-2 flex flex-wrap gap-1">
										<button
											type="button"
											onClick={() => setDebitPaidFraction(1 / 3)}
											className="rounded border border-[#2a2a35] px-2 py-1 text-xs text-[#9ca3af]"
										>
											{t("sales.oneThird")}
										</button>
										<button
											type="button"
											onClick={() => setDebitPaidFraction(0.25)}
											className="rounded border border-[#2a2a35] px-2 py-1 text-xs text-[#9ca3af]"
										>
											{t("sales.quarter")}
										</button>
										<button
											type="button"
											onClick={() => setDebitPaidFraction(0.5)}
											className="rounded border border-[#2a2a35] px-2 py-1 text-xs text-[#9ca3af]"
										>
											{t("sales.half")}
										</button>
										<button
											type="button"
											onClick={() => setDebitPaidFraction(2 / 3)}
											className="rounded border border-[#2a2a35] px-2 py-1 text-xs text-[#9ca3af]"
										>
											{t("sales.twoThirds")}
										</button>
										<button
											type="button"
											onClick={selectCustomDebitPaidAmount}
											className="rounded border border-[#2a2a35] px-2 py-1 text-xs text-[#9ca3af]"
										>
											{t("sales.customAmount")}
										</button>
									</div>
								</div>
							) : null}
						</div>

						<div className="grid grid-cols-2 gap-2">
							<label className="space-y-1 flex">
								<span className="text-md   flex-1 whitespace-nowrap items-center flex px-5 text-[#9ca3af]">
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
									className="w-full text-sm! rounded-md border border-[#2a2a35] bg-[#0f0f10] px-2 py-1"
								>
									<option value="fixed">{t("sales.fixedDiscount")}</option>
									<option value="percent">{t("sales.percentDiscount")}</option>
								</select>
							</label>
							<label className="space-y-1 flex">
								<span className="text-md flex-1 whitespace-nowrap items-center px-5 flex text-[#9ca3af]">
									{`${t("sales.discount")} ${t("common.amount")}`}
								</span>
								<input
									aria-label={`${t("sales.discount")} ${t("common.amount")}`}
									type="number"
									value={posDiscountValue}
									onChange={(event) => setPosDiscountValue(event.target.value)}
									className="w-full text-sm! rounded-md border border-[#2a2a35] bg-[#0f0f10] px-2 py-1"
								/>
							</label>
						</div>

						<div className="grid grid-cols-3 gap-2">
							<label className="col-span-1 text-md flex items-center gap-2 rounded-md border border-[#2a2a35] bg-[#0f0f10] px-2 py-1">
								<input
									type="checkbox"
									checked={posTaxEnabled}
									onChange={(event) => setPosTaxEnabled(event.target.checked)}
								/>
								{t("sales.tax")}
							</label>
							<label className="col-span-2 space-y-1 flex whitespace-nowrap flex-1 items-center text-center">
								<span className="text-md text-[#9ca3af] text-center px-4">
									{t("sales.taxRatePlaceholder")}
								</span>
								<input
									aria-label={t("sales.taxRatePlaceholder")}
									type="number"
									value={posTaxRate}
									onChange={(event) => setPosTaxRate(event.target.value)}
									disabled={!posTaxEnabled}
									placeholder={t("sales.taxRatePlaceholder")}
									className="w-full text-md! rounded-md border border-[#2a2a35] bg-[#0f0f10] px-2 py-1"
								/>
							</label>
						</div>

						<label className="space-y-1">
							<textarea
								aria-label={t("common.notes")}
								value={posNotes}
								rows={1}
								onChange={(event) => setPosNotes(event.target.value)}
								placeholder={t("common.notes")}
								className="text-md! w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-2 py-1"
							/>
						</label>

						<div className="rounded-md text-md border border-[#2a2a35] bg-[#0f0f10] p-2">
							<p className="text-[#9ca3af]">
								{t("sales.subtotal")}:{" "}
								<span className="text-yellow-400 font-bold">
									{money(cartSubtotal)}
								</span>
							</p>
							<p className="text-[#9ca3af]">
								{t("sales.discount")}: {money(computedDiscount)}
							</p>
							<p className="text-[#9ca3af]">
								{t("sales.tax")}: {money(computedTax)}
							</p>
							<p className="text-[#9ca3af]">
								{t("reportFields.total_profit")}:{" "}
								<span className="text-green-400 font-bold">
									{money(cartProfit)}
								</span>
							</p>
							<p className="font-semibold text-[#f1f1f3]">
								{t("sales.total")}:{" "}
								<span className="text-green-600 font-bold">
									{money(cartFinal)}
								</span>
							</p>
						</div>

						<div className="grid grid-cols-4 gap-2">
							<button
								type="button"
								onClick={() => clearCart(true)}
								className="rounded-xl border border-[#2a2a35] px-3 py-2 text-xs font-medium"
							>
								{t("common.clear")}
							</button>
							<button
								type="button"
								onClick={holdSale}
								disabled={cart.length < 1}
								className="rounded-xl border border-[#2a2a35] px-3 py-2 text-xs font-medium disabled:opacity-40"
							>
								{t("sales.hold")}
							</button>
							<button
								type="button"
								onClick={openParkedSales}
								className="rounded-xl border border-[#2a2a35] px-3 py-2 text-xs font-medium"
							>
								{t("sales.resume")}
							</button>
							<button
								type="button"
								onClick={finalizeSale}
								disabled={cart.length < 1}
								className="rounded-xl bg-[#6366f1] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
							>
								{t("sales.finalize")}
							</button>
						</div>
						<p className="text-[11px] text-[#6b7280]">
							{t("sales.shortcutsHelp")}
						</p>
					</div>
				</div>
			</div>

			<Modal
				title={t("sales.webcamBarcodeScanner")}
				open={isPosScannerModalOpen}
				onClose={() => setIsPosScannerModalOpen(false)}
			>
				<div className="space-y-3">
					<div className="relative overflow-hidden rounded-lg border border-[#2a2a35] bg-black">
						<video ref={scannerVideoRef} className="h-72 w-full object-cover" />
						<div className="pointer-events-none absolute inset-0 flex items-center justify-center">
							<div className="h-28 w-[80%] rounded-md border-2 border-[#22c55e]/70 shadow-[0_0_0_9999px_rgba(0,0,0,0.28)]" />
						</div>
					</div>
					<p className="text-xs text-[#9ca3af]">
						{t("sales.placeBarcodeInFrame")}
					</p>
					<button
						type="button"
						onClick={() => setIsPosScannerModalOpen(false)}
						className="inline-flex items-center gap-2 rounded-md border border-[#2a2a35] px-3 py-1.5 text-xs"
					>
						<PlayCircle className="h-3.5 w-3.5" />
						{t("sales.closeScanner")}
					</button>
				</div>
			</Modal>

			{/* Barcode Label Print Modal */}
			<Modal
				title={t("inventory.barcodeLabel")}
				open={Boolean(labelItem)}
				onClose={() => setLabelItem(null)}
			>
				<div className="space-y-3 text-xs">
					<p className="text-[#f1f1f3] text-md">
						{labelItem?.name} ({labelItem?.sku})
					</p>
					<div className="rounded border border-[#2a2a35] bg-white p-4">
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
						className="rounded border border-[#2a2a35] px-3 py-1"
					>
						{t("inventory.printLabel")}
					</button>
				</div>
			</Modal>
		</div>
	);
}

export default memo(SalesPage);
