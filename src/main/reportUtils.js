import { endOfDay, format, startOfDay } from "date-fns";
import { translate } from "../lib/lang.ts";

export const REPORT_TITLE_KEYS = {
	"financial-dashboard": "reportTitles.financialDashboard",
	"daily-sales-summary": "reportTitles.dailySalesSummary",
	"weekly-report": "reportTitles.weeklyFinancialReport",
	"monthly-profit-loss": "reportTitles.monthlyProfitAndLossStatement",
	"income-statement": "reportTitles.incomeStatement",
	"cash-flow": "reportTitles.cashFlowReport",
	"sales-detail": "reportTitles.salesDetailReport",
	"product-performance": "reportTitles.productPerformanceReport",
	"repair-jobs-financial": "reportTitles.repairJobsFinancialReport",
	"tax-report": "reportTitles.taxReport",
	"inventory-valuation": "reportTitles.inventoryValuationReport",
	"inventory-adjustments": "reportTitles.inventoryAdjustmentsReport",
	"damaged-stock": "reportTitles.damagedStockReport",
	"expense-report": "reportTitles.expenseReport",
	"supplier-purchasing": "reportTitles.supplierAndPurchasingReport",
	"supplier-debits": "reportTitles.supplierDebitsReport",
	"customer-revenue": "reportTitles.customerRevenueReport",
	"cashier-shift": "reportTitles.cashierShiftReport",
	"yearly-summary": "reportTitles.yearToDateAndAnnualSummary",
	"electronic-services": "reportTitles.electronicServicesReport",
};

export const normalizeUiLanguage = (language) => (language === "ar" ? "ar" : "en");

export const tReport = (key, language = "en") => translate(normalizeUiLanguage(language), key);

export const formatReportText = (key, values = {}, language = "en") => {
	let text = tReport(key, language);
	for (const [name, value] of Object.entries(values)) {
		text = text.replaceAll(`{${name}}`, `${value ?? ""}`);
	}
	return text;
};

export const getReportTitle = (reportType, language = "en") =>
	tReport(REPORT_TITLE_KEYS[reportType] || "main.report", language);

export const toNumber = (value, fallback = 0) => {
	const parsed = Number.parseFloat(`${value ?? ""}`);
	return Number.isFinite(parsed) ? parsed : fallback;
};

export const roundMoney = (value) => Math.round(toNumber(value, 0) * 100) / 100;

export const calculateRepairRecognition = ({ expectedRevenue = 0, amountPaid = 0, partsCost = 0, serviceCost = 0 }) => {
	const normalizedExpectedRevenue = roundMoney(Math.max(0, expectedRevenue));
	const normalizedAmountPaid = roundMoney(Math.max(0, Math.min(amountPaid, normalizedExpectedRevenue)));
	const normalizedPartsCost = roundMoney(Math.max(0, partsCost));
	const normalizedServiceCost = roundMoney(Math.max(0, serviceCost));
	const normalizedCost = roundMoney(normalizedPartsCost + normalizedServiceCost);
	const recognitionRatio = normalizedExpectedRevenue > 0 ? normalizedAmountPaid / normalizedExpectedRevenue : 0;
	const expectedProfit = roundMoney(normalizedExpectedRevenue - normalizedCost);
	const actualPartsCost = roundMoney(normalizedPartsCost * recognitionRatio);
	const actualServiceCost = roundMoney(normalizedServiceCost * recognitionRatio);
	const actualCost = roundMoney(actualPartsCost + actualServiceCost);
	const actualProfit = roundMoney(normalizedAmountPaid - actualCost);

	return {
		expectedRevenue: normalizedExpectedRevenue,
		actualRevenue: normalizedAmountPaid,
		expectedProfit,
		actualProfit,
		actualPartsCost,
		actualServiceCost,
		actualCost,
		recognitionRatio,
	};
};

export const normalizeText = (value) => `${value ?? ""}`.trim();

export const toSafeDate = (value, fallback = null) => {
	if (!value && fallback) {
		return new Date(fallback);
	}
	if (!value) {
		return null;
	}
	const parsed = new Date(value);
	return Number.isNaN(parsed.getTime()) ? null : parsed;
};

export const toDateLabel = (value) => format(value, "yyyy-MM-dd");

export const toMonthLabel = (value) => format(value, "yyyy-MM");

export const toHourLabel = (hourNumber) => `${`${hourNumber}`.padStart(2, "0")}:00`;

export const toPeriodRange = (params = {}, defaults = {}) => {
	const fallbackStart = defaults.startDate || new Date();
	const fallbackEnd = defaults.endDate || fallbackStart;
	const startCandidate =
		params.startDate || params.from || params?.dateRange?.from || defaults.startDate || fallbackStart;
	const endCandidate = params.endDate || params.to || params?.dateRange?.to || defaults.endDate || fallbackEnd;

	const parsedStart = toSafeDate(startCandidate, fallbackStart);
	const parsedEnd = toSafeDate(endCandidate, fallbackEnd);
	if (!parsedStart || !parsedEnd) {
		throw new Error("validation.invalidReportDateRange");
	}
	const start = startOfDay(parsedStart);
	const end = endOfDay(parsedEnd);
	if (end.getTime() < start.getTime()) {
		throw new Error("validation.reportEndDateOnOrAfterStart");
	}

	return {
		start,
		end,
		filters: params?.filters || {},
	};
};

export const percentChange = (currentValue, previousValue) => {
	const current = toNumber(currentValue, 0);
	const previous = toNumber(previousValue, 0);
	const amount = roundMoney(current - previous);
	if (Math.abs(previous) < 0.000001) {
		return {
			amount,
			percent: current === 0 ? 0 : 100,
		};
	}
	return {
		amount,
		percent: roundMoney((amount / previous) * 100),
	};
};

export const serializeCsvValue = (value) => {
	const text = `${value ?? ""}`;
	if (text.includes(",") || text.includes("\n") || text.includes("\r") || text.includes('"')) {
		return `"${text.replaceAll('"', '""')}"`;
	}
	return text;
};

export const rowsToCsv = (rows) => rows.map((row) => row.map(serializeCsvValue).join(",")).join("\n");

export const sanitizeTableRows = (rows = [], limit = 2000) => {
	const sanitized = Array.isArray(rows) ? rows.filter(Boolean) : [];
	return sanitized.slice(0, Math.max(1, limit));
};

export const resolveUserCashierNames = (user) => {
	const names = new Set();
	const displayName = normalizeText(user?.displayName);
	const username = normalizeText(user?.username);
	if (displayName) {
		names.add(displayName.toLowerCase());
	}
	if (username) {
		names.add(username.toLowerCase());
	}
	return [...names];
};

export const tableColumnsFromRows = (rows = []) => {
	for (const row of rows) {
		if (row && typeof row === "object" && !Array.isArray(row)) {
			return Object.keys(row);
		}
	}
	return [];
};

export const flattenScalars = (value, prefix = "", output = []) => {
	if (value === null || value === undefined) {
		return output;
	}
	if (Array.isArray(value)) {
		return output;
	}
	if (typeof value === "object") {
		for (const [key, nested] of Object.entries(value)) {
			const nextPrefix = prefix ? `${prefix}.${key}` : key;
			flattenScalars(nested, nextPrefix, output);
		}
		return output;
	}
	output.push([prefix || "value", `${value}`]);
	return output;
};

export const collectObjectTables = (value, prefix = "", output = []) => {
	if (Array.isArray(value)) {
		const rows = value.filter((row) => row && typeof row === "object");
		if (rows.length > 0) {
			output.push({
				key: prefix || "table",
				rows,
			});
		}
		return output;
	}
	if (!value || typeof value !== "object") {
		return output;
	}
	for (const [key, nested] of Object.entries(value)) {
		const nextPrefix = prefix ? `${prefix}.${key}` : key;
		collectObjectTables(nested, nextPrefix, output);
	}
	return output;
};
