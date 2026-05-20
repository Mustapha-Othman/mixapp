import {
	Banknote,
	CalendarClock,
	CheckCircle2,
	ChevronDown,
	ChevronUp,
	Clock3,
	Eye,
	Filter,
	Pencil,
	PlusCircle,
	ReceiptText,
	RefreshCw,
	RotateCcw,
	Wallet,
	XCircle,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { memo, useCallback, useEffect, useMemo, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import type {
	DataChangeEvent,
	Debt,
	DebtListResult,
	DebtStatus,
} from "../../types/database";
import Modal from "../components/Modal";
import Pager from "../components/Pager";
import { useLang } from "../hooks/useLang";
import { formatShortcut, QUICK_ACTION_BY_CHANNEL } from "../quickActions";
import { useAppActionsStore } from "../stores/appActionsStore";
import { useOperationsStore } from "../stores/operationsStore";
import { useUiStore } from "../stores/uiStore";
import { useNavigate } from "react-router-dom";

const DEFAULT_PAGE_SIZE = 20;
const UPCOMING_DAYS = 7;

type DebtTypeFilter = "ALL" | "OWE" | "OWED_TO_ME";
type StatusFilter = "ALL" | DebtStatus | "UPCOMING" | "OVERDUE";

type DebtFormState = {
	title: string;
	personName: string;
	debtType: "OWE" | "OWED_TO_ME";
	totalAmount: string;
	createdAt: string;
	dueDate: string;
	notes: string;
};

type PaymentFormState = {
	paymentAmount: string;
	paymentDate: string;
	paymentMethod: "CASH" | "CARD" | "TRANSFER" | "MOBILE" | "OTHER";
	notes: string;
};

type DebtFilters = {
	debtType: DebtTypeFilter;
	status: StatusFilter;
	createdFrom: string;
	createdTo: string;
	dueFrom: string;
	dueTo: string;
	overdueOnly: boolean;
	remainingOnly: boolean;
};

const emptyFilters: DebtFilters = {
	debtType: "ALL",
	status: "ALL",
	createdFrom: "",
	createdTo: "",
	dueFrom: "",
	dueTo: "",
	overdueOnly: false,
	remainingOnly: false,
};

const parseNumber = (value: unknown, fallback = 0) => {
	const parsed = Number(value);
	return Number.isFinite(parsed) ? parsed : fallback;
};

const toDateInputValue = (value: Date) => {
	if (Number.isNaN(value.getTime())) return "";
	const year = value.getFullYear();
	const month = `${value.getMonth() + 1}`.padStart(2, "0");
	const day = `${value.getDate()}`.padStart(2, "0");
	return `${year}-${month}-${day}`;
};

const formatDate = (
	value: string | null | undefined,
	language: "ar" | "en",
) => {
	if (!value) return "-";
	const parsed = new Date(value);
	if (Number.isNaN(parsed.getTime())) return value;
	return parsed.toLocaleDateString(language === "ar" ? "ar-EG" : "en-US", {
		year: "numeric",
		month: "short",
		day: "numeric",
	});
};

const localText = (language: "ar" | "en", en: string, ar: string) =>
	language === "ar" ? ar : en;

const buildDefaultDebtForm = (): DebtFormState => ({
	title: "",
	personName: "",
	debtType: "OWE",
	totalAmount: "0",
	createdAt: toDateInputValue(new Date()),
	dueDate: toDateInputValue(new Date()),
	notes: "",
});

const buildDefaultPaymentForm = (): PaymentFormState => ({
	paymentAmount: "0",
	paymentDate: toDateInputValue(new Date()),
	paymentMethod: "CASH",
	notes: "",
});

const buildDefaultSummary = (): DebtListResult["summary"] => ({
	totalRemaining: 0,
	totalOwedToMeRemaining: 0,
	totalOweRemaining: 0,
	totalPaidAmount: 0,
	owedToMeCount: 0,
	oweCount: 0,
	paidCount: 0,
	paidTotal: 0,
	cancelledCount: 0,
	upcomingRemaining: 0,
	overdueRemaining: 0,
	upcomingCount: 0,
	overdueCount: 0,
	upcomingDays: UPCOMING_DAYS,
});

const isDueSoon = (row: Debt) => {
	if (!["OPEN", "PARTIAL"].includes(row.status) || !row.dueDate) return false;
	const due = new Date(row.dueDate);
	if (Number.isNaN(due.getTime())) return false;
	const today = new Date();
	today.setHours(0, 0, 0, 0);
	const limit = new Date(today);
	limit.setDate(limit.getDate() + UPCOMING_DAYS);
	due.setHours(0, 0, 0, 0);
	return due >= today && due <= limit;
};

const isOverdue = (row: Debt) => {
	if (!["OPEN", "PARTIAL"].includes(row.status) || !row.dueDate) return false;
	const due = new Date(row.dueDate);
	if (Number.isNaN(due.getTime())) return false;
	const today = new Date();
	today.setHours(0, 0, 0, 0);
	due.setHours(0, 0, 0, 0);
	return due < today;
};

function DebtsPage() {
	const { uiLanguage } = useLang();
	const { topSearch, quickActionRequest } = useUiStore(
		useShallow((state) => ({
			topSearch: state.topSearch,
			quickActionRequest: state.quickActionRequest,
		})),
	);
	// const setSelectedInvoiceId = useOperationsStore(
	// 	(state) => state.setSelectedInvoiceId,
	// );
	const { bootstrap, setSelectedInvoiceId, setSelectedInvoice } =
		useOperationsStore(
			useShallow((state) => ({
				bootstrap: state.bootstrap,
				setSelectedInvoiceId: state.setSelectedInvoiceId,
				setSelectedInvoice: state.setSelectedInvoice,
			})),
		);
	const { runTask, api, money, setAppPage, loadInvoiceDetail } =
		useAppActionsStore(
			useShallow((state) => ({
				runTask: state.actions.runTask,
				api: state.actions.api,
				money: state.actions.money,
				setAppPage: state.actions.setPage,
				loadInvoiceDetail: state.actions.loadInvoiceDetail,
			})),
		);

	const [rows, setRows] = useState<Debt[]>([]);
	const [page, setPage] = useState(1);
	const [totalPages, setTotalPages] = useState(1);
	const [summary, setSummary] =
		useState<DebtListResult["summary"]>(buildDefaultSummary);
	const [filters, setFilters] = useState<DebtFilters>(emptyFilters);
	const [isAdvancedOpen, setIsAdvancedOpen] = useState(false);
	const [isLoading, setIsLoading] = useState(false);
	const [loadError, setLoadError] = useState<string | null>(null);

	const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
	const [createErrors, setCreateErrors] = useState<Record<string, string>>({});
	const [createForm, setCreateForm] =
		useState<DebtFormState>(buildDefaultDebtForm);

	const [isEditModalOpen, setIsEditModalOpen] = useState(false);
	const [editingDebtId, setEditingDebtId] = useState<number | null>(null);
	const [editErrors, setEditErrors] = useState<Record<string, string>>({});
	const [editForm, setEditForm] = useState<DebtFormState>(buildDefaultDebtForm);

	const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
	const [paymentDebt, setPaymentDebt] = useState<Debt | null>(null);
	const [paymentErrors, setPaymentErrors] = useState<Record<string, string>>(
		{},
	);
	const [paymentForm, setPaymentForm] = useState<PaymentFormState>(
		buildDefaultPaymentForm,
	);

	const [isDetailsModalOpen, setIsDetailsModalOpen] = useState(false);
	const [detailsDebt, setDetailsDebt] = useState<Debt | null>(null);

	const effectiveSearch = useMemo(() => topSearch.trim(), [topSearch]);

	const activeFilterCount = useMemo(
		() =>
			[
				filters.debtType !== "ALL",
				filters.status !== "ALL",
				filters.createdFrom,
				filters.createdTo,
				filters.dueFrom,
				filters.dueTo,
				filters.overdueOnly,
				filters.remainingOnly,
			].filter(Boolean).length,
		[filters],
	);

	const validateDebtForm = (form: DebtFormState) => {
		const nextErrors: Record<string, string> = {};
		if (!form.title.trim()) {
			nextErrors.title = localText(
				uiLanguage,
				"Debt title is required.",
				"عنوان الدين مطلوب.",
			);
		}
		if (!form.personName.trim()) {
			nextErrors.personName = localText(
				uiLanguage,
				"Person/company name is required.",
				"اسم الشخص/الشركة مطلوب.",
			);
		}
		const amount = parseNumber(form.totalAmount, 0);
		if (!(amount > 0)) {
			nextErrors.totalAmount = localText(
				uiLanguage,
				"Amount must be greater than zero.",
				"المبلغ يجب أن يكون أكبر من صفر.",
			);
		}
		if (!form.createdAt) {
			nextErrors.createdAt = localText(
				uiLanguage,
				"Creation date is required.",
				"تاريخ الإنشاء مطلوب.",
			);
		}
		if (!form.dueDate) {
			nextErrors.dueDate = localText(
				uiLanguage,
				"Due date is required.",
				"تاريخ الاستحقاق مطلوب.",
			);
		}
		if (
			form.createdAt &&
			form.dueDate &&
			new Date(form.dueDate).getTime() < new Date(form.createdAt).getTime()
		) {
			nextErrors.dueDate = localText(
				uiLanguage,
				"Due date cannot be before creation date.",
				"تاريخ الاستحقاق لا يمكن أن يكون قبل تاريخ الإنشاء.",
			);
		}
		return nextErrors;
	};

	const loadDebts = useCallback(async () => {
		setIsLoading(true);
		setLoadError(null);
		try {
			const statusFilter =
				filters.status === "UPCOMING" || filters.status === "OVERDUE"
					? "ALL"
					: filters.status;
			const scope =
				filters.overdueOnly || filters.status === "OVERDUE"
					? "OVERDUE"
					: filters.status === "UPCOMING"
						? "UPCOMING"
						: undefined;
			const payload = (await api.debts.getAll({
				page,
				pageSize: DEFAULT_PAGE_SIZE,
				search: effectiveSearch || undefined,
				debtType: filters.debtType === "ALL" ? undefined : filters.debtType,
				status: statusFilter === "ALL" ? undefined : statusFilter,
				scope,
				upcomingDays: UPCOMING_DAYS,
				createdFrom: filters.createdFrom || undefined,
				createdTo: filters.createdTo || undefined,
				dueFrom: filters.dueFrom || undefined,
				dueTo: filters.dueTo || undefined,
				remainingOnly: filters.remainingOnly || undefined,
			})) as DebtListResult;
			setRows(payload?.rows || []);
			setTotalPages(Math.max(1, Number(payload?.totalPages || 1)));
			setSummary(payload?.summary || buildDefaultSummary());
		} catch {
			setRows([]);
			setTotalPages(1);
			setSummary(buildDefaultSummary());
			setLoadError(
				localText(
					uiLanguage,
					"Could not load debts. Try refreshing.",
					"تعذر تحميل الديون. جرّب التحديث.",
				),
			);
		} finally {
			setIsLoading(false);
		}
	}, [api, page, effectiveSearch, filters, uiLanguage]);

	useEffect(() => {
		void loadDebts();
	}, [loadDebts]);

	useEffect(() => {
		if (!api?.onDataChanged) {
			return;
		}
		return api.onDataChanged((payload: DataChangeEvent) => {
			const domains = new Set(payload?.domains || []);
			if (!domains.has("debts") && !domains.has("invoices")) {
				return;
			}
			void loadDebts();
		});
	}, [api, loadDebts]);

	useEffect(() => {
		setPage(1);
	}, [effectiveSearch, filters]);

	const statusMeta = (row: Debt) => {
		if (row.status === "PAID") {
			return {
				label: localText(uiLanguage, "Fully paid", "مدفوع بالكامل"),
				className:
					"border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
			};
		}
		if (row.status === "CANCELLED") {
			return {
				label: localText(uiLanguage, "Cancelled", "ملغي"),
				className:
					"border-gray-400/40 bg-gray-400/10 text-gray-600 dark:text-gray-300",
			};
		}
		if (isOverdue(row)) {
			return {
				label: localText(uiLanguage, "Overdue", "متأخر"),
				className:
					"border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300",
			};
		}
		if (row.status === "PARTIAL") {
			return {
				label: localText(uiLanguage, "Partially paid", "مدفوع جزئياً"),
				className:
					"border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-300",
			};
		}
		if (isDueSoon(row)) {
			return {
				label: localText(uiLanguage, "Due soon", "مستحق قريباً"),
				className:
					"border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
			};
		}
		return {
			label: localText(uiLanguage, "Open", "مفتوح"),
			className:
				"border-slate-400/40 bg-slate-400/10 text-slate-700 dark:text-slate-300",
		};
	};

	const openCreateModal = useCallback(() => {
		if (isCreateModalOpen) return;
		setCreateErrors({});
		setCreateForm(buildDefaultDebtForm());
		setIsCreateModalOpen(true);
	}, [isCreateModalOpen]);

	useEffect(() => {
		if (quickActionRequest?.id !== "new-debt") {
			return;
		}
		if (isEditModalOpen || isPaymentModalOpen || isDetailsModalOpen) {
			const shouldSwitch = window.confirm(
				localText(
					uiLanguage,
					"A debt dialog is already open. Open a new debt instead?",
					"توجد نافذة دين مفتوحة. هل تريد فتح دين جديد بدلًا منها؟",
				),
			);
			if (!shouldSwitch) {
				return;
			}
			setIsEditModalOpen(false);
			setIsPaymentModalOpen(false);
			setIsDetailsModalOpen(false);
		}
		openCreateModal();
	}, [quickActionRequest?.sequence]);

	const submitCreateDebt = () => {
		void runTask(
			async () => {
				const nextErrors = validateDebtForm(createForm);
				setCreateErrors(nextErrors);
				if (Object.keys(nextErrors).length > 0) return;

				await api.debts.create({
					title: createForm.title.trim(),
					personName: createForm.personName.trim(),
					debtType: createForm.debtType,
					totalAmount: parseNumber(createForm.totalAmount, 0),
					createdAt: `${createForm.createdAt}T00:00:00`,
					dueDate: `${createForm.dueDate}T00:00:00`,
					notes: createForm.notes.trim() || null,
				});
				setIsCreateModalOpen(false);
				await loadDebts();
			},
			localText(
				uiLanguage,
				"Debt created successfully.",
				"تم إنشاء الدين بنجاح.",
			),
		);
	};

	const openEditModal = (row: Debt) => {
		setEditingDebtId(row.id);
		setEditErrors({});
		setEditForm({
			title: row.title || "",
			personName: row.personName || "",
			debtType: row.debtType === "OWED_TO_ME" ? "OWED_TO_ME" : "OWE",
			totalAmount: `${parseNumber(row.totalAmount, 0)}`,
			createdAt: toDateInputValue(new Date(row.createdAt)),
			dueDate: toDateInputValue(new Date(row.dueDate)),
			notes: row.notes || "",
		});
		setIsEditModalOpen(true);
	};

	const submitEditDebt = () => {
		if (!editingDebtId) return;
		void runTask(
			async () => {
				const nextErrors = validateDebtForm(editForm);
				setEditErrors(nextErrors);
				if (Object.keys(nextErrors).length > 0) return;

				await api.debts.update(editingDebtId, {
					title: editForm.title.trim(),
					personName: editForm.personName.trim(),
					debtType: editForm.debtType,
					totalAmount: parseNumber(editForm.totalAmount, 0),
					createdAt: `${editForm.createdAt}T00:00:00`,
					dueDate: `${editForm.dueDate}T00:00:00`,
					notes: editForm.notes.trim() || null,
				});
				setIsEditModalOpen(false);
				setEditingDebtId(null);
				await loadDebts();
			},
			localText(
				uiLanguage,
				"Debt updated successfully.",
				"تم تحديث الدين بنجاح.",
			),
		);
	};

	const openPaymentModal = (row: Debt) => {
		void runTask(async () => {
			const detailed = (await api.debts.getById(row.id)) as Debt;
			setPaymentDebt(detailed);
			setPaymentErrors({});
			setPaymentForm({
				...buildDefaultPaymentForm(),
				paymentAmount: `${Math.max(0, parseNumber(detailed.remainingAmount, 0))}`,
			});
			setIsPaymentModalOpen(true);
		});
	};

	const submitPartialPayment = () => {
		if (!paymentDebt) return;
		void runTask(
			async () => {
				const nextErrors: Record<string, string> = {};
				const amount = parseNumber(paymentForm.paymentAmount, 0);
				const remaining = parseNumber(paymentDebt.remainingAmount, 0);
				if (!(amount > 0)) {
					nextErrors.paymentAmount = localText(
						uiLanguage,
						"Payment amount must be greater than zero.",
						"مبلغ السداد يجب أن يكون أكبر من صفر.",
					);
				}
				if (amount > remaining) {
					nextErrors.paymentAmount = localText(
						uiLanguage,
						"Payment cannot exceed remaining balance.",
						"السداد لا يمكن أن يتجاوز المبلغ المتبقي.",
					);
				}
				if (!paymentForm.paymentDate) {
					nextErrors.paymentDate = localText(
						uiLanguage,
						"Payment date is required.",
						"تاريخ السداد مطلوب.",
					);
				}
				setPaymentErrors(nextErrors);
				if (Object.keys(nextErrors).length > 0) return;

				await api.debts.addPayment(paymentDebt.id, {
					paymentAmount: amount,
					paymentDate: `${paymentForm.paymentDate}T00:00:00`,
					paymentMethod: paymentForm.paymentMethod,
					notes: paymentForm.notes.trim() || null,
				});
				setIsPaymentModalOpen(false);
				setPaymentDebt(null);
				await loadDebts();
			},
			localText(
				uiLanguage,
				"Payment added successfully.",
				"تم تسجيل الدفعة بنجاح.",
			),
		);
	};

	const openDetailsModal = (row: Debt) => {
		void runTask(async () => {
			const detailed = (await api.debts.getById(row.id)) as Debt;
			setDetailsDebt(detailed);
			setIsDetailsModalOpen(true);
		});
	};
	const navigate = useNavigate();
	const openLinkedInvoice = (row: Debt) => {
		const invoiceId = Number(row.linkedInvoiceId || 0);
		if (invoiceId < 1) return;
		void runTask(async () => {
			setSelectedInvoiceId(invoiceId);
			await loadInvoiceDetail(invoiceId);
			setAppPage("invoices");

			setSelectedInvoiceId(invoiceId);
			setSelectedInvoice(null);
			navigate("/invoices");
		});
	};

	const linkedInvoiceMessage = localText(
		uiLanguage,
		"This debt is linked to a sales invoice. Edit or void the invoice itself, or record a payment/return.",
		"هذا الدين مرتبط بفاتورة بيع، يجب تعديل أو إلغاء الفاتورة نفسها أو تسجيل دفعة/مرتجع.",
	);

	const cancelDebtEntry = (row: Debt) => {
		if (row.isLinkedInvoiceDebt || row.linkedInvoiceId) {
			window.alert(linkedInvoiceMessage);
			return;
		}
		const ok = window.confirm(
			localText(
				uiLanguage,
				`Cancel debt "${row.title}"?`,
				`هل تريد إلغاء الدين "${row.title}"؟`,
			),
		);
		if (!ok) return;
		void runTask(
			async () => {
				await api.debts.cancel(row.id, {
					reason: localText(
						uiLanguage,
						"Cancelled from debts page.",
						"تم الإلغاء من صفحة الديون.",
					),
				});
				await loadDebts();
			},
			localText(uiLanguage, "Debt cancelled.", "تم إلغاء الدين."),
		);
	};

	const markDebtPaid = (row: Debt) => {
		if (row.status === "PAID") return;
		if (row.isLinkedInvoiceDebt || row.linkedInvoiceId) {
			window.alert(
				localText(
					uiLanguage,
					"Use Add Payment for linked invoice debts so the invoice and reports are updated together.",
					"استخدم إضافة دفعة للديون المرتبطة بالفواتير حتى يتم تحديث الفاتورة والتقارير معاً.",
				),
			);
			return;
		}
		const ok = window.confirm(
			localText(
				uiLanguage,
				`Mark debt "${row.title}" as fully paid?`,
				`هل تريد تعليم الدين "${row.title}" كمسدد بالكامل؟`,
			),
		);
		if (!ok) return;
		void runTask(
			async () => {
				await api.debts.markPaid(row.id, {
					createBalancingPayment: true,
					paymentMethod: "CASH",
					notes: localText(
						uiLanguage,
						"Marked fully paid manually.",
						"تم تعليمه كمسدد يدويًا.",
					),
				});
				await loadDebts();
			},
			localText(uiLanguage, "Debt marked as paid.", "تم تعليم الدين كمسدد."),
		);
	};

	const resetFilters = () => setFilters(emptyFilters);

	return (
		<div className="space-y-4 animate-page">
			<div className="flex flex-col gap-3 rounded-xl border border-gray-200 bg-white p-4 dark:border-[#2a2a35] dark:bg-[#1a1a1f] lg:flex-row lg:items-center lg:justify-between">
				<div>
					<p className="text-xs font-medium text-gray-500 dark:text-[#9ca3af]">
						{localText(
							uiLanguage,
							"Receivables and payables",
							"الديون المستحقة لك وعليك",
						)}
					</p>
					<h1 className="mt-1 text-2xl font-semibold text-gray-950 dark:text-[#f1f1f3]">
						{localText(uiLanguage, "Debt Follow-up", "متابعة الديون")}
					</h1>
				</div>
				<div className="flex flex-wrap items-center gap-2">
					<button
						type="button"
						onClick={() => {
							void runTask(async () => {
								await loadDebts();
							});
						}}
						className="inline-flex h-9 items-center gap-2 rounded-md border border-gray-200 bg-white px-3 text-xs font-medium text-gray-700 hover:bg-gray-50 dark:border-[#2a2a35] dark:bg-[#0f0f10] dark:text-[#f1f1f3] dark:hover:bg-[#252530]"
					>
						<RefreshCw className="h-4 w-4" />
						{localText(uiLanguage, "Refresh", "تحديث")}
					</button>
					<button
						type="button"
						onClick={openCreateModal}
						className="inline-flex h-9 items-center gap-2 rounded-md bg-green-600 px-3 text-xs font-semibold text-white hover:bg-green-700"
					>
						<PlusCircle className="h-4 w-4" />
						{localText(uiLanguage, "New Debt", "دين جديد")}
						<kbd className="rounded bg-white/20 px-1.5 py-0.5 text-[10px] font-black">
							{formatShortcut(
								QUICK_ACTION_BY_CHANNEL["quick-action:new-debt"].accelerator,
							)}
						</kbd>
					</button>
				</div>
			</div>

			<div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-6">
				<SummaryCard
					icon={Wallet}
					label={localText(uiLanguage, "Remaining", "المتبقي")}
					value={money(summary.totalRemaining)}
					tone="neutral"
				/>
				<SummaryCard
					icon={Banknote}
					label={localText(uiLanguage, "They owe me", "ديون لي")}
					value={money(summary.totalOwedToMeRemaining)}
					hint={`${parseNumber(summary.owedToMeCount)} ${localText(uiLanguage, "open", "مفتوح")}`}
					tone="green"
				/>
				<SummaryCard
					icon={ReceiptText}
					label={localText(uiLanguage, "I owe", "ديون عليّ")}
					value={money(summary.totalOweRemaining)}
					hint={`${parseNumber(summary.oweCount)} ${localText(uiLanguage, "open", "مفتوح")}`}
					tone="red"
				/>
				<SummaryCard
					icon={CheckCircle2}
					label={localText(uiLanguage, "Paid", "المدفوع")}
					value={money(summary.totalPaidAmount || 0)}
					hint={`${parseNumber(summary.paidCount)} ${localText(uiLanguage, "completed", "مكتمل")}`}
					tone="blue"
				/>
				<SummaryCard
					icon={Clock3}
					label={localText(uiLanguage, "Overdue", "متأخرة")}
					value={money(summary.overdueRemaining)}
					hint={`${parseNumber(summary.overdueCount)} ${localText(uiLanguage, "debts", "ديون")}`}
					tone="red"
				/>
				<SummaryCard
					icon={CalendarClock}
					label={localText(uiLanguage, "Due soon", "مستحقة قريباً")}
					value={money(summary.upcomingRemaining)}
					hint={`${parseNumber(summary.upcomingCount)} / ${UPCOMING_DAYS} ${localText(uiLanguage, "days", "أيام")}`}
					tone="amber"
				/>
			</div>

			<div className="rounded-xl border border-gray-200 bg-white dark:border-[#2a2a35] dark:bg-[#1a1a1f]">
				<div className="flex flex-col gap-3 border-b border-gray-200 p-3 dark:border-[#2a2a35] lg:flex-row lg:items-center lg:justify-between">
					<div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-center">
						<select
							value={filters.debtType}
							onChange={(event) =>
								setFilters((prev) => ({
									...prev,
									debtType: event.target.value as DebtTypeFilter,
								}))
							}
							className="h-10 rounded-md border border-gray-200 bg-gray-50 px-3 text-sm text-gray-900 outline-none dark:border-[#2a2a35] dark:bg-[#0f0f10] dark:text-[#f1f1f3]"
						>
							<option value="ALL">
								{localText(uiLanguage, "All types", "كل الأنواع")}
							</option>
							<option value="OWED_TO_ME">
								{localText(uiLanguage, "They owe me", "ديون لي")}
							</option>
							<option value="OWE">
								{localText(uiLanguage, "I owe", "ديون عليّ")}
							</option>
						</select>
						<select
							value={filters.status}
							onChange={(event) =>
								setFilters((prev) => ({
									...prev,
									status: event.target.value as StatusFilter,
									overdueOnly:
										event.target.value === "OVERDUE" ? false : prev.overdueOnly,
								}))
							}
							className="h-10 rounded-md border border-gray-200 bg-gray-50 px-3 text-sm text-gray-900 outline-none dark:border-[#2a2a35] dark:bg-[#0f0f10] dark:text-[#f1f1f3]"
						>
							<option value="ALL">
								{localText(uiLanguage, "All statuses", "كل الحالات")}
							</option>
							<option value="OPEN">
								{localText(uiLanguage, "Open", "مفتوح")}
							</option>
							<option value="PARTIAL">
								{localText(uiLanguage, "Partial", "جزئي")}
							</option>
							<option value="PAID">
								{localText(uiLanguage, "Paid", "مدفوع")}
							</option>
							<option value="UPCOMING">
								{localText(uiLanguage, "Due soon", "مستحق قريباً")}
							</option>
							<option value="OVERDUE">
								{localText(uiLanguage, "Overdue", "متأخر")}
							</option>
							<option value="CANCELLED">
								{localText(uiLanguage, "Cancelled", "ملغي")}
							</option>
						</select>
					</div>
					<div className="flex flex-wrap items-center gap-2">
						<button
							type="button"
							onClick={() => setIsAdvancedOpen((prev) => !prev)}
							className="inline-flex h-10 items-center gap-2 rounded-md border border-gray-200 px-3 text-xs font-medium text-gray-700 dark:border-[#2a2a35] dark:text-[#f1f1f3]"
						>
							<Filter className="h-4 w-4" />
							{localText(uiLanguage, "Advanced filters", "فلاتر متقدمة")}
							{activeFilterCount > 0 ? (
								<span className="rounded-full bg-green-600 px-2 py-0.5 text-[10px] text-white">
									{activeFilterCount}
								</span>
							) : null}
							{isAdvancedOpen ? (
								<ChevronUp className="h-4 w-4" />
							) : (
								<ChevronDown className="h-4 w-4" />
							)}
						</button>
						<button
							type="button"
							onClick={resetFilters}
							className="inline-flex h-10 items-center gap-2 rounded-md border border-gray-200 px-3 text-xs font-medium text-gray-700 dark:border-[#2a2a35] dark:text-[#f1f1f3]"
						>
							<RotateCcw className="h-4 w-4" />
							{localText(uiLanguage, "Reset", "إعادة ضبط")}
						</button>
					</div>
				</div>

				{isAdvancedOpen ? (
					<div className="grid grid-cols-1 gap-3 border-b border-gray-200 p-3 dark:border-[#2a2a35] md:grid-cols-4">
						<FilterDate
							label={localText(uiLanguage, "Created from", "من تاريخ الإنشاء")}
							value={filters.createdFrom}
							onChange={(value) =>
								setFilters((prev) => ({ ...prev, createdFrom: value }))
							}
						/>
						<FilterDate
							label={localText(uiLanguage, "Created to", "إلى تاريخ الإنشاء")}
							value={filters.createdTo}
							onChange={(value) =>
								setFilters((prev) => ({ ...prev, createdTo: value }))
							}
						/>
						<FilterDate
							label={localText(uiLanguage, "Due from", "استحقاق من")}
							value={filters.dueFrom}
							onChange={(value) =>
								setFilters((prev) => ({ ...prev, dueFrom: value }))
							}
						/>
						<FilterDate
							label={localText(uiLanguage, "Due to", "استحقاق إلى")}
							value={filters.dueTo}
							onChange={(value) =>
								setFilters((prev) => ({ ...prev, dueTo: value }))
							}
						/>
						<label className="flex items-center gap-2 rounded-md border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-700 dark:border-[#2a2a35] dark:bg-[#0f0f10] dark:text-[#d1d5db]">
							<input
								type="checkbox"
								checked={filters.overdueOnly}
								onChange={(event) =>
									setFilters((prev) => ({
										...prev,
										overdueOnly: event.target.checked,
									}))
								}
							/>
							{localText(uiLanguage, "Overdue only", "المتأخرة فقط")}
						</label>
						<label className="flex items-center gap-2 rounded-md border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-700 dark:border-[#2a2a35] dark:bg-[#0f0f10] dark:text-[#d1d5db]">
							<input
								type="checkbox"
								checked={filters.remainingOnly}
								onChange={(event) =>
									setFilters((prev) => ({
										...prev,
										remainingOnly: event.target.checked,
									}))
								}
							/>
							{localText(uiLanguage, "With balance only", "ذات المتبقي فقط")}
						</label>
					</div>
				) : null}

				{loadError ? (
					<div className="m-3 rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-700 dark:text-red-300">
						{loadError}
					</div>
				) : null}

				<div className="max-h-[58vh] overflow-auto">
					<table className="w-full min-w-[980px] text-left text-xs">
						<thead className="sticky top-0 bg-gray-100 text-gray-600 dark:bg-[#0f0f10] dark:text-[#9ca3af]">
							<tr>
								<th className="px-3 py-3">
									{localText(uiLanguage, "Debt", "الدين")}
								</th>
								<th className="px-3 py-3">
									{localText(uiLanguage, "Person", "الشخص")}
								</th>
								<th className="px-3 py-3">
									{localText(uiLanguage, "Type", "النوع")}
								</th>
								<th className="px-3 py-3">
									{localText(uiLanguage, "Total", "الإجمالي")}
								</th>
								<th className="px-3 py-3">
									{localText(uiLanguage, "Paid", "المدفوع")}
								</th>
								<th className="px-3 py-3">
									{localText(uiLanguage, "Remaining", "المتبقي")}
								</th>
								<th className="px-3 py-3">
									{localText(uiLanguage, "Due", "الاستحقاق")}
								</th>
								<th className="px-3 py-3">
									{localText(uiLanguage, "Status", "الحالة")}
								</th>
								<th className="px-3 py-3">
									{localText(uiLanguage, "Actions", "الإجراءات")}
								</th>
							</tr>
						</thead>
						<tbody>
							{rows.length < 1 ? (
								<tr>
									<td colSpan={9} className="px-3 py-10 text-center">
										<p className="text-sm font-medium text-gray-700 dark:text-[#f1f1f3]">
											{isLoading
												? localText(
														uiLanguage,
														"Loading debts...",
														"جاري تحميل الديون...",
													)
												: activeFilterCount > 0
													? localText(
															uiLanguage,
															"No matching debts",
															"لا توجد نتائج مطابقة",
														)
													: localText(
															uiLanguage,
															"No debt records yet",
															"لا توجد ديون مسجلة بعد",
														)}
										</p>
										<p className="mt-1 text-xs text-gray-500 dark:text-[#9ca3af]">
											{localText(
												uiLanguage,
												"Use filters or add a new debt record.",
												"استخدم الفلاتر أو أضف ديناً جديداً.",
											)}
										</p>
									</td>
								</tr>
							) : (
								rows.map((row) => {
									const canPay =
										row.status !== "PAID" && row.status !== "CANCELLED";
									const isLinkedInvoiceDebt = Boolean(
										row.isLinkedInvoiceDebt || row.linkedInvoiceId,
									);
									const paidAmount = parseNumber(
										row.paidAmount,
										parseNumber(row.totalAmount) -
											parseNumber(row.remainingAmount),
									);
									const meta = statusMeta(row);
									return (
										<tr
											key={row.id}
											className={`border-t border-gray-200 hover:bg-gray-50 dark:border-[#2a2a35] dark:hover:bg-[#252530]/50 ${isLinkedInvoiceDebt ? "bg-emerald-50/40 dark:bg-emerald-500/5" : ""}`}
										>
											<td className="px-3 py-3">
												<p className="max-w-[220px] truncate font-medium text-gray-950 dark:text-[#f1f1f3]">
													{row.title}
												</p>
												<div className="mt-1 flex flex-wrap items-center gap-1.5">
													<p className="text-[11px] text-gray-500 dark:text-[#9ca3af]">
														{formatDate(row.createdAt, uiLanguage)}
													</p>
													{isLinkedInvoiceDebt ? (
														<span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
															<ReceiptText className="h-3 w-3" />
															{localText(
																uiLanguage,
																"Linked invoice",
																"مرتبط بفاتورة",
															)}
														</span>
													) : null}
												</div>
											</td>
											<td className="px-3 py-3 text-gray-700 dark:text-[#d1d5db]">
												{row.personName}
											</td>
											<td className="px-3 py-3">
												<span
													className={
														row.debtType === "OWE"
															? "text-red-700 dark:text-red-300"
															: "text-emerald-700 dark:text-emerald-300"
													}
												>
													{row.debtType === "OWE"
														? localText(uiLanguage, "I owe", "عليّ")
														: localText(uiLanguage, "They owe me", "ليّ")}
												</span>
											</td>
											<td className="px-3 py-3 font-medium text-gray-900 dark:text-[#f1f1f3]">
												{money(row.totalAmount)}
											</td>
											<td className="px-3 py-3 text-gray-700 dark:text-[#d1d5db]">
												{money(paidAmount)}
											</td>
											<td className="px-3 py-3 font-semibold text-gray-950 dark:text-[#f1f1f3]">
												{money(row.remainingAmount)}
											</td>
											<td className="px-3 py-3 text-gray-600 dark:text-[#9ca3af]">
												{formatDate(row.dueDate, uiLanguage)}
											</td>
											<td className="px-3 py-3">
												<span
													className={`inline-flex whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold ${meta.className}`}
												>
													{meta.label}
												</span>
											</td>
											<td className="px-3 py-3">
												<div className="flex flex-wrap gap-1.5">
													<ActionButton
														title={localText(uiLanguage, "Details", "تفاصيل")}
														onClick={() => openDetailsModal(row)}
														icon={Eye}
													/>
													{isLinkedInvoiceDebt ? (
														<ActionButton
															title={localText(
																uiLanguage,
																"Open invoice",
																"فتح الفاتورة",
															)}
															onClick={() => openLinkedInvoice(row)}
															icon={ReceiptText}
															tone="blue"
														/>
													) : null}
													<ActionButton
														title={localText(uiLanguage, "Edit", "تعديل")}
														onClick={() => openEditModal(row)}
														icon={Pencil}
														tone="blue"
													/>
													<ActionButton
														title={localText(uiLanguage, "Pay", "سداد")}
														onClick={() => openPaymentModal(row)}
														icon={Wallet}
														tone="green"
														disabled={!canPay}
													/>
													<ActionButton
														title={localText(
															uiLanguage,
															"Mark paid",
															"تعليم مسدد",
														)}
														onClick={() => markDebtPaid(row)}
														icon={CheckCircle2}
														tone="green"
														disabled={!canPay || isLinkedInvoiceDebt}
													/>
													<ActionButton
														title={localText(uiLanguage, "Cancel", "إلغاء")}
														onClick={() => cancelDebtEntry(row)}
														icon={XCircle}
														tone="red"
														disabled={
															row.status === "CANCELLED" ||
															row.status === "PAID"
														}
													/>
												</div>
											</td>
										</tr>
									);
								})
							)}
						</tbody>
					</table>
				</div>
				<Pager page={page} totalPages={totalPages} onPageChange={setPage} />
			</div>

			<DebtFormModal
				open={isCreateModalOpen}
				title={localText(uiLanguage, "Add Debt", "إضافة دين")}
				submitLabel={localText(uiLanguage, "Save Debt", "حفظ الدين")}
				submitClassName="bg-green-600 hover:bg-green-700"
				form={createForm}
				errors={createErrors}
				uiLanguage={uiLanguage}
				onChange={setCreateForm}
				onClose={() => setIsCreateModalOpen(false)}
				onSubmit={submitCreateDebt}
			/>

			<DebtFormModal
				open={isEditModalOpen}
				title={localText(uiLanguage, "Edit Debt", "تعديل الدين")}
				submitLabel={localText(uiLanguage, "Save Changes", "حفظ التعديلات")}
				submitClassName="bg-blue-600 hover:bg-blue-700"
				form={editForm}
				errors={editErrors}
				uiLanguage={uiLanguage}
				onChange={setEditForm}
				onClose={() => setIsEditModalOpen(false)}
				onSubmit={submitEditDebt}
			/>

			<PaymentModal
				open={isPaymentModalOpen}
				debt={paymentDebt}
				form={paymentForm}
				errors={paymentErrors}
				uiLanguage={uiLanguage}
				money={money}
				onChange={setPaymentForm}
				onClose={() => setIsPaymentModalOpen(false)}
				onSubmit={submitPartialPayment}
			/>

			<DebtDetailsModal
				open={isDetailsModalOpen}
				debt={detailsDebt}
				uiLanguage={uiLanguage}
				money={money}
				onClose={() => setIsDetailsModalOpen(false)}
			/>
		</div>
	);
}

type SummaryCardProps = {
	icon: LucideIcon;
	label: string;
	value: string;
	hint?: string;
	tone: "neutral" | "green" | "red" | "amber" | "blue";
};

function SummaryCard({
	icon: Icon,
	label,
	value,
	hint,
	tone,
}: SummaryCardProps) {
	const toneClass = {
		neutral: "text-gray-900 dark:text-[#f1f1f3] bg-gray-100 dark:bg-[#252530]",
		green: "text-emerald-700 dark:text-emerald-300 bg-emerald-500/10",
		red: "text-red-700 dark:text-red-300 bg-red-500/10",
		amber: "text-amber-700 dark:text-amber-300 bg-amber-500/10",
		blue: "text-blue-700 dark:text-blue-300 bg-blue-500/10",
	}[tone];
	return (
		<div className="rounded-xl border border-gray-200 bg-white p-3 dark:border-[#2a2a35] dark:bg-[#1a1a1f]">
			<div className="flex items-start justify-between gap-2">
				<p className="text-xs font-medium text-gray-500 dark:text-[#9ca3af]">
					{label}
				</p>
				<span className={`rounded-md p-1.5 ${toneClass}`}>
					<Icon className="h-4 w-4" />
				</span>
			</div>
			<p className="mt-2 text-lg font-semibold text-gray-950 dark:text-[#f1f1f3]">
				{value}
			</p>
			{hint ? (
				<p className="mt-1 text-[11px] text-gray-500 dark:text-[#9ca3af]">
					{hint}
				</p>
			) : null}
		</div>
	);
}

type ActionButtonProps = {
	title: string;
	onClick: () => void;
	icon: LucideIcon;
	tone?: "neutral" | "green" | "blue" | "red";
	disabled?: boolean;
};

function ActionButton({
	title,
	onClick,
	icon: Icon,
	tone = "neutral",
	disabled = false,
}: ActionButtonProps) {
	const toneClass = {
		neutral: "text-gray-700 dark:text-[#f1f1f3]",
		green: "text-emerald-700 dark:text-emerald-300",
		blue: "text-blue-700 dark:text-blue-300",
		red: "text-red-700 dark:text-red-300",
	}[tone];
	return (
		<button
			type="button"
			title={title}
			onClick={onClick}
			disabled={disabled}
			className={`inline-flex h-8 w-8 items-center justify-center rounded-md border border-gray-200 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#2a2a35] dark:hover:bg-[#252530] ${toneClass}`}
		>
			<Icon className="h-4 w-4" />
		</button>
	);
}

function FilterDate({
	label,
	value,
	onChange,
}: {
	label: string;
	value: string;
	onChange: (value: string) => void;
}) {
	return (
		<label className="space-y-1">
			<span className="text-xs text-gray-500 dark:text-[#9ca3af]">{label}</span>
			<input
				type="date"
				value={value}
				onChange={(event) => onChange(event.target.value)}
				className="h-10 w-full rounded-md border border-gray-200 bg-gray-50 px-3 text-sm text-gray-900 outline-none dark:border-[#2a2a35] dark:bg-[#0f0f10] dark:text-[#f1f1f3]"
			/>
		</label>
	);
}

type DebtFormModalProps = {
	open: boolean;
	title: string;
	submitLabel: string;
	submitClassName: string;
	form: DebtFormState;
	errors: Record<string, string>;
	uiLanguage: "ar" | "en";
	onChange: React.Dispatch<React.SetStateAction<DebtFormState>>;
	onClose: () => void;
	onSubmit: () => void;
};

function DebtFormModal({
	open,
	title,
	submitLabel,
	submitClassName,
	form,
	errors,
	uiLanguage,
	onChange,
	onClose,
	onSubmit,
}: DebtFormModalProps) {
	return (
		<Modal
			open={open}
			onClose={onClose}
			title={title}
			t={() => ""}
			footer={
				<div className="flex items-center justify-end gap-2">
					<button
						type="button"
						onClick={onClose}
						className="rounded-md border border-gray-200 px-4 py-2 text-sm text-gray-700 dark:border-[#2a2a35] dark:text-[#f1f1f3]"
					>
						{localText(uiLanguage, "Cancel", "إلغاء")}
					</button>
					<button
						type="button"
						onClick={onSubmit}
						className={`rounded-md px-4 py-2 text-sm font-semibold text-white ${submitClassName}`}
					>
						{submitLabel}
					</button>
				</div>
			}
		>
			<DebtFormFields
				uiLanguage={uiLanguage}
				form={form}
				errors={errors}
				onChange={onChange}
			/>
		</Modal>
	);
}

function PaymentModal({
	open,
	debt,
	form,
	errors,
	uiLanguage,
	money,
	onChange,
	onClose,
	onSubmit,
}: {
	open: boolean;
	debt: Debt | null;
	form: PaymentFormState;
	errors: Record<string, string>;
	uiLanguage: "ar" | "en";
	money: (value: unknown) => string;
	onChange: React.Dispatch<React.SetStateAction<PaymentFormState>>;
	onClose: () => void;
	onSubmit: () => void;
}) {
	const paidAmount = debt
		? parseNumber(debt.totalAmount) - parseNumber(debt.remainingAmount)
		: 0;
	return (
		<Modal
			open={open}
			onClose={onClose}
			title={localText(uiLanguage, "Add Payment", "إضافة دفعة")}
			t={() => ""}
			size="max-w-5xl"
			footer={
				<div className="flex items-center justify-end gap-2">
					<button
						type="button"
						onClick={onClose}
						className="rounded-md border border-gray-200 px-4 py-2 text-sm text-gray-700 dark:border-[#2a2a35] dark:text-[#f1f1f3]"
					>
						{localText(uiLanguage, "Cancel", "إلغاء")}
					</button>
					<button
						type="button"
						onClick={onSubmit}
						className="rounded-md bg-green-600 px-4 py-2 text-sm font-semibold text-white hover:bg-green-700"
					>
						{localText(uiLanguage, "Confirm Payment", "تأكيد السداد")}
					</button>
				</div>
			}
		>
			<div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_1.2fr]">
				<div className="space-y-3">
					<div className="rounded-lg border border-gray-200 bg-gray-50 p-3 dark:border-[#2a2a35] dark:bg-[#0f0f10]">
						<p className="text-sm font-semibold text-gray-950 dark:text-[#f1f1f3]">
							{debt?.title || "-"}
						</p>
						<p className="mt-1 text-xs text-gray-500 dark:text-[#9ca3af]">
							{debt?.personName || "-"}
						</p>
						<div className="mt-3 grid grid-cols-2 gap-2 text-sm">
							<InfoValue
								label={localText(uiLanguage, "Total", "الإجمالي")}
								value={money(debt?.totalAmount || 0)}
							/>
							<InfoValue
								label={localText(uiLanguage, "Paid before", "مدفوع سابقاً")}
								value={money(paidAmount)}
							/>
							<InfoValue
								label={localText(uiLanguage, "Remaining", "المتبقي")}
								value={money(debt?.remainingAmount || 0)}
							/>
							<InfoValue
								label={localText(uiLanguage, "Due date", "تاريخ الاستحقاق")}
								value={formatDate(debt?.dueDate, uiLanguage)}
							/>
						</div>
					</div>
					<div className="grid grid-cols-1 gap-3">
						<label className="space-y-1">
							<span className="text-xs text-gray-500 dark:text-[#9ca3af]">
								{localText(uiLanguage, "Payment Amount", "مبلغ الدفعة")}
							</span>
							<input
								type="number"
								min="0"
								step="0.01"
								value={form.paymentAmount}
								onChange={(event) =>
									onChange((prev) => ({
										...prev,
										paymentAmount: event.target.value,
									}))
								}
								className="w-full rounded-md border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-900 dark:border-[#2a2a35] dark:bg-[#0f0f10] dark:text-[#f1f1f3]"
							/>
							{errors.paymentAmount ? (
								<p className="text-xs text-red-600 dark:text-red-300">
									{errors.paymentAmount}
								</p>
							) : null}
						</label>
						<div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
							<label className="space-y-1">
								<span className="text-xs text-gray-500 dark:text-[#9ca3af]">
									{localText(uiLanguage, "Payment Date", "تاريخ الدفعة")}
								</span>
								<input
									type="date"
									value={form.paymentDate}
									onChange={(event) =>
										onChange((prev) => ({
											...prev,
											paymentDate: event.target.value,
										}))
									}
									className="w-full rounded-md border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-900 dark:border-[#2a2a35] dark:bg-[#0f0f10] dark:text-[#f1f1f3]"
								/>
								{errors.paymentDate ? (
									<p className="text-xs text-red-600 dark:text-red-300">
										{errors.paymentDate}
									</p>
								) : null}
							</label>
							<label className="space-y-1">
								<span className="text-xs text-gray-500 dark:text-[#9ca3af]">
									{localText(uiLanguage, "Payment Method", "طريقة الدفع")}
								</span>
								<select
									value={form.paymentMethod}
									onChange={(event) =>
										onChange((prev) => ({
											...prev,
											paymentMethod: event.target
												.value as PaymentFormState["paymentMethod"],
										}))
									}
									className="w-full rounded-md border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-900 dark:border-[#2a2a35] dark:bg-[#0f0f10] dark:text-[#f1f1f3]"
								>
									<option value="CASH">
										{localText(uiLanguage, "Cash", "نقدي")}
									</option>
									<option value="CARD">
										{localText(uiLanguage, "Card", "بطاقة")}
									</option>
									<option value="TRANSFER">
										{localText(uiLanguage, "Transfer", "تحويل")}
									</option>
									<option value="MOBILE">
										{localText(uiLanguage, "Mobile", "موبايل")}
									</option>
									<option value="OTHER">
										{localText(uiLanguage, "Other", "أخرى")}
									</option>
								</select>
							</label>
						</div>
						<label className="space-y-1">
							<span className="text-xs text-gray-500 dark:text-[#9ca3af]">
								{localText(uiLanguage, "Notes", "ملاحظات")}
							</span>
							<textarea
								rows={3}
								value={form.notes}
								onChange={(event) =>
									onChange((prev) => ({ ...prev, notes: event.target.value }))
								}
								className="w-full rounded-md border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-900 dark:border-[#2a2a35] dark:bg-[#0f0f10] dark:text-[#f1f1f3]"
							/>
						</label>
					</div>
				</div>
				<PaymentHistory debt={debt} uiLanguage={uiLanguage} money={money} />
			</div>
		</Modal>
	);
}

function DebtDetailsModal({
	open,
	debt,
	uiLanguage,
	money,
	onClose,
}: {
	open: boolean;
	debt: Debt | null;
	uiLanguage: "ar" | "en";
	money: (value: unknown) => string;
	onClose: () => void;
}) {
	const paidAmount = debt
		? parseNumber(debt.totalAmount) - parseNumber(debt.remainingAmount)
		: 0;
	return (
		<Modal
			open={open}
			onClose={onClose}
			title={localText(uiLanguage, "Debt Details", "تفاصيل الدين")}
			t={() => ""}
			size="max-w-5xl"
		>
			<div className="grid grid-cols-1 gap-4 lg:grid-cols-[0.9fr_1.1fr]">
				<div className="rounded-lg border border-gray-200 bg-gray-50 p-3 dark:border-[#2a2a35] dark:bg-[#0f0f10]">
					<p className="text-base font-semibold text-gray-950 dark:text-[#f1f1f3]">
						{debt?.title || "-"}
					</p>
					<p className="mt-1 text-sm text-gray-600 dark:text-[#d1d5db]">
						{debt?.personName || "-"}
					</p>
					<div className="mt-4 grid grid-cols-2 gap-3">
						<InfoValue
							label={localText(uiLanguage, "Type", "النوع")}
							value={
								debt?.debtType === "OWE"
									? localText(uiLanguage, "I owe", "عليّ")
									: localText(uiLanguage, "They owe me", "ليّ")
							}
						/>
						<InfoValue
							label={localText(uiLanguage, "Status", "الحالة")}
							value={debt?.status || "-"}
						/>
						<InfoValue
							label={localText(uiLanguage, "Total", "الإجمالي")}
							value={money(debt?.totalAmount || 0)}
						/>
						<InfoValue
							label={localText(uiLanguage, "Paid", "المدفوع")}
							value={money(paidAmount)}
						/>
						<InfoValue
							label={localText(uiLanguage, "Remaining", "المتبقي")}
							value={money(debt?.remainingAmount || 0)}
						/>
						<InfoValue
							label={localText(uiLanguage, "Due date", "تاريخ الاستحقاق")}
							value={formatDate(debt?.dueDate, uiLanguage)}
						/>
					</div>
					{debt?.notes ? (
						<p className="mt-4 whitespace-pre-wrap text-sm text-gray-600 dark:text-[#d1d5db]">
							{debt.notes}
						</p>
					) : null}
				</div>
				<PaymentHistory debt={debt} uiLanguage={uiLanguage} money={money} />
			</div>
		</Modal>
	);
}

function InfoValue({ label, value }: { label: string; value: string }) {
	return (
		<div>
			<p className="text-[11px] text-gray-500 dark:text-[#9ca3af]">{label}</p>
			<p className="mt-1 font-medium text-gray-950 dark:text-[#f1f1f3]">
				{value}
			</p>
		</div>
	);
}

function PaymentHistory({
	debt,
	uiLanguage,
	money,
}: {
	debt: Debt | null;
	uiLanguage: "ar" | "en";
	money: (value: unknown) => string;
}) {
	const payments = debt?.payments || [];
	return (
		<div className="overflow-hidden rounded-lg border border-gray-200 dark:border-[#2a2a35]">
			<div className="border-b border-gray-200 bg-gray-50 px-3 py-2 text-sm font-semibold text-gray-900 dark:border-[#2a2a35] dark:bg-[#0f0f10] dark:text-[#f1f1f3]">
				{localText(uiLanguage, "Payment history", "سجل الدفعات")}
			</div>
			<div className="max-h-[360px] overflow-auto">
				<table className="w-full text-left text-xs">
					<thead className="bg-gray-50 text-gray-500 dark:bg-[#0f0f10] dark:text-[#9ca3af]">
						<tr>
							<th className="px-3 py-2">
								{localText(uiLanguage, "Date", "التاريخ")}
							</th>
							<th className="px-3 py-2">
								{localText(uiLanguage, "Amount", "المبلغ")}
							</th>
							<th className="px-3 py-2">
								{localText(uiLanguage, "Notes", "ملاحظات")}
							</th>
						</tr>
					</thead>
					<tbody>
						{payments.length < 1 ? (
							<tr>
								<td
									colSpan={3}
									className="px-3 py-8 text-center text-gray-500 dark:text-[#9ca3af]"
								>
									{localText(
										uiLanguage,
										"No payments yet.",
										"لا توجد دفعات بعد.",
									)}
								</td>
							</tr>
						) : (
							payments.map((payment) => (
								<tr
									key={payment.id}
									className="border-t border-gray-200 dark:border-[#2a2a35]"
								>
									<td className="px-3 py-2 text-gray-700 dark:text-[#d1d5db]">
										{formatDate(payment.paymentDate, uiLanguage)}
									</td>
									<td className="px-3 py-2 font-medium text-gray-950 dark:text-[#f1f1f3]">
										{money(payment.paymentAmount)}
									</td>
									<td className="max-w-[220px] truncate px-3 py-2 text-gray-500 dark:text-[#9ca3af]">
										{payment.notes || "-"}
									</td>
								</tr>
							))
						)}
					</tbody>
				</table>
			</div>
		</div>
	);
}

type DebtFormFieldsProps = {
	uiLanguage: "ar" | "en";
	form: DebtFormState;
	errors: Record<string, string>;
	onChange: React.Dispatch<React.SetStateAction<DebtFormState>>;
};

function DebtFormFields({
	uiLanguage,
	form,
	errors,
	onChange,
}: DebtFormFieldsProps) {
	const inputClass =
		"w-full rounded-md border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-900 dark:border-[#2a2a35] dark:bg-[#0f0f10] dark:text-[#f1f1f3]";
	return (
		<div className="grid grid-cols-1 gap-3 md:grid-cols-2">
			<label className="space-y-1">
				<span className="text-xs text-gray-500 dark:text-[#9ca3af]">
					{localText(uiLanguage, "Title", "العنوان")}
				</span>
				<input
					value={form.title}
					onChange={(event) =>
						onChange((prev) => ({ ...prev, title: event.target.value }))
					}
					className={inputClass}
				/>
				{errors.title ? (
					<p className="text-xs text-red-600 dark:text-red-300">
						{errors.title}
					</p>
				) : null}
			</label>
			<label className="space-y-1">
				<span className="text-xs text-gray-500 dark:text-[#9ca3af]">
					{localText(uiLanguage, "Person/Company", "الشخص/الشركة")}
				</span>
				<input
					value={form.personName}
					onChange={(event) =>
						onChange((prev) => ({ ...prev, personName: event.target.value }))
					}
					className={inputClass}
				/>
				{errors.personName ? (
					<p className="text-xs text-red-600 dark:text-red-300">
						{errors.personName}
					</p>
				) : null}
			</label>
			<label className="space-y-1">
				<span className="text-xs text-gray-500 dark:text-[#9ca3af]">
					{localText(uiLanguage, "Debt Type", "نوع الدين")}
				</span>
				<select
					value={form.debtType}
					onChange={(event) =>
						onChange((prev) => ({
							...prev,
							debtType: event.target.value as "OWE" | "OWED_TO_ME",
						}))
					}
					className={inputClass}
				>
					<option value="OWE">{localText(uiLanguage, "I Owe", "عليّ")}</option>
					<option value="OWED_TO_ME">
						{localText(uiLanguage, "They Owe Me", "ليّ")}
					</option>
				</select>
			</label>
			<label className="space-y-1">
				<span className="text-xs text-gray-500 dark:text-[#9ca3af]">
					{localText(uiLanguage, "Amount", "المبلغ")}
				</span>
				<input
					type="number"
					min="0"
					step="0.01"
					value={form.totalAmount}
					onChange={(event) =>
						onChange((prev) => ({ ...prev, totalAmount: event.target.value }))
					}
					className={inputClass}
				/>
				{errors.totalAmount ? (
					<p className="text-xs text-red-600 dark:text-red-300">
						{errors.totalAmount}
					</p>
				) : null}
			</label>
			<label className="space-y-1">
				<span className="text-xs text-gray-500 dark:text-[#9ca3af]">
					{localText(uiLanguage, "Creation Date", "تاريخ الإنشاء")}
				</span>
				<input
					type="date"
					value={form.createdAt}
					onChange={(event) =>
						onChange((prev) => ({ ...prev, createdAt: event.target.value }))
					}
					className={inputClass}
				/>
				{errors.createdAt ? (
					<p className="text-xs text-red-600 dark:text-red-300">
						{errors.createdAt}
					</p>
				) : null}
			</label>
			<label className="space-y-1">
				<span className="text-xs text-gray-500 dark:text-[#9ca3af]">
					{localText(uiLanguage, "Due Date", "تاريخ الاستحقاق")}
				</span>
				<input
					type="date"
					value={form.dueDate}
					onChange={(event) =>
						onChange((prev) => ({ ...prev, dueDate: event.target.value }))
					}
					className={inputClass}
				/>
				{errors.dueDate ? (
					<p className="text-xs text-red-600 dark:text-red-300">
						{errors.dueDate}
					</p>
				) : null}
			</label>
			<label className="space-y-1 md:col-span-2">
				<span className="text-xs text-gray-500 dark:text-[#9ca3af]">
					{localText(uiLanguage, "Notes", "ملاحظات")}
				</span>
				<textarea
					rows={3}
					value={form.notes}
					onChange={(event) =>
						onChange((prev) => ({ ...prev, notes: event.target.value }))
					}
					className={inputClass}
				/>
			</label>
		</div>
	);
}

export default memo(DebtsPage);
