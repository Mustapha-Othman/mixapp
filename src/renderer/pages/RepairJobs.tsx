import {
	ClipboardList,
	Eye,
	FileText,
	Plus,
	Printer,
	RefreshCw,
	SmartphoneCharging,
	Tag,
	Trash2,
	User,
} from "lucide-react";
import { memo, useMemo } from "react";
import { useShallow } from "zustand/react/shallow";
import { cn, RepairStatus } from "../../lib/utils";
import type { RepairJob, RepairStatus as RepairStatusValue, Technician } from "../../types/database";
import Pager from "../components/Pager";
import { useLang } from "../hooks/useLang";
import { useAppActionsStore } from "../stores/appActionsStore";
import { useOperationsStore } from "../stores/operationsStore";
import type { RepairQueryState } from "../stores/repairStore";
import { useRepairStore } from "../stores/repairStore";
import { useUiStore } from "../stores/uiStore";

const getPaymentValues = (repair: RepairJob, toNumber: (value: unknown, fallback?: number) => number) => {
	const invoice = repair.invoice;
	const total = Math.max(0, toNumber(invoice?.total, toNumber(repair.finalCost, toNumber(repair.estimatedCost, 0))));
	const paid = Math.max(0, toNumber(invoice?.amountPaid, toNumber(repair.deposit, 0)));
	const due = Math.max(0, toNumber(invoice?.amountDue, total - paid));
	return { total, paid, due };
};

const REPAIR_STATUS_VALUES = [
	"RECEIVED",
	"DIAGNOSING",
	"WAITING_PARTS",
	"IN_REPAIR",
	"READY",
	"DELIVERED",
	"CANCELLED",
] as const satisfies readonly RepairStatusValue[];
const isRepairStatus = (value: string): value is RepairStatusValue =>
	REPAIR_STATUS_VALUES.includes(value as RepairStatusValue);

const REPAIR_STATUS_DISPLAY_PRIORITY: Record<RepairStatusValue, number> = {
	RECEIVED: 1,
	DIAGNOSING: 2,
	WAITING_PARTS: 3,
	IN_REPAIR: 4,
	READY: 5,
	DELIVERED: 6,
	CANCELLED: 8,
};

const getRepairDisplayDate = (repair: RepairJob) => {
	const value = repair.receivedAt || repair.updatedAt || repair.createdAt;
	const timestamp = new Date(value || 0).getTime();
	return Number.isFinite(timestamp) ? timestamp : 0;
};

const sortRepairsByDisplayPriority = (rows: RepairJob[]) =>
	[...rows].sort((left, right) => {
		const priorityDelta =
			(REPAIR_STATUS_DISPLAY_PRIORITY[left.status] ?? 99) - (REPAIR_STATUS_DISPLAY_PRIORITY[right.status] ?? 99);
		if (priorityDelta !== 0) {
			return priorityDelta;
		}
		const dateDelta = getRepairDisplayDate(right) - getRepairDisplayDate(left);
		if (dateDelta !== 0) {
			return dateDelta;
		}
		return right.id - left.id;
	});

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

/** Left accent stripe color per status */
const statusStripe = (status: string) => {
	switch (status) {
		case "RECEIVED":
			return "bg-sky-400 dark:bg-sky-500";
		case "DIAGNOSING":
		case "IN_REPAIR":
			return "bg-indigo-400 dark:bg-indigo-500";
		case "WAITING_PARTS":
			return "bg-amber-400 dark:bg-amber-500";
		case "READY":
			return "bg-emerald-400 dark:bg-emerald-500";
		case "DELIVERED":
			return "bg-teal-400 dark:bg-teal-500";
		case "CANCELLED":
			return "bg-rose-400 dark:bg-rose-500";
		default:
			return "bg-slate-400 dark:bg-slate-500";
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
		empty: isArabic ? "لا توجد طلبات صيانة مطابقة للفلاتر الحالية." : "No repair jobs match the current filters.",
		clear: isArabic ? "مسح الفلاتر" : "Clear filters",
		records: isArabic ? "طلب" : "records",
		received: isArabic ? "استُلم" : "Received",
		technician: isArabic ? "الفني" : "Technician",
	};

	const { bootstrap, technicians } = useOperationsStore(
		useShallow((state) => ({
			bootstrap: state.bootstrap,
			technicians: state.technicians,
		})),
	);
	const { repairQuery, setRepairQuery, repairs, selectedRepairId, setSelectedRepairId, setSelectedRepair } =
		useRepairStore(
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

	const displayedRepairRows = useMemo(() => {
		// Keep the daily work queue focused on active repairs unless the user
		// explicitly chooses a column sort from the page controls.
		return repairQuery.sortBy ? repairs.rows : sortRepairsByDisplayPriority(repairs.rows);
	}, [repairQuery.sortBy, repairs.rows]);

	if (!bootstrap) {
		return null;
	}

	const repairStatusOptions = bootstrap.enums.repairStatus;
	const quickStatusOptions = repairStatusOptions.filter((status: string) => status !== "CANCELLED");
	const getQuickStatusValue = (repair: RepairJob) => (repair.status === "CANCELLED" ? "" : repair.status);
	const resetFilters = () => {
		setTopSearch("");
		setRepairQuery((prev: RepairQueryState) => ({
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
	const cancelRepairFromTable = async (repair: RepairJob) => {
		if (!window.confirm(`${t("repairJobs.deleteRepairTicketConfirm")}\n${repair.ticketNumber}`)) {
			return;
		}
		const invoicePaidAmount = toNumber(repair.invoice?.amountPaid, 0);
		await runTask(
			async () => {
				await api.repairs.updateStatus(repair.id, "CANCELLED");
				await Promise.all([loadRepairs(), loadInvoices(), loadInventory(200), refreshLowStock(), refreshBootstrap()]);
			},
			repair.invoice
				? invoicePaidAmount > 0
					? t("repairJobs.repairCancelledWithRefund")
					: t("repairJobs.repairCancelledWithVoidInvoice")
				: t("repairJobs.repairDeleted"),
		);
	};

	return (
		<div className="app-page-fill flex min-h-0 flex-1 animate-page flex-col gap-3 text-slate-900 dark:text-slate-100" dir={isArabic ? "rtl" : "ltr"}>
			{/* ── Header ── */}
			<div className="flex flex-wrap items-center justify-between gap-2 border-slate-200 border-b pb-2 dark:border-[#2a2a35]">
				<div className="min-w-0">
					<div className="flex items-center gap-2">
						<ClipboardList className="size-5 text-main" />
						<h2 className="font-bold text-base">{t("nav.repairs")}</h2>
						<span className="rounded border border-slate-200 bg-main px-2 py-0.5 text-[11px] text-white dark:border-[#2a2a35] dark:text-slate-400">
							{repairs.total} {labels.records}
						</span>
					</div>
				</div>
				<button
					type="button"
					onClick={openCreateRepairModal}
					className="inline-flex h-8 items-center gap-1 rounded-md bg-main px-3 font-bold text-white text-xs shadow-sm hover:opacity-90"
				>
					<Plus className="size-4" />
					{t("new.repair")}
				</button>
			</div>

			{/* ── Filters ── */}
			<div className="flex flex-wrap gap-2 rounded-md border border-slate-200 bg-white p-2 text-xs shadow-sm dark:border-[#2a2a35] dark:bg-[#17171c]">
				<fieldset
					aria-label={t("common.status")}
					className="col-span-12 flex min-w-0 flex-wrap items-center gap-1 lg:col-span-4"
				>
					{["", ...repairStatusOptions].map((status: string) => {
						const isActiveStatusFilter = repairQuery.status === status;
						return (
							<button
								key={status || "all"}
								type="button"
								onClick={() =>
									setRepairQuery((prev: RepairQueryState) => ({
										...prev,
										page: 1,
										status,
									}))
								}
								className={cn(
									"h-8 max-w-full rounded border px-2 font-bold text-[11px] leading-tight transition-colors",
									isActiveStatusFilter
										? "border-main bg-main text-white"
										: "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-[#2a2a35] dark:bg-[#0f0f10] dark:text-slate-300 dark:hover:bg-[#23232a]",
								)}
								title={status ? RepairStatus(status, t) : t("all.statuses")}
							>
								{status ? RepairStatus(status, t) : t("all.statuses")}
							</button>
						);
					})}
				</fieldset>
				<select
					aria-label={t("r.technician")}
					value={repairQuery.technicianId}
					onChange={(event) =>
						setRepairQuery((prev: RepairQueryState) => ({
							...prev,
							page: 1,
							technicianId: event.target.value,
						}))
					}
					className="col-span-6 h-8 rounded border border-slate-200 bg-white px-2 text-xs lg:col-span-3 dark:border-[#2a2a35] dark:bg-[#0f0f10]"
				>
					<option value="">{t("all.technicians")}</option>
					{technicians.rows.map((tech: Technician) => (
						<option key={tech.id} value={tech.id}>
							{tech.name}
						</option>
					))}
				</select>
				<select
					aria-label={labels.payment}
					value={repairQuery.paymentState}
					onChange={(event) =>
						setRepairQuery((prev: RepairQueryState) => ({
							...prev,
							page: 1,
							paymentState: event.target.value,
						}))
					}
					className="col-span-6 h-8 rounded border border-slate-200 bg-white px-2 text-xs lg:col-span-2 dark:border-[#2a2a35] dark:bg-[#0f0f10]"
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
						setRepairQuery((prev: RepairQueryState) => ({
							...prev,
							page: 1,
							from: event.target.value,
						}))
					}
					className="col-span-6 h-8 rounded border border-slate-200 bg-white px-2 text-xs lg:col-span-1 dark:border-[#2a2a35] dark:bg-[#0f0f10]"
				/>
				<input
					aria-label="to"
					type="date"
					value={repairQuery.to}
					onChange={(event) =>
						setRepairQuery((prev: RepairQueryState) => ({
							...prev,
							page: 1,
							to: event.target.value,
						}))
					}
					className="col-span-6 h-8 rounded border border-slate-200 bg-white px-2 text-xs lg:col-span-1 dark:border-[#2a2a35] dark:bg-[#0f0f10]"
				/>
				<button
					type="button"
					onClick={resetFilters}
					className="col-span-6 inline-flex h-8 items-center justify-center gap-1 rounded border border-slate-200 px-2 text-xs hover:bg-slate-50 lg:col-span-1 dark:border-[#2a2a35] dark:hover:bg-[#23232a]"
				>
					<RefreshCw className="size-3.5" />
					{labels.clear}
				</button>
			</div>

			{/* ── Tickets table ── */}
			{repairs.rows.length === 0 ? (
				<div className="flex h-56 flex-col items-center justify-center gap-3 rounded-md border border-slate-200 bg-white text-center text-slate-500 text-sm shadow-sm dark:border-[#2a2a35] dark:bg-[#17171c] dark:text-slate-400">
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
			) : (
				<div className="app-table-panel overflow-hidden rounded-md border border-slate-200 bg-white shadow-sm dark:border-[#2a2a35] dark:bg-[#17171c]">
					<div className="app-table-scroll flex-1 overflow-auto">
						<table className="w-full min-w-[1100px] border-collapse text-start text-xs">
							<thead className="sticky top-0 z-10 border-slate-200 border-b bg-slate-50 text-slate-500 dark:border-[#2a2a35] dark:bg-[#101015] dark:text-slate-400">
								<tr>
									<th className="w-2 p-0" aria-label={t("common.status")} />
									<th className="px-3 py-2 text-start font-bold">
										<button
											type="button"
											onClick={() => setSort(setRepairQuery, "ticketNumber")}
											className="inline-flex items-center gap-1 rounded px-1 py-0.5 hover:bg-slate-100 dark:hover:bg-[#23232a]"
										>
											<Tag className="size-3.5" />
											{t("repair.code")}
										</button>
									</th>
									<th className="px-3 py-2 text-start font-bold">{labels.device}</th>
									<th className="px-3 py-2 text-start font-bold">{t("common.status")}</th>
									<th className="px-3 py-2 text-start font-bold">{labels.technician}</th>
									<th className="px-3 py-2 text-start font-bold">
										<button
											type="button"
											onClick={() => setSort(setRepairQuery, "receivedAt")}
											className="inline-flex items-center gap-1 rounded px-1 py-0.5 hover:bg-slate-100 dark:hover:bg-[#23232a]"
										>
											{t("r.received")}
										</button>
									</th>
									<th className="px-3 py-2 text-start font-bold">{labels.paidDue}</th>
									<th className="px-3 py-2 text-start font-bold">{labels.statusQuick}</th>
									<th className="px-3 py-2 text-center font-bold">{t("r.actions")}</th>
								</tr>
							</thead>
							<tbody className="divide-y divide-slate-100 dark:divide-[#2a2a35]">
								{displayedRepairRows.map((repair: RepairJob) => {
									const payment = getPaymentValues(repair, toNumber);
									return (
										<tr
											key={repair.id}
											onDoubleClick={() => openRepairDetail(repair.id)}
											className="group align-middle transition-colors hover:bg-slate-50 dark:hover:bg-[#101015]"
										>
											<td className={cn("p-0", statusStripe(repair.status))} />
											<td className="whitespace-nowrap px-3 py-2">
												<button
													type="button"
													onClick={() => openRepairDetail(repair.id)}
													className="inline-flex items-center gap-2 font-black text-main hover:underline"
												>
													<Tag className="size-4" />
													{repair.ticketNumber}
												</button>
											</td>
											<td className="min-w-[260px] px-3 py-2">
												<div className="flex min-w-0 items-start gap-2">
													<SmartphoneCharging className="mt-0.5 size-4 shrink-0 text-slate-400" />
													<div className="min-w-0">
														<p className="truncate font-black text-slate-900 text-sm dark:text-slate-100">
															{repair.deviceBrand} {repair.deviceModel}
														</p>
														<p className="mt-0.5 flex min-w-0 items-center gap-1 truncate text-slate-500 dark:text-slate-400">
															<User className="size-3.5 shrink-0" />
															<span className="truncate">{repair.customer?.name || "—"}</span>
														</p>
													</div>
												</div>
											</td>
											<td className="whitespace-nowrap px-3 py-2">
												<span
													className={cn(
														"inline-flex rounded border px-2 py-1 font-bold text-[11px]",
														statusTone(repair.status),
													)}
												>
													{RepairStatus(repair.status, t)}
												</span>
											</td>
											<td className="whitespace-nowrap px-3 py-2 text-slate-600 dark:text-slate-300">
												{repair.assignedTechnician?.name || "—"}
											</td>
											<td className="whitespace-nowrap px-3 py-2 text-slate-600 dark:text-slate-300">
												{safeDateLabel(repair.receivedAt)}
											</td>
											<td className="whitespace-nowrap px-3 py-2">
												<div className="inline-flex items-center gap-1 rounded border border-slate-100 bg-slate-50 px-2 py-1 dark:border-[#2a2a35] dark:bg-[#0f0f10]">
													<span className="font-bold text-emerald-600 dark:text-emerald-300">
														{money(payment.paid)}
													</span>
													<span className="text-slate-400">/</span>
													<span
														className={
															payment.due > 0
																? "font-bold text-rose-600 dark:text-rose-300"
																: "font-bold text-slate-400"
														}
													>
														{money(payment.due)}
													</span>
												</div>
											</td>
											<td className="whitespace-nowrap px-3 py-2">
												<select
													aria-label={labels.statusQuick}
													value={getQuickStatusValue(repair)}
													onChange={(event) => {
														const nextStatus = event.target.value;
														if (nextStatus === "CANCELLED") {
															void cancelRepairFromTable(repair);
															return;
														}
														if (!isRepairStatus(nextStatus)) {
															return;
														}
														void runTask(async () => {
															await api.repairs.updateStatus(repair.id, nextStatus);
															await Promise.all([loadRepairs(), loadInvoices(), refreshBootstrap()]);
														}, t("repairDetail.repairStatusUpdated"));
													}}
													className="h-8 rounded border border-slate-200 bg-white px-2 text-xs dark:border-[#2a2a35] dark:bg-[#0f0f10]"
												>
													{quickStatusOptions.map((status: string) => (
														<option key={status} value={status}>
															{RepairStatus(status, t)}
														</option>
													))}
												</select>
											</td>
											<td className="px-3 py-2">
												<div className="flex items-center justify-center gap-1">
													<button
														type="button"
														onClick={() => openRepairDetail(repair.id)}
														className="inline-flex size-8 items-center justify-center rounded bg-main text-white hover:bg-main/90"
														title={labels.open}
													>
														<Eye className="size-4" />
													</button>
													<button
														type="button"
														onClick={() => openEditRepairModal(repair)}
														className="inline-flex size-8 items-center justify-center rounded border border-slate-200 hover:bg-slate-50 dark:border-[#2a2a35] dark:hover:bg-[#0f0f10]"
														title={t("r.actions")}
													>
														<FileText className="size-4" />
													</button>
													<button
														type="button"
														onClick={() =>
															void runTask(
																() => api.repairs.generateTicketPdf(repair.id).then(() => undefined),
																t("repairJobs.repairTicketExported"),
															)
														}
														className="inline-flex size-8 items-center justify-center rounded border border-slate-200 hover:bg-slate-50 dark:border-[#2a2a35] dark:hover:bg-[#0f0f10]"
														title="Print"
													>
														<Printer className="size-4" />
													</button>
													<button
														type="button"
														title={labels.cancelRefund}
														onClick={() => void cancelRepairFromTable(repair)}
														className="inline-flex size-8 items-center justify-center rounded border border-rose-200 text-rose-700 hover:bg-rose-50 dark:border-rose-500/30 dark:text-rose-300 dark:hover:bg-rose-500/10"
													>
														<RefreshCw className="size-4" />
													</button>
													<button
														type="button"
														onClick={() => {
															const invoicePaidAmount = toNumber(repair.invoice?.amountPaid, 0);
															if (
																!window.confirm(`${t("repairJobs.deleteRepairTicketConfirm")}\n${repair.ticketNumber}`)
															) {
																return;
															}
															void runTask(
																async () => {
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
														className="inline-flex size-8 items-center justify-center rounded bg-rose-600 text-white hover:bg-rose-500"
														title="Delete"
													>
														<Trash2 className="size-4" />
													</button>
												</div>
											</td>
										</tr>
									);
								})}
							</tbody>
						</table>
					</div>
				</div>
			)}

			{/* ── Pagination ── */}
			<Pager
				page={repairs.page}
				totalPages={repairs.totalPages}
				onPageChange={(nextPage) =>
					setRepairQuery((prev: RepairQueryState) => ({
						...prev,
						page: nextPage,
					}))
				}
			/>
		</div>
	);
}

export default memo(RepairJobsPage);
