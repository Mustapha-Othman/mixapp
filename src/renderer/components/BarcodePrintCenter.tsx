import JsBarcode from "jsbarcode";
import { Minus, Plus, PrinterIcon, Save, Search, X } from "lucide-react";
import QRCode from "qrcode";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { BootstrapPayload, InventoryItem, Supplier, UnoLiteSystemApi } from "../../types/database";
import Modal from "./Modal";

type Scope = "CURRENT" | "SELECTED" | "FILTERED" | "ALL";
type CopyMode = "ONE" | "STOCK" | "MANUAL" | "CUSTOM";
type CodeMode = "BARCODE" | "QR";
type PriceMode = "NONE" | "RETAIL" | "CUSTOM";
type QrContent = "SKU" | "ID" | "BARCODE" | "URL" | "CUSTOM";
type LabelPreset = "SMALL" | "MEDIUM" | "LARGE" | "RETAIL" | "SHELF" | "PARTS" | "QR" | "CUSTOM";

type PrintCenterSettings = {
	preset: LabelPreset;
	widthMm: number;
	heightMm: number;
	marginMm: number;
	dpi: number;
	scope: Scope;
	category: string;
	brand: string;
	supplierId: string;
	inventoryType: string;
	stockState: string;
	barcodeState: string;
	addedWithinDays: string;
	minQuantity: string;
	maxQuantity: string;
	priceChangedOnly: boolean;
	showName: boolean;
	showSku: boolean;
	showCodeText: boolean;
	showCategory: boolean;
	showBrand: boolean;
	showSupplier: boolean;
	showPrintedAt: boolean;
	showShopName: boolean;
	priceMode: PriceMode;
	customPrice: string;
	codeMode: CodeMode;
	qrContent: QrContent;
	qrValue: string;
	copyMode: CopyMode;
	manualCopies: number;
};

type Props = {
	onClose: () => void;
	onBarcodeEnsured?: (item: InventoryItem) => void;
	api: UnoLiteSystemApi;
	bootstrap: BootstrapPayload;
	suppliers: Supplier[];
	initialItem?: InventoryItem | null;
	initialFilters?: Record<string, unknown>;
	money: (value: unknown) => string;
	uiLanguage: "en" | "ar";
};

const STORAGE_KEY = "unolite.barcode-print-center.settings.v1";
const SAVED_KEY = "unolite.barcode-print-center.templates.v1";
const PAGE_SIZE = 100;
const MIN_LABEL_SIZE_MM = 10;
const MAX_LABEL_SIZE_MM = 300;

const PRESETS: Record<Exclude<LabelPreset, "CUSTOM">, { widthMm: number; heightMm: number }> = {
	SMALL: { widthMm: 35, heightMm: 20 },
	MEDIUM: { widthMm: 50, heightMm: 30 },
	LARGE: { widthMm: 70, heightMm: 40 },
	RETAIL: { widthMm: 50, heightMm: 30 },
	SHELF: { widthMm: 80, heightMm: 40 },
	PARTS: { widthMm: 45, heightMm: 25 },
	QR: { widthMm: 40, heightMm: 40 },
};

const DEFAULT_PRODUCT_FILTERS = {
	category: "",
	brand: "",
	supplierId: "",
	inventoryType: "",
	stockState: "",
	barcodeState: "",
	addedWithinDays: "",
	minQuantity: "",
	maxQuantity: "",
	priceChangedOnly: false,
};

const DEFAULT_SETTINGS: PrintCenterSettings = {
	preset: "MEDIUM",
	widthMm: 50,
	heightMm: 30,
	marginMm: 1.2,
	dpi: 203,
	scope: "FILTERED",
	...DEFAULT_PRODUCT_FILTERS,
	showName: true,
	showSku: true,
	showCodeText: true,
	showCategory: false,
	showBrand: false,
	showSupplier: false,
	showPrintedAt: false,
	showShopName: false,
	priceMode: "NONE",
	customPrice: "",
	codeMode: "BARCODE",
	qrContent: "BARCODE",
	qrValue: "",
	copyMode: "ONE",
	manualCopies: 1,
};

const readJson = <T,>(key: string, fallback: T): T => {
	try {
		const value = window.localStorage.getItem(key);
		return value ? ({ ...fallback, ...JSON.parse(value) } as T) : fallback;
	} catch {
		return fallback;
	}
};

const reconcilePresetWithDimensions = (settings: PrintCenterSettings): PrintCenterSettings => {
	if (settings.preset === "CUSTOM") return settings;
	const preset = PRESETS[settings.preset];
	if (!preset || preset.widthMm !== settings.widthMm || preset.heightMm !== settings.heightMm) {
		return { ...settings, preset: "CUSTOM" };
	}
	return settings;
};

const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
const clampLabelMeasurement = (value: number, fallback: number) => {
	if (!Number.isFinite(value)) return fallback;
	return Math.min(MAX_LABEL_SIZE_MM, Math.max(MIN_LABEL_SIZE_MM, value));
};
const getPrintableSettings = (settings: PrintCenterSettings): PrintCenterSettings => {
	const widthMm = clampLabelMeasurement(settings.widthMm, DEFAULT_SETTINGS.widthMm);
	const heightMm = clampLabelMeasurement(settings.heightMm, DEFAULT_SETTINGS.heightMm);
	const maxMarginMm = Math.max(0, Math.min(widthMm, heightMm) / 4);
	const marginMm = Number.isFinite(settings.marginMm) ? Math.min(maxMarginMm, Math.max(0, settings.marginMm)) : 0;
	return { ...settings, widthMm, heightMm, marginMm };
};
const createPrintPageStyle = (settings: PrintCenterSettings) => {
	const style = document.createElement("style");
	style.dataset.barcodePrintPage = "true";
	style.textContent = `
		@page {
			size: ${settings.widthMm}mm ${settings.heightMm}mm;
			margin: 0;
		}
		@media print {
			html,
			body,
			.print-only-content.barcode-center-print-root {
				width: ${settings.widthMm}mm !important;
				min-width: ${settings.widthMm}mm !important;
				max-width: ${settings.widthMm}mm !important;
			}
		}
	`;
	return style;
};
const text = (item: InventoryItem, key: "category" | "brand") => `${item[key] || ""}`.trim();
const categories = (item: InventoryItem) =>
	Array.isArray(item.categories) && item.categories.length > 0 ? item.categories.join(" | ") : `${item.category || ""}`;

const getCodeValue = (item: InventoryItem, settings: PrintCenterSettings) => {
	if (settings.codeMode === "BARCODE") return item.barcode || "";
	if (settings.qrContent === "ID") return `${item.id}`;
	if (settings.qrContent === "SKU") return item.sku;
	if (settings.qrContent === "URL" || settings.qrContent === "CUSTOM") return settings.qrValue.trim();
	return item.barcode || "";
};

const requiresStoredBarcode = (settings: PrintCenterSettings) =>
	settings.codeMode === "BARCODE" || (settings.codeMode === "QR" && settings.qrContent === "BARCODE");

const appendLine = (parent: HTMLElement, value: string, className = "") => {
	if (!value) return;
	const line = document.createElement("div");
	line.className = `barcode-center-line ${className}`.trim();
	line.textContent = value;
	parent.appendChild(line);
};

async function appendCode(parent: HTMLElement, item: InventoryItem, settings: PrintCenterSettings) {
	const value = getCodeValue(item, settings);
	if (!value) return false;
	if (settings.codeMode === "QR") {
		const image = document.createElement("img");
		image.className = "barcode-center-qr";
		image.alt = value;
		image.src = await QRCode.toDataURL(value, { margin: 0, width: 240, errorCorrectionLevel: "M" });
		parent.appendChild(image);
		return true;
	}
	const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
	JsBarcode(svg, value, {
		format: value.length === 13 && /^\d+$/.test(value) ? "EAN13" : "CODE128",
		width: 1.5,
		height: 40,
		displayValue: settings.showCodeText,
		fontSize: 12,
		margin: 2,
	});
	parent.appendChild(svg);
	return true;
}

async function buildLabel(item: InventoryItem, settings: PrintCenterSettings, money: Props["money"], shopName: string) {
	const cell = document.createElement("div");
	cell.className = "barcode-center-print-label";
	cell.style.width = `${settings.widthMm}mm`;
	cell.style.height = `${settings.heightMm}mm`;
	cell.style.setProperty("padding", `${settings.marginMm}mm`, "important");
	if (settings.showShopName && shopName) appendLine(cell, shopName, "barcode-center-shop");
	if (settings.showName) appendLine(cell, item.name, "barcode-center-name");
	try {
		if (!(await appendCode(cell, item, settings))) return null;
	} catch {
		return null;
	}
	if (settings.codeMode === "QR" && settings.showCodeText)
		appendLine(cell, getCodeValue(item, settings), "barcode-center-code");
	if (settings.showSku) appendLine(cell, `SKU: ${item.sku}`);
	if (settings.showCategory) appendLine(cell, categories(item));
	if (settings.showBrand) appendLine(cell, text(item, "brand"));
	if (settings.showSupplier) appendLine(cell, item.supplier?.name || "");
	if (settings.priceMode === "RETAIL") appendLine(cell, money(item.sellPrice), "barcode-center-price");
	if (settings.priceMode === "CUSTOM") appendLine(cell, settings.customPrice, "barcode-center-price");
	if (settings.showPrintedAt) appendLine(cell, new Date().toLocaleDateString());
	return cell;
}

export default function BarcodePrintCenter({
	onClose,
	onBarcodeEnsured,
	api,
	bootstrap,
	suppliers,
	initialItem,
	initialFilters,
	money,
	uiLanguage,
}: Props) {
	const localText = useCallback((en: string, ar: string) => (uiLanguage === "ar" ? ar : en), [uiLanguage]);
	const [settings, setSettings] = useState(() => {
		const saved = readJson(STORAGE_KEY, DEFAULT_SETTINGS);
		return reconcilePresetWithDimensions({
			...saved,
			...DEFAULT_PRODUCT_FILTERS,
			scope: initialItem ? "CURRENT" : saved.scope === "ALL" ? "ALL" : "FILTERED",
		});
	});
	const [items, setItems] = useState<InventoryItem[]>([]);
	const [selectedIds, setSelectedIds] = useState(() => (initialItem ? new Set([initialItem.id]) : new Set<number>()));
	const [customCopies, setCustomCopies] = useState<Record<number, number>>({});
	const [search, setSearch] = useState("");
	const [zoom, setZoom] = useState(1);
	const [loading, setLoading] = useState(true);
	const [loadFailed, setLoadFailed] = useState(false);
	const [printing, setPrinting] = useState(false);
	const [templateName, setTemplateName] = useState("");
	const [savedTemplates, setSavedTemplates] = useState<Record<string, PrintCenterSettings>>(() =>
		readJson(SAVED_KEY, {}),
	);
	const previewRef = useRef<HTMLDivElement>(null);
	const shopName = `${bootstrap.settings.shopName || ""}`.trim();
	const ensureItemBarcode = useCallback(
		async (item: InventoryItem) => {
			if (item.barcode) return item;
			const updatedItem = await api.inventory.ensureBarcode(item.id);
			setItems((current) => current.map((currentItem) => (currentItem.id === updatedItem.id ? updatedItem : currentItem)));
			onBarcodeEnsured?.(updatedItem);
			return updatedItem;
		},
		[api, onBarcodeEnsured],
	);

	const inventoryFilters = settings.scope === "FILTERED" ? initialFilters : undefined;
	useEffect(() => {
		let active = true;
		setLoading(true);
		setLoadFailed(false);
		setItems([]);
		const loadItems = async () => {
			const rows: InventoryItem[] = [];
			let page = 1;
			let totalPages = 1;
			do {
				const result = await api.inventory.getAll({
					...inventoryFilters,
					page,
					pageSize: PAGE_SIZE,
				});
				if (!active) return;
				rows.push(...(result.rows || []));
				totalPages = result.totalPages || 1;
				page += 1;
				if (page % 8 === 0) await nextFrame();
			} while (page <= totalPages);
			if (!active) return;
			setItems(rows);
			setLoading(false);
		};
		void loadItems().catch(() => {
			if (!active) return;
			setLoadFailed(true);
			setLoading(false);
		});
		return () => {
			active = false;
		};
	}, [api, inventoryFilters]);

	useEffect(() => {
		if (!initialItem || initialItem.barcode) return;
		void ensureItemBarcode(initialItem).catch(() => undefined);
	}, [ensureItemBarcode, initialItem]);

	useEffect(() => {
		const scope =
			settings.scope === "ALL" || settings.scope === "FILTERED"
				? settings.scope
				: readJson(STORAGE_KEY, DEFAULT_SETTINGS).scope;
		window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...settings, ...DEFAULT_PRODUCT_FILTERS, scope }));
	}, [settings]);

	const showPicker = settings.scope === "SELECTED" || settings.copyMode === "CUSTOM";
	const filteredItems = useMemo(() => {
		const needle = showPicker ? search.trim().toLowerCase() : "";
		const addedAfter = settings.addedWithinDays
			? Date.now() - Math.max(0, Number(settings.addedWithinDays)) * 86400000
			: 0;
		return items.filter((item) => {
			if (settings.scope === "CURRENT" && item.id !== initialItem?.id) return false;
			if (settings.scope === "SELECTED" && !selectedIds.has(item.id)) return false;
			if (needle && !`${item.name} ${item.sku} ${item.barcode || ""}`.toLowerCase().includes(needle)) return false;
			if (settings.category && !categories(item).includes(settings.category)) return false;
			if (settings.brand && item.brand !== settings.brand) return false;
			if (settings.supplierId && `${item.supplierId || ""}` !== settings.supplierId) return false;
			if (settings.inventoryType && item.type !== settings.inventoryType) return false;
			if (settings.stockState && item.stockStatus !== settings.stockState) return false;
			if (settings.barcodeState === "WITH" && !item.barcode) return false;
			if (settings.barcodeState === "WITHOUT" && item.barcode) return false;
			if (settings.minQuantity !== "" && item.quantity < Number(settings.minQuantity)) return false;
			if (settings.maxQuantity !== "" && item.quantity > Number(settings.maxQuantity)) return false;
			if (addedAfter && new Date(item.createdAt).getTime() < addedAfter) return false;
			if (settings.priceChangedOnly && !item.lastPriceChangedAt) return false;
			return Boolean(getCodeValue(item, settings)) || requiresStoredBarcode(settings);
		});
	}, [initialItem?.id, items, search, selectedIds, settings, showPicker]);

	const copiesFor = useCallback(
		(item: InventoryItem) => {
			if (settings.copyMode === "STOCK") return Math.max(0, item.quantity);
			if (settings.copyMode === "MANUAL") return Math.max(1, settings.manualCopies);
			if (settings.copyMode === "CUSTOM") return Math.max(0, customCopies[item.id] ?? 1);
			return 1;
		},
		[customCopies, settings.copyMode, settings.manualCopies],
	);
	const labelCount = useMemo(
		() => filteredItems.reduce((sum, item) => sum + copiesFor(item), 0),
		[copiesFor, filteredItems],
	);
	const previewItem = filteredItems[0];
	let productStatus = localText("Ready", "جاهز");
	if (loading) productStatus = localText("Loading...", "تحميل...");
	else if (loadFailed) {
		productStatus = localText(
			"Could not load products. Reopen the print center to retry.",
			"تعذّر تحميل المنتجات. افتح مركز الطباعة مرة أخرى للمحاولة.",
		);
	} else if (!filteredItems.length) {
		productStatus = localText(
			"No products match the current selection or filters.",
			"لا توجد منتجات تطابق الاختيار أو الفلاتر الحالية.",
		);
	}

	useEffect(() => {
		let active = true;
		const render = async () => {
			if (!previewRef.current) return;
			previewRef.current.replaceChildren();
			if (!previewItem) return;
			const printablePreviewItem =
				requiresStoredBarcode(settings) && !previewItem.barcode
					? await ensureItemBarcode(previewItem)
					: previewItem;
			const label = await buildLabel(printablePreviewItem, settings, money, shopName);
			if (active && label && previewRef.current) previewRef.current.appendChild(label);
		};
		void render().catch(() => undefined);
		return () => {
			active = false;
		};
	}, [ensureItemBarcode, money, previewItem, settings, shopName]);

	const update = <K extends keyof PrintCenterSettings>(key: K, value: PrintCenterSettings[K]) =>
		setSettings((current) => ({ ...current, [key]: value }));

	const print = async () => {
		if (printing || loading || loadFailed || labelCount < 1) return;
		setPrinting(true);
		const printSettings = getPrintableSettings(settings);
		const wrapper = document.createElement("div");
		wrapper.className = "print-only-content barcode-center-print-root";
		const printPageStyle = createPrintPageStyle(printSettings);
		try {
			const requiresBarcode = requiresStoredBarcode(printSettings);
			const printableItems = requiresBarcode
				? await Promise.all(filteredItems.map((item) => ensureItemBarcode(item)))
				: filteredItems;
			const printedInitialItem = initialItem
				? printableItems.find((item) => item.id === initialItem.id) || initialItem
				: null;
			let generated = 0;
			for (const item of printableItems) {
				for (let copy = 0; copy < copiesFor(item); copy += 1) {
					const label = await buildLabel(item, printSettings, money, shopName);
					if (label) wrapper.appendChild(label);
					generated += 1;
					if (generated % 100 === 0) await nextFrame();
				}
			}
			document.head.appendChild(printPageStyle);
			document.body.appendChild(wrapper);
			await api.inventory.barcodePrinted({
				inventoryItemId: printedInitialItem?.id || null,
				name: printedInitialItem?.name || `${generated} barcode labels`,
				sku: printedInitialItem?.sku || null,
				barcode: printedInitialItem?.barcode || null,
			});
			const cleanup = () => {
				wrapper.remove();
				printPageStyle.remove();
				setPrinting(false);
				window.removeEventListener("afterprint", cleanup);
			};
			window.addEventListener("afterprint", cleanup);
			await nextFrame();
			window.print();
		} catch {
			wrapper.remove();
			printPageStyle.remove();
			setPrinting(false);
		}
	};

	const saveTemplate = () => {
		const name = templateName.trim();
		if (!name) return;
		const next = { ...savedTemplates, [name]: settings };
		setSavedTemplates(next);
		window.localStorage.setItem(SAVED_KEY, JSON.stringify(next));
		setTemplateName("");
	};
	const brands = [...new Set(items.map((item) => item.brand).filter(Boolean))] as string[];
	const categoriesList = [...new Set(items.flatMap((item) => categories(item).split(" | ")).filter(Boolean))];
	const visiblePickerItems = items
		.filter(
			(item) =>
				!search || `${item.name} ${item.sku} ${item.barcode || ""}`.toLowerCase().includes(search.toLowerCase()),
		)
		.slice(0, 100);

	return (
		<Modal title={localText("Barcode Print Center", "مركز طباعة الباركود")} open onClose={onClose} size="max-w-7xl">
			<div className="grid max-h-[82vh] gap-4 overflow-y-auto text-sm lg:grid-cols-[minmax(0,1fr)_360px]">
				<div className="space-y-4">
					<section className="grid gap-3 rounded-lg border border-slate-200 p-3 md:grid-cols-3 dark:border-[#2a2a35]">
						<Select
							label={localText("Products", "المنتجات")}
							value={settings.scope}
							onChange={(value) => update("scope", value as Scope)}
						>
							{initialItem ? <option value="CURRENT">{localText("Current product", "المنتج الحالي")}</option> : null}
							<option value="SELECTED">{localText("Selected products", "المنتجات المحددة")}</option>
							<option value="FILTERED">{localText("Current inventory filters", "فلاتر المخزون الحالية")}</option>
							<option value="ALL">{localText("All products", "كل المنتجات")}</option>
						</Select>
						<Select
							label={localText("Label template", "قالب الملصق")}
							value={settings.preset}
							onChange={(value) => {
								const preset = value as LabelPreset;
								setSettings((current) => ({ ...current, preset, ...(preset === "CUSTOM" ? {} : PRESETS[preset]) }));
							}}
						>
							{Object.keys(PRESETS).map((preset) => (
								<option key={preset} value={preset}>
									{preset}
								</option>
							))}
							<option value="CUSTOM">{localText("Custom", "مخصص")}</option>
						</Select>
						<Select
							label={localText("Symbol type", "نوع الرمز")}
							value={settings.codeMode}
							onChange={(value) => update("codeMode", value as CodeMode)}
						>
							<option value="BARCODE">Barcode</option>
							<option value="QR">QR Code</option>
						</Select>
						<Field
							label={localText("Width (mm)", "العرض (مم)")}
							type="number"
							min={MIN_LABEL_SIZE_MM}
							max={MAX_LABEL_SIZE_MM}
							step={0.1}
							value={settings.widthMm}
							onChange={(value) =>
								setSettings((current) => ({ ...current, preset: "CUSTOM", widthMm: Number(value) }))
							}
						/>
						<Field
							label={localText("Height (mm)", "الارتفاع (مم)")}
							type="number"
							min={MIN_LABEL_SIZE_MM}
							max={MAX_LABEL_SIZE_MM}
							step={0.1}
							value={settings.heightMm}
							onChange={(value) =>
								setSettings((current) => ({ ...current, preset: "CUSTOM", heightMm: Number(value) }))
							}
						/>
						<Field
							label={localText("Inner margin (mm)", "الهامش الداخلي (مم)")}
							type="number"
							min={0}
							step={0.1}
							value={settings.marginMm}
							onChange={(value) => update("marginMm", Number(value))}
						/>
						<Select
							label={localText("Printer DPI (reference)", "دقة الطابعة DPI (مرجعية)")}
							value={`${settings.dpi}`}
							onChange={(value) => update("dpi", Number(value))}
						>
							<option value="203">203 DPI</option>
							<option value="300">300 DPI</option>
							<option value="600">600 DPI</option>
						</Select>
						<Select
							label={localText("Copies", "عدد النسخ")}
							value={settings.copyMode}
							onChange={(value) => update("copyMode", value as CopyMode)}
						>
							<option value="ONE">{localText("One per product", "نسخة لكل منتج")}</option>
							<option value="STOCK">{localText("Use stock quantity", "حسب كمية المخزون")}</option>
							<option value="MANUAL">{localText("Manual quantity", "عدد يدوي")}</option>
							<option value="CUSTOM">{localText("Per product", "عدد لكل منتج")}</option>
						</Select>
						{settings.copyMode === "MANUAL" ? (
							<Field
								label={localText("Copies per product", "النسخ لكل منتج")}
								type="number"
								value={settings.manualCopies}
								onChange={(value) => update("manualCopies", Number(value))}
							/>
						) : null}
						<Select
							label={localText("Price", "السعر")}
							value={settings.priceMode}
							onChange={(value) => update("priceMode", value as PriceMode)}
						>
							<option value="NONE">{localText("Hidden", "مخفي")}</option>
							<option value="RETAIL">{localText("Retail price", "سعر البيع")}</option>
							<option value="CUSTOM">{localText("Custom price", "سعر خاص")}</option>
						</Select>
						{settings.priceMode === "CUSTOM" ? (
							<Field
								label={localText("Custom price", "سعر خاص")}
								value={settings.customPrice}
								onChange={(value) => update("customPrice", value)}
							/>
						) : null}
					</section>

					<section className="grid gap-3 rounded-lg border border-slate-200 p-3 md:grid-cols-3 dark:border-[#2a2a35]">
						<Select
							label={localText("Category", "القسم")}
							value={settings.category}
							onChange={(value) => update("category", value)}
						>
							<option value="">{localText("All categories", "كل الأقسام")}</option>
							{categoriesList.map((value) => (
								<option key={value}>{value}</option>
							))}
						</Select>
						<Select
							label={localText("Brand", "البراند")}
							value={settings.brand}
							onChange={(value) => update("brand", value)}
						>
							<option value="">{localText("All brands", "كل البراندات")}</option>
							{brands.map((value) => (
								<option key={value}>{value}</option>
							))}
						</Select>
						<Select
							label={localText("Supplier", "المورد")}
							value={settings.supplierId}
							onChange={(value) => update("supplierId", value)}
						>
							<option value="">{localText("All suppliers", "كل الموردين")}</option>
							{suppliers.map((supplier) => (
								<option key={supplier.id} value={supplier.id}>
									{supplier.name}
								</option>
							))}
						</Select>
						<Select
							label={localText("Inventory use", "نوع المخزون")}
							value={settings.inventoryType}
							onChange={(value) => update("inventoryType", value)}
						>
							<option value="">{localText("Internal and external", "الداخلي والخارجي")}</option>
							<option value="FOR_SALE">{localText("For sale", "خارجي للبيع")}</option>
							<option value="INTERNAL_USE">{localText("Internal use", "داخلي")}</option>
							<option value="BOTH">{localText("Both only", "الاثنان فقط")}</option>
						</Select>
						<Select
							label={localText("Stock status", "حالة المخزون")}
							value={settings.stockState}
							onChange={(value) => update("stockState", value)}
						>
							<option value="">{localText("Any status", "كل الحالات")}</option>
							<option value="OK">{localText("Available", "متوفر")}</option>
							<option value="LOW">{localText("Low stock", "منخفض")}</option>
							<option value="OUT">{localText("Out of stock", "نافد")}</option>
						</Select>
						<Select
							label={localText("Barcode filter", "فلتر الباركود")}
							value={settings.barcodeState}
							onChange={(value) => update("barcodeState", value)}
						>
							<option value="">{localText("With or without barcode", "بباركود أو بدونه")}</option>
							<option value="WITH">{localText("With barcode", "يحتوي على باركود")}</option>
							<option value="WITHOUT">{localText("Without barcode", "بدون باركود")}</option>
						</Select>
						<Field
							label={localText("Added within days", "أضيف خلال عدد أيام")}
							type="number"
							value={settings.addedWithinDays}
							onChange={(value) => update("addedWithinDays", value)}
						/>
						<Field
							label={localText("Minimum quantity", "أقل كمية")}
							type="number"
							value={settings.minQuantity}
							onChange={(value) => update("minQuantity", value)}
						/>
						<Field
							label={localText("Maximum quantity", "أعلى كمية")}
							type="number"
							value={settings.maxQuantity}
							onChange={(value) => update("maxQuantity", value)}
						/>
						<Check
							label={localText("Price changed products", "المنتجات التي تغير سعرها")}
							checked={settings.priceChangedOnly}
							onChange={(value) => update("priceChangedOnly", value)}
						/>
					</section>

					<section className="rounded-lg border border-slate-200 p-3 dark:border-[#2a2a35]">
						<p className="mb-2 font-black">{localText("Label content", "محتوى الملصق")}</p>
						<div className="grid gap-2 sm:grid-cols-3">
							<Check
								label={localText("Product name", "اسم المنتج")}
								checked={settings.showName}
								onChange={(value) => update("showName", value)}
							/>
							<Check label="SKU" checked={settings.showSku} onChange={(value) => update("showSku", value)} />
							<Check
								label={localText("Code number", "رقم الباركود")}
								checked={settings.showCodeText}
								onChange={(value) => update("showCodeText", value)}
							/>
							<Check
								label={localText("Category", "القسم")}
								checked={settings.showCategory}
								onChange={(value) => update("showCategory", value)}
							/>
							<Check
								label={localText("Brand", "البراند")}
								checked={settings.showBrand}
								onChange={(value) => update("showBrand", value)}
							/>
							<Check
								label={localText("Supplier", "المورد")}
								checked={settings.showSupplier}
								onChange={(value) => update("showSupplier", value)}
							/>
							<Check
								label={localText("Print date", "تاريخ الطباعة")}
								checked={settings.showPrintedAt}
								onChange={(value) => update("showPrintedAt", value)}
							/>
							<Check
								label={localText("Shop name", "اسم المحل")}
								checked={settings.showShopName}
								onChange={(value) => update("showShopName", value)}
							/>
						</div>
						{settings.codeMode === "QR" ? (
							<div className="mt-3 grid gap-3 md:grid-cols-2">
								<Select
									label={localText("QR content", "محتوى QR")}
									value={settings.qrContent}
									onChange={(value) => update("qrContent", value as QrContent)}
								>
									<option value="BARCODE">Barcode</option>
									<option value="SKU">SKU</option>
									<option value="ID">Product ID</option>
									<option value="URL">{localText("URL", "رابط")}</option>
									<option value="CUSTOM">{localText("Custom data", "بيانات مخصصة")}</option>
								</Select>
								{settings.qrContent === "URL" || settings.qrContent === "CUSTOM" ? (
									<Field
										label={localText("QR value", "قيمة QR")}
										value={settings.qrValue}
										onChange={(value) => update("qrValue", value)}
									/>
								) : null}
							</div>
						) : null}
					</section>

					{showPicker ? (
						<section className="rounded-lg border border-slate-200 p-3 dark:border-[#2a2a35]">
							<div className="mb-2 flex items-center gap-2 rounded border border-slate-200 px-2 dark:border-[#2a2a35]">
								<Search className="size-4" />
								<input
									value={search}
									onChange={(event) => setSearch(event.target.value)}
									className="w-full bg-transparent py-2 outline-none"
									placeholder={localText("Search products", "ابحث عن المنتجات")}
								/>
							</div>
							<div className="max-h-44 overflow-y-auto">
								{visiblePickerItems.map((item) => (
									<label
										key={item.id}
										className="flex items-center gap-2 border-slate-100 border-b py-1 dark:border-[#2a2a35]"
									>
										<input
											type="checkbox"
											checked={selectedIds.has(item.id)}
											onChange={(event) =>
												setSelectedIds((current) => {
													const next = new Set(current);
													event.target.checked ? next.add(item.id) : next.delete(item.id);
													return next;
												})
											}
										/>
										<span className="min-w-0 flex-1 truncate">
											{item.name} <small>{item.sku}</small>
										</span>
										{settings.copyMode === "CUSTOM" ? (
											<input
												type="number"
												min="0"
												value={customCopies[item.id] ?? 1}
												onChange={(event) =>
													setCustomCopies((current) => ({ ...current, [item.id]: Number(event.target.value) }))
												}
												className="w-16 rounded border px-1 dark:bg-[#111116]"
											/>
										) : null}
									</label>
								))}
							</div>
						</section>
					) : null}
				</div>

				<aside className="space-y-3">
					<section className="sticky top-0 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-[#2a2a35] dark:bg-[#111116]">
						<div className="mb-3 flex items-center justify-between">
							<b>{localText("Live preview", "معاينة مباشرة")}</b>
							<div className="flex items-center gap-1">
								<button type="button" onClick={() => setZoom((value) => Math.max(0.5, value - 0.1))}>
									<Minus className="size-4" />
								</button>
								<span>{Math.round(zoom * 100)}%</span>
								<button type="button" onClick={() => setZoom((value) => Math.min(2, value + 0.1))}>
									<Plus className="size-4" />
								</button>
							</div>
						</div>
						<div className="flex min-h-64 items-center justify-center overflow-auto rounded bg-white p-4 text-black">
							<div ref={previewRef} style={{ transform: `scale(${zoom})` }} />
						</div>
						<div className="mt-3 grid grid-cols-2 gap-2 text-xs">
							<b>
								{settings.widthMm} x {settings.heightMm} mm / {settings.dpi} DPI
							</b>
							<b>
								{localText("Labels", "الملصقات")}: {labelCount}
							</b>
							<span>
								{localText("Products", "المنتجات")}: {filteredItems.length}
							</span>
							<span role="status">{productStatus}</span>
						</div>
						<button
							type="button"
							onClick={() => {
								setSettings((current) => ({ ...current, ...DEFAULT_PRODUCT_FILTERS }));
								setSearch("");
							}}
							className="mt-2 rounded border border-slate-200 px-2 py-1.5 font-bold text-xs dark:border-[#2a2a35]"
						>
							{localText("Clear print filters", "مسح فلاتر الطباعة")}
						</button>
						<p className="mt-2 text-slate-500 text-xs dark:text-[#9ca3af]">
							{localText(
								"For best results, keep print scale at 100% and printer margins disabled.",
								"لأفضل نتيجة، اجعل مقياس الطباعة 100% وألغِ هوامش الطابعة.",
							)}
						</p>
					</section>
					<section className="space-y-2 rounded-lg border border-slate-200 p-3 dark:border-[#2a2a35]">
						<div className="flex gap-2">
							<input
								value={templateName}
								onChange={(event) => setTemplateName(event.target.value)}
								className="min-w-0 flex-1 rounded border px-2 py-1 dark:bg-[#111116]"
								placeholder={localText("Template name", "اسم القالب")}
							/>
							<button type="button" onClick={saveTemplate} className="rounded bg-slate-700 p-2 text-white">
								<Save className="size-4" />
							</button>
						</div>
						{Object.entries(savedTemplates).map(([name, value]) => (
							<div key={name} className="flex items-center gap-2">
								<button
									type="button"
									onClick={() =>
										setSettings(
											reconcilePresetWithDimensions({
												...DEFAULT_SETTINGS,
												...value,
												scope: value.scope === "CURRENT" && !initialItem ? DEFAULT_SETTINGS.scope : value.scope,
											}),
										)
									}
									className="flex-1 truncate text-start text-main"
								>
									{name}
								</button>
								<button
									type="button"
									onClick={() => {
										const next = { ...savedTemplates };
										delete next[name];
										setSavedTemplates(next);
										window.localStorage.setItem(SAVED_KEY, JSON.stringify(next));
									}}
								>
									<X className="size-4" />
								</button>
							</div>
						))}
					</section>
					<button
						type="button"
						onClick={() => void print()}
						disabled={printing || loading || labelCount < 1}
						className="flex w-full items-center justify-center gap-2 rounded bg-emerald-600 px-3 py-3 font-black text-white disabled:opacity-50"
					>
						<PrinterIcon className="size-5" />
						{printing
							? localText("Preparing labels...", "جاري تجهيز الملصقات...")
							: localText("Print labels", "طباعة الملصقات")}
					</button>
				</aside>
			</div>
		</Modal>
	);
}

function Select({
	label,
	value,
	onChange,
	children,
}: {
	label: string;
	value: string;
	onChange: (value: string) => void;
	children: React.ReactNode;
}) {
	return (
		<label className="space-y-1">
			<span className="block font-bold text-xs">{label}</span>
			<select
				value={value}
				onChange={(event) => onChange(event.target.value)}
				className="w-full rounded border border-slate-200 bg-white px-2 py-2 dark:border-[#2a2a35] dark:bg-[#111116]"
			>
				{children}
			</select>
		</label>
	);
}
function Field({
	label,
	value,
	onChange,
	type = "text",
	min,
	max,
	step,
}: {
	label: string;
	value: string | number;
	onChange: (value: string) => void;
	type?: string;
	min?: number;
	max?: number;
	step?: number;
}) {
	const [numberDraft, setNumberDraft] = useState(() => `${value}`);
	const isNumberInputFocusedRef = useRef(false);

	useEffect(() => {
		if (type === "number" && !isNumberInputFocusedRef.current) {
			setNumberDraft(`${value}`);
		}
	}, [type, value]);

	return (
		<label className="space-y-1">
			<span className="block font-bold text-xs">{label}</span>
			<input
				type={type}
				min={min}
				max={max}
				step={step}
				value={type === "number" ? numberDraft : value}
				onFocus={() => {
					if (type === "number") isNumberInputFocusedRef.current = true;
				}}
				onBlur={() => {
					if (type !== "number") return;
					isNumberInputFocusedRef.current = false;
					if (!numberDraft.trim() && typeof value === "number") setNumberDraft(`${value}`);
				}}
				onChange={(event) => {
					const nextValue = event.target.value;
					if (type === "number") {
						setNumberDraft(nextValue);
						if (nextValue.trim() || typeof value === "string") onChange(nextValue);
						return;
					}
					onChange(nextValue);
				}}
				className="w-full rounded border border-slate-200 bg-white px-2 py-2 dark:border-[#2a2a35] dark:bg-[#111116]"
			/>
		</label>
	);
}
function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (value: boolean) => void }) {
	return (
		<label className="flex items-center gap-2">
			<input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
			<span>{label}</span>
		</label>
	);
}
