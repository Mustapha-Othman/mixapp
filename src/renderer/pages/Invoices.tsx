import {
	BanknoteArrowDown,
	ChevronDown,
	ChevronUp,
	Edit,
	Eye,
	File,
	FilterX,
	ListChecksIcon,
	PlusCircle,
	Printer,
	PrinterIcon,
	RefreshCcw,
	Trash2,
	Wrench,
} from "lucide-react";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { localizeErrorMessage } from "../../lib/lang";
import { cn, invoicestatus } from "../../lib/utils";
import type {
	Invoice,
	InvoiceStatus,
	RepairJobPart,
	RepairJobService,
	SaleItem,
	SaleReturn,
	SaleReturnItem,
} from "../../types/database";
import ComboBox from "../components/ComboBox";
import Modal from "../components/Modal";
import Pager from "../components/Pager";
import { useLang } from "../hooks/useLang";
import { useAppActionsStore } from "../stores/appActionsStore";
import { useOperationsStore } from "../stores/operationsStore";
import { useUiStore } from "../stores/uiStore";
import { normalizeBarcodeCode, normalizeBarcodeDigits } from "../utils/posBarcode";

const CARD_CLASS = "rounded-xl border border-gray-200 bg-white shadow-sm dark:border-[#2a2a35] dark:bg-main-black";
const FIELD_CLASS =
	"w-full rounded-md border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 outline-none transition focus:border-[#6366f1] focus:ring-2 focus:ring-[#6366f1]/20 dark:border-[#2a2a35] dark:bg-[#0f0f10] dark:text-white";
const MUTED_TEXT = "text-gray-500 dark:text-[#9ca3af]";
const INVOICE_STATUS_VALUES = ["DRAFT", "SENT", "PARTIAL", "PAID", "VOID"] as const satisfies readonly InvoiceStatus[];
const INVOICE_BARCODE_PREFIX = "INV:";
const INVOICE_SCANNER_RESET_MS = 120;
const INVOICE_SCANNER_MAX_LENGTH = 96;
const isInvoiceStatus = (value: string): value is InvoiceStatus =>
	INVOICE_STATUS_VALUES.includes(value as InvoiceStatus);

type InvoiceWithRelations = Invoice & {
	sale?:
		| (Invoice["sale"] & {
				items?: SaleItem[];
				returns?: Array<SaleReturn & { items?: SaleReturnItem[] }>;
		  })
		| null;
	repairJob?:
		| (Invoice["repairJob"] & {
				parts?: RepairJobPart[];
				services?: RepairJobService[];
		  })
		| null;
};

type ItemRefundSelection = { saleItemId: number; quantity: string };
type InvoiceSummary = {
	count: number;
	totalSales: number;
	totalPaid: number;
	totalDue: number;
	unpaidCount: number;
	voidCount: number;
	refundedCount: number;
};

const getPaymentLabel = (method: string | null | undefined, t: (key: string) => string) => {
	switch (method) {
		case "CASH":
			return t("common.cash");
		case "CARD":
			return t("common.card");
		case "TRANSFER":
			return t("common.transfer");
		case "MOBILE":
			return t("common.mobile");
		case "OTHER":
			return t("common.other");
		default:
			return "-";
	}
};

function InvoicesPage() {
	const { t, uiLanguage } = useLang();
	const isLoading = useUiStore((state) => state.isLoading);
	const setTopSearch = useUiStore((state) => state.setTopSearch);
	const {
		invoiceQuery,
		setInvoiceQuery,
		bootstrap,
		invoices,
		selectedInvoiceId,
		setSelectedInvoiceId,
		selectedInvoice,
		setSelectedInvoice,
	} = useOperationsStore(
		useShallow((state) => ({
			invoiceQuery: state.invoiceQuery,
			setInvoiceQuery: state.setInvoiceQuery,
			bootstrap: state.bootstrap,
			invoices: state.invoices,
			selectedInvoiceId: state.selectedInvoiceId,
			setSelectedInvoiceId: state.setSelectedInvoiceId,
			selectedInvoice: state.selectedInvoice,
			setSelectedInvoice: state.setSelectedInvoice,
		})),
	);

	const {
		openCreateInvoiceModal,
		money,
		toNumber,
		safeDateLabel,
		openEditInvoiceModal,
		openRepairDetail,
		runTask,
		api,
		loadInvoices,
		loadSales,
		loadInventory,
		refreshLowStock,
		refreshBootstrap,
		loadInvoiceDetail,
		loadReports,
		currentUser,
		addToast,
	} = useAppActionsStore(
		useShallow((state) => ({
			openCreateInvoiceModal: state.actions.openCreateInvoiceModal,
			money: state.actions.money,
			toNumber: state.actions.toNumber,
			safeDateLabel: state.actions.safeDateLabel,
			openEditInvoiceModal: state.actions.openEditInvoiceModal,
			openRepairDetail: state.actions.openRepairDetail,
			runTask: state.actions.runTask,
			api: state.actions.api,
			loadInvoices: state.actions.loadInvoices,
			loadSales: state.actions.loadSales,
			loadInventory: state.actions.loadInventory,
			refreshLowStock: state.actions.refreshLowStock,
			refreshBootstrap: state.actions.refreshBootstrap,
			loadInvoiceDetail: state.actions.loadInvoiceDetail,
			loadReports: state.actions.loadReports,
			currentUser: state.actions.currentUser,
			addToast: state.actions.addToast,
		})),
	);

	const [isRefundPinModalOpen, setIsRefundPinModalOpen] = useState(false);
	const invoiceScannerBufferRef = useRef("");
	const invoiceScannerLastInputAtRef = useRef(0);
	const [refundPinValue, setRefundPinValue] = useState("");
	const [refundPinError, setRefundPinError] = useState("");
	const refundPinResolverRef = useRef<((value: string | "cancelled") => void) | null>(null);

	const [isRefundDetailModalOpen, setIsRefundDetailModalOpen] = useState(false);
	const [refundAmountValue, setRefundAmountValue] = useState("");
	const [refundReasonValue, setRefundReasonValue] = useState("");
	const [refundMaxAmount, setRefundMaxAmount] = useState(0);
	const refundDetailResolverRef = useRef<((value: { amount: number; reason: string } | "cancelled") => void) | null>(
		null,
	);
	const [isItemRefundModalOpen, setIsItemRefundModalOpen] = useState(false);
	const [areAdvancedFiltersOpen, setAreAdvancedFiltersOpen] = useState(false);
	const [itemRefundReasonValue, setItemRefundReasonValue] = useState("");
	const [itemRefundInvoice, setItemRefundInvoice] = useState<InvoiceWithRelations | null>(null);
	const [itemRefundSelections, setItemRefundSelections] = useState<ItemRefundSelection[]>([]);

	const canIssueRefund = currentUser?.role === "ADMIN" || currentUser?.role === "CASHIER";

	const fromDateLabel = `${t("common.date")} (From)`;
	const toDateLabel = `${t("common.date")} (To)`;

	const closeRefundPinModal = (value: string | "cancelled") => {
		setIsRefundPinModalOpen(false);
		setRefundPinValue("");
		setRefundPinError("");
		const resolver = refundPinResolverRef.current;
		refundPinResolverRef.current = null;
		resolver?.(value);
	};
	const requestRefundPinInput = () =>
		new Promise<string | "cancelled">((resolve) => {
			refundPinResolverRef.current = resolve;
			setRefundPinValue("");
			setRefundPinError("");
			setIsRefundPinModalOpen(true);
		});
	const requestRefundPinIfRequired = async () => {
		let shouldRequirePin = false;
		try {
			const appConfig = await api.appConfig.get();
			shouldRequirePin = Boolean(appConfig?.refundPinConfirmationEnabled ?? false);
		} catch {
			shouldRequirePin = false;
		}
		if (!shouldRequirePin) {
			return null;
		}
		const pinInput = await requestRefundPinInput();
		if (pinInput === "cancelled") {
			return "cancelled" as const;
		}
		return pinInput.trim();
	};
	const closeRefundDetailModal = (value: { amount: number; reason: string } | "cancelled") => {
		setIsRefundDetailModalOpen(false);
		const resolver = refundDetailResolverRef.current;
		refundDetailResolverRef.current = null;
		resolver?.(value);
	};
	const requestRefundDetailInput = (maxAmount: number) =>
		new Promise<{ amount: number; reason: string } | "cancelled">((resolve) => {
			refundDetailResolverRef.current = resolve;
			setRefundMaxAmount(maxAmount);
			setRefundAmountValue(`${maxAmount.toFixed(2)}`);
			setRefundReasonValue("");
			setIsRefundDetailModalOpen(true);
		});
	const closeItemRefundModal = () => {
		setIsItemRefundModalOpen(false);
		setItemRefundReasonValue("");
		setItemRefundInvoice(null);
		setItemRefundSelections([]);
	};
	const openItemRefundModal = (invoice: InvoiceWithRelations) => {
		if (!invoice?.saleId || !Array.isArray(invoice?.sale?.items)) {
			addToast("error", t("invoices.refundAvailableForSaleOrRepairOnly"));
			return;
		}
		if (invoice.status === "VOID") {
			addToast("error", t("invoices.cannotRefundVoidInvoice"));
			return;
		}
		setItemRefundInvoice(invoice);
		setItemRefundReasonValue("");
		setItemRefundSelections(
			invoice.sale.items.map((item: SaleItem) => ({
				saleItemId: item.id,
				quantity: "0",
			})),
		);
		setIsItemRefundModalOpen(true);
	};
	const updateItemRefundQuantity = (saleItemId: number, quantity: string) => {
		setItemRefundSelections((prev) =>
			prev.map((entry) => (entry.saleItemId === saleItemId ? { ...entry, quantity } : entry)),
		);
	};
	const getReturnedQuantityForSaleItem = useCallback(
		(invoice: InvoiceWithRelations | null, saleItemId: number) =>
			(invoice?.sale?.returns || []).reduce((sum, returnRow) => {
				const returnedForItem = (returnRow?.items || []).reduce(
					(itemSum, returnItem) =>
						returnItem?.saleItemId === saleItemId ? itemSum + Number(returnItem?.quantity || 0) : itemSum,
					0,
				);
				return sum + returnedForItem;
			}, 0),
		[],
	);
	const getRemainingRefundableQuantity = (invoice: InvoiceWithRelations | null, saleItem: SaleItem) =>
		Math.max(0, Number(saleItem?.quantity || 0) - getReturnedQuantityForSaleItem(invoice, Number(saleItem?.id || 0)));
	const invoiceHasRefundedItems = useCallback(
		(invoice: InvoiceWithRelations | null) =>
			(invoice?.sale?.items || []).some((item) => getReturnedQuantityForSaleItem(invoice, item.id) > 0),
		[getReturnedQuantityForSaleItem],
	);
	const isDebitLinkedInvoice = (invoice: InvoiceWithRelations | null) =>
		Boolean(invoice?.saleId) && `${invoice?.notes || ""}`.includes("DEBIT_LINKED");
	const debitBadge = (invoice: InvoiceWithRelations | null) => {
		if (!isDebitLinkedInvoice(invoice)) {
			return null;
		}
		const settled = invoice?.status === "PAID" || Number(invoice?.amountDue || 0) <= 0;
		return settled ? t("invoices.DebitSettled") : t("invoices.DebitOpen");
	};
	const getItemRefundPreview = (invoice: InvoiceWithRelations | null) => {
		if (!invoice?.sale?.items?.length) {
			return {
				refundSubtotal: 0,
				refundedDiscountAmount: 0,
				refundAmount: 0,
				nextTotal: Number(invoice?.total || 0),
			};
		}
		const saleItems = invoice.sale.items;
		const refundSubtotal = roundMoneySafe(
			itemRefundSelections.reduce((sum, selection) => {
				const quantity = Number.parseInt(selection.quantity || "0", 10);
				if (!Number.isFinite(quantity) || quantity <= 0) {
					return sum;
				}
				const saleItem = saleItems.find((item) => item.id === selection.saleItemId);
				if (!saleItem) {
					return sum;
				}
				const remainingRefundableQuantity = getRemainingRefundableQuantity(invoice, saleItem);
				const safeQuantity = Math.min(quantity, remainingRefundableQuantity);
				return sum + Number(saleItem.unitPrice || 0) * safeQuantity;
			}, 0),
		);
		const invoiceSubtotal = roundMoneySafe(Number(invoice?.subtotal || 0));
		const invoiceDiscountAmount = roundMoneySafe(Number(invoice?.discountAmount || 0));
		const invoiceTaxRate = Math.max(0, Number(invoice?.taxRate || 0));
		const currentTotal = roundMoneySafe(Number(invoice?.total || 0));
		const refundRatio = invoiceSubtotal > 0 ? Math.min(1, refundSubtotal / invoiceSubtotal) : 0;
		const refundedDiscountAmount = roundMoneySafe(invoiceDiscountAmount * refundRatio);
		const nextSubtotal = roundMoneySafe(Math.max(0, invoiceSubtotal - refundSubtotal));
		const nextDiscountAmount = roundMoneySafe(Math.max(0, invoiceDiscountAmount - refundedDiscountAmount));
		const nextTaxableAmount = Math.max(0, nextSubtotal - nextDiscountAmount);
		const nextTaxAmount = roundMoneySafe(nextTaxableAmount * (invoiceTaxRate / 100));
		const nextTotal = roundMoneySafe(Math.max(nextSubtotal + nextTaxAmount - nextDiscountAmount, 0));
		return {
			refundSubtotal,
			refundedDiscountAmount,
			refundAmount: roundMoneySafe(Math.max(0, currentTotal - nextTotal)),
			nextTotal,
		};
	};
	const roundMoneySafe = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

	const handleRefundInvoice = async (invoice: InvoiceWithRelations) => {
		if (!canIssueRefund) {
			return;
		}
		if (invoice.status === "VOID") {
			addToast("error", t("invoices.cannotRefundVoidInvoice"));
			return;
		}

		if (invoice.saleId) {
			const saleId = invoice.saleId;
			void runTask(async () => {
				const pin = await requestRefundPinIfRequired();
				if (pin === "cancelled") {
					return { cancelled: true } as const;
				}
				await api.sales.void(saleId, pin);
				await Promise.all([
					loadSales(),
					loadInvoices(),
					selectedInvoiceId === invoice.id ? loadInvoiceDetail(invoice.id) : Promise.resolve(),
					loadInventory(500),
					refreshLowStock(),
					refreshBootstrap(),
					loadReports(),
				]);
			}, t("invoices.saleRefunded"));
			return;
		}

		if (invoice.repairJobId) {
			const repairJobId = invoice.repairJobId;
			const maxRefundAmount = Math.max(0, toNumber(invoice.amountPaid, 0));
			if (maxRefundAmount <= 0) {
				addToast("error", t("invoices.noPaidAmountToRefund"));
				return;
			}
			const detailInput = await requestRefundDetailInput(maxRefundAmount);
			if (detailInput === "cancelled") {
				return;
			}
			const parsedAmount = detailInput.amount;
			if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
				addToast("error", localizeErrorMessage(uiLanguage, "invoices.refundAmountInvalid"));
				return;
			}
			if (parsedAmount > maxRefundAmount + 0.0001) {
				addToast("error", localizeErrorMessage(uiLanguage, "invoices.refundAmountExceedsPaid"));
				return;
			}

			void runTask(async () => {
				const pin = await requestRefundPinIfRequired();
				if (pin === "cancelled") {
					return { cancelled: true } as const;
				}
				await api.repairs.refund(repairJobId, parsedAmount, detailInput.reason.trim() || null, pin);
				await Promise.all([
					loadInvoices(),
					selectedInvoiceId === invoice.id ? loadInvoiceDetail(invoice.id) : Promise.resolve(),
					refreshBootstrap(),
					loadReports(),
				]);
			}, t("invoices.repairRefunded"));
			return;
		}

		addToast("error", t("invoices.refundAvailableForSaleOrRepairOnly"));
	};
	const handleConfirmItemRefund = () => {
		if (!itemRefundInvoice?.saleId || !Array.isArray(itemRefundInvoice?.sale?.items)) {
			addToast("error", t("invoices.refundAvailableForSaleOrRepairOnly"));
			closeItemRefundModal();
			return;
		}

		const refundItems: Array<{
			saleItemId: number;
			quantity: number;
			condition: "RESALABLE";
		}> = [];
		for (const selection of itemRefundSelections) {
			const quantity = Number.parseInt(selection.quantity || "0", 10);
			if (!Number.isFinite(quantity) || quantity < 0) {
				addToast("error", localizeErrorMessage(uiLanguage, "validation.quantityWholeNumberZeroOrGreater"));
				return;
			}
			if (quantity === 0) {
				continue;
			}
			const saleItem = itemRefundInvoice.sale.items.find((item) => item.id === selection.saleItemId);
			if (!saleItem) {
				addToast("error", localizeErrorMessage(uiLanguage, "validation.returnItemNotFound"));
				return;
			}
			const remainingRefundableQuantity = getRemainingRefundableQuantity(itemRefundInvoice, saleItem);
			if (quantity > remainingRefundableQuantity) {
				addToast("error", localizeErrorMessage(uiLanguage, "validation.returnQuantityExceedsAvailable"));
				return;
			}
			refundItems.push({
				saleItemId: selection.saleItemId,
				quantity,
				condition: "RESALABLE",
			});
		}

		if (refundItems.length < 1) {
			addToast("error", localizeErrorMessage(uiLanguage, "validation.returnItemsRequired"));
			return;
		}

		const reason = itemRefundReasonValue.trim();
		const invoice = itemRefundInvoice;
		const saleId = invoice.saleId;
		if (!saleId) {
			addToast("error", t("invoices.refundAvailableForSaleOrRepairOnly"));
			return;
		}
		closeItemRefundModal();
		void runTask(async () => {
			const pin = await requestRefundPinIfRequired();
			if (pin === "cancelled") {
				return { cancelled: true } as const;
			}
			await api.sales.returnItems({
				saleId,
				reason: reason || null,
				paymentMethod: invoice.sale?.paymentMethod || null,
				pin,
				items: refundItems,
			});
			await Promise.all([
				loadSales(),
				loadInvoices(),
				selectedInvoiceId === invoice.id ? loadInvoiceDetail(invoice.id) : Promise.resolve(),
				loadInventory(500),
				refreshLowStock(),
				refreshBootstrap(),
				loadReports(),
			]);
		}, t("invoices.selectedItemsRefunded"));
	};

	const localText = (en: string, ar: string) => (uiLanguage === "ar" ? ar : en);
	const openInvoiceFromBarcode = useCallback(
		(rawCode: string) => {
			const scannedCode = normalizeBarcodeCode(rawCode);
			const invoiceNumber = scannedCode.toUpperCase().startsWith(INVOICE_BARCODE_PREFIX)
				? scannedCode.slice(INVOICE_BARCODE_PREFIX.length).trim()
				: scannedCode;
			if (invoiceNumber.length < 4) {
				return false;
			}
			void runTask(async () => {
				const result = await api.invoices.getAll({
					page: 1,
					pageSize: 20,
					invoiceNumber,
				});
				const normalizedInvoiceNumber = invoiceNumber.toLowerCase();
				const match = result.rows.find(
					(invoice) => `${invoice.invoiceNumber || ""}`.trim().toLowerCase() === normalizedInvoiceNumber,
				);
				if (!match) {
					addToast("error", t("invoices.invoiceNotFoundForBarcode"));
					return;
				}
				setTopSearch(invoiceNumber);
				setInvoiceQuery((prev) => ({
					...prev,
					page: 1,
					search: invoiceNumber,
					invoiceNumber: "",
					customerName: "",
				}));
				setSelectedInvoiceId(match.id);
				await loadInvoiceDetail(match.id);
				addToast("success", t("invoices.invoiceOpenedFromBarcode"));
			});
			return true;
		},
		[addToast, api.invoices, loadInvoiceDetail, runTask, setInvoiceQuery, setSelectedInvoiceId, setTopSearch, t],
	);

	useEffect(() => {
		const onInvoiceScannerKeyDown = (event: KeyboardEvent) => {
			if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) {
				return;
			}
			const target = event.target as HTMLElement | null;
			const isTopSearchInput = target instanceof HTMLInputElement && target.id === "topbar-search";
			const isEditableTarget =
				target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target?.isContentEditable;
			if (isEditableTarget && !isTopSearchInput) {
				return;
			}

			const now = performance.now();
			if (now - invoiceScannerLastInputAtRef.current > INVOICE_SCANNER_RESET_MS) {
				invoiceScannerBufferRef.current = "";
			}
			invoiceScannerLastInputAtRef.current = now;

			if (event.key === "Enter" || event.key === "Tab") {
				const scannedCode = invoiceScannerBufferRef.current;
				invoiceScannerBufferRef.current = "";
				if (openInvoiceFromBarcode(scannedCode)) {
					event.preventDefault();
				}
				return;
			}

			if (event.key.length !== 1) {
				return;
			}
			invoiceScannerBufferRef.current += normalizeBarcodeDigits(event.key);
			if (invoiceScannerBufferRef.current.length > INVOICE_SCANNER_MAX_LENGTH) {
				invoiceScannerBufferRef.current = invoiceScannerBufferRef.current.slice(-INVOICE_SCANNER_MAX_LENGTH);
			}
		};

		window.addEventListener("keydown", onInvoiceScannerKeyDown, true);
		return () => {
			window.removeEventListener("keydown", onInvoiceScannerKeyDown, true);
			invoiceScannerBufferRef.current = "";
		};
	}, [openInvoiceFromBarcode]);

	const invoiceRows: InvoiceWithRelations[] = invoices.rows || [];
	const getInvoiceTypeLabel = (invoice: InvoiceWithRelations) =>
		invoice.repairJobId ? t("invoices.repairType") : invoice.saleId ? t("invoices.saleType") : t("invoices.manualType");
	const getInvoicePaymentMethod = (invoice: InvoiceWithRelations) =>
		invoice.sale?.paymentMethod || invoice.sale?.payments?.[0]?.method || t("common.cash");
	const getStatusTone = (status: string) => {
		switch (status) {
			case "PAID":
				return "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300";
			case "PARTIAL":
			case "SENT":
				return "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300";
			case "VOID":
				return "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300";
			case "DRAFT":
				return "border-slate-500/30 bg-slate-500/10 text-slate-700 dark:text-slate-300";
			default:
				return "border-indigo-500/30 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300";
		}
	};
	const resetInvoiceFilters = () => {
		setTopSearch("");
		setInvoiceQuery((prev) => ({
			...prev,
			page: 1,
			search: "",
			invoiceNumber: "",
			customerName: "",
			status: "",
			type: "",
			paymentMethod: "",
			dueOnly: false,
			refundedOnly: false,
			from: "",
			to: "",
		}));
	};
	const summary = useMemo(() => {
		const rows = invoiceRows;
		return rows.reduce(
			(acc: InvoiceSummary, invoice: InvoiceWithRelations) => {
				const total = toNumber(invoice.total, 0);
				const paid = toNumber(invoice.amountPaid, 0);
				const due = toNumber(invoice.amountDue, 0);
				acc.totalSales += total;
				acc.totalPaid += paid;
				acc.totalDue += due;
				if (due > 0.0001 && invoice.status !== "VOID") {
					acc.unpaidCount += 1;
				}
				if (invoice.status === "VOID") {
					acc.voidCount += 1;
				}
				if (invoiceHasRefundedItems(invoice)) {
					acc.refundedCount += 1;
				}
				return acc;
			},
			{
				count: invoices.total || rows.length,
				totalSales: 0,
				totalPaid: 0,
				totalDue: 0,
				unpaidCount: 0,
				voidCount: 0,
				refundedCount: 0,
			},
		);
	}, [invoiceHasRefundedItems, invoiceRows, invoices.total, toNumber]);
	if (!bootstrap) {
		return null;
	}
	const paymentOptions = (bootstrap.enums.paymentMethod || []).map((method: string) => ({
		value: method,
		label: getPaymentLabel(method, t),
	}));
	const statusOptions = (bootstrap.enums.invoiceStatus || []).map((status: string) => ({
		value: status,
		label: invoicestatus(status, t),
	}));
	const typeOptions = [
		{ value: "sale", label: t("invoices.saleType") },
		{ value: "repair", label: t("invoices.repairType") },
	];
	const hasActiveFilters = Boolean(
		invoiceQuery.search ||
			invoiceQuery.invoiceNumber ||
			invoiceQuery.customerName ||
			invoiceQuery.status ||
			invoiceQuery.type ||
			invoiceQuery.paymentMethod ||
			invoiceQuery.dueOnly ||
			invoiceQuery.refundedOnly ||
			invoiceQuery.from ||
			invoiceQuery.to,
	);
	const renderStatusBadge = (status: string) => (
		<span
			className={cn(
				"inline-flex items-center rounded-full border px-2.5 py-1 font-semibold text-xs",
				getStatusTone(status),
			)}
		>
			{invoicestatus(status, t)}
		</span>
	);
	const updateSelectedInvoiceStatus = (nextStatus: string) => {
		if (!selectedInvoice || !nextStatus || nextStatus === selectedInvoice.status) {
			return;
		}
		if (
			nextStatus === "VOID" &&
			!window.confirm(
				`${localText("Mark this invoice as void?", "هل تريد تعليم هذه الفاتورة كملغاة؟")} ${selectedInvoice.invoiceNumber}`,
			)
		) {
			return;
		}
		if (!isInvoiceStatus(nextStatus)) {
			return;
		}
		void runTask(async () => {
			await api.invoices.updateStatus(selectedInvoice.id, nextStatus);
			await Promise.all([loadInvoiceDetail(selectedInvoice.id), loadInvoices(), refreshBootstrap(), loadReports()]);
		}, t("invoices.invoiceStatusUpdated"));
	};

	return (
		<>
			<div className="app-page-fill flex min-h-0 flex-1 animate-page flex-col gap-4">
				<div className="flex flex-wrap items-center justify-between gap-3">
					<div>
						<h2 className="font-semibold text-2xl text-gray-950 dark:text-white">{t("nav.invoices")}</h2>
						<p className={`text-sm ${MUTED_TEXT}`}>
							{localText("Sales, repair invoices, payments and returns", "فواتير البيع والصيانة والمدفوعات والمرتجعات")}
						</p>
					</div>
					<button
						type="button"
						onClick={() => openCreateInvoiceModal()}
						className="inline-flex items-center gap-2 rounded-lg bg-green-600 px-4 py-2 font-bold text-sm text-white shadow-sm transition hover:bg-green-700"
					>
						<PlusCircle className="size-5" />
						{t("invoices.createInvoice")}
					</button>
				</div>

				<div className="grid grid-cols-2 gap-3 xl:grid-cols-6">
					{[
						{
							label: localText("Total invoices", "إجمالي الفواتير"),
							value: summary.count,
						},
						{
							label: localText("Total sales", "إجمالي المبيعات"),
							value: money(summary.totalSales),
						},
						{
							label: localText("Total paid", "إجمالي المدفوع"),
							value: money(summary.totalPaid),
						},
						{
							label: localText("Total due", "إجمالي المتبقي"),
							value: money(summary.totalDue),
						},
						{
							label: localText("Unpaid", "غير مدفوعة"),
							value: summary.unpaidCount,
						},
						{
							label: localText("Void/returns", "ملغاة/مرتجعة"),
							value: `${summary.voidCount}/${summary.refundedCount}`,
						},
					].map((item) => (
						<div key={item.label} className={`${CARD_CLASS} p-3`}>
							<p className={`font-medium text-xs ${MUTED_TEXT}`}>{item.label}</p>
							<p className="mt-1 font-bold text-gray-950 text-xl dark:text-white">{item.value}</p>
						</div>
					))}
				</div>

				<div className={`${CARD_CLASS} p-3`}>
					<div className="flex flex-wrap items-center justify-end gap-3">
						<div className="flex items-center gap-2">
							<button
								type="button"
								onClick={() => setAreAdvancedFiltersOpen((prev) => !prev)}
								className="inline-flex h-10 items-center gap-2 rounded-md border border-gray-200 bg-white px-3 font-medium text-gray-700 text-sm transition hover:border-main dark:border-[#2a2a35] dark:bg-[#0f0f10] dark:text-white"
							>
								{areAdvancedFiltersOpen ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
								{localText("Advanced", "فلاتر متقدمة")}
							</button>
							<button
								type="button"
								onClick={resetInvoiceFilters}
								disabled={!hasActiveFilters}
								className="inline-flex h-10 items-center gap-2 rounded-md border border-gray-200 bg-white px-3 font-medium text-gray-700 text-sm transition hover:border-red-400 disabled:cursor-not-allowed disabled:opacity-50 dark:border-[#2a2a35] dark:bg-[#0f0f10] dark:text-white"
							>
								<FilterX className="size-4" />
								{t("common.clear")}
							</button>
						</div>
					</div>
					{areAdvancedFiltersOpen ? (
						<div className="mt-3 grid grid-cols-1 gap-3 border-gray-200 border-t pt-3 md:grid-cols-2 xl:grid-cols-4 dark:border-[#2a2a35]">
							<ComboBox
								label={t("common.status")}
								value={invoiceQuery.status || ""}
								onChange={(nextValue) =>
									setInvoiceQuery((prev) => ({
										...prev,
										page: 1,
										status: nextValue,
									}))
								}
								options={statusOptions}
								placeholder={t("invoices.allStatuses")}
								ariaLabel={t("common.status")}
								allowCustomValue={false}
							/>
							<ComboBox
								label={t("common.type")}
								value={invoiceQuery.type || ""}
								onChange={(nextValue) =>
									setInvoiceQuery((prev) => ({
										...prev,
										page: 1,
										type: nextValue,
									}))
								}
								options={typeOptions}
								placeholder={t("invoices.allTypes")}
								ariaLabel={t("common.type")}
								allowCustomValue={false}
							/>
							<ComboBox
								label={localText("Payment method", "طريقة الدفع")}
								value={invoiceQuery.paymentMethod || ""}
								onChange={(nextValue) =>
									setInvoiceQuery((prev) => ({
										...prev,
										page: 1,
										paymentMethod: nextValue,
									}))
								}
								options={paymentOptions}
								placeholder={localText("All methods", "كل طرق الدفع")}
								ariaLabel={localText("Payment method", "طريقة الدفع")}
								allowCustomValue={false}
							/>
							<div className="grid grid-cols-2 gap-2">
								<label className="space-y-1">
									<span className={`font-medium text-xs ${MUTED_TEXT}`}>{fromDateLabel}</span>
									<input
										aria-label={fromDateLabel}
										type="date"
										value={invoiceQuery.from}
										onChange={(event) =>
											setInvoiceQuery((prev) => ({
												...prev,
												page: 1,
												from: event.target.value,
											}))
										}
										className={FIELD_CLASS}
									/>
								</label>
								<label className="space-y-1">
									<span className={`font-medium text-xs ${MUTED_TEXT}`}>{toDateLabel}</span>
									<input
										aria-label={toDateLabel}
										type="date"
										value={invoiceQuery.to}
										onChange={(event) =>
											setInvoiceQuery((prev) => ({
												...prev,
												page: 1,
												to: event.target.value,
											}))
										}
										className={FIELD_CLASS}
									/>
								</label>
							</div>
							<label className="flex items-center gap-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-gray-700 text-sm dark:border-[#2a2a35] dark:bg-[#0f0f10] dark:text-white">
								<input
									type="checkbox"
									checked={Boolean(invoiceQuery.dueOnly)}
									onChange={(event) =>
										setInvoiceQuery((prev) => ({
											...prev,
											page: 1,
											dueOnly: event.target.checked,
										}))
									}
								/>
								{localText("Due amount only", "الفواتير ذات المتبقي فقط")}
							</label>
							<label className="flex items-center gap-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-gray-700 text-sm dark:border-[#2a2a35] dark:bg-[#0f0f10] dark:text-white">
								<input
									type="checkbox"
									checked={Boolean(invoiceQuery.refundedOnly)}
									onChange={(event) =>
										setInvoiceQuery((prev) => ({
											...prev,
											page: 1,
											refundedOnly: event.target.checked,
										}))
									}
								/>
								{localText("Returned invoices only", "الفواتير المرتجعة فقط")}
							</label>
						</div>
					) : null}
				</div>

				<div className="app-page-split grid min-h-0 flex-1 grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_480px]">
					<div className="div">
						<div className={`${CARD_CLASS} app-table-panel overflow-hidden`}>
							<div className="app-table-scroll flex-1 overflow-auto">
								<table className="w-full text-sm">
									<thead className="sticky top-0 z-10 bg-gray-50 text-gray-500 text-md! uppercase dark:bg-[#0f0f10] dark:text-[#9ca3af]">
										<tr className="text-nowrap!">
											<th className="px-3 py-3 text-start">{t("invoices.invoiceNumber")}</th>
											<th className="px-3 py-3 text-start">{t("common.date")}</th>
											<th className="px-3 py-3 text-start">{t("common.customer")}</th>
											<th className="px-3 py-3 text-start">{t("common.type")}</th>
											<th className="px-3 py-3 text-end">{t("common.total")}</th>
											<th className="px-3 py-3 text-end">{t("invoices.amountPaid")}</th>
											<th className="px-3 py-3 text-end">{t("invoices.due")}</th>
											<th className="px-3 py-3 text-start">{t("common.status")}</th>
											{/* <th className="px-3 py-3 text-start">
												{localText("Payment", "الدفع")}
											</th> */}
											<th className="px-3 py-3 text-end">{t("common.actions")}</th>
										</tr>
									</thead>
									<tbody className="divide-y divide-gray-100 dark:divide-[#2a2a35]">
										{isLoading && invoiceRows.length < 1 ? (
											<tr>
												<td colSpan={10} className="px-3 py-12 text-center">
													<div className="mx-auto flex max-w-sm flex-col items-center gap-3 text-gray-500 dark:text-[#9ca3af]">
														<RefreshCcw className="size-6 animate-spin" />
														<p>{t("app.loading")}</p>
													</div>
												</td>
											</tr>
										) : null}
										{!isLoading && invoiceRows.length < 1 ? (
											<tr>
												<td colSpan={10} className="px-3 py-12 text-center">
													<div className="mx-auto max-w-md rounded-xl border border-gray-300 border-dashed p-6 text-gray-500 dark:border-[#2a2a35] dark:text-[#9ca3af]">
														<File className="mx-auto mb-3 size-8" />
														<p className="font-medium text-gray-800 dark:text-white">
															{hasActiveFilters
																? localText("No invoices match these filters", "لا توجد فواتير تطابق الفلاتر")
																: localText("No invoices yet", "لا توجد فواتير بعد")}
														</p>
													</div>
												</td>
											</tr>
										) : null}
										{invoiceRows.map((invoice) => (
											<tr
												key={invoice.id}
												onClick={() => setSelectedInvoiceId(invoice.id)}
												className={cn(
													"cursor-pointer bg-white text-gray-800 text-lg text-nowrap! transition hover:bg-gray-50 dark:bg-main-black dark:text-white dark:hover:bg-gray-800/70",
													selectedInvoiceId === invoice.id && "bg-indigo-50 dark:bg-gray-800",
												)}
											>
												<td className="px-3 py-3 font-semibold text-gray-950 text-sm dark:text-white">
													{invoice.invoiceNumber}
												</td>
												<td className={`whitespace-nowrap px-3 py-3 text-sm ${MUTED_TEXT}`}>
													{safeDateLabel(invoice.createdAt)}
												</td>
												<td className="px-3 py-3 font-bold text-md">{invoice.customer?.name || "-"}</td>
												<td className={`px-3 py-3 ${MUTED_TEXT}`}>{getInvoiceTypeLabel(invoice)}</td>
												<td className="whitespace-nowrap px-3 py-3 text-end font-semibold">{money(invoice.total)}</td>
												<td className="whitespace-nowrap px-3 py-3 text-end">{money(invoice.amountPaid)}</td>
												<td className="whitespace-nowrap px-3 py-3 text-end font-semibold">
													{money(invoice.amountDue)}
												</td>
												<td className="px-3 py-3">
													<div className="flex flex-col items-start gap-1">
														{renderStatusBadge(invoice.status)}
														{invoiceHasRefundedItems(invoice) ? (
															<span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 font-semibold text-[11px] text-amber-700 dark:text-amber-300">
																{t("invoices.hasRefundedItems")}
															</span>
														) : null}
													</div>
												</td>
												{/* <td className={`px-3 py-3 ${MUTED_TEXT}`}>
													{getPaymentLabel(getInvoicePaymentMethod(invoice), t)}
												</td> */}
												{/** biome-ignore lint/a11y/useKeyWithClickEvents: action cell stops row selection */}
												<td className="px-3 py-3" onClick={(event) => event.stopPropagation()}>
													<div className="flex justify-end gap-1">
														<button
															type="button"
															onClick={() => setSelectedInvoiceId(invoice.id)}
															className="rounded-md border border-gray-200 p-2 text-gray-700 hover:border-main dark:border-[#2a2a35] dark:text-white"
															aria-label={t("invoices.invoiceDetail")}
														>
															<Eye className="size-4" />
														</button>
														{invoice.status !== "PAID" && invoice.status !== "VOID" ? (
															<button
																type="button"
																onClick={() => {
																	void runTask(async () => {
																		await api.invoices.updateStatus(invoice.id, "PAID");
																		await Promise.all([
																			selectedInvoiceId === invoice.id
																				? loadInvoiceDetail(invoice.id)
																				: Promise.resolve(),
																			loadInvoices(),
																			refreshBootstrap(),
																			loadReports(),
																		]);
																	}, t("invoices.invoiceStatusUpdated"));
																}}
																className="rounded-md bg-emerald-600 px-2.5 py-1 font-semibold text-sm! text-white"
															>
																{t("common.receiptToPaid")}
															</button>
														) : null}
														<button
															type="button"
															onClick={() =>
																void runTask(
																	() => api.invoices.print(invoice.id, uiLanguage),
																	t("sales.receiptSentToPrinter"),
																)
															}
															className="rounded-md border border-gray-200 p-2 text-gray-700 hover:border-main dark:border-[#2a2a35] dark:text-white"
															aria-label={t("invoices.reprint")}
														>
															<Printer size={16} />
														</button>
														<button
															type="button"
															onClick={() => {
																if (
																	!window.confirm(`${t("invoices.deleteInvoiceConfirm")} ${invoice.invoiceNumber}?`)
																) {
																	return;
																}
																void runTask(async () => {
																	await api.invoices.delete(invoice.id);
																	if (selectedInvoiceId === invoice.id) {
																		setSelectedInvoiceId(null);
																		setSelectedInvoice(null);
																	}
																	await Promise.all([loadInvoices(), refreshBootstrap()]);
																}, t("invoices.invoiceDeleted"));
															}}
															className="rounded-md border border-red-500/40 p-2 text-red-600 hover:bg-red-500 hover:text-white dark:text-red-300"
															aria-label={t("common.delete")}
														>
															<Trash2 size={16} />
														</button>
													</div>
												</td>
											</tr>
										))}
									</tbody>
								</table>
							</div>
							<Pager
								page={invoices.page}
								totalPages={invoices.totalPages}
								onPageChange={(nextPage) => setInvoiceQuery((prev) => ({ ...prev, page: nextPage }))}
							/>
						</div>
					</div>

					<div className={`${CARD_CLASS} p-4`}>
						<div className="mb-4 flex items-center justify-between gap-2">
							<h3 className="flex-1 font-semibold text-gray-950 text-lg dark:text-white">
								{t("invoices.invoiceDetail")}
							</h3>
							{selectedInvoice ? renderStatusBadge(selectedInvoice.status) : null}
							{debitBadge(selectedInvoice) ? (
								<p className="inline-flex rounded-full border border-amber-500/40 bg-amber-500/10 px-3 py-1 font-semibold text-amber-700 text-xs dark:text-amber-300">
									{debitBadge(selectedInvoice)}
								</p>
							) : null}
						</div>
						{selectedInvoice ? (
							<div className="space-y-4">
								<div>
									<p className="font-bold text-2xl text-gray-950 dark:text-white">{selectedInvoice.invoiceNumber}</p>
									<p className={MUTED_TEXT}>
										{selectedInvoice.customer?.name || "-"} · {getInvoiceTypeLabel(selectedInvoice)}
									</p>
								</div>
								<div className="grid grid-cols-3 gap-2">
									{[
										{
											label: t("common.total"),
											value: money(selectedInvoice.total),
										},
										{
											label: t("invoices.amountPaid"),
											value: money(selectedInvoice.amountPaid),
										},
										{
											label: t("invoices.due"),
											value: money(selectedInvoice.amountDue),
										},
									].map((item) => (
										<div key={item.label} className="rounded-lg bg-gray-50 p-3 dark:bg-[#0f0f10]">
											<p className={`text-[11px] ${MUTED_TEXT}`}>{item.label}</p>
											<p className="mt-1 font-bold text-gray-950 text-sm dark:text-white">{item.value}</p>
										</div>
									))}
								</div>
								<div className="grid grid-cols-2 gap-2 text-sm">
									<p className={MUTED_TEXT}>
										{t("invoices.cashier")}:{" "}
										<span className="text-gray-900 dark:text-white">{selectedInvoice.cashierName || "-"}</span>
									</p>
									<p className={MUTED_TEXT}>
										{t("invoices.dueDate")}:{" "}
										<span className="text-gray-900 dark:text-white">{safeDateLabel(selectedInvoice.dueDate)}</span>
									</p>
									<p className={MUTED_TEXT}>
										{localText("Payment", "الدفع")}:{" "}
										<span className="text-gray-900 dark:text-white">
											{getPaymentLabel(getInvoicePaymentMethod(selectedInvoice), t)}
										</span>
									</p>
									<p className={MUTED_TEXT}>
										{t("common.date")}:{" "}
										<span className="text-gray-900 dark:text-white">{safeDateLabel(selectedInvoice.createdAt)}</span>
									</p>
								</div>
								{selectedInvoice?.sale?.notes && (
									<div className="rounded-lg bg-gray-100/60 p-2 py-2 text-black text-md dark:bg-black dark:text-white">
										<span className="text-gray-600 text-sm dark:text-gray-400">{t("common.notes")}:- </span>
										{selectedInvoice?.sale?.notes}
									</div>
								)}

								{selectedInvoice?.repairJob ? (
									<button
										className="inline-flex w-full items-center gap-x-2 overflow-hidden rounded-md border border-main bg-white px-0 py-0 font-bold! text-main text-sm dark:bg-main-black dark:text-white"
										type="button"
										onClick={() => {
											if (selectedInvoice?.repairJob?.id) {
												openRepairDetail(selectedInvoice.repairJob.id);
											}
										}}
									>
										<Wrench className="size-10 bg-main p-2 text-white" />
										{t("customers.openRepairJob")} {selectedInvoice?.repairJob?.ticketNumber}
									</button>
								) : null}
								{(selectedInvoice?.sale?.items?.length || 0) > 0 ? (
									<div className="border-gray-200 border-t pt-3 dark:border-[#2a2a35]">
										<p className="mb-2 font-semibold text-gray-950 text-sm dark:text-white">{t("sales.items")}</p>
										<ul className="max-h-44 space-y-2 overflow-y-auto pr-1 text-sm">
											{(selectedInvoice.sale?.items || []).map((item: SaleItem) => {
												const returnedQuantity = getReturnedQuantityForSaleItem(selectedInvoice, item.id);
												const isFullyRefunded =
													returnedQuantity >= Number(item.quantity || 0) && Number(item.quantity || 0) > 0;
												return (
													<li
														key={item.id}
														className="flex items-center justify-between gap-2 rounded-lg bg-gray-50 p-2 dark:bg-[#0f0f10]"
													>
														<div className="min-w-0">
															<p
																className={cn(
																	"truncate font-medium text-gray-950 dark:text-white",
																	isFullyRefunded && "line-through opacity-70",
																)}
															>
																{item.inventoryItem?.name || "-"}
															</p>
															<p className={MUTED_TEXT}>
																{item.quantity} x {money(item.unitPrice)}
															</p>
														</div>
														<div className="text-end">
															<p className="font-semibold text-gray-950 dark:text-white">{money(item.subtotal)}</p>
															{returnedQuantity > 0 ? (
																<p className="text-amber-600 text-xs dark:text-amber-300">
																	{returnedQuantity}/{item.quantity}
																</p>
															) : null}
														</div>
													</li>
												);
											})}
										</ul>
									</div>
								) : null}
								{(selectedInvoice.repairJob?.parts?.length || 0) > 0 ? (
									<div className="border-gray-200 border-t pt-3 dark:border-[#2a2a35]">
										<p className="mb-2 font-semibold text-gray-950 text-sm dark:text-white">
											{t("repairDetail.partsUsed") || "Parts"}
										</p>
										<ul className="max-h-44 space-y-2 overflow-y-auto pr-1 text-sm">
											{(selectedInvoice.repairJob?.parts || []).map((part: RepairJobPart) => (
												<li key={part.id} className="flex justify-between rounded-lg bg-gray-50 p-2 dark:bg-[#0f0f10]">
													<span className="truncate text-gray-950 dark:text-white">
														{part.partName || part.inventoryItem?.name || "-"}
													</span>
													<span className="font-semibold text-gray-950 dark:text-white">
														{money(Number(part.unitCost || 0) * Number(part.quantity || 1))}
													</span>
												</li>
											))}
										</ul>
									</div>
								) : null}
								{(selectedInvoice.repairJob?.services?.length || 0) > 0 ? (
									<div className="border-gray-200 border-t pt-3 dark:border-[#2a2a35]">
										<p className="mb-2 font-semibold text-gray-950 text-sm dark:text-white">
											{t("repairDetail.services") || "Services"}
										</p>
										<ul className="max-h-44 space-y-2 overflow-y-auto pr-1 text-sm">
											{(selectedInvoice.repairJob?.services || []).map((service: RepairJobService) => (
												<li
													key={service.id}
													className="flex justify-between rounded-lg bg-gray-50 p-2 dark:bg-[#0f0f10]"
												>
													<span className="truncate text-gray-950 dark:text-white">{service.name || "-"}</span>
													<span className="font-semibold text-gray-950 dark:text-white">
														{money(Number(service.unitPrice || 0) * Number(service.quantity || 1))}
													</span>
												</li>
											))}
										</ul>
									</div>
								) : null}
								<label className="space-y-1">
									<span className={`font-medium text-xs ${MUTED_TEXT}`}>{t("common.status")}</span>
									<select
										aria-label={t("common.status")}
										value={selectedInvoice.status}
										onChange={(event) => updateSelectedInvoiceStatus(event.target.value)}
										className={cn(FIELD_CLASS, "mb-10 text-sm!")}
									>
										{bootstrap.enums.invoiceStatus.map((status: string) => (
											<option key={status} value={status}>
												{invoicestatus(status, t)}
											</option>
										))}
									</select>
								</label>
								<div className="grid grid-cols-2 gap-2">
									<button
										type="button"
										onClick={() => openEditInvoiceModal(selectedInvoice)}
										className="inline-flex items-center justify-center gap-2 rounded-md bg-main px-3 py-2 font-medium text-sm text-white"
									>
										<Edit className="size-4" />
										{t("invoices.editInvoice")}
									</button>
									<button
										type="button"
										onClick={() =>
											void runTask(
												() => api.invoices.generatePdf(selectedInvoice.id, uiLanguage).then(() => undefined),
												t("invoices.invoicePdfGenerated"),
											)
										}
										className="inline-flex items-center justify-center gap-2 rounded-md bg-main px-3 py-2 font-medium text-sm text-white"
									>
										<File className="size-4" />
										{t("invoices.generatePdf")}
									</button>
									<button
										type="button"
										onClick={() =>
											void runTask(
												() => api.invoices.print(selectedInvoice.id, uiLanguage),
												t("sales.receiptSentToPrinter"),
											)
										}
										className="inline-flex items-center justify-center gap-2 rounded-md bg-main px-3 py-2 font-medium text-sm text-white"
									>
										<PrinterIcon className="size-4" />
										{t("invoices.reprint")}
									</button>
									{canIssueRefund && (selectedInvoice.saleId || selectedInvoice.repairJobId) ? (
										<button
											type="button"
											onClick={() => handleRefundInvoice(selectedInvoice)}
											disabled={selectedInvoice.status === "VOID"}
											className="inline-flex items-center justify-center gap-2 rounded-md border border-amber-500 bg-amber-500/15 px-3 py-2 font-medium text-amber-800 text-sm disabled:cursor-not-allowed disabled:opacity-50 dark:text-amber-200"
										>
											<BanknoteArrowDown className="size-4" />
											{t("common.refund")}
										</button>
									) : null}
									{canIssueRefund && selectedInvoice.saleId && (selectedInvoice.sale?.items?.length || 0) > 1 ? (
										<button
											type="button"
											onClick={() => openItemRefundModal(selectedInvoice)}
											disabled={selectedInvoice.status === "VOID"}
											className="inline-flex items-center justify-center gap-2 rounded-md border border-emerald-500 bg-emerald-500/15 px-3 py-2 font-medium text-emerald-800 text-sm disabled:cursor-not-allowed disabled:opacity-50 dark:text-emerald-200"
										>
											<ListChecksIcon className="size-4" />
											{t("invoices.refundSelectedItems")}
										</button>
									) : null}
									<button
										type="button"
										onClick={() => {
											if (!window.confirm(`${t("invoices.deleteInvoiceConfirm")} ${selectedInvoice.invoiceNumber}?`))
												return;
											void runTask(async () => {
												await api.invoices.delete(selectedInvoice.id);
												setSelectedInvoiceId(null);
												setSelectedInvoice(null);
												await Promise.all([loadInvoices(), refreshBootstrap(), loadReports()]);
											}, t("invoices.invoiceDeleted"));
										}}
										className="inline-flex items-center justify-center gap-2 rounded-md bg-red-600 px-3 py-2 font-medium text-sm text-white"
									>
										<Trash2 className="size-4" />
										{t("common.delete")}
									</button>
								</div>
							</div>
						) : (
							<div className="rounded-xl border border-gray-300 border-dashed p-6 text-center text-gray-500 text-sm dark:border-[#2a2a35] dark:text-[#9ca3af]">
								<Eye className="mx-auto mb-2 size-8" />
								{t("invoices.selectInvoiceRow")}
							</div>
						)}
					</div>
				</div>
			</div>
			<Modal title={t("common.refund")} open={isRefundPinModalOpen} onClose={() => closeRefundPinModal("cancelled")}>
				<div className="space-y-3">
					<p className="text-black text-lg dark:text-white">{t("invoices.refundPinPrompt")}</p>
					<label className="space-y-1">
						<span className="text-[#9ca3af] text-md">PIN</span>
						<input
							type="password"
							inputMode="numeric"
							value={refundPinValue}
							onChange={(event) => {
								setRefundPinValue(event.target.value);
								if (refundPinError) {
									setRefundPinError("");
								}
							}}
							onKeyDown={(event) => {
								if (event.key !== "Enter") {
									return;
								}
								closeRefundPinModal(refundPinValue.trim());
							}}
							className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
						/>
					</label>
					{refundPinError ? <p className="text-[#ef4444] text-xs">{refundPinError}</p> : null}
					<div className="flex justify-end gap-2 pt-10">
						<button
							type="button"
							onClick={() => closeRefundPinModal("cancelled")}
							className="rounded-md border border-[#2a2a35] px-3 py-1.5 text-xs"
						>
							{t("common.cancel")}
						</button>
						<button
							type="button"
							onClick={() => {
								closeRefundPinModal(refundPinValue.trim());
							}}
							className="rounded-md bg-main px-3 py-1.5 font-medium text-white text-xs"
						>
							{t("common.save")}
						</button>
					</div>
				</div>
			</Modal>
			<Modal
				title={t("common.refund")}
				open={isRefundDetailModalOpen}
				onClose={() => closeRefundDetailModal("cancelled")}
			>
				<div className="space-y-3">
					<label className="space-y-1 pb-10">
						<span className="text-[#9ca3af] text-lg">{t("invoices.refundAmountPrompt")}</span>
						<input
							type="number"
							step="0.01"
							max={refundMaxAmount}
							value={refundAmountValue}
							onChange={(event) => setRefundAmountValue(event.target.value)}
							className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
						/>
					</label>
					<label className="space-y-1">
						<span className="text-[#9ca3af] text-lg">{t("invoices.refundReasonOptional")}</span>
						<input
							type="text"
							value={refundReasonValue}
							onChange={(event) => setRefundReasonValue(event.target.value)}
							onKeyDown={(event) => {
								if (event.key === "Enter") {
									closeRefundDetailModal({
										amount: Number.parseFloat(refundAmountValue),
										reason: refundReasonValue,
									});
								}
							}}
							className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
						/>
					</label>
					<div className="flex justify-end gap-2 pt-10">
						<button
							type="button"
							onClick={() => closeRefundDetailModal("cancelled")}
							className="rounded-md border border-[#2a2a35] px-3 py-1.5 text-xs"
						>
							{t("common.cancel")}
						</button>
						<button
							type="button"
							onClick={() => {
								closeRefundDetailModal({
									amount: Number.parseFloat(refundAmountValue),
									reason: refundReasonValue,
								});
							}}
							className="rounded-md bg-main px-3 py-1.5 font-medium text-white text-xs"
						>
							{t("common.save")}
						</button>
					</div>
				</div>
			</Modal>
			<Modal title={t("invoices.refundSelectedItems")} open={isItemRefundModalOpen} onClose={closeItemRefundModal}>
				<div className="space-y-4">
					{(() => {
						const preview = getItemRefundPreview(itemRefundInvoice);
						return (
							<div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3">
								<p className="font-extrabold text-[#f1f1f3] text-md">{t("invoices.refundPreview")}</p>
								<div className="mt-2 grid grid-cols-2 gap-2 text-gray-500 text-md dark:text-gray-400">
									<p>
										{t("invoices.refundSelectedSubtotal")}:{" "}
										<span className="font-extrabold text-main! dark:text-white">{money(preview.refundSubtotal)}</span>
									</p>
									<p>
										{t("invoices.refundDiscountShare")}:{" "}
										<span className="font-extrabold text-main! dark:text-white">
											{money(preview.refundedDiscountAmount)}
										</span>
									</p>
									<p>
										{t("invoices.refundCalculatedAmount")}:{" "}
										<span className="font-extrabold text-main! dark:text-white">{money(preview.refundAmount)}</span>
									</p>
									<p>
										{t("invoices.refundNextInvoiceTotal")}:{" "}
										<span className="font-extrabold text-main! dark:text-white">{money(preview.nextTotal)}</span>
									</p>
								</div>
							</div>
						);
					})()}
					<p className="text-[#9ca3af] text-sm">{t("invoices.selectItemsToRefund")}</p>
					<div className="max-h-[50vh] space-y-3 overflow-y-auto pr-1">
						{itemRefundInvoice?.sale?.items?.map((item: SaleItem) => {
							const returnedQuantity = getReturnedQuantityForSaleItem(itemRefundInvoice, item.id);
							const remainingRefundableQuantity = getRemainingRefundableQuantity(itemRefundInvoice, item);
							const selectedQuantity =
								itemRefundSelections.find((entry) => entry.saleItemId === item.id)?.quantity || "0";
							return (
								<div key={item.id} className="rounded-lg border border-[#2a2a35] p-3">
									<div className="flex items-start justify-between gap-3">
										<div>
											<p className="font-medium text-[#f1f1f3] text-sm">{item.inventoryItem?.name || "-"}</p>
											<p className="text-[#9ca3af] text-xs">
												{item.quantity} x {money(item.unitPrice)}
											</p>
											<p className="text-[#9ca3af] text-xs">
												{t("invoices.availableToRefund")}: {remainingRefundableQuantity}
											</p>
											<p className="text-[#9ca3af] text-xs">
												{t("invoices.returnedAlready")}: {returnedQuantity}
											</p>
										</div>
										<label className="flex min-w-27.5 flex-col gap-1 text-[#9ca3af] text-xs">
											<span>{t("invoices.refundQuantity")}</span>
											<input
												type="number"
												min="0"
												max={remainingRefundableQuantity}
												step="1"
												value={selectedQuantity}
												onChange={(event) => updateItemRefundQuantity(item.id, event.target.value)}
												className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-2 py-1 text-[#f1f1f3] text-sm"
											/>
										</label>
									</div>
								</div>
							);
						})}
					</div>
					<label className="flex flex-col gap-1 text-[#9ca3af] text-sm">
						<span>{t("invoices.refundReasonOptional")}</span>
						<textarea
							value={itemRefundReasonValue}
							onChange={(event) => setItemRefundReasonValue(event.target.value)}
							placeholder={t("invoices.refundReasonOptional")}
							className="min-h-22 rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-[#f1f1f3] text-sm"
						/>
					</label>
					<div className="flex justify-end gap-2">
						<button
							type="button"
							onClick={closeItemRefundModal}
							className="rounded-md border border-[#2a2a35] px-4 py-2 text-[#9ca3af] text-sm"
						>
							{t("common.cancel")}
						</button>
						<button
							type="button"
							onClick={handleConfirmItemRefund}
							className="rounded-md bg-emerald-600 px-4 py-2 font-medium text-sm text-white"
						>
							{t("invoices.refundSelectedItems")}
						</button>
					</div>
				</div>
			</Modal>
		</>
	);
}

export default memo(InvoicesPage);
