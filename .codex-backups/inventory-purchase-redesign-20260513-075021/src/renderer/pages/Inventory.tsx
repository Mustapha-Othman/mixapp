import JsBarcode from "jsbarcode";
import {
	Barcode,
	ClipboardCheck,
	FileDown,
	FileUp,
	Loader2,
	PlusCircle,
	PrinterIcon,
	RefreshCcw,
	TriangleAlert,
	Trash2,
} from "lucide-react";
import { memo, useCallback, useEffect, useRef, useState } from "react";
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
		<div className="space-y-4 animate-page">
			{/* <div className="flex flex-wrap gap-2">
				<button
					type="button"
					onClick={openCatalogView}
					className={cn(
						"rounded-md px-3 py-1 text-sm bg-white dark:bg-main-black",
						inventoryView === "catalog"
							? "bg-[#6366f1] text-white dark:bg-main"
							: "border border-[#2a2a35] text-[#9ca3af]",
					)}
				>
					{localText("All inventory", "كل المخزون")}
				</button>
				<button
					type="button"
					onClick={openRefillQueueView}
					className={cn(
						"rounded-md px-3 py-1 text-sm bg-white dark:bg-main-black",
						inventoryView === "refill-queue"
							? "bg-[#f59e0b] text-white dark:bg-main"
							: "border border-[#2a2a35] text-[#9ca3af]",
					)}
				>
					{localText("Refill queue", "قائمة إعادة التعبئة")} (
					{stockTotals.loading ? "..." : refillCountTotal})
				</button>
			</div> */}
			<div className="flex flex-cols gap-2 -mt-21">
				<button
					type="button"
					onClick={openCreateInventoryModal}
					className="rounded-lg drop-shadow-md bg-green-600 px-3 py-1.5 text-md! flex items-center justify-center font-bold text-white gap-1"
				>
					{t("inventory.addItem")}
					<PlusCircle className="size-6 fill-white text-green-600" />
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

			<div className="grid grid-cols-2 mt-8 justify-center items-center p-3 rounded-xl bg-white dark:bg-main-black border-gray-200 border drop-shadow-md dark:border-black">
				<div className="flex flex-wrap items-center gap-2 p-0 w-fit">
					<button
						type="button"
						onClick={() => setStockFilter("")}
						className={cn(
							"rounded px-3 py-1.5 text-sm! bg-green-400/40 border border-green-900",
							activeStockState.length < 1
								? "bg-green-400/90 text-green-900 dark:text-white"
								: "border border-green-900 dark:border-green-200 text-green-900 dark:text-white",
						)}
					>
						{localText("All Items", "عرض كل المخزون")}
					</button>
					<button
						type="button"
						onClick={() => setStockFilter("REFILL")}
						className={cn(
							"rounded px-3 py-1.5 text-sm! bg-yellow-400/10 border border-yellow-900",
							activeStockState === "REFILL"
								? "bg-[#f59e0b]/20 text-yellow-600"
								: "border border-yellow-400 text-yellow-600",
						)}
					>
						{localText("Needs Restocking", "قرب علي النفاذ")} (
						{stockTotals.loading ? "..." : refillCountTotal})
					</button>
					<button
						type="button"
						onClick={() => setStockFilter("OUT")}
						className={cn(
							"rounded px-3 py-1.5 text-sm! border border-red-900 bg-red-400/10",
							activeStockState === "OUT"
								? "bg-[#ef4444]/20 text-red-700"
								: "border border-red-400 text-red-900",
						)}
					>
						{localText("Out of stock", "نفذت")} (
						{stockTotals.loading ? "..." : outOfStockCountTotal})
					</button>
					<button
						type="button"
						onClick={resetAllFilters}
						className="rounded-md border border-[#2a2a35] px-3 py-1.5 text-sm! text-[#f1f1f3] bg-white dark:bg-main-black"
					>
						{/* {localText("Reset all filters", "إعادة تعيين كل الفلاتر")} */}
						<RefreshCcw />
					</button>
				</div>
				<div className="flex flex-wrap justify-end items-center gap-2">
					<label className="flex flex-col gap-1 text-[11px] text-[#9ca3af]">
						{/* <span>{t("common.category")}</span> */}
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
							className="rounded-md border border-[#2a2a35] bg-gray-200 dark:bg-gray-700 text-black dark:text-white px-2 py-1 text-sm!"
						>
							<option value="">{t("inventory.allCategories")}</option>
							{bootstrap.enums.inventoryCategory.map((category: string) => (
								<option key={category} value={category}>
									{category}
								</option>
							))}
						</select>
					</label>
					<label className="flex flex-col gap-1 text-[11px] text-[#9ca3af]">
						{/* <span>{t("common.type")}</span> */}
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
							className="rounded-md border border-[#2a2a35] bg-gray-200 dark:bg-gray-700 text-black dark:text-white px-2 py-1 text-sm!"
						>
							<option value="">{t("inventory.allTypes")}</option>
							{bootstrap.enums.inventoryType.map((type: string) => (
								<option key={type} value={type}>
									{translateInventoryType(type, t)}
								</option>
							))}
						</select>
					</label>
					<label className="flex flex-col gap-1 text-[11px] text-[#9ca3af]">
						{/* <span>{t("common.supplier")}</span> */}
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
							className="rounded-md border border-[#2a2a35] bg-gray-200 dark:bg-gray-700 text-black dark:text-white px-2 py-1 text-sm!"
						>
							<option value="">{t("inventory.allSuppliers")}</option>
							{suppliers.rows.map((supplier: any) => (
								<option key={supplier.id} value={supplier.id}>
									{supplier.name}
								</option>
							))}
						</select>
					</label>
				</div>
			</div>

			<p className="text-md text-center text-[#9ca3af]">
				{inventoryView === "refill-queue"
					? localText(
							`Queue is server-filtered across all inventory. Matched items: ${inventory.total}.`,
							`القائمة مفلترة من الخادم على كل المخزون. العناصر المطابقة: ${inventory.total}.`,
						)
					: activeStockState === "OUT"
						? localText(
								`Showing only items with zero stock across all inventory. Matched items: ${inventory.total}.`,
								`يتم عرض العناصر ذات المخزون صفر على مستوى كل المخزون. العناصر المطابقة: ${inventory.total}.`,
							)
						: activeStockState === "REFILL"
							? localText(
									`Showing items at or below minimum quantity across all inventory. Matched items: ${inventory.total}.`,
									`يتم عرض العناصر عند أو أقل من الحد الأدنى على مستوى كل المخزون. العناصر المطابقة: ${inventory.total}.`,
								)
							: localText(
									`Tip: use Out of stock view to refill missing items faster. Total shown: ${inventory.total}.`,
									`نصيحة: استخدم عرض نافد المخزون لإعادة التعبئة بسرعة. إجمالي العناصر المعروضة: ${inventory.total}.`,
								)}
			</p>

			{inventoryView === "catalog" ? (
				<div className="overflow-hidden rounded-xl border border-[#2a2a35] bg-[#1a1a1f]">
					<div className=" overflow-auto">
						<table className="w-full text-left text-xs">
							<thead
								className={cn(
									"bg-[#0f0f10] text-sm! text-wrap! text-[#9ca3af] sticky top-0",
									uiLanguage === "ar" ? "text-right" : "text-left",
								)}
							>
								<tr>
									<th className="px-3 py-2">{t("common.image")}</th>
									<th className="px-3 py-2">{t("common.name")}</th>
									<th className="px-3 py-2">{t("common.category")}</th>
									<th className="px-3 py-2">{t("common.brand")}</th>
									<th className="px-3 py-2 w-10">{t("inventory.stockQty")}</th>
									<th className="px-3 py-2 w-10">{t("inventory.minQty")}</th>
									<th className="px-3 py-2">{t("inventory.costPrice")}</th>
									<th className="px-3 py-2">{t("inventory.retailPrice")}</th>
									{/* <th className="px-3 py-2">
										{t("inventory.lastPriceChange")}
									</th> */}
									<th className="px-3 py-2">{t("common.status")}</th>
									<th className="px-3 py-2">{t("common.type")}</th>
									<th className="px-3 py-2">{t("inventory.barcode")}</th>
									<th className="px-3 py-2">{t("inventory.adjust")}</th>
									<th className="px-3 py-2">{t("common.actions")}</th>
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
											colSpan={14}
											className="px-3 py-6 text-center text-sm text-[#9ca3af]"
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
											"border-t border-[#2a2a35]",
											item.stockStatus === "OUT" && "bg-red-400/10 text-black!",
											item.stockStatus === "LOW" &&
												"bg-yellow-400/10 text-black!",
										)}
									>
										<td className="px-3 py-2">
											{item.imagePath ? (
												<img
													src={toFileImageSrc(item.imagePath) || undefined}
													alt={item.name}
													className="h-10 w-10 rounded-md border border-[#2a2a35] object-cover"
												/>
											) : (
												<div className="h-10 w-10 rounded-md border border-dashed border-[#2a2a35]" />
											)}
										</td>
										<td className="px-3 py-2 text-xl! text-nowrap! font-bold">
											{item.name}
										</td>
										<td className="px-3 py-2 text-sm!">
											{Array.isArray(item.categories) &&
											item.categories.length > 0
												? item.categories.join(" | ")
												: item.category}
										</td>
										<td className="px-3 py-2 text-sm!">{item.brand || "-"}</td>
										<td
											className={cn(
												"px-3 py-2 font-semibold",
												item.stockStatus === "OUT"
													? "text-[#fca5a5]"
													: item.stockStatus === "LOW"
														? "text-[#fbbf24]"
														: "text-[#f1f1f3]",
											)}
										>
											{item.quantity}
										</td>
										<td className="px-3 py-2 font-semibold">
											{item.minQuantity}
										</td>
										<td className="px-3 py-2 font-bold text-md">
											{money(item.costPrice)}
										</td>
										<td className="px-3 py-2 font-bold text-md">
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
											<span className="bg-gray-700 text-white px-2 py-1 nowrap rounded">
												{translateInventoryType(item.type, t)}
											</span>
										</td>
										<td className="px-3 py-2">
											<button
												type="button"
												onClick={() => setLabelItem(item)}
												className="rounded border border-[#2a2a35] px-2 py-0.5 dark:bg-main-black dark:text-white bg-white"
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
													className="rounded border hover:bg-green-600 hover:text-white text-sm! border-[#2a2a35] px-2 py-0.5"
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
													className="rounded border text-sm! hover:bg-red-600 hover:text-white border-[#2a2a35] px-2 py-0.5"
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
													className="rounded bg-main text-white border border-[#2a2a35] px-2 py-0.5 text-sm! font-bold! flex gap-1 justify-center items-center"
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
													className="rounded border border-[#ef4444]/50 px-2 py-0.5 text-[11px] bg-red-600/70"
												>
													<Trash2 className="size-4 stroke-white " />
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

export default memo(InventoryPage);
