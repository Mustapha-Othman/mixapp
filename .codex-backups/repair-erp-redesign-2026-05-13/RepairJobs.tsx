import { PlusCircle, Printer, Trash2 } from "lucide-react";
import { memo } from "react";
import { useShallow } from "zustand/react/shallow";
import { cn, RepairPrio, RepairStatus } from "../../lib/utils";
import Pager from "../components/Pager";
import StatusBadge from "../components/StatusBadge";
import { useLang } from "../hooks/useLang";
import { useAppActionsStore } from "../stores/appActionsStore";
import { useOperationsStore } from "../stores/operationsStore";
import { useRepairStore } from "../stores/repairStore";

function RepairJobsPage() {
	const { t, uiLanguage } = useLang();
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
		getDeliveryRemainingClass,
		getDeliveryRemainingLabel,
		getRepairDurationClass,
		getRepairDurationLabel,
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
			getDeliveryRemainingClass: state.actions.getDeliveryRemainingClass,
			getDeliveryRemainingLabel: state.actions.getDeliveryRemainingLabel,
			getRepairDurationClass: state.actions.getRepairDurationClass,
			getRepairDurationLabel: state.actions.getRepairDurationLabel,
		})),
	);

	if (!bootstrap) {
		return null;
	}

	const repairStatusOptions = bootstrap.enums.repairStatus;
	const repairPriorityOptions = (bootstrap.enums.repairPriority || []).filter(
		(p: string) => p === "NORMAL" || p === "URGENT",
	);
	const fromDateLabel = `${t("common.date")} (From)`;
	const toDateLabel = `${t("common.date")} (To)`;

	return (
		<div className="space-y-4 animate-page">
			<div className={cn("flex items-center gap-2")}>
				<div
					className={cn(
						"flex-1 flex order-last justify-end items-center gap-1",
					)}
				>
					<label className="flex flex-col gap-1 text-sm! text-black dark:text-white">
						<span>{t("common.status")}</span>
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
							className="rounded-md border border-[#2a2a35] bg-[#1a1a1f] px-2 py-1 text-sm!"
						>
							<option value="">{t("all.statuses")}</option>
							{repairStatusOptions.map((status: string) => (
								<option key={status} value={status}>
									{RepairStatus(status, t)}
								</option>
							))}
						</select>
					</label>
					<label className="flex flex-col gap-1 text-sm! text-black dark:text-white">
						<span>{t("r.priority")}</span>
						<select
							aria-label={t("r.priority")}
							value={repairQuery.priority}
							onChange={(event) =>
								setRepairQuery((prev: any) => ({
									...prev,
									page: 1,
									priority: event.target.value,
								}))
							}
							className="rounded-md border border-[#2a2a35] bg-[#1a1a1f] px-2 py-1 text-sm!"
						>
							<option value=""> {t("all.priorities")}</option>
							{repairPriorityOptions.map((priority: string) => (
								<option key={priority} value={priority}>
									{RepairPrio(priority, t)}
								</option>
							))}
						</select>
					</label>
					<label className="flex flex-col gap-1 text-sm! text-black dark:text-white">
						<span>{t("r.technician")}</span>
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
							className="rounded-md border border-[#2a2a35] bg-[#1a1a1f] px-2 py-1 text-sm!"
						>
							<option value="">{t("all.technicians")}</option>
							{technicians.rows.map((tech: any) => (
								<option key={tech.id} value={tech.id}>
									{tech.name}
								</option>
							))}
						</select>
					</label>
					<label className="flex flex-col gap-1 text-sm! text-black dark:text-white">
						<span>{fromDateLabel}</span>
						<input
							aria-label={fromDateLabel}
							type="date"
							value={repairQuery.from}
							onChange={(event) =>
								setRepairQuery((prev: any) => ({
									...prev,
									page: 1,
									from: event.target.value,
								}))
							}
							className="rounded-md border border-[#2a2a35] bg-[#1a1a1f] px-2 py-1 text-md!"
						/>
					</label>
					<label className="flex flex-col gap-1 text-sm! text-black dark:text-white">
						<span>{toDateLabel}</span>
						<input
							aria-label={toDateLabel}
							type="date"
							value={repairQuery.to}
							onChange={(event) =>
								setRepairQuery((prev: any) => ({
									...prev,
									page: 1,
									to: event.target.value,
								}))
							}
							className="rounded-md border border-[#2a2a35] bg-[#1a1a1f] px-2 py-1 text-md!"
						/>
					</label>
				</div>
				<div>
					<button
						type="button"
						onClick={openCreateRepairModal}
						className="rounded-lg drop-shadow-md bg-green-600 px-3 py-1.5 text-md! flex items-center justify-center font-bold text-white gap-1"
					>
						{t("new.repair")}
						<PlusCircle className="size-6 fill-white text-green-600" />
					</button>
				</div>
			</div>

			<div className="overflow-hidden rounded-xl border border-[#2a2a35] bg-[#1a1a1f]">
				<div className="max-h-[65vh] overflow-auto">
					<table className="w-full text-left text-xs">
						<thead
							className={cn(
								"bg-[#0f0f10] text-[#9ca3af] text-sm!",
								uiLanguage === "ar" ? "text-right" : "text-left",
							)}
						>
							<tr>
								<th className="px-3 py-2">
									<button
										type="button"
										onClick={() => setSort(setRepairQuery, "ticketNumber")}
									>
										{`# ${t("repair.code")}`}
									</button>
								</th>
								<th className="px-3 py-2">{t("r.customer")}</th>
								<th className="px-3 py-2">{t("r.device")}</th>
								<th className="px-3 py-2">{t("r.status")}</th>
								<th className="px-3 py-2">{t("r.priority")}</th>
								<th className="px-3 py-2">
									<button
										type="button"
										onClick={() => setSort(setRepairQuery, "receivedAt")}
									>
										{t("r.received")}
									</button>
								</th>
								<th className="px-3 py-2">{t("r.est.completion")}</th>
								<th className="px-3 py-2">{t("r.days.left")}</th>
								<th className="px-3 py-2">{t("r.in.repair")}</th>
								<th className="px-3 py-2">{t("r.technician")}</th>
								<th className="px-3 py-2">{t("r.actions")}</th>
							</tr>
						</thead>
						<tbody
							className={cn(
								"text-xl!",
								uiLanguage === "ar" ? "text-right" : "text-left",
							)}
						>
							{repairs.rows.map((repair: any) => (
								<tr
									key={repair.id}
									onClick={() => openRepairDetail(repair.id)}
									className="cursor-pointer border-t border-[#2a2a35] hover:bg-[#2a2a35]/40"
								>
									<td className="px-3 py-2 text-[#f1f1f3] text-sm">
										{repair.ticketNumber}
									</td>
									<td className="px-3 py-2 text-[#f1f1f3] text-sm whitespace-nowrap">
										{repair.customer?.name || "-"}
									</td>
									<td className="px-3 py-2 text-[#f1f1f3] text-sm">
										{repair.deviceBrand} {repair.deviceModel}
									</td>
									<td className="px-3 py-2">
										<StatusBadge
											textsize="text-sm!"
											value={RepairStatus(repair.status, t)}
										/>
									</td>
									<td className="px-3 py-2">
										<StatusBadge
											textsize="text-sm!"
											value={RepairPrio(repair.priority, t)}
										/>
									</td>
									<td className="px-3 py-2 text-[#9ca3af] text-sm whitespace-nowrap">
										{safeDateLabel(repair.receivedAt)}
									</td>
									<td className="px-3 py-2 text-[#9ca3af] text-sm whitespace-nowrap">
										{safeDateLabel(repair.estimatedCompletionDate)}
									</td>
									<td className="px-3 py-2 whitespace-nowrap text-sm">
										<span className={getDeliveryRemainingClass(repair)}>
											{getDeliveryRemainingLabel(repair)}
										</span>
									</td>
									<td className="px-3 py-2 whitespace-nowrap text-sm">
										<span className={getRepairDurationClass(repair)}>
											{getRepairDurationLabel(repair)}
										</span>
									</td>
									<td className="px-3 py-2 text-[#9ca3af]  text-sm!">
										{repair.assignedTechnician?.name || "-"}
									</td>
									<td
										className="px-3 py-2"
										onClick={(event) => event.stopPropagation()}
									>
										<div className="flex gap-1">
											<button
												type="button"
												onClick={() => openEditRepairModal(repair)}
												className="rounded border border-[#2a2a35] px-2 py-1 text-sm! bg-main text-white"
											>
												{t("r.edit")}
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
												className="rounded border border-[#2a2a35] px-2 py-1 text-sm!"
											>
												{/* {t("r.print")} */}
												<Printer className="size-5" />
											</button>
											<button
												type="button"
												onClick={() => {
													if (
														!window.confirm(
															`${t("repairJobs.deleteRepairTicketConfirm")} ${repair.ticketNumber}?`,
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
													}, t("repairJobs.repairDeleted"));
												}}
												className="rounded border border-red-900 px-2 py-1 text-sm! bg-red-600 text-white"
											>
												{/* {t("r.delete")} */}
												<Trash2 className="size-5" />
											</button>
										</div>
									</td>
								</tr>
							))}
						</tbody>
					</table>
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
