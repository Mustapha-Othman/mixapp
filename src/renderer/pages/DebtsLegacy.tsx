import {
	CheckCircle2,
	Pencil,
	PlusCircle,
	RefreshCw,
	Wallet,
	XCircle,
} from "lucide-react";
import { memo, useCallback, useEffect, useMemo, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import type { Debt, DebtListResult } from "../../types/database";
import Modal from "../components/Modal";
import Pager from "../components/Pager";
import { useLang } from "../hooks/useLang";
import { useAppActionsStore } from "../stores/appActionsStore";
import { useUiStore } from "../stores/uiStore";

const DEFAULT_PAGE_SIZE = 20;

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
	notes: string;
};

const parseNumber = (value: unknown, fallback = 0) => {
	const parsed = Number(value);
	return Number.isFinite(parsed) ? parsed : fallback;
};

const toDateInputValue = (value: Date) => {
	const year = value.getFullYear();
	const month = `${value.getMonth() + 1}`.padStart(2, "0");
	const day = `${value.getDate()}`.padStart(2, "0");
	return `${year}-${month}-${day}`;
};

const formatDate = (
	value: string | null | undefined,
	language: "ar" | "en",
) => {
	if (!value) {
		return "-";
	}
	const parsed = new Date(value);
	if (Number.isNaN(parsed.getTime())) {
		return value;
	}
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
	notes: "",
});

function DebtsPage() {
	const { uiLanguage } = useLang();
	const topSearch = useUiStore((state) => state.topSearch);
	const { runTask, api, money } = useAppActionsStore(
		useShallow((state) => ({
			runTask: state.actions.runTask,
			api: state.actions.api,
			money: state.actions.money,
		})),
	);

	const [rows, setRows] = useState<Debt[]>([]);
	const [page, setPage] = useState(1);
	const [totalPages, setTotalPages] = useState(1);
	const [summary, setSummary] = useState<DebtListResult["summary"]>({
		totalRemaining: 0,
		totalOwedToMeRemaining: 0,
		totalOweRemaining: 0,
		owedToMeCount: 0,
		oweCount: 0,
		upcomingRemaining: 0,
		overdueRemaining: 0,
		upcomingCount: 0,
		overdueCount: 0,
		upcomingDays: 7,
	});
	const [debtTypeFilter, setDebtTypeFilter] = useState<
		"ALL" | "OWE" | "OWED_TO_ME"
	>("ALL");
	const [isLoading, setIsLoading] = useState(false);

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

	const debouncedSearch = useMemo(() => topSearch.trim(), [topSearch]);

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
		try {
			const payload = (await api.debts.getAll({
				page,
				pageSize: DEFAULT_PAGE_SIZE,
				search: debouncedSearch || undefined,
				debtType: debtTypeFilter === "ALL" ? undefined : debtTypeFilter,
			})) as DebtListResult;
			setRows(payload?.rows || []);
			setTotalPages(Math.max(1, Number(payload?.totalPages || 1)));
			setSummary(
				payload?.summary || {
					totalRemaining: 0,
					totalOwedToMeRemaining: 0,
					totalOweRemaining: 0,
					owedToMeCount: 0,
					oweCount: 0,
					upcomingRemaining: 0,
					overdueRemaining: 0,
					upcomingCount: 0,
					overdueCount: 0,
					upcomingDays: 7,
				},
			);
		} catch {
			setRows([]);
			setTotalPages(1);
			setSummary({
				totalRemaining: 0,
				totalOwedToMeRemaining: 0,
				totalOweRemaining: 0,
				owedToMeCount: 0,
				oweCount: 0,
				upcomingRemaining: 0,
				overdueRemaining: 0,
				upcomingCount: 0,
				overdueCount: 0,
				upcomingDays: 7,
			});
		} finally {
			setIsLoading(false);
		}
	}, [api, page, debouncedSearch, debtTypeFilter]);

	useEffect(() => {
		void loadDebts();
	}, [loadDebts]);

	useEffect(() => {
		setPage(1);
	}, [debouncedSearch, debtTypeFilter]);

	const statusLabel = (status: string) => {
		if (status === "PAID") return localText(uiLanguage, "Paid", "مسدد");
		if (status === "PARTIAL") return localText(uiLanguage, "Partial", "جزئي");
		if (status === "CANCELLED")
			return localText(uiLanguage, "Cancelled", "ملغي");
		return localText(uiLanguage, "Open", "مفتوح");
	};

	const openCreateModal = () => {
		setCreateErrors({});
		setCreateForm(buildDefaultDebtForm());
		setIsCreateModalOpen(true);
	};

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
		setPaymentDebt(row);
		setPaymentErrors({});
		setPaymentForm({
			paymentAmount: `${parseNumber(row.remainingAmount, 0) > 0 ? parseNumber(row.remainingAmount, 0) : 0}`,
			paymentDate: toDateInputValue(new Date()),
			notes: "",
		});
		setIsPaymentModalOpen(true);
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

	const cancelDebtEntry = (row: Debt) => {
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

	return (
		<div className="space-y-4 animate-page">
			<div className="grid grid-cols-1 gap-3 md:grid-cols-5">
				<div className="rounded-xl border border-[#2a2a35] bg-[#1a1a1f] p-3">
					<p className="text-xs text-[#9ca3af]">
						{localText(uiLanguage, "Total Remaining", "إجمالي المتبقي")}
					</p>
					<p className="mt-1 text-lg font-semibold text-[#f1f1f3]">
						{money(summary.totalRemaining)}
					</p>
				</div>
				<div className="rounded-xl border border-[#2a2a35] bg-[#1a1a1f] p-3">
					<p className="text-xs text-[#9ca3af]">
						{localText(uiLanguage, "They Owe Me", "ليّ (ديون لي)")}
					</p>
					<p className="mt-1 text-lg font-semibold text-[#22c55e]">
						{money(summary.totalOwedToMeRemaining)} ({parseNumber(summary.owedToMeCount)})
					</p>
				</div>
				<div className="rounded-xl border border-[#2a2a35] bg-[#1a1a1f] p-3">
					<p className="text-xs text-[#9ca3af]">
						{localText(uiLanguage, "I Owe", "عليّ (ديون عليّ)")}
					</p>
					<p className="mt-1 text-lg font-semibold text-[#ef4444]">
						{money(summary.totalOweRemaining)} ({parseNumber(summary.oweCount)})
					</p>
				</div>
				<div className="rounded-xl border border-[#2a2a35] bg-[#1a1a1f] p-3">
					<p className="text-xs text-[#9ca3af]">
						{localText(uiLanguage, "Upcoming Due", "قريبة الاستحقاق")}
					</p>
					<p className="mt-1 text-lg font-semibold text-[#f1f1f3]">
						{money(summary.upcomingRemaining)} (
						{parseNumber(summary.upcomingCount)})
					</p>
				</div>
				<div className="rounded-xl border border-[#2a2a35] bg-[#1a1a1f] p-3">
					<p className="text-xs text-[#9ca3af]">
						{localText(uiLanguage, "Overdue", "متأخرة")}
					</p>
					<p className="mt-1 text-lg font-semibold text-[#f87171]">
						{money(summary.overdueRemaining)} (
						{parseNumber(summary.overdueCount)})
					</p>
				</div>
			</div>

			<div className="overflow-hidden rounded-xl border border-[#2a2a35] bg-[#1a1a1f]">
				<div className="flex items-center justify-between border-b border-[#2a2a35] px-3 py-2">
					<div className="flex items-center gap-3">
						<p className="text-sm font-semibold text-[#f1f1f3]">
							{localText(uiLanguage, "Debt Records", "سجلات الديون")}
						</p>
						<select
							value={debtTypeFilter}
							onChange={(e) =>
								setDebtTypeFilter(e.target.value as "ALL" | "OWE" | "OWED_TO_ME")
							}
							className="rounded border border-[#2a2a35] bg-[#0f0f10] px-2 py-1 text-[11px] text-[#f1f1f3] outline-none"
						>
							<option value="ALL">{localText(uiLanguage, "All Types", "كل الأنواع")}</option>
							<option value="OWED_TO_ME">{localText(uiLanguage, "They Owe Me", "ليّ (ديون لي)")}</option>
							<option value="OWE">{localText(uiLanguage, "I Owe", "عليّ (ديون عليّ)")}</option>
						</select>
					</div>
					<div className="flex items-center gap-2">
						<button
							type="button"
							onClick={openCreateModal}
							className="rounded-md bg-green-600 px-3 py-1.5 text-xs font-semibold text-white"
						>
							<span className="flex items-center gap-1">
								{localText(uiLanguage, "New Debt", "دين جديد")}
								<PlusCircle className="h-4 w-4" />
							</span>
						</button>
						<button
							type="button"
							onClick={() => {
								void runTask(async () => {
									await loadDebts();
								});
							}}
							className="rounded-md border border-[#2a2a35] bg-[#0f0f10] px-2 py-1 text-xs text-[#f1f1f3]"
						>
							<span className="flex items-center gap-1">
								<RefreshCw className="h-4 w-4" />
								{localText(uiLanguage, "Refresh", "تحديث")}
							</span>
						</button>
					</div>
				</div>
				<div className="max-h-[65vh] overflow-auto">
					<table className="w-full text-left text-xs">
						<thead className="bg-[#0f0f10] text-[#9ca3af]">
							<tr>
								<th className="px-3 py-2">
									{localText(uiLanguage, "Title", "العنوان")}
								</th>
								<th className="px-3 py-2">
									{localText(uiLanguage, "Name", "الاسم")}
								</th>
								<th className="px-3 py-2">
									{localText(uiLanguage, "Type", "النوع")}
								</th>
								<th className="px-3 py-2">
									{localText(uiLanguage, "Total", "الإجمالي")}
								</th>
								<th className="px-3 py-2">
									{localText(uiLanguage, "Remaining", "المتبقي")}
								</th>
								<th className="px-3 py-2">
									{localText(uiLanguage, "Due Date", "تاريخ الاستحقاق")}
								</th>
								<th className="px-3 py-2">
									{localText(uiLanguage, "Status", "الحالة")}
								</th>
								<th className="px-3 py-2">
									{localText(uiLanguage, "Actions", "الإجراءات")}
								</th>
							</tr>
						</thead>
						<tbody>
							{rows.length < 1 ? (
								<tr>
									<td
										colSpan={8}
										className="px-3 py-6 text-center text-[#9ca3af]"
									>
										{isLoading
											? localText(uiLanguage, "Loading...", "جاري التحميل...")
											: localText(
													uiLanguage,
													"No debt records found.",
													"لا توجد سجلات ديون.",
												)}
									</td>
								</tr>
							) : (
								rows.map((row) => {
									const canPay =
										row.status !== "PAID" && row.status !== "CANCELLED";
									return (
										<tr key={row.id} className="border-t border-[#2a2a35]">
											<td className="px-3 py-2 text-[#f1f1f3]">{row.title}</td>
											<td className="px-3 py-2 text-[#d1d5db]">
												{row.personName}
											</td>
											<td className="px-3 py-2 text-[#9ca3af]">
												{row.debtType === "OWE"
													? localText(uiLanguage, "I Owe", "عليّ")
													: localText(uiLanguage, "They Owe Me", "ليّ")}
											</td>
											<td className="px-3 py-2 text-[#f1f1f3]">
												{money(row.totalAmount)}
											</td>
											<td className="px-3 py-2 text-[#f1f1f3]">
												{money(row.remainingAmount)}
											</td>
											<td className="px-3 py-2 text-[#9ca3af]">
												{formatDate(row.dueDate, uiLanguage)}
											</td>
											<td className="px-3 py-2 text-[#9ca3af]">
												{statusLabel(row.status)}
											</td>
											<td className="px-3 py-2">
												<div className="flex flex-wrap gap-1">
													<button
														type="button"
														onClick={() => openDetailsModal(row)}
														className="rounded border border-[#2a2a35] px-2 py-1 text-[10px] text-[#f1f1f3]"
													>
														{localText(uiLanguage, "Details", "تفاصيل")}
													</button>
													<button
														type="button"
														onClick={() => openEditModal(row)}
														className="rounded border border-[#2a2a35] px-2 py-1 text-[10px] text-[#60a5fa]"
													>
														<span className="flex items-center gap-1">
															<Pencil className="h-3.5 w-3.5" />
															{localText(uiLanguage, "Edit", "تعديل")}
														</span>
													</button>
													<button
														type="button"
														onClick={() => openPaymentModal(row)}
														disabled={!canPay}
														className="rounded border border-[#2a2a35] px-2 py-1 text-[10px] text-[#22c55e] disabled:opacity-50"
													>
														<span className="flex items-center gap-1">
															<Wallet className="h-3.5 w-3.5" />
															{localText(uiLanguage, "Pay", "سداد")}
														</span>
													</button>
													<button
														type="button"
														onClick={() => markDebtPaid(row)}
														disabled={!canPay}
														className="rounded border border-[#2a2a35] px-2 py-1 text-[10px] text-[#22c55e] disabled:opacity-50"
													>
														<span className="flex items-center gap-1">
															<CheckCircle2 className="h-3.5 w-3.5" />
															{localText(uiLanguage, "Mark Paid", "تعليم مسدد")}
														</span>
													</button>
													<button
														type="button"
														onClick={() => cancelDebtEntry(row)}
														disabled={
															row.status === "CANCELLED" ||
															row.status === "PAID"
														}
														className="rounded border border-[#2a2a35] px-2 py-1 text-[10px] text-[#ef4444] disabled:opacity-50"
													>
														<span className="flex items-center gap-1">
															<XCircle className="h-3.5 w-3.5" />
															{localText(uiLanguage, "Cancel", "إلغاء")}
														</span>
													</button>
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

			<Modal
				open={isCreateModalOpen}
				onClose={() => setIsCreateModalOpen(false)}
				title={localText(uiLanguage, "Add Debt", "إضافة دين")}
				t={() => ""}
				footer={
					<div className="flex items-center justify-end gap-2">
						<button
							type="button"
							onClick={() => setIsCreateModalOpen(false)}
							className="rounded-md border border-[#2a2a35] px-4 py-2 text-sm text-[#f1f1f3]"
						>
							{localText(uiLanguage, "Cancel", "إلغاء")}
						</button>
						<button
							type="button"
							onClick={submitCreateDebt}
							className="rounded-md bg-green-600 px-4 py-2 text-sm font-semibold text-white"
						>
							{localText(uiLanguage, "Save Debt", "حفظ الدين")}
						</button>
					</div>
				}
			>
				<DebtFormFields
					uiLanguage={uiLanguage}
					form={createForm}
					errors={createErrors}
					onChange={setCreateForm}
				/>
			</Modal>

			<Modal
				open={isEditModalOpen}
				onClose={() => setIsEditModalOpen(false)}
				title={localText(uiLanguage, "Edit Debt", "تعديل الدين")}
				t={() => ""}
				footer={
					<div className="flex items-center justify-end gap-2">
						<button
							type="button"
							onClick={() => setIsEditModalOpen(false)}
							className="rounded-md border border-[#2a2a35] px-4 py-2 text-sm text-[#f1f1f3]"
						>
							{localText(uiLanguage, "Cancel", "إلغاء")}
						</button>
						<button
							type="button"
							onClick={submitEditDebt}
							className="rounded-md bg-blue-600 px-4 py-2 text-sm font-semibold text-white"
						>
							{localText(uiLanguage, "Save Changes", "حفظ التعديلات")}
						</button>
					</div>
				}
			>
				<DebtFormFields
					uiLanguage={uiLanguage}
					form={editForm}
					errors={editErrors}
					onChange={setEditForm}
				/>
			</Modal>

			<Modal
				open={isPaymentModalOpen}
				onClose={() => setIsPaymentModalOpen(false)}
				title={localText(uiLanguage, "Add Payment", "إضافة دفعة")}
				t={() => ""}
				footer={
					<div className="flex items-center justify-end gap-2">
						<button
							type="button"
							onClick={() => setIsPaymentModalOpen(false)}
							className="rounded-md border border-[#2a2a35] px-4 py-2 text-sm text-[#f1f1f3]"
						>
							{localText(uiLanguage, "Cancel", "إلغاء")}
						</button>
						<button
							type="button"
							onClick={submitPartialPayment}
							className="rounded-md bg-green-600 px-4 py-2 text-sm font-semibold text-white"
						>
							{localText(uiLanguage, "Confirm Payment", "تأكيد السداد")}
						</button>
					</div>
				}
			>
				<div className="space-y-3">
					<div className="rounded-lg border border-[#2a2a35] bg-[#0f0f10] p-3 text-sm text-[#d1d5db]">
						<p>
							{localText(uiLanguage, "Debt", "الدين")}:{" "}
							<span className="text-[#f1f1f3]">
								{paymentDebt?.title || "-"}
							</span>
						</p>
						<p>
							{localText(uiLanguage, "Remaining", "المتبقي")}:{" "}
							<span className="text-[#f1f1f3]">
								{money(paymentDebt?.remainingAmount || 0)}
							</span>
						</p>
					</div>
					<div className="grid grid-cols-1 gap-3 md:grid-cols-2">
						<label className="space-y-1">
							<span className="text-xs text-[#9ca3af]">
								{localText(uiLanguage, "Payment Amount", "مبلغ الدفعة")}
							</span>
							<input
								type="number"
								min="0"
								step="0.01"
								value={paymentForm.paymentAmount}
								onChange={(event) =>
									setPaymentForm((prev) => ({
										...prev,
										paymentAmount: event.target.value,
									}))
								}
								className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm text-[#f1f1f3]"
							/>
							{paymentErrors.paymentAmount ? (
								<p className="text-xs text-[#ef4444]">
									{paymentErrors.paymentAmount}
								</p>
							) : null}
						</label>
						<label className="space-y-1">
							<span className="text-xs text-[#9ca3af]">
								{localText(uiLanguage, "Payment Date", "تاريخ الدفعة")}
							</span>
							<input
								type="date"
								value={paymentForm.paymentDate}
								onChange={(event) =>
									setPaymentForm((prev) => ({
										...prev,
										paymentDate: event.target.value,
									}))
								}
								className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm text-[#f1f1f3]"
							/>
							{paymentErrors.paymentDate ? (
								<p className="text-xs text-[#ef4444]">
									{paymentErrors.paymentDate}
								</p>
							) : null}
						</label>
						<label className="space-y-1 md:col-span-2">
							<span className="text-xs text-[#9ca3af]">
								{localText(uiLanguage, "Notes", "ملاحظات")}
							</span>
							<textarea
								rows={3}
								value={paymentForm.notes}
								onChange={(event) =>
									setPaymentForm((prev) => ({
										...prev,
										notes: event.target.value,
									}))
								}
								className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm text-[#f1f1f3]"
							/>
						</label>
					</div>
				</div>
			</Modal>

			<Modal
				open={isDetailsModalOpen}
				onClose={() => setIsDetailsModalOpen(false)}
				title={localText(uiLanguage, "Debt Details", "تفاصيل الدين")}
				t={() => ""}
			>
				<div className="space-y-3">
					<div className="rounded-lg border border-[#2a2a35] bg-[#0f0f10] p-3 text-sm text-[#d1d5db]">
						<p>
							{localText(uiLanguage, "Title", "العنوان")}:{" "}
							<span className="text-[#f1f1f3]">
								{detailsDebt?.title || "-"}
							</span>
						</p>
						<p>
							{localText(uiLanguage, "Person/Company", "الشخص/الشركة")}:{" "}
							<span className="text-[#f1f1f3]">
								{detailsDebt?.personName || "-"}
							</span>
						</p>
						<p>
							{localText(uiLanguage, "Total", "الإجمالي")}:{" "}
							<span className="text-[#f1f1f3]">
								{money(detailsDebt?.totalAmount || 0)}
							</span>
						</p>
						<p>
							{localText(uiLanguage, "Remaining", "المتبقي")}:{" "}
							<span className="text-[#f1f1f3]">
								{money(detailsDebt?.remainingAmount || 0)}
							</span>
						</p>
					</div>
					<div className="overflow-hidden rounded-lg border border-[#2a2a35]">
						<div className="border-b border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm text-[#f1f1f3]">
							{localText(uiLanguage, "Payment History", "سجل الدفعات")}
						</div>
						<div className="max-h-[280px] overflow-auto">
							<table className="w-full text-left text-xs">
								<thead className="bg-[#0f0f10] text-[#9ca3af]">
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
									{(detailsDebt?.payments || []).length < 1 ? (
										<tr>
											<td
												colSpan={3}
												className="px-3 py-4 text-center text-[#9ca3af]"
											>
												{localText(
													uiLanguage,
													"No payments yet.",
													"لا توجد دفعات بعد.",
												)}
											</td>
										</tr>
									) : (
										(detailsDebt?.payments || []).map((payment) => (
											<tr
												key={payment.id}
												className="border-t border-[#2a2a35]"
											>
												<td className="px-3 py-2 text-[#d1d5db]">
													{formatDate(payment.paymentDate, uiLanguage)}
												</td>
												<td className="px-3 py-2 text-[#f1f1f3]">
													{money(payment.paymentAmount)}
												</td>
												<td className="px-3 py-2 text-[#9ca3af]">
													{payment.notes || "-"}
												</td>
											</tr>
										))
									)}
								</tbody>
							</table>
						</div>
					</div>
				</div>
			</Modal>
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
	return (
		<div className="grid grid-cols-1 gap-3 md:grid-cols-2">
			<label className="space-y-1">
				<span className="text-xs text-[#9ca3af]">
					{localText(uiLanguage, "Title", "العنوان")}
				</span>
				<input
					value={form.title}
					onChange={(event) =>
						onChange((prev) => ({ ...prev, title: event.target.value }))
					}
					className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm text-[#f1f1f3]"
				/>
				{errors.title ? (
					<p className="text-xs text-[#ef4444]">{errors.title}</p>
				) : null}
			</label>
			<label className="space-y-1">
				<span className="text-xs text-[#9ca3af]">
					{localText(uiLanguage, "Person/Company", "الشخص/الشركة")}
				</span>
				<input
					value={form.personName}
					onChange={(event) =>
						onChange((prev) => ({ ...prev, personName: event.target.value }))
					}
					className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm text-[#f1f1f3]"
				/>
				{errors.personName ? (
					<p className="text-xs text-[#ef4444]">{errors.personName}</p>
				) : null}
			</label>
			<label className="space-y-1">
				<span className="text-xs text-[#9ca3af]">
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
					className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm text-[#f1f1f3]"
				>
					<option value="OWE">{localText(uiLanguage, "I Owe", "عليّ")}</option>
					<option value="OWED_TO_ME">
						{localText(uiLanguage, "They Owe Me", "ليّ")}
					</option>
				</select>
			</label>
			<label className="space-y-1">
				<span className="text-xs text-[#9ca3af]">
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
					className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm text-[#f1f1f3]"
				/>
				{errors.totalAmount ? (
					<p className="text-xs text-[#ef4444]">{errors.totalAmount}</p>
				) : null}
			</label>
			<label className="space-y-1">
				<span className="text-xs text-[#9ca3af]">
					{localText(uiLanguage, "Creation Date", "تاريخ الإنشاء")}
				</span>
				<input
					type="date"
					value={form.createdAt}
					onChange={(event) =>
						onChange((prev) => ({ ...prev, createdAt: event.target.value }))
					}
					className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm text-[#f1f1f3]"
				/>
				{errors.createdAt ? (
					<p className="text-xs text-[#ef4444]">{errors.createdAt}</p>
				) : null}
			</label>
			<label className="space-y-1">
				<span className="text-xs text-[#9ca3af]">
					{localText(uiLanguage, "Due Date", "تاريخ الاستحقاق")}
				</span>
				<input
					type="date"
					value={form.dueDate}
					onChange={(event) =>
						onChange((prev) => ({ ...prev, dueDate: event.target.value }))
					}
					className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm text-[#f1f1f3]"
				/>
				{errors.dueDate ? (
					<p className="text-xs text-[#ef4444]">{errors.dueDate}</p>
				) : null}
			</label>
			<label className="space-y-1 md:col-span-2">
				<span className="text-xs text-[#9ca3af]">
					{localText(uiLanguage, "Notes", "ملاحظات")}
				</span>
				<textarea
					rows={3}
					value={form.notes}
					onChange={(event) =>
						onChange((prev) => ({ ...prev, notes: event.target.value }))
					}
					className="w-full rounded-md border border-[#2a2a35] bg-[#0f0f10] px-3 py-2 text-sm text-[#f1f1f3]"
				/>
			</label>
		</div>
	);
}

export default memo(DebtsPage);
