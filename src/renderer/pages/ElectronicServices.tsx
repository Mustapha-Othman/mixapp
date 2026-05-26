import { BanknoteArrowUp, Printer, RotateCcw, Save, Zap } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { localizeErrorMessage } from "../../lib/lang";
import type {
	ElectronicServiceCatalogItem,
	ElectronicServiceProvider,
	ElectronicServiceTransaction,
	UnoLiteSystemApi,
} from "../../types/database";
import ComboBox from "../components/ComboBox";
import { useLang } from "../hooks/useLang";
import { useUiStore } from "../stores/uiStore";

const api = window.api as UnoLiteSystemApi;

const money = (value: unknown) =>
	new Intl.NumberFormat("ar-EG", {
		style: "currency",
		currency: "EGP",
		maximumFractionDigits: 2,
	}).format(Number(value || 0));

const todayInput = () => new Date().toISOString().slice(0, 10);

const emptyTransactionForm = {
	providerId: "",
	serviceId: "",
	customerPhone: "",
	customerName: "",
	amount: "",
	serviceFee: "",
	paymentMethod: "CASH",
	referenceNumber: "",
	notes: "",
};

const emptyProviderForm = {
	id: "",
	name: "",
	type: "provider",
	openingBalance: "0",
	currentBalance: "0",
	creditLimit: "0",
	allowNegativeBalance: false,
	isActive: true,
	notes: "",
};

const emptyCatalogForm = {
	id: "",
	providerId: "",
	name: "",
	category: "",
	operationType: "",
	feeType: "fixed",
	feeValue: "0",
	tiersJson: "",
	affectsProviderBalance: true,
	providerBalanceDirection: "decrease",
	cashDirection: "increase",
	sortOrder: "0",
	isActive: true,
	notes: "",
};

type ElectronicDashboard = {
	transactionCount?: number;
	totalProfit?: number;
	netCash?: number;
	topService?: string | null;
	topProvider?: string | null;
	lowBalanceProviders?: ElectronicServiceProvider[];
};

export default function ElectronicServicesPage() {
	const { t, uiLanguage } = useLang();
	const addToast = useUiStore((state) => state.setToasts);
	const inputRef = useRef<HTMLInputElement>(null);
	const [dashboard, setDashboard] = useState<ElectronicDashboard | null>(null);
	const [providers, setProviders] = useState<ElectronicServiceProvider[]>([]);
	const [catalog, setCatalog] = useState<ElectronicServiceCatalogItem[]>([]);
	const [transactions, setTransactions] = useState<ElectronicServiceTransaction[]>([]);
	const [transactionForm, setTransactionForm] = useState(emptyTransactionForm);
	const [providerForm, setProviderForm] = useState(emptyProviderForm);
	const [catalogForm, setCatalogForm] = useState(emptyCatalogForm);
	const [filters, setFilters] = useState({
		search: "",
		providerId: "",
		serviceId: "",
		status: "",
		from: todayInput(),
		to: todayInput(),
	});
	const [isBusy, setIsBusy] = useState(false);
	const [lastTransactionId, setLastTransactionId] = useState<number | null>(null);

	const showToast = useCallback(
		(type: "success" | "error" | "info", message: string) => {
			addToast((prev) => [
				...prev,
				{ id: Date.now() + Math.random(), type, message },
			]);
		},
		[addToast],
	);

	const loadAll = useCallback(async () => {
		const [dashboardResult, providerResult, catalogResult, transactionResult] =
			await Promise.all([
				api.electronicServices.getDashboard({ from: filters.from, to: filters.to }),
				api.electronicServices.providers.getAll({ page: 1, pageSize: 500 }),
				api.electronicServices.catalog.getAll({ page: 1, pageSize: 500 }),
				api.electronicServices.transactions.getAll({
					...filters,
					page: 1,
					pageSize: 100,
				}),
			]);
		setDashboard(dashboardResult as ElectronicDashboard);
		setProviders(providerResult.rows || []);
		setCatalog(catalogResult.rows || []);
		setTransactions(transactionResult.rows || []);
	}, [filters]);

	useEffect(() => {
		void loadAll().catch((error) =>
			showToast("error", localizeErrorMessage(uiLanguage, error?.message || `${error}`)),
		);
	}, [loadAll, showToast, uiLanguage]);

	useEffect(() => {
		inputRef.current?.focus();
	}, []);

	const selectedService = useMemo(
		() => catalog.find((item) => `${item.id}` === transactionForm.serviceId) || null,
		[catalog, transactionForm.serviceId],
	);

	useEffect(() => {
		if (!transactionForm.serviceId || !transactionForm.amount) {
			return;
		}
		const timeout = window.setTimeout(async () => {
			try {
				const preview = await api.electronicServices.transactions.preview({
					serviceId: Number(transactionForm.serviceId),
					amount: Number(transactionForm.amount),
					serviceFee: transactionForm.serviceFee,
				});
				setTransactionForm((prev) => ({
					...prev,
					serviceFee: `${preview.serviceFee ?? prev.serviceFee}`,
				}));
			} catch {
				// Validation happens on submit; preview should not interrupt typing.
			}
		}, 180);
		return () => window.clearTimeout(timeout);
	}, [transactionForm.amount, transactionForm.serviceFee, transactionForm.serviceId]);

	const serviceOptions = useMemo(
		() =>
			catalog
				.filter((item) => !transactionForm.providerId || `${item.providerId}` === transactionForm.providerId)
				.map((item) => ({
					value: `${item.id}`,
					label: `${item.providerName || ""} - ${item.name}`,
					searchText: `${item.providerName || ""} ${item.name} ${item.category}`,
					disabled: !item.isActive,
				})),
		[catalog, transactionForm.providerId],
	);

	const providerOptions = useMemo(
		() =>
			providers.map((provider) => ({
				value: `${provider.id}`,
				label: provider.name,
				searchText: `${provider.name} ${provider.type}`,
				disabled: !provider.isActive,
			})),
		[providers],
	);

	const totalCollected = useMemo(() => {
		const amount = Number(transactionForm.amount || 0);
		const fee = Number(transactionForm.serviceFee || 0);
		if (selectedService?.cashDirection === "decrease") {
			return fee;
		}
		return amount + fee;
	}, [selectedService?.cashDirection, transactionForm.amount, transactionForm.serviceFee]);

	const submitTransaction = useCallback(async () => {
		setIsBusy(true);
		try {
			const created = await api.electronicServices.transactions.create({
				...transactionForm,
				serviceId: Number(transactionForm.serviceId),
				amount: Number(transactionForm.amount),
				serviceFee: Number(transactionForm.serviceFee || 0),
			});
			setLastTransactionId(created.id);
			setTransactionForm((prev) => ({
				...emptyTransactionForm,
				providerId: prev.providerId,
				serviceId: prev.serviceId,
				paymentMethod: prev.paymentMethod,
			}));
			await loadAll();
			showToast("success", t("electronicServices.transactionCreated"));
			inputRef.current?.focus();
		} catch (error) {
			showToast("error", localizeErrorMessage(uiLanguage, error instanceof Error ? error.message : `${error}`));
		} finally {
			setIsBusy(false);
		}
	}, [loadAll, showToast, t, transactionForm, uiLanguage]);

	const printLast = useCallback(async () => {
		if (!lastTransactionId) {
			return;
		}
		await api.electronicServices.transactions.print(lastTransactionId, uiLanguage);
	}, [lastTransactionId, uiLanguage]);

	const saveProvider = useCallback(async () => {
		try {
			if (providerForm.id) {
				const { id: _id, ...payload } = providerForm;
				await api.electronicServices.providers.update(Number(providerForm.id), payload);
			} else {
				const { id: _id, ...payload } = providerForm;
				await api.electronicServices.providers.create(payload);
			}
			setProviderForm(emptyProviderForm);
			await loadAll();
			showToast("success", t("electronicServices.providerSaved"));
		} catch (error) {
			showToast("error", localizeErrorMessage(uiLanguage, error instanceof Error ? error.message : `${error}`));
		}
	}, [loadAll, providerForm, showToast, t, uiLanguage]);

	const saveCatalog = useCallback(async () => {
		try {
			const payload = {
				name: catalogForm.name,
				category: catalogForm.category,
				operationType: catalogForm.operationType,
				providerId: Number(catalogForm.providerId),
				feeType: catalogForm.feeType,
				feeValue: Number(catalogForm.feeValue || 0),
				tiersJson: catalogForm.tiersJson,
				affectsProviderBalance: catalogForm.affectsProviderBalance,
				providerBalanceDirection: catalogForm.providerBalanceDirection,
				cashDirection: catalogForm.cashDirection,
				sortOrder: Number(catalogForm.sortOrder || 0),
				isActive: catalogForm.isActive,
				notes: catalogForm.notes,
			};
			if (catalogForm.id) {
				await api.electronicServices.catalog.update(Number(catalogForm.id), payload);
			} else {
				await api.electronicServices.catalog.create(payload);
			}
			setCatalogForm(emptyCatalogForm);
			await loadAll();
			showToast("success", t("electronicServices.serviceSaved"));
		} catch (error) {
			showToast("error", localizeErrorMessage(uiLanguage, error instanceof Error ? error.message : `${error}`));
		}
	}, [catalogForm, loadAll, showToast, t, uiLanguage]);

	const createSettlement = useCallback(
		async (providerId: number, type: string) => {
			const amountText = window.prompt(t("common.amount"));
			if (!amountText) {
				return;
			}
			try {
				await api.electronicServices.settlements.create({
					providerId,
					type,
					amount: Number(amountText),
				});
				await loadAll();
				showToast("success", t("electronicServices.settlementSaved"));
			} catch (error) {
				showToast("error", localizeErrorMessage(uiLanguage, error instanceof Error ? error.message : `${error}`));
			}
		},
		[loadAll, showToast, t, uiLanguage],
	);

	const reverseTransaction = useCallback(
		async (transactionId: number) => {
			const reason = window.prompt(t("electronicServices.reverseReason"));
			if (!reason) {
				return;
			}
			try {
				await api.electronicServices.transactions.reverse(transactionId, { reason });
				await loadAll();
				showToast("success", t("electronicServices.reversed"));
			} catch (error) {
				showToast("error", localizeErrorMessage(uiLanguage, error instanceof Error ? error.message : `${error}`));
			}
		},
		[loadAll, showToast, t, uiLanguage],
	);

	useEffect(() => {
		const handler = (event: KeyboardEvent) => {
			if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "e") {
				event.preventDefault();
				inputRef.current?.focus();
			}
			if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "p") {
				event.preventDefault();
				void printLast();
			}
			if (event.key === "F2") {
				event.preventDefault();
				const service = catalog.find((item) => item.category.includes("شحن") || item.name.toLowerCase().includes("recharge"));
				if (service) {
					setTransactionForm((prev) => ({ ...prev, providerId: `${service.providerId}`, serviceId: `${service.id}` }));
				}
			}
			if (event.key === "F3") {
				event.preventDefault();
				const service = catalog.find((item) => item.category.includes("فاتورة") || item.name.toLowerCase().includes("bill"));
				if (service) {
					setTransactionForm((prev) => ({ ...prev, providerId: `${service.providerId}`, serviceId: `${service.id}` }));
				}
			}
			if (event.key === "F4") {
				event.preventDefault();
				const service = catalog.find((item) => item.category.includes("محفظ") || item.name.toLowerCase().includes("cash"));
				if (service) {
					setTransactionForm((prev) => ({ ...prev, providerId: `${service.providerId}`, serviceId: `${service.id}` }));
				}
			}
		};
		window.addEventListener("keydown", handler);
		return () => window.removeEventListener("keydown", handler);
	}, [catalog, printLast]);

	return (
		<div className="space-y-3 text-slate-900 dark:text-slate-100">
			<div className="grid gap-2 md:grid-cols-3 xl:grid-cols-6">
				{[
					[t("electronicServices.todayTransactions"), dashboard?.transactionCount ?? 0],
					[t("electronicServices.todayProfit"), money(dashboard?.totalProfit)],
					[t("electronicServices.netCash"), money(dashboard?.netCash)],
					[t("electronicServices.topService"), dashboard?.topService || t("electronicServices.none")],
					[t("electronicServices.topProvider"), dashboard?.topProvider || t("electronicServices.none")],
					[t("electronicServices.lowBalanceAlert"), dashboard?.lowBalanceProviders?.length ?? 0],
				].map(([label, value]) => (
					<div key={label} className="rounded-md border border-slate-200 bg-white px-3 py-2 shadow-sm dark:border-slate-700 dark:bg-slate-900">
						<div className="text-xs text-slate-500 dark:text-slate-400">{label}</div>
						<div className="mt-1 truncate text-lg font-bold">{value}</div>
					</div>
				))}
			</div>

			<div className="grid gap-3 xl:grid-cols-[1.1fr_1.3fr]">
				<section className="rounded-md border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-700 dark:bg-slate-900">
					<div className="mb-2 flex items-center justify-between">
						<h2 className="text-base font-bold">{t("electronicServices.newTransaction")}</h2>
						<Zap className="h-5 w-5 text-amber-500" />
					</div>
					<div className="grid gap-2 md:grid-cols-2">
						<ComboBox
							label={t("electronicServices.provider")}
							value={transactionForm.providerId}
							onChange={(value) => setTransactionForm((prev) => ({ ...prev, providerId: value, serviceId: "" }))}
							options={providerOptions}
							allowCustomValue={false}
						/>
						<ComboBox
							label={t("electronicServices.service")}
							value={transactionForm.serviceId}
							onChange={(value) => {
								const service = catalog.find((item) => `${item.id}` === value);
								setTransactionForm((prev) => ({ ...prev, serviceId: value, providerId: service ? `${service.providerId}` : prev.providerId }));
							}}
							options={serviceOptions}
							allowCustomValue={false}
						/>
						<label className="text-xs font-semibold">
							{t("electronicServices.customerPhone")}
							<input ref={inputRef} className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-950" value={transactionForm.customerPhone} onChange={(event) => setTransactionForm((prev) => ({ ...prev, customerPhone: event.target.value }))} />
						</label>
						<label className="text-xs font-semibold">
							{t("electronicServices.amount")}
							<input type="number" className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-950" value={transactionForm.amount} onChange={(event) => setTransactionForm((prev) => ({ ...prev, amount: event.target.value }))} />
						</label>
						<label className="text-xs font-semibold">
							{t("electronicServices.serviceFee")}
							<input type="number" className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-950" value={transactionForm.serviceFee} readOnly={selectedService?.feeType !== "manual"} onChange={(event) => setTransactionForm((prev) => ({ ...prev, serviceFee: event.target.value }))} />
						</label>
						<div className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm dark:border-emerald-900 dark:bg-emerald-950/40">
							<div className="text-xs text-emerald-700 dark:text-emerald-300">{t("electronicServices.totalCollected")}</div>
							<div className="font-bold">{money(totalCollected)}</div>
						</div>
						<label className="text-xs font-semibold">
							{t("electronicServices.paymentMethod")}
							<select className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-950" value={transactionForm.paymentMethod} onChange={(event) => setTransactionForm((prev) => ({ ...prev, paymentMethod: event.target.value }))}>
								<option value="CASH">Cash</option>
								<option value="CARD">Card</option>
								<option value="TRANSFER">Transfer</option>
								<option value="OTHER">Other</option>
							</select>
						</label>
						<label className="text-xs font-semibold">
							{t("electronicServices.referenceNumber")}
							<input className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-950" value={transactionForm.referenceNumber} onChange={(event) => setTransactionForm((prev) => ({ ...prev, referenceNumber: event.target.value }))} />
						</label>
					</div>
					<div className="mt-3 flex gap-2">
						<button type="button" disabled={isBusy} onClick={submitTransaction} className="inline-flex items-center gap-2 rounded-md bg-blue-600 px-3 py-2 text-sm font-bold text-white disabled:opacity-50">
							<BanknoteArrowUp className="h-4 w-4" /> {t("electronicServices.execute")}
						</button>
						<button type="button" disabled={!lastTransactionId} onClick={printLast} className="inline-flex items-center gap-2 rounded-md border border-slate-300 px-3 py-2 text-sm font-bold dark:border-slate-700">
							<Printer className="h-4 w-4" /> {t("electronicServices.printReceipt")}
						</button>
					</div>
				</section>

				<section className="rounded-md border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-700 dark:bg-slate-900">
					<h2 className="mb-2 text-base font-bold">{t("electronicServices.transactions")}</h2>
					<div className="mb-2 grid gap-2 md:grid-cols-5">
						<input className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-950" placeholder={t("common.search")} value={filters.search} onChange={(event) => setFilters((prev) => ({ ...prev, search: event.target.value }))} />
						<select className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-950" value={filters.providerId} onChange={(event) => setFilters((prev) => ({ ...prev, providerId: event.target.value }))}>
							<option value="">{t("electronicServices.provider")}</option>
							{providers.map((provider) => <option key={provider.id} value={provider.id}>{provider.name}</option>)}
						</select>
						<select className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-950" value={filters.status} onChange={(event) => setFilters((prev) => ({ ...prev, status: event.target.value }))}>
							<option value="">{t("common.status")}</option>
							<option value="completed">completed</option>
							<option value="reversed">reversed</option>
							<option value="cancelled">cancelled</option>
						</select>
						<input type="date" className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-950" value={filters.from} onChange={(event) => setFilters((prev) => ({ ...prev, from: event.target.value }))} />
						<input type="date" className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-950" value={filters.to} onChange={(event) => setFilters((prev) => ({ ...prev, to: event.target.value }))} />
					</div>
					<div className="max-h-[360px] overflow-auto rounded-md border border-slate-200 dark:border-slate-700">
						<table className="w-full text-sm">
							<thead className="sticky top-0 bg-slate-100 text-xs dark:bg-slate-800">
								<tr>
									<th className="p-2 text-start">{t("electronicServices.provider")}</th>
									<th className="p-2 text-start">{t("electronicServices.service")}</th>
									<th className="p-2 text-end">{t("electronicServices.amount")}</th>
									<th className="p-2 text-end">{t("electronicServices.serviceFee")}</th>
									<th className="p-2 text-end">{t("electronicServices.profit")}</th>
									<th className="p-2 text-start">{t("electronicServices.referenceNumber")}</th>
									<th className="p-2 text-start">{t("common.status")}</th>
									<th className="p-2 text-end">{t("common.actions")}</th>
								</tr>
							</thead>
							<tbody>
								{transactions.map((transaction) => (
									<tr key={transaction.id} className="border-t border-slate-100 dark:border-slate-800">
										<td className="p-2">{transaction.providerName}</td>
										<td className="p-2">{transaction.serviceName}</td>
										<td className="p-2 text-end">{money(transaction.amount)}</td>
										<td className="p-2 text-end">{money(transaction.serviceFee)}</td>
										<td className="p-2 text-end">{money(transaction.profitAmount)}</td>
										<td className="p-2">{transaction.referenceNumber || "-"}</td>
										<td className="p-2">{transaction.status}</td>
										<td className="p-2 text-end">
											<button type="button" className="rounded-md border border-slate-300 p-1 disabled:opacity-40 dark:border-slate-700" disabled={transaction.status !== "completed"} onClick={() => reverseTransaction(transaction.id)}>
												<RotateCcw className="h-4 w-4" />
											</button>
										</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>
				</section>
			</div>

			<div className="grid gap-3 xl:grid-cols-3">
				<section className="rounded-md border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-700 dark:bg-slate-900">
					<h2 className="mb-2 text-base font-bold">{t("electronicServices.providerBalances")}</h2>
					<div className="space-y-2">
						{providers.map((provider) => {
							const available = Number(provider.currentBalance || 0) + Number(provider.creditLimit || 0);
							const status = Number(provider.currentBalance || 0) < 0 ? t("electronicServices.negative") : available <= Number(provider.creditLimit || 0) ? t("electronicServices.low") : t("electronicServices.good");
							return (
								<div key={provider.id} className="rounded-md border border-slate-200 p-2 text-sm dark:border-slate-700">
									<div className="flex items-center justify-between gap-2">
										<strong>{provider.name}</strong>
										<span>{status}</span>
									</div>
									<div className="mt-1 grid grid-cols-3 gap-1 text-xs text-slate-600 dark:text-slate-300">
										<span>{money(provider.currentBalance)}</span>
										<span>{money(provider.creditLimit)}</span>
										<span>{money(available)}</span>
									</div>
									<div className="mt-2 flex gap-1">
										<button type="button" className="rounded-md border px-2 py-1 text-xs dark:border-slate-700" onClick={() => createSettlement(provider.id, "recharge_balance")}>{t("electronicServices.addBalance")}</button>
										<button type="button" className="rounded-md border px-2 py-1 text-xs dark:border-slate-700" onClick={() => createSettlement(provider.id, "credit_payment")}>{t("electronicServices.payDebt")}</button>
									</div>
								</div>
							);
						})}
					</div>
				</section>

				<section className="rounded-md border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-700 dark:bg-slate-900">
					<h2 className="mb-2 text-base font-bold">{t("electronicServices.providers")}</h2>
					<div className="grid gap-2">
						<input className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-950" placeholder={t("common.name")} value={providerForm.name} onChange={(event) => setProviderForm((prev) => ({ ...prev, name: event.target.value }))} />
						<select className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-950" value={providerForm.type} onChange={(event) => setProviderForm((prev) => ({ ...prev, type: event.target.value }))}>
							<option value="machine">machine</option>
							<option value="wallet">wallet</option>
							<option value="provider">provider</option>
							<option value="other">other</option>
						</select>
						<div className="grid grid-cols-3 gap-2">
							<input type="number" className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-950" placeholder={t("electronicServices.currentBalance")} value={providerForm.currentBalance} onChange={(event) => setProviderForm((prev) => ({ ...prev, currentBalance: event.target.value }))} />
							<input type="number" className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-950" placeholder={t("electronicServices.creditLimit")} value={providerForm.creditLimit} onChange={(event) => setProviderForm((prev) => ({ ...prev, creditLimit: event.target.value }))} />
							<label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={providerForm.allowNegativeBalance} onChange={(event) => setProviderForm((prev) => ({ ...prev, allowNegativeBalance: event.target.checked }))} />Negative</label>
						</div>
						<button type="button" onClick={saveProvider} className="inline-flex items-center justify-center gap-2 rounded-md bg-slate-800 px-3 py-2 text-sm font-bold text-white dark:bg-slate-100 dark:text-slate-900">
							<Save className="h-4 w-4" /> {t("common.save")}
						</button>
					</div>
				</section>

				<section className="rounded-md border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-700 dark:bg-slate-900">
					<h2 className="mb-2 text-base font-bold">{t("electronicServices.catalog")}</h2>
					<div className="grid gap-2">
						<select className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-950" value={catalogForm.providerId} onChange={(event) => setCatalogForm((prev) => ({ ...prev, providerId: event.target.value }))}>
							<option value="">{t("electronicServices.provider")}</option>
							{providers.map((provider) => <option key={provider.id} value={provider.id}>{provider.name}</option>)}
						</select>
						<div className="grid grid-cols-2 gap-2">
							<input className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-950" placeholder={t("electronicServices.service")} value={catalogForm.name} onChange={(event) => setCatalogForm((prev) => ({ ...prev, name: event.target.value }))} />
							<input className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-950" placeholder={t("common.category")} value={catalogForm.category} onChange={(event) => setCatalogForm((prev) => ({ ...prev, category: event.target.value, operationType: event.target.value }))} />
						</div>
						<div className="grid grid-cols-2 gap-2">
							<select className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-950" value={catalogForm.feeType} onChange={(event) => setCatalogForm((prev) => ({ ...prev, feeType: event.target.value }))}>
								<option value="fixed">fixed</option>
								<option value="percent">percent</option>
								<option value="tiered">tiered</option>
								<option value="manual">manual</option>
							</select>
							<input type="number" className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-950" placeholder={t("electronicServices.feeValue")} value={catalogForm.feeValue} onChange={(event) => setCatalogForm((prev) => ({ ...prev, feeValue: event.target.value }))} />
						</div>
						<textarea className="min-h-16 rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-950" placeholder={t("electronicServices.tiersJson")} value={catalogForm.tiersJson} onChange={(event) => setCatalogForm((prev) => ({ ...prev, tiersJson: event.target.value }))} />
						<div className="grid grid-cols-2 gap-2">
							<select className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-950" value={catalogForm.providerBalanceDirection} onChange={(event) => setCatalogForm((prev) => ({ ...prev, providerBalanceDirection: event.target.value }))}>
								<option value="decrease">provider decrease</option>
								<option value="increase">provider increase</option>
								<option value="none">provider none</option>
							</select>
							<select className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-950" value={catalogForm.cashDirection} onChange={(event) => setCatalogForm((prev) => ({ ...prev, cashDirection: event.target.value }))}>
								<option value="increase">cash increase</option>
								<option value="decrease">cash decrease</option>
								<option value="none">cash none</option>
							</select>
						</div>
						<button type="button" onClick={saveCatalog} className="inline-flex items-center justify-center gap-2 rounded-md bg-slate-800 px-3 py-2 text-sm font-bold text-white dark:bg-slate-100 dark:text-slate-900">
							<Save className="h-4 w-4" /> {t("common.save")}
						</button>
					</div>
				</section>
			</div>
		</div>
	);
}
