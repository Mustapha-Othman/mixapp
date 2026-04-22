import fs from "node:fs/promises";
import path from "node:path";
import {
	addDays,
	differenceInCalendarDays,
	eachDayOfInterval,
	endOfDay,
	endOfMonth,
	endOfYear,
	format,
	startOfDay,
	startOfMonth,
	startOfYear,
	subDays,
	subMonths,
	subYears,
} from "date-fns";
import { app, BrowserWindow } from "electron";
import { getPrismaClient } from "../database.js";
import { formatHumanDateTime } from "../lib/dateTime";
import { translate } from "../lib/lang";
import { getAppConfig } from "./configStore.js";

const REPORT_TITLE_KEYS = {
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
	"expense-report": "reportTitles.expenseReport",
	"supplier-purchasing": "reportTitles.supplierAndPurchasingReport",
	"supplier-debits": "reportTitles.supplierDebitsReport",
	"customer-revenue": "reportTitles.customerRevenueReport",
	"cashier-shift": "reportTitles.cashierShiftReport",
	"yearly-summary": "reportTitles.yearToDateAndAnnualSummary",
};

const normalizeUiLanguage = (language) => (language === "ar" ? "ar" : "en");
const tReport = (key, language = "en") =>
	translate(normalizeUiLanguage(language), key);
const formatReportText = (key, values = {}, language = "en") => {
	let text = tReport(key, language);
	for (const [name, value] of Object.entries(values)) {
		text = text.replaceAll(`{${name}}`, `${value ?? ""}`);
	}
	return text;
};
const getReportTitle = (reportType, language = "en") =>
	tReport(REPORT_TITLE_KEYS[reportType] || "main.report", language);

const CATEGORY_BUCKETS = ["Accessories", "Repair Parts", "Repair Services"];

const toNumber = (value, fallback = 0) => {
	const parsed = Number.parseFloat(`${value ?? ""}`);
	return Number.isFinite(parsed) ? parsed : fallback;
};

const roundMoney = (value) => Math.round(toNumber(value, 0) * 100) / 100;

const normalizeText = (value) => `${value ?? ""}`.trim();

const toSafeDate = (value, fallback = null) => {
	if (!value && fallback) {
		return new Date(fallback);
	}
	if (!value) {
		return null;
	}
	const parsed = new Date(value);
	return Number.isNaN(parsed.getTime()) ? null : parsed;
};

const toDateLabel = (value) => format(value, "yyyy-MM-dd");

const toMonthLabel = (value) => format(value, "yyyy-MM");

const toHourLabel = (hourNumber) => `${`${hourNumber}`.padStart(2, "0")}:00`;

const toPeriodRange = (params = {}, defaults = {}) => {
	const fallbackStart = defaults.startDate || new Date();
	const fallbackEnd = defaults.endDate || fallbackStart;
	const startCandidate =
		params.startDate ||
		params.from ||
		params?.dateRange?.from ||
		defaults.startDate ||
		fallbackStart;
	const endCandidate =
		params.endDate ||
		params.to ||
		params?.dateRange?.to ||
		defaults.endDate ||
		fallbackEnd;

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

const emptyCategoryRow = (category) => ({
	category,
	unitsSold: 0,
	gross: 0,
	discounts: 0,
	netRevenue: 0,
	cost: 0,
	grossProfit: 0,
	marginPercent: 0,
});

const bucketizeCategory = (categoryValue) => {
	const value = normalizeText(categoryValue).toLowerCase();
	if (!value) {
		return "Accessories";
	}
	if (
		value.includes("service") ||
		value.includes("repair service") ||
		value.includes("labor")
	) {
		return "Repair Services";
	}
	if (
		value.includes("part") ||
		value.includes("spare") ||
		value.includes("battery") ||
		value.includes("screen")
	) {
		return "Repair Parts";
	}
	return "Accessories";
};

const percentChange = (currentValue, previousValue) => {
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

const serializeCsvValue = (value) => {
	const text = `${value ?? ""}`;
	if (
		text.includes(",") ||
		text.includes("\n") ||
		text.includes("\r") ||
		text.includes('"')
	) {
		return `"${text.replaceAll('"', '""')}"`;
	}
	return text;
};

const rowsToCsv = (rows) =>
	rows.map((row) => row.map(serializeCsvValue).join(",")).join("\n");

const sanitizeTableRows = (rows = [], limit = 2000) => {
	const sanitized = Array.isArray(rows) ? rows.filter(Boolean) : [];
	return sanitized.slice(0, Math.max(1, limit));
};

const moneyFormat = (value, currencyCode = "EGP") =>
	new Intl.NumberFormat("en-EG", {
		style: "currency",
		currency: currencyCode,
		currencyDisplay: "symbol",
		minimumFractionDigits: 0,
		maximumFractionDigits: 2,
		useGrouping: true,
		notation: "standard",
		compactDisplay: "short",
		numberingSystem: "latn",
	}).format(toNumber(value, 0));

const resolveUserCashierNames = (user) => {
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

const tableColumnsFromRows = (rows = []) => {
	for (const row of rows) {
		if (row && typeof row === "object" && !Array.isArray(row)) {
			return Object.keys(row);
		}
	}
	return [];
};

const flattenScalars = (value, prefix = "", output = []) => {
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

const collectObjectTables = (value, prefix = "", output = []) => {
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

export class ReportService {
	constructor(options = {}) {
		this.dialog = options.dialog;
		this.getMainWindow =
			typeof options.getMainWindow === "function"
				? options.getMainWindow
				: () => null;
	}

	async getFinancialDashboard(params = {}, context = {}) {
		const prisma = await getPrismaClient();
		const now = new Date();
		const todayStart = startOfDay(now);
		const todayEnd = endOfDay(now);
		const yesterdayStart = startOfDay(subDays(now, 1));
		const yesterdayEnd = endOfDay(subDays(now, 1));

		const [todayOverview, yesterdayOverview, todayRepairs, yesterdayRepairs] =
			await Promise.all([
				this._fetchSalesOverview(prisma, todayStart, todayEnd, {
					cashierScope: this._resolveCashierScope(context?.user),
				}),
				this._fetchSalesOverview(prisma, yesterdayStart, yesterdayEnd, {
					cashierScope: this._resolveCashierScope(context?.user),
				}),
				this._fetchRepairAccrualOverview(prisma, todayStart, todayEnd, {
					cashierScope: this._resolveCashierScope(context?.user),
				}),
				this._fetchRepairAccrualOverview(prisma, yesterdayStart, yesterdayEnd, {
					cashierScope: this._resolveCashierScope(context?.user),
				}),
			]);

		const [
			todayExpenseRows,
			todaySalesCogsRows,
			todayRepairCogsRows,
			returnedCogsRows,
			commissionRows,
		] = await Promise.all([
			prisma.$queryRawUnsafe(
				`SELECT COALESCE(SUM("amount"), 0) as total
				 FROM "Expense"
				 WHERE "deletedAt" IS NULL
				   AND "paidAt" >= ?
				   AND "paidAt" <= ?`,
				todayStart.toISOString(),
				todayEnd.toISOString(),
			),
			prisma.$queryRawUnsafe(
				`SELECT COALESCE(SUM(si.quantity * COALESCE(si."unitCost", ii."costPrice")), 0) as total
				 FROM "SaleItem" si
				 JOIN "Sale" s ON s.id = si."saleId"
				 JOIN "InventoryItem" ii ON ii.id = si."inventoryItemId"
				 WHERE s.status = 'COMPLETED'
				   AND s."paidAt" >= ?
				   AND s."paidAt" <= ?`,
				todayStart.toISOString(),
				todayEnd.toISOString(),
			),
			prisma.$queryRawUnsafe(
				`SELECT COALESCE(SUM(rjp.quantity * COALESCE(ii."costPrice", 0)), 0) as total
				 FROM "RepairJobPart" rjp
				 LEFT JOIN "InventoryItem" ii ON ii.id = rjp."inventoryItemId"
				 JOIN "RepairJob" rj ON rj.id = rjp."repairJobId"
				 WHERE rj."deletedAt" IS NULL
				   AND rj.status IN ('DELIVERED', 'COMPLETED')
				   AND COALESCE(rj."deliveredAt", rj."completedAt", rj."createdAt") >= ?
				   AND COALESCE(rj."deliveredAt", rj."completedAt", rj."createdAt") <= ?`,
				todayStart.toISOString(),
				todayEnd.toISOString(),
			),
			prisma.$queryRawUnsafe(
				`SELECT COALESCE(SUM(ri.quantity * COALESCE(si."unitCost", ii."costPrice")), 0) as returnedCost
				 FROM "ReturnItem" ri
				 JOIN "Return" r ON r.id = ri."returnId"
				 JOIN "SaleItem" si ON si.id = ri."saleItemId"
				 JOIN "InventoryItem" ii ON ii.id = si."inventoryItemId"
				 WHERE r."createdAt" >= ?
				   AND r."createdAt" <= ?`,
				todayStart.toISOString(),
				todayEnd.toISOString(),
			),
			prisma.$queryRawUnsafe(
				`SELECT COALESCE(SUM(CASE WHEN type = 'EARN' THEN amount WHEN type = 'CLAWBACK' THEN -amount ELSE 0 END), 0) as amount
				 FROM "EmployeeLedger"
				 WHERE type IN ('EARN', 'CLAWBACK')
				   AND "createdAt" >= ?
				   AND "createdAt" <= ?`,
				todayStart.toISOString(),
				todayEnd.toISOString(),
			),
		]);

		const todayRevenue = roundMoney(
			todayOverview.netRevenueAfterRefunds + todayRepairs.revenue,
		);
		const netSalesCogs =
			toNumber(todaySalesCogsRows?.[0]?.total, 0) -
			toNumber(returnedCogsRows?.[0]?.returnedCost, 0);
		const todayProfit = roundMoney(
			todayRevenue -
				toNumber(todayExpenseRows?.[0]?.total, 0) -
				toNumber(commissionRows?.[0]?.amount, 0) -
				netSalesCogs -
				toNumber(todayRepairCogsRows?.[0]?.total, 0),
		);

		const yesterdayRevenue = roundMoney(
			yesterdayOverview.netRevenueAfterRefunds + yesterdayRepairs.revenue,
		);
		const todayMargin =
			todayRevenue > 0 ? roundMoney((todayProfit / todayRevenue) * 100) : 0;
		const todayTransactions =
			toNumber(todayOverview.transactionsCount, 0) +
			toNumber(todayRepairs.transactions, 0);
		const averageTicket =
			todayTransactions > 0 ? roundMoney(todayRevenue / todayTransactions) : 0;

		const [
			activeRepairsRows,
			readyRepairsRows,
			monthRevenueRows,
			monthExpenseRows,
			topWeekProductsRows,
			cashPositionRows,
			outstandingRows,
			lowStockRows,
			recentSalesRows,
		] = await Promise.all([
			prisma.$queryRawUnsafe(
				`SELECT COUNT(*) as total
					 FROM "RepairJob"
					 WHERE "deletedAt" IS NULL
					   AND status NOT IN ('DELIVERED', 'CANCELLED')`,
			),
			prisma.$queryRawUnsafe(
				`SELECT COUNT(*) as total
					 FROM "RepairJob"
					 WHERE "deletedAt" IS NULL
					   AND status = 'READY'`,
			),
			this._fetchRevenueComparisonByDay(prisma, now),
			this._fetchExpenseComparisonByDay(prisma, now),
			prisma.$queryRawUnsafe(
				`SELECT ii.name as productName,
					        ii.sku as sku,
					        SUM(si.quantity) as unitsSold,
					        SUM(si.subtotal) as revenue
					 FROM "SaleItem" si
					 JOIN "Sale" s ON s.id = si."saleId"
					 JOIN "InventoryItem" ii ON ii.id = si."inventoryItemId"
					 WHERE s.status = 'COMPLETED'
					   AND s."paidAt" >= ?
					   AND s."paidAt" <= ?
					 GROUP BY ii.id, ii.name, ii.sku
					 ORDER BY unitsSold DESC
					 LIMIT 5`,
				startOfDay(subDays(now, 6)).toISOString(),
				endOfDay(now).toISOString(),
			),
			prisma.$queryRawUnsafe(
				`SELECT
					   CASE
					     WHEN EXISTS(SELECT 1 FROM "cash_register_sessions" WHERE status = 'open')
					       THEN (
					         SELECT COALESCE(opening_float, 0)
					              + COALESCE(total_cash_sales, 0)
					              - COALESCE(total_refunds, 0)
					         FROM "cash_register_sessions"
					         WHERE status = 'open'
					         ORDER BY opened_at DESC
					         LIMIT 1
					       )
					     ELSE (
					         SELECT COALESCE(actual_cash, expected_cash, 0)
					         FROM "cash_register_sessions"
					         WHERE status = 'closed'
					         ORDER BY closed_at DESC
					         LIMIT 1
					       )
					   END as cashPosition`,
			),
			prisma.$queryRawUnsafe(
				`SELECT COALESCE(
					        SUM(
					        	CASE
					        		WHEN inv.id IS NOT NULL THEN COALESCE(inv."amountDue", 0)
					        		ELSE COALESCE(rj."finalCost", rj."estimatedCost", 0)
					        	END
					        ),
					        0
					      ) as total
					 FROM "RepairJob" rj
					 LEFT JOIN "Invoice" inv
					   ON inv."repairJobId" = rj.id
					  AND inv."deletedAt" IS NULL
					  AND inv.status != 'VOID'
					 WHERE rj."deletedAt" IS NULL
					   AND rj.status NOT IN ('DELIVERED', 'CANCELLED')`,
			),
			prisma.$queryRawUnsafe(
				`SELECT
					        COALESCE(SUM(CASE WHEN quantity <= "minQuantity" THEN 1 ELSE 0 END), 0) as count,
					        COALESCE(SUM(CASE WHEN quantity <= "minQuantity" THEN quantity * "sellPrice" ELSE 0 END), 0) as valueAtRisk,
					        COALESCE(SUM(quantity * "costPrice"), 0) as totalCost,
					        COALESCE(SUM(quantity * "sellPrice"), 0) as totalRetail
					 FROM "InventoryItem"
					 WHERE "deletedAt" IS NULL`,
			),
			prisma.$queryRawUnsafe(
				`SELECT s.id as saleId,
					        s."saleNumber" as saleNumber,
					        s."paidAt" as paidAt,
					        s."finalAmount" as finalAmount,
					        COALESCE(c.name, 'Walk-in') as customerName,
					        COALESCE(NULLIF(TRIM(s."cashierName"), ''), 'Unknown') as cashierName
					 FROM "Sale" s
					 LEFT JOIN "Customer" c ON c.id = s."customerId"
					 WHERE s.status = 'COMPLETED'
					 ORDER BY s."paidAt" DESC
					 LIMIT 5`,
			),
		]);

		const revenueVsYesterday = percentChange(todayRevenue, yesterdayRevenue);
		const cashPositionNow = roundMoney(
			cashPositionRows?.[0]?.cashPosition || 0,
		);
		const outstandingRepairValueNow = roundMoney(
			outstandingRows?.[0]?.total || 0,
		);
		const lowStockCountNow = toNumber(lowStockRows?.[0]?.count, 0);
		const lowStockValueAtRiskNow = roundMoney(
			lowStockRows?.[0]?.valueAtRisk || 0,
		);
		const statusTrend7Days = await this._buildDashboardStatusTrend7Days(
			prisma,
			now,
			{
				cashPosition: cashPositionNow,
				outstandingRepairValue: outstandingRepairValueNow,
				lowStockCount: lowStockCountNow,
				lowStockValueAtRisk: lowStockValueAtRiskNow,
			},
		);

		return {
			reportType: "financial-dashboard",
			period: {
				startDate: todayStart.toISOString(),
				endDate: todayEnd.toISOString(),
			},
			totalInventoryValueCost: roundMoney(lowStockRows?.[0]?.totalCost || 0),
			totalInventoryValueRetail: roundMoney(lowStockRows?.[0]?.totalRetail || 0),
			statusTrend7Days,
			topRow: {
				todayRevenue,
				todayRevenueVsYesterday: revenueVsYesterday,
				todayProfit,
				todayProfitMarginPercent: todayMargin,
				todayTransactions,
				averageTransactionValue: averageTicket,
				activeRepairs: toNumber(activeRepairsRows?.[0]?.total, 0),
				readyRepairsToday: toNumber(readyRepairsRows?.[0]?.total, 0),
			},
			middleRow: {
				revenueThisMonthVsLastMonth: monthRevenueRows,
				expensesThisMonthVsLastMonth: monthExpenseRows,
				topSellingProductsThisWeek: (topWeekProductsRows || []).map((row) => ({
					productName: row.productName,
					sku: row.sku,
					unitsSold: toNumber(row.unitsSold, 0),
					revenue: roundMoney(row.revenue),
				})),
			},
			bottomRow: {
				cashPositionNow,
				outstandingRepairValue: outstandingRepairValueNow,
				lowStockAlerts: {
					count: lowStockCountNow,
					valueAtRisk: lowStockValueAtRiskNow,
				},
				recentTransactions: (recentSalesRows || []).map((row) => ({
					saleId: toNumber(row.saleId, 0),
					saleNumber: row.saleNumber,
					paidAt: row.paidAt,
					customerName: row.customerName,
					cashierName: row.cashierName,
					amount: roundMoney(row.finalAmount),
				})),
			},
		};
	}

	async getDailySalesSummary(params = {}, context = {}) {
		const prisma = await getPrismaClient();
		const range = toPeriodRange(params, {
			startDate: startOfDay(new Date()),
			endDate: endOfDay(new Date()),
		});
		const cashierScope = this._resolveCashierScope(context?.user);
		const cashierUserId = toNumber(context?.user?.id, 0);
		const overview = await this._fetchSalesOverview(
			prisma,
			range.start,
			range.end,
			{
				cashierScope,
			},
		);
		const repairCollections = await this._fetchRepairAccrualOverview(
			prisma,
			range.start,
			range.end,
			{ cashierScope },
		);
		const cashierFilterSql =
			cashierScope.length > 0
				? ` AND LOWER(COALESCE(NULLIF(TRIM(s."cashierName"), ''), '')) IN (${cashierScope
						.map(() => "?")
						.join(", ")})`
				: "";
		const cashierFilterSqlDirect =
			cashierScope.length > 0
				? ` AND LOWER(COALESCE(NULLIF(TRIM("cashierName"), ''), '')) IN (${cashierScope
						.map(() => "?")
						.join(", ")})`
				: "";
		const repairCashierFilterSql =
			cashierScope.length > 0
				? ` AND LOWER(COALESCE(NULLIF(TRIM(inv."cashierName"), ''), '')) IN (${cashierScope
						.map(() => "?")
						.join(", ")})`
				: "";
		const sessionFilterSql =
			normalizeText(context?.user?.role).toUpperCase() === "CASHIER" &&
			cashierUserId > 0
				? ` AND opened_by = ?`
				: "";
		const [
			categoryRows,
			topProductsRows,
			repairsRows,
			hourlyRows,
			staffRows,
			paymentRows,
			splitRows,
			cashRefundRows,
			sessionRows,
		] = await Promise.all([
			this._fetchSalesCategoryBreakdown(prisma, range.start, range.end, {
				cashierScope,
			}),
			prisma.$queryRawUnsafe(
				`SELECT ii.name as productName,
				        ii.sku as sku,
				        SUM(si.quantity) as quantity,
				        AVG(si."unitPrice") as unitPrice,
				        SUM(si.subtotal) as total
				 FROM "SaleItem" si
				 JOIN "Sale" s ON s.id = si."saleId"
				 JOIN "InventoryItem" ii ON ii.id = si."inventoryItemId"
				 WHERE s.status = 'COMPLETED'
				   AND s."paidAt" >= ?
				   AND s."paidAt" <= ?
				   ${cashierFilterSql}
				 GROUP BY ii.id, ii.name, ii.sku
				 ORDER BY quantity DESC
				 LIMIT 10`,
				range.start.toISOString(),
				range.end.toISOString(),
				...cashierScope,
			),
			prisma.$queryRawUnsafe(
				`SELECT
				  (SELECT COUNT(*)
				     FROM "RepairJob" rj
				     LEFT JOIN "Invoice" inv ON inv."repairJobId" = rj.id AND inv."deletedAt" IS NULL AND inv.status != 'VOID'
				    WHERE rj."deletedAt" IS NULL
				      AND rj."receivedAt" >= ?
				      AND rj."receivedAt" <= ?
				      ${repairCashierFilterSql}) as opened,
				  (SELECT COUNT(*)
				     FROM "RepairJob" rj
				     LEFT JOIN "Invoice" inv ON inv."repairJobId" = rj.id AND inv."deletedAt" IS NULL AND inv.status != 'VOID'
				    WHERE rj."deletedAt" IS NULL
				      AND rj.status IN ('DELIVERED', 'COMPLETED')
				      AND COALESCE(rj."deliveredAt", rj."completedAt") >= ?
				      AND COALESCE(rj."deliveredAt", rj."completedAt") <= ?
				      ${repairCashierFilterSql}) as completed,
				  (SELECT COUNT(*)
				     FROM "RepairJob" rj
				     LEFT JOIN "Invoice" inv ON inv."repairJobId" = rj.id AND inv."deletedAt" IS NULL AND inv.status != 'VOID'
				    WHERE rj."deletedAt" IS NULL
				      AND rj.status NOT IN ('DELIVERED', 'CANCELLED')
				      AND rj."receivedAt" < ?
				      ${repairCashierFilterSql}) as inProgress,
				  (SELECT COALESCE(SUM(rj."finalCost"), 0)
				     FROM "RepairJob" rj
				     LEFT JOIN "Invoice" inv ON inv."repairJobId" = rj.id
				    WHERE rj."deletedAt" IS NULL
				      AND rj.status IN ('DELIVERED', 'COMPLETED')
				      AND COALESCE(rj."deliveredAt", rj."completedAt", rj."createdAt") >= ?
				      AND COALESCE(rj."deliveredAt", rj."completedAt", rj."createdAt") <= ?
				      ${repairCashierFilterSql}) as repairRevenue`,
				range.start.toISOString(),
				range.end.toISOString(),
				range.start.toISOString(),
				range.end.toISOString(),
				range.start.toISOString(),
				range.start.toISOString(),
				range.end.toISOString(),
				...cashierScope,
				...cashierScope,
				...cashierScope,
				...cashierScope,
			),
			prisma.$queryRawUnsafe(
				`SELECT CAST(strftime('%H', "paidAt") AS INTEGER) as hour,
				        COUNT(*) as transactions,
				        COALESCE(SUM("finalAmount"), 0) as revenue
				 FROM "Sale"
				 WHERE status = 'COMPLETED'
				   AND "paidAt" >= ?
				   AND "paidAt" <= ?
				   ${cashierFilterSqlDirect}
				 GROUP BY hour
				 ORDER BY hour ASC`,
				range.start.toISOString(),
				range.end.toISOString(),
				...cashierScope,
			),
			prisma.$queryRawUnsafe(
				`SELECT COALESCE(NULLIF(TRIM("cashierName"), ''), 'Unknown') as cashier,
				        SUM(CASE WHEN status = 'COMPLETED' THEN 1 ELSE 0 END) as transactions,
				        SUM(CASE WHEN status = 'COMPLETED' THEN "finalAmount" ELSE 0 END) as revenue,
				        SUM(CASE WHEN status = 'COMPLETED' THEN "discountAmount" ELSE 0 END) as discounts,
				        SUM(CASE WHEN status = 'VOIDED' THEN 1 ELSE 0 END) as refunds
				 FROM "Sale"
				 WHERE "paidAt" >= ?
				   AND "paidAt" <= ?
				   ${cashierFilterSqlDirect}
				 GROUP BY cashier
				 ORDER BY revenue DESC`,
				range.start.toISOString(),
				range.end.toISOString(),
				...cashierScope,
			),
			prisma.$queryRawUnsafe(
				`SELECT sp.method as method,
				        COALESCE(SUM(sp.amount), 0) as amount
				 FROM "SalePayment" sp
				 JOIN "Sale" s ON s.id = sp."saleId"
				 WHERE s.status = 'COMPLETED'
				   AND s."paidAt" >= ?
				   AND s."paidAt" <= ?
				   ${cashierFilterSql}
				 GROUP BY sp.method`,
				range.start.toISOString(),
				range.end.toISOString(),
				...cashierScope,
			),
			prisma.$queryRawUnsafe(
				`SELECT COUNT(*) as total
				 FROM (
				   SELECT sp."saleId"
				   FROM "SalePayment" sp
				   JOIN "Sale" s ON s.id = sp."saleId"
				   WHERE s.status = 'COMPLETED'
				     AND s."paidAt" >= ?
				     AND s."paidAt" <= ?
				     ${cashierFilterSql}
				   GROUP BY sp."saleId"
				   HAVING COUNT(*) > 1
				 ) splitSales`,
				range.start.toISOString(),
				range.end.toISOString(),
				...cashierScope,
			),
			prisma.$queryRawUnsafe(
				`SELECT COALESCE(SUM(sp.amount), 0) as total
				 FROM "SalePayment" sp
				 JOIN "Sale" s ON s.id = sp."saleId"
				 WHERE s.status = 'VOIDED'
				   AND sp.method = 'CASH'
				   AND s."paidAt" >= ?
				   AND s."paidAt" <= ?
				   ${cashierFilterSql}`,
				range.start.toISOString(),
				range.end.toISOString(),
				...cashierScope,
			),
			prisma.$queryRawUnsafe(
				`SELECT
				  COALESCE(SUM(opening_float), 0) as openingFloat,
				  COALESCE(SUM(actual_cash), 0) as actualCash,
				  COUNT(*) as sessions
				 FROM "cash_register_sessions"
				 WHERE opened_at >= ?
				   AND opened_at <= ?
				   ${sessionFilterSql}`,
				range.start.toISOString(),
				range.end.toISOString(),
				...(sessionFilterSql ? [cashierUserId] : []),
			),
		]);

		const categoryIndex = new Map(
			CATEGORY_BUCKETS.map((bucket) => [bucket, emptyCategoryRow(bucket)]),
		);
		for (const row of categoryRows) {
			const bucket = bucketizeCategory(row.category);
			const previous = categoryIndex.get(bucket) || emptyCategoryRow(bucket);
			const next = {
				...previous,
				unitsSold: previous.unitsSold + toNumber(row.unitsSold, 0),
				gross: roundMoney(previous.gross + toNumber(row.gross, 0)),
				discounts: roundMoney(previous.discounts + toNumber(row.discounts, 0)),
				netRevenue: roundMoney(
					previous.netRevenue + toNumber(row.netRevenue, 0),
				),
			};
			categoryIndex.set(bucket, next);
		}
		const categoryTable = CATEGORY_BUCKETS.map((bucket) =>
			categoryIndex.get(bucket),
		);
		const categoryTotals = categoryTable.reduce(
			(accumulator, row) => ({
				unitsSold: accumulator.unitsSold + toNumber(row.unitsSold, 0),
				gross: roundMoney(accumulator.gross + toNumber(row.gross, 0)),
				discounts: roundMoney(
					accumulator.discounts + toNumber(row.discounts, 0),
				),
				netRevenue: roundMoney(
					accumulator.netRevenue + toNumber(row.netRevenue, 0),
				),
			}),
			{ unitsSold: 0, gross: 0, discounts: 0, netRevenue: 0 },
		);

		const paymentBreakdown = {
			cashCollected: 0,
			cardCollected: 0,
			mobileCollected: 0,
			splitPaymentsCount: toNumber(splitRows?.[0]?.total, 0),
			totalsByMethod: [],
		};
		for (const row of paymentRows || []) {
			const method = normalizeText(row.method).toUpperCase();
			const amount = roundMoney(row.amount);
			paymentBreakdown.totalsByMethod.push({ method, amount });
			if (method === "CASH") {
				paymentBreakdown.cashCollected = roundMoney(
					paymentBreakdown.cashCollected + amount,
				);
			}
			if (method === "CARD") {
				paymentBreakdown.cardCollected = roundMoney(
					paymentBreakdown.cardCollected + amount,
				);
			}
			if (method === "TRANSFER" || method === "MOBILE") {
				paymentBreakdown.mobileCollected = roundMoney(
					paymentBreakdown.mobileCollected + amount,
				);
			}
		}

		const openingFloat = roundMoney(sessionRows?.[0]?.openingFloat || 0);
		const actualCashCounted =
			toNumber(sessionRows?.[0]?.sessions, 0) > 0
				? roundMoney(sessionRows?.[0]?.actualCash || 0)
				: null;
		const cashRefunds = roundMoney(cashRefundRows?.[0]?.total || 0);
		const expectedCashInDrawer = roundMoney(
			openingFloat + paymentBreakdown.cashCollected - cashRefunds,
		);
		const cashDifference =
			actualCashCounted === null
				? null
				: roundMoney(actualCashCounted - expectedCashInDrawer);

		const hourlyMap = new Map();
		for (const row of hourlyRows || []) {
			hourlyMap.set(toNumber(row.hour, 0), {
				hour: toHourLabel(toNumber(row.hour, 0)),
				transactions: toNumber(row.transactions, 0),
				revenue: roundMoney(row.revenue),
			});
		}
		const hourlyBreakdown = Array.from(
			{ length: 24 },
			(_, hour) =>
				hourlyMap.get(hour) || {
					hour: toHourLabel(hour),
					transactions: 0,
					revenue: 0,
				},
		);

		return {
			reportType: "daily-sales-summary",
			period: {
				startDate: range.start.toISOString(),
				endDate: range.end.toISOString(),
			},
			header: await this._buildHeader(
				prisma,
				getReportTitle("daily-sales-summary"),
				context,
			),
			salesOverview: {
				transactionsCount: toNumber(overview.transactionsCount, 0),
				grossSales: roundMoney(overview.grossSales),
				totalDiscounts: roundMoney(overview.totalDiscounts),
				netSales: roundMoney(overview.netSales),
				totalTaxCollected: roundMoney(overview.totalTaxCollected),
				netRevenue: roundMoney(overview.netRevenue),
				totalRefundsIssued: roundMoney(overview.totalRefundsIssued),
				netRevenueAfterRefunds: roundMoney(overview.netRevenueAfterRefunds),
				repairRevenueCollected: roundMoney(repairCollections.revenue),
				totalRevenueIncludingRepairs: roundMoney(
					overview.netRevenue + repairCollections.revenue,
				),
				totalTransactionsIncludingRepairs:
					toNumber(overview.transactionsCount, 0) +
					toNumber(repairCollections.transactions, 0),
			},
			paymentBreakdown,
			cashRegisterReconciliation: {
				openingFloat,
				cashSalesToday: paymentBreakdown.cashCollected,
				cashRefundsToday: cashRefunds,
				expectedCashInDrawer,
				actualCashCounted,
				cashDifference,
				isBalanced:
					cashDifference === null ? null : Math.abs(cashDifference) < 0.009,
			},
			salesByCategory: {
				rows: categoryTable,
				total: {
					category: "Total",
					...categoryTotals,
				},
			},
			topProducts: (topProductsRows || []).map((row, index) => ({
				rank: index + 1,
				productName: row.productName,
				sku: row.sku,
				quantity: toNumber(row.quantity, 0),
				unitPrice: roundMoney(row.unitPrice),
				total: roundMoney(row.total),
			})),
			repairsSummary: {
				jobsOpened: toNumber(repairsRows?.[0]?.opened, 0),
				jobsCompleted: toNumber(repairsRows?.[0]?.completed, 0),
				jobsInProgress: toNumber(repairsRows?.[0]?.inProgress, 0),
				revenueFromCompletedRepairs: roundMoney(
					repairsRows?.[0]?.repairRevenue || 0,
				),
			},
			hourlySalesBreakdown: hourlyBreakdown,
			staffPerformance: (staffRows || []).map((row) => ({
				cashier: row.cashier,
				transactions: toNumber(row.transactions, 0),
				revenue: roundMoney(row.revenue),
				discountsGiven: roundMoney(row.discounts),
				refunds: toNumber(row.refunds, 0),
			})),
		};
	}

	async getWeeklyReport(params = {}, context = {}) {
		const now = new Date();
		const range = toPeriodRange(params, {
			startDate: startOfDay(subDays(now, 6)),
			endDate: endOfDay(now),
		});
		const daily = await this.getDailySalesSummary(
			{
				startDate: range.start,
				endDate: range.end,
			},
			context,
		);
		const prisma = await getPrismaClient();

		const [dailyRevenueRows, newCustomersRows, repairRatioRows] =
			await Promise.all([
				prisma.$queryRawUnsafe(
					`SELECT day,
				        COALESCE(SUM(transactions), 0) as transactions,
				        COALESCE(SUM(revenue), 0) as revenue
				 FROM (
				   SELECT DATE("paidAt") as day,
				          COUNT(*) as transactions,
				          COALESCE(SUM("finalAmount"), 0) as revenue
				   FROM "Sale"
				   WHERE status = 'COMPLETED'
				     AND "paidAt" >= ?
				     AND "paidAt" <= ?
				   GROUP BY DATE("paidAt")
				   UNION ALL
				   SELECT DATE(COALESCE(rj."deliveredAt", rj."completedAt", rj."createdAt")) as day,
				          COUNT(*) as transactions,
				          COALESCE(SUM(rj."finalCost"), 0) as revenue
				   FROM "RepairJob" rj
				   WHERE rj.status IN ('DELIVERED', 'COMPLETED')
				     AND rj."deletedAt" IS NULL
				     AND COALESCE(rj."deliveredAt", rj."completedAt", rj."createdAt") >= ?
				     AND COALESCE(rj."deliveredAt", rj."completedAt", rj."createdAt") <= ?
				   GROUP BY day
				 ) totals
				 GROUP BY day
				 ORDER BY day ASC`,
					range.start.toISOString(),
					range.end.toISOString(),
					range.start.toISOString(),
					range.end.toISOString(),
				),
				prisma.$queryRawUnsafe(
					`SELECT COUNT(*) as total
				 FROM "Customer"
				 WHERE "deletedAt" IS NULL
				   AND "createdAt" >= ?
				   AND "createdAt" <= ?`,
					range.start.toISOString(),
					range.end.toISOString(),
				),
				prisma.$queryRawUnsafe(
					`SELECT
				  (SELECT COUNT(*) FROM "RepairJob" WHERE "deletedAt" IS NULL AND "receivedAt" >= ? AND "receivedAt" <= ?) as opened,
				  (SELECT COUNT(*) FROM "RepairJob" WHERE "deletedAt" IS NULL AND status = 'DELIVERED' AND COALESCE("deliveredAt", "completedAt") >= ? AND COALESCE("deliveredAt", "completedAt") <= ?) as completed`,
					range.start.toISOString(),
					range.end.toISOString(),
					range.start.toISOString(),
					range.end.toISOString(),
				),
			]);

		const totalDays = Math.max(
			1,
			differenceInCalendarDays(range.end, range.start) + 1,
		);
		const previousEnd = endOfDay(subDays(range.start, 1));
		const previousStart = startOfDay(subDays(previousEnd, totalDays - 1));
		const previous = await this._fetchSalesOverview(
			prisma,
			previousStart,
			previousEnd,
		);
		const previousRepairCollections = await this._fetchRepairAccrualOverview(
			prisma,
			previousStart,
			previousEnd,
		);

		const dailyRevenueMap = new Map();
		for (const row of dailyRevenueRows || []) {
			dailyRevenueMap.set(row.day, {
				day: row.day,
				revenue: roundMoney(row.revenue),
				transactions: toNumber(row.transactions, 0),
			});
		}
		const dayByDayRevenue = eachDayOfInterval({
			start: range.start,
			end: range.end,
		}).map((dayDate) => {
			const label = toDateLabel(dayDate);
			const existing = dailyRevenueMap.get(label);
			return (
				existing || {
					day: label,
					revenue: 0,
					transactions: 0,
				}
			);
		});

		const sortedByRevenue = [...dayByDayRevenue].sort(
			(a, b) => b.revenue - a.revenue,
		);
		const bestDay = sortedByRevenue[0] || null;
		const worstDay = sortedByRevenue[sortedByRevenue.length - 1] || null;
		const currentTotalRevenue = roundMoney(
			toNumber(
				daily.salesOverview.totalRevenueIncludingRepairs,
				daily.salesOverview.netRevenue,
			),
		);
		const currentTotalTransactions = toNumber(
			daily.salesOverview.totalTransactionsIncludingRepairs,
			daily.salesOverview.transactionsCount,
		);
		const previousTotalRevenue = roundMoney(
			previous.netRevenue + previousRepairCollections.revenue,
		);
		const previousTotalTransactions =
			toNumber(previous.transactionsCount, 0) +
			toNumber(previousRepairCollections.transactions, 0);
		const currentAverageTicket =
			currentTotalTransactions > 0
				? roundMoney(currentTotalRevenue / currentTotalTransactions)
				: 0;
		const previousAverageTicket =
			previousTotalTransactions > 0
				? roundMoney(previousTotalRevenue / previousTotalTransactions)
				: 0;

		return {
			reportType: "weekly-report",
			period: {
				startDate: range.start.toISOString(),
				endDate: range.end.toISOString(),
			},
			header: await this._buildHeader(
				prisma,
				getReportTitle("weekly-report"),
				context,
			),
			dailySummary: daily,
			dayByDayRevenue,
			bestDay,
			worstDay,
			weekOverWeekComparison: {
				revenueChange: percentChange(currentTotalRevenue, previousTotalRevenue),
				transactionsChange: percentChange(
					currentTotalTransactions,
					previousTotalTransactions,
				),
				averageTransactionValueChange: percentChange(
					currentAverageTicket,
					previousAverageTicket,
				),
			},
			newCustomersAcquired: toNumber(newCustomersRows?.[0]?.total, 0),
			repairJobsOpenedVsCompleted: {
				opened: toNumber(repairRatioRows?.[0]?.opened, 0),
				completed: toNumber(repairRatioRows?.[0]?.completed, 0),
				ratio:
					toNumber(repairRatioRows?.[0]?.opened, 0) > 0
						? roundMoney(
								toNumber(repairRatioRows?.[0]?.completed, 0) /
									toNumber(repairRatioRows?.[0]?.opened, 0),
							)
						: 0,
			},
		};
	}

	async getMonthlyProfitLossStatement(params = {}, context = {}) {
		const now = new Date();
		const range = toPeriodRange(params, {
			startDate: startOfMonth(now),
			endDate: endOfMonth(now),
		});
		const prisma = await getPrismaClient();
		const statement = await this._buildProfitLossStatement(
			prisma,
			range.start,
			range.end,
		);

		const lastMonthDate = subMonths(range.start, 1);
		const sameMonthLastYearDate = subYears(range.start, 1);
		const [lastMonthStatement, sameMonthLastYearStatement] = await Promise.all([
			this._buildProfitLossStatement(
				prisma,
				startOfMonth(lastMonthDate),
				endOfMonth(lastMonthDate),
			),
			this._buildProfitLossStatement(
				prisma,
				startOfMonth(sameMonthLastYearDate),
				endOfMonth(sameMonthLastYearDate),
			),
		]);

		return {
			reportType: "monthly-profit-loss",
			period: {
				startDate: range.start.toISOString(),
				endDate: range.end.toISOString(),
			},
			header: await this._buildHeader(
				prisma,
				getReportTitle("monthly-profit-loss"),
				context,
			),
			statement,
			monthOverMonthComparison: {
				thisMonth: this._statementSnapshot(statement),
				lastMonth: this._statementSnapshot(lastMonthStatement),
				sameMonthLastYear: this._statementSnapshot(sameMonthLastYearStatement),
			},
		};
	}

	async getIncomeStatement(params = {}, context = {}) {
		const now = new Date();
		const range = toPeriodRange(params, {
			startDate: startOfMonth(now),
			endDate: endOfDay(now),
		});
		const prisma = await getPrismaClient();
		const statement = await this._buildProfitLossStatement(
			prisma,
			range.start,
			range.end,
		);
		return {
			reportType: "income-statement",
			period: {
				startDate: range.start.toISOString(),
				endDate: range.end.toISOString(),
			},
			header: await this._buildHeader(
				prisma,
				getReportTitle("income-statement"),
				context,
			),
			statement,
		};
	}

	async getCashFlowReport(params = {}, context = {}) {
		const now = new Date();
		const range = toPeriodRange(params, {
			startDate: startOfMonth(now),
			endDate: endOfDay(now),
		});
		const prisma = await getPrismaClient();
		const startIso = range.start.toISOString();
		const endIso = range.end.toISOString();

		const [
			cashSalesRows,
			repairInflowsRows,
			refundRows,
			expenseRows,
			purchaseRows,
			paymentFlowRows,
			openingBalanceRows,
		] = await Promise.all([
			prisma.$queryRawUnsafe(
				`SELECT DATE(s."paidAt") as day,
				        COALESCE(SUM(sp.amount), 0) as amount
				 FROM "SalePayment" sp
				 JOIN "Sale" s ON s.id = sp."saleId"
				 WHERE s.status = 'COMPLETED'
				   AND sp.method = 'CASH'
				   AND s."paidAt" >= ?
				   AND s."paidAt" <= ?
				 GROUP BY day`,
				startIso,
				endIso,
			),
			prisma.$queryRawUnsafe(
				`SELECT DATE(COALESCE("paidAt", "createdAt")) as day,
					        COALESCE(SUM("amountPaid"), 0) as amount
					 FROM "Invoice"
					 WHERE "saleId" IS NULL
					   AND "deletedAt" IS NULL
					   AND status IN ('PAID', 'PARTIAL')
					   AND COALESCE("amountPaid", 0) > 0
				   AND COALESCE("paidAt", "createdAt") >= ?
				   AND COALESCE("paidAt", "createdAt") <= ?
				 GROUP BY day`,
				startIso,
				endIso,
			),
			prisma.$queryRawUnsafe(
				`SELECT DATE(s."paidAt") as day,
				        COALESCE(SUM(sp.amount), 0) as amount
				 FROM "SalePayment" sp
				 JOIN "Sale" s ON s.id = sp."saleId"
				 WHERE s.status = 'VOIDED'
				   AND sp.method = 'CASH'
				   AND s."paidAt" >= ?
				   AND s."paidAt" <= ?
				 GROUP BY day`,
				startIso,
				endIso,
			),
			prisma.$queryRawUnsafe(
				`SELECT DATE("paidAt") as day,
				        COALESCE(SUM("amount"), 0) as amount
				 FROM "Expense"
				 WHERE "deletedAt" IS NULL
				   AND "paidAt" >= ?
				   AND "paidAt" <= ?
				 GROUP BY day`,
				startIso,
				endIso,
			),
			prisma.$queryRawUnsafe(
				`SELECT DATE(COALESCE(po.paid_at, po."receivedAt", po."createdAt")) as day,
				        COALESCE(SUM(poi.quantity * poi."unitCost"), 0) as amount
				 FROM "PurchaseOrder" po
				 JOIN "PurchaseOrderItem" poi ON poi."purchaseOrderId" = po.id
				 WHERE COALESCE(po.is_paid, 1) = 1
				   AND COALESCE(po.paid_at, po."receivedAt", po."createdAt") >= ?
				   AND COALESCE(po.paid_at, po."receivedAt", po."createdAt") <= ?
				 GROUP BY day`,
				startIso,
				endIso,
			),
			prisma.$queryRawUnsafe(
				`SELECT sp.method as method,
				        COALESCE(SUM(CASE WHEN s.status = 'COMPLETED' THEN sp.amount ELSE 0 END), 0) as inflow,
				        COALESCE(SUM(CASE WHEN s.status = 'VOIDED' THEN sp.amount ELSE 0 END), 0) as outflow
				 FROM "SalePayment" sp
				 JOIN "Sale" s ON s.id = sp."saleId"
				 WHERE s."paidAt" >= ?
				   AND s."paidAt" <= ?
				 GROUP BY sp.method`,
				startIso,
				endIso,
			),
			prisma.$queryRawUnsafe(
				`SELECT COALESCE(actual_cash, expected_cash, 0) as balance
				 FROM "cash_register_sessions"
				 WHERE status = 'closed'
				   AND closed_at < ?
				 ORDER BY closed_at DESC
				 LIMIT 1`,
				startIso,
			),
		]);

		const cashSalesMap = new Map(
			(cashSalesRows || []).map((row) => [row.day, roundMoney(row.amount)]),
		);
		const repairInflowsMap = new Map(
			(repairInflowsRows || []).map((row) => [row.day, roundMoney(row.amount)]),
		);
		const refundMap = new Map(
			(refundRows || []).map((row) => [row.day, roundMoney(row.amount)]),
		);
		const expenseMap = new Map(
			(expenseRows || []).map((row) => [row.day, roundMoney(row.amount)]),
		);
		const purchaseMap = new Map(
			(purchaseRows || []).map((row) => [row.day, roundMoney(row.amount)]),
		);

		let runningBalance = roundMoney(openingBalanceRows?.[0]?.balance || 0);
		const dailyNetRows = [];
		for (const dayDate of eachDayOfInterval({
			start: range.start,
			end: range.end,
		})) {
			const day = toDateLabel(dayDate);
			const cashFromSales = cashSalesMap.get(day) || 0;
			const cashFromRepairs = repairInflowsMap.get(day) || 0;
			const otherCashReceived = 0;
			const cashRefunds = refundMap.get(day) || 0;
			const expensesPaid = expenseMap.get(day) || 0;
			const stockPurchasesPaid = purchaseMap.get(day) || 0;
			const inflow = roundMoney(
				cashFromSales + cashFromRepairs + otherCashReceived,
			);
			const outflow = roundMoney(
				cashRefunds + expensesPaid + stockPurchasesPaid,
			);
			const net = roundMoney(inflow - outflow);
			runningBalance = roundMoney(runningBalance + net);
			dailyNetRows.push({
				day,
				cashFromSales,
				cashFromRepairs,
				otherCashReceived,
				cashRefunds,
				expensesPaid,
				stockPurchasesPaid,
				netCashFlow: net,
				runningBalance,
			});
		}

		let cashIn = 0;
		let cashOut = 0;
		let cardVolume = 0;
		let mobileVolume = 0;
		for (const row of paymentFlowRows || []) {
			const method = normalizeText(row.method).toUpperCase();
			const inflow = roundMoney(row.inflow);
			const outflow = roundMoney(row.outflow);
			if (method === "CASH") {
				cashIn = roundMoney(cashIn + inflow);
				cashOut = roundMoney(cashOut + outflow);
			}
			if (method === "CARD") {
				cardVolume = roundMoney(cardVolume + inflow);
			}
			if (method === "TRANSFER" || method === "MOBILE") {
				mobileVolume = roundMoney(mobileVolume + inflow);
			}
		}

		const totalInflows = roundMoney(
			dailyNetRows.reduce(
				(sum, row) =>
					sum + row.cashFromSales + row.cashFromRepairs + row.otherCashReceived,
				0,
			),
		);
		const totalOutflows = roundMoney(
			dailyNetRows.reduce(
				(sum, row) =>
					sum + row.cashRefunds + row.expensesPaid + row.stockPurchasesPaid,
				0,
			),
		);

		return {
			reportType: "cash-flow",
			period: {
				startDate: range.start.toISOString(),
				endDate: range.end.toISOString(),
			},
			header: await this._buildHeader(
				prisma,
				getReportTitle("cash-flow"),
				context,
			),
			summary: {
				totalInflows,
				totalOutflows,
				netCashFlow: roundMoney(totalInflows - totalOutflows),
				openingBalance: roundMoney(openingBalanceRows?.[0]?.balance || 0),
				closingBalance: runningBalance,
			},
			dailyNetCashFlow: dailyNetRows,
			paymentMethodFlow: {
				cashIn,
				cashOut,
				cardVolume,
				mobileTransferVolume: mobileVolume,
			},
		};
	}

	async getSalesDetailReport(params = {}, context = {}) {
		const now = new Date();
		const range = toPeriodRange(params, {
			startDate: startOfMonth(now),
			endDate: endOfDay(now),
		});
		const prisma = await getPrismaClient();
		const filters = range.filters || {};
		const clauses = [`s."paidAt" >= ?`, `s."paidAt" <= ?`];
		const queryParams = [range.start.toISOString(), range.end.toISOString()];

		if (filters.status) {
			clauses.push(`s.status = ?`);
			queryParams.push(normalizeText(filters.status).toUpperCase());
		}

		if (filters.cashier) {
			clauses.push(
				`LOWER(COALESCE(NULLIF(TRIM(s."cashierName"), ''), 'unknown')) = ?`,
			);
			queryParams.push(normalizeText(filters.cashier).toLowerCase());
		}

		const cashierScope = this._resolveCashierScope(context?.user);
		if (cashierScope.length > 0) {
			clauses.push(
				`LOWER(COALESCE(NULLIF(TRIM(s."cashierName"), ''), '')) IN (${cashierScope
					.map(() => "?")
					.join(", ")})`,
			);
			queryParams.push(...cashierScope);
		}

		if (filters.paymentMethod) {
			clauses.push(
				`EXISTS (
					SELECT 1
					FROM "SalePayment" spx
					WHERE spx."saleId" = s.id
					  AND spx.method = ?
				)`,
			);
			queryParams.push(normalizeText(filters.paymentMethod).toUpperCase());
		}

		const whereSql = clauses.join(" AND ");
		const rows = await prisma.$queryRawUnsafe(
			`SELECT s.id as saleId,
			        s."saleNumber" as saleNumber,
			        s."paidAt" as paidAt,
			        s.status as status,
			        s."totalAmount" as subtotal,
			        s."discountAmount" as discount,
			        s."finalAmount" as total,
			        COALESCE(i."invoiceNumber", '-') as invoiceNumber,
			        COALESCE(i."taxAmount", 0) as tax,
			        COALESCE(c.name, 'Walk-in') as customer,
			        COALESCE(NULLIF(TRIM(s."cashierName"), ''), 'Unknown') as cashier,
			        COALESCE(itemStat.itemsCount, 0) as itemsCount
			 FROM "Sale" s
			 LEFT JOIN "Invoice" i ON i."saleId" = s.id AND i."deletedAt" IS NULL
			 LEFT JOIN "Customer" c ON c.id = s."customerId"
			 LEFT JOIN (
			   SELECT "saleId", SUM(quantity) as itemsCount
			   FROM "SaleItem"
			   GROUP BY "saleId"
			 ) itemStat ON itemStat."saleId" = s.id
			 WHERE ${whereSql}
			 ORDER BY s."paidAt" DESC`,
			...queryParams,
		);

		const saleIds = (rows || [])
			.map((row) => toNumber(row.saleId, 0))
			.filter(Boolean);
		let itemsBySaleId = new Map();
		let paymentMethodsBySaleId = new Map();
		if (saleIds.length > 0) {
			const placeholders = saleIds.map(() => "?").join(", ");
			const [itemRows, paymentRows] = await Promise.all([
				prisma.$queryRawUnsafe(
					`SELECT si."saleId" as saleId,
					        ii.name as product,
					        ii.sku as sku,
					        si.quantity as quantity,
					        si."unitPrice" as unitPrice,
					        si.subtotal as subtotal
					 FROM "SaleItem" si
					 JOIN "InventoryItem" ii ON ii.id = si."inventoryItemId"
					 WHERE si."saleId" IN (${placeholders})
					 ORDER BY si.id ASC`,
					...saleIds,
				),
				prisma.$queryRawUnsafe(
					`SELECT "saleId" as saleId,
					        GROUP_CONCAT(method, '+') as methods
					 FROM "SalePayment"
					 WHERE "saleId" IN (${placeholders})
					 GROUP BY "saleId"`,
					...saleIds,
				),
			]);
			itemsBySaleId = new Map();
			for (const item of itemRows || []) {
				const key = toNumber(item.saleId, 0);
				const collection = itemsBySaleId.get(key) || [];
				collection.push({
					product: item.product,
					sku: item.sku,
					quantity: toNumber(item.quantity, 0),
					unitPrice: roundMoney(item.unitPrice),
					subtotal: roundMoney(item.subtotal),
				});
				itemsBySaleId.set(key, collection);
			}
			paymentMethodsBySaleId = new Map(
				(paymentRows || []).map((row) => [
					toNumber(row.saleId, 0),
					normalizeText(row.methods) || "-",
				]),
			);
		}

		const ledgerRows = (rows || []).map((row) => {
			const saleId = toNumber(row.saleId, 0);
			return {
				saleId,
				dateTime: row.paidAt,
				invoiceNumber: row.invoiceNumber,
				saleNumber: row.saleNumber,
				customer: row.customer,
				cashier: row.cashier,
				items: toNumber(row.itemsCount, 0),
				subtotal: roundMoney(row.subtotal),
				discount: roundMoney(row.discount),
				tax: roundMoney(row.tax),
				total: roundMoney(row.total),
				paymentMethod: paymentMethodsBySaleId.get(saleId) || "-",
				status: row.status,
				itemizedProducts: itemsBySaleId.get(saleId) || [],
			};
		});

		const totals = ledgerRows.reduce(
			(accumulator, row) => ({
				transactions: accumulator.transactions + 1,
				subtotal: roundMoney(accumulator.subtotal + row.subtotal),
				discount: roundMoney(accumulator.discount + row.discount),
				tax: roundMoney(accumulator.tax + row.tax),
				total: roundMoney(accumulator.total + row.total),
			}),
			{ transactions: 0, subtotal: 0, discount: 0, tax: 0, total: 0 },
		);

		return {
			reportType: "sales-detail",
			period: {
				startDate: range.start.toISOString(),
				endDate: range.end.toISOString(),
			},
			filters,
			header: await this._buildHeader(
				prisma,
				getReportTitle("sales-detail"),
				context,
			),
			rows: ledgerRows,
			totals,
		};
	}

	async getProductPerformanceReport(params = {}, context = {}) {
		const now = new Date();
		const range = toPeriodRange(params, {
			startDate: startOfMonth(now),
			endDate: endOfDay(now),
		});
		const prisma = await getPrismaClient();
		const rows = await prisma.$queryRawUnsafe(
			`SELECT ii.id as productId,
			        ii.name as productName,
			        ii.sku as sku,
			        ii.category as category,
			        ii.quantity as stockRemaining,
			        ii."costPrice" as costPrice,
			        ii."sellPrice" as sellPrice,
			        COALESCE(SUM(CASE WHEN s.status = 'COMPLETED' AND s."paidAt" >= ? AND s."paidAt" <= ? THEN si.quantity ELSE 0 END), 0) as unitsSold,
			        COALESCE(SUM(CASE WHEN s.status = 'COMPLETED' AND s."paidAt" >= ? AND s."paidAt" <= ? THEN si.subtotal ELSE 0 END), 0) as revenue
			 FROM "InventoryItem" ii
			 LEFT JOIN "SaleItem" si ON si."inventoryItemId" = ii.id
			 LEFT JOIN "Sale" s ON s.id = si."saleId"
			 WHERE ii."deletedAt" IS NULL
			 GROUP BY ii.id, ii.name, ii.sku, ii.category, ii.quantity, ii."costPrice", ii."sellPrice"
			 ORDER BY ii.name ASC`,
			range.start.toISOString(),
			range.end.toISOString(),
			range.start.toISOString(),
			range.end.toISOString(),
		);

		const performanceRows = (rows || []).map((row) => {
			const unitsSold = toNumber(row.unitsSold, 0);
			const costPerUnit = toNumber(row.costPrice, 0);
			const revenue = roundMoney(row.revenue);
			const cost = roundMoney(unitsSold * costPerUnit);
			const grossProfit = roundMoney(revenue - cost);
			const marginPercent =
				revenue > 0 ? roundMoney((grossProfit / revenue) * 100) : 0;
			const stockValue = roundMoney(
				toNumber(row.stockRemaining, 0) * costPerUnit,
			);
			return {
				productId: toNumber(row.productId, 0),
				product: row.productName,
				sku: row.sku,
				category: row.category,
				unitsSold,
				revenue,
				cost,
				grossProfit,
				marginPercent,
				stockRemaining: toNumber(row.stockRemaining, 0),
				stockValue,
				deadStock: unitsSold === 0,
				negativeMargin: grossProfit < 0,
			};
		});

		const sortBy = normalizeText(range.filters.sortBy).toLowerCase();
		const sortedRows = [...performanceRows];
		if (sortBy === "mostprofitable") {
			sortedRows.sort((a, b) => b.grossProfit - a.grossProfit);
		} else if (sortBy === "highestmargin") {
			sortedRows.sort((a, b) => b.marginPercent - a.marginPercent);
		} else if (sortBy === "lowestmargin") {
			sortedRows.sort((a, b) => a.marginPercent - b.marginPercent);
		} else {
			sortedRows.sort((a, b) => b.unitsSold - a.unitsSold);
		}

		const categorySummaryMap = new Map();
		for (const row of performanceRows) {
			const bucket = bucketizeCategory(row.category);
			const previous = categorySummaryMap.get(bucket) || {
				category: bucket,
				totalUnits: 0,
				totalRevenue: 0,
				totalCost: 0,
				grossProfit: 0,
				marginPercent: 0,
			};
			const nextRevenue = roundMoney(previous.totalRevenue + row.revenue);
			const nextCost = roundMoney(previous.totalCost + row.cost);
			const nextProfit = roundMoney(nextRevenue - nextCost);
			categorySummaryMap.set(bucket, {
				category: bucket,
				totalUnits: previous.totalUnits + row.unitsSold,
				totalRevenue: nextRevenue,
				totalCost: nextCost,
				grossProfit: nextProfit,
				marginPercent:
					nextRevenue > 0 ? roundMoney((nextProfit / nextRevenue) * 100) : 0,
			});
		}

		return {
			reportType: "product-performance",
			period: {
				startDate: range.start.toISOString(),
				endDate: range.end.toISOString(),
			},
			filters: range.filters,
			header: await this._buildHeader(
				prisma,
				getReportTitle("product-performance"),
				context,
			),
			rows: sortedRows,
			categorySummary: [...categorySummaryMap.values()],
			highlights: {
				deadStockCount: sortedRows.filter((row) => row.deadStock).length,
				negativeMarginCount: sortedRows.filter((row) => row.negativeMargin)
					.length,
			},
		};
	}

	async getRepairJobsFinancialReport(params = {}, context = {}) {
		const now = new Date();
		const range = toPeriodRange(params, {
			startDate: startOfMonth(now),
			endDate: endOfDay(now),
		});
		const prisma = await getPrismaClient();
		const clauses = [
			`rj."deletedAt" IS NULL`,
			`COALESCE(rj."deliveredAt", rj."completedAt", rj."createdAt") >= ?`,
			`COALESCE(rj."deliveredAt", rj."completedAt", rj."createdAt") <= ?`,
		];
		const queryParams = [range.start.toISOString(), range.end.toISOString()];

		const userRole = normalizeText(context?.user?.role).toUpperCase();
		if (userRole === "TECHNICIAN") {
			const techNames = resolveUserCashierNames(context?.user);
			if (techNames.length > 0) {
				clauses.push(
					`LOWER(COALESCE(t.name, '')) IN (${techNames.map(() => "?").join(", ")})`,
				);
				queryParams.push(...techNames);
			}
		}

		const rows = await prisma.$queryRawUnsafe(
			`SELECT rj.id as repairId,
			        rj."ticketNumber" as ticketNumber,
			        COALESCE(c.name, 'Unknown') as customer,
			        (COALESCE(rj."deviceBrand", '') || ' ' || COALESCE(rj."deviceModel", '')) as device,
			        COALESCE(t.name, 'Unassigned') as technician,
			        rj."receivedAt" as openedAt,
			        COALESCE(rj."deliveredAt", rj."completedAt") as completedAt,
			        rj.status as status,
			        COALESCE(parts.partsCost, 0) as partsCost,
			        COALESCE(commissions.commissionCost, 0) as commissionCost,
			        COALESCE(rj."laborCost", 0) as laborCharge,
			        COALESCE(rj."finalCost", 0) as totalCharged
			 FROM "RepairJob" rj
			 LEFT JOIN "Customer" c ON c.id = rj."customerId"
			 LEFT JOIN "Technician" t ON t.id = rj."assignedTechnicianId"
			 LEFT JOIN (
			   SELECT rjp."repairJobId", COALESCE(SUM(rjp.quantity * COALESCE(ii."costPrice", 0)), 0) as partsCost
			   FROM "RepairJobPart" rjp
			   LEFT JOIN "InventoryItem" ii ON ii.id = rjp."inventoryItemId"
			   GROUP BY rjp."repairJobId"
			 ) parts ON parts."repairJobId" = rj.id
			 LEFT JOIN (
			   SELECT "repairJobId", COALESCE(SUM(CASE WHEN type = 'EARN' THEN amount WHEN type = 'CLAWBACK' THEN -amount ELSE 0 END), 0) as commissionCost
			   FROM "EmployeeLedger"
			   GROUP BY "repairJobId"
			 ) commissions ON commissions."repairJobId" = rj.id
			 WHERE ${clauses.join(" AND ")}
			 ORDER BY COALESCE(rj."deliveredAt", rj."completedAt", rj."createdAt") DESC`,
			...queryParams,
		);

		const tableRows = (rows || []).map((row) => {
			const partsCost = roundMoney(row.partsCost);
			const commissionCost = roundMoney(row.commissionCost);
			const laborCharge = roundMoney(row.laborCharge);
			const totalCharged = roundMoney(row.totalCharged);
			// Gross Profit from Job = Revenue - Direct Costs (Parts + Tech Commission)
			const profit = roundMoney(totalCharged - partsCost - commissionCost);
			const openedAt = row.openedAt;
			const completedAt = row.completedAt;
			const completionHours =
				openedAt && completedAt
					? roundMoney(
							(new Date(completedAt).getTime() - new Date(openedAt).getTime()) /
								(1000 * 60 * 60),
						)
					: null;
			return {
				repairId: toNumber(row.repairId, 0),
				ticketNumber: row.ticketNumber,
				customer: row.customer,
				device: row.device,
				technician: row.technician,
				openedAt,
				completedAt,
				partsCost,
				commissionCost,
				laborCharge,
				totalCharged,
				profit,
				status: row.status,
				completionHours,
			};
		});

		const totalJobs = tableRows.length;
		const completedJobs = tableRows.filter(
			(row) => row.status === "DELIVERED",
		).length;
		const totalRepairRevenue = roundMoney(
			tableRows.reduce((sum, row) => sum + row.totalCharged, 0),
		);
		const totalPartsCost = roundMoney(
			tableRows.reduce((sum, row) => sum + row.partsCost, 0),
		);
		const totalCommissionCost = roundMoney(
			tableRows.reduce((sum, row) => sum + row.commissionCost, 0),
		);
		const totalProfit = roundMoney(
			tableRows.reduce((sum, row) => sum + row.profit, 0),
		);
		const averageProfitPerJob =
			totalJobs > 0 ? roundMoney(totalProfit / totalJobs) : 0;
		const completionRows = tableRows.filter(
			(row) => row.completionHours !== null,
		);
		const averageCompletionTimeHours =
			completionRows.length > 0
				? roundMoney(
						completionRows.reduce(
							(sum, row) => sum + toNumber(row.completionHours, 0),
							0,
						) / completionRows.length,
					)
				: 0;

		const technicianBreakdownMap = new Map();
		for (const row of tableRows) {
			const key = row.technician || "Unassigned";
			const previous = technicianBreakdownMap.get(key) || {
				technician: key,
				jobsCompleted: 0,
				revenueGenerated: 0,
				partsUsedCost: 0,
				commissionPaid: 0,
				profit: 0,
			};
			technicianBreakdownMap.set(key, {
				technician: key,
				jobsCompleted:
					previous.jobsCompleted + (row.status === "DELIVERED" ? 1 : 0),
				revenueGenerated: roundMoney(
					previous.revenueGenerated + row.totalCharged,
				),
				partsUsedCost: roundMoney(previous.partsUsedCost + row.partsCost),
				commissionPaid: roundMoney(
					previous.commissionPaid + row.commissionCost,
				),
				profit: roundMoney(previous.profit + row.profit),
			});
		}

		return {
			reportType: "repair-jobs-financial",
			period: {
				startDate: range.start.toISOString(),
				endDate: range.end.toISOString(),
			},
			header: await this._buildHeader(
				prisma,
				getReportTitle("repair-jobs-financial"),
				context,
			),
			rows: tableRows,
			summary: {
				totalJobs,
				totalJobsCompleted: completedJobs,
				totalRepairRevenue,
				totalPartsCostUsed: totalPartsCost,
				totalCommissionCost,
				grossProfitFromRepairs: totalProfit,
				averageProfitPerJob,
				averageJobCompletionTimeHours: averageCompletionTimeHours,
			},
			technicianBreakdown: [...technicianBreakdownMap.values()],
		};
	}

	async getTaxReport(params = {}, context = {}) {
		const now = new Date();
		const range = toPeriodRange(params, {
			startDate: startOfMonth(now),
			endDate: endOfMonth(now),
		});
		const prisma = await getPrismaClient();
		const rows = await prisma.$queryRawUnsafe(
			`SELECT i."createdAt" as date,
			        i."invoiceNumber" as invoiceNumber,
			        COALESCE(c.name, 'Walk-in') as customer,
			        i.subtotal as subtotal,
			        i."discountAmount" as discountAmount,
			        i."taxRate" as taxRate,
			        i."taxAmount" as taxAmount,
			        i.total as total
			 FROM "Invoice" i
			 LEFT JOIN "Customer" c ON c.id = i."customerId"
			 WHERE i."deletedAt" IS NULL
			   AND i.status != 'VOID'
			   AND i."createdAt" >= ?
			   AND i."createdAt" <= ?
			 ORDER BY i."createdAt" ASC`,
			range.start.toISOString(),
			range.end.toISOString(),
		);

		const detailRows = (rows || []).map((row) => {
			const taxableAmount = roundMoney(
				Math.max(
					toNumber(row.subtotal, 0) - toNumber(row.discountAmount, 0),
					0,
				),
			);
			return {
				date: row.date,
				invoiceNumber: row.invoiceNumber,
				customer: row.customer,
				netAmount: taxableAmount,
				taxRate: roundMoney(row.taxRate),
				taxAmount: roundMoney(row.taxAmount),
				total: roundMoney(row.total),
			};
		});

		const totalGrossSales = roundMoney(
			detailRows.reduce((sum, row) => sum + row.total, 0),
		);
		const totalTaxableSales = roundMoney(
			detailRows
				.filter((row) => toNumber(row.taxRate, 0) > 0)
				.reduce((sum, row) => sum + row.netAmount, 0),
		);
		const totalNonTaxableSales = roundMoney(
			detailRows
				.filter((row) => toNumber(row.taxRate, 0) <= 0)
				.reduce((sum, row) => sum + row.netAmount, 0),
		);
		const taxByRateMap = new Map();
		for (const row of detailRows) {
			const rateKey = `${roundMoney(row.taxRate).toFixed(2)}%`;
			const previous = taxByRateMap.get(rateKey) || {
				taxRate: rateKey,
				taxableAmount: 0,
				taxAmount: 0,
			};
			taxByRateMap.set(rateKey, {
				taxRate: rateKey,
				taxableAmount: roundMoney(previous.taxableAmount + row.netAmount),
				taxAmount: roundMoney(previous.taxAmount + row.taxAmount),
			});
		}

		return {
			reportType: "tax-report",
			period: {
				startDate: range.start.toISOString(),
				endDate: range.end.toISOString(),
			},
			header: await this._buildHeader(
				prisma,
				getReportTitle("tax-report"),
				context,
			),
			summary: {
				totalGrossSales,
				totalTaxableSales,
				totalNonTaxableSales,
				totalTaxCollected: roundMoney(
					detailRows.reduce((sum, row) => sum + row.taxAmount, 0),
				),
			},
			taxCollectedByRate: [...taxByRateMap.values()],
			rows: detailRows,
		};
	}

	async getInventoryValuationReport(params = {}, context = {}) {
		const prisma = await getPrismaClient();
		const rows = await prisma.$queryRawUnsafe(
			`SELECT ii.id as productId,
			        ii.name as product,
			        ii.sku as sku,
			        ii.category as category,
			        ii.quantity as quantity,
			        ii."minQuantity" as minQuantity,
			        ii."costPrice" as costPrice,
			        ii."sellPrice" as retailPrice,
			        (
			          SELECT MAX(s."paidAt")
			          FROM "SaleItem" si
			          JOIN "Sale" s ON s.id = si."saleId"
			          WHERE si."inventoryItemId" = ii.id
			            AND s.status = 'COMPLETED'
			        ) as lastSoldAt
			 FROM "InventoryItem" ii
			 WHERE ii."deletedAt" IS NULL
			 ORDER BY ii.name ASC`,
		);

		const ninetyDaysAgo = subDays(new Date(), 90).getTime();
		const tableRows = (rows || []).map((row) => {
			const quantity = toNumber(row.quantity, 0);
			const costPrice = toNumber(row.costPrice, 0);
			const retailPrice = toNumber(row.retailPrice, 0);
			const stockValueCost = roundMoney(quantity * costPrice);
			const stockValueRetail = roundMoney(quantity * retailPrice);
			const potentialProfit = roundMoney(stockValueRetail - stockValueCost);
			const lastSoldAt = row.lastSoldAt
				? new Date(row.lastSoldAt).getTime()
				: null;
			const deadStock = !lastSoldAt || lastSoldAt < ninetyDaysAgo;
			const lowStock = quantity <= toNumber(row.minQuantity, 0);
			return {
				productId: toNumber(row.productId, 0),
				product: row.product,
				sku: row.sku,
				category: row.category,
				qtyInStock: quantity,
				costPrice: roundMoney(costPrice),
				retailPrice: roundMoney(retailPrice),
				stockValueCost,
				stockValueRetail,
				potentialProfit,
				deadStock,
				lowStock,
			};
		});

		const summary = {
			totalSkus: tableRows.length,
			totalUnitsInStock: tableRows.reduce(
				(sum, row) => sum + row.qtyInStock,
				0,
			),
			totalInventoryValueCost: roundMoney(
				tableRows.reduce((sum, row) => sum + row.stockValueCost, 0),
			),
			totalInventoryValueRetail: roundMoney(
				tableRows.reduce((sum, row) => sum + row.stockValueRetail, 0),
			),
			totalPotentialGrossProfit: roundMoney(
				tableRows.reduce((sum, row) => sum + row.potentialProfit, 0),
			),
			lowStockItemsCount: tableRows.filter((row) => row.lowStock).length,
			lowStockItemsValue: roundMoney(
				tableRows
					.filter((row) => row.lowStock)
					.reduce((sum, row) => sum + row.stockValueCost, 0),
			),
			deadStockItemsCount: tableRows.filter((row) => row.deadStock).length,
			deadStockItemsValue: roundMoney(
				tableRows
					.filter((row) => row.deadStock)
					.reduce((sum, row) => sum + row.stockValueCost, 0),
			),
		};

		return {
			reportType: "inventory-valuation",
			asOf: new Date().toISOString(),
			header: await this._buildHeader(
				prisma,
				getReportTitle("inventory-valuation"),
				context,
			),
			summary,
			rows: tableRows,
		};
	}

	async getExpenseReport(params = {}, context = {}) {
		const now = new Date();
		const range = toPeriodRange(params, {
			startDate: startOfMonth(now),
			endDate: endOfDay(now),
		});
		const prisma = await getPrismaClient();
		const [expenseRows, revenueRows] = await Promise.all([
			prisma.$queryRawUnsafe(
				`SELECT id,
				        "paidAt" as date,
				        category,
				        description,
				        amount,
				        "receiptPath" as receipt
				 FROM "Expense"
				 WHERE "deletedAt" IS NULL
				   AND "paidAt" >= ?
				   AND "paidAt" <= ?
				 ORDER BY "paidAt" DESC`,
				range.start.toISOString(),
				range.end.toISOString(),
			),
			prisma.$queryRawUnsafe(
				`SELECT
				  (SELECT COALESCE(SUM("finalAmount"), 0) FROM "Sale" WHERE status = 'COMPLETED' AND "paidAt" >= ? AND "paidAt" <= ?) as salesRevenue,
				  (SELECT COALESCE(SUM("amountPaid"), 0) FROM "Invoice" WHERE "saleId" IS NULL AND "deletedAt" IS NULL AND status IN ('PAID', 'PARTIAL') AND COALESCE("amountPaid", 0) > 0 AND COALESCE("paidAt", "createdAt") >= ? AND COALESCE("paidAt", "createdAt") <= ?) as repairRevenue`,
				range.start.toISOString(),
				range.end.toISOString(),
				range.start.toISOString(),
				range.end.toISOString(),
			),
		]);

		const rows = (expenseRows || []).map((row) => ({
			id: toNumber(row.id, 0),
			date: row.date,
			category: row.category,
			description: row.description,
			amount: roundMoney(row.amount),
			paidBy: null,
			receipt: row.receipt || null,
		}));

		const categoryTotalsMap = new Map();
		for (const row of rows) {
			const key = normalizeText(row.category) || "OTHER";
			categoryTotalsMap.set(
				key,
				roundMoney((categoryTotalsMap.get(key) || 0) + row.amount),
			);
		}
		const categoryTotals = [...categoryTotalsMap.entries()].map(
			([category, amount]) => ({
				category,
				amount,
			}),
		);

		const monthlyTrendMap = new Map();
		for (const row of rows) {
			const month = toMonthLabel(new Date(row.date));
			monthlyTrendMap.set(
				month,
				roundMoney((monthlyTrendMap.get(month) || 0) + row.amount),
			);
		}
		const monthlyTrend = [...monthlyTrendMap.entries()]
			.sort(([a], [b]) => a.localeCompare(b))
			.map(([month, amount]) => ({ month, amount }));

		const totalExpenses = roundMoney(
			rows.reduce((sum, row) => sum + row.amount, 0),
		);
		const totalRevenue = roundMoney(
			toNumber(revenueRows?.[0]?.salesRevenue, 0) +
				toNumber(revenueRows?.[0]?.repairRevenue, 0),
		);

		return {
			reportType: "expense-report",
			period: {
				startDate: range.start.toISOString(),
				endDate: range.end.toISOString(),
			},
			header: await this._buildHeader(
				prisma,
				getReportTitle("expense-report"),
				context,
			),
			rows,
			categoryTotals,
			monthOverMonthTrend: monthlyTrend,
			biggestExpenseCategories: [...categoryTotals].sort(
				(a, b) => b.amount - a.amount,
			),
			summary: {
				totalExpenses,
				totalRevenue,
				expensesToRevenueRatioPercent:
					totalRevenue > 0
						? roundMoney((totalExpenses / totalRevenue) * 100)
						: 0,
			},
		};
	}

	async getSupplierPurchasingReport(params = {}, context = {}) {
		const now = new Date();
		const range = toPeriodRange(params, {
			startDate: startOfMonth(now),
			endDate: endOfDay(now),
		});
		const prisma = await getPrismaClient();
		const [poRows, supplierSpendRows, productsRows, leadTimeRows] =
			await Promise.all([
				prisma.$queryRawUnsafe(
					`SELECT po.id as purchaseOrderId,
				        po."createdAt" as poDate,
				        po."receivedAt" as receivedDate,
				        po.status as status,
				        po."amountPaid" as amountPaid,
				        po."paymentStatus" as paymentStatus,
				        po.poNumber as poNumber,
				        COALESCE(s.name, 'Unknown') as supplier,
				        COALESCE(itemTotals.itemsCount, 0) as items,
				        COALESCE(itemTotals.totalCost, 0) as totalCost
				 FROM "PurchaseOrder" po
				 LEFT JOIN "Supplier" s ON s.id = po."supplierId"
				 LEFT JOIN (
				   SELECT "purchaseOrderId", SUM(quantity) as itemsCount, COALESCE(SUM(quantity * "unitCost"), 0) as totalCost
				   FROM "PurchaseOrderItem"
				   GROUP BY "purchaseOrderId"
				 ) itemTotals ON itemTotals."purchaseOrderId" = po.id
				 WHERE po."createdAt" >= ?
				   AND po."createdAt" <= ?
				 ORDER BY po."createdAt" DESC`,
					range.start.toISOString(),
					range.end.toISOString(),
				),
				prisma.$queryRawUnsafe(
					`SELECT COALESCE(s.name, 'Unknown') as supplier,
				        COALESCE(SUM(poi.quantity * poi."unitCost"), 0) as totalSpent
				 FROM "PurchaseOrder" po
				 JOIN "PurchaseOrderItem" poi ON poi."purchaseOrderId" = po.id
				 LEFT JOIN "Supplier" s ON s.id = po."supplierId"
				 WHERE po."createdAt" >= ?
				   AND po."createdAt" <= ?
				 GROUP BY supplier
				 ORDER BY totalSpent DESC`,
					range.start.toISOString(),
					range.end.toISOString(),
				),
				prisma.$queryRawUnsafe(
					`SELECT ii.name as product,
				        ii.sku as sku,
				        SUM(poi.quantity) as quantity,
				        COALESCE(SUM(poi.quantity * poi."unitCost"), 0) as totalCost
				 FROM "PurchaseOrderItem" poi
				 JOIN "PurchaseOrder" po ON po.id = poi."purchaseOrderId"
				 JOIN "InventoryItem" ii ON ii.id = poi."inventoryItemId"
				 WHERE po."createdAt" >= ?
				   AND po."createdAt" <= ?
				 GROUP BY ii.id, ii.name, ii.sku
				 ORDER BY quantity DESC
				 LIMIT 15`,
					range.start.toISOString(),
					range.end.toISOString(),
				),
				prisma.$queryRawUnsafe(
					`SELECT COALESCE(s.name, 'Unknown') as supplier,
				        AVG(julianday(po."receivedAt") - julianday(po."createdAt")) as avgLeadDays
				 FROM "PurchaseOrder" po
				 LEFT JOIN "Supplier" s ON s.id = po."supplierId"
				 WHERE po."receivedAt" IS NOT NULL
				   AND po."createdAt" >= ?
				   AND po."createdAt" <= ?
				 GROUP BY supplier
				 ORDER BY supplier ASC`,
					range.start.toISOString(),
					range.end.toISOString(),
				),
			]);

		const appConfig = getAppConfig();
		const purchasingBudget = roundMoney(
			appConfig?.purchasingMonthlyBudget || 0,
		);
		const totalSpend = roundMoney(
			(poRows || []).reduce((sum, row) => sum + toNumber(row.totalCost, 0), 0),
		);
		const totalDebits = roundMoney(
			(poRows || []).reduce((sum, row) => {
				const cost = toNumber(row.totalCost, 0);
				const paid = toNumber(row.amountPaid, 0);
				return sum + Math.max(0, cost - paid);
			}, 0),
		);

		return {
			reportType: "supplier-purchasing",
			period: {
				startDate: range.start.toISOString(),
				endDate: range.end.toISOString(),
			},
			header: await this._buildHeader(
				prisma,
				getReportTitle("supplier-purchasing"),
				context,
			),
			purchaseOrders: (poRows || []).map((row) => ({
				purchaseOrderId: toNumber(row.purchaseOrderId, 0),
				poDate: row.poDate,
				supplier: row.supplier,
				items: toNumber(row.items, 0),
				totalCost: roundMoney(row.totalCost),
				status: row.status,
				receivedDate: row.receivedDate,
				poNumber: row.poNumber,
				amountPaid: roundMoney(row.amountPaid),
				paymentStatus: row.paymentStatus || "UNPAID",
			})),
			totalSpentPerSupplier: (supplierSpendRows || []).map((row) => ({
				supplier: row.supplier,
				totalSpent: roundMoney(row.totalSpent),
			})),
			mostPurchasedProducts: (productsRows || []).map((row) => ({
				product: row.product,
				sku: row.sku,
				quantity: toNumber(row.quantity, 0),
				totalCost: roundMoney(row.totalCost),
			})),
			averageLeadTimePerSupplier: (leadTimeRows || []).map((row) => ({
				supplier: row.supplier,
				averageLeadDays: roundMoney(row.avgLeadDays),
			})),
			summary: {
				totalPurchasingSpend: totalSpend,
				purchasingBudget,
				budgetVariance: roundMoney(totalSpend - purchasingBudget),
				totalSupplierDebits: totalDebits,
			},
		};
	}

	async getSupplierDebitsReport(params = {}, context = {}) {
		const now = new Date();
		const range = toPeriodRange(params, {
			startDate: startOfMonth(now),
			endDate: endOfDay(now),
		});
		const prisma = await getPrismaClient();

		// For Debits, we look at ALL outstanding Purchase Orders, not just ones in the date range,
		// because a debit is a rolling balance until paid.
		const [poRows] = await Promise.all([
			prisma.$queryRawUnsafe(
				`SELECT po.id as purchaseOrderId,
				        po."createdAt" as poDate,
				        po."receivedAt" as receivedDate,
				        po.status as status,
				        po."amountPaid" as amountPaid,
				        po."paymentStatus" as paymentStatus,
				        po.poNumber as poNumber,
				        COALESCE(s.name, 'Unknown') as supplier,
				        COALESCE(s.id, 0) as supplierId,
				        COALESCE(itemTotals.totalCost, 0) as totalCost
				 FROM "PurchaseOrder" po
				 LEFT JOIN "Supplier" s ON s.id = po."supplierId"
				 LEFT JOIN (
				   SELECT "purchaseOrderId", COALESCE(SUM(quantity * "unitCost"), 0) as totalCost
				   FROM "PurchaseOrderItem"
				   GROUP BY "purchaseOrderId"
				 ) itemTotals ON itemTotals."purchaseOrderId" = po.id
				 WHERE po."paymentStatus" IN ('UNPAID', 'PARTIAL')
				   AND po.status != 'CANCELLED'
				 ORDER BY po."createdAt" ASC`,
			),
		]);

		const supplierDebitsMap = new Map();
		let totalSystemDebits = 0;

		const unpaidPOs = (poRows || [])
			.map((row) => {
				const cost = toNumber(row.totalCost, 0);
				const paid = toNumber(row.amountPaid, 0);
				const owed = Math.max(0, cost - paid);
				totalSystemDebits += owed;

				if (!supplierDebitsMap.has(row.supplierId)) {
					supplierDebitsMap.set(row.supplierId, {
						supplier: row.supplier,
						totalOwed: 0,
						poCount: 0,
					});
				}
				const sStats = supplierDebitsMap.get(row.supplierId);
				sStats.totalOwed += owed;
				sStats.poCount += 1;

				return {
					purchaseOrderId: toNumber(row.purchaseOrderId, 0),
					poDate: row.poDate,
					supplier: row.supplier,
					poNumber: row.poNumber,
					status: row.status,
					totalCost: roundMoney(cost),
					amountPaid: roundMoney(paid),
					owedBalance: roundMoney(owed),
					paymentStatus: row.paymentStatus || "UNPAID",
				};
			})
			.filter((po) => po.owedBalance > 0);

		const debitsPerSupplier = Array.from(supplierDebitsMap.values())
			.map((s) => ({
				supplier: s.supplier,
				totalOwed: roundMoney(s.totalOwed),
				unpaidPoCount: s.poCount,
			}))
			.sort((a, b) => b.totalOwed - a.totalOwed);

		return {
			reportType: "supplier-debits",
			period: {
				startDate: range.start.toISOString(),
				endDate: range.end.toISOString(),
			},
			header: await this._buildHeader(
				prisma,
				getReportTitle("supplier-debits"),
				context,
			),
			unpaidPurchaseOrders: unpaidPOs,
			debitsPerSupplier,
			summary: {
				totalSupplierDebits: roundMoney(totalSystemDebits),
				suppliersOwedCount: debitsPerSupplier.length,
				totalUnpaidPurchaseOrders: unpaidPOs.length,
			},
		};
	}

	async getCustomerRevenueReport(params = {}, context = {}) {
		const now = new Date();
		const range = toPeriodRange(params, {
			startDate: startOfMonth(now),
			endDate: endOfDay(now),
		});
		const prisma = await getPrismaClient();
		const [salesRows, repairRows, loyaltyRows, firstVisitRows, lifetimeRows] =
			await Promise.all([
				prisma.$queryRawUnsafe(
					`SELECT s."customerId" as customerId,
				        COUNT(*) as transactions,
				        COALESCE(SUM(s."finalAmount"), 0) as totalSpent,
				        MAX(s."paidAt") as lastVisit
				 FROM "Sale" s
				 WHERE s.status = 'COMPLETED'
				   AND s."customerId" IS NOT NULL
				   AND s."paidAt" >= ?
				   AND s."paidAt" <= ?
				 GROUP BY s."customerId"`,
					range.start.toISOString(),
					range.end.toISOString(),
				),
				prisma.$queryRawUnsafe(
					`SELECT i."customerId" as customerId,
				        COUNT(*) as repairs,
				        COALESCE(SUM(i."amountPaid"), 0) as repairRevenue,
				        MAX(COALESCE(i."paidAt", i."createdAt")) as lastRepairVisit
				 FROM "Invoice" i
				 WHERE i."repairJobId" IS NOT NULL
				   AND i."deletedAt" IS NULL
				   AND i.status IN ('PAID', 'PARTIAL')
				   AND COALESCE(i."amountPaid", 0) > 0
				   AND COALESCE(i."paidAt", i."createdAt") >= ?
				   AND COALESCE(i."paidAt", i."createdAt") <= ?
				 GROUP BY i."customerId"`,
					range.start.toISOString(),
					range.end.toISOString(),
				),
				prisma.$queryRawUnsafe(
					`SELECT "customerId" as customerId,
				        COALESCE(SUM(points), 0) as loyaltyPoints
				 FROM "LoyaltyLedger"
				 GROUP BY "customerId"`,
				),
				prisma.$queryRawUnsafe(
					`SELECT customerId,
				        MIN(eventAt) as firstVisit
				 FROM (
				   SELECT "customerId" as customerId, "paidAt" as eventAt
				   FROM "Sale"
				   WHERE status = 'COMPLETED' AND "customerId" IS NOT NULL
				   UNION ALL
				   SELECT "customerId" as customerId,
				          COALESCE("paidAt", "createdAt") as eventAt
				   FROM "Invoice"
				   WHERE "repairJobId" IS NOT NULL
				     AND "deletedAt" IS NULL
				     AND status IN ('PAID', 'PARTIAL')
				     AND COALESCE("amountPaid", 0) > 0
				 ) allEvents
				 WHERE customerId IS NOT NULL
				 GROUP BY customerId`,
				),
				prisma.$queryRawUnsafe(
					`SELECT customerId,
				        COUNT(*) as lifetimeTransactions,
				        COALESCE(SUM(amount), 0) as lifetimeRevenue
				 FROM (
				   SELECT "customerId" as customerId, "finalAmount" as amount
				   FROM "Sale"
				   WHERE status = 'COMPLETED' AND "customerId" IS NOT NULL
				   UNION ALL
				   SELECT "customerId" as customerId, "amountPaid" as amount
				   FROM "Invoice"
				   WHERE "repairJobId" IS NOT NULL
				     AND "deletedAt" IS NULL
				     AND status IN ('PAID', 'PARTIAL')
				     AND COALESCE("amountPaid", 0) > 0
				 ) revenues
				 GROUP BY customerId`,
				),
			]);

		const customerIds = new Set();
		for (const row of salesRows || []) {
			customerIds.add(toNumber(row.customerId, 0));
		}
		for (const row of repairRows || []) {
			customerIds.add(toNumber(row.customerId, 0));
		}
		const validCustomerIds = [...customerIds].filter((value) => value > 0);
		let customersById = new Map();
		if (validCustomerIds.length > 0) {
			const placeholders = validCustomerIds.map(() => "?").join(", ");
			const customerRows = await prisma.$queryRawUnsafe(
				`SELECT id, name
				 FROM "Customer"
				 WHERE id IN (${placeholders})`,
				...validCustomerIds,
			);
			customersById = new Map(
				(customerRows || []).map((row) => [toNumber(row.id, 0), row.name]),
			);
		}

		const salesById = new Map(
			(salesRows || []).map((row) => [toNumber(row.customerId, 0), row]),
		);
		const repairsById = new Map(
			(repairRows || []).map((row) => [toNumber(row.customerId, 0), row]),
		);
		const loyaltyById = new Map(
			(loyaltyRows || []).map((row) => [
				toNumber(row.customerId, 0),
				toNumber(row.loyaltyPoints, 0),
			]),
		);
		const firstVisitById = new Map(
			(firstVisitRows || []).map((row) => [
				toNumber(row.customerId, 0),
				row.firstVisit,
			]),
		);
		const lifetimeById = new Map(
			(lifetimeRows || []).map((row) => [toNumber(row.customerId, 0), row]),
		);

		const rows = validCustomerIds
			.map((customerId) => {
				const sales = salesById.get(customerId);
				const repairs = repairsById.get(customerId);
				const transactionCount =
					toNumber(sales?.transactions, 0) + toNumber(repairs?.repairs, 0);
				const totalSpent = roundMoney(
					toNumber(sales?.totalSpent, 0) + toNumber(repairs?.repairRevenue, 0),
				);
				const averageTransaction =
					transactionCount > 0 ? roundMoney(totalSpent / transactionCount) : 0;
				const lastVisitCandidates = [
					sales?.lastVisit,
					repairs?.lastRepairVisit,
				].filter(Boolean);
				const lastVisit =
					lastVisitCandidates.length > 0
						? lastVisitCandidates.sort(
								(a, b) => new Date(b).getTime() - new Date(a).getTime(),
							)[0]
						: null;
				const lifetime = lifetimeById.get(customerId);
				return {
					customerId,
					customer: customersById.get(customerId) || `Customer #${customerId}`,
					transactions: transactionCount,
					totalSpent,
					avgTransaction: averageTransaction,
					lastVisit,
					repairs: toNumber(repairs?.repairs, 0),
					loyaltyPoints: toNumber(loyaltyById.get(customerId), 0),
					customerLifetimeValue: roundMoney(
						lifetime?.lifetimeRevenue || totalSpent,
					),
				};
			})
			.sort((a, b) => b.totalSpent - a.totalSpent);

		let newCustomers = 0;
		let returningCustomers = 0;
		for (const row of rows) {
			const firstVisitValue = firstVisitById.get(row.customerId);
			if (!firstVisitValue) {
				returningCustomers += 1;
				continue;
			}
			const firstVisitDate = new Date(firstVisitValue);
			if (
				firstVisitDate.getTime() >= range.start.getTime() &&
				firstVisitDate.getTime() <= range.end.getTime()
			) {
				newCustomers += 1;
			} else {
				returningCustomers += 1;
			}
		}

		return {
			reportType: "customer-revenue",
			period: {
				startDate: range.start.toISOString(),
				endDate: range.end.toISOString(),
			},
			header: await this._buildHeader(
				prisma,
				getReportTitle("customer-revenue"),
				context,
			),
			rows,
			summary: {
				totalCustomersInPeriod: rows.length,
				newCustomers,
				returningCustomers,
				totalRevenue: roundMoney(
					rows.reduce((sum, row) => sum + row.totalSpent, 0),
				),
			},
		};
	}

	async getCashierShiftReport(params = {}, context = {}) {
		const now = new Date();
		const range = toPeriodRange(params, {
			startDate: startOfDay(now),
			endDate: endOfDay(now),
		});
		const prisma = await getPrismaClient();
		const filters = range.filters || {};

		const sessionClauses = [`opened_at >= ?`, `opened_at <= ?`];
		const sessionParams = [range.start.toISOString(), range.end.toISOString()];
		const userRole = normalizeText(context?.user?.role).toUpperCase();
		const cashierUserId = toNumber(context?.user?.id, 0);
		const cashierScope = this._resolveCashierScope(context?.user);
		if (userRole === "CASHIER" && cashierUserId > 0) {
			sessionClauses.push(`opened_by = ?`);
			sessionParams.push(cashierUserId);
		} else if (filters.cashierUserId) {
			sessionClauses.push(`opened_by = ?`);
			sessionParams.push(toNumber(filters.cashierUserId, 0));
		}
		const sessionRows = await prisma.$queryRawUnsafe(
			`SELECT crs.id as sessionId,
			        crs.opened_by as openedBy,
			        crs.opened_at as openedAt,
			        crs.closed_by as closedBy,
			        crs.closed_at as closedAt,
			        crs.opening_float as openingFloat,
			        crs.expected_cash as expectedCash,
			        crs.actual_cash as actualCash,
			        crs.cash_difference as cashDifference,
			        crs.total_cash_sales as totalCashSales,
			        crs.total_card_sales as totalCardSales,
			        crs.total_mobile_sales as totalMobileSales,
			        crs.total_refunds as totalRefunds,
			        crs.notes as notes,
			        crs.status as status,
			        COALESCE(uo.username, 'Unknown') as openedByName,
			        COALESCE(uc.username, '') as closedByName
			 FROM "cash_register_sessions" crs
			 LEFT JOIN "AppUser" uo ON uo.id = crs.opened_by
			 LEFT JOIN "AppUser" uc ON uc.id = crs.closed_by
			 WHERE ${sessionClauses.join(" AND ")}
			 ORDER BY opened_at DESC`,
			...sessionParams,
		);

		let rows = [];
		if ((sessionRows || []).length > 0) {
			rows = (sessionRows || []).map((row) => {
				const openedAt = row.openedAt;
				const closedAt = row.closedAt;
				const durationMinutes =
					openedAt && closedAt
						? Math.max(
								0,
								Math.round(
									(new Date(closedAt).getTime() -
										new Date(openedAt).getTime()) /
										(1000 * 60),
								),
							)
						: null;
				return {
					sessionId: toNumber(row.sessionId, 0),
					cashier: row.openedByName,
					shiftOpenTime: openedAt,
					shiftCloseTime: closedAt,
					durationMinutes,
					transactionsProcessed: 0,
					revenueByPaymentMethod: {
						cash: roundMoney(row.totalCashSales),
						card: roundMoney(row.totalCardSales),
						mobile: roundMoney(row.totalMobileSales),
					},
					discountsGivenCount: 0,
					discountsGivenAmount: 0,
					refundsProcessed: roundMoney(row.totalRefunds),
					repairsUpdated: 0,
					openingFloat: roundMoney(row.openingFloat),
					expectedClose:
						row.expectedCash == null ? null : roundMoney(row.expectedCash),
					actualClose:
						row.actualCash == null ? null : roundMoney(row.actualCash),
					difference:
						row.cashDifference == null ? null : roundMoney(row.cashDifference),
					status: row.status,
					notes: row.notes || null,
				};
			});
		} else {
			const fallbackCashierFilterSql =
				cashierScope.length > 0
					? ` AND LOWER(COALESCE(NULLIF(TRIM("cashierName"), ''), '')) IN (${cashierScope
							.map(() => "?")
							.join(", ")})`
					: "";
			const fallbackRows = await prisma.$queryRawUnsafe(
				`SELECT DATE("paidAt") as shiftDate,
				        COALESCE(NULLIF(TRIM("cashierName"), ''), 'Unknown') as cashier,
				        MIN("paidAt") as shiftOpenTime,
				        MAX("paidAt") as shiftCloseTime,
				        COUNT(*) as transactions,
				        COALESCE(SUM("discountAmount"), 0) as discountAmount,
				        COALESCE(SUM("finalAmount"), 0) as revenue,
				        SUM(CASE WHEN status = 'VOIDED' THEN 1 ELSE 0 END) as refunds
				 FROM "Sale"
				 WHERE "paidAt" >= ?
				   AND "paidAt" <= ?
				   ${fallbackCashierFilterSql}
				 GROUP BY shiftDate, cashier
				 ORDER BY shiftDate DESC`,
				range.start.toISOString(),
				range.end.toISOString(),
				...cashierScope,
			);
			rows = (fallbackRows || []).map((row, index) => ({
				sessionId: index + 1,
				cashier: row.cashier,
				shiftOpenTime: row.shiftOpenTime,
				shiftCloseTime: row.shiftCloseTime,
				durationMinutes: Math.max(
					0,
					Math.round(
						(new Date(row.shiftCloseTime).getTime() -
							new Date(row.shiftOpenTime).getTime()) /
							(1000 * 60),
					),
				),
				transactionsProcessed: toNumber(row.transactions, 0),
				revenueByPaymentMethod: {
					cash: roundMoney(row.revenue),
					card: 0,
					mobile: 0,
				},
				discountsGivenCount: 0,
				discountsGivenAmount: roundMoney(row.discountAmount),
				refundsProcessed: toNumber(row.refunds, 0),
				repairsUpdated: 0,
				openingFloat: 0,
				expectedClose: null,
				actualClose: null,
				difference: null,
				status: "derived",
				notes: "Derived from sales activity (no register sessions found).",
			}));
		}

		const summary = {
			totalShifts: rows.length,
			totalTransactions: rows.reduce(
				(sum, row) => sum + toNumber(row.transactionsProcessed, 0),
				0,
			),
			totalRevenue: roundMoney(
				rows.reduce(
					(sum, row) =>
						sum +
						toNumber(row.revenueByPaymentMethod.cash, 0) +
						toNumber(row.revenueByPaymentMethod.card, 0) +
						toNumber(row.revenueByPaymentMethod.mobile, 0),
					0,
				),
			),
			totalRefunds: roundMoney(
				rows.reduce((sum, row) => sum + toNumber(row.refundsProcessed, 0), 0),
			),
		};

		return {
			reportType: "cashier-shift",
			period: {
				startDate: range.start.toISOString(),
				endDate: range.end.toISOString(),
			},
			header: await this._buildHeader(
				prisma,
				getReportTitle("cashier-shift"),
				context,
			),
			rows,
			summary,
		};
	}

	async getYearToDateAnnualSummary(params = {}, context = {}) {
		const yearInput = toNumber(
			params?.filters?.year || params?.year,
			new Date().getFullYear(),
		);
		const year = Number.isInteger(yearInput)
			? yearInput
			: new Date().getFullYear();
		const currentYear = new Date().getFullYear();
		const yearStart = startOfYear(new Date(year, 0, 1));
		const yearEnd =
			year === currentYear
				? endOfDay(new Date())
				: endOfYear(new Date(year, 0, 1));
		const prisma = await getPrismaClient();

		const annual = await this._computeAnnualMetrics(prisma, yearStart, yearEnd);
		const previousAnnual = await this._computeAnnualMetrics(
			prisma,
			startOfYear(new Date(year - 1, 0, 1)),
			endOfYear(new Date(year - 1, 0, 1)),
		);

		const monthlyRows = [];
		for (let monthIndex = 0; monthIndex < 12; monthIndex += 1) {
			const monthStart = startOfMonth(new Date(year, monthIndex, 1));
			const monthEnd = endOfMonth(monthStart);
			if (monthStart.getTime() > yearEnd.getTime()) {
				break;
			}
			const boundedEnd =
				monthEnd.getTime() > yearEnd.getTime() ? yearEnd : monthEnd;
			const monthMetrics = await this._computePeriodMetrics(
				prisma,
				monthStart,
				boundedEnd,
			);
			monthlyRows.push({
				month: format(monthStart, "MMM"),
				revenue: roundMoney(monthMetrics.revenue),
				profit: roundMoney(monthMetrics.profit),
				expenses: roundMoney(monthMetrics.expenses),
				cogs: roundMoney(monthMetrics.cogs),
				transactions: toNumber(monthMetrics.transactions, 0),
			});
		}

		const bestMonth =
			[...monthlyRows].sort((a, b) => b.revenue - a.revenue)[0] || null;
		const worstMonth =
			[...monthlyRows].sort((a, b) => a.revenue - b.revenue)[0] || null;
		const totalUnitsSoldRows = await prisma.$queryRawUnsafe(
			`SELECT COALESCE(SUM(si.quantity), 0) as units
			 FROM "SaleItem" si
			 JOIN "Sale" s ON s.id = si."saleId"
			 WHERE s.status = 'COMPLETED'
			   AND s."paidAt" >= ?
			   AND s."paidAt" <= ?`,
			yearStart.toISOString(),
			yearEnd.toISOString(),
		);
		const repairsCompletedRows = await prisma.$queryRawUnsafe(
			`SELECT COUNT(*) as total
			 FROM "RepairJob"
			 WHERE "deletedAt" IS NULL
			   AND status = 'DELIVERED'
			   AND COALESCE("deliveredAt", "completedAt") >= ?
			   AND COALESCE("deliveredAt", "completedAt") <= ?`,
			yearStart.toISOString(),
			yearEnd.toISOString(),
		);
		const customerServedRows = await prisma.$queryRawUnsafe(
			`SELECT COUNT(DISTINCT customerId) as total
			 FROM (
			   SELECT "customerId" as customerId
			   FROM "Sale"
			   WHERE status = 'COMPLETED'
			     AND "customerId" IS NOT NULL
			     AND "paidAt" >= ?
			     AND "paidAt" <= ?
			   UNION ALL
			   SELECT "customerId" as customerId
			   FROM "Invoice"
			   WHERE "saleId" IS NULL
			     AND "deletedAt" IS NULL
			     AND status IN ('PAID', 'PARTIAL')
			     AND COALESCE("amountPaid", 0) > 0
			     AND COALESCE("paidAt", "createdAt") >= ?
			     AND COALESCE("paidAt", "createdAt") <= ?
			 ) served`,
			yearStart.toISOString(),
			yearEnd.toISOString(),
			yearStart.toISOString(),
			yearEnd.toISOString(),
		);

		const monthsCount = Math.max(1, monthlyRows.length);
		const averageMonthlyRevenue = roundMoney(annual.revenue / monthsCount);
		const averageTransactionValue =
			annual.transactions > 0
				? roundMoney(annual.revenue / annual.transactions)
				: 0;

		return {
			reportType: "yearly-summary",
			period: {
				startDate: yearStart.toISOString(),
				endDate: yearEnd.toISOString(),
				year,
			},
			header: await this._buildHeader(
				prisma,
				getReportTitle("yearly-summary"),
				context,
			),
			monthlyRevenueChart: monthlyRows.map((row) => ({
				month: row.month,
				revenue: row.revenue,
			})),
			monthlyProfitChart: monthlyRows.map((row) => ({
				month: row.month,
				profit: row.profit,
			})),
			bestMonth,
			worstMonth,
			annualTotals: {
				revenue: roundMoney(annual.revenue),
				cogs: roundMoney(annual.cogs),
				grossProfit: roundMoney(annual.grossProfit),
				expenses: roundMoney(annual.expenses),
				netProfit: roundMoney(annual.profit),
			},
			yearOverYearComparison: {
				revenue: percentChange(annual.revenue, previousAnnual.revenue),
				netProfit: percentChange(annual.profit, previousAnnual.profit),
				transactions: percentChange(
					annual.transactions,
					previousAnnual.transactions,
				),
			},
			kpis: {
				averageMonthlyRevenue,
				averageTransactionValue,
				totalTransactions: annual.transactions,
				totalCustomersServed: toNumber(customerServedRows?.[0]?.total, 0),
				totalRepairsCompleted: toNumber(repairsCompletedRows?.[0]?.total, 0),
				totalUnitsSold: toNumber(totalUnitsSoldRows?.[0]?.units, 0),
			},
		};
	}

	async getWeeklyOrMonthlyReportPayload(type, params = {}, context = {}) {
		switch (type) {
			case "weekly-report":
				return this.getWeeklyReport(params, context);
			case "monthly-profit-loss":
				return this.getMonthlyProfitLossStatement(params, context);
			default:
				return null;
		}
	}

	async getReportByType(type, params = {}, context = {}) {
		switch (type) {
			case "financial-dashboard":
				return this.getFinancialDashboard(params, context);
			case "daily-sales-summary":
				return this.getDailySalesSummary(params, context);
			case "weekly-report":
				return this.getWeeklyReport(params, context);
			case "monthly-profit-loss":
				return this.getMonthlyProfitLossStatement(params, context);
			case "income-statement":
				return this.getIncomeStatement(params, context);
			case "cash-flow":
				return this.getCashFlowReport(params, context);
			case "sales-detail":
				return this.getSalesDetailReport(params, context);
			case "product-performance":
				return this.getProductPerformanceReport(params, context);
			case "repair-jobs-financial":
				return this.getRepairJobsFinancialReport(params, context);
			case "tax-report":
				return this.getTaxReport(params, context);
			case "inventory-valuation":
				return this.getInventoryValuationReport(params, context);
			case "expense-report":
				return this.getExpenseReport(params, context);
			case "supplier-purchasing":
				return this.getSupplierPurchasingReport(params, context);
			case "supplier-debits":
				return this.getSupplierDebitsReport(params, context);
			case "customer-revenue":
				return this.getCustomerRevenueReport(params, context);
			case "cashier-shift":
				return this.getCashierShiftReport(params, context);
			case "yearly-summary":
				return this.getYearToDateAnnualSummary(params, context);
			default:
				throw new Error("validation.unsupportedReportType");
		}
	}

	async exportReport(type, params = {}, formatType = "pdf", context = {}) {
		const language = normalizeUiLanguage(context?.language || "en");
		const reportPayload = await this.getReportByType(type, params, context);
		const normalizedFormat =
			normalizeText(formatType).toLowerCase() === "csv" ? "csv" : "pdf";
		const extension = normalizedFormat === "csv" ? "csv" : "pdf";
		const defaultFileName = `${type}-${format(new Date(), "yyyyMMdd-HHmmss")}.${extension}`;
		const saveResult = await this.dialog.showSaveDialog(this.getMainWindow(), {
			title: formatReportText(
				"main.exportNamedReport",
				{
					reportTitle: getReportTitle(type, language),
				},
				language,
			),
			defaultPath: path.join(app.getPath("downloads"), defaultFileName),
			filters:
				normalizedFormat === "csv"
					? [{ name: tReport("main.csv", language), extensions: ["csv"] }]
					: [{ name: tReport("main.pdf", language), extensions: ["pdf"] }],
		});
		if (saveResult.canceled || !saveResult.filePath) {
			return { cancelled: true };
		}

		if (normalizedFormat === "csv") {
			const csvText = this.generateCSV(type, reportPayload, language);
			await fs.writeFile(saveResult.filePath, csvText, "utf8");
			return { cancelled: false, path: saveResult.filePath };
		}

		const pdfBuffer = await this.generatePDF(type, reportPayload, language);
		await fs.writeFile(saveResult.filePath, pdfBuffer);
		return { cancelled: false, path: saveResult.filePath };
	}

	generateCSV(type, reportPayload, language = "en") {
		const lang = normalizeUiLanguage(language);
		const rows = [];
		rows.push([tReport("main.report", lang), getReportTitle(type, lang)]);
		rows.push([
			tReport("main.generatedAt", lang),
			formatHumanDateTime(new Date(), lang),
		]);
		rows.push([]);

		const summaryRows = flattenScalars(reportPayload);
		if (summaryRows.length > 0) {
			rows.push([
				tReport("main.summaryField", lang),
				tReport("main.value", lang),
			]);
			rows.push(...summaryRows);
			rows.push([]);
		}

		const tables = collectObjectTables(reportPayload);
		for (const table of tables) {
			const tableRows = sanitizeTableRows(table.rows, 3000);
			if (tableRows.length < 1) {
				continue;
			}
			const columns = tableColumnsFromRows(tableRows);
			if (columns.length < 1) {
				continue;
			}
			rows.push([
				formatReportText(
					"main.tableWithName",
					{
						name: table.key,
					},
					lang,
				),
			]);
			rows.push(columns);
			for (const row of tableRows) {
				rows.push(columns.map((column) => `${row?.[column] ?? ""}`));
			}
			rows.push([]);
		}

		return rowsToCsv(rows);
	}

	async generatePDF(type, reportPayload, language = "en") {
		const lang = normalizeUiLanguage(language);
		const isArabic = lang === "ar";
		const dir = isArabic ? "rtl" : "ltr";
		const textAlign = isArabic ? "right" : "left";

		const prisma = await getPrismaClient();
		const settings = await prisma.appSetting.findUnique({ where: { id: 1 } });
		const appConfig = getAppConfig();
		const currencyCode =
			normalizeText(appConfig?.currencyCode || "EGP") || "EGP";

		const title = getReportTitle(type, lang);
		const shopName =
			normalizeText(settings?.shopName) || tReport("app.title", lang);
		const generatedLabel = formatReportText(
			"main.generatedWithValue",
			{
				value: formatHumanDateTime(new Date(), lang),
			},
			lang,
		);
		const currencyLabel = formatReportText(
			"main.currencyWithValue",
			{
				value: currencyCode,
			},
			lang,
		);

		const escHtml = (text) =>
			`${text ?? ""}`
				.replace(/&/g, "&amp;")
				.replace(/</g, "&lt;")
				.replace(/>/g, "&gt;")
				.replace(/"/g, "&quot;");

		let tablesHtml = "";

		// Summary table
		const summaryRows = flattenScalars(reportPayload)
			.filter(
				([key]) =>
					!key.includes("rows") &&
					!key.includes("table") &&
					!key.includes("chart"),
			)
			.slice(0, 120);
		if (summaryRows.length > 0) {
			tablesHtml += `<h3>${escHtml(tReport("main.summaryField", lang))}</h3>`;
			tablesHtml += `<table><thead><tr><th>${escHtml(tReport("main.field", lang))}</th><th>${escHtml(tReport("main.value", lang))}</th></tr></thead><tbody>`;
			for (const [field, value] of summaryRows) {
				tablesHtml += `<tr><td>${escHtml(field)}</td><td>${escHtml(value)}</td></tr>`;
			}
			tablesHtml += "</tbody></table>";
		}

		// Data tables
		const tables = collectObjectTables(reportPayload);
		for (const table of tables) {
			const rows = sanitizeTableRows(table.rows, 250);
			if (rows.length < 1) {
				continue;
			}
			const columns = tableColumnsFromRows(rows);
			if (columns.length < 1) {
				continue;
			}
			tablesHtml += `<h3>${escHtml(table.key)}</h3>`;
			tablesHtml += "<table><thead><tr>";
			for (const col of columns) {
				tablesHtml += `<th>${escHtml(col)}</th>`;
			}
			tablesHtml += "</tr></thead><tbody>";
			for (const row of rows) {
				tablesHtml += "<tr>";
				for (const col of columns) {
					tablesHtml += `<td>${escHtml(row?.[col])}</td>`;
				}
				tablesHtml += "</tr>";
			}
			tablesHtml += "</tbody></table>";
		}

		const html = `<!doctype html>
<html lang="${lang}" dir="${dir}">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
<title>${escHtml(title)}</title>
<style>
	body {
		font-family: Tahoma, Arial, sans-serif;
		margin: 28px;
		color: #111827;
		direction: ${dir};
		text-align: ${textAlign};
		font-size: 11px;
	}
	h1 {
		margin: 0 0 4px;
		font-size: 18px;
		color: #111827;
	}
	h2 {
		margin: 0 0 6px;
		font-size: 14px;
		color: #374151;
	}
	h3 {
		margin: 18px 0 6px;
		font-size: 12px;
		color: #1f2937;
	}
	.meta {
		color: #6b7280;
		font-size: 10px;
		margin: 2px 0;
	}
	table {
		width: 100%;
		border-collapse: collapse;
		margin-top: 6px;
		margin-bottom: 14px;
		page-break-inside: auto;
	}
	tr {
		page-break-inside: avoid;
	}
	th, td {
		border: 1px solid #d1d5db;
		padding: 5px 8px;
		text-align: ${textAlign};
		font-size: 9px;
		word-break: break-word;
	}
	th {
		background: #1f2937;
		color: #ffffff;
		font-weight: 600;
	}
	tr:nth-child(even) {
		background: #f9fafb;
	}
	${(() => {
		const config = getAppConfig();
		if ((config?.printerMode || "STANDARD") !== "THERMAL") return "";
		const pSize = (config?.thermalPaperSize || "80mm").toLowerCase();
		const is58 = pSize.includes("58mm");
		return `
			html, body { width: 100% !important; margin: 0 !important; padding: 4px !important; overflow-x: hidden !important; box-sizing: border-box !important; }
			body { font-size: ${is58 ? "13px" : "15px"} !important; font-weight: 600 !important; line-height: 1.3 !important; }
			th, td { padding: 4px !important; font-size: ${is58 ? "12px" : "14px"} !important; border-width: 1.5px !important; }
			h1 { font-size: ${is58 ? "18px" : "20px"} !important; font-weight: 800 !important; margin-bottom: 4px !important; }
			h2 { font-size: ${is58 ? "16px" : "18px"} !important; font-weight: 700 !important; margin-bottom: 4px !important; }
			h3 { font-size: ${is58 ? "14px" : "16px"} !important; font-weight: 700 !important; margin-top: 8px !important; margin-bottom: 4px !important; }
			p.meta { font-size: ${is58 ? "12px" : "13px"} !important; font-weight: 500 !important; margin: 1px 0 !important; }
			table { margin-bottom: 8px !important; }
		`;
	})()}
</style>
</head>
<body>
	<h1>${escHtml(shopName)}</h1>
	<h2>${escHtml(title)}</h2>
	<p class="meta">${escHtml(generatedLabel)}</p>
	<p class="meta">${escHtml(currencyLabel)}</p>
	${tablesHtml}
</body>
</html>`;

		// Use Chromium printToPDF for full Unicode/RTL support
		const isThermalReport = (appConfig?.printerMode || "STANDARD") === "THERMAL";
		const thermalReportSize = (appConfig?.thermalPaperSize || "80mm").toLowerCase();
		const thermalReportWidthPx = thermalReportSize.includes("58mm") ? 220 : 302;

		const printWindow = new BrowserWindow({
			show: false,
			width: isThermalReport ? thermalReportWidthPx : 800,
			webPreferences: {
				contextIsolation: true,
				sandbox: true,
			},
		});
		try {
			await printWindow.loadURL(
				`data:text/html;charset=utf-8,${encodeURIComponent(html)}`,
			);
			let pageSize = "A4";

			if ((appConfig?.printerMode || "STANDARD") === "THERMAL") {
				const sizePreference = (
					appConfig?.thermalPaperSize || "80mm"
				).toLowerCase();
				const widthMm = sizePreference.includes("58mm") ? 58 : 80;

				const dimensions = await printWindow.webContents.executeJavaScript(`({
					height: document.documentElement.scrollHeight || document.body.scrollHeight
				})`);

				const dynamicHeightMicrons = Math.ceil(dimensions.height * 352.77) + 8000;
				pageSize = {
					width: widthMm * 1000,
					height: dynamicHeightMicrons,
				};
			}

			const pdfBuffer = await printWindow.webContents.printToPDF({
				printBackground: true,
				pageSize,
				margins: { top: 0, bottom: 0, left: 0, right: 0 },
				scale: 1.0,
				preferCSSPageSize: false,
			});
			return Buffer.from(pdfBuffer);
		} finally {
			if (!printWindow.isDestroyed()) {
				printWindow.close();
			}
		}
	}

	async _buildHeader(prisma, reportTitle, context = {}) {
		const settings = await prisma.appSetting.findUnique({ where: { id: 1 } });
		return {
			shopName: normalizeText(settings?.shopName) || tReport("app.title"),
			reportTitle,
			generatedAt: new Date().toISOString(),
			generatedBy:
				normalizeText(context?.user?.displayName) ||
				normalizeText(context?.user?.username) ||
				tReport("main.system"),
		};
	}

	_resolveCashierScope(user) {
		if (normalizeText(user?.role).toUpperCase() !== "CASHIER") {
			return [];
		}
		return resolveUserCashierNames(user);
	}

	async _fetchRepairAccrualOverview(prisma, start, end, options = {}) {
		const cashierScope = Array.isArray(options.cashierScope)
			? options.cashierScope.filter(Boolean)
			: [];
		const cashierFilterSql =
			cashierScope.length > 0
				? ` AND LOWER(COALESCE(NULLIF(TRIM(inv."cashierName"), ''), '')) IN (${cashierScope
						.map(() => "?")
						.join(", ")})`
				: "";

		const rows = await prisma.$queryRawUnsafe(
			`SELECT COALESCE(COUNT(DISTINCT rj.id), 0) as transactions,
			        COALESCE(SUM(rj."laborCost"), 0) + COALESCE((
			            SELECT SUM(rjp.quantity * rjp."unitCost")
			            FROM "RepairJobPart" rjp
			            WHERE rjp."repairJobId" = rj.id
			        ), 0) as revenue
			 FROM "RepairJob" rj
			 LEFT JOIN "Invoice" inv ON inv."repairJobId" = rj.id
			 WHERE rj."deletedAt" IS NULL
			   AND rj.status IN ('DELIVERED', 'COMPLETED')
			   AND COALESCE(rj."deliveredAt", rj."completedAt", rj."createdAt") >= ?
			   AND COALESCE(rj."deliveredAt", rj."completedAt", rj."createdAt") <= ?
			   ${cashierFilterSql}
			 GROUP BY rj.id`,
			start.toISOString(),
			end.toISOString(),
			...cashierScope,
		);

		const totalRevenue = (rows || []).reduce(
			(sum, row) => sum + toNumber(row.revenue, 0),
			0,
		);
		const totalTransactions = (rows || []).length;

		return {
			transactions: totalTransactions,
			revenue: roundMoney(totalRevenue),
		};
	}

	async _fetchRepairCollectionsOverview(prisma, start, end, options = {}) {
		const clauses = [
			`i."saleId" IS NULL`,
			`i."deletedAt" IS NULL`,
			`i.status IN ('PAID', 'PARTIAL')`,
			`COALESCE(i."amountPaid", 0) > 0`,
			`COALESCE(i."paidAt", i."createdAt") >= ?`,
			`COALESCE(i."paidAt", i."createdAt") <= ?`,
		];
		const params = [start.toISOString(), end.toISOString()];
		const cashierScope = Array.isArray(options.cashierScope)
			? options.cashierScope.filter(Boolean)
			: [];
		if (cashierScope.length > 0) {
			clauses.push(
				`LOWER(COALESCE(NULLIF(TRIM(i."cashierName"), ''), '')) IN (${cashierScope
					.map(() => "?")
					.join(", ")})`,
			);
			params.push(...cashierScope);
		}

		const rows = await prisma.$queryRawUnsafe(
			`SELECT COALESCE(COUNT(*), 0) as transactions,
			        COALESCE(SUM(i."amountPaid"), 0) as revenue
			 FROM "Invoice" i
			 WHERE ${clauses.join(" AND ")}`,
			...params,
		);

		return {
			transactions: toNumber(rows?.[0]?.transactions, 0),
			revenue: roundMoney(rows?.[0]?.revenue || 0),
		};
	}

	async _fetchSalesOverview(prisma, start, end, options = {}) {
		const clauses = [`s."paidAt" >= ?`, `s."paidAt" <= ?`];
		const params = [start.toISOString(), end.toISOString()];
		const cashierScope = Array.isArray(options.cashierScope)
			? options.cashierScope.filter(Boolean)
			: [];
		if (cashierScope.length > 0) {
			clauses.push(
				`LOWER(COALESCE(NULLIF(TRIM(s."cashierName"), ''), '')) IN (${cashierScope
					.map(() => "?")
					.join(", ")})`,
			);
			params.push(...cashierScope);
		}
		const invoiceCashierFilterSql =
			cashierScope.length > 0
				? ` AND LOWER(COALESCE(NULLIF(TRIM(s."cashierName"), ''), '')) IN (${cashierScope
						.map(() => "?")
						.join(", ")})`
				: "";

		const whereSql = clauses.join(" AND ");
		const returnClauses = [`r."createdAt" >= ?`, `r."createdAt" <= ?`];
		if (cashierScope.length > 0) {
			returnClauses.push(
				`LOWER(COALESCE(NULLIF(TRIM(s."cashierName"), ''), '')) IN (${cashierScope
					.map(() => "?")
					.join(", ")})`,
			);
		}
		const returnWhereSql = returnClauses.join(" AND ");

		const [salesRows, returnRows, taxRows] = await Promise.all([
			prisma.$queryRawUnsafe(
				`SELECT
				  COALESCE(SUM(CASE WHEN s.status = 'COMPLETED' THEN 1 ELSE 0 END), 0) as transactions,
				  COALESCE(SUM(CASE WHEN s.status = 'COMPLETED' THEN s."totalAmount" ELSE 0 END), 0) as grossSales,
				  COALESCE(SUM(CASE WHEN s.status = 'COMPLETED' THEN s."discountAmount" ELSE 0 END), 0) as discounts,
				  COALESCE(SUM(CASE WHEN s.status = 'COMPLETED' THEN s."finalAmount" ELSE 0 END), 0) as netRevenue
				 FROM "Sale" s
				 WHERE ${whereSql}`,
				...params,
			),
			prisma.$queryRawUnsafe(
				`SELECT COALESCE(SUM(r."amountRefunded"), 0) as refunds
				 FROM "Return" r
				 JOIN "Sale" s ON s.id = r."saleId"
				 WHERE ${returnWhereSql}`,
				...params,
			),
			prisma.$queryRawUnsafe(
				`SELECT COALESCE(SUM(i."taxAmount"), 0) as tax
				 FROM "Invoice" i
				 JOIN "Sale" s ON s.id = i."saleId"
				 WHERE i."deletedAt" IS NULL
				   AND i.status != 'VOID'
				   AND s.status = 'COMPLETED'
				   AND s."paidAt" >= ?
				   AND s."paidAt" <= ?
				   ${invoiceCashierFilterSql}`,
				start.toISOString(),
				end.toISOString(),
				...cashierScope,
			),
		]);

		const grossSales = roundMoney(salesRows?.[0]?.grossSales || 0);
		const totalDiscounts = roundMoney(salesRows?.[0]?.discounts || 0);
		const netSales = roundMoney(grossSales - totalDiscounts);
		const totalTaxCollected = roundMoney(taxRows?.[0]?.tax || 0);
		const netRevenue = roundMoney(salesRows?.[0]?.netRevenue || 0);
		const totalRefundsIssued = roundMoney(returnRows?.[0]?.refunds || 0);

		return {
			transactionsCount: toNumber(salesRows?.[0]?.transactions, 0),
			grossSales,
			totalDiscounts,
			netSales,
			totalTaxCollected,
			netRevenue,
			totalRefundsIssued,
			netRevenueAfterRefunds: roundMoney(netRevenue - totalRefundsIssued),
		};
	}

	async _fetchSalesCategoryBreakdown(prisma, start, end, options = {}) {
		const clauses = [
			`s.status = 'COMPLETED'`,
			`s."paidAt" >= ?`,
			`s."paidAt" <= ?`,
		];
		const params = [start.toISOString(), end.toISOString()];
		const cashierScope = Array.isArray(options.cashierScope)
			? options.cashierScope.filter(Boolean)
			: [];
		if (cashierScope.length > 0) {
			clauses.push(
				`LOWER(COALESCE(NULLIF(TRIM(s."cashierName"), ''), '')) IN (${cashierScope
					.map(() => "?")
					.join(", ")})`,
			);
			params.push(...cashierScope);
		}

		// 1. POS Sales
		const salesCategoryRows = await prisma.$queryRawUnsafe(
			`SELECT ii.category as category,
			        COALESCE(SUM(si.quantity), 0) as unitsSold,
			        COALESCE(SUM(si.subtotal), 0) as gross,
			        COALESCE(SUM(CASE WHEN s."totalAmount" > 0 THEN (s."discountAmount" * (si.subtotal / s."totalAmount")) ELSE 0 END), 0) as discounts,
			        COALESCE(SUM(si.subtotal - CASE WHEN s."totalAmount" > 0 THEN (s."discountAmount" * (si.subtotal / s."totalAmount")) ELSE 0 END), 0) as netRevenue,
			        COALESCE(SUM(si.quantity * COALESCE(si."unitCost", ii."costPrice")), 0) as cost
			 FROM "SaleItem" si
			 JOIN "Sale" s ON s.id = si."saleId"
			 JOIN "InventoryItem" ii ON ii.id = si."inventoryItemId"
			 WHERE ${clauses.join(" AND ")}
			 GROUP BY ii.category`,
			...params,
		);

		// 2. Repair Jobs - Labor (Accrual)
		const repairLaborRows = await prisma.$queryRawUnsafe(
			`SELECT 'Repair Services' as category,
			        COALESCE(COUNT(*), 0) as unitsSold,
			        COALESCE(SUM(rj."laborCost"), 0) as gross,
			        0 as discounts,
			        COALESCE(SUM(rj."laborCost"), 0) as netRevenue,
			        0 as cost
			 FROM "RepairJob" rj
			 WHERE rj."deletedAt" IS NULL
			   AND rj.status IN ('DELIVERED', 'COMPLETED')
			   AND COALESCE(rj."deliveredAt", rj."completedAt", rj."createdAt") >= ?
			   AND COALESCE(rj."deliveredAt", rj."completedAt", rj."createdAt") <= ?`,
			start.toISOString(),
			end.toISOString(),
		);

		// 3. Repair Jobs - Parts (Accrual)
		const repairPartsRows = await prisma.$queryRawUnsafe(
			`SELECT COALESCE(ii.category, 'Repair Parts') as category,
			        COALESCE(SUM(rjp.quantity), 0) as unitsSold,
			        COALESCE(SUM(rjp.quantity * rjp."unitCost"), 0) as gross,
			        0 as discounts,
			        COALESCE(SUM(rjp.quantity * rjp."unitCost"), 0) as netRevenue,
			        COALESCE(SUM(rjp.quantity * COALESCE(ii."costPrice", 0)), 0) as cost
			 FROM "RepairJobPart" rjp
			 JOIN "RepairJob" rj ON rj.id = rjp."repairJobId"
			 LEFT JOIN "InventoryItem" ii ON ii.id = rjp."inventoryItemId"
			 WHERE rj."deletedAt" IS NULL
			   AND rj.status IN ('DELIVERED', 'COMPLETED')
			   AND COALESCE(rj."deliveredAt", rj."completedAt", rj."createdAt") >= ?
			   AND COALESCE(rj."deliveredAt", rj."completedAt", rj."createdAt") <= ?
			 GROUP BY category`,
			start.toISOString(),
			end.toISOString(),
		);

		const returnClauses = [`r."createdAt" >= ?`, `r."createdAt" <= ?`];
		if (cashierScope.length > 0) {
			returnClauses.push(
				`LOWER(COALESCE(NULLIF(TRIM(s."cashierName"), ''), '')) IN (${cashierScope
					.map(() => "?")
					.join(", ")})`,
			);
		}
		const returnWhereSql = returnClauses.join(" AND ");

		const returnsCategoryRows = await prisma.$queryRawUnsafe(
			`SELECT ii.category as category,
			        COALESCE(SUM(ri.quantity), 0) as returnedUnits,
			        COALESCE(SUM(ri.quantity * COALESCE(si."unitCost", ii."costPrice")), 0) as returnedCost
			 FROM "ReturnItem" ri
			 JOIN "Return" r ON r.id = ri."returnId"
			 JOIN "SaleItem" si ON si.id = ri."saleItemId"
			 JOIN "Sale" s ON s.id = r."saleId"
			 JOIN "InventoryItem" ii ON ii.id = si."inventoryItemId"
			 WHERE ${returnWhereSql}
			 GROUP BY ii.category`,
			...params,
		);

		const merged = new Map();
		const addToMerged = (row) => {
			const existing = merged.get(row.category) || {
				category: row.category,
				unitsSold: 0,
				gross: 0,
				discounts: 0,
				netRevenue: 0,
				cost: 0,
			};
			existing.unitsSold += toNumber(row.unitsSold, 0);
			existing.gross += roundMoney(row.gross);
			existing.discounts += roundMoney(row.discounts);
			existing.netRevenue += roundMoney(row.netRevenue);
			existing.cost += roundMoney(row.cost);
			merged.set(row.category, existing);
		};

		salesCategoryRows.forEach(addToMerged);
		repairLaborRows.forEach(addToMerged);
		repairPartsRows.forEach(addToMerged);

		for (const row of returnsCategoryRows) {
			const existing = merged.get(row.category);
			if (existing) {
				existing.unitsSold = Math.max(
					0,
					toNumber(existing.unitsSold) - toNumber(row.returnedUnits),
				);
				existing.cost = Math.max(
					0,
					toNumber(existing.cost) - toNumber(row.returnedCost),
				);
				// Note: netRevenue already accounts for returns in some views,
				// but here we are reducing cost to maintain margin accuracy.
				merged.set(row.category, existing);
			}
		}

		return Array.from(merged.values());
	}

	async _buildProfitLossStatement(prisma, start, end) {
		const [salesCategories, salesOverview, expensesRows, commissionRows] =
			await Promise.all([
				this._fetchSalesCategoryBreakdown(prisma, start, end),
				this._fetchSalesOverview(prisma, start, end),
				prisma.$queryRawUnsafe(
					`SELECT category,
					        COALESCE(SUM("amount"), 0) as amount
					 FROM "Expense"
					 WHERE "deletedAt" IS NULL
					   AND "paidAt" >= ?
					   AND "paidAt" <= ?
					 GROUP BY category
					 ORDER BY amount DESC`,
					start.toISOString(),
					end.toISOString(),
				),
				prisma.$queryRawUnsafe(
					`SELECT COALESCE(SUM(CASE WHEN type = 'EARN' THEN amount WHEN type = 'CLAWBACK' THEN -amount ELSE 0 END), 0) as amount
					 FROM "EmployeeLedger"
					 WHERE type IN ('EARN', 'CLAWBACK')
					   AND "createdAt" >= ?
					   AND "createdAt" <= ?`,
					start.toISOString(),
					end.toISOString(),
				),
			]);

		const categoryTotals = new Map(
			CATEGORY_BUCKETS.map((bucket) => [
				bucket,
				{ revenue: 0, discounts: 0, cost: 0 },
			]),
		);
		for (const row of salesCategories || []) {
			const bucket = bucketizeCategory(row.category);
			const previous = categoryTotals.get(bucket) || {
				revenue: 0,
				discounts: 0,
				cost: 0,
			};
			categoryTotals.set(bucket, {
				revenue: roundMoney(previous.revenue + toNumber(row.gross, 0)),
				discounts: roundMoney(previous.discounts + toNumber(row.discounts, 0)),
				cost: roundMoney(previous.cost + toNumber(row.cost, 0)),
			});
		}

		const accessories = categoryTotals.get("Accessories") || {
			revenue: 0,
			discounts: 0,
			cost: 0,
		};
		const repairParts = categoryTotals.get("Repair Parts") || {
			revenue: 0,
			discounts: 0,
			cost: 0,
		};
		const repairServices = categoryTotals.get("Repair Services") || {
			revenue: 0,
			discounts: 0,
			cost: 0,
		};

		const grossRevenue = roundMoney(
			accessories.revenue + repairParts.revenue + repairServices.revenue,
		);
		const discountsGiven = roundMoney(
			salesOverview.totalDiscounts + repairServices.discounts,
		);
		const refundsIssued = roundMoney(salesOverview.totalRefundsIssued);
		const netRevenue = roundMoney(
			grossRevenue - discountsGiven - refundsIssued,
		);

		const costOfAccessoriesSold = roundMoney(accessories.cost);
		const costOfRepairPartsSold = roundMoney(repairParts.cost);
		const costOfPartsUsedInRepairs = roundMoney(repairServices.cost);
		const totalCogs = roundMoney(
			costOfAccessoriesSold + costOfRepairPartsSold + costOfPartsUsedInRepairs,
		);
		const grossProfit = roundMoney(netRevenue - totalCogs);
		const grossMarginPercent =
			netRevenue > 0 ? roundMoney((grossProfit / netRevenue) * 100) : 0;

		const expenseRowsMapped = (expensesRows || []).map((row) => ({
			category: row.category,
			amount: roundMoney(row.amount),
		}));
		const commissionExpense = toNumber(commissionRows?.[0]?.amount, 0);
		if (commissionExpense > 0) {
			expenseRowsMapped.push({
				category: "Labor & Commissions",
				amount: roundMoney(commissionExpense),
			});
		}
		const totalOperatingExpenses = roundMoney(
			expenseRowsMapped.reduce((sum, row) => sum + row.amount, 0),
		);
		const netProfit = roundMoney(grossProfit - totalOperatingExpenses);
		const netProfitMarginPercent =
			netRevenue > 0 ? roundMoney((netProfit / netRevenue) * 100) : 0;

		return {
			income: {
				accessoriesSalesRevenue: roundMoney(accessories.revenue),
				repairPartsSalesRevenue: roundMoney(repairParts.revenue),
				repairServicesRevenue: roundMoney(repairServices.revenue),
				grossRevenue,
				discountsGiven,
				refundsIssued,
				netRevenue,
			},
			cogs: {
				costOfAccessoriesSold,
				costOfRepairPartsSold,
				costOfPartsUsedInRepairs,
				totalCogs,
			},
			grossProfit,
			grossMarginPercent,
			operatingExpenses: {
				rows: expenseRowsMapped,
				totalOperatingExpenses,
			},
			netProfit,
			netProfitMarginPercent,
		};
	}

	_statementSnapshot(statement) {
		return {
			grossRevenue: roundMoney(statement?.income?.grossRevenue || 0),
			netRevenue: roundMoney(statement?.income?.netRevenue || 0),
			totalCogs: roundMoney(statement?.cogs?.totalCogs || 0),
			totalOperatingExpenses: roundMoney(
				statement?.operatingExpenses?.totalOperatingExpenses ||
					statement?.operatingExpenses?.rows?.reduce(
						(sum, row) => sum + toNumber(row.amount, 0),
						0,
					) ||
					0,
			),
			netProfit: roundMoney(statement?.netProfit || 0),
		};
	}

	async _fetchRevenueComparisonByDay(prisma, dateValue = new Date()) {
		const thisMonthStart = startOfMonth(dateValue);
		const lastMonthStart = startOfMonth(subMonths(dateValue, 1));
		const thisMonthEnd = endOfMonth(thisMonthStart);
		const lastMonthEnd = endOfMonth(lastMonthStart);

		const [thisSalesRows, lastSalesRows, thisRepairRows, lastRepairRows] =
			await Promise.all([
				prisma.$queryRawUnsafe(
					`SELECT CAST(strftime('%d', "paidAt", 'localtime') AS INTEGER) as day,
					        COALESCE(SUM("finalAmount"), 0) as revenue
					 FROM "Sale"
					 WHERE status = 'COMPLETED'
					   AND "paidAt" >= ?
					   AND "paidAt" <= ?
					 GROUP BY day`,
					thisMonthStart.toISOString(),
					thisMonthEnd.toISOString(),
				),
				prisma.$queryRawUnsafe(
					`SELECT CAST(strftime('%d', "paidAt", 'localtime') AS INTEGER) as day,
					        COALESCE(SUM("finalAmount"), 0) as revenue
					 FROM "Sale"
					 WHERE status = 'COMPLETED'
					   AND "paidAt" >= ?
					   AND "paidAt" <= ?
					 GROUP BY day`,
					lastMonthStart.toISOString(),
					lastMonthEnd.toISOString(),
				),
				prisma.$queryRawUnsafe(
					`SELECT CAST(strftime('%d', COALESCE(rj."deliveredAt", rj."completedAt", rj."createdAt"), 'localtime') AS INTEGER) as day,
					        COALESCE(SUM(COALESCE(rj."finalCost", inv."amountPaid", inv."total", 0)), 0) as revenue
					 FROM "RepairJob" rj
					 LEFT JOIN "Invoice" inv
					   ON inv."repairJobId" = rj.id
					  AND inv."deletedAt" IS NULL
					  AND inv.status IN ('PAID', 'PARTIAL')
					 WHERE rj."deletedAt" IS NULL
					   AND rj.status IN ('DELIVERED', 'COMPLETED')
					   AND COALESCE(rj."deliveredAt", rj."completedAt", rj."createdAt") >= ?
					   AND COALESCE(rj."deliveredAt", rj."completedAt", rj."createdAt") <= ?
					 GROUP BY day`,
					thisMonthStart.toISOString(),
					thisMonthEnd.toISOString(),
				),
				prisma.$queryRawUnsafe(
					`SELECT CAST(strftime('%d', COALESCE(rj."deliveredAt", rj."completedAt", rj."createdAt"), 'localtime') AS INTEGER) as day,
					        COALESCE(SUM(COALESCE(rj."finalCost", inv."amountPaid", inv."total", 0)), 0) as revenue
					 FROM "RepairJob" rj
					 LEFT JOIN "Invoice" inv
					   ON inv."repairJobId" = rj.id
					  AND inv."deletedAt" IS NULL
					  AND inv.status IN ('PAID', 'PARTIAL')
					 WHERE rj."deletedAt" IS NULL
					   AND rj.status IN ('DELIVERED', 'COMPLETED')
					   AND COALESCE(rj."deliveredAt", rj."completedAt", rj."createdAt") >= ?
					   AND COALESCE(rj."deliveredAt", rj."completedAt", rj."createdAt") <= ?
					 GROUP BY day`,
					lastMonthStart.toISOString(),
					lastMonthEnd.toISOString(),
				),
			]);

		const mergeRowsToMap = (rows = []) => {
			const map = new Map();
			for (const row of rows || []) {
				const day = toNumber(row.day, 0);
				if (day <= 0) {
					continue;
				}
				map.set(
					day,
					roundMoney((map.get(day) || 0) + toNumber(row.revenue, 0)),
				);
			}
			return map;
		};
		const thisMap = mergeRowsToMap(thisSalesRows);
		for (const row of thisRepairRows || []) {
			const day = toNumber(row.day, 0);
			if (day <= 0) {
				continue;
			}
			thisMap.set(
				day,
				roundMoney((thisMap.get(day) || 0) + toNumber(row.revenue, 0)),
			);
		}
		const lastMap = mergeRowsToMap(lastSalesRows);
		for (const row of lastRepairRows || []) {
			const day = toNumber(row.day, 0);
			if (day <= 0) {
				continue;
			}
			lastMap.set(
				day,
				roundMoney((lastMap.get(day) || 0) + toNumber(row.revenue, 0)),
			);
		}
		const maxDays = Math.max(
			28,
			new Date(thisMonthEnd).getDate(),
			new Date(lastMonthEnd).getDate(),
		);

		return Array.from({ length: maxDays }, (_, index) => {
			const day = index + 1;
			return {
				day,
				thisMonth: thisMap.get(day) || 0,
				lastMonth: lastMap.get(day) || 0,
			};
		});
	}

	async _fetchExpenseComparisonByDay(prisma, dateValue = new Date()) {
		const thisMonthStart = startOfMonth(dateValue);
		const lastMonthStart = startOfMonth(subMonths(dateValue, 1));
		const thisMonthEnd = endOfMonth(thisMonthStart);
		const lastMonthEnd = endOfMonth(lastMonthStart);

		const [thisRows, lastRows] = await Promise.all([
			prisma.$queryRawUnsafe(
				`SELECT CAST(strftime('%d', "paidAt", 'localtime') AS INTEGER) as day,
				        COALESCE(SUM("amount"), 0) as amount
				 FROM "Expense"
				 WHERE "deletedAt" IS NULL
				   AND "paidAt" >= ?
				   AND "paidAt" <= ?
				 GROUP BY day`,
				thisMonthStart.toISOString(),
				thisMonthEnd.toISOString(),
			),
			prisma.$queryRawUnsafe(
				`SELECT CAST(strftime('%d', "paidAt", 'localtime') AS INTEGER) as day,
				        COALESCE(SUM("amount"), 0) as amount
				 FROM "Expense"
				 WHERE "deletedAt" IS NULL
				   AND "paidAt" >= ?
				   AND "paidAt" <= ?
				 GROUP BY day`,
				lastMonthStart.toISOString(),
				lastMonthEnd.toISOString(),
			),
		]);

		const thisMap = new Map(
			(thisRows || []).map((row) => [
				toNumber(row.day, 0),
				roundMoney(row.amount),
			]),
		);
		const lastMap = new Map(
			(lastRows || []).map((row) => [
				toNumber(row.day, 0),
				roundMoney(row.amount),
			]),
		);
		const maxDays = Math.max(
			28,
			new Date(thisMonthEnd).getDate(),
			new Date(lastMonthEnd).getDate(),
		);

		return Array.from({ length: maxDays }, (_, index) => {
			const day = index + 1;
			return {
				day,
				thisMonth: thisMap.get(day) || 0,
				lastMonth: lastMap.get(day) || 0,
			};
		});
	}

	async _buildDashboardStatusTrend7Days(
		prisma,
		now = new Date(),
		liveMetrics = null,
	) {
		const trendDays = eachDayOfInterval({
			start: startOfDay(subDays(now, 6)),
			end: startOfDay(now),
		});
		const [cashByDay, outstandingByDay, lowStockByDay] = await Promise.all([
			this._computeDashboardCashPositionByDay(prisma, trendDays),
			this._computeOutstandingRepairValueByDay(prisma, trendDays),
			this._computeLowStockRiskByDay(prisma, trendDays),
		]);

		const rows = trendDays.map((dayDate) => {
			const day = toDateLabel(dayDate);
			const lowStockRow = lowStockByDay.get(day) || {
				count: 0,
				valueAtRisk: 0,
			};
			return {
				day,
				cashPosition: roundMoney(cashByDay.get(day) || 0),
				outstandingRepairValue: roundMoney(outstandingByDay.get(day) || 0),
				lowStockCount: toNumber(lowStockRow.count, 0),
				lowStockValueAtRisk: roundMoney(lowStockRow.valueAtRisk || 0),
			};
		});

		if (rows.length > 0 && liveMetrics) {
			const lastIndex = rows.length - 1;
			rows[lastIndex] = {
				...rows[lastIndex],
				cashPosition: roundMoney(liveMetrics.cashPosition || 0),
				outstandingRepairValue: roundMoney(
					liveMetrics.outstandingRepairValue || 0,
				),
				lowStockCount: Math.max(0, Math.round(liveMetrics.lowStockCount || 0)),
				lowStockValueAtRisk: roundMoney(liveMetrics.lowStockValueAtRisk || 0),
			};
		}

		await this._upsertDashboardStatusSnapshots(prisma, rows);
		return rows;
	}

	async _computeDashboardCashPositionByDay(prisma, trendDays = []) {
		if (!Array.isArray(trendDays) || trendDays.length < 1) {
			return new Map();
		}
		const rangeStart = startOfDay(trendDays[0]);
		const rangeEnd = endOfDay(trendDays[trendDays.length - 1]);
		const startIso = rangeStart.toISOString();
		const endIso = rangeEnd.toISOString();

		const [
			cashSalesRows,
			repairInflowsRows,
			refundRows,
			expenseRows,
			purchaseRows,
			openingBalanceRows,
		] = await Promise.all([
			prisma.$queryRawUnsafe(
				`SELECT DATE(s."paidAt") as day,
				        COALESCE(SUM(sp.amount), 0) as amount
				 FROM "SalePayment" sp
				 JOIN "Sale" s ON s.id = sp."saleId"
				 WHERE s.status = 'COMPLETED'
				   AND sp.method = 'CASH'
				   AND s."paidAt" >= ?
				   AND s."paidAt" <= ?
				 GROUP BY day`,
				startIso,
				endIso,
			),
			prisma.$queryRawUnsafe(
				`SELECT DATE(COALESCE("paidAt", "createdAt")) as day,
				        COALESCE(SUM("amountPaid"), 0) as amount
				 FROM "Invoice"
				 WHERE "saleId" IS NULL
				   AND "deletedAt" IS NULL
				   AND status IN ('PAID', 'PARTIAL')
				   AND COALESCE("amountPaid", 0) > 0
				   AND COALESCE("paidAt", "createdAt") >= ?
				   AND COALESCE("paidAt", "createdAt") <= ?
				 GROUP BY day`,
				startIso,
				endIso,
			),
			prisma.$queryRawUnsafe(
				`SELECT DATE(s."paidAt") as day,
				        COALESCE(SUM(sp.amount), 0) as amount
				 FROM "SalePayment" sp
				 JOIN "Sale" s ON s.id = sp."saleId"
				 WHERE s.status = 'VOIDED'
				   AND sp.method = 'CASH'
				   AND s."paidAt" >= ?
				   AND s."paidAt" <= ?
				 GROUP BY day`,
				startIso,
				endIso,
			),
			prisma.$queryRawUnsafe(
				`SELECT DATE("paidAt") as day,
				        COALESCE(SUM("amount"), 0) as amount
				 FROM "Expense"
				 WHERE "deletedAt" IS NULL
				   AND "paidAt" >= ?
				   AND "paidAt" <= ?
				 GROUP BY day`,
				startIso,
				endIso,
			),
			prisma.$queryRawUnsafe(
				`SELECT DATE(COALESCE(po.paid_at, po."receivedAt", po."createdAt")) as day,
				        COALESCE(SUM(poi.quantity * poi."unitCost"), 0) as amount
				 FROM "PurchaseOrder" po
				 JOIN "PurchaseOrderItem" poi ON poi."purchaseOrderId" = po.id
				 WHERE COALESCE(po.is_paid, 1) = 1
				   AND COALESCE(po.paid_at, po."receivedAt", po."createdAt") >= ?
				   AND COALESCE(po.paid_at, po."receivedAt", po."createdAt") <= ?
				 GROUP BY day`,
				startIso,
				endIso,
			),
			prisma.$queryRawUnsafe(
				`SELECT COALESCE(actual_cash, expected_cash, 0) as balance
				 FROM "cash_register_sessions"
				 WHERE status = 'closed'
				   AND closed_at < ?
				 ORDER BY closed_at DESC
				 LIMIT 1`,
				startIso,
			),
		]);

		const cashSalesMap = new Map(
			(cashSalesRows || []).map((row) => [row.day, roundMoney(row.amount)]),
		);
		const repairInflowsMap = new Map(
			(repairInflowsRows || []).map((row) => [row.day, roundMoney(row.amount)]),
		);
		const refundMap = new Map(
			(refundRows || []).map((row) => [row.day, roundMoney(row.amount)]),
		);
		const expenseMap = new Map(
			(expenseRows || []).map((row) => [row.day, roundMoney(row.amount)]),
		);
		const purchaseMap = new Map(
			(purchaseRows || []).map((row) => [row.day, roundMoney(row.amount)]),
		);

		let runningBalance = roundMoney(openingBalanceRows?.[0]?.balance || 0);
		const cashByDay = new Map();
		for (const dayDate of trendDays) {
			const day = toDateLabel(dayDate);
			const inflow = roundMoney(
				(cashSalesMap.get(day) || 0) + (repairInflowsMap.get(day) || 0),
			);
			const outflow = roundMoney(
				(refundMap.get(day) || 0) +
					(expenseMap.get(day) || 0) +
					(purchaseMap.get(day) || 0),
			);
			runningBalance = roundMoney(runningBalance + inflow - outflow);
			cashByDay.set(day, runningBalance);
		}

		return cashByDay;
	}

	async _computeOutstandingRepairValueByDay(prisma, trendDays = []) {
		if (!Array.isArray(trendDays) || trendDays.length < 1) {
			return new Map();
		}
		const latestDayEndIso = endOfDay(
			trendDays[trendDays.length - 1],
		).toISOString();
		const [repairRows, statusRows] = await Promise.all([
			prisma.$queryRawUnsafe(
				`SELECT rj.id as repairJobId,
				        rj."receivedAt" as receivedAt,
				        rj."deletedAt" as deletedAt,
				        COALESCE(rj."finalCost", rj."estimatedCost", 0) as repairValue
				 FROM "RepairJob" rj
				 WHERE rj."receivedAt" <= ?`,
				latestDayEndIso,
			),
			prisma.$queryRawUnsafe(
				`SELECT rsh."repairJobId" as repairJobId,
				        rsh."toStatus" as toStatus,
				        rsh."changedAt" as changedAt
				 FROM "RepairStatusHistory" rsh
				 WHERE rsh."changedAt" <= ?
				 ORDER BY rsh."repairJobId" ASC, rsh."changedAt" ASC, rsh.id ASC`,
				latestDayEndIso,
			),
		]);

		const dayLabels = trendDays.map((dayDate) => toDateLabel(dayDate));
		const dayEnds = trendDays.map((dayDate) => endOfDay(dayDate));
		const totalsByDay = new Map(dayLabels.map((day) => [day, 0]));
		const statusByRepair = new Map();

		for (const row of statusRows || []) {
			const repairJobId = toNumber(row.repairJobId, 0);
			if (repairJobId < 1) {
				continue;
			}
			const existing = statusByRepair.get(repairJobId) || [];
			existing.push({
				changedAt: toSafeDate(row.changedAt),
				status: normalizeText(row.toStatus).toUpperCase(),
			});
			statusByRepair.set(repairJobId, existing);
		}

		for (const row of repairRows || []) {
			const repairJobId = toNumber(row.repairJobId, 0);
			if (repairJobId < 1) {
				continue;
			}
			const receivedAt = toSafeDate(row.receivedAt);
			if (!receivedAt) {
				continue;
			}
			const deletedAt = toSafeDate(row.deletedAt);
			const repairValue = roundMoney(row.repairValue || 0);
			const history = statusByRepair.get(repairJobId) || [];
			let historyIndex = 0;
			let status = "RECEIVED";

			for (let dayIndex = 0; dayIndex < dayLabels.length; dayIndex += 1) {
				const dayEnd = dayEnds[dayIndex];
				if (receivedAt > dayEnd) {
					continue;
				}
				if (deletedAt && deletedAt <= dayEnd) {
					continue;
				}
				while (
					historyIndex < history.length &&
					history[historyIndex].changedAt &&
					history[historyIndex].changedAt <= dayEnd
				) {
					if (history[historyIndex].status) {
						status = history[historyIndex].status;
					}
					historyIndex += 1;
				}
				if (status === "DELIVERED" || status === "CANCELLED") {
					continue;
				}
				const day = dayLabels[dayIndex];
				totalsByDay.set(
					day,
					roundMoney((totalsByDay.get(day) || 0) + repairValue),
				);
			}
		}

		return totalsByDay;
	}

	async _computeLowStockRiskByDay(prisma, trendDays = []) {
		if (!Array.isArray(trendDays) || trendDays.length < 1) {
			return new Map();
		}
		const earliestDayEndIso = endOfDay(trendDays[0]).toISOString();
		const latestDayEndIso = endOfDay(
			trendDays[trendDays.length - 1],
		).toISOString();
		const [itemRows, adjustmentRows] = await Promise.all([
			prisma.$queryRawUnsafe(
				`SELECT ii.id as inventoryItemId,
				        ii.quantity as quantity,
				        ii."minQuantity" as minQuantity,
				        ii."sellPrice" as sellPrice,
				        ii."createdAt" as createdAt,
				        ii."deletedAt" as deletedAt
				 FROM "InventoryItem" ii
				 WHERE ii."createdAt" <= ?`,
				latestDayEndIso,
			),
			prisma.$queryRawUnsafe(
				`SELECT sal."inventoryItemId" as inventoryItemId,
				        sal.delta as delta,
				        sal."createdAt" as createdAt
				 FROM "StockAdjustmentLog" sal
				 WHERE sal."createdAt" > ?
				 ORDER BY sal."inventoryItemId" ASC, sal."createdAt" DESC, sal.id DESC`,
				earliestDayEndIso,
			),
		]);

		const dayLabels = trendDays.map((dayDate) => toDateLabel(dayDate));
		const dayEnds = trendDays.map((dayDate) => endOfDay(dayDate));
		const resultByDay = new Map(
			dayLabels.map((day) => [day, { count: 0, valueAtRisk: 0 }]),
		);
		const adjustmentsByItem = new Map();

		for (const row of adjustmentRows || []) {
			const inventoryItemId = toNumber(row.inventoryItemId, 0);
			if (inventoryItemId < 1) {
				continue;
			}
			const existing = adjustmentsByItem.get(inventoryItemId) || [];
			existing.push({
				createdAt: toSafeDate(row.createdAt),
				delta: toNumber(row.delta, 0),
			});
			adjustmentsByItem.set(inventoryItemId, existing);
		}

		for (const item of itemRows || []) {
			const inventoryItemId = toNumber(item.inventoryItemId, 0);
			if (inventoryItemId < 1) {
				continue;
			}
			const createdAt = toSafeDate(item.createdAt);
			if (!createdAt) {
				continue;
			}
			const deletedAt = toSafeDate(item.deletedAt);
			const quantityNow = Math.round(toNumber(item.quantity, 0));
			const minQuantity = Math.round(toNumber(item.minQuantity, 0));
			const sellPrice = roundMoney(item.sellPrice || 0);
			const adjustments = adjustmentsByItem.get(inventoryItemId) || [];
			let rollbackDelta = 0;
			let adjustmentIndex = 0;

			for (let dayIndex = dayLabels.length - 1; dayIndex >= 0; dayIndex -= 1) {
				const dayEnd = dayEnds[dayIndex];
				while (
					adjustmentIndex < adjustments.length &&
					adjustments[adjustmentIndex].createdAt &&
					adjustments[adjustmentIndex].createdAt > dayEnd
				) {
					rollbackDelta += adjustments[adjustmentIndex].delta;
					adjustmentIndex += 1;
				}
				if (createdAt > dayEnd) {
					continue;
				}
				if (deletedAt && deletedAt <= dayEnd) {
					continue;
				}
				const quantityAtDay = quantityNow - rollbackDelta;
				if (quantityAtDay > minQuantity) {
					continue;
				}
				const day = dayLabels[dayIndex];
				const previous = resultByDay.get(day) || { count: 0, valueAtRisk: 0 };
				const valueAtRisk = roundMoney(
					previous.valueAtRisk + Math.max(0, quantityAtDay) * sellPrice,
				);
				resultByDay.set(day, {
					count: previous.count + 1,
					valueAtRisk,
				});
			}
		}

		return resultByDay;
	}

	async _upsertDashboardStatusSnapshots(prisma, rows = []) {
		for (const row of rows || []) {
			const day = normalizeText(row?.day);
			if (!day) {
				continue;
			}
			await prisma.$executeRawUnsafe(
				`INSERT INTO "dashboard_status_snapshots" (
					"day",
					"cash_position",
					"outstanding_repair_value",
					"low_stock_count",
					"low_stock_value_at_risk",
					"created_at",
					"updated_at"
				)
				VALUES (?, ?, ?, ?, ?, datetime('now','localtime'), datetime('now','localtime'))
				ON CONFLICT("day") DO UPDATE SET
					"cash_position" = excluded."cash_position",
					"outstanding_repair_value" = excluded."outstanding_repair_value",
					"low_stock_count" = excluded."low_stock_count",
					"low_stock_value_at_risk" = excluded."low_stock_value_at_risk",
					"updated_at" = datetime('now','localtime')`,
				day,
				roundMoney(row.cashPosition || 0),
				roundMoney(row.outstandingRepairValue || 0),
				Math.max(0, Math.round(row.lowStockCount || 0)),
				roundMoney(row.lowStockValueAtRisk || 0),
			);
		}
	}

	async _computePeriodMetrics(prisma, start, end) {
		const [
			revenueRows,
			cogsRows,
			expenseRows,
			transactionRows,
			commissionRows,
			returnsRows,
		] = await Promise.all([
			prisma.$queryRawUnsafe(
				`SELECT
				  (SELECT COALESCE(SUM("finalAmount"), 0) FROM "Sale" WHERE status = 'COMPLETED' AND "paidAt" >= ? AND "paidAt" <= ?) as salesRevenue,
				  (SELECT COALESCE(SUM(rj."finalCost"), 0) FROM "RepairJob" rj WHERE rj."deletedAt" IS NULL AND rj.status IN ('DELIVERED', 'COMPLETED')
				     AND COALESCE(rj."deliveredAt", rj."completedAt", rj."createdAt") >= ?
				     AND COALESCE(rj."deliveredAt", rj."completedAt", rj."createdAt") <= ?) as repairRevenue`,
				start.toISOString(),
				end.toISOString(),
				start.toISOString(),
				end.toISOString(),
			),
			prisma.$queryRawUnsafe(
				`SELECT
				  (SELECT COALESCE(SUM(si.quantity * COALESCE(si."unitCost", ii."costPrice")), 0)
				   FROM "SaleItem" si
				   JOIN "Sale" s ON s.id = si."saleId"
				   JOIN "InventoryItem" ii ON ii.id = si."inventoryItemId"
				   WHERE s.status = 'COMPLETED'
				     AND s."paidAt" >= ?
				     AND s."paidAt" <= ?) as saleCogs,
				  (SELECT COALESCE(SUM(rjp.quantity * COALESCE(ii."costPrice", 0)), 0)
				   FROM "RepairJobPart" rjp
				   LEFT JOIN "InventoryItem" ii ON ii.id = rjp."inventoryItemId"
				   JOIN "RepairJob" rj ON rj.id = rjp."repairJobId"
				   WHERE rj."deletedAt" IS NULL
				     AND rj.status IN ('DELIVERED', 'COMPLETED')
				     AND COALESCE(rj."deliveredAt", rj."completedAt", rj."createdAt") >= ?
				     AND COALESCE(rj."deliveredAt", rj."completedAt", rj."createdAt") <= ?) as repairCogs`,
				start.toISOString(),
				end.toISOString(),
				start.toISOString(),
				end.toISOString(),
			),
			prisma.$queryRawUnsafe(
				`SELECT COALESCE(SUM("amount"), 0) as expenses
				 FROM "Expense"
				 WHERE "deletedAt" IS NULL
				   AND "paidAt" >= ?
				   AND "paidAt" <= ?`,
				start.toISOString(),
				end.toISOString(),
			),
			prisma.$queryRawUnsafe(
				`SELECT
				  (SELECT COALESCE(COUNT(*), 0)
				   FROM "Sale"
				   WHERE status = 'COMPLETED'
				     AND "paidAt" >= ?
				     AND "paidAt" <= ?) as saleTransactions,
				  (SELECT COALESCE(COUNT(*), 0)
				   FROM "RepairJob"
				   WHERE "deletedAt" IS NULL
				     AND status IN ('DELIVERED', 'COMPLETED')
				     AND COALESCE("deliveredAt", "completedAt", "createdAt") >= ?
				     AND COALESCE("deliveredAt", "completedAt", "createdAt") <= ?) as repairTransactions`,
				start.toISOString(),
				end.toISOString(),
				start.toISOString(),
				end.toISOString(),
			),
			prisma.$queryRawUnsafe(
				`SELECT COALESCE(SUM(CASE WHEN type = 'EARN' THEN amount WHEN type = 'CLAWBACK' THEN -amount ELSE 0 END), 0) as amount
				 FROM "EmployeeLedger"
				 WHERE type IN ('EARN', 'CLAWBACK')
				   AND "createdAt" >= ?
				   AND "createdAt" <= ?`,
				start.toISOString(),
				end.toISOString(),
			),
			prisma.$queryRawUnsafe(
				`SELECT
				  (SELECT COALESCE(SUM(r."amountRefunded"), 0) FROM "Return" r WHERE r."createdAt" >= ? AND r."createdAt" <= ?) as totalRefundsIssued,
				  (SELECT COALESCE(SUM(ri.quantity * COALESCE(si."unitCost", ii."costPrice")), 0)
				   FROM "ReturnItem" ri
				   JOIN "Return" r ON r.id = ri."returnId"
				   JOIN "SaleItem" si ON si.id = ri."saleItemId"
				   JOIN "InventoryItem" ii ON ii.id = si."inventoryItemId"
				   WHERE r."createdAt" >= ? AND r."createdAt" <= ?) as returnedCost`,
				start.toISOString(),
				end.toISOString(),
				start.toISOString(),
				end.toISOString(),
			),
		]);

		const revenue = Math.max(
			0,
			roundMoney(
				toNumber(revenueRows?.[0]?.salesRevenue, 0) +
					toNumber(revenueRows?.[0]?.repairRevenue, 0) -
					toNumber(returnsRows?.[0]?.totalRefundsIssued, 0),
			),
		);
		const cogs = Math.max(
			0,
			roundMoney(
				toNumber(cogsRows?.[0]?.saleCogs, 0) -
					toNumber(returnsRows?.[0]?.returnedCost, 0) +
					toNumber(cogsRows?.[0]?.repairCogs, 0),
			),
		);
		const expenses = roundMoney(
			toNumber(expenseRows?.[0]?.expenses, 0) +
				toNumber(commissionRows?.[0]?.amount, 0),
		);
		const grossProfit = roundMoney(revenue - cogs);
		const profit = roundMoney(grossProfit - expenses);
		const transactions =
			toNumber(transactionRows?.[0]?.saleTransactions, 0) +
			toNumber(transactionRows?.[0]?.repairTransactions, 0);
		return {
			revenue,
			cogs,
			expenses,
			grossProfit,
			profit,
			transactions,
		};
	}

	async _computeAnnualMetrics(prisma, start, end) {
		return this._computePeriodMetrics(prisma, start, end);
	}
}

export const createReportService = (options = {}) => new ReportService(options);

export default ReportService;
