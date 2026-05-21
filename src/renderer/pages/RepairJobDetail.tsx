import {
	ArrowLeft,
	ArrowRight,
	CalendarCheck,
	CheckCircle2,
	ChevronLeft,
	ChevronRight,
	CreditCard,
	FileText,
	ImageUp,
	Pencil,
	Plus,
	Printer,
	Save,
	Trash2,
	Undo2,
	UserRound,
	Wrench,
} from "lucide-react";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useShallow } from "zustand/react/shallow";
import { cn, RepairPrio, RepairStatus } from "../../lib/utils";
import type { RepairServiceCatalogItem } from "../../types/database";
import ComboBox from "../components/ComboBox";
import Modal from "../components/Modal";
import { useLang } from "../hooks/useLang";
import { useAppActionsStore } from "../stores/appActionsStore";
import { useCustomerStore } from "../stores/customerStore";
import { useFormsStore } from "../stores/formsStore";
import { useInventoryStore } from "../stores/inventoryStore";
import { useOperationsStore } from "../stores/operationsStore";
import { useRepairStore } from "../stores/repairStore";
import { toFileImageSrc } from "../utils/fileImageSrc";

const statusTone = (status: string) => {
	switch (status) {
		case "RECEIVED":
			return "border-sky-300 bg-sky-50 text-sky-700 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-200";
		case "DIAGNOSING":
		case "IN_REPAIR":
			return "border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-200";
		case "WAITING_PARTS":
			return "border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200";
		case "READY":
			return "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200";
		case "DELIVERED":
			return "border-teal-300 bg-teal-50 text-teal-700 dark:border-teal-500/30 dark:bg-teal-500/10 dark:text-teal-200";
		case "CANCELLED":
			return "border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200";
		default:
			return "border-slate-300 bg-slate-50 text-slate-700 dark:border-slate-500/30 dark:bg-slate-500/10 dark:text-slate-200";
	}
};

function RepairJobDetailPage() {
	const { t, uiLanguage } = useLang();
	const isArabic = uiLanguage === "ar";
	const navigate = useNavigate();
	const labels = {
		back: isArabic ? "رجوع" : "Back",
		saveWork: isArabic ? "حفظ العمل" : "Save work",
		status: isArabic ? "تغيير الحالة" : "Change status",
		customerData: isArabic ? "بيانات العميل" : "Customer",
		deviceData: isArabic ? "بيانات الجهاز" : "Device",
		issue: isArabic ? "وصف العطل" : "Issue",
		diagnosis: isArabic ? "التشخيص الفني" : "Diagnosis",
		notes: isArabic ? "الملاحظات" : "Notes",
		timeline: isArabic ? "سجل الحركة" : "Timeline",
		attachments: isArabic ? "صور الصيانة" : "Photos",
		payments: isArabic ? "المدفوعات" : "Payments",
		addPayment: isArabic ? "إضافة دفعة" : "Add payment",
		noInvoice: isArabic ? "لا توجد فاتورة مرتبطة" : "No linked invoice",
		total: isArabic ? "الإجمالي" : "Total",
		paid: isArabic ? "المدفوع" : "Paid",
		due: isArabic ? "المتبقي" : "Due",
		serial: isArabic ? "IMEI / Serial" : "IMEI / Serial",
		accessories: isArabic ? "الملحقات" : "Accessories",
		condition: isArabic ? "حالة الاستلام" : "Intake condition",
		noParts: isArabic ? "لا توجد قطع مستخدمة" : "No parts used",
		cost: isArabic ? "التكلفة" : "Cost",
		sale: isArabic ? "البيع" : "Sale",
		profit: isArabic ? "الربح" : "Profit",
		returnPart: isArabic ? "مرتجع" : "Return",
		labor: isArabic ? "مصنعية" : "Labor",
		services: isArabic ? "خدمات الصيانة" : "Repair services",
		addService: isArabic ? "إضافة خدمة" : "Add service",
		serviceCatalog: isArabic ? "كتالوج الخدمات" : "Service catalog",
		manageServices: isArabic ? "إدارة الخدمات" : "Manage services",
		customService: isArabic
			? "خدمة مخصصة لهذا الطلب"
			: "Custom service for this repair",
		saveToCatalog: isArabic ? "حفظ في الكتالوج" : "Save to catalog",
		serviceAlreadyAdded: isArabic
			? "هذه الخدمة مضافة بالفعل، هل تريد إضافتها مرة أخرى؟"
			: "This service is already added. Add it again?",
		serviceAfterPaymentWarning: isArabic
			? "تم دفع مبلغ بالفعل على هذه الصيانة. إضافة خدمة جديدة ستزيد إجمالي الفاتورة والمتبقي على العميل، وسيتم إعادة حساب الأرباح."
			: "A payment has already been recorded for this repair. Adding a new service will increase the invoice total and customer balance, and profits will be recalculated.",
		serviceName: isArabic ? "اسم الخدمة" : "Service name",
		servicePrice: isArabic ? "السعر" : "Price",
		serviceInternalCost: isArabic ? "التكلفة الداخلية" : "Internal cost",
		serviceQuantity: isArabic ? "الكمية" : "Qty",
		noServices: isArabic ? "لا توجد خدمات إضافية" : "No extra services",
		createInvoice: isArabic ? "إنشاء فاتورة" : "Create invoice",
		viewInvoice: isArabic ? "عرض الفاتورة" : "View invoice",
		paidAt: isArabic ? "آخر سداد" : "Last payment",
		noTimeline: isArabic ? "لا توجد حركة بعد" : "No activity yet",
		noPhotos: isArabic ? "لا توجد صور مرفوعة" : "No photos uploaded",
		whatsapp: isArabic ? "واتساب" : "WhatsApp",
		refund: isArabic ? "مرتجع" : "Refund",
		returnRepair: isArabic ? "مرتجع" : "Return",
		returnRepairConfirm: isArabic
			? "سيتم تنفيذ مرتجع طلب الصيانة. إذا كانت الفاتورة مدفوعة سيتم إنشاء استرجاع، وإذا كانت مدفوعة جزئيًا سيتم استرجاع المدفوع وإلغاء المتبقي، وإذا كانت غير مدفوعة سيتم إلغاء الفاتورة فقط. سيتم إرجاع قطع الغيار المستخدمة للمخزون إذا كانت خُصمت. هل تريد المتابعة؟"
			: "This will return the repair. Paid invoices will create a refund, partially paid invoices will refund the paid amount and cancel the remaining balance, and unpaid invoices will be voided only. Used parts will be restored to inventory when applicable. Continue?",
		alreadyReturned: isArabic
			? "تم تنفيذ المرتجع لهذا الطلب بالفعل."
			: "This repair has already been returned.",
		selectedInventoryPart: isArabic
			? "القطعة المختارة من المخزون"
			: "Selected inventory part",
		availableQty: isArabic ? "المتاح" : "Available",
		inventoryCost: isArabic ? "تكلفة المخزون" : "Inventory cost",
		salePrice: isArabic ? "سعر البيع" : "Sale price",
		partPriceNote: isArabic
			? "تعديل سعر البيع هنا يؤثر على ربح هذه الصيانة فقط ولا يغير سعر المنتج في المخزون."
			: "Changing the sale price here affects this repair profit only and does not change the inventory item price.",
		insufficientStock: isArabic
			? "الكمية المطلوبة أكبر من المتاح في المخزون."
			: "Requested quantity is higher than available stock.",
	};

	const { setSelectedCustomerId } = useCustomerStore(
		useShallow((state) => ({
			setSelectedCustomerId: state.setSelectedCustomerId,
		})),
	);
	const { bootstrap, setSelectedInvoiceId, setSelectedInvoice } =
		useOperationsStore(
			useShallow((state) => ({
				bootstrap: state.bootstrap,
				setSelectedInvoiceId: state.setSelectedInvoiceId,
				setSelectedInvoice: state.setSelectedInvoice,
			})),
		);
	const whatsAppEnabled = Boolean(bootstrap?.settings?.whatsappEnabled);
	const {
		diagnosisDraft,
		setDiagnosisDraft,
		laborCostDraft,
		setLaborCostDraft,
		notesDraft,
		setNotesDraft,
		partForm,
		setPartForm,
		photoForm,
		setPhotoForm,
		isRevealingRepairPin,
	} = useFormsStore(
		useShallow((state) => ({
			diagnosisDraft: state.diagnosisDraft,
			setDiagnosisDraft: state.setDiagnosisDraft,
			laborCostDraft: state.laborCostDraft,
			setLaborCostDraft: state.setLaborCostDraft,
			notesDraft: state.notesDraft,
			setNotesDraft: state.setNotesDraft,
			partForm: state.partForm,
			setPartForm: state.setPartForm,
			photoForm: state.photoForm,
			setPhotoForm: state.setPhotoForm,
			isRevealingRepairPin: state.isRevealingRepairPin,
		})),
	);
	const { inventory } = useInventoryStore(
		useShallow((state) => ({ inventory: state.inventory })),
	);
	const { selectedRepair } = useRepairStore(
		useShallow((state) => ({ selectedRepair: state.selectedRepair })),
	);
	const {
		runTask,
		api,
		loadRepairDetail,
		loadRepairs,
		loadInvoices,
		loadReports,
		refreshBootstrap,
		openEditRepairModal,
		openCreateInvoiceModal,
		setPage,
		safeDateLabel,
		money,
		toNumber,
		loadInventory,
		refreshLowStock,
		toggleSelectedRepairPinVisibility,
		getDeliveryRemainingClass,
		getDeliveryRemainingLabel,
		getRepairDurationClass,
		getRepairDurationLabel,
		currentUser,
		addToast,
	} = useAppActionsStore(
		useShallow((state) => ({
			runTask: state.actions.runTask,
			api: state.actions.api,
			loadRepairDetail: state.actions.loadRepairDetail,
			loadRepairs: state.actions.loadRepairs,
			loadInvoices: state.actions.loadInvoices,
			loadReports: state.actions.loadReports,
			refreshBootstrap: state.actions.refreshBootstrap,
			openEditRepairModal: state.actions.openEditRepairModal,
			openCreateInvoiceModal: state.actions.openCreateInvoiceModal,
			setPage: state.actions.setPage,
			safeDateLabel: state.actions.safeDateLabel,
			money: state.actions.money,
			toNumber: state.actions.toNumber,
			loadInventory: state.actions.loadInventory,
			refreshLowStock: state.actions.refreshLowStock,
			toggleSelectedRepairPinVisibility:
				state.actions.toggleSelectedRepairPinVisibility,
			getDeliveryRemainingClass: state.actions.getDeliveryRemainingClass,
			getDeliveryRemainingLabel: state.actions.getDeliveryRemainingLabel,
			getRepairDurationClass: state.actions.getRepairDurationClass,
			getRepairDurationLabel: state.actions.getRepairDurationLabel,
			currentUser: state.actions.currentUser,
			addToast: state.actions.addToast,
		})),
	);

	const [activePhotoIndex, setActivePhotoIndex] = useState<number | null>(null);
	const [isRefundPinModalOpen, setIsRefundPinModalOpen] = useState(false);
	const [refundPinValue, setRefundPinValue] = useState("");
	const [refundPinError, setRefundPinError] = useState("");
	const [isRepairRefundModalOpen, setIsRepairRefundModalOpen] = useState(false);
	const [repairRefundAmountDraft, setRepairRefundAmountDraft] = useState("");
	const [repairRefundReasonDraft, setRepairRefundReasonDraft] = useState("");
	const [isWhatsAppModalOpen, setIsWhatsAppModalOpen] = useState(false);
	const [whatsAppMessageDraft, setWhatsAppMessageDraft] = useState("");
	const [paymentDraft, setPaymentDraft] = useState("");
	const [serviceCatalog, setServiceCatalog] = useState<
		RepairServiceCatalogItem[]
	>([]);
	const [serviceCatalogValue, setServiceCatalogValue] = useState("");
	const [saveServiceToCatalog, setSaveServiceToCatalog] = useState(false);
	const [isServiceModalOpen, setIsServiceModalOpen] = useState(false);
	const [isServiceCatalogModalOpen, setIsServiceCatalogModalOpen] =
		useState(false);
	const [editingServiceId, setEditingServiceId] = useState<number | null>(null);
	const [serviceDraft, setServiceDraft] = useState({
		serviceCatalogId: null as number | null,
		name: "",
		unitPrice: "",
		internalCost: "0",
		quantity: "1",
		notes: "",
	});
	const [catalogDraft, setCatalogDraft] = useState({
		id: null as number | null,
		name: "",
		defaultPrice: "",
		defaultInternalCost: "0",
		description: "",
		sortOrder: "0",
		isActive: true,
	});

	const refundPinResolverRef = useRef<
		((value: string | "cancelled") => void) | null
	>(null);

	const photoItems = useMemo(
		() =>
			(selectedRepair?.photos || []).map((photo: any) => ({
				...photo,
				src: toFileImageSrc(photo.filePath),
			})),
		[selectedRepair?.photos],
	);
	const photoCount = photoItems.length;
	const activePhoto =
		activePhotoIndex !== null &&
		activePhotoIndex >= 0 &&
		activePhotoIndex < photoCount
			? photoItems[activePhotoIndex]
			: null;

	useEffect(() => {
		if (photoCount < 1) {
			setActivePhotoIndex(null);
			return;
		}
		setActivePhotoIndex((currentIndex) => {
			if (currentIndex === null) return currentIndex;
			return currentIndex > photoCount - 1 ? photoCount - 1 : currentIndex;
		});
	}, [photoCount]);

	const loadServiceCatalog = async (includeInactive = false) => {
		const rows = await api.repairs.listServiceCatalog({ includeInactive });
		setServiceCatalog(rows || []);
	};

	useEffect(() => {
		void loadServiceCatalog(true);
	}, [api]);

	useEffect(() => {
		if (activePhotoIndex === null || photoCount < 1) return;
		const handleKeyDown = (event: KeyboardEvent) => {
			if (event.key === "Escape") {
				setActivePhotoIndex(null);
				return;
			}
			if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
				event.preventDefault();
				setActivePhotoIndex((currentIndex) => {
					if (currentIndex === null) return currentIndex;
					const delta = event.key === "ArrowLeft" ? -1 : 1;
					const next = currentIndex + delta;
					if (next < 0) return photoCount - 1;
					if (next > photoCount - 1) return 0;
					return next;
				});
			}
		};
		window.addEventListener("keydown", handleKeyDown);
		return () => window.removeEventListener("keydown", handleKeyDown);
	}, [activePhotoIndex, photoCount]);

	if (!selectedRepair) {
		return (
			<div className="rounded-md border border-slate-200 bg-white p-6 text-base text-slate-500 dark:border-[#2a2a35] dark:bg-[#17171c] dark:text-slate-400">
				{t("repairDetail.selectRepairFromQueue")}
			</div>
		);
	}

	if (!bootstrap) {
		return null;
	}

	const repairStatusOptions = bootstrap.enums.repairStatus;
	const canIssueRefund =
		currentUser?.role === "ADMIN" || currentUser?.role === "CASHIER";
	const partsCost = (selectedRepair.parts || []).reduce(
		(sum: number, part: any) =>
			sum + toNumber(part.unitCost, 0) * toNumber(part.quantity, 0),
		0,
	);
	const servicesTotal = (selectedRepair.services || []).reduce(
		(sum: number, service: any) =>
			sum + toNumber(service.unitPrice, 0) * toNumber(service.quantity, 1),
		0,
	);
	const servicesCost = (selectedRepair.services || []).reduce(
		(sum: number, service: any) =>
			sum + toNumber(service.internalCost, 0) * toNumber(service.quantity, 1),
		0,
	);
	const laborCost = Math.max(0, toNumber(selectedRepair.laborCost, 0));
	const invoiceTotal = Math.max(
		0,
		toNumber(
			selectedRepair.invoice?.total,
			partsCost + servicesTotal + laborCost,
		),
	);
	const hasRepairPayment =
		Math.max(
			0,
			toNumber(
				selectedRepair.invoice?.amountPaid,
				toNumber(selectedRepair.deposit, 0),
			),
		) > 0.0001;
	const canAddServices = !["DELIVERED", "CANCELLED"].includes(
		selectedRepair.status,
	);
	const canEditServices = canAddServices && !hasRepairPayment;
	const paidAmount = Math.max(
		0,
		toNumber(
			selectedRepair.invoice?.amountPaid,
			toNumber(selectedRepair.deposit, 0),
		),
	);
	const dueAmount = Math.max(
		0,
		toNumber(selectedRepair.invoice?.amountDue, invoiceTotal - paidAmount),
	);
	const inventoryOptions = inventory.rows.map((item: any) => ({
		value: `${item.id}`,
		label: `${item.name} (${item.quantity})`,
		searchText: `${item.name} ${item.sku || ""} ${item.barcode || ""} ${item.brand || ""} ${item.model || ""}`,
		disabled: item.quantity <= 0,
	}));
	const selectedInventoryItem = inventory.rows.find(
		(item: any) => `${item.id}` === `${partForm.inventoryItemId || ""}`,
	);
	const requestedPartQty = Math.max(0, toNumber(partForm.qty, 0));
	const hasInsufficientSelectedStock =
		Boolean(selectedInventoryItem) &&
		requestedPartQty > toNumber(selectedInventoryItem?.quantity, 0);
	const handleInventoryPartChange = (value: string) => {
		const item = inventory.rows.find(
			(candidate: any) => `${candidate.id}` === `${value}`,
		);
		setPartForm((prev: any) => ({
			...prev,
			inventoryItemId: value,
			manualPartName: item ? item.name : "",
			unitCost: item ? `${toNumber(item.sellPrice, 0)}` : "",
		}));
	};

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
		let shouldRequirePin = true;
		try {
			const appConfig = await api.appConfig.get();
			shouldRequirePin = Boolean(
				appConfig?.refundPinConfirmationEnabled ?? true,
			);
		} catch {
			shouldRequirePin = true;
		}
		if (!shouldRequirePin) return null;
		const pinInput = await requestRefundPinInput();
		if (pinInput === "cancelled") return "cancelled" as const;
		return pinInput.trim();
	};

	const saveWork = () =>
		void runTask(async () => {
			await api.repairs.update(selectedRepair.id, {
				diagnosis: diagnosisDraft,
				laborCost: Number(laborCostDraft),
				internalNotes: notesDraft,
			});
			await Promise.all([
				loadRepairDetail(selectedRepair.id),
				loadRepairs(),
				refreshBootstrap(),
			]);
		}, t("repairDetail.diagnosisUpdated"));

	const resetServiceDraft = () =>
		setServiceDraft({
			serviceCatalogId: null,
			name: "",
			unitPrice: "",
			internalCost: "0",
			quantity: "1",
			notes: "",
		});

	const serviceCatalogOptions = serviceCatalog
		.filter((item) => item.isActive)
		.map((item) => ({
			value: `${item.id}`,
			label: `${item.name} - ${money(item.defaultPrice)}`,
			searchText: `${item.name} ${item.description || ""}`,
		}));

	const applyCatalogService = (catalogIdValue: string) => {
		setServiceCatalogValue(catalogIdValue);
		const catalogItem = serviceCatalog.find(
			(item) => `${item.id}` === `${catalogIdValue}`,
		);
		if (!catalogItem) {
			setServiceDraft((draft) => ({
				...draft,
				serviceCatalogId: null,
				name: catalogIdValue,
			}));
			return;
		}
		setServiceDraft((draft) => ({
			...draft,
			serviceCatalogId: catalogItem.id,
			name: catalogItem.name,
			unitPrice: `${catalogItem.defaultPrice ?? ""}`,
			internalCost: `${catalogItem.defaultInternalCost ?? 0}`,
			notes: catalogItem.description || draft.notes || "",
		}));
	};

	const openServiceModal = (service: any = null) => {
		if (service) {
			setEditingServiceId(service.id);
			setServiceCatalogValue(
				service.serviceCatalogId ? `${service.serviceCatalogId}` : "",
			);
			setSaveServiceToCatalog(false);
			setServiceDraft({
				serviceCatalogId: service.serviceCatalogId || null,
				name: service.name || "",
				unitPrice: `${service.unitPrice ?? ""}`,
				internalCost: `${service.internalCost ?? 0}`,
				quantity: `${service.quantity ?? 1}`,
				notes: service.notes || "",
			});
		} else {
			setEditingServiceId(null);
			setServiceCatalogValue("");
			setSaveServiceToCatalog(false);
			resetServiceDraft();
		}
		setIsServiceModalOpen(true);
	};

	const resetCatalogDraft = () =>
		setCatalogDraft({
			id: null,
			name: "",
			defaultPrice: "",
			defaultInternalCost: "0",
			description: "",
			sortOrder: "0",
			isActive: true,
		});

	const editCatalogItem = (item: RepairServiceCatalogItem) =>
		setCatalogDraft({
			id: item.id,
			name: item.name,
			defaultPrice: `${item.defaultPrice ?? ""}`,
			defaultInternalCost: `${item.defaultInternalCost ?? 0}`,
			description: item.description || "",
			sortOrder: `${item.sortOrder ?? 0}`,
			isActive: Boolean(item.isActive),
		});

	const saveCatalogItem = () =>
		void runTask(async () => {
			const payload = {
				name: catalogDraft.name,
				defaultPrice: Number(catalogDraft.defaultPrice),
				defaultInternalCost: Number(catalogDraft.defaultInternalCost || 0),
				description: catalogDraft.description,
				sortOrder: Number(catalogDraft.sortOrder || 0),
				isActive: catalogDraft.isActive,
			};
			if (catalogDraft.id) {
				await api.repairs.updateServiceCatalogItem(catalogDraft.id, payload);
			} else {
				await api.repairs.createServiceCatalogItem(payload);
			}
			resetCatalogDraft();
			await loadServiceCatalog(true);
		}, labels.serviceCatalog);

	const saveService = () =>
		void runTask(
			async () => {
				let serviceCatalogId = serviceDraft.serviceCatalogId;
				if (!editingServiceId && saveServiceToCatalog && !serviceCatalogId) {
					const catalogItem = await api.repairs.createServiceCatalogItem({
						name: serviceDraft.name,
						defaultPrice: Number(serviceDraft.unitPrice),
						defaultInternalCost: Number(serviceDraft.internalCost || 0),
						description: serviceDraft.notes,
						isActive: true,
					});
					serviceCatalogId = catalogItem.id;
					await loadServiceCatalog(true);
				}
				if (
					!editingServiceId &&
					hasRepairPayment &&
					!window.confirm(labels.serviceAfterPaymentWarning)
				) {
					return;
				}
				if (
					!editingServiceId &&
					serviceDraft.name.trim() &&
					(selectedRepair.services || []).some(
						(service: any) =>
							service.name?.trim().toLowerCase() ===
							serviceDraft.name.trim().toLowerCase(),
					) &&
					!window.confirm(labels.serviceAlreadyAdded)
				) {
					return;
				}
				const payload = {
					serviceCatalogId,
					name: serviceDraft.name,
					unitPrice: Number(serviceDraft.unitPrice),
					internalCost: Number(serviceDraft.internalCost || 0),
					quantity: Number(serviceDraft.quantity || 1),
					notes: serviceDraft.notes,
				};
				if (editingServiceId) {
					await api.repairs.updateService(editingServiceId, payload);
				} else {
					await api.repairs.addService(selectedRepair.id, payload);
				}
				resetServiceDraft();
				setEditingServiceId(null);
				setIsServiceModalOpen(false);
				await Promise.all([
					loadRepairDetail(selectedRepair.id),
					loadRepairs(),
					loadInvoices(),
					loadReports(),
					refreshBootstrap(),
				]);
			},
			editingServiceId
				? isArabic
					? "تعديل خدمة"
					: "Update service"
				: labels.addService,
		);

	const deleteService = (serviceId: number) =>
		void runTask(
			async () => {
				await api.repairs.deleteService(serviceId);
				await Promise.all([
					loadRepairDetail(selectedRepair.id),
					loadRepairs(),
					loadInvoices(),
					loadReports(),
					refreshBootstrap(),
				]);
			},
			isArabic ? "تم حذف الخدمة" : "Service removed",
		);

	const markDelivered = () =>
		void runTask(async () => {
			await api.repairs.updateStatus(selectedRepair.id, "DELIVERED");
			await Promise.all([
				loadRepairDetail(selectedRepair.id),
				loadRepairs(),
				loadInvoices(),
				refreshBootstrap(),
				loadReports(),
			]);
		}, t("repairDetail.markedAsDelivered"));

	const returnRepair = () =>
		void runTask(async () => {
			if (selectedRepair.status === "CANCELLED") {
				addToast("error", labels.alreadyReturned);
				return;
			}
			if (!window.confirm(labels.returnRepairConfirm)) {
				return;
			}
			await api.repairs.updateStatus(
				selectedRepair.id,
				"CANCELLED",
				isArabic ? "مرتجع صيانة" : "Repair returned",
			);
			await Promise.all([
				loadRepairDetail(selectedRepair.id),
				loadRepairs(),
				loadInvoices(),
				loadInventory(500),
				refreshLowStock(),
				refreshBootstrap(),
				loadReports(),
			]);
		}, labels.returnRepair);

	const createInvoice = () => {
		if (selectedRepair.invoice) {
			addToast("error", t("validation.invoiceAlreadyCreatedForRepair"));
			return;
		}
		openCreateInvoiceModal({
			customerId: `${selectedRepair.customerId}`,
			repairJobId: `${selectedRepair.id}`,
			subtotal: `${invoiceTotal || toNumber(selectedRepair.estimatedCost, 0)}`,
			amountPaid: `${paidAmount}`,
			status: dueAmount <= 0 ? "PAID" : paidAmount > 0 ? "PARTIAL" : "SENT",
		});
	};

	const viewInvoice = () => {
		if (!selectedRepair.invoice) {
			return;
		}
		setSelectedInvoiceId(selectedRepair.invoice.id);
		setSelectedInvoice(null);
		setPage("invoices");
		navigate("/invoices");
	};

	const addPayment = () => {
		if (!selectedRepair.invoice) {
			createInvoice();
			return;
		}
		const invoice = selectedRepair.invoice;
		const amount = Number.parseFloat(paymentDraft);
		if (!Number.isFinite(amount) || amount <= 0) {
			addToast("error", isArabic ? "أدخل مبلغ صحيح." : "Enter a valid amount.");
			return;
		}
		const nextPaid = Math.min(invoiceTotal, paidAmount + amount);
		void runTask(
			async () => {
				await api.invoices.update(invoice.id, {
					customerId: invoice.customerId,
					repairJobId: selectedRepair.id,
					saleId: invoice.saleId || null,
					subtotal: invoice.subtotal,
					taxRate: invoice.taxRate,
					discountAmount: invoice.discountAmount,
					amountPaid: nextPaid,
					dueDate: invoice.dueDate || null,
					notes: invoice.notes || "",
					status: nextPaid >= invoiceTotal ? "PAID" : "PARTIAL",
				});
				setPaymentDraft("");
				await Promise.all([
					loadRepairDetail(selectedRepair.id),
					loadRepairs(),
					loadInvoices(),
					refreshBootstrap(),
					loadReports(),
				]);
			},
			isArabic ? "تم تسجيل الدفعة" : "Payment recorded",
		);
	};

	const handleOpenWhatsAppModal = () => {
		setWhatsAppMessageDraft(
			`Hello ${selectedRepair.customer?.name || "customer"}, update for ticket ${selectedRepair.ticketNumber}: your device status is ${selectedRepair.status}.`,
		);
		setIsWhatsAppModalOpen(true);
	};
	const handleSendWhatsApp = () => {
		if (!whatsAppMessageDraft.trim()) return;
		setIsWhatsAppModalOpen(false);
		void runTask(
			() =>
				api.whatsapp.sendCustomerMessage({
					customerId: selectedRepair.customerId,
					repairJobId: selectedRepair.id,
					message: whatsAppMessageDraft.trim(),
				}),
			"WhatsApp message sent",
		);
	};

	const closeRepairRefundModal = () => {
		setIsRepairRefundModalOpen(false);
		setRepairRefundAmountDraft("");
		setRepairRefundReasonDraft("");
	};
	const handleOpenRepairRefundModal = () => {
		if (!canIssueRefund) return;
		const repairInvoice = selectedRepair.invoice;
		if (!repairInvoice) {
			addToast("error", t("repairDetail.noInvoiceLinkedForRefund"));
			return;
		}
		if (repairInvoice.status === "VOID") {
			addToast("error", t("invoices.cannotRefundVoidInvoice"));
			return;
		}
		const maxRefundAmount = Math.max(0, toNumber(repairInvoice.amountPaid, 0));
		if (maxRefundAmount <= 0) {
			addToast("error", t("invoices.noPaidAmountToRefund"));
			return;
		}
		setRepairRefundAmountDraft(maxRefundAmount.toFixed(2));
		setRepairRefundReasonDraft("");
		setIsRepairRefundModalOpen(true);
	};
	const handleConfirmRepairRefund = () => {
		const repairInvoice = selectedRepair.invoice;
		if (!repairInvoice) {
			addToast("error", t("repairDetail.noInvoiceLinkedForRefund"));
			closeRepairRefundModal();
			return;
		}
		const maxRefundAmount = Math.max(0, toNumber(repairInvoice.amountPaid, 0));
		const refundAmount = Number.parseFloat(repairRefundAmountDraft);
		if (!Number.isFinite(refundAmount) || refundAmount <= 0) {
			addToast("error", t("invoices.refundAmountInvalid"));
			return;
		}
		if (refundAmount > maxRefundAmount + 0.0001) {
			addToast("error", t("invoices.refundAmountExceedsPaid"));
			return;
		}
		const refundReason = repairRefundReasonDraft.trim();
		closeRepairRefundModal();
		void runTask(async () => {
			await new Promise((resolve) => window.setTimeout(resolve, 0));
			const pin = await requestRefundPinIfRequired();
			if (pin === "cancelled") return { cancelled: true } as const;
			await api.repairs.refund(
				selectedRepair.id,
				refundAmount,
				refundReason || null,
				pin,
			);
			await Promise.all([
				loadRepairDetail(selectedRepair.id),
				loadRepairs(),
				loadInvoices(),
				refreshBootstrap(),
				loadReports(),
			]);
		}, t("invoices.repairRefunded"));
	};

	const handleReturnRepairPart = (part: any) => {
		if (!selectedRepair.invoice) {
			addToast("error", t("repairDetail.noInvoiceLinkedForRefund"));
			return;
		}
		if (selectedRepair.invoice.status === "VOID") {
			addToast("error", t("invoices.cannotRefundVoidInvoice"));
			return;
		}
		const maxQuantity = Math.max(0, Math.round(toNumber(part.quantity, 0)));
		const rawQuantity = window.prompt(
			isArabic
				? `كمية القطعة المرتجعة؟ الحد الأقصى ${maxQuantity}`
				: `Quantity to return? Max ${maxQuantity}`,
			"1",
		);
		if (rawQuantity === null) return;
		const quantity = Math.round(toNumber(rawQuantity, 0));
		if (quantity < 1 || quantity > maxQuantity) {
			addToast("error", t("invoices.refundAmountInvalid"));
			return;
		}
		const refundAmount = quantity * Math.max(0, toNumber(part.unitCost, 0));
		const partName =
			part.inventoryItem?.name || part.partName || t("repairDetail.part");
		void runTask(
			async () => {
				const pin = await requestRefundPinIfRequired();
				if (pin === "cancelled") return { cancelled: true } as const;
				await api.repairs.refund(
					selectedRepair.id,
					Math.min(
						refundAmount,
						Math.max(0, toNumber(selectedRepair.invoice?.amountPaid, 0)),
					),
					isArabic
						? `مرتجع قطعة صيانة: ${partName}`
						: `Repair part return: ${partName}`,
					pin,
					{ parts: [{ repairJobPartId: part.id, quantity }], laborAmount: 0 },
				);
				await Promise.all([
					loadRepairDetail(selectedRepair.id),
					loadRepairs(),
					loadInvoices(),
					loadInventory(500),
					refreshLowStock(),
					refreshBootstrap(),
					loadReports(),
				]);
			},
			isArabic ? "تم إرجاع قطعة الصيانة." : "Repair part returned.",
		);
	};

	return (
		<div
			className="animate-page space-y-3 text-slate-900 dark:text-slate-100"
			dir={isArabic ? "rtl" : "ltr"}
		>
			<div className="rounded-md border border-slate-200 bg-white p-2 shadow-sm dark:border-[#2a2a35] dark:bg-[#17171c]">
				<div className="flex flex-wrap items-center gap-2">
					<button
						type="button"
						onClick={() => {
							setPage("repairs");
							navigate("/repairs");
						}}
						className="inline-flex h-8 items-center gap-1 rounded border border-slate-200 px-2 text-base hover:bg-slate-50 dark:border-[#2a2a35] dark:hover:bg-[#23232a]"
					>
						{isArabic ? (
							<ArrowRight className="size-4" />
						) : (
							<ArrowLeft className="size-4" />
						)}
						{labels.back}
					</button>
					<div className="min-w-45">
						<div className="flex items-center gap-2">
							<span className="text-lg font-black text-main">
								{selectedRepair.ticketNumber}
							</span>
							<span
								className={cn(
									"rounded border px-2 py-1 text-base font-bold",
									statusTone(selectedRepair.status),
								)}
							>
								{RepairStatus(selectedRepair.status, t)}
							</span>
							<span className="rounded border border-slate-200 px-2 py-1 text-base dark:border-[#2a2a35]">
								{RepairPrio(selectedRepair.priority, t)}
							</span>
						</div>
						{/* <p className="truncate text-base text-slate-500 dark:text-slate-400">
							{selectedRepair.customer?.name || "-"} •{" "}
							{selectedRepair.customer?.phone || "-"}
						</p> */}
					</div>
					<select
						aria-label={labels.status}
						value={selectedRepair.status}
						onChange={(event) =>
							void runTask(async () => {
								await api.repairs.updateStatus(
									selectedRepair.id,
									event.target.value,
								);
								await Promise.all([
									loadRepairDetail(selectedRepair.id),
									loadRepairs(),
									loadInvoices(),
									refreshBootstrap(),
								]);
							}, t("repairDetail.repairStatusUpdated"))
						}
						className="rounded border border-slate-200 bg-white px-2 dark:border-[#2a2a35] dark:bg-[#0f0f10] text-md! py-0"
					>
						{repairStatusOptions.map((status: string) => (
							<option key={status} value={status}>
								{RepairStatus(status, t)}
							</option>
						))}
					</select>
					<div className="ms-auto flex flex-wrap items-center gap-1">
						<button
							type="button"
							onClick={saveWork}
							className="inline-flex h-8 items-center gap-1 rounded bg-main px-3 text-base font-bold text-white"
						>
							<Save className="size-4" />
							{labels.saveWork}
						</button>
						<button
							type="button"
							onClick={() => openEditRepairModal(selectedRepair)}
							className="inline-flex h-8 items-center gap-1 rounded border border-slate-200 px-2 text-base dark:border-[#2a2a35]"
						>
							<FileText className="size-4" />
							{t("repairDetail.editRepair")}
						</button>
						<button
							type="button"
							onClick={() =>
								void runTask(
									() =>
										api.repairs
											.generateTicketPdf(selectedRepair.id)
											.then(() => undefined),
									t("repairDetail.ticketGenerated"),
								)
							}
							className="inline-flex h-8 items-center gap-1 rounded border border-slate-200 px-2 text-base dark:border-[#2a2a35]"
						>
							<Printer className="size-4" />
							{t("repairDetail.printTicket")}
						</button>
						<button
							type="button"
							onClick={() =>
								void runTask(async () => {
									await api.repairs.updateStatus(selectedRepair.id, "READY");
									await loadRepairDetail(selectedRepair.id);
									await loadRepairs();
								}, t("repairDetail.markedAsReady"))
							}
							className="inline-flex h-8 items-center gap-1 rounded border border-emerald-200 px-2 text-base text-emerald-700 dark:border-emerald-500/30 dark:text-emerald-300"
						>
							<CheckCircle2 className="size-4" />
							{t("repairDetail.markReady")}
						</button>
						<button
							type="button"
							onClick={markDelivered}
							disabled={selectedRepair.status === "DELIVERED"}
							className="inline-flex h-8 items-center gap-1 rounded bg-emerald-600 px-3 text-base font-bold text-white disabled:opacity-50"
						>
							<CheckCircle2 className="size-4" />
							{t("repairDetail.markDelivered")}
						</button>
						<button
							type="button"
							onClick={returnRepair}
							disabled={selectedRepair.status === "CANCELLED"}
							className="inline-flex h-8 items-center gap-1 rounded border border-amber-300 bg-amber-50 px-3 text-base font-bold text-amber-800 disabled:opacity-50 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200"
						>
							<Undo2 className="size-4" />
							{labels.returnRepair}
						</button>
					</div>
				</div>
			</div>

			<div className="grid grid-cols-12 gap-3">
				<div className="col-span-12 space-y-3 xl:col-span-8">
					<div className="grid grid-cols-12 gap-3">
						<section className="col-span-12 rounded-md border border-slate-200 bg-white p-3 dark:border-[#2a2a35] dark:bg-[#17171c] lg:col-span-5">
							<header className="mb-2 flex items-center gap-2 text-base font-bold text-slate-500 dark:text-slate-400">
								<UserRound className="size-4 text-main" />
								{labels.customerData}
							</header>
							<div className="grid grid-cols-2 gap-2 text-base">
								<div>
									<p className="text-slate-500">{t("r.customer")}</p>
									<p className="font-bold">
										{selectedRepair.customer?.name || "-"}
									</p>
								</div>
								<div>
									<p className="text-slate-500">{t("common.phone")}</p>
									<p className="font-bold" dir="ltr">
										{selectedRepair.customer?.phone || "-"}
									</p>
								</div>
								<button
									type="button"
									onClick={() => {
										setSelectedCustomerId(selectedRepair.customerId);
										setPage("customers");
										navigate("/customers");
									}}
									className="col-span-2 h-7 rounded border border-slate-200 text-base hover:bg-slate-50 dark:border-[#2a2a35] dark:hover:bg-[#23232a]"
								>
									{t("repairDetail.openCustomer")}
								</button>
							</div>
						</section>

						<section className="col-span-12 rounded-md border border-slate-200 bg-white p-3 dark:border-[#2a2a35] dark:bg-[#17171c] lg:col-span-7">
							<header className="mb-2 flex items-center gap-2 text-base font-bold text-slate-500 dark:text-slate-400">
								<Wrench className="size-4 text-main" />
								{labels.deviceData}
							</header>
							<div className="grid grid-cols-4 gap-2 text-base">
								<div>
									<p className="text-slate-500">{t("r.device")}</p>
									<p className="font-bold">
										{selectedRepair.deviceBrand} {selectedRepair.deviceModel}
									</p>
								</div>
								<div>
									<p className="text-slate-500">{labels.serial}</p>
									<p className="font-bold">
										{selectedRepair.serialNumber || "-"}
									</p>
								</div>
								<div>
									<p className="text-slate-500">{t("repairDetail.color")}</p>
									<p className="font-bold">
										{selectedRepair.deviceColor || "-"}
									</p>
								</div>
								<div>
									<p className="text-slate-500">
										{t("repairDetail.pinPassword")}
									</p>
									<div className="flex items-center gap-1">
										<p className="font-bold">
											{selectedRepair.passwordPin
												? selectedRepair.passwordPin
												: selectedRepair.hasPasswordPin
													? "••••••"
													: "-"}
										</p>
										{selectedRepair.hasPasswordPin ? (
											<button
												type="button"
												onClick={toggleSelectedRepairPinVisibility}
												disabled={isRevealingRepairPin}
												className="rounded border border-slate-200 px-1 text-base disabled:opacity-50 dark:border-[#2a2a35]"
											>
												{selectedRepair.passwordPin
													? t("repairDetail.hidePinPassword")
													: t("repairDetail.showPinPassword")}
											</button>
										) : null}
									</div>
								</div>
								<div>
									<p className="text-slate-500">{t("repairDetail.received")}</p>
									<p className="font-bold">
										{safeDateLabel(selectedRepair.receivedAt)}
									</p>
								</div>
								<div>
									<p className="text-slate-500">{t("r.est.completion")}</p>
									<p className="font-bold">
										{safeDateLabel(selectedRepair.estimatedCompletionDate)}
									</p>
								</div>
								<div>
									<p className="text-slate-500">{t("repairDetail.daysLeft")}</p>
									<p className={getDeliveryRemainingClass(selectedRepair)}>
										{getDeliveryRemainingLabel(selectedRepair)}
									</p>
								</div>
								<div>
									<p className="text-slate-500">{t("repairDetail.inRepair")}</p>
									<p className={getRepairDurationClass(selectedRepair)}>
										{getRepairDurationLabel(selectedRepair)}
									</p>
								</div>
							</div>
						</section>
					</div>

					<div className="grid grid-cols-12 gap-3">
						<section className="col-span-12 rounded-md border border-slate-200 bg-white p-3 dark:border-[#2a2a35] dark:bg-[#17171c] lg:col-span-6">
							<header className="mb-2 text-base font-bold text-slate-500 dark:text-slate-400">
								{labels.issue}
							</header>
							<div className="h-24 overflow-auto rounded border border-slate-200 bg-slate-50 p-2 text-base leading-6 dark:border-[#2a2a35] dark:bg-[#0f0f10]">
								{selectedRepair.issueDescription || "-"}
							</div>
						</section>
						<section className="col-span-12 relative rounded-md border border-slate-200 bg-white p-3 dark:border-[#2a2a35] dark:bg-[#17171c] lg:col-span-6">
							<header className="mb-2 text-base font-bold text-slate-500 dark:text-slate-400">
								{labels.diagnosis}
							</header>
							<textarea
								aria-label={labels.diagnosis}
								value={diagnosisDraft}
								onChange={(event) => setDiagnosisDraft(event.target.value)}
								className="h-24 w-full resize-none rounded border border-slate-200 bg-slate-50 p-2 text-base outline-none focus:border-main dark:border-[#2a2a35] dark:bg-[#0f0f10]"
							/>
							<button
								type="button"
								onClick={saveWork}
								className="inline-flex absolute bottom-6.5 left-4.5 h-8 items-center gap-1 rounded bg-main px-3 text-base font-bold text-white"
							>
								<Save className="size-4" />
								{t("common.save")}
							</button>
						</section>
					</div>

					<section className="rounded-md border border-slate-200 bg-white p-3 dark:border-[#2a2a35] dark:bg-[#17171c]">
						<header className="mb-2 flex items-center justify-between text-base font-bold text-slate-500 dark:text-slate-400">
							<span>{labels.services}</span>
							<button
								type="button"
								disabled={!canAddServices}
								onClick={() => openServiceModal()}
								className="inline-flex h-7 items-center gap-1 rounded border border-slate-200 px-2 text-base disabled:opacity-50 dark:border-[#2a2a35]"
							>
								<Plus className="size-3.5" />
								{labels.addService}
							</button>
						</header>
						<div className="overflow-hidden rounded border border-slate-200 dark:border-[#2a2a35]">
							<table className="w-full min-w-170 text-base">
								<thead className="bg-slate-100 text-slate-500 dark:bg-[#0f0f10] dark:text-slate-400">
									<tr>
										<th className="px-2 py-2 text-start">
											{labels.serviceName}
										</th>
										<th className="px-2 py-2">{labels.serviceQuantity}</th>
										<th className="px-2 py-2">{labels.servicePrice}</th>
										<th className="px-2 py-2">{labels.serviceInternalCost}</th>
										<th className="px-2 py-2">{labels.profit}</th>
										<th className="px-2 py-2 text-start">{labels.notes}</th>
										<th className="px-2 py-2" />
									</tr>
								</thead>
								<tbody>
									{(selectedRepair.services || []).map((service: any) => {
										const quantity = toNumber(service.quantity, 1);
										const revenue = quantity * toNumber(service.unitPrice, 0);
										const cost = quantity * toNumber(service.internalCost, 0);
										return (
											<tr
												key={service.id}
												className="border-t border-slate-200 dark:border-[#2a2a35]"
											>
												<td className="px-2 py-2 font-semibold">
													{service.name}
												</td>
												<td className="px-2 py-2 text-center">{quantity}</td>
												<td className="px-2 py-2 text-center">
													{money(revenue)}
												</td>
												<td className="px-2 py-2 text-center">{money(cost)}</td>
												<td className="px-2 py-2 text-center">
													{money(revenue - cost)}
												</td>
												<td className="max-w-70 px-2 py-2 text-slate-500">
													{service.notes || "-"}
												</td>
												<td className="px-2 py-2 text-center">
													<button
														type="button"
														disabled={!canEditServices}
														onClick={() => openServiceModal(service)}
														className="me-1 rounded border border-slate-200 px-2 py-1 text-slate-600 disabled:opacity-50 dark:border-[#2a2a35] dark:text-slate-300"
													>
														<Pencil className="size-4" />
													</button>
													<button
														type="button"
														disabled={!canEditServices}
														onClick={() => deleteService(service.id)}
														className="rounded border border-rose-200 px-2 py-1 text-rose-600 disabled:opacity-50 dark:border-rose-500/30 dark:text-rose-300"
													>
														<Trash2 className="size-4" />
													</button>
												</td>
											</tr>
										);
									})}
									{(selectedRepair.services || []).length < 1 ? (
										<tr>
											<td
												colSpan={7}
												className="px-2 py-4 text-center text-slate-500"
											>
												{labels.noServices}
											</td>
										</tr>
									) : null}
								</tbody>
							</table>
						</div>
					</section>

					<section className="rounded-md border border-slate-200 bg-white p-3 dark:border-[#2a2a35] dark:bg-[#17171c]">
						<header className="mb-2">
							<div className="text-base mb-2 font-bold text-slate-500 dark:text-slate-400">
								{t("repairDetail.partsUsed")}
							</div>
							<div className="flex space-y-1 items-center justify-center gap-2">
								<div className="flex-1 grow">
									<ComboBox
										value={partForm.inventoryItemId}
										onChange={handleInventoryPartChange}
										options={inventoryOptions}
										placeholder={t("repairDetail.selectInventoryOptional")}
										ariaLabel={t("repairDetail.item")}
										allowCustomValue={false}
										maxVisibleOptions={60}
									/>
								</div>
								<input
									aria-label={t("repairDetail.manualPartName")}
									value={partForm.manualPartName}
									onChange={(event) =>
										setPartForm((prev: any) => ({
											...prev,
											manualPartName: event.target.value,
										}))
									}
									placeholder={t("repairDetail.manualPartName")}
									readOnly={Boolean(selectedInventoryItem)}
									disabled={Boolean(selectedInventoryItem)}
									title={
										selectedInventoryItem
											? labels.selectedInventoryPart
											: t("repairDetail.manualPartName")
									}
									className="h-9 flex-1 rounded border border-slate-200 bg-white px-2 text-base disabled:bg-slate-100 disabled:text-slate-500 dark:border-[#2a2a35] dark:bg-[#0f0f10] dark:disabled:bg-[#23232a]"
								/>
								<input
									type="number"
									aria-label={t("repairDetail.qty")}
									value={partForm.qty}
									onChange={(event) =>
										setPartForm((prev: any) => ({
											...prev,
											qty: event.target.value,
										}))
									}
									className="h-9 w-16 rounded border border-slate-200 bg-white pr-2 text-base dark:border-[#2a2a35] dark:bg-[#0f0f10]"
								/>
								<input
									aria-label={labels.salePrice}
									value={partForm.unitCost}
									onChange={(event) =>
										setPartForm((prev: any) => ({
											...prev,
											unitCost: event.target.value,
										}))
									}
									placeholder={labels.salePrice}
									title={
										selectedInventoryItem
											? labels.partPriceNote
											: labels.salePrice
									}
									className="h-9 w-34 rounded border text-md! border-slate-200 bg-white px-2 dark:border-[#2a2a35] dark:bg-[#0f0f10]"
								/>
								<button
									type="button"
									onClick={() =>
										void runTask(async () => {
											const parsedInventoryItemId = Number.parseInt(
												`${partForm.inventoryItemId || ""}`,
												10,
											);
											const inventoryPartId =
												Number.isInteger(parsedInventoryItemId) &&
												parsedInventoryItemId > 0
													? parsedInventoryItemId
													: null;
											const manualPartName =
												`${partForm.manualPartName || ""}`.trim();
											if (inventoryPartId && !selectedInventoryItem)
												throw new Error("Inventory item not found.");
											if (selectedInventoryItem && hasInsufficientSelectedStock)
												throw new Error(labels.insufficientStock);
											if (!inventoryPartId && !manualPartName)
												throw new Error(
													"repairDetail.selectPartOrManualPartToAdd",
												);
											await api.repairs.addPart(
												selectedRepair.id,
												inventoryPartId,
												Number(partForm.qty),
												partForm.unitCost ? Number(partForm.unitCost) : null,
												inventoryPartId ? null : manualPartName || null,
											);
											setPartForm({
												inventoryItemId: "",
												manualPartName: "",
												qty: "1",
												unitCost: "",
											});
											await Promise.all([
												loadRepairDetail(selectedRepair.id),
												loadInventory(500),
												refreshLowStock(),
												loadRepairs(),
											]);
										}, t("repairDetail.partAdded"))
									}
									className="inline-flex h-9 items-center gap-1 rounded bg-emerald-600 px-3 text-base font-bold text-white"
								>
									<Plus className="size-4" />
									{t("common.add")}
								</button>
							</div>
							{selectedInventoryItem ? (
								<div className="mt-2 grid grid-cols-4 gap-2 rounded border border-slate-200 bg-slate-50 p-2 text-sm dark:border-[#2a2a35] dark:bg-[#0f0f10]">
									<div>
										<p className="text-slate-500">
											{labels.selectedInventoryPart}
										</p>
										<p className="font-bold">{selectedInventoryItem.name}</p>
									</div>
									<div>
										<p className="text-slate-500">{labels.availableQty}</p>
										<p
											className={cn(
												"font-bold",
												hasInsufficientSelectedStock
													? "text-rose-600 dark:text-rose-300"
													: "",
											)}
										>
											{selectedInventoryItem.quantity}
										</p>
									</div>
									<div>
										<p className="text-slate-500">{labels.inventoryCost}</p>
										<p className="font-bold">
											{money(selectedInventoryItem.costPrice)}
										</p>
									</div>
									<div>
										<p className="text-slate-500">{labels.salePrice}</p>
										<p className="font-bold">{money(partForm.unitCost)}</p>
									</div>
									<p className="col-span-4 text-slate-500">
										{hasInsufficientSelectedStock
											? labels.insufficientStock
											: labels.partPriceNote}
									</p>
								</div>
							) : null}
						</header>
						<div className="max-h-60 overflow-auto rounded border border-slate-200 dark:border-[#2a2a35]">
							<table className="w-full min-w-180 text-base">
								<thead className="sticky top-0 bg-slate-100 text-slate-600 dark:bg-[#0f0f10] dark:text-slate-300">
									<tr>
										<th className="px-2 py-2 text-start">
											{t("repairDetail.item")}
										</th>
										<th className="px-2 py-2">{t("repairDetail.qty")}</th>
										<th className="px-2 py-2">{labels.cost}</th>
										<th className="px-2 py-2">{labels.sale}</th>
										<th className="px-2 py-2">{labels.profit}</th>
										<th className="px-2 py-2">{t("r.actions")}</th>
									</tr>
								</thead>
								<tbody className="divide-y divide-slate-100 dark:divide-[#2a2a35]">
									{(selectedRepair.parts || []).map((part: any) => {
										const qty = toNumber(part.quantity, 0);
										const unitSale = toNumber(part.unitCost, 0);
										const unitInventory = toNumber(
											part.inventoryCost,
											toNumber(part.inventoryItem?.costPrice, 0),
										);
										return (
											<tr key={part.id}>
												<td className="px-2 py-2 font-bold">
													{part.inventoryItem?.name ||
														part.partName ||
														t("repairDetail.part")}
												</td>
												<td className="px-2 py-2 text-center">{qty}</td>
												<td className="px-2 py-2 text-center">
													{money(unitInventory * qty)}
												</td>
												<td className="px-2 py-2 text-center">
													{money(unitSale * qty)}
												</td>
												<td className="px-2 py-2 text-center">
													{money((unitSale - unitInventory) * qty)}
												</td>
												<td className="px-2 py-2">
													<div className="flex justify-center gap-1">
														<button
															type="button"
															onClick={() => handleReturnRepairPart(part)}
															className="inline-flex h-7 items-center gap-1 rounded border border-amber-200 px-2 text-base text-amber-700 dark:border-amber-500/30 dark:text-amber-300"
														>
															<Undo2 className="size-3.5" />
															{labels.returnPart}
														</button>
														<button
															type="button"
															onClick={() => {
																if (
																	!window.confirm(
																		t("repairDetail.deletePartConfirm"),
																	)
																)
																	return;
																void runTask(async () => {
																	await api.repairs.deletePart(part.id);
																	await Promise.all([
																		loadRepairDetail(selectedRepair.id),
																		loadInventory(500),
																		refreshLowStock(),
																		loadRepairs(),
																	]);
																}, t("repairDetail.partDeleted"));
															}}
															className="inline-flex h-7 items-center rounded border border-rose-200 px-2 text-base text-rose-600 dark:border-rose-500/30 dark:text-rose-300"
														>
															<Trash2 className="size-3.5" />
														</button>
													</div>
												</td>
											</tr>
										);
									})}
								</tbody>
							</table>
							{(selectedRepair.parts || []).length === 0 ? (
								<div className="p-6 text-center text-base text-slate-500">
									{labels.noParts}
								</div>
							) : null}
						</div>
					</section>
				</div>

				<aside className="col-span-12 space-y-3 xl:col-span-4">
					<section className="rounded-md border border-slate-200 bg-white p-3 dark:border-[#2a2a35] dark:bg-[#17171c]">
						<header className="mb-2 flex items-center gap-2 text-base font-bold text-slate-500 dark:text-slate-400">
							<CreditCard className="size-4 text-main" />
							{labels.payments}
						</header>
						<div className="grid grid-cols-3 gap-2 text-center text-base">
							<div className="rounded border border-slate-200 p-2 dark:border-[#2a2a35]">
								<p className="text-slate-500">{labels.total}</p>
								<p className="font-black">{money(invoiceTotal)}</p>
							</div>
							<div className="rounded border border-emerald-200 p-2 text-emerald-700 dark:border-emerald-500/30 dark:text-emerald-300">
								<p>{labels.paid}</p>
								<p className="font-black">{money(paidAmount)}</p>
							</div>
							<div className="rounded border border-rose-200 p-2 text-rose-700 dark:border-rose-500/30 dark:text-rose-300">
								<p>{labels.due}</p>
								<p className="font-black">{money(dueAmount)}</p>
							</div>
						</div>
						<div className="mt-3 grid grid-cols-[1fr_auto] gap-2">
							<input
								aria-label={labels.addPayment}
								type="number"
								step="0.01"
								value={paymentDraft}
								onChange={(event) => setPaymentDraft(event.target.value)}
								placeholder={labels.addPayment}
								className="h-8 rounded border border-slate-200 bg-white px-2 text-base dark:border-[#2a2a35] dark:bg-[#0f0f10]"
							/>
							<button
								type="button"
								onClick={addPayment}
								className="h-8 rounded bg-main px-3 text-base font-bold text-white"
							>
								{labels.addPayment}
							</button>
						</div>
						<div className="mt-2 rounded border border-slate-200 p-2 text-base dark:border-[#2a2a35]">
							<p className="text-slate-500">
								{selectedRepair.invoice
									? `${labels.paidAt}: ${safeDateLabel(selectedRepair.invoice.paidAt)}`
									: labels.noInvoice}
							</p>
							<button
								type="button"
								onClick={selectedRepair.invoice ? viewInvoice : createInvoice}
								title={
									selectedRepair.invoice
										? t("validation.invoiceAlreadyCreatedForRepair")
										: labels.createInvoice
								}
								className="mt-2 h-7 w-full rounded border border-slate-200 text-base dark:border-[#2a2a35]"
							>
								{selectedRepair.invoice
									? labels.viewInvoice
									: labels.createInvoice}
							</button>
						</div>
					</section>

					<section className="rounded-md border border-slate-200 bg-white p-3 dark:border-[#2a2a35] dark:bg-[#17171c]">
						<header className="mb-2 text-base font-bold text-slate-500 dark:text-slate-400">
							{t("repairDetail.costBreakdown")}
						</header>
						<div className="space-y-1 text-base">
							<div className="flex justify-between">
								<span>{t("repairDetail.parts")}</span>
								<b>{money(partsCost)}</b>
							</div>
							<div className="flex justify-between">
								<span>{labels.services}</span>
								<b>{money(servicesTotal)}</b>
							</div>
							<div className="flex items-center justify-between gap-2">
								<span>{labels.labor}</span>
								<div className="flex gap-2">
									<input
										aria-label={t("repairDetail.laborCostPlaceholder")}
										type="number"
										step="0.01"
										value={laborCostDraft}
										onChange={(event) => setLaborCostDraft(event.target.value)}
										className="h-7 w-24 rounded border border-slate-200 bg-white px-2 text-base dark:border-[#2a2a35] dark:bg-[#0f0f10]"
									/>
									<button
										type="button"
										onClick={saveWork}
										className="inline-flex h-7 items-center gap-1 rounded bg-main px-3 text-base font-bold text-white"
									>
										<Save className="size-4" />
										{t("common.save")}
									</button>
								</div>
							</div>
							<div className="flex justify-between border-t border-slate-200 pt-2 text-base dark:border-[#2a2a35]">
								<span>{labels.total}</span>
								<b>{money(partsCost + servicesTotal + laborCost)}</b>
							</div>
							<div className="flex justify-between text-slate-500">
								<span>{isArabic ? "تكلفة الخدمات" : "Service cost"}</span>
								<b>{money(servicesCost)}</b>
							</div>
						</div>
					</section>

					<section className="relative rounded-md border border-slate-200 bg-white p-3 dark:border-[#2a2a35] dark:bg-[#17171c]">
						<header className="mb-2 text-base font-bold text-slate-500 dark:text-slate-400">
							{labels.notes}
						</header>
						<textarea
							aria-label={labels.notes}
							value={notesDraft}
							onChange={(event) => setNotesDraft(event.target.value)}
							className="h-24 w-full resize-none rounded border border-slate-200 bg-slate-50 p-2 text-base outline-none focus:border-main dark:border-[#2a2a35] dark:bg-[#0f0f10]"
						/>
						<button
							type="button"
							onClick={saveWork}
							className="inline-flex absolute bottom-6.5 left-4.5 h-8 items-center gap-1 rounded bg-main px-3 text-base font-bold text-white"
						>
							<Save className="size-4" />
							{t("common.save")}
						</button>
					</section>

					<section className="rounded-md border border-slate-200 bg-white p-3 dark:border-[#2a2a35] dark:bg-[#17171c]">
						<header className="mb-2 flex items-center justify-between text-base font-bold text-slate-500 dark:text-slate-400">
							<span>{labels.timeline}</span>
							<CalendarCheck className="size-4 text-main" />
						</header>
						<div className="max-h-44 space-y-1 overflow-auto">
							{(selectedRepair.statusHistory || []).map((item: any) => (
								<div
									key={item.id}
									className="rounded border border-slate-200 bg-slate-50 px-2 py-1.5 text-base dark:border-[#2a2a35] dark:bg-[#0f0f10]"
								>
									<div className="flex items-center gap-1 font-bold">
										<span>
											{item.fromStatus
												? RepairStatus(item.fromStatus, t)
												: t("repairDetail.newStatus")}
										</span>
										{isArabic ? (
											<ChevronLeft className="size-4 text-main" />
										) : (
											<ChevronRight className="size-4 text-main" />
										)}
										<span>
											{item.toStatus ? RepairStatus(item.toStatus, t) : "-"}
										</span>
									</div>
									<p className="text-base text-slate-500">
										{safeDateLabel(item.changedAt)}
									</p>
								</div>
							))}
							{(selectedRepair.statusHistory || []).length === 0 ? (
								<p className="text-base text-slate-500">{labels.noTimeline}</p>
							) : null}
						</div>
					</section>

					<section className="rounded-md border border-slate-200 bg-white p-3 dark:border-[#2a2a35] dark:bg-[#17171c]">
						<header className="mb-2 flex items-center justify-between text-base font-bold text-slate-500 dark:text-slate-400">
							<span>{labels.attachments}</span>
							<button
								type="button"
								onClick={() =>
									void runTask(async () => {
										const result = await api.repairs.addPhoto({
											repairJobId: selectedRepair.id,
											sourcePath: photoForm.sourcePath,
											caption: photoForm.caption,
										});
										if ("cancelled" in result && result.cancelled) return;
										setPhotoForm({ sourcePath: "", caption: "" });
										await loadRepairDetail(selectedRepair.id);
									}, t("repairDetail.photoSaved"))
								}
								className="inline-flex h-7 items-center gap-1 rounded border border-slate-200 px-2 text-base dark:border-[#2a2a35]"
							>
								<ImageUp className="size-3.5" />
								{t("common.upload")}
							</button>
						</header>
						{photoCount > 0 ? (
							<div className="grid max-h-36 grid-cols-4 gap-1 overflow-auto">
								{photoItems.map((photo: any, index: number) => (
									<button
										key={photo.id}
										type="button"
										onClick={() => setActivePhotoIndex(index)}
										disabled={!photo.src}
										className="overflow-hidden rounded border border-slate-200 dark:border-[#2a2a35]"
									>
										{photo.src ? (
											<img
												src={photo.src}
												alt={
													photo.caption ||
													`${t("repairDetail.photo")} ${index + 1}`
												}
												className="h-16 w-full object-cover"
											/>
										) : (
											<div className="h-16" />
										)}
									</button>
								))}
							</div>
						) : (
							<p className="rounded border border-dashed border-slate-200 p-3 text-center text-base text-slate-500 dark:border-[#2a2a35]">
								{labels.noPhotos}
							</p>
						)}
					</section>

					<div className="flex gap-2">
						{whatsAppEnabled ? (
							<button
								type="button"
								onClick={handleOpenWhatsAppModal}
								className="h-8 flex-1 rounded border border-slate-200 text-base dark:border-[#2a2a35]"
							>
								{labels.whatsapp}
							</button>
						) : null}
						{/* {canIssueRefund ? (
							<button
								type="button"
								onClick={handleOpenRepairRefundModal}
								className="h-8 flex-1 rounded border border-amber-200 text-base text-amber-700 dark:border-amber-500/30 dark:text-amber-300"
							>
								{labels.refund}
							</button>
						) : null} */}
					</div>
				</aside>
			</div>

			{activePhoto ? (
				// biome-ignore lint/a11y/useKeyWithClickEvents: <event>
				// biome-ignore lint/a11y/noStaticElementInteractions: <event>
				<div
					className="fixed inset-0 z-70 bg-black/90 p-3 md:p-6"
					onClick={() => setActivePhotoIndex(null)}
				>
					{/** biome-ignore lint/a11y/useKeyWithClickEvents: <event> */}
					{/** biome-ignore lint/a11y/noStaticElementInteractions: <event> */}
					<div
						className="mx-auto flex h-full w-full max-w-6xl flex-col"
						onClick={(event) => event.stopPropagation()}
					>
						<div className="mb-2 flex items-center justify-between gap-2">
							<p className="text-base text-[#d1d5db]">
								{activePhotoIndex! + 1} / {photoCount}
							</p>
							<div className="flex items-center gap-2">
								{photoCount > 1 ? (
									<>
										<button
											type="button"
											onClick={() =>
												setActivePhotoIndex((i) =>
													i === null ? i : i - 1 < 0 ? photoCount - 1 : i - 1,
												)
											}
											className="rounded border border-[#2a2a35] bg-[#11131b] px-3 py-1 text-base text-white"
										>
											{t("common.prev")}
										</button>
										<button
											type="button"
											onClick={() =>
												setActivePhotoIndex((i) =>
													i === null ? i : i + 1 > photoCount - 1 ? 0 : i + 1,
												)
											}
											className="rounded border border-[#2a2a35] bg-[#11131b] px-3 py-1 text-base text-white"
										>
											{t("common.next")}
										</button>
									</>
								) : null}
								<button
									type="button"
									onClick={() => {
										if (!window.confirm(t("repairDetail.deletePhotoConfirm")))
											return;
										void runTask(async () => {
											await api.repairs.deletePhoto(activePhoto.id);
											setActivePhotoIndex(null);
											await loadRepairDetail(selectedRepair.id);
										}, t("repairDetail.photoDeleted"));
									}}
									className="rounded border border-red-500/50 bg-red-500/20 px-3 py-1 text-base text-red-300"
								>
									{t("common.delete")}
								</button>
								<button
									type="button"
									onClick={() => setActivePhotoIndex(null)}
									className="rounded border border-[#2a2a35] bg-[#11131b] px-3 py-1 text-base text-white"
								>
									{t("common.close")}
								</button>
							</div>
						</div>
						<div className="flex min-h-0 flex-1 items-center justify-center rounded border border-[#2a2a35] bg-[#0f0f10]">
							<img
								src={activePhoto.src || undefined}
								alt={
									activePhoto.caption ||
									`${t("repairDetail.photo")} ${(activePhotoIndex || 0) + 1}`
								}
								className="h-full w-full object-contain"
							/>
						</div>
					</div>
				</div>
			) : null}

			<Modal
				title={labels.addService}
				open={isServiceModalOpen}
				onClose={() => {
					setIsServiceModalOpen(false);
					setEditingServiceId(null);
					setServiceCatalogValue("");
					setSaveServiceToCatalog(false);
					resetServiceDraft();
				}}
			>
				<div className="grid gap-3 md:grid-cols-2">
					{!editingServiceId ? (
						<div className="space-y-2 md:col-span-2">
							<div className="flex items-center justify-between gap-2">
								<span className="text-base text-slate-500">
									{labels.serviceCatalog}
								</span>
								<button
									type="button"
									onClick={() => setIsServiceCatalogModalOpen(true)}
									className="rounded-md border border-slate-200 px-2 py-1 text-sm dark:border-[#2a2a35]"
								>
									{labels.manageServices}
								</button>
							</div>
							<ComboBox
								value={serviceCatalogValue}
								onChange={applyCatalogService}
								options={serviceCatalogOptions}
								placeholder={labels.customService}
								emptyText={isArabic ? "لا توجد خدمات" : "No services"}
								allowCustomValue
								className="text-base"
							/>
						</div>
					) : null}
					<label className="space-y-1 md:col-span-2">
						<span className="text-base text-slate-500">
							{labels.serviceName}
						</span>
						<input
							autoFocus
							value={serviceDraft.name}
							onChange={(event) =>
								setServiceDraft((draft) => ({
									...draft,
									name: event.target.value,
								}))
							}
							className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-base text-slate-950 dark:border-[#2a2a35] dark:bg-[#0f0f10] dark:text-white"
						/>
					</label>
					<label className="space-y-1">
						<span className="text-base text-slate-500">
							{labels.servicePrice}
						</span>
						<input
							type="number"
							step="0.01"
							min={0}
							value={serviceDraft.unitPrice}
							onChange={(event) =>
								setServiceDraft((draft) => ({
									...draft,
									unitPrice: event.target.value,
								}))
							}
							className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-base text-slate-950 dark:border-[#2a2a35] dark:bg-[#0f0f10] dark:text-white"
						/>
					</label>
					<label className="space-y-1">
						<span className="text-base text-slate-500">
							{labels.serviceInternalCost}
						</span>
						<input
							type="number"
							step="0.01"
							min={0}
							value={serviceDraft.internalCost}
							onChange={(event) =>
								setServiceDraft((draft) => ({
									...draft,
									internalCost: event.target.value,
								}))
							}
							className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-base text-slate-950 dark:border-[#2a2a35] dark:bg-[#0f0f10] dark:text-white"
						/>
					</label>
					<label className="space-y-1">
						<span className="text-base text-slate-500">
							{labels.serviceQuantity}
						</span>
						<input
							type="number"
							step="0.01"
							min={0.01}
							value={serviceDraft.quantity}
							onChange={(event) =>
								setServiceDraft((draft) => ({
									...draft,
									quantity: event.target.value,
								}))
							}
							className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-base text-slate-950 dark:border-[#2a2a35] dark:bg-[#0f0f10] dark:text-white"
						/>
					</label>
					<label className="space-y-1 md:col-span-2">
						<span className="text-base text-slate-500">{labels.notes}</span>
						<textarea
							value={serviceDraft.notes}
							onChange={(event) =>
								setServiceDraft((draft) => ({
									...draft,
									notes: event.target.value,
								}))
							}
							className="h-20 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-base text-slate-950 dark:border-[#2a2a35] dark:bg-[#0f0f10] dark:text-white"
						/>
					</label>
					{!editingServiceId && !serviceDraft.serviceCatalogId ? (
						<label className="flex items-center gap-2 text-base md:col-span-2">
							<input
								type="checkbox"
								checked={saveServiceToCatalog}
								onChange={(event) =>
									setSaveServiceToCatalog(event.target.checked)
								}
							/>
							<span>{labels.saveToCatalog}</span>
						</label>
					) : null}
					<div className="flex justify-end gap-2 md:col-span-2">
						<button
							type="button"
							onClick={() => {
								setIsServiceModalOpen(false);
								setEditingServiceId(null);
								setServiceCatalogValue("");
								setSaveServiceToCatalog(false);
								resetServiceDraft();
							}}
							className="rounded-md border border-slate-200 px-3 py-1.5 text-base dark:border-[#2a2a35]"
						>
							{t("common.cancel")}
						</button>
						<button
							type="button"
							onClick={saveService}
							disabled={!serviceDraft.name.trim() || !serviceDraft.unitPrice}
							className="rounded-md bg-main px-3 py-1.5 text-base font-medium text-white disabled:opacity-50"
						>
							{editingServiceId
								? isArabic
									? "حفظ التعديل"
									: "Save changes"
								: labels.addService}
						</button>
					</div>
				</div>
			</Modal>
			<Modal
				title={labels.serviceCatalog}
				open={isServiceCatalogModalOpen}
				onClose={() => {
					setIsServiceCatalogModalOpen(false);
					resetCatalogDraft();
				}}
			>
				<div className="space-y-4">
					<div className="grid gap-3 md:grid-cols-6">
						<label className="space-y-1 md:col-span-2">
							<span className="text-base text-slate-500">
								{labels.serviceName}
							</span>
							<input
								value={catalogDraft.name}
								onChange={(event) =>
									setCatalogDraft((draft) => ({
										...draft,
										name: event.target.value,
									}))
								}
								className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-base text-slate-950 dark:border-[#2a2a35] dark:bg-[#0f0f10] dark:text-white"
							/>
						</label>
						<label className="space-y-1">
							<span className="text-base text-slate-500">
								{labels.servicePrice}
							</span>
							<input
								type="number"
								min={0}
								step="0.01"
								value={catalogDraft.defaultPrice}
								onChange={(event) =>
									setCatalogDraft((draft) => ({
										...draft,
										defaultPrice: event.target.value,
									}))
								}
								className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-base text-slate-950 dark:border-[#2a2a35] dark:bg-[#0f0f10] dark:text-white"
							/>
						</label>
						<label className="space-y-1">
							<span className="text-base text-slate-500">
								{labels.serviceInternalCost}
							</span>
							<input
								type="number"
								min={0}
								step="0.01"
								value={catalogDraft.defaultInternalCost}
								onChange={(event) =>
									setCatalogDraft((draft) => ({
										...draft,
										defaultInternalCost: event.target.value,
									}))
								}
								className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-base text-slate-950 dark:border-[#2a2a35] dark:bg-[#0f0f10] dark:text-white"
							/>
						</label>
						<label className="space-y-1">
							<span className="text-base text-slate-500">
								{isArabic ? "الترتيب" : "Sort"}
							</span>
							<input
								type="number"
								min={0}
								value={catalogDraft.sortOrder}
								onChange={(event) =>
									setCatalogDraft((draft) => ({
										...draft,
										sortOrder: event.target.value,
									}))
								}
								className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-base text-slate-950 dark:border-[#2a2a35] dark:bg-[#0f0f10] dark:text-white"
							/>
						</label>
						<label className="flex items-end gap-2 pb-2 text-base">
							<input
								type="checkbox"
								checked={catalogDraft.isActive}
								onChange={(event) =>
									setCatalogDraft((draft) => ({
										...draft,
										isActive: event.target.checked,
									}))
								}
							/>
							<span>{isArabic ? "نشطة" : "Active"}</span>
						</label>
						<label className="space-y-1 md:col-span-6">
							<span className="text-base text-slate-500">{labels.notes}</span>
							<input
								value={catalogDraft.description}
								onChange={(event) =>
									setCatalogDraft((draft) => ({
										...draft,
										description: event.target.value,
									}))
								}
								className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-base text-slate-950 dark:border-[#2a2a35] dark:bg-[#0f0f10] dark:text-white"
							/>
						</label>
						<div className="flex justify-end gap-2 md:col-span-6">
							<button
								type="button"
								onClick={resetCatalogDraft}
								className="rounded-md border border-slate-200 px-3 py-1.5 text-base dark:border-[#2a2a35]"
							>
								{t("common.cancel")}
							</button>
							<button
								type="button"
								onClick={saveCatalogItem}
								disabled={
									!catalogDraft.name.trim() || !catalogDraft.defaultPrice
								}
								className="rounded-md bg-main px-3 py-1.5 text-base font-medium text-white disabled:opacity-50"
							>
								{catalogDraft.id
									? isArabic
										? "حفظ التعديل"
										: "Save changes"
									: isArabic
										? "إضافة للكتالوج"
										: "Add to catalog"}
							</button>
						</div>
					</div>
					<div className="max-h-72 overflow-auto rounded-md border border-slate-200 dark:border-[#2a2a35]">
						<table className="w-full text-base">
							<thead className="bg-slate-100 text-slate-500 dark:bg-[#0f0f10] dark:text-slate-400">
								<tr>
									<th className="px-2 py-1 text-start">{labels.serviceName}</th>
									<th className="px-2 py-1">{labels.servicePrice}</th>
									<th className="px-2 py-1">{labels.serviceInternalCost}</th>
									<th className="px-2 py-1">
										{isArabic ? "الحالة" : "Status"}
									</th>
									<th className="px-2 py-1" />
								</tr>
							</thead>
							<tbody>
								{serviceCatalog.map((item) => (
									<tr
										key={item.id}
										className="border-t border-slate-200 dark:border-[#2a2a35]"
									>
										<td className="px-2 py-1">
											<p className="font-semibold">{item.name}</p>
											{item.description ? (
												<p className="text-sm text-slate-500">
													{item.description}
												</p>
											) : null}
										</td>
										<td className="px-2 py-1 text-center">
											{money(item.defaultPrice)}
										</td>
										<td className="px-2 py-1 text-center">
											{money(item.defaultInternalCost)}
										</td>
										<td className="px-2 py-1 text-center">
											{item.isActive
												? isArabic
													? "نشطة"
													: "Active"
												: isArabic
													? "غير نشطة"
													: "Inactive"}
										</td>
										<td className="px-2 py-1 text-center">
											<button
												type="button"
												onClick={() => editCatalogItem(item)}
												className="rounded border border-slate-200 px-2 py-1 dark:border-[#2a2a35]"
											>
												<Pencil className="size-4" />
											</button>
										</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>
				</div>
			</Modal>
			<Modal
				title={t("common.refund")}
				open={isRefundPinModalOpen}
				onClose={() => closeRefundPinModal("cancelled")}
			>
				<div className="space-y-3">
					<p className="text-base text-[#9ca3af]">
						{t("invoices.refundPinPrompt")}
					</p>
					<input
						type="password"
						inputMode="numeric"
						autoFocus
						value={refundPinValue}
						onChange={(event) => {
							setRefundPinValue(event.target.value);
							if (refundPinError) setRefundPinError("");
						}}
						onKeyDown={(event) => {
							if (event.key === "Enter")
								closeRefundPinModal(refundPinValue.trim());
						}}
						className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-base"
					/>
					{refundPinError ? (
						<p className="text-base text-[#ef4444]">{refundPinError}</p>
					) : null}
					<div className="flex justify-end gap-2">
						<button
							type="button"
							onClick={() => closeRefundPinModal("cancelled")}
							className="rounded-md border border-[#2a2a35] px-3 py-1.5 text-base"
						>
							{t("common.cancel")}
						</button>
						<button
							type="button"
							onClick={() => closeRefundPinModal(refundPinValue.trim())}
							className="rounded-md bg-[#6366f1] px-3 py-1.5 text-base font-medium text-white"
						>
							{t("common.save")}
						</button>
					</div>
				</div>
			</Modal>
			<Modal
				title={t("common.refund")}
				open={isRepairRefundModalOpen}
				onClose={closeRepairRefundModal}
			>
				<div className="space-y-3">
					<input
						type="number"
						step="0.01"
						min={0}
						value={repairRefundAmountDraft}
						onChange={(event) => setRepairRefundAmountDraft(event.target.value)}
						className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-base"
						placeholder={t("common.amount")}
					/>
					<textarea
						value={repairRefundReasonDraft}
						onChange={(event) => setRepairRefundReasonDraft(event.target.value)}
						className="h-20 w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-base"
						placeholder={t("invoices.refundReasonOptional")}
					/>
					<div className="flex justify-end gap-2">
						<button
							type="button"
							onClick={closeRepairRefundModal}
							className="rounded-md border border-[#2a2a35] px-3 py-1.5 text-base"
						>
							{t("common.cancel")}
						</button>
						<button
							type="button"
							onClick={handleConfirmRepairRefund}
							className="rounded-md bg-[#f59e0b] px-3 py-1.5 text-base font-medium text-black"
						>
							{t("common.refund")}
						</button>
					</div>
				</div>
			</Modal>
			<Modal
				title="WhatsApp message"
				open={isWhatsAppModalOpen}
				onClose={() => setIsWhatsAppModalOpen(false)}
			>
				<div className="space-y-3">
					<textarea
						value={whatsAppMessageDraft}
						onChange={(event) => setWhatsAppMessageDraft(event.target.value)}
						className="h-32 w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-base"
						placeholder="Enter WhatsApp message"
					/>
					<div className="flex justify-end gap-2">
						<button
							type="button"
							onClick={() => setIsWhatsAppModalOpen(false)}
							className="rounded-md border border-[#2a2a35] px-3 py-1.5 text-base"
						>
							{t("common.cancel")}
						</button>
						<button
							type="button"
							onClick={handleSendWhatsApp}
							disabled={!whatsAppMessageDraft.trim()}
							className="rounded-md bg-[#22c55e] px-3 py-1.5 text-base font-medium text-black disabled:opacity-50"
						>
							Send
						</button>
					</div>
				</div>
			</Modal>
		</div>
	);
}

export default memo(RepairJobDetailPage);
