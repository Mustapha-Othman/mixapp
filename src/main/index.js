import "dotenv/config";
import crypto from "node:crypto";
import fssync from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { pathToFileURL } from "node:url";
import { app, BrowserWindow, dialog, ipcMain, Menu, net, protocol, shell } from "electron";

import JsBarcode from "jsbarcode";
import Papa from "papaparse";

const APP_MODULE_STARTED_AT = performance.now();
const IPC_WARNING_MS = 200;
const REPORT_WARNING_MS = 1000;
const LICENSE_SUPPORT_WHATSAPP = "201272797670";

const shouldLogPerformance = () => !app.isPackaged || process.env.UNOLITESYSTEM_PERF_LOG === "1";

const logPerformanceDuration = (label, startedAt, warningThresholdMs = IPC_WARNING_MS) => {
	if (!shouldLogPerformance()) {
		return;
	}
	const durationMs = Math.round((performance.now() - startedAt) * 10) / 10;
	const method = durationMs >= warningThresholdMs ? "warn" : "info";
	console[method](`[performance] ${label}: ${durationMs}ms`);
};

import {
	addDebtPayment,
	addRepairPart,
	addRepairPhoto,
	addRepairService,
	adjustInventoryStock,
	authenticateAppUser,
	backupDatabaseTo,
	cancelDebt,
	changeAuthPassword,
	closeDatabase,
	createAuthUser,
	createCustomer,
	createDamagedStock,
	createDebt,
	createElectronicProviderSettlement,
	createElectronicServiceCatalogItem,
	createElectronicServiceProvider,
	createElectronicServiceTransaction,
	createExpense,
	createExpenseCategory,
	createInventoryAdjustment,
	createInventoryCategory,
	createInventoryItem,
	createInvoice,
	createPurchaseOrder,
	createRepair,
	createRepairServiceCatalogItem,
	createReturn,
	createSale,
	createSupplier,
	createTechnician,
	deleteAuthUser,
	deleteCustomer,
	deleteExpense,
	deleteExpenseCategory,
	deleteInventoryCategory,
	deleteInventoryItem,
	deleteInvoice,
	deleteParkedSale,
	deletePurchaseOrder,
	deleteRepair,
	deleteRepairPart,
	deleteRepairPhoto,
	deleteRepairService,
	deleteSupplier,
	deleteTechnician,
	ensureInventoryItemBarcode,
	exportInventoryCsvRecords,
	getAuditLogFilters,
	getAuditLogSummary,
	getAuditLogs,
	getAuditLogsForExport,
	getAuthUserById,
	getAuthUsers,
	getBootstrapData,
	getCashierActivityDashboard,
	getCustomerById,
	getCustomerLoyaltyBalance,
	getCustomers,
	getDamagedStock,
	getDatabaseFilePath,
	getDebtById,
	getDebts,
	getDashboardFocus,
	getElectronicProviderSettlements,
	getElectronicServiceCatalog,
	getElectronicServiceProviders,
	getElectronicServicesDashboard,
	getElectronicServiceTransactionById,
	getElectronicServiceTransactions,
	getExpenseCategories,
	getExpenses,
	getInventory,
	getInventoryAdjustments,
	getInventoryByCode,
	getInventoryById,
	getInventoryCategories,
	getInventoryPriceHistory,
	getInventoryStockCounts,
	getInvoiceById,
	getInvoicePdfData,
	getInvoices,
	getLowStockItems,
	getLowStockSummary,
	getParkedSales,
	getPosInventoryProducts,
	getPurchaseOrders,
	getRefundById,
	getRefunds,
	getRepairById,
	getRepairServiceCatalog,
	getRepairs,
	getRepairTicketData,
	getSaleById,
	getSales,
	getSettings,
	getStockAdjustments,
	getSuppliers,
	getTechnicians,
	getWhatsAppDiagnostics,
	importInventoryCsvRecords,
	initializeDatabase,
	logAuditAction,
	markDebtAsPaid,
	parkSale,
	payPurchaseOrder,
	previewElectronicServiceTransaction,
	receivePurchaseOrder,
	refundRepairPayment,
	resetDatabase,
	restoreDatabaseFrom,
	resumeParkedSale,
	revealRepairPin,
	reverseElectronicServiceTransaction,
	runWithAuditContext,
	sendCustomerWhatsAppMessage,
	sendWhatsAppBroadcast,
	updateAuthUser,
	updateCustomer,
	updateDebt,
	updateElectronicServiceCatalogItem,
	updateElectronicServiceProvider,
	updateExpense,
	updateExpenseCategory,
	updateInventoryCategory,
	updateInventoryItem,
	updateInvoice,
	updateInvoiceStatus,
	updateRepair,
	updateRepairService,
	updateRepairServiceCatalogItem,
	updateRepairStatus,
	updateSettings,
	updateSupplier,
	updateTechnician,
	voidSale,
} from "../database";
import { formatHumanDateTime } from "../lib/dateTime.ts";
import { translate } from "../lib/lang.ts";
import { applyBackupRetention } from "./backupRetention.js";
import { redactCashierSensitiveData, restrictCashierInventoryFilters } from "./cashierDataPolicy.js";
import { getAppConfig, updateAppConfig } from "./configStore";
import { createLicenseManager } from "./licenseManager";
import { resolveImagePath } from "./mediaStorage.js";
import { createReportService } from "./reportService";
import { createUpdateService } from "./updateService.js";

let mainWindow;
let licenseManager;
let updateService;
let startupReadyPromise = Promise.resolve({ ready: true, maintenanceMode: "fast", timingsMs: {} });
const MEDIA_PROTOCOL = "unolitesystem-media";
const ALL_ROLES = ["ADMIN", "CASHIER", "TECHNICIAN"];
const FRONT_OFFICE_ROLES = ["ADMIN", "CASHIER"];
const ADMIN_TECH_ROLES = ["ADMIN", "TECHNICIAN"];
const ADMIN_ONLY = ["ADMIN"];

if (process.platform !== "darwin") {
	app.commandLine.appendSwitch("use-angle", "gl");
}
let isHandlingQuitFlow = false;
const REPORT_ROLE_ACCESS = {
	"financial-dashboard": ALL_ROLES,
	"daily-sales-summary": ["ADMIN", "CASHIER"],
	"weekly-report": ADMIN_ONLY,
	"monthly-profit-loss": ADMIN_ONLY,
	"income-statement": ADMIN_ONLY,
	"cash-flow": ADMIN_ONLY,
	"sales-detail": ADMIN_ONLY,
	"product-performance": ADMIN_ONLY,
	"repair-jobs-financial": ["ADMIN", "TECHNICIAN"],
	"tax-report": ADMIN_ONLY,
	"inventory-valuation": ADMIN_ONLY,
	"expense-report": ADMIN_ONLY,
	"supplier-purchasing": ADMIN_ONLY,
	"customer-revenue": ADMIN_ONLY,
	"cashier-shift": ["ADMIN", "CASHIER"],
	"yearly-summary": ADMIN_ONLY,
	"electronic-services": ADMIN_ONLY,
};
const LEGACY_REPORT_TYPE_ALIASES = {
	income: "income-statement",
	expenses: "expense-report",
	"profit-loss": "monthly-profit-loss",
	inventory: "inventory-valuation",
	"repair-performance": "repair-jobs-financial",
};
let currentSessionUser = null;
let currentSessionId = null;
let mainMenuLanguage = "ar";
const reportService = createReportService({
	dialog,
	getMainWindow: () => mainWindow,
});

const resetCurrentSession = () => {
	currentSessionUser = null;
	currentSessionId = null;
};

const beginCurrentSession = () => {
	currentSessionId =
		typeof crypto.randomUUID === "function"
			? crypto.randomUUID()
			: `${Date.now()}-${Math.round(Math.random() * 1_000_000)}`;
};

const touchCurrentSession = () => {};

const hasSessionTimedOut = () => {
	// Session locking is handled in the renderer via PIN unlock.
	// Keep main-process session alive to avoid forced re-login on inactivity.
	return false;
};

const getCurrentSessionDisplayName = () => {
	if (!currentSessionUser) {
		return null;
	}
	return currentSessionUser.displayName || currentSessionUser.username || null;
};

const isReportAllowedForRole = (reportType, role) => (REPORT_ROLE_ACCESS[reportType] || ADMIN_ONLY).includes(role);

protocol.registerSchemesAsPrivileged([
	{
		scheme: MEDIA_PROTOCOL,
		privileges: {
			secure: true,
			standard: true,
			supportFetchAPI: true,
			corsEnabled: true,
			stream: true,
		},
	},
]);

const registerMediaProtocol = () => {
	protocol.handle(MEDIA_PROTOCOL, async (request) => {
		try {
			const requestUrl = new URL(request.url);
			const mediaPath = requestUrl.searchParams.get("path");
			const resolvedMediaPath = resolveImagePath(mediaPath);
			if (!resolvedMediaPath) {
				return new Response(tMain("main.invalidMediaPath"), { status: 400 });
			}
			if (!fssync.existsSync(resolvedMediaPath)) {
				return new Response(tMain("main.mediaFileNotFound"), { status: 404 });
			}
			return net.fetch(pathToFileURL(path.normalize(resolvedMediaPath)).toString());
		} catch {
			return new Response(tMain("main.invalidMediaRequest"), { status: 400 });
		}
	});
};

const normalizeText = (value) => `${value ?? ""}`.trim();

const money = (value) => {
	const amount = Number.parseFloat(`${value ?? "0"}`) || 0;
	return new Intl.NumberFormat("en-EG", {
		style: "currency",
		currency: "EGP",
		currencyDisplay: "symbol",
		minimumFractionDigits: 0,
		maximumFractionDigits: 2,
		useGrouping: true,
		notation: "standard",
		compactDisplay: "short",
		numberingSystem: "latn",
	}).format(amount);
};

const normalizeUiLanguage = (language) => (language === "ar" ? "ar" : "en");

const buildBackupStamp = () => {
	const now = new Date();
	return [
		now.getFullYear(),
		String(now.getMonth() + 1).padStart(2, "0"),
		String(now.getDate()).padStart(2, "0"),
		"-",
		String(now.getHours()).padStart(2, "0"),
		String(now.getMinutes()).padStart(2, "0"),
		String(now.getSeconds()).padStart(2, "0"),
	].join("");
};

const runBackupRetention = async (folderPath, currentBackupPath) => {
	const appConfig = getAppConfig();
	const retentionDays = Number(appConfig?.databaseBackupRetentionDays ?? 7);
	await applyBackupRetention({
		folderPath,
		currentBackupPath,
		retentionDays,
		logger: console,
		onBackupDeleted: (backup) =>
			logAuditAction({
				action: "BACKUP_DELETED",
				module: "Settings",
				entityType: "backup",
				entityLabel: backup.filePath,
				oldValue: { filePath: backup.filePath },
				details: `Old backup deleted: ${backup.filePath}.`,
			}).catch(() => undefined),
		onBackupDeleteFailed: (backup, error) =>
			logAuditAction({
				action: "BACKUP_DELETE_FAILED",
				module: "Settings",
				entityType: "backup",
				entityLabel: backup.filePath,
				oldValue: { filePath: backup.filePath },
				details: `Failed to delete backup: ${backup.filePath}. ${
					error instanceof Error ? error.message : `${error ?? ""}`
				}`,
				isSuspicious: true,
			}).catch(() => undefined),
	});
};

const moneyLocalized = (value, language = "en") => {
	const amount = Number.parseFloat(`${value ?? "0"}`) || 0;
	const locale = normalizeUiLanguage(language) === "ar" ? "ar-EG" : "en-EG";
	return new Intl.NumberFormat(locale, {
		style: "currency",
		currency: "EGP",
		currencyDisplay: "symbol",
		minimumFractionDigits: 0,
		maximumFractionDigits: 2,
		useGrouping: true,
		notation: "standard",
		compactDisplay: "short",
		numberingSystem: "latn",
	}).format(amount);
};

const tMain = (key, language = "en") => translate(normalizeUiLanguage(language), key);
const tMenu = (key) => tMain(key, mainMenuLanguage);
const formatMainText = (key, values = {}) => {
	let text = tMain(key);
	for (const [name, value] of Object.entries(values)) {
		text = text.replaceAll(`{${name}}`, `${value ?? ""}`);
	}
	return text;
};

const dateText = (value, language = "en") => {
	return formatHumanDateTime(value, normalizeUiLanguage(language), "-");
};

const rowsToCsv = (rows) => {
	const escapeCell = (cell) => {
		const text = `${cell ?? ""}`;
		if (text.includes(",") || text.includes("\n") || text.includes('"')) {
			return `"${text.replaceAll('"', '""')}"`;
		}
		return text;
	};
	return rows.map((row) => row.map(escapeCell).join(",")).join("\n");
};

const htmlEscape = (value) =>
	`${value ?? ""}`.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const buildCode128BarcodeSvg = (value) => {
	const barcodeValue = `${value ?? ""}`.trim();
	if (!barcodeValue) {
		return "";
	}
	try {
		const target = {};
		JsBarcode(target, barcodeValue, {
			format: "CODE128",
			displayValue: false,
			margin: 0,
		});
		const modules = (target.encodings || []).map((encoding) => encoding.data || "").join("");
		if (!modules) {
			return "";
		}
		const quietZone = 10;
		const height = 48;
		const bars = [];
		let runStart = -1;
		for (let index = 0; index <= modules.length; index += 1) {
			if (modules[index] === "1" && runStart < 0) {
				runStart = index;
			} else if (modules[index] !== "1" && runStart >= 0) {
				bars.push(`<rect x="${quietZone + runStart}" y="0" width="${index - runStart}" height="${height}" />`);
				runStart = -1;
			}
		}
		const viewBoxWidth = modules.length + quietZone * 2;
		return `<svg class="invoice-barcode" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${viewBoxWidth} ${height}" role="img" aria-label="${htmlEscape(barcodeValue)}" preserveAspectRatio="none"><rect width="${viewBoxWidth}" height="${height}" fill="#fff"/><g fill="#111827">${bars.join("")}</g></svg>`;
	} catch {
		return "";
	}
};

const toMediaImageSrc = (filePath) => {
	const rawPath = `${filePath ?? ""}`.trim();
	if (!rawPath) {
		return "";
	}
	return `${MEDIA_PROTOCOL}://local/image?path=${encodeURIComponent(rawPath)}`;
};

const buildInvoiceHtml = (invoice, settings, language = "en", printOptions = {}) => {
	const normalizedLanguage = normalizeUiLanguage(language);
	const isArabic = normalizedLanguage === "ar";
	const isThermal = printOptions?.printerMode === "THERMAL";
	const thermalPaperSize = printOptions?.thermalPaperSize === "58mm" ? "58mm" : "80mm";
	const t = (key) => tMain(key, normalizedLanguage);
	const invoiceStatusLabel = t(`reportValues.${`${invoice.status || ""}`.toLowerCase()}`) || invoice.status || "-";
	const invoiceStatusClass = `status-${`${invoice.status || "draft"}`.toLowerCase()}`;
	const logoSrc = toMediaImageSrc(settings?.logoPath);
	const invoiceBarcodeValue = invoice.invoiceNumber;
	const invoiceBarcodeSvg = buildCode128BarcodeSvg(invoiceBarcodeValue);
	const invoiceNotes = `${invoice.notes || settings?.invoiceNotesTemplate || ""}`.trim();
	const returnedQuantityBySaleItemId = new Map();
	for (const returnRow of invoice.sale?.returns || []) {
		for (const returnItem of returnRow.items || []) {
			const saleItemId = Number(returnItem?.saleItemId || 0);
			if (!saleItemId) {
				continue;
			}
			returnedQuantityBySaleItemId.set(
				saleItemId,
				(returnedQuantityBySaleItemId.get(saleItemId) || 0) + Number(returnItem?.quantity || 0),
			);
		}
	}
	const hasRefundedItems = [...returnedQuantityBySaleItemId.values()].some((quantity) => Number(quantity || 0) > 0);
	const lineItems = (invoice.sale?.items || []).map((item) => {
		const returnedQuantity = returnedQuantityBySaleItemId.get(Number(item.id || 0)) || 0;
		const purchasedQuantity = Number(item.quantity || 0);
		const isFullyRefunded = purchasedQuantity > 0 && returnedQuantity >= purchasedQuantity;
		const hasRefund = returnedQuantity > 0;
		const refundLabel = isFullyRefunded
			? t("invoices.fullyRefunded")
			: hasRefund
				? `${t("invoices.partiallyRefunded")}: ${returnedQuantity}/${purchasedQuantity}`
				: "";
		return `
		<tr class="${isFullyRefunded ? "line-refunded-full" : hasRefund ? "line-refunded-partial" : ""}">
			<td>
				<div class="item-name">${item.inventoryItem?.name ?? t("pdf.item")}</div>
				${hasRefund ? `<div class="refund-note">${refundLabel}</div>` : ""}
			</td>
			<td>${item.quantity}</td>
			<td>${moneyLocalized(item.unitPrice, normalizedLanguage)}</td>
			<td>${moneyLocalized(item.subtotal, normalizedLanguage)}</td>
		</tr>`;
	});

	if (invoice.repairJob && lineItems.length < 1) {
		const repair = invoice.repairJob;
		const partsTotal = (repair.parts || []).reduce(
			(sum, part) => sum + Number(part?.unitCost || 0) * Number(part?.quantity || 1),
			0,
		);
		const servicesTotal = (repair.services || []).reduce(
			(sum, service) => sum + Number(service?.unitPrice || 0) * Number(service?.quantity || 1),
			0,
		);
		const laborAmount = Math.max(
			0,
			Number(repair.laborCost || 0) || Number(invoice.subtotal || 0) - partsTotal - servicesTotal,
		);
		if (laborAmount > 0) {
			lineItems.push(`
		<tr>
			<td>${isArabic ? "مصنعية" : "Labor"} - ${repair.ticketNumber}</td>
			<td>1</td>
			<td>${moneyLocalized(laborAmount, normalizedLanguage)}</td>
			<td>${moneyLocalized(laborAmount, normalizedLanguage)}</td>
		</tr>`);
		}
		for (const service of repair.services || []) {
			const quantity = Number(service?.quantity || 1);
			const unitPrice = Number(service?.unitPrice || 0);
			lineItems.push(`
		<tr>
			<td>${isArabic ? "خدمة" : "Service"} - ${service?.name || t("main.service")}</td>
			<td>${quantity}</td>
			<td>${moneyLocalized(unitPrice, normalizedLanguage)}</td>
			<td>${moneyLocalized(unitPrice * quantity, normalizedLanguage)}</td>
		</tr>`);
		}
		for (const part of repair.parts || []) {
			const quantity = Number(part?.quantity || 1);
			const unitPrice = Number(part?.unitCost || 0);
			lineItems.push(`
		<tr>
			<td>${isArabic ? "قطعة غيار" : "Part"} - ${part?.partName || part?.inventoryItem?.name || t("pdf.item")}</td>
			<td>${quantity}</td>
			<td>${moneyLocalized(unitPrice, normalizedLanguage)}</td>
			<td>${moneyLocalized(unitPrice * quantity, normalizedLanguage)}</td>
		</tr>`);
		}
	}

	if (lineItems.length < 1) {
		lineItems.push(`
		<tr>
			<td>${invoice.repairJob ? `${t("main.repair")} ${invoice.repairJob.ticketNumber}` : t("main.service")}</td>
			<td>1</td>
			<td>${moneyLocalized(invoice.subtotal, normalizedLanguage)}</td>
			<td>${moneyLocalized(invoice.subtotal, normalizedLanguage)}</td>
		</tr>`);
	}

	const pdfFooter = `${process.env.PDF_FOOTER ?? ""}`.trim();
	if (isThermal) {
		const compact = thermalPaperSize === "58mm";
		return `
	<!doctype html>
	<html lang="${normalizedLanguage}" dir="${isArabic ? "rtl" : "ltr"}">
		<head>
			<meta charset="utf-8" />
			<title>${htmlEscape(invoice.invoiceNumber)}</title>
			<style>
				@page { margin: 0; }
				* { box-sizing: border-box; }
				html, body { width: ${thermalPaperSize}; margin: 0; padding: 0; background: #fff; }
				body { font-family: Tahoma, Arial, sans-serif; color: #111827; direction: ${isArabic ? "rtl" : "ltr"}; text-align: start; }
				.receipt { width: ${thermalPaperSize}; padding: ${compact ? "2.5mm 2mm 3mm" : "3.5mm 3mm 4mm"}; overflow: hidden; }
				.brand { text-align: center; padding-bottom: 2.5mm; border-bottom: 1px dashed #64748b; }
				.logo { width: ${compact ? "12mm" : "15mm"}; height: ${compact ? "12mm" : "15mm"}; object-fit: contain; margin-bottom: 1.5mm; }
				h1 { margin: 0; font-size: ${compact ? "14px" : "17px"}; line-height: 1.35; }
				.small { color: #4b5563; font-size: ${compact ? "8px" : "9px"}; line-height: 1.5; }
				.invoice-heading { padding: 2.5mm 0; text-align: center; border-bottom: 1px dashed #64748b; }
				.invoice-heading strong { display: block; font-size: ${compact ? "13px" : "15px"}; }
				.invoice-number { direction: ltr; font-weight: 800; font-size: ${compact ? "10px" : "11px"}; margin-top: 1mm; }
				.meta { padding: 2mm 0; border-bottom: 1px dashed #64748b; }
				.meta-row, .total-row { display: flex; justify-content: space-between; gap: 2mm; padding: .7mm 0; font-size: ${compact ? "8.5px" : "10px"}; }
				.meta-row span:last-child, .total-row span:last-child { text-align: end; font-weight: 700; font-variant-numeric: tabular-nums; }
				table { width: 100%; table-layout: fixed; border-collapse: collapse; margin-top: 2mm; }
				th, td { padding: ${compact ? "1.2mm .5mm" : "1.5mm .8mm"}; border-bottom: 1px dashed #cbd5e1; font-size: ${compact ? "7.5px" : "9px"}; vertical-align: top; overflow-wrap: anywhere; }
				th { font-weight: 800; border-bottom-color: #111827; }
				th:first-child, td:first-child { width: 46%; text-align: start; }
				th:not(:first-child), td:not(:first-child) { text-align: center; font-variant-numeric: tabular-nums; }
				.item-name { font-weight: 700; }
				.refund-note { margin-top: .8mm; font-size: 7px; font-weight: 700; }
				.line-refunded-full td { text-decoration: line-through; }
				.line-refunded-full .refund-note { text-decoration: none; }
				.totals { padding: 2mm 0; border-bottom: 1px dashed #64748b; }
				.total-row.grand { margin-top: 1mm; padding-top: 1.5mm; border-top: 1px solid #111827; font-size: ${compact ? "11px" : "13px"}; font-weight: 800; }
				.notes { padding: 2mm 0; border-bottom: 1px dashed #64748b; font-size: ${compact ? "8px" : "9px"}; line-height: 1.6; white-space: pre-wrap; overflow-wrap: anywhere; }
				.notes strong { display: block; margin-bottom: 1mm; }
				.barcode-block { padding: 2.5mm ${compact ? "1.5mm" : "5mm"} 1.5mm; text-align: center; }
				.invoice-barcode { display: block; width: 100%; height: ${compact ? "13mm" : "16mm"}; }
				.barcode-value { direction: ltr; margin-top: 1mm; font: 700 ${compact ? "8px" : "9px"} Tahoma, sans-serif; }
				.scan-hint { margin-top: 1mm; color: #4b5563; font-size: ${compact ? "7px" : "8px"}; }
				.footer { padding-top: 2mm; text-align: center; font-size: ${compact ? "7.5px" : "8.5px"}; line-height: 1.6; }
			</style>
		</head>
		<body>
			<main class="receipt">
				<header class="brand">
					${logoSrc ? `<img class="logo" src="${logoSrc}" alt="" />` : ""}
					<h1>${htmlEscape(settings?.shopName || t("app.title"))}</h1>
					<div class="small">${htmlEscape(settings?.address || "")}</div>
					<div class="small">${htmlEscape(settings?.phone || "")}${settings?.email ? ` · ${htmlEscape(settings.email)}` : ""}</div>
				</header>
				<section class="invoice-heading">
					<strong>${t("invoices.invoiceNumber")}</strong>
					<div class="invoice-number">${htmlEscape(invoice.invoiceNumber)}</div>
				</section>
				<section class="meta">
					<div class="meta-row"><span>${t("pdf.date")}</span><span>${dateText(invoice.createdAt, normalizedLanguage)}</span></div>
					<div class="meta-row"><span>${t("pdf.customer")}</span><span>${htmlEscape(invoice.customer?.name || "-")}</span></div>
					${invoice.customer?.phone ? `<div class="meta-row"><span>${t("common.phone")}</span><span dir="ltr">${htmlEscape(invoice.customer.phone)}</span></div>` : ""}
					<div class="meta-row"><span>${t("invoices.cashier")}</span><span>${htmlEscape(invoice.cashierName || "-")}</span></div>
					<div class="meta-row"><span>${t("main.paymentStatus")}</span><span>${invoiceStatusLabel}</span></div>
				</section>
				<table>
					<thead><tr><th>${t("common.description")}</th><th>${t("pdf.qty")}</th><th>${t("pdf.unitPrice")}</th><th>${t("pdf.total")}</th></tr></thead>
					<tbody>${lineItems.join("\n")}</tbody>
				</table>
				<section class="totals">
					<div class="total-row"><span>${t("sales.subtotal")}</span><span>${moneyLocalized(invoice.subtotal, normalizedLanguage)}</span></div>
					<div class="total-row"><span>${t("sales.tax")}</span><span>${moneyLocalized(invoice.taxAmount, normalizedLanguage)}</span></div>
					<div class="total-row"><span>${t("sales.discount")}</span><span>${moneyLocalized(invoice.discountAmount, normalizedLanguage)}</span></div>
					<div class="total-row grand"><span>${t("pdf.total")}</span><span>${moneyLocalized(invoice.total, normalizedLanguage)}</span></div>
					<div class="total-row"><span>${t("main.paid")}</span><span>${moneyLocalized(invoice.amountPaid, normalizedLanguage)}</span></div>
					<div class="total-row"><span>${t("main.amountDue")}</span><span>${moneyLocalized(invoice.amountDue, normalizedLanguage)}</span></div>
				</section>
				${invoiceNotes ? `<section class="notes"><strong>${t("invoices.invoiceNotes")}</strong>${htmlEscape(invoiceNotes)}</section>` : ""}
				${invoiceBarcodeSvg ? `<section class="barcode-block">${invoiceBarcodeSvg}<div class="barcode-value">${htmlEscape(invoice.invoiceNumber)}</div><div class="scan-hint">${t("invoices.scanBarcodeHint")}</div></section>` : ""}
				<footer class="footer"><strong>${t("main.thankYouForBusiness")}</strong>${pdfFooter ? `<div>${htmlEscape(pdfFooter)}</div>` : ""}</footer>
			</main>
		</body>
	</html>`;
	}
	return `
	<!doctype html>
	<html lang="${normalizedLanguage}" dir="${isArabic ? "rtl" : "ltr"}">
		<head>
			<meta charset="utf-8" />
			<title>${invoice.invoiceNumber}</title>
				<style>
					@page { size: A4; margin: 0; }
					* { box-sizing: border-box; }
					body { font-family: Tahoma, Arial, sans-serif; margin: 0; color: #111827; direction: ${isArabic ? "rtl" : "ltr"}; text-align: start; background: #fff; }
					.invoice-page { min-height: 297mm; padding: 14mm 15mm 11mm; border-top: 2mm solid #4f46e5; }
					.header { display: flex; justify-content: space-between; padding-bottom: 18px; gap: 20px; align-items: flex-start; border-bottom: 1px solid #dbe2ea; }
					.brand { display: flex; gap: 12px; align-items: center; }
					.logo { width: 62px; height: 62px; object-fit: contain; border: 1px solid #d1d5db; border-radius: 10px; padding: 4px; background: #fff; }
					h1 { margin: 0 0 5px; font-size: 22px; }
					.small { color: #4b5563; font-size: 12px; }
				.invoice-identity { min-width: 230px; text-align: end; }
				.invoice-identity h2 { margin: 0; font-size: 27px; }
				.invoice-number { direction: ltr; margin-top: 6px; font-size: 15px; font-weight: 800; }
				.status { display: inline-block; margin-top: 8px; padding: 4px 9px; border: 1px solid #cbd5e1; border-radius: 999px; background: #f8fafc; color: #334155; font-size: 11px; font-weight: 700; }
				.status-paid { border-color: #a7f3d0; background: #ecfdf5; color: #047857; }
				.status-partial, .status-sent { border-color: #fde68a; background: #fffbeb; color: #92400e; }
				.status-void { border-color: #fecaca; background: #fef2f2; color: #991b1b; }
				.info-grid { display: grid; grid-template-columns: 1.2fr 1fr; gap: 12px; margin: 18px 0; }
				.info-card { padding: 13px 15px; border: 1px solid #dbe2ea; border-radius: 9px; background: #fff; }
				.info-card.soft { background: #f8fafc; }
				.label { display: block; margin-bottom: 5px; color: #64748b; font-size: 10px; font-weight: 700; }
				.meta-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px 16px; }
				.meta-value { font-size: 12px; font-weight: 700; font-variant-numeric: tabular-nums; }
				table { width: 100%; border-collapse: separate; border-spacing: 0; overflow: hidden; border: 1px solid #dbe2ea; border-radius: 9px; }
				th, td { padding: 9px; text-align: start; font-size: 12px; }
				th { background: #111827; color: #fff; font-size: 11px; }
				td { border-top: 1px solid #dbe2ea; font-variant-numeric: tabular-nums; }
				tbody tr:first-child td { border-top: 0; }
				th:not(:first-child), td:not(:first-child) { text-align: center; }
				.item-name { font-weight: 500; }
				.refund-note { margin-top: 4px; font-size: 11px; font-weight: 700; }
				.line-refunded-full td { text-decoration: line-through; color: #991b1b; }
				.line-refunded-full .refund-note { text-decoration: none; color: #b91c1c; }
				.line-refunded-partial td:first-child .item-name { text-decoration: underline; text-decoration-thickness: 2px; text-underline-offset: 2px; text-decoration-color: #d97706; }
				.line-refunded-partial .refund-note { color: #b45309; }
				.settlement { display: grid; grid-template-columns: 1fr 300px; gap: 18px; align-items: start; margin-top: 16px; }
				.notes { min-height: 112px; padding: 13px 15px; border: 1px solid #dbe2ea; border-radius: 9px; color: #4b5563; font-size: 11px; line-height: 1.7; white-space: pre-wrap; overflow-wrap: anywhere; }
				.summary { width: 100%; margin: 0; padding: 7px 14px; border: 1px solid #dbe2ea; border-radius: 9px; background: #f8fafc; }
				.summary td { border: none; padding: 5px 0; }
				.summary .grand-total td { padding-top: 10px; border-top: 1px solid #dbe2ea; font-size: 15px; }
				.refund-badge { display: inline-block; margin-inline-start: 8px; padding: 2px 8px; border: 1px solid #f59e0b; border-radius: 999px; background: #fef3c7; color: #92400e; font-size: 11px; font-weight: 700; vertical-align: middle; }
				.right { text-align: end; }
				.barcode-section { display: grid; grid-template-columns: 1fr 290px; gap: 18px; align-items: center; margin-top: 18px; padding: 13px 16px; border: 1px solid #c7d2fe; border-radius: 9px; background: #eef2ff; }
				.barcode-copy strong { display: block; margin-bottom: 4px; font-size: 12px; }
				.barcode-copy span { color: #475569; font-size: 10px; }
				.barcode-wrap { padding: 7px 11px 5px; border: 1px solid #dbe2ea; border-radius: 7px; background: #fff; text-align: center; }
				.invoice-barcode { display: block; width: 100%; height: 48px; }
				.barcode-value { direction: ltr; margin-top: 3px; font: 700 10px Tahoma, sans-serif; }
				.footer { margin-top: 20px; padding-top: 13px; border-top: 1px solid #e5e7eb; font-size: 11px; color: #4b5563; }
				.pdf-footer-line { margin-top: 16px; padding-top: 10px; border-top: 1px solid #e5e7eb; text-align: center; font-size: 11px; color: #6b7280; }
			</style>
		</head>
				<body><main class="invoice-page">
					<div class="header">
						<div class="brand">
							${logoSrc ? `<img class="logo" src="${logoSrc}" alt="logo" />` : ""}
							<div>
							<h1>${settings?.shopName || t("app.title")}</h1>
							<div class="small">${settings?.address || t("settings.shopAddress")}</div>
							<div class="small">${settings?.phone || t("settings.shopPhone")} ${settings?.email ? `• ${settings.email}` : ""}</div>
							</div>
						</div>
						<div class="invoice-identity">
							<h2>${t("invoices.invoiceNumber")}</h2>
							<div class="invoice-number">${htmlEscape(invoice.invoiceNumber)}</div>
							<div class="status ${invoiceStatusClass}">${invoiceStatusLabel}</div>
						</div>
					</div>
					<section class="info-grid">
						<div class="info-card"><span class="label">${t("pdf.customer")}</span><strong>${htmlEscape(invoice.customer?.name || "-")}</strong><div class="small" dir="ltr">${htmlEscape(invoice.customer?.phone || "")}</div></div>
						<div class="info-card soft"><div class="meta-grid">
							<div><span class="label">${t("pdf.date")}</span><div class="meta-value">${dateText(invoice.createdAt, normalizedLanguage)}</div></div>
							<div><span class="label">${t("invoices.dueDate")}</span><div class="meta-value">${dateText(invoice.dueDate, normalizedLanguage)}</div></div>
							<div><span class="label">${t("invoices.cashier")}</span><div class="meta-value">${htmlEscape(invoice.cashierName || "-")}</div></div>
							<div><span class="label">${t("main.paymentStatus")}</span><div class="meta-value">${invoiceStatusLabel}</div></div>
						</div></div>
					</section>
				<table>
					<thead>
						<tr>
							<th>${t("common.description")}</th>
							<th>${t("pdf.qty")}</th>
							<th>${t("pdf.unitPrice")}</th>
							<th>${t("pdf.total")}</th>
						</tr>
					</thead>
					<tbody>
						${lineItems.join("\n")}
					</tbody>
				</table>
				<div class="settlement">
					${invoiceNotes ? `<div class="notes"><span class="label">${t("invoices.invoiceNotes")}</span>${htmlEscape(invoiceNotes)}</div>` : `<div class="notes"><span class="label">${t("invoices.invoiceNotes")}</span>—</div>`}
				<table class="summary">
					<tr><td>${t("sales.subtotal")}</td><td class="right">${moneyLocalized(invoice.subtotal, normalizedLanguage)}</td></tr>
					<tr><td>${t("sales.tax")}</td><td class="right">${moneyLocalized(invoice.taxAmount, normalizedLanguage)}</td></tr>
					<tr><td>${t("sales.discount")}</td><td class="right">${moneyLocalized(invoice.discountAmount, normalizedLanguage)}</td></tr>
					<tr class="grand-total"><td><strong>${t("pdf.total")}</strong></td><td class="right"><strong>${moneyLocalized(invoice.total, normalizedLanguage)}</strong>${hasRefundedItems ? `<span class="refund-badge">${t("invoices.hasRefundedItems")}</span>` : ""}</td></tr>
					<tr><td>${t("main.paid")}</td><td class="right">${moneyLocalized(invoice.amountPaid, normalizedLanguage)}</td></tr>
					<tr><td>${t("main.amountDue")}</td><td class="right">${moneyLocalized(invoice.amountDue, normalizedLanguage)}</td></tr>
					<tr><td>${t("main.paymentStatus")}</td><td class="right">${invoice.status}</td></tr>
				</table>
				</div>
				${invoiceBarcodeSvg ? `<section class="barcode-section"><div class="barcode-copy"><strong>${t("invoices.scanBarcodeTitle")}</strong><span>${t("invoices.scanBarcodeHint")}</span></div><div class="barcode-wrap">${invoiceBarcodeSvg}<div class="barcode-value">${htmlEscape(invoice.invoiceNumber)}</div></div></section>` : ""}
				<div class="footer">
					<div style="margin-top: 10px;"><strong>${t("main.thankYouForBusiness")}</strong></div>
					${pdfFooter ? `<div class="pdf-footer-line">${pdfFooter}</div>` : ""}
				</div>
			</main></body>
		</html>`;
};

const buildRepairTicketHtml = (repair, settings) => {
	const partsRows = (repair.parts || []).map(
		(part) => `
		<tr>
			<td>${part.inventoryItem?.name || part.partName || tMain("main.part")}</td>
			<td>${part.quantity}</td>
			<td>${money(part.unitCost)}</td>
			<td>${money((Number(part.unitCost) || 0) * (Number(part.quantity) || 0))}</td>
		</tr>`,
	);

	const pdfFooterRepair = `${process.env.PDF_FOOTER ?? ""}`.trim();
	return `
	<!doctype html>
	<html>
		<head>
			<meta charset="utf-8" />
			<title>${repair.ticketNumber}</title>
			<style>
				body { font-family: Arial, sans-serif; margin: 28px; color: #111827; }
				h1 { margin: 0 0 8px; }
				.row { margin: 6px 0; }
				table { width: 100%; border-collapse: collapse; margin-top: 14px; }
				th, td { border: 1px solid #d1d5db; padding: 8px; text-align: left; font-size: 13px; }
				th { background: #f3f4f6; }
				.pdf-footer-line { margin-top: 24px; padding-top: 10px; border-top: 1px solid #e5e7eb; text-align: center; font-size: 11px; color: #6b7280; }
			</style>
			</head>
			<body>
				<h1>${settings?.shopName || tMain("app.title")} - ${tMain("main.repairTicket")}</h1>
				<div class="row"><strong>${tMain("main.ticketNumber")}:</strong> ${repair.ticketNumber}</div>
				<div class="row"><strong>${tMain("common.status")}:</strong> ${repair.status}</div>
				<div class="row"><strong>${tMain("main.priority")}:</strong> ${repair.priority}</div>
				<div class="row"><strong>${tMain("pdf.customer")}:</strong> ${repair.customer?.name || "-"} (${repair.customer?.phone || ""})</div>
				<div class="row"><strong>${tMain("r.device")}:</strong> ${repair.deviceBrand} ${repair.deviceModel} (${repair.deviceColor})</div>
				<div class="row"><strong>${tMain("main.issue")}:</strong> ${repair.issueDescription}</div>
				<div class="row"><strong>${tMain("repairDetail.received")}:</strong> ${dateText(repair.receivedAt)}</div>
				<div class="row"><strong>${tMain("r.est.completion")}:</strong> ${dateText(repair.estimatedCompletionDate)}</div>
				<div class="row"><strong>${tMain("diagnosis.repair")}:</strong> ${repair.diagnosis || "-"}</div>
				<div class="row"><strong>${tMain("common.notes")}:</strong> ${repair.internalNotes || "-"}</div>
				<table>
					<thead>
						<tr>
							<th>${tMain("main.part")}</th>
							<th>${tMain("pdf.qty")}</th>
							<th>${tMain("main.unitCost")}</th>
							<th>${tMain("pdf.total")}</th>
						</tr>
					</thead>
					<tbody>
						${partsRows.length > 0 ? partsRows.join("\n") : `<tr><td colspan="4">${tMain("main.noPartsUsedYet")}</td></tr>`}
					</tbody>
				</table>
				${pdfFooterRepair ? `<div class="pdf-footer-line">${pdfFooterRepair}</div>` : ""}
			</body>
	</html>`;
};

const buildRefundReceiptHtml = (refund, settings) => {
	const sourceTypeLabel = refund.sourceType === "REPAIR" ? tMain("invoices.repairType") : tMain("invoices.saleType");
	const referenceLabel = refund.sourceType === "REPAIR" ? refund.ticketNumber || "-" : refund.saleNumber || "-";

	const pdfFooterRefund = `${process.env.PDF_FOOTER ?? ""}`.trim();
	return `
	<!doctype html>
	<html>
		<head>
			<meta charset="utf-8" />
			<title>${refund.refundNumber}</title>
			<style>
				body { font-family: Arial, sans-serif; margin: 28px; color: #111827; }
				.header { display: flex; justify-content: space-between; align-items: flex-start; gap: 24px; }
				h1 { margin: 0 0 8px; font-size: 22px; }
				.small { color: #4b5563; font-size: 12px; }
				table { width: 100%; border-collapse: collapse; margin-top: 16px; }
				th, td { border: 1px solid #d1d5db; padding: 8px; text-align: left; font-size: 13px; }
				th { background: #f3f4f6; width: 220px; }
				.pdf-footer-line { margin-top: 24px; padding-top: 10px; border-top: 1px solid #e5e7eb; text-align: center; font-size: 11px; color: #6b7280; }
			</style>
		</head>
		<body>
			<div class="header">
				<div>
					<h1>${settings?.shopName || tMain("app.title")} - ${tMain("refunds.refundReceipt")}</h1>
					<div class="small">${settings?.address || ""}</div>
					<div class="small">${settings?.phone || ""}</div>
				</div>
				<div>
					<div><strong>${tMain("refunds.refundNumber")}:</strong> ${refund.refundNumber}</div>
					<div><strong>${tMain("common.date")}:</strong> ${dateText(refund.createdAt)}</div>
					<div><strong>${tMain("common.type")}:</strong> ${sourceTypeLabel}</div>
				</div>
			</div>
			<table>
				<tbody>
					<tr>
						<th>${tMain("common.customer")}</th>
						<td>${refund.customerName || "-"}</td>
					</tr>
					<tr>
						<th>${tMain("refunds.invoiceNumber")}</th>
						<td>${refund.invoiceNumber || "-"}</td>
					</tr>
					<tr>
						<th>${tMain("refunds.reference")}</th>
						<td>${referenceLabel}</td>
					</tr>
					<tr>
						<th>${tMain("common.amount")}</th>
						<td><strong>${money(refund.amount)}</strong></td>
					</tr>
					<tr>
						<th>${tMain("refunds.refundReason")}</th>
						<td>${refund.reason || "-"}</td>
					</tr>
					<tr>
						<th>${tMain("refunds.refundedBy")}</th>
						<td>${refund.refundedByName || "-"}</td>
					</tr>
				</tbody>
			</table>
			${pdfFooterRefund ? `<div class="pdf-footer-line">${pdfFooterRefund}</div>` : ""}
		</body>
	</html>`;
};

const buildElectronicServiceReceiptHtml = (transaction, settings, language = "ar") => {
	const normalizedLanguage = normalizeUiLanguage(language);
	const isArabic = normalizedLanguage === "ar";
	const t = (key) => tMain(key, normalizedLanguage);
	const row = (label, value, strong = false) => `
		<tr>
			<th>${htmlEscape(label)}</th>
			<td>${strong ? `<strong>${htmlEscape(value)}</strong>` : htmlEscape(value)}</td>
		</tr>`;
	return `
	<!doctype html>
	<html lang="${normalizedLanguage}" dir="${isArabic ? "rtl" : "ltr"}">
		<head>
			<meta charset="utf-8" />
			<title>${t("electronicServices.receipt")}</title>
			<style>
				body { font-family: Tahoma, Arial, sans-serif; width: 290px; margin: 10px auto; color: #111827; direction: ${isArabic ? "rtl" : "ltr"}; text-align: start; }
				h1 { margin: 0 0 4px; text-align: center; font-size: 16px; }
				.small { color: #4b5563; text-align: center; font-size: 11px; margin-bottom: 8px; }
				table { width: 100%; border-collapse: collapse; }
				th, td { border-bottom: 1px dashed #d1d5db; padding: 5px 0; font-size: 12px; text-align: start; vertical-align: top; }
				th { width: 42%; color: #374151; font-weight: 700; }
				.total td, .total th { font-size: 13px; border-bottom: 2px solid #111827; padding-top: 8px; }
				.footer { margin-top: 8px; text-align: center; font-size: 10px; color: #6b7280; }
			</style>
		</head>
		<body>
			<h1>${htmlEscape(settings?.shopName || t("app.title"))}</h1>
			<div class="small">${htmlEscape(settings?.phone || "")}</div>
			<table>
				<tbody>
					${row(t("electronicServices.service"), transaction.serviceName || "-")}
					${row(t("electronicServices.provider"), transaction.providerName || "-")}
					${row(t("electronicServices.customerPhone"), transaction.customerPhone || "-")}
					${row(t("electronicServices.amount"), moneyLocalized(transaction.amount, normalizedLanguage))}
					${row(t("electronicServices.serviceFee"), moneyLocalized(transaction.serviceFee, normalizedLanguage))}
					<tr class="total">
						<th>${htmlEscape(t("electronicServices.totalCollected"))}</th>
						<td><strong>${htmlEscape(moneyLocalized(transaction.totalCollected, normalizedLanguage))}</strong></td>
					</tr>
					${row(t("electronicServices.referenceNumber"), transaction.referenceNumber || "-")}
					${row(t("common.date"), dateText(transaction.createdAt, normalizedLanguage))}
					${row(t("electronicServices.employee"), transaction.employeeName || "-")}
					${row(t("common.status"), transaction.status || "-")}
				</tbody>
			</table>
			<div class="footer">${htmlEscape(getAppConfig()?.receiptFooter || "")}</div>
		</body>
	</html>`;
};

const formatPriceHistoryEntryType = (entryType, language = "en") => {
	const normalizedLanguage = normalizeUiLanguage(language);
	if (`${entryType ?? ""}`.toUpperCase() === "INITIAL") {
		return normalizedLanguage === "ar" ? "أولي" : "Initial";
	}
	return normalizedLanguage === "ar" ? "تحديث" : "Updated";
};

const formatPriceTransitionText = (oldValue, newValue, language = "en") => {
	const from = oldValue == null ? "-" : moneyLocalized(oldValue, language);
	const to = newValue == null ? "-" : moneyLocalized(newValue, language);
	return `${from} -> ${to}`;
};

const buildInventoryPriceHistoryHtml = (item, priceHistoryEntries = [], language = "en") => {
	const normalizedLanguage = normalizeUiLanguage(language);
	const isArabic = normalizedLanguage === "ar";
	const t = (key) => tMain(key, normalizedLanguage);
	const rows = (Array.isArray(priceHistoryEntries) ? priceHistoryEntries : []).map(
		(entry) => `
			<tr>
				<td>${dateText(entry.timestamp, normalizedLanguage)}</td>
				<td>${entry.changedByName || "-"}${entry.changedByRole ? ` (${entry.changedByRole})` : ""}</td>
				<td>${formatPriceHistoryEntryType(entry.entryType, normalizedLanguage)}</td>
				<td>${formatPriceTransitionText(entry.oldCostPrice, entry.newCostPrice, normalizedLanguage)}</td>
				<td>${formatPriceTransitionText(entry.oldSellPrice, entry.newSellPrice, normalizedLanguage)}</td>
				<td>${entry.reason || "-"}</td>
			</tr>`,
	);

	const pdfFooterHistory = `${process.env.PDF_FOOTER ?? ""}`.trim();
	return `
	<!doctype html>
	<html lang="${normalizedLanguage}" dir="${isArabic ? "rtl" : "ltr"}">
		<head>
			<meta charset="utf-8" />
			<title>${t("inventory.priceHistory")}</title>
			<style>
				body { font-family: Tahoma, Arial, sans-serif; margin: 24px; color: #111827; direction: ${isArabic ? "rtl" : "ltr"}; text-align: start; }
				h1 { margin: 0 0 6px; }
				.small { color: #4b5563; font-size: 12px; margin-bottom: 12px; }
				table { width: 100%; border-collapse: collapse; margin-top: 14px; }
				th, td { border: 1px solid #d1d5db; padding: 8px; text-align: start; font-size: 12px; vertical-align: top; }
				th { background: #f3f4f6; }
				.pdf-footer-line { margin-top: 24px; padding-top: 10px; border-top: 1px solid #e5e7eb; text-align: center; font-size: 11px; color: #6b7280; }
			</style>
		</head>
		<body>
			<h1>${t("inventory.priceHistory")}</h1>
			<div class="small">
				<strong>${t("common.name")}:</strong> ${item?.name || "-"}<br />
				<strong>${t("common.sku")}:</strong> ${item?.sku || "-"}
			</div>
			<table>
				<thead>
					<tr>
						<th>${t("common.date")}</th>
						<th>${t("main.changedBy")}</th>
						<th>${t("common.type")}</th>
						<th>${t("inventory.costPrice")}</th>
						<th>${t("inventory.retailPrice")}</th>
						<th>${t("inventory.priceChangeReason")}</th>
					</tr>
				</thead>
				<tbody>
					${rows.length > 0 ? rows.join("\n") : `<tr><td colspan="6">${t("inventory.priceHistoryEmpty")}</td></tr>`}
				</tbody>
			</table>
			${pdfFooterHistory ? `<div class="pdf-footer-line">${pdfFooterHistory}</div>` : ""}
		</body>
	</html>`;
};

const savePdfFromHtml = async ({ html, defaultFileName, title, language = "en" }) => {
	const normalizedLanguage = normalizeUiLanguage(language);
	const saveResult = await dialog.showSaveDialog(mainWindow, {
		title,
		defaultPath: path.join(app.getPath("downloads"), `${defaultFileName}.pdf`),
		filters: [{ name: tMain("main.pdf", normalizedLanguage), extensions: ["pdf"] }],
	});

	if (saveResult.canceled || !saveResult.filePath) {
		return { cancelled: true };
	}

	const printWindow = new BrowserWindow({
		show: false,
		webPreferences: {
			contextIsolation: true,
			sandbox: true,
		},
	});

	try {
		await printWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
		const pdfBuffer = await printWindow.webContents.printToPDF({
			printBackground: true,
			pageSize: "A4",
		});
		await fs.writeFile(saveResult.filePath, pdfBuffer);
		return { cancelled: false, path: saveResult.filePath };
	} finally {
		if (!printWindow.isDestroyed()) {
			printWindow.close();
		}
	}
};

const VIRTUAL_PRINTER_NAME_PATTERN = /\b(pdf|xps|fax|onenote|microsoft print to pdf|adobe pdf|save as pdf)\b/i;
const THERMAL_PRINTER_HINT_PATTERN = /\b(thermal|receipt|pos|epson|tm-|xprinter|xp-|bixolon|star|usb)\b/i;

const getPrinterSearchText = (printer) =>
	`${printer?.displayName || ""} ${printer?.name || ""} ${printer?.description || ""}`.trim().toLowerCase();

const isVirtualPrinter = (printer) => VIRTUAL_PRINTER_NAME_PATTERN.test(getPrinterSearchText(printer));

const findConfiguredPrinter = (printers, configuredName) => {
	const target = `${configuredName ?? ""}`.trim().toLowerCase();
	if (!target || !Array.isArray(printers) || printers.length === 0) {
		return null;
	}
	const exactNameMatch = printers.find((printer) => `${printer?.name ?? ""}`.trim().toLowerCase() === target);
	if (exactNameMatch) {
		return exactNameMatch;
	}
	const exactDisplayNameMatch = printers.find(
		(printer) => `${printer?.displayName ?? ""}`.trim().toLowerCase() === target,
	);
	if (exactDisplayNameMatch) {
		return exactDisplayNameMatch;
	}
	return printers.find((printer) => getPrinterSearchText(printer).includes(target)) || null;
};

const selectTargetPrinter = (printers, appConfig) => {
	if (!Array.isArray(printers) || printers.length === 0) {
		return null;
	}
	const configuredPrinter = findConfiguredPrinter(printers, appConfig?.preferredPrinterName);
	if (configuredPrinter) {
		return configuredPrinter;
	}
	const physicalPrinters = printers.filter((printer) => !isVirtualPrinter(printer));
	const pool = physicalPrinters.length > 0 ? physicalPrinters : printers;
	if ((appConfig?.printerMode || "STANDARD") === "THERMAL") {
		const thermalCandidates = pool.filter((printer) =>
			THERMAL_PRINTER_HINT_PATTERN.test(getPrinterSearchText(printer)),
		);
		if (thermalCandidates.length > 0) {
			return thermalCandidates.find((printer) => Boolean(printer?.isDefault)) || thermalCandidates[0];
		}
	}
	return pool.find((printer) => Boolean(printer?.isDefault)) || pool[0] || null;
};

const mapPrintFailureReasonToErrorKey = (reason) => {
	const normalizedReason = `${reason ?? ""}`.trim().toLowerCase();
	if (!normalizedReason) {
		return "main.unableToPrintDocument";
	}
	if (normalizedReason.includes("cancel")) {
		return "cancelled";
	}
	if (normalizedReason.includes("no printers available")) {
		return "main.noPrintersAvailable";
	}
	if (
		normalizedReason.includes("invalid printer settings") ||
		(normalizedReason.includes("printer") && normalizedReason.includes("unavailable"))
	) {
		return "main.printerUnavailable";
	}
	return "main.unableToPrintDocument";
};

const listSystemPrinters = async () => {
	const printerWindow = new BrowserWindow({
		show: false,
		webPreferences: {
			contextIsolation: true,
			sandbox: true,
		},
	});
	try {
		await printerWindow.loadURL("about:blank");
		const printers = await printerWindow.webContents.getPrintersAsync();
		const mappedPrinters = (Array.isArray(printers) ? printers : [])
			.map((printer) => ({
				name: `${printer?.name ?? ""}`.trim(),
				displayName: `${printer?.displayName ?? printer?.name ?? ""}`.trim(),
				description: `${printer?.description ?? ""}`.trim(),
				isDefault: Boolean(printer?.isDefault),
				status: Number.isFinite(Number(printer?.status)) ? Number(printer?.status) : 0,
			}))
			.filter((printer) => Boolean(printer.name));
		const physicalPrinters = mappedPrinters.filter((printer) => !isVirtualPrinter(printer));
		return physicalPrinters.length > 0 ? physicalPrinters : mappedPrinters;
	} finally {
		if (!printerWindow.isDestroyed()) {
			printerWindow.close();
		}
	}
};

const printHtmlDocument = async ({ html }) => {
	const printWindow = new BrowserWindow({
		show: false,
		webPreferences: {
			contextIsolation: true,
			sandbox: true,
		},
	});

	try {
		await printWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
		const printers = await printWindow.webContents.getPrintersAsync();
		if (!Array.isArray(printers) || printers.length === 0) {
			throw new Error("main.noPrintersAvailable");
		}
		const appConfig = getAppConfig();
		const targetPrinter = selectTargetPrinter(printers, appConfig);

		const printWithOptions = (options) =>
			new Promise((resolve, reject) => {
				printWindow.webContents.print(options, (success, failureReason) => {
					if (success) {
						resolve({ cancelled: false });
						return;
					}
					const errorKey = mapPrintFailureReasonToErrorKey(failureReason);
					if (errorKey === "cancelled") {
						resolve({ cancelled: true });
						return;
					}
					reject(new Error(errorKey));
				});
			});

		if (targetPrinter?.name) {
			try {
				return await printWithOptions({
					silent: true,
					deviceName: targetPrinter.name,
					printBackground: true,
				});
			} catch (error) {
				const reason = `${error instanceof Error ? error.message : ""}`.trim();
				if (reason === "cancelled") {
					return { cancelled: true };
				}
			}
		}

		return await printWithOptions({
			silent: false,
			printBackground: true,
		});
	} finally {
		if (!printWindow.isDestroyed()) {
			printWindow.close();
		}
	}
};

const exportInvoicePdf = async (invoiceId, context = {}) => {
	const language = normalizeUiLanguage(context?.language);
	const [invoice, settings] = await Promise.all([
		getInvoicePdfData(invoiceId, {
			user: context?.user || null,
		}),
		getSettings(),
	]);
	return savePdfFromHtml({
		html: buildInvoiceHtml(invoice, settings, language),
		defaultFileName: invoice.invoiceNumber,
		title: tMain("main.exportInvoicePdf", language),
		language,
	});
};

const printInvoiceReceipt = async (invoiceId, context = {}) => {
	const language = normalizeUiLanguage(context?.language);
	const appConfig = getAppConfig();
	const [invoice, settings] = await Promise.all([
		getInvoicePdfData(invoiceId, {
			user: context?.user || null,
		}),
		getSettings(),
	]);
	return printHtmlDocument({
		html: buildInvoiceHtml(invoice, settings, language, {
			printerMode: appConfig.printerMode,
			thermalPaperSize: appConfig.thermalPaperSize,
		}),
	});
};

const exportRepairTicketPdf = async (repairId) => {
	const [repair, settings] = await Promise.all([getRepairTicketData(repairId), getSettings()]);
	return savePdfFromHtml({
		html: buildRepairTicketHtml(repair, settings),
		defaultFileName: repair.ticketNumber,
		title: tMain("main.exportRepairTicketPdf"),
	});
};

const exportRefundReceiptPdf = async (refundId, context = {}) => {
	const [refund, settings] = await Promise.all([
		getRefundById(refundId, {
			user: context?.user || null,
		}),
		getSettings(),
	]);
	return savePdfFromHtml({
		html: buildRefundReceiptHtml(refund, settings),
		defaultFileName: `${refund.refundNumber}-receipt`,
		title: tMain("main.exportRefundReceiptPdf"),
	});
};

const printRefundReceipt = async (refundId, context = {}) => {
	const [refund, settings] = await Promise.all([
		getRefundById(refundId, {
			user: context?.user || null,
		}),
		getSettings(),
	]);
	return printHtmlDocument({
		html: buildRefundReceiptHtml(refund, settings),
	});
};

const isTrustedMainWindowNavigation = (targetUrl) => {
	try {
		const parsedUrl = new URL(targetUrl);
		if (parsedUrl.protocol === "file:") {
			return true;
		}
		if (
			typeof MAIN_WINDOW_VITE_DEV_SERVER_URL !== "undefined" &&
			MAIN_WINDOW_VITE_DEV_SERVER_URL &&
			parsedUrl.origin === new URL(MAIN_WINDOW_VITE_DEV_SERVER_URL).origin
		) {
			return true;
		}
		return false;
	} catch {
		return false;
	}
};

const createWindow = () => {
	let iconPath;

	if (process.platform === "win32") {
		iconPath = path.join(__dirname, "public/icons/icon.ico");
	} else if (process.platform === "darwin") {
		iconPath = path.join(__dirname, "public/icons/icon.icns");
	} else {
		iconPath = path.join(__dirname, "public/icons/icon.png");
	}
	mainWindow = new BrowserWindow({
		width: 1440,
		height: 920,
		minWidth: 1240,
		minHeight: 680,
		title: tMain("app.title"),
		icon: iconPath,
		webPreferences: {
			nodeIntegration: false,
			contextIsolation: true,
			sandbox: true,
			webSecurity: true,
			allowRunningInsecureContent: false,
			preload: path.join(__dirname, "preload.js"),
			devTools: !app.isPackaged,
		},
	});

	mainWindow.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
	mainWindow.webContents.on("will-navigate", (event, targetUrl) => {
		if (!isTrustedMainWindowNavigation(targetUrl)) {
			event.preventDefault();
		}
	});

	if (MAIN_WINDOW_VITE_DEV_SERVER_URL) {
		mainWindow.loadURL(MAIN_WINDOW_VITE_DEV_SERVER_URL);
	} else {
		mainWindow.loadFile(path.join(__dirname, `../renderer/${MAIN_WINDOW_VITE_NAME}/index.html`));
	}

	mainWindow.maximize();
	mainWindow.webContents.once("did-finish-load", () => {
		logPerformanceDuration("startup window-loaded", APP_MODULE_STARTED_AT, 2500);
	});
	return mainWindow;
};

const registerHandlers = () => {
	const DATA_CHANGE_EVENTS = {
		"api:customers:create": ["customers", "dashboard", "reports"],
		"api:customers:update": ["customers", "dashboard", "reports"],
		"api:customers:delete": ["customers", "dashboard", "reports"],
		"api:repairs:create": ["repairs", "inventory", "dashboard", "reports"],
		"api:repairs:update": ["repairs", "inventory", "dashboard", "reports"],
		"api:repairs:delete": ["repairs", "inventory", "dashboard", "reports"],
		"api:repairs:updateStatus": ["repairs", "invoices", "debts", "dashboard", "reports"],
		"api:repairs:addPart": ["repairs", "inventory", "dashboard", "reports"],
		"api:repairs:deletePart": ["repairs", "inventory", "dashboard", "reports"],
		"api:repairs:refund": ["repairs", "invoices", "inventory", "debts", "dashboard", "reports"],
		"api:sales:create": ["sales", "invoices", "inventory", "debts", "dashboard", "reports"],
		"api:sales:void": ["sales", "invoices", "inventory", "debts", "dashboard", "reports"],
		"api:sales:returnItems": ["sales", "refunds", "inventory", "dashboard", "reports"],
		"api:invoices:create": ["invoices", "sales", "inventory", "debts", "dashboard", "reports"],
		"api:invoices:update": ["invoices", "sales", "inventory", "debts", "dashboard", "reports"],
		"api:invoices:delete": ["invoices", "sales", "inventory", "debts", "dashboard", "reports"],
		"api:invoices:updateStatus": ["invoices", "debts", "dashboard", "reports"],
		"api:expenses:create": ["expenses", "dashboard", "reports"],
		"api:expenses:update": ["expenses", "dashboard", "reports"],
		"api:expenses:delete": ["expenses", "dashboard", "reports"],
		"api:suppliers:create": ["suppliers", "dashboard", "reports"],
		"api:suppliers:update": ["suppliers", "dashboard", "reports"],
		"api:suppliers:delete": ["suppliers", "dashboard", "reports"],
		"api:purchaseOrders:create": ["purchaseOrders", "suppliers", "inventory", "debts", "dashboard", "reports"],
		"api:purchaseOrders:receive": ["purchaseOrders", "suppliers", "inventory", "dashboard", "reports"],
		"api:purchaseOrders:pay": ["purchaseOrders", "suppliers", "debts", "dashboard", "reports"],
		"api:purchaseOrders:delete": ["purchaseOrders", "suppliers", "inventory", "debts", "dashboard", "reports"],
		"api:inventory:create": ["inventory", "dashboard", "reports"],
		"api:inventory:update": ["inventory", "dashboard", "reports"],
		"api:inventory:delete": ["inventory", "dashboard", "reports"],
		"api:inventory:adjustStock": ["inventory", "dashboard", "reports"],
		"api:inventory:createAdjustment": ["inventory", "dashboard", "reports"],
		"api:inventory:createDamagedStock": ["inventory", "dashboard", "reports"],
		"api:inventory:importCsv": ["inventory", "dashboard", "reports"],
		"api:inventory:categories:create": ["inventory", "dashboard", "reports"],
		"api:inventory:categories:update": ["inventory", "dashboard", "reports"],
		"api:inventory:categories:delete": ["inventory", "dashboard", "reports"],
		"api:debts:create": ["debts", "dashboard", "reports"],
		"api:debts:update": ["debts", "dashboard", "reports"],
		"api:debts:cancel": ["debts", "dashboard", "reports"],
		"api:debts:addPayment": ["debts", "invoices", "dashboard", "reports"],
		"api:debts:markPaid": ["debts", "invoices", "dashboard", "reports"],
		"api:electronicServices:providers:create": ["electronicServices", "dashboard", "reports"],
		"api:electronicServices:providers:update": ["electronicServices", "dashboard", "reports"],
		"api:electronicServices:catalog:create": ["electronicServices", "dashboard", "reports"],
		"api:electronicServices:catalog:update": ["electronicServices", "dashboard", "reports"],
		"api:electronicServices:transactions:create": ["electronicServices", "dashboard", "reports"],
		"api:electronicServices:transactions:reverse": ["electronicServices", "dashboard", "reports"],
		"api:electronicServices:settlements:create": ["electronicServices", "dashboard", "debts", "reports"],
	};

	const emitDataChanged = (channel) => {
		const domains = DATA_CHANGE_EVENTS[channel];
		if (!domains) {
			return;
		}
		const payload = {
			channel,
			domains,
			changedAt: new Date().toISOString(),
		};
		for (const window of BrowserWindow.getAllWindows()) {
			if (!window.isDestroyed()) {
				window.webContents.send("data:changed", payload);
			}
		}
	};

	const register = (
		channel,
		handler,
		{ authRequired = true, roles = [], licenseRequired = true, features = [] } = {},
	) => {
		ipcMain.handle(channel, async (_event, payload) => {
			const startedAt = performance.now();
			const actorUsername = typeof payload?.username === "string" ? payload.username.trim() : null;
			try {
				if (channel !== "api:system:whenReady") {
					await startupReadyPromise;
				}
				return await runWithAuditContext(
					{
						user: currentSessionUser || null,
						sessionId: currentSessionId || null,
						actorUsername: actorUsername || undefined,
						requestChannel: channel,
					},
					async () => {
						try {
							if (licenseRequired && licenseManager && !licenseManager.isAppUsable()) {
								throw new Error(licenseManager.getBlockingErrorKey());
							}
							if (licenseRequired && licenseManager) {
								const requiredFeatures = Array.isArray(features) && features.length > 0 ? features : ["core"];
								licenseManager.assertFeatureAccess(requiredFeatures);
							}
							if (authRequired && !currentSessionUser) {
								throw new Error("validation.loginRequired");
							}
							if (authRequired && hasSessionTimedOut()) {
								await logAuditAction({
									action: "SESSION_EXPIRED",
									module: "Auth",
									entityType: "session",
									entityLabel: currentSessionId || null,
									details: tMain("main.sessionExpiredInactivity"),
									isSuspicious: true,
								});
								resetCurrentSession();
								throw new Error("validation.sessionExpiredReLogin");
							}
							if (authRequired && currentSessionUser?.id) {
								const latestUser = await getAuthUserById(currentSessionUser.id);
								if (!latestUser?.isActive) {
									await logAuditAction({
										action: "SESSION_EXPIRED",
										module: "Auth",
										entityType: "session",
										entityLabel: currentSessionId || null,
										details: tMain("main.sessionExpiredUserInactive"),
										isSuspicious: true,
									});
									resetCurrentSession();
									throw new Error("validation.sessionExpiredReLogin");
								}
								currentSessionUser = latestUser;
								touchCurrentSession();
							}
							if (roles.length > 0 && (!currentSessionUser || !roles.includes(currentSessionUser.role))) {
								throw new Error("validation.notAllowedAction");
							}
							const result = await handler(payload, {
								user: currentSessionUser,
								sessionId: currentSessionId,
							});
							emitDataChanged(channel);
							if (authRequired && currentSessionUser) {
								touchCurrentSession();
							}
							return currentSessionUser?.role === "CASHIER" ? redactCashierSensitiveData(result) : result;
						} catch (error) {
							const errorMessage = error instanceof Error ? error.message : `${error ?? ""}`;
							throw new Error(errorMessage || "validation.operationFailedFriendly");
						}
					},
				);
			} finally {
				logPerformanceDuration(
					`ipc ${channel}`,
					startedAt,
					channel.startsWith("api:reports:") ? REPORT_WARNING_MS : IPC_WARNING_MS,
				);
			}
		});
	};

	const toAuthResponse = (user) => ({
		authenticated: Boolean(user),
		user: user || null,
	});

	const refreshCurrentSessionUser = async () => {
		if (!currentSessionUser?.id) {
			return null;
		}
		if (hasSessionTimedOut()) {
			await logAuditAction({
				action: "SESSION_EXPIRED",
				module: "Auth",
				entityType: "session",
				entityLabel: currentSessionId || null,
				details: tMain("main.sessionExpiredInactivity"),
				isSuspicious: true,
			});
			resetCurrentSession();
			return null;
		}
		const latestUser = await getAuthUserById(currentSessionUser.id);
		if (!latestUser?.isActive) {
			resetCurrentSession();
			return null;
		}
		currentSessionUser = latestUser;
		touchCurrentSession();
		return latestUser;
	};

	register(
		"api:license:getStatus",
		() => {
			if (!licenseManager) {
				throw new Error("validation.licenseActivationRequired");
			}
			return licenseManager.getPublicStatus();
		},
		{
			authRequired: false,
			licenseRequired: false,
		},
	);
	register(
		"api:license:activateOnline",
		(payload) => {
			if (!licenseManager) {
				throw new Error("validation.licenseActivationRequired");
			}
			return licenseManager.activateOnline({
				activationCode: payload?.activationCode,
				endpoint: payload?.endpoint,
				timeoutMs: payload?.timeoutMs,
			});
		},
		{
			authRequired: false,
			licenseRequired: false,
		},
	);
	register(
		"api:license:generateChallenge",
		(payload) => {
			if (!licenseManager) {
				throw new Error("validation.licenseActivationRequired");
			}
			return licenseManager.buildChallenge(payload?.activationCode);
		},
		{
			authRequired: false,
			licenseRequired: false,
		},
	);
	register(
		"api:license:saveChallenge",
		async (payload) => {
			if (!licenseManager) {
				throw new Error("validation.licenseActivationRequired");
			}
			const challengePayload = licenseManager.buildChallenge(payload?.activationCode);
			const saveResult = await dialog.showSaveDialog(mainWindow, {
				title: "Save Offline Activation Challenge",
				defaultPath: path.join(app.getPath("downloads"), challengePayload.suggestedFileName),
				filters: [{ name: "JSON", extensions: ["json"] }],
			});
			if (saveResult.canceled || !saveResult.filePath) {
				return { cancelled: true };
			}
			await fs.writeFile(saveResult.filePath, challengePayload.challengeText, "utf8");
			return {
				cancelled: false,
				path: saveResult.filePath,
				...challengePayload,
			};
		},
		{
			authRequired: false,
			licenseRequired: false,
		},
	);
	register(
		"api:license:import",
		async (payload) => {
			if (!licenseManager) {
				throw new Error("validation.licenseActivationRequired");
			}
			let sourcePath = payload?.filePath;
			if (!sourcePath) {
				const openResult = await dialog.showOpenDialog(mainWindow, {
					title: "Select License File",
					filters: [
						{
							name: "License files",
							extensions: ["json", "lic", "license", "pfplic"],
						},
					],
					properties: ["openFile"],
				});
				if (openResult.canceled || openResult.filePaths.length < 1) {
					return { cancelled: true };
				}
				sourcePath = openResult.filePaths[0];
			}
			const content = await fs.readFile(sourcePath, "utf8");
			const status = await licenseManager.importLicenseText(content);
			return {
				cancelled: false,
				path: sourcePath,
				status,
			};
		},
		{
			authRequired: false,
			licenseRequired: false,
		},
	);
	register(
		"api:license:contactSupport",
		async () => {
			const status = licenseManager?.getPublicStatus();
			const machineHash = status?.machineHash || "unknown";
			const message = [
				"مرحبًا، أريد تفعيل Uno Lite System.",
				`الجهاز: ${status?.machineLabel || "unknown-device"}`,
				`بصمة الجهاز: ${machineHash}`,
			].join("\n");
			const url = `https://wa.me/${LICENSE_SUPPORT_WHATSAPP}?text=${encodeURIComponent(message)}`;
			await shell.openExternal(url);
			return { ok: true };
		},
		{
			authRequired: false,
			licenseRequired: false,
		},
	);
	register(
		"api:license:clear",
		async (payload, { user }) => {
			if (!licenseManager) {
				throw new Error("validation.licenseActivationRequired");
			}
			const pin = `${payload?.pin ?? ""}`.trim();
			if (!pin) {
				throw new Error("PIN is required to clear the license.");
			}
			// Verify the admin's PIN before proceeding
			await authenticateAppUser({ username: user.username, pin });
			await licenseManager.clearInstalledLicense();
			await logAuditAction({
				action: "LICENSE_CLEARED",
				module: "Settings",
				entityType: "license",
				entityLabel: "device",
				details: "License cleared from this device.",
				isSuspicious: true,
			});
			// Quit the app after a short delay so the IPC response can return
			setTimeout(() => app.quit(), 500);
			return { ok: true };
		},
		{
			authRequired: true,
			licenseRequired: false,
			roles: ADMIN_ONLY,
		},
	);
	register(
		"api:app:quit",
		() => {
			setTimeout(() => app.quit(), 300);
			return { ok: true };
		},
		{
			authRequired: true,
			licenseRequired: false,
			roles: ADMIN_ONLY,
		},
	);

	register("api:auth:status", async () => toAuthResponse(await refreshCurrentSessionUser()), { authRequired: false });
	register(
		"api:auth:login",
		async (payload) => {
			beginCurrentSession();
			try {
				const user = await runWithAuditContext(
					{
						sessionId: currentSessionId,
						actorUsername: payload?.username || undefined,
					},
					() => authenticateAppUser(payload || {}),
				);
				currentSessionUser = user;
				touchCurrentSession();
				return toAuthResponse(user);
			} catch (error) {
				resetCurrentSession();
				throw error;
			}
		},
		{ authRequired: false },
	);
	register(
		"api:auth:loginPin",
		async (payload) => {
			beginCurrentSession();
			try {
				const user = await runWithAuditContext(
					{
						sessionId: currentSessionId,
						actorUsername: payload?.username || undefined,
					},
					() =>
						authenticateAppUser({
							username: payload?.username,
							pin: payload?.pin,
						}),
				);
				currentSessionUser = user;
				touchCurrentSession();
				return toAuthResponse(user);
			} catch (error) {
				resetCurrentSession();
				throw error;
			}
		},
		{ authRequired: false },
	);
	register(
		"api:auth:logout",
		async () => {
			if (currentSessionUser) {
				await logAuditAction({
					action: "USER_LOGOUT",
					module: "Auth",
					entityType: "session",
					entityLabel: currentSessionId || null,
					details: tMain("main.userLoggedOut"),
				});
			}
			resetCurrentSession();
			return { ok: true };
		},
		{ authRequired: false },
	);
	register("api:auth:changePassword", async (payload, { user }) => {
		await changeAuthPassword(user.id, payload.currentPassword, payload.nextPassword);
		const refreshed = await getAuthUserById(user.id);
		currentSessionUser = refreshed;
		return { ok: true, user: refreshed };
	});
	register("api:auth:users:getAll", () => getAuthUsers(), {
		roles: ADMIN_ONLY,
	});
	register("api:auth:users:create", (payload) => createAuthUser(payload), {
		roles: ADMIN_ONLY,
	});
	register("api:auth:users:update", (payload) => updateAuthUser(payload.id, payload.data), { roles: ADMIN_ONLY });
	register("api:auth:users:delete", (payload, { user }) => deleteAuthUser(payload.id, user?.id), { roles: ADMIN_ONLY });

	register(
		"api:bootstrap",
		async (_payload, context) => {
			const [bootstrap, dashboard] = await Promise.all([
				getBootstrapData(),
				reportService.getFinancialDashboard(
					{},
					{
						user: context?.user || null,
					},
				),
			]);
			return { ...bootstrap, dashboard };
		},
		{ roles: ALL_ROLES },
	);
	register(
		"api:dashboard:getOverview",
		(_payload, context) =>
			reportService.getFinancialDashboard(
				{},
				{
					user: context?.user || null,
				},
			),
		{
			roles: ALL_ROLES,
		},
	);
	register("api:dashboard:getFocus", () => getDashboardFocus(), { roles: ALL_ROLES });

	register("api:customers:getAll", (filters) => getCustomers(filters), {
		roles: ALL_ROLES,
	});
	register("api:customers:getById", (payload) => getCustomerById(payload.id), {
		roles: ALL_ROLES,
	});
	register("api:customers:create", (payload) => createCustomer(payload), {
		roles: ALL_ROLES,
	});
	register("api:customers:update", (payload) => updateCustomer(payload.id, payload.data), { roles: ALL_ROLES });
	register("api:customers:delete", (payload) => deleteCustomer(payload.id), {
		roles: ADMIN_ONLY,
	});
	register("api:whatsapp:sendCustomerMessage", (payload) => sendCustomerWhatsAppMessage(payload || {}), {
		roles: ALL_ROLES,
	});
	register("api:whatsapp:sendBroadcast", (payload) => sendWhatsAppBroadcast(payload || {}), {
		roles: ADMIN_ONLY,
	});
	register("api:whatsapp:getDiagnostics", (payload) => getWhatsAppDiagnostics(payload || {}), {
		roles: ALL_ROLES,
	});

	register("api:technicians:getAll", (filters) => getTechnicians(filters), {
		roles: ALL_ROLES,
	});
	register("api:technicians:create", (payload) => createTechnician(payload), {
		roles: ADMIN_ONLY,
	});
	register("api:technicians:update", (payload) => updateTechnician(payload.id, payload.data), { roles: ADMIN_ONLY });
	register("api:technicians:delete", (payload) => deleteTechnician(payload.id), {
		roles: ADMIN_ONLY,
	});

	register("api:suppliers:getAll", (filters) => getSuppliers(filters), {
		roles: ALL_ROLES,
	});
	register("api:suppliers:create", (payload) => createSupplier(payload), {
		roles: ADMIN_ONLY,
	});
	register("api:suppliers:update", (payload) => updateSupplier(payload.id, payload.data), { roles: ADMIN_ONLY });
	register("api:suppliers:delete", (payload) => deleteSupplier(payload.id), {
		roles: ADMIN_ONLY,
	});
	register("api:purchaseOrders:getAll", (filters) => getPurchaseOrders(filters), {
		roles: ALL_ROLES,
	});
	register("api:purchaseOrders:create", (payload) => createPurchaseOrder(payload), {
		roles: ADMIN_ONLY,
	});
	register("api:purchaseOrders:receive", (payload) => receivePurchaseOrder(payload.id), {
		roles: ADMIN_ONLY,
	});
	register("api:purchaseOrders:pay", (payload) => payPurchaseOrder(payload.id, payload.amount), {
		roles: ADMIN_ONLY,
	});
	register("api:purchaseOrders:delete", (payload) => deletePurchaseOrder(payload.id), {
		roles: ADMIN_ONLY,
	});

	register("api:repairs:getAll", (filters) => getRepairs(filters), {
		roles: ADMIN_TECH_ROLES,
	});
	register("api:repairs:getById", (payload) => getRepairById(payload.id), {
		roles: ADMIN_TECH_ROLES,
	});
	register("api:repairs:create", (payload) => createRepair(payload), {
		roles: ADMIN_TECH_ROLES,
	});
	register("api:repairs:update", (payload) => updateRepair(payload.id, payload.data), { roles: ADMIN_TECH_ROLES });
	register("api:repairs:delete", (payload) => deleteRepair(payload.id), {
		roles: ADMIN_ONLY,
	});
	register(
		"api:repairs:updateStatus",
		(payload) => updateRepairStatus(payload.id, payload.status, payload.note, getCurrentSessionDisplayName()),
		{ roles: ADMIN_TECH_ROLES },
	);
	register(
		"api:repairs:addPart",
		(payload) =>
			addRepairPart(payload.repairId, payload.inventoryItemId, payload.qty, payload.unitCost, payload.partName),
		{ roles: ADMIN_TECH_ROLES },
	);
	register("api:repairs:deletePart", (payload) => deleteRepairPart(payload.repairPartId), { roles: ADMIN_TECH_ROLES });
	register("api:repairs:addService", (payload) => addRepairService(payload.repairId, payload.data || payload), {
		roles: ADMIN_TECH_ROLES,
	});
	register("api:repairs:updateService", (payload) => updateRepairService(payload.serviceId, payload.data || payload), {
		roles: ADMIN_TECH_ROLES,
	});
	register("api:repairs:deleteService", (payload) => deleteRepairService(payload.serviceId), {
		roles: ADMIN_TECH_ROLES,
	});
	register("api:repairs:listServiceCatalog", (payload) => getRepairServiceCatalog(payload || {}), { roles: ALL_ROLES });
	register("api:repairs:createServiceCatalogItem", (payload) => createRepairServiceCatalogItem(payload || {}), {
		roles: ADMIN_TECH_ROLES,
	});
	register(
		"api:repairs:updateServiceCatalogItem",
		(payload) => updateRepairServiceCatalogItem(payload.id, payload.data || payload),
		{ roles: ADMIN_TECH_ROLES },
	);
	register(
		"api:repairs:addPhoto",
		async (payload) => {
			const pickSourcePath = async () => {
				const openResult = await dialog.showOpenDialog(mainWindow, {
					title: tMain("main.selectRepairPhoto"),
					filters: [
						{
							name: tMain("main.images"),
							extensions: ["jpg", "jpeg", "png", "webp", "gif", "bmp", "heic", "heif"],
						},
					],
					properties: ["openFile"],
				});
				if (openResult.canceled || openResult.filePaths.length < 1) {
					return { cancelled: true };
				}
				return openResult.filePaths[0];
			};

			let sourcePath = payload?.sourcePath;
			if (!sourcePath) {
				const selectedPath = await pickSourcePath();
				if (selectedPath && typeof selectedPath === "object" && "cancelled" in selectedPath) {
					return selectedPath;
				}
				sourcePath = selectedPath;
			}

			try {
				return await addRepairPhoto({ ...payload, sourcePath });
			} catch (error) {
				if (
					sourcePath &&
					error instanceof Error &&
					error.message.toLowerCase().includes("selected photo path does not exist")
				) {
					const selectedPath = await pickSourcePath();
					if (selectedPath && typeof selectedPath === "object" && "cancelled" in selectedPath) {
						return selectedPath;
					}
					return addRepairPhoto({ ...payload, sourcePath: selectedPath });
				}
				throw error;
			}
		},
		{ roles: ADMIN_TECH_ROLES },
	);
	register("api:repairs:deletePhoto", (payload) => deleteRepairPhoto(payload.photoId), { roles: ADMIN_TECH_ROLES });

	register(
		"api:repairs:refund",
		(payload) =>
			refundRepairPayment(payload.id, {
				amount: payload.amount,
				reason: payload.reason,
				pin: payload.pin,
				fullReturn: payload.fullReturn,
				parts: payload.parts,
				laborAmount: payload.laborAmount,
			}),
		{ roles: FRONT_OFFICE_ROLES },
	);
	register("api:repairs:revealPin", (payload) => revealRepairPin(payload.id), {
		roles: ADMIN_TECH_ROLES,
	});
	register(
		"api:repairs:generateTicketPdf",
		async (payload) => {
			const result = await exportRepairTicketPdf(payload.id);
			if (!result?.cancelled) {
				await logAuditAction({
					action: "JOB_TICKET_PRINTED",
					module: "Repairs",
					entityType: "repair_job",
					entityId: payload.id,
					details: tMain("main.repairTicketExportedPdf"),
				});
			}
			return result;
		},
		{ roles: ADMIN_TECH_ROLES },
	);

	register(
		"api:inventory:pickImage",
		async () => {
			const openResult = await dialog.showOpenDialog(mainWindow, {
				title: tMain("main.selectInventoryItemImage"),
				filters: [
					{
						name: tMain("main.images"),
						extensions: ["jpg", "jpeg", "png", "webp", "gif", "bmp", "heic", "heif"],
					},
				],
				properties: ["openFile"],
			});
			if (openResult.canceled || openResult.filePaths.length < 1) {
				return { cancelled: true };
			}
			return { cancelled: false, path: openResult.filePaths[0] };
		},
		{ roles: ALL_ROLES },
	);
	register(
		"api:inventory:saveCapturedImage",
		async (payload) => {
			const dataUrl = `${payload?.dataUrl ?? ""}`.trim();
			const match = dataUrl.match(/^data:image\/([a-z0-9.+-]+);base64,(.+)$/i);
			if (!match) {
				throw new Error("validation.invalidCapturedImagePayload");
			}
			const mimeSubtype = `${match[1] || ""}`.toLowerCase();
			const base64Payload = `${match[2] || ""}`.replace(/\s+/g, "");
			const extensionMap = {
				jpeg: "jpg",
				jpg: "jpg",
				png: "png",
				webp: "webp",
				gif: "gif",
				bmp: "bmp",
			};
			const extension = extensionMap[mimeSubtype] || "jpg";
			const tempPath = path.join(
				app.getPath("temp"),
				`inventory-capture-${Date.now()}-${Math.round(Math.random() * 1_000_000)}.${extension}`,
			);
			await fs.writeFile(tempPath, Buffer.from(base64Payload, "base64"));
			return { cancelled: false, path: tempPath };
		},
		{ roles: ALL_ROLES },
	);
	register(
		"api:inventory:barcodePrinted",
		async (payload) => {
			const parsedEntityId = Number.parseInt(`${payload?.inventoryItemId ?? ""}`, 10);
			const entityId = Number.isInteger(parsedEntityId) && parsedEntityId > 0 ? parsedEntityId : null;
			const name = typeof payload?.name === "string" ? payload.name.trim() : "";
			await logAuditAction({
				action: "BARCODE_PRINTED",
				module: "Inventory",
				entityType: "product",
				entityId,
				entityLabel: name || (typeof payload?.sku === "string" ? payload.sku.trim() : "") || null,
				newValue: {
					sku: payload?.sku || null,
					barcode: payload?.barcode || null,
				},
				details: name ? formatMainText("main.barcodeLabelPrintedForName", { name }) : tMain("main.barcodeLabelPrinted"),
			});
			return { ok: true };
		},
		{ roles: ALL_ROLES },
	);
	register(
		"api:inventory:getAll",
		(filters, { user }) => getInventory(user?.role === "CASHIER" ? restrictCashierInventoryFilters(filters) : filters),
		{
			roles: ALL_ROLES,
		},
	);
	register(
		"api:inventory:getPosProducts",
		(filters, { user }) =>
			getPosInventoryProducts(
				user?.role === "CASHIER" ? restrictCashierInventoryFilters(filters || {}) : filters || {},
			),
		{
			roles: ALL_ROLES,
		},
	);
	register("api:inventory:getStockCounts", (filters) => getInventoryStockCounts(filters || {}), {
		roles: ALL_ROLES,
	});
	register("api:inventory:getByCode", (payload) => getInventoryByCode(payload?.code), {
		roles: ALL_ROLES,
	});
	register("api:inventory:categories:getAll", () => getInventoryCategories(), {
		roles: ALL_ROLES,
	});
	register("api:inventory:categories:create", (payload) => createInventoryCategory(payload), { roles: ADMIN_ONLY });
	register("api:inventory:categories:update", (payload) => updateInventoryCategory(payload.id, payload.data), {
		roles: ADMIN_ONLY,
	});
	register("api:inventory:categories:delete", (payload) => deleteInventoryCategory(payload.id), { roles: ADMIN_ONLY });
	register("api:inventory:getById", (payload) => getInventoryById(payload.id), {
		roles: ALL_ROLES,
	});
	register("api:inventory:create", (payload) => createInventoryItem(payload), {
		roles: ADMIN_ONLY,
	});
	register("api:inventory:update", (payload) => updateInventoryItem(payload.id, payload.data), { roles: ADMIN_ONLY });
	register("api:inventory:ensureBarcode", (payload) => ensureInventoryItemBarcode(payload.id), { roles: ALL_ROLES });
	register("api:inventory:delete", (payload) => deleteInventoryItem(payload.id), {
		roles: ADMIN_ONLY,
	});
	register(
		"api:inventory:adjustStock",
		(payload) => adjustInventoryStock(payload.id, payload.adjustment, payload.reason, payload.note, payload.metadata),
		{ roles: ADMIN_ONLY },
	);
	register("api:inventory:createAdjustment", (payload) => createInventoryAdjustment(payload), { roles: ADMIN_ONLY });
	register("api:inventory:createDamagedStock", (payload) => createDamagedStock(payload), { roles: ADMIN_ONLY });
	register("api:inventory:getLowStock", () => getLowStockItems(), {
		roles: ALL_ROLES,
	});
	register("api:inventory:getLowStockSummary", (payload) => getLowStockSummary(payload || {}), {
		roles: ALL_ROLES,
	});
	register("api:inventory:getInventoryAdjustments", (filters) => getInventoryAdjustments(filters), {
		roles: ALL_ROLES,
	});
	register("api:inventory:getDamagedStock", (filters) => getDamagedStock(filters), {
		roles: ALL_ROLES,
	});
	register("api:inventory:getAdjustments", (filters) => getStockAdjustments(filters), {
		roles: ALL_ROLES,
	});
	register(
		"api:inventory:getPriceHistory",
		(payload) => getInventoryPriceHistory(payload?.inventoryItemId, payload?.filters || {}),
		{
			roles: ADMIN_TECH_ROLES,
		},
	);
	register(
		"api:inventory:exportPriceHistoryCsv",
		async (payload) => {
			const language = normalizeUiLanguage(payload?.language);
			const item = await getInventoryById(payload?.inventoryItemId);
			const history = await getInventoryPriceHistory(item.id, { limit: 1000 });
			const fileStemRaw = normalizeText(item?.sku || item?.name || `inventory-item-${item?.id ?? ""}`);
			const fileStem =
				fileStemRaw
					.replace(/[^a-zA-Z0-9_-]+/g, "-")
					.replace(/-{2,}/g, "-")
					.replace(/^-+|-+$/g, "")
					.slice(0, 64) || `inventory-item-${item.id}`;
			const saveResult = await dialog.showSaveDialog(mainWindow, {
				title: tMain("main.exportInventoryPriceHistoryCsv", language),
				defaultPath: path.join(app.getPath("downloads"), `${fileStem}-price-history.csv`),
				filters: [{ name: tMain("main.csv", language), extensions: ["csv"] }],
			});
			if (saveResult.canceled || !saveResult.filePath) {
				return { cancelled: true };
			}
			const rows = [
				[
					tMain("common.date", language),
					tMain("main.changedBy", language),
					tMain("common.type", language),
					tMain("inventory.costPrice", language),
					tMain("inventory.retailPrice", language),
					tMain("inventory.priceChangeReason", language),
					tMain("common.notes", language),
				],
				...history.map((entry) => [
					dateText(entry.timestamp, language),
					`${entry.changedByName || ""}${entry.changedByRole ? ` (${entry.changedByRole})` : ""}`,
					formatPriceHistoryEntryType(entry.entryType, language),
					formatPriceTransitionText(entry.oldCostPrice, entry.newCostPrice, language),
					formatPriceTransitionText(entry.oldSellPrice, entry.newSellPrice, language),
					entry.reason || "",
					entry.details || "",
				]),
			];
			await fs.writeFile(saveResult.filePath, rowsToCsv(rows), "utf8");
			return {
				cancelled: false,
				path: saveResult.filePath,
				rows: history.length,
			};
		},
		{ roles: ADMIN_TECH_ROLES },
	);
	register(
		"api:inventory:printPriceHistory",
		async (payload) => {
			const language = normalizeUiLanguage(payload?.language);
			const item = await getInventoryById(payload?.inventoryItemId);
			const history = await getInventoryPriceHistory(item.id, { limit: 1000 });
			return printHtmlDocument({
				html: buildInventoryPriceHistoryHtml(item, history, language),
			});
		},
		{ roles: ADMIN_TECH_ROLES },
	);
	register(
		"api:inventory:importCsv",
		async () => {
			const openResult = await dialog.showOpenDialog(mainWindow, {
				title: tMain("main.importInventoryCsv"),
				filters: [{ name: tMain("main.csv"), extensions: ["csv"] }],
				properties: ["openFile"],
			});
			if (openResult.canceled || openResult.filePaths.length < 1) {
				return { cancelled: true };
			}
			const sourcePath = openResult.filePaths[0];
			const content = await fs.readFile(sourcePath, "utf8");
			const parsed = Papa.parse(content, {
				header: true,
				skipEmptyLines: true,
				transformHeader: (header) => `${header ?? ""}`.trim(),
			});
			if (parsed.errors?.length > 0) {
				throw new Error(
					formatMainText("validation.csvParseFailed", {
						message: parsed.errors[0].message,
					}),
				);
			}
			const result = await importInventoryCsvRecords(parsed.data, {
				defaultMinQuantity: getAppConfig().lowStockDefaultThreshold,
			});
			return { cancelled: false, sourcePath, ...result };
		},
		{ roles: ADMIN_ONLY },
	);
	register(
		"api:inventory:exportCsv",
		async () => {
			const saveResult = await dialog.showSaveDialog(mainWindow, {
				title: tMain("main.exportInventoryCsv"),
				defaultPath: path.join(app.getPath("downloads"), "inventory-export.csv"),
				filters: [{ name: tMain("main.csv"), extensions: ["csv"] }],
			});
			if (saveResult.canceled || !saveResult.filePath) {
				return { cancelled: true };
			}

			const records = await exportInventoryCsvRecords();
			const headers = [
				"sku",
				"name",
				"barcode",
				"category",
				"type",
				"brand",
				"model",
				"quantity",
				"minQuantity",
				"costPrice",
				"sellPrice",
			];
			const csvRows = [headers, ...records.map((row) => headers.map((header) => row[header] ?? ""))];
			await fs.writeFile(saveResult.filePath, rowsToCsv(csvRows), "utf8");
			return {
				cancelled: false,
				path: saveResult.filePath,
				rows: records.length,
			};
		},
		{ roles: ADMIN_ONLY },
	);

	register("api:sales:getAll", (filters) => getSales(filters), {
		roles: FRONT_OFFICE_ROLES,
	});
	register("api:sales:getById", (payload) => getSaleById(payload.id), {
		roles: FRONT_OFFICE_ROLES,
	});
	register(
		"api:sales:create",
		(payload) =>
			createSale({
				...(payload || {}),
				cashierName: getCurrentSessionDisplayName(),
			}),
		{ roles: FRONT_OFFICE_ROLES },
	);
	register(
		"api:sales:park",
		(payload, { user }) =>
			parkSale({
				...(payload || {}),
				createdByUserId: user?.id || null,
			}),
		{ roles: FRONT_OFFICE_ROLES },
	);
	register("api:sales:getParked", (filters) => getParkedSales(filters || {}), {
		roles: FRONT_OFFICE_ROLES,
	});
	register("api:sales:resumeParked", (payload) => resumeParkedSale(payload.id), {
		roles: FRONT_OFFICE_ROLES,
	});
	register("api:sales:deleteParked", (payload) => deleteParkedSale(payload.id), {
		roles: FRONT_OFFICE_ROLES,
	});
	register("api:sales:getLoyalty", (payload) => getCustomerLoyaltyBalance(payload.customerId), {
		roles: FRONT_OFFICE_ROLES,
	});
	register("api:sales:void", (payload) => voidSale(payload.id, { pin: payload.pin }), {
		roles: FRONT_OFFICE_ROLES,
	});
	register(
		"api:sales:returnItems",
		(payload, { user }) =>
			createReturn({
				...(payload || {}),
				auditUser: user || null,
			}),
		{
			roles: FRONT_OFFICE_ROLES,
		},
	);
	register(
		"api:refunds:getAll",
		(filters, context) =>
			getRefunds(filters || {}, {
				user: context?.user || null,
			}),
		{
			roles: FRONT_OFFICE_ROLES,
		},
	);
	register(
		"api:refunds:getById",
		(payload, context) =>
			getRefundById(payload.id, {
				user: context?.user || null,
			}),
		{
			roles: FRONT_OFFICE_ROLES,
		},
	);
	register(
		"api:refunds:print",
		async (payload, context) => {
			const result = await printRefundReceipt(payload.id, context);
			if (!result?.cancelled) {
				await logAuditAction({
					action: "RECEIPT_PRINTED",
					module: "Refunds",
					entityType: "refund",
					entityId: payload.id,
					details: tMain("main.refundReceiptPrinted"),
				});
			}
			return result;
		},
		{ roles: FRONT_OFFICE_ROLES },
	);
	register(
		"api:refunds:generatePdf",
		async (payload, context) => {
			const result = await exportRefundReceiptPdf(payload.id, context);
			if (!result?.cancelled) {
				await logAuditAction({
					action: "RECEIPT_SAVED_PDF",
					module: "Refunds",
					entityType: "refund",
					entityId: payload.id,
					details: tMain("main.refundReceiptExportedPdf"),
				});
			}
			return result;
		},
		{ roles: FRONT_OFFICE_ROLES },
	);

	register(
		"api:invoices:getAll",
		(filters, context) =>
			getInvoices(filters, {
				user: context?.user || null,
			}),
		{
			roles: ALL_ROLES,
		},
	);
	register(
		"api:invoices:getById",
		(payload, context) =>
			getInvoiceById(payload.id, {
				user: context?.user || null,
			}),
		{
			roles: ALL_ROLES,
		},
	);
	register(
		"api:invoices:create",
		(payload) =>
			createInvoice({
				...(payload || {}),
				cashierName: getCurrentSessionDisplayName(),
			}),
		{ roles: ALL_ROLES },
	);
	register(
		"api:invoices:update",
		(payload, context) =>
			updateInvoice(payload.id, payload.data, {
				user: context?.user || null,
			}),
		{ roles: ALL_ROLES },
	);
	register("api:invoices:delete", (payload) => deleteInvoice(payload.id), {
		roles: ADMIN_ONLY,
	});
	register(
		"api:invoices:updateStatus",
		(payload, context) =>
			updateInvoiceStatus(payload.id, payload.status, {
				user: context?.user || null,
			}),
		{ roles: ALL_ROLES },
	);
	register(
		"api:invoices:print",
		async (payload, context) => {
			const language = normalizeUiLanguage(payload?.language);
			const result = await printInvoiceReceipt(payload.id, {
				...(context || {}),
				language,
			});
			if (!result?.cancelled) {
				await logAuditAction({
					action: "RECEIPT_PRINTED",
					module: "POS",
					entityType: "invoice",
					entityId: payload.id,
					details: tMain("main.receiptSentToPrinter"),
				});
			}
			return result;
		},
		{ roles: ALL_ROLES },
	);
	register(
		"api:invoices:generatePdf",
		async (payload, context) => {
			const language = normalizeUiLanguage(payload?.language);
			const result = await exportInvoicePdf(payload.id, {
				...(context || {}),
				language,
			});
			if (!result?.cancelled) {
				await logAuditAction({
					action: "RECEIPT_SAVED_PDF",
					module: "POS",
					entityType: "invoice",
					entityId: payload.id,
					details: tMain("main.invoiceExportedPdf"),
				});
			}
			return result;
		},
		{
			roles: ALL_ROLES,
		},
	);

	register("api:expenses:getAll", (filters) => getExpenses(filters), {
		roles: ADMIN_ONLY,
	});
	register("api:expenses:categories:getAll", () => getExpenseCategories(), {
		roles: ALL_ROLES,
	});
	register("api:expenses:categories:create", (payload) => createExpenseCategory(payload), { roles: ADMIN_ONLY });
	register("api:expenses:categories:update", (payload) => updateExpenseCategory(payload.id, payload.data), {
		roles: ADMIN_ONLY,
	});
	register("api:expenses:categories:delete", (payload) => deleteExpenseCategory(payload.id), { roles: ADMIN_ONLY });
	register(
		"api:expenses:pickReceiptImage",
		async () => {
			const openResult = await dialog.showOpenDialog(mainWindow, {
				title: tMain("main.selectExpenseReceiptImage"),
				filters: [
					{
						name: tMain("main.images"),
						extensions: ["jpg", "jpeg", "png", "webp", "gif", "bmp"],
					},
				],
				properties: ["openFile"],
			});
			if (openResult.canceled || openResult.filePaths.length < 1) {
				return { cancelled: true };
			}
			return { cancelled: false, path: openResult.filePaths[0] };
		},
		{ roles: ADMIN_ONLY },
	);
	register("api:expenses:create", (payload) => createExpense(payload), {
		roles: ADMIN_ONLY,
	});
	register("api:expenses:update", (payload) => updateExpense(payload.id, payload.data), { roles: ADMIN_ONLY });
	register("api:expenses:delete", (payload) => deleteExpense(payload.id), {
		roles: ADMIN_ONLY,
	});
	register("api:debts:getAll", (filters) => getDebts(filters || {}), {
		roles: ALL_ROLES,
	});
	register("api:debts:getById", (payload) => getDebtById(payload.id), {
		roles: ALL_ROLES,
	});
	register("api:debts:create", (payload) => createDebt(payload || {}), {
		roles: ALL_ROLES,
	});
	register("api:debts:update", (payload) => updateDebt(payload.id, payload.data || {}), {
		roles: ALL_ROLES,
	});
	register("api:debts:cancel", (payload) => cancelDebt(payload.id, payload || {}), {
		roles: ALL_ROLES,
	});
	register("api:debts:addPayment", (payload) => addDebtPayment(payload.id, payload || {}), {
		roles: ALL_ROLES,
	});
	register("api:debts:markPaid", (payload) => markDebtAsPaid(payload.id, payload || {}), {
		roles: ALL_ROLES,
	});

	register("api:electronicServices:dashboard", (payload) => getElectronicServicesDashboard(payload || {}), {
		roles: FRONT_OFFICE_ROLES,
	});
	register("api:electronicServices:providers:getAll", (payload) => getElectronicServiceProviders(payload || {}), {
		roles: FRONT_OFFICE_ROLES,
	});
	register("api:electronicServices:providers:create", (payload) => createElectronicServiceProvider(payload || {}), {
		roles: ADMIN_ONLY,
	});
	register(
		"api:electronicServices:providers:update",
		(payload) => updateElectronicServiceProvider(payload.id, payload.data || {}),
		{ roles: ADMIN_ONLY },
	);
	register("api:electronicServices:catalog:getAll", (payload) => getElectronicServiceCatalog(payload || {}), {
		roles: FRONT_OFFICE_ROLES,
	});
	register("api:electronicServices:catalog:create", (payload) => createElectronicServiceCatalogItem(payload || {}), {
		roles: ADMIN_ONLY,
	});
	register(
		"api:electronicServices:catalog:update",
		(payload) => updateElectronicServiceCatalogItem(payload.id, payload.data || {}),
		{ roles: ADMIN_ONLY },
	);
	register("api:electronicServices:transactions:getAll", (payload) => getElectronicServiceTransactions(payload || {}), {
		roles: FRONT_OFFICE_ROLES,
	});
	register(
		"api:electronicServices:transactions:preview",
		(payload) => previewElectronicServiceTransaction(payload || {}),
		{
			roles: FRONT_OFFICE_ROLES,
		},
	);
	register(
		"api:electronicServices:transactions:create",
		(payload, { user }) =>
			createElectronicServiceTransaction({
				...(payload || {}),
				auditUser: user || null,
			}),
		{ roles: FRONT_OFFICE_ROLES },
	);
	register(
		"api:electronicServices:transactions:reverse",
		(payload, { user }) =>
			reverseElectronicServiceTransaction(payload.id, {
				...(payload || {}),
				auditUser: user || null,
			}),
		{ roles: ADMIN_ONLY },
	);
	register("api:electronicServices:settlements:getAll", (payload) => getElectronicProviderSettlements(payload || {}), {
		roles: ADMIN_ONLY,
	});
	register(
		"api:electronicServices:settlements:create",
		(payload, { user }) =>
			createElectronicProviderSettlement({
				...(payload || {}),
				auditUser: user || null,
			}),
		{ roles: ADMIN_ONLY },
	);
	register(
		"api:electronicServices:transactions:print",
		async (payload) => {
			const language = normalizeUiLanguage(payload?.language);
			const transaction = await getElectronicServiceTransactionById(payload.id);
			const settings = await getSettings();
			const result = await printHtmlDocument({
				html: buildElectronicServiceReceiptHtml(transaction, settings, language),
			});
			if (!result?.cancelled) {
				await logAuditAction({
					action: "RECEIPT_PRINTED",
					module: "ElectronicServices",
					entityType: "electronic_service_transaction",
					entityId: transaction.id,
					details: tMain("electronicServices.receiptPrinted", language),
				});
			}
			return result;
		},
		{ roles: FRONT_OFFICE_ROLES },
	);

	const toReportParams = (payload = {}) => ({
		startDate: payload.startDate ?? payload.from ?? payload?.dateRange?.from ?? null,
		endDate: payload.endDate ?? payload.to ?? payload?.dateRange?.to ?? null,
		filters: payload.filters || {},
	});

	const capReportViewRows = (report) => {
		const viewMeta = { rowLimit: 250, tables: {} };
		const visit = (value, path = "report") => {
			if (Array.isArray(value)) {
				if (value.length > 250 && value.every((row) => row && typeof row === "object" && !Array.isArray(row))) {
					viewMeta.tables[path] = { totalRows: value.length, returnedRows: 250, truncated: true };
					return value.slice(0, 250).map((row, index) => visit(row, `${path}[${index}]`));
				}
				return value.map((item, index) => visit(item, `${path}[${index}]`));
			}
			if (!value || typeof value !== "object") return value;
			return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, visit(item, `${path}.${key}`)]));
		};
		const capped = visit(report);
		if (Object.keys(viewMeta.tables).length < 1) return report;
		return { ...capped, viewMeta };
	};

	const runReportView = async (reportType, payload, context) => {
		if (!isReportAllowedForRole(reportType, context?.user?.role)) {
			throw new Error("validation.notAllowedViewReport");
		}
		const params = toReportParams(payload || {});
		const report = await reportService.getReportByType(reportType, params, {
			user: context?.user || null,
		});
		await logAuditAction({
			action: "REPORT_VIEWED",
			module: "Reports",
			entityType: "report",
			entityLabel: reportType,
			newValue: {
				reportType,
				startDate: params.startDate,
				endDate: params.endDate,
				filters: params.filters,
			},
			details: formatMainText("main.reportViewedWithType", {
				reportType,
			}),
		});
		return capReportViewRows(report);
	};
	const REPORT_LICENSE_FEATURES = ["core", "reports"];

	register(
		"api:reports:getFinancialDashboard",
		(payload, context) => runReportView("financial-dashboard", payload, context),
		{ roles: ALL_ROLES, features: REPORT_LICENSE_FEATURES },
	);
	register(
		"api:reports:getOperationalReport",
		(payload, context) => reportService.getOperationalReport(payload, context),
		{ roles: ALL_ROLES, features: REPORT_LICENSE_FEATURES },
	);
	register(
		"api:reports:getDailySalesSummary",
		(payload, context) => runReportView("daily-sales-summary", payload, context),
		{ roles: ["ADMIN", "CASHIER"], features: REPORT_LICENSE_FEATURES },
	);
	register("api:reports:getWeeklyReport", (payload, context) => runReportView("weekly-report", payload, context), {
		roles: ADMIN_ONLY,
		features: REPORT_LICENSE_FEATURES,
	});
	register(
		"api:reports:getMonthlyProfitLoss",
		(payload, context) => runReportView("monthly-profit-loss", payload, context),
		{ roles: ADMIN_ONLY, features: REPORT_LICENSE_FEATURES },
	);
	register(
		"api:reports:getIncomeStatement",
		(payload, context) => runReportView("income-statement", payload, context),
		{ roles: ADMIN_ONLY, features: REPORT_LICENSE_FEATURES },
	);
	register("api:reports:getCashFlow", (payload, context) => runReportView("cash-flow", payload, context), {
		roles: ADMIN_ONLY,
		features: REPORT_LICENSE_FEATURES,
	});
	register("api:reports:getSalesDetail", (payload, context) => runReportView("sales-detail", payload, context), {
		roles: ADMIN_ONLY,
		features: REPORT_LICENSE_FEATURES,
	});
	register(
		"api:reports:getProductPerformance",
		(payload, context) => runReportView("product-performance", payload, context),
		{ roles: ADMIN_ONLY, features: REPORT_LICENSE_FEATURES },
	);
	register(
		"api:reports:getRepairJobsFinancial",
		(payload, context) => runReportView("repair-jobs-financial", payload, context),
		{
			roles: ["ADMIN", "TECHNICIAN"],
			features: REPORT_LICENSE_FEATURES,
		},
	);
	register("api:reports:getTaxReport", (payload, context) => runReportView("tax-report", payload, context), {
		roles: ADMIN_ONLY,
		features: REPORT_LICENSE_FEATURES,
	});
	register(
		"api:reports:getInventoryValuation",
		(payload, context) => runReportView("inventory-valuation", payload, context),
		{ roles: ADMIN_ONLY, features: REPORT_LICENSE_FEATURES },
	);
	register("api:reports:getExpenseFinancial", (payload, context) => runReportView("expense-report", payload, context), {
		roles: ADMIN_ONLY,
		features: REPORT_LICENSE_FEATURES,
	});
	register(
		"api:reports:getSupplierPurchasing",
		(payload, context) => runReportView("supplier-purchasing", payload, context),
		{ roles: ADMIN_ONLY, features: REPORT_LICENSE_FEATURES },
	);
	register("api:reports:getSupplierDebits", (payload, context) => runReportView("supplier-debits", payload, context), {
		roles: ADMIN_ONLY,
		features: REPORT_LICENSE_FEATURES,
	});
	register(
		"api:reports:getCustomerRevenue",
		(payload, context) => runReportView("customer-revenue", payload, context),
		{ roles: ADMIN_ONLY, features: REPORT_LICENSE_FEATURES },
	);
	register("api:reports:getCashierShift", (payload, context) => runReportView("cashier-shift", payload, context), {
		roles: ["ADMIN", "CASHIER"],
		features: REPORT_LICENSE_FEATURES,
	});
	register("api:reports:getYearlySummary", (payload, context) => runReportView("yearly-summary", payload, context), {
		roles: ADMIN_ONLY,
		features: REPORT_LICENSE_FEATURES,
	});
	register(
		"api:reports:getElectronicServices",
		(payload, context) => runReportView("electronic-services", payload, context),
		{ roles: ADMIN_ONLY, features: REPORT_LICENSE_FEATURES },
	);

	// Legacy report channels kept for backwards compatibility with older renderer code.
	register("api:reports:getIncomeReport", (payload, context) => runReportView("income-statement", payload, context), {
		roles: ADMIN_ONLY,
		features: REPORT_LICENSE_FEATURES,
	});
	register("api:reports:getExpenseReport", (payload, context) => runReportView("expense-report", payload, context), {
		roles: ADMIN_ONLY,
		features: REPORT_LICENSE_FEATURES,
	});
	register("api:reports:getProfitLoss", (payload, context) => runReportView("monthly-profit-loss", payload, context), {
		roles: ADMIN_ONLY,
		features: REPORT_LICENSE_FEATURES,
	});
	register(
		"api:reports:getInventoryReport",
		(payload, context) => runReportView("inventory-valuation", payload, context),
		{ roles: ADMIN_ONLY, features: REPORT_LICENSE_FEATURES },
	);
	register(
		"api:reports:getRepairPerformance",
		(payload, context) => runReportView("repair-jobs-financial", payload, context),
		{
			roles: ["ADMIN", "TECHNICIAN"],
			features: REPORT_LICENSE_FEATURES,
		},
	);

	register(
		"api:reports:exportReport",
		async (payload, context) => {
			const requestedType = normalizeText(payload?.type).toLowerCase();
			const reportType = LEGACY_REPORT_TYPE_ALIASES[requestedType] || requestedType;
			if (!reportType) {
				throw new Error("validation.reportTypeRequired");
			}
			if (!isReportAllowedForRole(reportType, context?.user?.role)) {
				throw new Error("reports.notAllowedToExport");
			}
			const params = toReportParams(payload || {});
			const result = await reportService.exportReport(reportType, params, payload?.format || "pdf", {
				user: context?.user || null,
				language: payload?.language || "en",
			});
			if (!result?.cancelled) {
				await logAuditAction({
					action: "REPORT_EXPORTED",
					module: "Reports",
					entityType: "report",
					entityLabel: reportType,
					newValue: {
						format: payload?.format || "pdf",
						path: result.path || null,
						startDate: params.startDate,
						endDate: params.endDate,
						filters: params.filters,
					},
					details: formatMainText("main.reportExportedWithTypeAndFormat", {
						reportType,
						format: payload?.format || "pdf",
					}),
				});
			}
			return result;
		},
		{ roles: ALL_ROLES, features: REPORT_LICENSE_FEATURES },
	);

	register("api:settings:get", () => getSettings(), { roles: ALL_ROLES });
	register("api:settings:update", (payload) => updateSettings(payload), {
		roles: ADMIN_ONLY,
	});
	register(
		"api:settings:pickShopLogo",
		async () => {
			const openResult = await dialog.showOpenDialog(mainWindow, {
				title: tMain("settings.shopLogo"),
				filters: [
					{
						name: tMain("main.images"),
						extensions: ["jpg", "jpeg", "png", "webp", "gif", "bmp", "svg"],
					},
				],
				properties: ["openFile"],
			});
			if (openResult.canceled || openResult.filePaths.length < 1) {
				return { cancelled: true };
			}
			return { cancelled: false, path: openResult.filePaths[0] };
		},
		{ roles: ADMIN_ONLY },
	);
	register("api:appConfig:get", () => getAppConfig(), { authRequired: false });
	register(
		"api:appConfig:update",
		async (payload) => {
			const previous = getAppConfig();
			const updated = updateAppConfig(payload || {});
			await logAuditAction({
				action: "SETTINGS_CHANGED",
				module: "Settings",
				entityType: "app_config",
				entityLabel: tMain("main.posConfig"),
				oldValue: previous,
				newValue: updated,
				details: tMain("main.applicationConfigurationUpdated"),
				isSuspicious: true,
			});
			if (Number(previous.taxRate) !== Number(updated.taxRate)) {
				await logAuditAction({
					action: "TAX_RATE_CHANGED",
					module: "Settings",
					entityType: "app_config",
					entityLabel: tMain("main.posTaxRate"),
					oldValue: { taxRate: previous.taxRate },
					newValue: { taxRate: updated.taxRate },
					details: tMain("main.posTaxRateChanged"),
					isSuspicious: true,
				});
			}
			return updated;
		},
		{
			roles: ADMIN_ONLY,
		},
	);
	register("api:updates:getStatus", () => updateService.getUpdateStatus(), {
		roles: ALL_ROLES,
		licenseRequired: false,
	});
	register(
		"api:updates:check",
		async () => {
			try {
				return await updateService.checkForUpdates();
			} catch (error) {
				throw new Error(error?.message || "تعذر فحص التحديثات.");
			}
		},
		{
			roles: ALL_ROLES,
			licenseRequired: false,
		},
	);
	register(
		"api:updates:download",
		async () => {
			try {
				return await updateService.downloadUpdate();
			} catch (error) {
				throw new Error(error?.message || "تعذر تنزيل التحديث.");
			}
		},
		{
			roles: ADMIN_ONLY,
			licenseRequired: false,
		},
	);
	register(
		"api:updates:install",
		async () => {
			try {
				return await updateService.installDownloadedUpdate();
			} catch (error) {
				throw new Error(error?.message || "تعذر تثبيت التحديث.");
			}
		},
		{
			roles: ADMIN_ONLY,
			licenseRequired: false,
		},
	);
	register(
		"api:settings:backupDatabase",
		async (payload) => {
			const explicitFilePath = `${payload?.filePath ?? ""}`.trim();
			const targetFolderPath = `${payload?.folderPath ?? ""}`.trim();
			let backupPath = explicitFilePath;

			if (!backupPath && targetFolderPath) {
				await fs.mkdir(targetFolderPath, { recursive: true });
				const stamp = buildBackupStamp();
				backupPath = path.join(targetFolderPath, `unoLiteSystem-backup-${stamp}.zip`);
			}

			if (!backupPath) {
				const saveResult = await dialog.showSaveDialog(mainWindow, {
					title: tMain("settings.backupDatabase"),
					defaultPath: path.join(app.getPath("downloads"), "unoLiteSystem-backup.zip"),
					filters: [
						{ name: "Uno Lite System Backup", extensions: ["zip"] },
						{ name: tMain("main.sqlite"), extensions: ["db", "sqlite"] },
					],
				});
				if (saveResult.canceled || !saveResult.filePath) {
					return { cancelled: true };
				}
				backupPath = saveResult.filePath;
			}

			await backupDatabaseTo(backupPath);
			updateAppConfig({ databaseLastBackupAt: new Date().toISOString() });
			console.log(`Backup created: ${backupPath}`);
			await runBackupRetention(path.dirname(backupPath), backupPath);
			return { cancelled: false, path: backupPath };
		},
		{ roles: ADMIN_ONLY },
	);
	register(
		"api:settings:pickReportFolder",
		async () => {
			const result = await dialog.showOpenDialog(mainWindow, {
				title: tMain("main.selectReportOutputFolder"),
				properties: ["openDirectory", "createDirectory"],
			});
			if (result.canceled || result.filePaths.length < 1) {
				return { cancelled: true };
			}
			return { cancelled: false, path: result.filePaths[0] };
		},
		{ roles: ADMIN_ONLY },
	);
	register(
		"api:settings:restoreDatabase",
		async (payload) => {
			let sourcePath = payload?.filePath;
			if (!sourcePath) {
				const openResult = await dialog.showOpenDialog(mainWindow, {
					title: tMain("settings.restoreDatabase"),
					filters: [
						{
							name: "Uno Lite System Backup",
							extensions: ["zip", "db", "sqlite"],
						},
					],
					properties: ["openFile"],
				});
				if (openResult.canceled || openResult.filePaths.length < 1) {
					return { cancelled: true };
				}
				sourcePath = openResult.filePaths[0];
			}
			await dialog.showMessageBox(mainWindow, {
				type: "info",
				buttons: ["OK"],
				message:
					"سيتم إنشاء نسخة احتياطية من البيانات الحالية، ثم فحص النسخة المستعادة. إذا كانت نسخة قديمة فسيتم تحديثها تلقائيًا قبل اعتمادها، وبعد النجاح فقط سيتم استبدال البيانات الحالية بها.",
			});
			const restoreResult = await restoreDatabaseFrom(sourcePath);
			resetCurrentSession();
			return { cancelled: false, restoredFrom: sourcePath, ...restoreResult };
		},
		{ roles: ADMIN_ONLY },
	);
	register(
		"api:settings:resetDatabase",
		async (payload, { user }) => {
			const pin = `${payload?.pin ?? ""}`.trim();
			if (!pin) {
				throw new Error("PIN is required to reset the database.");
			}
			// Verify the current admin's PIN before proceeding
			await authenticateAppUser({ username: user.username, pin });
			await resetDatabase();
			resetCurrentSession();
			return { ok: true };
		},
		{ roles: ADMIN_ONLY },
	);

	register(
		"api:audit:getLogs",
		async (filters) => {
			const result = await getAuditLogs(filters || {});
			await logAuditAction({
				action: "REPORT_VIEWED",
				module: "Reports",
				entityType: "audit_log",
				entityLabel: tMain("reportsTabs.activityLog"),
				newValue: {
					page: result.page,
					pageSize: result.pageSize,
				},
				details: tMain("main.activityLogViewed"),
			});
			return result;
		},
		{
			roles: ADMIN_ONLY,
			features: REPORT_LICENSE_FEATURES,
		},
	);
	register("api:audit:getFilters", () => getAuditLogFilters(), {
		roles: ADMIN_ONLY,
		features: REPORT_LICENSE_FEATURES,
	});
	register("api:audit:getSummary", () => getAuditLogSummary(), {
		roles: ADMIN_ONLY,
		features: REPORT_LICENSE_FEATURES,
	});
	register(
		"api:audit:getCashierActivity",
		async () => {
			const payload = await getCashierActivityDashboard();
			await logAuditAction({
				action: "REPORT_VIEWED",
				module: "Reports",
				entityType: "report",
				entityLabel: tMain("reportsTabs.cashierActivity"),
				details: tMain("main.cashierActivityDashboardViewed"),
			});
			return payload;
		},
		{
			roles: ADMIN_ONLY,
			features: REPORT_LICENSE_FEATURES,
		},
	);
	register(
		"api:audit:exportCsv",
		async (filters) => {
			const saveResult = await dialog.showSaveDialog(mainWindow, {
				title: tMain("main.exportActivityLogCsv"),
				defaultPath: path.join(app.getPath("downloads"), "activity-log.csv"),
				filters: [{ name: tMain("main.csv"), extensions: ["csv"] }],
			});
			if (saveResult.canceled || !saveResult.filePath) {
				return { cancelled: true };
			}
			const rows = await getAuditLogsForExport(filters || {});
			const csvRows = [
				[
					"id",
					"timestamp",
					"user_name",
					"user_role",
					"module",
					"action",
					"entity_type",
					"entity_id",
					"entity_label",
					"details",
					"suspicious",
					"session_id",
					"ip_address",
				],
				...rows.map((row) => [
					row.id,
					row.timestamp || "",
					row.userName || "",
					row.userRole || "",
					row.module || "",
					row.action || "",
					row.entityType || "",
					row.entityId ?? "",
					row.entityLabel || "",
					row.details || "",
					row.isSuspicious ? "yes" : "no",
					row.sessionId || "",
					row.ipAddress || "",
				]),
			];
			await fs.writeFile(saveResult.filePath, rowsToCsv(csvRows), "utf8");
			await logAuditAction({
				action: "REPORT_EXPORTED",
				module: "Reports",
				entityType: "audit_log",
				entityLabel: tMain("reportsTabs.activityLog"),
				newValue: {
					path: saveResult.filePath,
					rows: rows.length,
				},
				details: tMain("main.activityLogExportedToCsv"),
			});
			return {
				cancelled: false,
				path: saveResult.filePath,
				rows: rows.length,
			};
		},
		{ roles: ADMIN_ONLY, features: REPORT_LICENSE_FEATURES },
	);

	register(
		"api:system:whenReady",
		() => startupReadyPromise,
		{ authRequired: false, licenseRequired: false },
	);
	register(
		"api:system:getDatabasePath",
		() => ({
			path: getDatabaseFilePath(),
		}),
		{ roles: ADMIN_ONLY },
	);
	register("api:system:getPrinters", async () => listSystemPrinters(), {
		roles: ALL_ROLES,
	});
	register(
		"api:system:setMenuLanguage",
		(payload) => {
			const nextLanguage = normalizeUiLanguage(payload?.language);
			if (nextLanguage !== mainMenuLanguage) {
				mainMenuLanguage = nextLanguage;
				createMenu();
			}
			return { ok: true, language: mainMenuLanguage };
		},
		{ authRequired: false, licenseRequired: false },
	);
};

const createMenu = () => {
	const quickAction = (channel) => () => mainWindow?.webContents.send(channel);
	const quickActions = [
		{
			label: tMenu("main.menuNewMaintenance"),
			accelerator: "CmdOrCtrl+I",
			click: quickAction("quick-action:new-maintenance"),
		},
		{
			label: tMenu("main.menuNewSale"),
			accelerator: "CmdOrCtrl+N",
			click: quickAction("quick-action:new-sale"),
		},
		{
			label: tMenu("main.menuNewProduct"),
			accelerator: "CmdOrCtrl+P",
			click: quickAction("quick-action:new-product"),
		},
		{
			label: tMenu("main.menuNewCustomer"),
			accelerator: "CmdOrCtrl+U",
			click: quickAction("quick-action:new-customer"),
		},
		{
			label: tMenu("main.menuNewSupplier"),
			accelerator: "CmdOrCtrl+Shift+S",
			click: quickAction("quick-action:new-supplier"),
		},
		{
			label: tMenu("main.menuNewExpense"),
			accelerator: "CmdOrCtrl+E",
			click: quickAction("quick-action:new-expense"),
		},
		{
			label: tMenu("main.menuNewDebt"),
			accelerator: "CmdOrCtrl+D",
			click: quickAction("quick-action:new-debt"),
		},
		{
			label: tMenu("main.menuNewPurchaseOrder"),
			accelerator: "CmdOrCtrl+Shift+B",
			click: quickAction("quick-action:new-purchase-order"),
		},
		{ type: "separator" },
		{
			label: tMenu("main.menuSettings"),
			accelerator: "CmdOrCtrl+,",
			click: quickAction("quick-action:open-settings"),
		},
		{
			label: tMenu("main.menuReports"),
			// CmdOrCtrl+R remains assigned to Electron's Reload role in the View menu.
			accelerator: "CmdOrCtrl+Alt+R",
			click: quickAction("quick-action:open-reports"),
		},
		{
			label: tMenu("main.menuCommandPalette"),
			accelerator: "CmdOrCtrl+K",
			click: quickAction("quick-action:focus-search"),
		},
	];
	const template = [
		{
			label: tMenu("main.menuFile"),
			submenu: [
				{
					label: tMenu("main.menuNewRecord"),
					click: quickAction("quick-action:new-sale"),
				},
				{
					label: tMenu("main.menuFocusSearch"),
					accelerator: "CmdOrCtrl+F",
					click: () => mainWindow?.webContents.send("menu:focus-search"),
				},
				{ type: "separator" },
				{
					label: tMenu("main.menuQuickActions"),
					submenu: quickActions,
				},
				{
					label: tMenu("main.menuAbout"),
					click: () => mainWindow?.webContents.send("menu:navigate", "about"),
				},
				{ type: "separator" },
				{
					label: tMenu("main.menuQuit"),
					accelerator: process.platform === "darwin" ? "Cmd+Q" : "Ctrl+Q",
					click: () => app.quit(),
				},
			],
		},
		{
			label: tMenu("main.menuEdit"),
			submenu: [
				{ role: "undo" },
				{ role: "redo" },
				{ type: "separator" },
				{ role: "cut" },
				{ role: "copy" },
				{ role: "paste" },
				{ role: "selectAll" },
			],
		},
		{
			label: tMenu("main.menuView"),
			submenu: [
				{ role: "reload" },
				{ role: "forceReload" },
				...(app.isPackaged ? [] : [{ role: "toggleDevTools" }]),
				{ type: "separator" },
				{ role: "togglefullscreen" },
			],
		},
		{
			label: tMenu("main.menuWindow"),
			submenu: [{ role: "minimize" }, { role: "close" }],
		},
	];

	if (process.platform === "darwin") {
		template.unshift({
			label: app.getName(),
			submenu: [
				{ role: "about" },
				{ type: "separator" },
				{ role: "services" },
				{ type: "separator" },
				{ role: "hide" },
				{ role: "hideOthers" },
				{ role: "unhide" },
				{ type: "separator" },
				{ role: "quit" },
			],
		});
	}

	Menu.setApplicationMenu(Menu.buildFromTemplate(template));
};

let iconPath;

if (process.platform === "win32") {
	iconPath = path.join(__dirname, "public/icons/icon.ico");
} else if (process.platform === "darwin") {
	iconPath = path.join(__dirname, "public/icons/icon.icns");
} else {
	iconPath = path.join(__dirname, "public/icons/icon.png");
}
app.setAboutPanelOptions({
	applicationName: "Uno Lite System",
	applicationVersion: process.env.APP_VERSION || "1.2.0",
	copyright: "© 2026 Uno Lite. All rights reserved.",
	website: "https://devmustapha.vercel.app",
	iconPath: iconPath,
	credits: [
		"Developer: Mustapha Othman",
		"Email: falcon.horizon52@gmail.com",
		"Website: https://devmustapha.vercel.app",
		"Support: +201272797670",
	].join("\n"),
});

app
	.whenReady()
	.then(async () => {
		const startupStartedAt = performance.now();
		registerMediaProtocol();
		licenseManager = createLicenseManager();
		updateService = createUpdateService({ backupDatabaseTo });
		const licenseStartedAt = performance.now();
		const databaseStartedAt = performance.now();
		startupReadyPromise = Promise.all([
			licenseManager.initialize().then(() => {
				logPerformanceDuration("startup license-ready", licenseStartedAt, IPC_WARNING_MS);
			}),
			initializeDatabase().then((databaseReport) => {
				logPerformanceDuration("startup database-ready", databaseStartedAt, IPC_WARNING_MS);
				return databaseReport;
			}),
		]).then(([, databaseReport]) => {
			const timingsMs = {
				license: Math.round((performance.now() - licenseStartedAt) * 10) / 10,
				database: Math.round((performance.now() - databaseStartedAt) * 10) / 10,
				total: Math.round((performance.now() - startupStartedAt) * 10) / 10,
			};
			const result = {
				ready: true,
				maintenanceMode: databaseReport?.maintenanceMode || "full",
				timingsMs,
			};
			if (shouldLogPerformance()) {
				console.info(`[performance] startup-ready: ${JSON.stringify(result)}`);
			}
			return result;
		});
		registerHandlers();
		createWindow();
		createMenu();
		await startupReadyPromise;

		app.on("activate", () => {
			if (BrowserWindow.getAllWindows().length === 0) {
				createWindow();
			}
		});
	})
	.catch((error) => {
		const message = error instanceof Error ? error.message : String(error);
		console.error("Startup error:", message);
		dialog.showErrorBox(tMain("main.startupError"), message);
		app.quit();
	});

app.on("window-all-closed", () => {
	if (process.platform !== "darwin") {
		app.quit();
	}
});

app.on("before-quit", (event) => {
	if (isHandlingQuitFlow) {
		return;
	}
	event.preventDefault();
	isHandlingQuitFlow = true;
	void (async () => {
		try {
			const appConfig = getAppConfig();
			const backupFolderPath = `${appConfig?.databaseBackupFolderPath ?? ""}`.trim();
			const shouldAutoBackupOnClose = Boolean(appConfig?.databaseAutoBackupOnClose) && backupFolderPath.length > 0;
			if (shouldAutoBackupOnClose) {
				await fs.mkdir(backupFolderPath, { recursive: true });
				const backupPath = path.join(backupFolderPath, `unoliteSystem-backup-close-${buildBackupStamp()}.zip`);
				await backupDatabaseTo(backupPath);
				updateAppConfig({ databaseLastBackupAt: new Date().toISOString() });
				console.log(`Backup created: ${backupPath}`);
				await runBackupRetention(backupFolderPath, backupPath);
			} else {
				await closeDatabase();
			}
		} catch (error) {
			console.error("Shutdown backup failed:", error);
			await closeDatabase().catch(() => undefined);
		} finally {
			app.quit();
		}
	})();
});
