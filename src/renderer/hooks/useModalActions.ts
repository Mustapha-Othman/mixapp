import { useCallback } from "react";
import type {
	Customer,
	InventoryItem,
	InventoryCategory,
	InventoryType,
	Invoice,
	Numeric,
	RepairJob,
	RepairPriority,
} from "../../types/database";
import { useFormsStore } from "../stores/formsStore";
import { usePosStore } from "../stores/posStore";
import { useUiStore } from "../stores/uiStore";

const INITIAL_CUSTOMER_FORM = {
	name: "",
	phone: "",
	whatsappOptIn: false,
	whatsappNumber: "",
	email: "",
	address: "",
};

const INITIAL_QUICK_CUSTOMER_FORM = {
	name: "",
	phone: "",
	whatsappOptIn: false,
	whatsappNumber: "",
	email: "",
	address: "",
};

const INITIAL_REPAIR_FORM = {
	customerId: "",
	deviceBrand: "",
	deviceModel: "",
	deviceColor: "",
	serialNumber: "",
	passwordPin: "",
	issueDescription: "",
	priority: "NORMAL" as RepairPriority,
	deposit: "",
	estimatedCost: "",
	estimatedCompletionDate: "",
	assignedTechnicianId: "",
	internalNotes: "",
};

const INITIAL_INVENTORY_FORM = {
	sku: "",
	barcode: "",
	name: "",
	imagePath: "",
	category: "" as InventoryCategory,
	categories: [] as InventoryCategory[],
	type: "BOTH" as InventoryType,
	brand: "",
	model: "",
	quantity: "0",
	minQuantity: "1",
	costPrice: "0",
	sellPrice: "0",
	supplierId: "",
};

const normalizeInventoryType = (value: unknown): InventoryType => {
	const raw = `${value ?? ""}`.trim().toUpperCase();
	if (raw === "FOR_SALE" || raw === "INTERNAL_USE" || raw === "BOTH") {
		return raw as InventoryType;
	}
	const lower = `${value ?? ""}`.trim().toLowerCase();
	if (lower === "for_sale" || lower === "for sale" || lower === "forsale") {
		return "FOR_SALE";
	}
	if (
		lower === "internal_use" ||
		lower === "internal use" ||
		lower === "internal-use" ||
		lower === "internal"
	) {
		return "INTERNAL_USE";
	}
	return "BOTH";
};

const INITIAL_INVOICE_FORM = {
	customerId: "",
	repairJobId: "",
	saleId: "",
	subtotal: "",
	taxRate: "0",
	discountAmount: "0",
	amountPaid: "0",
	dueDate: "",
	notes: "",
	status: "",
};

type UseModalActionsParams = {
	toNumber: (value: Numeric, fallback?: number) => number;
	toDateTimeInputValue: (value: string | null | undefined) => string;
};

function useModalActions({
	toNumber,
	toDateTimeInputValue,
}: UseModalActionsParams) {
	const closeCustomerModal = useCallback(() => {
		const ui = useUiStore.getState();
		const forms = useFormsStore.getState();
		ui.setIsCustomerModalOpen(false);
		forms.setEditingCustomerId(null);
		forms.setCustomerErrors({});
		forms.setCustomerForm({ ...INITIAL_CUSTOMER_FORM });
	}, []);

	const openCreateCustomerModal = useCallback(() => {
		const ui = useUiStore.getState();
		const forms = useFormsStore.getState();
		forms.setEditingCustomerId(null);
		forms.setCustomerErrors({});
		forms.setCustomerForm({ ...INITIAL_CUSTOMER_FORM });
		ui.setIsCustomerModalOpen(true);
	}, []);

	const openEditCustomerModal = useCallback((customer: Customer) => {
		const ui = useUiStore.getState();
		const forms = useFormsStore.getState();
		forms.setEditingCustomerId(customer.id);
		forms.setCustomerErrors({});
		forms.setCustomerForm({
			name: customer.name || "",
			phone: customer.phone || "",
			whatsappOptIn: Boolean(customer.whatsappOptIn),
			whatsappNumber: customer.whatsappNumber || "",
			email: customer.email || "",
			address: customer.address || "",
		});
		ui.setIsCustomerModalOpen(true);
	}, []);

	const closeRepairModal = useCallback(() => {
		const ui = useUiStore.getState();
		const forms = useFormsStore.getState();
		ui.setIsRepairModalOpen(false);
		forms.setEditingRepairId(null);
		forms.setRepairErrors({});
		forms.setRepairForm({ ...INITIAL_REPAIR_FORM });
		forms.setRepairCredentialMode("text");
		forms.setIsRepairCustomerMenuOpen(false);
		forms.setRepairCustomerSearch("");
		forms.setIsQuickCustomerOpen(false);
		forms.setQuickCustomerForm({ ...INITIAL_QUICK_CUSTOMER_FORM });
		forms.setQuickCustomerErrors({});
	}, []);

	const openCreateRepairModal = useCallback(() => {
		const ui = useUiStore.getState();
		const forms = useFormsStore.getState();
		forms.setEditingRepairId(null);
		forms.setRepairErrors({});
		forms.setRepairForm({ ...INITIAL_REPAIR_FORM });
		forms.setRepairCredentialMode("text");
		forms.setIsRepairCustomerMenuOpen(false);
		forms.setRepairCustomerSearch("");
		forms.setIsQuickCustomerOpen(false);
		forms.setQuickCustomerForm({ ...INITIAL_QUICK_CUSTOMER_FORM });
		forms.setQuickCustomerErrors({});
		ui.setIsRepairModalOpen(true);
	}, []);

	const openEditRepairModal = useCallback(
		(repair: RepairJob) => {
			const ui = useUiStore.getState();
			const forms = useFormsStore.getState();
			const depositValue = toNumber(repair.deposit, 0);
			const estimatedCostValue = toNumber(repair.estimatedCost, 0);
			forms.setEditingRepairId(repair.id);
			forms.setRepairErrors({});
			forms.setRepairCredentialMode("text");
			forms.setIsRepairCustomerMenuOpen(false);
			forms.setIsQuickCustomerOpen(false);
			forms.setQuickCustomerForm({ ...INITIAL_QUICK_CUSTOMER_FORM });
			forms.setQuickCustomerErrors({});
			forms.setRepairForm({
				customerId: `${repair.customerId}`,
				deviceBrand: repair.deviceBrand || "",
				deviceModel: repair.deviceModel || "",
				deviceColor: repair.deviceColor || "",
				serialNumber: repair.serialNumber || "",
				passwordPin: "",
				issueDescription: repair.issueDescription || "",
				priority: repair.priority,
				deposit: depositValue > 0 ? `${depositValue}` : "",
				estimatedCost: estimatedCostValue > 0 ? `${estimatedCostValue}` : "",
				estimatedCompletionDate: toDateTimeInputValue(
					repair.estimatedCompletionDate,
				),
				assignedTechnicianId: repair.assignedTechnicianId
					? `${repair.assignedTechnicianId}`
					: "",
				internalNotes: repair.internalNotes || "",
			});
			forms.setRepairCustomerSearch("");
			ui.setIsRepairModalOpen(true);
		},
		[toDateTimeInputValue, toNumber],
	);

	const closeInventoryModal = useCallback(() => {
		const ui = useUiStore.getState();
		const forms = useFormsStore.getState();
		ui.setIsInventoryModalOpen(false);
		forms.setEditingInventoryId(null);
		forms.setInventoryErrors({});
		forms.setInventoryForm({ ...INITIAL_INVENTORY_FORM });
	}, []);

	const openCreateInventoryModal = useCallback(() => {
		const ui = useUiStore.getState();
		const forms = useFormsStore.getState();
		forms.setEditingInventoryId(null);
		forms.setInventoryErrors({});
		forms.setInventoryForm({ ...INITIAL_INVENTORY_FORM });
		ui.setIsInventoryModalOpen(true);
	}, []);

	const openEditInventoryModal = useCallback(
		(item: InventoryItem) => {
			const ui = useUiStore.getState();
			const forms = useFormsStore.getState();
			forms.setEditingInventoryId(item.id);
			forms.setInventoryErrors({});
			forms.setInventoryForm({
				sku: item.sku || "",
				barcode: item.barcode || "",
				name: item.name || "",
				imagePath: item.imagePath || "",
				category: item.category,
				categories:
					Array.isArray(item.categories) && item.categories.length > 0
						? item.categories
						: item.category
							? [item.category]
							: [],
				type: normalizeInventoryType(item.type),
				brand: item.brand || "",
				model: item.model || "",
				quantity: `${item.quantity}`,
				minQuantity: `${item.minQuantity}`,
				costPrice: `${toNumber(item.costPrice, 0)}`,
				sellPrice: `${toNumber(item.sellPrice, 0)}`,
				supplierId: item.supplierId ? `${item.supplierId}` : "",
			});
			ui.setIsInventoryModalOpen(true);
		},
		[toNumber],
	);

	const closeInvoiceModal = useCallback(() => {
		const ui = useUiStore.getState();
		const forms = useFormsStore.getState();
		ui.setIsInvoiceModalOpen(false);
		forms.setEditingInvoiceId(null);
		forms.setInvoiceForm({ ...INITIAL_INVOICE_FORM });
	}, []);

	const openCreateInvoiceModal = useCallback(
		(defaults?: Partial<typeof INITIAL_INVOICE_FORM>) => {
			const ui = useUiStore.getState();
			const forms = useFormsStore.getState();
			forms.setEditingInvoiceId(null);
			forms.setInvoiceForm({ ...INITIAL_INVOICE_FORM, ...(defaults || {}) });
			ui.setIsInvoiceModalOpen(true);
		},
		[],
	);

	const openEditInvoiceModal = useCallback(
		(invoice: Invoice) => {
			const ui = useUiStore.getState();
			const forms = useFormsStore.getState();
			forms.setEditingInvoiceId(invoice.id);
			forms.setInvoiceForm({
				customerId: `${invoice.customerId}`,
				repairJobId: invoice.repairJobId ? `${invoice.repairJobId}` : "",
				saleId: invoice.saleId ? `${invoice.saleId}` : "",
				subtotal: `${toNumber(invoice.subtotal, 0)}`,
				taxRate: `${toNumber(invoice.taxRate, 0)}`,
				discountAmount: `${toNumber(invoice.discountAmount, 0)}`,
				amountPaid: `${toNumber(invoice.amountPaid, 0)}`,
				dueDate: toDateTimeInputValue(invoice.dueDate),
				notes: invoice.notes || "",
			});
			ui.setIsInvoiceModalOpen(true);
		},
		[toDateTimeInputValue, toNumber],
	);

	const closeAllModals = useCallback(() => {
		const ui = useUiStore.getState();
		const pos = usePosStore.getState();
		closeCustomerModal();
		closeRepairModal();
		closeInventoryModal();
		ui.setIsExpenseModalOpen(false);
		ui.setIsSupplierModalOpen(false);
		ui.setIsTechnicianModalOpen(false);
		closeInvoiceModal();
		pos.setIsPosFinalizeModalOpen(false);
		pos.setIsPosPostSaleModalOpen(false);
	}, [
		closeCustomerModal,
		closeRepairModal,
		closeInventoryModal,
		closeInvoiceModal,
	]);

	const openNewRecordForPage = useCallback(
		(targetPage: string) => {
			if (targetPage === "repairs") {
				openCreateRepairModal();
				return;
			}
			if (targetPage === "customers") {
				openCreateCustomerModal();
				return;
			}
			if (targetPage === "inventory") {
				openCreateInventoryModal();
				return;
			}
			if (targetPage === "expenses") {
				useUiStore.getState().setIsExpenseModalOpen(true);
				return;
			}
			if (targetPage === "invoices") {
				openCreateInvoiceModal();
			}
		},
		[
			openCreateCustomerModal,
			openCreateRepairModal,
			openCreateInventoryModal,
			openCreateInvoiceModal,
		],
	);

	return {
		closeCustomerModal,
		openCreateCustomerModal,
		openEditCustomerModal,
		closeRepairModal,
		openCreateRepairModal,
		openEditRepairModal,
		closeInventoryModal,
		openCreateInventoryModal,
		openEditInventoryModal,
		closeInvoiceModal,
		openCreateInvoiceModal,
		openEditInvoiceModal,
		closeAllModals,
		openNewRecordForPage,
	};
}

export default useModalActions;
