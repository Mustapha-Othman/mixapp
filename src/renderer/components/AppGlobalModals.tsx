import {
	BrowserMultiFormatReader,
	type IScannerControls,
} from "@zxing/browser";
import { BarcodeFormat, DecodeHintType } from "@zxing/library";
import { memo, useCallback, useEffect, useRef, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import type {
	ApiListResult,
	ExpenseCategory,
	InventoryCategory,
	InventoryType,
	ParkedSale,
} from "../../types/database";
import { useAppActionsStore } from "../stores/appActionsStore";
import { useCustomerStore } from "../stores/customerStore";
import { useFormsStore } from "../stores/formsStore";
import { useOperationsStore } from "../stores/operationsStore";
import { usePosStore } from "../stores/posStore";
import { useRepairStore } from "../stores/repairStore";
import { useUiStore } from "../stores/uiStore";
import { toFileImageSrc } from "../utils/fileImageSrc";
import { exportSaleReceiptPdf } from "../utils/receiptPdf";
import Modal from "./Modal";

const INITIAL_CUSTOMER_FORM = {
	name: "",
	phone: "",
	email: "",
	address: "",
};

const INITIAL_INVENTORY_FORM = {
	sku: "",
	barcode: "",
	name: "",
	imagePath: "",
	category: "SPARE_PART" as InventoryCategory,
	type: "BOTH" as InventoryType,
	brand: "",
	model: "",
	quantity: "1",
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

const INITIAL_INVOICE_FORM = {
	customerId: "",
	repairJobId: "",
	saleId: "",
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

const generateSkuFromName = (value: string) =>
	`${value ?? ""}`
		.trim()
		.toUpperCase()
		.replace(/[^A-Z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "")
		.replace(/-{2,}/g, "-")
		.slice(0, 48);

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

const WEBCAM_SCANNER_IGNORED_ERRORS = new Set([
	"NotFoundException",
	"ChecksumException",
	"FormatException",
]);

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

const clamp = (value: number, min: number, max: number) =>
	Math.min(max, Math.max(min, value));

const normalizeInventoryImageCrop = (crop: InventoryImageCrop) => {
	const width = clamp(crop.width, 20, 100);
	const height = clamp(crop.height, 20, 100);
	const x = clamp(crop.x, 0, 100 - width);
	const y = clamp(crop.y, 0, 100 - height);
	return { x, y, width, height };
};

function AppGlobalModals() {
	const {
		isCustomerModalOpen,
		setIsCustomerModalOpen,
		isInventoryModalOpen,
		setIsInventoryModalOpen,
		isExpenseModalOpen,
		setIsExpenseModalOpen,
		isInvoiceModalOpen,
		setIsInvoiceModalOpen,
		isTechnicianModalOpen,
		setIsTechnicianModalOpen,
		isSupplierModalOpen,
		setIsSupplierModalOpen,
		isSetupWizardOpen,
		setIsSetupWizardOpen,
	} = useUiStore(
		useShallow((state) => ({
			isCustomerModalOpen: state.isCustomerModalOpen,
			setIsCustomerModalOpen: state.setIsCustomerModalOpen,
			isInventoryModalOpen: state.isInventoryModalOpen,
			setIsInventoryModalOpen: state.setIsInventoryModalOpen,
			isExpenseModalOpen: state.isExpenseModalOpen,
			setIsExpenseModalOpen: state.setIsExpenseModalOpen,
			isInvoiceModalOpen: state.isInvoiceModalOpen,
			setIsInvoiceModalOpen: state.setIsInvoiceModalOpen,
			isTechnicianModalOpen: state.isTechnicianModalOpen,
			setIsTechnicianModalOpen: state.setIsTechnicianModalOpen,
			isSupplierModalOpen: state.isSupplierModalOpen,
			setIsSupplierModalOpen: state.setIsSupplierModalOpen,
			isSetupWizardOpen: state.isSetupWizardOpen,
			setIsSetupWizardOpen: state.setIsSetupWizardOpen,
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
		technicianForm,
		setTechnicianForm,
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
			technicianForm: state.technicianForm,
			setTechnicianForm: state.setTechnicianForm,
			settingsForm: state.settingsForm,
			setSettingsForm: state.setSettingsForm,
		})),
	);

	const {
		customers,
		selectedCustomerId,
		setSelectedCustomerId,
		setSelectedCustomer,
	} = useCustomerStore(
		useShallow((state) => ({
			customers: state.customers,
			selectedCustomerId: state.selectedCustomerId,
			setSelectedCustomerId: state.setSelectedCustomerId,
			setSelectedCustomer: state.setSelectedCustomer,
		})),
	);

	const {
		bootstrap,
		suppliers,
		sales,
		selectedInvoiceId,
		setSelectedInvoiceId,
	} = useOperationsStore(
		useShallow((state) => ({
			bootstrap: state.bootstrap,
			suppliers: state.suppliers,
			sales: state.sales,
			selectedInvoiceId: state.selectedInvoiceId,
			setSelectedInvoiceId: state.setSelectedInvoiceId,
		})),
	);

	const {
		cart,
		posPaymentMethod,
		posCustomerId,
		posDiscountMode,
		posDiscountValue,
		posTaxEnabled,
		posTaxRate,
		cashTendered,
		splitPayments,
		posNotes,
		isPosFinalizeModalOpen,
		setIsPosFinalizeModalOpen,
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
		setCart,
		setPosBarcodeInput,
	} = usePosStore(
		useShallow((state) => ({
			cart: state.cart,
			posPaymentMethod: state.posPaymentMethod,
			posCustomerId: state.posCustomerId,
			posDiscountMode: state.posDiscountMode,
			posDiscountValue: state.posDiscountValue,
			posTaxEnabled: state.posTaxEnabled,
			posTaxRate: state.posTaxRate,
			cashTendered: state.cashTendered,
			splitPayments: state.splitPayments,
			posNotes: state.posNotes,
			isPosFinalizeModalOpen: state.isPosFinalizeModalOpen,
			setIsPosFinalizeModalOpen: state.setIsPosFinalizeModalOpen,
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
			setCart: state.setCart,
			setPosBarcodeInput: state.setPosBarcodeInput,
		})),
	);

	const {
		t,
		runTask,
		api,
		loadCustomers,
		loadInventory,
		refreshLowStock,
		loadInvoices,
		loadInvoiceDetail,
		loadExpenses,
		loadSettingsLists,
		refreshBootstrap,
		loadSales,
		money,
		computedDiscount,
		computedTax,
		cartSubtotal,
		cartFinal,
		clearCart,
		isAdmin,
		addToast,
	} = useAppActionsStore(
		useShallow((state) => ({
			t: state.actions.t,
			runTask: state.actions.runTask,
			api: state.actions.api,
			loadCustomers: state.actions.loadCustomers,
			loadInventory: state.actions.loadInventory,
			refreshLowStock: state.actions.refreshLowStock,
			loadInvoices: state.actions.loadInvoices,
			loadInvoiceDetail: state.actions.loadInvoiceDetail,
			loadExpenses: state.actions.loadExpenses,
			loadSettingsLists: state.actions.loadSettingsLists,
			refreshBootstrap: state.actions.refreshBootstrap,
			loadSales: state.actions.loadSales,
			money: state.actions.money,
			computedDiscount: state.actions.computedDiscount,
			computedTax: state.actions.computedTax,
			cartSubtotal: state.actions.cartSubtotal,
			cartFinal: state.actions.cartFinal,
			clearCart: state.actions.clearCart,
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
	const [isInventorySkuAuto, setIsInventorySkuAuto] = useState(true);
	const [isInventoryImageCameraOpen, setIsInventoryImageCameraOpen] =
		useState(false);
	const [isCapturingInventoryImage, setIsCapturingInventoryImage] =
		useState(false);
	const [inventoryCapturedImageDataUrl, setInventoryCapturedImageDataUrl] =
		useState<string | null>(null);
	const [inventoryImageCrop, setInventoryImageCrop] = useState(
		DEFAULT_INVENTORY_IMAGE_CROP,
	);
	const inventoryScannerVideoRef = useRef<HTMLVideoElement | null>(null);
	const inventoryScannerControlsRef = useRef<IScannerControls | null>(null);
	const inventoryScannerLastCodeRef = useRef("");
	const inventoryScannerStableHitsRef = useRef(0);
	const inventoryScannerLastErrorToastAtRef = useRef(0);
	const inventoryImageVideoRef = useRef<HTMLVideoElement | null>(null);
	const inventoryImageStreamRef = useRef<MediaStream | null>(null);
	const inventoryImageCropContainerRef = useRef<HTMLDivElement | null>(null);
	const inventoryCropDragRef = useRef<InventoryCropDragState | null>(null);

	const closeInventoryModal = useCallback(() => {
		setIsInventoryScannerOpen(false);
		setIsInventorySkuAuto(true);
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
	}, [
		setIsInventoryScannerOpen,
		setIsInventorySkuAuto,
		setIsInventoryImageCameraOpen,
		setIsCapturingInventoryImage,
		setInventoryCapturedImageDataUrl,
		setInventoryImageCrop,
		setIsInventoryModalOpen,
		setEditingInventoryId,
		setInventoryErrors,
		setInventoryForm,
	]);

	const closeCustomerModal = useCallback(() => {
		setIsCustomerModalOpen(false);
		setEditingCustomerId(null);
		setCustomerErrors({});
		setCustomerForm({ ...INITIAL_CUSTOMER_FORM });
	}, [
		setIsCustomerModalOpen,
		setEditingCustomerId,
		setCustomerErrors,
		setCustomerForm,
	]);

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
		if (!isInventoryModalOpen) {
			setIsInventorySkuAuto(true);
			setIsInventoryImageCameraOpen(false);
			setInventoryCapturedImageDataUrl(null);
			setInventoryImageCrop(DEFAULT_INVENTORY_IMAGE_CROP);
			return;
		}
		setIsInventorySkuAuto(!editingInventoryId);
	}, [
		isInventoryModalOpen,
		editingInventoryId,
		setIsInventoryImageCameraOpen,
		setInventoryCapturedImageDataUrl,
		setInventoryImageCrop,
	]);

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
			.decodeFromConstraints(
				WEBCAM_SCANNER_CONSTRAINTS,
				videoElement,
				(result, error) => {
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
							setInventoryForm((prev) => ({ ...prev, barcode: scannedCode }));
							setInventoryErrors((prev) => {
								if (!prev.barcode) {
									return prev;
								}
								const next = { ...prev };
								delete next.barcode;
								return next;
							});
							addToast("success", "Barcode scanned.");
						}
						setIsInventoryScannerOpen(false);
						return;
					}
					if (error && !WEBCAM_SCANNER_IGNORED_ERRORS.has(error.name)) {
						const now = Date.now();
						if (now - inventoryScannerLastErrorToastAtRef.current > 2500) {
							inventoryScannerLastErrorToastAtRef.current = now;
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
				inventoryScannerControlsRef.current = controls;
			})
			.catch(() => {
				if (!active) {
					return;
				}
				addToast("error", "Unable to start barcode scanner.");
				setIsInventoryScannerOpen(false);
			});

		return () => {
			active = false;
			inventoryScannerControlsRef.current?.stop();
			inventoryScannerControlsRef.current = null;
			inventoryScannerLastCodeRef.current = "";
			inventoryScannerStableHitsRef.current = 0;
		};
	}, [
		addToast,
		isInventoryScannerOpen,
		setInventoryErrors,
		setInventoryForm,
		setIsInventoryScannerOpen,
	]);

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
			if (videoElement && videoElement.srcObject) {
				videoElement.srcObject = null;
			}
		};

		if (!isInventoryImageCameraOpen) {
			inventoryCropDragRef.current = null;
			stopStream();
			return;
		}

		if (!navigator.mediaDevices?.getUserMedia) {
			addToast("error", "Camera is not available on this device.");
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
				addToast("error", "Unable to open webcam for product image.");
				setIsInventoryImageCameraOpen(false);
			});

		return () => {
			active = false;
			stopStream();
		};
	}, [addToast, isInventoryImageCameraOpen, setIsInventoryImageCameraOpen]);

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

			const deltaXPercent =
				((event.clientX - dragState.startX) / dragState.containerWidth) * 100;
			const deltaYPercent =
				((event.clientY - dragState.startY) / dragState.containerHeight) * 100;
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
	}, [setInventoryImageCrop]);

	const closeInvoiceModal = useCallback(() => {
		setIsInvoiceModalOpen(false);
		setEditingInvoiceId(null);
		setInvoiceForm({ ...INITIAL_INVOICE_FORM });
	}, [setIsInvoiceModalOpen, setEditingInvoiceId, setInvoiceForm]);

	const submitCustomerForm = useCallback(() => {
		const errors: Record<string, string> = {};
		if (!customerForm.name.trim()) {
			errors.name = "Name is required.";
		}
		if (!customerForm.phone.trim()) {
			errors.phone = "Phone is required.";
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
					email: customerForm.email.trim(),
					address: customerForm.address.trim(),
				};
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
					const detail = await api.customers.getById(created.id);
					setSelectedCustomer(detail);
					await loadCustomers();
				}
				closeCustomerModal();
			},
			editingCustomerId ? "Customer updated." : "Customer created.",
		);
	}, [
		customerForm,
		editingCustomerId,
		selectedCustomerId,
		setCustomerErrors,
		runTask,
		api,
		loadCustomers,
		setSelectedCustomerId,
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
	}, [runTask, api, setInventoryForm, setInventoryCapturedImageDataUrl]);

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
			addToast("error", "Camera preview is not ready yet.");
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
			addToast("error", "Unable to capture image from webcam.");
			return;
		}
		context.drawImage(
			videoElement,
			sourceX,
			sourceY,
			sourceWidth,
			sourceHeight,
			0,
			0,
			sourceWidth,
			sourceHeight,
		);
		const capturedDataUrl = captureCanvas.toDataURL("image/jpeg", 0.92);
		inventoryCropDragRef.current = null;
		setInventoryCapturedImageDataUrl(capturedDataUrl);
		setIsInventoryImageCameraOpen(false);
	}, [
		addToast,
		inventoryImageCrop,
		setInventoryCapturedImageDataUrl,
		setIsInventoryImageCameraOpen,
	]);

	const saveCapturedInventoryImage = useCallback(() => {
		if (!inventoryCapturedImageDataUrl) {
			addToast("error", "Capture an image first.");
			return;
		}
		setIsCapturingInventoryImage(true);
		void runTask(async () => {
			const result = await api.inventory.saveCapturedImage(
				inventoryCapturedImageDataUrl,
			);
			if (!result || result.cancelled || !result.path) {
				return;
			}
			setInventoryForm((prev) => ({ ...prev, imagePath: result.path || "" }));
			setInventoryCapturedImageDataUrl(null);
		}, "Product image captured.").finally(() => {
			setIsCapturingInventoryImage(false);
		});
	}, [
		addToast,
		api,
		inventoryCapturedImageDataUrl,
		runTask,
		setInventoryForm,
		setIsCapturingInventoryImage,
		setInventoryCapturedImageDataUrl,
	]);

	const retakeCapturedInventoryImage = useCallback(() => {
		setInventoryCapturedImageDataUrl(null);
		setIsInventoryImageCameraOpen(true);
	}, [setInventoryCapturedImageDataUrl, setIsInventoryImageCameraOpen]);

	const submitInventoryForm = useCallback(() => {
		const errors: Record<string, string> = {};
		if (!inventoryForm.sku.trim()) {
			errors.sku = "SKU is required.";
		}
		if (!inventoryForm.name.trim()) {
			errors.name = "Name is required.";
		}
		const quantity = Number(inventoryForm.quantity);
		const minQuantity = Number(inventoryForm.minQuantity);
		if (editingInventoryId) {
			if (!Number.isInteger(quantity) || quantity < 0) {
				errors.quantity = "Quantity must be a whole number 0 or greater.";
			}
		} else if (!Number.isInteger(quantity) || quantity < 1) {
			errors.quantity = "Quantity must be a whole number of at least 1.";
		}
		if (!Number.isInteger(minQuantity) || minQuantity < 1) {
			errors.minQuantity = "Min quantity must be a whole number of at least 1.";
		}
		setInventoryErrors(errors);
		if (Object.keys(errors).length > 0) {
			return;
		}

		void runTask(
			async () => {
				const payload = {
					...inventoryForm,
					sku: inventoryForm.sku.trim(),
					barcode: inventoryForm.barcode.trim() || null,
					name: inventoryForm.name.trim(),
					imagePath: inventoryForm.imagePath.trim() || null,
					brand: inventoryForm.brand.trim(),
					model: inventoryForm.model.trim(),
					quantity,
					minQuantity,
					costPrice: Number(inventoryForm.costPrice),
					sellPrice: Number(inventoryForm.sellPrice),
					supplierId: inventoryForm.supplierId
						? Number(inventoryForm.supplierId)
						: null,
				};
				if (editingInventoryId) {
					await api.inventory.update(editingInventoryId, payload);
				} else {
					await api.inventory.create(payload);
				}
				closeInventoryModal();
				await Promise.all([loadInventory(), refreshLowStock()]);
			},
			editingInventoryId
				? "Inventory item updated."
				: "Inventory item created.",
		);
	}, [
		inventoryForm,
		editingInventoryId,
		setInventoryErrors,
		runTask,
		api,
		closeInventoryModal,
		loadInventory,
		refreshLowStock,
	]);

	const submitExpenseForm = useCallback(() => {
		const errors: Record<string, string> = {};
		if (!expenseForm.description.trim()) {
			errors.description = "Description is required.";
		}
		if (Number(expenseForm.amount) <= 0) {
			errors.amount = "Amount must be greater than zero.";
		}
		setExpenseErrors(errors);
		if (Object.keys(errors).length > 0) {
			return;
		}

		void runTask(async () => {
			await api.expenses.create({
				...expenseForm,
				amount: Number(expenseForm.amount),
				paidAt: expenseForm.paidAt || null,
				receiptPath: expenseForm.receiptPath?.trim() || null,
			});
			setExpenseForm({ ...INITIAL_EXPENSE_FORM });
			setIsExpenseModalOpen(false);
			await loadExpenses();
			await refreshBootstrap();
		}, "Expense saved.");
	}, [
		expenseForm,
		setExpenseErrors,
		runTask,
		api,
		setExpenseForm,
		setIsExpenseModalOpen,
		loadExpenses,
		refreshBootstrap,
	]);

	const submitInvoiceForm = useCallback(() => {
		void runTask(
			async () => {
				const payload = {
					customerId: invoiceForm.customerId
						? Number(invoiceForm.customerId)
						: undefined,
					repairJobId: invoiceForm.repairJobId
						? Number(invoiceForm.repairJobId)
						: null,
					saleId: invoiceForm.saleId ? Number(invoiceForm.saleId) : null,
					taxRate: Number(invoiceForm.taxRate),
					discountAmount: Number(invoiceForm.discountAmount),
					amountPaid: Number(invoiceForm.amountPaid),
					dueDate: invoiceForm.dueDate || null,
					notes: invoiceForm.notes,
				};
				if (editingInvoiceId) {
					await api.invoices.update(editingInvoiceId, payload);
					await Promise.all([
						loadInvoices(),
						selectedInvoiceId === editingInvoiceId
							? loadInvoiceDetail(editingInvoiceId)
							: Promise.resolve(),
						refreshBootstrap(),
					]);
				} else {
					const created = await api.invoices.create(payload);
					setSelectedInvoiceId(created.id);
					await Promise.all([
						loadInvoices(),
						loadInvoiceDetail(created.id),
						refreshBootstrap(),
					]);
				}
				closeInvoiceModal();
			},
			editingInvoiceId ? "Invoice updated." : "Invoice created.",
		);
	}, [
		runTask,
		invoiceForm,
		editingInvoiceId,
		api,
		loadInvoices,
		selectedInvoiceId,
		loadInvoiceDetail,
		refreshBootstrap,
		setSelectedInvoiceId,
		closeInvoiceModal,
	]);

	const createTechnician = useCallback(() => {
		void runTask(async () => {
			await api.technicians.create(technicianForm);
			setTechnicianForm({ ...INITIAL_TECHNICIAN_FORM });
			setIsTechnicianModalOpen(false);
			await loadSettingsLists();
		}, "Technician created.");
	}, [
		runTask,
		api,
		technicianForm,
		setTechnicianForm,
		setIsTechnicianModalOpen,
		loadSettingsLists,
	]);

	const createSupplier = useCallback(() => {
		void runTask(async () => {
			await api.suppliers.create(supplierForm);
			setSupplierForm({ ...INITIAL_SUPPLIER_FORM });
			setIsSupplierModalOpen(false);
			await loadSettingsLists();
		}, "Supplier created.");
	}, [
		runTask,
		api,
		supplierForm,
		setSupplierForm,
		setIsSupplierModalOpen,
		loadSettingsLists,
	]);

	const completeSetupWizard = useCallback(() => {
		if (!isAdmin) {
			addToast("error", "Only admin users can complete setup.");
			return;
		}
		if (!settingsForm.shopName.trim() || !settingsForm.phone.trim()) {
			addToast("error", "Shop name and phone are required.");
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
		}, "Setup complete.");
	}, [
		isAdmin,
		addToast,
		runTask,
		api,
		settingsForm,
		setIsSetupWizardOpen,
		refreshBootstrap,
	]);

	const confirmFinalizeSale = useCallback(() => {
		void runTask(async () => {
			const redeemPoints = Math.max(
				0,
				Math.floor(Number(loyaltyRedeemPoints || 0)),
			);
			const validRedeemPoints = Math.min(redeemPoints, customerLoyaltyPoints);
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
									posPaymentMethod === "CASH" && Number(cashTendered) > 0
										? Number(cashTendered)
										: cartFinal,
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
			setIsPosPostSaleModalOpen(true);
			clearCart(false);
			setPosBarcodeInput("");
			setSplitPayments([]);
			setCashTendered("");
			setLoyaltyRedeemPoints("0");
			await Promise.all([
				loadSales(),
				loadInventory(500),
				loadInvoices(),
				refreshBootstrap(),
				refreshLowStock(),
			]);
		}, "Sale finalized.");
	}, [
		runTask,
		api,
		posCustomerId,
		posPaymentMethod,
		computedDiscount,
		posTaxEnabled,
		posTaxRate,
		posNotes,
		cart,
		cashTendered,
		splitPayments,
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
		loadSales,
		loadInventory,
		loadInvoices,
		refreshBootstrap,
		refreshLowStock,
	]);

	const printLastSaleReceipt = useCallback(() => {
		const saleId = lastPosSale?.saleId;
		if (saleId == null) {
			addToast("error", "No sale found for receipt.");
			return;
		}
		void runTask(async () => {
			const [sale, settings] = await Promise.all([
				api.sales.getById(saleId),
				api.settings.get(),
			]);
			exportSaleReceiptPdf(sale, settings);
		}, "Receipt PDF generated.");
	}, [lastPosSale, addToast, runTask, api]);

	const resumeHeldSale = useCallback(
		(parkedSale: any) => {
			setCart(parkedSale.cart || []);
			setPosCustomerId(parkedSale.customerId ? `${parkedSale.customerId}` : "");
			setPosDiscountMode(
				parkedSale.discountMode === "percent" ? "percent" : "fixed",
			);
			setPosDiscountValue(`${parkedSale.discountValue ?? 0}`);
			setPosNotes(parkedSale.notes || "");
			if (parkedSale.paymentDraft?.method) {
				setPosPaymentMethod(parkedSale.paymentDraft.method);
			}
			if (parkedSale.paymentDraft?.taxEnabled !== undefined) {
				setPosTaxEnabled(Boolean(parkedSale.paymentDraft.taxEnabled));
			}
			if (parkedSale.paymentDraft?.taxRate !== undefined) {
				setPosTaxRate(`${parkedSale.paymentDraft.taxRate}`);
			}
			setSplitPayments(
				Array.isArray(parkedSale.paymentDraft?.split)
					? parkedSale.paymentDraft.split
					: [],
			);
			setCashTendered(
				parkedSale.paymentDraft?.cashTendered !== undefined
					? `${parkedSale.paymentDraft.cashTendered}`
					: "",
			);
			setIsPosHoldListModalOpen(false);
			addToast("success", `Resumed ${parkedSale.reference}.`);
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
		],
	);

	const onResumeParkedSale = useCallback(
		(parkedSale: any) => {
			void runTask(async () => {
				const resumed = await api.sales.resumeParked(parkedSale.id);
				resumeHeldSale(resumed);
			});
		},
		[runTask, api, resumeHeldSale],
	);

	return (
		<>
			<Modal
				title="Finalize Sale"
				open={isPosFinalizeModalOpen}
				onClose={() => setIsPosFinalizeModalOpen(false)}
			>
				<div className="space-y-3 text-sm">
					<p className="text-[#9ca3af]">Review this order before finalizing.</p>
					<div className="max-h-48 space-y-1 overflow-auto rounded border border-[#2a2a35] bg-[#0f0f10] p-3 text-xs">
						{cart.map((item) => (
							<div
								key={item.inventoryItemId}
								className="flex items-center gap-2 text-[#f1f1f3]"
							>
								{item.imagePath ? (
									<img
										src={toFileImageSrc(item.imagePath) || undefined}
										alt={item.name}
										className="h-7 w-7 rounded border border-[#2a2a35] object-cover"
									/>
								) : (
									<div className="h-7 w-7 rounded border border-dashed border-[#2a2a35]" />
								)}
								<span>
									{item.name} ({item.sku}) • {item.quantity} ×{" "}
									{money(item.unitPrice)}
								</span>
							</div>
						))}
					</div>
					<div className="rounded border border-[#2a2a35] bg-[#0f0f10] p-3 text-xs">
						<p className="text-[#9ca3af]">Payment: {posPaymentMethod}</p>
						<p className="text-[#9ca3af]">
							Customer: {posCustomerId || "Walk-in"}
						</p>
						<p className="text-[#9ca3af]">Subtotal: {money(cartSubtotal)}</p>
						<p className="text-[#9ca3af]">
							Discount: {money(computedDiscount)}
						</p>
						<p className="text-[#9ca3af]">Tax: {money(computedTax)}</p>
						<p className="mt-1 font-semibold text-[#f1f1f3]">
							Total: {money(cartFinal)}
						</p>
						{posPaymentMethod === "CASH" && Number(cashTendered || 0) > 0 ? (
							<p className="text-[#9ca3af]">
								Change: {money(Math.max(0, Number(cashTendered) - cartFinal))}
							</p>
						) : null}
						{posPaymentMethod === "OTHER" ? (
							<div className="mt-2 rounded border border-[#2a2a35] bg-[#1a1a1f] p-2">
								<p className="text-[#9ca3af]">Split payments</p>
								{splitPayments.map((payment, index) => (
									<p key={`payment-${index}`} className="text-[#9ca3af]">
										{payment.method}: {money(payment.amount)}
									</p>
								))}
							</div>
						) : null}
					</div>
					{posCustomerId ? (
						<div className="rounded border border-[#2a2a35] bg-[#0f0f10] p-3 text-xs">
							<p className="text-[#9ca3af]">
								Loyalty balance: {customerLoyaltyPoints} pts
							</p>
							<input
								type="number"
								min={0}
								max={customerLoyaltyPoints}
								value={loyaltyRedeemPoints}
								onChange={(event) => setLoyaltyRedeemPoints(event.target.value)}
								placeholder="Redeem points"
								className="mt-2 w-full rounded border border-[#2a2a35] bg-[#1a1a1f] px-2 py-1"
							/>
						</div>
					) : null}
					<div className="flex justify-end gap-2">
						<button
							type="button"
							onClick={() => setIsPosFinalizeModalOpen(false)}
							className="rounded border border-[#2a2a35] px-3 py-1.5 text-xs"
						>
							Cancel
						</button>
						<button
							type="button"
							onClick={confirmFinalizeSale}
							className="rounded bg-[#6366f1] px-3 py-1.5 text-xs font-medium text-white"
						>
							Confirm Sale
						</button>
					</div>
				</div>
			</Modal>

			<Modal
				title="Sale Completed"
				open={isPosPostSaleModalOpen}
				onClose={() => setIsPosPostSaleModalOpen(false)}
			>
				<div className="space-y-3 text-sm">
					<p className="text-[#f1f1f3]">
						Sale{" "}
						<span className="font-semibold">
							{lastPosSale?.saleNumber || "-"}
						</span>{" "}
						completed.
					</p>
					<div className="flex gap-2">
						<button
							type="button"
							onClick={printLastSaleReceipt}
							className="rounded border border-[#2a2a35] px-3 py-1.5 text-xs"
						>
							Print Receipt
						</button>
						<button
							type="button"
							onClick={() => {
								setIsPosPostSaleModalOpen(false);
								setLastPosSale(null);
							}}
							className="rounded bg-[#6366f1] px-3 py-1.5 text-xs font-medium text-white"
						>
							New Sale
						</button>
					</div>
				</div>
			</Modal>

			<Modal
				title="Held Sales"
				open={isPosHoldListModalOpen}
				onClose={() => setIsPosHoldListModalOpen(false)}
			>
				<div className="space-y-2 text-xs">
					{isLoadingParkedSales ? (
						<p className="text-[#9ca3af]">Loading held sales...</p>
					) : parkedSalesRows.length < 1 ? (
						<p className="text-[#9ca3af]">No held sales.</p>
					) : (
						parkedSalesRows.map((parkedSale) => (
							<div
								key={parkedSale.id}
								className="rounded border border-[#2a2a35] bg-[#0f0f10] p-2"
							>
								<div className="flex items-center justify-between gap-2">
									<div>
										<p className="text-[#f1f1f3]">{parkedSale.reference}</p>
										<p className="text-[#9ca3af]">
											{parkedSale.customerName || "Walk-in"} •{" "}
											{(parkedSale.cart || []).length} items
										</p>
									</div>
									<div className="flex gap-1">
										<button
											type="button"
											onClick={() => onResumeParkedSale(parkedSale)}
											className="rounded border border-[#2a2a35] px-2 py-1 text-[11px]"
										>
											Resume
										</button>
										<button
											type="button"
											onClick={() =>
												void runTask(async () => {
													await api.sales.deleteParked(parkedSale.id);
													setParkedSalesRows((prev) =>
														prev.filter((row) => row.id !== parkedSale.id),
													);
												}, "Held sale removed.")
											}
											className="rounded border border-[#ef4444]/50 px-2 py-1 text-[11px] text-[#ef4444]"
										>
											Delete
										</button>
									</div>
								</div>
							</div>
						))
					)}
				</div>
			</Modal>

			<Modal
				title={editingCustomerId ? "Edit Customer" : t("new.customer")}
				open={isCustomerModalOpen}
				onClose={closeCustomerModal}
			>
				<div className="grid grid-cols-1 gap-2">
					<input
						value={customerForm.name}
						onChange={(event) =>
							setCustomerForm((prev) => ({ ...prev, name: event.target.value }))
						}
						placeholder="Name"
						className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
					/>
					{customerErrors.name ? (
						<p className="text-xs text-[#ef4444]">{customerErrors.name}</p>
					) : null}
					<input
						value={customerForm.phone}
						onChange={(event) =>
							setCustomerForm((prev) => ({
								...prev,
								phone: event.target.value,
							}))
						}
						placeholder="Phone"
						className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
					/>
					{customerErrors.phone ? (
						<p className="text-xs text-[#ef4444]">{customerErrors.phone}</p>
					) : null}
					<input
						value={customerForm.email}
						onChange={(event) =>
							setCustomerForm((prev) => ({
								...prev,
								email: event.target.value,
							}))
						}
						placeholder="Email"
						className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
					/>
					<textarea
						value={customerForm.address}
						onChange={(event) =>
							setCustomerForm((prev) => ({
								...prev,
								address: event.target.value,
							}))
						}
						placeholder="Address"
						className="h-20 rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
					/>
					<button
						type="button"
						onClick={submitCustomerForm}
						className="rounded-md bg-[#6366f1] px-3 py-2 text-sm font-medium text-white"
					>
						{editingCustomerId ? "Update Customer" : "Create Customer"}
					</button>
				</div>
			</Modal>

			<Modal
				title={
					editingInventoryId ? "Edit Inventory Item" : "Add Inventory Item"
				}
				open={isInventoryModalOpen}
				onClose={closeInventoryModal}
				t={t}
			>
				<div className="grid grid-cols-1 gap-2 md:grid-cols-2">
					<input
						value={inventoryForm.sku}
						onChange={(event) => {
							const nextSku = event.target.value;
							setIsInventorySkuAuto(
								nextSku.trim().length === 0 && !editingInventoryId,
							);
							setInventoryForm((prev) => ({ ...prev, sku: nextSku }));
						}}
						placeholder="SKU"
						className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
					/>
					{inventoryErrors.sku ? (
						<p className="text-xs text-[#ef4444]">{inventoryErrors.sku}</p>
					) : null}
					<div className="md:col-span-2 space-y-2">
						<div className="flex flex-wrap items-center gap-2">
							<input
								value={inventoryForm.barcode}
								onChange={(event) =>
									setInventoryForm((prev) => ({
										...prev,
										barcode: event.target.value,
									}))
								}
								placeholder="Barcode (optional)"
								className="min-w-[220px] flex-1 rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
							/>
							<button
								type="button"
								onClick={() => setIsInventoryScannerOpen(true)}
								className="rounded-md border border-[#2a2a35] px-3 py-2 text-xs"
							>
								Scan Barcode
							</button>
							{isInventoryScannerOpen ? (
								<button
									type="button"
									onClick={() => setIsInventoryScannerOpen(false)}
									className="rounded-md border border-[#ef4444]/50 px-3 py-2 text-xs text-[#ef4444]"
								>
									Stop Scanner
								</button>
							) : null}
						</div>
						{isInventoryScannerOpen ? (
							<div className="rounded-md border border-[#2a2a35] bg-[#0f0f10] p-2">
								<p className="mb-2 text-xs text-[#9ca3af]">
									Place barcode inside the green frame (10-20 cm from camera).
								</p>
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
					<input
						value={inventoryForm.name}
						onChange={(event) => {
							const nextName = event.target.value;
							setInventoryForm((prev) => ({
								...prev,
								name: nextName,
								sku: isInventorySkuAuto
									? generateSkuFromName(nextName)
									: prev.sku,
							}));
						}}
						placeholder="Name"
						className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
					/>
					{inventoryErrors.name ? (
						<p className="text-xs text-[#ef4444]">{inventoryErrors.name}</p>
					) : null}
					<div className="md:col-span-2 rounded-md border border-[#2a2a35] bg-[#0f0f10] p-2">
						<div className="flex flex-wrap items-center gap-2">
							<input
								value={inventoryForm.imagePath}
								onChange={(event) =>
									setInventoryForm((prev) => ({
										...prev,
										imagePath: event.target.value,
									}))
								}
								placeholder="Image file path"
								className="min-w-[220px] flex-1 rounded-md border border-[#2a2a35] bg-[#1a1a1f] px-3 py-2 text-sm"
							/>
							<button
								type="button"
								onClick={pickInventoryImage}
								className="rounded-md border border-[#2a2a35] px-3 py-2 text-xs"
							>
								Choose Image
							</button>
							<button
								type="button"
								onClick={() => {
									setInventoryCapturedImageDataUrl(null);
									setIsInventoryImageCameraOpen((prev) => !prev);
								}}
								className="rounded-md border border-[#2a2a35] px-3 py-2 text-xs"
							>
								{isInventoryImageCameraOpen ? "Close Webcam" : "Use Webcam"}
							</button>
							<button
								type="button"
								onClick={() =>
									setInventoryForm((prev) => ({ ...prev, imagePath: "" }))
								}
								className="rounded-md border border-[#ef4444]/50 px-3 py-2 text-xs text-[#ef4444]"
							>
								Remove
							</button>
						</div>
						{isInventoryImageCameraOpen ? (
							<div className="mt-2 rounded-md border border-[#2a2a35] bg-[#0b0b0c] p-2">
								<p className="mb-2 text-xs text-[#9ca3af]">
									Webcam capture is optional. Adjust crop, then capture.
								</p>
								<div className="relative overflow-hidden rounded-md border border-[#2a2a35] bg-black">
									<video
										ref={inventoryImageVideoRef}
										autoPlay
										muted
										playsInline
										className="h-44 w-full object-cover"
									/>
									<div
										ref={inventoryImageCropContainerRef}
										className="absolute inset-0"
									>
										<div
											role="button"
											tabIndex={0}
											onPointerDown={(event) => {
												event.preventDefault();
												beginInventoryCropDrag(
													"move",
													event.clientX,
													event.clientY,
												);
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
												aria-label="Resize crop"
												onPointerDown={(event) => {
													event.preventDefault();
													event.stopPropagation();
													beginInventoryCropDrag(
														"resize-se",
														event.clientX,
														event.clientY,
													);
												}}
												className="absolute -bottom-1 -right-1 h-4 w-4 rounded-sm border border-white bg-[#22c55e] cursor-se-resize"
											/>
										</div>
									</div>
								</div>
								<p className="mt-2 text-[11px] text-[#9ca3af]">
									Drag the frame to move. Drag the green corner to resize.
								</p>
								<div className="mt-2 flex items-center gap-2">
									<button
										type="button"
										onClick={captureInventoryImage}
										disabled={isCapturingInventoryImage}
										className="rounded-md bg-[#22c55e] px-3 py-2 text-xs font-semibold text-black disabled:opacity-60"
									>
										Capture Photo
									</button>
									<button
										type="button"
										onClick={() => setIsInventoryImageCameraOpen(false)}
										className="rounded-md border border-[#2a2a35] px-3 py-2 text-xs"
									>
										Cancel Camera
									</button>
									<button
										type="button"
										onClick={() =>
											setInventoryImageCrop(DEFAULT_INVENTORY_IMAGE_CROP)
										}
										className="rounded-md border border-[#2a2a35] px-3 py-2 text-xs"
									>
										Reset Crop
									</button>
								</div>
							</div>
						) : null}
						{!isInventoryImageCameraOpen && inventoryCapturedImageDataUrl ? (
							<div className="mt-2 rounded-md border border-[#2a2a35] bg-[#0b0b0c] p-2">
								<p className="mb-2 text-xs text-[#9ca3af]">
									Captured image preview
								</p>
								<img
									src={inventoryCapturedImageDataUrl}
									alt="Captured product"
									className="h-44 w-full rounded-md border border-[#2a2a35] object-cover"
								/>
								<div className="mt-2 flex items-center gap-2">
									<button
										type="button"
										onClick={retakeCapturedInventoryImage}
										className="rounded-md border border-[#2a2a35] px-3 py-2 text-xs"
									>
										Retake
									</button>
									<button
										type="button"
										onClick={saveCapturedInventoryImage}
										disabled={isCapturingInventoryImage}
										className="rounded-md bg-[#22c55e] px-3 py-2 text-xs font-semibold text-black disabled:opacity-60"
									>
										{isCapturingInventoryImage ? "Saving..." : "Save Photo"}
									</button>
								</div>
							</div>
						) : null}
						<div className="mt-2">
							{inventoryForm.imagePath ? (
								<img
									src={toFileImageSrc(inventoryForm.imagePath) || undefined}
									alt="Inventory preview"
									className="h-24 w-24 rounded-md border border-[#2a2a35] object-cover"
								/>
							) : (
								<div className="flex h-24 w-24 items-center justify-center rounded-md border border-dashed border-[#2a2a35] text-[11px] text-[#6b7280]">
									No image
								</div>
							)}
						</div>
					</div>
					<select
						value={inventoryForm.category}
						onChange={(event) =>
							setInventoryForm((prev) => ({
								...prev,
								category: event.target.value as InventoryCategory,
							}))
						}
						className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
					>
						{(bootstrap?.enums.inventoryCategory || []).map((category) => (
							<option key={category} value={category}>
								{category}
							</option>
						))}
					</select>
					<select
						value={inventoryForm.type}
						onChange={(event) =>
							setInventoryForm((prev) => ({
								...prev,
								type: event.target.value as InventoryType,
							}))
						}
						className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
					>
						{(bootstrap?.enums.inventoryType || []).map((type) => (
							<option key={type} value={type}>
								{type}
							</option>
						))}
					</select>
					<input
						value={inventoryForm.brand}
						onChange={(event) =>
							setInventoryForm((prev) => ({
								...prev,
								brand: event.target.value,
							}))
						}
						placeholder="Brand"
						className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
					/>
					<input
						value={inventoryForm.model}
						onChange={(event) =>
							setInventoryForm((prev) => ({
								...prev,
								model: event.target.value,
							}))
						}
						placeholder="Model"
						className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
					/>
					<input
						type="number"
						value={inventoryForm.quantity}
						onChange={(event) =>
							setInventoryForm((prev) => ({
								...prev,
								quantity: event.target.value,
							}))
						}
						placeholder="Quantity"
						className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
					/>
					{inventoryErrors.quantity ? (
						<p className="text-xs text-[#ef4444]">{inventoryErrors.quantity}</p>
					) : null}
					<input
						type="number"
						value={inventoryForm.minQuantity}
						onChange={(event) =>
							setInventoryForm((prev) => ({
								...prev,
								minQuantity: event.target.value,
							}))
						}
						placeholder="Min quantity"
						className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
					/>
					{inventoryErrors.minQuantity ? (
						<p className="text-xs text-[#ef4444]">
							{inventoryErrors.minQuantity}
						</p>
					) : null}
					<input
						type="number"
						step="0.01"
						value={inventoryForm.costPrice}
						onChange={(event) =>
							setInventoryForm((prev) => ({
								...prev,
								costPrice: event.target.value,
							}))
						}
						placeholder="Cost price"
						className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
					/>
					<input
						type="number"
						step="0.01"
						value={inventoryForm.sellPrice}
						onChange={(event) =>
							setInventoryForm((prev) => ({
								...prev,
								sellPrice: event.target.value,
							}))
						}
						placeholder="Sell price"
						className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
					/>
					<select
						value={inventoryForm.supplierId}
						onChange={(event) =>
							setInventoryForm((prev) => ({
								...prev,
								supplierId: event.target.value,
							}))
						}
						className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
					>
						<option value="">Supplier (optional)</option>
						{suppliers.rows.map((supplier) => (
							<option key={supplier.id} value={supplier.id}>
								{supplier.name}
							</option>
						))}
					</select>
					<button
						type="button"
						onClick={submitInventoryForm}
						className="md:col-span-2 rounded-md bg-[#6366f1] px-3 py-2 text-sm font-medium text-white"
					>
						{editingInventoryId ? "Update Item" : "Create Item"}
					</button>
				</div>
			</Modal>

			<Modal
				title="Add Expense"
				open={isExpenseModalOpen}
				onClose={() => setIsExpenseModalOpen(false)}
			>
				<div className="grid grid-cols-1 gap-2">
					<input
						value={expenseForm.description}
						onChange={(event) =>
							setExpenseForm((prev) => ({
								...prev,
								description: event.target.value,
							}))
						}
						placeholder="Description"
						className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
					/>
					{expenseErrors.description ? (
						<p className="text-xs text-[#ef4444]">
							{expenseErrors.description}
						</p>
					) : null}
					<input
						type="number"
						step="0.01"
						value={expenseForm.amount}
						onChange={(event) =>
							setExpenseForm((prev) => ({
								...prev,
								amount: event.target.value,
							}))
						}
						placeholder="Amount"
						className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
					/>
					{expenseErrors.amount ? (
						<p className="text-xs text-[#ef4444]">{expenseErrors.amount}</p>
					) : null}
					<select
						value={expenseForm.category}
						onChange={(event) =>
							setExpenseForm((prev) => ({
								...prev,
								category: event.target.value as ExpenseCategory,
							}))
						}
						className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
					>
						{(bootstrap?.enums.expenseCategory || []).map((category) => (
							<option key={category} value={category}>
								{category}
							</option>
						))}
					</select>
					<input
						type="datetime-local"
						value={expenseForm.paidAt}
						onChange={(event) =>
							setExpenseForm((prev) => ({
								...prev,
								paidAt: event.target.value,
							}))
						}
						className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
					/>
					<textarea
						value={expenseForm.notes}
						onChange={(event) =>
							setExpenseForm((prev) => ({ ...prev, notes: event.target.value }))
						}
						placeholder="Notes"
						className="h-20 rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
					/>
					<div className="flex gap-2">
						<input
							value={expenseForm.receiptPath}
							onChange={(event) =>
								setExpenseForm((prev) => ({
									...prev,
									receiptPath: event.target.value,
								}))
							}
							placeholder="Receipt image path (optional)"
							className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
						/>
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
							className="rounded-md border border-[#2a2a35] px-3 py-2 text-xs"
						>
							Choose
						</button>
					</div>
					<button
						type="button"
						onClick={submitExpenseForm}
						className="rounded-md bg-[#6366f1] px-3 py-2 text-sm font-medium text-white"
					>
						Save Expense
					</button>
				</div>
			</Modal>

			<Modal
				title={editingInvoiceId ? "Edit Invoice" : "Create Invoice"}
				open={isInvoiceModalOpen}
				onClose={closeInvoiceModal}
			>
				<div className="grid grid-cols-1 gap-2 md:grid-cols-2">
					<select
						value={invoiceForm.customerId}
						onChange={(event) =>
							setInvoiceForm((prev) => ({
								...prev,
								customerId: event.target.value,
							}))
						}
						className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
					>
						<option value="">Customer (optional if linked)</option>
						{customers.rows.map((customer) => (
							<option key={customer.id} value={customer.id}>
								{customer.name}
							</option>
						))}
					</select>
					<select
						value={invoiceForm.repairJobId}
						onChange={(event) =>
							setInvoiceForm((prev) => ({
								...prev,
								repairJobId: event.target.value,
							}))
						}
						disabled={Boolean(editingInvoiceId)}
						className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
					>
						<option value="">Repair (optional)</option>
						{repairs.rows.map((repair) => (
							<option key={repair.id} value={repair.id}>
								{repair.ticketNumber}
							</option>
						))}
					</select>
					<select
						value={invoiceForm.saleId}
						onChange={(event) =>
							setInvoiceForm((prev) => ({
								...prev,
								saleId: event.target.value,
							}))
						}
						disabled={Boolean(editingInvoiceId)}
						className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
					>
						<option value="">Sale (optional)</option>
						{sales.rows.map((sale: any) => (
							<option key={sale.id} value={sale.id}>
								{sale.saleNumber}
							</option>
						))}
					</select>
					<input
						type="number"
						step="0.01"
						value={invoiceForm.taxRate}
						onChange={(event) =>
							setInvoiceForm((prev) => ({
								...prev,
								taxRate: event.target.value,
							}))
						}
						placeholder="Tax rate %"
						className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
					/>
					<input
						type="number"
						step="0.01"
						value={invoiceForm.discountAmount}
						onChange={(event) =>
							setInvoiceForm((prev) => ({
								...prev,
								discountAmount: event.target.value,
							}))
						}
						placeholder="Discount"
						className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
					/>
					<input
						type="number"
						step="0.01"
						value={invoiceForm.amountPaid}
						onChange={(event) =>
							setInvoiceForm((prev) => ({
								...prev,
								amountPaid: event.target.value,
							}))
						}
						placeholder="Amount paid"
						className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
					/>
					<input
						type="datetime-local"
						value={invoiceForm.dueDate}
						onChange={(event) =>
							setInvoiceForm((prev) => ({
								...prev,
								dueDate: event.target.value,
							}))
						}
						className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
					/>
					<textarea
						value={invoiceForm.notes}
						onChange={(event) =>
							setInvoiceForm((prev) => ({ ...prev, notes: event.target.value }))
						}
						placeholder="Notes"
						className="md:col-span-2 h-20 rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
					/>
					<button
						type="button"
						onClick={submitInvoiceForm}
						className="md:col-span-2 rounded-md bg-[#6366f1] px-3 py-2 text-sm font-medium text-white"
					>
						{editingInvoiceId ? "Update Invoice" : "Create Invoice"}
					</button>
				</div>
			</Modal>

			<Modal
				title="Add Technician"
				open={isTechnicianModalOpen}
				onClose={() => setIsTechnicianModalOpen(false)}
			>
				<div className="grid grid-cols-1 gap-2">
					<input
						value={technicianForm.name}
						onChange={(event) =>
							setTechnicianForm((prev) => ({
								...prev,
								name: event.target.value,
							}))
						}
						placeholder="Name"
						className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
					/>
					<input
						value={technicianForm.phone}
						onChange={(event) =>
							setTechnicianForm((prev) => ({
								...prev,
								phone: event.target.value,
							}))
						}
						placeholder="Phone"
						className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
					/>
					<input
						value={technicianForm.specialty}
						onChange={(event) =>
							setTechnicianForm((prev) => ({
								...prev,
								specialty: event.target.value,
							}))
						}
						placeholder="Specialty"
						className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
					/>
					<button
						type="button"
						onClick={createTechnician}
						className="rounded-md bg-[#6366f1] px-3 py-2 text-sm font-medium text-white"
					>
						Create
					</button>
				</div>
			</Modal>

			<Modal
				title={t("add.supplier")}
				open={isSupplierModalOpen}
				onClose={() => setIsSupplierModalOpen(false)}
				t={t}
			>
				<div className="grid grid-cols-1 gap-2">
					<input
						value={supplierForm.name}
						onChange={(event) =>
							setSupplierForm((prev) => ({ ...prev, name: event.target.value }))
						}
						placeholder="Name"
						className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
					/>
					<input
						value={supplierForm.contactPerson}
						onChange={(event) =>
							setSupplierForm((prev) => ({
								...prev,
								contactPerson: event.target.value,
							}))
						}
						placeholder="Contact person"
						className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
					/>
					<input
						value={supplierForm.phone}
						onChange={(event) =>
							setSupplierForm((prev) => ({
								...prev,
								phone: event.target.value,
							}))
						}
						placeholder="Phone"
						className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
					/>
					<input
						value={supplierForm.email}
						onChange={(event) =>
							setSupplierForm((prev) => ({
								...prev,
								email: event.target.value,
							}))
						}
						placeholder="Email"
						className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
					/>
					<textarea
						value={supplierForm.address}
						onChange={(event) =>
							setSupplierForm((prev) => ({
								...prev,
								address: event.target.value,
							}))
						}
						placeholder="Address"
						className="h-16 rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
					/>
					<button
						type="button"
						onClick={createSupplier}
						className="rounded-md bg-[#6366f1] px-3 py-2 text-sm font-medium text-white"
					>
						Create
					</button>
				</div>
			</Modal>

			<Modal
				title="First Launch Setup"
				open={isSetupWizardOpen}
				onClose={() => {}}
			>
				<div className="space-y-2 text-sm">
					<p className="text-[#9ca3af]">
						Set your shop information to finish first-time setup.
					</p>
					<input
						value={settingsForm.shopName}
						onChange={(event) =>
							setSettingsForm((prev) => ({
								...prev,
								shopName: event.target.value,
							}))
						}
						placeholder="Shop name"
						className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2"
					/>
					<input
						value={settingsForm.phone}
						onChange={(event) =>
							setSettingsForm((prev) => ({
								...prev,
								phone: event.target.value,
							}))
						}
						placeholder="Phone"
						className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2"
					/>
					<input
						value={settingsForm.address}
						onChange={(event) =>
							setSettingsForm((prev) => ({
								...prev,
								address: event.target.value,
							}))
						}
						placeholder="Address"
						className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2"
					/>
					<input
						value={settingsForm.email}
						onChange={(event) =>
							setSettingsForm((prev) => ({
								...prev,
								email: event.target.value,
							}))
						}
						placeholder="Email"
						className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2"
					/>
					<input
						type="number"
						value={settingsForm.defaultTaxRate}
						onChange={(event) =>
							setSettingsForm((prev) => ({
								...prev,
								defaultTaxRate: event.target.value,
							}))
						}
						placeholder="Default tax rate %"
						className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2"
					/>
					<button
						type="button"
						onClick={completeSetupWizard}
						className="rounded-md bg-[#6366f1] px-3 py-2 text-white"
					>
						Finish Setup
					</button>
				</div>
			</Modal>
		</>
	);
}

export default memo(AppGlobalModals);
