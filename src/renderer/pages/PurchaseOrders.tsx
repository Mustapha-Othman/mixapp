import {
	CircleDollarSign,
	PackageOpen,
	PlusCircle,
	RefreshCw,
	ShoppingBasket,
	ShoppingCart,
	X,
} from "lucide-react";
import { memo, useCallback, useEffect, useMemo, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { cn } from "../../lib/utils";
import type {
	ApiListResult,
	InventoryItem,
	PurchaseOrder,
	Supplier,
} from "../../types/database";
import Pager from "../components/Pager";
import { useLang } from "../hooks/useLang";
import { useAppActionsStore } from "../stores/appActionsStore";
import { useUiStore } from "../stores/uiStore";

type DraftPurchaseOrderItem = {
	id: string;
	inventoryItemId: string;
	quantity: string;
	unitCost: string;
};

const HISTORY_DEFAULT_PAGE_SIZE = 12;
const HISTORY_PAGE_SIZE_OPTIONS = [12, 25, 50];

const createDraftItem = (): DraftPurchaseOrderItem => ({
	id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
	inventoryItemId: "",
	quantity: "1",
	unitCost: "0",
});

const parseNumber = (value: unknown, fallback = 0) => {
	const parsed = Number(value);
	return Number.isFinite(parsed) ? parsed : fallback;
};

const parsePositiveInteger = (value: string) => {
	const parsed = Number(value);
	if (!Number.isInteger(parsed) || parsed <= 0) {
		return null;
	}
	return parsed;
};

const parseNonNegativeNumber = (value: string) => {
	const parsed = Number(value);
	if (!Number.isFinite(parsed) || parsed < 0) {
		return null;
	}
	return parsed;
};

function PurchaseOrdersPage() {
	const { t } = useLang();
	const uiLanguage = useUiStore((state) => state.uiLanguage);
	const topSearch = useUiStore((state) => state.topSearch);
	const {
		runTask,
		api,
		refreshBootstrap,
		loadInventory,
		refreshLowStock,
		isAdmin,
	} = useAppActionsStore(
		useShallow((state) => ({
			runTask: state.actions.runTask,
			api: state.actions.api,
			refreshBootstrap: state.actions.refreshBootstrap,
			loadInventory: state.actions.loadInventory,
			refreshLowStock: state.actions.refreshLowStock,
			isAdmin: state.actions.isAdmin,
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

	const localText = (en: string, ar: string) => (uiLanguage === "ar" ? ar : en);
	const formatDate = (value: string | null) => {
		if (!value) {
			return "-";
		}
		const parsed = new Date(value);
		if (Number.isNaN(parsed.getTime())) {
			return value;
		}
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
			useGrouping: true,
			notation: "standard",
			compactDisplay: "short",
			numberingSystem: "latn",
		}).format(value);
	const statusLabel = (status: PurchaseOrder["status"]) => {
		if (status === "RECEIVED") {
			return localText("Received", "تم الاستلام");
		}
		if (status === "CANCELLED") {
			return localText("Cancelled", "ملغي");
		}
		return localText("Pending receipt", "بانتظار الاستلام");
	};

	const paymentStatusLabel = (
		paymentStatus: PurchaseOrder["paymentStatus"],
	) => {
		if (paymentStatus === "PAID") return localText("Paid", "تم دفعها");
		if (paymentStatus === "PARTIAL") return localText("Partial", "مدفوع جزئياً");
		return localText("Unpaid", "غير مدفوع");
	};

	const inventoryById = useMemo(
		() => new Map(inventoryItems.map((item) => [item.id, item])),
		[inventoryItems],
	);

	const loadLookupData = useCallback(async () => {
		setIsLoadingFormData(true);
		try {
			const [supplierPayload, inventoryPayload] = await Promise.all([
				api.suppliers.getAll({ page: 1, pageSize: 300 }),
				api.inventory.getAll({ page: 1, pageSize: 500 }),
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
		return () => {
			window.clearTimeout(timeoutId);
		};
	}, [topSearch]);

	useEffect(() => {
		void loadPurchaseOrderHistory(
			historyPage,
			debouncedSearch,
			historyPageSize,
		);
	}, [historyPage, debouncedSearch, historyPageSize, loadPurchaseOrderHistory]);

	const patchDraftItem = (
		rowId: string,
		updater: (row: DraftPurchaseOrderItem) => DraftPurchaseOrderItem,
	) => {
		setDraftItems((prev) =>
			prev.map((row) => (row.id === rowId ? updater(row) : row)),
		);
	};

	const addDraftItem = (item: number) => {
		setDraftItems((prev) => [...prev, createDraftItem()]);
		Setitemcount(item + 1);
	};

	const removeDraftItem = (rowId: string, value: number) => {
		Setitemcount(value - 1);
		setDraftItems((prev) => {
			if (prev.length <= 1) {
				return [createDraftItem()];
			}
			return prev.filter((row) => row.id !== rowId);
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

	const submitPurchaseOrder = () => {
		void runTask(async () => {
			if (!isAdmin) {
				throw new Error("validation.notAllowedAction");
			}
			const parsedSupplierId = parsePositiveInteger(supplierId);
			if (!parsedSupplierId) {
				throw new Error(
					localText(
						"Select a supplier before creating the purchase order.",
						"اختر المورّد قبل إنشاء أمر الشراء.",
					),
				);
			}

			const rowsToSubmit = draftItems
				.map((row) => ({
					inventoryItemId: row.inventoryItemId.trim(),
					quantity: row.quantity.trim(),
					unitCost: row.unitCost.trim(),
				}))
				.filter((row) => row.inventoryItemId.length > 0);

			if (rowsToSubmit.length < 1) {
				throw new Error(
					localText(
						"Add at least one item row before creating the purchase order.",
						"أضف سطر صنف واحد على الأقل قبل إنشاء أمر الشراء.",
					),
				);
			}

			const parsedItems = rowsToSubmit.map((row, index) => {
				const inventoryItemId = parsePositiveInteger(row.inventoryItemId);
				if (!inventoryItemId) {
					throw new Error(
						localText(
							`Row ${index + 1}: choose a valid item.`,
							`السطر ${index + 1}: اختر صنفًا صالحًا.`,
						),
					);
				}
				const quantity = parsePositiveInteger(row.quantity);
				if (!quantity) {
					throw new Error(
						localText(
							`Row ${index + 1}: quantity must be a positive whole number.`,
							`السطر ${index + 1}: يجب أن تكون الكمية عددًا صحيحًا أكبر من صفر.`,
						),
					);
				}
				const unitCost = parseNonNegativeNumber(row.unitCost);
				if (unitCost === null) {
					throw new Error(
						localText(
							`Row ${index + 1}: unit cost must be zero or a positive number.`,
							`السطر ${index + 1}: يجب أن يكون سعر الوحدة صفرًا أو رقمًا موجبًا.`,
						),
					);
				}
				return {
					inventoryItemId,
					quantity,
					unitCost,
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
		if (parsedAmount === null || parsedAmount <= 0) {
			return;
		}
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
		if (!confirmed) {
			return;
		}
		void runTask(
			async () => {
				await api.purchaseOrders.delete(purchaseOrder.id);
				const nextPage =
					purchaseOrders.length <= 1 && historyPage > 1
						? historyPage - 1
						: historyPage;
				if (nextPage !== historyPage) {
					setHistoryPage(nextPage);
				}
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

	const [itemCount, Setitemcount] = useState(1);

	return (
		<div className="space-y-4 animate-page">
			<div className="rounded-xl border border-[#2a2a35] bg-[#1a1a1f] p-4 space-y-3">
				<h3 className="text-xl font-semibold text-[#f1f1f3] mt-4">
					{t("settings.purchaseOrders")}
				</h3>
				<p className="mt-1 text-sm text-black dark:text-white mb-4">
					{localText(
						"Step 1: select supplier. Step 2: add item rows with quantity and cost. Step 3: create order, then mark as received when stock arrives.",
						"الخطوة 1: اختر المورّد. الخطوة 2: أضف صفوف الأصناف مع الكمية والتكلفة. الخطوة 3: أنشئ الطلب ثم حدده كمستلم عند وصول المخزون.",
					)}
				</p>

				{/* {suppliers.length < 1 ||
					(inventoryItems.length < 1 ? ( */}
				<div className="flex gap-2">
					{!isLoadingFormData && suppliers.length < 1 ? (
						<p className="rounded border flex-1 border-dashed border-yellow-800 bg-yellow-400/20 px-3 py-2 text-md text-yellow-700 font-bold">
							{localText(
								"No suppliers available. Add a supplier first from Settings > People & Catalog.",
								"لا يوجد موردون متاحون. أضف مورّدًا أولاً من الإعدادات > الأشخاص والتصنيفات.",
							)}
						</p>
					) : null}
					{!isLoadingFormData && inventoryItems.length < 1 ? (
						<p className="rounded border flex-1 border-dashed border-yellow-800 bg-yellow-400/20 px-3 py-2 text-md text-yellow-700 font-bold">
							{localText(
								"No inventory items available. Add products in Inventory first.",
								"لا توجد أصناف مخزون متاحة. أضف المنتجات من صفحة المخزون أولاً.",
							)}
						</p>
					) : null}
				</div>
				{/* ) : (
						""
					))} */}
				<div className="grid grid-cols-1 gap-3 md:grid-cols-2">
					<label className="space-y-1">
						<p className="text-[#9ca3af]">{t("common.supplier")}</p>
						<select
							value={supplierId}
							onChange={(event) => setSupplierId(event.target.value)}
							className="w-full rounded-md border text-sm! border-[#2a2a35] bg-[#0f0f10] px-3 py-2"
						>
							<option value="">{t("settings.selectSupplier")}</option>
							{suppliers.map((supplier) => (
								<option key={supplier.id} value={supplier.id}>
									{supplier.name}
								</option>
							))}
						</select>
					</label>
					<label className="space-y-1">
						<p className="text-[#9ca3af]">{t("settings.poNotes")}</p>
						<input
							value={notes}
							onChange={(event) => setNotes(event.target.value)}
							placeholder={t("common.notes")}
							className="w-full rounded-md border text-xl! border-[#2a2a35] bg-[#0f0f10] px-3 py-2"
						/>
					</label>
				</div>
				<div>
					<label className="space-y-1 block max-w-xs">
						<p className="text-[#9ca3af]">
							{localText("Amount paid", "المبلغ المدفوع (مقدم)")}
						</p>
						<input
							type="number"
							min={0}
							step="0.01"
							value={amountPaid}
							onChange={(event) => setAmountPaid(event.target.value)}
							placeholder={localText(
								"Leave empty for fully unpaid",
								"اتركه فارغاً إن لم يتم الدفع",
							)}
							className="w-full rounded-md border text-lg! border-[#2a2a35] bg-[#0f0f10] px-3 py-2"
						/>
					</label>
				</div>

				<div className=" bg-gray-100 rounded-md border border-[#2a2a35] dark:bg-[#0f0f10] p-3">
					<div
						className={cn(
							"grid grid-cols-1 gap-3",
							itemCount > 1 && "grid-cols-2",
						)}
					>
						{draftItems.map((row, index) => (
							<div
								key={row.id}
								className="grid relative grid-cols-1 gap-2 rounded border border-[#2a2a35] dark:bg-main-black p-3 md:grid-cols-[2fr_0.7fr_0.9fr_auto] bg-white drop-shadow-md overflow-hidden"
							>
								<label className="space-y-1">
									<p className="text-md text-[#9ca3af]">
										{localText(`Item ${index + 1}`, `الصنف ${index + 1}`)}
									</p>
									<select
										value={row.inventoryItemId}
										onChange={(event) => {
											const nextValue = event.target.value;
											patchDraftItem(row.id, (currentRow) => {
												const selectedItem = inventoryById.get(
													parseNumber(nextValue, 0),
												);
												const previousItem = inventoryById.get(
													parseNumber(currentRow.inventoryItemId, 0),
												);
												const currentCost = parseNumber(currentRow.unitCost, 0);
												const previousItemCost = parseNumber(
													previousItem?.costPrice,
													0,
												);
												const shouldAutoFillCost =
													!currentRow.unitCost.trim() ||
													currentCost === 0 ||
													currentCost === previousItemCost;
												return {
													...currentRow,
													inventoryItemId: nextValue,
													unitCost: shouldAutoFillCost
														? `${parseNumber(selectedItem?.costPrice, 0)}`
														: currentRow.unitCost,
												};
											});
										}}
										className="w-full rounded-md border text-sm! border-[#2a2a35] bg-[#0f0f10] px-3 py-2"
									>
										<option value="">
											{localText("Select item", "اختر الصنف")}
										</option>
										{inventoryItems.map((item) => (
											<option key={item.id} value={item.id}>
												{item.sku} - {item.name}
											</option>
										))}
									</select>
								</label>
								<label className="space-y-1">
									<p className="text-md text-[#9ca3af]">
										{localText("Qty", "الكمية")}
									</p>
									<input
										type="number"
										min={1}
										step={1}
										value={row.quantity}
										onChange={(event) =>
											patchDraftItem(row.id, (currentRow) => ({
												...currentRow,
												quantity: event.target.value,
											}))
										}
										className="w-full rounded-md text-xl! border border-[#2a2a35] bg-[#0f0f10] px-3 py-2"
									/>
								</label>
								<label className="space-y-1">
									<p className="text-md text-[#9ca3af]">
										{localText("Unit cost", "تكلفة الوحدة")}
									</p>
									<input
										type="number"
										min={0}
										step="0.01"
										value={row.unitCost}
										onChange={(event) =>
											patchDraftItem(row.id, (currentRow) => ({
												...currentRow,
												unitCost: event.target.value,
											}))
										}
										className="w-full rounded-md text-xl! border border-[#2a2a35] bg-[#0f0f10] px-3 py-2"
									/>
								</label>
								<div className="flex items-end gap-2 md:justify-end">
									<p className="rounded border border-[#2a2a35] text-xl bg-[#0f0f10] px-3 py-2 text-sm text-[#f1f1f3]">
										{formatAmount(toRowSubtotal(row))}
									</p>
								</div>
								{itemCount > 1 && (
									<button
										type="button"
										onClick={() => removeDraftItem(row.id, itemCount)}
										className="items-center justify-center border border-[#ef4444]/50 text-xs bg-red-600 text-red-100 gap-1 absolute top-0 left-0"
									>
										{/* {t("common.delete")} */}
										<X className="size-5" />
									</button>
								)}
							</div>
						))}
					</div>
					<div className="flex flex-wrap items-center justify-between gap-2 py-6 px-2">
						<button
							type="button"
							onClick={() => addDraftItem(itemCount)}
							className="rounded border bg-main text-md! flex items-center justify-center gap-1 text-white border-[#2a2a35] px-3 py-2 text-sm"
						>
							{localText("Add item row", "إضافة صنف اخر")}
							<PlusCircle className="size-6 fill-white text-main" />
						</button>
						<p className="text-lg text-[#f1f1f3]">
							{localText("Order total", "إجمالي الطلب")}:{" "}
							{formatAmount(draftOrderTotal)}
						</p>
					</div>
				</div>

				<div className="flex flex-wrap gap-2">
					<button
						type="button"
						disabled={!isAdmin}
						onClick={submitPurchaseOrder}
						className="rounded-md text-md! text-white bg-[#22c55e] px-4 py-2 text-black disabled:cursor-not-allowed disabled:opacity-50 flex items-center gap-1"
					>
						{t("settings.createPo")}
						<ShoppingBasket />
					</button>
					<button
						type="button"
						onClick={() => {
							setSupplierId("");
							setNotes("");
							setAmountPaid("");
							setDraftItems([createDraftItem()]);
							Setitemcount(1);
						}}
						className="rounded-md text-md! border border-[#2a2a35] px-4 py-2 text-sm flex items-center gap-1 bg-red-600 text-white font-bold!"
					>
						{localText("Delete All Items", "مسح امر الشراء")}
						<ShoppingCart />
					</button>
				</div>
			</div>

			<div className="rounded-xl border border-[#2a2a35] bg-[#1a1a1f] p-4">
				<div className="mb-3 flex items-center justify-between gap-2">
					<h3 className="text-lg font-semibold text-[#f1f1f3]">
						{localText("Purchase order history", "سجل أوامر الشراء")}
					</h3>
					<div className="flex flex-wrap items-center gap-2">
						<label className="flex items-center gap-2 text-sm text-[#9ca3af]">
							<span>{localText("Rows per page", "عدد الصفوف لكل صفحة")}</span>
							<select
								value={historyPageSize}
								onChange={(event) => {
									const nextPageSize =
										parsePositiveInteger(event.target.value) ||
										HISTORY_DEFAULT_PAGE_SIZE;
									setHistoryPage(1);
									setHistoryPageSize(nextPageSize);
								}}
								className="rounded border border-[#2a2a35] bg-[#0f0f10] px-2 py-1 text-sm text-[#f1f1f3]"
							>
								{HISTORY_PAGE_SIZE_OPTIONS.map((size) => (
									<option key={size} value={size}>
										{size}
									</option>
								))}
							</select>
						</label>
						<button
							type="button"
							onClick={() =>
								void runTask(async () => {
									await loadPurchaseOrderHistory(
										historyPage,
										debouncedSearch,
										historyPageSize,
									);
								})
							}
							className="rounded border border-[#2a2a35] px-3 py-1 text-sm"
						>
							{/* {localText("Refresh", "تحديث")} */}
							<RefreshCw />
						</button>
					</div>
				</div>
				<p className="mb-3 text-md text-[#9ca3af]">
					{localText("Total orders", "إجمالي الطلبات")}: {historyTotal}
				</p>

				{isLoadingHistory ? (
					<p className="text-sm text-[#9ca3af]">{t("app.loading")}</p>
				) : null}

				<div className="space-y-2">
					{purchaseOrders.map((purchaseOrder) => (
						<div
							key={purchaseOrder.id}
							className="rounded border border-[#2a2a35] bg-[#0f0f10] p-3"
						>
							<div className="flex flex-wrap items-start justify-between gap-2">
								<div>
									<p className="font-bold text-xl text-[#f1f1f3]">
										{purchaseOrder.poNumber} -{" "}
										{purchaseOrder.supplierName || "-"}
									</p>
									<p className="text-md text-[#9ca3af]">
										{localText("Status", "الحالة")}:{" "}
										{statusLabel(purchaseOrder.status)} •{" "}
										{(purchaseOrder.items || []).length} {t("sales.items")} •{" "}
										<span className="text-[#f1f1f3] font-bold">
											{(() => {
												const poTotal = (purchaseOrder.items || []).reduce(
													(sum, item) =>
														sum + (item.quantity * Number(item.unitCost) || 0),
													0,
												);
												return formatAmount(poTotal);
											})()}
										</span>
									</p>
									<p className="text-md text-[#9ca3af]">
										{localText("Payment", "الدفع")}:{" "}
										<span
											className={cn(
												"text-white text-sm rounded-full px-2 font-bold",
												purchaseOrder.paymentStatus === "PAID"
													? "bg-[#22c55e]"
													: purchaseOrder.paymentStatus === "PARTIAL"
														? "bg-[#eab308]"
														: "bg-[#ef4444]",
											)}
										>
											{paymentStatusLabel(purchaseOrder.paymentStatus)}
										</span>{" "}
										<span className="text-black dark:text-white font-bold">
											({formatAmount(purchaseOrder.amountPaid || 0)})
										</span>
									</p>
									<p className="text-md text-[#6b7280]">
										{localText("Created", "تاريخ الإنشاء")}:{" "}
										{formatDate(purchaseOrder.createdAt)}
									</p>
									{purchaseOrder.receivedAt ? (
										<p className="text-md text-[#6b7280]">
											{localText("Received", "تاريخ الاستلام")}:{" "}
											{formatDate(purchaseOrder.receivedAt)}
										</p>
									) : null}
								</div>
								<div className="flex flex-wrap gap-2">
									{purchaseOrder.status !== "RECEIVED" ? (
										<button
											type="button"
											disabled={!isAdmin}
											onClick={() => receivePurchaseOrder(purchaseOrder.id)}
											className="rounded border border-[#2a2a35] px-3 py-1 text-md! disabled:cursor-not-allowed disabled:opacity-50 flex items-center gap-2 bg-green-500 text-white border border-green-900! font-bold!"
										>
											{t("settings.markReceived")}
											<PackageOpen />
										</button>
									) : null}
									{purchaseOrder.paymentStatus !== "PAID" &&
									purchaseOrder.status !== "CANCELLED"
										? (() => {
												const poTotal = (purchaseOrder.items || []).reduce(
													(sum, item) =>
														sum + (item.quantity * Number(item.unitCost) || 0),
													0,
												);
												const owed = poTotal - (purchaseOrder.amountPaid || 0);
												const isPayingThis = payTarget?.id === purchaseOrder.id;

												return isPayingThis ? (
													<div className="flex items-center gap-2">
														<input
															type="number"
															min={0}
															step="any"
															value={payInput}
															onChange={(e) => setPayInput(e.target.value)}
															onKeyDown={(e) => {
																if (e.key === "Enter") confirmPayment();
																if (e.key === "Escape") {
																	setPayTarget(null);
																	setPayInput("");
																}
															}}
															className="w-28 rounded border border-[#eab308] bg-[#0f0f10] px-2 py-1 text-md!"
															placeholder={formatAmount(owed)}
														/>
														<button
															type="button"
															onClick={confirmPayment}
															className="rounded bg-[#eab308] px-3 py-1 text-md! font-medium text-black"
														>
															{localText("Confirm", "تأكيد")}
														</button>
														<button
															type="button"
															onClick={() => {
																setPayTarget(null);
																setPayInput("");
															}}
															className="rounded border border-[#6b7280] px-2 py-1 text-md! text-[#9ca3af]"
														>
															{localText("Cancel", "إلغاء")}
														</button>
													</div>
												) : (
													<button
														type="button"
														disabled={!isAdmin}
														onClick={() =>
															payPurchaseOrder(purchaseOrder.id, owed)
														}
														className="rounded border border-[#eab308] px-3 py-1 text-md! bg-[#eab308] disabled:cursor-not-allowed disabled:opacity-50 flex items-center gap-2 text-yellow-900 font-bold!"
													>
														{localText("Pay Balance", "دفع الرصيد")} (
														{formatAmount(owed)})
														<CircleDollarSign />
													</button>
												);
											})()
										: null}
									<button
										type="button"
										disabled={!isAdmin}
										onClick={() => deletePurchaseOrder(purchaseOrder)}
										className="rounded border border-[#ef4444]/50 px-3 py-1 text-md! bg-[#ef4444] disabled:cursor-not-allowed disabled:opacity-50 text-white"
									>
										{/* {t("common.delete")} */}
										<X />
									</button>
								</div>
							</div>

							{purchaseOrder.items?.length ? (
								<div className="mt-2 space-y-1 border-t border-[#2a2a35] pt-2">
									{purchaseOrder.items.map((item) => (
										<div
											key={item.id}
											className="flex flex-wrap items-center justify-between gap-2 text-sm"
										>
											<p className="text-[#f1f1f3] font-bold">
												{item.itemSku} - {item.itemName}
											</p>
											<p className="text-[#9ca3af]">
												{localText("Qty", "الكمية")}:{" "}
												<span className="text-[#f1f1f3] font-bold">
													{item.quantity}
												</span>
												{" x "}
												{localText("Unit", "الوحدة")}:{" "}
												<span className="text-[#f1f1f3] font-bold">
													{formatAmount(parseNumber(item.unitCost, 0))}
												</span>
												<span>
													{" = "}
													{formatAmount(
														parseNumber(item.unitCost, 0) * item.quantity,
													)}
												</span>
											</p>
										</div>
									))}
									<div className="flex justify-end pt-1 border-t border-[#2a2a35]">
										<p className="text-[#f1f1f3] text-md">
											{localText("Order Total", "إجمالي الطلب")}:{" "}
											<span className="font-bold">
												{formatAmount(
													(purchaseOrder.items || []).reduce(
														(sum, item) =>
															sum +
															(item.quantity * Number(item.unitCost) || 0),
														0,
													),
												)}
											</span>
										</p>
									</div>
								</div>
							) : null}
						</div>
					))}
					{purchaseOrders.length < 1 && !isLoadingHistory ? (
						<p className="rounded border border-dashed border-[#2a2a35] bg-gray-100 dark:bg-black px-5 py-4 text-lg text-[#9ca3af]">
							{debouncedSearch.length > 0
								? localText(
										"No purchase orders match your search.",
										"لا توجد أوامر شراء مطابقة لبحثك.",
									)
								: localText(
										"No purchase-order history yet. Create your first order above.",
										"لا يوجد سجل أوامر شراء بعد. أنشئ أول طلب من الأعلى.",
									)}
						</p>
					) : null}
				</div>
				<Pager
					page={historyPage}
					totalPages={historyTotalPages}
					onPageChange={(nextPage) => setHistoryPage(nextPage)}
				/>
			</div>
		</div>
	);
}

export default memo(PurchaseOrdersPage);
