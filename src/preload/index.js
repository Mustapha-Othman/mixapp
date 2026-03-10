import { contextBridge, ipcRenderer } from "electron";

const invoke = (channel, payload) => ipcRenderer.invoke(channel, payload);

contextBridge.exposeInMainWorld("api", {
	bootstrap: () => invoke("api:bootstrap"),
	auth: {
		status: () => invoke("api:auth:status"),
		login: (username, password) =>
			invoke("api:auth:login", { username, password }),
		loginPin: (username, pin) => invoke("api:auth:loginPin", { username, pin }),
		logout: () => invoke("api:auth:logout"),
		changePassword: (currentPassword, nextPassword) =>
			invoke("api:auth:changePassword", { currentPassword, nextPassword }),
		users: {
			getAll: () => invoke("api:auth:users:getAll"),
			create: (data) => invoke("api:auth:users:create", data),
			update: (id, data) => invoke("api:auth:users:update", { id, data }),
			delete: (id) => invoke("api:auth:users:delete", { id }),
		},
	},
	dashboard: {
		getOverview: () => invoke("api:dashboard:getOverview"),
	},
	customers: {
		getAll: (filters = {}) => invoke("api:customers:getAll", filters),
		getById: (id) => invoke("api:customers:getById", { id }),
		create: (data) => invoke("api:customers:create", data),
		update: (id, data) => invoke("api:customers:update", { id, data }),
		delete: (id) => invoke("api:customers:delete", { id }),
	},
	repairs: {
		getAll: (filters = {}) => invoke("api:repairs:getAll", filters),
		getById: (id) => invoke("api:repairs:getById", { id }),
		create: (data) => invoke("api:repairs:create", data),
		update: (id, data) => invoke("api:repairs:update", { id, data }),
		delete: (id) => invoke("api:repairs:delete", { id }),
		updateStatus: (id, status, note = null) =>
			invoke("api:repairs:updateStatus", { id, status, note }),
		addPart: (repairId, inventoryItemId, qty, unitCost = null) =>
			invoke("api:repairs:addPart", { repairId, inventoryItemId, qty, unitCost }),
		addPhoto: (payload) => invoke("api:repairs:addPhoto", payload),
		revealPin: (id) => invoke("api:repairs:revealPin", { id }),
		generateTicketPdf: (id) => invoke("api:repairs:generateTicketPdf", { id }),
	},
	inventory: {
		pickImage: () => invoke("api:inventory:pickImage"),
		saveCapturedImage: (dataUrl) =>
			invoke("api:inventory:saveCapturedImage", { dataUrl }),
		barcodePrinted: (payload) =>
			invoke("api:inventory:barcodePrinted", payload || {}),
		getAll: (filters = {}) => invoke("api:inventory:getAll", filters),
		categories: {
			getAll: () => invoke("api:inventory:categories:getAll"),
			create: (data) => invoke("api:inventory:categories:create", data),
			update: (id, data) =>
				invoke("api:inventory:categories:update", { id, data }),
			delete: (id) => invoke("api:inventory:categories:delete", { id }),
		},
		getById: (id) => invoke("api:inventory:getById", { id }),
		create: (data) => invoke("api:inventory:create", data),
		update: (id, data) => invoke("api:inventory:update", { id, data }),
		delete: (id) => invoke("api:inventory:delete", { id }),
		adjustStock: (id, adjustment, reason, note = null, metadata = {}) =>
			invoke("api:inventory:adjustStock", { id, adjustment, reason, note, metadata }),
		getLowStock: () => invoke("api:inventory:getLowStock"),
		getAdjustments: (filters = {}) => invoke("api:inventory:getAdjustments", filters),
		importCsv: () => invoke("api:inventory:importCsv"),
		exportCsv: () => invoke("api:inventory:exportCsv"),
	},
	sales: {
		getAll: (filters = {}) => invoke("api:sales:getAll", filters),
		getById: (id) => invoke("api:sales:getById", { id }),
		create: (cartData) => invoke("api:sales:create", cartData),
		park: (payload) => invoke("api:sales:park", payload),
		getParked: (filters = {}) => invoke("api:sales:getParked", filters),
		resumeParked: (id) => invoke("api:sales:resumeParked", { id }),
		deleteParked: (id) => invoke("api:sales:deleteParked", { id }),
		getLoyalty: (customerId) => invoke("api:sales:getLoyalty", { customerId }),
		void: (id) => invoke("api:sales:void", { id }),
	},
	invoices: {
		getAll: (filters = {}) => invoke("api:invoices:getAll", filters),
		getById: (id) => invoke("api:invoices:getById", { id }),
		create: (data) => invoke("api:invoices:create", data),
		update: (id, data) => invoke("api:invoices:update", { id, data }),
		delete: (id) => invoke("api:invoices:delete", { id }),
		print: (id) => invoke("api:invoices:print", { id }),
		generatePdf: (id) => invoke("api:invoices:generatePdf", { id }),
		updateStatus: (id, status) => invoke("api:invoices:updateStatus", { id, status }),
	},
	expenses: {
		getAll: (filters = {}) => invoke("api:expenses:getAll", filters),
		pickReceiptImage: () => invoke("api:expenses:pickReceiptImage"),
		create: (data) => invoke("api:expenses:create", data),
		update: (id, data) => invoke("api:expenses:update", { id, data }),
		delete: (id) => invoke("api:expenses:delete", { id }),
	},
	purchaseOrders: {
		getAll: (filters = {}) => invoke("api:purchaseOrders:getAll", filters),
		create: (data) => invoke("api:purchaseOrders:create", data),
		receive: (id) => invoke("api:purchaseOrders:receive", { id }),
	},
	reports: {
		getFinancialDashboard: (payload = {}) =>
			invoke("api:reports:getFinancialDashboard", payload),
		getDailySalesSummary: (payload = {}) =>
			invoke("api:reports:getDailySalesSummary", payload),
		getWeeklyReport: (payload = {}) => invoke("api:reports:getWeeklyReport", payload),
		getMonthlyProfitLoss: (payload = {}) =>
			invoke("api:reports:getMonthlyProfitLoss", payload),
		getIncomeStatement: (payload = {}) =>
			invoke("api:reports:getIncomeStatement", payload),
		getCashFlow: (payload = {}) => invoke("api:reports:getCashFlow", payload),
		getSalesDetail: (payload = {}) => invoke("api:reports:getSalesDetail", payload),
		getProductPerformance: (payload = {}) =>
			invoke("api:reports:getProductPerformance", payload),
		getRepairJobsFinancial: (payload = {}) =>
			invoke("api:reports:getRepairJobsFinancial", payload),
		getTaxReport: (payload = {}) => invoke("api:reports:getTaxReport", payload),
		getInventoryValuation: (payload = {}) =>
			invoke("api:reports:getInventoryValuation", payload),
		getExpenseFinancial: (payload = {}) =>
			invoke("api:reports:getExpenseFinancial", payload),
		getSupplierPurchasing: (payload = {}) =>
			invoke("api:reports:getSupplierPurchasing", payload),
		getCustomerRevenue: (payload = {}) =>
			invoke("api:reports:getCustomerRevenue", payload),
		getCashierShift: (payload = {}) => invoke("api:reports:getCashierShift", payload),
		getYearlySummary: (payload = {}) => invoke("api:reports:getYearlySummary", payload),
		getIncomeReport: (dateRange = {}) =>
			invoke("api:reports:getIncomeReport", { dateRange }),
		getExpenseReport: (dateRange = {}) =>
			invoke("api:reports:getExpenseReport", { dateRange }),
		getProfitLoss: (dateRange = {}) => invoke("api:reports:getProfitLoss", { dateRange }),
		getInventoryReport: () => invoke("api:reports:getInventoryReport"),
		getRepairPerformance: (dateRange = {}) =>
			invoke("api:reports:getRepairPerformance", { dateRange }),
		exportReport: (type, dateRange = {}, format = "pdf") =>
			invoke("api:reports:exportReport", { type, dateRange, format }),
	},
	audit: {
		getLogs: (filters = {}) => invoke("api:audit:getLogs", filters),
		getFilters: () => invoke("api:audit:getFilters"),
		getSummary: () => invoke("api:audit:getSummary"),
		getCashierActivity: () => invoke("api:audit:getCashierActivity"),
		exportCsv: (filters = {}) => invoke("api:audit:exportCsv", filters),
	},
	settings: {
		get: () => invoke("api:settings:get"),
		update: (data) => invoke("api:settings:update", data),
		backupDatabase: () => invoke("api:settings:backupDatabase"),
		pickReportFolder: () => invoke("api:settings:pickReportFolder"),
		restoreDatabase: (filePath) => invoke("api:settings:restoreDatabase", { filePath }),
	},
	appConfig: {
		get: () => invoke("api:appConfig:get"),
		update: (data) => invoke("api:appConfig:update", data),
	},
	technicians: {
		getAll: (filters = {}) => invoke("api:technicians:getAll", filters),
		create: (data) => invoke("api:technicians:create", data),
		update: (id, data) => invoke("api:technicians:update", { id, data }),
		delete: (id) => invoke("api:technicians:delete", { id }),
	},
	suppliers: {
		getAll: (filters = {}) => invoke("api:suppliers:getAll", filters),
		create: (data) => invoke("api:suppliers:create", data),
		update: (id, data) => invoke("api:suppliers:update", { id, data }),
		delete: (id) => invoke("api:suppliers:delete", { id }),
	},
	system: {
		getDatabasePath: () => invoke("api:system:getDatabasePath"),
	},
	onMenuAction: (callback) => {
		if (typeof callback !== "function") {
			return () => {};
		}

		const newRecordListener = () => callback("new-record");
		const focusSearchListener = () => callback("focus-search");

		ipcRenderer.on("menu:new-record", newRecordListener);
		ipcRenderer.on("menu:focus-search", focusSearchListener);

		return () => {
			ipcRenderer.removeListener("menu:new-record", newRecordListener);
			ipcRenderer.removeListener("menu:focus-search", focusSearchListener);
		};
	},
});
