import { zodResolver } from "@hookform/resolvers/zod";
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
import {
	AlertTriangle,
	ArrowLeftToLine,
	BarChart3,
	ClipboardList,
	FileText,
	Globe,
	GlobeX,
	HandCoins,
	Import,
	Info,
	Package,
	ReceiptText,
	RefreshCcw,
	RotateCcw,
	Settings2,
	ShoppingCart,
	Smartphone,
	Users,
	Wrench,
} from "lucide-react";
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import toast, { Toaster } from "react-hot-toast";
import { useLocation, useNavigate } from "react-router-dom";
import { z } from "zod";
import { useShallow } from "zustand/react/shallow";
import { formatHumanDateTime } from "../lib/dateTime";
import { createTranslator, localizeErrorMessage, normalizeError } from "../lib/lang";
import type {
	ApiListResult,
	AppConfig,
	AuthUser,
	Customer,
	DataChangeEvent,
	Filters,
	InventoryItem,
	LicenseStatus,
	RepairJob,
	UnoLiteSystemApi,
	UserRole,
} from "../types/database";
import AppDataEffects from "./components/AppDataEffects";
import BootLoading from "./components/BootLoading";
import TopBar from "./components/TopBar";
import WorkingIndicator from "./components/WorkingIndicator";
import useModalActions from "./hooks/useModalActions";
import {
	QUICK_ACTION_BY_CHANNEL,
	QUICK_ACTIONS,
	type QuickActionChannel,
	type QuickActionDefinition,
} from "./quickActions";
import { type AppActionFunctions, useAppActionsStore } from "./stores/appActionsStore";
import { useAuthStore } from "./stores/authStore";
import { useCustomerStore } from "./stores/customerStore";
import { useFormsStore } from "./stores/formsStore";
import { useInventoryStore } from "./stores/inventoryStore";
import { useOperationsStore } from "./stores/operationsStore";
import { usePosStore } from "./stores/posStore";
import { useRepairStore } from "./stores/repairStore";
import { useUiStore } from "./stores/uiStore";
import { translateExpenseCategory } from "./utils/expenseCategoryLabel";

const AppGlobalModals = lazy(() => import("./components/AppGlobalModals"));
const AppRepairModal = lazy(() => import("./components/AppRepairModal"));
const AboutPage = lazy(() => import("./pages/About"));
const CustomersPage = lazy(() => import("./pages/Customers"));
const DashboardPage = lazy(() => import("./pages/Dashboard"));
const DebtsPage = lazy(() => import("./pages/Debts.tsx"));
const ElectronicServicesPage = lazy(() => import("./pages/ElectronicServices"));
const ExpensesPage = lazy(() => import("./pages/Expenses"));
const InventoryWorkspacePage = lazy(() => import("./pages/InventoryWorkspace"));
const InvoicesPage = lazy(() => import("./pages/Invoices"));
const RefundsPage = lazy(() => import("./pages/Refunds"));
const RepairJobDetailPage = lazy(() => import("./pages/RepairJobDetail"));
const RepairJobsPage = lazy(() => import("./pages/RepairJobs"));
const ReportsPage = lazy(() => import("./pages/Reports"));
const SalesPage = lazy(() => import("./pages/Sales"));
const SettingsPage = lazy(() => import("./pages/Settings"));

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, ArcElement, BarElement, Tooltip, Legend);

type PageKey =
	| "dashboard"
	| "repairs"
	| "repair-detail"
	| "customers"
	| "inventory"
	| "purchase-orders"
	| "pos"
	| "invoices"
	| "refunds"
	| "expenses"
	| "debts"
	| "electronic-services"
	| "reports"
	| "settings"
	| "about";

export type TopLevelPageKey =
	| "dashboard"
	| "repairs"
	| "inventory"
	| "customers"
	| "pos"
	| "invoices"
	| "expenses"
	| "debts"
	| "electronic-services"
	| "reports"
	| "settings"
	| "about";

type ToastType = "success" | "error" | "info";

type SortOrder = "asc" | "desc";
type DuplicateCustomerConflict = {
	customerId: number | null;
	customerName: string;
	phone: string;
};
const NON_TEXT_INPUT_TYPES = new Set([
	"button",
	"checkbox",
	"color",
	"file",
	"hidden",
	"image",
	"radio",
	"range",
	"reset",
	"submit",
]);

const isEditableShortcutTarget = (target: EventTarget | null) => {
	if (!(target instanceof HTMLElement)) {
		return false;
	}
	if (target.isContentEditable) {
		return true;
	}
	const tagName = target.tagName.toLowerCase();
	if (tagName === "textarea" || tagName === "select") {
		return true;
	}
	if (target instanceof HTMLInputElement) {
		return !NON_TEXT_INPUT_TYPES.has(target.type);
	}
	return false;
};
const LOCALIZED_DIGITS_REGEX = /[٠-٩۰-۹]/;
const ARABIC_INDIC_DIGITS_REGEX = /[٠-٩]/g;
const EXTENDED_ARABIC_INDIC_DIGITS_REGEX = /[۰-۹]/g;

const normalizeLocalizedDigits = (value: string | number | null | undefined) =>
	`${value ?? ""}`
		.replace(ARABIC_INDIC_DIGITS_REGEX, (digit) => `${digit.charCodeAt(0) - 0x0660}`)
		.replace(EXTENDED_ARABIC_INDIC_DIGITS_REGEX, (digit) => `${digit.charCodeAt(0) - 0x06f0}`);

const formatDateInputValue = (date: Date) => {
	const year = date.getFullYear();
	const month = `${date.getMonth() + 1}`.padStart(2, "0");
	const day = `${date.getDate()}`.padStart(2, "0");
	return `${year}-${month}-${day}`;
};

const getDefaultDebitDueDate = () => {
	const date = new Date();
	date.setDate(date.getDate() + 7);
	return formatDateInputValue(date);
};

const normalizeRawErrorText = (message: string) =>
	`${message ?? ""}`
		.trim()
		.replace(/^Error:\s*/i, "")
		.replace(/^Error invoking remote method ["'][^"']+["']:\s*/i, "")
		.replace(/^Error invoking remote method [^:]+:\s*/i, "")
		.replace(/^Error:\s*/i, "")
		.split(/\r?\n/)[0]
		.trim();

const parseDuplicateCustomerConflict = (message: string): DuplicateCustomerConflict | null => {
	const normalizedMessage = normalizeRawErrorText(message);
	const match = normalizedMessage.match(
		/^Phone number "(.+?)" is already used by customer "(.+?)"(?: \(ID:\s*(\d+)\))?\.?$/i,
	);
	if (!match) {
		return null;
	}
	const parsedCustomerId = Number.parseInt(match[3] || "", 10);
	return {
		phone: `${match[1] || ""}`.trim(),
		customerName: `${match[2] || ""}`.trim(),
		customerId: Number.isInteger(parsedCustomerId) && parsedCustomerId > 0 ? parsedCustomerId : null,
	};
};

const isEditableInputTarget = (target: EventTarget | null): target is HTMLInputElement | HTMLTextAreaElement => {
	if (!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)) {
		return false;
	}
	if (target.disabled || target.readOnly) {
		return false;
	}
	if (target instanceof HTMLInputElement && NON_TEXT_INPUT_TYPES.has(target.type)) {
		return false;
	}
	return true;
};

const applyNormalizedInputValue = (
	target: HTMLInputElement | HTMLTextAreaElement,
	nextValue: string,
	selectionStart: number | null,
	selectionEnd: number | null,
) => {
	const prototype = target instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
	const valueSetter = Object.getOwnPropertyDescriptor(prototype, "value")?.set;
	if (valueSetter) {
		valueSetter.call(target, nextValue);
	} else {
		target.value = nextValue;
	}
	if (selectionStart !== null && selectionEnd !== null) {
		try {
			target.setSelectionRange(selectionStart, selectionEnd);
		} catch {
			// Some input types (for example number) do not support selection ranges.
		}
	}
	target.dispatchEvent(new Event("input", { bubbles: true }));
};

const isValidOptionalPin = (value: string) => {
	const pin = `${value ?? ""}`.trim();
	return pin.length === 0 || /^\d{4,6}$/.test(pin);
};

const pinLoginSchema = z.object({
	username: z.string().min(3, "validation.usernameRequired"),
	pin: z.string().refine(isValidOptionalPin, "validation.pinOptionalDigits"),
});

type PinLoginValues = z.infer<typeof pinLoginSchema>;

const PAGE_PATHS: Record<PageKey, string> = {
	dashboard: "/dashboard",
	repairs: "/repairs",
	"repair-detail": "/repair-detail",
	customers: "/customers",
	inventory: "/inventory",
	"purchase-orders": "/purchase-orders",
	pos: "/pos",
	invoices: "/invoices",
	refunds: "/refunds",
	expenses: "/expenses",
	debts: "/debts",
	"electronic-services": "/electronic-services",
	reports: "/reports",
	settings: "/settings",
	about: "/about",
};

const PATH_PAGES = Object.fromEntries(Object.entries(PAGE_PATHS).map(([page, path]) => [path, page])) as Record<
	string,
	PageKey
>;

const resolveRoutePath = (pathname: string, hash: string) => {
	if (pathname && pathname !== "/") {
		return pathname;
	}
	if (hash.startsWith("#/")) {
		const [hashPath] = hash.slice(1).split("?");
		return hashPath || "/";
	}
	return pathname || "/";
};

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
		key: "refunds",
		labelKey: "nav.refunds",
		icon: <RotateCcw className="h-6 w-6" />,
	},
	{
		key: "expenses",
		labelKey: "nav.expenses",
		icon: <ClipboardList className="h-6 w-6" />,
	},
	{
		key: "debts",
		labelKey: "nav.debts",
		icon: <HandCoins className="h-6 w-6" />,
	},
	{
		key: "electronic-services",
		labelKey: "nav.electronicServices",
		icon: <Smartphone className="h-6 w-6" />,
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
	{
		key: "about",
		labelKey: "nav.about",
		icon: <Info className="h-6 w-6" />,
	},
];

const ROLE_PAGE_ACCESS: Record<UserRole, PageKey[]> = {
	ADMIN: [
		"dashboard",
		"repairs",
		"repair-detail",
		"customers",
		"inventory",
		"purchase-orders",
		"pos",
		"invoices",
		"refunds",
		"expenses",
		"debts",
		"electronic-services",
		"reports",
		"settings",
		"about",
	],
	CASHIER: [
		"dashboard",
		"customers",
		"inventory",
		"pos",
		"invoices",
		"refunds",
		"debts",
		"electronic-services",
		"reports",
		"about",
	],
	TECHNICIAN: ["dashboard", "repairs", "repair-detail", "customers", "inventory", "debts", "reports", "about"],
};

const isRoleAllowed = (role: UserRole | null | undefined, allowed: UserRole[]) =>
	Boolean(role && allowed.includes(role));

const emptyResult = <T,>(): ApiListResult<T> => ({
	rows: [],
	total: 0,
	page: 1,
	pageSize: 25,
	totalPages: 1,
});

const toNumber = (value: unknown, fallback = 0) => {
	const parsed = Number.parseFloat(
		normalizeLocalizedDigits(typeof value === "string" || typeof value === "number" ? value : null),
	);
	return Number.isFinite(parsed) ? parsed : fallback;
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
const INACTIVITY_WARNING_MS = 30 * 1000;

const parseAccountLockUntil = (error: unknown) => {
	const message = error instanceof Error ? error.message : `${error ?? ""}`;
	const match = message.match(/validation\.accountTemporarilyLocked:([^\s]+)/);
	if (!match) {
		return null;
	}
	const lockedUntil = new Date(match[1]);
	return Number.isNaN(lockedUntil.getTime()) ? null : lockedUntil;
};

const formatCountdown = (remainingMs: number) => {
	const totalSeconds = Math.max(0, Math.ceil(remainingMs / 1000));
	const hours = Math.floor(totalSeconds / 3600);
	const minutes = Math.floor((totalSeconds % 3600) / 60);
	const seconds = totalSeconds % 60;
	const paddedMinutes = `${minutes}`.padStart(2, "0");
	const paddedSeconds = `${seconds}`.padStart(2, "0");
	return hours > 0 ? `${hours}:${paddedMinutes}:${paddedSeconds}` : `${minutes}:${paddedSeconds}`;
};

const asValidDate = (value: string | null | undefined) => {
	if (!value) {
		return null;
	}
	const parsed = new Date(value);
	return Number.isNaN(parsed.getTime()) ? null : parsed;
};

const formatTranslatedUnitCount = (value: number, unit: "hour" | "day", t: (key: string) => string) => {
	if (unit === "hour") {
		return `${value} ${value === 1 ? t("time.unit.hour.singular") : t("time.unit.hour.plural")}`;
	}
	return `${value} ${value === 1 ? t("time.unit.day.singular") : t("time.unit.day.plural")}`;
};

const formatTranslatedDayCount = (value: number, t: (key: string) => string) =>
	formatTranslatedUnitCount(value, "day", t);

const formatElapsedRepairTime = (
	receivedAt: string | null | undefined,
	status: RepairJob["status"] | null | undefined,
	t: (key: string) => string,
) => {
	if (status && status !== "IN_REPAIR") {
		switch (status) {
			case "RECEIVED":
				return t("repairStatus.received");
			case "DIAGNOSING":
				return t("repairStatus.diagnosing");
			case "WAITING_PARTS":
				return t("repairStatus.waitingParts");
			case "READY":
				return t("repairStatus.ready");
			case "DELIVERED":
				return t("repairStatus.delivered");
			case "CANCELLED":
				return t("repairStatus.cancelled");
			default:
				return "-";
		}
	}
	const receivedDate = asValidDate(receivedAt);
	if (!receivedDate) {
		return "-";
	}
	const endDate = new Date();
	const diffMs = Math.max(0, endDate.getTime() - receivedDate.getTime());
	const days = Math.floor(diffMs / DAY_IN_MS);
	const hours = Math.floor((diffMs % DAY_IN_MS) / HOUR_IN_MS);
	if (days > 0) {
		return `${formatTranslatedUnitCount(days, "day", t)} ${formatTranslatedUnitCount(hours, "hour", t)}`;
	}
	return formatTranslatedUnitCount(hours, "hour", t);
};

const formatRemainingDeliveryTime = (
	estimatedCompletionDate: string | null | undefined,
	status: RepairJob["status"] | null | undefined,
	t: (key: string) => string,
) => {
	if (status === "DELIVERED") {
		return t("repairStatus.delivered");
	}
	if (status === "CANCELLED") {
		return t("repairStatus.cancelled");
	}
	if (status === "READY") {
		return t("repairStatus.ready");
	}
	const estimatedDate = asValidDate(estimatedCompletionDate);
	if (!estimatedDate) {
		return "-";
	}
	const diffMs = estimatedDate.getTime() - Date.now();
	const signedDays =
		diffMs > 0 ? Math.ceil(diffMs / DAY_IN_MS) : diffMs < 0 ? -Math.ceil(Math.abs(diffMs) / DAY_IN_MS) : 0;
	if (signedDays > 0) {
		return `${formatTranslatedDayCount(signedDays, t)} ${t("time.left")}`;
	}
	if (signedDays === 0) {
		return t("time.due.today");
	}
	return `${formatTranslatedDayCount(Math.abs(signedDays), t)} ${t("time.overdue")}`;
};

const getRemainingDeliveryDays = (
	estimatedCompletionDate: string | null | undefined,
	status: RepairJob["status"] | null | undefined,
) => {
	if (status === "DELIVERED" || status === "CANCELLED" || status === "READY") {
		return null;
	}
	const estimatedDate = asValidDate(estimatedCompletionDate);
	if (!estimatedDate) {
		return null;
	}
	const diffMs = estimatedDate.getTime() - Date.now();
	return diffMs > 0 ? Math.ceil(diffMs / DAY_IN_MS) : diffMs < 0 ? -Math.ceil(Math.abs(diffMs) / DAY_IN_MS) : 0;
};

const getElapsedRepairDays = (
	receivedAt: string | null | undefined,
	status: RepairJob["status"] | null | undefined,
) => {
	if (status && status !== "IN_REPAIR") {
		return null;
	}
	const receivedDate = asValidDate(receivedAt);
	if (!receivedDate) {
		return null;
	}
	const endDate = new Date();
	const diffMs = Math.max(0, endDate.getTime() - receivedDate.getTime());
	return Math.floor(diffMs / DAY_IN_MS);
};

const getApi = (): UnoLiteSystemApi => {
	if (!window.api) {
		throw new Error("validation.apiUnavailable");
	}
	return window.api;
};

export default function App() {
	const api = useMemo(() => getApi(), []);
	const location = useLocation();
	const navigate = useNavigate();
	const currentRoutePath = resolveRoutePath(
		location.pathname,
		typeof window === "undefined" ? "" : window.location.hash,
	);
	const searchInputRef = useRef<HTMLInputElement | null>(null);
	const inactivityTimeoutRef = useRef<number | null>(null);
	const inactivityWarningTimeoutRef = useRef<number | null>(null);
	const armInactivityTimerRef = useRef<(() => void) | null>(null);
	const autoLockInProgressRef = useRef(false);
	const isSessionLockedRef = useRef(false);
	const pageRef = useRef<PageKey>("dashboard");
	const sidebarHandlerRef = useRef<(p: PageKey) => void>(() => undefined);
	const finalizeSaleRef = useRef<() => void>(() => undefined);
	const clearCartRef = useRef<(requireConfirmation?: boolean) => void>(() => undefined);
	const actionFunctionRefs = useRef<AppActionFunctions>({} as AppActionFunctions);
	const topSearchDebounceRef = useRef<number | null>(null);
	const activeTasksRef = useRef(0);
	const [sessionAutoLockEnabled, setSessionAutoLockEnabled] = useState(false);
	const [sessionLockMinutes, setSessionLockMinutes] = useState(10);
	const [isSessionLocked, setIsSessionLocked] = useState(false);
	const [showInactivityWarning, setShowInactivityWarning] = useState(false);
	const [licenseStatus, setLicenseStatus] = useState<LicenseStatus | null>(null);
	const [activationCode, setActivationCode] = useState("");
	const [activationEndpoint, setActivationEndpoint] = useState("");
	const [lastChallengeText, setLastChallengeText] = useState("");
	const [loginLock, setLoginLock] = useState<{ username: string; lockedUntil: Date } | null>(null);
	const [loginLockNow, setLoginLockNow] = useState(() => Date.now());

	const {
		register: registerLoginField,
		handleSubmit: handleLoginSubmit,
		formState: { errors: loginErrors },
		reset: resetLoginForm,
		watch: watchLoginField,
	} = useForm<PinLoginValues>({
		resolver: zodResolver(pinLoginSchema),
		defaultValues: {
			username: "",
			pin: "",
		},
	});
	const loginUsername = watchLoginField("username").trim().toLowerCase();
	const loginLockRemainingMs =
		loginLock && loginLock.username === loginUsername ? loginLock.lockedUntil.getTime() - loginLockNow : 0;
	const isLoginAccountLocked = loginLockRemainingMs > 0;

	useEffect(() => {
		if (!loginLock) {
			return;
		}
		const updateLoginLockNow = () => {
			const now = Date.now();
			setLoginLockNow(now);
			if (loginLock.lockedUntil.getTime() <= now) {
				setLoginLock(null);
			}
		};
		updateLoginLockNow();
		const intervalId = window.setInterval(updateLoginLockNow, 1000);
		return () => window.clearInterval(intervalId);
	}, [loginLock]);

	const {
		register: registerUnlockField,
		handleSubmit: handleUnlockSubmit,
		formState: { errors: unlockErrors },
		reset: resetUnlockForm,
	} = useForm<{ pin: string }>({
		resolver: zodResolver(
			z.object({
				pin: z.string().refine(isValidOptionalPin, "validation.pinOptionalDigits"),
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
	const { setSelectedRepairId, selectedRepair, setSelectedRepair } = useRepairStore(
		useShallow((state) => ({
			setSelectedRepairId: state.setSelectedRepairId,
			selectedRepair: state.selectedRepair,
			setSelectedRepair: state.setSelectedRepair,
		})),
	);

	const { bootstrap, dashboard, expenses, lowStockCount } = useOperationsStore(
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
		inventoryWorkspaceTab,
		uiTheme,
		uiLanguage,
		setUiLanguage,
		setUiTheme,
		setIsSetupWizardOpen,
		setInventoryWorkspaceTab,
		setIsExpenseModalOpen,
		setIsDebtModalOpen,
		setIsSupplierModalOpen,
		isCustomerModalOpen,
		isRepairModalOpen,
		isInventoryModalOpen,
		isExpenseModalOpen,
		isDebtModalOpen,
		isLowStockOpen,
		isSupplierModalOpen,
		isTechnicianModalOpen,
		isInvoiceModalOpen,
		isSetupWizardOpen,
		requestQuickAction,
	} = useUiStore(
		useShallow((state) => ({
			page: state.page,
			setPage: state.setPage,
			isLoading: state.isLoading,
			setIsLoading: state.setIsLoading,
			isBootLoading: state.isBootLoading,
			setIsBootLoading: state.setIsBootLoading,
			inventoryWorkspaceTab: state.inventoryWorkspaceTab,
			uiTheme: state.uiTheme,
			uiLanguage: state.uiLanguage,
			setUiLanguage: state.setUiLanguage,
			setUiTheme: state.setUiTheme,
			setIsSetupWizardOpen: state.setIsSetupWizardOpen,
			setInventoryWorkspaceTab: state.setInventoryWorkspaceTab,
			setIsExpenseModalOpen: state.setIsExpenseModalOpen,
			setIsDebtModalOpen: state.setIsDebtModalOpen,
			setIsSupplierModalOpen: state.setIsSupplierModalOpen,
			isCustomerModalOpen: state.isCustomerModalOpen,
			isRepairModalOpen: state.isRepairModalOpen,
			isInventoryModalOpen: state.isInventoryModalOpen,
			isExpenseModalOpen: state.isExpenseModalOpen,
			isDebtModalOpen: state.isDebtModalOpen,
			isLowStockOpen: state.isLowStockOpen,
			isSupplierModalOpen: state.isSupplierModalOpen,
			isTechnicianModalOpen: state.isTechnicianModalOpen,
			isInvoiceModalOpen: state.isInvoiceModalOpen,
			isSetupWizardOpen: state.isSetupWizardOpen,
			requestQuickAction: state.requestQuickAction,
		})),
	);
	const money = (value: unknown) =>
		uiLanguage === "ar"
			? new Intl.NumberFormat("ar-EG", {
					style: "currency",
					currency: "EGP",
					currencyDisplay: "symbol",
					minimumFractionDigits: 0,
					maximumFractionDigits: 2,
					useGrouping: true,
					notation: "standard",
					compactDisplay: "short",
					numberingSystem: "latn",
				}).format(toNumber(value))
			: new Intl.NumberFormat("en-US", {
					style: "currency",
					currency: "EGP",
					currencyDisplay: "symbol",
					minimumFractionDigits: 0,
					maximumFractionDigits: 2,
					useGrouping: true,
					notation: "standard",
					compactDisplay: "short",
					numberingSystem: "latn",
				}).format(toNumber(value));

	const [runtimeAppConfig, setRuntimeAppConfig] = useState<AppConfig | null>(null);
	const backupReminderShownForRef = useRef<string>("");
	const {
		settingsForm,
		setSettingsForm,
		setDiagnosisDraft,
		setNotesDraft,
		setLaborCostDraft,
		setIsRevealingRepairPin,
		setEditingSupplierId,
		setSupplierForm,
	} = useFormsStore(
		useShallow((state) => ({
			settingsForm: state.settingsForm,
			setSettingsForm: state.setSettingsForm,
			setDiagnosisDraft: state.setDiagnosisDraft,
			setNotesDraft: state.setNotesDraft,
			setLaborCostDraft: state.setLaborCostDraft,
			setIsRevealingRepairPin: state.setIsRevealingRepairPin,
			setEditingSupplierId: state.setEditingSupplierId,
			setSupplierForm: state.setSupplierForm,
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
		setIsPosQuickFinalizeConfirmOpen,
		setPosQuickFinalizePrint,
		setIsPosHoldListModalOpen,
		isPosScannerModalOpen,
		isPosFinalizeModalOpen,
		isPosQuickFinalizeConfirmOpen,
		isPosPostSaleModalOpen,
		isPosHoldListModalOpen,
		setCashTendered,
		setSplitPayments,
		cart,
		setCart,
		setLastPosSale,
		setIsPosPostSaleModalOpen,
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
			setIsPosQuickFinalizeConfirmOpen: state.setIsPosQuickFinalizeConfirmOpen,
			setPosQuickFinalizePrint: state.setPosQuickFinalizePrint,
			setIsPosHoldListModalOpen: state.setIsPosHoldListModalOpen,
			isPosScannerModalOpen: state.isPosScannerModalOpen,
			isPosFinalizeModalOpen: state.isPosFinalizeModalOpen,
			isPosQuickFinalizeConfirmOpen: state.isPosQuickFinalizeConfirmOpen,
			isPosPostSaleModalOpen: state.isPosPostSaleModalOpen,
			isPosHoldListModalOpen: state.isPosHoldListModalOpen,
			setCashTendered: state.setCashTendered,
			setSplitPayments: state.setSplitPayments,
			cart: state.cart,
			setCart: state.setCart,
			setLastPosSale: state.setLastPosSale,
			setIsPosPostSaleModalOpen: state.setIsPosPostSaleModalOpen,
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
	} = useModalActions({ toNumber, toDateTimeInputValue });

	const isArabic = uiLanguage === "ar";
	const t = useMemo(() => createTranslator(uiLanguage), [uiLanguage]);
	const safeDateLabel = useCallback(
		(value: string | null | undefined) => formatHumanDateTime(value, uiLanguage, "-"),
		[uiLanguage],
	);
	const currentUser = authSession.user;
	const currentUserRole = currentUser?.role || null;
	const hasLicensedFeature = useCallback(
		(feature: string) => {
			const enabledFeatures = licenseStatus?.enabledFeatures || [];
			if (enabledFeatures.includes("all")) {
				return true;
			}
			return enabledFeatures.includes(feature);
		},
		[licenseStatus?.enabledFeatures],
	);
	const hasReportsFeature = hasLicensedFeature("reports");
	const isAdmin = currentUserRole === "ADMIN";
	const canViewRepairs = isRoleAllowed(currentUserRole, ["ADMIN", "TECHNICIAN"]);
	const canViewPos = isRoleAllowed(currentUserRole, ["ADMIN", "CASHIER"]);
	const canViewExpenses = isRoleAllowed(currentUserRole, ["ADMIN"]);
	const canViewReports = isRoleAllowed(currentUserRole, ["ADMIN", "CASHIER", "TECHNICIAN"]) && hasReportsFeature;
	const allowedPages = useMemo(
		() =>
			currentUserRole
				? (ROLE_PAGE_ACCESS[currentUserRole] || []).filter((pageKey) => pageKey !== "reports" || hasReportsFeature)
				: [],
		[currentUserRole, hasReportsFeature],
	);
	const visibleNavItems = useMemo(
		() => NAV_ITEMS.filter((item) => allowedPages.includes(item.key) && item.key !== "about"),
		[allowedPages],
	);

	useEffect(() => {
		pageRef.current = page;
	}, [page]);

	useEffect(() => {
		const normalizeInputDigits = (event: Event) => {
			const target = event.target;
			if (!isEditableInputTarget(target) || !LOCALIZED_DIGITS_REGEX.test(target.value)) {
				return;
			}
			const normalizedValue = normalizeLocalizedDigits(target.value);
			if (normalizedValue === target.value) {
				return;
			}
			applyNormalizedInputValue(target, normalizedValue, target.selectionStart, target.selectionEnd);
		};

		const normalizeDigitKeyPress = (event: KeyboardEvent) => {
			if (event.ctrlKey || event.metaKey || event.altKey || event.key.length !== 1) {
				return;
			}
			if (!LOCALIZED_DIGITS_REGEX.test(event.key)) {
				return;
			}
			const target = event.target;
			if (!isEditableInputTarget(target)) {
				return;
			}
			const normalizedKey = normalizeLocalizedDigits(event.key);
			if (normalizedKey === event.key) {
				return;
			}
			event.preventDefault();
			const selectionStart = target.selectionStart;
			const selectionEnd = target.selectionEnd;
			if (selectionStart !== null && selectionEnd !== null) {
				const nextValue = `${target.value.slice(0, selectionStart)}${normalizedKey}${target.value.slice(selectionEnd)}`;
				const nextCursorPosition = selectionStart + normalizedKey.length;
				applyNormalizedInputValue(target, nextValue, nextCursorPosition, nextCursorPosition);
				return;
			}
			applyNormalizedInputValue(target, `${target.value}${normalizedKey}`, null, null);
		};

		window.addEventListener("keydown", normalizeDigitKeyPress, true);
		window.addEventListener("input", normalizeInputDigits, true);
		return () => {
			window.removeEventListener("keydown", normalizeDigitKeyPress, true);
			window.removeEventListener("input", normalizeInputDigits, true);
		};
	}, []);

	useEffect(() => {
		isSessionLockedRef.current = isSessionLocked;
	}, [isSessionLocked]);

	useEffect(() => {
		void page;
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
			if (inactivityWarningTimeoutRef.current !== null) {
				window.clearTimeout(inactivityWarningTimeoutRef.current);
				inactivityWarningTimeoutRef.current = null;
			}
			if (inactivityTimeoutRef.current !== null) {
				window.clearTimeout(inactivityTimeoutRef.current);
				inactivityTimeoutRef.current = null;
			}
			armInactivityTimerRef.current = null;
		},
		[],
	);

	const addToast = useCallback((type: ToastType, message: string) => {
		if (type === "success") {
			toast.success(message);
			return;
		}
		if (type === "error") {
			toast.error(message);
			return;
		}
		toast(message);
	}, []);

	const navigateToDuplicateCustomer = useCallback(
		(conflict: DuplicateCustomerConflict) => {
			if (topSearchDebounceRef.current !== null) {
				window.clearTimeout(topSearchDebounceRef.current);
				topSearchDebounceRef.current = null;
			}
			closeAllModals();
			const customerStore = useCustomerStore.getState();
			const nextSearch = normalizeLocalizedDigits(conflict.phone).trim();
			setPage("customers");
			useUiStore.getState().setTopSearch(nextSearch);
			customerStore.setCustomerQuery((prev) => ({
				...prev,
				page: 1,
				search: nextSearch,
			}));
			customerStore.setSelectedCustomer(null);
			if (conflict.customerId) {
				customerStore.setSelectedCustomerId(conflict.customerId);
			} else {
				customerStore.setSelectedCustomerId(null);
			}
			if (currentRoutePath !== PAGE_PATHS.customers) {
				navigate(PAGE_PATHS.customers);
			}
		},
		[closeAllModals, currentRoutePath, navigate, setPage],
	);

	const showDuplicateCustomerToast = useCallback(
		(rawErrorMessage: string, conflict: DuplicateCustomerConflict) => {
			const localizedMessage = localizeErrorMessage(uiLanguage, rawErrorMessage);
			const toastId = conflict.customerId
				? `duplicate-customer-${conflict.customerId}`
				: `duplicate-customer-${conflict.phone}`;
			toast.custom(
				(toastInstance) => (
					<div className="w-95 rounded-lg border border-[#2a2a35] bg-main-black p-3 shadow-lg">
						<p className="font-semibold text-[#f1f1f3] text-sm">{localizedMessage}</p>
						<div className="mt-2 flex justify-end gap-2">
							<button
								type="button"
								onClick={() => toast.dismiss(toastInstance.id)}
								className="rounded border border-[#2a2a35] px-2 py-1 text-[#9ca3af] text-xs"
							>
								{t("common.close")}
							</button>
							<button
								type="button"
								onClick={() => {
									toast.dismiss(toastInstance.id);
									navigateToDuplicateCustomer(conflict);
								}}
								className="rounded bg-main px-2 py-1 text-white text-xs"
							>
								{t("repairDetail.openCustomer")}
							</button>
						</div>
					</div>
				),
				{
					id: toastId,
					duration: 12000,
				},
			);
		},
		[navigateToDuplicateCustomer, t, uiLanguage],
	);

	const lockSession = useCallback(
		(reason: "manual" | "inactivity" = "manual") => {
			if (!authSession.authenticated || !authSession.user) {
				return;
			}
			closeAllModals();
			useUiStore.getState().setIsLowStockOpen(false);
			if (topSearchDebounceRef.current !== null) {
				window.clearTimeout(topSearchDebounceRef.current);
				topSearchDebounceRef.current = null;
			}
			setShowInactivityWarning(false);
			setIsSessionLocked(true);
			resetUnlockForm({ pin: "" });
			addToast("info", reason === "inactivity" ? t("auth.sessionLockedInactivity") : t("auth.sessionLocked"));
		},
		[addToast, authSession.authenticated, authSession.user, closeAllModals, resetUnlockForm, t],
	);

	const runTask = async <T,>(task: () => Promise<T>, successMessage?: string) => {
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
			if (error instanceof Error) {
				if (error.message.startsWith("validation.license")) {
					void refreshLicenseStatus();
				}
				const duplicateCustomerConflict = parseDuplicateCustomerConflict(error.message);
				if (duplicateCustomerConflict) {
					showDuplicateCustomerToast(error.message, duplicateCustomerConflict);
					return undefined as T | undefined;
				}
			}
			addToast("error", normalizeError(uiLanguage, error).message);
			return undefined as T | undefined;
		} finally {
			activeTasksRef.current = Math.max(0, activeTasksRef.current - 1);
			setIsLoading(activeTasksRef.current > 0);
		}
	};

	const mapTopSearchToQuery = useCallback(
		(value: string) => {
			const normalized = value.trim().toLowerCase();
			if (normalized === "about") {
				const aboutPath = PAGE_PATHS.about;
				if (currentRoutePath !== aboutPath) {
					navigate(aboutPath);
				}
				setPage("about");
				return;
			}

			switch (page) {
				case "repairs":
					useRepairStore.getState().setRepairQuery((prev) => ({ ...prev, page: 1, search: value }));
					break;
				case "customers":
					useCustomerStore.getState().setCustomerQuery((prev) => ({ ...prev, page: 1, search: value }));
					break;
				case "inventory":
					if (inventoryWorkspaceTab === "purchase-orders") {
						break;
					}
					useInventoryStore.getState().setInventoryQuery((prev) => ({ ...prev, page: 1, search: value }));
					break;
				case "purchase-orders":
					break;
				case "pos":
					usePosStore.getState().setPosProductSearch(value);
					break;
				case "invoices":
					useOperationsStore.getState().setInvoiceQuery((prev) => ({
						...prev,
						page: 1,
						search: value,
						invoiceNumber: "",
						customerName: "",
					}));
					break;
				case "expenses":
					useOperationsStore.getState().setExpenseQuery((prev) => ({ ...prev, page: 1, search: value }));
					break;
				case "refunds":
					break;
				case "debts":
					break;
				default:
					break;
			}
		},
		[page, inventoryWorkspaceTab, currentRoutePath, navigate, setPage],
	);
	const handleSidebarSelect = useCallback(
		(nextPage: string) => {
			const normalizedPage = nextPage as PageKey;
			const nextPath = PAGE_PATHS[normalizedPage] || PAGE_PATHS.dashboard;
			if (currentRoutePath !== nextPath) {
				navigate(nextPath);
			}
			setPage(normalizedPage);
			if (normalizedPage !== "repair-detail") {
				setSelectedRepairId(null);
			}
		},
		[currentRoutePath, navigate, setPage, setSelectedRepairId],
	);

	sidebarHandlerRef.current = handleSidebarSelect;

	const isAnyPrimaryModalOpen =
		isCustomerModalOpen ||
		isRepairModalOpen ||
		isInventoryModalOpen ||
		isExpenseModalOpen ||
		isDebtModalOpen ||
		isSupplierModalOpen ||
		isInvoiceModalOpen;
	const shouldMountGlobalModals =
		isAnyPrimaryModalOpen ||
		isLowStockOpen ||
		isSetupWizardOpen ||
		isTechnicianModalOpen ||
		isPosScannerModalOpen ||
		isPosFinalizeModalOpen ||
		isPosQuickFinalizeConfirmOpen ||
		isPosPostSaleModalOpen ||
		isPosHoldListModalOpen;

	const confirmModalSwitch = useCallback(
		(action: QuickActionDefinition) => {
			if (!isAnyPrimaryModalOpen) {
				return true;
			}
			return window.confirm(
				uiLanguage === "ar"
					? `هناك نافذة مفتوحة بالفعل. هل تريد فتح "${action.label.ar}"؟`
					: `A modal is already open. Open "${action.label.en}"?`,
			);
		},
		[isAnyPrimaryModalOpen, uiLanguage],
	);

	const showQuickActionDenied = useCallback(
		(messageEn: string, messageAr: string) => {
			addToast("error", uiLanguage === "ar" ? messageAr : messageEn);
		},
		[addToast, uiLanguage],
	);

	const executeQuickAction = useCallback(
		(action: QuickActionDefinition, options: { source: "keyboard" | "menu"; target?: EventTarget | null }) => {
			if (isSessionLockedRef.current) {
				return;
			}
			if (!action.globalWhileTyping && isEditableShortcutTarget(options.target || document.activeElement)) {
				return;
			}

			const goToPage = (targetPage: PageKey) => {
				if (!allowedPages.includes(targetPage)) {
					showQuickActionDenied("You do not have permission to open this section.", "لا توجد صلاحية لفتح هذا القسم.");
					return false;
				}
				handleSidebarSelect(targetPage);
				return true;
			};

			switch (action.id) {
				case "new-maintenance":
					if (!canViewRepairs) {
						showQuickActionDenied(
							"You do not have permission to create maintenance requests.",
							"لا توجد صلاحية لإضافة صيانة.",
						);
						return;
					}
					if (isRepairModalOpen) return;
					if (!confirmModalSwitch(action)) return;
					if (goToPage("repairs")) openCreateRepairModal();
					return;
				case "new-sale":
					if (!canViewPos) {
						showQuickActionDenied("You do not have permission to create sales.", "لا توجد صلاحية لإنشاء بيع جديد.");
						return;
					}
					goToPage("pos");
					return;
				case "new-product":
					if (!allowedPages.includes("inventory")) {
						showQuickActionDenied("You do not have permission to create products.", "لا توجد صلاحية لإضافة منتج.");
						return;
					}
					if (isInventoryModalOpen) return;
					if (!confirmModalSwitch(action)) return;
					if (goToPage("inventory")) openCreateInventoryModal();
					return;
				case "new-customer":
					if (!allowedPages.includes("customers")) {
						showQuickActionDenied("You do not have permission to create customers.", "لا توجد صلاحية لإضافة عميل.");
						return;
					}
					if (isCustomerModalOpen) return;
					if (!confirmModalSwitch(action)) return;
					if (goToPage("customers")) openCreateCustomerModal();
					return;
				case "new-supplier":
					if (!isAdmin) {
						showQuickActionDenied("Only admins can create suppliers.", "إضافة الموردين متاحة للمدير فقط.");
						return;
					}
					if (isSupplierModalOpen) return;
					if (!confirmModalSwitch(action)) return;
					setEditingSupplierId(null);
					setSupplierForm({
						name: "",
						contactPerson: "",
						phone: "",
						email: "",
						address: "",
					});
					setIsSupplierModalOpen(true);
					return;
				case "new-expense":
					if (!canViewExpenses) {
						showQuickActionDenied("Only admins can create expenses.", "إضافة المصروفات متاحة للمدير فقط.");
						return;
					}
					if (isExpenseModalOpen) return;
					if (!confirmModalSwitch(action)) return;
					if (goToPage("expenses")) setIsExpenseModalOpen(true);
					return;
				case "new-debt":
					if (!allowedPages.includes("debts")) {
						showQuickActionDenied("You do not have permission to create debts.", "لا توجد صلاحية لإضافة دين.");
						return;
					}
					if (isDebtModalOpen) return;
					if (!confirmModalSwitch(action)) return;
					setIsDebtModalOpen(true);
					return;
				case "new-purchase-order":
					if (!isAdmin) {
						showQuickActionDenied("Only admins can create purchase orders.", "طلبات الشراء متاحة للمدير فقط.");
						return;
					}
					setInventoryWorkspaceTab("purchase-orders");
					if (goToPage("purchase-orders")) requestQuickAction(action.id);
					return;
				case "open-settings":
					goToPage("settings");
					return;
				case "open-reports":
					if (!canViewReports) {
						showQuickActionDenied(
							"Reports are not available for this user or license.",
							"التقارير غير متاحة لهذا المستخدم أو لهذا الترخيص.",
						);
						return;
					}
					goToPage("reports");
					return;
				case "focus-search":
					searchInputRef.current?.focus();
					return;
				default:
					addToast(
						"info",
						uiLanguage === "ar" ? "هذا الاختصار غير متاح حالياً." : "This shortcut is not available right now.",
					);
			}
		},
		[
			addToast,
			allowedPages,
			canViewExpenses,
			canViewPos,
			canViewRepairs,
			canViewReports,
			confirmModalSwitch,
			handleSidebarSelect,
			isAdmin,
			isCustomerModalOpen,
			isDebtModalOpen,
			isExpenseModalOpen,
			isInventoryModalOpen,
			isRepairModalOpen,
			isSupplierModalOpen,
			openCreateCustomerModal,
			openCreateInventoryModal,
			openCreateRepairModal,
			requestQuickAction,
			setEditingSupplierId,
			setInventoryWorkspaceTab,
			setIsDebtModalOpen,
			setIsExpenseModalOpen,
			setIsSupplierModalOpen,
			setSupplierForm,
			showQuickActionDenied,
			uiLanguage,
		],
	);

	const openBackupSettings = useCallback(() => {
		const settingsPath = `${PAGE_PATHS.settings}?tab=system-data`;
		if (currentRoutePath !== PAGE_PATHS.settings || !location.search.includes("tab=system-data")) {
			navigate(settingsPath);
		}
		setPage("settings");
	}, [currentRoutePath, location.search, navigate, setPage]);

	useEffect(() => {
		if (!authSession.authenticated || !isAdmin || !runtimeAppConfig) {
			return;
		}
		if (!runtimeAppConfig.databaseBackupReminderEnabled) {
			return;
		}
		const reminderDays = Math.max(1, toNumber(runtimeAppConfig.databaseBackupReminderDays, 7));
		const lastBackupAtRaw = `${runtimeAppConfig.databaseLastBackupAt || ""}`.trim();
		const parsedLastBackupAt = lastBackupAtRaw ? new Date(lastBackupAtRaw) : null;
		const hasValidLastBackupAt = parsedLastBackupAt !== null && !Number.isNaN(parsedLastBackupAt.getTime());
		const daysSinceLastBackup = hasValidLastBackupAt
			? (Date.now() - parsedLastBackupAt.getTime()) / (1000 * 60 * 60 * 24)
			: Number.POSITIVE_INFINITY;
		if (daysSinceLastBackup < reminderDays) {
			return;
		}
		const reminderSignature = lastBackupAtRaw || "never";
		if (backupReminderShownForRef.current === reminderSignature) {
			return;
		}
		backupReminderShownForRef.current = reminderSignature;
		toast.custom(
			(toastInstance) => (
				<div className="w-90 rounded-lg border border-[#2a2a35] bg-main-black p-3 shadow-lg">
					<p className="font-semibold text-[#f1f1f3]">{isArabic ? "تذكير النسخ الاحتياطي" : "Backup reminder"}</p>
					<p className="mt-1 text-[#9ca3af] text-sm">
						{isArabic
							? "لا توجد نسخة احتياطية حديثة. افتح إعدادات النسخ الآن."
							: "No recent backup found. Open backup settings now."}
					</p>
					<div className="mt-2 flex justify-end gap-2">
						<button
							type="button"
							onClick={() => toast.dismiss(toastInstance.id)}
							className="rounded border border-[#2a2a35] px-2 py-1 text-xs"
						>
							{isArabic ? "إغلاق" : "Dismiss"}
						</button>
						<button
							type="button"
							onClick={() => {
								toast.dismiss(toastInstance.id);
								openBackupSettings();
							}}
							className="rounded bg-main px-2 py-1 text-white text-xs"
						>
							{isArabic ? "فتح الإعدادات" : "Open settings"}
						</button>
					</div>
				</div>
			),
			{
				id: "backup-reminder",
				duration: 14000,
			},
		);
	}, [authSession.authenticated, isAdmin, isArabic, openBackupSettings, runtimeAppConfig]);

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
		useOperationsStore.getState().setDashboard(dashboardPayload || payload.dashboard);
		setSettingsForm({
			shopName: payload.settings.shopName || "",
			address: payload.settings.address || "",
			phone: payload.settings.phone || "",
			email: payload.settings.email || "",
			logoPath: payload.settings.logoPath || "",
			defaultTaxRate: `${toNumber(payload.settings.defaultTaxRate, 0)}`,
			invoicePrefix: payload.settings.invoicePrefix || "INV",
			invoiceNotesTemplate: payload.settings.invoiceNotesTemplate || "",
			whatsappEnabled: Boolean(payload.settings.whatsappEnabled),
			whatsappAutoSendStatusUpdates: Boolean(payload.settings.whatsappAutoSendStatusUpdates ?? true),
			whatsappSendOnlyOptedIn: Boolean(payload.settings.whatsappSendOnlyOptedIn ?? true),
			whatsappDefaultCountryCode: payload.settings.whatsappDefaultCountryCode || "1",
			whatsappPhoneNumberId: payload.settings.whatsappPhoneNumberId || "",
			whatsappAccessToken: payload.settings.whatsappAccessToken || "",
			whatsappStatusTemplate: payload.settings.whatsappStatusTemplate || "",
			firstLaunchCompleted: payload.settings.firstLaunchCompleted,
		});
		setSessionAutoLockEnabled(appConfig ? Boolean(appConfig.sessionAutoLockEnabled) : false);
		setSessionLockMinutes(appConfig ? Math.max(1, toNumber(appConfig.sessionLockMinutes, 10)) : 10);
		setPosTaxEnabled(appConfig ? Boolean(appConfig.taxEnabled) : true);
		setPosTaxRate(
			`${
				appConfig
					? toNumber(appConfig.taxRate, toNumber(payload.settings.defaultTaxRate, 0))
					: toNumber(payload.settings.defaultTaxRate, 0)
			}`,
		);
		setRuntimeAppConfig(appConfig || null);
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
			...(pageRef.current === "pos" ? { stockState: "" } : {}),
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
		if (pageRef.current !== "reports") {
			useOperationsStore.getState().setReportData({});
			return;
		}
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
															: reportTab === "supplier-debits"
																? await api.reports.getSupplierDebits(reportPayload)
																: reportTab === "customer-revenue"
																	? await api.reports.getCustomerRevenue(reportPayload)
																	: reportTab === "cashier-shift"
																		? await api.reports.getCashierShift(reportPayload)
																		: reportTab === "yearly-summary"
																			? await api.reports.getYearlySummary(reportPayload)
																			: reportTab === "electronic-services"
																				? await api.reports.getElectronicServices(reportPayload)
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
		const keepPublicAboutRoute = currentRoutePath === PAGE_PATHS.about || pageRef.current === "about";
		invalidateAllRequests();
		activeTasksRef.current = 0;
		if (topSearchDebounceRef.current !== null) {
			window.clearTimeout(topSearchDebounceRef.current);
			topSearchDebounceRef.current = null;
		}
		if (inactivityWarningTimeoutRef.current !== null) {
			window.clearTimeout(inactivityWarningTimeoutRef.current);
			inactivityWarningTimeoutRef.current = null;
		}
		if (inactivityTimeoutRef.current !== null) {
			window.clearTimeout(inactivityTimeoutRef.current);
			inactivityTimeoutRef.current = null;
		}
		armInactivityTimerRef.current = null;
		setShowInactivityWarning(false);
		setIsLoading(false);
		setIsSetupWizardOpen(false);
		useUiStore.getState().resetTopSearches();
		useUiStore.getState().setIsLowStockOpen(false);
		useCustomerStore.getState().resetCustomerStore();
		useRepairStore.getState().resetRepairStore();
		useInventoryStore.getState().resetInventoryStore();
		useOperationsStore.getState().resetOperationsStore();
		useFormsStore.getState().resetFormsStore();
		usePosStore.getState().resetPosStore();
		setAuthUsers([]);
		setRuntimeAppConfig(null);
		backupReminderShownForRef.current = "";
		const nextPage: PageKey = keepPublicAboutRoute ? "about" : "dashboard";
		setPage(nextPage);
		const nextPath = PAGE_PATHS[nextPage];
		if (currentRoutePath !== nextPath) {
			navigate(nextPath);
		}
	};

	const loadAuthenticatedData = async (role: UserRole) => {
		await refreshBootstrap(role);
		if (role === "TECHNICIAN") {
			useOperationsStore.getState().setReportTab("repair-jobs-financial");
		} else if (role === "CASHIER") {
			useOperationsStore.getState().setReportTab("daily-sales-summary");
		}
		const requests: Array<Promise<unknown>> = [refreshLowStock(), loadCustomers(), loadInvoices(), loadSettingsLists()];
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
			requests.push(loadExpenses(), loadAuthUsers(role));
		} else {
			useOperationsStore.getState().setExpenses(emptyResult());
			setAuthUsers([]);
		}
		useOperationsStore.getState().setReportData({});
		await Promise.all(requests);
	};

	const submitLogin = handleLoginSubmit((values) => {
		void runTask(async () => {
			let session: Awaited<ReturnType<typeof api.auth.loginPin>>;
			try {
				session = await api.auth.loginPin(values.username.trim(), values.pin.trim());
			} catch (error) {
				const lockedUntil = parseAccountLockUntil(error);
				if (lockedUntil) {
					setLoginLock({
						username: values.username.trim().toLowerCase(),
						lockedUntil,
					});
				}
				throw error;
			}
			if (!session.authenticated || !session.user) {
				throw new Error("validation.loginFailed");
			}
			setLoginLock(null);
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
		}, t("auth.signedIn"));
	});

	const submitUnlock = handleUnlockSubmit((values) => {
		const username = authSession.user?.username;
		if (!username) {
			return;
		}
		void runTask(async () => {
			const session = await api.auth.loginPin(username, values.pin.trim());
			if (!session.authenticated || !session.user) {
				throw new Error("validation.unlockFailed");
			}
			setAuthSession(session);
			setIsSessionLocked(false);
			resetUnlockForm();
		}, t("auth.sessionUnlocked"));
	});

	const handleLogout = () => {
		void runTask(async () => {
			await api.auth.logout();
			resetAuthStore();
			clearAuthenticatedData();
			setIsSessionLocked(false);
			autoLockInProgressRef.current = false;
		}, t("auth.signedOut"));
	};

	const handleLockScreen = () => {
		lockSession("manual");
	};

	const handleStayActive = useCallback(() => {
		setShowInactivityWarning(false);
		armInactivityTimerRef.current?.();
	}, []);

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

	const dataRefreshRef = useRef({
		loadCustomerDetail,
		loadCustomers,
		loadExpenses,
		loadInventory,
		loadInvoiceDetail,
		loadInvoices,
		loadRepairDetail,
		loadRepairs,
		loadReports,
		loadSales,
		loadSettingsLists,
		refreshBootstrap,
		refreshLowStock,
	});
	dataRefreshRef.current = {
		loadCustomerDetail,
		loadCustomers,
		loadExpenses,
		loadInventory,
		loadInvoiceDetail,
		loadInvoices,
		loadRepairDetail,
		loadRepairs,
		loadReports,
		loadSales,
		loadSettingsLists,
		refreshBootstrap,
		refreshLowStock,
	};

	const handleDataChanged = useCallback(
		(payload: DataChangeEvent) => {
			if (!authSession.authenticated || isSessionLocked || !payload?.domains?.length) {
				return;
			}
			const domains = new Set(payload.domains);
			const activePage = pageRef.current;
			const tasks: Array<Promise<unknown>> = [];
			const addTask = (task: Promise<unknown>) => {
				tasks.push(task.catch(() => undefined));
			};

			if (domains.has("customers") && activePage === "customers") {
				addTask(dataRefreshRef.current.loadCustomers());
				const selectedCustomerId = useCustomerStore.getState().selectedCustomerId;
				if (selectedCustomerId) {
					addTask(dataRefreshRef.current.loadCustomerDetail(selectedCustomerId));
				}
			}
			if (domains.has("repairs") && canViewRepairs && (activePage === "repairs" || activePage === "repair-detail")) {
				addTask(dataRefreshRef.current.loadRepairs());
				const selectedRepairId = useRepairStore.getState().selectedRepairId;
				if (selectedRepairId) {
					addTask(dataRefreshRef.current.loadRepairDetail(selectedRepairId));
				}
			}
			if (domains.has("inventory")) {
				addTask(dataRefreshRef.current.loadInventory(activePage === "pos" ? 500 : undefined));
				addTask(dataRefreshRef.current.refreshLowStock());
				usePosStore.getState().triggerPosProductsRefresh();
			}
			if (domains.has("sales") && canViewPos && activePage === "pos") {
				addTask(dataRefreshRef.current.loadSales());
			}
			if (domains.has("invoices") && activePage === "invoices") {
				addTask(dataRefreshRef.current.loadInvoices());
				const selectedInvoiceId = useOperationsStore.getState().selectedInvoiceId;
				if (selectedInvoiceId) {
					addTask(dataRefreshRef.current.loadInvoiceDetail(selectedInvoiceId));
				}
			}
			if (domains.has("expenses") && canViewExpenses && activePage === "expenses") {
				addTask(dataRefreshRef.current.loadExpenses());
			}
			if (domains.has("suppliers") || domains.has("purchaseOrders")) {
				addTask(dataRefreshRef.current.loadSettingsLists());
			}
			if (domains.has("dashboard") || domains.has("suppliers")) {
				addTask(dataRefreshRef.current.refreshBootstrap());
			}
			if (domains.has("reports") && canViewReports) {
				addTask(dataRefreshRef.current.loadReports(true));
			}

			if (tasks.length > 0) {
				void Promise.all(tasks);
			}
		},
		[canViewExpenses, canViewPos, canViewRepairs, canViewReports, authSession.authenticated, isSessionLocked],
	);

	useEffect(() => {
		if (!api?.onDataChanged) {
			return;
		}
		return api.onDataChanged(handleDataChanged);
	}, [api, handleDataChanged]);

	const refreshLicenseStatus = async () => {
		const status = await api.license.getStatus();
		setLicenseStatus(status);
		setActivationEndpoint((previous) => (previous.trim() ? previous : status.activationEndpoint || ""));
		return status;
	};

	const activateLicenseOnline = () => {
		void runTask(async () => {
			const status = await api.license.activateOnline({
				activationCode: activationCode.trim(),
				endpoint: activationEndpoint.trim() || undefined,
			});
			setLicenseStatus(status);
			if (status.appUsable) {
				window.location.reload();
			}
			return status;
		}, t("license.toast.activated"));
	};

	const saveLicenseChallenge = () => {
		void runTask(async () => {
			const result = await api.license.saveChallenge(activationCode.trim());
			if (!result.cancelled) {
				setLastChallengeText(result.challengeText || "");
			}
			return result;
		}, t("license.toast.challengeSaved"));
	};

	const importLicenseFile = () => {
		void runTask(async () => {
			const result = await api.license.importLicense();
			if (result.cancelled) {
				return result;
			}
			setLicenseStatus(result.status);
			if (result.status.appUsable) {
				window.location.reload();
			}
			return result;
		}, t("license.toast.fileImported"));
	};

	useEffect(() => {
		const root = document.documentElement;
		root.setAttribute("data-theme", uiTheme);
		root.setAttribute("data-lang", uiLanguage);
		root.setAttribute("dir", isArabic ? "rtl" : "ltr");
		root.setAttribute("lang", uiLanguage);
		root.classList.toggle("dark", uiTheme === "dark");
		root.classList.toggle("light", uiTheme === "light");
		window.localStorage.setItem("unoliteSystem.ui.theme", uiTheme);
		window.localStorage.setItem("unoliteSystem.ui.language", uiLanguage);
		void api.system.setMenuLanguage(uiLanguage).catch(() => undefined);
	}, [api, uiTheme, uiLanguage, isArabic]);

	const lifecycleRef = useRef({
		addToast,
		cartLength: cart.length,
		clearAuthenticatedData,
		closeAllModals,
		loadAuthenticatedData,
		posPaymentMethod,
		resetAuthStore,
		setAuthSession,
		setIsBootLoading,
		setIsPosBarcodeMode,
		setIsPosQuickFinalizeConfirmOpen,
		setLicenseStatus,
		setPosQuickFinalizePrint,
		t,
		uiLanguage,
	});
	lifecycleRef.current = {
		addToast,
		cartLength: cart.length,
		clearAuthenticatedData,
		closeAllModals,
		loadAuthenticatedData,
		posPaymentMethod,
		resetAuthStore,
		setAuthSession,
		setIsBootLoading,
		setIsPosBarcodeMode,
		setIsPosQuickFinalizeConfirmOpen,
		setLicenseStatus,
		setPosQuickFinalizePrint,
		t,
		uiLanguage,
	};

	useEffect(() => {
		let isMounted = true;
		const boot = async () => {
			try {
				const license = await api.license.getStatus();
				if (!isMounted) {
					return;
				}
				lifecycleRef.current.setLicenseStatus(license);
				setActivationEndpoint(license.activationEndpoint || "");
				if (!license.appUsable) {
					lifecycleRef.current.resetAuthStore();
					lifecycleRef.current.clearAuthenticatedData();
					return;
				}
				const session = await api.auth.status();
				if (!session.authenticated || !session.user) {
					lifecycleRef.current.resetAuthStore();
					lifecycleRef.current.clearAuthenticatedData();
					return;
				}
				lifecycleRef.current.setAuthSession(session);
				await lifecycleRef.current.loadAuthenticatedData(session.user.role);
			} catch (error) {
				if (isMounted) {
					lifecycleRef.current.addToast(
						"error",
						error instanceof Error
							? localizeErrorMessage(lifecycleRef.current.uiLanguage, error.message)
							: lifecycleRef.current.t("validation.failedToLoadApp"),
					);
				}
			} finally {
				if (isMounted) {
					lifecycleRef.current.setIsBootLoading(false);
				}
			}
		};
		void boot();

		const unsubscribe = api.onMenuAction((menuEvent, ...args) => {
			if (menuEvent.startsWith("quick-action:")) {
				const action = QUICK_ACTION_BY_CHANNEL[menuEvent as QuickActionChannel];
				if (action) {
					executeQuickAction(action, { source: "menu" });
				}
				return;
			}
			if (menuEvent === "new-record") {
				executeQuickAction(QUICK_ACTION_BY_CHANNEL["quick-action:new-sale"], {
					source: "menu",
				});
				return;
			}
			if (menuEvent === "navigate") {
				sidebarHandlerRef.current(args[0] as PageKey);
				return;
			}
			searchInputRef.current?.focus();
		});

		const keyHandler = (event: KeyboardEvent) => {
			if (isSessionLockedRef.current) {
				return;
			}
			const activePage = pageRef.current;
			const matchedQuickAction = QUICK_ACTIONS.find(
				(action) =>
					action.key === event.key.toLowerCase() &&
					Boolean(action.shift) === event.shiftKey &&
					Boolean(action.alt) === event.altKey &&
					(event.ctrlKey || event.metaKey),
			);
			if (matchedQuickAction) {
				event.preventDefault();
				executeQuickAction(matchedQuickAction, {
					source: "keyboard",
					target: event.target,
				});
				return;
			}
			if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "f") {
				event.preventDefault();
				searchInputRef.current?.focus();
			}
			if (activePage === "pos" && (event.ctrlKey || event.metaKey) && event.key === "Enter") {
				event.preventDefault();
				if (lifecycleRef.current.cartLength < 1) {
					lifecycleRef.current.addToast("error", lifecycleRef.current.t("sales.addAtLeastOneItemToCart"));
					return;
				}
				if (!lifecycleRef.current.posPaymentMethod) {
					lifecycleRef.current.addToast("error", lifecycleRef.current.t("sales.selectPaymentMethod"));
					return;
				}
				lifecycleRef.current.setPosQuickFinalizePrint(true);
				lifecycleRef.current.setIsPosQuickFinalizeConfirmOpen(true);
				return;
			}
			if (event.key === "Escape") {
				lifecycleRef.current.closeAllModals();
				useUiStore.getState().setIsLowStockOpen(false);
			}
			if (activePage === "pos" && (event.key === "F1" || event.key === "F2")) {
				event.preventDefault();
				const searchInput = document.getElementById("topbar-search");
				if (searchInput instanceof HTMLInputElement) {
					searchInput.focus();
				}
			}
			if (activePage === "pos" && event.key === "F3") {
				event.preventDefault();
				lifecycleRef.current.setIsPosBarcodeMode(true);
				const barcodeInput = document.getElementById("pos-barcode-input");
				if (barcodeInput instanceof HTMLInputElement) {
					barcodeInput.focus();
				}
				actionFunctionRefs.current.openPosWebcamScanner?.();
			}
			if (activePage === "pos" && event.key === "F4") {
				event.preventDefault();
				if (lifecycleRef.current.cartLength < 1) {
					lifecycleRef.current.addToast("error", lifecycleRef.current.t("sales.addAtLeastOneItemToCart"));
					return;
				}
				if (!lifecycleRef.current.posPaymentMethod) {
					lifecycleRef.current.addToast("error", lifecycleRef.current.t("sales.selectPaymentMethod"));
					return;
				}
				lifecycleRef.current.setPosQuickFinalizePrint(false);
				lifecycleRef.current.setIsPosQuickFinalizeConfirmOpen(true);
			}
			if (activePage === "pos" && event.key === "F7") {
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
				const targetTag = (event.target as HTMLElement | null)?.tagName?.toLowerCase();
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
	}, [api, executeQuickAction]);

	useEffect(() => {
		const nextPath = currentRoutePath === "/" ? PAGE_PATHS.dashboard : currentRoutePath;
		const mappedPage = PATH_PAGES[nextPath];
		if (!mappedPage) {
			navigate(PAGE_PATHS.dashboard, { replace: true });
			return;
		}
		if (page !== mappedPage) {
			setPage(mappedPage);
		}
	}, [currentRoutePath, navigate, page, setPage]);

	useEffect(() => {
		if (!authSession.authenticated || !currentUserRole) {
			return;
		}
		if (!allowedPages.includes(page)) {
			const fallbackPage = allowedPages[0] || "dashboard";
			setPage(fallbackPage);
			navigate(PAGE_PATHS[fallbackPage], { replace: true });
		}
	}, [authSession.authenticated, currentUserRole, allowedPages, page, setPage, navigate]);

	useEffect(() => {
		const clearInactivityTimers = () => {
			if (inactivityWarningTimeoutRef.current !== null) {
				window.clearTimeout(inactivityWarningTimeoutRef.current);
				inactivityWarningTimeoutRef.current = null;
			}
			if (inactivityTimeoutRef.current !== null) {
				window.clearTimeout(inactivityTimeoutRef.current);
				inactivityTimeoutRef.current = null;
			}
		};

		if (!authSession.authenticated || !authSession.user || !sessionAutoLockEnabled || isSessionLocked) {
			autoLockInProgressRef.current = false;
			setShowInactivityWarning(false);
			clearInactivityTimers();
			armInactivityTimerRef.current = null;
			return;
		}

		const timeoutMs = Math.max(1, sessionLockMinutes) * 60 * 1000;
		const warningDelayMs = Math.max(0, timeoutMs - INACTIVITY_WARNING_MS);
		const armTimer = () => {
			clearInactivityTimers();
			setShowInactivityWarning(false);
			if (warningDelayMs > 0) {
				inactivityWarningTimeoutRef.current = window.setTimeout(() => {
					setShowInactivityWarning(true);
				}, warningDelayMs);
			} else {
				setShowInactivityWarning(true);
			}
			inactivityTimeoutRef.current = window.setTimeout(() => {
				if (autoLockInProgressRef.current) {
					return;
				}
				autoLockInProgressRef.current = true;
				lockSession("inactivity");
				autoLockInProgressRef.current = false;
			}, timeoutMs);
		};
		armInactivityTimerRef.current = armTimer;

		const events = ["mousemove", "keydown", "mousedown", "touchstart", "scroll"];
		for (const eventName of events) {
			window.addEventListener(eventName, armTimer);
		}
		armTimer();
		return () => {
			for (const eventName of events) {
				window.removeEventListener(eventName, armTimer);
			}
			clearInactivityTimers();
			armInactivityTimerRef.current = null;
		};
	}, [
		authSession.authenticated,
		authSession.user,
		sessionAutoLockEnabled,
		sessionLockMinutes,
		isSessionLocked,
		lockSession,
	]);

	const showBootLoading = isBootLoading;
	const showLicenseGate = Boolean(licenseStatus && !licenseStatus.appUsable);
	const showLogin = !authSession.authenticated || !authSession.user;
	const showLockScreen = authSession.authenticated && Boolean(authSession.user) && isSessionLocked;
	const showInactivityWarningCard =
		authSession.authenticated && Boolean(authSession.user) && !isSessionLocked && showInactivityWarning;
	const showDashboardLoading = !bootstrap || !dashboard;
	const licenseStateLabel =
		licenseStatus?.state === "ACTIVE"
			? t("license.state.active")
			: licenseStatus?.state === "GRACE"
				? t("license.state.gracePeriod")
				: licenseStatus?.state === "EXPIRED"
					? t("license.state.expired")
					: licenseStatus?.state === "INVALID"
						? t("license.state.invalid")
						: licenseStatus?.state === "UNCONFIGURED"
							? t("license.state.unconfigured")
							: t("license.state.unlicensed");
	const translatedLicenseReason = licenseStatus?.reasonKey ? t(licenseStatus.reasonKey) : "";
	const licenseReason =
		translatedLicenseReason && translatedLicenseReason !== licenseStatus?.reasonKey
			? translatedLicenseReason
			: licenseStatus?.reasonKey === "validation.licenseActivationRequired"
				? t("license.reason.activationRequired")
				: licenseStatus?.reasonKey === "validation.licenseMachineMismatch"
					? t("license.reason.machineMismatch")
					: licenseStatus?.reasonKey === "validation.licenseExpired"
						? t("license.reason.expired")
						: licenseStatus?.reasonKey === "validation.licensePublicKeyMissing"
							? t("license.reason.publicKeyMissing")
							: licenseStatus?.reasonKey === "validation.licenseClockRollback"
								? t("license.reason.clockRollback")
								: licenseStatus?.reasonKey === "validation.licenseOfflineCheckInRequired"
									? t("license.reason.offlineCheckInRequired")
									: t("license.reason.validationFailed");
	const licenseView = (
		<div className="appbg relative min-h-screen">
			<div
				className={`absolute top-4 z-10 flex items-center gap-2 rounded-lg border border-[#2a2a35] bg-white p-2 dark:bg-main-black ${
					isArabic ? "left-4" : "right-4"
				}`}
			>
				<select
					value={uiLanguage}
					onChange={(event) => setUiLanguage(event.target.value as "en" | "ar")}
					className="rounded border border-[#2a2a35] bg-[#0f0f10] px-0 py-1 text-xs! dark:bg-main/20"
				>
					<option value="en">{t("lang.en")}</option>
					<option value="ar">{t("lang.ar")}</option>
				</select>
				<select
					value={uiTheme}
					onChange={(event) => setUiTheme(event.target.value as "dark" | "light")}
					className="rounded border border-[#2a2a35] bg-[#0f0f10] px-0 py-1 text-xs! dark:bg-main/20"
				>
					<option value="dark">{t("theme.dark")}</option>
					<option value="light">{t("theme.light")}</option>
				</select>
			</div>
			<div className="mx-auto flex min-h-screen w-full max-w-4xl flex-col items-center justify-center gap-6 px-6">
				<button
					type="button"
					onClick={() => handleSidebarSelect("about")}
					className="flex items-center justify-center gap-1 text-main text-xl! transition hover:text-main!"
				>
					<span>{t("nav.about")}</span>
					<Info size={20} />
				</button>

				{licenseStatus?.reasonKey === "validation.licenseClockRollback" && (
					<div className="flex w-full animate-pulse items-center gap-3 rounded-xl border border-red-600/40 bg-red-600/20 p-4 text-red-500">
						<AlertTriangle size={24} className="shrink-0" />
						<div>
							<p className="font-bold">{t("license.reason.clockRollback")}</p>
							<p className="text-sm opacity-90">{t("license.reason.clockRollbackHint")}</p>
						</div>
					</div>
				)}

				<div className="w-full space-y-4 rounded-2xl border border-[#2a2a35] bg-main-black p-6">
					<div className="flex flex-wrap items-start justify-between gap-3">
						<div>
							<p className="text-[#6b7280] text-xs uppercase tracking-[0.2em]">{t("app.title")}</p>
							<h1 className="mt-1 font-semibold text-[#f1f1f3] text-lg">{t("license.activationRequiredTitle")}</h1>
							<p className="mt-1 text-[#9ca3af] text-sm">{licenseReason}</p>
						</div>
						<span className="rounded-md border border-red-900 bg-red-600 px-3 py-1 font-bold text-white text-xs">
							{licenseStateLabel}
						</span>
					</div>

					<div className="grid gap-3 md:grid-cols-2">
						<div className="rounded-lg border border-[#2a2a35] bg-gray-500/10 p-3 text-xs dark:bg-[#111116]">
							<p className="font bold text-black text-md dark:text-[#9ca3af]">{t("license.machineLabel")}</p>
							<p className="mt-1 text-main">{licenseStatus?.machineLabel || "-"}</p>
						</div>
						<div className="rounded-lg border border-[#2a2a35] bg-gray-500/10 p-3 text-xs dark:bg-[#111116]">
							<p className="font bold text-black text-md dark:text-[#9ca3af]">{t("license.machineHash")}</p>
							<p className="mt-1 break-all font-mono text-main">{licenseStatus?.machineHash || "-"}</p>
						</div>
					</div>

					<label className="space-y-1">
						<span className="text-[#9ca3af] text-xs">{t("license.activationCode")}</span>
						<input
							value={activationCode}
							onChange={(event) => setActivationCode(event.target.value)}
							placeholder={t("license.activationCodePlaceholder")}
							autoComplete="off"
							className="w-full rounded-md border border-[#2a2a35] bg-white px-3 py-2 text-[#f1f1f3] text-sm dark:bg-[#0f0f10]"
						/>
					</label>

					<label className="space-y-1">
						<span className="text-[#9ca3af] text-xs">{t("license.activationEndpoint")}</span>
						<input
							value={activationEndpoint}
							onChange={(event) => setActivationEndpoint(event.target.value)}
							placeholder={t("license.activationEndpointPlaceholder")}
							autoComplete="off"
							className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-[#f1f1f3] text-sm"
						/>
					</label>

					<div className="mt-5 flex flex-wrap gap-2 text-md!">
						<button
							type="button"
							onClick={activateLicenseOnline}
							className="flex items-center gap-2 rounded-xl border-yellow-900 bg-yellow-400 px-3 py-2 font-medium text-black text-xs"
						>
							{t("license.activateOnline")}
							<Globe />
						</button>
						<button
							type="button"
							onClick={saveLicenseChallenge}
							className="flex items-center gap-2 rounded-xl border border-black/50 bg-main px-3 py-2 font-bold text-white text-xs"
						>
							{t("license.saveOfflineChallenge")}
							<GlobeX />
						</button>
						<button
							type="button"
							onClick={importLicenseFile}
							className="flex items-center gap-2 rounded-xl border border-green-900 bg-green-600 px-3 py-2 text-white text-xs"
						>
							{t("license.importLicenseFile")}
							<Import />
						</button>
						<button
							type="button"
							onClick={() => void runTask(refreshLicenseStatus, t("license.toast.statusRefreshed"))}
							className="flex items-center gap-2 rounded-full border border-[#2a2a35] bg-black/10 px-3 py-0 text-black text-xs dark:bg-black dark:text-white"
						>
							{t("license.refreshStatus")}
							<RefreshCcw className="size-4" />
						</button>
					</div>

					{licenseStatus?.license ? (
						<div className="rounded-lg border border-[#2a2a35] bg-gray-900/10 p-3 text-main text-md! dark:bg-black dark:text-white">
							<p>
								{t("license.customer")}:{" "}
								<span className="text-black dark:text-main">{licenseStatus.license.customerName}</span>
							</p>
							<p className="mt-1">
								{t("license.licenseId")}:{" "}
								<span className="font-mono text-black dark:text-main">{licenseStatus.license.licenseId}</span>
							</p>
							<p className="mt-1">
								{t("license.expires")}:{" "}
								<span className="text-black dark:text-main">{safeDateLabel(licenseStatus.license.expiresAt)}</span>
							</p>
							{licenseStatus.graceEndsAt ? (
								<p className="mt-1">
									{t("license.graceEnds")}:{" "}
									<span className="text-black dark:text-main">{safeDateLabel(licenseStatus.graceEndsAt)}</span>
								</p>
							) : null}
							{licenseStatus.offlineCheckInDueAt ? (
								<p className="mt-1">
									{t("license.offlineCheckInDue")}:{" "}
									<span className="text-black dark:text-main">{safeDateLabel(licenseStatus.offlineCheckInDueAt)}</span>
								</p>
							) : null}
							{licenseStatus.fingerprintMatch ? (
								<p className="mt-1">
									{t("license.fingerprintScore")}:{" "}
									<span className="text-black dark:text-main">
										{licenseStatus.fingerprintMatch.score}% / {licenseStatus.fingerprintMatch.threshold}%
									</span>
								</p>
							) : null}
							<p className="mt-1">
								{t("license.features")}:{" "}
								<span className="text-black dark:text-main">
									{(licenseStatus.enabledFeatures || []).join(", ") || "-"}
								</span>
							</p>
						</div>
					) : null}

					{lastChallengeText ? (
						<div className="rounded-lg border border-[#2a2a35] bg-gray-900/10 p-3 text-black dark:bg-black">
							<p className="text-black text-md dark:text-white">{t("license.latestChallengePreview")}</p>
							<pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap text-[11px] text-black dark:text-main">
								{lastChallengeText}
							</pre>
						</div>
					) : null}
				</div>
			</div>
			<Toaster position="top-right" />
			{isLoading ? <WorkingIndicator message={t("status.working")} /> : null}
		</div>
	);
	const loginView = (
		<div className="appbg relative min-h-screen">
			<div
				className={`absolute top-4 z-10 flex items-center gap-2 rounded-lg border border-[#2a2a35] bg-white p-2 dark:bg-main ${
					isArabic ? "left-4" : "right-4"
				}`}
			>
				<select
					value={uiLanguage}
					onChange={(event) => setUiLanguage(event.target.value as "en" | "ar")}
					className="rounded border border-[#2a2a35] bg-[#0f0f10] px-0 py-1 text-xs! dark:bg-main-black/40"
				>
					<option value="en">{t("lang.en")}</option>
					<option value="ar">{t("lang.ar")}</option>
				</select>
				<select
					value={uiTheme}
					onChange={(event) => setUiTheme(event.target.value as "dark" | "light")}
					className="rounded border border-[#2a2a35] bg-[#0f0f10] px-0 py-1 text-xs! dark:bg-main-black/40"
				>
					<option value="dark">{t("theme.dark")}</option>
					<option value="light">{t("theme.light")}</option>
				</select>
			</div>
			<div className="mx-auto flex min-h-screen w-full max-w-md items-center px-6">
				<form
					onSubmit={submitLogin}
					className="w-full space-y-4 rounded-2xl border border-black/20 bg-main-black p-6 shadow-black/30 shadow-xl"
				>
					<div>
						<p className="text-[#6b7280] text-sm uppercase tracking-[0.2em]">{t("app.title")}</p>
						<h1 className="mt-1 font-bold text-xl">{t("auth.pinLogin")}</h1>
					</div>
					{isLoginAccountLocked ? (
						<p className="rounded-md border border-[#ef4444]/50 bg-[#ef4444]/10 px-3 py-2 font-bold text-red-600 text-sm dark:text-[#fca5a5]">
							{t("auth.accountLockedCountdown").replace("{time}", formatCountdown(loginLockRemainingMs))}
						</p>
					) : null}
					<label className="space-y-1">
						<span className="text-[#9ca3af] text-md">{t("auth.username")}</span>
						<input
							aria-label={t("auth.username")}
							{...registerLoginField("username")}
							placeholder={t("auth.username")}
							autoComplete="username"
							className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
						/>
					</label>
					{loginErrors.username ? (
						<p className="text-[#ef4444] text-sm">{t(loginErrors.username.message || "")}</p>
					) : null}
					<label className="space-y-1">
						<span className="text-[#9ca3af] text-md">{t("auth.pinOptional")}</span>
						<input
							aria-label={t("auth.pinOptional")}
							{...registerLoginField("pin")}
							type="password"
							inputMode="numeric"
							pattern="\d*"
							maxLength={6}
							placeholder={t("auth.pinOptional")}
							autoComplete="one-time-code"
							className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm"
						/>
					</label>
					{loginErrors.pin ? <p className="pt-1 text-[#ef4444] text-sm">{t(loginErrors.pin.message || "")}</p> : null}
					<div className="mt-4 flex w-full justify-end">
						<button
							type="submit"
							disabled={isLoginAccountLocked}
							className="w-fit rounded-md bg-main px-3 py-2 font-medium text-lg! text-white disabled:cursor-not-allowed disabled:opacity-50"
						>
							{t("auth.unlockPos")}
						</button>
					</div>
					<p className="text-[#6b7280] text-sm">{t("auth.defaultAccountsHint")}</p>
					<div className="flex justify-center pt-2">
						<button
							type="button"
							onClick={() => handleSidebarSelect("about")}
							className="flex items-center gap-1.5 text-[#9ca3af] text-xs transition hover:text-main"
						>
							<Info size={14} />
							<span>{t("nav.about")}</span>
						</button>
					</div>
				</form>
			</div>
			<Toaster position="top-right" />
			{isLoading ? <WorkingIndicator message={t("status.working")} /> : null}
		</div>
	);

	const lockView = (
		<div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0f0f10]/90 px-6 backdrop-blur-sm">
			<form
				onSubmit={submitUnlock}
				className="w-full max-w-md space-y-4 rounded-2xl border border-[#2a2a35] bg-main-black p-6 shadow-black/20 shadow-lg dark:bg-black"
			>
				<div>
					<p className="text-[#6b7280] text-md uppercase tracking-[0.2em] dark:text-white">{t("auth.sessionLocked")}</p>
					<h2 className="mt-1 font-semibold text-2xl text-[#f1f1f3]">
						{authSession.user?.displayName || authSession.user?.username}
					</h2>
				</div>
				<label className="space-y-1">
					<input
						aria-label={t("auth.pinOptional")}
						{...registerUnlockField("pin")}
						type="password"
						inputMode="numeric"
						pattern="\d*"
						maxLength={6}
						placeholder={t("auth.pinOptional")}
						className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-[#f1f1f3] text-sm dark:text-white dark:placeholder:text-white"
					/>
				</label>
				{unlockErrors.pin ? <p className="mt-2 text-[#ef4444] text-sm">{t(unlockErrors.pin.message || "")}</p> : null}
				<div className="mt-4 flex justify-end gap-2">
					<button
						type="button"
						onClick={handleLogout}
						className="rounded-md border border-[#2a2a35] bg-red-600 px-3 py-2 text-white text-xs"
					>
						{t("auth.signOut")}
					</button>
					<button type="submit" className="rounded-md bg-green-600 px-8 py-2 font-medium text-white text-xs">
						{t("auth.unlock")}
					</button>
				</div>
			</form>
		</div>
	);

	const inactivityWarningView = (
		<div
			className={`fixed bottom-4 z-40 w-full max-w-sm rounded-xl border border-[#f59e0b]/40 bg-main-black p-4 shadow-xl ${
				isArabic ? "left-4" : "right-4"
			}`}
		>
			<p className="font-semibold text-[#fbbf24] text-sm">{t("auth.sessionLockWarning")}</p>
			<div className="mt-3 flex justify-end">
				<button
					type="button"
					onClick={handleStayActive}
					className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 font-medium text-[#f1f1f3] text-sm"
				>
					{t("auth.stayActive")}
				</button>
			</div>
		</div>
	);

	const topSearchPlaceholder =
		page === "repairs"
			? t("top.search.repairs")
			: page === "customers"
				? t("top.search.customers")
				: page === "inventory"
					? inventoryWorkspaceTab === "purchase-orders"
						? t("top.search.purchaseOrders")
						: t("top.search.inventory")
					: page === "purchase-orders"
						? t("top.search.purchaseOrders")
						: page === "pos"
							? t("top.search.pos")
							: page === "invoices"
								? t("top.search.invoices")
								: page === "refunds"
									? t("top.search.refunds")
									: page === "expenses"
										? t("top.search.expenses")
										: page === "debts"
											? t("top.search.debts")
											: page === "electronic-services"
												? t("electronicServices.title")
												: t("top.search.default");

	const activePageTitle =
		page === "repair-detail"
			? `${t("page.repairDetail")}${selectedRepair ? ` • ${selectedRepair.ticketNumber}` : ""}`
			: t(visibleNavItems.find((item) => item.key === page)?.labelKey || "app.title");

	const openRepairDetail = (repairId: number) => {
		setSelectedRepairId(repairId);
		setPage("repair-detail");
		if (currentRoutePath !== PAGE_PATHS["repair-detail"]) {
			navigate(PAGE_PATHS["repair-detail"]);
		}
	};

	const toggleSelectedRepairPinVisibility = () => {
		if (!selectedRepair?.hasPasswordPin) {
			return;
		}
		if (selectedRepair.passwordPin) {
			setSelectedRepair((prev) => (prev ? { ...prev, passwordPin: null } : prev));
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

	const getRepairDurationLabel = (repair: RepairJob) => formatElapsedRepairTime(repair.receivedAt, repair.status, t);

	const getDeliveryRemainingLabel = (repair: RepairJob) =>
		formatRemainingDeliveryTime(repair.estimatedCompletionDate, repair.status, t);

	const getDeliveryRemainingClass = (repair: RepairJob) => {
		const daysLeft = getRemainingDeliveryDays(repair.estimatedCompletionDate, repair.status);
		if (daysLeft === null) {
			if (repair.status === "DELIVERED") {
				return "text-[#22c55e] font-semibold";
			}
			if (repair.status === "CANCELLED") {
				return "text-[#ef4444] font-semibold";
			}
			if (repair.status === "READY") {
				return "text-[#f59e0b] font-semibold";
			}
			return "text-[#9ca3af]";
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
		if (repair.status === "DELIVERED") {
			return "text-[#22c55e] font-semibold";
		}
		if (repair.status === "CANCELLED") {
			return "text-[#ef4444] font-semibold";
		}
		if (repair.status === "READY") {
			return "text-[#f59e0b] font-semibold";
		}
		const elapsedDays = getElapsedRepairDays(repair.receivedAt, repair.status);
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
					label: t("dashboard.income"),
					data: revenueChart.map((item) => item.income),
					borderColor: "#6366f1",
					backgroundColor: "rgba(99,102,241,0.24)",
					tension: 0.35,
					fill: true,
				},
				{
					label: t("dashboard.expenses"),
					data: revenueChart.map((item) => item.expenses),
					borderColor: "#ef4444",
					backgroundColor: "rgba(239,68,68,0.16)",
					tension: 0.35,
					fill: true,
				},
			],
		};
	}, [dashboard, t]);

	const topSellingChartData = useMemo(() => {
		const topSellingItems = dashboard?.topSellingItems || [];
		return {
			labels: topSellingItems.map((item) => item.name),
			datasets: [
				{
					label: t("dashboard.revenue"),
					data: topSellingItems.map((item) => item.revenue),
					backgroundColor: "rgba(99,102,241,0.7)",
					borderColor: "#6366f1",
					borderWidth: 1,
				},
			],
		};
	}, [dashboard, t]);

	const expensesByCategory = useMemo(() => {
		const summaryCategories = expenses.summary?.categories || [];
		return summaryCategories.reduce<Record<string, number>>((acc, item) => {
			acc[item.category] = toNumber(item.total, 0);
			return acc;
		}, {});
	}, [expenses.summary?.categories]);

	const expenseDonutData = useMemo(
		() => ({
			labels: Object.keys(expensesByCategory).map((category) => translateExpenseCategory(category, t)),
			datasets: [
				{
					data: Object.values(expensesByCategory),
					backgroundColor: ["#6366f1", "#22c55e", "#f59e0b", "#ef4444", "#06b6d4", "#8b5cf6"],
				},
			],
		}),
		[expensesByCategory, t],
	);

	const cartSubtotal = useMemo(() => cart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0), [cart]);
	const cartProfit = useMemo(
		() => cart.reduce((sum, item) => sum + (item.unitPrice - toNumber(item.costPrice, 0)) * item.quantity, 0),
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
					costPrice: toNumber(item.costPrice, 0),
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
		setCart((prev) => prev.filter((item) => item.inventoryItemId !== inventoryItemId));
	};

	const clearCart = (requireConfirmation = true) => {
		if (cart.length < 1) {
			return;
		}
		if (requireConfirmation && !window.confirm(t("sales.clearCurrentCartConfirm"))) {
			return;
		}
		setCart([]);
		setPosDiscountValue("0");
		setPosNotes("");
		const walkInCustomer = useCustomerStore
			.getState()
			.customers.rows.find(
				(customer: Customer) =>
					`${customer?.phone || ""}`.trim().toUpperCase() === "WALK-IN" ||
					`${customer?.name || ""}`.trim().toLowerCase() === "walk-in customer",
			);
		setPosCustomerId(walkInCustomer?.id ? `${walkInCustomer.id}` : "");
		setSplitPayments([]);
		setCashTendered("");
	};

	const addProductByBarcode = (rawCode: string) => {
		const normalizedRawCode = rawCode.trim();
		const code = normalizedRawCode.toLowerCase();
		if (!code) {
			return;
		}
		void (async () => {
			const inventoryRows = useInventoryStore.getState().inventory.rows;
			let matched: InventoryItem | null | undefined = inventoryRows.find((item) => {
				const barcode = `${item.barcode || ""}`.trim().toLowerCase();
				const sku = `${item.sku || ""}`.trim().toLowerCase();
				return barcode === code || sku === code;
			});

			if (!matched) {
				matched = await api.inventory.getByCode(normalizedRawCode);
			}
			if (!matched) {
				addToast("error", `${t("sales.noProductFoundForCode")} "${rawCode}".`);
				return;
			}
			if (matched.quantity <= 0) {
				addToast("error", `${matched.name} ${t("sales.isOutOfStock")}.`);
				return;
			}
			addProductToCart(matched);
		})();
	};

	const finalizeSale = () => {
		if (cart.length < 1) {
			addToast("error", t("sales.addAtLeastOneItemToCart"));
			return;
		}
		if (!posPaymentMethod) {
			addToast("error", t("sales.selectPaymentMethod"));
			return;
		}
		setIsPosFinalizeModalOpen(true);
	};

	const quickFinalizeSale = (options: { print?: boolean } = {}) => {
		const posState = usePosStore.getState();
		const activeCart = posState.cart;
		if (activeCart.length < 1) {
			addToast("error", t("sales.addAtLeastOneItemToCart"));
			return;
		}
		if (!posState.posPaymentMethod) {
			addToast("error", t("sales.selectPaymentMethod"));
			return;
		}
		if (posState.posDebitEnabled) {
			const selectedCustomer = useCustomerStore
				.getState()
				.customers.rows.find((customer: Customer) => `${customer.id}` === posState.posCustomerId);
			const customerPhone = `${selectedCustomer?.phone || ""}`.trim();
			if (!posState.posCustomerId || !customerPhone || customerPhone.toUpperCase() === "WALK-IN") {
				addToast(
					"error",
					uiLanguage === "ar"
						? "البيع الآجل يتطلب اختيار عميل مسجل برقم هاتف."
						: "Credit sale requires a saved customer with a phone number.",
				);
				return;
			}
		}
		const successMessage = options.print
			? uiLanguage === "ar"
				? "تم البيع بنجاح وتم إرسال الفاتورة للطباعة."
				: "Sale completed and receipt sent to printer."
			: uiLanguage === "ar"
				? "تم البيع بنجاح. النظام جاهز للبيع التالي."
				: "Sale completed successfully. Ready for the next sale.";

		void runTask(async () => {
			const payableNow = Math.max(0, cartFinal);
			const debitPaidAmount = Math.max(
				0,
				Number(posState.posDebitEnabled ? posState.posDebitPaidAmount || 0 : payableNow),
			);
			const payments =
				posState.posPaymentMethod === "OTHER"
					? posState.splitPayments
							.map((payment) => ({
								method: payment.method,
								amount: Math.max(0, Number(payment.amount || 0)),
								reference: payment.reference || null,
							}))
							.filter((payment) => payment.amount > 0)
					: [
							{
								method: posState.posPaymentMethod,
								amount:
									!posState.posDebitEnabled && posState.posPaymentMethod === "CASH" && Number(posState.cashTendered) > 0
										? Math.min(Number(posState.cashTendered), payableNow)
										: Math.min(debitPaidAmount, payableNow),
								reference: null,
							},
						];

			const createdSale = await api.sales.create({
				customerId: posState.posCustomerId ? Number(posState.posCustomerId) : null,
				paymentMethod: posState.posPaymentMethod,
				payments,
				taxEnabled: posState.posTaxEnabled,
				taxRate: Number(posState.posTaxRate || 0),
				discountAmount: computedDiscount,
				loyaltyRedeemedPoints: 0,
				debitEnabled: Boolean(posState.posDebitEnabled),
				debitDueDate: posState.posDebitEnabled ? posState.posDebitDueDate || getDefaultDebitDueDate() : null,
				notes: posState.posNotes,
				items: activeCart.map((item) => ({
					inventoryItemId: item.inventoryItemId,
					quantity: item.quantity,
					unitPrice: item.unitPrice,
				})),
			});

			if (!createdSale) {
				return;
			}

			setLastPosSale({
				saleId: createdSale.id,
				saleNumber: createdSale.saleNumber,
				invoiceId: createdSale.invoice?.id || null,
			});
			usePosStore.getState().triggerPosProductsRefresh();
			clearCart(false);
			usePosStore.getState().setPosBarcodeInput("");
			usePosStore.getState().setPosDebitEnabled(false);
			usePosStore.getState().setPosDebitPaidAmount("");
			usePosStore.getState().setPosDebitDueDate("");
			setIsPosFinalizeModalOpen(false);
			setIsPosPostSaleModalOpen(false);

			await Promise.all([loadSales(), loadInventory(500), loadInvoices(), refreshBootstrap(), refreshLowStock()]);

			if (options.print && createdSale.invoice?.id) {
				await api.invoices.print(createdSale.invoice.id, uiLanguage);
			}

			const searchInput = document.getElementById("topbar-search");
			if (searchInput instanceof HTMLInputElement) {
				searchInput.focus();
				searchInput.select();
			}

			return createdSale;
		}, successMessage);
	};
	const holdSale = () => {
		if (cart.length < 1) {
			addToast("error", t("sales.addAtLeastOneItemToHold"));
			return;
		}
		void runTask(async () => {
			await api.sales.park({
				customerId: usePosStore.getState().posCustomerId ? Number(usePosStore.getState().posCustomerId) : null,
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
		}, t("sales.saleHeld"));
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
			addToast("error", t("reports.notAllowedToExport"));
			return;
		}
		void runTask(
			async () => {
				const { reportTab, reportRange } = useOperationsStore.getState();
				const lang = useUiStore.getState().uiLanguage || "en";
				await api.reports.exportReport(reportTab, reportRange, formatType, lang);
			},
			t(formatType === "pdf" ? "reports.reportExportStartedPdf" : "reports.reportExportStartedCsv"),
		);
	};

	const saveSettings = () => {
		if (!isAdmin) {
			addToast("error", t("settings.onlyAdminCanUpdateSettings"));
			return;
		}
		void runTask(async () => {
			await api.settings.update({
				...settingsForm,
				defaultTaxRate: Number(settingsForm.defaultTaxRate),
			});
			await refreshBootstrap();
		}, t("settings.settingsUpdated"));
	};

	const createUserAccount = () => {
		void runTask(async () => {
			if (!authUserForm.username.trim()) {
				throw new Error("validation.usernameRequired");
			}
			if (!isValidOptionalPin(authUserForm.password)) {
				throw new Error("validation.pinOptionalDigits");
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
		}, t("settings.userAccountCreated"));
	};

	const toggleUserActivation = (user: AuthUser) => {
		void runTask(
			async () => {
				await api.auth.users.update(user.id, { isActive: !user.isActive });
				await loadAuthUsers("ADMIN");
			},
			user.isActive ? t("settings.userDeactivated") : t("settings.userActivated"),
		);
	};

	const deleteUserAccount = (user: AuthUser) => {
		void runTask(async () => {
			await api.auth.users.delete(user.id);
			await loadAuthUsers("ADMIN");
		}, t("settings.userDeleted"));
	};

	const changeMyPassword = () => {
		void runTask(async () => {
			if (
				!isValidOptionalPin(passwordChangeForm.currentPassword) ||
				!isValidOptionalPin(passwordChangeForm.nextPassword)
			) {
				throw new Error("validation.pinOptionalDigits");
			}
			const response = await api.auth.changePassword(
				passwordChangeForm.currentPassword.trim(),
				passwordChangeForm.nextPassword.trim(),
			);
			if (response.user) {
				setAuthSession({ authenticated: true, user: response.user });
			}
			setPasswordChangeForm({ currentPassword: "", nextPassword: "" });
		}, t("settings.pinUpdated"));
	};

	const setSort = <T extends { sortBy: string; sortOrder: SortOrder }>(
		setter: (value: T | ((previous: T) => T)) => void,
		field: string,
	) => {
		setter((prev) => ({
			...prev,
			sortBy: field,
			sortOrder: prev.sortBy === field && prev.sortOrder === "asc" ? "desc" : "asc",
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
		quickFinalizeSale,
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
		loadSales,
		loadReports,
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
		t,
		toggleUserActivation,
		toggleSelectedRepairPinVisibility,
		toNumber,
		updateCartItemDiscount,
		updateCartQuantity,
		updateCartUnitPrice,
	};

	const stableActionFns = useMemo<AppActionFunctions>(
		() => ({
			addToast: (type, message) => actionFunctionRefs.current.addToast(type, message),
			addProductByBarcode: (rawCode) => actionFunctionRefs.current.addProductByBarcode(rawCode),
			addProductToCart: (item) => actionFunctionRefs.current.addProductToCart(item),
			clearCart: (requireConfirmation) => actionFunctionRefs.current.clearCart(requireConfirmation),
			changeMyPassword: () => actionFunctionRefs.current.changeMyPassword(),
			closeInventoryModal: () => actionFunctionRefs.current.closeInventoryModal(),
			createUserAccount: () => actionFunctionRefs.current.createUserAccount(),
			deleteUserAccount: (user) => actionFunctionRefs.current.deleteUserAccount(user),
			exportReport: (formatType) => actionFunctionRefs.current.exportReport(formatType),
			finalizeSale: () => actionFunctionRefs.current.finalizeSale(),
			quickFinalizeSale: (options) => actionFunctionRefs.current.quickFinalizeSale(options),
			holdSale: () => actionFunctionRefs.current.holdSale(),
			getDeliveryRemainingClass: (repair) => actionFunctionRefs.current.getDeliveryRemainingClass(repair),
			getDeliveryRemainingLabel: (repair) => actionFunctionRefs.current.getDeliveryRemainingLabel(repair),
			getRepairDurationClass: (repair) => actionFunctionRefs.current.getRepairDurationClass(repair),
			getRepairDurationLabel: (repair) => actionFunctionRefs.current.getRepairDurationLabel(repair),
			loadCustomers: () => actionFunctionRefs.current.loadCustomers(),
			loadExpenses: () => actionFunctionRefs.current.loadExpenses(),
			loadInventory: (pageSizeOverride) => actionFunctionRefs.current.loadInventory(pageSizeOverride),
			loadInvoiceDetail: (invoiceId) => actionFunctionRefs.current.loadInvoiceDetail(invoiceId),
			loadInvoices: () => actionFunctionRefs.current.loadInvoices(),
			loadSales: () => actionFunctionRefs.current.loadSales(),
			loadReports: (force) => actionFunctionRefs.current.loadReports(force),
			loadRepairDetail: (repairId) => actionFunctionRefs.current.loadRepairDetail(repairId),
			loadRepairs: () => actionFunctionRefs.current.loadRepairs(),
			loadSettingsLists: () => actionFunctionRefs.current.loadSettingsLists(),
			money: (value) => actionFunctionRefs.current.money(value),
			openCreateCustomerModal: () => actionFunctionRefs.current.openCreateCustomerModal(),
			openCreateInventoryModal: () => actionFunctionRefs.current.openCreateInventoryModal(),
			openCreateInvoiceModal: (defaults) => actionFunctionRefs.current.openCreateInvoiceModal(defaults),
			openCreateRepairModal: () => actionFunctionRefs.current.openCreateRepairModal(),
			openEditCustomerModal: (customer) => actionFunctionRefs.current.openEditCustomerModal(customer),
			openEditInventoryModal: (item) => actionFunctionRefs.current.openEditInventoryModal(item),
			openEditInvoiceModal: (invoice) => actionFunctionRefs.current.openEditInvoiceModal(invoice),
			openEditRepairModal: (repair) => actionFunctionRefs.current.openEditRepairModal(repair),
			openParkedSales: () => actionFunctionRefs.current.openParkedSales(),
			openPosWebcamScanner: () => actionFunctionRefs.current.openPosWebcamScanner(),
			openRepairDetail: (repairId) => actionFunctionRefs.current.openRepairDetail(repairId),
			removeFromCart: (inventoryItemId) => actionFunctionRefs.current.removeFromCart(inventoryItemId),
			refreshBootstrap: () => actionFunctionRefs.current.refreshBootstrap(),
			refreshLowStock: () => actionFunctionRefs.current.refreshLowStock(),
			runTask: (task, successMessage) => actionFunctionRefs.current.runTask(task, successMessage),
			safeDateLabel: (value) => actionFunctionRefs.current.safeDateLabel(value),
			saveSettings: () => actionFunctionRefs.current.saveSettings(),
			setPage: (page) => actionFunctionRefs.current.setPage(page),
			setSort: (setter, field) => actionFunctionRefs.current.setSort(setter, field),
			t: (key) => actionFunctionRefs.current.t(key),
			toggleUserActivation: (user) => actionFunctionRefs.current.toggleUserActivation(user),
			toggleSelectedRepairPinVisibility: () => actionFunctionRefs.current.toggleSelectedRepairPinVisibility(),
			toNumber: (value, fallback) => actionFunctionRefs.current.toNumber(value, fallback),
			updateCartQuantity: (inventoryItemId, quantity) =>
				actionFunctionRefs.current.updateCartQuantity(inventoryItemId, quantity),
			updateCartItemDiscount: (inventoryItemId, discountMode, discountValue) =>
				actionFunctionRefs.current.updateCartItemDiscount(inventoryItemId, discountMode, discountValue),
			updateCartUnitPrice: (inventoryItemId, unitPrice) =>
				actionFunctionRefs.current.updateCartUnitPrice(inventoryItemId, unitPrice),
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
			cartProfit,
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
			cartProfit,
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

	const renderPage = (activePage: PageKey) => {
		if (activePage === "dashboard") {
			return <DashboardPage />;
		}
		if (activePage === "repairs") {
			return <RepairJobsPage />;
		}
		if (activePage === "repair-detail") {
			return <RepairJobDetailPage />;
		}
		if (activePage === "customers") {
			return <CustomersPage />;
		}
		if (activePage === "inventory") {
			return <InventoryWorkspacePage />;
		}
		if (activePage === "purchase-orders") {
			return <InventoryWorkspacePage initialTab="purchase-orders" />;
		}
		if (activePage === "pos") {
			return <SalesPage />;
		}
		if (activePage === "invoices") {
			return <InvoicesPage />;
		}
		if (activePage === "refunds") {
			return <RefundsPage />;
		}
		if (activePage === "expenses") {
			return <ExpensesPage />;
		}
		if (activePage === "debts") {
			return <DebtsPage />;
		}
		if (activePage === "electronic-services") {
			return <ElectronicServicesPage />;
		}
		if (activePage === "reports") {
			return <ReportsPage />;
		}
		if (activePage === "about") {
			return <AboutPage />;
		}
		return <SettingsPage />;
	};

	if (showBootLoading) {
		return <BootLoading message={t("app.loading")} />;
	}

	const isPublicAboutRoute = currentRoutePath === PAGE_PATHS.about || page === "about";

	if (isPublicAboutRoute && !authSession.user) {
		return (
			<div dir={isArabic ? "rtl" : "ltr"} className="appbg min-h-screen overflow-y-auto px-6 py-12">
				<div className="mx-auto mb-8 flex max-w-4xl justify-end">
					<button
						onClick={() => handleSidebarSelect("dashboard")}
						className="flex items-center gap-2 rounded-lg border border-[#2a2a35] bg-main-black px-4 py-2 font-semibold text-[#f1f1f3] text-sm transition hover:bg-red-600/70! hover:text-white!"
						type="button"
					>
						<span>{t("common.backToApp")}</span>
						<ArrowLeftToLine size={24} />
					</button>
				</div>
				<Suspense fallback={<BootLoading message={t("app.loading")} />}>
					<AboutPage />
				</Suspense>
			</div>
		);
	}

	if (showLicenseGate) {
		return licenseView;
	}

	if (showLogin || !authSession.user) {
		return loginView;
	}
	if (showDashboardLoading) {
		return <BootLoading message={t("app.loading")} />;
	}
	const authenticatedUser = authSession.user;

	return (
		<div dir={isArabic ? "rtl" : "ltr"} className="appbg min-h-screen">
			<AppDataEffects
				isBootLoading={isBootLoading}
				isAuthenticated={authSession.authenticated && !isSessionLocked}
				page={page}
				canViewRepairs={canViewRepairs}
				canViewPos={canViewPos}
				canViewExpenses={canViewExpenses}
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

			{/* <Sidebar
				items={visibleNavItems}
				activePage={page}
				isArabic={isArabic}
				lowStockCount={lowStockCount}
				authUser={authenticatedUser}
				onSelect={handleSidebarSelect}
				onLock={handleLockScreen}
				onLogout={handleLogout}
			/> */}

			<div>
				<TopBar
					items={visibleNavItems}
					activePage={page}
					lowStockCount={lowStockCount}
					authUser={authenticatedUser}
					onSelect={handleSidebarSelect}
					onLock={handleLockScreen}
					onLogout={handleLogout}
					title={activePageTitle}
					searchPlaceholder={topSearchPlaceholder}
					isArabic={isArabic}
					searchInputRef={searchInputRef}
					onSearchChange={handleTopSearchChange}
				/>

				<main className="page-swap min-h-[calc(100vh-9rem)] px-3 py-5">
					<Suspense fallback={<BootLoading message={t("app.loading")} />}>{renderPage(page)}</Suspense>
				</main>
			</div>

			<Toaster position="top-right" />

			{isLoading ? <WorkingIndicator message={t("status.working")} /> : null}

			<Suspense fallback={null}>
				{shouldMountGlobalModals ? <AppGlobalModals /> : null}
				{isRepairModalOpen ? <AppRepairModal /> : null}
			</Suspense>
			{showInactivityWarningCard ? inactivityWarningView : null}
			{showLockScreen ? lockView : null}
		</div>
	);
}
