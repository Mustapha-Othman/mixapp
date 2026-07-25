import { BrowserMultiFormatReader, type IScannerControls } from "@zxing/browser";
import { BarcodeFormat, DecodeHintType } from "@zxing/library";
import { Mail, MapPin, MessageCircle, Phone, Play, PlusCircle, Save, ThumbsUpIcon, User, X } from "lucide-react";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Select, { type MultiValue } from "react-select";
import { useShallow } from "zustand/react/shallow";
import { cn } from "../../lib/utils";
import type {
	ApiListResult,
	Customer,
	ExpenseCategory,
	InventoryCategory,
	InventoryPriceHistoryEntry,
	InventoryType,
	InvoiceStatus,
	ParkedSale,
	PaymentMethod,
	RepairJob,
	Sale,
	Supplier,
} from "../../types/database";
import { useLang } from "../hooks/useLang";
import { useAppActionsStore } from "../stores/appActionsStore";
import { useCustomerStore } from "../stores/customerStore";
import { useFormsStore } from "../stores/formsStore";
import { useOperationsStore } from "../stores/operationsStore";
import { type CartItem, type SplitPayment, usePosStore } from "../stores/posStore";
import { useRepairStore } from "../stores/repairStore";
import { useUiStore } from "../stores/uiStore";
import { toFileImageSrc } from "../utils/fileImageSrc";
import { translateInventoryType } from "../utils/inventoryTypeLabel";
import { normalizeBarcodeCode } from "../utils/posBarcode";
import ComboBox from "./ComboBox";
import ExpenseCategoryPicker from "./ExpenseCategoryPicker";
import Modal from "./Modal";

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

const getCurrentDateTimeLocalValue = () => {
	const date = new Date();
	const offsetMs = date.getTimezoneOffset() * 60 * 1000;
	return new Date(date.getTime() - offsetMs).toISOString().slice(0, 16);
};

const DEFAULT_INVENTORY_PRICE_CHANGE_REASON = "تغير سعر";

const isWalkInCustomer = (customer: Customer | null | undefined) =>
	`${customer?.phone || ""}`.trim().toUpperCase() === "WALK-IN" ||
	`${customer?.name || ""}`.trim().toLowerCase() === "walk-in customer";

type ParkedSalePaymentDraft = {
	method?: PaymentMethod;
	taxEnabled?: boolean;
	taxRate?: number | string;
	split?: SplitPayment[];
	cashTendered?: number | string;
};

const PAYMENT_METHODS = ["CASH", "CARD", "TRANSFER", "MOBILE", "OTHER"] as const;
const isPaymentMethod = (value: string): value is PaymentMethod => PAYMENT_METHODS.includes(value as PaymentMethod);
const INVOICE_STATUSES = ["DRAFT", "SENT", "PAID", "PARTIAL", "VOID"] as const;
const isInvoiceStatus = (value: string): value is InvoiceStatus => INVOICE_STATUSES.includes(value as InvoiceStatus);

const parseParkedSalePaymentDraft = (value: ParkedSale["paymentDraft"]): ParkedSalePaymentDraft => {
	if (!value || typeof value !== "object") {
		return {};
	}
	const draft = value;
	const methodValue = typeof draft.method === "string" ? draft.method : "";
	return {
		method: isPaymentMethod(methodValue) ? methodValue : undefined,
		taxEnabled: typeof draft.taxEnabled === "boolean" ? draft.taxEnabled : undefined,
		taxRate: typeof draft.taxRate === "string" || typeof draft.taxRate === "number" ? draft.taxRate : undefined,
		split: Array.isArray(draft.split) ? (draft.split as SplitPayment[]) : undefined,
		cashTendered:
			typeof draft.cashTendered === "string" || typeof draft.cashTendered === "number" ? draft.cashTendered : undefined,
	};
};

const INITIAL_CUSTOMER_FORM = {
	name: "",
	phone: "",
	whatsappOptIn: false,
	whatsappNumber: "",
	email: "",
	address: "",
};

const INITIAL_INVENTORY_FORM = {
	sku: "",
	barcode: "",
	name: "",
	imagePath: "",
	category: "" as InventoryCategory,
	categories: [] as InventoryCategory[],
	type: "BOTH" as InventoryType,
	brand: "",
	model: "",
	quantity: "0",
	minQuantity: "1",
	costPrice: "0",
	sellPrice: "0",
	supplierId: "",
};

const INITIAL_EXPENSE_FORM = {
	description: "",
	amount: "0",
	category: "OTHER" as ExpenseCategory,
	paidAt: "",
	notes: "",
	receiptPath: "",
};

const INITIAL_DEBT_FORM = {
	title: "",
	personName: "",
	debtType: "OWE" as "OWE" | "OWED_TO_ME",
	totalAmount: "0",
	createdAt: formatDateInputValue(new Date()),
	dueDate: formatDateInputValue(new Date()),
	notes: "",
};

const INITIAL_INVOICE_FORM = {
	customerId: "",
	repairJobId: "",
	saleId: "",
	subtotal: "",
	taxRate: "0",
	discountAmount: "0",
	amountPaid: "0",
	dueDate: "",
	notes: "",
};

const INITIAL_SUPPLIER_FORM = {
	name: "",
	contactPerson: "",
	phone: "",
	email: "",
	address: "",
};

const INITIAL_TECHNICIAN_FORM = {
	name: "",
	phone: "",
	specialty: "",
};

const SKU_MAX_LENGTH = 20;
const INVENTORY_TYPE_VALUES: InventoryType[] = ["FOR_SALE", "INTERNAL_USE", "BOTH"];
const BARCODE_SCANNER_MAX_KEY_GAP_MS = 45;
const BARCODE_SCANNER_MAX_TOTAL_MS = 700;
const BARCODE_SCANNER_MIN_LENGTH = 4;

const normalizeInventoryType = (value: string): InventoryType => {
	const raw = `${value ?? ""}`.trim();
	if (!raw) {
		return "BOTH";
	}
	const upper = raw.toUpperCase();
	if ((INVENTORY_TYPE_VALUES as string[]).includes(upper)) {
		return upper as InventoryType;
	}
	const lower = raw.toLowerCase();
	if (lower === "for_sale" || lower === "for sale" || lower === "forsale") {
		return "FOR_SALE";
	}
	if (lower === "internal_use" || lower === "internal use" || lower === "internal-use" || lower === "internal") {
		return "INTERNAL_USE";
	}
	return "BOTH";
};

const normalizeDigitsToAscii = (value: string) =>
	`${value ?? ""}`
		.replace(/[٠-٩]/g, (digit) => `${digit.charCodeAt(0) - 0x0660}`)
		.replace(/[۰-۹]/g, (digit) => `${digit.charCodeAt(0) - 0x06f0}`);

/* Compact Arabic → Latin map (same transliteration as before) */
const AR_LAT: Record<string, string> = {
	ء: "a",
	آ: "a",
	أ: "a",
	ؤ: "o",
	إ: "e",
	ئ: "i",
	ا: "a",
	ب: "b",
	ة: "a",
	ت: "t",
	ث: "th",
	ج: "j",
	ح: "h",
	خ: "kh",
	د: "d",
	ذ: "z",
	ر: "r",
	ز: "z",
	س: "s",
	ش: "sh",
	ص: "s",
	ض: "d",
	ط: "t",
	ظ: "z",
	ع: "a",
	غ: "gh",
	ف: "f",
	ق: "q",
	ك: "k",
	ل: "l",
	م: "m",
	ن: "n",
	ه: "h",
	و: "o",
	ى: "a",
	ي: "i",
	پ: "p",
	چ: "ch",
	ڤ: "v",
	گ: "g",
};

const SKU_RAND_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const SKU_RAND_LEN = 6;
const SKU_PREFIX_MAX = SKU_MAX_LENGTH - SKU_RAND_LEN - 1; // room for "-" + random

const generateSkuFromName = (value: string) => {
	const normalized = normalizeDigitsToAscii(`${value ?? ""}`.trim())
		.replace(/[ًٌٍَُِّْـ]/g, "")
		.replace(/[\u0600-\u06FF]/g, (c) => AR_LAT[c] ?? " ")
		.normalize("NFKD")
		.replace(/[\u0300-\u036f]/g, "");
	const slug = normalized
		.toUpperCase()
		.replace(/[^A-Z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "")
		.replace(/-{2,}/g, "-");
	if (!slug && !normalized) return "";
	const prefix = (slug || "SKU").slice(0, SKU_PREFIX_MAX).replace(/-+$/, "");
	let rand = "";
	for (let i = 0; i < SKU_RAND_LEN; i++) rand += SKU_RAND_CHARS[Math.floor(Math.random() * SKU_RAND_CHARS.length)];
	return `${prefix}-${rand}`;
};

const WEBCAM_SCANNER_FORMATS = [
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

const WEBCAM_SCANNER_IGNORED_ERRORS = new Set(["NotFoundException", "ChecksumException", "FormatException"]);

const WEBCAM_SCANNER_CONSTRAINTS: MediaStreamConstraints = {
	audio: false,
	video: {
		facingMode: { ideal: "environment" },
		width: { ideal: 1920 },
		height: { ideal: 1080 },
	},
};

const INVENTORY_IMAGE_CAPTURE_CONSTRAINTS: MediaStreamConstraints = {
	audio: false,
	video: {
		facingMode: { ideal: "environment" },
		width: { ideal: 1920 },
		height: { ideal: 1080 },
	},
};

const DEFAULT_INVENTORY_IMAGE_CROP = {
	x: 10,
	y: 10,
	width: 80,
	height: 80,
};

type InventoryImageCrop = typeof DEFAULT_INVENTORY_IMAGE_CROP;
type InventoryCropDragMode = "move" | "resize-se";

type InventoryCropDragState = {
	mode: InventoryCropDragMode;
	startX: number;
	startY: number;
	initialCrop: InventoryImageCrop;
	containerWidth: number;
	containerHeight: number;
};

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

const parsePriceInputValue = (value: string) => {
	const parsed = Number(value);
	return Number.isFinite(parsed) ? parsed : 0;
};

const normalizeInventoryImageCrop = (crop: InventoryImageCrop) => {
	const width = clamp(crop.width, 20, 100);
	const height = clamp(crop.height, 20, 100);
	const x = clamp(crop.x, 0, 100 - width);
	const y = clamp(crop.y, 0, 100 - height);
	return { x, y, width, height };
};

const isValidCustomerPhone = (value: string) => {
	const compact = value.replace(/[^\d+]/g, "");
	return /^[+]?\d{7,15}$/.test(compact);
};

const isValidCustomerEmail = (value: string) => !value.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());

const getDuplicatePhoneFieldError = (message: string, isArabic: boolean) => {
	const match = message.match(/^Phone number "(.+?)" is already used by customer "(.+?)"(?: \(ID:\s*(\d+)\))?\.?$/i);
	if (!match) {
		return "";
	}
	return isArabic
		? `هذا الرقم مسجل بالفعل للعميل ${match[2]}${match[3] ? ` (#${match[3]})` : ""}.`
		: `This phone is already used by ${match[2]}${match[3] ? ` (#${match[3]})` : ""}.`;
};

function AppGlobalModals() {
	const { t, uiLanguage } = useLang();
	const isArabic = uiLanguage === "ar";
	const {
		isCustomerModalOpen,
		setIsCustomerModalOpen,
		isInventoryModalOpen,
		setIsInventoryModalOpen,
		isExpenseModalOpen,
		setIsExpenseModalOpen,
		isDebtModalOpen,
		setIsDebtModalOpen,
		isInvoiceModalOpen,
		setIsInvoiceModalOpen,
		isTechnicianModalOpen,
		setIsTechnicianModalOpen,
		isSupplierModalOpen,
		setIsSupplierModalOpen,
		isSetupWizardOpen,
		setIsSetupWizardOpen,
		isLoading,
		uiTheme,
		setUiTheme,
		setUiLanguage,
	} = useUiStore(
		useShallow((state) => ({
			isCustomerModalOpen: state.isCustomerModalOpen,
			setIsCustomerModalOpen: state.setIsCustomerModalOpen,
			isInventoryModalOpen: state.isInventoryModalOpen,
			setIsInventoryModalOpen: state.setIsInventoryModalOpen,
			isExpenseModalOpen: state.isExpenseModalOpen,
			setIsExpenseModalOpen: state.setIsExpenseModalOpen,
			isDebtModalOpen: state.isDebtModalOpen,
			setIsDebtModalOpen: state.setIsDebtModalOpen,
			isInvoiceModalOpen: state.isInvoiceModalOpen,
			setIsInvoiceModalOpen: state.setIsInvoiceModalOpen,
			isTechnicianModalOpen: state.isTechnicianModalOpen,
			setIsTechnicianModalOpen: state.setIsTechnicianModalOpen,
			isSupplierModalOpen: state.isSupplierModalOpen,
			setIsSupplierModalOpen: state.setIsSupplierModalOpen,
			isSetupWizardOpen: state.isSetupWizardOpen,
			setIsSetupWizardOpen: state.setIsSetupWizardOpen,
			isLoading: state.isLoading,
			uiTheme: state.uiTheme,
			setUiTheme: state.setUiTheme,
			setUiLanguage: state.setUiLanguage,
		})),
	);

	const {
		customerForm,
		setCustomerForm,
		customerErrors,
		setCustomerErrors,
		editingCustomerId,
		setEditingCustomerId,
		inventoryForm,
		setInventoryForm,
		inventoryErrors,
		setInventoryErrors,
		editingInventoryId,
		setEditingInventoryId,
		expenseForm,
		setExpenseForm,
		expenseErrors,
		setExpenseErrors,
		invoiceForm,
		setInvoiceForm,
		editingInvoiceId,
		setEditingInvoiceId,
		supplierForm,
		setSupplierForm,
		editingSupplierId,
		setEditingSupplierId,
		technicianForm,
		setTechnicianForm,
		editingTechnicianId,
		setEditingTechnicianId,
		settingsForm,
		setSettingsForm,
	} = useFormsStore(
		useShallow((state) => ({
			customerForm: state.customerForm,
			setCustomerForm: state.setCustomerForm,
			customerErrors: state.customerErrors,
			setCustomerErrors: state.setCustomerErrors,
			editingCustomerId: state.editingCustomerId,
			setEditingCustomerId: state.setEditingCustomerId,
			inventoryForm: state.inventoryForm,
			setInventoryForm: state.setInventoryForm,
			inventoryErrors: state.inventoryErrors,
			setInventoryErrors: state.setInventoryErrors,
			editingInventoryId: state.editingInventoryId,
			setEditingInventoryId: state.setEditingInventoryId,
			expenseForm: state.expenseForm,
			setExpenseForm: state.setExpenseForm,
			expenseErrors: state.expenseErrors,
			setExpenseErrors: state.setExpenseErrors,
			invoiceForm: state.invoiceForm,
			setInvoiceForm: state.setInvoiceForm,
			editingInvoiceId: state.editingInvoiceId,
			setEditingInvoiceId: state.setEditingInvoiceId,
			supplierForm: state.supplierForm,
			setSupplierForm: state.setSupplierForm,
			editingSupplierId: state.editingSupplierId,
			setEditingSupplierId: state.setEditingSupplierId,
			technicianForm: state.technicianForm,
			setTechnicianForm: state.setTechnicianForm,
			editingTechnicianId: state.editingTechnicianId,
			setEditingTechnicianId: state.setEditingTechnicianId,
			settingsForm: state.settingsForm,
			setSettingsForm: state.setSettingsForm,
		})),
	);

	const { customers, selectedCustomerId, setSelectedCustomerId, setSelectedCustomer } = useCustomerStore(
		useShallow((state) => ({
			customers: state.customers,
			selectedCustomerId: state.selectedCustomerId,
			setSelectedCustomerId: state.setSelectedCustomerId,
			setSelectedCustomer: state.setSelectedCustomer,
		})),
	);

	const { bootstrap, suppliers, sales, selectedInvoiceId, setSelectedInvoiceId } = useOperationsStore(
		useShallow((state) => ({
			bootstrap: state.bootstrap,
			suppliers: state.suppliers,
			sales: state.sales,
			selectedInvoiceId: state.selectedInvoiceId,
			setSelectedInvoiceId: state.setSelectedInvoiceId,
		})),
	);
	const whatsAppEnabled = Boolean(bootstrap?.settings?.whatsappEnabled);

	const {
		cart,
		posPaymentMethod,
		posCustomerId,
		posTaxEnabled,
		posTaxRate,
		cashTendered,
		splitPayments,
		posNotes,
		posDebitEnabled,
		posDebitPaidAmount,
		posDebitDueDate,
		isPosFinalizeModalOpen,
		setIsPosFinalizeModalOpen,
		isPosQuickFinalizeConfirmOpen,
		setIsPosQuickFinalizeConfirmOpen,
		posQuickFinalizePrint,
		setPosQuickFinalizePrint,
		isPosPostSaleModalOpen,
		setIsPosPostSaleModalOpen,
		isPosHoldListModalOpen,
		setIsPosHoldListModalOpen,
		lastPosSale,
		setLastPosSale,
		setPosCustomerId,
		setPosPaymentMethod,
		setPosDiscountMode,
		setPosDiscountValue,
		setPosTaxEnabled,
		setPosTaxRate,
		setCashTendered,
		setSplitPayments,
		setPosNotes,
		setPosDebitEnabled,
		setPosDebitPaidAmount,
		setPosDebitDueDate,
		setCart,
		setPosBarcodeInput,
	} = usePosStore(
		useShallow((state) => ({
			cart: state.cart,
			posPaymentMethod: state.posPaymentMethod,
			posCustomerId: state.posCustomerId,
			posTaxEnabled: state.posTaxEnabled,
			posTaxRate: state.posTaxRate,
			cashTendered: state.cashTendered,
			splitPayments: state.splitPayments,
			posNotes: state.posNotes,
			posDebitEnabled: state.posDebitEnabled,
			posDebitPaidAmount: state.posDebitPaidAmount,
			posDebitDueDate: state.posDebitDueDate,
			isPosFinalizeModalOpen: state.isPosFinalizeModalOpen,
			setIsPosFinalizeModalOpen: state.setIsPosFinalizeModalOpen,
			isPosQuickFinalizeConfirmOpen: state.isPosQuickFinalizeConfirmOpen,
			setIsPosQuickFinalizeConfirmOpen: state.setIsPosQuickFinalizeConfirmOpen,
			posQuickFinalizePrint: state.posQuickFinalizePrint,
			setPosQuickFinalizePrint: state.setPosQuickFinalizePrint,
			isPosPostSaleModalOpen: state.isPosPostSaleModalOpen,
			setIsPosPostSaleModalOpen: state.setIsPosPostSaleModalOpen,
			isPosHoldListModalOpen: state.isPosHoldListModalOpen,
			setIsPosHoldListModalOpen: state.setIsPosHoldListModalOpen,
			lastPosSale: state.lastPosSale,
			setLastPosSale: state.setLastPosSale,
			setPosCustomerId: state.setPosCustomerId,
			setPosPaymentMethod: state.setPosPaymentMethod,
			setPosDiscountMode: state.setPosDiscountMode,
			setPosDiscountValue: state.setPosDiscountValue,
			setPosTaxEnabled: state.setPosTaxEnabled,
			setPosTaxRate: state.setPosTaxRate,
			setCashTendered: state.setCashTendered,
			setSplitPayments: state.setSplitPayments,
			setPosNotes: state.setPosNotes,
			setPosDebitEnabled: state.setPosDebitEnabled,
			setPosDebitPaidAmount: state.setPosDebitPaidAmount,
			setPosDebitDueDate: state.setPosDebitDueDate,
			setCart: state.setCart,
			setPosBarcodeInput: state.setPosBarcodeInput,
		})),
	);

	const {
		runTask,
		api,
		loadCustomers,
		loadInventory,
		refreshLowStock,
		loadInvoices,
		loadInvoiceDetail,
		loadReports,
		loadExpenses,
		loadSettingsLists,
		refreshBootstrap,
		loadSales,
		money,
		toNumber,
		computedDiscount,
		computedTax,
		cartSubtotal,
		cartFinal,
		clearCart,
		quickFinalizeSale,
		isAdmin,
		addToast,
	} = useAppActionsStore(
		useShallow((state) => ({
			runTask: state.actions.runTask,
			api: state.actions.api,
			loadCustomers: state.actions.loadCustomers,
			loadInventory: state.actions.loadInventory,
			refreshLowStock: state.actions.refreshLowStock,
			loadInvoices: state.actions.loadInvoices,
			loadInvoiceDetail: state.actions.loadInvoiceDetail,
			loadReports: state.actions.loadReports,
			loadExpenses: state.actions.loadExpenses,
			loadSettingsLists: state.actions.loadSettingsLists,
			refreshBootstrap: state.actions.refreshBootstrap,
			loadSales: state.actions.loadSales,
			money: state.actions.money,
			toNumber: state.actions.toNumber,
			computedDiscount: state.actions.computedDiscount,
			computedTax: state.actions.computedTax,
			cartSubtotal: state.actions.cartSubtotal,
			cartFinal: state.actions.cartFinal,
			clearCart: state.actions.clearCart,
			quickFinalizeSale: state.actions.quickFinalizeSale,
			isAdmin: state.actions.isAdmin,
			addToast: state.actions.addToast,
		})),
	);

	const { repairs } = useRepairStore(
		useShallow((state) => ({
			repairs: state.repairs,
		})),
	);
	const [parkedSalesRows, setParkedSalesRows] = useState<ParkedSale[]>([]);
	const [isLoadingParkedSales, setIsLoadingParkedSales] = useState(false);
	const [customerLoyaltyPoints, setCustomerLoyaltyPoints] = useState(0);
	const [loyaltyRedeemPoints, setLoyaltyRedeemPoints] = useState("0");
	const [isInventoryScannerOpen, setIsInventoryScannerOpen] = useState(false);
	const [isInventoryQuickCategoryOpen, setIsInventoryQuickCategoryOpen] = useState(false);
	const [inventoryQuickCategoryName, setInventoryQuickCategoryName] = useState("");
	const [isInventoryQuickSupplierOpen, setIsInventoryQuickSupplierOpen] = useState(false);
	const [inventoryQuickSupplier, setInventoryQuickSupplier] = useState({
		name: "",
	});
	const [debtForm, setDebtForm] = useState(INITIAL_DEBT_FORM);
	const [debtErrors, setDebtErrors] = useState<Record<string, string>>({});
	const [isInventorySkuAuto, setIsInventorySkuAuto] = useState(true);
	const [inventoryInitialPrices, setInventoryInitialPrices] = useState<{
		costPrice: number;
		sellPrice: number;
	} | null>(null);
	const [inventoryPriceChangeReason, setInventoryPriceChangeReason] = useState("");
	const [inventoryPriceHistory, setInventoryPriceHistory] = useState<InventoryPriceHistoryEntry[]>([]);
	const [isInventoryPriceHistoryLoading, setIsInventoryPriceHistoryLoading] = useState(false);
	const [isInventoryImageCameraOpen, setIsInventoryImageCameraOpen] = useState(false);
	const [isCapturingInventoryImage, setIsCapturingInventoryImage] = useState(false);
	const [inventoryCapturedImageDataUrl, setInventoryCapturedImageDataUrl] = useState<string | null>(null);
	const [inventoryImageCrop, setInventoryImageCrop] = useState(DEFAULT_INVENTORY_IMAGE_CROP);
	const inventoryScannerVideoRef = useRef<HTMLVideoElement | null>(null);
	const inventoryScannerControlsRef = useRef<IScannerControls | null>(null);
	const inventoryScannerLastCodeRef = useRef("");
	const inventoryScannerStableHitsRef = useRef(0);
	const inventoryScannerLastErrorToastAtRef = useRef(0);
	const inventoryKeyboardScanBufferRef = useRef("");
	const inventoryKeyboardScanStartedAtRef = useRef(0);
	const inventoryKeyboardScanLastKeyAtRef = useRef(0);
	const inventoryKeyboardScanDetectedRef = useRef(false);
	const inventoryImageVideoRef = useRef<HTMLVideoElement | null>(null);
	const inventoryImageStreamRef = useRef<MediaStream | null>(null);
	const inventoryImageCropContainerRef = useRef<HTMLDivElement | null>(null);
	const inventoryCropDragRef = useRef<InventoryCropDragState | null>(null);
	const currentCostPrice = parsePriceInputValue(inventoryForm.costPrice);
	const currentSellPrice = parsePriceInputValue(inventoryForm.sellPrice);
	const currentUnitMargin = currentSellPrice - currentCostPrice;
	const currentMarginRate = currentCostPrice > 0 ? (currentUnitMargin / currentCostPrice) * 100 : null;
	const hasInventoryPriceChanged =
		Boolean(editingInventoryId) &&
		Boolean(inventoryInitialPrices) &&
		(currentCostPrice !== (inventoryInitialPrices?.costPrice ?? currentCostPrice) ||
			currentSellPrice !== (inventoryInitialPrices?.sellPrice ?? currentSellPrice));

	const walkInCustomer = useMemo(
		() => customers?.rows?.find((customer: Customer) => isWalkInCustomer(customer)) || null,
		[customers?.rows],
	);
	const selectedPosCustomer = useMemo(
		() => customers?.rows?.find((customer: Customer) => `${customer.id}` === posCustomerId) || walkInCustomer || null,
		[customers?.rows, posCustomerId, walkInCustomer],
	);
	const quickFinalizePaidNow = useMemo(() => {
		if (posPaymentMethod === "OTHER") {
			return splitPayments.reduce((sum, payment) => sum + Math.max(0, Number(payment.amount || 0)), 0);
		}
		if (posDebitEnabled) {
			return Math.max(0, Number(posDebitPaidAmount || 0));
		}
		if (posPaymentMethod === "CASH" && Number(cashTendered || 0) > 0) {
			return Math.min(Number(cashTendered || 0), cartFinal);
		}
		return cartFinal;
	}, [cartFinal, cashTendered, posDebitEnabled, posDebitPaidAmount, posPaymentMethod, splitPayments]);
	const quickFinalizeDue = useMemo(
		() => Math.max(0, cartFinal - Math.min(quickFinalizePaidNow, cartFinal)),
		[cartFinal, quickFinalizePaidNow],
	);

	useEffect(() => {
		if (hasInventoryPriceChanged) {
			return;
		}
		setInventoryErrors((previous) => {
			if (!previous.priceChangeReason) {
				return previous;
			}
			const nextErrors = { ...previous };
			delete nextErrors.priceChangeReason;
			return nextErrors;
		});
	}, [hasInventoryPriceChanged, setInventoryErrors]);

	const closeInventoryModal = useCallback(() => {
		setIsInventoryScannerOpen(false);
		setIsInventoryQuickCategoryOpen(false);
		setInventoryQuickCategoryName("");
		setIsInventoryQuickSupplierOpen(false);
		setInventoryQuickSupplier({
			name: "",
		});
		setIsInventorySkuAuto(true);
		setInventoryInitialPrices(null);
		setInventoryPriceChangeReason("");
		setInventoryPriceHistory([]);
		setIsInventoryPriceHistoryLoading(false);
		setIsInventoryImageCameraOpen(false);
		setIsCapturingInventoryImage(false);
		setInventoryCapturedImageDataUrl(null);
		setInventoryImageCrop(DEFAULT_INVENTORY_IMAGE_CROP);
		inventoryCropDragRef.current = null;
		inventoryScannerLastCodeRef.current = "";
		inventoryScannerStableHitsRef.current = 0;
		setIsInventoryModalOpen(false);
		setEditingInventoryId(null);
		setInventoryErrors({});
		setInventoryForm({ ...INITIAL_INVENTORY_FORM });
	}, [setIsInventoryModalOpen, setEditingInventoryId, setInventoryErrors, setInventoryForm]);

	const closeCustomerModal = useCallback(() => {
		setIsCustomerModalOpen(false);
		setEditingCustomerId(null);
		setCustomerErrors({});
		setCustomerForm({ ...INITIAL_CUSTOMER_FORM });
	}, [setIsCustomerModalOpen, setEditingCustomerId, setCustomerErrors, setCustomerForm]);

	useEffect(() => {
		if (!isPosHoldListModalOpen) {
			return;
		}
		let active = true;
		setIsLoadingParkedSales(true);
		void api.sales
			.getParked({ page: 1, pageSize: 100 })
			.then((result: ApiListResult<ParkedSale>) => {
				if (!active) {
					return;
				}
				setParkedSalesRows(result.rows || []);
			})
			.catch(() => {
				if (!active) {
					return;
				}
				setParkedSalesRows([]);
			})
			.finally(() => {
				if (!active) {
					return;
				}
				setIsLoadingParkedSales(false);
			});
		return () => {
			active = false;
		};
	}, [api, isPosHoldListModalOpen]);

	useEffect(() => {
		if (!posCustomerId) {
			setCustomerLoyaltyPoints(0);
			setLoyaltyRedeemPoints("0");
			return;
		}
		let active = true;
		void api.sales
			.getLoyalty(Number(posCustomerId))
			.then((payload: { customerId: number; points: number }) => {
				if (!active) {
					return;
				}
				setCustomerLoyaltyPoints(payload.points || 0);
			})
			.catch(() => {
				if (!active) {
					return;
				}
				setCustomerLoyaltyPoints(0);
			});
		return () => {
			active = false;
		};
	}, [api, posCustomerId]);

	useEffect(() => {
		if (!isInvoiceModalOpen || editingInvoiceId) {
			return;
		}
		if (!invoiceForm.repairJobId) {
			return;
		}
		const selectedRepairId = Number(invoiceForm.repairJobId);
		if (!Number.isFinite(selectedRepairId) || selectedRepairId < 1) {
			return;
		}

		let active = true;
		void api.repairs
			.getById(selectedRepairId)
			.then((repair: RepairJob) => {
				if (!active) {
					return;
				}
				if (repair.invoice) {
					addToast("error", t("validation.invoiceAlreadyCreatedForRepair"));
					setInvoiceForm((prev) =>
						`${prev.repairJobId || ""}` === `${selectedRepairId}` ? { ...prev, repairJobId: "" } : prev,
					);
					return;
				}
				const partsCost = toNumber(repair.partsCost, 0);
				const laborCost = toNumber(repair.laborCost, 0);
				const computedSubtotal = Math.max(partsCost + laborCost, 0);
				const fallbackSubtotal = toNumber(repair.finalCost, toNumber(repair.estimatedCost, 0));
				const subtotal = computedSubtotal > 0 ? computedSubtotal : fallbackSubtotal;
				const amountPaid = Math.max(toNumber(repair.deposit, 0), 0);

				setInvoiceForm((prev) => {
					if (`${prev.repairJobId || ""}` !== `${selectedRepairId}`) {
						return prev;
					}
					return {
						...prev,
						customerId: `${repair.customerId || prev.customerId || ""}`,
						subtotal: `${subtotal}`,
						amountPaid: `${amountPaid}`,
					};
				});
			})
			.catch(() => {
				// Keep modal open and let user provide manual values.
			});

		return () => {
			active = false;
		};
	}, [api, editingInvoiceId, invoiceForm.repairJobId, isInvoiceModalOpen, setInvoiceForm, toNumber, addToast, t]);

	useEffect(() => {
		if (!isInventoryModalOpen) {
			inventoryKeyboardScanBufferRef.current = "";
			inventoryKeyboardScanStartedAtRef.current = 0;
			inventoryKeyboardScanLastKeyAtRef.current = 0;
			inventoryKeyboardScanDetectedRef.current = false;
			setIsInventorySkuAuto(true);
			setInventoryInitialPrices(null);
			setInventoryPriceChangeReason("");
			setInventoryPriceHistory([]);
			setIsInventoryPriceHistoryLoading(false);
			setIsInventoryImageCameraOpen(false);
			setInventoryCapturedImageDataUrl(null);
			setInventoryImageCrop(DEFAULT_INVENTORY_IMAGE_CROP);
			return;
		}
		setIsInventorySkuAuto(!editingInventoryId || !inventoryForm.sku.trim());
		setInventoryPriceChangeReason("");
		setInventoryInitialPrices(
			editingInventoryId
				? {
						costPrice: parsePriceInputValue(inventoryForm.costPrice),
						sellPrice: parsePriceInputValue(inventoryForm.sellPrice),
					}
				: null,
		);
	}, [isInventoryModalOpen, editingInventoryId, inventoryForm.costPrice, inventoryForm.sellPrice, inventoryForm.sku]);

	const applyScannedInventoryBarcode = useCallback(
		(scannedCode: string) => {
			const normalizedCode = normalizeBarcodeCode(scannedCode);
			if (!normalizedCode) {
				return;
			}
			setInventoryForm((prev) => ({ ...prev, barcode: normalizedCode }));
			setInventoryErrors((prev) => {
				if (!prev.barcode) {
					return prev;
				}
				const next = { ...prev };
				delete next.barcode;
				return next;
			});
			addToast("success", t("sales.barcodeScanned"));
		},
		[addToast, setInventoryErrors, setInventoryForm, t],
	);

	useEffect(() => {
		if (!isInventoryModalOpen || editingInventoryId || isInventoryScannerOpen) {
			inventoryKeyboardScanBufferRef.current = "";
			inventoryKeyboardScanStartedAtRef.current = 0;
			inventoryKeyboardScanLastKeyAtRef.current = 0;
			inventoryKeyboardScanDetectedRef.current = false;
			return;
		}

		const resetInventoryKeyboardScanner = () => {
			inventoryKeyboardScanBufferRef.current = "";
			inventoryKeyboardScanStartedAtRef.current = 0;
			inventoryKeyboardScanLastKeyAtRef.current = 0;
			inventoryKeyboardScanDetectedRef.current = false;
		};

		const onInventoryModalScannerKeyDown = (event: KeyboardEvent) => {
			if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey) {
				return;
			}
			const target = event.target as HTMLElement | null;
			const isBarcodeField =
				target instanceof HTMLInputElement && target.getAttribute("aria-label") === t("inventory.barcodeOptional");
			const isEditableTarget =
				target instanceof HTMLInputElement ||
				target instanceof HTMLTextAreaElement ||
				target instanceof HTMLSelectElement ||
				Boolean(target?.isContentEditable);
			const now = Date.now();

			if (
				inventoryKeyboardScanLastKeyAtRef.current > 0 &&
				now - inventoryKeyboardScanLastKeyAtRef.current > BARCODE_SCANNER_MAX_KEY_GAP_MS
			) {
				resetInventoryKeyboardScanner();
			}

			if (event.key === "Enter") {
				const scanValue = inventoryKeyboardScanBufferRef.current.trim();
				const startedAt = inventoryKeyboardScanStartedAtRef.current || now;
				const totalDuration = now - startedAt;
				const shouldApplyScan =
					scanValue.length >= BARCODE_SCANNER_MIN_LENGTH &&
					totalDuration <= BARCODE_SCANNER_MAX_TOTAL_MS &&
					(inventoryKeyboardScanDetectedRef.current || !isEditableTarget);
				resetInventoryKeyboardScanner();
				if (!shouldApplyScan) {
					return;
				}
				event.preventDefault();
				event.stopPropagation();
				applyScannedInventoryBarcode(scanValue);
				return;
			}

			if (event.key === "Tab" || event.key === "Escape") {
				resetInventoryKeyboardScanner();
				return;
			}

			if (event.key.length !== 1) {
				return;
			}

			if (!inventoryKeyboardScanStartedAtRef.current) {
				inventoryKeyboardScanStartedAtRef.current = now;
			}

			const previousKeyAt = inventoryKeyboardScanLastKeyAtRef.current;
			inventoryKeyboardScanLastKeyAtRef.current = now;
			inventoryKeyboardScanBufferRef.current += event.key;

			if (previousKeyAt > 0 && now - previousKeyAt <= BARCODE_SCANNER_MAX_KEY_GAP_MS) {
				inventoryKeyboardScanDetectedRef.current = true;
			}

			if (inventoryKeyboardScanDetectedRef.current && !isBarcodeField) {
				event.preventDefault();
				event.stopPropagation();
			}
		};

		window.addEventListener("keydown", onInventoryModalScannerKeyDown, true);
		return () => {
			window.removeEventListener("keydown", onInventoryModalScannerKeyDown, true);
			resetInventoryKeyboardScanner();
		};
	}, [applyScannedInventoryBarcode, editingInventoryId, isInventoryModalOpen, isInventoryScannerOpen, t]);

	useEffect(() => {
		if (!isInventoryModalOpen || !editingInventoryId) {
			setInventoryPriceHistory([]);
			setIsInventoryPriceHistoryLoading(false);
			return;
		}
		let active = true;
		setIsInventoryPriceHistoryLoading(true);
		void api.inventory
			.getPriceHistory(editingInventoryId, { limit: 20 })
			.then((rows: InventoryPriceHistoryEntry[]) => {
				if (!active) {
					return;
				}
				setInventoryPriceHistory(Array.isArray(rows) ? rows : []);
			})
			.catch(() => {
				if (!active) {
					return;
				}
				setInventoryPriceHistory([]);
			})
			.finally(() => {
				if (!active) {
					return;
				}
				setIsInventoryPriceHistoryLoading(false);
			});
		return () => {
			active = false;
		};
	}, [api, editingInventoryId, isInventoryModalOpen]);

	useEffect(() => {
		if (!isInventoryScannerOpen) {
			inventoryScannerControlsRef.current?.stop();
			inventoryScannerControlsRef.current = null;
			inventoryScannerLastCodeRef.current = "";
			inventoryScannerStableHitsRef.current = 0;
			return;
		}
		const videoElement = inventoryScannerVideoRef.current;
		if (!videoElement) {
			return;
		}
		let active = true;
		const hints = new Map<DecodeHintType, unknown>();
		hints.set(DecodeHintType.POSSIBLE_FORMATS, WEBCAM_SCANNER_FORMATS);
		const reader = new BrowserMultiFormatReader(hints, {
			delayBetweenScanAttempts: 30,
			delayBetweenScanSuccess: 120,
		});
		void reader
			.decodeFromConstraints(WEBCAM_SCANNER_CONSTRAINTS, videoElement, (result, error) => {
				if (!active) {
					return;
				}
				if (result) {
					const scannedCode = `${result.getText() || ""}`.trim();
					if (scannedCode) {
						if (scannedCode === inventoryScannerLastCodeRef.current) {
							inventoryScannerStableHitsRef.current += 1;
						} else {
							inventoryScannerLastCodeRef.current = scannedCode;
							inventoryScannerStableHitsRef.current = 1;
						}
						if (inventoryScannerStableHitsRef.current < 2) {
							return;
						}
						applyScannedInventoryBarcode(scannedCode);
					}
					setIsInventoryScannerOpen(false);
					return;
				}
				if (error && !WEBCAM_SCANNER_IGNORED_ERRORS.has(error.name)) {
					const now = Date.now();
					if (now - inventoryScannerLastErrorToastAtRef.current > 2500) {
						inventoryScannerLastErrorToastAtRef.current = now;
						addToast("error", t("sales.cameraScanFailed"));
					}
				}
			})
			.then((controls) => {
				if (!active) {
					controls.stop();
					return;
				}
				inventoryScannerControlsRef.current = controls;
			})
			.catch(() => {
				if (!active) {
					return;
				}
				addToast("error", t("sales.unableToStartCameraScanner"));
				setIsInventoryScannerOpen(false);
			});

		return () => {
			active = false;
			inventoryScannerControlsRef.current?.stop();
			inventoryScannerControlsRef.current = null;
			inventoryScannerLastCodeRef.current = "";
			inventoryScannerStableHitsRef.current = 0;
		};
	}, [applyScannedInventoryBarcode, addToast, isInventoryScannerOpen, t]);

	useEffect(() => {
		const stopStream = () => {
			const activeStream = inventoryImageStreamRef.current;
			if (activeStream) {
				for (const track of activeStream.getTracks()) {
					track.stop();
				}
			}
			inventoryImageStreamRef.current = null;
			const videoElement = inventoryImageVideoRef.current;
			if (videoElement?.srcObject) {
				videoElement.srcObject = null;
			}
		};

		if (!isInventoryImageCameraOpen) {
			inventoryCropDragRef.current = null;
			stopStream();
			return;
		}

		if (!navigator.mediaDevices?.getUserMedia) {
			addToast("error", t("inventory.cameraNotAvailableOnDevice"));
			setIsInventoryImageCameraOpen(false);
			return;
		}

		let active = true;
		void navigator.mediaDevices
			.getUserMedia(INVENTORY_IMAGE_CAPTURE_CONSTRAINTS)
			.then((stream) => {
				if (!active) {
					for (const track of stream.getTracks()) {
						track.stop();
					}
					return;
				}
				inventoryImageStreamRef.current = stream;
				const videoElement = inventoryImageVideoRef.current;
				if (!videoElement) {
					return;
				}
				videoElement.srcObject = stream;
				void videoElement.play().catch(() => {});
			})
			.catch(() => {
				if (!active) {
					return;
				}
				addToast("error", t("inventory.unableToOpenWebcamForProductImage"));
				setIsInventoryImageCameraOpen(false);
			});

		return () => {
			active = false;
			stopStream();
		};
	}, [addToast, isInventoryImageCameraOpen, t]);

	useEffect(() => {
		const endDrag = () => {
			inventoryCropDragRef.current = null;
		};

		const onPointerMove = (event: PointerEvent) => {
			const dragState = inventoryCropDragRef.current;
			if (!dragState) {
				return;
			}
			if (dragState.containerWidth <= 0 || dragState.containerHeight <= 0) {
				return;
			}

			const deltaXPercent = ((event.clientX - dragState.startX) / dragState.containerWidth) * 100;
			const deltaYPercent = ((event.clientY - dragState.startY) / dragState.containerHeight) * 100;
			const startCrop = dragState.initialCrop;

			if (dragState.mode === "move") {
				setInventoryImageCrop(
					normalizeInventoryImageCrop({
						x: startCrop.x + deltaXPercent,
						y: startCrop.y + deltaYPercent,
						width: startCrop.width,
						height: startCrop.height,
					}),
				);
				return;
			}

			setInventoryImageCrop(
				normalizeInventoryImageCrop({
					x: startCrop.x,
					y: startCrop.y,
					width: startCrop.width + deltaXPercent,
					height: startCrop.height + deltaYPercent,
				}),
			);
		};

		window.addEventListener("pointermove", onPointerMove);
		window.addEventListener("pointerup", endDrag);
		window.addEventListener("pointercancel", endDrag);

		return () => {
			window.removeEventListener("pointermove", onPointerMove);
			window.removeEventListener("pointerup", endDrag);
			window.removeEventListener("pointercancel", endDrag);
		};
	}, []);

	const closeInvoiceModal = useCallback(() => {
		setIsInvoiceModalOpen(false);
		setEditingInvoiceId(null);
		setInvoiceForm({ ...INITIAL_INVOICE_FORM });
	}, [setIsInvoiceModalOpen, setEditingInvoiceId, setInvoiceForm]);

	const closeDebtModal = useCallback(() => {
		setIsDebtModalOpen(false);
		setDebtErrors({});
		setDebtForm({ ...INITIAL_DEBT_FORM });
	}, [setIsDebtModalOpen]);

	const submitDebtForm = useCallback(() => {
		const nextErrors: Record<string, string> = {};
		if (!debtForm.title.trim()) {
			nextErrors.title = uiLanguage === "ar" ? "عنوان الدين مطلوب." : "Debt title is required.";
		}
		if (!debtForm.personName.trim()) {
			nextErrors.personName = uiLanguage === "ar" ? "اسم الشخص مطلوب." : "Person name is required.";
		}
		if (toNumber(debtForm.totalAmount, 0) <= 0) {
			nextErrors.totalAmount =
				uiLanguage === "ar" ? "المبلغ يجب أن يكون أكبر من صفر." : "Amount must be greater than zero.";
		}
		if (!debtForm.createdAt) {
			nextErrors.createdAt = uiLanguage === "ar" ? "تاريخ الإنشاء مطلوب." : "Created date is required.";
		}
		if (!debtForm.dueDate) {
			nextErrors.dueDate = uiLanguage === "ar" ? "تاريخ الاستحقاق مطلوب." : "Due date is required.";
		}
		setDebtErrors(nextErrors);
		if (Object.keys(nextErrors).length > 0) {
			return;
		}
		void runTask(
			async () => {
				await api.debts.create({
					title: debtForm.title.trim(),
					personName: debtForm.personName.trim(),
					debtType: debtForm.debtType,
					totalAmount: toNumber(debtForm.totalAmount, 0),
					createdAt: `${debtForm.createdAt}T00:00:00`,
					dueDate: `${debtForm.dueDate}T00:00:00`,
					notes: debtForm.notes.trim() || null,
				});
				closeDebtModal();
				await refreshBootstrap();
			},
			uiLanguage === "ar" ? "تم إنشاء الدين بنجاح." : "Debt created successfully.",
		);
	}, [api, closeDebtModal, debtForm, refreshBootstrap, runTask, toNumber, uiLanguage]);

	const submitCustomerForm = useCallback(() => {
		const errors: Record<string, string> = {};
		if (!customerForm.name.trim()) {
			errors.name = isArabic ? "اسم العميل مطلوب." : t("validation.nameRequired");
		}
		if (!customerForm.phone.trim()) {
			errors.phone = isArabic ? "رقم الهاتف مطلوب." : t("validation.phoneRequired");
		} else if (!isValidCustomerPhone(customerForm.phone)) {
			errors.phone = isArabic
				? "رقم الهاتف غير صحيح. استخدم 7 إلى 15 رقماً."
				: "Phone number is invalid. Use 7 to 15 digits.";
		}
		if (customerForm.whatsappNumber.trim() && !isValidCustomerPhone(customerForm.whatsappNumber)) {
			errors.whatsappNumber = isArabic ? "رقم واتساب غير صحيح." : "WhatsApp number is invalid.";
		}
		if (!isValidCustomerEmail(customerForm.email)) {
			errors.email = isArabic ? "البريد الإلكتروني غير صحيح." : "Email address is invalid.";
		}
		setCustomerErrors(errors);
		if (Object.keys(errors).length > 0) {
			return;
		}

		void runTask(
			async () => {
				const payload = {
					name: customerForm.name.trim(),
					phone: customerForm.phone.trim(),
					whatsappOptIn: Boolean(customerForm.whatsappOptIn),
					whatsappNumber: customerForm.whatsappNumber.trim(),
					email: customerForm.email.trim(),
					address: customerForm.address.trim(),
				};
				try {
					if (editingCustomerId) {
						await api.customers.update(editingCustomerId, payload);
						await loadCustomers();
						if (selectedCustomerId === editingCustomerId) {
							const detail = await api.customers.getById(editingCustomerId);
							setSelectedCustomer(detail);
						}
					} else {
						const created = await api.customers.create(payload);
						setSelectedCustomerId(created.id);
						setPosCustomerId(`${created.id}`);
						const detail = await api.customers.getById(created.id);
						setSelectedCustomer(detail);
						await loadCustomers();
					}
				} catch (error) {
					if (error instanceof Error) {
						const duplicatePhoneError = getDuplicatePhoneFieldError(error.message, isArabic);
						if (duplicatePhoneError) {
							setCustomerErrors((prev) => ({
								...prev,
								phone: duplicatePhoneError,
							}));
						}
					}
					throw error;
				}
				closeCustomerModal();
			},
			editingCustomerId ? t("customers.customerUpdated") : t("customers.customerCreated"),
		);
	}, [
		customerForm,
		editingCustomerId,
		isArabic,
		selectedCustomerId,
		t,
		setCustomerErrors,
		runTask,
		api,
		loadCustomers,
		setSelectedCustomerId,
		setPosCustomerId,
		setSelectedCustomer,
		closeCustomerModal,
	]);

	const pickInventoryImage = useCallback(() => {
		void runTask(async () => {
			const result = await api.inventory.pickImage();
			if (!result || result.cancelled || !result.path) {
				return { cancelled: true };
			}
			setInventoryForm((prev) => ({ ...prev, imagePath: result.path || "" }));
			setInventoryCapturedImageDataUrl(null);
			return result;
		});
	}, [runTask, api, setInventoryForm]);

	const beginInventoryCropDrag = useCallback(
		(mode: InventoryCropDragMode, clientX: number, clientY: number) => {
			const containerElement = inventoryImageCropContainerRef.current;
			if (!containerElement) {
				return;
			}
			const bounds = containerElement.getBoundingClientRect();
			if (bounds.width <= 0 || bounds.height <= 0) {
				return;
			}
			inventoryCropDragRef.current = {
				mode,
				startX: clientX,
				startY: clientY,
				initialCrop: { ...inventoryImageCrop },
				containerWidth: bounds.width,
				containerHeight: bounds.height,
			};
		},
		[inventoryImageCrop],
	);

	const captureInventoryImage = useCallback(() => {
		const videoElement = inventoryImageVideoRef.current;
		if (!videoElement || videoElement.readyState < 2) {
			addToast("error", t("inventory.cameraPreviewNotReady"));
			return;
		}
		const width = videoElement.videoWidth || 1280;
		const height = videoElement.videoHeight || 720;
		const crop = normalizeInventoryImageCrop(inventoryImageCrop);
		const sourceX = Math.round((crop.x / 100) * width);
		const sourceY = Math.round((crop.y / 100) * height);
		const sourceWidth = Math.max(1, Math.round((crop.width / 100) * width));
		const sourceHeight = Math.max(1, Math.round((crop.height / 100) * height));
		const captureCanvas = document.createElement("canvas");
		captureCanvas.width = sourceWidth;
		captureCanvas.height = sourceHeight;
		const context = captureCanvas.getContext("2d");
		if (!context) {
			addToast("error", t("inventory.unableToCaptureImageFromWebcam"));
			return;
		}
		context.drawImage(videoElement, sourceX, sourceY, sourceWidth, sourceHeight, 0, 0, sourceWidth, sourceHeight);
		const capturedDataUrl = captureCanvas.toDataURL("image/jpeg", 0.92);
		inventoryCropDragRef.current = null;
		setInventoryCapturedImageDataUrl(capturedDataUrl);
		setIsInventoryImageCameraOpen(false);
	}, [addToast, inventoryImageCrop, t]);

	const saveCapturedInventoryImage = useCallback(() => {
		if (!inventoryCapturedImageDataUrl) {
			addToast("error", t("inventory.captureImageFirst"));
			return;
		}
		setIsCapturingInventoryImage(true);
		void runTask(async () => {
			const result = await api.inventory.saveCapturedImage(inventoryCapturedImageDataUrl);
			if (!result || result.cancelled || !result.path) {
				return;
			}
			setInventoryForm((prev) => ({ ...prev, imagePath: result.path || "" }));
			setInventoryCapturedImageDataUrl(null);
		}, t("inventory.productImageCaptured")).finally(() => {
			setIsCapturingInventoryImage(false);
		});
	}, [addToast, api, inventoryCapturedImageDataUrl, runTask, setInventoryForm, t]);

	const retakeCapturedInventoryImage = useCallback(() => {
		setInventoryCapturedImageDataUrl(null);
		setIsInventoryImageCameraOpen(true);
	}, []);

	const submitInventoryForm = useCallback(() => {
		const errors: Record<string, string> = {};
		const resolvedSku =
			inventoryForm.sku.trim() || (!editingInventoryId ? generateSkuFromName(inventoryForm.name) : "");
		if (!resolvedSku) {
			errors.sku = t("validation.skuRequired");
		}
		if (!inventoryForm.name.trim()) {
			errors.name = t("validation.nameRequired");
		}
		const quantity = Number(inventoryForm.quantity);
		const minQuantity = Number(inventoryForm.minQuantity);
		const costPrice = parsePriceInputValue(inventoryForm.costPrice);
		const sellPrice = parsePriceInputValue(inventoryForm.sellPrice);
		const hasPriceChanged =
			Boolean(editingInventoryId) &&
			Boolean(inventoryInitialPrices) &&
			(costPrice !== (inventoryInitialPrices?.costPrice ?? costPrice) ||
				sellPrice !== (inventoryInitialPrices?.sellPrice ?? sellPrice));
		const priceChangeReason = inventoryPriceChangeReason.trim() || DEFAULT_INVENTORY_PRICE_CHANGE_REASON;
		if (!Number.isInteger(quantity) || quantity < 0) {
			errors.quantity = t("validation.quantityWholeNumberZeroOrGreater");
		}
		if (!Number.isInteger(minQuantity) || minQuantity < 1) {
			errors.minQuantity = t("validation.minQuantityWholeNumberAtLeastOne");
		}
		setInventoryErrors(errors);
		if (Object.keys(errors).length > 0) {
			return;
		}

		void runTask(
			async () => {
				const categories = [
					...new Set(
						[...(Array.isArray(inventoryForm.categories) ? inventoryForm.categories : []), inventoryForm.category]
							.map((value) => `${value ?? ""}`.trim())
							.filter(Boolean),
					),
				];
				const payload = {
					...inventoryForm,
					sku: resolvedSku,
					type: normalizeInventoryType(`${inventoryForm.type ?? ""}`),
					barcode: normalizeBarcodeCode(inventoryForm.barcode) || null,
					name: inventoryForm.name.trim(),
					imagePath: inventoryForm.imagePath.trim() || null,
					category: categories[0] || "",
					categories,
					brand: inventoryForm.brand.trim(),
					model: inventoryForm.model.trim(),
					quantity,
					minQuantity,
					costPrice,
					sellPrice,
					supplierId: inventoryForm.supplierId ? Number(inventoryForm.supplierId) : null,
					...(editingInventoryId && hasPriceChanged ? { priceChangeReason } : {}),
				};
				if (editingInventoryId) {
					await api.inventory.update(editingInventoryId, payload);
				} else {
					await api.inventory.create(payload);
				}
				closeInventoryModal();
				await Promise.all([loadInventory(), refreshLowStock(), refreshBootstrap(), loadReports(true)]);
			},
			editingInventoryId ? t("inventory.inventoryItemUpdated") : t("inventory.inventoryItemCreated"),
		);
	}, [
		inventoryForm,
		editingInventoryId,
		inventoryInitialPrices,
		inventoryPriceChangeReason,
		t,
		setInventoryErrors,
		runTask,
		api,
		closeInventoryModal,
		loadInventory,
		refreshLowStock,
		refreshBootstrap,
		loadReports,
	]);

	const createInventoryQuickCategory = useCallback(() => {
		void runTask(
			async () => {
				const name = inventoryQuickCategoryName.trim();
				if (!name) {
					throw new Error("settings.categoryNameRequired");
				}
				const category = await api.inventory.categories.create({ name });
				await refreshBootstrap();
				const categoryName = category?.name || name;
				setInventoryForm((prev) => {
					const nextCategories = [
						...new Set([...(Array.isArray(prev.categories) ? prev.categories : []), categoryName].filter(Boolean)),
					] as InventoryCategory[];
					return {
						...prev,
						category: (nextCategories[0] || "") as InventoryCategory,
						categories: nextCategories,
					};
				});
				setInventoryQuickCategoryName("");
				setIsInventoryQuickCategoryOpen(false);
			},
			isArabic ? "تم إنشاء الفئة." : "Category created.",
		);
	}, [api, inventoryQuickCategoryName, isArabic, refreshBootstrap, runTask, setInventoryForm]);

	const createInventoryQuickSupplier = useCallback(() => {
		void runTask(
			async () => {
				const supplier = (await api.suppliers.create({
					name: inventoryQuickSupplier.name.trim(),
				})) as Supplier;
				await loadSettingsLists();
				setInventoryForm((prev) => ({
					...prev,
					supplierId: `${supplier.id}`,
				}));
				setInventoryQuickSupplier({
					name: "",
				});
				setIsInventoryQuickSupplierOpen(false);
			},
			isArabic ? "تم إنشاء المورد." : "Supplier created.",
		);
	}, [api, inventoryQuickSupplier, isArabic, loadSettingsLists, runTask, setInventoryForm]);

	const submitExpenseForm = useCallback(() => {
		const errors: Record<string, string> = {};
		if (!expenseForm.description.trim()) {
			errors.description = t("validation.descriptionRequired");
		}
		if (Number(expenseForm.amount) <= 0) {
			errors.amount = t("expenses.validationValidAmount");
		}
		if (!expenseForm.category) {
			errors.category = t("expenses.validationCategoryRequired");
		}
		setExpenseErrors(errors);
		if (Object.keys(errors).length > 0) {
			return;
		}
		const availableExpenseCategories = bootstrap?.enums.expenseCategory || [];
		const selectedCategory = availableExpenseCategories.includes(expenseForm.category)
			? expenseForm.category
			: availableExpenseCategories[0] || expenseForm.category || "OTHER";

		void runTask(async () => {
			await api.expenses.create({
				...expenseForm,
				category: selectedCategory,
				amount: Number(expenseForm.amount),
				paidAt: expenseForm.paidAt || getCurrentDateTimeLocalValue(),
				receiptPath: expenseForm.receiptPath?.trim() || null,
			});
			setExpenseForm({
				...INITIAL_EXPENSE_FORM,
				category: availableExpenseCategories[0] || "OTHER",
			});
			setIsExpenseModalOpen(false);
			await loadExpenses();
			await refreshBootstrap();
		}, t("expenses.expenseSaved"));
	}, [
		expenseForm,
		t,
		setExpenseErrors,
		runTask,
		api,
		setExpenseForm,
		setIsExpenseModalOpen,
		loadExpenses,
		refreshBootstrap,
		bootstrap,
	]);

	const submitInvoiceForm = useCallback(() => {
		const selectedRepair = invoiceForm.repairJobId
			? repairs.rows.find((repair) => `${repair.id}` === `${invoiceForm.repairJobId}`)
			: null;
		if (!editingInvoiceId && selectedRepair?.invoice) {
			addToast("error", t("validation.invoiceAlreadyCreatedForRepair"));
			return;
		}
		void runTask(
			async () => {
				const payload = {
					customerId: invoiceForm.customerId ? Number(invoiceForm.customerId) : undefined,
					repairJobId: invoiceForm.repairJobId ? Number(invoiceForm.repairJobId) : null,
					saleId: invoiceForm.saleId ? Number(invoiceForm.saleId) : null,
					subtotal: `${invoiceForm.subtotal ?? ""}`.trim() === "" ? undefined : Number(invoiceForm.subtotal),
					taxRate: Number(invoiceForm.taxRate),
					discountAmount: Number(invoiceForm.discountAmount),
					amountPaid: Number(invoiceForm.amountPaid),
					dueDate: invoiceForm.dueDate || null,
					notes: invoiceForm.notes,
					...(invoiceForm.status && isInvoiceStatus(invoiceForm.status) ? { status: invoiceForm.status } : {}),
				};
				if (editingInvoiceId) {
					await api.invoices.update(editingInvoiceId, payload);
					await Promise.all([
						loadInvoices(),
						selectedInvoiceId === editingInvoiceId ? loadInvoiceDetail(editingInvoiceId) : Promise.resolve(),
						refreshBootstrap(),
						loadReports(),
					]);
				} else {
					const created = await api.invoices.create(payload);
					setSelectedInvoiceId(created.id);
					await Promise.all([loadInvoices(), loadInvoiceDetail(created.id), refreshBootstrap(), loadReports()]);
				}
				closeInvoiceModal();
			},
			editingInvoiceId ? t("invoices.invoiceUpdated") : t("invoices.invoiceCreated"),
		);
	}, [
		runTask,
		invoiceForm,
		editingInvoiceId,
		t,
		api,
		loadInvoices,
		selectedInvoiceId,
		loadInvoiceDetail,
		loadReports,
		refreshBootstrap,
		setSelectedInvoiceId,
		closeInvoiceModal,
		repairs.rows,
		addToast,
	]);

	const saveTechnician = useCallback(() => {
		if (editingTechnicianId) {
			void runTask(async () => {
				await api.technicians.update(editingTechnicianId, technicianForm);
				setTechnicianForm({ ...INITIAL_TECHNICIAN_FORM });
				setEditingTechnicianId(null);
				setIsTechnicianModalOpen(false);
				await loadSettingsLists();
			}, t("settings.technicianUpdated"));
		} else {
			void runTask(async () => {
				await api.technicians.create(technicianForm);
				setTechnicianForm({ ...INITIAL_TECHNICIAN_FORM });
				setIsTechnicianModalOpen(false);
				await loadSettingsLists();
			}, t("settings.technicianCreated"));
		}
	}, [
		runTask,
		api,
		technicianForm,
		editingTechnicianId,
		t,
		setTechnicianForm,
		setEditingTechnicianId,
		setIsTechnicianModalOpen,
		loadSettingsLists,
	]);

	const saveSupplier = useCallback(() => {
		if (editingSupplierId) {
			void runTask(async () => {
				await api.suppliers.update(editingSupplierId, supplierForm);
				setSupplierForm({ ...INITIAL_SUPPLIER_FORM });
				setEditingSupplierId(null);
				setIsSupplierModalOpen(false);
				await loadSettingsLists();
			}, t("settings.supplierUpdated"));
		} else {
			void runTask(async () => {
				await api.suppliers.create(supplierForm);
				setSupplierForm({ ...INITIAL_SUPPLIER_FORM });
				setIsSupplierModalOpen(false);
				await loadSettingsLists();
			}, t("settings.supplierCreated"));
		}
	}, [
		runTask,
		api,
		supplierForm,
		editingSupplierId,
		t,
		setSupplierForm,
		setEditingSupplierId,
		setIsSupplierModalOpen,
		loadSettingsLists,
	]);

	const completeSetupWizard = useCallback(() => {
		if (!isAdmin) {
			addToast("error", t("settings.onlyAdminCanCompleteSetup"));
			return;
		}
		if (!settingsForm.shopName.trim() || !settingsForm.phone.trim()) {
			addToast("error", t("validation.shopNameAndPhoneRequired"));
			return;
		}
		void runTask(async () => {
			await api.settings.update({
				...settingsForm,
				defaultTaxRate: Number(settingsForm.defaultTaxRate),
				firstLaunchCompleted: true,
			});
			setIsSetupWizardOpen(false);
			await refreshBootstrap();
		}, t("settings.setupComplete"));
	}, [isAdmin, addToast, t, runTask, api, settingsForm, setIsSetupWizardOpen, refreshBootstrap]);

	const confirmFinalizeSale = useCallback(() => {
		if (posDebitEnabled) {
			const customerPhone = `${selectedPosCustomer?.phone || ""}`.trim();
			if (!posCustomerId || !customerPhone || customerPhone.toUpperCase() === "WALK-IN") {
				addToast(
					"error",
					isArabic
						? "البيع الآجل يتطلب اختيار عميل مسجل برقم هاتف."
						: "Credit sale requires a saved customer with a phone number.",
				);
				return;
			}
		}
		void runTask(async () => {
			const redeemPoints = Math.max(0, Math.floor(Number(loyaltyRedeemPoints || 0)));
			const validRedeemPoints = Math.min(redeemPoints, customerLoyaltyPoints);
			const debitPaidAmount = Math.max(0, Number(posDebitEnabled ? posDebitPaidAmount || 0 : cartFinal));
			const maxPayableNow = Math.max(0, cartFinal);
			const normalizedPayments =
				posPaymentMethod === "OTHER"
					? splitPayments
							.map((payment) => ({
								method: payment.method,
								amount: Math.max(0, Number(payment.amount || 0)),
								reference: payment.reference || null,
							}))
							.filter((payment) => payment.amount > 0)
					: [
							{
								method: posPaymentMethod,
								amount:
									!posDebitEnabled && posPaymentMethod === "CASH" && Number(cashTendered) > 0
										? Math.min(Number(cashTendered), maxPayableNow)
										: Math.min(debitPaidAmount, maxPayableNow),
								reference: null,
							},
						];
			const createdSale = await api.sales.create({
				customerId: posCustomerId ? Number(posCustomerId) : null,
				paymentMethod: posPaymentMethod,
				payments: normalizedPayments,
				taxEnabled: posTaxEnabled,
				taxRate: Number(posTaxRate || 0),
				discountAmount: computedDiscount,
				loyaltyRedeemedPoints: validRedeemPoints,
				debitEnabled: Boolean(posDebitEnabled),
				debitDueDate: posDebitEnabled ? posDebitDueDate || getDefaultDebitDueDate() : null,
				notes: posNotes,
				items: cart.map((item) => ({
					inventoryItemId: item.inventoryItemId,
					quantity: item.quantity,
					unitPrice: item.unitPrice,
				})),
			});
			setIsPosFinalizeModalOpen(false);

			if (!createdSale) {
				return;
			}

			setLastPosSale({
				saleId: createdSale.id,
				saleNumber: createdSale.saleNumber,
				invoiceId: createdSale.invoice?.id || null,
			});
			usePosStore.getState().triggerPosProductsRefresh();
			setIsPosPostSaleModalOpen(true);
			clearCart(false);
			setPosBarcodeInput("");
			setSplitPayments([]);
			setCashTendered("");
			setPosDebitEnabled(false);
			setPosDebitPaidAmount("");
			setPosDebitDueDate("");
			setLoyaltyRedeemPoints("0");
			await Promise.all([loadSales(), loadInventory(500), loadInvoices(), refreshBootstrap(), refreshLowStock()]);
		}, t("sales.saleFinalized"));
	}, [
		addToast,
		runTask,
		t,
		api,
		isArabic,
		posCustomerId,
		posPaymentMethod,
		computedDiscount,
		posTaxEnabled,
		posTaxRate,
		posNotes,
		cart,
		cashTendered,
		splitPayments,
		posDebitEnabled,
		posDebitPaidAmount,
		posDebitDueDate,
		selectedPosCustomer,
		customerLoyaltyPoints,
		loyaltyRedeemPoints,
		cartFinal,
		setIsPosFinalizeModalOpen,
		setLastPosSale,
		setIsPosPostSaleModalOpen,
		clearCart,
		setPosBarcodeInput,
		setSplitPayments,
		setCashTendered,
		setPosDebitEnabled,
		setPosDebitPaidAmount,
		setPosDebitDueDate,
		loadSales,
		loadInventory,
		loadInvoices,
		refreshBootstrap,
		refreshLowStock,
	]);

	const printLastSaleReceipt = useCallback(() => {
		const invoiceId = lastPosSale?.invoiceId;
		if (invoiceId == null) {
			addToast("error", t("sales.noSaleFoundForReceipt"));
			return;
		}
		void runTask(async () => {
			return api.invoices.print(invoiceId, uiLanguage);
		}, t("sales.receiptSentToPrinter"));
	}, [lastPosSale, addToast, runTask, api, t, uiLanguage]);

	const resumeHeldSale = useCallback(
		(parkedSale: ParkedSale) => {
			const paymentDraft = parseParkedSalePaymentDraft(parkedSale.paymentDraft);
			setCart((parkedSale.cart || []) as CartItem[]);
			setPosCustomerId(
				parkedSale.customerId ? `${parkedSale.customerId}` : walkInCustomer?.id ? `${walkInCustomer.id}` : "",
			);
			setPosDiscountMode(parkedSale.discountMode === "percent" ? "percent" : "fixed");
			setPosDiscountValue(`${parkedSale.discountValue ?? 0}`);
			setPosNotes(parkedSale.notes || "");
			if (paymentDraft.method) {
				setPosPaymentMethod(paymentDraft.method);
			}
			if (paymentDraft.taxEnabled !== undefined) {
				setPosTaxEnabled(Boolean(paymentDraft.taxEnabled));
			}
			if (paymentDraft.taxRate !== undefined) {
				setPosTaxRate(`${paymentDraft.taxRate}`);
			}
			setSplitPayments(paymentDraft.split || []);
			setCashTendered(paymentDraft.cashTendered !== undefined ? `${paymentDraft.cashTendered}` : "");
			setIsPosHoldListModalOpen(false);
			addToast("success", `${t("sales.heldSaleResumed")} ${parkedSale.reference}.`);
		},
		[
			setCart,
			setPosCustomerId,
			setPosDiscountMode,
			setPosDiscountValue,
			setPosNotes,
			setPosPaymentMethod,
			setPosTaxEnabled,
			setPosTaxRate,
			setSplitPayments,
			setCashTendered,
			setIsPosHoldListModalOpen,
			addToast,
			t,
			walkInCustomer,
		],
	);

	const onResumeParkedSale = useCallback(
		(parkedSale: ParkedSale) => {
			void runTask(async () => {
				const resumed = await api.sales.resumeParked(parkedSale.id);
				resumeHeldSale(resumed);
			});
		},
		[runTask, api, resumeHeldSale],
	);
	const closeQuickFinalizeConfirm = useCallback(() => {
		setIsPosQuickFinalizeConfirmOpen(false);
		setPosQuickFinalizePrint(false);
	}, [setIsPosQuickFinalizeConfirmOpen, setPosQuickFinalizePrint]);
	const confirmQuickFinalizeSale = useCallback(() => {
		const shouldPrint = posQuickFinalizePrint;
		setIsPosQuickFinalizeConfirmOpen(false);
		setPosQuickFinalizePrint(false);
		quickFinalizeSale({ print: shouldPrint });
	}, [posQuickFinalizePrint, quickFinalizeSale, setIsPosQuickFinalizeConfirmOpen, setPosQuickFinalizePrint]);
	useEffect(() => {
		if (!isPosQuickFinalizeConfirmOpen) {
			return;
		}
		const onQuickFinalizeKeyDown = (event: KeyboardEvent) => {
			if (event.key !== "F4" && event.key !== "Escape") {
				return;
			}
			event.preventDefault();
			event.stopPropagation();
			if (event.key === "F4") {
				confirmQuickFinalizeSale();
				return;
			}
			closeQuickFinalizeConfirm();
		};
		window.addEventListener("keydown", onQuickFinalizeKeyDown, true);
		return () => {
			window.removeEventListener("keydown", onQuickFinalizeKeyDown, true);
		};
	}, [closeQuickFinalizeConfirm, confirmQuickFinalizeSale, isPosQuickFinalizeConfirmOpen]);

	return (
		<>
			{isPosQuickFinalizeConfirmOpen ? (
				<Modal
					title={isArabic ? "تأكيد البيع" : "Confirm Sale"}
					open={isPosQuickFinalizeConfirmOpen}
					onClose={closeQuickFinalizeConfirm}
					size="max-w-md"
				>
					<div className="space-y-4 text-sm">
						<p className="text-[#9ca3af]">
							{isArabic
								? "راجع الملخص ثم اضغط تأكيد لإتمام البيع."
								: "Review the summary, then confirm to complete the sale."}
						</p>
						<div className="rounded-lg border border-[#2a2a35] bg-[#0f0f10] p-3">
							<div className="flex items-center justify-between gap-3">
								<span className="text-[#9ca3af]">{t("sales.total")}</span>
								<strong className="text-[#f1f1f3] text-xl">{money(cartFinal)}</strong>
							</div>
							<div className="mt-2 flex items-center justify-between gap-3">
								<span className="text-[#9ca3af]">{isArabic ? "المدفوع" : "Paid"}</span>
								<strong className="text-[#22c55e]">{money(Math.min(quickFinalizePaidNow, cartFinal))}</strong>
							</div>
							<div className="mt-2 flex items-center justify-between gap-3">
								<span className="text-[#9ca3af]">{isArabic ? "المتبقي" : "Due"}</span>
								<strong className="text-[#ef4444]">{money(quickFinalizeDue)}</strong>
							</div>
							<div className="mt-2 flex items-center justify-between gap-3">
								<span className="text-[#9ca3af]">{t("sales.payment")}</span>
								<strong className="text-[#f1f1f3]">
									{posDebitEnabled ? (isArabic ? "آجل" : "Credit") : posPaymentMethod}
								</strong>
							</div>
							<div className="mt-2 flex items-center justify-between gap-3">
								<span className="text-[#9ca3af]">{t("common.customer")}</span>
								<strong className="max-w-56 truncate text-[#f1f1f3]">
									{selectedPosCustomer ? selectedPosCustomer.name : t("sales.walkInCustomer")}
								</strong>
							</div>
						</div>
						{posQuickFinalizePrint ? (
							<p className="rounded-md border border-[#22c55e]/40 bg-[#22c55e]/10 px-3 py-2 text-[#22c55e]">
								{isArabic ? "سيتم إرسال الفاتورة للطباعة بعد الحفظ." : "Receipt will be sent to printer after saving."}
							</p>
						) : null}
						<div className="flex justify-end gap-2">
							<button
								type="button"
								onClick={closeQuickFinalizeConfirm}
								className="inline-flex items-center gap-2 rounded border border-[#2a2a35] px-3 py-2 text-[#f1f1f3] text-sm"
							>
								{t("common.cancel")}
								<kbd className="rounded border border-[#2a2a35] bg-[#0f0f10] px-1.5 py-0.5 text-[11px]">Esc</kbd>
							</button>
							<button
								type="button"
								onClick={confirmQuickFinalizeSale}
								className="inline-flex items-center gap-2 rounded bg-green-600 px-4 py-2 font-bold text-sm text-white"
							>
								{isArabic ? "تأكيد البيع" : "Confirm Sale"}
								<kbd className="rounded border border-white/30 bg-white/15 px-1.5 py-0.5 text-[11px]">F4</kbd>
							</button>
						</div>
					</div>
				</Modal>
			) : null}
			{isPosFinalizeModalOpen ? (
				<Modal
					title={t("sales.finalizeSale")}
					open={isPosFinalizeModalOpen}
					onClose={() => setIsPosFinalizeModalOpen(false)}
					size="max-w-5xl"
				>
					<div className="space-y-3 text-lg!">
						<p className="text-[#9ca3af]">{t("sales.reviewOrderBeforeFinalizing")}</p>
						<div className="grid grid-cols-3 gap-4">
							<div className="col-span-2 max-h-48 space-y-2 overflow-auto rounded border border-[#2a2a35] bg-[#0f0f10] p-3 text-xs">
								{cart.map((item) => (
									<div key={item.inventoryItemId} className="flex items-center gap-2 text-[#f1f1f3]">
										{item.imagePath ? (
											<img
												src={toFileImageSrc(item.imagePath) || undefined}
												alt={item.name}
												className="h-7 w-7 rounded border border-[#2a2a35] object-cover"
											/>
										) : (
											<div className="h-7 w-7 rounded border border-[#2a2a35] border-dashed" />
										)}
										<div className="flex gap-1 text-md text-right!">
											{item.name} ({item.sku}) {" • "} <span className="text-main">{money(item.unitPrice)}</span>{" "}
											{" × "}
											<span className="font-extrabold text-green-700">{item.quantity}</span>
										</div>
									</div>
								))}
							</div>
							<div className="rounded border border-[#2a2a35] bg-[#0f0f10] p-3 text-md">
								<p className="text-[#9ca3af]">
									{t("sales.payment")}: {posPaymentMethod}
								</p>
								<p className="text-[#9ca3af]">
									{t("common.customer")}:{" "}
									<span className="font-bold text-black dark:text-white">
										{selectedPosCustomer
											? `#${posCustomerId} - ${selectedPosCustomer.name} `
											: t("sales.walkInCustomer")}
									</span>
								</p>
								<p className="text-[#9ca3af]">
									{t("sales.subtotal")}: <span className="text-black dark:text-white">{money(cartSubtotal)}</span>
								</p>
								<p className="text-[#9ca3af]">
									{t("sales.discount")}: <span className="text-red-600">{money(computedDiscount)}</span>
								</p>
								<p className="text-[#9ca3af]">
									{t("sales.tax")}: <span className="text-yellow-700">{money(computedTax)}</span>
								</p>
								<p className="mt-3 font-semibold text-[#f1f1f3]">
									{t("sales.total")}: <span className="font-bold text-main text-xl!">{money(cartFinal)}</span>
								</p>
								{posPaymentMethod === "CASH" && Number(cashTendered || 0) > 0 ? (
									<p className="text-[#9ca3af]">
										{t("sales.change")}: {money(Math.max(0, Number(cashTendered) - cartFinal))}
									</p>
								) : null}
								{posDebitEnabled ? (
									<>
										<p className="text-[#9ca3af]">
											{t("sales.debitPaidNow")}: {money(Math.max(0, Number(posDebitPaidAmount || 0)))}
										</p>
										<p className="text-[#9ca3af]">
											{t("sales.debitDue")}:{" "}
											{money(Math.max(0, cartFinal - Math.max(0, Number(posDebitPaidAmount || 0))))}
											{posDebitDueDate ? ` • ${posDebitDueDate}` : ""}
										</p>
									</>
								) : null}
								{posPaymentMethod === "OTHER" ? (
									<div className="mt-2 rounded border border-[#2a2a35] bg-main-black p-2">
										<p className="text-[#9ca3af]">{t("sales.splitPayments")}</p>
										{splitPayments.map((payment) => (
											<p key={`${payment.method}-${payment.reference}-${payment.amount}`} className="text-[#9ca3af]">
												{payment.method}: {money(payment.amount)}
											</p>
										))}
									</div>
								) : null}
							</div>
						</div>
						{posCustomerId ? (
							<div className="rounded border border-[#2a2a35] bg-[#0f0f10] p-3 text-xs">
								<p className="text-[#9ca3af]">
									{t("sales.loyaltyBalance")}: {customerLoyaltyPoints} {t("sales.pointsShort")}
								</p>
								<label className="mt-2 block space-y-1">
									<span className="text-[#9ca3af] text-[11px]">{t("sales.redeemPoints")}</span>
									<input
										aria-label={t("sales.redeemPoints")}
										type="number"
										min={0}
										max={customerLoyaltyPoints}
										value={loyaltyRedeemPoints}
										onChange={(event) => setLoyaltyRedeemPoints(event.target.value)}
										placeholder={t("sales.redeemPoints")}
										className="w-full rounded border border-[#2a2a35] bg-main-black px-2 py-1"
									/>
								</label>
							</div>
						) : null}
						<div className="flex justify-end gap-2">
							<button
								type="button"
								onClick={() => setIsPosFinalizeModalOpen(false)}
								className="rounded border border-[#2a2a35] px-3 py-1.5 text-xs"
							>
								{t("common.cancel")}
							</button>
							<button
								type="button"
								onClick={confirmFinalizeSale}
								className="rounded bg-main px-3 py-1.5 font-medium text-white text-xs"
							>
								{t("sales.confirmSale")}
							</button>
						</div>
					</div>
				</Modal>
			) : null}

			{isPosPostSaleModalOpen ? (
				<Modal
					title={t("sales.saleCompleted")}
					open={isPosPostSaleModalOpen}
					onClose={() => setIsPosPostSaleModalOpen(false)}
				>
					<div className="space-y-3 text-md">
						<p className="flex items-center justify-center gap-1 py-6 text-[#f1f1f3] text-lg">
							<ThumbsUpIcon className="stroke-2 text-green-600" />
							{t("sales.sale")}
							<span className="font-semibold">{lastPosSale?.saleNumber || "-"}</span> {t("sales.completed")}
						</p>
						<div className="flex items-center justify-center gap-2">
							<button
								type="button"
								onClick={printLastSaleReceipt}
								className="rounded border border-[#2a2a35] bg-green-600 px-3 py-1.5 text-md! text-white"
							>
								{t("sales.printReceipt")}
							</button>
							<button
								type="button"
								onClick={() => {
									setIsPosPostSaleModalOpen(false);
									setLastPosSale(null);
								}}
								className="rounded bg-main px-3 py-1.5 font-medium text-md! text-white"
							>
								{t("sales.newSale")}
							</button>
						</div>
					</div>
				</Modal>
			) : null}

			{isPosHoldListModalOpen ? (
				<Modal
					title={t("sales.heldSales")}
					open={isPosHoldListModalOpen}
					onClose={() => setIsPosHoldListModalOpen(false)}
				>
					<div className="space-y-2 text-xs">
						{isLoadingParkedSales ? (
							<p className="text-[#9ca3af]">{t("sales.loadingHeldSales")}</p>
						) : parkedSalesRows.length < 1 ? (
							<p className="text-[#9ca3af]">{t("sales.noHeldSales")}</p>
						) : (
							parkedSalesRows.map((parkedSale) => (
								<div key={parkedSale.id} className="rounded border border-[#2a2a35] bg-[#0f0f10] p-2">
									<div className="flex items-center justify-between gap-2">
										<div className="text-md!">
											<p className="font-bold! text-[#f1f1f3] text-lg!">{parkedSale.reference}</p>
											<p className="text-[#9ca3af]">
												<span className="text-main">{parkedSale.customerName || t("sales.walkInCustomer")}</span> •{" "}
												<span className="font-bold text-black dark:text-white">
													{(parkedSale.cart || []).length} {t("sales.items")}
												</span>
											</p>
										</div>
										<div className="flex gap-2">
											<button
												type="button"
												onClick={() => onResumeParkedSale(parkedSale)}
												className="flex items-center gap-1 rounded-lg border border-[#2a2a35] bg-main px-2 py-1 font-bold! text-[11px] text-white"
											>
												{t("sales.resume")}
												<Play className="stroke-2" />
											</button>
											<button
												type="button"
												onClick={() =>
													void runTask(async () => {
														await api.sales.deleteParked(parkedSale.id);
														setParkedSalesRows((prev) => prev.filter((row) => row.id !== parkedSale.id));
													}, t("sales.heldSaleRemoved"))
												}
												className="rounded-lg border border-[#ef4444]/50 bg-[#ef4444] px-2 py-1 text-[11px] text-white"
											>
												<X className="stroke-3" />
												{/* {t("common.delete")} */}
											</button>
										</div>
									</div>
								</div>
							))
						)}
					</div>
				</Modal>
			) : null}

			{isCustomerModalOpen ? (
				<Modal
					title={editingCustomerId ? t("customers.editCustomer") : t("new.customer")}
					open={isCustomerModalOpen}
					onClose={closeCustomerModal}
				>
					<div className="min-w-[min(720px,calc(100vw-56px))] space-y-4 text-(--text)">
						<div className="rounded-lg border border-(--border) bg-(--bg) p-3">
							<div className="mb-3 flex items-center gap-2">
								<User className="size-4 text-(--primary)" />
								<h3 className="font-black text-(--text) text-sm">{isArabic ? "بيانات أساسية" : "Basic information"}</h3>
							</div>
							<div className="grid gap-3 md:grid-cols-2">
								<label className="space-y-1">
									<span className="font-bold text-(--muted) text-[11px]">{t("common.name")}</span>
									<input
										aria-label={t("common.name")}
										value={customerForm.name}
										onChange={(event) =>
											setCustomerForm((prev) => ({
												...prev,
												name: event.target.value,
											}))
										}
										onKeyDown={(event) => {
											if (event.key === "Enter") {
												submitCustomerForm();
											}
										}}
										placeholder={t("common.name")}
										className="h-10 w-full rounded-md border border-(--border) bg-(--surface) px-3 font-semibold text-(--text) text-sm! outline-none focus:border-(--primary)"
									/>
									{customerErrors.name ? <p className="text-(--danger) text-xs">{customerErrors.name}</p> : null}
								</label>
								<label className="space-y-1">
									<span className="font-bold text-(--muted) text-[11px]">{t("common.phone")}</span>
									<div className="relative">
										<Phone className="pointer-events-none absolute inset-s-3 top-1/2 size-4 -translate-y-1/2 text-(--muted)" />
										<input
											aria-label={t("common.phone")}
											dir="ltr"
											value={customerForm.phone}
											onChange={(event) =>
												setCustomerForm((prev) => ({
													...prev,
													phone: event.target.value,
												}))
											}
											onKeyDown={(event) => {
												if (event.key === "Enter") {
													submitCustomerForm();
												}
											}}
											placeholder={t("common.phone")}
											className="h-10 w-full rounded-md border border-(--border) bg-(--surface) px-10 font-semibold text-(--text) text-sm! outline-none focus:border-(--primary)"
										/>
									</div>
									{customerErrors.phone ? <p className="text-(--danger) text-xs">{customerErrors.phone}</p> : null}
								</label>
							</div>
						</div>

						<div className="rounded-lg border border-(--border) bg-(--bg) p-3">
							<div className="mb-3 flex items-center gap-2">
								<Mail className="size-4 text-(--primary)" />
								<h3 className="font-black text-(--text) text-sm">
									{isArabic ? "بيانات التواصل" : "Contact information"}
								</h3>
							</div>
							<div className="grid gap-3 md:grid-cols-2">
								<label className="space-y-1">
									<span className="font-bold text-(--muted) text-[11px]">{t("common.email")}</span>
									<input
										aria-label={t("common.email")}
										value={customerForm.email}
										onChange={(event) =>
											setCustomerForm((prev) => ({
												...prev,
												email: event.target.value,
											}))
										}
										placeholder={t("common.email")}
										className="h-10 w-full rounded-md border border-(--border) bg-(--surface) px-3 font-semibold text-(--text) text-sm! outline-none focus:border-(--primary)"
									/>
									{customerErrors.email ? <p className="text-(--danger) text-xs">{customerErrors.email}</p> : null}
								</label>
								{whatsAppEnabled ? (
									<label className="space-y-1">
										<span className="font-bold text-(--muted) text-[11px]">WhatsApp Number</span>
										<div className="relative">
											<MessageCircle className="pointer-events-none absolute inset-s-3 top-1/2 size-4 -translate-y-1/2 text-(--success)" />
											<input
												aria-label="WhatsApp Number"
												dir="ltr"
												value={customerForm.whatsappNumber}
												onChange={(event) =>
													setCustomerForm((prev) => ({
														...prev,
														whatsappNumber: event.target.value,
													}))
												}
												placeholder="+1XXXXXXXXXX"
												className="h-10 w-full rounded-md border border-(--border) bg-(--surface) px-10 font-semibold text-(--text) text-sm! outline-none focus:border-(--primary)"
											/>
										</div>
										{customerErrors.whatsappNumber ? (
											<p className="text-(--danger) text-xs">{customerErrors.whatsappNumber}</p>
										) : null}
									</label>
								) : null}
							</div>
							{whatsAppEnabled ? (
								<label className="mt-3 flex items-center gap-2 rounded-md border border-(--border) bg-(--surface) px-3 py-2 text-(--text) text-sm">
									<input
										type="checkbox"
										checked={Boolean(customerForm.whatsappOptIn)}
										onChange={(event) =>
											setCustomerForm((prev) => ({
												...prev,
												whatsappOptIn: event.target.checked,
											}))
										}
									/>
									<span>{isArabic ? "العميل موافق على تنبيهات واتساب" : "Customer opted in for WhatsApp alerts"}</span>
								</label>
							) : null}
						</div>

						<div className="rounded-lg border border-(--border) bg-(--bg) p-3">
							<div className="mb-3 flex items-center gap-2">
								<MapPin className="size-4 text-(--primary)" />
								<h3 className="font-black text-(--text) text-sm">
									{isArabic ? "العنوان والملاحظات" : "Address and notes"}
								</h3>
							</div>
							<label className="space-y-1">
								<span className="font-bold text-(--muted) text-[11px]">{t("customers.address")}</span>
								<textarea
									aria-label={t("customers.address")}
									value={customerForm.address}
									onChange={(event) =>
										setCustomerForm((prev) => ({
											...prev,
											address: event.target.value,
										}))
									}
									placeholder={t("customers.address")}
									className="h-24 w-full resize-none rounded-md border border-(--border) bg-(--surface) px-3 py-2 font-semibold text-(--text) text-sm! outline-none focus:border-(--primary)"
								/>
							</label>
							<p className="mt-2 text-(--muted) text-xs">
								{isArabic
									? "ملاحظات العميل غير مخزنة كحقل مستقل في قاعدة البيانات الحالية."
									: "Customer notes are not a separate stored field in the current database schema."}
							</p>
						</div>

						<div className="flex justify-end gap-2 border-(--border) border-t pt-3">
							<button
								type="button"
								onClick={closeCustomerModal}
								className="rounded-md border border-(--border) px-4 py-2 font-semibold text-(--text) text-sm!"
							>
								{t("common.cancel")}
							</button>
							<button
								type="button"
								onClick={submitCustomerForm}
								className="inline-flex items-center gap-2 rounded-md bg-(--primary) px-4 py-2 font-bold text-sm! text-white"
							>
								<Save className="size-4" />
								{editingCustomerId ? t("customers.updateCustomer") : t("customers.createCustomer")}
							</button>
						</div>
					</div>
				</Modal>
			) : null}

			{isInventoryModalOpen ? (
				<Modal
					title={editingInventoryId ? t("inventory.editInventoryItem") : t("inventory.addInventoryItem")}
					open={isInventoryModalOpen}
					onClose={closeInventoryModal}
					submitOnEnter={false}
					t={t}
					footer={
						<div className="flex w-full items-center justify-end gap-2">
							<button
								type="button"
								onClick={closeInventoryModal}
								disabled={isLoading}
								className="min-h-10 rounded-md border border-slate-200 px-4 py-2 font-bold text-slate-700 text-sm hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-main/60 disabled:cursor-not-allowed disabled:opacity-50 dark:border-[#2a2a35] dark:text-slate-200 dark:hover:bg-[#20212a]"
							>
								{t("common.cancel")}
							</button>
							<button
								type="button"
								onClick={submitInventoryForm}
								disabled={isLoading}
								className="min-h-10 rounded-md bg-main px-5 py-2 font-black text-sm text-white hover:bg-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-main/60 disabled:cursor-not-allowed disabled:opacity-50"
							>
								{editingInventoryId ? t("inventory.updateItem") : t("inventory.createItem")}
							</button>
						</div>
					}
				>
					<div className="space-y-4">
						<section className="rounded-lg bg-slate-50 p-3 dark:bg-[#111114]">
							<div className="mb-3 flex items-center justify-between gap-3">
								<div>
									<p className="font-black text-slate-800 text-sm dark:text-slate-100">
										{uiLanguage === "ar" ? "بيانات الصنف الأساسية" : "Basic product information"}
									</p>
									<p className="mt-0.5 font-semibold text-slate-500 text-xs dark:text-[#9ca3af]">
										{uiLanguage === "ar"
											? "ابدأ بالبيانات المطلوبة للحفظ ثم أكمل التفاصيل الاختيارية."
											: "Start with required save fields, then complete optional details."}
									</p>
								</div>
							</div>
							<div className="grid grid-cols-1 gap-3 md:grid-cols-2">
								<label className="col-span-1 space-y-1">
									<span className="font-bold text-slate-600 text-xs dark:text-[#9ca3af]">
										{t("common.name")}
										<span className="text-[#ef4444]"> *</span>
									</span>
									<input
										aria-label={t("common.name")}
										aria-invalid={Boolean(inventoryErrors.name)}
										value={inventoryForm.name}
										onChange={(event) => {
											const nextName = event.target.value;
											setInventoryForm((prev) => ({
												...prev,
												name: nextName,
												sku: isInventorySkuAuto ? generateSkuFromName(nextName) : prev.sku,
											}));
										}}
										placeholder={t("common.name")}
										className={cn(
											"w-full rounded-md border border-slate-200 bg-white px-3 py-2 font-semibold text-sm outline-none focus:border-main focus:ring-2 focus:ring-main/20 dark:border-[#2a2a35] dark:bg-[#0f0f10]",
											inventoryErrors.name && "border-rose-500 focus:border-rose-500 focus:ring-rose-500/20",
										)}
									/>
									{inventoryErrors.name ? <p className="text-[#ef4444] text-xs">{inventoryErrors.name}</p> : null}
								</label>
								<label className="col-span-1 space-y-1">
									<span className="font-bold text-slate-600 text-xs dark:text-[#9ca3af]">{t("common.sku")}</span>
									<input
										aria-label={t("common.sku")}
										aria-invalid={Boolean(inventoryErrors.sku)}
										value={inventoryForm.sku}
										onChange={(event) => {
											const nextSku = event.target.value;
											setIsInventorySkuAuto(nextSku.trim().length === 0);
											setInventoryForm((prev) => ({ ...prev, sku: nextSku }));
										}}
										placeholder={t("common.sku")}
										className={cn(
											"w-full rounded-md border border-slate-200 bg-white px-3 py-2 font-semibold text-sm outline-none focus:border-main focus:ring-2 focus:ring-main/20 dark:border-[#2a2a35] dark:bg-[#0f0f10]",
											inventoryErrors.sku && "border-rose-500 focus:border-rose-500 focus:ring-rose-500/20",
										)}
									/>
									{inventoryErrors.sku ? <p className="text-[#ef4444] text-xs">{inventoryErrors.sku}</p> : null}
								</label>
								<div className="rounded-md border border-slate-200 bg-white p-3 dark:border-[#2a2a35] dark:bg-[#15161a]">
									<p className="mb-2 font-black text-slate-700 text-xs dark:text-slate-200">
										{uiLanguage === "ar" ? "مستويات المخزون" : "Stock levels"}
									</p>
									<div className="grid grid-cols-2 gap-2">
										<label className="space-y-1">
											<span className="font-bold text-slate-600 text-xs dark:text-[#9ca3af]">
												{t("inventory.quantity")} <span className="text-[#ef4444]">*</span>
											</span>
											<input
												aria-label={t("inventory.quantity")}
												aria-invalid={Boolean(inventoryErrors.quantity)}
												type="number"
												min="0"
												value={inventoryForm.quantity}
												onChange={(event) => setInventoryForm((prev) => ({ ...prev, quantity: event.target.value }))}
												className={cn(
													"w-full rounded-md border border-slate-200 bg-white px-3 py-2 font-semibold text-sm outline-none focus:border-main focus:ring-2 focus:ring-main/20 dark:border-[#2a2a35] dark:bg-[#0f0f10]",
													inventoryErrors.quantity && "border-rose-500 focus:border-rose-500 focus:ring-rose-500/20",
												)}
											/>
											{inventoryErrors.quantity ? (
												<p className="text-[#ef4444] text-xs">{inventoryErrors.quantity}</p>
											) : null}
										</label>
										<label className="space-y-1">
											<span className="font-bold text-slate-600 text-xs dark:text-[#9ca3af]">
												{t("inventory.minQuantity")} <span className="text-[#ef4444]">*</span>
											</span>
											<input
												aria-label={t("inventory.minQuantity")}
												aria-invalid={Boolean(inventoryErrors.minQuantity)}
												type="number"
												min="1"
												value={inventoryForm.minQuantity}
												onChange={(event) => setInventoryForm((prev) => ({ ...prev, minQuantity: event.target.value }))}
												className={cn(
													"w-full rounded-md border border-slate-200 bg-white px-3 py-2 font-semibold text-sm outline-none focus:border-main focus:ring-2 focus:ring-main/20 dark:border-[#2a2a35] dark:bg-[#0f0f10]",
													inventoryErrors.minQuantity && "border-rose-500 focus:border-rose-500 focus:ring-rose-500/20",
												)}
											/>
											{inventoryErrors.minQuantity ? (
												<p className="text-[#ef4444] text-xs">{inventoryErrors.minQuantity}</p>
											) : null}
										</label>
									</div>
								</div>

								<div className="rounded-md border border-slate-200 bg-white p-3 dark:border-[#2a2a35] dark:bg-[#15161a]">
									<p className="mb-2 font-black text-slate-700 text-xs dark:text-slate-200">
										{uiLanguage === "ar" ? "التسعير" : "Pricing"}
									</p>
									<div className="grid grid-cols-2 gap-2">
										<label className="space-y-1">
											<span className="font-bold text-slate-600 text-xs dark:text-[#9ca3af]">
												{t("inventory.costPrice")}
											</span>
											<input
												aria-label={t("inventory.costPrice")}
												type="number"
												min="0"
												step="0.01"
												value={inventoryForm.costPrice}
												onChange={(event) => setInventoryForm((prev) => ({ ...prev, costPrice: event.target.value }))}
												className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 font-semibold text-sm outline-none focus:border-main focus:ring-2 focus:ring-main/20 dark:border-[#2a2a35] dark:bg-[#0f0f10]"
											/>
										</label>
										<label className="space-y-1">
											<span className="font-bold text-slate-600 text-xs dark:text-[#9ca3af]">
												{t("inventory.retailPrice")}
											</span>
											<input
												aria-label={t("inventory.retailPrice")}
												type="number"
												min="0"
												step="0.01"
												value={inventoryForm.sellPrice}
												onChange={(event) => setInventoryForm((prev) => ({ ...prev, sellPrice: event.target.value }))}
												className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 font-semibold text-sm outline-none focus:border-main focus:ring-2 focus:ring-main/20 dark:border-[#2a2a35] dark:bg-[#0f0f10]"
											/>
										</label>
									</div>
									<div
										className={cn(
											"mt-2 flex items-center justify-between rounded-md px-3 py-2 font-bold text-xs",
											currentUnitMargin < 0
												? "bg-rose-50 text-rose-700 dark:bg-rose-950/30 dark:text-rose-300"
												: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300",
										)}
									>
										<span>{uiLanguage === "ar" ? "هامش الوحدة المتوقع" : "Expected unit margin"}</span>
										<span dir="ltr">
											{money(currentUnitMargin)}
											{currentMarginRate === null ? "" : ` (${currentMarginRate.toFixed(1)}%)`}
										</span>
									</div>
								</div>
							</div>
						</section>

						<section className="rounded-lg border border-slate-200 bg-white p-3 dark:border-[#2a2a35] dark:bg-[#15161a]">
							<div className="mb-3">
								<p className="font-black text-slate-800 text-sm dark:text-slate-100">
									{uiLanguage === "ar" ? "التصنيف والتوريد" : "Classification and supply"}
								</p>
								<p className="mt-0.5 font-semibold text-slate-500 text-xs dark:text-slate-400">
									{uiLanguage === "ar"
										? "بيانات اختيارية تساعد في البحث والتقارير."
										: "Optional details for faster search and clearer reporting."}
								</p>
							</div>
							<div className="grid grid-cols-1 gap-3 md:grid-cols-2">
								<div className="space-y-2">
									<div className="flex items-center justify-between gap-2">
										<label
											htmlFor="inventory-categories-select"
											className="font-bold text-slate-600 text-xs dark:text-[#9ca3af]"
										>
											{t("common.category")}
										</label>
										<button
											type="button"
											onClick={() => setIsInventoryQuickCategoryOpen((prev) => !prev)}
											className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 font-bold text-main text-xs transition hover:bg-main/10 dark:border-[#2a2a35]"
										>
											<PlusCircle className="size-3.5" />
											{isArabic ? "فئة سريعة" : "Quick category"}
										</button>
									</div>
									<Select
										id="categories"
										inputId="inventory-categories-select"
										aria-label={t("common.category")}
										isMulti
										unstyled
										closeMenuOnSelect={false}
										hideSelectedOptions={false}
										menuPosition="fixed"
										placeholder={t("inventory.autoDefaultCategory")}
										options={(bootstrap?.enums.inventoryCategory || []).map((category) => ({
											value: category as InventoryCategory,
											label: category,
										}))}
										value={(Array.isArray(inventoryForm.categories) && inventoryForm.categories.length > 0
											? inventoryForm.categories
											: inventoryForm.category
												? [inventoryForm.category]
												: []
										).map((category) => ({
											value: category as InventoryCategory,
											label: category,
										}))}
										onChange={(
											selectedOptions: MultiValue<{
												value: InventoryCategory;
												label: string;
											}>,
										) => {
											const nextCategories = selectedOptions.map((option) => option.value as InventoryCategory);
											setInventoryForm((prev) => ({
												...prev,
												category: (nextCategories[0] || "") as InventoryCategory,
												categories: nextCategories,
											}));
										}}
										noOptionsMessage={() => t("validation.noInventoryCategoriesConfigured")}
										menuPortalTarget={typeof document !== "undefined" ? document.body : null}
										styles={{
											menuPortal: (base) => ({ ...base, zIndex: 20000 }),
											menu: (base) => ({ ...base, zIndex: 20000 }),
										}}
										classNames={{
											control: (state) =>
												cn(
													"min-h-11! w-full rounded-md border px-2 py-1 text-md! transition-colors",
													"border-[#2a2a35] bg-[#0f0f10] text-[#f1f1f3]",
													"light:border-[#d7dce8] light:bg-white light:text-[#141924]",
													state.isFocused ? "border-main ring-1 ring-main" : "",
												),
											valueContainer: () => "gap-1",
											placeholder: () => "text-[#6b7280] light:text-[#74809a]",
											input: () => "text-[#f1f1f3]! text-md! light:text-[#141924]!",
											indicatorsContainer: () => "gap-1",
											indicatorSeparator: () => "mx-1 my-1 w-px bg-[#2a2a35] light:bg-[#d7dce8]",
											dropdownIndicator: (state) =>
												cn(
													"p-1 text-[#9ca3af] light:text-[#74809a]",
													state.isFocused ? "text-[#f1f1f3] light:text-[#141924]" : "",
												),
											clearIndicator: () =>
												"p-1 text-[#9ca3af] light:text-[#74809a] hover:text-[#f1f1f3] light:hover:text-[#141924]",
											menuPortal: () => "z-20000",
											menu: () =>
												"mt-1 rounded-md border border-[#2a2a35] bg-[#111114] shadow-xl light:border-[#d7dce8] light:bg-white",
											menuList: () => "max-h-56 overflow-auto py-1 text-sm!",
											option: (state) =>
												cn(
													"cursor-pointer px-3 py-2 text-sm text-[#f1f1f3] light:text-[#141924]",
													state.isFocused ? "bg-[#1f2937] light:bg-[#eef3ff]" : "",
													state.isSelected ? "bg-[#374151] light:bg-[#dfe9ff]" : "",
												),
											noOptionsMessage: () => "px-3 py-2 text-sm text-[#9ca3af] light:text-[#74809a]",
											multiValue: () => "rounded bg-[#1f2937] px-1 light:bg-[#e8edf9]",
											multiValueLabel: () => "text-sm text-[#f1f1f3] light:text-[#141924]",
											multiValueRemove: () =>
												"cursor-pointer rounded text-[#f1f1f3] hover:bg-[#374151] light:text-[#141924] light:hover:bg-[#d7e2f7]",
										}}
									/>
									{isInventoryQuickCategoryOpen ? (
										<div className="grid gap-2 rounded-md border border-slate-200 bg-slate-50 p-2 dark:border-[#2a2a35] dark:bg-[#0f0f10]">
											<input
												aria-label={isArabic ? "اسم الفئة" : "Category name"}
												value={inventoryQuickCategoryName}
												onChange={(event) => setInventoryQuickCategoryName(event.target.value)}
												placeholder={isArabic ? "اسم الفئة" : "Category name"}
												className="h-9 w-full rounded-md border border-slate-200 bg-white px-3 py-2 font-semibold text-sm outline-none focus:border-main focus:ring-2 focus:ring-main/20 dark:border-[#2a2a35] dark:bg-[#15161a]"
											/>
											<div className="flex justify-end gap-2">
												<button
													type="button"
													onClick={() => {
														setInventoryQuickCategoryName("");
														setIsInventoryQuickCategoryOpen(false);
													}}
													className="rounded-md border border-slate-200 px-3 py-1.5 font-bold text-slate-600 text-xs dark:border-[#2a2a35] dark:text-slate-300"
												>
													{t("common.cancel")}
												</button>
												<button
													type="button"
													onClick={createInventoryQuickCategory}
													disabled={isLoading}
													className="rounded-md bg-main px-3 py-1.5 font-black text-white text-xs disabled:cursor-not-allowed disabled:opacity-60"
												>
													{t("common.save")}
												</button>
											</div>
										</div>
									) : null}
								</div>
								<label className="space-y-1">
									<span className="font-bold text-slate-600 text-xs dark:text-[#9ca3af]">{t("common.type")}</span>
									<select
										aria-label={t("common.type")}
										value={normalizeInventoryType(`${inventoryForm.type ?? ""}`)}
										onChange={(event) =>
											setInventoryForm((prev) => ({
												...prev,
												type: normalizeInventoryType(event.target.value),
											}))
										}
										className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 font-semibold text-sm! dark:border-[#2a2a35] dark:bg-[#0f0f10]"
									>
										{(bootstrap?.enums.inventoryType || []).map((type) => (
											<option key={type} value={type}>
												{translateInventoryType(type, t)}
											</option>
										))}
									</select>
								</label>
								<label className="space-y-1">
									<span className="font-bold text-slate-600 text-xs dark:text-[#9ca3af]">{t("common.brand")}</span>
									<input
										aria-label={t("common.brand")}
										value={inventoryForm.brand}
										onChange={(event) =>
											setInventoryForm((prev) => ({
												...prev,
												brand: event.target.value,
											}))
										}
										placeholder={t("common.brand")}
										className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 py-2 font-semibold text-sm outline-none focus:border-main focus:ring-2 focus:ring-main/20 dark:border-[#2a2a35] dark:bg-[#0f0f10]"
									/>
								</label>
								<div className="space-y-2">
									<div className="flex items-center justify-between gap-2">
										<span className="font-bold text-slate-600 text-xs dark:text-[#9ca3af]">{t("common.supplier")}</span>
										<button
											type="button"
											onClick={() => setIsInventoryQuickSupplierOpen((prev) => !prev)}
											className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 font-bold text-main text-xs transition hover:bg-main/10 dark:border-[#2a2a35]"
										>
											<PlusCircle className="size-3.5" />
											{isArabic ? "مورد سريع" : "Quick supplier"}
										</button>
									</div>
									<ComboBox
										ariaLabel={t("common.supplier")}
										value={inventoryForm.supplierId}
										onChange={(value) =>
											setInventoryForm((prev) => ({
												...prev,
												supplierId: value,
											}))
										}
										options={suppliers.rows.map((supplier) => ({
											value: `${supplier.id}`,
											label: supplier.name,
											searchText: `${supplier.name} ${supplier.phone || ""} ${supplier.contactPerson || ""}`,
										}))}
										placeholder={t("inventory.supplierOptional")}
										allowCustomValue={false}
										emptyText={t("inventory.supplierOptional")}
										className="h-10 py-2 text-sm!"
									/>
									{isInventoryQuickSupplierOpen ? (
										<div className="grid gap-2 rounded-md border border-slate-200 bg-slate-50 p-2 dark:border-[#2a2a35] dark:bg-[#0f0f10]">
											<input
												aria-label={isArabic ? "اسم المورد" : "Supplier name"}
												value={inventoryQuickSupplier.name}
												onChange={(event) =>
													setInventoryQuickSupplier((prev) => ({
														...prev,
														name: event.target.value,
													}))
												}
												placeholder={isArabic ? "اسم المورد" : "Supplier name"}
												className="h-9 w-full rounded-md border border-slate-200 bg-white px-3 py-2 font-semibold text-sm outline-none focus:border-main focus:ring-2 focus:ring-main/20 dark:border-[#2a2a35] dark:bg-[#15161a]"
											/>
											<div className="flex justify-end gap-2">
												<button
													type="button"
													onClick={() => {
														setInventoryQuickSupplier({
															name: "",
														});
														setIsInventoryQuickSupplierOpen(false);
													}}
													className="rounded-md border border-slate-200 px-3 py-1.5 font-bold text-slate-600 text-xs dark:border-[#2a2a35] dark:text-slate-300"
												>
													{t("common.cancel")}
												</button>
												<button
													type="button"
													onClick={createInventoryQuickSupplier}
													disabled={isLoading}
													className="rounded-md bg-main px-3 py-1.5 font-black text-white text-xs disabled:cursor-not-allowed disabled:opacity-60"
												>
													{t("common.save")}
												</button>
											</div>
										</div>
									) : null}
								</div>
							</div>
						</section>

						<details className="group rounded-lg border border-slate-200 bg-white p-3 dark:border-[#2a2a35] dark:bg-[#15161a]">
							<summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-main/60 [&::-webkit-details-marker]:hidden">
								<div>
									<p className="font-black text-slate-700 text-sm dark:text-[#f1f1f3]">
										{uiLanguage === "ar" ? "الباركود والصورة" : "Barcode and media"}
									</p>
									<p className="mt-0.5 font-semibold text-slate-500 text-xs dark:text-slate-400">
										{uiLanguage === "ar"
											? "تفاصيل اختيارية يمكنك إضافتها الآن أو لاحقًا."
											: "Optional details you can add now or later."}
									</p>
								</div>
								<span className="rounded-full bg-slate-100 px-2 py-1 font-bold text-[11px] text-slate-500 group-open:bg-main/10 group-open:text-main dark:bg-[#20212a]">
									{uiLanguage === "ar" ? "اختياري" : "Optional"}
								</span>
							</summary>
							<div className="mt-3">
								<div className="space-y-2">
									<div className="space-y-1">
										<p className="text-[#9ca3af] text-[11px]">{t("inventory.barcode")}</p>
										<div className="flex flex-wrap items-center gap-2">
											<input
												aria-label={t("inventory.barcodeOptional")}
												value={inventoryForm.barcode}
												onChange={(event) =>
													setInventoryForm((prev) => ({
														...prev,
														barcode: normalizeDigitsToAscii(event.target.value),
													}))
												}
												placeholder={t("inventory.barcodeOptional")}
												className="min-w-55 flex-1 rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
											/>
											<button
												type="button"
												onClick={() => setIsInventoryScannerOpen(true)}
												className="rounded-md border border-[#2a2a35] px-3 py-2 text-xs"
											>
												{t("sales.openBarcodeScanner")}
											</button>
											{isInventoryScannerOpen ? (
												<button
													type="button"
													onClick={() => setIsInventoryScannerOpen(false)}
													className="rounded-md border border-[#ef4444]/50 px-3 py-2 text-[#ef4444] text-xs"
												>
													{t("inventory.stopScanner")}
												</button>
											) : null}
										</div>
									</div>
									{isInventoryScannerOpen ? (
										<div className="rounded-md border border-[#2a2a35] bg-[#0f0f10] p-2">
											<p className="mb-2 text-[#9ca3af] text-xs">{t("inventory.placeBarcodeInsideGreenFrame")}</p>
											<div className="relative overflow-hidden rounded-md border border-[#2a2a35] bg-black">
												<video
													ref={inventoryScannerVideoRef}
													autoPlay
													muted
													playsInline
													className="h-44 w-full object-cover"
												/>
												<div className="pointer-events-none absolute inset-0 flex items-center justify-center">
													<div className="h-20 w-[78%] rounded-md border-2 border-[#22c55e]/70 shadow-[0_0_0_9999px_rgba(0,0,0,0.28)]" />
												</div>
											</div>
										</div>
									) : null}
								</div>

								<div className="rounded-md border border-[#2a2a35] bg-[#0f0f10] p-2 md:col-span-2">
									<div className="space-y-1">
										<p className="text-[#9ca3af] text-[11px]">{t("inventory.imageFilePath")}</p>
										<div className="flex flex-wrap items-center gap-2">
											<input
												aria-label={t("inventory.imageFilePath")}
												value={inventoryForm.imagePath}
												onChange={(event) =>
													setInventoryForm((prev) => ({
														...prev,
														imagePath: event.target.value,
													}))
												}
												placeholder={t("inventory.imageFilePath")}
												className="min-w-55 flex-1 rounded-md border border-[#2a2a35] bg-main-black px-3 py-2 text-sm"
											/>
											<button
												type="button"
												onClick={pickInventoryImage}
												className="rounded-md border border-[#2a2a35] px-3 py-2 text-xs"
											>
												{t("inventory.chooseImage")}
											</button>
											<button
												type="button"
												onClick={() => {
													setInventoryCapturedImageDataUrl(null);
													setIsInventoryImageCameraOpen((prev) => !prev);
												}}
												className="rounded-md border border-[#2a2a35] px-3 py-2 text-xs"
											>
												{isInventoryImageCameraOpen ? t("inventory.closeWebcam") : t("inventory.useWebcam")}
											</button>
											<button
												type="button"
												onClick={() => setInventoryForm((prev) => ({ ...prev, imagePath: "" }))}
												className="rounded-md border border-[#ef4444]/50 px-3 py-2 text-[#ef4444] text-xs"
											>
												{t("common.remove")}
											</button>
										</div>
									</div>
									{isInventoryImageCameraOpen ? (
										<div className="mt-2 rounded-md border border-[#2a2a35] bg-[#0b0b0c] p-2">
											<p className="mb-2 text-[#9ca3af] text-xs">{t("inventory.webcamCaptureOptionalAdjustCrop")}</p>
											<div className="relative overflow-hidden rounded-md border border-[#2a2a35] bg-black">
												<video
													ref={inventoryImageVideoRef}
													autoPlay
													muted
													playsInline
													className="h-44 w-full object-cover"
												/>
												<div ref={inventoryImageCropContainerRef} className="absolute inset-0">
													<div
														onPointerDown={(event) => {
															event.preventDefault();
															beginInventoryCropDrag("move", event.clientX, event.clientY);
														}}
														className="absolute cursor-move border-2 border-[#22c55e] bg-transparent shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]"
														style={{
															left: `${inventoryImageCrop.x}%`,
															top: `${inventoryImageCrop.y}%`,
															width: `${inventoryImageCrop.width}%`,
															height: `${inventoryImageCrop.height}%`,
														}}
													>
														<div className="pointer-events-none absolute inset-0 border border-white/35" />
														<button
															type="button"
															aria-label={t("inventory.resizeCrop")}
															onPointerDown={(event) => {
																event.preventDefault();
																event.stopPropagation();
																beginInventoryCropDrag("resize-se", event.clientX, event.clientY);
															}}
															className="absolute -right-1 -bottom-1 h-4 w-4 cursor-se-resize rounded-sm border border-white bg-[#22c55e]"
														/>
													</div>
												</div>
											</div>
											<p className="mt-2 text-[#9ca3af] text-[11px]">{t("inventory.dragFrameToMove")}</p>
											<div className="mt-2 flex items-center gap-2">
												<button
													type="button"
													onClick={captureInventoryImage}
													disabled={isCapturingInventoryImage}
													className="rounded-md bg-[#22c55e] px-3 py-2 font-semibold text-black text-xs disabled:opacity-60"
												>
													{t("inventory.capturePhoto")}
												</button>
												<button
													type="button"
													onClick={() => setIsInventoryImageCameraOpen(false)}
													className="rounded-md border border-[#2a2a35] px-3 py-2 text-xs"
												>
													{t("inventory.cancelCamera")}
												</button>
												<button
													type="button"
													onClick={() => setInventoryImageCrop(DEFAULT_INVENTORY_IMAGE_CROP)}
													className="rounded-md border border-[#2a2a35] px-3 py-2 text-xs"
												>
													{t("inventory.resetCrop")}
												</button>
											</div>
										</div>
									) : null}
									{!isInventoryImageCameraOpen && inventoryCapturedImageDataUrl ? (
										<div className="mt-2 rounded-md border border-[#2a2a35] bg-[#0b0b0c] p-2">
											<p className="mb-2 text-[#9ca3af] text-xs">{t("inventory.capturedImagePreview")}</p>
											<img
												src={inventoryCapturedImageDataUrl}
												alt={t("inventory.capturedProduct")}
												className="h-44 w-full rounded-md border border-[#2a2a35] object-cover"
											/>
											<div className="mt-2 flex items-center gap-2">
												<button
													type="button"
													onClick={retakeCapturedInventoryImage}
													className="rounded-md border border-[#2a2a35] px-3 py-2 text-xs"
												>
													{t("inventory.retake")}
												</button>
												<button
													type="button"
													onClick={saveCapturedInventoryImage}
													disabled={isCapturingInventoryImage}
													className="rounded-md bg-[#22c55e] px-3 py-2 font-semibold text-black text-xs disabled:opacity-60"
												>
													{isCapturingInventoryImage ? t("common.saving") : t("inventory.savePhoto")}
												</button>
											</div>
										</div>
									) : null}
									<div className="mt-2">
										{inventoryForm.imagePath ? (
											<img
												src={toFileImageSrc(inventoryForm.imagePath) || undefined}
												alt={t("inventory.inventoryPreview")}
												className="h-24 w-24 rounded-md border border-[#2a2a35] object-cover"
											/>
										) : (
											<div className="flex h-24 w-24 items-center justify-center rounded-md border border-[#2a2a35] border-dashed text-[#6b7280] text-[11px]">
												{t("inventory.noImage")}
											</div>
										)}
									</div>
								</div>
							</div>
						</details>
						{editingInventoryId ? (
							<div className="mt-4 space-y-2 rounded-md border border-[#2a2a35] bg-[#0f0f10] p-3 md:col-span-2">
								<div className="flex flex-wrap items-center justify-between gap-2">
									<p className="font-semibold text-[#9ca3af] text-md!">{t("inventory.priceHistory")}</p>
									<div className="flex gap-1">
										<button
											type="button"
											onClick={() =>
												void runTask(
													() =>
														api.inventory.exportPriceHistoryCsv(editingInventoryId, uiLanguage).then(() => undefined),
													t("inventory.priceHistoryExportedCsv"),
												)
											}
											disabled={inventoryPriceHistory.length < 1}
											className="rounded border border-[#2a2a35] px-2 py-0.5 text-sm! disabled:cursor-not-allowed disabled:opacity-50"
										>
											{t("common.exportCsv")}
										</button>
										<button
											type="button"
											onClick={() =>
												void runTask(
													() => api.inventory.printPriceHistory(editingInventoryId, uiLanguage).then(() => undefined),
													t("inventory.priceHistoryPrinted"),
												)
											}
											disabled={inventoryPriceHistory.length < 1}
											className="rounded border border-[#2a2a35] px-2 py-0.5 text-sm! disabled:cursor-not-allowed disabled:opacity-50"
										>
											{t("r.print")}
										</button>
									</div>
								</div>
								{isInventoryPriceHistoryLoading ? (
									<p className="text-[#9ca3af] text-md!">{t("inventory.priceHistoryLoading")}</p>
								) : inventoryPriceHistory.length < 1 ? (
									<p className="text-[#9ca3af] text-md!">{t("inventory.priceHistoryEmpty")}</p>
								) : (
									<div className="max-h-40 space-y-2 overflow-auto">
										{inventoryPriceHistory.map((entry) => (
											<div key={entry.id} className="rounded border border-[#2a2a35] bg-white p-2 dark:bg-[#111114]">
												<p className="text-[#9ca3af] text-sm!">
													{new Date(entry.timestamp).toLocaleString(uiLanguage === "ar" ? "ar-EG" : "en-US")} •{" "}
													{entry.changedByName}
												</p>
												<p className="text-[#f1f1f3] text-md">
													{t("inventory.costPrice")}: {entry.oldCostPrice === null ? "—" : money(entry.oldCostPrice)} →{" "}
													{entry.newCostPrice === null ? "—" : money(entry.newCostPrice)}
												</p>
												<p className="text-[#f1f1f3] text-md">
													{t("inventory.retailPrice")}: {entry.oldSellPrice === null ? "—" : money(entry.oldSellPrice)}{" "}
													→ {entry.newSellPrice === null ? "—" : money(entry.newSellPrice)}
												</p>
												{entry.reason ? (
													<p className="text-[#9ca3af] text-xs">
														{t("inventory.priceChangeReason")}: {entry.reason}
													</p>
												) : null}
											</div>
										))}
									</div>
								)}
							</div>
						) : null}
					</div>
				</Modal>
			) : null}

			{isExpenseModalOpen ? (
				<Modal title={t("expenses.addExpense")} open={isExpenseModalOpen} onClose={() => setIsExpenseModalOpen(false)}>
					<div className="grid grid-cols-1 gap-2">
						<label className="space-y-1">
							<span className="text-[#9ca3af] text-[11px]">{t("common.description")}</span>
							<input
								aria-label={t("common.description")}
								value={expenseForm.description}
								onChange={(event) =>
									setExpenseForm((prev) => ({
										...prev,
										description: event.target.value,
									}))
								}
								placeholder={t("common.description")}
								className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
							/>
						</label>
						{expenseErrors.description ? <p className="text-[#ef4444] text-xs">{expenseErrors.description}</p> : null}
						<label className="space-y-1">
							<span className="text-[#9ca3af] text-[11px]">{t("common.amount")}</span>
							<input
								aria-label={t("common.amount")}
								type="number"
								step="0.01"
								value={expenseForm.amount}
								onChange={(event) =>
									setExpenseForm((prev) => ({
										...prev,
										amount: event.target.value,
									}))
								}
								placeholder={t("common.amount")}
								className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
							/>
						</label>
						{expenseErrors.amount ? <p className="text-[#ef4444] text-xs">{expenseErrors.amount}</p> : null}
						<ExpenseCategoryPicker
							value={expenseForm.category}
							onChange={(nextCategory) =>
								setExpenseForm((prev) => ({
									...prev,
									category: nextCategory as ExpenseCategory,
								}))
							}
							categories={bootstrap?.enums.expenseCategory || []}
							error={expenseErrors.category}
							inputClassName="py-2 text-sm"
						/>
						<label className="space-y-1">
							<span className="text-[#9ca3af] text-[11px]">{t("common.date")}</span>
							<input
								aria-label={t("common.date")}
								type="datetime-local"
								value={expenseForm.paidAt}
								onChange={(event) =>
									setExpenseForm((prev) => ({
										...prev,
										paidAt: event.target.value,
									}))
								}
								className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
							/>
						</label>
						{expenseErrors.paidAt ? <p className="text-[#ef4444] text-xs">{expenseErrors.paidAt}</p> : null}
						<label className="space-y-1">
							<span className="text-[#9ca3af] text-[11px]">{t("common.notes")}</span>
							<textarea
								aria-label={t("common.notes")}
								value={expenseForm.notes}
								onChange={(event) =>
									setExpenseForm((prev) => ({
										...prev,
										notes: event.target.value,
									}))
								}
								placeholder={t("common.notes")}
								className="h-20 w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
							/>
						</label>
						<div className="flex items-end gap-2">
							<label className="w-full space-y-1">
								<span className="text-[#9ca3af] text-[11px]">{t("expenses.receiptImagePathOptional")}</span>
								<input
									aria-label={t("expenses.receiptImagePathOptional")}
									value={expenseForm.receiptPath}
									onChange={(event) =>
										setExpenseForm((prev) => ({
											...prev,
											receiptPath: event.target.value,
										}))
									}
									placeholder={t("expenses.receiptImagePathOptional")}
									className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
								/>
							</label>
							<button
								type="button"
								onClick={() =>
									void runTask(async () => {
										const result = await api.expenses.pickReceiptImage();
										if (!result || result.cancelled || !result.path) {
											return { cancelled: true };
										}
										setExpenseForm((prev) => ({
											...prev,
											receiptPath: result.path || "",
										}));
										return result;
									})
								}
								className="mb-0.5 h-11 rounded-md border border-[#2a2a35] px-3 py-2 text-xs"
							>
								{t("common.choose")}
							</button>
						</div>
						<button
							type="button"
							onClick={submitExpenseForm}
							className="rounded-md bg-main px-3 py-2 font-medium text-sm text-white"
						>
							{t("expenses.saveExpense")}
						</button>
					</div>
				</Modal>
			) : null}

			{isDebtModalOpen ? (
				<Modal title={uiLanguage === "ar" ? "إضافة دين" : "Add Debt"} open={isDebtModalOpen} onClose={closeDebtModal}>
					<div className="grid grid-cols-1 gap-2 md:grid-cols-2">
						<label className="space-y-1 md:col-span-2">
							<span className="text-[#9ca3af] text-[11px]">{uiLanguage === "ar" ? "عنوان الدين" : "Debt title"}</span>
							<input
								value={debtForm.title}
								onChange={(event) => setDebtForm((prev) => ({ ...prev, title: event.target.value }))}
								className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
							/>
							{debtErrors.title ? <p className="text-[#ef4444] text-xs">{debtErrors.title}</p> : null}
						</label>
						<label className="space-y-1">
							<span className="text-[#9ca3af] text-[11px]">{uiLanguage === "ar" ? "اسم الشخص" : "Person name"}</span>
							<input
								value={debtForm.personName}
								onChange={(event) => setDebtForm((prev) => ({ ...prev, personName: event.target.value }))}
								className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
							/>
							{debtErrors.personName ? <p className="text-[#ef4444] text-xs">{debtErrors.personName}</p> : null}
						</label>
						<label className="space-y-1">
							<span className="text-[#9ca3af] text-[11px]">{uiLanguage === "ar" ? "النوع" : "Type"}</span>
							<select
								value={debtForm.debtType}
								onChange={(event) =>
									setDebtForm((prev) => ({
										...prev,
										debtType: event.target.value === "OWED_TO_ME" ? "OWED_TO_ME" : "OWE",
									}))
								}
								className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
							>
								<option value="OWE">{uiLanguage === "ar" ? "عليّ" : "I owe"}</option>
								<option value="OWED_TO_ME">{uiLanguage === "ar" ? "لي" : "Owed to me"}</option>
							</select>
						</label>
						<label className="space-y-1">
							<span className="text-[#9ca3af] text-[11px]">{t("common.amount")}</span>
							<input
								type="number"
								step="0.01"
								value={debtForm.totalAmount}
								onChange={(event) => setDebtForm((prev) => ({ ...prev, totalAmount: event.target.value }))}
								className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
							/>
							{debtErrors.totalAmount ? <p className="text-[#ef4444] text-xs">{debtErrors.totalAmount}</p> : null}
						</label>
						<label className="space-y-1">
							<span className="text-[#9ca3af] text-[11px]">
								{uiLanguage === "ar" ? "تاريخ الإنشاء" : "Created date"}
							</span>
							<input
								type="date"
								value={debtForm.createdAt}
								onChange={(event) => setDebtForm((prev) => ({ ...prev, createdAt: event.target.value }))}
								className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
							/>
							{debtErrors.createdAt ? <p className="text-[#ef4444] text-xs">{debtErrors.createdAt}</p> : null}
						</label>
						<label className="space-y-1">
							<span className="text-[#9ca3af] text-[11px]">{uiLanguage === "ar" ? "تاريخ الاستحقاق" : "Due date"}</span>
							<input
								type="date"
								value={debtForm.dueDate}
								onChange={(event) => setDebtForm((prev) => ({ ...prev, dueDate: event.target.value }))}
								className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
							/>
							{debtErrors.dueDate ? <p className="text-[#ef4444] text-xs">{debtErrors.dueDate}</p> : null}
						</label>
						<label className="space-y-1 md:col-span-2">
							<span className="text-[#9ca3af] text-[11px]">{t("common.notes")}</span>
							<textarea
								value={debtForm.notes}
								onChange={(event) => setDebtForm((prev) => ({ ...prev, notes: event.target.value }))}
								className="h-20 w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
							/>
						</label>
						<button
							type="button"
							onClick={submitDebtForm}
							className="rounded-md bg-main px-3 py-2 font-medium text-sm text-white md:col-span-2"
						>
							{uiLanguage === "ar" ? "حفظ الدين" : "Save debt"}
						</button>
					</div>
				</Modal>
			) : null}

			{isInvoiceModalOpen ? (
				<Modal
					title={editingInvoiceId ? t("invoices.editInvoice") : t("invoices.createInvoice")}
					open={isInvoiceModalOpen}
					onClose={closeInvoiceModal}
				>
					<div className="grid grid-cols-1 gap-2 md:grid-cols-2">
						<ComboBox
							label={t("common.customer")}
							ariaLabel={t("common.customer")}
							placeholder={t("invoices.customerOptionalIfLinked")}
							value={invoiceForm.customerId}
							onChange={(nextValue) =>
								setInvoiceForm((prev) => ({
									...prev,
									customerId: nextValue,
								}))
							}
							options={customers.rows.map((customer) => ({
								value: `${customer.id}`,
								label: customer.name,
								searchText: `${customer.id} ${customer.name} ${customer.phone || ""}`,
							}))}
							allowCustomValue={false}
						/>
						<ComboBox
							label={t("invoices.repairOptional")}
							ariaLabel={t("invoices.repairOptional")}
							placeholder={t("invoices.repairOptional")}
							value={invoiceForm.repairJobId}
							onChange={(nextValue) =>
								setInvoiceForm((prev) => ({
									...prev,
									repairJobId: nextValue,
								}))
							}
							disabled={Boolean(editingInvoiceId)}
							options={repairs.rows.map((repair) => ({
								value: `${repair.id}`,
								label: repair.invoice
									? `${repair.ticketNumber} - ${t("validation.invoiceAlreadyCreatedForRepair")}`
									: repair.ticketNumber,
								searchText: `${repair.id} ${repair.ticketNumber} ${repair.customer?.name || ""}`,
								disabled: Boolean(repair.invoice),
							}))}
							allowCustomValue={false}
						/>
						<ComboBox
							label={t("invoices.saleOptional")}
							ariaLabel={t("invoices.saleOptional")}
							placeholder={t("invoices.saleOptional")}
							value={invoiceForm.saleId}
							onChange={(nextValue) =>
								setInvoiceForm((prev) => ({
									...prev,
									saleId: nextValue,
								}))
							}
							disabled={Boolean(editingInvoiceId)}
							options={sales.rows.map((sale: Sale) => ({
								value: `${sale.id}`,
								label: sale.saleNumber,
								searchText: `${sale.id} ${sale.saleNumber} ${sale.customer?.name || ""}`,
							}))}
							allowCustomValue={false}
						/>
						<label className="space-y-1">
							<span className="text-[#9ca3af] text-[11px]">{t("invoices.subtotal")}</span>
							<input
								aria-label={t("invoices.subtotal")}
								type="number"
								step="0.01"
								value={invoiceForm.subtotal}
								onChange={(event) =>
									setInvoiceForm((prev) => ({
										...prev,
										subtotal: event.target.value,
									}))
								}
								placeholder={t("invoices.subtotal")}
								className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
							/>
						</label>
						<label className="space-y-1">
							<span className="text-[#9ca3af] text-[11px]">{t("invoices.taxRatePercent")}</span>
							<input
								aria-label={t("invoices.taxRatePercent")}
								type="number"
								step="0.01"
								value={invoiceForm.taxRate}
								onChange={(event) =>
									setInvoiceForm((prev) => ({
										...prev,
										taxRate: event.target.value,
									}))
								}
								placeholder={t("invoices.taxRatePercent")}
								className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
							/>
						</label>
						<label className="space-y-1">
							<span className="text-[#9ca3af] text-[11px]">{t("sales.discount")}</span>
							<input
								aria-label={t("sales.discount")}
								type="number"
								step="0.01"
								value={invoiceForm.discountAmount}
								onChange={(event) =>
									setInvoiceForm((prev) => ({
										...prev,
										discountAmount: event.target.value,
									}))
								}
								placeholder={t("sales.discount")}
								className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
							/>
						</label>
						<label className="space-y-1">
							<span className="text-[#9ca3af] text-[11px]">{t("invoices.amountPaid")}</span>
							<input
								aria-label={t("invoices.amountPaid")}
								type="number"
								step="0.01"
								value={invoiceForm.amountPaid}
								onChange={(event) =>
									setInvoiceForm((prev) => ({
										...prev,
										amountPaid: event.target.value,
									}))
								}
								placeholder={t("invoices.amountPaid")}
								className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
							/>
						</label>
						<label className="space-y-1">
							<span className="text-[#9ca3af] text-[11px]">{t("invoices.dueDate")}</span>
							<input
								aria-label={t("invoices.dueDate")}
								type="datetime-local"
								value={invoiceForm.dueDate}
								onChange={(event) =>
									setInvoiceForm((prev) => ({
										...prev,
										dueDate: event.target.value,
									}))
								}
								className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
							/>
						</label>
						<label className="space-y-1 md:col-span-2">
							<span className="text-[#9ca3af] text-[11px]">{t("invoices.invoiceNotes")}</span>
							<textarea
								aria-label={t("invoices.invoiceNotes")}
								value={invoiceForm.notes}
								onChange={(event) =>
									setInvoiceForm((prev) => ({
										...prev,
										notes: event.target.value,
									}))
								}
								placeholder={t("invoices.invoiceNotesPlaceholder")}
								className="h-20 w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
							/>
						</label>
						<button
							type="button"
							onClick={submitInvoiceForm}
							className="rounded-md bg-main px-3 py-2 font-medium text-sm text-white md:col-span-2"
						>
							{editingInvoiceId ? t("invoices.updateInvoice") : t("invoices.createInvoice")}
						</button>
					</div>
				</Modal>
			) : null}

			{isTechnicianModalOpen ? (
				<Modal
					title={editingTechnicianId ? t("settings.editTechnician") : t("settings.addTechnician")}
					open={isTechnicianModalOpen}
					onClose={() => {
						setIsTechnicianModalOpen(false);
						setEditingTechnicianId(null);
						setTechnicianForm({ ...INITIAL_TECHNICIAN_FORM });
					}}
				>
					<div className="grid grid-cols-1 gap-2">
						<label className="space-y-1">
							<span className="text-[#9ca3af] text-[11px]">{t("common.name")}</span>
							<input
								aria-label={t("common.name")}
								value={technicianForm.name}
								onChange={(event) =>
									setTechnicianForm((prev) => ({
										...prev,
										name: event.target.value,
									}))
								}
								placeholder={t("common.name")}
								className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
							/>
						</label>
						<label className="space-y-1">
							<span className="text-[#9ca3af] text-[11px]">{t("common.phone")}</span>
							<input
								aria-label={t("common.phone")}
								value={technicianForm.phone}
								onChange={(event) =>
									setTechnicianForm((prev) => ({
										...prev,
										phone: event.target.value,
									}))
								}
								placeholder={t("common.phone")}
								className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
							/>
						</label>
						<label className="space-y-1">
							<span className="text-[#9ca3af] text-[11px]">{t("settings.specialty")}</span>
							<input
								aria-label={t("settings.specialty")}
								value={technicianForm.specialty}
								onChange={(event) =>
									setTechnicianForm((prev) => ({
										...prev,
										specialty: event.target.value,
									}))
								}
								placeholder={t("settings.specialty")}
								className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
							/>
						</label>
						<button
							type="button"
							onClick={saveTechnician}
							className="rounded-md bg-main px-3 py-2 font-medium text-sm text-white"
						>
							{editingTechnicianId ? t("common.save") : t("common.create")}
						</button>
					</div>
				</Modal>
			) : null}

			{isSupplierModalOpen ? (
				<Modal
					title={editingSupplierId ? t("settings.editSupplier") : t("add.supplier")}
					open={isSupplierModalOpen}
					onClose={() => {
						setIsSupplierModalOpen(false);
						setEditingSupplierId(null);
						setSupplierForm({ ...INITIAL_SUPPLIER_FORM });
					}}
					t={t}
				>
					<div className="grid grid-cols-1 gap-2">
						<label className="space-y-1">
							<span className="text-[#9ca3af] text-[11px]">{t("common.name")}</span>
							<input
								aria-label={t("common.name")}
								value={supplierForm.name}
								onChange={(event) =>
									setSupplierForm((prev) => ({
										...prev,
										name: event.target.value,
									}))
								}
								placeholder={t("common.name")}
								className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
							/>
						</label>
						<label className="space-y-1">
							<span className="text-[#9ca3af] text-[11px]">{t("settings.contactPerson")}</span>
							<input
								aria-label={t("settings.contactPerson")}
								value={supplierForm.contactPerson}
								onChange={(event) =>
									setSupplierForm((prev) => ({
										...prev,
										contactPerson: event.target.value,
									}))
								}
								placeholder={t("settings.contactPerson")}
								className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
							/>
						</label>
						<label className="space-y-1">
							<span className="text-[#9ca3af] text-[11px]">{t("common.phone")}</span>
							<input
								aria-label={t("common.phone")}
								value={supplierForm.phone}
								onChange={(event) =>
									setSupplierForm((prev) => ({
										...prev,
										phone: event.target.value,
									}))
								}
								placeholder={t("common.phone")}
								className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
							/>
						</label>
						<label className="space-y-1">
							<span className="text-[#9ca3af] text-[11px]">{t("common.email")}</span>
							<input
								aria-label={t("common.email")}
								value={supplierForm.email}
								onChange={(event) =>
									setSupplierForm((prev) => ({
										...prev,
										email: event.target.value,
									}))
								}
								placeholder={t("common.email")}
								className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
							/>
						</label>
						<label className="space-y-1">
							<span className="text-[#9ca3af] text-[11px]">{t("customers.address")}</span>
							<textarea
								aria-label={t("customers.address")}
								value={supplierForm.address}
								onChange={(event) =>
									setSupplierForm((prev) => ({
										...prev,
										address: event.target.value,
									}))
								}
								placeholder={t("customers.address")}
								className="h-16 w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
							/>
						</label>
						<button
							type="button"
							onClick={saveSupplier}
							className="rounded-md bg-main px-3 py-2 font-medium text-sm text-white"
						>
							{editingSupplierId ? t("common.save") : t("common.create")}
						</button>
					</div>
				</Modal>
			) : null}

			{isSetupWizardOpen ? (
				<Modal title={t("settings.firstLaunchSetup")} open={isSetupWizardOpen} onClose={() => {}} noClose={false}>
					<div className="space-y-2 text-sm">
						<div className="flex justify-start gap-8 rounded-lg border border-[#2a2a35] p-2 px-4">
							<label className="flex flex-row items-center justify-center gap-4">
								<p> {t("settings.language")}</p>
								<select
									value={uiLanguage}
									onChange={(event) => setUiLanguage(event.target.value as "en" | "ar")}
									className="rounded border border-[#2a2a35] bg-main-black px-2 py-1 text-sm!"
								>
									<option value="en">{t("lang.en")}</option>
									<option value="ar">{t("lang.ar")}</option>
								</select>
							</label>
							<label className="flex flex-row items-center justify-center gap-4">
								<p>{t("settings.theme")}</p>
								<select
									value={uiTheme}
									onChange={(event) => setUiTheme(event.target.value as "dark" | "light")}
									className="rounded border border-[#2a2a35] bg-main-black px-2 py-1 text-sm"
								>
									<option value="dark">{t("theme.dark")}</option>
									<option value="light">{t("theme.light")}</option>
								</select>
							</label>
						</div>
						<p className="mt-4 text-center text-[#9ca3af] text-md!">{t("settings.setShopInfoFinishSetup")}</p>
						<label className="mb-4 block">
							<span className="mb-1 text-[#9ca3af] text-md">{t("settings.shopName")}</span>
							<input
								aria-label={t("settings.shopName")}
								value={settingsForm.shopName}
								onChange={(event) =>
									setSettingsForm((prev) => ({
										...prev,
										shopName: event.target.value,
									}))
								}
								placeholder={t("settings.shopName")}
								className="mt-1 w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-md!"
							/>
						</label>
						<label className="mb-4 block">
							<span className="mb-1 text-[#9ca3af] text-md">{t("common.phone")}</span>
							<input
								aria-label={t("common.phone")}
								value={settingsForm.phone}
								onChange={(event) =>
									setSettingsForm((prev) => ({
										...prev,
										phone: event.target.value,
									}))
								}
								placeholder={t("common.phone")}
								className="mt-1 w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-md!"
							/>
						</label>
						<label className="mb-4 block">
							<span className="mb-1 text-[#9ca3af] text-md">{t("customers.address")}</span>
							<input
								aria-label={t("customers.address")}
								value={settingsForm.address}
								onChange={(event) =>
									setSettingsForm((prev) => ({
										...prev,
										address: event.target.value,
									}))
								}
								placeholder={t("customers.address")}
								className="mt-1 w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-md!"
							/>
						</label>
						<label className="mb-4 block">
							<span className="mb-1 text-[#9ca3af] text-md">{t("common.email")}</span>
							<input
								aria-label={t("common.email")}
								value={settingsForm.email}
								onChange={(event) =>
									setSettingsForm((prev) => ({
										...prev,
										email: event.target.value,
									}))
								}
								placeholder={t("common.email")}
								className="mt-1 w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-md!"
							/>
						</label>
						<label className="mb-4! block">
							<span className="mb-1 text-[#9ca3af] text-md">{t("settings.defaultTaxRatePercent")}</span>
							<input
								aria-label={t("settings.defaultTaxRatePercent")}
								type="number"
								value={settingsForm.defaultTaxRate}
								onChange={(event) =>
									setSettingsForm((prev) => ({
										...prev,
										defaultTaxRate: event.target.value,
									}))
								}
								placeholder={t("settings.defaultTaxRatePercent")}
								className="mt-1 w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-md!"
							/>
						</label>
						<button
							type="button"
							onClick={completeSetupWizard}
							className="mt-4 rounded-md bg-main px-3 py-2 text-md! text-white"
						>
							{t("settings.finishSetup")}
						</button>
					</div>
				</Modal>
			) : null}
		</>
	);
}

export default memo(AppGlobalModals);
