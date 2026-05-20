import {
	CircleDollarSign,
	Clock3,
	FileText,
	PackageOpen,
	Plus,
	PlusCircle,
	RefreshCw,
	RotateCcw,
	Save,
	ShoppingBasket,
	Trash2,
	Truck,
	X,
} from "lucide-react";
import type React from "react";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { cn } from "../../lib/utils";
import type {
	ApiListResult,
	DataChangeEvent,
	InventoryItem,
	PurchaseOrder,
	Supplier,
} from "../../types/database";
import ComboBox from "../components/ComboBox";
import Modal from "../components/Modal";
import Pager from "../components/Pager";
import { useLang } from "../hooks/useLang";
import { formatShortcut, QUICK_ACTION_BY_CHANNEL } from "../quickActions";
import { useAppActionsStore } from "../stores/appActionsStore";
import { useUiStore } from "../stores/uiStore";

type DraftPurchaseOrderItem = {
	id: string;
	inventoryItemId: string;
	quantity: string;
	unitCost: string;
	sellPrice: string;
	priceChangeReason: string;
};

type PurchaseOrderRowError = Partial<
	Record<"inventoryItemId" | "quantity" | "unitCost" | "sellPrice", string>
>;

type PurchaseOrderFormErrors = {
	supplierId?: string;
	amountPaid?: string;
	items?: string;
	rows: Record<string, PurchaseOrderRowError>;
};

const HISTORY_DEFAULT_PAGE_SIZE = 12;
const HISTORY_PAGE_SIZE_OPTIONS = [12, 25, 50];

const createDraftItem = (): DraftPurchaseOrderItem => ({
	id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
	inventoryItemId: "",
	quantity: "1",
	unitCost: "0",
	sellPrice: "",
	priceChangeReason: "manual",
});

const PRICE_CHANGE_REASONS = [
	{
		value: "supplier_increase",
		en: "Supplier increase",
		ar: "زيادة من المورد",
		type: "increase",
	},
	{
		value: "supplier_decrease",
		en: "Supplier decrease",
		ar: "انخفاض من المورد",
		type: "decrease",
	},
	{
		value: "manual_adjustment",
		en: "Manual adjustment",
		ar: "تعديل يدوي",
		type: "manual",
	},
	{
		value: "supplier_discount",
		en: "Supplier discount",
		ar: "عرض / خصم من المورد",
		type: "decrease",
	},
	{
		value: "previous_error_correction",
		en: "Previous error correction",
		ar: "تصحيح خطأ سابق",
		type: "manual",
	},
	{ value: "other", en: "Other", ar: "سبب آخر", type: "manual" },
];

const parseNumber = (value: unknown, fallback = 0) => {
	const parsed = Number(value);
	return Number.isFinite(parsed) ? parsed : fallback;
};

const parsePositiveInteger = (value: string | number) => {
	const parsed = Number(value);
	if (!Number.isInteger(parsed) || parsed <= 0) {
		return null;
	}
	return parsed;
};

const parseNonNegativeNumber = (value: string | number) => {
	const parsed = Number(value);
	if (!Number.isFinite(parsed) || parsed < 0) {
		return null;
	}
	return parsed;
};

function PurchaseOrdersPage() {
	const { t } = useLang();
	const { uiLanguage, topSearch, quickActionRequest } = useUiStore(
		useShallow((state) => ({
			uiLanguage: state.uiLanguage,
			topSearch: state.topSearch,
			quickActionRequest: state.quickActionRequest,
		})),
	);
	const firstItemRef = useRef<HTMLInputElement | null>(null);
	const supplierFieldRef = useRef<HTMLDivElement | null>(null);
	const amountPaidRef = useRef<HTMLInputElement | null>(null);
	const rowFieldRefs = useRef<Record<string, HTMLDivElement | null>>({});
	const {
		runTask,
		api,
		refreshBootstrap,
		loadInventory,
		refreshLowStock,
		isAdmin,
		addToast,
	} = useAppActionsStore(
		useShallow((state) => ({
			runTask: state.actions.runTask,
			api: state.actions.api,
			refreshBootstrap: state.actions.refreshBootstrap,
			loadInventory: state.actions.loadInventory,
			refreshLowStock: state.actions.refreshLowStock,
			isAdmin: state.actions.isAdmin,
			addToast: state.actions.addToast,
		})),
	);

	const [isLoadingFormData, setIsLoadingFormData] = useState(false);
	const [isLoadingHistory, setIsLoadingHistory] = useState(false);
	const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([]);
	const [historyPage, setHistoryPage] = useState(1);
	const [historyPageSize, setHistoryPageSize] = useState(
		HISTORY_DEFAULT_PAGE_SIZE,
	);
	const [historyTotalPages, setHistoryTotalPages] = useState(1);
	const [historyTotal, setHistoryTotal] = useState(0);
	const [suppliers, setSuppliers] = useState<Supplier[]>([]);
	const [inventoryItems, setInventoryItems] = useState<InventoryItem[]>([]);
	const [debouncedSearch, setDebouncedSearch] = useState("");
	const [supplierId, setSupplierId] = useState("");
	const [notes, setNotes] = useState("");
	const [amountPaid, setAmountPaid] = useState("");
	const [payTarget, setPayTarget] = useState<{
		id: number;
		balance: number;
	} | null>(null);
	const [payInput, setPayInput] = useState("");
	const [draftItems, setDraftItems] = useState<DraftPurchaseOrderItem[]>([
		createDraftItem(),
	]);
	const [formErrors, setFormErrors] = useState<PurchaseOrderFormErrors>({
		rows: {},
	});
	const [quickSupplierOpen, setQuickSupplierOpen] = useState(false);
	const [quickSupplier, setQuickSupplier] = useState({
		name: "",
		contactPerson: "",
		phone: "",
	});

	const localText = (en: string, ar: string) => (uiLanguage === "ar" ? ar : en);
	const reasonLabel = (reasonValue: string) => {
		const reason = PRICE_CHANGE_REASONS.find(
			(item) => item.value === reasonValue,
		);
		return reason ? localText(reason.en, reason.ar) : reasonValue;
	};
	const reasonType = (reasonValue: string) =>
		PRICE_CHANGE_REASONS.find((item) => item.value === reasonValue)?.type ||
		"manual";
	const isRtl = uiLanguage === "ar";
	const errorTextClass =
		"mt-1 text-xs font-bold text-rose-600 dark:text-rose-400";
	const invalidInputClass =
		"border-rose-400 bg-rose-50 focus:border-rose-500 focus:ring-2 focus:ring-rose-500/20 dark:border-rose-500/70 dark:bg-rose-500/10";
	const formatDate = (value: string | null) => {
		if (!value) return "-";
		const parsed = new Date(value);
		if (Number.isNaN(parsed.getTime())) return value;
		return parsed.toLocaleString(uiLanguage === "ar" ? "ar-EG" : "en-US", {
			dateStyle: "medium",
			timeStyle: "short",
		});
	};
	const formatAmount = (value: number) =>
		new Intl.NumberFormat(uiLanguage === "ar" ? "ar-EG" : "en-US", {
			style: "currency",
			currency: "EGP",
			currencyDisplay: "symbol",
			minimumFractionDigits: 0,
			maximumFractionDigits: 2,
			numberingSystem: "latn",
		}).format(value);
	const statusLabel = (status: PurchaseOrder["status"]) => {
		if (status === "RECEIVED") return localText("Received", "تم الاستلام");
		if (status === "CANCELLED") return localText("Cancelled", "ملغي");
		return localText("Pending", "بانتظار الاستلام");
	};
	const paymentStatusLabel = (
		paymentStatus: PurchaseOrder["paymentStatus"],
	) => {
		if (paymentStatus === "PAID") return localText("Paid", "مدفوع");
		if (paymentStatus === "PARTIAL") return localText("Partial", "جزئي");
		return localText("Unpaid", "آجل");
	};

	const inventoryById = useMemo(
		() => new Map(inventoryItems.map((item) => [item.id, item])),
		[inventoryItems],
	);
	const supplierById = useMemo(
		() => new Map(suppliers.map((supplier) => [supplier.id, supplier])),
		[suppliers],
	);
	const supplierOptions = useMemo(
		() =>
			suppliers.map((supplier) => ({
				value: `${supplier.id}`,
				label: supplier.name,
				searchText: `${supplier.name} ${supplier.phone || ""} ${
					supplier.contactPerson || ""
				}`,
			})),
		[suppliers],
	);
	const inventoryOptions = useMemo(
		() =>
			inventoryItems.map((item) => ({
				value: `${item.id}`,
				label: item.name,
				searchText: `${item.sku} ${item.name} ${item.barcode || ""} ${
					item.brand || ""
				}`,
			})),
		[inventoryItems],
	);
	const getInventoryOptionsForRow = useCallback(
		(rowId: string) =>
			inventoryOptions.map((option) => ({
				...option,
				disabled: draftItems.some(
					(row) =>
						row.id !== rowId &&
						row.inventoryItemId &&
						row.inventoryItemId === option.value,
				),
			})),
		[draftItems, inventoryOptions],
	);

	const loadLookupData = useCallback(async () => {
		setIsLoadingFormData(true);
		try {
			const [supplierPayload, inventoryPayload] = await Promise.all([
				api.suppliers.getAll({ page: 1, pageSize: 500, sortBy: "name" }),
				api.inventory.getAll({ page: 1, pageSize: 1000, sortBy: "name" }),
			]);
			setSuppliers((supplierPayload as ApiListResult<Supplier>)?.rows || []);
			setInventoryItems(
				(inventoryPayload as ApiListResult<InventoryItem>)?.rows || [],
			);
		} catch {
			setSuppliers([]);
			setInventoryItems([]);
		} finally {
			setIsLoadingFormData(false);
		}
	}, [api]);

	const loadPurchaseOrderHistory = useCallback(
		async (pageNumber: number, searchValue: string, pageSize: number) => {
			setIsLoadingHistory(true);
			try {
				const payload = (await api.purchaseOrders.getAll({
					page: pageNumber,
					pageSize,
					search: searchValue || undefined,
				})) as ApiListResult<PurchaseOrder>;
				const nextTotalPages = Math.max(1, Number(payload?.totalPages || 1));
				if (pageNumber > nextTotalPages) {
					setHistoryTotal(Math.max(0, Number(payload?.total || 0)));
					setHistoryTotalPages(nextTotalPages);
					setHistoryPage(nextTotalPages);
					return;
				}
				setPurchaseOrders(payload?.rows || []);
				setHistoryTotal(Math.max(0, Number(payload?.total || 0)));
				setHistoryTotalPages(nextTotalPages);
			} catch {
				setPurchaseOrders([]);
				setHistoryTotal(0);
				setHistoryTotalPages(1);
			} finally {
				setIsLoadingHistory(false);
			}
		},
		[api],
	);

	useEffect(() => {
		void loadLookupData();
	}, [loadLookupData]);

	useEffect(() => {
		const timeoutId = window.setTimeout(() => {
			setDebouncedSearch(topSearch.trim());
			setHistoryPage(1);
		}, 250);
		return () => window.clearTimeout(timeoutId);
	}, [topSearch]);

	useEffect(() => {
		void loadPurchaseOrderHistory(
			historyPage,
			debouncedSearch,
			historyPageSize,
		);
	}, [historyPage, debouncedSearch, historyPageSize, loadPurchaseOrderHistory]);

	useEffect(() => {
		if (!api?.onDataChanged) {
			return;
		}
		return api.onDataChanged((payload: DataChangeEvent) => {
			const domains = new Set(payload?.domains || []);
			if (
				!domains.has("purchaseOrders") &&
				!domains.has("inventory") &&
				!domains.has("suppliers")
			) {
				return;
			}
			void Promise.all([
				loadPurchaseOrderHistory(historyPage, debouncedSearch, historyPageSize),
				loadLookupData(),
			]);
		});
	}, [
		api,
		debouncedSearch,
		historyPage,
		historyPageSize,
		loadLookupData,
		loadPurchaseOrderHistory,
	]);

	const patchDraftItem = (
		rowId: string,
		updater: (row: DraftPurchaseOrderItem) => DraftPurchaseOrderItem,
	) => {
		setDraftItems((prev) =>
			prev.map((row) => (row.id === rowId ? updater(row) : row)),
		);
	};

	const addDraftItem = () => {
		setDraftItems((prev) => [...prev, createDraftItem()]);
		window.setTimeout(() => firstItemRef.current?.focus(), 0);
	};

	const removeDraftItem = (rowId: string) => {
		setDraftItems((prev) => {
			if (prev.length <= 1) return [createDraftItem()];
			return prev.filter((row) => row.id !== rowId);
		});
		setFormErrors((prev) => {
			const nextRows = { ...prev.rows };
			delete nextRows[rowId];
			return { ...prev, rows: nextRows };
		});
	};

	const toRowSubtotal = (row: DraftPurchaseOrderItem) => {
		const quantity = parsePositiveInteger(row.quantity) ?? 0;
		const unitCost = parseNonNegativeNumber(row.unitCost) ?? 0;
		return quantity * unitCost;
	};

	const draftOrderTotal = useMemo(
		() => draftItems.reduce((sum, row) => sum + toRowSubtotal(row), 0),
		[draftItems],
	);
	const draftPieces = useMemo(
		() =>
			draftItems.reduce(
				(sum, row) => sum + (parsePositiveInteger(row.quantity) ?? 0),
				0,
			),
		[draftItems],
	);
	const draftExpectedProfit = useMemo(
		() =>
			draftItems.reduce((sum, row) => {
				const item = inventoryById.get(parseNumber(row.inventoryItemId, 0));
				const quantity = parsePositiveInteger(row.quantity) ?? 0;
				const unitCost = parseNonNegativeNumber(row.unitCost) ?? 0;
				const sellPrice =
					parseNonNegativeNumber(row.sellPrice) ??
					parseNumber(item?.sellPrice, 0);
				return sum + Math.max(0, sellPrice - unitCost) * quantity;
			}, 0),
		[draftItems, inventoryById],
	);
	const paidValue = parseNonNegativeNumber(amountPaid) ?? 0;
	const remainingValue = Math.max(0, draftOrderTotal - paidValue);
	const selectedSupplier = supplierById.get(parseNumber(supplierId, 0));
	const hasDraftPurchaseOrderData =
		Boolean(supplierId || notes.trim() || amountPaid.trim()) ||
		draftItems.some(
			(row) =>
				row.inventoryItemId.trim() ||
				row.quantity.trim() !== "1" ||
				row.unitCost.trim() !== "0" ||
				row.sellPrice.trim(),
		);
	const resetPurchaseOrderDraft = useCallback(() => {
		setSupplierId("");
		setNotes("");
		setAmountPaid("");
		setDraftItems([createDraftItem()]);
		setFormErrors({ rows: {} });
	}, []);

	useEffect(() => {
		if (quickActionRequest?.id !== "new-purchase-order") {
			return;
		}
		if (hasDraftPurchaseOrderData) {
			const shouldReset = window.confirm(
				localText(
					"A purchase order draft is already open. Reset it for a new purchase order?",
					"يوجد طلب شراء قيد الإدخال. هل تريد مسحه لبدء طلب جديد؟",
				),
			);
			if (!shouldReset) {
				return;
			}
		}
		resetPurchaseOrderDraft();
		window.setTimeout(() => {
			supplierFieldRef.current?.querySelector("input")?.focus();
		}, 0);
	}, [quickActionRequest?.sequence]);
	const historyTotals = useMemo(
		() =>
			purchaseOrders.reduce(
				(acc, order) => {
					const total = (order.items || []).reduce(
						(sum, item) => sum + item.quantity * parseNumber(item.unitCost, 0),
						0,
					);
					acc.total += total;
					acc.paid += order.amountPaid || 0;
					if (order.createdAt) {
						const today = new Date().toDateString();
						if (new Date(order.createdAt).toDateString() === today) {
							acc.today += total;
						}
					}
					return acc;
				},
				{ total: 0, paid: 0, today: 0 },
			),
		[purchaseOrders],
	);
	const historyDebt = Math.max(0, historyTotals.total - historyTotals.paid);
	const lastOrder = purchaseOrders[0];

	const clearPurchaseOrderError = (
		field: "supplierId" | "amountPaid" | "items",
	) => {
		setFormErrors((prev) => ({ ...prev, [field]: undefined }));
	};

	const clearPurchaseOrderRowError = (
		rowId: string,
		field: keyof PurchaseOrderRowError,
	) => {
		setFormErrors((prev) => ({
			...prev,
			rows: {
				...prev.rows,
				[rowId]: { ...prev.rows[rowId], [field]: undefined },
			},
		}));
	};

	const focusPurchaseOrderError = (
		target?:
			| { field: "supplierId" | "amountPaid" | "items" }
			| {
					rowId: string;
					field: keyof PurchaseOrderRowError;
			  },
	) => {
		window.setTimeout(() => {
			if (!target) return;
			if ("rowId" in target) {
				const rowElement = rowFieldRefs.current[target.rowId];
				rowElement
					?.querySelector<HTMLInputElement>(
						`[data-row-field="${target.field}"] input, [data-row-field="${target.field}"]`,
					)
					?.focus();
				return;
			}
			if (target.field === "supplierId") {
				supplierFieldRef.current
					?.querySelector<HTMLInputElement>("input")
					?.focus();
			}
			if (target.field === "amountPaid") {
				amountPaidRef.current?.focus();
			}
		}, 0);
	};

	const validatePurchaseOrder = () => {
		const errors: PurchaseOrderFormErrors = { rows: {} };
		const firstError: {
			value: {
				message: string;
				target: Parameters<typeof focusPurchaseOrderError>[0];
			} | null;
		} = { value: null };
		const setFirstError = (
			message: string,
			target: Parameters<typeof focusPurchaseOrderError>[0],
		) => {
			if (!firstError.value) firstError.value = { message, target };
		};

		// Common repairable examples: missing supplier, no products, invalid quantity,
		// invalid price, or trying to save an incomplete purchase order.
		const parsedSupplierId = parsePositiveInteger(supplierId);
		if (!parsedSupplierId) {
			errors.supplierId = t("validation.purchaseOrderSupplierRequired");
			setFirstError(errors.supplierId, { field: "supplierId" });
		}

		const selectedRows = draftItems.filter((row) => row.inventoryItemId.trim());
		if (selectedRows.length < 1) {
			errors.items = t("validation.purchaseOrderProductRequired");
			const firstRow = draftItems[0];
			if (firstRow) {
				errors.rows[firstRow.id] = {
					...(errors.rows[firstRow.id] || {}),
					inventoryItemId: errors.items,
				};
				setFirstError(errors.items, {
					rowId: firstRow.id,
					field: "inventoryItemId",
				});
			}
		}

		for (const row of draftItems) {
			if (!row.inventoryItemId.trim() && draftItems.length > 1) {
				errors.rows[row.id] = {
					...(errors.rows[row.id] || {}),
					inventoryItemId: t("validation.purchaseOrderProductRequired"),
				};
				setFirstError(errors.rows[row.id].inventoryItemId || "", {
					rowId: row.id,
					field: "inventoryItemId",
				});
			}
			if (row.inventoryItemId.trim() && !parsePositiveInteger(row.quantity)) {
				errors.rows[row.id] = {
					...(errors.rows[row.id] || {}),
					quantity: t("validation.quantityRequiredValid"),
				};
				setFirstError(errors.rows[row.id].quantity || "", {
					rowId: row.id,
					field: "quantity",
				});
			}
			if (
				row.inventoryItemId.trim() &&
				parseNonNegativeNumber(row.unitCost) === null
			) {
				errors.rows[row.id] = {
					...(errors.rows[row.id] || {}),
					unitCost: t("validation.priceRequiredValid"),
				};
				setFirstError(errors.rows[row.id].unitCost || "", {
					rowId: row.id,
					field: "unitCost",
				});
			}
			if (
				row.inventoryItemId.trim() &&
				row.sellPrice.trim() &&
				parseNonNegativeNumber(row.sellPrice) === null
			) {
				errors.rows[row.id] = {
					...(errors.rows[row.id] || {}),
					sellPrice: t("validation.priceRequiredValid"),
				};
				setFirstError(errors.rows[row.id].sellPrice || "", {
					rowId: row.id,
					field: "sellPrice",
				});
			}
		}

		if (amountPaid.trim() && parseNonNegativeNumber(amountPaid) === null) {
			errors.amountPaid = t("validation.priceRequiredValid");
			setFirstError(errors.amountPaid, { field: "amountPaid" });
		}

		return { errors, firstError: firstError.value };
	};

	const handleProductChange = (
		row: DraftPurchaseOrderItem,
		nextValue: string,
	) => {
		clearPurchaseOrderRowError(row.id, "inventoryItemId");
		clearPurchaseOrderError("items");
		patchDraftItem(row.id, (currentRow) => {
			const selectedItem = inventoryById.get(parseNumber(nextValue, 0));
			const isProductChanged = currentRow.inventoryItemId !== nextValue;
			return {
				...currentRow,
				inventoryItemId: nextValue,
				unitCost: isProductChanged
					? `${parseNumber(selectedItem?.costPrice, 0)}`
					: currentRow.unitCost,
				sellPrice: isProductChanged
					? `${parseNumber(selectedItem?.sellPrice, 0)}`
					: currentRow.sellPrice,
				priceChangeReason: isProductChanged
					? "manual"
					: currentRow.priceChangeReason,
			};
		});
	};

	const submitPurchaseOrder = () => {
		const { errors, firstError } = validatePurchaseOrder();
		if (firstError) {
			setFormErrors(errors);
			addToast("error", firstError.message);
			focusPurchaseOrderError(firstError.target);
			return;
		}
		setFormErrors({ rows: {} });
		void runTask(async () => {
			if (!isAdmin) throw new Error("validation.notAllowedAction");
			const parsedSupplierId = parsePositiveInteger(supplierId);
			if (!parsedSupplierId) {
				throw new Error("validation.purchaseOrderSupplierRequired");
			}
			const rowsToSubmit = draftItems
				.map((row) => ({
					inventoryItemId: row.inventoryItemId.trim(),
					quantity: row.quantity.trim(),
					unitCost: row.unitCost.trim(),
					sellPrice: row.sellPrice.trim(),
					priceChangeReason: row.priceChangeReason,
				}))
				.filter((row) => row.inventoryItemId.length > 0);
			if (rowsToSubmit.length < 1) {
				throw new Error("validation.purchaseOrderProductRequired");
			}
			const duplicateItemId = rowsToSubmit.find(
				(row, index) =>
					rowsToSubmit.findIndex(
						(otherRow) => otherRow.inventoryItemId === row.inventoryItemId,
					) !== index,
			)?.inventoryItemId;
			if (duplicateItemId) {
				const duplicateItem = inventoryById.get(
					parseNumber(duplicateItemId, 0),
				);
				throw new Error(
					localText(
						`Item "${duplicateItem?.name || duplicateItemId}" is already added to this purchase order.`,
						`الصنف "${duplicateItem?.name || duplicateItemId}" مضاف بالفعل في أمر الشراء.`,
					),
				);
			}
			const parsedItems = rowsToSubmit.map((row, index) => {
				const inventoryItemId = parsePositiveInteger(row.inventoryItemId);
				const quantity = parsePositiveInteger(row.quantity);
				const unitCost = parseNonNegativeNumber(row.unitCost);
				const sellPrice = row.sellPrice
					? parseNonNegativeNumber(row.sellPrice)
					: null;
				if (!inventoryItemId) {
					throw new Error(
						localText(
							`Row ${index + 1}: invalid item.`,
							`السطر ${index + 1}: صنف غير صالح.`,
						),
					);
				}
				if (!quantity) {
					throw new Error("validation.quantityRequiredValid");
				}
				if (unitCost === null) {
					throw new Error("validation.priceRequiredValid");
				}
				if (sellPrice === null && row.sellPrice) {
					throw new Error("validation.priceRequiredValid");
				}
				return {
					inventoryItemId,
					quantity,
					unitCost,
					sellPrice,
					priceChangeReason: reasonLabel(row.priceChangeReason),
					priceChangeType: reasonType(row.priceChangeReason),
				};
			});
			await api.purchaseOrders.create({
				supplierId: parsedSupplierId,
				notes: notes.trim(),
				amountPaid: parseNonNegativeNumber(amountPaid) ?? 0,
				items: parsedItems,
			});
			setSupplierId("");
			setNotes("");
			setAmountPaid("");
			setDraftItems([createDraftItem()]);
			setHistoryPage(1);
			await Promise.all([
				loadPurchaseOrderHistory(1, debouncedSearch, historyPageSize),
				loadLookupData(),
				loadInventory(),
				refreshLowStock(),
				refreshBootstrap(),
			]);
		}, t("settings.purchaseOrderCreated"));
	};

	const createQuickSupplier = () => {
		void runTask(
			async () => {
				const supplier = (await api.suppliers.create({
					name: quickSupplier.name.trim(),
					contactPerson: quickSupplier.contactPerson.trim(),
					phone: quickSupplier.phone.trim(),
				})) as Supplier;
				await loadLookupData();
				setSupplierId(`${supplier.id}`);
				setQuickSupplier({ name: "", contactPerson: "", phone: "" });
				setQuickSupplierOpen(false);
			},
			localText("Supplier created.", "تم إنشاء المورد."),
		);
	};

	const receivePurchaseOrder = (purchaseOrderId: number) => {
		void runTask(async () => {
			await api.purchaseOrders.receive(purchaseOrderId);
			await Promise.all([
				loadPurchaseOrderHistory(historyPage, debouncedSearch, historyPageSize),
				loadLookupData(),
				loadInventory(),
				refreshLowStock(),
				refreshBootstrap(),
			]);
		}, t("settings.purchaseOrderReceived"));
	};

	const payPurchaseOrder = (purchaseOrderId: number, balance: number) => {
		setPayTarget({ id: purchaseOrderId, balance });
		setPayInput(`${balance}`);
	};

	const confirmPayment = () => {
		if (!payTarget) return;
		const parsedAmount = parseNonNegativeNumber(payInput);
		if (parsedAmount === null || parsedAmount <= 0) return;
		const { id: purchaseOrderId } = payTarget;
		setPayTarget(null);
		setPayInput("");
		void runTask(
			async () => {
				await api.purchaseOrders.pay(purchaseOrderId, parsedAmount);
				await Promise.all([
					loadPurchaseOrderHistory(
						historyPage,
						debouncedSearch,
						historyPageSize,
					),
					refreshBootstrap(),
				]);
			},
			localText("Payment recorded successfully", "تم تسجيل الدفع بنجاح"),
		);
	};

	const deletePurchaseOrder = (purchaseOrder: PurchaseOrder) => {
		const confirmed = window.confirm(
			purchaseOrder.status === "RECEIVED"
				? localText(
						`Delete delivered purchase order ${purchaseOrder.poNumber} and remove its stock from inventory?`,
						`حذف أمر الشراء المستلم ${purchaseOrder.poNumber} وحذف كمياته من المخزون؟`,
					)
				: localText(
						`Delete purchase order ${purchaseOrder.poNumber}?`,
						`حذف أمر الشراء ${purchaseOrder.poNumber}؟`,
					),
		);
		if (!confirmed) return;
		void runTask(
			async () => {
				await api.purchaseOrders.delete(purchaseOrder.id);
				const nextPage =
					purchaseOrders.length <= 1 && historyPage > 1
						? historyPage - 1
						: historyPage;
				if (nextPage !== historyPage) setHistoryPage(nextPage);
				await Promise.all([
					loadPurchaseOrderHistory(nextPage, debouncedSearch, historyPageSize),
					loadLookupData(),
					loadInventory(),
					refreshLowStock(),
					refreshBootstrap(),
				]);
			},
			localText("Purchase order deleted.", "تم حذف أمر الشراء."),
		);
	};

	return (
		<div className="animate-page space-y-4 text-slate-900 dark:text-slate-100">
			<section className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm dark:border-[#2a2a35] dark:bg-[#15161a]">
				<div className="flex flex-wrap items-start justify-between gap-3">
					<div>
						<p className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
							{localText("Supplier purchasing", "شراء الموردين")}
						</p>
						<h2 className="text-2xl font-black text-slate-950 dark:text-white">
							{t("settings.purchaseOrders")}
						</h2>
					</div>
					<div className="flex flex-wrap gap-2">
						<button
							type="button"
							onClick={() =>
								void Promise.all([
									loadLookupData(),
									loadPurchaseOrderHistory(
										historyPage,
										debouncedSearch,
										historyPageSize,
									),
								])
							}
							className="inline-flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-bold hover:bg-slate-100 dark:border-[#2a2a35] dark:bg-[#0f0f10] dark:hover:bg-[#20212a]"
						>
							<RefreshCw className="size-4" />
							{localText("Refresh", "تحديث")}
						</button>
						<button
							type="button"
							onClick={() => setQuickSupplierOpen(true)}
							className="inline-flex items-center gap-2 rounded-md bg-main px-3 py-2 text-sm font-bold text-white hover:bg-indigo-500"
						>
							<Plus className="size-4" />
							{localText("Quick supplier", "مورد سريع")}
						</button>
					</div>
				</div>
				<div className="mt-4 grid grid-cols-2 gap-2 lg:grid-cols-5">
					<Metric
						label={localText("Purchases shown", "المشتريات المعروضة")}
						value={formatAmount(historyTotals.total)}
						icon={<ShoppingBasket className="size-4" />}
					/>
					<Metric
						label={localText("Today", "مشتريات اليوم")}
						value={formatAmount(historyTotals.today)}
						icon={<Clock3 className="size-4" />}
					/>
					<Metric
						label={localText("Supplier debt", "ديون الموردين")}
						value={formatAmount(historyDebt)}
						tone="danger"
						icon={<CircleDollarSign className="size-4" />}
					/>
					<Metric
						label={localText("Invoices", "عدد الفواتير")}
						value={`${historyTotal}`}
						icon={<FileText className="size-4" />}
					/>
					<Metric
						label={localText("Last invoice", "آخر فاتورة")}
						value={lastOrder?.poNumber || "-"}
						icon={<Truck className="size-4" />}
					/>
				</div>
			</section>

			<section className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
				<div className="rounded-lg border border-slate-200 bg-white shadow-sm dark:border-[#2a2a35] dark:bg-[#15161a]">
					<div className="border-b border-slate-200 p-4 dark:border-[#2a2a35]">
						<div className="grid gap-3 lg:grid-cols-[minmax(260px,1fr)_minmax(220px,0.8fr)_180px]">
							<div>
								<div className="mb-1 flex items-center justify-between gap-2">
									<span className="text-sm font-bold text-slate-600 dark:text-slate-300">
										{t("common.supplier")}
									</span>
									<button
										type="button"
										onClick={() => setQuickSupplierOpen(true)}
										className="text-xs font-bold text-main hover:underline"
									>
										{localText("Add supplier", "إضافة مورد")}
									</button>
								</div>
								<div ref={supplierFieldRef}>
									<ComboBox
										value={supplierId}
										onChange={(value) => {
											setSupplierId(value);
											clearPurchaseOrderError("supplierId");
										}}
										options={supplierOptions}
										allowCustomValue={false}
										placeholder={t("settings.selectSupplier")}
										emptyText={localText(
											"No suppliers found",
											"لا يوجد موردون",
										)}
										error={formErrors.supplierId}
									/>
								</div>
							</div>
							<label className="block">
								<span className="mb-1 block text-sm font-bold text-slate-600 dark:text-slate-300">
									{t("settings.poNotes")}
								</span>
								<input
									value={notes}
									onChange={(event) => setNotes(event.target.value)}
									placeholder={t("common.notes")}
									className="h-[42px] w-full rounded-md border border-slate-200 bg-white px-3 text-sm font-semibold outline-none focus:border-main focus:ring-2 focus:ring-main/20 dark:border-[#2a2a35] dark:bg-[#0f0f10]"
								/>
							</label>
							<label className="block">
								<span className="mb-1 block text-sm font-bold text-slate-600 dark:text-slate-300">
									{localText("Initial paid", "المدفوع")}
								</span>
								<input
									ref={amountPaidRef}
									type="number"
									min={0}
									step="0.01"
									value={amountPaid}
									onChange={(event) => {
										setAmountPaid(event.target.value);
										clearPurchaseOrderError("amountPaid");
									}}
									aria-invalid={Boolean(formErrors.amountPaid)}
									className={cn(
										"h-[42px] w-full rounded-md border border-slate-200 bg-white px-3 text-sm font-semibold outline-none focus:border-main focus:ring-2 focus:ring-main/20 dark:border-[#2a2a35] dark:bg-[#0f0f10]",
										formErrors.amountPaid && invalidInputClass,
									)}
								/>
								{formErrors.amountPaid ? (
									<p className={errorTextClass}>{formErrors.amountPaid}</p>
								) : null}
							</label>
						</div>
						{selectedSupplier ? (
							<p className="mt-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
								{selectedSupplier.contactPerson} • {selectedSupplier.phone}
							</p>
						) : null}
					</div>

					<div className="max-h-[48vh] overflow-auto p-3">
						<div className="min-w-[1280px] space-y-2 text-sm">
							<div
								className={cn(
									"sticky top-0 z-10 grid gap-2 rounded-md border border-slate-200 bg-slate-100 px-3 py-2 text-xs font-black uppercase text-slate-500 dark:border-[#2a2a35] dark:bg-[#0f0f10] dark:text-slate-400",
									isRtl ? "text-right" : "text-left",
									"grid-cols-[48px_minmax(260px,2.3fr)_96px_128px_128px_160px_128px_144px_56px]",
								)}
							>
								<div>#</div>
								<div>{localText("Product / barcode", "الصنف / الباركود")}</div>
								<div>{localText("Qty", "الكمية")}</div>
								<div>{localText("Cost", "التكلفة")}</div>
								<div>{localText("New sale price", "سعر البيع الجديد")}</div>
								<div>{localText("Price reason", "سبب تغيير السعر")}</div>
								<div>{localText("Margin", "الهامش")}</div>
								<div>{localText("Total", "الإجمالي")}</div>
								<div />
							</div>
							<div className="space-y-2">
								{draftItems.map((row, index) => {
									const item = inventoryById.get(
										parseNumber(row.inventoryItemId, 0),
									);
									const quantity = parsePositiveInteger(row.quantity) ?? 0;
									const unitCost = parseNonNegativeNumber(row.unitCost) ?? 0;
									const sellPrice =
										parseNonNegativeNumber(row.sellPrice) ??
										parseNumber(item?.sellPrice, 0);
									const currentCost = parseNumber(item?.costPrice, 0);
									const currentSellPrice = parseNumber(item?.sellPrice, 0);
									const totalQuantity =
										parseNumber(item?.quantity, 0) + quantity;
									const weightedCost =
										totalQuantity > 0
											? (parseNumber(item?.quantity, 0) * currentCost +
													quantity * unitCost) /
												totalQuantity
											: unitCost;
									const costDifference = weightedCost - currentCost;
									const sellDifference = sellPrice - currentSellPrice;
									const willChangeCost =
										Boolean(item) && Math.abs(costDifference) > 0.0001;
									const willChangeSell =
										Boolean(item) && Math.abs(sellDifference) > 0.0001;
									const margin = Math.max(0, sellPrice - unitCost) * quantity;
									return (
										<div
											key={row.id}
											className={cn(
												"overflow-hidden rounded-md border border-slate-200 bg-white drop-shadow-sm transition-colors hover:bg-slate-50 dark:border-[#2a2a35] dark:bg-[#15161a] dark:hover:bg-[#1f212b]",
												willChangeCost || willChangeSell ? "pt-2" : "py-2",
											)}
										>
											<div
												ref={(element) => {
													rowFieldRefs.current[row.id] = element;
												}}
												className={cn(
													"grid gap-2 px-3 py-0  ",
													isRtl ? "text-right" : "text-left",
													"grid-cols-[48px_minmax(260px,2.3fr)_96px_128px_128px_160px_128px_144px_56px]",
												)}
											>
												<div className="py-1 font-black text-slate-400">
													{index + 1}
												</div>
												<div className="py-1">
													<div data-row-field="inventoryItemId">
														<ComboBox
															value={row.inventoryItemId}
															onChange={(value) =>
																handleProductChange(row, value)
															}
															options={getInventoryOptionsForRow(row.id)}
															allowCustomValue={false}
															placeholder={localText(
																"Search product name",
																"ابحث باسم المنتج",
															)}
															emptyText={localText(
																"No products found",
																"لا توجد منتجات",
															)}
															error={formErrors.rows[row.id]?.inventoryItemId}
														/>
													</div>
												</div>
												<div className="py-1">
													<input
														ref={index === 0 ? firstItemRef : undefined}
														type="number"
														min={1}
														step={1}
														value={row.quantity}
														onChange={(event) => {
															clearPurchaseOrderRowError(row.id, "quantity");
															patchDraftItem(row.id, (currentRow) => ({
																...currentRow,
																quantity: event.target.value,
															}));
														}}
														onKeyDown={(event) => {
															if (
																event.key === "Enter" &&
																index === draftItems.length - 1
															)
																addDraftItem();
														}}
														data-row-field="quantity"
														aria-invalid={Boolean(
															formErrors.rows[row.id]?.quantity,
														)}
														className={cn(
															"h-9 w-full rounded-md border border-slate-200 bg-white px-2 text-sm font-bold outline-none focus:border-main dark:border-[#2a2a35] dark:bg-[#0f0f10]",
															formErrors.rows[row.id]?.quantity &&
																invalidInputClass,
														)}
													/>
													{formErrors.rows[row.id]?.quantity ? (
														<p className={errorTextClass}>
															{formErrors.rows[row.id]?.quantity}
														</p>
													) : null}
												</div>
												<div className="py-1">
													<input
														type="number"
														min={0}
														step="0.01"
														value={row.unitCost}
														onChange={(event) => {
															clearPurchaseOrderRowError(row.id, "unitCost");
															patchDraftItem(row.id, (currentRow) => ({
																...currentRow,
																unitCost: event.target.value,
															}));
														}}
														data-row-field="unitCost"
														aria-invalid={Boolean(
															formErrors.rows[row.id]?.unitCost,
														)}
														className={cn(
															"h-9 w-full rounded-md border border-slate-200 bg-white px-2 text-sm font-bold outline-none focus:border-main dark:border-[#2a2a35] dark:bg-[#0f0f10]",
															formErrors.rows[row.id]?.unitCost &&
																invalidInputClass,
														)}
													/>
													{formErrors.rows[row.id]?.unitCost ? (
														<p className={errorTextClass}>
															{formErrors.rows[row.id]?.unitCost}
														</p>
													) : null}
												</div>
												<div className="py-1">
													<input
														type="number"
														min={0}
														step="0.01"
														value={row.sellPrice}
														onChange={(event) => {
															clearPurchaseOrderRowError(row.id, "sellPrice");
															patchDraftItem(row.id, (currentRow) => ({
																...currentRow,
																sellPrice: event.target.value,
															}));
														}}
														data-row-field="sellPrice"
														aria-invalid={Boolean(
															formErrors.rows[row.id]?.sellPrice,
														)}
														className={cn(
															"h-9 w-full rounded-md border border-slate-200 bg-white px-2 text-sm font-bold outline-none focus:border-main dark:border-[#2a2a35] dark:bg-[#0f0f10]",
															formErrors.rows[row.id]?.sellPrice &&
																invalidInputClass,
														)}
													/>
													{formErrors.rows[row.id]?.sellPrice ? (
														<p className={errorTextClass}>
															{formErrors.rows[row.id]?.sellPrice}
														</p>
													) : null}
												</div>
												<div className="py-1">
													<select
														value={row.priceChangeReason}
														onChange={(event) =>
															patchDraftItem(row.id, (currentRow) => ({
																...currentRow,
																priceChangeReason: event.target.value,
															}))
														}
														className="h-9 w-full rounded-md border border-slate-200 bg-white px-2 text-xs font-bold outline-none focus:border-main dark:border-[#2a2a35] dark:bg-[#0f0f10]"
													>
														{PRICE_CHANGE_REASONS.map((reason) => (
															<option key={reason.value} value={reason.value}>
																{localText(reason.en, reason.ar)}
															</option>
														))}
													</select>
												</div>
												<div className="py-3 font-extrabold text-md text-emerald-600 dark:text-emerald-400">
													{formatAmount(margin)}
												</div>
												<div className="py-3 font-extrabold text-md">
													{formatAmount(toRowSubtotal(row))}
												</div>
												<div className="flex items-start justify-center py-1">
													<button
														type="button"
														onClick={() => removeDraftItem(row.id)}
														className="rounded-md border border-rose-200 p-2 text-rose-600 hover:bg-rose-600 hover:text-white dark:border-rose-500/40"
														aria-label={t("common.delete")}
													>
														<Trash2 className="size-4" />
													</button>
												</div>
											</div>
											{willChangeCost || willChangeSell ? (
												<div className="mt-1 flex-1 border border-amber-200 bg-amber-50 px-2 py-1 text-xs font-bold text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
													{willChangeCost ? (
														<p>
															{localText("Cost", "التكلفة")}:{" "}
															{formatAmount(currentCost)} ←{""}
															{formatAmount(weightedCost)} (
															{costDifference >= 0 ? "+" : ""}
															{formatAmount(costDifference)})
														</p>
													) : null}
													{willChangeSell ? (
														<p>
															{localText("Sale", "البيع")}:{" "}
															{formatAmount(currentSellPrice)} ←{" "}
															{formatAmount(sellPrice)} (
															{sellDifference >= 0 ? "+" : ""}
															{formatAmount(sellDifference)})
														</p>
													) : null}
												</div>
											) : null}
										</div>
									);
								})}
							</div>
						</div>
					</div>

					<div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 p-3 dark:border-[#2a2a35]">
						<button
							type="button"
							onClick={addDraftItem}
							className="inline-flex items-center gap-2 rounded-md border border-main/40 bg-main/10 px-3 py-2 text-sm font-bold text-main hover:bg-main hover:text-white"
						>
							<PlusCircle className="size-4" />
							{localText("Add row", "إضافة سطر")}
						</button>
						<div className="flex flex-wrap gap-2">
							<button
								type="button"
								onClick={resetPurchaseOrderDraft}
								className="inline-flex items-center gap-2 rounded-md border border-slate-200 px-3 py-2 text-sm font-bold hover:bg-slate-100 dark:border-[#2a2a35] dark:hover:bg-[#20212a]"
							>
								<RotateCcw className="size-4" />
								{localText("Reset", "مسح")}
							</button>
							<button
								type="button"
								disabled={!isAdmin || isLoadingFormData}
								onClick={submitPurchaseOrder}
								className="inline-flex items-center gap-2 rounded-md bg-emerald-600 px-4 py-2 text-sm font-black text-white hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
							>
								<Save className="size-4" />
								{t("settings.createPo")}
								<kbd className="rounded bg-white/20 px-1.5 py-0.5 text-[10px] font-black">
									{formatShortcut(
										QUICK_ACTION_BY_CHANNEL[
											"quick-action:new-purchase-order"
										].accelerator,
									)}
								</kbd>
							</button>
						</div>
					</div>
				</div>

				<aside className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm dark:border-[#2a2a35] dark:bg-[#15161a]">
					<h3 className="mb-3 text-lg font-black">
						{localText("Invoice summary", "ملخص الفاتورة")}
					</h3>
					<div className="space-y-2">
						<SummaryRow
							label={localText("Items", "عدد الأصناف")}
							value={`${draftItems.filter((row) => row.inventoryItemId).length}`}
						/>
						<SummaryRow
							label={localText("Pieces", "عدد القطع")}
							value={`${draftPieces}`}
						/>
						<SummaryRow
							label={localText("Net cost", "صافي التكلفة")}
							value={formatAmount(draftOrderTotal)}
							strong
						/>
						{/* <SummaryRow label={localText("Discounts", "الخصومات")} value={formatAmount(0)} /> */}
						{/* <SummaryRow label={localText("Tax", "الضريبة")} value={formatAmount(0)} /> */}
						<SummaryRow
							label={localText("Paid", "المدفوع")}
							value={formatAmount(paidValue)}
						/>
						<SummaryRow
							label={localText("Remaining", "المتبقي")}
							value={formatAmount(remainingValue)}
							tone={remainingValue > 0 ? "danger" : "success"}
							strong
						/>
						<SummaryRow
							label={localText("Expected profit", "الربح المتوقع")}
							value={formatAmount(draftExpectedProfit)}
							tone="success"
						/>
					</div>
					{/* <div className="mt-4 rounded-md border border-slate-200 bg-slate-50 p-3 text-xs font-semibold text-slate-500 dark:border-[#2a2a35] dark:bg-[#0f0f10] dark:text-slate-400">
						{localText(
							"Taxes and discounts are shown as zero because the current accounting API does not persist them for purchase orders.",
							"الضريبة والخصومات تظهر صفرًا لأن واجهة المحاسبة الحالية لا تحفظها داخل أوامر الشراء.",
						)}
					</div> */}
				</aside>
			</section>

			<section className="rounded-lg border border-slate-200 bg-white shadow-sm dark:border-[#2a2a35] dark:bg-[#15161a]">
				<div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4 dark:border-[#2a2a35]">
					<div>
						<h3 className="text-lg font-black">
							{localText("Purchase history", "سجل فواتير الشراء")}
						</h3>
					</div>
					<div className="flex items-center gap-2">
						<select
							value={historyPageSize}
							onChange={(event) => {
								const nextPageSize =
									parsePositiveInteger(event.target.value) ||
									HISTORY_DEFAULT_PAGE_SIZE;
								setHistoryPage(1);
								setHistoryPageSize(nextPageSize);
							}}
							className="rounded-md border border-slate-200 bg-white px-2 py-1 text-sm font-bold dark:border-[#2a2a35] dark:bg-[#0f0f10]"
						>
							{HISTORY_PAGE_SIZE_OPTIONS.map((size) => (
								<option key={size} value={size}>
									{size}
								</option>
							))}
						</select>
					</div>
				</div>

				<div className="max-h-[52vh] overflow-auto p-3">
					<div className="min-w-[980px] space-y-3 text-sm">
						<div
							className={cn(
								"sticky top-0 z-10 grid gap-2 rounded-md border border-slate-200 bg-slate-100 px-3 py-2 text-xs font-black uppercase text-slate-500 dark:border-[#2a2a35] dark:bg-[#0f0f10] dark:text-slate-400",
								isRtl ? "text-right" : "text-left",
								"grid-cols-[minmax(110px,1fr)_minmax(160px,1.2fr)_minmax(160px,1.2fr)_80px_120px_120px_110px_140px_minmax(260px,1.4fr)]",
							)}
						>
							<div>{localText("Invoice", "الفاتورة")}</div>
							<div>{t("common.supplier")}</div>
							<div>{localText("Date", "التاريخ")}</div>
							<div>{localText("Items", "الأصناف")}</div>
							<div>{localText("Total", "الإجمالي")}</div>
							<div>{localText("Remaining", "المتبقي")}</div>
							<div>{localText("Status", "الحالة")}</div>
							<div>{localText("Payment", "الدفع")}</div>
							<div>{t("common.actions")}</div>
						</div>
						{isLoadingHistory ? (
							<div className="rounded-md border border-slate-200 px-3 py-8 text-center text-slate-500 dark:border-[#2a2a35]">
								{t("app.loading")}
							</div>
						) : null}
						{purchaseOrders.map((purchaseOrder) => {
							const poTotal = (purchaseOrder.items || []).reduce(
								(sum, item) =>
									sum + item.quantity * parseNumber(item.unitCost, 0),
								0,
							);
							const owed = Math.max(
								0,
								poTotal - (purchaseOrder.amountPaid || 0),
							);
							const isPayingThis = payTarget?.id === purchaseOrder.id;
							return (
								<div
									key={purchaseOrder.id}
									className="rounded-lg border border-slate-200 bg-white shadow-sm dark:border-[#2a2a35] dark:bg-[#15161a]"
								>
									<div
										className={cn(
											"grid gap-2 px-3 py-3 transition-colors hover:bg-slate-50 dark:hover:bg-[#1f212b]",
											isRtl ? "text-right" : "text-left",
											"grid-cols-[minmax(110px,1fr)_minmax(160px,1.2fr)_minmax(160px,1.2fr)_80px_120px_120px_110px_140px_minmax(260px,1.4fr)]",
										)}
									>
										<div className="py-1 font-black">
											{purchaseOrder.poNumber}
										</div>
										<div className="py-1 font-bold">
											{purchaseOrder.supplierName || "-"}
										</div>
										<div className="py-1 text-slate-500 dark:text-slate-400">
											{formatDate(purchaseOrder.createdAt)}
										</div>
										<div className="py-1">
											{(purchaseOrder.items || []).length}
										</div>
										<div className="py-1 font-black">
											{formatAmount(poTotal)}
										</div>
										<div
											className={cn(
												"py-1 font-black",
												owed > 0 ? "text-rose-600" : "text-emerald-600",
											)}
										>
											{formatAmount(owed)}
										</div>
										<div className="py-1">
											<Badge
												tone={
													purchaseOrder.status === "RECEIVED"
														? "success"
														: purchaseOrder.status === "CANCELLED"
															? "danger"
															: "warning"
												}
											>
												{statusLabel(purchaseOrder.status)}
											</Badge>
										</div>
										<div className="py-1">
											<Badge
												tone={
													purchaseOrder.paymentStatus === "PAID"
														? "success"
														: purchaseOrder.paymentStatus === "PARTIAL"
															? "warning"
															: "danger"
												}
											>
												{paymentStatusLabel(purchaseOrder.paymentStatus)}
											</Badge>
											<span className="ms-2 text-xs font-bold text-slate-500">
												{formatAmount(purchaseOrder.amountPaid || 0)}
											</span>
										</div>
										<div className="py-1">
											<div className="flex flex-wrap gap-2">
												{purchaseOrder.status !== "RECEIVED" ? (
													<button
														type="button"
														disabled={!isAdmin}
														onClick={() =>
															receivePurchaseOrder(purchaseOrder.id)
														}
														className="rounded-md bg-emerald-600 px-2 py-1 text-xs font-black text-white disabled:opacity-50"
													>
														<PackageOpen className="inline size-4" />{" "}
														{t("settings.markReceived")}
													</button>
												) : null}
												{purchaseOrder.paymentStatus !== "PAID" &&
												purchaseOrder.status !== "CANCELLED" ? (
													isPayingThis ? (
														<div className="flex items-center gap-1">
															<input
																type="number"
																min={0}
																step="any"
																value={payInput}
																onChange={(event) =>
																	setPayInput(event.target.value)
																}
																onKeyDown={(event) => {
																	if (event.key === "Enter") confirmPayment();
																	if (event.key === "Escape") {
																		setPayTarget(null);
																		setPayInput("");
																	}
																}}
																className="h-8 w-24 rounded-md border border-amber-300 bg-white px-2 text-xs font-bold dark:bg-[#0f0f10]"
															/>
															<button
																type="button"
																onClick={confirmPayment}
																className="rounded-md bg-amber-500 px-2 py-1 text-xs font-black text-black"
															>
																{localText("OK", "تأكيد")}
															</button>
															<button
																type="button"
																onClick={() => setPayTarget(null)}
																className="rounded-md border border-slate-200 p-1 dark:border-[#2a2a35]"
															>
																<X className="size-4" />
															</button>
														</div>
													) : (
														<button
															type="button"
															disabled={!isAdmin}
															onClick={() =>
																payPurchaseOrder(purchaseOrder.id, owed)
															}
															className="rounded-md bg-amber-400 px-2 py-1 text-xs font-black text-amber-950 disabled:opacity-50"
														>
															{localText("Pay", "دفع")} {formatAmount(owed)}
														</button>
													)
												) : null}
												<button
													type="button"
													disabled={!isAdmin}
													onClick={() => deletePurchaseOrder(purchaseOrder)}
													className="rounded-md border border-rose-300 p-1 text-rose-600 hover:bg-rose-600 hover:text-white disabled:opacity-50"
													aria-label={t("common.delete")}
												>
													<Trash2 className="size-4" />
												</button>
											</div>
										</div>
									</div>
									<div className="border-t border-slate-200 bg-slate-50 px-3 py-3 dark:border-[#2a2a35] dark:bg-[#101116]">
										<div className="rounded-md border border-slate-200 bg-white p-2 dark:border-[#2a2a35] dark:bg-[#0f0f10]">
											<p className="mb-2 text-xs font-black text-slate-500 dark:text-slate-400">
												{localText("Ordered products", "المنتجات المطلوبة")}
											</p>
											<div className="grid gap-1 md:grid-cols-2 xl:grid-cols-3">
												{(purchaseOrder.items || []).map((item) => (
													<div
														key={item.id}
														className="flex items-center justify-between gap-2 rounded border border-slate-100 px-2 py-1 text-xs dark:border-[#242630]"
													>
														<span className="font-bold text-slate-700 dark:text-slate-200">
															{item.itemName}
														</span>
														<span className="shrink-0 font-black text-slate-500 dark:text-slate-400">
															{item.quantity} x{" "}
															{formatAmount(parseNumber(item.unitCost, 0))}
														</span>
													</div>
												))}
											</div>
										</div>
									</div>
								</div>
							);
						})}
						{purchaseOrders.length < 1 && !isLoadingHistory ? (
							<div className="rounded-md border border-slate-200 px-3 py-8 text-center text-slate-500 dark:border-[#2a2a35]">
								{debouncedSearch
									? localText(
											"No purchase orders match your search.",
											"لا توجد أوامر شراء مطابقة لبحثك.",
										)
									: localText(
											"No purchase-order history yet.",
											"لا يوجد سجل أوامر شراء بعد.",
										)}
							</div>
						) : null}
					</div>
				</div>
				<Pager
					page={historyPage}
					totalPages={historyTotalPages}
					onPageChange={setHistoryPage}
				/>
			</section>

			<Modal
				open={quickSupplierOpen}
				title={localText("Quick supplier", "إضافة مورد سريع")}
				onClose={() => setQuickSupplierOpen(false)}
				size="max-w-xl"
				footer={
					<div className="flex justify-end gap-2">
						<button
							type="button"
							onClick={() => setQuickSupplierOpen(false)}
							className="rounded-md border border-slate-200 px-3 py-2 text-sm font-bold dark:border-[#2a2a35]"
						>
							{t("common.cancel")}
						</button>
						<button
							type="button"
							onClick={createQuickSupplier}
							className="rounded-md bg-main px-3 py-2 text-sm font-black text-white"
						>
							{t("common.save")}
						</button>
					</div>
				}
			>
				<div className="grid gap-3">
					<label>
						<span className="mb-1 block text-sm font-bold">
							{localText("Supplier name", "اسم المورد")}
						</span>
						<input
							value={quickSupplier.name}
							onChange={(event) =>
								setQuickSupplier((prev) => ({
									...prev,
									name: event.target.value,
								}))
							}
							className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm font-bold dark:border-[#2a2a35] dark:bg-[#0f0f10]"
						/>
					</label>
					<label>
						<span className="mb-1 block text-sm font-bold">
							{localText("Contact person", "مسؤول التواصل")}
						</span>
						<input
							value={quickSupplier.contactPerson}
							onChange={(event) =>
								setQuickSupplier((prev) => ({
									...prev,
									contactPerson: event.target.value,
								}))
							}
							className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm font-bold dark:border-[#2a2a35] dark:bg-[#0f0f10]"
						/>
					</label>
					<label>
						<span className="mb-1 block text-sm font-bold">
							{localText("Phone", "الهاتف")}
						</span>
						<input
							value={quickSupplier.phone}
							onChange={(event) =>
								setQuickSupplier((prev) => ({
									...prev,
									phone: event.target.value,
								}))
							}
							className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm font-bold dark:border-[#2a2a35] dark:bg-[#0f0f10]"
						/>
					</label>
				</div>
			</Modal>
		</div>
	);
}

function Metric({
	label,
	value,
	icon,
	tone = "neutral",
}: {
	label: string;
	value: string;
	icon: React.ReactNode;
	tone?: "neutral" | "danger";
}) {
	return (
		<div className="rounded-md border border-slate-200 bg-slate-50 p-3 dark:border-[#2a2a35] dark:bg-[#0f0f10]">
			<div
				className={cn(
					"mb-2 flex size-8 items-center justify-center rounded-md bg-slate-200 text-slate-600 dark:bg-[#242630] dark:text-slate-300",
					tone === "danger" &&
						"bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300",
				)}
			>
				{icon}
			</div>
			<p className="text-xs font-bold text-slate-500 dark:text-slate-400">
				{label}
			</p>
			<p className="mt-1 truncate text-lg font-black text-slate-950 dark:text-white">
				{value}
			</p>
		</div>
	);
}

function SummaryRow({
	label,
	value,
	strong = false,
	tone,
}: {
	label: string;
	value: string;
	strong?: boolean;
	tone?: "success" | "danger";
}) {
	return (
		<div className="flex items-center justify-between gap-3 rounded-md bg-slate-50 px-3 py-2 dark:bg-[#0f0f10]">
			<span className="text-sm font-bold text-slate-500 dark:text-slate-400">
				{label}
			</span>
			<span
				className={cn(
					"text-sm font-black",
					strong && "text-lg",
					tone === "success" && "text-emerald-600 dark:text-emerald-400",
					tone === "danger" && "text-rose-600 dark:text-rose-400",
				)}
			>
				{value}
			</span>
		</div>
	);
}

function Badge({
	children,
	tone,
}: {
	children: React.ReactNode;
	tone: "success" | "warning" | "danger";
}) {
	return (
		<span
			className={cn(
				"inline-flex rounded-full px-2 py-1 text-xs font-black",
				tone === "success" &&
					"bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
				tone === "warning" &&
					"bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300",
				tone === "danger" &&
					"bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300",
			)}
		>
			{children}
		</span>
	);
}

export default memo(PurchaseOrdersPage);
