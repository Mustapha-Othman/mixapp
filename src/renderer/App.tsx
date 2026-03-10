import {
	ArcElement,
	BarElement,
	CategoryScale,
	Chart as ChartJS,
	Legend,
	LinearScale,
	LineElement,
	PointElement,
	Tooltip,
} from "chart.js";
import { format } from "date-fns";
import { zodResolver } from "@hookform/resolvers/zod";
import {
	BarChart3,
	ClipboardList,
	FileText,
	Package,
	ReceiptText,
	Settings2,
	ShoppingCart,
	Users,
	Wrench,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import toast, { Toaster } from "react-hot-toast";
import { useLocation, useNavigate } from "react-router-dom";
import { useShallow } from "zustand/react/shallow";
import { z } from "zod";
import { createTranslator } from "../lib/lang";
import type {
	ApiListResult,
	AuthUser,
	Filters,
	InventoryItem,
	Numeric,
	PhoneFixProApi,
	RepairJob,
	UserRole,
} from "../types/database";
import AppGlobalModals from "./components/AppGlobalModals";
import AppDataEffects from "./components/AppDataEffects";
import AppRepairModal from "./components/AppRepairModal";
import BootLoading from "./components/BootLoading";
import Sidebar from "./components/Sidebar";
import TopBar from "./components/TopBar";
import WorkingIndicator from "./components/WorkingIndicator";
import CustomersPage from "./pages/Customers";
import DashboardPage from "./pages/Dashboard";
import ExpensesPage from "./pages/Expenses";
import InventoryPage from "./pages/Inventory";
import InvoicesPage from "./pages/Invoices";
import RepairJobDetailPage from "./pages/RepairJobDetail";
import RepairJobsPage from "./pages/RepairJobs";
import ReportsPage from "./pages/Reports";
import SalesPage from "./pages/Sales";
import SettingsPage from "./pages/Settings";
import useModalActions from "./hooks/useModalActions";
import { useAppActionsStore } from "./stores/appActionsStore";
import { useAuthStore } from "./stores/authStore";
import { useCustomerStore } from "./stores/customerStore";
import { useFormsStore } from "./stores/formsStore";
import { useInventoryStore } from "./stores/inventoryStore";
import { useOperationsStore } from "./stores/operationsStore";
import { usePosStore } from "./stores/posStore";
import { useRepairStore } from "./stores/repairStore";
import { useUiStore } from "./stores/uiStore";

ChartJS.register(
	CategoryScale,
	LinearScale,
	PointElement,
	LineElement,
	ArcElement,
	BarElement,
	Tooltip,
	Legend,
);

type PageKey =
	| "dashboard"
	| "repairs"
	| "repair-detail"
	| "customers"
	| "inventory"
	| "pos"
	| "invoices"
	| "expenses"
	| "reports"
	| "settings";

type ToastType = "success" | "error" | "info";

type SortOrder = "asc" | "desc";

const isValidOptionalPin = (value: string) => {
	const pin = `${value ?? ""}`.trim();
	return pin.length === 0 || /^\d{4,6}$/.test(pin);
};

const pinLoginSchema = z.object({
	username: z.string().min(3, "Username is required."),
	pin: z
		.string()
		.refine(isValidOptionalPin, "PIN must be empty or 4-6 digits."),
});

type PinLoginValues = z.infer<typeof pinLoginSchema>;

const PAGE_PATHS: Record<PageKey, string> = {
	dashboard: "/dashboard",
	repairs: "/repairs",
	"repair-detail": "/repair-detail",
	customers: "/customers",
	inventory: "/inventory",
	pos: "/pos",
	invoices: "/invoices",
	expenses: "/expenses",
	reports: "/reports",
	settings: "/settings",
};

const PATH_PAGES = Object.fromEntries(
	Object.entries(PAGE_PATHS).map(([page, path]) => [path, page]),
) as Record<string, PageKey>;

const NAV_ITEMS: Array<{
	key: PageKey;
	labelKey: string;
	icon: React.ReactNode;
}> = [
	{
		key: "dashboard",
		labelKey: "nav.dashboard",
		icon: <BarChart3 className="h-6 w-6" />,
	},
	{
		key: "repairs",
		labelKey: "nav.repairs",
		icon: <Wrench className="h-6 w-6" />,
	},
	{
		key: "customers",
		labelKey: "nav.customers",
		icon: <Users className="h-6 w-6" />,
	},
	{
		key: "inventory",
		labelKey: "nav.inventory",
		icon: <Package className="h-6 w-6" />,
	},
	{
		key: "pos",
		labelKey: "nav.pos",
		icon: <ShoppingCart className="h-6 w-6" />,
	},
	{
		key: "invoices",
		labelKey: "nav.invoices",
		icon: <ReceiptText className="h-6 w-6" />,
	},
	{
		key: "expenses",
		labelKey: "nav.expenses",
		icon: <ClipboardList className="h-6 w-6" />,
	},
	{
		key: "reports",
		labelKey: "nav.reports",
		icon: <FileText className="h-6 w-6" />,
	},
	{
		key: "settings",
		labelKey: "nav.settings",
		icon: <Settings2 className="h-6 w-6" />,
	},
];

const ROLE_PAGE_ACCESS: Record<UserRole, PageKey[]> = {
	ADMIN: [
		"dashboard",
		"repairs",
		"repair-detail",
		"customers",
		"inventory",
		"pos",
		"invoices",
		"expenses",
		"reports",
		"settings",
	],
	CASHIER: ["dashboard", "customers", "inventory", "pos", "invoices", "reports"],
	TECHNICIAN: [
		"dashboard",
		"repairs",
		"repair-detail",
		"customers",
		"inventory",
		"reports",
	],
};

const isRoleAllowed = (
	role: UserRole | null | undefined,
	allowed: UserRole[],
) => Boolean(role && allowed.includes(role));

const emptyResult = <T,>(): ApiListResult<T> => ({
	rows: [],
	total: 0,
	page: 1,
	pageSize: 25,
	totalPages: 1,
});

const toNumber = (value: Numeric, fallback = 0) => {
	const parsed = Number.parseFloat(`${value ?? ""}`);
	return Number.isFinite(parsed) ? parsed : fallback;
};

const money = (value: Numeric) =>
	new Intl.NumberFormat("en-EG", {
		style: "currency",
		currency: "EGP",
		maximumFractionDigits: 2,
	}).format(toNumber(value));

const safeDateLabel = (value: string | null | undefined) => {
	if (!value) {
		return "-";
	}
	const parsed = new Date(value);
	if (Number.isNaN(parsed.getTime())) {
		return "-";
	}
	return format(parsed, "yyyy-MM-dd HH:mm");
};

const toDateTimeInputValue = (value: string | null | undefined) => {
	if (!value) {
		return "";
	}
	const parsed = new Date(value);
	if (Number.isNaN(parsed.getTime())) {
		return "";
	}
	return format(parsed, "yyyy-MM-dd'T'HH:mm");
};

const HOUR_IN_MS = 60 * 60 * 1000;
const DAY_IN_MS = 24 * HOUR_IN_MS;

const asValidDate = (value: string | null | undefined) => {
	if (!value) {
		return null;
	}
	const parsed = new Date(value);
	return Number.isNaN(parsed.getTime()) ? null : parsed;
};

const pluralizeTimeUnit = (value: number, unit: "hour" | "day") =>
	`${value} ${unit}${value === 1 ? "" : "s"}`;

const formatTranslatedDayCount = (value: number, t: (key: string) => string) =>
	`${value} ${
		value === 1 ? t("time.unit.day.singular") : t("time.unit.day.plural")
	}`;

const formatElapsedRepairTime = (
	receivedAt: string | null | undefined,
	deliveredAt: string | null | undefined,
) => {
	const receivedDate = asValidDate(receivedAt);
	if (!receivedDate) {
		return "-";
	}
	const endDate = asValidDate(deliveredAt) || new Date();
	const diffMs = Math.max(0, endDate.getTime() - receivedDate.getTime());
	const days = Math.floor(diffMs / DAY_IN_MS);
	const hours = Math.floor((diffMs % DAY_IN_MS) / HOUR_IN_MS);
	if (days > 0) {
		return `${pluralizeTimeUnit(days, "day")} ${pluralizeTimeUnit(hours, "hour")}`;
	}
	return pluralizeTimeUnit(hours, "hour");
};

const formatRemainingDeliveryTime = (
	estimatedCompletionDate: string | null | undefined,
	deliveredAt: string | null | undefined,
	t: (key: string) => string,
) => {
	if (asValidDate(deliveredAt)) {
		return t("DELIVERED.devices");
	}
	const estimatedDate = asValidDate(estimatedCompletionDate);
	if (!estimatedDate) {
		return "-";
	}
	const diffMs = estimatedDate.getTime() - Date.now();
	const signedDays =
		diffMs > 0
			? Math.ceil(diffMs / DAY_IN_MS)
			: diffMs < 0
				? -Math.ceil(Math.abs(diffMs) / DAY_IN_MS)
				: 0;
	if (signedDays > 0) {
		return `${formatTranslatedDayCount(signedDays, t)} ${t("time.left")}`;
	}
	if (signedDays === 0) {
		return t("time.due.today");
	}
	return `${formatTranslatedDayCount(Math.abs(signedDays), t)} ${t(
		"time.overdue",
	)}`;
};

const getRemainingDeliveryDays = (
	estimatedCompletionDate: string | null | undefined,
	deliveredAt: string | null | undefined,
) => {
	if (asValidDate(deliveredAt)) {
		return null;
	}
	const estimatedDate = asValidDate(estimatedCompletionDate);
	if (!estimatedDate) {
		return null;
	}
	const diffMs = estimatedDate.getTime() - Date.now();
	return diffMs > 0
		? Math.ceil(diffMs / DAY_IN_MS)
		: diffMs < 0
			? -Math.ceil(Math.abs(diffMs) / DAY_IN_MS)
			: 0;
};

const getElapsedRepairDays = (
	receivedAt: string | null | undefined,
	deliveredAt: string | null | undefined,
) => {
	const receivedDate = asValidDate(receivedAt);
	if (!receivedDate) {
		return null;
	}
	const endDate = asValidDate(deliveredAt) || new Date();
	const diffMs = Math.max(0, endDate.getTime() - receivedDate.getTime());
	return Math.floor(diffMs / DAY_IN_MS);
};

const getApi = (): PhoneFixProApi => {
	if (!window.api) {
		throw new Error("`window.api` is unavailable. Check preload wiring.");
	}
	return window.api;
};

export default function App() {
	const api = useMemo(() => getApi(), []);
	const location = useLocation();
	const navigate = useNavigate();
	const searchInputRef = useRef<HTMLInputElement | null>(null);
	const inactivityTimeoutRef = useRef<number | null>(null);
	const isSessionLockedRef = useRef(false);
	const pageRef = useRef<PageKey>("dashboard");
	const finalizeSaleRef = useRef<() => void>(() => undefined);
	const clearCartRef = useRef<(requireConfirmation?: boolean) => void>(
		() => undefined,
	);
	const actionFunctionRefs = useRef<Record<string, (...args: any[]) => any>>(
		{},
	);
	const topSearchDebounceRef = useRef<number | null>(null);
	const activeTasksRef = useRef(0);
	const [sessionLockMinutes, setSessionLockMinutes] = useState(10);
	const [isSessionLocked, setIsSessionLocked] = useState(false);

	const {
		register: registerLoginField,
		handleSubmit: handleLoginSubmit,
		formState: { errors: loginErrors },
		reset: resetLoginForm,
	} = useForm<PinLoginValues>({
		resolver: zodResolver(pinLoginSchema),
		defaultValues: {
			username: "",
			pin: "",
		},
	});

	const {
		register: registerUnlockField,
		handleSubmit: handleUnlockSubmit,
		formState: { errors: unlockErrors },
		reset: resetUnlockForm,
	} = useForm<{ pin: string }>({
		resolver: zodResolver(
			z.object({
				pin: z
					.string()
					.refine(isValidOptionalPin, "PIN must be empty or 4-6 digits."),
			}),
		),
		defaultValues: {
			pin: "",
		},
	});
	type RequestKey =
		| "bootstrap"
		| "lowStock"
		| "customers"
		| "repairs"
		| "inventory"
		| "sales"
		| "invoices"
		| "expenses"
		| "settingsLists"
		| "reports"
		| "authUsers"
		| "repairDetail"
		| "customerDetail"
		| "invoiceDetail";
	const requestVersionRef = useRef<Record<RequestKey, number>>({
		bootstrap: 0,
		lowStock: 0,
		customers: 0,
		repairs: 0,
		inventory: 0,
		sales: 0,
		invoices: 0,
		expenses: 0,
		settingsLists: 0,
		reports: 0,
		authUsers: 0,
		repairDetail: 0,
		customerDetail: 0,
		invoiceDetail: 0,
	});

	const beginRequest = (key: RequestKey) => {
		const nextVersion = requestVersionRef.current[key] + 1;
		requestVersionRef.current[key] = nextVersion;
		return nextVersion;
	};

	const isLatestRequest = (key: RequestKey, requestVersion: number) =>
		requestVersionRef.current[key] === requestVersion;

	const invalidateAllRequests = () => {
		(Object.keys(requestVersionRef.current) as RequestKey[]).forEach((key) => {
			requestVersionRef.current[key] += 1;
		});
	};
	const {
		setSelectedRepairId,
		selectedRepair,
		setSelectedRepair,
	} = useRepairStore(
		useShallow((state) => ({
			setSelectedRepairId: state.setSelectedRepairId,
			selectedRepair: state.selectedRepair,
			setSelectedRepair: state.setSelectedRepair,
		})),
	);

	const {
		bootstrap,
		dashboard,
		expenses,
		lowStockCount,
	} = useOperationsStore(
		useShallow((state) => ({
			bootstrap: state.bootstrap,
			dashboard: state.dashboard,
			expenses: state.expenses,
			lowStockCount: state.lowStockItems.length,
		})),
	);
	const {
		authSession,
		setAuthSession,
		setAuthUsers,
		authUserForm,
		setAuthUserForm,
		passwordChangeForm,
		setPasswordChangeForm,
		resetAuthStore,
	} = useAuthStore(
		useShallow((state) => ({
			authSession: state.authSession,
			setAuthSession: state.setAuthSession,
			setAuthUsers: state.setAuthUsers,
			authUserForm: state.authUserForm,
			setAuthUserForm: state.setAuthUserForm,
			passwordChangeForm: state.passwordChangeForm,
			setPasswordChangeForm: state.setPasswordChangeForm,
			resetAuthStore: state.resetAuthStore,
		})),
	);
	const {
		page,
		setPage,
		isLoading,
		setIsLoading,
		isBootLoading,
		setIsBootLoading,
		uiTheme,
		uiLanguage,
		setIsSetupWizardOpen,
	} = useUiStore(
		useShallow((state) => ({
			page: state.page,
			setPage: state.setPage,
			isLoading: state.isLoading,
			setIsLoading: state.setIsLoading,
			isBootLoading: state.isBootLoading,
			setIsBootLoading: state.setIsBootLoading,
			uiTheme: state.uiTheme,
			uiLanguage: state.uiLanguage,
			setIsSetupWizardOpen: state.setIsSetupWizardOpen,
		})),
	);
	const {
		settingsForm,
		setSettingsForm,
		setDiagnosisDraft,
		setNotesDraft,
		setLaborCostDraft,
		setIsRevealingRepairPin,
	} = useFormsStore(
		useShallow((state) => ({
			settingsForm: state.settingsForm,
			setSettingsForm: state.setSettingsForm,
			setDiagnosisDraft: state.setDiagnosisDraft,
			setNotesDraft: state.setNotesDraft,
			setLaborCostDraft: state.setLaborCostDraft,
			setIsRevealingRepairPin: state.setIsRevealingRepairPin,
		})),
	);
	const {
		setPosCustomerId,
		posPaymentMethod,
		posDiscountMode,
		posDiscountValue,
		posTaxEnabled,
		posTaxRate,
		setPosDiscountValue,
		setPosTaxEnabled,
		setPosTaxRate,
		setPosNotes,
		setIsPosBarcodeMode,
		setIsPosScannerModalOpen,
		setIsPosFinalizeModalOpen,
		setIsPosHoldListModalOpen,
		setCashTendered,
		setSplitPayments,
		cart,
		setCart,
	} = usePosStore(
		useShallow((state) => ({
			setPosCustomerId: state.setPosCustomerId,
			posPaymentMethod: state.posPaymentMethod,
			posDiscountMode: state.posDiscountMode,
			posDiscountValue: state.posDiscountValue,
			posTaxEnabled: state.posTaxEnabled,
			posTaxRate: state.posTaxRate,
			setPosDiscountValue: state.setPosDiscountValue,
			setPosTaxEnabled: state.setPosTaxEnabled,
			setPosTaxRate: state.setPosTaxRate,
			setPosNotes: state.setPosNotes,
			setIsPosBarcodeMode: state.setIsPosBarcodeMode,
			setIsPosScannerModalOpen: state.setIsPosScannerModalOpen,
			setIsPosFinalizeModalOpen: state.setIsPosFinalizeModalOpen,
			setIsPosHoldListModalOpen: state.setIsPosHoldListModalOpen,
			setCashTendered: state.setCashTendered,
			setSplitPayments: state.setSplitPayments,
			cart: state.cart,
			setCart: state.setCart,
		})),
	);
	const patchAppActions = useAppActionsStore((state) => state.patchActions);
	const {
		openCreateCustomerModal,
		openEditCustomerModal,
		openCreateRepairModal,
		openEditRepairModal,
		closeInventoryModal,
		openCreateInventoryModal,
		openEditInventoryModal,
		openCreateInvoiceModal,
		openEditInvoiceModal,
		closeAllModals,
		openNewRecordForPage,
	} = useModalActions({ toNumber, toDateTimeInputValue });

	const isArabic = uiLanguage === "ar";
	const t = useMemo(() => createTranslator(uiLanguage), [uiLanguage]);
	const currentUser = authSession.user;
	const currentUserRole = currentUser?.role || null;
	const isAdmin = currentUserRole === "ADMIN";
	const canViewRepairs = isRoleAllowed(currentUserRole, [
		"ADMIN",
		"TECHNICIAN",
	]);
	const canViewPos = isRoleAllowed(currentUserRole, ["ADMIN", "CASHIER"]);
	const canViewExpenses = isRoleAllowed(currentUserRole, ["ADMIN"]);
	const canViewReports = isRoleAllowed(currentUserRole, [
		"ADMIN",
		"CASHIER",
		"TECHNICIAN",
	]);
	const allowedPages = useMemo(
		() => (currentUserRole ? ROLE_PAGE_ACCESS[currentUserRole] || [] : []),
		[currentUserRole],
	);
	const visibleNavItems = useMemo(
		() => NAV_ITEMS.filter((item) => allowedPages.includes(item.key)),
		[allowedPages],
	);

	useEffect(() => {
		pageRef.current = page;
	}, [page]);

	useEffect(() => {
		isSessionLockedRef.current = isSessionLocked;
	}, [isSessionLocked]);

	useEffect(() => {
		if (topSearchDebounceRef.current !== null) {
			window.clearTimeout(topSearchDebounceRef.current);
			topSearchDebounceRef.current = null;
		}
	}, [page]);

	useEffect(
		() => () => {
			if (topSearchDebounceRef.current !== null) {
				window.clearTimeout(topSearchDebounceRef.current);
				topSearchDebounceRef.current = null;
			}
			if (inactivityTimeoutRef.current !== null) {
				window.clearTimeout(inactivityTimeoutRef.current);
				inactivityTimeoutRef.current = null;
			}
		},
		[],
	);

	const addToast = (type: ToastType, message: string) => {
		if (type === "success") {
			toast.success(message);
			return;
		}
		if (type === "error") {
			toast.error(message);
			return;
		}
		toast(message);
	};

	const runTask = async <T,>(
		task: () => Promise<T>,
		successMessage?: string,
	) => {
		try {
			activeTasksRef.current += 1;
			setIsLoading(true);
			const result = await task();
			const isCancelled =
				typeof result === "object" &&
				result !== null &&
				"cancelled" in result &&
				(result as { cancelled?: boolean }).cancelled === true;
			if (successMessage && !isCancelled) {
				addToast("success", successMessage);
			}
			return result;
		} catch (error) {
			addToast(
				"error",
				error instanceof Error ? error.message : "Operation failed.",
			);
			return undefined as T | undefined;
		} finally {
			activeTasksRef.current = Math.max(0, activeTasksRef.current - 1);
			setIsLoading(activeTasksRef.current > 0);
		}
	};

	const mapTopSearchToQuery = useCallback(
		(value: string) => {
			switch (page) {
				case "repairs":
					useRepairStore
						.getState()
						.setRepairQuery((prev) => ({ ...prev, page: 1, search: value }));
					break;
				case "customers":
					useCustomerStore
						.getState()
						.setCustomerQuery((prev) => ({ ...prev, page: 1, search: value }));
					break;
				case "inventory":
					useInventoryStore
						.getState()
						.setInventoryQuery((prev) => ({ ...prev, page: 1, search: value }));
					break;
				case "pos":
					usePosStore.getState().setPosProductSearch(value);
					break;
				case "invoices":
					useOperationsStore
						.getState()
						.setInvoiceQuery((prev) => ({ ...prev, page: 1, search: value }));
					break;
				case "expenses":
					useOperationsStore
						.getState()
						.setExpenseQuery((prev) => ({ ...prev, page: 1, search: value }));
					break;
				default:
					break;
			}
		},
		[page],
	);
	const handleSidebarSelect = useCallback(
		(nextPage: string) => {
			const normalizedPage = nextPage as PageKey;
			const nextPath = PAGE_PATHS[normalizedPage] || PAGE_PATHS.dashboard;
			if (location.pathname !== nextPath) {
				navigate(nextPath);
			}
			setPage(normalizedPage);
			if (normalizedPage !== "repair-detail") {
				setSelectedRepairId(null);
			}
		},
		[location.pathname, navigate, setPage, setSelectedRepairId],
	);
	const handleTopSearchChange = useCallback(
		(value: string) => {
			if (topSearchDebounceRef.current !== null) {
				window.clearTimeout(topSearchDebounceRef.current);
			}
			topSearchDebounceRef.current = window.setTimeout(() => {
				mapTopSearchToQuery(value);
				topSearchDebounceRef.current = null;
			}, 220);
		},
		[mapTopSearchToQuery],
	);

	const refreshBootstrap = async (role: UserRole | null = currentUserRole) => {
		const requestVersion = beginRequest("bootstrap");
		const [payload, appConfig, dashboardPayload] = await Promise.all([
			api.bootstrap(),
			api.appConfig.get().catch(() => null),
			api.dashboard.getOverview().catch(() => null),
		]);
		if (!isLatestRequest("bootstrap", requestVersion)) {
			return;
		}
		useOperationsStore.getState().setBootstrap(payload);
		useOperationsStore
			.getState()
			.setDashboard((dashboardPayload as any) || payload.dashboard);
		setSettingsForm({
			shopName: payload.settings.shopName || "",
			address: payload.settings.address || "",
			phone: payload.settings.phone || "",
			email: payload.settings.email || "",
			defaultTaxRate: `${toNumber(payload.settings.defaultTaxRate, 0)}`,
			invoicePrefix: payload.settings.invoicePrefix || "INV",
			invoiceNotesTemplate: payload.settings.invoiceNotesTemplate || "",
			firstLaunchCompleted: payload.settings.firstLaunchCompleted,
		});
		setPosTaxEnabled(appConfig ? Boolean(appConfig.taxEnabled) : true);
		setPosTaxRate(
			`${
				appConfig
					? toNumber(appConfig.taxRate, toNumber(payload.settings.defaultTaxRate, 0))
					: toNumber(payload.settings.defaultTaxRate, 0)
			}`,
		);
		setIsSetupWizardOpen(role === "ADMIN" && payload.setupRequired);
	};

	const refreshLowStock = async () => {
		const requestVersion = beginRequest("lowStock");
		const rows = await api.inventory.getLowStock();
		if (!isLatestRequest("lowStock", requestVersion)) {
			return;
		}
		useOperationsStore.getState().setLowStockItems(rows);
	};

	const loadCustomers = async () => {
		const requestVersion = beginRequest("customers");
		const customerQuery = useCustomerStore.getState().customerQuery;
		const result = await api.customers.getAll(customerQuery as Filters);
		if (!isLatestRequest("customers", requestVersion)) {
			return;
		}
		useCustomerStore.getState().setCustomers(result);
	};

	const loadRepairs = async () => {
		const requestVersion = beginRequest("repairs");
		const repairQuery = useRepairStore.getState().repairQuery;
		const result = await api.repairs.getAll(repairQuery as Filters);
		if (!isLatestRequest("repairs", requestVersion)) {
			return;
		}
		useRepairStore.getState().setRepairs(result);
	};

	const loadInventory = async (pageSizeOverride?: number) => {
		const requestVersion = beginRequest("inventory");
		const inventoryQuery = useInventoryStore.getState().inventoryQuery;
		const result = await api.inventory.getAll({
			...inventoryQuery,
			...(pageSizeOverride ? { pageSize: pageSizeOverride } : {}),
		});
		if (!isLatestRequest("inventory", requestVersion)) {
			return;
		}
		useInventoryStore.getState().setInventory(result);
	};

	const loadSales = async () => {
		const requestVersion = beginRequest("sales");
		const salesQuery = useOperationsStore.getState().salesQuery;
		const result = await api.sales.getAll(salesQuery as Filters);
		if (!isLatestRequest("sales", requestVersion)) {
			return;
		}
		useOperationsStore.getState().setSales(result);
	};

	const loadInvoices = async () => {
		const requestVersion = beginRequest("invoices");
		const invoiceQuery = useOperationsStore.getState().invoiceQuery;
		const result = await api.invoices.getAll(invoiceQuery as Filters);
		if (!isLatestRequest("invoices", requestVersion)) {
			return;
		}
		useOperationsStore.getState().setInvoices(result);
	};

	const loadExpenses = async () => {
		const requestVersion = beginRequest("expenses");
		const expenseQuery = useOperationsStore.getState().expenseQuery;
		const result = await api.expenses.getAll(expenseQuery as Filters);
		if (!isLatestRequest("expenses", requestVersion)) {
			return;
		}
		useOperationsStore.getState().setExpenses(result);
	};

	const loadSettingsLists = async () => {
		const requestVersion = beginRequest("settingsLists");
		const [supplierResult, technicianResult] = await Promise.all([
			api.suppliers.getAll({ page: 1, pageSize: 200 }),
			api.technicians.getAll({ page: 1, pageSize: 200 }),
		]);
		if (!isLatestRequest("settingsLists", requestVersion)) {
			return;
		}
		useOperationsStore.getState().setSuppliers(supplierResult);
		useOperationsStore.getState().setTechnicians(technicianResult);
	};

	const loadReports = async (force = false) => {
		const requestVersion = beginRequest("reports");
		const { reportTab, reportRange } = useOperationsStore.getState();
		if (!force && !canViewReports) {
			useOperationsStore.getState().setReportData({});
			return;
		}
		if (reportTab === "audit-log" || reportTab === "cashier-activity") {
			useOperationsStore.getState().setReportData({});
			return;
		}
		const reportPayload = {
			startDate: reportRange.from,
			endDate: reportRange.to,
		};
		const report =
			reportTab === "daily-sales-summary"
				? await api.reports.getDailySalesSummary(reportPayload)
				: reportTab === "weekly-report"
					? await api.reports.getWeeklyReport(reportPayload)
					: reportTab === "monthly-profit-loss"
						? await api.reports.getMonthlyProfitLoss(reportPayload)
						: reportTab === "income-statement"
							? await api.reports.getIncomeStatement(reportPayload)
							: reportTab === "cash-flow"
								? await api.reports.getCashFlow(reportPayload)
								: reportTab === "sales-detail"
									? await api.reports.getSalesDetail(reportPayload)
									: reportTab === "product-performance"
										? await api.reports.getProductPerformance(reportPayload)
										: reportTab === "repair-jobs-financial"
											? await api.reports.getRepairJobsFinancial(reportPayload)
											: reportTab === "tax-report"
												? await api.reports.getTaxReport(reportPayload)
												: reportTab === "inventory-valuation"
													? await api.reports.getInventoryValuation(reportPayload)
													: reportTab === "expense-report"
														? await api.reports.getExpenseFinancial(reportPayload)
														: reportTab === "supplier-purchasing"
															? await api.reports.getSupplierPurchasing(reportPayload)
															: reportTab === "customer-revenue"
																? await api.reports.getCustomerRevenue(reportPayload)
																: reportTab === "cashier-shift"
																	? await api.reports.getCashierShift(reportPayload)
																	: reportTab === "yearly-summary"
																		? await api.reports.getYearlySummary(reportPayload)
																		: reportTab === "income"
																			? await api.reports.getIncomeStatement(reportPayload)
																			: reportTab === "expenses"
																				? await api.reports.getExpenseFinancial(reportPayload)
																				: reportTab === "profit-loss"
																					? await api.reports.getMonthlyProfitLoss(reportPayload)
																					: reportTab === "inventory"
																						? await api.reports.getInventoryValuation(reportPayload)
																						: await api.reports.getRepairJobsFinancial(reportPayload);
		if (!isLatestRequest("reports", requestVersion)) {
			return;
		}
		useOperationsStore.getState().setReportData(report);
	};

	const loadAuthUsers = async (role: UserRole | null = currentUserRole) => {
		const requestVersion = beginRequest("authUsers");
		if (role !== "ADMIN") {
			setAuthUsers([]);
			return;
		}
		const users = await api.auth.users.getAll();
		if (!isLatestRequest("authUsers", requestVersion)) {
			return;
		}
		setAuthUsers(users);
	};

	const clearAuthenticatedData = () => {
		invalidateAllRequests();
		activeTasksRef.current = 0;
		if (topSearchDebounceRef.current !== null) {
			window.clearTimeout(topSearchDebounceRef.current);
			topSearchDebounceRef.current = null;
		}
		setIsLoading(false);
		setIsSetupWizardOpen(false);
		useUiStore.getState().setTopSearch("");
		useUiStore.getState().setIsLowStockOpen(false);
		useCustomerStore.getState().resetCustomerStore();
		useRepairStore.getState().resetRepairStore();
		useInventoryStore.getState().resetInventoryStore();
		useOperationsStore.getState().resetOperationsStore();
		useFormsStore.getState().resetFormsStore();
		usePosStore.getState().resetPosStore();
		setAuthUsers([]);
		setPage("dashboard");
		if (location.pathname !== PAGE_PATHS.dashboard) {
			navigate(PAGE_PATHS.dashboard);
		}
	};

	const loadAuthenticatedData = async (role: UserRole) => {
		await refreshBootstrap(role);
		if (role === "TECHNICIAN") {
			useOperationsStore.getState().setReportTab("repair-jobs-financial");
		} else if (role === "CASHIER") {
			useOperationsStore.getState().setReportTab("daily-sales-summary");
		}
		const requests: Array<Promise<unknown>> = [
			refreshLowStock(),
			loadCustomers(),
			loadInventory(200),
			loadInvoices(),
			loadSettingsLists(),
		];
		if (isRoleAllowed(role, ["ADMIN", "TECHNICIAN"])) {
			requests.push(loadRepairs());
		} else {
			useRepairStore.getState().resetRepairStore();
		}
		if (isRoleAllowed(role, ["ADMIN", "CASHIER"])) {
			requests.push(loadSales());
		} else {
			useOperationsStore.getState().setSales(emptyResult());
		}
		if (role === "ADMIN") {
			requests.push(loadExpenses(), loadReports(true), loadAuthUsers(role));
		} else {
			useOperationsStore.getState().setExpenses(emptyResult());
			requests.push(loadReports(true));
			setAuthUsers([]);
		}
		await Promise.all(requests);
	};

	const submitLogin = handleLoginSubmit((values) => {
		void runTask(async () => {
			const session = await api.auth.loginPin(
				values.username.trim(),
				values.pin.trim(),
			);
			if (!session.authenticated || !session.user) {
				throw new Error("Login failed.");
			}
			const appConfig = await api.appConfig.get();
			setSessionLockMinutes(Math.max(1, Number(appConfig.sessionLockMinutes) || 10));
			setAuthSession(session);
			setIsSessionLocked(false);
			resetUnlockForm();
			resetLoginForm();
			setIsBootLoading(true);
			try {
				await loadAuthenticatedData(session.user.role);
			} finally {
				setIsBootLoading(false);
			}
		}, "Signed in.");
	});

	const submitUnlock = handleUnlockSubmit((values) => {
		const username = authSession.user?.username;
		if (!username) {
			return;
		}
		void runTask(async () => {
			const session = await api.auth.loginPin(username, values.pin.trim());
			if (!session.authenticated || !session.user) {
				throw new Error("Unlock failed.");
			}
			setAuthSession(session);
			setIsSessionLocked(false);
			resetUnlockForm();
		}, "Session unlocked.");
	});

	const handleLogout = () => {
		void runTask(async () => {
			await api.auth.logout();
			resetAuthStore();
			clearAuthenticatedData();
			setIsSessionLocked(false);
		}, "Signed out.");
	};

	const loadRepairDetail = async (repairId: number) => {
		const requestVersion = beginRequest("repairDetail");
		const detail = await api.repairs.getById(repairId);
		if (!isLatestRequest("repairDetail", requestVersion)) {
			return;
		}
		setSelectedRepair(detail);
		setDiagnosisDraft(detail.diagnosis || "");
		setNotesDraft(detail.internalNotes || "");
		setLaborCostDraft(`${toNumber(detail.laborCost, 0)}`);
	};

	const loadCustomerDetail = async (customerId: number) => {
		const requestVersion = beginRequest("customerDetail");
		const detail = await api.customers.getById(customerId);
		if (!isLatestRequest("customerDetail", requestVersion)) {
			return;
		}
		useCustomerStore.getState().setSelectedCustomer(detail);
	};

	const loadInvoiceDetail = async (invoiceId: number) => {
		const requestVersion = beginRequest("invoiceDetail");
		const detail = await api.invoices.getById(invoiceId);
		if (!isLatestRequest("invoiceDetail", requestVersion)) {
			return;
		}
		useOperationsStore.getState().setSelectedInvoice(detail);
	};

	useEffect(() => {
		const root = document.documentElement;
		root.setAttribute("data-theme", uiTheme);
		root.setAttribute("data-lang", uiLanguage);
		root.setAttribute("dir", isArabic ? "rtl" : "ltr");
		root.setAttribute("lang", uiLanguage);
		root.classList.toggle("dark", uiTheme === "dark");
		root.classList.toggle("light", uiTheme === "light");
		window.localStorage.setItem("phonefixpro.ui.theme", uiTheme);
		window.localStorage.setItem("phonefixpro.ui.language", uiLanguage);
	}, [uiTheme, uiLanguage, isArabic]);

	useEffect(() => {
		let isMounted = true;
		const boot = async () => {
			try {
				const appConfig = await api.appConfig.get();
				if (isMounted) {
					setSessionLockMinutes(
						Math.max(1, Number(appConfig.sessionLockMinutes) || 10),
					);
				}
				const session = await api.auth.status();
				if (!session.authenticated || !session.user) {
					resetAuthStore();
					clearAuthenticatedData();
					return;
				}
				setAuthSession(session);
				await loadAuthenticatedData(session.user.role);
			} catch (error) {
				if (isMounted) {
					addToast(
						"error",
						error instanceof Error ? error.message : "Failed to load app.",
					);
				}
			} finally {
				if (isMounted) {
					setIsBootLoading(false);
				}
			}
		};
		void boot();

		const unsubscribe = api.onMenuAction((menuEvent) => {
			if (menuEvent === "new-record") {
				openNewRecordForPage(pageRef.current);
				return;
			}
			searchInputRef.current?.focus();
		});

			const keyHandler = (event: KeyboardEvent) => {
				if (isSessionLockedRef.current) {
					return;
				}
				const activePage = pageRef.current;
				if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "n") {
					event.preventDefault();
					openNewRecordForPage(activePage);
				}
				if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "f") {
					event.preventDefault();
					searchInputRef.current?.focus();
				}
				if (event.key === "Escape") {
					closeAllModals();
					useUiStore.getState().setIsLowStockOpen(false);
				}
			if (activePage === "pos" && event.key === "F1") {
				event.preventDefault();
				const searchInput = document.getElementById("pos-product-search");
				if (searchInput instanceof HTMLInputElement) {
					searchInput.focus();
				}
			}
			if (activePage === "pos" && event.key === "F2") {
				event.preventDefault();
				setIsPosBarcodeMode(true);
				const barcodeInput = document.getElementById("pos-barcode-input");
				if (barcodeInput instanceof HTMLInputElement) {
					barcodeInput.focus();
				}
				actionFunctionRefs.current.openPosWebcamScanner?.();
			}
			if (activePage === "pos" && event.key === "F4") {
				event.preventDefault();
				actionFunctionRefs.current.holdSale?.();
			}
			if (activePage === "pos" && event.key === "F5") {
				event.preventDefault();
				actionFunctionRefs.current.openParkedSales?.();
			}
			if (activePage === "pos" && event.key === "F10") {
				event.preventDefault();
				finalizeSaleRef.current();
			}
			if (activePage === "pos" && event.key === "Delete") {
				const targetTag = (
					event.target as HTMLElement | null
				)?.tagName?.toLowerCase();
				if (targetTag === "input" || targetTag === "textarea") {
					return;
				}
				event.preventDefault();
				clearCartRef.current(true);
			}
		};
		window.addEventListener("keydown", keyHandler);

		return () => {
			isMounted = false;
			unsubscribe();
			window.removeEventListener("keydown", keyHandler);
		};
	}, []);

	useEffect(() => {
		const nextPath = location.pathname === "/" ? PAGE_PATHS.dashboard : location.pathname;
		const mappedPage = PATH_PAGES[nextPath];
		if (!mappedPage) {
			navigate(PAGE_PATHS.dashboard, { replace: true });
			return;
		}
		if (page !== mappedPage) {
			setPage(mappedPage);
		}
	}, [location.pathname, navigate, page, setPage]);

	useEffect(() => {
		if (!authSession.authenticated || !currentUserRole) {
			return;
		}
		if (!allowedPages.includes(page)) {
			const fallbackPage = allowedPages[0] || "dashboard";
			setPage(fallbackPage);
			navigate(PAGE_PATHS[fallbackPage], { replace: true });
		}
	}, [
		authSession.authenticated,
		currentUserRole,
		allowedPages,
		page,
		setPage,
		navigate,
	]);

	useEffect(() => {
		if (!authSession.authenticated || !authSession.user || isSessionLocked) {
			if (inactivityTimeoutRef.current !== null) {
				window.clearTimeout(inactivityTimeoutRef.current);
				inactivityTimeoutRef.current = null;
			}
			return;
		}
		const timeoutMs = Math.max(1, sessionLockMinutes) * 60 * 1000;
		const armTimer = () => {
			if (inactivityTimeoutRef.current !== null) {
				window.clearTimeout(inactivityTimeoutRef.current);
			}
			inactivityTimeoutRef.current = window.setTimeout(() => {
				setIsSessionLocked(true);
				resetUnlockForm();
				addToast("info", "Session locked due to inactivity.");
			}, timeoutMs);
		};
		const events = ["mousemove", "keydown", "mousedown", "touchstart", "scroll"];
		for (const eventName of events) {
			window.addEventListener(eventName, armTimer);
		}
		armTimer();
		return () => {
			for (const eventName of events) {
				window.removeEventListener(eventName, armTimer);
			}
			if (inactivityTimeoutRef.current !== null) {
				window.clearTimeout(inactivityTimeoutRef.current);
				inactivityTimeoutRef.current = null;
			}
		};
	}, [
		authSession.authenticated,
		authSession.user,
		isSessionLocked,
		sessionLockMinutes,
		resetUnlockForm,
	]);

	const showBootLoading = isBootLoading;
	const showLogin = !authSession.authenticated || !authSession.user;
	const showLockScreen = authSession.authenticated && Boolean(authSession.user) && isSessionLocked;
	const showDashboardLoading = !bootstrap || !dashboard;
	const loginView = (
		<div className="min-h-screen bg-[#0f0f10] text-[#f1f1f3]">
			<div className="mx-auto flex min-h-screen w-full max-w-md items-center px-6">
				<form
					onSubmit={submitLogin}
					className="w-full space-y-4 rounded-2xl border border-[#2a2a35] bg-[#1a1a1f] p-6"
				>
					<div>
						<p className="text-xs uppercase tracking-[0.2em] text-[#6b7280]">
							PhoneFixPro
						</p>
						<h1 className="mt-1 text-lg font-semibold">PIN Login</h1>
					</div>
					<input
						{...registerLoginField("username")}
						placeholder="Username"
						autoComplete="username"
						className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
					/>
					{loginErrors.username ? (
						<p className="text-xs text-[#ef4444]">{loginErrors.username.message}</p>
					) : null}
					<input
						{...registerLoginField("pin")}
						type="password"
						inputMode="numeric"
						pattern="\d*"
						maxLength={6}
						placeholder="PIN (optional)"
						autoComplete="one-time-code"
						className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
					/>
					{loginErrors.pin ? (
						<p className="text-xs text-[#ef4444]">{loginErrors.pin.message}</p>
					) : null}
					<div className="w-full flex justify-end">
						<button
							type="submit"
							className="w-fit rounded-md bg-[#6366f1] px-3 py-2 text-lg! font-medium text-white"
						>
							Unlock POS
						</button>
					</div>
					<p className="text-[11px] text-[#6b7280]">
						Default accounts: <code>admin / 1234</code> and <code>cashier / 1111</code>.
					</p>
				</form>
			</div>
			<Toaster position="top-right" />
			{isLoading ? <WorkingIndicator message={t("status.working")} /> : null}
		</div>
	);

	const lockView = (
		<div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0f0f10]/95 px-6">
			<form
				onSubmit={submitUnlock}
				className="w-full max-w-md space-y-4 rounded-2xl border border-[#2a2a35] bg-[#1a1a1f] p-6"
			>
				<div>
					<p className="text-xs uppercase tracking-[0.2em] text-[#6b7280]">Session Locked</p>
					<h2 className="mt-1 text-lg font-semibold text-[#f1f1f3]">
						{authSession.user?.displayName || authSession.user?.username}
					</h2>
				</div>
				<input
					{...registerUnlockField("pin")}
					type="password"
					inputMode="numeric"
					pattern="\d*"
					maxLength={6}
					placeholder="PIN (optional)"
					className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm text-[#f1f1f3]"
				/>
				{unlockErrors.pin ? (
					<p className="text-xs text-[#ef4444]">{unlockErrors.pin.message}</p>
				) : null}
				<div className="flex justify-end gap-2">
					<button
						type="button"
						onClick={handleLogout}
						className="rounded-md border border-[#2a2a35] px-3 py-2 text-xs text-[#9ca3af]"
					>
						Sign Out
					</button>
					<button
						type="submit"
						className="rounded-md bg-[#6366f1] px-3 py-2 text-xs font-medium text-white"
					>
						Unlock
					</button>
				</div>
			</form>
		</div>
	);

	const topSearchPlaceholder =
		page === "repairs"
			? t("top.search.repairs")
			: page === "customers"
				? t("top.search.customers")
				: page === "inventory"
					? t("top.search.inventory")
					: page === "pos"
						? t("top.search.pos")
						: page === "invoices"
							? t("top.search.invoices")
							: page === "expenses"
								? t("top.search.expenses")
								: t("top.search.default");

	const activePageTitle =
		page === "repair-detail"
			? `${t("page.repairDetail")}${selectedRepair ? ` • ${selectedRepair.ticketNumber}` : ""}`
			: t(
					visibleNavItems.find((item) => item.key === page)?.labelKey ||
						"app.title",
				);

	const openRepairDetail = (repairId: number) => {
		setSelectedRepairId(repairId);
		setPage("repair-detail");
		if (location.pathname !== PAGE_PATHS["repair-detail"]) {
			navigate(PAGE_PATHS["repair-detail"]);
		}
	};

	const toggleSelectedRepairPinVisibility = () => {
		if (!selectedRepair || !selectedRepair.hasPasswordPin) {
			return;
		}
		if (selectedRepair.passwordPin) {
			setSelectedRepair((prev) =>
				prev ? { ...prev, passwordPin: null } : prev,
			);
			return;
		}

		const repairId = selectedRepair.id;
		void runTask(async () => {
			setIsRevealingRepairPin(true);
			try {
				const revealed = await api.repairs.revealPin(repairId);
				setSelectedRepair((prev) => {
					if (!prev || prev.id !== repairId) {
						return prev;
					}
					return { ...prev, passwordPin: revealed.passwordPin };
				});
			} finally {
				setIsRevealingRepairPin(false);
			}
		});
	};

	const getRepairDurationLabel = (repair: RepairJob) =>
		formatElapsedRepairTime(repair.receivedAt, repair.deliveredAt);

	const getDeliveryRemainingLabel = (repair: RepairJob) =>
		formatRemainingDeliveryTime(
			repair.estimatedCompletionDate,
			repair.deliveredAt,
			t,
		);

	const getDeliveryRemainingClass = (repair: RepairJob) => {
		const daysLeft = getRemainingDeliveryDays(
			repair.estimatedCompletionDate,
			repair.deliveredAt,
		);
		if (daysLeft === null) {
			return repair.deliveredAt
				? "text-[#22c55e] font-semibold"
				: "text-[#9ca3af]";
		}
		if (daysLeft <= 1) {
			return "text-[#ef4444] font-semibold";
		}
		if (daysLeft <= 2) {
			return "text-[#f59e0b] font-semibold";
		}
		return "text-[#22c55e] font-semibold";
	};

	const getRepairDurationClass = (repair: RepairJob) => {
		const elapsedDays = getElapsedRepairDays(
			repair.receivedAt,
			repair.deliveredAt,
		);
		if (elapsedDays === null) {
			return "text-[#9ca3af]";
		}
		if (elapsedDays <= 1) {
			return "text-[#22c55e] font-semibold";
		}
		if (elapsedDays <= 2) {
			return "text-[#f59e0b] font-semibold";
		}
		return "text-[#ef4444] font-semibold";
	};

	const chartLabelColor = uiTheme === "light" ? "#141924" : "#f1f1f3";
	const chartMutedColor = uiTheme === "light" ? "#5f6a82" : "#6b7280";
	const chartSubtleColor = uiTheme === "light" ? "#74809a" : "#9ca3af";
	const chartGridColor = uiTheme === "light" ? "#d7dce8" : "#2a2a35";

	const chartLineData = useMemo(() => {
		const revenueChart = dashboard?.revenueChart || [];
		return {
			labels: revenueChart.map((item) => item.date.slice(5)),
			datasets: [
				{
					label: "Income",
					data: revenueChart.map((item) => item.income),
					borderColor: "#6366f1",
					backgroundColor: "rgba(99,102,241,0.24)",
					tension: 0.35,
					fill: true,
				},
				{
					label: "Expenses",
					data: revenueChart.map((item) => item.expenses),
					borderColor: "#ef4444",
					backgroundColor: "rgba(239,68,68,0.16)",
					tension: 0.35,
					fill: true,
				},
			],
		};
	}, [dashboard]);

	const topSellingChartData = useMemo(() => {
		const topSellingItems = dashboard?.topSellingItems || [];
		return {
			labels: topSellingItems.map((item) => item.name),
			datasets: [
				{
					label: "Revenue",
					data: topSellingItems.map((item) => item.revenue),
					backgroundColor: "rgba(99,102,241,0.7)",
					borderColor: "#6366f1",
					borderWidth: 1,
				},
			],
		};
	}, [dashboard]);

	const expensesByCategory = useMemo(
		() =>
			expenses.rows.reduce<Record<string, number>>((acc, item) => {
				const monthKey = format(new Date(item.paidAt), "yyyy-MM");
				if (monthKey === format(new Date(), "yyyy-MM")) {
					acc[item.category] =
						(acc[item.category] || 0) + toNumber(item.amount, 0);
				}
				return acc;
			}, {}),
		[expenses.rows],
	);

	const expenseDonutData = useMemo(
		() => ({
			labels: Object.keys(expensesByCategory),
			datasets: [
				{
					data: Object.values(expensesByCategory),
					backgroundColor: [
						"#6366f1",
						"#22c55e",
						"#f59e0b",
						"#ef4444",
						"#06b6d4",
						"#8b5cf6",
					],
				},
			],
		}),
		[expensesByCategory],
	);

	const cartSubtotal = useMemo(
		() => cart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0),
		[cart],
	);
	const cartItemDiscountTotal = useMemo(
		() =>
			cart.reduce((sum, item) => {
				const lineSubtotal = item.unitPrice * item.quantity;
				const rawDiscount = toNumber(item.discountValue, 0);
				const lineDiscount =
					item.discountMode === "percent"
						? Math.max(0, Math.min(100, rawDiscount)) * (lineSubtotal / 100)
						: rawDiscount;
				return sum + Math.max(0, Math.min(lineSubtotal, lineDiscount));
			}, 0),
		[cart],
	);
	const orderDiscountAmount = useMemo(() => {
		const baseAfterItemDiscount = Math.max(cartSubtotal - cartItemDiscountTotal, 0);
		const discountRawValue = toNumber(posDiscountValue, 0);
		return posDiscountMode === "percent"
			? Math.max(0, Math.min(100, discountRawValue)) * (baseAfterItemDiscount / 100)
			: discountRawValue;
	}, [cartSubtotal, cartItemDiscountTotal, posDiscountMode, posDiscountValue]);
	const computedDiscount = useMemo(
		() => Math.max(0, cartItemDiscountTotal + orderDiscountAmount),
		[cartItemDiscountTotal, orderDiscountAmount],
	);
	const computedTax = useMemo(() => {
		if (!posTaxEnabled) {
			return 0;
		}
		const taxRate = Math.max(0, toNumber(posTaxRate, 0));
		const taxableBase = Math.max(cartSubtotal - computedDiscount, 0);
		return taxableBase * (taxRate / 100);
	}, [cartSubtotal, computedDiscount, posTaxEnabled, posTaxRate]);
	const cartFinal = useMemo(
		() => Math.max(cartSubtotal - computedDiscount + computedTax, 0),
		[cartSubtotal, computedDiscount, computedTax],
	);

	const addProductToCart = (item: InventoryItem) => {
		if (item.quantity <= 0) {
			return;
		}

		setCart((prev) => {
			const existing = prev.find((entry) => entry.inventoryItemId === item.id);
			if (existing) {
				return prev.map((entry) =>
					entry.inventoryItemId === item.id
						? {
								...entry,
								imagePath: item.imagePath || entry.imagePath,
								quantity: Math.min(entry.quantity + 1, item.quantity),
							}
						: entry,
				);
			}
			return [
				...prev,
				{
					inventoryItemId: item.id,
					name: item.name,
					sku: item.sku,
					imagePath: item.imagePath || null,
					quantity: 1,
					unitPrice: toNumber(item.sellPrice, 0),
					discountMode: "fixed",
					discountValue: 0,
					available: item.quantity,
				},
			];
		});
	};

	const updateCartQuantity = (inventoryItemId: number, quantity: number) => {
		setCart((prev) =>
			prev
				.map((item) =>
					item.inventoryItemId === inventoryItemId
						? {
								...item,
								quantity: Math.max(1, Math.min(item.available, quantity)),
							}
						: item,
				)
				.filter((item) => item.quantity > 0),
		);
	};

	const updateCartUnitPrice = (inventoryItemId: number, unitPrice: number) => {
		setCart((prev) =>
			prev.map((item) =>
				item.inventoryItemId === inventoryItemId
					? {
							...item,
							unitPrice: Math.max(0, toNumber(unitPrice, item.unitPrice)),
						}
					: item,
			),
		);
	};

	const updateCartItemDiscount = (
		inventoryItemId: number,
		discountMode: "fixed" | "percent",
		discountValue: number,
	) => {
		setCart((prev) =>
			prev.map((item) =>
				item.inventoryItemId === inventoryItemId
					? {
							...item,
							discountMode,
							discountValue: Math.max(0, toNumber(discountValue, 0)),
						}
					: item,
			),
		);
	};

	const removeFromCart = (inventoryItemId: number) => {
		setCart((prev) =>
			prev.filter((item) => item.inventoryItemId !== inventoryItemId),
		);
	};

	const clearCart = (requireConfirmation = true) => {
		if (cart.length < 1) {
			return;
		}
		if (requireConfirmation && !window.confirm("Clear current cart?")) {
			return;
		}
		setCart([]);
		setPosDiscountValue("0");
		setPosNotes("");
		setPosCustomerId("");
		setSplitPayments([]);
		setCashTendered("");
	};

	const addProductByBarcode = (rawCode: string) => {
		const code = rawCode.trim().toLowerCase();
		if (!code) {
			return;
		}
		const inventoryRows = useInventoryStore.getState().inventory.rows;
		const matched = inventoryRows.find((item) => {
			const barcode = `${item.barcode || ""}`.trim().toLowerCase();
			const sku = `${item.sku || ""}`.trim().toLowerCase();
			return barcode === code || sku === code;
		});
		if (!matched) {
			addToast("error", `No product found for code "${rawCode}".`);
			return;
		}
		if (matched.quantity <= 0) {
			addToast("error", `${matched.name} is out of stock.`);
			return;
		}
		addProductToCart(matched);
	};

	const finalizeSale = () => {
		if (cart.length < 1) {
			addToast("error", "Add at least one item to cart.");
			return;
		}
		if (!posPaymentMethod) {
			addToast("error", "Select a payment method.");
			return;
		}
		setIsPosFinalizeModalOpen(true);
	};
	const holdSale = () => {
		if (cart.length < 1) {
			addToast("error", "Add at least one item to hold.");
			return;
		}
		void runTask(async () => {
			await api.sales.park({
				customerId: usePosStore.getState().posCustomerId
					? Number(usePosStore.getState().posCustomerId)
					: null,
				cart,
				discountMode: posDiscountMode,
				discountValue: toNumber(posDiscountValue, 0),
				discountAmount: computedDiscount,
				notes: usePosStore.getState().posNotes,
				paymentDraft: {
					method: posPaymentMethod,
					taxEnabled: posTaxEnabled,
					taxRate: toNumber(posTaxRate, 0),
					split: usePosStore.getState().splitPayments,
					cashTendered: usePosStore.getState().cashTendered,
				},
			});
			clearCart(false);
		}, "Sale held.");
	};
	const openParkedSales = () => {
		setIsPosHoldListModalOpen(true);
	};
	const openPosWebcamScanner = () => {
		setIsPosScannerModalOpen(true);
	};
	finalizeSaleRef.current = finalizeSale;
	clearCartRef.current = clearCart;

	const exportReport = (formatType: "pdf" | "csv") => {
		if (!canViewReports) {
			addToast("error", "You are not allowed to export reports.");
			return;
		}
		void runTask(async () => {
			const { reportTab, reportRange } = useOperationsStore.getState();
			await api.reports.exportReport(reportTab, reportRange, formatType);
		}, `Report export started (${formatType.toUpperCase()}).`);
	};

	const saveSettings = () => {
		if (!isAdmin) {
			addToast("error", "Only admin users can update settings.");
			return;
		}
		void runTask(async () => {
			await api.settings.update({
				...settingsForm,
				defaultTaxRate: Number(settingsForm.defaultTaxRate),
			});
			await refreshBootstrap();
		}, "Settings updated.");
	};

	const createUserAccount = () => {
		void runTask(async () => {
			if (!authUserForm.username.trim()) {
				throw new Error("Username is required.");
			}
			if (!isValidOptionalPin(authUserForm.password)) {
				throw new Error("PIN must be empty or 4-6 digits.");
			}
			await api.auth.users.create({
				username: authUserForm.username.trim(),
				displayName: authUserForm.displayName.trim(),
				pin: authUserForm.password.trim(),
				role: authUserForm.role,
			});
			setAuthUserForm({
				username: "",
				displayName: "",
				password: "",
				role: "CASHIER",
			});
			await loadAuthUsers("ADMIN");
		}, "User account created.");
	};

	const toggleUserActivation = (user: AuthUser) => {
		void runTask(
			async () => {
				await api.auth.users.update(user.id, { isActive: !user.isActive });
				await loadAuthUsers("ADMIN");
			},
			user.isActive ? "User deactivated." : "User activated.",
		);
	};

	const deleteUserAccount = (user: AuthUser) => {
		void runTask(async () => {
			await api.auth.users.delete(user.id);
			await loadAuthUsers("ADMIN");
		}, "User deleted.");
	};

	const changeMyPassword = () => {
		void runTask(async () => {
			if (
				!isValidOptionalPin(passwordChangeForm.currentPassword) ||
				!isValidOptionalPin(passwordChangeForm.nextPassword)
			) {
				throw new Error("PIN must be empty or 4-6 digits.");
			}
			const response = await api.auth.changePassword(
				passwordChangeForm.currentPassword.trim(),
				passwordChangeForm.nextPassword.trim(),
			);
			if (response.user) {
				setAuthSession({ authenticated: true, user: response.user });
			}
			setPasswordChangeForm({ currentPassword: "", nextPassword: "" });
		}, "PIN updated.");
	};

	const setSort = <T extends { sortBy: string; sortOrder: SortOrder }>(
		setter: (value: T | ((previous: T) => T)) => void,
		field: string,
	) => {
		setter((prev) => ({
			...prev,
			sortBy: field,
			sortOrder:
				prev.sortBy === field && prev.sortOrder === "asc" ? "desc" : "asc",
		}));
	};

	actionFunctionRefs.current = {
		addToast,
		addProductByBarcode,
		addProductToCart,
		clearCart,
		changeMyPassword,
		closeInventoryModal,
		createUserAccount,
		deleteUserAccount,
		exportReport,
		finalizeSale,
		holdSale,
		getDeliveryRemainingClass,
		getDeliveryRemainingLabel,
		getRepairDurationClass,
		getRepairDurationLabel,
		loadCustomers,
		loadExpenses,
		loadInventory,
		loadInvoiceDetail,
		loadInvoices,
		loadRepairDetail,
		loadRepairs,
		loadSettingsLists,
		money,
		openCreateCustomerModal,
		openCreateInventoryModal,
		openCreateInvoiceModal,
		openCreateRepairModal,
		openEditCustomerModal,
		openEditInventoryModal,
		openEditInvoiceModal,
		openEditRepairModal,
		openParkedSales,
		openPosWebcamScanner,
		openRepairDetail,
		removeFromCart,
		refreshBootstrap,
		refreshLowStock,
		runTask,
		safeDateLabel,
		saveSettings,
		setPage,
		setSort,
		toggleUserActivation,
		toggleSelectedRepairPinVisibility,
		toNumber,
		updateCartItemDiscount,
		updateCartQuantity,
		updateCartUnitPrice,
	};

	const stableActionFns = useMemo(
		() => ({
			addToast: (...args: any[]) =>
				actionFunctionRefs.current.addToast(...args),
			addProductByBarcode: (...args: any[]) =>
				actionFunctionRefs.current.addProductByBarcode(...args),
			addProductToCart: (...args: any[]) =>
				actionFunctionRefs.current.addProductToCart(...args),
			clearCart: (...args: any[]) =>
				actionFunctionRefs.current.clearCart(...args),
			changeMyPassword: (...args: any[]) =>
				actionFunctionRefs.current.changeMyPassword(...args),
			closeInventoryModal: (...args: any[]) =>
				actionFunctionRefs.current.closeInventoryModal(...args),
			createUserAccount: (...args: any[]) =>
				actionFunctionRefs.current.createUserAccount(...args),
			deleteUserAccount: (...args: any[]) =>
				actionFunctionRefs.current.deleteUserAccount(...args),
			exportReport: (...args: any[]) =>
				actionFunctionRefs.current.exportReport(...args),
			finalizeSale: (...args: any[]) =>
				actionFunctionRefs.current.finalizeSale(...args),
			holdSale: (...args: any[]) =>
				actionFunctionRefs.current.holdSale(...args),
			getDeliveryRemainingClass: (...args: any[]) =>
				actionFunctionRefs.current.getDeliveryRemainingClass(...args),
			getDeliveryRemainingLabel: (...args: any[]) =>
				actionFunctionRefs.current.getDeliveryRemainingLabel(...args),
			getRepairDurationClass: (...args: any[]) =>
				actionFunctionRefs.current.getRepairDurationClass(...args),
			getRepairDurationLabel: (...args: any[]) =>
				actionFunctionRefs.current.getRepairDurationLabel(...args),
			loadCustomers: (...args: any[]) =>
				actionFunctionRefs.current.loadCustomers(...args),
			loadExpenses: (...args: any[]) =>
				actionFunctionRefs.current.loadExpenses(...args),
			loadInventory: (...args: any[]) =>
				actionFunctionRefs.current.loadInventory(...args),
			loadInvoiceDetail: (...args: any[]) =>
				actionFunctionRefs.current.loadInvoiceDetail(...args),
			loadInvoices: (...args: any[]) =>
				actionFunctionRefs.current.loadInvoices(...args),
			loadRepairDetail: (...args: any[]) =>
				actionFunctionRefs.current.loadRepairDetail(...args),
			loadRepairs: (...args: any[]) =>
				actionFunctionRefs.current.loadRepairs(...args),
			loadSettingsLists: (...args: any[]) =>
				actionFunctionRefs.current.loadSettingsLists(...args),
			money: (...args: any[]) => actionFunctionRefs.current.money(...args),
			openCreateCustomerModal: (...args: any[]) =>
				actionFunctionRefs.current.openCreateCustomerModal(...args),
			openCreateInventoryModal: (...args: any[]) =>
				actionFunctionRefs.current.openCreateInventoryModal(...args),
			openCreateInvoiceModal: (...args: any[]) =>
				actionFunctionRefs.current.openCreateInvoiceModal(...args),
			openCreateRepairModal: (...args: any[]) =>
				actionFunctionRefs.current.openCreateRepairModal(...args),
			openEditCustomerModal: (...args: any[]) =>
				actionFunctionRefs.current.openEditCustomerModal(...args),
			openEditInventoryModal: (...args: any[]) =>
				actionFunctionRefs.current.openEditInventoryModal(...args),
			openEditInvoiceModal: (...args: any[]) =>
				actionFunctionRefs.current.openEditInvoiceModal(...args),
			openEditRepairModal: (...args: any[]) =>
				actionFunctionRefs.current.openEditRepairModal(...args),
			openParkedSales: (...args: any[]) =>
				actionFunctionRefs.current.openParkedSales(...args),
			openPosWebcamScanner: (...args: any[]) =>
				actionFunctionRefs.current.openPosWebcamScanner(...args),
			openRepairDetail: (...args: any[]) =>
				actionFunctionRefs.current.openRepairDetail(...args),
			removeFromCart: (...args: any[]) =>
				actionFunctionRefs.current.removeFromCart(...args),
			refreshBootstrap: (...args: any[]) =>
				actionFunctionRefs.current.refreshBootstrap(...args),
			refreshLowStock: (...args: any[]) =>
				actionFunctionRefs.current.refreshLowStock(...args),
			runTask: (...args: any[]) => actionFunctionRefs.current.runTask(...args),
			safeDateLabel: (...args: any[]) =>
				actionFunctionRefs.current.safeDateLabel(...args),
			saveSettings: (...args: any[]) =>
				actionFunctionRefs.current.saveSettings(...args),
			setPage: (...args: any[]) => actionFunctionRefs.current.setPage(...args),
			setSort: (...args: any[]) => actionFunctionRefs.current.setSort(...args),
			toggleUserActivation: (...args: any[]) =>
				actionFunctionRefs.current.toggleUserActivation(...args),
			toggleSelectedRepairPinVisibility: (...args: any[]) =>
				actionFunctionRefs.current.toggleSelectedRepairPinVisibility(...args),
			toNumber: (...args: any[]) =>
				actionFunctionRefs.current.toNumber(...args),
			updateCartQuantity: (...args: any[]) =>
				actionFunctionRefs.current.updateCartQuantity(...args),
			updateCartItemDiscount: (...args: any[]) =>
				actionFunctionRefs.current.updateCartItemDiscount(...args),
			updateCartUnitPrice: (...args: any[]) =>
				actionFunctionRefs.current.updateCartUnitPrice(...args),
		}),
		[],
	);

	const staticAppActions = useMemo(
		() => ({
			...stableActionFns,
			api,
		}),
		[stableActionFns, api],
	);
	const dynamicAppActions = useMemo(
		() => ({
			cartFinal,
			cartSubtotal,
			chartGridColor,
			chartLabelColor,
			chartLineData,
			chartMutedColor,
			chartSubtleColor,
			computedDiscount,
			computedTax,
			currentUser,
			expenseDonutData,
			expensesByCategory,
			isAdmin,
			t,
			topSellingChartData,
		}),
		[
			cartFinal,
			cartSubtotal,
			chartGridColor,
			chartLabelColor,
			chartLineData,
			chartMutedColor,
			chartSubtleColor,
			computedDiscount,
			computedTax,
			currentUser,
			expenseDonutData,
			expensesByCategory,
			isAdmin,
			t,
			topSellingChartData,
		],
	);

	useEffect(() => {
		patchAppActions(staticAppActions);
	}, [patchAppActions, staticAppActions]);

	useEffect(() => {
		patchAppActions(dynamicAppActions);
	}, [patchAppActions, dynamicAppActions]);

	const renderPage = () => {
		if (page === "dashboard") {
			return <DashboardPage />;
		}
		if (page === "repairs") {
			return <RepairJobsPage />;
		}
		if (page === "repair-detail") {
			return <RepairJobDetailPage />;
		}
		if (page === "customers") {
			return <CustomersPage />;
		}
		if (page === "inventory") {
			return <InventoryPage />;
		}
		if (page === "pos") {
			return <SalesPage />;
		}
		if (page === "invoices") {
			return <InvoicesPage />;
		}
		if (page === "expenses") {
			return <ExpensesPage />;
		}
		if (page === "reports") {
			return <ReportsPage />;
		}
		return <SettingsPage />;
	};

	if (showBootLoading) {
		return <BootLoading message={t("app.loading")} />;
	}
	if (showLogin || !authSession.user) {
		return loginView;
	}
	if (showDashboardLoading) {
		return <BootLoading message={t("app.loading")} />;
	}
	const authenticatedUser = authSession.user;

	return (
		<div
			dir={isArabic ? "rtl" : "ltr"}
			className="min-h-screen bg-[#0f0f10] text-[#f1f1f3]"
		>
			<AppDataEffects
				isBootLoading={isBootLoading}
				isAuthenticated={authSession.authenticated}
				page={page}
				canViewRepairs={canViewRepairs}
				canViewPos={canViewPos}
				canViewExpenses={canViewExpenses}
				canViewReports={canViewReports}
				isAdmin={isAdmin}
				loadCustomers={loadCustomers}
				loadRepairs={loadRepairs}
				loadInventory={loadInventory}
				loadSales={loadSales}
				loadInvoices={loadInvoices}
				loadExpenses={loadExpenses}
				loadReports={loadReports}
				loadAuthUsers={loadAuthUsers}
				loadRepairDetail={loadRepairDetail}
				loadCustomerDetail={loadCustomerDetail}
				loadInvoiceDetail={loadInvoiceDetail}
			/>

			<Sidebar
				items={visibleNavItems}
				activePage={page}
				isArabic={isArabic}
				lowStockCount={lowStockCount}
				authUser={authenticatedUser}
				onSelect={handleSidebarSelect}
				onLogout={handleLogout}
				t={t}
			/>

			<div>
				<TopBar
					title={activePageTitle}
					searchPlaceholder={topSearchPlaceholder}
					isArabic={isArabic}
					searchInputRef={searchInputRef}
					onSearchChange={handleTopSearchChange}
					t={t}
				/>

				<main className="px-6 py-5">{renderPage()}</main>
			</div>

			<Toaster position="top-right" />

			{isLoading ? <WorkingIndicator message={t("status.working")} /> : null}

			<AppGlobalModals />

			<AppRepairModal />
			{showLockScreen ? lockView : null}

		</div>
	);
}
