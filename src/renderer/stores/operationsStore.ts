import { format } from "date-fns";
import { create } from "zustand";
import type {
	ApiListResult,
	AppConfig,
	BootstrapPayload,
	DashboardOverview,
	Expense,
	ExpenseListResult,
	InventoryItem,
	Invoice,
	ReportData,
	Sale,
	Supplier,
	Technician,
} from "../../types/database";

type StateUpdater<T> = T | ((previous: T) => T);

type SortOrder = "asc" | "desc";
const withUpdater = <T>(nextValue: StateUpdater<T>, previous: T): T =>
	typeof nextValue === "function" ? (nextValue as (value: T) => T)(previous) : nextValue;

const emptyResult = <T>(): ApiListResult<T> => ({
	rows: [],
	total: 0,
	page: 1,
	pageSize: 25,
	totalPages: 1,
});

type SalesQueryState = {
	page: number;
	pageSize: number;
	search: string;
	paymentMethod: string;
	from: string;
	to: string;
	sortBy: string;
	sortOrder: SortOrder;
};

type InvoiceQueryState = {
	page: number;
	pageSize: number;
	search: string;
	invoiceNumber: string;
	customerName: string;
	status: string;
	type: string;
	paymentMethod: string;
	dueOnly: boolean;
	refundedOnly: boolean;
	from: string;
	to: string;
	sortBy: string;
	sortOrder: SortOrder;
};

type ExpenseQueryState = {
	page: number;
	pageSize: number;
	search: string;
	category: string;
	from: string;
	to: string;
	sortBy: string;
	sortOrder: SortOrder;
};

type DateRange = {
	from: string;
	to: string;
};

const INITIAL_SALES_QUERY: SalesQueryState = {
	page: 1,
	pageSize: 25,
	search: "",
	paymentMethod: "",
	from: "",
	to: "",
	sortBy: "paidAt",
	sortOrder: "desc",
};

const INITIAL_INVOICE_QUERY: InvoiceQueryState = {
	page: 1,
	pageSize: 25,
	search: "",
	invoiceNumber: "",
	customerName: "",
	status: "",
	type: "",
	paymentMethod: "",
	dueOnly: false,
	refundedOnly: false,
	from: "",
	to: "",
	sortBy: "createdAt",
	sortOrder: "desc",
};

const INITIAL_EXPENSE_QUERY: ExpenseQueryState = {
	page: 1,
	pageSize: 25,
	search: "",
	category: "",
	from: "",
	to: "",
	sortBy: "paidAt",
	sortOrder: "desc",
};

const INITIAL_REPORT_RANGE: DateRange = {
	from: format(new Date(new Date().setDate(new Date().getDate() - 29)), "yyyy-MM-dd"),
	to: format(new Date(), "yyyy-MM-dd"),
};

export type OperationsStoreState = {
	bootstrap: BootstrapPayload | null;
	appConfig: AppConfig | null;
	dashboard: DashboardOverview | null;
	sales: ApiListResult<Sale>;
	invoices: ApiListResult<Invoice>;
	expenses: ExpenseListResult;
	suppliers: ApiListResult<Supplier>;
	technicians: ApiListResult<Technician>;
	lowStockItems: InventoryItem[];
	lowStockCount: number;
	reportTab:
		| "daily-sales-summary"
		| "weekly-report"
		| "monthly-profit-loss"
		| "income-statement"
		| "cash-flow"
		| "sales-detail"
		| "product-performance"
		| "repair-jobs-financial"
		| "tax-report"
		| "inventory-valuation"
		| "expense-report"
		| "supplier-purchasing"
		| "supplier-debits"
		| "customer-revenue"
		| "cashier-shift"
		| "yearly-summary"
		| "electronic-services"
		| "income"
		| "expenses"
		| "profit-loss"
		| "inventory"
		| "repair-performance"
		| "audit-log"
		| "cashier-activity";
	reportRange: DateRange;
	reportData: ReportData;
	salesQuery: SalesQueryState;
	invoiceQuery: InvoiceQueryState;
	expenseQuery: ExpenseQueryState;
	selectedInvoiceId: number | null;
	selectedInvoice: Invoice | null;
	setBootstrap: (nextValue: StateUpdater<BootstrapPayload | null>) => void;
	setAppConfig: (nextValue: StateUpdater<AppConfig | null>) => void;
	setDashboard: (nextValue: StateUpdater<DashboardOverview | null>) => void;
	setSales: (nextValue: StateUpdater<ApiListResult<Sale>>) => void;
	setInvoices: (nextValue: StateUpdater<ApiListResult<Invoice>>) => void;
	setExpenses: (nextValue: StateUpdater<ExpenseListResult>) => void;
	setSuppliers: (nextValue: StateUpdater<ApiListResult<Supplier>>) => void;
	setTechnicians: (nextValue: StateUpdater<ApiListResult<Technician>>) => void;
	setLowStockItems: (nextValue: StateUpdater<InventoryItem[]>) => void;
	setLowStockCount: (nextValue: StateUpdater<number>) => void;
	setReportTab: (
		nextValue: StateUpdater<
			| "daily-sales-summary"
			| "weekly-report"
			| "monthly-profit-loss"
			| "income-statement"
			| "cash-flow"
			| "sales-detail"
			| "product-performance"
			| "repair-jobs-financial"
			| "tax-report"
			| "inventory-valuation"
			| "expense-report"
			| "supplier-purchasing"
			| "supplier-debits"
			| "customer-revenue"
			| "cashier-shift"
			| "yearly-summary"
			| "electronic-services"
			| "income"
			| "expenses"
			| "profit-loss"
			| "inventory"
			| "repair-performance"
			| "audit-log"
			| "cashier-activity"
		>,
	) => void;
	setReportRange: (nextValue: StateUpdater<DateRange>) => void;
	setReportData: (nextValue: StateUpdater<ReportData>) => void;
	setSalesQuery: (nextValue: StateUpdater<SalesQueryState>) => void;
	setInvoiceQuery: (nextValue: StateUpdater<InvoiceQueryState>) => void;
	setExpenseQuery: (nextValue: StateUpdater<ExpenseQueryState>) => void;
	setSelectedInvoiceId: (nextValue: StateUpdater<number | null>) => void;
	setSelectedInvoice: (nextValue: StateUpdater<Invoice | null>) => void;
	resetOperationsStore: () => void;
};

export const useOperationsStore = create<OperationsStoreState>((set) => ({
	bootstrap: null,
	appConfig: null,
	dashboard: null,
	sales: emptyResult<Sale>(),
	invoices: emptyResult<Invoice>(),
	expenses: emptyResult<Expense>() as ExpenseListResult,
	suppliers: emptyResult<Supplier>(),
	technicians: emptyResult<Technician>(),
	lowStockItems: [],
	lowStockCount: 0,
	reportTab: "daily-sales-summary",
	reportRange: INITIAL_REPORT_RANGE,
	reportData: {},
	salesQuery: INITIAL_SALES_QUERY,
	invoiceQuery: INITIAL_INVOICE_QUERY,
	expenseQuery: INITIAL_EXPENSE_QUERY,
	selectedInvoiceId: null,
	selectedInvoice: null,
	setBootstrap: (nextValue) => set((state) => ({ bootstrap: withUpdater(nextValue, state.bootstrap) })),
	setAppConfig: (nextValue) => set((state) => ({ appConfig: withUpdater(nextValue, state.appConfig) })),
	setDashboard: (nextValue) => set((state) => ({ dashboard: withUpdater(nextValue, state.dashboard) })),
	setSales: (nextValue) => set((state) => ({ sales: withUpdater(nextValue, state.sales) })),
	setInvoices: (nextValue) => set((state) => ({ invoices: withUpdater(nextValue, state.invoices) })),
	setExpenses: (nextValue) => set((state) => ({ expenses: withUpdater(nextValue, state.expenses) })),
	setSuppliers: (nextValue) => set((state) => ({ suppliers: withUpdater(nextValue, state.suppliers) })),
	setTechnicians: (nextValue) =>
		set((state) => ({
			technicians: withUpdater(nextValue, state.technicians),
		})),
	setLowStockItems: (nextValue) =>
		set((state) => ({
			lowStockItems: withUpdater(nextValue, state.lowStockItems),
		})),
	setLowStockCount: (nextValue) => set((state) => ({ lowStockCount: withUpdater(nextValue, state.lowStockCount) })),
	setReportTab: (nextValue) => set((state) => ({ reportTab: withUpdater(nextValue, state.reportTab) })),
	setReportRange: (nextValue) => set((state) => ({ reportRange: withUpdater(nextValue, state.reportRange) })),
	setReportData: (nextValue) => set((state) => ({ reportData: withUpdater(nextValue, state.reportData) })),
	setSalesQuery: (nextValue) => set((state) => ({ salesQuery: withUpdater(nextValue, state.salesQuery) })),
	setInvoiceQuery: (nextValue) => set((state) => ({ invoiceQuery: withUpdater(nextValue, state.invoiceQuery) })),
	setExpenseQuery: (nextValue) => set((state) => ({ expenseQuery: withUpdater(nextValue, state.expenseQuery) })),
	setSelectedInvoiceId: (nextValue) =>
		set((state) => ({
			selectedInvoiceId: withUpdater(nextValue, state.selectedInvoiceId),
		})),
	setSelectedInvoice: (nextValue) =>
		set((state) => ({
			selectedInvoice: withUpdater(nextValue, state.selectedInvoice),
		})),
	resetOperationsStore: () =>
		set({
			bootstrap: null,
			appConfig: null,
			dashboard: null,
			sales: emptyResult<Sale>(),
			invoices: emptyResult<Invoice>(),
			expenses: emptyResult<Expense>(),
			suppliers: emptyResult<Supplier>(),
			technicians: emptyResult<Technician>(),
			lowStockItems: [],
			lowStockCount: 0,
			reportTab: "daily-sales-summary",
			reportRange: INITIAL_REPORT_RANGE,
			reportData: {},
			salesQuery: INITIAL_SALES_QUERY,
			invoiceQuery: INITIAL_INVOICE_QUERY,
			expenseQuery: INITIAL_EXPENSE_QUERY,
			selectedInvoiceId: null,
			selectedInvoice: null,
		}),
}));
