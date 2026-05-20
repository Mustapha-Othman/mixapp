import {
	BarChart3,
	CalendarRange,
	Eye,
	Pencil,
	PlusCircle,
	RotateCcw,
	Search,
	Trash2,
} from "lucide-react";
import { memo, useCallback, useEffect, useMemo, useState } from "react";
import { Doughnut } from "react-chartjs-2";
import { useShallow } from "zustand/react/shallow";
import type { Expense, ExpenseCategory } from "../../types/database";
import ExpenseCategoryPicker from "../components/ExpenseCategoryPicker";
import Modal from "../components/Modal";
import Pager from "../components/Pager";
import { useLang } from "../hooks/useLang";
import { formatShortcut, QUICK_ACTION_BY_CHANNEL } from "../quickActions";
import { useAppActionsStore } from "../stores/appActionsStore";
import { useOperationsStore } from "../stores/operationsStore";
import { useUiStore } from "../stores/uiStore";
import { translateExpenseCategory } from "../utils/expenseCategoryLabel";
import { toFileImageSrc } from "../utils/fileImageSrc";
import { cn } from "../../lib/utils";

type ExpenseEditForm = {
	description: string;
	amount: string;
	category: string;
	paidAt: string;
	notes: string;
	receiptPath: string;
};

const chartColors = [
	"#2563eb",
	"#16a34a",
	"#f59e0b",
	"#dc2626",
	"#0891b2",
	"#7c3aed",
	"#db2777",
	"#475569",
];

const inputClass =
	"h-9 w-full rounded-md border border-slate-200 bg-white px-2 text-sm font-semibold text-slate-900 outline-none focus:border-blue-500 dark:border-[#2a2a35] dark:bg-[#0f0f10] dark:text-white";

const formatDateTimeLocal = (value: string | null | undefined) => {
	if (!value) return "";
	const date = new Date(value);
	if (Number.isNaN(date.getTime())) return "";
	const offsetMs = date.getTimezoneOffset() * 60 * 1000;
	return new Date(date.getTime() - offsetMs).toISOString().slice(0, 16);
};

function ExpensesPage() {
	const { t } = useLang();
	const { expenseQuery, setExpenseQuery, bootstrap, expenses } =
		useOperationsStore(
			useShallow((state) => ({
				expenseQuery: state.expenseQuery,
				setExpenseQuery: state.setExpenseQuery,
				bootstrap: state.bootstrap,
				expenses: state.expenses,
			})),
		);
	const { setIsExpenseModalOpen } = useUiStore(
		useShallow((state) => ({
			setIsExpenseModalOpen: state.setIsExpenseModalOpen,
		})),
	);

	const { safeDateLabel, money, runTask, api, loadExpenses } =
		useAppActionsStore(
			useShallow((state) => ({
				safeDateLabel: state.actions.safeDateLabel,
				money: state.actions.money,
				runTask: state.actions.runTask,
				api: state.actions.api,
				loadExpenses: state.actions.loadExpenses,
			})),
		);

	const [viewingExpense, setViewingExpense] = useState<Expense | null>(null);
	const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
	const [receiptLoadFailed, setReceiptLoadFailed] = useState(false);
	const [editForm, setEditForm] = useState<ExpenseEditForm>({
		description: "",
		amount: "",
		category: "",
		paidAt: "",
		notes: "",
		receiptPath: "",
	});
	const [editErrors, setEditErrors] = useState<Record<string, string>>({});

	const categoryOptions = bootstrap?.enums.expenseCategory || [];
	const summary = expenses.summary;
	const categorySummary = useMemo(() => summary?.categories || [], [summary]);
	const hasActiveFilters = Boolean(
		expenseQuery.search ||
			expenseQuery.category ||
			expenseQuery.from ||
			expenseQuery.to,
	);
	const totalAmount = summary?.totalAmount || 0;
	const totalCount = summary?.totalCount ?? expenses.total ?? 0;
	const averageAmount = summary?.averageAmount || 0;
	const topCategory = summary?.topCategory || null;

	const chartData = useMemo(
		() => ({
			labels: categorySummary.map((item) =>
				translateExpenseCategory(item.category, t),
			),
			datasets: [
				{
					data: categorySummary.map((item) => item.total),
					backgroundColor: categorySummary.map(
						(_, index) => chartColors[index % chartColors.length],
					),
					borderWidth: 0,
				},
			],
		}),
		[categorySummary, t],
	);

	const receiptImageSrc = useMemo(
		() => toFileImageSrc(viewingExpense?.receiptPath),
		[viewingExpense?.receiptPath],
	);

	useEffect(() => {
		setReceiptLoadFailed(false);
	}, [viewingExpense?.id, viewingExpense?.receiptPath]);

	const resetFilters = useCallback(() => {
		setExpenseQuery((prev: any) => ({
			...prev,
			page: 1,
			search: "",
			category: "",
			from: "",
			to: "",
		}));
	}, [setExpenseQuery]);

	const beginEdit = useCallback((expense: Expense) => {
		setEditingExpense(expense);
		setEditErrors({});
		setEditForm({
			description: expense.description || "",
			amount: String(expense.amount ?? ""),
			category: expense.category || "",
			paidAt: formatDateTimeLocal(expense.paidAt),
			notes: expense.notes || "",
			receiptPath: expense.receiptPath || "",
		});
	}, []);

	const saveEdit = useCallback(() => {
		const errors: Record<string, string> = {};
		const amount = Number(editForm.amount);
		if (!editForm.category)
			errors.category = t("expenses.validationCategoryRequired");
		if (!Number.isFinite(amount) || amount <= 0) {
			errors.amount = t("expenses.validationValidAmount");
		}
		if (!editForm.paidAt) errors.paidAt = t("expenses.validationDateRequired");
		if (!editForm.description.trim()) {
			errors.description = t("validation.descriptionRequired");
		}
		setEditErrors(errors);
		if (!editingExpense || Object.keys(errors).length > 0) return;

		void runTask(async () => {
			await api.expenses.update(editingExpense.id, {
				...editForm,
				category: editForm.category as ExpenseCategory,
				amount,
				paidAt: editForm.paidAt,
				receiptPath: editForm.receiptPath.trim() || null,
			});
			setEditingExpense(null);
			await loadExpenses();
		}, t("expenses.expenseUpdated"));
	}, [api, editForm, editingExpense, loadExpenses, runTask, t]);

	if (!bootstrap) {
		return null;
	}

	return (
		<div className="animate-page space-y-3 text-slate-900 dark:text-slate-100">
			<section className="rounded-lg border border-slate-200 bg-white p-3 shadow-sm dark:border-[#2a2a35] dark:bg-[#15161a]">
				<div className="flex flex-wrap items-center justify-between gap-3">
					<div>
						<h2 className="text-xl font-black text-slate-950 dark:text-white">
							{t("nav.expenses")}
						</h2>
						<p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
							{t("expenses.filteredTotal")}: {money(totalAmount)}
						</p>
					</div>
					<button
						type="button"
						onClick={() => setIsExpenseModalOpen(true)}
						className="flex h-9 items-center gap-2 rounded-md bg-emerald-600 px-3 text-sm font-black text-white hover:bg-emerald-700"
					>
						<PlusCircle className="size-4" />
						{t("expenses.addExpense")}
						<kbd className="rounded bg-white/20 px-1.5 py-0.5 text-[10px] font-black">
							{formatShortcut(
								QUICK_ACTION_BY_CHANNEL["quick-action:new-expense"]
									.accelerator,
							)}
						</kbd>
					</button>
				</div>
			</section>

			<section className="grid grid-cols-2 gap-2 xl:grid-cols-4">
				{[
					[t("expenses.filteredTotal"), money(totalAmount)],
					[t("expenses.totalOperations"), String(totalCount)],
					[
						t("expenses.topCategory"),
						topCategory
							? `${translateExpenseCategory(topCategory.category, t)} (${money(
									topCategory.total,
								)})`
							: "-",
					],
					[t("expenses.averageExpense"), money(averageAmount)],
				].map(([label, value]) => (
					<div
						key={label}
						className="rounded-lg border border-slate-200 bg-white px-3 py-2 shadow-sm dark:border-[#2a2a35] dark:bg-[#15161a]"
					>
						<div className="text-[11px] font-black uppercase text-slate-500 dark:text-slate-400">
							{label}
						</div>
						<div className="mt-1 truncate text-lg font-black text-slate-950 dark:text-white">
							{value}
						</div>
					</div>
				))}
			</section>

			<section className="rounded-lg border border-slate-200 bg-white p-3 shadow-sm dark:border-[#2a2a35] dark:bg-[#15161a]">
				<div className="grid gap-2 lg:grid-cols-[0.8fr_0.2fr_0.2fr_0.2fr_auto]">
					<div></div>
					<label className="space-y-1 flex flex-col items-start justify-center">
						<span className="text-[11px] font-black text-slate-500 dark:text-slate-400">
							{t("common.category")}
						</span>
						<select
							aria-label={t("common.category")}
							value={expenseQuery.category}
							onChange={(event) =>
								setExpenseQuery((prev: any) => ({
									...prev,
									page: 1,
									category: event.target.value,
								}))
							}
							className={cn(inputClass, "text-md!")}
						>
							<option value="">{t("expenses.allCategories")}</option>
							{categoryOptions.map((category: string) => (
								<option key={category} value={category}>
									{translateExpenseCategory(category, t)}
								</option>
							))}
						</select>
					</label>
					<label className="space-y-1 flex flex-col items-start justify-center">
						<span className="flex items-center gap-1 text-[11px] font-black text-slate-500 dark:text-slate-400">
							<CalendarRange className="size-3" />
							{t("reports.fromDate")}
						</span>
						<input
							aria-label={t("reports.fromDate")}
							type="date"
							value={expenseQuery.from}
							onChange={(event) =>
								setExpenseQuery((prev: any) => ({
									...prev,
									page: 1,
									from: event.target.value,
								}))
							}
							className={inputClass}
						/>
					</label>
					<label className="space-y-1 flex flex-col items-start justify-center">
						<span className="text-[11px] font-black text-slate-500 dark:text-slate-400">
							{t("reports.toDate")}
						</span>
						<input
							aria-label={t("reports.toDate")}
							type="date"
							value={expenseQuery.to}
							onChange={(event) =>
								setExpenseQuery((prev: any) => ({
									...prev,
									page: 1,
									to: event.target.value,
								}))
							}
							className={inputClass}
						/>
					</label>
					<button
						type="button"
						onClick={resetFilters}
						disabled={!hasActiveFilters}
						className="mt-5 flex h-9 items-center justify-center gap-2 rounded-md border border-slate-200 px-3 text-sm font-black text-slate-600 hover:bg-slate-50 disabled:opacity-40 dark:border-[#2a2a35] dark:text-slate-300 dark:hover:bg-[#20222a]"
					>
						<RotateCcw className="size-4" />
						{t("expenses.clearFilters")}
					</button>
				</div>
			</section>

			<div className="grid grid-cols-1 gap-3 xl:grid-cols-[minmax(0,1fr)_500px]">
				<section className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm dark:border-[#2a2a35] dark:bg-[#15161a]">
					<div className="max-h-[58vh] overflow-auto">
						<table className="w-full text-right text-sm">
							<thead className="sticky top-0 z-10 bg-slate-100 text-[11px] font-black uppercase text-slate-500 dark:bg-[#0f0f10] dark:text-slate-400 ">
								<tr>
									<th className="px-3 py-2">{t("common.category")}</th>
									<th className="px-3 py-2">{t("common.description")}</th>
									<th className="px-3 py-2 text-right">{t("common.amount")}</th>
									<th className="px-3 py-2">{t("common.date")}</th>
									<th className="px-3 py-2">{t("common.notes")}</th>
									<th className="px-3 py-2 text-center">
										{t("common.actions")}
									</th>
								</tr>
							</thead>
							<tbody>
								{expenses.rows.length < 1 ? (
									<tr>
										<td
											colSpan={6}
											className="px-3 py-10 text-center text-sm font-semibold text-slate-500 dark:text-slate-400"
										>
											{t("expenses.noExpenses")}
										</td>
									</tr>
								) : (
									expenses.rows.map((expense: Expense) => (
										<tr
											key={expense.id}
											className="border-t border-slate-100 hover:bg-slate-50 dark:border-[#242630] dark:hover:bg-[#1f212b]"
										>
											<td className="px-3 py-2">
												<span className="rounded-md bg-slate-100 px-2 py-1 text-xs font-black text-slate-700 dark:bg-[#242630] dark:text-slate-200">
													{translateExpenseCategory(expense.category, t)}
												</span>
											</td>
											<td className="max-w-[280px] truncate px-3 py-2 font-bold text-slate-950 dark:text-white">
												{expense.description}
											</td>
											<td className="whitespace-nowrap px-3 py-2 text-right font-black text-rose-600 dark:text-rose-300">
												{money(expense.amount)}
											</td>
											<td className="whitespace-nowrap px-3 py-2 text-slate-600 dark:text-slate-300">
												{safeDateLabel(expense.paidAt)}
											</td>
											<td className="max-w-60 truncate px-3 py-2 text-slate-500 dark:text-slate-400">
												{expense.notes || "-"}
											</td>
											<td className="px-3 py-2">
												<div className="flex justify-end gap-1">
													<button
														type="button"
														onClick={() => setViewingExpense(expense)}
														className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:border-blue-400 hover:text-blue-600 dark:border-[#2a2a35] dark:text-slate-300"
														aria-label={t("expenses.expenseDetails")}
													>
														<Eye className="size-4" />
													</button>
													<button
														type="button"
														onClick={() => beginEdit(expense)}
														className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:border-amber-400 hover:text-amber-600 dark:border-[#2a2a35] dark:text-slate-300"
														aria-label={t("expenses.editExpense")}
													>
														<Pencil className="size-4" />
													</button>
													<button
														type="button"
														onClick={() => {
															if (
																!window.confirm(
																	t("expenses.deleteExpenseConfirm"),
																)
															) {
																return;
															}
															void runTask(async () => {
																await api.expenses.delete(expense.id);
																await loadExpenses();
															}, t("expenses.expenseDeleted"));
														}}
														className="rounded-md border border-rose-300 p-1.5 text-rose-600 hover:bg-rose-600 hover:text-white dark:border-rose-500/40"
														aria-label={t("expenses.deleteExpense")}
													>
														<Trash2 className="size-4" />
													</button>
												</div>
											</td>
										</tr>
									))
								)}
							</tbody>
						</table>
					</div>
					<Pager
						page={expenses.page}
						totalPages={expenses.totalPages}
						onPageChange={(nextPage) =>
							setExpenseQuery((prev: any) => ({ ...prev, page: nextPage }))
						}
					/>
				</section>

				<section className="rounded-lg border border-slate-200 bg-white p-3 shadow-sm dark:border-[#2a2a35] dark:bg-[#15161a]">
					<div className="mb-3 flex items-center gap-2 text-sm font-black text-slate-700 dark:text-slate-200">
						<BarChart3 className="size-4 text-blue-600" />
						{t("expenses.distributionByCategory")}
					</div>
					{categorySummary.length < 1 ? (
						<div className="flex min-h-[260px] items-center justify-center rounded-lg border border-dashed border-slate-300 p-4 text-center text-sm font-semibold text-slate-500 dark:border-[#2a2a35] dark:text-slate-400">
							{hasActiveFilters
								? t("expenses.noExpenseDataFilter")
								: t("expenses.noExpenseDataCurrentMonth")}
						</div>
					) : (
						<div className="space-y-3">
							<div className="mx-auto max-w-[260px]">
								<Doughnut
									data={chartData}
									options={{
										cutout: "62%",
										plugins: {
											legend: { display: false },
											tooltip: {
												callbacks: {
													label: (context: any) => {
														const item = categorySummary[context.dataIndex];
														return `${context.label}: ${money(item.total)} (${item.percent}%)`;
													},
												},
											},
										},
									}}
								/>
							</div>
							<div className="space-y-2">
								{categorySummary.map((item, index) => (
									<div key={item.category} className="space-y-1">
										<div className="flex items-center justify-between gap-2 text-xs">
											<div className="flex min-w-0 items-center gap-2 font-bold text-slate-700 dark:text-slate-200">
												<span
													className="h-2.5 w-2.5 rounded-full"
													style={{
														backgroundColor:
															chartColors[index % chartColors.length],
													}}
												/>
												<span className="truncate">
													{translateExpenseCategory(item.category, t)}
												</span>
											</div>
											<div className="whitespace-nowrap font-black text-slate-950 dark:text-white">
												{money(item.total)} - {item.percent}%
											</div>
										</div>
										<div className="h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-[#242630]">
											<div
												className="h-full rounded-full"
												style={{
													width: `${Math.min(item.percent, 100)}%`,
													backgroundColor:
														chartColors[index % chartColors.length],
												}}
											/>
										</div>
									</div>
								))}
							</div>
						</div>
					)}
				</section>
			</div>

			{viewingExpense ? (
				<Modal
					title={t("expenses.expenseDetails")}
					open={Boolean(viewingExpense)}
					onClose={() => setViewingExpense(null)}
					size="max-w-xl"
				>
					<div className="grid gap-2 text-sm text-slate-700 dark:text-slate-200">
						{[
							[t("common.date"), safeDateLabel(viewingExpense.paidAt)],
							[
								t("common.category"),
								translateExpenseCategory(viewingExpense.category, t),
							],
							[t("common.description"), viewingExpense.description],
							[t("common.amount"), money(viewingExpense.amount)],
							[t("common.notes"), viewingExpense.notes || "-"],
						].map(([label, value]) => (
							<div
								key={label}
								className="grid grid-cols-[130px_1fr] gap-3 rounded-md bg-slate-50 px-3 py-2 dark:bg-[#0f0f10]"
							>
								<div className="font-black text-slate-500 dark:text-slate-400">
									{label}
								</div>
								<div className="min-w-0 break-words font-semibold">{value}</div>
							</div>
						))}
						<div className="grid grid-cols-[130px_1fr] gap-3 rounded-md bg-slate-50 px-3 py-2 dark:bg-[#0f0f10]">
							<div className="font-black text-slate-500 dark:text-slate-400">
								{t("expenses.receiptImagePathOptional")}
							</div>
							<div className="min-w-0 break-words font-semibold">
								{receiptImageSrc && !receiptLoadFailed ? (
									<img
										src={receiptImageSrc}
										alt={t("expenses.receiptImagePathOptional")}
										onError={() => setReceiptLoadFailed(true)}
										className="max-h-72 w-auto rounded-md border border-slate-200 object-contain dark:border-[#2a2a35]"
									/>
								) : (
									viewingExpense.receiptPath || "-"
								)}
							</div>
						</div>
					</div>
				</Modal>
			) : null}

			{editingExpense ? (
				<Modal
					title={t("expenses.editExpense")}
					open={Boolean(editingExpense)}
					onClose={() => setEditingExpense(null)}
					size="max-w-xl"
				>
					<div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
						<label className="space-y-1 sm:col-span-2">
							<span className="text-[11px] font-black text-slate-500 dark:text-slate-400">
								{t("common.description")}
							</span>
							<input
								value={editForm.description}
								onChange={(event) =>
									setEditForm((prev) => ({
										...prev,
										description: event.target.value,
									}))
								}
								className={inputClass}
							/>
							{editErrors.description ? (
								<p className="text-xs font-semibold text-rose-600">
									{editErrors.description}
								</p>
							) : null}
						</label>
						<label className="space-y-1">
							<span className="text-[11px] font-black text-slate-500 dark:text-slate-400">
								{t("common.amount")}
							</span>
							<input
								type="number"
								step="0.01"
								value={editForm.amount}
								onChange={(event) =>
									setEditForm((prev) => ({
										...prev,
										amount: event.target.value,
									}))
								}
								className={inputClass}
							/>
							{editErrors.amount ? (
								<p className="text-xs font-semibold text-rose-600">
									{editErrors.amount}
								</p>
							) : null}
						</label>
						<ExpenseCategoryPicker
							value={editForm.category}
							onChange={(nextCategory) =>
								setEditForm((prev) => ({
									...prev,
									category: nextCategory,
								}))
							}
							categories={categoryOptions}
							error={editErrors.category}
							inputClassName={inputClass}
						/>
						<label className="space-y-1 sm:col-span-2">
							<span className="text-[11px] font-black text-slate-500 dark:text-slate-400">
								{t("common.date")}
							</span>
							<input
								type="datetime-local"
								value={editForm.paidAt}
								onChange={(event) =>
									setEditForm((prev) => ({
										...prev,
										paidAt: event.target.value,
									}))
								}
								className={inputClass}
							/>
							{editErrors.paidAt ? (
								<p className="text-xs font-semibold text-rose-600">
									{editErrors.paidAt}
								</p>
							) : null}
						</label>
						<label className="space-y-1 sm:col-span-2">
							<span className="text-[11px] font-black text-slate-500 dark:text-slate-400">
								{t("common.notes")}
							</span>
							<textarea
								value={editForm.notes}
								onChange={(event) =>
									setEditForm((prev) => ({
										...prev,
										notes: event.target.value,
									}))
								}
								className="min-h-20 w-full rounded-md border border-slate-200 bg-white px-2 py-2 text-sm font-semibold text-slate-900 outline-none focus:border-blue-500 dark:border-[#2a2a35] dark:bg-[#0f0f10] dark:text-white"
							/>
						</label>
						<label className="space-y-1 sm:col-span-2">
							<span className="text-[11px] font-black text-slate-500 dark:text-slate-400">
								{t("expenses.receiptImagePathOptional")}
							</span>
							<input
								value={editForm.receiptPath}
								onChange={(event) =>
									setEditForm((prev) => ({
										...prev,
										receiptPath: event.target.value,
									}))
								}
								className={inputClass}
							/>
						</label>
						<div className="flex justify-end gap-2 sm:col-span-2">
							<button
								type="button"
								onClick={() => setEditingExpense(null)}
								className="h-9 rounded-md border border-slate-200 px-3 text-sm font-black text-slate-600 dark:border-[#2a2a35] dark:text-slate-300"
							>
								{t("common.cancel")}
							</button>
							<button
								type="button"
								onClick={saveEdit}
								className="h-9 rounded-md bg-blue-600 px-4 text-sm font-black text-white hover:bg-blue-700"
							>
								{t("common.save")}
							</button>
						</div>
					</div>
				</Modal>
			) : null}
		</div>
	);
}

export default memo(ExpensesPage);
