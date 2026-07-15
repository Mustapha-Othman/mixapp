import {
	AlertTriangle,
	ArrowUpRight,
	BanknoteArrowUp,
	CheckCircle2,
	CircleHelp,
	CreditCard,
	FileText,
	Plus,
	Printer,
	RotateCcw,
	Save,
	Settings2,
	WalletCards,
	Zap,
} from "lucide-react";
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { localizeErrorMessage } from "../../lib/lang";
import type {
	ElectronicServiceCatalogItem,
	ElectronicServiceProvider,
	ElectronicServiceTransaction,
	UnoLiteSystemApi,
} from "../../types/database";
import ComboBox from "../components/ComboBox";
import Modal from "../components/Modal";
import { useLang } from "../hooks/useLang";
import { useAuthStore } from "../stores/authStore";
import { useUiStore } from "../stores/uiStore";

const api = window.api as UnoLiteSystemApi;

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

type TierRow = {
	id: string;
	min: string;
	max: string;
	fee: string;
};

type ElectronicDashboard = {
	transactionCount?: number;
	totalProfit?: number;
	netCash?: number;
	topService?: string | null;
	topProvider?: string | null;
	lowBalanceProviders?: ElectronicServiceProvider[];
};

type ElectronicPreview = {
	serviceFee?: number;
	totalCollected?: number;
	cashAmount?: number;
	providerDelta?: number;
	profitAmount?: number;
};

type ModalName = "provider" | "service" | "settlement" | "reverse" | null;

const panelClass = "rounded-md border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900";
const inputClass =
	"mt-1 w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100";
const buttonGhostClass =
	"inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-900";

const createTierRow = (overrides: Partial<TierRow> = {}): TierRow => ({
	id: `${Date.now()}-${Math.random()}`,
	min: "",
	max: "",
	fee: "",
	...overrides,
});

const parseTierRows = (tiersJson?: string | null): TierRow[] => {
	if (!tiersJson) return [createTierRow({ min: "1" })];
	try {
		const parsed = JSON.parse(tiersJson);
		if (!Array.isArray(parsed) || parsed.length === 0) {
			return [createTierRow({ min: "1" })];
		}
		return parsed.map((tier) =>
			createTierRow({
				min: `${tier?.min ?? ""}`,
				max: `${tier?.max ?? ""}`,
				fee: `${tier?.fee ?? ""}`,
			}),
		);
	} catch {
		return [createTierRow({ min: "1" })];
	}
};

const stringifyTierRows = (rows: TierRow[]) =>
	JSON.stringify(
		rows
			.map((row) => ({
				min: Number(row.min || 0),
				max: row.max === "" ? null : Number(row.max),
				fee: Number(row.fee || 0),
			}))
			.filter((row) => row.min > 0 && row.fee >= 0 && (row.max === null || row.max >= row.min)),
	);

const serviceProviderLabel = (service: ElectronicServiceCatalogItem) =>
	service.providerName ? `${service.name} (${service.providerName})` : service.name;

export default function ElectronicServicesPage() {
	const { t, uiLanguage } = useLang();
	const isCashier = useAuthStore((state) => state.authSession.user?.role === "CASHIER");
	const addToast = useUiStore((state) => state.setToasts);
	const inputRef = useRef<HTMLInputElement>(null);
	const [dashboard, setDashboard] = useState<ElectronicDashboard | null>(null);
	const [providers, setProviders] = useState<ElectronicServiceProvider[]>([]);
	const [catalog, setCatalog] = useState<ElectronicServiceCatalogItem[]>([]);
	const [transactions, setTransactions] = useState<ElectronicServiceTransaction[]>([]);
	const [transactionForm, setTransactionForm] = useState(emptyTransactionForm);
	const [providerForm, setProviderForm] = useState(emptyProviderForm);
	const [catalogForm, setCatalogForm] = useState(emptyCatalogForm);
	const [catalogOriginalProviderId, setCatalogOriginalProviderId] = useState("");
	const [catalogProviderIds, setCatalogProviderIds] = useState<string[]>([]);
	const [tierRows, setTierRows] = useState<TierRow[]>(() => parseTierRows(""));
	const [preview, setPreview] = useState<ElectronicPreview | null>(null);
	const [activeModal, setActiveModal] = useState<ModalName>(null);
	const [settlementForm, setSettlementForm] = useState({
		providerId: "",
		type: "recharge_balance",
		amount: "",
		referenceNumber: "",
		notes: "",
	});
	const [reverseForm, setReverseForm] = useState({ transactionId: "", reason: "" });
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

	const formatMoney = useCallback(
		(value: unknown) =>
			new Intl.NumberFormat(uiLanguage === "ar" ? "en-EG" : "en-US", {
				// style: "currency",
				// currency: "EGP",
				// maximumFractionDigits: 2,
				style: "currency",
				currency: "EGP",
				currencyDisplay: "symbol",
				minimumFractionDigits: 0,
				maximumFractionDigits: 2,
				useGrouping: true,
				notation: "standard",
				compactDisplay: "short",
				numberingSystem: "latn",
			}).format(Number(value || 0)),
		[uiLanguage],
	);

	const showToast = useCallback(
		(type: "success" | "error" | "info", message: string) => {
			addToast((prev) => [...prev, { id: Date.now() + Math.random(), type, message }]);
		},
		[addToast],
	);

	const loadAll = useCallback(async () => {
		const [dashboardResult, providerResult, catalogResult, transactionResult] = await Promise.all([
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
		void loadAll().catch((error) => showToast("error", localizeErrorMessage(uiLanguage, error?.message || `${error}`)));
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
			setPreview(null);
			return;
		}
		const timeout = window.setTimeout(async () => {
			try {
				const nextPreview = (await api.electronicServices.transactions.preview({
					serviceId: Number(transactionForm.serviceId),
					amount: Number(transactionForm.amount),
					serviceFee: transactionForm.serviceFee,
				})) as ElectronicPreview;
				setPreview(nextPreview);
				if (selectedService?.feeType !== "manual") {
					setTransactionForm((prev) =>
						`${nextPreview.serviceFee ?? ""}` === `${prev.serviceFee ?? ""}`
							? prev
							: { ...prev, serviceFee: `${nextPreview.serviceFee ?? prev.serviceFee}` },
					);
				}
			} catch {
				setPreview(null);
			}
		}, 180);
		return () => window.clearTimeout(timeout);
	}, [selectedService?.feeType, transactionForm.amount, transactionForm.serviceFee, transactionForm.serviceId]);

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

	const serviceOptions = useMemo(
		() =>
			catalog
				.filter((item) => !transactionForm.providerId || `${item.providerId}` === transactionForm.providerId)
				.map((item) => ({
					value: `${item.id}`,
					label: serviceProviderLabel(item),
					searchText: `${item.providerName || ""} ${item.name} ${item.category}`,
					disabled: !item.isActive,
				})),
		[catalog, transactionForm.providerId],
	);

	const totalCollected = Number(preview?.totalCollected ?? 0);
	const cashAmount = Number(preview?.cashAmount ?? 0);
	const providerDelta = Number(preview?.providerDelta ?? 0);
	const profitAmount = Number(preview?.profitAmount ?? (transactionForm.serviceFee || 0));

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
			setPreview(null);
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
		if (!lastTransactionId) return;
		await api.electronicServices.transactions.print(lastTransactionId, uiLanguage);
	}, [lastTransactionId, uiLanguage]);

	const openProviderModal = useCallback((provider?: ElectronicServiceProvider) => {
		setProviderForm(
			provider
				? {
						id: `${provider.id}`,
						name: provider.name,
						type: provider.type || "provider",
						openingBalance: `${provider.openingBalance ?? 0}`,
						currentBalance: `${provider.currentBalance ?? 0}`,
						creditLimit: `${provider.creditLimit ?? 0}`,
						allowNegativeBalance: Boolean(provider.allowNegativeBalance),
						isActive: Boolean(provider.isActive),
						notes: provider.notes || "",
					}
				: emptyProviderForm,
		);
		setActiveModal("provider");
	}, []);

	const openCatalogModal = useCallback(
		(service?: ElectronicServiceCatalogItem) => {
			const nextTiersJson = service?.tiersJson || "";
			const nextProviderIds = service
				? [`${service.providerId}`]
				: [transactionForm.providerId || providers[0]?.id?.toString() || ""].filter(Boolean);
			setCatalogForm(
				service
					? {
							id: `${service.id}`,
							providerId: `${service.providerId}`,
							name: service.name,
							category: service.category || "",
							operationType: service.operationType || service.category || "",
							feeType: service.feeType || "fixed",
							feeValue: `${service.feeValue ?? 0}`,
							tiersJson: nextTiersJson,
							affectsProviderBalance: Boolean(service.affectsProviderBalance),
							providerBalanceDirection: service.providerBalanceDirection || "decrease",
							cashDirection: service.cashDirection || "increase",
							sortOrder: `${service.sortOrder ?? 0}`,
							isActive: Boolean(service.isActive),
							notes: service.notes || "",
						}
					: {
							...emptyCatalogForm,
							providerId: nextProviderIds[0] || "",
						},
			);
			setCatalogOriginalProviderId(service ? `${service.providerId}` : "");
			setCatalogProviderIds(nextProviderIds);
			setTierRows(parseTierRows(nextTiersJson));
			setActiveModal("service");
		},
		[providers, transactionForm.providerId],
	);

	const saveProvider = useCallback(async () => {
		try {
			if (providerForm.id) {
				const { id: _id, ...payload } = providerForm;
				await api.electronicServices.providers.update(Number(providerForm.id), payload);
			} else {
				const { id: _id, ...payload } = providerForm;
				await api.electronicServices.providers.create(payload);
			}
			setActiveModal(null);
			setProviderForm(emptyProviderForm);
			await loadAll();
			showToast("success", t("electronicServices.providerSaved"));
		} catch (error) {
			showToast("error", localizeErrorMessage(uiLanguage, error instanceof Error ? error.message : `${error}`));
		}
	}, [loadAll, providerForm, showToast, t, uiLanguage]);

	const saveCatalog = useCallback(async () => {
		try {
			const selectedProviderIds = (
				catalogProviderIds.length > 0 ? catalogProviderIds : [catalogForm.providerId]
			).filter(Boolean);
			if (selectedProviderIds.length === 0) {
				throw new Error("validation.electronicServicesProviderRequired");
			}
			const basePayload = {
				name: catalogForm.name,
				category: catalogForm.category,
				operationType: catalogForm.operationType || catalogForm.category,
				feeType: catalogForm.feeType,
				feeValue: Number(catalogForm.feeValue || 0),
				tiersJson: catalogForm.feeType === "tiered" ? stringifyTierRows(tierRows) : catalogForm.tiersJson,
				affectsProviderBalance: catalogForm.affectsProviderBalance,
				providerBalanceDirection: catalogForm.providerBalanceDirection,
				cashDirection: catalogForm.cashDirection,
				sortOrder: Number(catalogForm.sortOrder || 0),
				isActive: catalogForm.isActive,
				notes: catalogForm.notes,
			};
			const payloadForProvider = (providerId: string) => ({
				...basePayload,
				providerId: Number(providerId),
			});
			const updateProviderId =
				catalogForm.id && selectedProviderIds.includes(catalogOriginalProviderId)
					? catalogOriginalProviderId
					: selectedProviderIds[0];
			if (catalogForm.id) {
				await api.electronicServices.catalog.update(Number(catalogForm.id), payloadForProvider(updateProviderId));
				for (const providerId of selectedProviderIds.filter((id) => id !== updateProviderId)) {
					const existingProviderService = catalog.find(
						(item) =>
							`${item.providerId}` === providerId &&
							`${item.id}` !== catalogForm.id &&
							item.name.trim() === catalogForm.name.trim() &&
							(item.category || "").trim() === (catalogForm.category || "").trim(),
					);
					if (existingProviderService) {
						await api.electronicServices.catalog.update(existingProviderService.id, payloadForProvider(providerId));
					} else {
						await api.electronicServices.catalog.create(payloadForProvider(providerId));
					}
				}
			} else {
				for (const providerId of selectedProviderIds) {
					await api.electronicServices.catalog.create(payloadForProvider(providerId));
				}
			}
			setActiveModal(null);
			setCatalogForm(emptyCatalogForm);
			setCatalogOriginalProviderId("");
			setCatalogProviderIds([]);
			setTierRows(parseTierRows(""));
			await loadAll();
			showToast("success", t("electronicServices.serviceSaved"));
		} catch (error) {
			showToast("error", localizeErrorMessage(uiLanguage, error instanceof Error ? error.message : `${error}`));
		}
	}, [
		catalog,
		catalogForm,
		catalogOriginalProviderId,
		catalogProviderIds,
		loadAll,
		showToast,
		t,
		tierRows,
		uiLanguage,
	]);

	const openSettlementModal = useCallback((providerId: number, type = "recharge_balance") => {
		setSettlementForm({
			providerId: `${providerId}`,
			type,
			amount: "",
			referenceNumber: "",
			notes: "",
		});
		setActiveModal("settlement");
	}, []);

	const createSettlement = useCallback(async () => {
		try {
			await api.electronicServices.settlements.create({
				...settlementForm,
				providerId: Number(settlementForm.providerId),
				amount: Number(settlementForm.amount),
			});
			setActiveModal(null);
			await loadAll();
			showToast("success", t("electronicServices.settlementSaved"));
		} catch (error) {
			showToast("error", localizeErrorMessage(uiLanguage, error instanceof Error ? error.message : `${error}`));
		}
	}, [loadAll, settlementForm, showToast, t, uiLanguage]);

	const openReverseModal = useCallback((transactionId: number) => {
		setReverseForm({ transactionId: `${transactionId}`, reason: "" });
		setActiveModal("reverse");
	}, []);

	const reverseTransaction = useCallback(async () => {
		try {
			await api.electronicServices.transactions.reverse(Number(reverseForm.transactionId), {
				reason: reverseForm.reason,
			});
			setActiveModal(null);
			await loadAll();
			showToast("success", t("electronicServices.reversed"));
		} catch (error) {
			showToast("error", localizeErrorMessage(uiLanguage, error instanceof Error ? error.message : `${error}`));
		}
	}, [loadAll, reverseForm, showToast, t, uiLanguage]);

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
				const service = catalog.find(
					(item) => item.category.includes("شحن") || item.name.toLowerCase().includes("recharge"),
				);
				if (service)
					setTransactionForm((prev) => ({ ...prev, providerId: `${service.providerId}`, serviceId: `${service.id}` }));
			}
			if (event.key === "F3") {
				event.preventDefault();
				const service = catalog.find(
					(item) => item.category.includes("فاتورة") || item.name.toLowerCase().includes("bill"),
				);
				if (service)
					setTransactionForm((prev) => ({ ...prev, providerId: `${service.providerId}`, serviceId: `${service.id}` }));
			}
			if (event.key === "F4") {
				event.preventDefault();
				const service = catalog.find(
					(item) => item.category.includes("محفظ") || item.name.toLowerCase().includes("cash"),
				);
				if (service)
					setTransactionForm((prev) => ({ ...prev, providerId: `${service.providerId}`, serviceId: `${service.id}` }));
			}
		};
		window.addEventListener("keydown", handler);
		return () => window.removeEventListener("keydown", handler);
	}, [catalog, printLast]);

	const getStatusLabel = (status: string) =>
		t(`electronicServices.status.${status}`) === `electronicServices.status.${status}`
			? status
			: t(`electronicServices.status.${status}`);

	const renderInfo = (key: string) => (
		<span title={t(key)} className="inline-flex text-slate-400">
			<CircleHelp className="h-3.5 w-3.5" />
		</span>
	);

	const renderField = (label: string, children: ReactNode, help?: string, tooltip?: string) => (
		<div className="font-semibold text-slate-700 text-xs dark:text-slate-200">
			<span className="flex items-center gap-1.5">
				{label}
				{tooltip ? renderInfo(tooltip) : null}
			</span>
			{children}
			{help ? (
				<span className="mt-1 block font-normal text-[11px] text-slate-500 leading-4 dark:text-slate-400">
					{t(help)}
				</span>
			) : null}
		</div>
	);

	const renderBadge = (label: string, tone: "green" | "amber" | "red" | "slate") => {
		const toneClass = {
			green:
				"border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/45 dark:text-emerald-300",
			amber:
				"border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900 dark:bg-amber-950/45 dark:text-amber-300",
			red: "border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/45 dark:text-red-300",
			slate: "border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300",
		}[tone];
		return (
			<span className={`inline-flex items-center rounded-full border px-2 py-0.5 font-bold text-[11px] ${toneClass}`}>
				{label}
			</span>
		);
	};

	const renderEmpty = (messageKey: string, action?: ReactNode) => (
		<div className="flex min-h-28 flex-col items-center justify-center gap-2 rounded-md border border-slate-300 border-dashed bg-slate-50 p-4 text-center text-slate-500 text-sm dark:border-slate-700 dark:bg-slate-950/45 dark:text-slate-400">
			<FileText className="h-6 w-6" />
			<p>{t(messageKey)}</p>
			{action}
		</div>
	);

	const providerStatus = (provider: ElectronicServiceProvider) => {
		const current = Number(provider.currentBalance || 0);
		const available = current + Number(provider.creditLimit || 0);
		if (!provider.isActive) return { label: t("electronicServices.status.inactive"), tone: "slate" as const };
		if (current < 0) return { label: t("electronicServices.negative"), tone: "red" as const };
		if (available <= Number(provider.creditLimit || 0))
			return { label: t("electronicServices.low"), tone: "amber" as const };
		return { label: t("electronicServices.good"), tone: "green" as const };
	};

	return (
		<div className="space-y-3 text-slate-900 dark:text-slate-100">
			<section className={`${panelClass} px-4 py-3`}>
				<div className="flex flex-wrap items-center justify-between gap-3">
					<div>
						<h1 className="font-bold text-xl">{t("electronicServices.title")}</h1>
						<p className="mt-1 text-slate-500 text-sm dark:text-slate-400">{t("electronicServices.pageHint")}</p>
					</div>
					<div className="flex flex-wrap gap-2">
						<button type="button" className={buttonGhostClass} onClick={() => openProviderModal()}>
							<Plus className="h-4 w-4" /> {t("electronicServices.addProvider")}
						</button>
						<button type="button" className={buttonGhostClass} onClick={() => openCatalogModal()}>
							<Settings2 className="h-4 w-4" /> {t("electronicServices.addService")}
						</button>
					</div>
				</div>
			</section>

			<div className="grid gap-2 md:grid-cols-2 xl:grid-cols-4">
				{!isCashier ? (
					<MetricCard
						icon={<CheckCircle2 />}
						label={t("electronicServices.todayProfit")}
						value={formatMoney(dashboard?.totalProfit)}
						tone="green"
					/>
				) : null}
				<MetricCard
					icon={<Zap />}
					label={t("electronicServices.todayTransactions")}
					value={dashboard?.transactionCount ?? 0}
					tone="blue"
				/>
				<MetricCard
					icon={<CreditCard />}
					label={t("electronicServices.netCash")}
					value={formatMoney(dashboard?.netCash)}
					tone="slate"
				/>
				<MetricCard
					icon={<AlertTriangle />}
					label={t("electronicServices.lowBalanceAlert")}
					value={dashboard?.lowBalanceProviders?.length ?? 0}
					tone="amber"
				/>
			</div>

			<div className="grid gap-3 xl:grid-cols-[minmax(420px,0.95fr)_minmax(360px,0.55fr)]">
				<section className={`${panelClass} p-3`}>
					<div className="mb-3 flex items-center justify-between gap-2">
						<div>
							<h2 className="font-bold text-base">{t("electronicServices.newTransaction")}</h2>
							<p className="mt-0.5 text-slate-500 text-xs dark:text-slate-400">
								{t("electronicServices.newTransactionHint")}
							</p>
						</div>
						<span className="rounded-md bg-blue-50 p-2 text-blue-600 dark:bg-blue-950/45 dark:text-blue-300">
							<BanknoteArrowUp className="h-5 w-5" />
						</span>
					</div>
					<div className="grid gap-2 md:grid-cols-2">
						<ComboBox
							label={t("electronicServices.provider")}
							value={transactionForm.providerId}
							onChange={(value) => setTransactionForm((prev) => ({ ...prev, providerId: value, serviceId: "" }))}
							options={providerOptions}
							allowCustomValue={false}
							placeholder={t("electronicServices.providerPlaceholder")}
							emptyText={t("electronicServices.emptyProviders")}
						/>
						<ComboBox
							label={t("electronicServices.service")}
							value={transactionForm.serviceId}
							onChange={(value) => {
								const service = catalog.find((item) => `${item.id}` === value);
								setTransactionForm((prev) => ({
									...prev,
									serviceId: value,
									providerId: service ? `${service.providerId}` : prev.providerId,
								}));
							}}
							options={serviceOptions}
							allowCustomValue={false}
							placeholder={t("electronicServices.servicePlaceholder")}
							emptyText={t("electronicServices.emptyServices")}
						/>
						{renderField(
							t("electronicServices.customerPhone"),
							<input
								ref={inputRef}
								className={inputClass}
								value={transactionForm.customerPhone}
								onChange={(event) => setTransactionForm((prev) => ({ ...prev, customerPhone: event.target.value }))}
							/>,
							"electronicServices.customerPhoneHelp",
						)}
						{renderField(
							t("electronicServices.amount"),
							<input
								type="number"
								className={inputClass}
								value={transactionForm.amount}
								onChange={(event) => setTransactionForm((prev) => ({ ...prev, amount: event.target.value }))}
							/>,
						)}
						{renderField(
							t("electronicServices.serviceFee"),
							<input
								type="number"
								className={inputClass}
								value={transactionForm.serviceFee}
								readOnly={selectedService?.feeType !== "manual"}
								onChange={(event) => setTransactionForm((prev) => ({ ...prev, serviceFee: event.target.value }))}
							/>,
							selectedService?.feeType === "manual"
								? "electronicServices.manualFeeHint"
								: "electronicServices.serviceFeeHelp",
							"electronicServices.tooltip.serviceFee",
						)}
						{renderField(
							t("electronicServices.totalCollected"),
							<div className="mt-1 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 font-bold text-emerald-800 text-sm dark:border-emerald-900 dark:bg-emerald-950/45 dark:text-emerald-200">
								{formatMoney(totalCollected)}
							</div>,
							"electronicServices.totalCollectedHelp",
						)}
						{renderField(
							t("electronicServices.referenceNumber"),
							<input
								className={inputClass}
								value={transactionForm.referenceNumber}
								onChange={(event) => setTransactionForm((prev) => ({ ...prev, referenceNumber: event.target.value }))}
							/>,
						)}
						{renderField(
							t("electronicServices.paymentMethod"),
							<select
								className={inputClass}
								value={transactionForm.paymentMethod}
								onChange={(event) => setTransactionForm((prev) => ({ ...prev, paymentMethod: event.target.value }))}
							>
								{["CASH", "CARD", "TRANSFER", "OTHER"].map((method) => (
									<option key={method} value={method}>
										{t(`electronicServices.paymentMethods.${method}`)}
									</option>
								))}
							</select>,
						)}
					</div>
					<div className={`mt-3 grid gap-2 ${isCashier ? "md:grid-cols-2" : "md:grid-cols-3"}`}>
						<PreviewCard
							icon={<ArrowUpRight />}
							label={t("electronicServices.cashPreview")}
							value={formatMoney(cashAmount)}
							tone={cashAmount >= 0 ? "green" : "red"}
						/>
						<PreviewCard
							icon={<WalletCards />}
							label={t("electronicServices.providerPreview")}
							value={formatMoney(providerDelta)}
							tone={providerDelta >= 0 ? "green" : "red"}
						/>
						{!isCashier ? (
							<PreviewCard
								icon={<CheckCircle2 />}
								label={t("electronicServices.shopProfitPreview")}
								value={formatMoney(profitAmount)}
								tone="green"
							/>
						) : null}
					</div>
					<div className="mt-3 flex flex-wrap gap-2">
						<button
							type="button"
							disabled={isBusy}
							onClick={submitTransaction}
							className="inline-flex items-center gap-2 rounded-md bg-blue-600 px-4 py-2 font-bold text-sm text-white shadow-sm transition hover:bg-blue-700 disabled:opacity-50"
						>
							<BanknoteArrowUp className="h-4 w-4" /> {t("electronicServices.execute")}
						</button>
						<button type="button" disabled={!lastTransactionId} onClick={printLast} className={buttonGhostClass}>
							<Printer className="h-4 w-4" /> {t("electronicServices.printReceipt")}
						</button>
						<span className="self-center text-slate-500 text-xs dark:text-slate-400">
							{t("electronicServices.shortcutsHint")}
						</span>
					</div>
				</section>

				<section className={`${panelClass} p-3`}>
					<div className="mb-3 flex items-center justify-between gap-2">
						<div>
							<h2 className="font-bold text-base">{t("electronicServices.providerBalances")}</h2>
							<p className="mt-0.5 text-slate-500 text-xs dark:text-slate-400">
								{t("electronicServices.providerBalancesHint")}
							</p>
						</div>
						{renderInfo("electronicServices.tooltip.providerBalance")}
					</div>
					<div className="space-y-2">
						{providers.length === 0
							? renderEmpty(
									"electronicServices.emptyProviders",
									<button type="button" className={buttonGhostClass} onClick={() => openProviderModal()}>
										<Plus className="h-4 w-4" /> {t("electronicServices.addProvider")}
									</button>,
								)
							: providers.slice(0, 8).map((provider) => {
									const available = Number(provider.currentBalance || 0) + Number(provider.creditLimit || 0);
									const status = providerStatus(provider);
									return (
										<div
											key={provider.id}
											className="rounded-md border border-slate-200 p-2 text-sm dark:border-slate-800"
										>
											<div className="flex items-center justify-between gap-2">
												<button
													type="button"
													className="text-start font-bold hover:text-blue-600"
													onClick={() => openProviderModal(provider)}
												>
													{provider.name}
												</button>
												{renderBadge(status.label, status.tone)}
											</div>
											<div className="mt-2 grid grid-cols-3 gap-1 text-[11px] text-slate-500 dark:text-slate-400">
												<span>
													{t("electronicServices.currentBalance")}:{" "}
													<b className="text-slate-800 dark:text-slate-100">{formatMoney(provider.currentBalance)}</b>
												</span>
												<span>
													{t("electronicServices.creditLimit")}:{" "}
													<b className="text-slate-800 dark:text-slate-100">{formatMoney(provider.creditLimit)}</b>
												</span>
												<span>
													{t("electronicServices.availableBalance")}:{" "}
													<b className="text-slate-800 dark:text-slate-100">{formatMoney(available)}</b>
												</span>
											</div>
											<div className="mt-2 flex flex-wrap gap-1.5">
												<button
													type="button"
													className={buttonGhostClass}
													onClick={() => openSettlementModal(provider.id, "recharge_balance")}
												>
													{t("electronicServices.addBalance")}
												</button>
												<button
													type="button"
													className={buttonGhostClass}
													onClick={() => openSettlementModal(provider.id, "credit_payment")}
												>
													{t("electronicServices.payDebt")}
												</button>
											</div>
										</div>
									);
								})}
					</div>
				</section>
			</div>

			<section className={`${panelClass} p-3`}>
				<div className="mb-3 flex flex-wrap items-center justify-between gap-2">
					<div>
						<h2 className="font-bold text-base">{t("electronicServices.transactions")}</h2>
						<p className="mt-0.5 text-slate-500 text-xs dark:text-slate-400">
							{t("electronicServices.transactionsHint")}
						</p>
					</div>
					<div className="flex flex-wrap gap-2">
						<input
							className="h-9 rounded-md border border-slate-300 bg-white px-2 text-sm dark:border-slate-700 dark:bg-slate-950"
							placeholder={t("common.search")}
							value={filters.search}
							onChange={(event) => setFilters((prev) => ({ ...prev, search: event.target.value }))}
						/>
						<select
							className="h-9 rounded-md border border-slate-300 bg-white px-2 text-sm dark:border-slate-700 dark:bg-slate-950"
							value={filters.providerId}
							onChange={(event) => setFilters((prev) => ({ ...prev, providerId: event.target.value }))}
						>
							<option value="">{t("electronicServices.provider")}</option>
							{providers.map((provider) => (
								<option key={provider.id} value={provider.id}>
									{provider.name}
								</option>
							))}
						</select>
						<select
							className="h-9 rounded-md border border-slate-300 bg-white px-2 text-sm dark:border-slate-700 dark:bg-slate-950"
							value={filters.serviceId}
							onChange={(event) => setFilters((prev) => ({ ...prev, serviceId: event.target.value }))}
						>
							<option value="">{t("electronicServices.service")}</option>
							{catalog.map((service) => (
								<option key={service.id} value={service.id}>
									{serviceProviderLabel(service)}
								</option>
							))}
						</select>
						<select
							className="h-9 rounded-md border border-slate-300 bg-white px-2 text-sm dark:border-slate-700 dark:bg-slate-950"
							value={filters.status}
							onChange={(event) => setFilters((prev) => ({ ...prev, status: event.target.value }))}
						>
							<option value="">{t("common.status")}</option>
							{["completed", "reversed", "cancelled", "failed"].map((status) => (
								<option key={status} value={status}>
									{getStatusLabel(status)}
								</option>
							))}
						</select>
						<input
							type="date"
							className="h-9 rounded-md border border-slate-300 bg-white px-2 text-sm dark:border-slate-700 dark:bg-slate-950"
							value={filters.from}
							onChange={(event) => setFilters((prev) => ({ ...prev, from: event.target.value }))}
						/>
						<input
							type="date"
							className="h-9 rounded-md border border-slate-300 bg-white px-2 text-sm dark:border-slate-700 dark:bg-slate-950"
							value={filters.to}
							onChange={(event) => setFilters((prev) => ({ ...prev, to: event.target.value }))}
						/>
					</div>
				</div>
				{transactions.length === 0 ? (
					renderEmpty("electronicServices.emptyTransactions")
				) : (
					<div className="overflow-hidden rounded-md border border-slate-200 dark:border-slate-800">
						<table className="w-full table-fixed text-sm">
							<thead className="bg-slate-100 text-slate-600 text-xs dark:bg-slate-800 dark:text-slate-300">
								<tr>
									<th className="w-[15%] p-2 text-start">{t("electronicServices.provider")}</th>
									<th className="w-[18%] p-2 text-start">{t("electronicServices.service")}</th>
									<th className="w-[11%] p-2 text-end">{t("electronicServices.amount")}</th>
									<th className="w-[10%] p-2 text-end">{t("electronicServices.serviceFee")}</th>
									{!isCashier ? <th className="w-[10%] p-2 text-end">{t("electronicServices.profit")}</th> : null}
									<th className="w-[15%] p-2 text-start">{t("electronicServices.referenceNumber")}</th>
									<th className="w-[11%] p-2 text-start">{t("common.status")}</th>
									<th className="w-[10%] p-2 text-end">{t("common.actions")}</th>
								</tr>
							</thead>
							<tbody>
								{transactions.map((transaction) => (
									<tr key={transaction.id} className="border-slate-100 border-t dark:border-slate-800">
										<td className="truncate p-2">{transaction.providerName}</td>
										<td className="truncate p-2">{transaction.serviceName}</td>
										<td className="p-2 text-end">{formatMoney(transaction.amount)}</td>
										<td className="p-2 text-end">{formatMoney(transaction.serviceFee)}</td>
										{!isCashier ? (
											<td className="p-2 text-end font-semibold text-emerald-700 dark:text-emerald-300">
												{formatMoney(transaction.profitAmount)}
											</td>
										) : null}
										<td className="truncate p-2">{transaction.referenceNumber || "-"}</td>
										<td className="p-2">
											{renderBadge(
												getStatusLabel(transaction.status),
												transaction.status === "completed"
													? "green"
													: transaction.status === "reversed"
														? "amber"
														: "slate",
											)}
										</td>
										<td className="p-2 text-end">
											<button
												type="button"
												title={t("electronicServices.tooltip.reverse")}
												className={buttonGhostClass}
												disabled={transaction.status !== "completed"}
												onClick={() => openReverseModal(transaction.id)}
											>
												<RotateCcw className="h-4 w-4" /> {t("electronicServices.reverse")}
											</button>
										</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>
				)}
			</section>

			<div className="grid gap-3 xl:grid-cols-2">
				<ManagementPanel
					title={t("electronicServices.providers")}
					description={t("electronicServices.providersHint")}
					actionLabel={t("electronicServices.addProvider")}
					onAdd={() => openProviderModal()}
				>
					{providers.length === 0 ? (
						renderEmpty("electronicServices.emptyProviders")
					) : (
						<div className="grid gap-2 md:grid-cols-2">
							{providers.slice(0, 6).map((provider) => {
								const status = providerStatus(provider);
								return (
									<button
										key={provider.id}
										type="button"
										className="rounded-md border border-slate-200 p-2 text-start text-sm hover:border-blue-300 dark:border-slate-800"
										onClick={() => openProviderModal(provider)}
									>
										<div className="flex items-center justify-between gap-2">
											<b>{provider.name}</b>
											{renderBadge(status.label, status.tone)}
										</div>
										<p className="mt-1 text-slate-500 text-xs dark:text-slate-400">
											{t(`electronicServices.providerTypes.${provider.type}`)}
										</p>
									</button>
								);
							})}
						</div>
					)}
				</ManagementPanel>
				<ManagementPanel
					title={t("electronicServices.catalog")}
					description={t("electronicServices.catalogHint")}
					actionLabel={t("electronicServices.addService")}
					onAdd={() => openCatalogModal()}
				>
					{catalog.length === 0 ? (
						renderEmpty("electronicServices.emptyServices")
					) : (
						<div className="grid gap-2 md:grid-cols-2">
							{catalog.slice(0, 6).map((service) => (
								<button
									key={service.id}
									type="button"
									className="rounded-md border border-slate-200 p-2 text-start text-sm hover:border-blue-300 dark:border-slate-800"
									onClick={() => openCatalogModal(service)}
								>
									<div className="flex items-center justify-between gap-2">
										<b className="truncate">{service.name}</b>
										{renderBadge(
											service.isActive
												? t("electronicServices.status.active")
												: t("electronicServices.status.inactive"),
											service.isActive ? "green" : "slate",
										)}
									</div>
									<div className="mt-2 flex flex-wrap items-center gap-1.5">
										<span className="rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 font-bold text-[11px] text-blue-700 dark:border-blue-900 dark:bg-blue-950/45 dark:text-blue-300">
											{t("electronicServices.belongsToProvider")}:{" "}
											{service.providerName || t("electronicServices.none")}
										</span>
									</div>
									<p className="mt-1 text-slate-500 text-xs dark:text-slate-400">
										{t(`electronicServices.feeTypes.${service.feeType}`)} · {formatMoney(service.feeValue)}
									</p>
								</button>
							))}
						</div>
					)}
				</ManagementPanel>
			</div>

			<Modal
				title={providerForm.id ? t("electronicServices.editProvider") : t("electronicServices.addProvider")}
				open={activeModal === "provider"}
				onClose={() => setActiveModal(null)}
				t={t}
				size="max-w-2xl"
			>
				<div className="grid gap-3 md:grid-cols-2">
					{renderField(
						t("common.name"),
						<input
							className={inputClass}
							value={providerForm.name}
							onChange={(event) => setProviderForm((prev) => ({ ...prev, name: event.target.value }))}
						/>,
						"electronicServices.providerNameHelp",
					)}
					{renderField(
						t("electronicServices.providerType"),
						<select
							className={inputClass}
							value={providerForm.type}
							onChange={(event) => setProviderForm((prev) => ({ ...prev, type: event.target.value }))}
						>
							{["machine", "wallet", "provider", "other"].map((type) => (
								<option key={type} value={type}>
									{t(`electronicServices.providerTypes.${type}`)}
								</option>
							))}
						</select>,
					)}
					{renderField(
						t("electronicServices.currentBalance"),
						<input
							type="number"
							className={inputClass}
							value={providerForm.currentBalance}
							onChange={(event) => setProviderForm((prev) => ({ ...prev, currentBalance: event.target.value }))}
						/>,
						undefined,
						"electronicServices.tooltip.providerBalance",
					)}
					{renderField(
						t("electronicServices.creditLimit"),
						<input
							type="number"
							className={inputClass}
							value={providerForm.creditLimit}
							onChange={(event) => setProviderForm((prev) => ({ ...prev, creditLimit: event.target.value }))}
						/>,
						undefined,
						"electronicServices.tooltip.creditLimit",
					)}
					<label className="flex items-center gap-2 font-semibold text-slate-700 text-sm dark:text-slate-200">
						<input
							type="checkbox"
							checked={providerForm.allowNegativeBalance}
							onChange={(event) => setProviderForm((prev) => ({ ...prev, allowNegativeBalance: event.target.checked }))}
						/>
						{t("electronicServices.allowNegativeBalance")}
					</label>
					<label className="flex items-center gap-2 font-semibold text-slate-700 text-sm dark:text-slate-200">
						<input
							type="checkbox"
							checked={providerForm.isActive}
							onChange={(event) => setProviderForm((prev) => ({ ...prev, isActive: event.target.checked }))}
						/>
						{t("electronicServices.providerActive")}
					</label>
					<label className="font-semibold text-slate-700 text-xs md:col-span-2 dark:text-slate-200">
						{t("common.notes")}
						<textarea
							className={`${inputClass} min-h-20`}
							value={providerForm.notes}
							onChange={(event) => setProviderForm((prev) => ({ ...prev, notes: event.target.value }))}
						/>
					</label>
				</div>
				<div className="mt-4 flex justify-end gap-2">
					<button type="button" className={buttonGhostClass} onClick={() => setActiveModal(null)}>
						{t("common.cancel")}
					</button>
					<button
						type="button"
						className="inline-flex items-center gap-2 rounded-md bg-blue-600 px-4 py-2 font-bold text-sm text-white"
						onClick={saveProvider}
					>
						<Save className="h-4 w-4" /> {t("common.save")}
					</button>
				</div>
			</Modal>

			<Modal
				title={catalogForm.id ? t("electronicServices.editService") : t("electronicServices.addService")}
				open={activeModal === "service"}
				onClose={() => setActiveModal(null)}
				t={t}
				size="max-w-3xl"
			>
				<div className="grid gap-3 md:grid-cols-2">
					<div className="rounded-md border border-slate-200 bg-slate-50 p-3 md:col-span-2 dark:border-slate-800 dark:bg-slate-950/45">
						<div className="mb-2 flex flex-wrap items-center justify-between gap-2">
							<div>
								<h3 className="font-bold text-slate-800 text-sm dark:text-slate-100">
									{t("electronicServices.serviceProviders")}
								</h3>
								<p className="mt-0.5 text-slate-500 text-xs dark:text-slate-400">
									{t("electronicServices.serviceProvidersHelp")}
								</p>
							</div>
							<button
								type="button"
								className={buttonGhostClass}
								onClick={() => {
									const allProviderIds = providers.map((provider) => `${provider.id}`);
									setCatalogProviderIds((prev) => (prev.length === allProviderIds.length ? [] : allProviderIds));
									setCatalogForm((prev) => ({ ...prev, providerId: allProviderIds[0] || "" }));
								}}
							>
								{catalogProviderIds.length === providers.length
									? t("electronicServices.clearProviders")
									: t("electronicServices.selectAllProviders")}
							</button>
						</div>
						<div className="grid gap-2 md:grid-cols-3">
							{providers.map((provider) => {
								const providerId = `${provider.id}`;
								return (
									<label
										key={provider.id}
										className="flex items-center gap-2 rounded-md border border-slate-200 bg-white px-2 py-2 font-semibold text-slate-700 text-sm dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
									>
										<input
											type="checkbox"
											checked={catalogProviderIds.includes(providerId)}
											onChange={(event) => {
												setCatalogProviderIds((prev) => {
													const next = event.target.checked
														? Array.from(new Set([...prev, providerId]))
														: prev.filter((id) => id !== providerId);
													setCatalogForm((current) => ({ ...current, providerId: next[0] || "" }));
													return next;
												});
											}}
										/>
										<span className="truncate">{provider.name}</span>
									</label>
								);
							})}
						</div>
					</div>
					{renderField(
						t("electronicServices.service"),
						<input
							className={inputClass}
							value={catalogForm.name}
							onChange={(event) => setCatalogForm((prev) => ({ ...prev, name: event.target.value }))}
						/>,
						"electronicServices.serviceNameHelp",
					)}
					{renderField(
						t("common.category"),
						<input
							className={inputClass}
							value={catalogForm.category}
							onChange={(event) =>
								setCatalogForm((prev) => ({ ...prev, category: event.target.value, operationType: event.target.value }))
							}
						/>,
					)}
					{renderField(
						t("electronicServices.feeType"),
						<select
							className={inputClass}
							value={catalogForm.feeType}
							onChange={(event) => setCatalogForm((prev) => ({ ...prev, feeType: event.target.value }))}
						>
							{["fixed", "percent", "tiered", "manual"].map((type) => (
								<option key={type} value={type}>
									{t(`electronicServices.feeTypes.${type}`)}
								</option>
							))}
						</select>,
						"electronicServices.feeTypeHelp",
					)}
					{renderField(
						t("electronicServices.feeValue"),
						<input
							type="number"
							className={inputClass}
							value={catalogForm.feeValue}
							onChange={(event) => setCatalogForm((prev) => ({ ...prev, feeValue: event.target.value }))}
						/>,
					)}
					{renderField(
						t("electronicServices.providerBalanceDirection"),
						<select
							className={inputClass}
							value={catalogForm.providerBalanceDirection}
							onChange={(event) =>
								setCatalogForm((prev) => ({ ...prev, providerBalanceDirection: event.target.value }))
							}
						>
							{["decrease", "increase", "none"].map((direction) => (
								<option key={direction} value={direction}>
									{t(`electronicServices.balanceDirections.${direction}`)}
								</option>
							))}
						</select>,
						undefined,
						"electronicServices.tooltip.providerBalance",
					)}
					{renderField(
						t("electronicServices.cashDirection"),
						<select
							className={inputClass}
							value={catalogForm.cashDirection}
							onChange={(event) => setCatalogForm((prev) => ({ ...prev, cashDirection: event.target.value }))}
						>
							{["increase", "decrease", "none"].map((direction) => (
								<option key={direction} value={direction}>
									{t(`electronicServices.cashDirections.${direction}`)}
								</option>
							))}
						</select>,
					)}
					<div className="rounded-md border border-blue-200 bg-blue-50 p-3 text-blue-800 text-xs dark:border-blue-900 dark:bg-blue-950/45 dark:text-blue-200">
						<b>{t("electronicServices.feePreviewTitle")}</b>
						<p className="mt-1">
							{t("electronicServices.feePreviewHelp")}:{" "}
							{catalogForm.feeType === "tiered"
								? t("electronicServices.tieredFeePreview")
								: catalogForm.feeType === "percent"
									? `${catalogForm.feeValue}%`
									: formatMoney(catalogForm.feeValue)}
						</p>
					</div>
					{catalogForm.feeType === "tiered" ? (
						<div className="rounded-md border border-slate-200 bg-slate-50 p-3 md:col-span-2 dark:border-slate-800 dark:bg-slate-950/45">
							<div className="mb-2 flex flex-wrap items-center justify-between gap-2">
								<div>
									<h3 className="font-bold text-slate-800 text-sm dark:text-slate-100">
										{t("electronicServices.tiersEditorTitle")}
									</h3>
									<p className="mt-0.5 text-slate-500 text-xs dark:text-slate-400">
										{t("electronicServices.tiersEditorHelp")}
									</p>
								</div>
								<button
									type="button"
									className={buttonGhostClass}
									onClick={() =>
										setTierRows((prev) => {
											const lastMax = prev.at(-1)?.max;
											return [
												...prev,
												createTierRow({
													min: lastMax ? `${Number(lastMax) + 1}` : "",
												}),
											];
										})
									}
								>
									<Plus className="h-4 w-4" /> {t("electronicServices.addTier")}
								</button>
							</div>
							<div className="space-y-2">
								{tierRows.map((row, index) => (
									<div key={row.id} className="grid gap-2 md:grid-cols-[1fr_1fr_1fr_auto]">
										<label className="font-semibold text-slate-700 text-xs dark:text-slate-200">
											{t("electronicServices.tierFrom")}
											<input
												type="number"
												className={inputClass}
												value={row.min}
												onChange={(event) =>
													setTierRows((prev) =>
														prev.map((tier) => (tier.id === row.id ? { ...tier, min: event.target.value } : tier)),
													)
												}
											/>
										</label>
										<label className="font-semibold text-slate-700 text-xs dark:text-slate-200">
											{t("electronicServices.tierTo")}
											<input
												type="number"
												className={inputClass}
												placeholder={t("electronicServices.tierOpenEnded")}
												value={row.max}
												onChange={(event) =>
													setTierRows((prev) =>
														prev.map((tier) => (tier.id === row.id ? { ...tier, max: event.target.value } : tier)),
													)
												}
											/>
										</label>
										<label className="font-semibold text-slate-700 text-xs dark:text-slate-200">
											{t("electronicServices.tierFee")}
											<input
												type="number"
												className={inputClass}
												value={row.fee}
												onChange={(event) =>
													setTierRows((prev) =>
														prev.map((tier) => (tier.id === row.id ? { ...tier, fee: event.target.value } : tier)),
													)
												}
											/>
										</label>
										<button
											type="button"
											className={`${buttonGhostClass} mt-5`}
											disabled={tierRows.length === 1}
											onClick={() => setTierRows((prev) => prev.filter((tier) => tier.id !== row.id))}
										>
											{t("common.delete")}
										</button>
										<p className="text-[11px] text-slate-500 md:col-span-4 dark:text-slate-400">
											{t("electronicServices.tierRowPreview")} {index + 1}: {row.min || "0"} -{" "}
											{row.max || t("electronicServices.tierOpenEnded")} = {formatMoney(row.fee)}
										</p>
									</div>
								))}
							</div>
						</div>
					) : null}
					<label className="flex items-center gap-2 font-semibold text-slate-700 text-sm dark:text-slate-200">
						<input
							type="checkbox"
							checked={catalogForm.affectsProviderBalance}
							onChange={(event) =>
								setCatalogForm((prev) => ({ ...prev, affectsProviderBalance: event.target.checked }))
							}
						/>
						{t("electronicServices.affectsProviderBalance")}
					</label>
					<label className="flex items-center gap-2 font-semibold text-slate-700 text-sm dark:text-slate-200">
						<input
							type="checkbox"
							checked={catalogForm.isActive}
							onChange={(event) => setCatalogForm((prev) => ({ ...prev, isActive: event.target.checked }))}
						/>
						{t("electronicServices.serviceActive")}
					</label>
				</div>
				<div className="mt-4 flex justify-end gap-2">
					<button type="button" className={buttonGhostClass} onClick={() => setActiveModal(null)}>
						{t("common.cancel")}
					</button>
					<button
						type="button"
						className="inline-flex items-center gap-2 rounded-md bg-blue-600 px-4 py-2 font-bold text-sm text-white"
						onClick={saveCatalog}
					>
						<Save className="h-4 w-4" /> {t("common.save")}
					</button>
				</div>
			</Modal>

			<Modal
				title={t("electronicServices.settlement")}
				open={activeModal === "settlement"}
				onClose={() => setActiveModal(null)}
				t={t}
				size="max-w-xl"
			>
				<div className="grid gap-3">
					{renderField(
						t("electronicServices.provider"),
						<select
							className={inputClass}
							value={settlementForm.providerId}
							onChange={(event) => setSettlementForm((prev) => ({ ...prev, providerId: event.target.value }))}
						>
							{providers.map((provider) => (
								<option key={provider.id} value={provider.id}>
									{provider.name}
								</option>
							))}
						</select>,
					)}
					{renderField(
						t("electronicServices.settlementType"),
						<select
							className={inputClass}
							value={settlementForm.type}
							onChange={(event) => setSettlementForm((prev) => ({ ...prev, type: event.target.value }))}
						>
							{["recharge_balance", "withdraw_balance", "credit_increase", "credit_payment", "manual_adjustment"].map(
								(type) => (
									<option key={type} value={type}>
										{t(`electronicServices.settlementTypes.${type}`)}
									</option>
								),
							)}
						</select>,
						undefined,
						"electronicServices.tooltip.settlement",
					)}
					{renderField(
						t("common.amount"),
						<input
							type="number"
							className={inputClass}
							value={settlementForm.amount}
							onChange={(event) => setSettlementForm((prev) => ({ ...prev, amount: event.target.value }))}
						/>,
					)}
					{renderField(
						t("electronicServices.referenceNumber"),
						<input
							className={inputClass}
							value={settlementForm.referenceNumber}
							onChange={(event) => setSettlementForm((prev) => ({ ...prev, referenceNumber: event.target.value }))}
						/>,
					)}
				</div>
				<div className="mt-4 flex justify-end gap-2">
					<button type="button" className={buttonGhostClass} onClick={() => setActiveModal(null)}>
						{t("common.cancel")}
					</button>
					<button
						type="button"
						className="rounded-md bg-blue-600 px-4 py-2 font-bold text-sm text-white"
						onClick={createSettlement}
					>
						{t("electronicServices.settlement")}
					</button>
				</div>
			</Modal>

			<Modal
				title={t("electronicServices.reverse")}
				open={activeModal === "reverse"}
				onClose={() => setActiveModal(null)}
				t={t}
				size="max-w-xl"
			>
				<div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-amber-800 text-sm dark:border-amber-900 dark:bg-amber-950/45 dark:text-amber-200">
					{t("electronicServices.reverseWarning")}
				</div>
				<label className="mt-3 block font-semibold text-slate-700 text-xs dark:text-slate-200">
					{t("electronicServices.reverseReason")}
					<textarea
						className={`${inputClass} min-h-24`}
						value={reverseForm.reason}
						onChange={(event) => setReverseForm((prev) => ({ ...prev, reason: event.target.value }))}
					/>
				</label>
				<div className="mt-4 flex justify-end gap-2">
					<button type="button" className={buttonGhostClass} onClick={() => setActiveModal(null)}>
						{t("common.cancel")}
					</button>
					<button
						type="button"
						className="inline-flex items-center gap-2 rounded-md bg-amber-600 px-4 py-2 font-bold text-sm text-white"
						onClick={reverseTransaction}
					>
						<RotateCcw className="h-4 w-4" /> {t("electronicServices.reverse")}
					</button>
				</div>
			</Modal>
		</div>
	);
}

function MetricCard({
	icon,
	label,
	value,
	tone,
}: {
	icon: ReactNode;
	label: string;
	value: ReactNode;
	tone: "green" | "blue" | "amber" | "slate";
}) {
	const toneClass = {
		green: "text-emerald-600 bg-emerald-50 dark:bg-emerald-950/45 dark:text-emerald-300",
		blue: "text-blue-600 bg-blue-50 dark:bg-blue-950/45 dark:text-blue-300",
		amber: "text-amber-600 bg-amber-50 dark:bg-amber-950/45 dark:text-amber-300",
		slate: "text-slate-600 bg-slate-100 dark:bg-slate-800 dark:text-slate-300",
	}[tone];
	return (
		<div className={`${panelClass} flex items-center gap-3 px-3 py-2`}>
			<span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-md ${toneClass}`}>{icon}</span>
			<div className="min-w-0">
				<p className="truncate text-slate-500 text-xs dark:text-slate-400">{label}</p>
				<p className="mt-0.5 truncate font-bold text-lg">{value}</p>
			</div>
		</div>
	);
}

function PreviewCard({
	icon,
	label,
	value,
	tone,
}: {
	icon: ReactNode;
	label: string;
	value: string;
	tone: "green" | "red";
}) {
	const toneClass =
		tone === "green"
			? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/45 dark:text-emerald-200"
			: "border-red-200 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950/45 dark:text-red-200";
	return (
		<div className={`rounded-md border px-3 py-2 ${toneClass}`}>
			<div className="flex items-center gap-1.5 text-xs">
				{icon}
				{label}
			</div>
			<div className="mt-1 font-bold text-base">{value}</div>
		</div>
	);
}

function ManagementPanel({
	title,
	description,
	actionLabel,
	onAdd,
	children,
}: {
	title: string;
	description: string;
	actionLabel: string;
	onAdd: () => void;
	children: ReactNode;
}) {
	return (
		<section className={`${panelClass} p-3`}>
			<div className="mb-3 flex items-start justify-between gap-2">
				<div>
					<h2 className="font-bold text-base">{title}</h2>
					<p className="mt-0.5 text-slate-500 text-xs dark:text-slate-400">{description}</p>
				</div>
				<button type="button" className={buttonGhostClass} onClick={onAdd}>
					<Plus className="h-4 w-4" /> {actionLabel}
				</button>
			</div>
			{children}
		</section>
	);
}
