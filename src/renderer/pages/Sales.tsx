import {
	BrowserMultiFormatReader,
	type IScannerControls,
} from "@zxing/browser";
import { BarcodeFormat, DecodeHintType } from "@zxing/library";
import {
	Barcode,
	Camera,
	PlayCircle,
	PlusCircle,
	Search,
	UserPlus,
} from "lucide-react";
import { memo, useDeferredValue, useEffect, useMemo, useRef } from "react";
import { useShallow } from "zustand/react/shallow";
import Modal from "../components/Modal";
import { useAppActionsStore } from "../stores/appActionsStore";
import { useCustomerStore } from "../stores/customerStore";
import { useInventoryStore } from "../stores/inventoryStore";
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

const stockBadgeClass = (quantity: number) => {
	if (quantity <= 0) {
		return "bg-[#ef4444]/20 text-[#ef4444]";
	}
	if (quantity <= 5) {
		return "bg-[#f59e0b]/20 text-[#f59e0b]";
	}
	return "bg-[#22c55e]/20 text-[#22c55e]";
};

function SalesPage() {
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
	const { inventory } = useInventoryStore(
		useShallow((state) => ({
			inventory: state.inventory,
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
		cart,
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
			cart: state.cart,
			isPosScannerModalOpen: state.isPosScannerModalOpen,
			setIsPosScannerModalOpen: state.setIsPosScannerModalOpen,
		})),
	);
	const deferredPosProductSearch = useDeferredValue(
		posProductSearch.trim().toLowerCase(),
	);
	const categoryTabs = useMemo(
		() => [
			{ label: "All", value: "" },
			...((bootstrap?.enums?.inventoryCategory || []).map((category: string) => ({
				label: category,
				value: category,
			}))),
		],
		[bootstrap?.enums?.inventoryCategory],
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
	}, [bootstrap?.enums?.inventoryCategory, posCategoryFilter, setPosCategoryFilter]);

	const filteredPosProducts = useMemo(
		() =>
			inventory.rows.filter((item: any) => {
				if (posCategoryFilter && item.category !== posCategoryFilter) {
					return false;
				}
				if (!deferredPosProductSearch) {
					return true;
				}
				const haystack =
					`${item.name} ${item.sku} ${item.brand || ""} ${item.model || ""} ${item.barcode || ""}`.toLowerCase();
				return haystack.includes(deferredPosProductSearch);
			}),
		[inventory.rows, posCategoryFilter, deferredPosProductSearch],
	);

	const {
		addProductToCart,
		addProductByBarcode,
		money,
		removeFromCart,
		updateCartQuantity,
		updateCartUnitPrice,
		updateCartItemDiscount,
		cartSubtotal,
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
			money: state.actions.money,
			removeFromCart: state.actions.removeFromCart,
			updateCartQuantity: state.actions.updateCartQuantity,
			updateCartUnitPrice: state.actions.updateCartUnitPrice,
			updateCartItemDiscount: state.actions.updateCartItemDiscount,
			cartSubtotal: state.actions.cartSubtotal,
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
						addToast("success", "Barcode scanned.");
						return;
					}
					if (error && !SCANNER_IGNORED_ERRORS.has(error.name)) {
						const now = Date.now();
						if (now - scannerLastErrorToastAtRef.current > 2500) {
							scannerLastErrorToastAtRef.current = now;
							addToast(
								"error",
								"Camera scan failed. Hold barcode steady and try again.",
							);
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
				addToast("error", "Unable to start camera scanner.");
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
				const scannedCode = hidScannerBufferRef.current.trim();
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
			hidScannerBufferRef.current += event.key;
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

	return (
		<div className="grid grid-cols-1 gap-4 xl:grid-cols-5 animate-page">
			<div className="space-y-3 xl:col-span-3">
				<div className="flex flex-wrap items-center gap-2">
					<div className="relative flex-1 min-w-[240px]">
						<Search className="pointer-events-none absolute left-2 top-2.5 h-3.5 w-3.5 text-[#6b7280]" />
						<input
							id="pos-product-search"
							value={posProductSearch}
							onChange={(event) => setPosProductSearch(event.target.value)}
							placeholder="Search by name, SKU, or barcode"
							className="w-full rounded-md border border-[#2a2a35] bg-[#1a1a1f] py-2 pl-7 pr-3 text-xs"
						/>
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
						className={`rounded-md border px-3 py-2 text-xs ${
							isPosBarcodeMode
								? "border-[#6366f1] bg-[#6366f1]/20 text-[#6366f1]"
								: "border-[#2a2a35]"
						}`}
					>
						<Barcode className="h-3.5 w-3.5" />
					</button>
					<button
						type="button"
						onClick={() => setIsPosScannerModalOpen(true)}
						className="rounded-md border border-[#2a2a35] px-3 py-2 text-xs"
					>
						<Camera className="h-3.5 w-3.5" />
					</button>
					{isPosBarcodeMode ? (
						<input
							id="pos-barcode-input"
							value={posBarcodeInput}
							onChange={(event) => setPosBarcodeInput(event.target.value)}
							onKeyDown={(event) => {
								if (event.key !== "Enter") {
									return;
								}
								event.preventDefault();
								addProductByBarcode(posBarcodeInput);
								setPosBarcodeInput("");
							}}
							placeholder="Scan barcode then press Enter"
							className="min-w-[220px] rounded-md border border-[#2a2a35] bg-[#1a1a1f] px-3 py-2 text-xs"
						/>
					) : null}
				</div>

				<div className="flex flex-wrap gap-2">
					{categoryTabs.map((tab) => (
						<button
							key={tab.value || "ALL"}
							type="button"
							onClick={() => setPosCategoryFilter(tab.value)}
							className={`rounded-full px-3 py-1 text-xs ${
								posCategoryFilter === tab.value
									? "bg-[#6366f1] text-white"
									: "border border-[#2a2a35] text-[#9ca3af]"
							}`}
						>
							{tab.label}
						</button>
					))}
				</div>

				<div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-4">
					{filteredPosProducts.map((item: any) => (
						<button
							key={item.id}
							type="button"
							disabled={item.quantity <= 0}
							onClick={() => addProductToCart(item)}
							className={`rounded-xl border border-[#2a2a35] bg-[#1a1a1f] p-3 text-left transition ${
								item.quantity <= 0
									? "cursor-not-allowed opacity-45"
									: "hover:border-[#6366f1]"
							}`}
						>
							<div className="mb-2 h-40 overflow-hidden rounded-md border border-[#2a2a35] bg-[#0f0f10]">
								{item.imagePath ? (
									<img
										src={toFileImageSrc(item.imagePath) || undefined}
										alt={item.name}
										className="h-full w-full object-cover"
									/>
								) : (
									<div className="h-full w-full" />
								)}
							</div>
							<p className="line-clamp-2 text-xs font-medium text-[#f1f1f3]">
								{item.name}
							</p>
							<p className="text-[11px] text-[#9ca3af]">
								{item.brand || item.sku}
							</p>
							<p className="mt-1 text-xs text-[#22c55e]">
								{money(item.sellPrice)}
							</p>
							<span
								className={`mt-1 inline-flex rounded-full px-2 py-0.5 text-[10px] ${stockBadgeClass(
									item.quantity,
								)}`}
							>
								Stock {item.quantity}
							</span>
						</button>
					))}
				</div>
			</div>

			<div className="rounded-xl border border-[#2a2a35] bg-[#1a1a1f] p-4 xl:col-span-2">
				<h3 className="mb-2 text-sm font-semibold text-[#f1f1f3]">
					Current Sale
				</h3>
				<div className="max-h-64 space-y-1 overflow-auto">
					{cart.length < 1 ? (
						<p className="text-xs text-[#6b7280]">Cart is empty.</p>
					) : (
						cart.map((item: any, index: number) => (
							<div
								key={item.inventoryItemId}
								className={`rounded-md border border-[#2a2a35] px-2 py-2 text-xs ${
									index % 2 === 0 ? "bg-[#0f0f10]" : "bg-[#1f1f26]"
								}`}
							>
								<div className="flex items-center justify-between gap-2">
									<div className="flex items-center gap-2">
										{item.imagePath ? (
											<img
												src={toFileImageSrc(item.imagePath) || undefined}
												alt={item.name}
												className="h-10 w-10 rounded-md border border-[#2a2a35] object-cover"
											/>
										) : (
											<div className="h-8 w-8 rounded-md border border-dashed border-[#2a2a35]" />
										)}
										<div>
											<p className="text-[#f1f1f3] text-xl">{item.name}</p>
											<p className="text-md text-[#6b7280]">{item.sku}</p>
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
								<div className="mt-2 grid grid-cols-6 gap-1">
									<input
										type="number"
										min={1}
										value={item.quantity}
										onChange={(event) =>
											updateCartQuantity(
												item.inventoryItemId,
												Number(event.target.value),
											)
										}
										className="rounded border border-[#ef4444] bg-[#1a1a1f] px-2 py-1 text-center"
									/>
									<input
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
										className="rounded border border-[#2a2a35] bg-[#1a1a1f] px-2 py-1 text-right"
									/>
									<select
										value={item.discountMode}
										onChange={(event) =>
											updateCartItemDiscount(
												item.inventoryItemId,
												event.target.value as "fixed" | "percent",
												item.discountValue,
											)
										}
										className="rounded border border-[#2a2a35] bg-[#1a1a1f] px-2 py-1"
									>
										<option value="fixed">$</option>
										<option value="percent">%</option>
									</select>
									<input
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
										className="rounded border border-[#2a2a35] bg-[#1a1a1f] px-2 py-1"
									/>
									<div className="col-span-2 text-lg flex items-center justify-end text-[#9ca3af]">
										{money(item.quantity * item.unitPrice)}
									</div>
								</div>
							</div>
						))
					)}
				</div>

				<div className="mt-3 space-y-2 text-xs">
					<div className="flex gap-2">
						<select
							value={posCustomerId}
							onChange={(event) => setPosCustomerId(event.target.value)}
							className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-2 py-1"
						>
							<option value="">Walk-in customer</option>
							{customers.rows.map((customer: any) => (
								<option key={customer.id} value={customer.id}>
									{customer.name}
								</option>
							))}
						</select>
						<button
							type="button"
							onClick={openCreateCustomerModal}
							className="rounded-md border border-[#2a2a35] px-2 py-1"
						>
							<UserPlus className="h-3.5 w-3.5" />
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
								className={`rounded-md px-2 py-1 text-[11px] ${
									posPaymentMethod === method
										? "bg-[#6366f1] text-white"
										: "border border-[#2a2a35] text-[#9ca3af]"
								}`}
							>
								{method === "OTHER" ? "SPLIT" : method}
							</button>
						))}
					</div>

					{posPaymentMethod === "CASH" ? (
						<div className="grid grid-cols-2 gap-2">
							<input
								type="number"
								step="0.01"
								value={cashTendered}
								onChange={(event) => setCashTendered(event.target.value)}
								placeholder="Amount tendered"
								className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-2 py-1"
							/>
							<div className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-2 py-1">
								Change: {money(cashChange)}
							</div>
						</div>
					) : null}

					{posPaymentMethod === "OTHER" ? (
						<div className="space-y-2 rounded-md border border-[#2a2a35] bg-[#0f0f10] p-2">
							{splitPayments.map((payment, index) => (
								<div key={`split-${index}`} className="grid grid-cols-12 gap-1">
									<select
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
										<option value="CASH">CASH</option>
										<option value="CARD">CARD</option>
										<option value="MOBILE">MOBILE</option>
										<option value="TRANSFER">TRANSFER</option>
									</select>
									<input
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
										placeholder="Ref"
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
								<p>Split total: {money(splitTotal)}</p>
							</div>
						</div>
					) : null}

					<div className="flex gap-2">
						<select
							value={posDiscountMode}
							onChange={(event) =>
								setPosDiscountMode(event.target.value as "fixed" | "percent")
							}
							className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-2 py-1"
						>
							<option value="fixed">$ discount</option>
							<option value="percent">% discount</option>
						</select>
						<input
							type="number"
							value={posDiscountValue}
							onChange={(event) => setPosDiscountValue(event.target.value)}
							className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-2 py-1"
						/>
					</div>

					<div className="grid grid-cols-3 gap-2">
						<label className="col-span-1 flex items-center gap-2 rounded-md border border-[#2a2a35] bg-[#0f0f10] px-2 py-1">
							<input
								type="checkbox"
								checked={posTaxEnabled}
								onChange={(event) => setPosTaxEnabled(event.target.checked)}
							/>
							Tax
						</label>
						<input
							type="number"
							value={posTaxRate}
							onChange={(event) => setPosTaxRate(event.target.value)}
							disabled={!posTaxEnabled}
							placeholder="Tax rate %"
							className="col-span-2 rounded-md border border-[#2a2a35] bg-[#0f0f10] px-2 py-1"
						/>
					</div>

					<textarea
						value={posNotes}
						onChange={(event) => setPosNotes(event.target.value)}
						placeholder="Notes"
						className="h-16 w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-2 py-1"
					/>

					<div className="rounded-md border border-[#2a2a35] bg-[#0f0f10] p-2">
						<p className="text-[#9ca3af]">Subtotal: {money(cartSubtotal)}</p>
						<p className="text-[#9ca3af]">
							Discount: {money(computedDiscount)}
						</p>
						<p className="text-[#9ca3af]">Tax: {money(computedTax)}</p>
						<p className="font-semibold text-[#f1f1f3]">
							Total: {money(cartFinal)}
						</p>
					</div>

					<div className="grid grid-cols-4 gap-2">
						<button
							type="button"
							onClick={() => clearCart(true)}
							className="rounded-xl border border-[#2a2a35] px-3 py-2 text-xs font-medium"
						>
							Clear
						</button>
						<button
							type="button"
							onClick={holdSale}
							disabled={cart.length < 1}
							className="rounded-xl border border-[#2a2a35] px-3 py-2 text-xs font-medium disabled:opacity-40"
						>
							Hold
						</button>
						<button
							type="button"
							onClick={openParkedSales}
							className="rounded-xl border border-[#2a2a35] px-3 py-2 text-xs font-medium"
						>
							Resume
						</button>
						<button
							type="button"
							onClick={finalizeSale}
							disabled={cart.length < 1}
							className="rounded-xl bg-[#6366f1] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
						>
							Finalize
						</button>
					</div>
					<p className="text-[11px] text-[#6b7280]">
						Shortcuts: F1 Search, F2 Scanner, F4 Hold, F5 Resume, F10 Pay
					</p>
				</div>
			</div>

			<Modal
				title="Webcam Barcode Scanner"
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
						Place the barcode inside the green frame, 10-20 cm from camera.
					</p>
					<button
						type="button"
						onClick={() => setIsPosScannerModalOpen(false)}
						className="inline-flex items-center gap-2 rounded-md border border-[#2a2a35] px-3 py-1.5 text-xs"
					>
						<PlayCircle className="h-3.5 w-3.5" />
						Close Scanner
					</button>
				</div>
			</Modal>
		</div>
	);
}

export default memo(SalesPage);
