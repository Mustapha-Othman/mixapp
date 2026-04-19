import { create } from "zustand";
import type {
	ExpenseCategory,
	InventoryCategory,
	InventoryType,
	RepairPriority,
} from "../../types/database";

type StateUpdater<T> = T | ((previous: T) => T);

const withUpdater = <T>(nextValue: StateUpdater<T>, previous: T): T =>
	typeof nextValue === "function"
		? (nextValue as (value: T) => T)(previous)
		: nextValue;

type CustomerForm = {
	name: string;
	phone: string;
	whatsappOptIn: boolean;
	whatsappNumber: string;
	email: string;
	address: string;
};

type RepairForm = {
	customerId: string;
	deviceBrand: string;
	deviceModel: string;
	deviceColor: string;
	serialNumber: string;
	passwordPin: string;
	issueDescription: string;
	priority: RepairPriority;
	deposit: string;
	estimatedCost: string;
	estimatedCompletionDate: string;
	assignedTechnicianId: string;
	internalNotes: string;
};

type InventoryForm = {
	sku: string;
	barcode: string;
	name: string;
	imagePath: string;
	category: InventoryCategory;
	categories: InventoryCategory[];
	type: InventoryType;
	brand: string;
	model: string;
	quantity: string;
	minQuantity: string;
	costPrice: string;
	sellPrice: string;
	supplierId: string;
};

type ExpenseForm = {
	description: string;
	amount: string;
	category: ExpenseCategory;
	paidAt: string;
	notes: string;
	receiptPath: string;
};

type SupplierForm = {
	name: string;
	contactPerson: string;
	phone: string;
	email: string;
	address: string;
};

type TechnicianForm = {
	name: string;
	phone: string;
	specialty: string;
};

type SettingsForm = {
	shopName: string;
	address: string;
	phone: string;
	email: string;
	logoPath: string;
	defaultTaxRate: string;
	invoicePrefix: string;
	invoiceNotesTemplate: string;
	whatsappEnabled: boolean;
	whatsappAutoSendStatusUpdates: boolean;
	whatsappSendOnlyOptedIn: boolean;
	whatsappDefaultCountryCode: string;
	whatsappPhoneNumberId: string;
	whatsappAccessToken: string;
	whatsappStatusTemplate: string;
	firstLaunchCompleted: boolean;
};

type InvoiceForm = {
	customerId: string;
	repairJobId: string;
	saleId: string;
	subtotal: string;
	taxRate: string;
	discountAmount: string;
	amountPaid: string;
	dueDate: string;
	notes: string;
	status?: string;
};

type PartForm = {
	inventoryItemId: string;
	manualPartName: string;
	qty: string;
	unitCost: string;
};

type PhotoForm = {
	sourcePath: string;
	caption: string;
};

const INITIAL_CUSTOMER_FORM: CustomerForm = {
	name: "",
	phone: "",
	whatsappOptIn: false,
	whatsappNumber: "",
	email: "",
	address: "",
};

const INITIAL_REPAIR_FORM: RepairForm = {
	customerId: "",
	deviceBrand: "",
	deviceModel: "",
	deviceColor: "",
	serialNumber: "",
	passwordPin: "",
	issueDescription: "",
	priority: "NORMAL",
	deposit: "",
	estimatedCost: "",
	estimatedCompletionDate: "",
	assignedTechnicianId: "",
	internalNotes: "",
};

const INITIAL_INVENTORY_FORM: InventoryForm = {
	sku: "",
	barcode: "",
	name: "",
	imagePath: "",
	category: "",
	categories: [],
	type: "BOTH",
	brand: "",
	model: "",
	quantity: "1",
	minQuantity: "1",
	costPrice: "0",
	sellPrice: "0",
	supplierId: "",
};

const INITIAL_EXPENSE_FORM: ExpenseForm = {
	description: "",
	amount: "0",
	category: "OTHER",
	paidAt: "",
	notes: "",
	receiptPath: "",
};

const INITIAL_SUPPLIER_FORM: SupplierForm = {
	name: "",
	contactPerson: "",
	phone: "",
	email: "",
	address: "",
};

const INITIAL_TECHNICIAN_FORM: TechnicianForm = {
	name: "",
	phone: "",
	specialty: "",
};

const INITIAL_SETTINGS_FORM: SettingsForm = {
	shopName: "",
	address: "",
	phone: "",
	email: "",
	logoPath: "",
	defaultTaxRate: "0",
	invoicePrefix: "INV",
	invoiceNotesTemplate: "",
	whatsappEnabled: false,
	whatsappAutoSendStatusUpdates: true,
	whatsappSendOnlyOptedIn: true,
	whatsappDefaultCountryCode: "1",
	whatsappPhoneNumberId: "",
	whatsappAccessToken: "",
	whatsappStatusTemplate: "",
	firstLaunchCompleted: false,
};

const INITIAL_INVOICE_FORM: InvoiceForm = {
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

const INITIAL_PART_FORM: PartForm = {
	inventoryItemId: "",
	manualPartName: "",
	qty: "1",
	unitCost: "",
};

const INITIAL_PHOTO_FORM: PhotoForm = {
	sourcePath: "",
	caption: "",
};

export type FormsStoreState = {
	customerForm: CustomerForm;
	customerErrors: Record<string, string>;
	isQuickCustomerOpen: boolean;
	quickCustomerForm: CustomerForm;
	quickCustomerErrors: Record<string, string>;
	repairForm: RepairForm;
	repairErrors: Record<string, string>;
	repairCredentialMode: "text" | "pattern";
	isRepairCustomerMenuOpen: boolean;
	repairCustomerSearch: string;
	inventoryForm: InventoryForm;
	inventoryErrors: Record<string, string>;
	expenseForm: ExpenseForm;
	expenseErrors: Record<string, string>;
	supplierForm: SupplierForm;
	technicianForm: TechnicianForm;
	settingsForm: SettingsForm;
	invoiceForm: InvoiceForm;
	partForm: PartForm;
	photoForm: PhotoForm;
	diagnosisDraft: string;
	notesDraft: string;
	laborCostDraft: string;
	isRevealingRepairPin: boolean;
	editingCustomerId: number | null;
	editingRepairId: number | null;
	editingInventoryId: number | null;
	editingInvoiceId: number | null;
	editingTechnicianId: number | null;
	editingSupplierId: number | null;
	setCustomerForm: (nextValue: StateUpdater<CustomerForm>) => void;
	setCustomerErrors: (nextValue: StateUpdater<Record<string, string>>) => void;
	setIsQuickCustomerOpen: (nextValue: StateUpdater<boolean>) => void;
	setQuickCustomerForm: (nextValue: StateUpdater<CustomerForm>) => void;
	setQuickCustomerErrors: (
		nextValue: StateUpdater<Record<string, string>>,
	) => void;
	setRepairForm: (nextValue: StateUpdater<RepairForm>) => void;
	setRepairErrors: (nextValue: StateUpdater<Record<string, string>>) => void;
	setRepairCredentialMode: (
		nextValue: StateUpdater<"text" | "pattern">,
	) => void;
	setIsRepairCustomerMenuOpen: (nextValue: StateUpdater<boolean>) => void;
	setRepairCustomerSearch: (nextValue: StateUpdater<string>) => void;
	setInventoryForm: (nextValue: StateUpdater<InventoryForm>) => void;
	setInventoryErrors: (nextValue: StateUpdater<Record<string, string>>) => void;
	setExpenseForm: (nextValue: StateUpdater<ExpenseForm>) => void;
	setExpenseErrors: (nextValue: StateUpdater<Record<string, string>>) => void;
	setSupplierForm: (nextValue: StateUpdater<SupplierForm>) => void;
	setTechnicianForm: (nextValue: StateUpdater<TechnicianForm>) => void;
	setSettingsForm: (nextValue: StateUpdater<SettingsForm>) => void;
	setInvoiceForm: (nextValue: StateUpdater<InvoiceForm>) => void;
	setPartForm: (nextValue: StateUpdater<PartForm>) => void;
	setPhotoForm: (nextValue: StateUpdater<PhotoForm>) => void;
	setDiagnosisDraft: (nextValue: StateUpdater<string>) => void;
	setNotesDraft: (nextValue: StateUpdater<string>) => void;
	setLaborCostDraft: (nextValue: StateUpdater<string>) => void;
	setIsRevealingRepairPin: (nextValue: StateUpdater<boolean>) => void;
	setEditingCustomerId: (nextValue: StateUpdater<number | null>) => void;
	setEditingRepairId: (nextValue: StateUpdater<number | null>) => void;
	setEditingInventoryId: (nextValue: StateUpdater<number | null>) => void;
	setEditingInvoiceId: (nextValue: StateUpdater<number | null>) => void;
	setEditingTechnicianId: (nextValue: StateUpdater<number | null>) => void;
	setEditingSupplierId: (nextValue: StateUpdater<number | null>) => void;
	resetFormsStore: () => void;
};

export const useFormsStore = create<FormsStoreState>((set) => ({
	customerForm: INITIAL_CUSTOMER_FORM,
	customerErrors: {},
	isQuickCustomerOpen: false,
	quickCustomerForm: INITIAL_CUSTOMER_FORM,
	quickCustomerErrors: {},
	repairForm: INITIAL_REPAIR_FORM,
	repairErrors: {},
	repairCredentialMode: "text",
	isRepairCustomerMenuOpen: false,
	repairCustomerSearch: "",
	inventoryForm: INITIAL_INVENTORY_FORM,
	inventoryErrors: {},
	expenseForm: INITIAL_EXPENSE_FORM,
	expenseErrors: {},
	supplierForm: INITIAL_SUPPLIER_FORM,
	technicianForm: INITIAL_TECHNICIAN_FORM,
	settingsForm: INITIAL_SETTINGS_FORM,
	invoiceForm: INITIAL_INVOICE_FORM,
	partForm: INITIAL_PART_FORM,
	photoForm: INITIAL_PHOTO_FORM,
	diagnosisDraft: "",
	notesDraft: "",
	laborCostDraft: "0",
	isRevealingRepairPin: false,
	editingCustomerId: null,
	editingRepairId: null,
	editingInventoryId: null,
	editingInvoiceId: null,
	editingTechnicianId: null,
	editingSupplierId: null,
	setCustomerForm: (nextValue) =>
		set((state) => ({
			customerForm: withUpdater(nextValue, state.customerForm),
		})),
	setCustomerErrors: (nextValue) =>
		set((state) => ({
			customerErrors: withUpdater(nextValue, state.customerErrors),
		})),
	setIsQuickCustomerOpen: (nextValue) =>
		set((state) => ({
			isQuickCustomerOpen: withUpdater(nextValue, state.isQuickCustomerOpen),
		})),
	setQuickCustomerForm: (nextValue) =>
		set((state) => ({
			quickCustomerForm: withUpdater(nextValue, state.quickCustomerForm),
		})),
	setQuickCustomerErrors: (nextValue) =>
		set((state) => ({
			quickCustomerErrors: withUpdater(nextValue, state.quickCustomerErrors),
		})),
	setRepairForm: (nextValue) =>
		set((state) => ({ repairForm: withUpdater(nextValue, state.repairForm) })),
	setRepairErrors: (nextValue) =>
		set((state) => ({
			repairErrors: withUpdater(nextValue, state.repairErrors),
		})),
	setRepairCredentialMode: (nextValue) =>
		set((state) => ({
			repairCredentialMode: withUpdater(nextValue, state.repairCredentialMode),
		})),
	setIsRepairCustomerMenuOpen: (nextValue) =>
		set((state) => ({
			isRepairCustomerMenuOpen: withUpdater(
				nextValue,
				state.isRepairCustomerMenuOpen,
			),
		})),
	setRepairCustomerSearch: (nextValue) =>
		set((state) => ({
			repairCustomerSearch: withUpdater(nextValue, state.repairCustomerSearch),
		})),
	setInventoryForm: (nextValue) =>
		set((state) => ({
			inventoryForm: withUpdater(nextValue, state.inventoryForm),
		})),
	setInventoryErrors: (nextValue) =>
		set((state) => ({
			inventoryErrors: withUpdater(nextValue, state.inventoryErrors),
		})),
	setExpenseForm: (nextValue) =>
		set((state) => ({
			expenseForm: withUpdater(nextValue, state.expenseForm),
		})),
	setExpenseErrors: (nextValue) =>
		set((state) => ({
			expenseErrors: withUpdater(nextValue, state.expenseErrors),
		})),
	setSupplierForm: (nextValue) =>
		set((state) => ({
			supplierForm: withUpdater(nextValue, state.supplierForm),
		})),
	setTechnicianForm: (nextValue) =>
		set((state) => ({
			technicianForm: withUpdater(nextValue, state.technicianForm),
		})),
	setSettingsForm: (nextValue) =>
		set((state) => ({
			settingsForm: withUpdater(nextValue, state.settingsForm),
		})),
	setInvoiceForm: (nextValue) =>
		set((state) => ({
			invoiceForm: withUpdater(nextValue, state.invoiceForm),
		})),
	setPartForm: (nextValue) =>
		set((state) => ({ partForm: withUpdater(nextValue, state.partForm) })),
	setPhotoForm: (nextValue) =>
		set((state) => ({ photoForm: withUpdater(nextValue, state.photoForm) })),
	setDiagnosisDraft: (nextValue) =>
		set((state) => ({
			diagnosisDraft: withUpdater(nextValue, state.diagnosisDraft),
		})),
	setNotesDraft: (nextValue) =>
		set((state) => ({ notesDraft: withUpdater(nextValue, state.notesDraft) })),
	setLaborCostDraft: (nextValue) =>
		set((state) => ({
			laborCostDraft: withUpdater(nextValue, state.laborCostDraft),
		})),
	setIsRevealingRepairPin: (nextValue) =>
		set((state) => ({
			isRevealingRepairPin: withUpdater(nextValue, state.isRevealingRepairPin),
		})),
	setEditingCustomerId: (nextValue) =>
		set((state) => ({
			editingCustomerId: withUpdater(nextValue, state.editingCustomerId),
		})),
	setEditingRepairId: (nextValue) =>
		set((state) => ({
			editingRepairId: withUpdater(nextValue, state.editingRepairId),
		})),
	setEditingInventoryId: (nextValue) =>
		set((state) => ({
			editingInventoryId: withUpdater(nextValue, state.editingInventoryId),
		})),
	setEditingInvoiceId: (nextValue) =>
		set((state) => ({
			editingInvoiceId: withUpdater(nextValue, state.editingInvoiceId),
		})),
	setEditingTechnicianId: (nextValue) =>
		set((state) => ({
			editingTechnicianId: withUpdater(nextValue, state.editingTechnicianId),
		})),
	setEditingSupplierId: (nextValue) =>
		set((state) => ({
			editingSupplierId: withUpdater(nextValue, state.editingSupplierId),
		})),
	resetFormsStore: () =>
		set({
			customerForm: INITIAL_CUSTOMER_FORM,
			customerErrors: {},
			isQuickCustomerOpen: false,
			quickCustomerForm: INITIAL_CUSTOMER_FORM,
			quickCustomerErrors: {},
			repairForm: INITIAL_REPAIR_FORM,
			repairErrors: {},
			repairCredentialMode: "text",
			isRepairCustomerMenuOpen: false,
			repairCustomerSearch: "",
			inventoryForm: INITIAL_INVENTORY_FORM,
			inventoryErrors: {},
			expenseForm: INITIAL_EXPENSE_FORM,
			expenseErrors: {},
			supplierForm: INITIAL_SUPPLIER_FORM,
			technicianForm: INITIAL_TECHNICIAN_FORM,
			settingsForm: INITIAL_SETTINGS_FORM,
			invoiceForm: INITIAL_INVOICE_FORM,
			partForm: INITIAL_PART_FORM,
			photoForm: INITIAL_PHOTO_FORM,
			diagnosisDraft: "",
			notesDraft: "",
			laborCostDraft: "0",
			isRevealingRepairPin: false,
			editingCustomerId: null,
			editingRepairId: null,
			editingInventoryId: null,
			editingInvoiceId: null,
			editingTechnicianId: null,
			editingSupplierId: null,
		}),
}));
