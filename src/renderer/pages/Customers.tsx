import {
	ArrowDownUp,
	BadgeDollarSign,
	Copy,
	CreditCard,
	FileText,
	MessageCircle,
	Phone,
	RefreshCw,
	Search,
	Trash2,
	User,
	UserPen,
	UserPlus2,
	Wrench,
} from "lucide-react";
import { memo, useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useShallow } from "zustand/react/shallow";
import type { Customer } from "../../types/database";
import { cn } from "../../lib/utils";
import Modal from "../components/Modal";
import Pager from "../components/Pager";
import { useLang } from "../hooks/useLang";
import { useAppActionsStore } from "../stores/appActionsStore";
import { useCustomerStore } from "../stores/customerStore";
import { useOperationsStore } from "../stores/operationsStore";
import { useRepairStore } from "../stores/repairStore";
import { useUiStore } from "../stores/uiStore";

type SortField =
	| "name"
	| "createdAt"
	| "updatedAt"
	| "lastVisit"
	| "totalSpent"
	| "outstandingDebit"
	| "totalInvoices"
	| "totalRepairs";

const text = (isArabic: boolean, ar: string, en: string) => (isArabic ? ar : en);

const searchableTextForCustomer = (customer: Customer) =>
	[
		customer.id,
		customer.name,
		customer.phone,
		customer.whatsappNumber,
		customer.email,
		customer.address,
	]
		.filter(Boolean)
		.join(" ")
		.toLowerCase();

function CustomersPage() {
	const { t, uiLanguage } = useLang();
	const navigate = useNavigate();
	const isArabic = uiLanguage === "ar";
	const {
		customerQuery,
		setCustomerQuery,
		customers,
		selectedCustomerId,
		setSelectedCustomerId,
		selectedCustomer,
		setSelectedCustomer,
	} = useCustomerStore(
		useShallow((state) => ({
			customerQuery: state.customerQuery,
			setCustomerQuery: state.setCustomerQuery,
			customers: state.customers,
			selectedCustomerId: state.selectedCustomerId,
			setSelectedCustomerId: state.setSelectedCustomerId,
			selectedCustomer: state.selectedCustomer,
			setSelectedCustomer: state.setSelectedCustomer,
		})),
	);

	const {
		openCreateCustomerModal,
		setSort,
		money,
		safeDateLabel,
		openEditCustomerModal,
		openRepairDetail,
		runTask,
		api,
		addToast,
		loadCustomers,
		loadRepairs,
		loadInvoices,
		refreshBootstrap,
		isAdmin,
	} = useAppActionsStore(
		useShallow((state) => ({
			openCreateCustomerModal: state.actions.openCreateCustomerModal,
			setSort: state.actions.setSort,
			money: state.actions.money,
			safeDateLabel: state.actions.safeDateLabel,
			openEditCustomerModal: state.actions.openEditCustomerModal,
			openRepairDetail: state.actions.openRepairDetail,
			runTask: state.actions.runTask,
			api: state.actions.api,
			addToast: state.actions.addToast,
			loadCustomers: state.actions.loadCustomers,
			loadRepairs: state.actions.loadRepairs,
			loadInvoices: state.actions.loadInvoices,
			refreshBootstrap: state.actions.refreshBootstrap,
			isAdmin: state.actions.isAdmin,
		})),
	);
	const { bootstrap, setSelectedInvoiceId, setSelectedInvoice, setInvoiceQuery } =
		useOperationsStore(
			useShallow((state) => ({
				bootstrap: state.bootstrap,
				setSelectedInvoiceId: state.setSelectedInvoiceId,
				setSelectedInvoice: state.setSelectedInvoice,
				setInvoiceQuery: state.setInvoiceQuery,
			})),
		);
	const whatsAppEnabled = Boolean(bootstrap?.settings?.whatsappEnabled);

	const [localSearch, setLocalSearch] = useState(customerQuery.search || "");
	const [isBroadcastModalOpen, setIsBroadcastModalOpen] = useState(false);
	const [broadcastMessageDraft, setBroadcastMessageDraft] = useState("");
	const [broadcastOnlyOptedIn, setBroadcastOnlyOptedIn] = useState(true);
	const [isWhatsAppModalOpen, setIsWhatsAppModalOpen] = useState(false);
	const [whatsAppMessageDraft, setWhatsAppMessageDraft] = useState("");

	useEffect(() => {
		setLocalSearch(customerQuery.search || "");
	}, [customerQuery.search]);

	useEffect(() => {
		const handle = window.setTimeout(() => {
			if (localSearch === customerQuery.search) {
				return;
			}
			setCustomerQuery((prev) => ({ ...prev, page: 1, search: localSearch }));
		}, 180);
		return () => window.clearTimeout(handle);
	}, [customerQuery.search, localSearch, setCustomerQuery]);

	const rows = customers.rows;
	const filteredRows = useMemo(() => {
		const search = localSearch.trim().toLowerCase();
		if (!search) {
			return rows;
		}
		return rows.filter((customer) =>
			searchableTextForCustomer(customer).includes(search),
		);
	}, [localSearch, rows]);

	const selectedRow = useMemo(
		() => rows.find((customer) => customer.id === selectedCustomerId) || null,
		[rows, selectedCustomerId],
	);
	const detailCustomer = selectedCustomer || selectedRow;
	const customerOutstandingDebit = Math.max(
		0,
		Number(detailCustomer?.outstandingDebit || 0),
	);
	const totalPaid = Math.max(0, Number(detailCustomer?.totalSpent || 0));
	const statusLabel =
		customerOutstandingDebit > 0
			? text(isArabic, "عليه متبقي", "Has balance")
			: text(isArabic, "منتظم", "Clear");

	const sortIconLabel = (field: SortField) => {
		if (customerQuery.sortBy !== field) {
			return "";
		}
		return customerQuery.sortOrder === "asc" ? " ↑" : " ↓";
	};

	const sortBy = (field: SortField) => {
		setSort(setCustomerQuery, field);
	};

	const openInvoiceDetail = (invoiceId: number | null | undefined) => {
		if (!invoiceId) {
			return;
		}
		setSelectedInvoiceId(invoiceId);
		setSelectedInvoice(null);
		navigate("/invoices");
	};

	const viewCustomerInvoices = useCallback(() => {
		if (!detailCustomer) {
			return;
		}
		setInvoiceQuery(() => ({
			page: 1,
			pageSize: 25,
			search: "",
			invoiceNumber: "",
			customerName: detailCustomer.name || "",
			status: "",
			type: "",
			paymentMethod: "",
			dueOnly: false,
			refundedOnly: false,
			from: "",
			to: "",
			sortBy: "createdAt",
			sortOrder: "desc",
		}));
		navigate("/invoices");
	}, [detailCustomer, navigate, setInvoiceQuery]);

	const viewCustomerRepairs = useCallback(() => {
		if (!detailCustomer) {
			return;
		}
		useRepairStore.getState().setRepairQuery(() => ({
			page: 1,
			pageSize: 25,
			search: detailCustomer.name || "",
			status: "",
			priority: "",
			technicianId: "",
			paymentState: "",
			from: "",
			to: "",
			sortBy: "receivedAt",
			sortOrder: "desc",
		}));
		navigate("/repairs");
	}, [detailCustomer, navigate]);

	const viewCustomerDebts = useCallback(() => {
		if (!detailCustomer) {
			return;
		}
		const searchValue = detailCustomer.name || "";
		const ui = useUiStore.getState();
		ui.setTopSearch(searchValue);
		navigate("/debts");
	}, [detailCustomer, navigate]);

	const copyPhone = useCallback(() => {
		const phone = detailCustomer?.phone?.trim();
		if (!phone) {
			return;
		}
		void navigator.clipboard
			?.writeText(phone)
			.then(() => addToast("success", text(isArabic, "تم نسخ رقم الهاتف", "Phone copied")))
			.catch(() => addToast("error", text(isArabic, "تعذر نسخ رقم الهاتف", "Could not copy phone")));
	}, [addToast, detailCustomer?.phone, isArabic]);

	const handleDeleteCustomer = useCallback(
		(customer: Customer) => {
			if (
				!window.confirm(
					`${t("customers.deleteCustomerConfirm")} "${customer.name}"?`,
				)
			) {
				return;
			}
			void runTask(async () => {
				await api.customers.delete(customer.id);
				if (selectedCustomerId === customer.id) {
					setSelectedCustomerId(null);
					setSelectedCustomer(null);
				}
				await Promise.all([
					loadCustomers(),
					loadRepairs(),
					loadInvoices(),
					refreshBootstrap(),
				]);
			}, t("customers.customerDeleted"));
		},
		[
			api,
			loadCustomers,
			loadInvoices,
			loadRepairs,
			refreshBootstrap,
			runTask,
			selectedCustomerId,
			setSelectedCustomer,
			setSelectedCustomerId,
			t,
		],
	);

	const handleOpenBroadcastModal = () => {
		setBroadcastMessageDraft(
			"Dear customer, this is a service update from our repair center.",
		);
		setBroadcastOnlyOptedIn(true);
		setIsBroadcastModalOpen(true);
	};

	const handleSendBroadcast = () => {
		if (!broadcastMessageDraft?.trim()) {
			return;
		}
		setIsBroadcastModalOpen(false);
		void runTask(async () => {
			const result = await api.whatsapp.sendBroadcast({
				message: broadcastMessageDraft.trim(),
				onlyOptedIn: broadcastOnlyOptedIn,
			});
			if (!result || result.total < 1) {
				throw new Error("No customers matched the broadcast filters.");
			}
			if (result.sent < 1) {
				const firstFailure = result.results.find(
					(row: any) => row.status === "failed" && row.reason,
				);
				throw new Error(
					firstFailure?.reason ||
						`Broadcast failed for all ${result.total} customers.`,
				);
			}
			if (result.failed > 0) {
				addToast(
					"error",
					`Broadcast partial: ${result.sent} sent, ${result.failed} failed.`,
				);
			} else {
				addToast("success", `Broadcast sent to ${result.sent} customers.`);
			}
		});
	};

	const handleOpenWhatsAppModal = () => {
		setWhatsAppMessageDraft(
			`Hello ${detailCustomer?.name || "customer"}, this is an update from our repair center.`,
		);
		setIsWhatsAppModalOpen(true);
	};

	const handleSendWhatsApp = () => {
		if (!whatsAppMessageDraft?.trim() || !detailCustomer?.id) {
			return;
		}
		setIsWhatsAppModalOpen(false);
		void runTask(
			() =>
				api.whatsapp.sendCustomerMessage({
					customerId: detailCustomer.id,
					message: whatsAppMessageDraft.trim(),
				}),
			"WhatsApp message sent",
		);
	};

	const summaryItems = [
		{
			label: text(isArabic, "العملاء", "Customers"),
			value: customers.total,
		},
		{
			label: text(isArabic, "نتائج الصفحة", "Page results"),
			value: filteredRows.length,
		},
		{
			label: text(isArabic, "إجمالي مشتريات الصفحة", "Page purchases"),
			value: money(rows.reduce((sum, customer) => sum + Number(customer.totalSpent || 0), 0)),
		},
		{
			label: text(isArabic, "متبقي الصفحة", "Page balance"),
			value: money(
				rows.reduce(
					(sum, customer) => sum + Number(customer.outstandingDebit || 0),
					0,
				),
			),
		},
	];

	return (
		<div className="customers-workspace flex h-[calc(100vh-132px)] min-h-[620px] flex-col gap-3 text-[var(--text)]">
			<header className="rounded-lg border border-[var(--border)] bg-[var(--surface)] shadow-sm">
				<div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] px-3 py-2">
					<div className="min-w-0">
						<h1 className="text-lg font-black text-[var(--text)]">
							{t("nav.customers")}
						</h1>
						<p className="text-xs text-[var(--muted)]">
							{text(
								isArabic,
								"بحث وإدارة العملاء والربط مع الفواتير والصيانة والديون",
								"Find customers and manage linked invoices, repairs, and balances",
							)}
						</p>
					</div>
					<div className="flex flex-wrap items-center gap-2">
						{isAdmin && whatsAppEnabled ? (
							<button
								type="button"
								onClick={handleOpenBroadcastModal}
								className="inline-flex h-9 items-center gap-2 rounded-md border border-[var(--border)] px-3 text-xs! font-semibold text-[var(--text)] hover:bg-[var(--bg)]"
							>
								<MessageCircle className="size-4 text-[var(--success)]" />
								Broadcast
							</button>
						) : null}
						<button
							type="button"
							onClick={() => void loadCustomers()}
							className="inline-flex h-9 items-center gap-2 rounded-md border border-[var(--border)] px-3 text-xs! font-semibold text-[var(--text)] hover:bg-[var(--bg)]"
						>
							<RefreshCw className="size-4" />
							{text(isArabic, "تحديث", "Refresh")}
						</button>
						<button
							type="button"
							onClick={openCreateCustomerModal}
							className="inline-flex h-9 items-center gap-2 rounded-md bg-[var(--primary)] px-3 text-xs! font-bold text-white shadow-sm"
						>
							<UserPlus2 className="size-4" />
							{t("new.customer")}
						</button>
					</div>
				</div>
				<div className="grid gap-2 px-3 py-2 lg:grid-cols-[minmax(320px,1fr)_auto]">
					<label className="relative block">
						<Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-[var(--muted)]" />
						<input
							value={localSearch}
							onChange={(event) => setLocalSearch(event.target.value)}
							onKeyDown={(event) => {
								if (event.key === "Enter" && filteredRows[0]) {
									setSelectedCustomerId(filteredRows[0].id);
								}
							}}
							placeholder={text(
								isArabic,
								"بحث بالاسم، الهاتف، رقم العميل، البريد أو العنوان",
								"Search name, phone, customer ID, email, or address",
							)}
							className="h-10 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-10 text-sm! font-semibold text-[var(--text)] outline-none placeholder:text-[var(--muted)] focus:border-[var(--primary)] focus:ring-2 focus:ring-[color-mix(in_srgb,var(--primary)_20%,transparent)]"
						/>
					</label>
					<div className="grid grid-cols-2 gap-2 md:grid-cols-4">
						{summaryItems.map((item) => (
							<div
								key={item.label}
								className="min-w-32 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 py-2"
							>
								<p className="truncate text-[11px] font-bold text-[var(--muted)]">
									{item.label}
								</p>
								<p className="mt-0.5 truncate text-sm font-black text-[var(--text)]">
									{item.value}
								</p>
							</div>
						))}
					</div>
				</div>
			</header>

			<div className="grid min-h-0 flex-1 grid-cols-1 gap-3 xl:grid-cols-[minmax(0,1fr)_360px] 2xl:grid-cols-[minmax(0,1fr)_420px]">
				<section className="flex min-h-0 flex-col overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface)] shadow-sm">
					<div className="flex items-center justify-between gap-2 border-b border-[var(--border)] px-3 py-2">
						<div>
							<h2 className="text-sm font-black text-[var(--text)]">
								{text(isArabic, "جدول العملاء", "Customer table")}
							</h2>
							<p className="text-xs text-[var(--muted)]">
								{text(isArabic, "اختر صفاً لعرض التفاصيل", "Select a row to view details")}
							</p>
						</div>
						<span className="rounded-md border border-[var(--border)] px-2 py-1 text-xs font-bold text-[var(--muted)]">
							{customers.page} / {customers.totalPages}
						</span>
					</div>
					<div className="min-h-0 flex-1 overflow-auto">
						<table className="w-full min-w-[980px] table-fixed">
							<thead className="sticky top-0 z-10 border-b border-[var(--border)] bg-[color-mix(in_srgb,var(--surface)_86%,var(--bg))] text-xs text-[var(--muted)]">
								<tr className={cn(isArabic ? "text-right" : "text-left")}>
									<th className="w-[220px] px-3 py-2">
										<button
											type="button"
											onClick={() => sortBy("name")}
											className="inline-flex items-center gap-1 font-black"
										>
											{t("common.name")}
											<ArrowDownUp className="size-3" />
											{sortIconLabel("name")}
										</button>
									</th>
									<th className="w-[145px] px-3 py-2">{t("common.phone")}</th>
									<th className="w-[135px] px-3 py-2">
										<button
											type="button"
											onClick={() => sortBy("lastVisit")}
											className="inline-flex items-center gap-1 font-black"
										>
											{text(isArabic, "آخر تعامل", "Last activity")}
											<ArrowDownUp className="size-3" />
											{sortIconLabel("lastVisit")}
										</button>
									</th>
									<th className="w-[145px] px-3 py-2">
										<button
											type="button"
											onClick={() => sortBy("totalSpent")}
											className="inline-flex items-center gap-1 font-black"
										>
											{text(isArabic, "إجمالي المشتريات", "Total purchases")}
											<ArrowDownUp className="size-3" />
											{sortIconLabel("totalSpent")}
										</button>
									</th>
									<th className="w-[130px] px-3 py-2">
										<button
											type="button"
											onClick={() => sortBy("outstandingDebit")}
											className="inline-flex items-center gap-1 font-black"
										>
											{text(isArabic, "المتبقي", "Balance")}
											<ArrowDownUp className="size-3" />
											{sortIconLabel("outstandingDebit")}
										</button>
									</th>
									<th className="w-[95px] px-3 py-2">{t("customers.totalInvoices")}</th>
									<th className="w-[95px] px-3 py-2">{t("customers.totalRepairs")}</th>
									<th className="w-[105px] px-3 py-2">{text(isArabic, "الحالة", "Status")}</th>
									<th className="w-[132px] px-3 py-2">{t("common.actions")}</th>
								</tr>
							</thead>
							<tbody className={cn("divide-y divide-[var(--border)] text-sm", isArabic ? "text-right" : "text-left")}>
								{filteredRows.map((customer) => {
									const hasDebt = Number(customer.outstandingDebit || 0) > 0;
									return (
										<tr
											key={customer.id}
											tabIndex={0}
											onClick={() => setSelectedCustomerId(customer.id)}
											onKeyDown={(event) => {
												if (event.key === "Enter") {
													setSelectedCustomerId(customer.id);
												}
											}}
											className={cn(
												"cursor-pointer bg-[var(--surface)] outline-none transition hover:bg-[color-mix(in_srgb,var(--primary)_8%,var(--surface))] focus:bg-[color-mix(in_srgb,var(--primary)_10%,var(--surface))]",
												selectedCustomerId === customer.id
													? "bg-[color-mix(in_srgb,var(--primary)_14%,var(--surface))]"
													: "",
											)}
										>
											<td className="px-3 py-2">
												<div className="min-w-0">
													<p className="truncate font-black text-[var(--text)]">
														{customer.name}
													</p>
													<p className="truncate text-[11px] text-[var(--muted)]">
														#{customer.id} {customer.email ? `- ${customer.email}` : ""}
													</p>
												</div>
											</td>
											<td className="px-3 py-2">
												<span dir="ltr" className="block truncate font-bold text-[var(--text)]">
													{customer.phone || "-"}
												</span>
											</td>
											<td className="px-3 py-2 text-xs text-[var(--subtle)]">
												{safeDateLabel(customer.lastVisit)}
											</td>
											<td className="px-3 py-2 font-black text-[var(--success)]">
												{money(customer.totalSpent || 0)}
											</td>
											<td className={cn("px-3 py-2 font-black", hasDebt ? "text-[var(--danger)]" : "text-[var(--subtle)]")}>
												{money(customer.outstandingDebit || 0)}
											</td>
											<td className="px-3 py-2 text-center font-bold text-[var(--text)]">
												{customer.totalInvoices || 0}
											</td>
											<td className="px-3 py-2 text-center font-bold text-[var(--text)]">
												{customer.totalRepairs || 0}
											</td>
											<td className="px-3 py-2">
												<span
													className={cn(
														"inline-flex rounded-full px-2 py-1 text-[11px] font-black",
														hasDebt
															? "bg-[color-mix(in_srgb,var(--danger)_14%,transparent)] text-[var(--danger)]"
															: "bg-[color-mix(in_srgb,var(--success)_14%,transparent)] text-[var(--success)]",
													)}
												>
													{hasDebt
														? text(isArabic, "مديون", "Due")
														: text(isArabic, "منتظم", "Clear")}
												</span>
											</td>
											<td className="px-3 py-2">
												<div className="flex items-center gap-1">
													<button
														type="button"
														title={t("common.edit")}
														onClick={(event) => {
															event.stopPropagation();
															openEditCustomerModal(customer);
														}}
														className="inline-flex size-8 items-center justify-center rounded-md border border-[var(--border)] text-[var(--text)] hover:bg-[var(--bg)]"
													>
														<UserPen className="size-4" />
													</button>
													<button
														type="button"
														title={text(isArabic, "نسخ الهاتف", "Copy phone")}
														onClick={(event) => {
															event.stopPropagation();
															setSelectedCustomerId(customer.id);
															void navigator.clipboard?.writeText(customer.phone || "");
														}}
														className="inline-flex size-8 items-center justify-center rounded-md border border-[var(--border)] text-[var(--text)] hover:bg-[var(--bg)]"
													>
														<Copy className="size-4" />
													</button>
													<button
														type="button"
														title={t("common.delete")}
														onClick={(event) => {
															event.stopPropagation();
															handleDeleteCustomer(customer);
														}}
														className="inline-flex size-8 items-center justify-center rounded-md border border-[color-mix(in_srgb,var(--danger)_45%,var(--border))] text-[var(--danger)] hover:bg-[color-mix(in_srgb,var(--danger)_10%,var(--surface))]"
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
						{filteredRows.length < 1 ? (
							<div className="flex min-h-72 flex-col items-center justify-center gap-2 p-8 text-center text-[var(--muted)]">
								<User className="size-10" />
								<p className="text-sm font-black text-[var(--text)]">
									{localSearch.trim()
										? text(isArabic, "لا توجد نتائج مطابقة", "No matching customers")
										: text(isArabic, "لا يوجد عملاء حتى الآن", "No customers yet")}
								</p>
								<p className="max-w-md text-xs">
									{text(
										isArabic,
										"استخدم زر إضافة عميل أو غيّر كلمات البحث الحالية.",
										"Use New Customer or adjust the current search terms.",
									)}
								</p>
							</div>
						) : null}
					</div>
					<Pager
						page={customers.page}
						totalPages={customers.totalPages}
						onPageChange={(nextPage) =>
							setCustomerQuery((prev: any) => ({ ...prev, page: nextPage }))
						}
					/>
				</section>

				<aside className="flex min-h-0 flex-col overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface)] shadow-sm">
					<div className="border-b border-[var(--border)] px-3 py-2">
						<h2 className="text-sm font-black text-[var(--text)]">
							{t("customers.customerProfile")}
						</h2>
						<p className="text-xs text-[var(--muted)]">
							{text(isArabic, "البيانات المالية والتعاملات", "Financial and activity details")}
						</p>
					</div>
					{detailCustomer ? (
						<div className="min-h-0 flex-1 overflow-auto p-3">
							<div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3">
								<div className="flex items-start gap-3">
									<span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-[color-mix(in_srgb,var(--primary)_16%,transparent)] text-[var(--primary)]">
										<User className="size-6" />
									</span>
									<div className="min-w-0 flex-1">
										<p className="truncate text-lg font-black text-[var(--text)]">
											{detailCustomer.name}
										</p>
										<p dir="ltr" className="truncate text-sm font-bold text-[var(--text)]">
											{detailCustomer.phone || "-"}
										</p>
										<p className="mt-1 text-xs text-[var(--muted)]">
											#{detailCustomer.id} - {statusLabel}
										</p>
									</div>
								</div>
								<div className="mt-3 grid grid-cols-2 gap-2">
									<button
										type="button"
										onClick={() => openEditCustomerModal(detailCustomer)}
										className="inline-flex items-center justify-center gap-2 rounded-md border border-[var(--border)] px-2 py-2 text-xs! font-bold text-[var(--text)] hover:bg-[var(--surface)]"
									>
										<UserPen className="size-4" />
										{t("common.edit")}
									</button>
									<button
										type="button"
										onClick={copyPhone}
										className="inline-flex items-center justify-center gap-2 rounded-md border border-[var(--border)] px-2 py-2 text-xs! font-bold text-[var(--text)] hover:bg-[var(--surface)]"
									>
										<Copy className="size-4" />
										{text(isArabic, "نسخ الهاتف", "Copy phone")}
									</button>
									{whatsAppEnabled ? (
										<button
											type="button"
											onClick={handleOpenWhatsAppModal}
											className="inline-flex items-center justify-center gap-2 rounded-md border border-[var(--border)] px-2 py-2 text-xs! font-bold text-[var(--text)] hover:bg-[var(--surface)]"
										>
											<MessageCircle className="size-4 text-[var(--success)]" />
											WhatsApp
										</button>
									) : null}
									<button
										type="button"
										onClick={() => handleDeleteCustomer(detailCustomer)}
										className="inline-flex items-center justify-center gap-2 rounded-md border border-[color-mix(in_srgb,var(--danger)_45%,var(--border))] px-2 py-2 text-xs! font-bold text-[var(--danger)] hover:bg-[color-mix(in_srgb,var(--danger)_10%,var(--surface))]"
									>
										<Trash2 className="size-4" />
										{t("common.delete")}
									</button>
								</div>
							</div>

							<div className="mt-3 grid grid-cols-2 gap-2">
								{[
									{
										label: text(isArabic, "إجمالي المشتريات", "Total purchases"),
										value: money(detailCustomer.totalSpent || 0),
										icon: BadgeDollarSign,
										tone: "text-[var(--success)]",
									},
									{
										label: text(isArabic, "إجمالي المدفوع", "Total paid"),
										value: money(totalPaid),
										icon: CreditCard,
										tone: "text-[var(--primary)]",
									},
									{
										label: text(isArabic, "المتبقي عليه", "Outstanding"),
										value: money(customerOutstandingDebit),
										icon: CreditCard,
										tone: customerOutstandingDebit > 0 ? "text-[var(--danger)]" : "text-[var(--subtle)]",
									},
									{
										label: text(isArabic, "آخر تعامل", "Last activity"),
										value: safeDateLabel(detailCustomer.lastVisit),
										icon: FileText,
										tone: "text-[var(--subtle)]",
									},
								].map((item) => {
									const Icon = item.icon;
									return (
										<div
											key={item.label}
											className="rounded-md border border-[var(--border)] bg-[var(--bg)] p-2"
										>
											<div className="flex items-center gap-2">
												<Icon className={cn("size-4 shrink-0", item.tone)} />
												<p className="truncate text-[11px] font-bold text-[var(--muted)]">
													{item.label}
												</p>
											</div>
											<p className="mt-1 truncate text-sm font-black text-[var(--text)]">
												{item.value}
											</p>
										</div>
									);
								})}
							</div>

							<div className="mt-3 rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3">
								<div className="grid gap-2 text-xs">
									<div className="grid grid-cols-[120px_1fr] gap-2">
										<span className="text-[var(--muted)]">{t("common.email")}</span>
										<span className="min-w-0 truncate text-[var(--text)]">
											{detailCustomer.email || "-"}
										</span>
									</div>
									<div className="grid grid-cols-[120px_1fr] gap-2">
										<span className="text-[var(--muted)]">{t("customers.address")}</span>
										<span className="min-w-0 text-[var(--text)]">
											{detailCustomer.address || "-"}
										</span>
									</div>
									{whatsAppEnabled ? (
										<>
											<div className="grid grid-cols-[120px_1fr] gap-2">
												<span className="text-[var(--muted)]">WhatsApp</span>
												<span dir="ltr" className="min-w-0 truncate text-[var(--text)]">
													{detailCustomer.whatsappNumber || detailCustomer.phone || "-"}
												</span>
											</div>
											<div className="grid grid-cols-[120px_1fr] gap-2">
												<span className="text-[var(--muted)]">{text(isArabic, "تنبيهات واتساب", "WhatsApp opt-in")}</span>
												<span className="min-w-0 truncate text-[var(--text)]">
													{detailCustomer.whatsappOptIn
														? text(isArabic, "مفعل", "Opted in")
														: text(isArabic, "غير مفعل", "Opted out")}
												</span>
											</div>
										</>
									) : null}
								</div>
							</div>

							<div className="mt-3 grid grid-cols-3 gap-2">
								<button
									type="button"
									onClick={viewCustomerInvoices}
									className="rounded-md border border-[var(--border)] bg-[var(--bg)] p-2 text-center text-xs! font-bold text-[var(--text)] hover:border-[var(--primary)]"
								>
									<FileText className="mx-auto mb-1 size-4 text-[var(--primary)]" />
									{detailCustomer.totalInvoices || 0}
									<span className="block text-[10px] text-[var(--muted)]">
										{text(isArabic, "فواتير", "Invoices")}
									</span>
								</button>
								<button
									type="button"
									onClick={viewCustomerRepairs}
									className="rounded-md border border-[var(--border)] bg-[var(--bg)] p-2 text-center text-xs! font-bold text-[var(--text)] hover:border-[var(--primary)]"
								>
									<Wrench className="mx-auto mb-1 size-4 text-[var(--warning)]" />
									{detailCustomer.totalRepairs || detailCustomer.repairs?.length || 0}
									<span className="block text-[10px] text-[var(--muted)]">
										{text(isArabic, "صيانات", "Repairs")}
									</span>
								</button>
								<button
									type="button"
									onClick={viewCustomerDebts}
									className="rounded-md border border-[var(--border)] bg-[var(--bg)] p-2 text-center text-xs! font-bold text-[var(--text)] hover:border-[var(--primary)]"
								>
									<CreditCard className="mx-auto mb-1 size-4 text-[var(--danger)]" />
									{money(customerOutstandingDebit)}
									<span className="block text-[10px] text-[var(--muted)]">
										{text(isArabic, "ديون", "Debts")}
									</span>
								</button>
							</div>

							<div className="mt-3">
								<p className="mb-2 text-xs font-black text-[var(--muted)]">
									{t("customers.repairHistory")}
								</p>
								<div className="max-h-36 space-y-1 overflow-auto">
									{detailCustomer.repairs?.length ? (
										detailCustomer.repairs.map((repair: any) => (
											<div
												key={repair.id}
												className="rounded-md border border-[var(--border)] bg-[var(--bg)] p-2"
											>
												<div className="flex items-center justify-between gap-2">
													<p className="min-w-0 truncate text-xs font-bold text-[var(--text)]">
														{repair.ticketNumber} - {repair.status}
													</p>
													<button
														type="button"
														onClick={() => openRepairDetail(repair.id)}
														className="shrink-0 rounded border border-[var(--border)] px-2 py-1 text-[10px]! font-bold text-[var(--text)]"
													>
														{t("customers.openRepairJob")}
													</button>
												</div>
												{repair.invoice?.id ? (
													<button
														type="button"
														onClick={() => openInvoiceDetail(repair.invoice.id)}
														className="mt-1 text-[10px]! font-bold text-[var(--primary)]"
													>
														{repair.invoice.invoiceNumber || t("customers.openInvoice")}
													</button>
												) : null}
											</div>
										))
									) : (
										<p className="rounded-md border border-dashed border-[var(--border)] p-3 text-center text-xs text-[var(--muted)]">
											{text(isArabic, "لا توجد طلبات صيانة مرتبطة", "No linked repair jobs")}
										</p>
									)}
								</div>
							</div>

							<div className="mt-3">
								<p className="mb-2 text-xs font-black text-[var(--muted)]">
									{t("customers.purchaseHistory")}
								</p>
								<div className="max-h-36 space-y-1 overflow-auto">
									{detailCustomer.sales?.length ? (
										detailCustomer.sales.map((sale: any) => (
											<div
												key={sale.id}
												className="rounded-md border border-[var(--border)] bg-[var(--bg)] p-2"
											>
												<div className="flex items-center justify-between gap-2">
													<p className="min-w-0 truncate text-xs font-bold text-[var(--text)]">
														{sale.saleNumber} - {money(sale.finalAmount)}
													</p>
													{sale.invoice?.id ? (
														<button
															type="button"
															onClick={() => openInvoiceDetail(sale.invoice.id)}
															className="shrink-0 rounded border border-[var(--border)] px-2 py-1 text-[10px]! font-bold text-[var(--text)]"
														>
															{t("customers.openInvoice")}
														</button>
													) : null}
												</div>
											</div>
										))
									) : (
										<p className="rounded-md border border-dashed border-[var(--border)] p-3 text-center text-xs text-[var(--muted)]">
											{text(isArabic, "لا توجد مشتريات مرتبطة", "No linked purchases")}
										</p>
									)}
								</div>
							</div>

						</div>
					) : (
						<div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 p-8 text-center text-[var(--muted)]">
							<Phone className="size-10" />
							<p className="text-sm font-black text-[var(--text)]">
								{t("customers.selectCustomerRow")}
							</p>
							<p className="text-xs">
								{text(
									isArabic,
									"استخدم البحث أو اختر عميلاً من الجدول لعرض التفاصيل.",
									"Use search or select a customer from the table to show details.",
								)}
							</p>
						</div>
					)}
				</aside>
			</div>

			<Modal
				title="Broadcast WhatsApp message"
				open={isBroadcastModalOpen}
				onClose={() => setIsBroadcastModalOpen(false)}
			>
				<div className="space-y-3">
					<label className="space-y-1">
						<span className="text-[11px] text-[var(--muted)]">Message</span>
						<textarea
							value={broadcastMessageDraft}
							onChange={(event) => setBroadcastMessageDraft(event.target.value)}
							className="h-32 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
							placeholder="Enter broadcast message"
						/>
					</label>
					<label className="flex items-center gap-2">
						<input
							type="checkbox"
							checked={broadcastOnlyOptedIn}
							onChange={(event) =>
								setBroadcastOnlyOptedIn(event.target.checked)
							}
							className="rounded border-[var(--border)] bg-[var(--bg)]"
						/>
						<span className="text-sm text-[var(--muted)]">
							Send only to opted-in customers
						</span>
					</label>
					<div className="flex justify-end gap-2">
						<button
							type="button"
							onClick={() => setIsBroadcastModalOpen(false)}
							className="rounded-md border border-[var(--border)] px-3 py-1.5 text-xs"
						>
							{t("common.cancel")}
						</button>
						<button
							type="button"
							onClick={handleSendBroadcast}
							disabled={!broadcastMessageDraft.trim()}
							className="rounded-md bg-[var(--primary)] px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50"
						>
							Send
						</button>
					</div>
				</div>
			</Modal>

			<Modal
				title="WhatsApp message"
				open={isWhatsAppModalOpen}
				onClose={() => setIsWhatsAppModalOpen(false)}
			>
				<div className="space-y-3">
					<label className="space-y-1">
						<span className="text-[11px] text-[var(--muted)]">Message</span>
						<textarea
							value={whatsAppMessageDraft}
							onChange={(event) => setWhatsAppMessageDraft(event.target.value)}
							className="h-32 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
							placeholder="Enter WhatsApp message"
						/>
					</label>
					<div className="flex justify-end gap-2">
						<button
							type="button"
							onClick={() => setIsWhatsAppModalOpen(false)}
							className="rounded-md border border-[var(--border)] px-3 py-1.5 text-xs"
						>
							{t("common.cancel")}
						</button>
						<button
							type="button"
							onClick={handleSendWhatsApp}
							disabled={!whatsAppMessageDraft.trim()}
							className="rounded-md bg-[var(--success)] px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50"
						>
							Send
						</button>
					</div>
				</div>
			</Modal>
		</div>
	);
}

export default memo(CustomersPage);
