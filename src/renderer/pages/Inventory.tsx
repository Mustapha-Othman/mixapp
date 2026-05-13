import JsBarcode from "jsbarcode";
import {
	AlertTriangle,
	Barcode,
	Boxes,
	ClipboardCheck,
	Eye,
	FileDown,
	FileUp,
	ImageOff,
	Loader2,
	Package,
	PlusCircle,
	PrinterIcon,
	RefreshCcw,
	Search,
	SlidersHorizontal,
	Tag,
	TrendingUp,
	TriangleAlert,
	Trash2,
	Warehouse,
} from "lucide-react";
import type React from "react";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { useShallow } from "zustand/react/shallow";
import { cn } from "../../lib/utils";
import ComboBox from "../components/ComboBox";
import Modal from "../components/Modal";
import Pager from "../components/Pager";
import StatusBadge from "../components/StatusBadge";
import { useLang } from "../hooks/useLang";
import { useAppActionsStore } from "../stores/appActionsStore";
import { useFormsStore } from "../stores/formsStore";
import { useInventoryStore } from "../stores/inventoryStore";
import { useOperationsStore } from "../stores/operationsStore";
import { useUiStore } from "../stores/uiStore";
import { toFileImageSrc } from "../utils/fileImageSrc";
import { translateInventoryType } from "../utils/inventoryTypeLabel";

function InventoryPage() {
	const { t, uiLanguage } = useLang();
	const location = useLocation();
	const barcodeCanvasRef = useRef<HTMLCanvasElement | null>(null);
	const [labelItem, setLabelItem] = useState<any>(null);
	const [isPrintingAll, setIsPrintingAll] = useState(false);
	const [inventoryView, setInventoryView] = useState<
		"catalog" | "refill-queue"
	>("catalog");
	const [stockAction, setStockAction] = useState<
		"adjustment" | "damaged" | null
	>(null);
	const [stockActionSearch, setStockActionSearch] = useState("");
	const [stockActionItems, setStockActionItems] = useState<any[]>([]);
	const [stockActionItemId, setStockActionItemId] = useState("");
	const [stockActionSelectedItem, setStockActionSelectedItem] = useState<any>(null);
	const [stockActionProductLabel, setStockActionProductLabel] = useState("");
	const [stockActionQuantity, setStockActionQuantity] = useState("");
	const [stockActionReason, setStockActionReason] = useState("");
	const [stockActionNotes, setStockActionNotes] = useState("");
	const [stockActionLoading, setStockActionLoading] = useState(false);
	const [stockTotals, setStockTotals] = useState({
		refill: 0,
		out: 0,
		loading: false,
	});
	const localText = (en: string, ar: string) => (uiLanguage === "ar" ? ar : en);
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

	const {
		openCreateInventoryModal,
		money,
		runTask,
		api,
		loadInventory,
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
			refreshLowStock: state.actions.refreshLowStock,
			refreshBootstrap: state.actions.refreshBootstrap,
			loadReports: state.actions.loadReports,
			openEditInventoryModal: state.actions.openEditInventoryModal,
			closeInventoryModal: state.actions.closeInventoryModal,
		})),
	);
	const selectedStockActionItem =
		stockActionSelectedItem ||
		stockActionItems.find(
			(item) => `${item.id}` === `${stockActionItemId || ""}`,
		) || null;
	const stockActionProductOptionLabel = useCallback((item: any) => {
		if (!item) return "";
		return [item.name, item.sku, item.barcode].filter(Boolean).join(" - ");
	}, []);
	const stockActionProductOptions = stockActionItems.map((item) =>
		stockActionProductOptionLabel(item),
	);
	const parsedStockActionQuantity = Number.parseInt(stockActionQuantity, 10);
	const stockActionDifference =
		stockAction === "adjustment" && selectedStockActionItem
			? (Number.isFinite(parsedStockActionQuantity)
					? parsedStockActionQuantity
					: 0) - Number(selectedStockActionItem.quantity || 0)
			: 0;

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
			.then((result: any) => {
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
	}, [
		api,
		stockAction,
		stockActionSearch,
	]);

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
	]);

	const handleStockActionProductChange = useCallback(
		(nextValue: string) => {
			setStockActionProductLabel(nextValue);
			setStockActionSearch(nextValue);
			const matchedItem = stockActionItems.find(
				(item) => stockActionProductOptionLabel(item) === nextValue,
			);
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
			return;
		}
		const quantity = Number.parseInt(stockActionQuantity, 10);
		if (!Number.isInteger(quantity) || quantity < 0) {
			alert(localText("Enter a valid quantity.", "أدخل كمية صحيحة."));
			return;
		}
		if (stockAction === "damaged" && quantity < 1) {
			alert(
				localText(
					"Damaged quantity must be at least 1.",
					"كمية الهالك يجب أن تكون 1 على الأقل.",
				),
			);
			return;
		}
		if (
			stockAction === "damaged" &&
			quantity > Number(selectedStockActionItem.quantity || 0)
		) {
			alert(
				localText(
					"Damaged quantity cannot exceed available stock.",
					"لا يمكن أن تكون كمية الهالك أكبر من المتاح.",
				),
			);
			return;
		}
		if (
			stockAction === "adjustment" &&
			quantity === Number(selectedStockActionItem.quantity || 0)
		) {
			alert(
				localText(
					"Actual quantity matches system quantity.",
					"الكمية الفعلية مساوية لكمية النظام.",
				),
			);
			return;
		}
		if (!stockActionReason.trim()) {
			alert(localText("Enter a reason.", "أدخل السبب."));
			return;
		}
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
				await Promise.all([
					loadInventory(),
					refreshLowStock(),
					loadReports(true),
				]);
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
		if (!labelItem || !barcodeCanvasRef.current) {
			return;
		}
		const sourceCode = labelItem.barcode || labelItem.sku;
		if (!sourceCode) {
			return;
		}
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
			// Keep modal open and let user close it.
		}
	}, [labelItem]);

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
	}, [
		api,
		inventoryQuery.search,
		inventoryQuery.category,
		inventoryQuery.type,
		inventoryQuery.supplierId,
	]);

	useEffect(() => {
		const params = new URLSearchParams(location.search || "");
		const view = params.get("view");
		if (view !== "refill-queue") {
			return;
		}
		setInventoryView("refill-queue");
		setInventoryQuery((prev: any) => ({
			...prev,
			page: 1,
			stockState: "REFILL",
			sortBy: "quantity",
			sortOrder: "asc",
		}));
	}, [location.search, setInventoryQuery]);

	const inventoryMetrics = useMemo(() => {
		const rows = Array.isArray(inventory.rows) ? inventory.rows : [];
		const costValue = rows.reduce(
			(sum: number, item: any) =>
				sum + Number(item.costPrice || 0) * Number(item.quantity || 0),
			0,
		);
		const sellValue = rows.reduce(
			(sum: number, item: any) =>
				sum + Number(item.sellPrice || 0) * Number(item.quantity || 0),
			0,
		);
		const withoutImages = rows.filter((item: any) => !item.imagePath).length;
		const withoutBarcode = rows.filter((item: any) => !item.barcode).length;
		const lastUpdated = rows
			.map((item: any) => (item.updatedAt ? new Date(item.updatedAt) : null))
			.filter((date: Date | null): date is Date =>
				Boolean(date && !Number.isNaN(date.getTime())),
			)
			.sort((a: Date, b: Date) => b.getTime() - a.getTime())[0];
		return {
			costValue,
			sellValue,
			expectedProfit: Math.max(0, sellValue - costValue),
			withoutImages,
			withoutBarcode,
			lastUpdated,
		};
	}, [inventory.rows]);

	if (!bootstrap) {
		return null;
	}
	const activeStockState = `${inventoryQuery.stockState || ""}`.toUpperCase();
	const outOfStockCountTotal = stockTotals.out;
	const refillCountTotal = stockTotals.refill;
	const setStockFilter = (nextStockState: string) => {
		setInventoryQuery((prev: any) => ({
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
	// const openCatalogView = () => {
	// 	setInventoryView("catalog");
	// 	setInventoryQuery((prev: any) => ({
	// 		...prev,
	// 		page: 1,
	// 		stockState: "",
	// 		sortBy: "updatedAt",
	// 		sortOrder: "desc",
	// 	}));
	// };
	// const openRefillQueueView = () => {
	// 	setInventoryView("refill-queue");
	// 	setInventoryQuery((prev: any) => ({
	// 		...prev,
	// 		page: 1,
	// 		stockState: "REFILL",
	// 		sortBy: "quantity",
	// 		sortOrder: "asc",
	// 	}));
	// };
	const quickRefill = (item: any, quantityToAdd: number) => {
		void runTask(
			async () => {
				await api.inventory.adjustStock(
					item.id,
					quantityToAdd,
					"RECEIVED_SHIPMENT",
					localText(
						`Refill queue quick add +${quantityToAdd}`,
						`إضافة سريعة من قائمة إعادة التعبئة +${quantityToAdd}`,
					),
				);
				await Promise.all([
					loadInventory(),
					refreshLowStock(),
					refreshBootstrap(),
					loadReports(true),
				]);
			},
			localText(
				`Added +${quantityToAdd} stock.`,
				`تمت إضافة +${quantityToAdd} للمخزون.`,
			),
		);
	};
	const resetAllFilters = () => {
		setInventoryView("catalog");
		setTopSearch("");
		setInventoryQuery((prev: any) => ({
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
		setInventoryQuery((prev: any) => ({
			...prev,
			page: 1,
			sortBy,
			sortOrder:
				prev.sortBy === sortBy && prev.sortOrder === "asc" ? "desc" : "asc",
		}));
	};

	const printAllBarcodes = useCallback(async () => {
		setIsPrintingAll(true);
		try {
			const result = await api.inventory.getAll({ page: 1, pageSize: 9999 });
			const items = result?.rows || [];
			if (items.length < 1) {
				setIsPrintingAll(false);
				return;
			}
			/* Build the print container directly on <body> */
			const wrapper = document.createElement("div");
			wrapper.className = "print-only-content";
			const grid = document.createElement("div");
			grid.className = "barcode-print-grid";
			for (const item of items) {
				const code = item.barcode || item.sku;
				if (!code) continue;
				const cell = document.createElement("div");
				cell.className = "barcode-print-cell";
				const nameEl = document.createElement("p");
				nameEl.className = "barcode-label-name";
				nameEl.textContent = item.name || "";
				cell.appendChild(nameEl);

				const svgEl = document.createElementNS(
					"http://www.w3.org/2000/svg",
					"svg",
				);
				try {
					JsBarcode(svgEl, code, {
						format: code.length === 13 ? "EAN13" : "CODE128",
						width: 1.5,
						height: 40,
						displayValue: true,
						fontSize: 12,
						margin: 4,
					});
					svgEl.style.maxWidth = "100%";
					svgEl.style.height = "auto";
					cell.appendChild(svgEl);
				} catch {
					continue;
				}

				grid.appendChild(cell);
			}
			wrapper.appendChild(grid);
			document.body.appendChild(wrapper);

			const cleanup = () => {
				wrapper.remove();
				setIsPrintingAll(false);
				window.removeEventListener("afterprint", cleanup);
			};
			window.addEventListener("afterprint", cleanup);

			requestAnimationFrame(() => {
				window.print();
			});
		} catch {
			setIsPrintingAll(false);
		}
	}, [api]);
	const mainButtonClass =
		"rounded-lg border drop-shadow-md border-[#2a2a35] bg-white dark:bg-main-black dark:text-white px-3 py-1.5 text-md! font-medium text-[#9ca3af] hover:border-[#6366f1] hover:text-white transition-colors disabled:opacity-50 flex items-center gap-1.5";
	return (
		<div className="space-y-4 animate-page text-slate-900 dark:text-slate-100">
			<section className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm dark:border-[#2a2a35] dark:bg-[#15161a]">
				<div className="flex flex-wrap items-start justify-between gap-3">
					<div>
						<p className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
							{localText("Desktop ERP inventory", "مخزون ERP Desktop")}
						</p>
						<h2 className="text-2xl font-black text-slate-950 dark:text-white">
							{localText("Inventory", "المخزون")}
						</h2>
						<p className="mt-1 text-sm font-semibold text-slate-500 dark:text-slate-400">
							{localText("Last inventory update", "آخر تحديث للمخزون")}:{" "}
							{formatInventoryDate(inventoryMetrics.lastUpdated)}
						</p>
					</div>
					<div className="grid grid-cols-2 gap-2 text-sm lg:grid-cols-4">
						<InventoryHeaderChip
							label={localText("Products", "المنتجات")}
							value={`${inventory.total}`}
						/>
						<InventoryHeaderChip
							label={localText("Stock value", "قيمة المخزون")}
							value={money(inventoryMetrics.costValue)}
						/>
						<InventoryHeaderChip
							label={localText("Low stock", "منخفض")}
							value={stockTotals.loading ? "..." : `${refillCountTotal}`}
							tone="warning"
						/>
						<InventoryHeaderChip
							label={localText("Out", "نافد")}
							value={stockTotals.loading ? "..." : `${outOfStockCountTotal}`}
							tone="danger"
						/>
					</div>
				</div>
				<div className="mt-4 grid grid-cols-2 gap-2 xl:grid-cols-6">
					<InventoryStatCard
						icon={<Package className="size-4" />}
						label={localText("Total products", "إجمالي المنتجات")}
						value={`${inventory.total}`}
					/>
					<InventoryStatCard
						icon={<Warehouse className="size-4" />}
						label={localText("Capital in stock", "رأس المال بالمخزون")}
						value={money(inventoryMetrics.costValue)}
					/>
					<InventoryStatCard
						icon={<Tag className="size-4" />}
						label={localText("Retail value", "القيمة البيعية")}
						value={money(inventoryMetrics.sellValue)}
					/>
					<InventoryStatCard
						icon={<TrendingUp className="size-4" />}
						label={localText("Expected profit", "الأرباح المتوقعة")}
						value={money(inventoryMetrics.expectedProfit)}
						tone="success"
					/>
					<InventoryStatCard
						icon={<AlertTriangle className="size-4" />}
						label={localText("Low stock", "قرب النفاذ")}
						value={stockTotals.loading ? "..." : `${refillCountTotal}`}
						tone="warning"
					/>
					<InventoryStatCard
						icon={<Boxes className="size-4" />}
						label={localText("Out of stock", "نافد")}
						value={stockTotals.loading ? "..." : `${outOfStockCountTotal}`}
						tone="danger"
					/>
				</div>
			</section>

			<section className="rounded-lg border border-slate-200 bg-white p-3 shadow-sm dark:border-[#2a2a35] dark:bg-[#15161a]">
				<div className="flex flex-wrap items-center justify-between gap-2">
					<div className="flex flex-wrap gap-2">
				<button
					type="button"
					onClick={openCreateInventoryModal}
							className="inline-flex items-center gap-2 rounded-md bg-emerald-600 px-3 py-2 text-sm font-black text-white hover:bg-emerald-500"
				>
					{t("inventory.addItem")}
							<PlusCircle className="size-4" />
				</button>
				<button
					type="button"
					onClick={printAllBarcodes}
					disabled={isPrintingAll}
					className={mainButtonClass}
					title={localText("Print All Barcodes", "طباعة كل الباركود")}
				>
					{isPrintingAll ? (
						<>
							<Loader2 className="animate-spin  size-7" />
							{localText("Preparing...", "جاري العمل")}
						</>
					) : (
						localText("Print All Barcodes", "طباعة كل الباركود")
					)}
					<PrinterIcon className="size-4 stroke-2" />
				</button>
				<button
					type="button"
					onClick={() => openStockActionModal("adjustment")}
					className={mainButtonClass}
					title={localText("Inventory adjustment", "تسوية جردية")}
				>
					{localText("Inventory adjustment", "تسوية جردية")}
					<ClipboardCheck className="size-4 stroke-2" />
				</button>
				<button
					type="button"
					onClick={() => openStockActionModal("damaged")}
					className={mainButtonClass}
					title={localText("Add damaged stock", "إضافة هالك")}
				>
					{localText("Add damaged stock", "إضافة هالك")}
					<TriangleAlert className="size-4 stroke-2" />
				</button>
				<button
					type="button"
					onClick={() =>
						void runTask(async () => {
							const result = await api.inventory.importCsv();
							if (!result || result.cancelled) {
								return;
							}
							await Promise.all([
								loadInventory(),
								refreshLowStock(),
								refreshBootstrap(),
								loadReports(true),
							]);
						}, t("inventory.inventoryCsvImported"))
					}
					className={mainButtonClass}
				>
					{t("common.importCsv")}
					<FileUp className="size-4 stroke-2" />
				</button>
				<button
					type="button"
					onClick={() =>
						void runTask(
							() => api.inventory.exportCsv().then(() => undefined),
							t("inventory.inventoryExportedCsv"),
						)
					}
					className={mainButtonClass}
				>
					{t("common.exportCsv")}
					<FileDown className="size-4 stroke-2" />
				</button>
					</div>
					<div className="flex flex-wrap items-center gap-2">
					<button
						type="button"
						onClick={() => setStockFilter("")}
						className={cn(
								"rounded-md border px-3 py-2 text-sm font-bold",
							activeStockState.length < 1
									? "border-emerald-600 bg-emerald-600 text-white"
									: "border-slate-200 bg-slate-50 text-slate-600 dark:border-[#2a2a35] dark:bg-[#0f0f10] dark:text-slate-300",
						)}
					>
							{localText("All", "الكل")}
					</button>
					<button
						type="button"
						onClick={() => setStockFilter("REFILL")}
						className={cn(
								"rounded-md border px-3 py-2 text-sm font-bold",
							activeStockState === "REFILL"
									? "border-amber-500 bg-amber-500 text-amber-950"
									: "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-300",
						)}
					>
							{localText("Low", "منخفض")} ({stockTotals.loading ? "..." : refillCountTotal})
					</button>
					<button
						type="button"
						onClick={() => setStockFilter("OUT")}
						className={cn(
								"rounded-md border px-3 py-2 text-sm font-bold",
							activeStockState === "OUT"
									? "border-rose-600 bg-rose-600 text-white"
									: "border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/10 dark:text-rose-300",
						)}
					>
							{localText("Out", "نافد")} ({stockTotals.loading ? "..." : outOfStockCountTotal})
					</button>
					<button
						type="button"
						onClick={resetAllFilters}
							className="rounded-md border border-slate-200 bg-slate-50 p-2 text-slate-600 hover:bg-slate-100 dark:border-[#2a2a35] dark:bg-[#0f0f10] dark:text-slate-300"
					>
							<RefreshCcw className="size-4" />
					</button>
				</div>
				</div>
			</section>

			<section className="rounded-lg border border-slate-200 bg-white p-3 shadow-sm dark:border-[#2a2a35] dark:bg-[#15161a]">
				<div className="mb-3 flex items-center gap-2 text-sm font-black text-slate-500 dark:text-slate-400">
					<SlidersHorizontal className="size-4" />
					{localText("Filters", "الفلاتر")}
				</div>
				<div className="grid gap-2 lg:grid-cols-[1.5fr_1fr_1fr_1fr_auto]">
					<label className="relative">
						<Search
							className={cn(
								"pointer-events-none absolute top-1/2 size-4 -translate-y-1/2 text-slate-400",
								uiLanguage === "ar" ? "right-3" : "left-3",
							)}
						/>
						<input
							value={inventoryQuery.search}
							onChange={(event) =>
								setInventoryQuery((prev: any) => ({
									...prev,
									page: 1,
									search: event.target.value,
								}))
							}
							placeholder={localText("Quick search by name, SKU, barcode", "بحث سريع بالاسم أو SKU أو الباركود")}
							className="h-10 w-full rounded-md border border-slate-200 bg-white px-10 text-sm font-bold outline-none focus:border-main focus:ring-2 focus:ring-main/20 dark:border-[#2a2a35] dark:bg-[#0f0f10]"
						/>
					</label>
					<label>
						<select
							aria-label={t("common.category")}
							value={inventoryQuery.category}
							onChange={(event) =>
								setInventoryQuery((prev: any) => ({
									...prev,
									page: 1,
									category: event.target.value,
								}))
							}
							className="h-10 w-full rounded-md border border-slate-200 bg-white px-2 text-sm font-bold dark:border-[#2a2a35] dark:bg-[#0f0f10]"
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
								setInventoryQuery((prev: any) => ({
									...prev,
									page: 1,
									type: event.target.value,
								}))
							}
							className="h-10 w-full rounded-md border border-slate-200 bg-white px-2 text-sm font-bold dark:border-[#2a2a35] dark:bg-[#0f0f10]"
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
								setInventoryQuery((prev: any) => ({
									...prev,
									page: 1,
									supplierId: event.target.value,
								}))
							}
							className="h-10 w-full rounded-md border border-slate-200 bg-white px-2 text-sm font-bold dark:border-[#2a2a35] dark:bg-[#0f0f10]"
						>
							<option value="">{t("inventory.allSuppliers")}</option>
							{suppliers.rows.map((supplier: any) => (
								<option key={supplier.id} value={supplier.id}>
									{supplier.name}
								</option>
							))}
						</select>
					</label>
					<div className="flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-500 dark:border-[#2a2a35] dark:bg-[#0f0f10] dark:text-slate-400">
						<Eye className="size-4" />
						{localText(`Showing ${inventory.rows.length} of ${inventory.total}`, `المعروض ${inventory.rows.length} من ${inventory.total}`)}
					</div>
				</div>
				<div className="mt-3 grid gap-2 md:grid-cols-2">
					<InventoryAlert
						icon={<ImageOff className="size-4" />}
						label={localText("Products without images", "منتجات بدون صور")}
						value={inventoryMetrics.withoutImages}
					/>
					<InventoryAlert
						icon={<Barcode className="size-4" />}
						label={localText("Products without barcode", "منتجات بدون باركود")}
						value={inventoryMetrics.withoutBarcode}
					/>
				</div>
			</section>

			{inventoryView === "catalog" ? (
				<div className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm dark:border-[#2a2a35] dark:bg-[#15161a]">
					<div className="max-h-[58vh] overflow-auto">
						<table className="w-full min-w-[1180px] table-fixed text-left text-sm">
							<thead
								className={cn(
									"sticky top-0 z-10 bg-slate-100 text-xs font-black uppercase text-slate-500 dark:bg-[#0f0f10] dark:text-slate-400",
									uiLanguage === "ar" ? "text-right" : "text-left",
								)}
							>
								<tr>
									<th className="w-16 resize-x overflow-auto px-3 py-2">{t("common.image")}</th>
									<th className="w-64 resize-x overflow-auto px-3 py-2">
										<button type="button" onClick={() => setSort("name")} className="font-black">
											{t("common.name")}
										</button>
									</th>
									<th className="w-40 resize-x overflow-auto px-3 py-2">{t("common.category")}</th>
									<th className="w-32 resize-x overflow-auto px-3 py-2">{t("common.brand")}</th>
									<th className="w-24 resize-x overflow-auto px-3 py-2">
										<button type="button" onClick={() => setSort("quantity")} className="font-black">
											{t("inventory.stockQty")}
										</button>
									</th>
									<th className="w-24 resize-x overflow-auto px-3 py-2">{t("inventory.minQty")}</th>
									<th className="w-32 resize-x overflow-auto px-3 py-2">
										<button type="button" onClick={() => setSort("costPrice")} className="font-black">
											{t("inventory.costPrice")}
										</button>
									</th>
									<th className="w-32 resize-x overflow-auto px-3 py-2">
										<button type="button" onClick={() => setSort("sellPrice")} className="font-black">
											{t("inventory.retailPrice")}
										</button>
									</th>
									{/* <th className="px-3 py-2">
										{t("inventory.lastPriceChange")}
									</th> */}
									<th className="w-28 px-3 py-2">{t("common.status")}</th>
									<th className="w-32 px-3 py-2">{t("common.type")}</th>
									<th className="w-24 px-3 py-2">{t("inventory.barcode")}</th>
									<th className="w-28 px-3 py-2">{t("inventory.adjust")}</th>
									<th className="w-32 px-3 py-2">{t("common.actions")}</th>
								</tr>
							</thead>
							<tbody
								className={cn(
									"",
									uiLanguage === "ar" ? "text-right" : "text-left",
								)}
							>
								{inventory.rows.length < 1 ? (
									<tr className="border-t border-slate-100 dark:border-[#242630]">
										<td
											colSpan={14}
											className="px-3 py-6 text-center text-sm text-slate-500 dark:text-slate-400"
										>
											{activeStockState === "OUT"
												? localText(
														"No out-of-stock items right now.",
														"لا توجد عناصر نافدة المخزون حاليًا.",
													)
												: activeStockState === "REFILL"
													? localText(
															"No refill-needed items for current filters.",
															"لا توجد عناصر تحتاج إعادة تعبئة ضمن المرشحات الحالية.",
														)
													: localText(
															"No inventory items for current filters.",
															"لا توجد عناصر مخزون ضمن المرشحات الحالية.",
														)}
										</td>
									</tr>
								) : null}
								{inventory.rows.map((item: any) => (
									<tr
										key={item.id}
										className={cn(
											"border-t border-slate-100 bg-white transition-colors hover:bg-slate-50 dark:border-[#242630] dark:bg-[#15161a] dark:hover:bg-[#1f212b]",
											item.stockStatus === "OUT" && "bg-rose-50 dark:bg-rose-500/10",
											item.stockStatus === "LOW" && "bg-amber-50 dark:bg-amber-500/10",
										)}
									>
										<td className="px-3 py-2">
											{item.imagePath ? (
												<img
													src={toFileImageSrc(item.imagePath) || undefined}
													alt={item.name}
													className="h-10 w-10 rounded-md border border-slate-200 object-cover dark:border-[#2a2a35]"
												/>
											) : (
												<div className="flex h-10 w-10 items-center justify-center rounded-md border border-dashed border-slate-300 text-slate-400 dark:border-[#2a2a35]">
													<ImageOff className="size-4" />
												</div>
											)}
										</td>
										<td className="px-3 py-2">
											<div className="truncate text-base font-black text-slate-950 dark:text-white">
												{item.name}
											</div>
											<div className="truncate text-xs font-bold text-slate-500 dark:text-slate-400">
												{item.sku}
											</div>
										</td>
										<td className="px-3 py-2 text-sm font-semibold text-slate-600 dark:text-slate-300">
											{Array.isArray(item.categories) &&
											item.categories.length > 0
												? item.categories.join(" | ")
												: item.category}
										</td>
										<td className="px-3 py-2 text-sm font-semibold">{item.brand || "-"}</td>
										<td
											className={cn(
												"px-3 py-2 font-semibold",
												item.stockStatus === "OUT"
													? "text-rose-600 dark:text-rose-300"
													: item.stockStatus === "LOW"
														? "text-amber-600 dark:text-amber-300"
														: "text-slate-950 dark:text-white",
											)}
										>
											{item.quantity}
										</td>
										<td className="px-3 py-2 font-semibold">
											{item.minQuantity}
										</td>
										<td className="px-3 py-2 font-black">
											{money(item.costPrice)}
										</td>
										<td className="px-3 py-2 font-black">
											{money(item.sellPrice)}
										</td>
										{/* <td className="px-3 py-2">
											{item.lastPriceChangedAt ? (
												<div className="space-y-0.5 whitespace-nowrap">
													<div>
														{new Date(item.lastPriceChangedAt).toLocaleString(
															uiLanguage === "ar" ? "ar-EG" : "en-US",
														)}
													</div>
													<div className="text-[10px] text-[#9ca3af]">
														{item.lastPriceChangedByName || "-"}
													</div>
												</div>
											) : (
												"-"
											)}
										</td> */}
										<td className="px-3 py-2">
											<StatusBadge value={item.stockStatus || "OK"} />
										</td>
										<td className="px-3 py-2 text-xs whitespace-nowrap">
											<span className="rounded-full bg-slate-200 px-2 py-1 text-xs font-black text-slate-700 dark:bg-[#242630] dark:text-white">
												{translateInventoryType(item.type, t)}
											</span>
										</td>
										<td className="px-3 py-2">
											<button
												type="button"
												onClick={() => setLabelItem(item)}
												className="rounded-md border border-slate-200 bg-white p-2 text-slate-600 hover:border-main hover:text-main dark:border-[#2a2a35] dark:bg-[#0f0f10] dark:text-white"
											>
												<Barcode className="size-5!" />
											</button>
										</td>
										<td className="px-3 py-2">
											<div className="flex gap-1">
												<button
													type="button"
													onClick={() =>
														void runTask(async () => {
															await api.inventory.adjustStock(
																item.id,
																1,
																"RECEIVED_SHIPMENT",
																t("inventory.manualInlineIncrement"),
															);
															await Promise.all([
																loadInventory(),
																refreshLowStock(),
																refreshBootstrap(),
																loadReports(true),
															]);
														}, t("inventory.stockIncreased"))
													}
													className="rounded-md border border-slate-200 px-2 py-1 text-xs font-black hover:bg-emerald-600 hover:text-white dark:border-[#2a2a35]"
												>
													+1
												</button>
												<button
													type="button"
													onClick={() =>
														void runTask(async () => {
															await api.inventory.adjustStock(
																item.id,
																-1,
																"MANUAL_CORRECTION",
																t("inventory.manualInlineDecrement"),
															);
															await Promise.all([
																loadInventory(),
																refreshLowStock(),
																refreshBootstrap(),
																loadReports(true),
															]);
														}, t("inventory.stockDecreased"))
													}
													className="rounded-md border border-slate-200 px-2 py-1 text-xs font-black hover:bg-rose-600 hover:text-white dark:border-[#2a2a35]"
												>
													-1
												</button>
											</div>
										</td>
										<td className="px-3 py-2">
											<div className="flex gap-1">
												<button
													type="button"
													onClick={() => openEditInventoryModal(item)}
													className="flex items-center justify-center gap-1 rounded-md bg-main px-2 py-1 text-xs font-black text-white"
												>
													{/* <Edit3 className="size-4" /> */}
													{t("common.edit")}
												</button>
												<button
													type="button"
													onClick={() => {
														if (
															!window.confirm(
																`${t("inventory.deleteItemConfirm")} "${item.name}" (${item.sku})?`,
															)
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
													className="rounded-md border border-rose-300 p-1.5 text-rose-600 hover:bg-rose-600 hover:text-white dark:border-rose-500/40"
												>
													<Trash2 className="size-4" />
												</button>
											</div>
										</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>
					<Pager
						page={inventory.page}
						totalPages={inventory.totalPages}
						onPageChange={(nextPage) =>
							setInventoryQuery((prev: any) => ({ ...prev, page: nextPage }))
						}
					/>
				</div>
			) : (
				<div className="overflow-hidden rounded-xl border border-[#2a2a35] bg-[#1a1a1f]">
					<div className="max-h-[58vh] overflow-auto">
						<table className="w-full text-left text-xs">
							<thead
								className={cn(
									"bg-[#0f0f10] text-md! text-[#9ca3af] sticky top-0",
									uiLanguage === "ar" ? "text-right" : "text-left",
								)}
							>
								<tr>
									<th className="px-3 py-2">{t("common.name")}</th>
									<th className="px-3 py-2">SKU</th>
									<th className="px-3 py-2">{t("common.supplier")}</th>
									<th className="px-3 py-2">{t("inventory.stockQty")}</th>
									<th className="px-3 py-2">{t("inventory.minQty")}</th>
									<th className="px-3 py-2">
										{localText("Needed", "المطلوب")}
									</th>
									<th className="px-3 py-2">{t("inventory.costPrice")}</th>
									<th className="px-3 py-2">
										{localText("Quick Refill", "إعادة تعبئة سريعة")}
									</th>
								</tr>
							</thead>
							<tbody
								className={cn(
									"",
									uiLanguage === "ar" ? "text-right" : "text-left",
								)}
							>
								{inventory.rows.length < 1 ? (
									<tr className="border-t border-[#2a2a35]">
										<td
											colSpan={8}
											className="px-3 py-6 text-center text-sm text-[#9ca3af]"
										>
											{localText(
												"No items currently need refill.",
												"لا توجد عناصر تحتاج إعادة تعبئة حاليًا.",
											)}
										</td>
									</tr>
								) : null}
								{inventory.rows.map((item: any) => {
									const neededQty = Math.max(
										1,
										Number(item.minQuantity) - Number(item.quantity),
									);
									return (
										<tr
											key={item.id}
											className={cn(
												"border-t border-[#2a2a35]",
												item.stockStatus === "OUT"
													? "bg-red-500/10 text-black!"
													: "bg-yellow-400/10 text-black!",
											)}
										>
											<td className="px-3 py-2">{item.name}</td>
											<td className="px-3 py-2">{item.sku}</td>
											<td className="px-3 py-2">
												{item.supplier?.name || "-"}
											</td>
											<td className="px-3 py-2 font-semibold text-[#fca5a5]">
												{item.quantity}
											</td>
											<td className="px-3 py-2">{item.minQuantity}</td>
											<td className="px-3 py-2 text-[#fbbf24]">{neededQty}</td>
											<td className="px-3 py-2">{money(item.costPrice)}</td>
											<td className="px-3 py-2">
												<div className="flex flex-wrap gap-1">
													<button
														type="button"
														onClick={() => quickRefill(item, 5)}
														className="rounded border border-[#f59e0b]/50 bg-[#f59e0b]/10 px-2 py-1 text-xs text-[#fbbf24]"
													>
														+5
													</button>
													<button
														type="button"
														onClick={() => quickRefill(item, 10)}
														className="rounded border border-[#22c55e]/50 bg-[#22c55e]/10 px-2 py-1 text-xs text-[#86efac]"
													>
														+10
													</button>
													<button
														type="button"
														onClick={() => openEditInventoryModal(item)}
														className="rounded border border-[#2a2a35] px-2 py-1 text-xs"
													>
														{t("common.edit")}
													</button>
												</div>
											</td>
										</tr>
									);
								})}
							</tbody>
						</table>
					</div>
					<Pager
						page={inventory.page}
						totalPages={inventory.totalPages}
						onPageChange={(nextPage) =>
							setInventoryQuery((prev: any) => ({ ...prev, page: nextPage }))
						}
					/>
				</div>
			)}

			<Modal
				title={
					stockAction === "adjustment"
						? localText("Inventory adjustment", "تسوية جردية")
						: localText("Damaged stock", "هالك البضاعة")
				}
				open={Boolean(stockAction)}
				onClose={closeStockActionModal}
			>
				<div className="space-y-4 text-sm text-[#f1f1f3]">
					<div className="rounded-md border border-amber-500/30 bg-amber-500/10 p-3 text-md! leading-5 dark:text-amber-50 text-amber-900">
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
							placeholder={localText(
								"Search by name, SKU or barcode",
								"ابحث بالاسم أو الكود أو الباركود",
							)}
							ariaLabel={localText("Product", "المنتج")}
						/>
						{stockActionLoading ? (
							<p className="text-xs text-[#9ca3af]">
								{localText("Loading products...", "جاري تحميل المنتجات...")}
							</p>
						) : null}
					</div>
					{selectedStockActionItem ? (
						<div className="grid gap-3 rounded-md border border-[#2a2a35] bg-gray-100 dark:bg-[#111116] p-3 sm:grid-cols-3">
							<div>
								<p className="text-xs text-[#9ca3af]">
									{localText("System qty", "كمية النظام")}
								</p>
								<p className="mt-1 text-lg font-semibold">
									{selectedStockActionItem.quantity}
								</p>
							</div>
							<div>
								<p className="text-xs text-[#9ca3af]">
									{localText("Unit cost", "تكلفة الوحدة")}
								</p>
								<p className="mt-1 text-lg font-semibold">
									{money(selectedStockActionItem.costPrice)}
								</p>
							</div>
							<div>
								<p className="text-xs text-[#9ca3af]">
									{stockAction === "adjustment"
										? localText("Difference", "الفرق")
										: localText("Loss", "الخسارة")}
								</p>
								<p className="mt-1 text-lg font-semibold">
									{stockAction === "adjustment"
										? `${stockActionDifference > 0 ? "+" : ""}${stockActionDifference}`
										: money(
												(Number.isFinite(parsedStockActionQuantity)
													? parsedStockActionQuantity
													: 0) * Number(selectedStockActionItem.costPrice || 0),
											)}
								</p>
							</div>
						</div>
					) : null}
					<label className="block space-y-1">
						<span>
							{stockAction === "adjustment"
								? localText("Actual quantity", "الكمية الفعلية")
								: localText("Damaged quantity", "كمية الهالك")}
						</span>
						<input
							type="number"
							min={stockAction === "damaged" ? 1 : 0}
							max={
								stockAction === "damaged"
									? selectedStockActionItem?.quantity
									: undefined
							}
							value={stockActionQuantity}
							onChange={(event) => setStockActionQuantity(event.target.value)}
							className="w-full rounded-md border border-[#2a2a35] bg-white px-3 py-2 text-black dark:bg-[#111116] dark:text-white"
						/>
					</label>
					<label className="block space-y-1">
						<span>{localText("Reason", "السبب")}</span>
						{stockAction === "damaged" ? (
							<select
								value={stockActionReason}
								onChange={(event) => setStockActionReason(event.target.value)}
								className="w-full rounded-md border border-[#2a2a35] bg-white px-3 py-2 text-black dark:bg-[#111116] dark:text-white"
							>
								<option value="">
									{localText("Choose reason", "اختر السبب")}
								</option>
								{damagedReasons.map((reason) => (
									<option key={reason} value={reason}>
										{reason}
									</option>
								))}
							</select>
						) : (
							<input
								value={stockActionReason}
								onChange={(event) => setStockActionReason(event.target.value)}
								className="w-full rounded-md border border-[#2a2a35] bg-white px-3 py-2 text-black dark:bg-[#111116] dark:text-white"
							/>
						)}
					</label>
					<label className="block space-y-1">
						<span>{localText("Notes", "ملاحظات")}</span>
						<textarea
							value={stockActionNotes}
							onChange={(event) => setStockActionNotes(event.target.value)}
							rows={3}
							className="w-full rounded-md border border-[#2a2a35] bg-white px-3 py-2 text-black dark:bg-[#111116] dark:text-white"
						/>
					</label>
					<div className="flex justify-end gap-2">
						<button
							type="button"
							onClick={closeStockActionModal}
							className="rounded-md border border-[#2a2a35] px-3 py-2 text-[#c7c7d1]"
						>
							{localText("Cancel", "إلغاء")}
						</button>
						<button
							type="button"
							onClick={saveStockAction}
							disabled={!selectedStockActionItem || stockActionLoading}
							className="rounded-md bg-green-600 px-3 py-2 font-semibold text-white disabled:opacity-50"
						>
							{localText("Save", "حفظ")}
						</button>
					</div>
				</div>
			</Modal>

			<Modal
				title={t("inventory.barcodeLabel")}
				open={Boolean(labelItem)}
				onClose={() => setLabelItem(null)}
			>
				<div className="space-y-3 text-xs">
					<p className="text-[#f1f1f3]">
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

function InventoryHeaderChip({
	label,
	value,
	tone = "neutral",
}: {
	label: string;
	value: string;
	tone?: "neutral" | "warning" | "danger";
}) {
	return (
		<div
			className={cn(
				"rounded-md border border-slate-200 bg-slate-50 px-3 py-2 dark:border-[#2a2a35] dark:bg-[#0f0f10]",
				tone === "warning" &&
					"border-amber-200 bg-amber-50 dark:border-amber-500/30 dark:bg-amber-500/10",
				tone === "danger" &&
					"border-rose-200 bg-rose-50 dark:border-rose-500/30 dark:bg-rose-500/10",
			)}
		>
			<p className="text-xs font-bold text-slate-500 dark:text-slate-400">
				{label}
			</p>
			<p className="mt-0.5 truncate text-base font-black text-slate-950 dark:text-white">
				{value}
			</p>
		</div>
	);
}

function InventoryStatCard({
	icon,
	label,
	value,
	tone = "neutral",
}: {
	icon: React.ReactNode;
	label: string;
	value: string;
	tone?: "neutral" | "success" | "warning" | "danger";
}) {
	return (
		<div className="rounded-md border border-slate-200 bg-slate-50 p-3 dark:border-[#2a2a35] dark:bg-[#0f0f10]">
			<div
				className={cn(
					"mb-2 flex size-8 items-center justify-center rounded-md bg-slate-200 text-slate-600 dark:bg-[#242630] dark:text-slate-300",
					tone === "success" &&
						"bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
					tone === "warning" &&
						"bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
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

function InventoryAlert({
	icon,
	label,
	value,
}: {
	icon: React.ReactNode;
	label: string;
	value: number;
}) {
	return (
		<div className="flex items-center justify-between gap-3 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-[#2a2a35] dark:bg-[#0f0f10]">
			<span className="flex items-center gap-2 font-bold text-slate-600 dark:text-slate-300">
				{icon}
				{label}
			</span>
			<span
				className={cn(
					"rounded-full px-2 py-1 text-xs font-black",
					value > 0
						? "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300"
						: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
				)}
			>
				{value}
			</span>
		</div>
	);
}

export default memo(InventoryPage);
