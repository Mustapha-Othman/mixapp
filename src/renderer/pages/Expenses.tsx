import { memo } from "react";
import { Doughnut } from "react-chartjs-2";
import { useShallow } from "zustand/react/shallow";
import Pager from "../components/Pager";
import { useAppActionsStore } from "../stores/appActionsStore";
import { useOperationsStore } from "../stores/operationsStore";
import { useUiStore } from "../stores/uiStore";

function ExpensesPage() {
	const { expenseQuery, setExpenseQuery, bootstrap, expenses } = useOperationsStore(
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

	const {
		safeDateLabel,
		money,
		runTask,
		api,
		loadExpenses,
		expensesByCategory,
		expenseDonutData,
		chartLabelColor,
	} = useAppActionsStore(
		useShallow((state) => ({
			safeDateLabel: state.actions.safeDateLabel,
			money: state.actions.money,
			runTask: state.actions.runTask,
			api: state.actions.api,
			loadExpenses: state.actions.loadExpenses,
			expensesByCategory: state.actions.expensesByCategory,
			expenseDonutData: state.actions.expenseDonutData,
			chartLabelColor: state.actions.chartLabelColor,
		})),
	);

	if (!bootstrap) {
		return null;
	}

	return (
		<div className="space-y-4 animate-page">
			<div className="flex flex-wrap items-center gap-2">
				<select
					value={expenseQuery.category}
					onChange={(event) =>
						setExpenseQuery((prev: any) => ({ ...prev, page: 1, category: event.target.value }))
					}
					className="rounded-md border border-[#2a2a35] bg-[#1a1a1f] px-2 py-1 text-xs"
				>
					<option value="">All categories</option>
					{bootstrap.enums.expenseCategory.map((category: string) => (
						<option key={category} value={category}>
							{category}
						</option>
					))}
				</select>
				<input
					type="date"
					value={expenseQuery.from}
					onChange={(event) =>
						setExpenseQuery((prev: any) => ({ ...prev, page: 1, from: event.target.value }))
					}
					className="rounded-md border border-[#2a2a35] bg-[#1a1a1f] px-2 py-1 text-xs"
				/>
				<input
					type="date"
					value={expenseQuery.to}
					onChange={(event) =>
						setExpenseQuery((prev: any) => ({ ...prev, page: 1, to: event.target.value }))
					}
					className="rounded-md border border-[#2a2a35] bg-[#1a1a1f] px-2 py-1 text-xs"
				/>
				<button
					type="button"
					onClick={() => setIsExpenseModalOpen(true)}
					className="ml-auto rounded-md bg-[#6366f1] px-3 py-1.5 text-xs font-medium text-white"
				>
					Add Expense
				</button>
			</div>

			<div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
				<div className="overflow-hidden rounded-xl border border-[#2a2a35] bg-[#1a1a1f] xl:col-span-2">
					<div className="max-h-[65vh] overflow-auto">
						<table className="w-full text-left text-xs">
							<thead className="bg-[#0f0f10] text-[#9ca3af]">
								<tr>
									<th className="px-3 py-2">Date</th>
									<th className="px-3 py-2">Description</th>
									<th className="px-3 py-2">Category</th>
									<th className="px-3 py-2">Amount</th>
									<th className="px-3 py-2">Notes</th>
									<th className="px-3 py-2">Actions</th>
								</tr>
							</thead>
							<tbody>
								{expenses.rows.map((expense: any) => (
									<tr key={expense.id} className="border-t border-[#2a2a35]">
										<td className="px-3 py-2 text-[#9ca3af]">{safeDateLabel(expense.paidAt)}</td>
										<td className="px-3 py-2 text-[#f1f1f3]">{expense.description}</td>
										<td className="px-3 py-2 text-[#9ca3af]">{expense.category}</td>
										<td className="px-3 py-2 text-[#f1f1f3]">{money(expense.amount)}</td>
										<td className="px-3 py-2 text-[#9ca3af]">{expense.notes || "-"}</td>
										<td className="px-3 py-2">
											<button
												type="button"
												onClick={() => {
													if (!window.confirm("Delete this expense?")) {
														return;
													}
													void runTask(async () => {
														await api.expenses.delete(expense.id);
														await loadExpenses();
													}, "Expense deleted.");
												}}
												className="rounded border border-[#ef4444]/40 px-2 py-1 text-[10px] text-[#ef4444]"
											>
												Delete
											</button>
										</td>
									</tr>
								))}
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
				</div>
				<div className="rounded-xl border border-[#2a2a35] bg-[#1a1a1f] p-4">
					<h3 className="mb-2 text-sm font-semibold text-[#f1f1f3]">Monthly Category Totals</h3>
					{Object.keys(expensesByCategory).length < 1 ? (
						<p className="text-xs text-[#6b7280]">No expense data for current month.</p>
					) : (
						<Doughnut
							data={expenseDonutData}
							options={{
								plugins: {
									legend: { labels: { color: chartLabelColor, boxWidth: 12 } },
								},
							}}
						/>
					)}
				</div>
			</div>
		</div>
	);
}

export default memo(ExpensesPage);
