import { memo, useEffect, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { localizeErrorMessage } from "../../lib/lang";
import type { RefundListResult } from "../../types/database";
import Pager from "../components/Pager";
import { useLang } from "../hooks/useLang";
import { useAppActionsStore } from "../stores/appActionsStore";
import { useUiStore } from "../stores/uiStore";

const EMPTY_REFUND_LIST: RefundListResult = {
	rows: [],
	total: 0,
	page: 1,
	pageSize: 25,
	totalPages: 1,
	summary: {
		totalCount: 0,
		totalAmount: 0,
		saleAmount: 0,
		repairAmount: 0,
	},
};

function RefundsPage() {
	const { t, uiLanguage } = useLang();
	const topSearch = useUiStore((state) => state.topSearch);
	const [filters, setFilters] = useState({
		page: 1,
		pageSize: 25,
		sourceType: "",
		from: "",
		to: "",
		sortBy: "createdAt",
		sortOrder: "desc",
	});
	const [refunds, setRefunds] = useState<RefundListResult>(EMPTY_REFUND_LIST);
	const [isLoading, setIsLoading] = useState(false);

	const { api, runTask, money, safeDateLabel, addToast } = useAppActionsStore(
		useShallow((state) => ({
			api: state.actions.api,
			runTask: state.actions.runTask,
			money: state.actions.money,
			safeDateLabel: state.actions.safeDateLabel,
			addToast: state.actions.addToast,
		})),
	);

	useEffect(() => {
		let active = true;
		setIsLoading(true);
		void api.refunds
			.getAll({
				...filters,
				search: topSearch,
			})
			.then((result: RefundListResult) => {
				if (!active) {
					return;
				}
				setRefunds(result || EMPTY_REFUND_LIST);
			})
			.catch((error: unknown) => {
				if (!active) {
					return;
				}
				addToast(
					"error",
					error instanceof Error
						? localizeErrorMessage(uiLanguage, error.message)
						: t("validation.operationFailed"),
				);
				setRefunds(EMPTY_REFUND_LIST);
			})
			.finally(() => {
				if (!active) {
					return;
				}
				setIsLoading(false);
			});
		return () => {
			active = false;
		};
	}, [api, addToast, filters, t, topSearch]);

	return (
		<div className="space-y-4 animate-page">
			<div className="grid grid-cols-1 gap-3 md:grid-cols-3">
				<div className="rounded-xl border border-[#2a2a35] bg-[#1a1a1f] p-3">
					<p className="text-xs text-[#6b7280]">{t("refunds.totalRefunds")}</p>
					<p className="mt-1 text-lg font-semibold text-[#f1f1f3]">
						{money(refunds.summary.totalAmount)}
					</p>
					<p className="text-[11px] text-[#9ca3af]">
						{refunds.summary.totalCount} {t("refunds.records")}
					</p>
				</div>
				<div className="rounded-xl border border-[#2a2a35] bg-[#1a1a1f] p-3">
					<p className="text-xs text-[#6b7280]">{t("refunds.saleRefunds")}</p>
					<p className="mt-1 text-lg font-semibold text-[#f59e0b]">
						{money(refunds.summary.saleAmount)}
					</p>
				</div>
				<div className="rounded-xl border border-[#2a2a35] bg-[#1a1a1f] p-3">
					<p className="text-xs text-[#6b7280]">{t("refunds.repairRefunds")}</p>
					<p className="mt-1 text-lg font-semibold text-[#22c55e]">
						{money(refunds.summary.repairAmount)}
					</p>
				</div>
			</div>

			<div className="flex flex-wrap items-end gap-2">
				<label className="flex flex-col gap-1 text-[11px] text-[#9ca3af]">
					<span>{t("refunds.sourceType")}</span>
					<select
						aria-label={t("refunds.sourceType")}
						value={filters.sourceType}
						onChange={(event) =>
							setFilters((prev) => ({
								...prev,
								page: 1,
								sourceType: event.target.value,
							}))
						}
						className="rounded-md border border-[#2a2a35] bg-[#1a1a1f] px-2 py-1 text-xs"
					>
						<option value="">{t("refunds.allSources")}</option>
						<option value="SALE">{t("invoices.saleType")}</option>
						<option value="REPAIR">{t("invoices.repairType")}</option>
					</select>
				</label>
				<label className="flex flex-col gap-1 text-[11px] text-[#9ca3af]">
					<span>{`${t("common.date")} (From)`}</span>
					<input
						aria-label={`${t("common.date")} (From)`}
						type="date"
						value={filters.from}
						onChange={(event) =>
							setFilters((prev) => ({
								...prev,
								page: 1,
								from: event.target.value,
							}))
						}
						className="rounded-md border border-[#2a2a35] bg-[#1a1a1f] px-2 py-1 text-xs"
					/>
				</label>
				<label className="flex flex-col gap-1 text-[11px] text-[#9ca3af]">
					<span>{`${t("common.date")} (To)`}</span>
					<input
						aria-label={`${t("common.date")} (To)`}
						type="date"
						value={filters.to}
						onChange={(event) =>
							setFilters((prev) => ({
								...prev,
								page: 1,
								to: event.target.value,
							}))
						}
						className="rounded-md border border-[#2a2a35] bg-[#1a1a1f] px-2 py-1 text-xs"
					/>
				</label>
			</div>

			<div className="overflow-hidden rounded-xl border border-[#2a2a35] bg-[#1a1a1f]">
				<div className="max-h-[68vh] overflow-auto">
					<table className="w-full text-left text-xs">
						<thead className="bg-[#0f0f10] text-[#9ca3af]">
							<tr>
								<th className="px-3 py-2">{t("refunds.refundNumber")}</th>
								<th className="px-3 py-2">{t("common.date")}</th>
								<th className="px-3 py-2">{t("common.type")}</th>
								<th className="px-3 py-2">{t("common.amount")}</th>
								<th className="px-3 py-2">{t("refunds.invoiceNumber")}</th>
								<th className="px-3 py-2">{t("refunds.reference")}</th>
								<th className="px-3 py-2">{t("common.customer")}</th>
								<th className="px-3 py-2">{t("refunds.refundedBy")}</th>
								<th className="px-3 py-2">{t("refunds.refundReason")}</th>
								<th className="px-3 py-2">{t("common.actions")}</th>
							</tr>
						</thead>
						<tbody>
							{refunds.rows.length < 1 && !isLoading ? (
								<tr>
									<td
										className="px-3 py-4 text-center text-[#6b7280]"
										colSpan={10}
									>
										{t("refunds.noRefundsFound")}
									</td>
								</tr>
							) : null}
							{refunds.rows.map((row) => (
								<tr key={row.id} className="border-t border-[#2a2a35]">
									<td className="px-3 py-2 text-[#f1f1f3]">{row.refundNumber}</td>
									<td className="px-3 py-2 text-[#9ca3af]">
										{safeDateLabel(row.createdAt)}
									</td>
									<td className="px-3 py-2 text-[#9ca3af]">
										{row.sourceType === "REPAIR"
											? t("invoices.repairType")
											: t("invoices.saleType")}
									</td>
									<td className="px-3 py-2 text-[#f59e0b]">
										{money(row.amount)}
									</td>
									<td className="px-3 py-2 text-[#9ca3af]">
										{row.invoiceNumber || "-"}
									</td>
									<td className="px-3 py-2 text-[#9ca3af]">
										{row.ticketNumber || row.saleNumber || "-"}
									</td>
									<td className="px-3 py-2 text-[#9ca3af]">
										{row.customerName || "-"}
									</td>
									<td className="px-3 py-2 text-[#9ca3af]">
										{row.refundedByName || "-"}
									</td>
									<td className="max-w-[220px] truncate px-3 py-2 text-[#9ca3af]">
										{row.reason || "-"}
									</td>
									<td className="px-3 py-2">
										<div className="flex gap-1">
											<button
												type="button"
												onClick={() =>
													void runTask(
														() => api.refunds.print(row.id),
														t("refunds.refundReceiptPrinted"),
													)
												}
												className="rounded border border-[#2a2a35] px-2 py-1 text-[10px]"
											>
												{t("refunds.printReceipt")}
											</button>
											<button
												type="button"
												onClick={() =>
													void runTask(
														() => api.refunds.generatePdf(row.id),
														t("refunds.refundReceiptPdfGenerated"),
													)
												}
												className="rounded border border-[#2a2a35] px-2 py-1 text-[10px]"
											>
												{t("common.exportPdf")}
											</button>
										</div>
									</td>
								</tr>
							))}
						</tbody>
					</table>
				</div>
				<Pager
					page={refunds.page}
					totalPages={refunds.totalPages}
					onPageChange={(nextPage) =>
						setFilters((prev) => ({ ...prev, page: nextPage }))
					}
				/>
			</div>
		</div>
	);
}

export default memo(RefundsPage);
