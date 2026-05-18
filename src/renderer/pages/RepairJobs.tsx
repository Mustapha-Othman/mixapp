import {
	ClipboardList,
	Eye,
	FileText,
	Plus,
	Printer,
	RefreshCw,
	Trash2,
} from "lucide-react";
import { memo } from "react";
import { useShallow } from "zustand/react/shallow";
import { cn, RepairStatus } from "../../lib/utils";
import Pager from "../components/Pager";
import { useLang } from "../hooks/useLang";
import { useAppActionsStore } from "../stores/appActionsStore";
import { useOperationsStore } from "../stores/operationsStore";
import { useRepairStore } from "../stores/repairStore";
import { useUiStore } from "../stores/uiStore";

const getPaymentValues = (
	repair: any,
	toNumber: (value: any, fallback?: number) => number,
) => {
	const invoice = repair.invoice;
	const total = Math.max(
		0,
		toNumber(
			invoice?.total,
			toNumber(repair.finalCost, toNumber(repair.estimatedCost, 0)),
		),
	);
	const paid = Math.max(
		0,
		toNumber(invoice?.amountPaid, toNumber(repair.deposit, 0)),
	);
	const due = Math.max(0, toNumber(invoice?.amountDue, total - paid));
	return { total, paid, due };
};

const statusTone = (status: string) => {
	switch (status) {
		case "RECEIVED":
			return "border-sky-300 bg-sky-50 text-sky-700 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-200";
		case "DIAGNOSING":
		case "IN_REPAIR":
			return "border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-200";
		case "WAITING_PARTS":
			return "border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200";
		case "READY":
			return "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200";
		case "DELIVERED":
			return "border-teal-300 bg-teal-50 text-teal-700 dark:border-teal-500/30 dark:bg-teal-500/10 dark:text-teal-200";
		case "CANCELLED":
			return "border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200";
		default:
			return "border-slate-300 bg-slate-50 text-slate-700 dark:border-slate-500/30 dark:bg-slate-500/10 dark:text-slate-200";
	}
};

function RepairJobsPage() {
	const { t, uiLanguage } = useLang();
	const isArabic = uiLanguage === "ar";
	const setTopSearch = useUiStore((state) => state.setTopSearch);
	const labels = {
		payment: isArabic ? "المدفوعات" : "Payment",
		paid: isArabic ? "مدفوع" : "Paid",
		partial: isArabic ? "عليه باقي" : "Balance Due",
		unpaid: isArabic ? "غير مدفوع" : "Unpaid",
		allPayments: isArabic ? "كل المدفوعات" : "All payments",
		device: isArabic ? "الجهاز / الموديل" : "Device / model",
		issue: isArabic ? "العطل" : "Issue",
		expected: isArabic ? "التسليم المتوقع" : "Expected",
		paidDue: isArabic ? "المدفوع / المتبقي" : "Paid / due",
		updated: isArabic ? "آخر تحديث" : "Updated",
		open: isArabic ? "فتح" : "Open",
		cancelRefund: isArabic ? "إلغاء / مرتجع" : "Cancel / refund",
		statusQuick: isArabic ? "تغيير الحالة" : "Quick status",
		empty: isArabic
			? "لا توجد طلبات صيانة مطابقة للفلاتر الحالية."
			: "No repair jobs match the current filters.",
		clear: isArabic ? "مسح الفلاتر" : "Clear filters",
		records: isArabic ? "طلب" : "records",
	};

	const { bootstrap, technicians } = useOperationsStore(
		useShallow((state) => ({
			bootstrap: state.bootstrap,
			technicians: state.technicians,
		})),
	);
	const {
		repairQuery,
		setRepairQuery,
		repairs,
		selectedRepairId,
		setSelectedRepairId,
		setSelectedRepair,
	} = useRepairStore(
		useShallow((state) => ({
			repairQuery: state.repairQuery,
			setRepairQuery: state.setRepairQuery,
			repairs: state.repairs,
			selectedRepairId: state.selectedRepairId,
			setSelectedRepairId: state.setSelectedRepairId,
			setSelectedRepair: state.setSelectedRepair,
		})),
	);

	const {
		openCreateRepairModal,
		setSort,
		openRepairDetail,
		safeDateLabel,
		openEditRepairModal,
		runTask,
		api,
		setPage,
		loadRepairs,
		loadInvoices,
		loadInventory,
		refreshLowStock,
		refreshBootstrap,
		money,
		toNumber,
	} = useAppActionsStore(
		useShallow((state) => ({
			openCreateRepairModal: state.actions.openCreateRepairModal,
			setSort: state.actions.setSort,
			openRepairDetail: state.actions.openRepairDetail,
			safeDateLabel: state.actions.safeDateLabel,
			openEditRepairModal: state.actions.openEditRepairModal,
			runTask: state.actions.runTask,
			api: state.actions.api,
			setPage: state.actions.setPage,
			loadRepairs: state.actions.loadRepairs,
			loadInvoices: state.actions.loadInvoices,
			loadInventory: state.actions.loadInventory,
			refreshLowStock: state.actions.refreshLowStock,
			refreshBootstrap: state.actions.refreshBootstrap,
			money: state.actions.money,
			toNumber: state.actions.toNumber,
		})),
	);

	if (!bootstrap) {
		return null;
	}

	const repairStatusOptions = bootstrap.enums.repairStatus;
	const quickStatusOptions = repairStatusOptions.filter(
		(status: string) => status !== "CANCELLED",
	);
	const getQuickStatusValue = (repair: any) =>
		repair.status === "CANCELLED" ? "" : repair.status;
	const resetFilters = () => {
		setTopSearch("");
		setRepairQuery((prev: any) => ({
			...prev,
			page: 1,
			search: "",
			status: "",
			technicianId: "",
			paymentState: "",
			from: "",
			to: "",
		}));
	};
	const cancelRepairFromTable = async (repair: any) => {
		if (
			!window.confirm(
				`${t("repairJobs.deleteRepairTicketConfirm")}\n${repair.ticketNumber}`,
			)
		) {
			return;
		}
		const invoicePaidAmount = toNumber(repair.invoice?.amountPaid, 0);
		await runTask(
			async () => {
				await api.repairs.updateStatus(repair.id, "CANCELLED");
				await Promise.all([
					loadRepairs(),
					loadInvoices(),
					loadInventory(200),
					refreshLowStock(),
					refreshBootstrap(),
				]);
			},
			repair.invoice
				? invoicePaidAmount > 0
					? t("repairJobs.repairCancelledWithRefund")
					: t("repairJobs.repairCancelledWithVoidInvoice")
				: t("repairJobs.repairDeleted"),
		);
	};

	return (
		<div
			className="animate-page space-y-3 text-slate-900 dark:text-slate-100"
			dir={isArabic ? "rtl" : "ltr"}
		>
			<div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2 dark:border-[#2a2a35]">
				<div className="min-w-0">
					<div className="flex items-center gap-2">
						<ClipboardList className="size-5 text-main" />
						<h2 className="text-base font-bold">{t("nav.repairs")}</h2>
						<span className="rounded border border-slate-200 px-2 py-0.5 text-[11px] text-slate-500 dark:border-[#2a2a35] dark:text-slate-400">
							{repairs.total} {labels.records}
						</span>
					</div>
				</div>
				<button
					type="button"
					onClick={openCreateRepairModal}
					className="inline-flex h-8 items-center gap-1 rounded-md bg-main px-3 text-xs font-bold text-white shadow-sm hover:opacity-90"
				>
					<Plus className="size-4" />
					{t("new.repair")}
				</button>
			</div>

			<div className="grid grid-cols-12 gap-2 rounded-md border border-slate-200 bg-white p-2 text-xs shadow-sm dark:border-[#2a2a35] dark:bg-[#17171c]">
				<select
					aria-label={t("common.status")}
					value={repairQuery.status}
					onChange={(event) =>
						setRepairQuery((prev: any) => ({
							...prev,
							page: 1,
							status: event.target.value,
						}))
					}
					className="col-span-6 h-8 rounded border border-slate-200 bg-white px-2 text-xs dark:border-[#2a2a35] dark:bg-[#0f0f10] lg:col-span-3"
				>
					<option value="">{t("all.statuses")}</option>
					{repairStatusOptions.map((status: string) => (
						<option key={status} value={status}>
							{RepairStatus(status, t)}
						</option>
					))}
				</select>
				<select
					aria-label={t("r.technician")}
					value={repairQuery.technicianId}
					onChange={(event) =>
						setRepairQuery((prev: any) => ({
							...prev,
							page: 1,
							technicianId: event.target.value,
						}))
					}
					className="col-span-6 h-8 rounded border border-slate-200 bg-white px-2 text-xs dark:border-[#2a2a35] dark:bg-[#0f0f10] lg:col-span-3"
				>
					<option value="">{t("all.technicians")}</option>
					{technicians.rows.map((tech: any) => (
						<option key={tech.id} value={tech.id}>
							{tech.name}
						</option>
					))}
				</select>
				<select
					aria-label={labels.payment}
					value={repairQuery.paymentState}
					onChange={(event) =>
						setRepairQuery((prev: any) => ({
							...prev,
							page: 1,
							paymentState: event.target.value,
						}))
					}
					className="col-span-6 h-8 rounded border border-slate-200 bg-white px-2 text-xs dark:border-[#2a2a35] dark:bg-[#0f0f10] lg:col-span-2"
				>
					<option value="">{labels.allPayments}</option>
					<option value="paid">{labels.paid}</option>
					<option value="partial">{labels.partial}</option>
					<option value="unpaid">{labels.unpaid}</option>
				</select>
				<input
					aria-label="from"
					type="date"
					value={repairQuery.from}
					onChange={(event) =>
						setRepairQuery((prev: any) => ({
							...prev,
							page: 1,
							from: event.target.value,
						}))
					}
					className="col-span-6 h-8 rounded border border-slate-200 bg-white px-2 text-xs dark:border-[#2a2a35] dark:bg-[#0f0f10] lg:col-span-1"
				/>
				<input
					aria-label="to"
					type="date"
					value={repairQuery.to}
					onChange={(event) =>
						setRepairQuery((prev: any) => ({
							...prev,
							page: 1,
							to: event.target.value,
						}))
					}
					className="col-span-6 h-8 rounded border border-slate-200 bg-white px-2 text-xs dark:border-[#2a2a35] dark:bg-[#0f0f10] lg:col-span-1"
				/>
				<button
					type="button"
					onClick={resetFilters}
					className="col-span-6 inline-flex h-8 items-center justify-center gap-1 rounded border border-slate-200 px-2 text-xs hover:bg-slate-50 dark:border-[#2a2a35] dark:hover:bg-[#23232a] lg:col-span-1"
				>
					<RefreshCw className="size-3.5" />
					{labels.clear}
				</button>
			</div>

			<div className="overflow-hidden rounded-md border border-slate-200 bg-white shadow-sm dark:border-[#2a2a35] dark:bg-[#17171c]">
				<div className=" overflow-auto">
					<table
						className={cn(
							"w-full min-w-245 text-xs",
							isArabic ? "text-right" : "text-left",
						)}
					>
						<thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-100 text-[11px] font-bold text-slate-600 dark:border-[#2a2a35] dark:bg-[#0f0f10] dark:text-slate-300">
							<tr>
								<th className="w-28 px-2 py-2">
									<button
										type="button"
										onClick={() => setSort(setRepairQuery, "ticketNumber")}
									>
										# {t("repair.code")}
									</button>
								</th>
								<th className="px-2 py-2">{t("r.customer")}</th>
								<th className="px-2 py-2">{labels.device}</th>
								<th className="px-2 py-2">{t("r.status")}</th>
								<th className="px-2 py-2">{t("r.technician")}</th>
								<th className="px-2 py-2">
									<button
										type="button"
										onClick={() => setSort(setRepairQuery, "receivedAt")}
									>
										{t("r.received")}
									</button>
								</th>
								<th className="px-2 py-2">{labels.paidDue}</th>
								<th className="px-2 py-2">{t("r.actions")}</th>
							</tr>
						</thead>
						<tbody className="divide-y divide-slate-100 dark:divide-[#2a2a35]">
							{repairs.rows.map((repair: any) => {
								const payment = getPaymentValues(repair, toNumber);
								return (
									<tr
										key={repair.id}
										onDoubleClick={() => openRepairDetail(repair.id)}
										className="cursor-default hover:bg-slate-50 dark:hover:bg-[#23232a]"
									>
										<td className="whitespace-nowrap text-sm px-2 py-2 font-bold text-main">
											{repair.ticketNumber}
										</td>
										<td className="max-w-45 truncate px-2 py-2 font-medium">
											{repair.customer?.name || "-"}
										</td>
										<td className="max-w-45 px-2 py-2 text-md truncate">
											{repair.deviceBrand} {repair.deviceModel}
										</td>
										<td className="px-2 py-2">
											<span
												className={cn(
													"inline-flex rounded border px-2 py-1 text-[11px] font-bold",
													statusTone(repair.status),
												)}
											>
												{RepairStatus(repair.status, t)}
											</span>
										</td>
										<td className="whitespace-nowrap text-md px-2 py-2 text-slate-600 dark:text-slate-300">
											{repair.assignedTechnician?.name || "-"}
										</td>
										<td className="whitespace-nowrap px-2 py-2 text-slate-500 text-sm">
											{safeDateLabel(repair.receivedAt)}
										</td>
										<td className="whitespace-nowrap px-2 py-2">
											<span className="font-semibold text-emerald-600 dark:text-emerald-300">
												{money(payment.paid)}
											</span>
											<span className="mx-1 text-slate-400">/</span>
											<span
												className={
													payment.due > 0
														? "font-semibold text-rose-600 dark:text-rose-300"
														: "text-slate-400"
												}
											>
												{money(payment.due)}
											</span>
										</td>
										{/** biome-ignore lint/a11y/useKeyWithClickEvents: onclick */}
										<td
											className="px-2 py-2"
											onClick={(event) => event.stopPropagation()}
										>
											<div className="flex items-center gap-2">
												<button
													type="button"
													onClick={() => openRepairDetail(repair.id)}
													className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 text-lg! hover:bg-slate-50 py-1 dark:border-[#2a2a35] dark:hover:bg-[#0f0f10]"
												>
													<Eye className="size-3.5" />
													{labels.open}
												</button>
												<select
													aria-label={labels.statusQuick}
													value={getQuickStatusValue(repair)}
													onChange={(event) => {
														const nextStatus = event.target.value;
														if (nextStatus === "CANCELLED") {
															void cancelRepairFromTable(repair);
															return;
														}
														void runTask(async () => {
															await api.repairs.updateStatus(
																repair.id,
																nextStatus,
															);
															await Promise.all([
																loadRepairs(),
																loadInvoices(),
																refreshBootstrap(),
															]);
														}, t("repairDetail.repairStatusUpdated"));
													}}
													className="rounded border border-slate-200 bg-white px-1 dark:border-[#2a2a35] dark:bg-[#0f0f10] text-lg!"
												>
													{quickStatusOptions.map((status: string) => (
														<option key={status} value={status}>
															{RepairStatus(status, t)}
														</option>
													))}
												</select>
												<button
													type="button"
													onClick={() => openEditRepairModal(repair)}
													className="inline-flex py-1.5 items-center rounded border border-slate-200 px-2 text-lg! hover:bg-slate-50 dark:border-[#2a2a35] dark:hover:bg-[#0f0f10]"
												>
													<FileText className="size-6" />
												</button>
												<button
													type="button"
													onClick={() =>
														void runTask(
															() =>
																api.repairs
																	.generateTicketPdf(repair.id)
																	.then(() => undefined),
															t("repairJobs.repairTicketExported"),
														)
													}
													className="inline-flex py-1.5 items-center rounded border border-slate-200 px-2 text-[11px] hover:bg-slate-50 dark:border-[#2a2a35] dark:hover:bg-[#0f0f10]"
												>
													<Printer className="size-6" />
												</button>
												<button
													type="button"
													title={labels.cancelRefund}
													onClick={() => void cancelRepairFromTable(repair)}
													className="inline-flex py-1.5 items-center rounded border border-rose-200 px-2 text-[11px] font-semibold text-rose-700 hover:bg-rose-50 dark:border-rose-500/30 dark:text-rose-300 dark:hover:bg-rose-500/10"
												>
													{labels.cancelRefund}
												</button>
												<button
													type="button"
													onClick={() => {
														const invoicePaidAmount = toNumber(
															repair.invoice?.amountPaid,
															0,
														);
														if (
															!window.confirm(
																`${t("repairJobs.deleteRepairTicketConfirm")}\n${repair.ticketNumber}`,
															)
														) {
															return;
														}
														void runTask(async () => {
															await api.repairs.delete(repair.id);
															if (selectedRepairId === repair.id) {
																setSelectedRepairId(null);
																setSelectedRepair(null);
																setPage("repairs");
															}
															await Promise.all([
																loadRepairs(),
																loadInvoices(),
																loadInventory(200),
																refreshLowStock(),
																refreshBootstrap(),
															]);
														},
														repair.invoice
															? invoicePaidAmount > 0
																? t("repairJobs.repairCancelledWithRefund")
																: t("repairJobs.repairCancelledWithVoidInvoice")
															: t("repairJobs.repairDeleted"),
														);
													}}
													className="inline-flex py-1.5 items-center rounded border border-rose-900 px-2 text-[11px] bg-rose-600 text-white hover:bg-rose-500 dark:border-rose-500/30 dark:text-rose-300 dark:hover:bg-rose-500/10"
												>
													<Trash2 className="size-6" />
												</button>
											</div>
										</td>
									</tr>
								);
							})}
						</tbody>
					</table>
					{repairs.rows.length === 0 ? (
						<div className="flex h-56 flex-col items-center justify-center gap-3 border-t border-slate-100 text-center text-sm text-slate-500 dark:border-[#2a2a35] dark:text-slate-400">
							<ClipboardList className="size-10 text-slate-300 dark:text-slate-600" />
							<p>{labels.empty}</p>
							<button
								type="button"
								onClick={resetFilters}
								className="rounded border border-slate-200 px-3 py-1.5 text-xs hover:bg-slate-50 dark:border-[#2a2a35] dark:hover:bg-[#23232a]"
							>
								{labels.clear}
							</button>
						</div>
					) : null}
				</div>
				<Pager
					page={repairs.page}
					totalPages={repairs.totalPages}
					onPageChange={(nextPage) =>
						setRepairQuery((prev: any) => ({ ...prev, page: nextPage }))
					}
				/>
			</div>
		</div>
	);
}

export default memo(RepairJobsPage);
