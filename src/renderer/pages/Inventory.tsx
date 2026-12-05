import {
	ArrowDown,
	ArrowUp,
	ArrowUpDown,
	Barcode,
	ChevronDown,
	ClipboardCheck,
	FileDown,
	FileUp,
	FilterX,
	ImageOff,
	Package,
	PlusCircle,
	PrinterIcon,
	SlidersHorizontal,
	Trash2,
	TriangleAlert,
} from "lucide-react";
import { memo, useCallback, useEffect, useMemo, useState } from "react";
import { useLocation } from "react-router-dom";
import { useShallow } from "zustand/react/shallow";
import { cn } from "../../lib/utils";
import type { InventoryCategory, InventoryItem, InventoryType, Supplier } from "../../types/database";
import BarcodePrintCenter from "../components/BarcodePrintCenter";
import ComboBox from "../components/ComboBox";
import Modal from "../components/Modal";
import Pager from "../components/Pager";
import StatusBadge from "../components/StatusBadge";
import { useLang } from "../hooks/useLang";
import { useAppActionsStore } from "../stores/appActionsStore";
import { useAuthStore } from "../stores/authStore";
import { useFormsStore } from "../stores/formsStore";
import { useInventoryStore } from "../stores/inventoryStore";
import { useOperationsStore } from "../stores/operationsStore";
import { useUiStore } from "../stores/uiStore";
import { toFileImageSrc } from "../utils/fileImageSrc";
import { translateInventoryType } from "../utils/inventoryTypeLabel";

function InventoryPage() {
	const { t, uiLanguage } = useLang();
	const location = useLocation();
	const isCashier = useAuthStore((state) => state.authSession.user?.role === "CASHIER");
	const [labelItem, setLabelItem] = useState<InventoryItem | null>(null);
	const [isBarcodePrintCenterOpen, setIsBarcodePrintCenterOpen] = useState(false);
	const [inventoryView, setInventoryView] = useState<"catalog" | "refill-queue">("catalog");
	const [stockAction, setStockAction] = useState<"adjustment" | "damaged" | null>(null);
	const [stockActionSearch, setStockActionSearch] = useState("");
	const [stockActionItems, setStockActionItems] = useState<InventoryItem[]>([]);
	const [stockActionItemId, setStockActionItemId] = useState("");
	const [stockActionSelectedItem, setStockActionSelectedItem] = useState<InventoryItem | null>(null);
	const [stockActionProductLabel, setStockActionProductLabel] = useState("");
	const [stockActionQuantity, setStockActionQuantity] = useState("");
	const [stockActionReason, setStockActionReason] = useState("");
	const [stockActionNotes, setStockActionNotes] = useState("");
	const [stockActionLoading, setStockActionLoading] = useState(false);
	const [stockActionError, setStockActionError] = useState("");
	const [bulkSelectedIds, setBulkSelectedIds] = useState<Set<number>>(() => new Set());
	const [isBulkEditOpen, setIsBulkEditOpen] = useState(false);
	const [bulkEditError, setBulkEditError] = useState("");
	const [bulkEditForm, setBulkEditForm] = useState({
		applyCategory: false,
		category: "",
		applyType: false,
		type: "",
		applySupplier: false,
		supplierId: "",
		applyBrand: false,
		brand: "",
		applyMinQuantity: false,
		minQuantity: "",
		applyCostPrice: false,
		costPrice: "",
		applySellPrice: false,
		sellPrice: "",
		priceChangeReason: "",
	});
	const [stockTotals, setStockTotals] = useState({
		refill: 0,
		out: 0,
		loading: false,
	});
	const localText = useCallback((en: string, ar: string) => (uiLanguage === "ar" ? ar : en), [uiLanguage]);
	const damagedReasons = [
		localText("Broken", "كسر"),
		localText("Electrical damage", "تلف كهربائي"),
		localText("Bad storage", "سوء تخزين"),
		localText("Water / humidity", "مياه / رطوبة"),
		localText("Internal use", "استخدام داخلي"),
		localText("Damaged during repair", "تلف أثناء الصيانة"),
		localText("Expired", "انتهاء صلاحية"),
		localText("Other", "سبب آخر"),
	];
	const { inventoryQuery, setInventoryQuery, inventory } = useInventoryStore(
		useShallow((state) => ({
			inventoryQuery: state.inventoryQuery,
			setInventoryQuery: state.setInventoryQuery,
			inventory: state.inventory,
		})),
	);
	const { bootstrap, suppliers } = useOperationsStore(
		useShallow((state) => ({
			bootstrap: state.bootstrap,
			suppliers: state.suppliers,
		})),
	);
	const { editingInventoryId } = useFormsStore(
		useShallow((state) => ({
			editingInventoryId: state.editingInventoryId,
		})),
	);
	const setTopSearch = useUiStore((state) => state.setTopSearch);
	const isLoading = useUiStore((state) => state.isLoading);
	const handleBarcodeEnsured = useCallback((updatedItem: InventoryItem) => {
		setLabelItem((current) => (current?.id === updatedItem.id ? updatedItem : current));
		const inventoryState = useInventoryStore.getState();
		inventoryState.setInventory({
			...inventoryState.inventory,
			rows: inventoryState.inventory.rows.map((item) => (item.id === updatedItem.id ? updatedItem : item)),
		});
		const formsState = useFormsStore.getState();
		if (formsState.editingInventoryId === updatedItem.id) {
			formsState.setInventoryForm((current) => ({ ...current, barcode: updatedItem.barcode || "" }));
		}
	}, []);

	const {
		openCreateInventoryModal,
		money,
		runTask,
		api,
		loadInventory,
		loadSettingsLists,
		refreshLowStock,
		refreshBootstrap,
		loadReports,
		openEditInventoryModal,
		closeInventoryModal,
	} = useAppActionsStore(
		useShallow((state) => ({
			openCreateInventoryModal: state.actions.openCreateInventoryModal,
			money: state.actions.money,
			runTask: state.actions.runTask,
			api: state.actions.api,
			loadInventory: state.actions.loadInventory,
			loadSettingsLists: state.actions.loadSettingsLists,
			refreshLowStock: state.actions.refreshLowStock,
			refreshBootstrap: state.actions.refreshBootstrap,
			loadReports: state.actions.loadReports,
			openEditInventoryModal: state.actions.openEditInventoryModal,
			closeInventoryModal: state.actions.closeInventoryModal,
		})),
	);
	const selectedStockActionItem =
		stockActionSelectedItem || stockActionItems.find((item) => `${item.id}` === `${stockActionItemId || ""}`) || null;
	const stockActionProductOptionLabel = useCallback((item: InventoryItem | null) => {
		if (!item) return "";
		return [item.name, item.sku, item.barcode].filter(Boolean).join(" - ");
	}, []);
	const stockActionProductOptions = stockActionItems.map((item) => stockActionProductOptionLabel(item));
	const parsedStockActionQuantity = Number.parseInt(stockActionQuantity, 10);
	const stockActionDifference =
		stockAction === "adjustment" && selectedStockActionItem
			? (Number.isFinite(parsedStockActionQuantity) ? parsedStockActionQuantity : 0) -
				Number(selectedStockActionItem.quantity || 0)
			: 0;
	const visibleInventoryIds = useMemo(
		() => new Set((inventory.rows || []).map((item: InventoryItem) => Number(item.id))),
		[inventory.rows],
	);
	const selectedVisibleItems = useMemo(
		() => (inventory.rows || []).filter((item: InventoryItem) => bulkSelectedIds.has(Number(item.id))),
		[inventory.rows, bulkSelectedIds],
	);
	const selectedVisibleCount = selectedVisibleItems.length;
	const hasVisibleSelection = selectedVisibleCount > 0;
	const allVisibleSelected =
		!isCashier &&
		inventoryView === "catalog" &&
		inventory.rows.length > 0 &&
		inventory.rows.every((item: InventoryItem) => bulkSelectedIds.has(Number(item.id)));

	useEffect(() => {
		if (!isCashier || inventoryQuery.sortBy !== "costPrice") {
			return;
		}
		setInventoryQuery((prev) => ({ ...prev, page: 1, sortBy: "sellPrice" }));
	}, [inventoryQuery.sortBy, isCashier, setInventoryQuery]);

	useEffect(() => {
		if (isCashier || suppliers.rows.length > 0) {
			return;
		}
		void loadSettingsLists();
	}, [isCashier, loadSettingsLists, suppliers.rows.length]);

	useEffect(() => {
		setBulkSelectedIds((prev) => {
			const next = new Set([...prev].filter((id) => visibleInventoryIds.has(id)));
			return next.size === prev.size ? prev : next;
		});
	}, [visibleInventoryIds]);

	const resetStockActionForm = useCallback(() => {
		setStockActionSearch("");
		setStockActionItems([]);
		setStockActionItemId("");
		setStockActionSelectedItem(null);
		setStockActionProductLabel("");
		setStockActionQuantity("");
		setStockActionReason("");
		setStockActionNotes("");
		setStockActionLoading(false);
		setStockActionError("");
	}, []);

	const openStockActionModal = useCallback(
		(nextAction: "adjustment" | "damaged") => {
			resetStockActionForm();
			setStockAction(nextAction);
		},
		[resetStockActionForm],
	);

	const closeStockActionModal = useCallback(() => {
		setStockAction(null);
		resetStockActionForm();
	}, [resetStockActionForm]);

	useEffect(() => {
		if (!stockAction) {
			return;
		}
		let active = true;
		setStockActionLoading(true);
		void api.inventory
			.getAll({
				search: stockActionSearch,
				page: 1,
				pageSize: 25,
				sortBy: "name",
				sortOrder: "asc",
			})
			.then((result) => {
				if (!active) return;
				const rows = Array.isArray(result?.rows) ? result.rows : [];
				setStockActionItems(rows);
			})
			.finally(() => {
				if (active) setStockActionLoading(false);
			});
		return () => {
			active = false;
		};
	}, [api, stockAction, stockActionSearch]);

	useEffect(() => {
		if (!selectedStockActionItem) {
			return;
		}
		const selectedLabel = stockActionProductOptionLabel(selectedStockActionItem);
		if (selectedLabel && stockActionProductLabel !== selectedLabel) {
			setStockActionProductLabel(selectedLabel);
			setStockActionSearch("");
		}
		if (stockAction === "adjustment") {
			setStockActionQuantity(`${selectedStockActionItem.quantity ?? 0}`);
		} else if (!stockActionQuantity) {
			setStockActionQuantity("1");
		}
	}, [
		selectedStockActionItem,
		stockAction,
		stockActionProductLabel,
		stockActionProductOptionLabel,
		stockActionQuantity,
	]);

	const handleStockActionProductChange = useCallback(
		(nextValue: string) => {
			setStockActionError("");
			setStockActionProductLabel(nextValue);
			setStockActionSearch(nextValue);
			const matchedItem = stockActionItems.find((item) => stockActionProductOptionLabel(item) === nextValue);
			if (matchedItem) {
				setStockActionItemId(`${matchedItem.id}`);
				setStockActionSelectedItem(matchedItem);
			} else {
				setStockActionItemId("");
				setStockActionSelectedItem(null);
			}
		},
		[stockActionItems, stockActionProductOptionLabel],
	);

	const saveStockAction = useCallback(() => {
		if (!stockAction || !selectedStockActionItem) {
			setStockActionError(localText("Choose a product first.", "اختر المنتج أولًا."));
			return;
		}
		const quantity = Number.parseInt(stockActionQuantity, 10);
		if (!Number.isInteger(quantity) || quantity < 0) {
			setStockActionError(localText("Enter a valid quantity.", "أدخل كمية صحيحة."));
			return;
		}
		if (stockAction === "damaged" && quantity < 1) {
			setStockActionError(localText("Damaged quantity must be at least 1.", "كمية الهالك يجب أن تكون 1 على الأقل."));
			return;
		}
		if (stockAction === "damaged" && quantity > Number(selectedStockActionItem.quantity || 0)) {
			setStockActionError(
				localText("Damaged quantity cannot exceed available stock.", "لا يمكن أن تكون كمية الهالك أكبر من المتاح."),
			);
			return;
		}
		if (stockAction === "adjustment" && quantity === Number(selectedStockActionItem.quantity || 0)) {
			setStockActionError(localText("Actual quantity matches system quantity.", "الكمية الفعلية مساوية لكمية النظام."));
			return;
		}
		if (!stockActionReason.trim()) {
			setStockActionError(localText("Enter a reason.", "أدخل السبب."));
			return;
		}
		setStockActionError("");
		const confirmed = window.confirm(
			localText(
				"Are you sure you want to execute this operation? Its effect cannot be removed from the stock ledger.",
				"هل أنت متأكد من تنفيذ هذه العملية؟ لا يمكن حذف أثرها من سجل المخزون.",
			),
		);
		if (!confirmed) {
			return;
		}
		void runTask(
			async () => {
				const payload = {
					inventoryItemId: Number(selectedStockActionItem.id),
					reason: stockActionReason.trim(),
					notes: stockActionNotes.trim() || null,
				};
				if (stockAction === "adjustment") {
					await api.inventory.createAdjustment({
						...payload,
						actualQuantity: quantity,
					});
				} else {
					await api.inventory.createDamagedStock({
						...payload,
						quantity,
					});
				}
				await Promise.all([loadInventory(), refreshLowStock(), loadReports(true)]);
				closeStockActionModal();
			},
			stockAction === "adjustment"
				? localText("Inventory adjustment saved.", "تم حفظ التسوية الجردية.")
				: localText("Damaged stock saved.", "تم حفظ الهالك."),
		);
	}, [
		api,
		closeStockActionModal,
		loadInventory,
		loadReports,
		localText,
		refreshLowStock,
		runTask,
		selectedStockActionItem,
		stockAction,
		stockActionNotes,
		stockActionQuantity,
		stockActionReason,
	]);

	useEffect(() => {
		let active = true;
		setStockTotals((prev) => ({ ...prev, loading: true }));
		void api.inventory
			.getStockCounts({
				search: inventoryQuery.search,
				category: inventoryQuery.category,
				type: inventoryQuery.type,
				supplierId: inventoryQuery.supplierId,
			})
			.then((payload: { refill: number; out: number }) => {
				if (!active) {
					return;
				}
				setStockTotals({
					refill: Math.max(0, Number(payload?.refill || 0)),
					out: Math.max(0, Number(payload?.out || 0)),
					loading: false,
				});
			})
			.catch(() => {
				if (!active) {
					return;
				}
				setStockTotals({
					refill: 0,
					out: 0,
					loading: false,
				});
			});
		return () => {
			active = false;
		};
	}, [api, inventoryQuery.search, inventoryQuery.category, inventoryQuery.type, inventoryQuery.supplierId]);

	useEffect(() => {
		const params = new URLSearchParams(location.search || "");
		const view = params.get("view");
		if (view !== "refill-queue") {
			return;
		}
		setInventoryView("refill-queue");
		setInventoryQuery((prev) => ({
			...prev,
			page: 1,
			stockState: "REFILL",
			sortBy: "quantity",
			sortOrder: "asc",
		}));
	}, [location.search, setInventoryQuery]);

	const lastInventoryUpdate = useMemo(() => {
		const rows = Array.isArray(inventory.rows) ? inventory.rows : [];
		return rows
			.map((item: InventoryItem) => (item.updatedAt ? new Date(item.updatedAt) : null))
			.filter((date: Date | null): date is Date => Boolean(date && !Number.isNaN(date.getTime())))
			.sort((a: Date, b: Date) => b.getTime() - a.getTime())[0];
	}, [inventory.rows]);

	const activeStockState = `${inventoryQuery.stockState || ""}`.toUpperCase();
	const outOfStockCountTotal = stockTotals.out;
	const refillCountTotal = stockTotals.refill;
	const setStockFilter = (nextStockState: string) => {
		setInventoryView("catalog");
		setInventoryQuery((prev) => ({
			...prev,
			page: 1,
			stockState: nextStockState,
			...(nextStockState
				? {}
				: {
						sortBy: "updatedAt",
						sortOrder: "desc",
					}),
		}));
	};
	const hasActiveFilters = Boolean(
		inventoryQuery.search ||
			inventoryQuery.category ||
			inventoryQuery.type ||
			inventoryQuery.supplierId ||
			inventoryQuery.stockState,
	);
	// const openCatalogView = () => {
	// 	setInventoryView("catalog");
	// 	setInventoryQuery((prev) => ({
	// 		...prev,
	// 		page: 1,
	// 		stockState: "",
	// 		sortBy: "updatedAt",
	// 		sortOrder: "desc",
	// 	}));
	// };
	// const openRefillQueueView = () => {
	// 	setInventoryView("refill-queue");
	// 	setInventoryQuery((prev) => ({
	// 		...prev,
	// 		page: 1,
	// 		stockState: "REFILL",
	// 		sortBy: "quantity",
	// 		sortOrder: "asc",
	// 	}));
	// };
	const quickRefill = (item: InventoryItem, quantityToAdd: number) => {
		void runTask(
			async () => {
				await api.inventory.adjustStock(
					item.id,
					quantityToAdd,
					"RECEIVED_SHIPMENT",
					localText(`Refill queue quick add +${quantityToAdd}`, `إضافة سريعة من قائمة إعادة التعبئة +${quantityToAdd}`),
				);
				await Promise.all([loadInventory(), refreshLowStock(), refreshBootstrap(), loadReports(true)]);
			},
			localText(`Added +${quantityToAdd} stock.`, `تمت إضافة +${quantityToAdd} للمخزون.`),
		);
	};
	const resetAllFilters = () => {
		setInventoryView("catalog");
		setTopSearch("");
		setInventoryQuery((prev) => ({
			...prev,
			page: 1,
			search: "",
			category: "",
			type: "",
			supplierId: "",
			stockState: "",
			sortBy: "updatedAt",
			sortOrder: "desc",
		}));
	};
	const formatInventoryDate = (value?: Date | null) => {
		if (!value) {
			return localText("No recent update", "لا يوجد تحديث حديث");
		}
		return value.toLocaleString(uiLanguage === "ar" ? "ar-EG" : "en-US", {
			dateStyle: "medium",
			timeStyle: "short",
		});
	};
	const setSort = (sortBy: string) => {
		setInventoryQuery((prev) => ({
			...prev,
			page: 1,
			sortBy,
			sortOrder: prev.sortBy === sortBy && prev.sortOrder === "asc" ? "desc" : "asc",
		}));
	};
	const toggleBulkItem = (itemId: number) => {
		setBulkSelectedIds((prev) => {
			const next = new Set(prev);
			if (next.has(itemId)) {
				next.delete(itemId);
			} else {
				next.add(itemId);
			}
			return next;
		});
	};
	const toggleAllVisibleBulkItems = () => {
		setBulkSelectedIds((prev) => {
			const next = new Set(prev);
			if (allVisibleSelected) {
				for (const item of inventory.rows) {
					next.delete(Number(item.id));
				}
			} else {
				for (const item of inventory.rows) {
					next.add(Number(item.id));
				}
			}
			return next;
		});
	};
	const closeBulkEditModal = () => {
		setIsBulkEditOpen(false);
		setBulkEditError("");
	};
	const clearBulkSelection = () => {
		setBulkSelectedIds(new Set());
		closeBulkEditModal();
	};
	const saveBulkEdit = () => {
		const selectedIds = selectedVisibleItems.map((item) => Number(item.id)).filter((id) => Number.isFinite(id) && id > 0);
		if (selectedIds.length < 1) {
			setBulkEditError(localText("Select at least one product.", "اختر منتجًا واحدًا على الأقل."));
			return;
		}
		const payload: Record<string, unknown> = {};
		if (bulkEditForm.applyCategory) {
			const category = bulkEditForm.category.trim();
			if (!category) {
				setBulkEditError(localText("Choose a category.", "اختر التصنيف."));
				return;
			}
			payload.category = category;
			payload.categories = [category];
		}
		if (bulkEditForm.applyType) {
			const type = bulkEditForm.type.trim();
			if (!type) {
				setBulkEditError(localText("Choose a type.", "اختر النوع."));
				return;
			}
			payload.type = type;
		}
		if (bulkEditForm.applySupplier) {
			if (!bulkEditForm.supplierId) {
				setBulkEditError(localText("Choose a supplier or clear the supplier.", "اختر موردًا أو اختر مسح المورد."));
				return;
			}
			payload.supplierId = bulkEditForm.supplierId === "__none__" ? null : Number(bulkEditForm.supplierId);
		}
		if (bulkEditForm.applyBrand) {
			payload.brand = bulkEditForm.brand.trim();
		}
		if (bulkEditForm.applyMinQuantity) {
			const minQuantity = Number.parseInt(bulkEditForm.minQuantity, 10);
			if (!Number.isInteger(minQuantity) || minQuantity < 1) {
				setBulkEditError(localText("Minimum quantity must be at least 1.", "الحد الأدنى يجب أن يكون 1 على الأقل."));
				return;
			}
			payload.minQuantity = minQuantity;
		}
		if (bulkEditForm.applyCostPrice) {
			const costPrice = Number(bulkEditForm.costPrice);
			if (!Number.isFinite(costPrice) || costPrice < 0) {
				setBulkEditError(localText("Enter a valid cost price.", "أدخل سعر تكلفة صحيح."));
				return;
			}
			payload.costPrice = costPrice;
		}
		if (bulkEditForm.applySellPrice) {
			const sellPrice = Number(bulkEditForm.sellPrice);
			if (!Number.isFinite(sellPrice) || sellPrice < 0) {
				setBulkEditError(localText("Enter a valid retail price.", "أدخل سعر بيع صحيح."));
				return;
			}
			payload.sellPrice = sellPrice;
		}
		if (bulkEditForm.applyCostPrice || bulkEditForm.applySellPrice) {
			payload.priceChangeReason =
				bulkEditForm.priceChangeReason.trim() || localText("Bulk inventory price update", "تعديل جماعي لأسعار المخزون");
		}
		if (Object.keys(payload).length < 1) {
			setBulkEditError(localText("Choose at least one field to update.", "اختر حقلًا واحدًا على الأقل للتعديل."));
			return;
		}
		setBulkEditError("");
		void runTask(
			async () => {
				for (const itemId of selectedIds) {
					await api.inventory.update(itemId, payload);
				}
				setBulkSelectedIds(new Set());
				setIsBulkEditOpen(false);
				await Promise.all([loadInventory(), refreshLowStock(), refreshBootstrap(), loadReports(true)]);
			},
			localText(`Updated ${selectedIds.length} products.`, `تم تعديل ${selectedIds.length} منتج.`),
		);
	};

	const secondaryActionClass =
		"inline-flex min-h-10 items-center gap-2 rounded-md border border-slate-200 bg-white px-3 py-2 font-bold text-slate-700 text-sm hover:border-main/50 hover:bg-main/5 hover:text-main focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-main/60 dark:border-[#2a2a35] dark:bg-[#0f0f10] dark:text-slate-200 dark:hover:bg-main/10";
	if (!bootstrap) {
		return null;
	}
	return (
		<div className="app-page-fill flex min-h-0 flex-1 animate-page flex-col gap-3 text-slate-900 dark:text-slate-100">
			<section className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm dark:border-[#2a2a35] dark:bg-[#15161a]">
				<div className="flex flex-wrap items-center justify-between gap-4">
					<div className="min-w-0">
						<h2 className="font-black text-2xl text-slate-950 dark:text-white">{localText("Inventory", "المخزون")}</h2>
						<p className="mt-1 font-semibold text-slate-500 text-xs dark:text-slate-400">
							{localText("Latest update in shown results", "آخر تحديث ضمن النتائج المعروضة")}:{" "}
							{formatInventoryDate(lastInventoryUpdate)}
						</p>
					</div>
					<div className="flex flex-wrap items-center gap-2">
						<div className="grid grid-cols-3 gap-2">
							<InventorySummaryButton
								label={localText("Products", "المنتجات")}
								value={`${inventory.total}`}
								active={!activeStockState}
								onClick={() => setStockFilter("")}
							/>
							<InventorySummaryButton
								label={localText("Low", "منخفض")}
								value={stockTotals.loading ? "—" : `${refillCountTotal}`}
								tone="warning"
								active={activeStockState === "REFILL"}
								onClick={() => setStockFilter("REFILL")}
							/>
							<InventorySummaryButton
								label={localText("Out", "نافد")}
								value={stockTotals.loading ? "—" : `${outOfStockCountTotal}`}
								tone="danger"
								active={activeStockState === "OUT"}
								onClick={() => setStockFilter("OUT")}
							/>
						</div>
					</div>
				</div>
			</section>

			<section className="rounded-lg border border-slate-200 bg-white p-3 shadow-sm dark:border-[#2a2a35] dark:bg-[#15161a]">
				<div className="flex flex-wrap items-center justify-between gap-2 border-slate-200 border-b pb-3 dark:border-[#2a2a35]">
					<div className="flex flex-wrap gap-2">
						{!isCashier ? (
							<>
								<button
									type="button"
									onClick={openCreateInventoryModal}
									className="inline-flex min-h-10 items-center gap-2 rounded-md bg-emerald-600 px-4 py-2 font-black text-sm text-white hover:bg-emerald-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60"
								>
									<PlusCircle className="size-4" />
									{t("inventory.addItem")}
								</button>
								<button
									type="button"
									onClick={() => openStockActionModal("adjustment")}
									className={secondaryActionClass}
								>
									<ClipboardCheck className="size-4" />
									{localText("Inventory adjustment", "تسوية جردية")}
								</button>
								<button type="button" onClick={() => openStockActionModal("damaged")} className={secondaryActionClass}>
									<TriangleAlert className="size-4" />
									{localText("Add damaged stock", "إضافة هالك")}
								</button>
							</>
						) : null}
						<button
							type="button"
							onClick={() => {
								setLabelItem(null);
								setIsBarcodePrintCenterOpen(true);
							}}
							className={secondaryActionClass}
						>
							<PrinterIcon className="size-4" />
							{localText("Barcode printing", "طباعة الباركود")}
						</button>
						{!isCashier ? (
							<details className="group relative">
								<summary className={cn(secondaryActionClass, "list-none [&::-webkit-details-marker]:hidden")}>
									{localText("More", "المزيد")}
									<ChevronDown className="size-4 transition-transform group-open:rotate-180" />
								</summary>
								<div className="absolute end-0 top-full z-30 mt-1 min-w-44 overflow-hidden rounded-md border border-slate-200 bg-white p-1 shadow-lg dark:border-[#2a2a35] dark:bg-[#15161a]">
									<button
										type="button"
										onClick={(event) => {
											event.currentTarget.closest("details")?.removeAttribute("open");
											void runTask(async () => {
												const result = await api.inventory.importCsv();
												if (!result || result.cancelled) return;
												await Promise.all([loadInventory(), refreshLowStock(), refreshBootstrap(), loadReports(true)]);
											}, t("inventory.inventoryCsvImported"));
										}}
										className="flex w-full items-center gap-2 rounded px-3 py-2 font-bold text-sm hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-main/60 dark:hover:bg-[#20212a]"
									>
										<FileUp className="size-4" />
										{t("common.importCsv")}
									</button>
									<button
										type="button"
										onClick={(event) => {
											event.currentTarget.closest("details")?.removeAttribute("open");
											void runTask(
												() => api.inventory.exportCsv().then(() => undefined),
												t("inventory.inventoryExportedCsv"),
											);
										}}
										className="flex w-full items-center gap-2 rounded px-3 py-2 font-bold text-sm hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-main/60 dark:hover:bg-[#20212a]"
									>
										<FileDown className="size-4" />
										{t("common.exportCsv")}
									</button>
								</div>
							</details>
						) : null}
					</div>
					{hasActiveFilters ? (
						<button type="button" onClick={resetAllFilters} className={secondaryActionClass}>
							<FilterX className="size-4" />
							{localText("Clear filters", "مسح الفلاتر")}
						</button>
					) : null}
				</div>

				<div className="mt-3 flex flex-wrap items-center gap-2">
					<div className="flex items-center gap-2 font-black text-slate-500 text-sm dark:text-slate-400">
						<SlidersHorizontal className="size-4" />
						{localText("Filters", "الفلاتر")}
					</div>
					{inventoryQuery.search ? (
						<span
							className="max-w-72 truncate rounded-full bg-main/10 px-3 py-1 font-bold text-main text-xs"
							title={inventoryQuery.search}
						>
							{localText("Search", "البحث")}: {inventoryQuery.search}
						</span>
					) : null}
				</div>
				<div className="mt-2 grid gap-2 lg:grid-cols-[1fr_1fr_1fr_auto]">
					<label>
						<select
							aria-label={t("common.category")}
							value={inventoryQuery.category}
							onChange={(event) =>
								setInventoryQuery((prev) => ({
									...prev,
									page: 1,
									category: event.target.value,
								}))
							}
							className="h-10 w-full rounded-md border border-slate-200 bg-white px-2 font-bold text-sm dark:border-[#2a2a35] dark:bg-[#0f0f10]"
						>
							<option value="">{t("inventory.allCategories")}</option>
							{bootstrap.enums.inventoryCategory.map((category: string) => (
								<option key={category} value={category}>
									{category}
								</option>
							))}
						</select>
					</label>
					<label>
						<select
							aria-label={t("common.type")}
							value={inventoryQuery.type}
							onChange={(event) =>
								setInventoryQuery((prev) => ({
									...prev,
									page: 1,
									type: event.target.value,
								}))
							}
							className="h-10 w-full rounded-md border border-slate-200 bg-white px-2 font-bold text-sm dark:border-[#2a2a35] dark:bg-[#0f0f10]"
						>
							<option value="">{t("inventory.allTypes")}</option>
							{bootstrap.enums.inventoryType.map((type: string) => (
								<option key={type} value={type}>
									{translateInventoryType(type, t)}
								</option>
							))}
						</select>
					</label>
					<label>
						<select
							aria-label={t("common.supplier")}
							value={inventoryQuery.supplierId}
							onChange={(event) =>
								setInventoryQuery((prev) => ({
									...prev,
									page: 1,
									supplierId: event.target.value,
								}))
							}
							className="h-10 w-full rounded-md border border-slate-200 bg-white px-2 font-bold text-sm dark:border-[#2a2a35] dark:bg-[#0f0f10]"
						>
							<option value="">{t("inventory.allSuppliers")}</option>
							{suppliers.rows.map((supplier: Supplier) => (
								<option key={supplier.id} value={supplier.id}>
									{supplier.name}
								</option>
							))}
						</select>
					</label>
					<div className="flex min-h-10 items-center rounded-md border border-slate-200 bg-slate-50 px-3 font-bold text-slate-500 text-xs dark:border-[#2a2a35] dark:bg-[#0f0f10] dark:text-slate-400">
						{localText(
							`Showing ${inventory.rows.length} of ${inventory.total}`,
							`المعروض ${inventory.rows.length} من ${inventory.total}`,
						)}
					</div>
				</div>
			</section>

			{!isCashier && inventoryView === "catalog" && hasVisibleSelection ? (
				<section className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-main/30 bg-main/10 px-3 py-2 text-sm shadow-sm dark:border-main/40">
					<div className="font-black text-main">
						{localText(
							`${selectedVisibleCount} products selected`,
							`تم تحديد ${selectedVisibleCount} منتج`,
						)}
					</div>
					<div className="flex flex-wrap gap-2">
						<button
							type="button"
							onClick={() => setIsBulkEditOpen(true)}
							className="inline-flex min-h-9 items-center gap-2 rounded-md bg-main px-3 py-1.5 font-black text-sm text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-main/60"
						>
							<ClipboardCheck className="size-4" />
							{localText("Bulk edit", "تعديل جماعي")}
						</button>
						<button type="button" onClick={clearBulkSelection} className={secondaryActionClass}>
							{localText("Clear selection", "مسح التحديد")}
						</button>
					</div>
				</section>
			) : null}

			{inventoryView === "catalog" ? (
				<div className="app-table-panel overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm dark:border-[#2a2a35] dark:bg-[#15161a]">
					<div className="app-table-scroll min-h-72 flex-1 overflow-auto">
						<table className={cn("w-full table-fixed text-left text-sm", isCashier ? "min-w-240" : "min-w-280")}>
							<thead
								className={cn(
									"sticky top-0 z-10 bg-slate-100 font-black text-slate-500 text-xs dark:bg-[#0f0f10] dark:text-slate-400",
									uiLanguage === "ar" ? "text-right" : "text-left",
								)}
							>
								<tr>
									{!isCashier ? (
										<th className="w-12 px-3 py-2">
											<input
												type="checkbox"
												checked={allVisibleSelected}
												onChange={toggleAllVisibleBulkItems}
												className="size-4 rounded border-slate-300 accent-main"
												aria-label={localText("Select all visible products", "تحديد كل المنتجات المعروضة")}
											/>
										</th>
									) : null}
									<InventorySortableHeader
										label={localText("Product", "المنتج")}
										column="name"
										className="w-80"
										activeColumn={inventoryQuery.sortBy}
										direction={inventoryQuery.sortOrder}
										onSort={setSort}
									/>
									<th className="w-56 px-3 py-2">{localText("Classification", "التصنيف")}</th>
									<th className="w-44 px-3 py-2">{t("common.supplier")}</th>
									<InventorySortableHeader
										label={localText("Stock", "المخزون")}
										column="quantity"
										className="w-44"
										activeColumn={inventoryQuery.sortBy}
										direction={inventoryQuery.sortOrder}
										onSort={setSort}
									/>
									{!isCashier ? (
										<InventorySortableHeader
											label={t("inventory.costPrice")}
											column="costPrice"
											className="w-36"
											activeColumn={inventoryQuery.sortBy}
											direction={inventoryQuery.sortOrder}
											onSort={setSort}
										/>
									) : null}
									<InventorySortableHeader
										label={t("inventory.retailPrice")}
										column="sellPrice"
										className="w-36"
										activeColumn={inventoryQuery.sortBy}
										direction={inventoryQuery.sortOrder}
										onSort={setSort}
									/>
									<th className="w-24 px-3 py-2 text-center">{t("inventory.barcode")}</th>
									{!isCashier ? (
										<th className="sticky end-0 w-32 bg-slate-100 px-3 py-2 dark:bg-[#0f0f10]">
											{t("common.actions")}
										</th>
									) : null}
								</tr>
							</thead>
							<tbody className={cn("", uiLanguage === "ar" ? "text-right" : "text-left")}>
								{inventory.rows.length < 1 ? (
									<tr className="border-slate-100 border-t dark:border-[#242630]">
										<td colSpan={isCashier ? 6 : 9} className="px-4 py-12 text-center">
											<div className="mx-auto flex max-w-md flex-col items-center gap-3 text-slate-500 dark:text-slate-400">
												<div className="flex size-11 items-center justify-center rounded-full bg-slate-100 text-slate-500 dark:bg-[#242630] dark:text-slate-300">
													<Package className="size-5" />
												</div>
												<div>
													<p className="font-black text-base text-slate-800 dark:text-slate-100">
														{activeStockState === "OUT"
															? localText("No out-of-stock products", "لا توجد منتجات نافدة")
															: activeStockState === "REFILL"
																? localText("No products need refill", "لا توجد منتجات تحتاج إعادة تعبئة")
																: localText("No products found", "لم يتم العثور على منتجات")}
													</p>
													<p className="mt-1 font-semibold text-xs">
														{hasActiveFilters
															? localText("Try clearing the current filters.", "جرّب مسح الفلاتر الحالية.")
															: localText(
																	"Add the first product to start managing stock.",
																	"أضف أول صنف لبدء إدارة المخزون.",
																)}
													</p>
												</div>
												{hasActiveFilters || !isCashier ? (
													<button
														type="button"
														onClick={hasActiveFilters ? resetAllFilters : openCreateInventoryModal}
														className="inline-flex min-h-10 items-center gap-2 rounded-md bg-main px-4 py-2 font-bold text-sm text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-main/60"
													>
														{hasActiveFilters ? <FilterX className="size-4" /> : <PlusCircle className="size-4" />}
														{hasActiveFilters ? localText("Clear filters", "مسح الفلاتر") : t("inventory.addItem")}
													</button>
												) : null}
											</div>
										</td>
									</tr>
								) : null}
								{inventory.rows.map((item: InventoryItem) => (
									<tr
										key={item.id}
										className={cn(
											"border-slate-100 border-t bg-white transition-colors hover:bg-slate-50 dark:border-[#242630] dark:bg-[#15161a] dark:hover:bg-[#1f212b]",
											item.stockStatus === "OUT" && "bg-rose-50 dark:bg-rose-500/10",
											item.stockStatus === "LOW" && "bg-amber-50 dark:bg-amber-500/10",
										)}
									>
										{!isCashier ? (
											<td className="px-3 py-2.5">
												<input
													type="checkbox"
													checked={bulkSelectedIds.has(Number(item.id))}
													onChange={() => toggleBulkItem(Number(item.id))}
													className="size-4 rounded border-slate-300 accent-main"
													aria-label={localText(`Select ${item.name}`, `تحديد ${item.name}`)}
												/>
											</td>
										) : null}
										<td className="px-3 py-2.5">
											<div className="flex min-w-0 items-center gap-3">
												{item.imagePath ? (
													<img
														src={toFileImageSrc(item.imagePath) || undefined}
														alt={item.name}
														className="size-11 shrink-0 rounded-md border border-slate-200 object-cover dark:border-[#2a2a35]"
													/>
												) : (
													<div className="flex size-11 shrink-0 items-center justify-center rounded-md border border-slate-300 border-dashed text-slate-400 dark:border-[#2a2a35]">
														<ImageOff className="size-4" />
													</div>
												)}
												<div className="min-w-0">
													<div className="truncate font-black text-slate-950 text-sm dark:text-white" title={item.name}>
														{item.name}
													</div>
													<div
														className="mt-0.5 truncate font-bold text-slate-500 text-xs dark:text-slate-400"
														title={item.sku}
													>
														{item.sku}
													</div>
												</div>
											</div>
										</td>
										<td className="px-3 py-2.5">
											<p
												className="truncate font-bold text-slate-700 text-sm dark:text-slate-200"
												title={(Array.isArray(item.categories) && item.categories.length > 0
													? item.categories
													: [item.category]
												)
													.filter(Boolean)
													.join(" • ")}
											>
												{(Array.isArray(item.categories) && item.categories.length > 0
													? item.categories
													: [item.category]
												)
													.filter(Boolean)
													.join(" • ") || "—"}
											</p>
											<div className="mt-1 flex min-w-0 items-center gap-1.5 text-xs">
												<span className="truncate text-slate-500 dark:text-slate-400" title={item.brand || undefined}>
													{item.brand || "—"}
												</span>
												<span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
													•
												</span>
												<span className="shrink-0 rounded-full bg-slate-200 px-2 py-0.5 font-black text-slate-700 dark:bg-[#242630] dark:text-white">
													{translateInventoryType(item.type, t)}
												</span>
											</div>
										</td>
										<td className="px-3 py-2.5">
											<p
												className="truncate font-bold text-slate-700 text-sm dark:text-slate-200"
												title={item.supplier?.name || undefined}
											>
												{item.supplier?.name || "—"}
											</p>
										</td>
										<td className="px-3 py-2.5">
											<div className="flex items-center justify-between gap-2">
												<div>
													<p
														className={cn(
															"font-black text-lg",
															item.stockStatus === "OUT"
																? "text-rose-600 dark:text-rose-300"
																: item.stockStatus === "LOW"
																	? "text-amber-700 dark:text-amber-300"
																	: "text-slate-950 dark:text-white",
														)}
													>
														{item.quantity}
													</p>
													<p className="font-semibold text-[11px] text-slate-500 dark:text-slate-400">
														{localText("Min", "الحد")}: {item.minQuantity}
													</p>
												</div>
												<StatusBadge value={item.stockStatus || "OK"} textsize="text-xs!" />
											</div>
										</td>
										{!isCashier ? (
											<td className="whitespace-nowrap px-3 py-2.5 font-black text-sm">{money(item.costPrice)}</td>
										) : null}
										<td className="whitespace-nowrap px-3 py-2.5 font-black text-sm">{money(item.sellPrice)}</td>
										<td className="px-3 py-2.5 text-center">
											<button
												type="button"
												onClick={() => {
													setLabelItem(item);
													setIsBarcodePrintCenterOpen(true);
												}}
												className="inline-flex size-9 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 hover:border-main hover:text-main focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-main/60 dark:border-[#2a2a35] dark:bg-[#0f0f10] dark:text-white"
												title={item.barcode || localText("Print barcode", "طباعة الباركود")}
												aria-label={localText(`Print barcode for ${item.name}`, `طباعة باركود ${item.name}`)}
											>
												<Barcode className="size-4" />
											</button>
										</td>
										{!isCashier ? (
											<td className="sticky end-0 bg-inherit px-3 py-2.5">
												<div className="flex items-center gap-1">
													<button
														type="button"
														onClick={() => openEditInventoryModal(item)}
														className="inline-flex min-h-8 items-center justify-center rounded-md bg-main px-3 py-1.5 font-black text-white text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-main/60"
													>
														{t("common.edit")}
													</button>
													<button
														type="button"
														onClick={() => {
															if (
																!window.confirm(`${t("inventory.deleteItemConfirm")} "${item.name}" (${item.sku})?`)
															) {
																return;
															}
															void runTask(async () => {
																await api.inventory.delete(item.id);
																if (editingInventoryId === item.id) {
																	closeInventoryModal();
																}
																await Promise.all([
																	loadInventory(),
																	refreshLowStock(),
																	refreshBootstrap(),
																	loadReports(true),
																]);
															}, t("inventory.inventoryItemDeleted"));
														}}
														className="inline-flex size-8 items-center justify-center rounded-md border border-rose-300 text-rose-600 hover:bg-rose-600 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/60 dark:border-rose-500/40"
														aria-label={localText(`Delete ${item.name}`, `حذف ${item.name}`)}
														title={t("common.delete")}
													>
														<Trash2 className="size-4" />
													</button>
												</div>
											</td>
										) : null}
									</tr>
								))}
							</tbody>
						</table>
					</div>
					<Pager
						page={inventory.page}
						totalPages={inventory.totalPages}
						onPageChange={(nextPage) => setInventoryQuery((prev) => ({ ...prev, page: nextPage }))}
					/>
				</div>
			) : (
				<div className="app-table-panel overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm dark:border-[#2a2a35] dark:bg-[#15161a]">
					<div className="app-table-scroll min-h-72 flex-1 overflow-auto">
						<table className={cn("w-full text-left text-sm", isCashier ? "min-w-180" : "min-w-220")}>
							<thead
								className={cn(
									"sticky top-0 z-10 bg-slate-100 font-black text-slate-500 text-xs dark:bg-[#0f0f10] dark:text-slate-400",
									uiLanguage === "ar" ? "text-right" : "text-left",
								)}
							>
								<tr>
									<th className="px-3 py-2">{t("common.name")}</th>
									<th className="px-3 py-2">SKU</th>
									<th className="px-3 py-2">{t("common.supplier")}</th>
									<th className="px-3 py-2">{t("inventory.stockQty")}</th>
									<th className="px-3 py-2">{t("inventory.minQty")}</th>
									<th className="px-3 py-2">{localText("Needed", "المطلوب")}</th>
									{!isCashier ? (
										<>
											<th className="px-3 py-2">{t("inventory.costPrice")}</th>
											<th className="px-3 py-2">{localText("Quick Refill", "إعادة تعبئة سريعة")}</th>
										</>
									) : null}
								</tr>
							</thead>
							<tbody className={cn("", uiLanguage === "ar" ? "text-right" : "text-left")}>
								{inventory.rows.length < 1 ? (
									<tr className="border-slate-100 border-t dark:border-[#242630]">
										<td
											colSpan={isCashier ? 6 : 8}
											className="px-3 py-10 text-center font-semibold text-slate-500 text-sm dark:text-slate-400"
										>
											{localText("No items currently need refill.", "لا توجد عناصر تحتاج إعادة تعبئة حاليًا.")}
										</td>
									</tr>
								) : null}
								{inventory.rows.map((item: InventoryItem) => {
									const neededQty = Math.max(1, Number(item.minQuantity) - Number(item.quantity));
									return (
										<tr
											key={item.id}
											className={cn(
												"border-slate-100 border-t transition-colors hover:bg-slate-50 dark:border-[#242630] dark:hover:bg-[#1f212b]",
												item.stockStatus === "OUT"
													? "bg-rose-50 dark:bg-rose-500/10"
													: "bg-amber-50 dark:bg-amber-500/10",
											)}
										>
											<td className="px-3 py-2">{item.name}</td>
											<td className="px-3 py-2">{item.sku}</td>
											<td className="px-3 py-2">{item.supplier?.name || "-"}</td>
											<td className="px-3 py-2 font-black text-rose-600 dark:text-rose-300">{item.quantity}</td>
											<td className="px-3 py-2">{item.minQuantity}</td>
											<td className="px-3 py-2 font-black text-amber-700 dark:text-amber-300">{neededQty}</td>
											{!isCashier ? <td className="px-3 py-2">{money(item.costPrice)}</td> : null}
											{!isCashier ? (
												<td className="px-3 py-2">
													<div className="flex flex-wrap gap-1">
														<button
															type="button"
															onClick={() => quickRefill(item, 5)}
															className="min-h-8 rounded-md border border-amber-300 bg-amber-50 px-2 py-1 font-black text-amber-700 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/60 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-300"
														>
															+5
														</button>
														<button
															type="button"
															onClick={() => quickRefill(item, 10)}
															className="min-h-8 rounded-md border border-emerald-300 bg-emerald-50 px-2 py-1 font-black text-emerald-700 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 dark:border-emerald-500/40 dark:bg-emerald-500/10 dark:text-emerald-300"
														>
															+10
														</button>
														<button
															type="button"
															onClick={() => openEditInventoryModal(item)}
															className="min-h-8 rounded-md border border-slate-200 bg-white px-2 py-1 font-bold text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-main/60 dark:border-[#2a2a35] dark:bg-[#0f0f10]"
														>
															{t("common.edit")}
														</button>
													</div>
												</td>
											) : null}
										</tr>
									);
								})}
							</tbody>
						</table>
					</div>
					<Pager
						page={inventory.page}
						totalPages={inventory.totalPages}
						onPageChange={(nextPage) => setInventoryQuery((prev) => ({ ...prev, page: nextPage }))}
					/>
				</div>
			)}

			{!isCashier ? (
				<Modal
					title={
						stockAction === "adjustment"
							? localText("Inventory adjustment", "تسوية جردية")
							: localText("Damaged stock", "هالك البضاعة")
					}
					open={Boolean(stockAction)}
					onClose={closeStockActionModal}
				>
					<div className="space-y-4 text-slate-900 text-sm dark:text-slate-100">
						<div className="rounded-md border border-amber-500/30 bg-amber-500/10 p-3 text-amber-900 text-md! leading-5 dark:text-amber-50">
							{localText(
								"This operation updates stock and records a permanent stock movement.",
								"هذه العملية تعدل المخزون وتسجل حركة دائمة في سجل المخزون.",
							)}
						</div>
						<div className="space-y-1">
							<ComboBox
								label={localText("Product", "المنتج")}
								value={stockActionProductLabel}
								onChange={handleStockActionProductChange}
								options={stockActionProductOptions}
								placeholder={localText("Search by name, SKU or barcode", "ابحث بالاسم أو الكود أو الباركود")}
								ariaLabel={localText("Product", "المنتج")}
							/>
							{stockActionLoading ? (
								<p className="text-[#9ca3af] text-xs">{localText("Loading products...", "جاري تحميل المنتجات...")}</p>
							) : null}
						</div>
						{selectedStockActionItem ? (
							<div className="grid gap-3 rounded-md bg-slate-100 p-3 sm:grid-cols-3 dark:bg-[#111116]">
								<div>
									<p className="text-[#9ca3af] text-xs">{localText("System qty", "كمية النظام")}</p>
									<p className="mt-1 font-semibold text-lg">{selectedStockActionItem.quantity}</p>
								</div>
								<div>
									<p className="text-[#9ca3af] text-xs">{localText("Unit cost", "تكلفة الوحدة")}</p>
									<p className="mt-1 font-semibold text-lg">{money(selectedStockActionItem.costPrice)}</p>
								</div>
								<div>
									<p className="text-[#9ca3af] text-xs">
										{stockAction === "adjustment" ? localText("Difference", "الفرق") : localText("Loss", "الخسارة")}
									</p>
									<p className="mt-1 font-semibold text-lg">
										{stockAction === "adjustment"
											? `${stockActionDifference > 0 ? "+" : ""}${stockActionDifference}`
											: money(
													(Number.isFinite(parsedStockActionQuantity) ? parsedStockActionQuantity : 0) *
														Number(selectedStockActionItem.costPrice || 0),
												)}
									</p>
								</div>
							</div>
						) : null}
						{stockActionError ? (
							<div
								role="alert"
								className="rounded-md bg-rose-50 px-3 py-2 font-bold text-rose-700 text-sm dark:bg-rose-500/10 dark:text-rose-300"
							>
								{stockActionError}
							</div>
						) : null}
						<label className="block space-y-1">
							<span className="font-bold text-slate-700 dark:text-slate-200">
								{stockAction === "adjustment"
									? localText("Actual quantity", "الكمية الفعلية")
									: localText("Damaged quantity", "كمية الهالك")}
							</span>
							<input
								type="number"
								min={stockAction === "damaged" ? 1 : 0}
								max={stockAction === "damaged" ? selectedStockActionItem?.quantity : undefined}
								value={stockActionQuantity}
								onChange={(event) => {
									setStockActionQuantity(event.target.value);
									setStockActionError("");
								}}
								aria-invalid={Boolean(stockActionError)}
								className="h-11 w-full rounded-md border border-slate-200 bg-white px-3 text-slate-950 outline-none focus:border-main focus:ring-2 focus:ring-main/20 dark:border-[#2a2a35] dark:bg-[#111116] dark:text-white"
							/>
						</label>
						<label htmlFor="stock-action-reason" className="block space-y-1">
							<span className="font-bold text-slate-700 dark:text-slate-200">{localText("Reason", "السبب")}</span>
							{stockAction === "damaged" ? (
								<select
									id="stock-action-reason"
									value={stockActionReason}
									onChange={(event) => {
										setStockActionReason(event.target.value);
										setStockActionError("");
									}}
									aria-invalid={Boolean(stockActionError)}
									className="h-11 w-full rounded-md border border-slate-200 bg-white px-3 text-slate-950 outline-none focus:border-main focus:ring-2 focus:ring-main/20 dark:border-[#2a2a35] dark:bg-[#111116] dark:text-white"
								>
									<option value="">{localText("Choose reason", "اختر السبب")}</option>
									{damagedReasons.map((reason) => (
										<option key={reason} value={reason}>
											{reason}
										</option>
									))}
								</select>
							) : (
								<input
									id="stock-action-reason"
									value={stockActionReason}
									onChange={(event) => {
										setStockActionReason(event.target.value);
										setStockActionError("");
									}}
									aria-invalid={Boolean(stockActionError)}
									className="h-11 w-full rounded-md border border-slate-200 bg-white px-3 text-slate-950 outline-none focus:border-main focus:ring-2 focus:ring-main/20 dark:border-[#2a2a35] dark:bg-[#111116] dark:text-white"
								/>
							)}
						</label>
						<label className="block space-y-1">
							<span className="font-bold text-slate-700 dark:text-slate-200">{localText("Notes", "ملاحظات")}</span>
							<textarea
								value={stockActionNotes}
								onChange={(event) => setStockActionNotes(event.target.value)}
								rows={3}
								className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-slate-950 outline-none focus:border-main focus:ring-2 focus:ring-main/20 dark:border-[#2a2a35] dark:bg-[#111116] dark:text-white"
							/>
						</label>
						<div className="flex justify-end gap-2 border-slate-200 border-t pt-3 dark:border-[#2a2a35]">
							<button
								type="button"
								onClick={closeStockActionModal}
								className="min-h-10 rounded-md border border-slate-200 px-4 py-2 font-bold text-slate-700 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-main/60 dark:border-[#2a2a35] dark:text-slate-200 dark:hover:bg-[#20212a]"
							>
								{localText("Cancel", "إلغاء")}
							</button>
							<button
								type="button"
								onClick={saveStockAction}
								disabled={!selectedStockActionItem || stockActionLoading || isLoading}
								className="min-h-10 rounded-md bg-emerald-600 px-4 py-2 font-black text-white hover:bg-emerald-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 disabled:cursor-not-allowed disabled:opacity-50"
							>
								{localText("Save", "حفظ")}
							</button>
						</div>
					</div>
				</Modal>
			) : null}

			{!isCashier ? (
				<Modal
					title={localText("Bulk edit products", "تعديل جماعي للمنتجات")}
					open={isBulkEditOpen}
					onClose={closeBulkEditModal}
					size="max-w-3xl"
				>
					<div className="space-y-4 text-slate-900 text-sm dark:text-slate-100">
						<div className="rounded-md border border-main/30 bg-main/10 p-3 font-bold text-main text-sm">
							{localText(
								`This will update ${selectedVisibleCount} selected products. Stock quantity is not included here.`,
								`سيتم تعديل ${selectedVisibleCount} منتج محدد. كمية المخزون غير موجودة هنا.`,
							)}
						</div>
						{bulkEditError ? (
							<div
								role="alert"
								className="rounded-md bg-rose-50 px-3 py-2 font-bold text-rose-700 text-sm dark:bg-rose-500/10 dark:text-rose-300"
							>
								{bulkEditError}
							</div>
						) : null}
						<div className="grid gap-3 md:grid-cols-2">
							<label className="space-y-1 rounded-md border border-slate-200 p-3 dark:border-[#2a2a35]">
								<span className="flex items-center gap-2 font-black text-slate-700 dark:text-slate-200">
									<input
										type="checkbox"
										checked={bulkEditForm.applyCategory}
										onChange={(event) =>
											setBulkEditForm((prev) => ({ ...prev, applyCategory: event.target.checked }))
										}
										className="size-4 accent-main"
									/>
									{t("common.category")}
								</span>
								<select
									value={bulkEditForm.category}
									onChange={(event) => setBulkEditForm((prev) => ({ ...prev, category: event.target.value }))}
									disabled={!bulkEditForm.applyCategory}
									className="h-10 w-full rounded-md border border-slate-200 bg-white px-2 font-bold text-sm disabled:opacity-60 dark:border-[#2a2a35] dark:bg-[#0f0f10]"
								>
									<option value="">{localText("Choose category", "اختر التصنيف")}</option>
									{bootstrap.enums.inventoryCategory.map((category: InventoryCategory) => (
										<option key={category} value={category}>
											{category}
										</option>
									))}
								</select>
							</label>
							<label className="space-y-1 rounded-md border border-slate-200 p-3 dark:border-[#2a2a35]">
								<span className="flex items-center gap-2 font-black text-slate-700 dark:text-slate-200">
									<input
										type="checkbox"
										checked={bulkEditForm.applyType}
										onChange={(event) => setBulkEditForm((prev) => ({ ...prev, applyType: event.target.checked }))}
										className="size-4 accent-main"
									/>
									{t("common.type")}
								</span>
								<select
									value={bulkEditForm.type}
									onChange={(event) => setBulkEditForm((prev) => ({ ...prev, type: event.target.value }))}
									disabled={!bulkEditForm.applyType}
									className="h-10 w-full rounded-md border border-slate-200 bg-white px-2 font-bold text-sm disabled:opacity-60 dark:border-[#2a2a35] dark:bg-[#0f0f10]"
								>
									<option value="">{localText("Choose type", "اختر النوع")}</option>
									{bootstrap.enums.inventoryType.map((type: InventoryType) => (
										<option key={type} value={type}>
											{translateInventoryType(type, t)}
										</option>
									))}
								</select>
							</label>
							<label className="space-y-1 rounded-md border border-slate-200 p-3 dark:border-[#2a2a35]">
								<span className="flex items-center gap-2 font-black text-slate-700 dark:text-slate-200">
									<input
										type="checkbox"
										checked={bulkEditForm.applySupplier}
										onChange={(event) =>
											setBulkEditForm((prev) => ({ ...prev, applySupplier: event.target.checked }))
										}
										className="size-4 accent-main"
									/>
									{t("common.supplier")}
								</span>
								<select
									value={bulkEditForm.supplierId}
									onChange={(event) => setBulkEditForm((prev) => ({ ...prev, supplierId: event.target.value }))}
									disabled={!bulkEditForm.applySupplier}
									className="h-10 w-full rounded-md border border-slate-200 bg-white px-2 font-bold text-sm disabled:opacity-60 dark:border-[#2a2a35] dark:bg-[#0f0f10]"
								>
									<option value="">{localText("Choose supplier", "اختر مورد")}</option>
									<option value="__none__">{localText("Clear supplier", "مسح المورد")}</option>
									{suppliers.rows.map((supplier: Supplier) => (
										<option key={supplier.id} value={supplier.id}>
											{supplier.name}
										</option>
									))}
								</select>
							</label>
							<label className="space-y-1 rounded-md border border-slate-200 p-3 dark:border-[#2a2a35]">
								<span className="flex items-center gap-2 font-black text-slate-700 dark:text-slate-200">
									<input
										type="checkbox"
										checked={bulkEditForm.applyBrand}
										onChange={(event) => setBulkEditForm((prev) => ({ ...prev, applyBrand: event.target.checked }))}
										className="size-4 accent-main"
									/>
									{t("common.brand")}
								</span>
								<input
									value={bulkEditForm.brand}
									onChange={(event) => setBulkEditForm((prev) => ({ ...prev, brand: event.target.value }))}
									disabled={!bulkEditForm.applyBrand}
									placeholder={localText("Empty value clears brand", "قيمة فارغة تمسح البراند")}
									className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 font-bold text-sm disabled:opacity-60 dark:border-[#2a2a35] dark:bg-[#0f0f10]"
								/>
							</label>
							<label className="space-y-1 rounded-md border border-slate-200 p-3 dark:border-[#2a2a35]">
								<span className="flex items-center gap-2 font-black text-slate-700 dark:text-slate-200">
									<input
										type="checkbox"
										checked={bulkEditForm.applyMinQuantity}
										onChange={(event) =>
											setBulkEditForm((prev) => ({ ...prev, applyMinQuantity: event.target.checked }))
										}
										className="size-4 accent-main"
									/>
									{t("inventory.minQty")}
								</span>
								<input
									type="number"
									min={1}
									value={bulkEditForm.minQuantity}
									onChange={(event) => setBulkEditForm((prev) => ({ ...prev, minQuantity: event.target.value }))}
									disabled={!bulkEditForm.applyMinQuantity}
									className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 font-bold text-sm disabled:opacity-60 dark:border-[#2a2a35] dark:bg-[#0f0f10]"
								/>
							</label>
							<label className="space-y-1 rounded-md border border-slate-200 p-3 dark:border-[#2a2a35]">
								<span className="flex items-center gap-2 font-black text-slate-700 dark:text-slate-200">
									<input
										type="checkbox"
										checked={bulkEditForm.applyCostPrice}
										onChange={(event) =>
											setBulkEditForm((prev) => ({ ...prev, applyCostPrice: event.target.checked }))
										}
										className="size-4 accent-main"
									/>
									{t("inventory.costPrice")}
								</span>
								<input
									type="number"
									min={0}
									step="0.01"
									value={bulkEditForm.costPrice}
									onChange={(event) => setBulkEditForm((prev) => ({ ...prev, costPrice: event.target.value }))}
									disabled={!bulkEditForm.applyCostPrice}
									className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 font-bold text-sm disabled:opacity-60 dark:border-[#2a2a35] dark:bg-[#0f0f10]"
								/>
							</label>
							<label className="space-y-1 rounded-md border border-slate-200 p-3 dark:border-[#2a2a35]">
								<span className="flex items-center gap-2 font-black text-slate-700 dark:text-slate-200">
									<input
										type="checkbox"
										checked={bulkEditForm.applySellPrice}
										onChange={(event) =>
											setBulkEditForm((prev) => ({ ...prev, applySellPrice: event.target.checked }))
										}
										className="size-4 accent-main"
									/>
									{t("inventory.retailPrice")}
								</span>
								<input
									type="number"
									min={0}
									step="0.01"
									value={bulkEditForm.sellPrice}
									onChange={(event) => setBulkEditForm((prev) => ({ ...prev, sellPrice: event.target.value }))}
									disabled={!bulkEditForm.applySellPrice}
									className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 font-bold text-sm disabled:opacity-60 dark:border-[#2a2a35] dark:bg-[#0f0f10]"
								/>
							</label>
							<label className="space-y-1 rounded-md border border-slate-200 p-3 md:col-span-2 dark:border-[#2a2a35]">
								<span className="font-black text-slate-700 dark:text-slate-200">
									{localText("Price change reason", "سبب تغيير السعر")}
								</span>
								<input
									value={bulkEditForm.priceChangeReason}
									onChange={(event) =>
										setBulkEditForm((prev) => ({ ...prev, priceChangeReason: event.target.value }))
									}
									disabled={!bulkEditForm.applyCostPrice && !bulkEditForm.applySellPrice}
									placeholder={localText("Used only when changing prices", "يستخدم فقط عند تغيير الأسعار")}
									className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 font-bold text-sm disabled:opacity-60 dark:border-[#2a2a35] dark:bg-[#0f0f10]"
								/>
							</label>
						</div>
						<div className="flex justify-end gap-2 border-slate-200 border-t pt-3 dark:border-[#2a2a35]">
							<button
								type="button"
								onClick={closeBulkEditModal}
								className="min-h-10 rounded-md border border-slate-200 px-4 py-2 font-bold text-slate-700 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-main/60 dark:border-[#2a2a35] dark:text-slate-200 dark:hover:bg-[#20212a]"
							>
								{localText("Cancel", "إلغاء")}
							</button>
							<button
								type="button"
								onClick={saveBulkEdit}
								disabled={isLoading || selectedVisibleCount < 1}
								className="min-h-10 rounded-md bg-main px-4 py-2 font-black text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-main/60 disabled:cursor-not-allowed disabled:opacity-50"
							>
								{localText("Apply changes", "تطبيق التعديلات")}
							</button>
						</div>
					</div>
				</Modal>
			) : null}

			{isBarcodePrintCenterOpen ? (
				<BarcodePrintCenter
					onClose={() => {
						setIsBarcodePrintCenterOpen(false);
						setLabelItem(null);
					}}
					onBarcodeEnsured={handleBarcodeEnsured}
					api={api}
					bootstrap={bootstrap}
					suppliers={suppliers.rows}
					initialItem={labelItem}
					initialFilters={inventoryQuery}
					money={money}
					uiLanguage={uiLanguage}
				/>
			) : null}
		</div>
	);
}

function InventorySummaryButton({
	label,
	value,
	tone = "neutral",
	active,
	onClick,
}: {
	label: string;
	value: string;
	tone?: "neutral" | "warning" | "danger";
	active: boolean;
	onClick: () => void;
}) {
	return (
		<button
			type="button"
			onClick={onClick}
			aria-pressed={active}
			className={cn(
				"min-w-20 rounded-md border px-3 py-1.5 text-start transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-main/60",
				active
					? "border-main bg-main/10"
					: "border-slate-200 bg-slate-50 hover:bg-slate-100 dark:border-[#2a2a35] dark:bg-[#0f0f10] dark:hover:bg-[#20212a]",
				tone === "warning" && active && "border-amber-500 bg-amber-50 dark:bg-amber-500/10",
				tone === "danger" && active && "border-rose-500 bg-rose-50 dark:bg-rose-500/10",
			)}
		>
			<span className="block font-bold text-[11px] text-slate-500 dark:text-slate-400">{label}</span>
			<span
				className={cn(
					"mt-0.5 block font-black text-base text-slate-950 dark:text-white",
					tone === "warning" && "text-amber-700 dark:text-amber-300",
					tone === "danger" && "text-rose-600 dark:text-rose-300",
				)}
			>
				{value}
			</span>
		</button>
	);
}

function InventorySortableHeader({
	label,
	column,
	className,
	activeColumn,
	direction,
	onSort,
}: {
	label: string;
	column: string;
	className?: string;
	activeColumn: string;
	direction: "asc" | "desc";
	onSort: (column: string) => void;
}) {
	const isActive = activeColumn === column;
	const sortState: "none" | "ascending" | "descending" = !isActive
		? "none"
		: direction === "asc"
			? "ascending"
			: "descending";
	return (
		<th className={cn("px-3 py-2", className)} aria-sort={sortState}>
			<button
				type="button"
				onClick={() => onSort(column)}
				className="inline-flex min-h-8 items-center gap-1.5 rounded px-1 font-black hover:text-main focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-main/60"
			>
				<span>{label}</span>
				{isActive ? (
					direction === "asc" ? (
						<ArrowUp className="size-3.5" aria-hidden="true" />
					) : (
						<ArrowDown className="size-3.5" aria-hidden="true" />
					)
				) : (
					<ArrowUpDown className="size-3.5 opacity-50" aria-hidden="true" />
				)}
			</button>
		</th>
	);
}

export default memo(InventoryPage);
