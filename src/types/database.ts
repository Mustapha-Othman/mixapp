export type Numeric = number | string;

export type RepairStatus =
	| "RECEIVED"
	| "DIAGNOSING"
	| "WAITING_PARTS"
	| "IN_REPAIR"
	| "READY"
	| "DELIVERED"
	| "CANCELLED";

export type RepairPriority = "LOW" | "NORMAL" | "HIGH" | "URGENT";

export type InventoryCategory = string;

export type InventoryType = "FOR_SALE" | "INTERNAL_USE" | "BOTH";

export type PaymentMethod = "CASH" | "CARD" | "TRANSFER" | "MOBILE" | "OTHER";
export type SaleStatus = "COMPLETED" | "VOIDED";

export type InvoiceStatus = "DRAFT" | "SENT" | "PAID" | "PARTIAL" | "VOID";

export type ExpenseCategory =
	| "RENT"
	| "UTILITIES"
	| "SUPPLIES"
	| "SALARY"
	| "EQUIPMENT"
	| "MARKETING"
	| "OTHER";

export type StockAdjustmentReason =
	| "RECEIVED_SHIPMENT"
	| "DAMAGED"
	| "USED_IN_REPAIR"
	| "SALE"
	| "RETURN"
	| "MANUAL_CORRECTION";

export type UserRole = "ADMIN" | "CASHIER" | "TECHNICIAN";

export type AuthUser = {
	id: number;
	username: string;
	displayName: string | null;
	role: UserRole;
	isActive: boolean;
	lastLoginAt: string | null;
	createdAt: string;
	updatedAt: string;
};

export type AuthSession = {
	authenticated: boolean;
	user: AuthUser | null;
};

export type ApiListResult<T> = {
	rows: T[];
	total: number;
	page: number;
	pageSize: number;
	totalPages: number;
};

export type Customer = {
	id: number;
	name: string;
	phone: string;
	email: string | null;
	address: string | null;
	createdAt: string;
	updatedAt: string;
	totalRepairs?: number;
	totalSpent?: number;
	lastVisit?: string | null;
	loyaltyPoints?: number;
	repairs?: RepairJob[];
	sales?: Sale[];
};

export type SalePayment = {
	id: number;
	saleId: number;
	method: PaymentMethod;
	amount: Numeric;
	reference: string | null;
	createdAt: string;
};

export type Technician = {
	id: number;
	name: string;
	phone: string;
	specialty: string;
	createdAt: string;
	updatedAt: string;
};

export type Supplier = {
	id: number;
	name: string;
	contactPerson: string;
	phone: string;
	email: string | null;
	address: string | null;
	createdAt: string;
	updatedAt: string;
};

export type InventoryItem = {
	id: number;
	name: string;
	sku: string;
	barcode: string | null;
	imagePath: string | null;
	category: InventoryCategory;
	type: InventoryType;
	brand: string | null;
	model: string | null;
	costPrice: Numeric;
	sellPrice: Numeric;
	quantity: number;
	minQuantity: number;
	supplierId: number | null;
	createdAt: string;
	updatedAt: string;
	stockStatus?: "OK" | "LOW" | "OUT";
	supplier?: Supplier | null;
};

export type InventoryCategoryOption = {
	id: number;
	name: string;
	nameKey: string;
	itemCount: number;
	createdAt: string;
	updatedAt: string;
};

export type RepairStatusHistory = {
	id: number;
	repairJobId: number;
	fromStatus: RepairStatus | null;
	toStatus: RepairStatus;
	note: string | null;
	changedAt: string;
};

export type RepairPhoto = {
	id: number;
	repairJobId: number;
	filePath: string;
	caption: string | null;
	createdAt: string;
};

export type CancelledResult = {
	cancelled: true;
};

export type RepairJobPart = {
	id: number;
	repairJobId: number;
	inventoryItemId: number;
	quantity: number;
	unitCost: Numeric;
	createdAt: string;
	inventoryItem?: InventoryItem;
};

export type RepairJob = {
	id: number;
	ticketNumber: string;
	customerId: number;
	deviceBrand: string;
	deviceModel: string;
	deviceColor: string;
	serialNumber: string | null;
	passwordPin: string | null;
	hasPasswordPin: boolean;
	issueDescription: string;
	diagnosis: string | null;
	status: RepairStatus;
	priority: RepairPriority;
	estimatedCost: Numeric;
	finalCost: Numeric | null;
	deposit: Numeric;
	laborCost: Numeric;
	assignedTechnicianId: number | null;
	receivedAt: string;
	estimatedCompletionDate: string | null;
	completedAt: string | null;
	deliveredAt: string | null;
	internalNotes: string | null;
	createdAt: string;
	updatedAt: string;
	customer?: Customer;
	assignedTechnician?: Technician | null;
	parts?: RepairJobPart[];
	photos?: RepairPhoto[];
	statusHistory?: RepairStatusHistory[];
	invoice?: Invoice | null;
	partsCost?: number;
	totalCost?: number;
};

export type SaleItem = {
	id: number;
	saleId: number;
	inventoryItemId: number;
	quantity: number;
	unitPrice: Numeric;
	subtotal: Numeric;
	createdAt: string;
	inventoryItem?: InventoryItem;
};

export type Sale = {
	id: number;
	saleNumber: string;
	customerId: number | null;
	status: SaleStatus;
	totalAmount: Numeric;
	discountAmount: Numeric;
	finalAmount: Numeric;
	paymentMethod: PaymentMethod;
	paidAt: string;
	notes: string | null;
	createdAt: string;
	updatedAt: string;
	customer?: Customer | null;
	items?: SaleItem[];
	payments?: SalePayment[];
	changeDue?: Numeric;
	loyaltyEarnedPoints?: number;
	loyaltyRedeemedPoints?: number;
	invoice?: Invoice | null;
};

export type ParkedSale = {
	id: number;
	reference: string;
	customerId: number | null;
	customerName: string | null;
	customerPhone: string | null;
	cart: Array<{
		inventoryItemId: number;
		name: string;
		sku: string;
		imagePath: string | null;
		quantity: number;
		unitPrice: number;
		available: number;
	}>;
	paymentDraft: Record<string, unknown> | null;
	discountMode: "fixed" | "percent";
	discountValue: Numeric;
	discountAmount: Numeric;
	notes: string | null;
	createdByUserId: number | null;
	createdByUsername: string | null;
	createdAt: string;
	updatedAt: string;
};

export type PurchaseOrder = {
	id: number;
	poNumber: string;
	supplierId: number;
	supplierName: string | null;
	status: "PENDING" | "RECEIVED" | "CANCELLED";
	notes: string | null;
	expectedDate: string | null;
	receivedAt: string | null;
	createdAt: string;
	updatedAt: string;
	items: Array<{
		id: number;
		purchaseOrderId: number;
		inventoryItemId: number;
		quantity: number;
		unitCost: Numeric;
		itemName: string;
		itemSku: string;
	}>;
};

export type AppConfig = {
	currencyCode: string;
	currencySymbol: string;
	scannerMode: "HID" | "WEBCAM";
	printerMode: "STANDARD" | "THERMAL";
	thermalPaperSize: "58mm" | "80mm";
	taxEnabled: boolean;
	taxName: string;
	taxRate: Numeric;
	discountAlertThresholdPercent: Numeric;
	lowStockDefaultThreshold: number;
	sessionLockMinutes: number;
	receiptHeader: string;
	receiptFooter: string;
	receiptShowCashier: boolean;
	receiptShowCustomer: boolean;
	reportSchedulerEnabled: boolean;
	reportSchedulerDaily: boolean;
	reportSchedulerMonthly: boolean;
	reportSchedulerPath: string;
	purchasingMonthlyBudget: Numeric;
};

export type AuditLogEntry = {
	id: number;
	timestamp: string;
	userId: number;
	userName: string;
	userRole: string;
	action: string;
	module: string;
	entityType: string | null;
	entityId: number | null;
	entityLabel: string | null;
	oldValue: unknown | null;
	newValue: unknown | null;
	oldValueText: string | null;
	newValueText: string | null;
	details: string | null;
	ipAddress: string | null;
	sessionId: string | null;
	prevHash: string | null;
	entryHash: string | null;
	isSuspicious: boolean;
};

export type AuditLogSummary = {
	totalActionsToday: number;
	totalActionsWeek: number;
	mostActiveUserToday: {
		userId: number;
		userName: string;
		totalActions: number;
	} | null;
	lastLoginPerUser: Array<{
		userId: number;
		userName: string;
		lastLoginAt: string | null;
	}>;
};

export type CashierActivityRow = {
	userId: number;
	username: string;
	displayName: string | null;
	role: UserRole;
	salesToday: number;
	salesWeek: number;
	salesMonth: number;
	revenueHandled: Numeric;
	discountCount: number;
	discountAmount: Numeric;
	refundCount: number;
	repairJobsCreated: number;
	repairJobsCompleted: number;
	loginLogoutTimes: Array<{
		action: string;
		timestamp: string;
	}>;
	suspiciousActions: Array<{
		action: string;
		timestamp: string;
		details: string | null;
	}>;
};

export type Invoice = {
	id: number;
	invoiceNumber: string;
	customerId: number;
	repairJobId: number | null;
	saleId: number | null;
	subtotal: Numeric;
	taxRate: Numeric;
	taxAmount: Numeric;
	discountAmount: Numeric;
	total: Numeric;
	amountPaid: Numeric;
	amountDue: Numeric;
	status: InvoiceStatus;
	cashierName: string | null;
	dueDate: string | null;
	paidAt: string | null;
	notes: string | null;
	createdAt: string;
	updatedAt: string;
	customer?: Customer;
	repairJob?: RepairJob | null;
	sale?: Sale | null;
};

export type Expense = {
	id: number;
	description: string;
	amount: Numeric;
	category: ExpenseCategory;
	paidAt: string;
	notes: string | null;
	receiptPath: string | null;
	createdAt: string;
	updatedAt: string;
};

export type StockAdjustment = {
	id: number;
	inventoryItemId: number;
	delta: number;
	reason: StockAdjustmentReason;
	note: string | null;
	relatedRepairJobId: number | null;
	relatedSaleId: number | null;
	createdAt: string;
	inventoryItem?: InventoryItem;
};

export type DashboardOverview = {
	reportType?: string;
	period?: {
		startDate: string;
		endDate: string;
	};
	topRow: {
		todayRevenue: number;
		todayRevenueVsYesterday: {
			amount: number;
			percent: number;
		};
		todayProfit: number;
		todayProfitMarginPercent: number;
		todayTransactions: number;
		averageTransactionValue: number;
		activeRepairs: number;
		readyRepairsToday: number;
	};
	middleRow: {
		revenueThisMonthVsLastMonth: Array<{
			day: number;
			thisMonth: number;
			lastMonth: number;
		}>;
		expensesThisMonthVsLastMonth: Array<{
			day: number;
			thisMonth: number;
			lastMonth: number;
		}>;
		topSellingProductsThisWeek: Array<{
			productName: string;
			sku: string;
			unitsSold: number;
			revenue: number;
		}>;
	};
	bottomRow: {
		cashPositionNow: number;
		outstandingRepairValue: number;
		lowStockAlerts: {
			count: number;
			valueAtRisk: number;
		};
		recentTransactions: Array<{
			saleId: number;
			saleNumber: string;
			paidAt: string;
			customerName: string;
			cashierName: string;
			amount: number;
		}>;
	};
	kpis?: {
		todayRevenue: number;
		openRepairs: number;
		readyForPickup: number;
		lowStockItems: number;
	};
	repairPipeline?: Array<{ status: RepairStatus; count: number }>;
	recentActivity?: Array<{
		type: "repair" | "sale";
		timestamp: string;
		title: string;
		subtitle: string;
	}>;
	revenueChart?: Array<{ date: string; income: number; expenses: number }>;
	topSellingItems?: Array<{ id: number; name: string; quantity: number; revenue: number }>;
};

export type AppSettings = {
	id: number;
	shopName: string | null;
	address: string | null;
	phone: string | null;
	email: string | null;
	logoPath: string | null;
	defaultTaxRate: Numeric;
	invoicePrefix: string;
	invoiceNotesTemplate: string | null;
	firstLaunchCompleted: boolean;
	createdAt: string;
	updatedAt: string;
};

export type BootstrapPayload = {
	settings: AppSettings;
	dashboard: DashboardOverview;
	lowStockCount: number;
	setupRequired: boolean;
	enums: {
		repairStatus: RepairStatus[];
		repairPriority: RepairPriority[];
		inventoryCategory: InventoryCategory[];
		inventoryType: InventoryType[];
		paymentMethod: PaymentMethod[];
		saleStatus: SaleStatus[];
		invoiceStatus: InvoiceStatus[];
		expenseCategory: ExpenseCategory[];
		stockAdjustmentReason: StockAdjustmentReason[];
		userRole: UserRole[];
	};
};

export type DateRange = {
	from?: string;
	to?: string;
};

export type Filters = Record<string, unknown>;

export type ReportRequestPayload = {
	startDate?: string;
	endDate?: string;
	from?: string;
	to?: string;
	dateRange?: DateRange;
	filters?: Filters;
};

export type PhoneFixProApi = {
	bootstrap: () => Promise<BootstrapPayload>;
	auth: {
		status: () => Promise<AuthSession>;
		login: (username: string, password: string) => Promise<AuthSession>;
		loginPin: (username: string, pin: string) => Promise<AuthSession>;
		logout: () => Promise<{ ok: boolean }>;
		changePassword: (
			currentPassword: string,
			nextPassword: string,
		) => Promise<{ ok: boolean; user: AuthUser | null }>;
		users: {
			getAll: () => Promise<AuthUser[]>;
			create: (data: {
				username: string;
				password?: string;
				pin?: string;
				displayName?: string;
				role?: UserRole;
				isActive?: boolean;
			}) => Promise<AuthUser>;
			update: (
				id: number,
				data: Partial<{
					username: string;
					password: string;
					pin: string;
					displayName: string;
					role: UserRole;
					isActive: boolean;
				}>,
			) => Promise<AuthUser>;
			delete: (id: number) => Promise<{ ok: boolean }>;
		};
	};
	dashboard: {
		getOverview: () => Promise<DashboardOverview>;
	};
	customers: {
		getAll: (filters?: Filters) => Promise<ApiListResult<Customer>>;
		getById: (id: number) => Promise<Customer>;
		create: (data: Partial<Customer>) => Promise<Customer>;
		update: (id: number, data: Partial<Customer>) => Promise<Customer>;
		delete: (id: number) => Promise<{ ok: boolean }>;
	};
	repairs: {
		getAll: (filters?: Filters) => Promise<ApiListResult<RepairJob>>;
		getById: (id: number) => Promise<RepairJob>;
		create: (data: Record<string, unknown>) => Promise<RepairJob>;
		update: (id: number, data: Record<string, unknown>) => Promise<RepairJob>;
		delete: (id: number) => Promise<{ ok: boolean }>;
		updateStatus: (id: number, status: RepairStatus, note?: string | null) => Promise<RepairJob>;
		addPart: (
			repairId: number,
			inventoryItemId: number,
			qty: number,
			unitCost?: Numeric | null,
		) => Promise<RepairJobPart>;
		addPhoto: (payload: Record<string, unknown>) => Promise<RepairPhoto | CancelledResult>;
		revealPin: (id: number) => Promise<{ id: number; passwordPin: string | null }>;
		generateTicketPdf: (id: number) => Promise<{ cancelled: boolean; path?: string }>;
	};
	inventory: {
		pickImage: () => Promise<{ cancelled: boolean; path?: string }>;
		saveCapturedImage: (
			dataUrl: string,
		) => Promise<{ cancelled: boolean; path?: string }>;
		barcodePrinted: (payload: {
			inventoryItemId?: number | null;
			name?: string | null;
			sku?: string | null;
			barcode?: string | null;
		}) => Promise<{ ok: boolean }>;
		getAll: (filters?: Filters) => Promise<ApiListResult<InventoryItem>>;
		categories: {
			getAll: () => Promise<InventoryCategoryOption[]>;
			create: (data: { name: string }) => Promise<InventoryCategoryOption | null>;
			update: (
				id: number,
				data: {
					name: string;
				},
			) => Promise<InventoryCategoryOption | null>;
			delete: (id: number) => Promise<{ ok: boolean }>;
		};
		getById: (id: number) => Promise<InventoryItem>;
		create: (data: Record<string, unknown>) => Promise<InventoryItem>;
		update: (id: number, data: Record<string, unknown>) => Promise<InventoryItem>;
		delete: (id: number) => Promise<{ ok: boolean }>;
		adjustStock: (
			id: number,
			adjustment: number,
			reason: StockAdjustmentReason,
			note?: string | null,
			metadata?: Record<string, unknown>,
		) => Promise<InventoryItem>;
		getLowStock: () => Promise<InventoryItem[]>;
		getAdjustments: (filters?: Filters) => Promise<ApiListResult<StockAdjustment>>;
		importCsv: () => Promise<
			| { cancelled: true }
			| {
					cancelled: false;
					sourcePath: string;
					total: number;
					created: number;
					updated: number;
					skipped: number;
					errors: string[];
			  }
		>;
		exportCsv: () => Promise<
			| { cancelled: true }
			| { cancelled: false; path: string; rows: number }
		>;
	};
	sales: {
		getAll: (filters?: Filters) => Promise<ApiListResult<Sale>>;
		getById: (id: number) => Promise<Sale>;
		create: (cartData: Record<string, unknown>) => Promise<Sale>;
		park: (payload: Record<string, unknown>) => Promise<ParkedSale>;
		getParked: (filters?: Filters) => Promise<ApiListResult<ParkedSale>>;
		resumeParked: (id: number) => Promise<ParkedSale>;
		deleteParked: (id: number) => Promise<{ ok: boolean }>;
		getLoyalty: (customerId: number) => Promise<{ customerId: number; points: number }>;
		void: (id: number) => Promise<Sale>;
	};
	invoices: {
		getAll: (filters?: Filters) => Promise<ApiListResult<Invoice>>;
		getById: (id: number) => Promise<Invoice>;
		create: (data: Record<string, unknown>) => Promise<Invoice>;
		update: (id: number, data: Record<string, unknown>) => Promise<Invoice>;
		delete: (id: number) => Promise<{ ok: boolean }>;
		print: (id: number) => Promise<{ cancelled: boolean }>;
		generatePdf: (id: number) => Promise<{ cancelled: boolean; path?: string }>;
		updateStatus: (id: number, status: InvoiceStatus) => Promise<Invoice>;
	};
	expenses: {
		getAll: (filters?: Filters) => Promise<ApiListResult<Expense>>;
		pickReceiptImage: () => Promise<{ cancelled: boolean; path?: string }>;
		create: (data: Record<string, unknown>) => Promise<Expense>;
		update: (id: number, data: Record<string, unknown>) => Promise<Expense>;
		delete: (id: number) => Promise<{ ok: boolean }>;
	};
	purchaseOrders: {
		getAll: (filters?: Filters) => Promise<ApiListResult<PurchaseOrder>>;
		create: (data: Record<string, unknown>) => Promise<PurchaseOrder>;
		receive: (id: number) => Promise<PurchaseOrder>;
	};
	reports: {
		getFinancialDashboard: (payload?: ReportRequestPayload) => Promise<Record<string, unknown>>;
		getDailySalesSummary: (payload?: ReportRequestPayload) => Promise<Record<string, unknown>>;
		getWeeklyReport: (payload?: ReportRequestPayload) => Promise<Record<string, unknown>>;
		getMonthlyProfitLoss: (payload?: ReportRequestPayload) => Promise<Record<string, unknown>>;
		getIncomeStatement: (payload?: ReportRequestPayload) => Promise<Record<string, unknown>>;
		getCashFlow: (payload?: ReportRequestPayload) => Promise<Record<string, unknown>>;
		getSalesDetail: (payload?: ReportRequestPayload) => Promise<Record<string, unknown>>;
		getProductPerformance: (payload?: ReportRequestPayload) => Promise<Record<string, unknown>>;
		getRepairJobsFinancial: (payload?: ReportRequestPayload) => Promise<Record<string, unknown>>;
		getTaxReport: (payload?: ReportRequestPayload) => Promise<Record<string, unknown>>;
		getInventoryValuation: (payload?: ReportRequestPayload) => Promise<Record<string, unknown>>;
		getExpenseFinancial: (payload?: ReportRequestPayload) => Promise<Record<string, unknown>>;
		getSupplierPurchasing: (payload?: ReportRequestPayload) => Promise<Record<string, unknown>>;
		getCustomerRevenue: (payload?: ReportRequestPayload) => Promise<Record<string, unknown>>;
		getCashierShift: (payload?: ReportRequestPayload) => Promise<Record<string, unknown>>;
		getYearlySummary: (payload?: ReportRequestPayload) => Promise<Record<string, unknown>>;
		getIncomeReport: (dateRange?: DateRange) => Promise<Record<string, unknown>>;
		getExpenseReport: (dateRange?: DateRange) => Promise<Record<string, unknown>>;
		getProfitLoss: (dateRange?: DateRange) => Promise<Record<string, unknown>>;
		getInventoryReport: () => Promise<Record<string, unknown>>;
		getRepairPerformance: (dateRange?: DateRange) => Promise<Record<string, unknown>>;
		exportReport: (
			type: string,
			dateRange?: DateRange,
			format?: "pdf" | "csv",
		) => Promise<{ cancelled: boolean; path?: string }>;
	};
	audit: {
		getLogs: (filters?: Filters) => Promise<ApiListResult<AuditLogEntry>>;
		getFilters: () => Promise<{
			users: Array<{ userId: number; userName: string; userRole: string }>;
			modules: string[];
			actions: string[];
		}>;
		getSummary: () => Promise<AuditLogSummary>;
		getCashierActivity: () => Promise<{ rows: CashierActivityRow[] }>;
		exportCsv: (filters?: Filters) => Promise<
			| { cancelled: true }
			| { cancelled: false; path: string; rows: number }
		>;
	};
	settings: {
		get: () => Promise<AppSettings>;
		update: (data: Partial<AppSettings>) => Promise<AppSettings>;
		backupDatabase: () => Promise<{ cancelled: boolean; path?: string }>;
		pickReportFolder: () => Promise<{ cancelled: boolean; path?: string }>;
		restoreDatabase: (filePath?: string) => Promise<{ cancelled: boolean; restoredFrom?: string }>;
	};
	appConfig: {
		get: () => Promise<AppConfig>;
		update: (data: Partial<AppConfig>) => Promise<AppConfig>;
	};
	technicians: {
		getAll: (filters?: Filters) => Promise<ApiListResult<Technician>>;
		create: (data: Partial<Technician>) => Promise<Technician>;
		update: (id: number, data: Partial<Technician>) => Promise<Technician>;
		delete: (id: number) => Promise<{ ok: boolean }>;
	};
	suppliers: {
		getAll: (filters?: Filters) => Promise<ApiListResult<Supplier>>;
		create: (data: Partial<Supplier>) => Promise<Supplier>;
		update: (id: number, data: Partial<Supplier>) => Promise<Supplier>;
		delete: (id: number) => Promise<{ ok: boolean }>;
	};
	system: {
		getDatabasePath: () => Promise<{ path: string }>;
	};
	onMenuAction: (callback: (event: "new-record" | "focus-search") => void) => () => void;
};
