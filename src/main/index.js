import fssync from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import {
	app,
	BrowserWindow,
	dialog,
	ipcMain,
	Menu,
	net,
	protocol,
} from "electron";
import Papa from "papaparse";
import { autoUpdater } from "electron-updater";
import started from "electron-squirrel-startup";
import {
	addRepairPart,
	addRepairPhoto,
	adjustInventoryStock,
	authenticateAppUser,
	backupDatabaseTo,
	changeAuthPassword,
	closeDatabase,
	createAuthUser,
	createCustomer,
	createExpense,
	createInventoryItem,
	createInvoice,
	createRepair,
	createSale,
	createSupplier,
	createTechnician,
	deleteAuthUser,
	deleteCustomer,
	deleteExpense,
	deleteInventoryItem,
	deleteInvoice,
	deleteParkedSale,
	deleteRepair,
	deleteSupplier,
	deleteTechnician,
	exportInventoryCsvRecords,
	getAuthUserById,
	getAuthUsers,
	getBootstrapData,
	getCustomerById,
	getCustomerLoyaltyBalance,
	getCustomers,
	getDashboardData,
	getDatabaseFilePath,
	getExpenseReport,
	getExpenses,
	getIncomeReport,
	getInventory,
	getInventoryById,
	getInventoryReport,
	getInvoiceById,
	getInvoicePdfData,
	getInvoices,
	getLowStockItems,
	getParkedSales,
	getProfitLoss,
	getPurchaseOrders,
	getRepairById,
	getRepairPerformance,
	getRepairs,
	getRepairTicketData,
	getReportExportPayload,
	getSaleById,
	getSales,
	getSettings,
	getStockAdjustments,
	getSuppliers,
	getTechnicians,
	importInventoryCsvRecords,
	initializeDatabase,
	parkSale,
	createPurchaseOrder,
	receivePurchaseOrder,
	resumeParkedSale,
	restoreDatabaseFrom,
	revealRepairPin,
	updateAuthUser,
	updateCustomer,
	updateExpense,
	updateInventoryItem,
	updateInvoice,
	updateInvoiceStatus,
	updateRepair,
	updateRepairStatus,
	updateSettings,
	updateSupplier,
	updateTechnician,
	voidSale,
} from "../database";
import { getAppConfig, updateAppConfig } from "./configStore";

let mainWindow;
const MEDIA_PROTOCOL = "phonefixpro-media";
const ALL_ROLES = ["ADMIN", "CASHIER", "TECHNICIAN"];
const FRONT_OFFICE_ROLES = ["ADMIN", "CASHIER"];
const ADMIN_TECH_ROLES = ["ADMIN", "TECHNICIAN"];
const ADMIN_ONLY = ["ADMIN"];
let currentSessionUser = null;

const getCurrentSessionDisplayName = () => {
	if (!currentSessionUser) {
		return null;
	}
	return currentSessionUser.displayName || currentSessionUser.username || null;
};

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

if (started) {
	app.quit();
}

const registerMediaProtocol = () => {
	protocol.handle(MEDIA_PROTOCOL, async (request) => {
		try {
			const requestUrl = new URL(request.url);
			const mediaPath = requestUrl.searchParams.get("path");
			if (!mediaPath || !path.isAbsolute(mediaPath)) {
				return new Response("Invalid media path.", { status: 400 });
			}
			if (!fssync.existsSync(mediaPath)) {
				return new Response("Media file not found.", { status: 404 });
			}
			return net.fetch(pathToFileURL(mediaPath).toString());
		} catch {
			return new Response("Invalid media request.", { status: 400 });
		}
	});
};

const money = (value) => {
	const amount = Number.parseFloat(`${value ?? "0"}`) || 0;
	return new Intl.NumberFormat("en-EG", {
		style: "currency",
		currency: "EGP",
		maximumFractionDigits: 2,
	}).format(amount);
};

const dateText = (value) => {
	if (!value) {
		return "-";
	}
	const dateValue = new Date(value);
	if (Number.isNaN(dateValue.getTime())) {
		return "-";
	}
	return dateValue.toLocaleString();
};

const flattenObjectToRows = (value, prefix = "") => {
	const rows = [];
	if (Array.isArray(value)) {
		value.forEach((item, index) => {
			rows.push(...flattenObjectToRows(item, `${prefix}[${index}]`));
		});
		return rows;
	}

	if (value && typeof value === "object") {
		Object.entries(value).forEach(([key, nestedValue]) => {
			const nextPrefix = prefix ? `${prefix}.${key}` : key;
			rows.push(...flattenObjectToRows(nestedValue, nextPrefix));
		});
		return rows;
	}

	rows.push([prefix || "value", value == null ? "" : `${value}`]);
	return rows;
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

const buildInvoiceHtml = (invoice, settings) => {
	const lineItems = (invoice.sale?.items || []).map(
		(item) => `
		<tr>
			<td>${item.inventoryItem?.name ?? "Item"}</td>
			<td>${item.quantity}</td>
			<td>${money(item.unitPrice)}</td>
			<td>${money(item.subtotal)}</td>
		</tr>`,
	);

	if (lineItems.length < 1) {
		lineItems.push(`
		<tr>
			<td>${invoice.repairJob ? `Repair ${invoice.repairJob.ticketNumber}` : "Service"}</td>
			<td>1</td>
			<td>${money(invoice.subtotal)}</td>
			<td>${money(invoice.subtotal)}</td>
		</tr>`);
	}

	return `
	<!doctype html>
	<html>
		<head>
			<meta charset="utf-8" />
			<title>${invoice.invoiceNumber}</title>
			<style>
				body { font-family: Arial, sans-serif; margin: 28px; color: #111827; }
				.header { display: flex; justify-content: space-between; margin-bottom: 18px; }
				h1 { margin: 0; }
				.small { color: #4b5563; font-size: 12px; }
				table { width: 100%; border-collapse: collapse; margin-top: 18px; }
				th, td { border: 1px solid #d1d5db; padding: 8px; text-align: left; font-size: 13px; }
				th { background: #f3f4f6; }
				.summary { width: 340px; margin-left: auto; margin-top: 16px; }
				.summary td { border: none; padding: 4px 0; }
				.right { text-align: right; }
				.footer { margin-top: 24px; font-size: 12px; color: #4b5563; }
			</style>
		</head>
		<body>
			<div class="header">
				<div>
					<h1>${settings?.shopName || "PhoneFixPro"}</h1>
					<div class="small">${settings?.address || "Address"}</div>
					<div class="small">${settings?.phone || "Phone"} ${settings?.email ? `• ${settings.email}` : ""}</div>
				</div>
				<div>
					<div><strong>Invoice #:</strong> ${invoice.invoiceNumber}</div>
					<div><strong>Date:</strong> ${dateText(invoice.createdAt)}</div>
					<div><strong>Due Date:</strong> ${dateText(invoice.dueDate)}</div>
					<div><strong>Cashier:</strong> ${invoice.cashierName || "-"}</div>
				</div>
			</div>
			<div>
				<div><strong>Customer:</strong> ${invoice.customer?.name || "-"}</div>
				<div class="small">${invoice.customer?.phone || ""}</div>
			</div>
			<table>
				<thead>
					<tr>
						<th>Description</th>
						<th>Qty</th>
						<th>Unit Price</th>
						<th>Total</th>
					</tr>
				</thead>
				<tbody>
					${lineItems.join("\n")}
				</tbody>
			</table>
			<table class="summary">
				<tr><td>Subtotal</td><td class="right">${money(invoice.subtotal)}</td></tr>
				<tr><td>Tax</td><td class="right">${money(invoice.taxAmount)}</td></tr>
				<tr><td>Discount</td><td class="right">${money(invoice.discountAmount)}</td></tr>
				<tr><td><strong>Total</strong></td><td class="right"><strong>${money(invoice.total)}</strong></td></tr>
				<tr><td>Paid</td><td class="right">${money(invoice.amountPaid)}</td></tr>
				<tr><td>Amount Due</td><td class="right">${money(invoice.amountDue)}</td></tr>
				<tr><td>Payment Status</td><td class="right">${invoice.status}</td></tr>
			</table>
			<div class="footer">
				<div>${invoice.notes || settings?.invoiceNotesTemplate || ""}</div>
				<div style="margin-top: 10px;"><strong>Thank you for your business.</strong></div>
			</div>
		</body>
	</html>`;
};

const buildRepairTicketHtml = (repair, settings) => {
	const partsRows = (repair.parts || []).map(
		(part) => `
		<tr>
			<td>${part.inventoryItem?.name || "Part"}</td>
			<td>${part.quantity}</td>
			<td>${money(part.unitCost)}</td>
			<td>${money((Number(part.unitCost) || 0) * (Number(part.quantity) || 0))}</td>
		</tr>`,
	);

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
			</style>
		</head>
		<body>
			<h1>${settings?.shopName || "PhoneFixPro"} - Repair Ticket</h1>
			<div class="row"><strong>Ticket #:</strong> ${repair.ticketNumber}</div>
			<div class="row"><strong>Status:</strong> ${repair.status}</div>
			<div class="row"><strong>Priority:</strong> ${repair.priority}</div>
			<div class="row"><strong>Customer:</strong> ${repair.customer?.name || "-"} (${repair.customer?.phone || ""})</div>
			<div class="row"><strong>Device:</strong> ${repair.deviceBrand} ${repair.deviceModel} (${repair.deviceColor})</div>
			<div class="row"><strong>Issue:</strong> ${repair.issueDescription}</div>
			<div class="row"><strong>Received:</strong> ${dateText(repair.receivedAt)}</div>
			<div class="row"><strong>Estimated Completion:</strong> ${dateText(repair.estimatedCompletionDate)}</div>
			<div class="row"><strong>Diagnosis:</strong> ${repair.diagnosis || "-"}</div>
			<div class="row"><strong>Notes:</strong> ${repair.internalNotes || "-"}</div>
			<table>
				<thead>
					<tr>
						<th>Part</th>
						<th>Qty</th>
						<th>Unit Cost</th>
						<th>Total</th>
					</tr>
				</thead>
				<tbody>
					${partsRows.length > 0 ? partsRows.join("\n") : '<tr><td colspan="4">No parts used yet.</td></tr>'}
				</tbody>
			</table>
		</body>
	</html>`;
};

const savePdfFromHtml = async ({ html, defaultFileName, title }) => {
	const saveResult = await dialog.showSaveDialog(mainWindow, {
		title,
		defaultPath: path.join(app.getPath("downloads"), `${defaultFileName}.pdf`),
		filters: [{ name: "PDF", extensions: ["pdf"] }],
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
		await printWindow.loadURL(
			`data:text/html;charset=utf-8,${encodeURIComponent(html)}`,
		);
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

const exportInvoicePdf = async (invoiceId) => {
	const [invoice, settings] = await Promise.all([
		getInvoicePdfData(invoiceId),
		getSettings(),
	]);
	return savePdfFromHtml({
		html: buildInvoiceHtml(invoice, settings),
		defaultFileName: invoice.invoiceNumber,
		title: "Export Invoice PDF",
	});
};

const exportRepairTicketPdf = async (repairId) => {
	const [repair, settings] = await Promise.all([
		getRepairTicketData(repairId),
		getSettings(),
	]);
	return savePdfFromHtml({
		html: buildRepairTicketHtml(repair, settings),
		defaultFileName: repair.ticketNumber,
		title: "Export Repair Ticket PDF",
	});
};

const exportReport = async (type, dateRange, formatType) => {
	const payload = await getReportExportPayload(type, dateRange);
	if (formatType === "csv") {
		const saveResult = await dialog.showSaveDialog(mainWindow, {
			title: "Export Report CSV",
			defaultPath: path.join(app.getPath("downloads"), `${type}-report.csv`),
			filters: [{ name: "CSV", extensions: ["csv"] }],
		});
		if (saveResult.canceled || !saveResult.filePath) {
			return { cancelled: true };
		}
		const rows = [["field", "value"], ...flattenObjectToRows(payload)];
		await fs.writeFile(saveResult.filePath, rowsToCsv(rows), "utf8");
		return { cancelled: false, path: saveResult.filePath };
	}

	const html = `
	<!doctype html>
	<html>
		<head>
			<meta charset="utf-8" />
			<title>${type} report</title>
			<style>
				body { font-family: Arial, sans-serif; margin: 24px; }
				h1 { margin: 0 0 8px; }
				table { width: 100%; border-collapse: collapse; margin-top: 12px; }
				th, td { border: 1px solid #ddd; padding: 8px; text-align: left; font-size: 12px; }
				th { background: #f3f4f6; }
			</style>
		</head>
		<body>
			<h1>${type.toUpperCase()} Report</h1>
			<p>Generated at ${new Date().toLocaleString()}</p>
			<table>
				<thead><tr><th>Field</th><th>Value</th></tr></thead>
				<tbody>
					${flattenObjectToRows(payload)
						.map((row) => `<tr><td>${row[0]}</td><td>${row[1]}</td></tr>`)
						.join("\n")}
				</tbody>
			</table>
		</body>
	</html>`;

	return savePdfFromHtml({
		html,
		defaultFileName: `${type}-report`,
		title: "Export Report PDF",
	});
};

const createWindow = () => {
	mainWindow = new BrowserWindow({
		width: 1440,
		height: 920,
		minWidth: 1240,
		minHeight: 760,
		title: "PhoneFixPro",
		webPreferences: {
			nodeIntegration: false,
			contextIsolation: true,
			preload: path.join(__dirname, "preload.js"),
		},
	});

	if (MAIN_WINDOW_VITE_DEV_SERVER_URL) {
		mainWindow.loadURL(MAIN_WINDOW_VITE_DEV_SERVER_URL);
	} else {
		mainWindow.loadFile(
			path.join(__dirname, `../renderer/${MAIN_WINDOW_VITE_NAME}/index.html`),
		);
	}
	// mainWindow.maximize();
	return mainWindow;
};

const registerHandlers = () => {
	const register = (
		channel,
		handler,
		{ authRequired = true, roles = [] } = {},
	) => {
		ipcMain.handle(channel, async (_event, payload) => {
			if (authRequired && !currentSessionUser) {
				throw new Error("Please log in first.");
			}
			if (authRequired && currentSessionUser?.id) {
				const latestUser = await getAuthUserById(currentSessionUser.id);
				if (!latestUser || !latestUser.isActive) {
					currentSessionUser = null;
					throw new Error("Your session has expired. Please log in again.");
				}
				currentSessionUser = latestUser;
			}
			if (
				roles.length > 0 &&
				(!currentSessionUser || !roles.includes(currentSessionUser.role))
			) {
				throw new Error("You are not allowed to perform this action.");
			}
			return handler(payload, { user: currentSessionUser });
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
		const latestUser = await getAuthUserById(currentSessionUser.id);
		if (!latestUser || !latestUser.isActive) {
			currentSessionUser = null;
			return null;
		}
		currentSessionUser = latestUser;
		return latestUser;
	};

	register(
		"api:auth:status",
		async () => toAuthResponse(await refreshCurrentSessionUser()),
		{ authRequired: false },
	);
	register(
		"api:auth:login",
		async (payload) => {
			const user = await authenticateAppUser(payload || {});
			currentSessionUser = user;
			return toAuthResponse(user);
		},
		{ authRequired: false },
	);
	register(
		"api:auth:loginPin",
		async (payload) => {
			const user = await authenticateAppUser({
				username: payload?.username,
				pin: payload?.pin,
			});
			currentSessionUser = user;
			return toAuthResponse(user);
		},
		{ authRequired: false },
	);
	register(
		"api:auth:logout",
		() => {
			currentSessionUser = null;
			return { ok: true };
		},
		{ authRequired: false },
	);
	register("api:auth:changePassword", async (payload, { user }) => {
		await changeAuthPassword(
			user.id,
			payload.currentPassword,
			payload.nextPassword,
		);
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
	register(
		"api:auth:users:update",
		(payload) => updateAuthUser(payload.id, payload.data),
		{ roles: ADMIN_ONLY },
	);
	register(
		"api:auth:users:delete",
		(payload, { user }) => deleteAuthUser(payload.id, user?.id),
		{ roles: ADMIN_ONLY },
	);

	register("api:bootstrap", () => getBootstrapData(), { roles: ALL_ROLES });
	register("api:dashboard:getOverview", () => getDashboardData(), {
		roles: ALL_ROLES,
	});

	register("api:customers:getAll", (filters) => getCustomers(filters), {
		roles: ALL_ROLES,
	});
	register("api:customers:getById", (payload) => getCustomerById(payload.id), {
		roles: ALL_ROLES,
	});
	register("api:customers:create", (payload) => createCustomer(payload), {
		roles: ALL_ROLES,
	});
	register(
		"api:customers:update",
		(payload) => updateCustomer(payload.id, payload.data),
		{ roles: ALL_ROLES },
	);
	register("api:customers:delete", (payload) => deleteCustomer(payload.id), {
		roles: ADMIN_ONLY,
	});

	register("api:technicians:getAll", (filters) => getTechnicians(filters), {
		roles: ALL_ROLES,
	});
	register("api:technicians:create", (payload) => createTechnician(payload), {
		roles: ADMIN_ONLY,
	});
	register(
		"api:technicians:update",
		(payload) => updateTechnician(payload.id, payload.data),
		{ roles: ADMIN_ONLY },
	);
	register(
		"api:technicians:delete",
		(payload) => deleteTechnician(payload.id),
		{
			roles: ADMIN_ONLY,
		},
	);

	register("api:suppliers:getAll", (filters) => getSuppliers(filters), {
		roles: ALL_ROLES,
	});
	register("api:suppliers:create", (payload) => createSupplier(payload), {
		roles: ADMIN_ONLY,
	});
	register(
		"api:suppliers:update",
		(payload) => updateSupplier(payload.id, payload.data),
		{ roles: ADMIN_ONLY },
	);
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

	register("api:repairs:getAll", (filters) => getRepairs(filters), {
		roles: ADMIN_TECH_ROLES,
	});
	register("api:repairs:getById", (payload) => getRepairById(payload.id), {
		roles: ADMIN_TECH_ROLES,
	});
	register("api:repairs:create", (payload) => createRepair(payload), {
		roles: ADMIN_TECH_ROLES,
	});
	register(
		"api:repairs:update",
		(payload) => updateRepair(payload.id, payload.data),
		{ roles: ADMIN_TECH_ROLES },
	);
	register("api:repairs:delete", (payload) => deleteRepair(payload.id), {
		roles: ADMIN_ONLY,
	});
	register(
		"api:repairs:updateStatus",
		(payload) =>
			updateRepairStatus(
				payload.id,
				payload.status,
				payload.note,
				getCurrentSessionDisplayName(),
			),
		{ roles: ADMIN_TECH_ROLES },
	);
	register(
		"api:repairs:addPart",
		(payload) =>
			addRepairPart(
				payload.repairId,
				payload.inventoryItemId,
				payload.qty,
				payload.unitCost,
			),
		{ roles: ADMIN_TECH_ROLES },
	);
	register(
		"api:repairs:addPhoto",
		async (payload) => {
			const pickSourcePath = async () => {
				const openResult = await dialog.showOpenDialog(mainWindow, {
					title: "Select Repair Photo",
					filters: [
						{
							name: "Images",
							extensions: [
								"jpg",
								"jpeg",
								"png",
								"webp",
								"gif",
								"bmp",
								"heic",
								"heif",
							],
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
				if (
					selectedPath &&
					typeof selectedPath === "object" &&
					"cancelled" in selectedPath
				) {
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
					error.message
						.toLowerCase()
						.includes("selected photo path does not exist")
				) {
					const selectedPath = await pickSourcePath();
					if (
						selectedPath &&
						typeof selectedPath === "object" &&
						"cancelled" in selectedPath
					) {
						return selectedPath;
					}
					return addRepairPhoto({ ...payload, sourcePath: selectedPath });
				}
				throw error;
			}
		},
		{ roles: ADMIN_TECH_ROLES },
	);
	register("api:repairs:revealPin", (payload) => revealRepairPin(payload.id), {
		roles: ADMIN_TECH_ROLES,
	});
	register(
		"api:repairs:generateTicketPdf",
		(payload) => exportRepairTicketPdf(payload.id),
		{ roles: ADMIN_TECH_ROLES },
	);

	register(
		"api:inventory:pickImage",
		async () => {
			const openResult = await dialog.showOpenDialog(mainWindow, {
				title: "Select Inventory Item Image",
				filters: [
					{
						name: "Images",
						extensions: [
							"jpg",
							"jpeg",
							"png",
							"webp",
							"gif",
							"bmp",
							"heic",
							"heif",
						],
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
				throw new Error("Invalid captured image payload.");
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
	register("api:inventory:getAll", (filters) => getInventory(filters), {
		roles: ALL_ROLES,
	});
	register("api:inventory:getById", (payload) => getInventoryById(payload.id), {
		roles: ALL_ROLES,
	});
	register("api:inventory:create", (payload) => createInventoryItem(payload), {
		roles: ADMIN_ONLY,
	});
	register(
		"api:inventory:update",
		(payload) => updateInventoryItem(payload.id, payload.data),
		{ roles: ADMIN_ONLY },
	);
	register(
		"api:inventory:delete",
		(payload) => deleteInventoryItem(payload.id),
		{
			roles: ADMIN_ONLY,
		},
	);
	register(
		"api:inventory:adjustStock",
		(payload) =>
			adjustInventoryStock(
				payload.id,
				payload.adjustment,
				payload.reason,
				payload.note,
				payload.metadata,
			),
		{ roles: ADMIN_ONLY },
	);
	register("api:inventory:getLowStock", () => getLowStockItems(), {
		roles: ALL_ROLES,
	});
	register(
		"api:inventory:getAdjustments",
		(filters) => getStockAdjustments(filters),
		{
			roles: ALL_ROLES,
		},
	);
	register(
		"api:inventory:importCsv",
		async () => {
			const openResult = await dialog.showOpenDialog(mainWindow, {
				title: "Import Inventory CSV",
				filters: [{ name: "CSV", extensions: ["csv"] }],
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
				throw new Error(`CSV parse failed: ${parsed.errors[0].message}`);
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
				title: "Export Inventory CSV",
				defaultPath: path.join(app.getPath("downloads"), "inventory-export.csv"),
				filters: [{ name: "CSV", extensions: ["csv"] }],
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
			const csvRows = [
				headers,
				...records.map((row) => headers.map((header) => row[header] ?? "")),
			];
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
	register("api:sales:void", (payload) => voidSale(payload.id), {
		roles: ADMIN_ONLY,
	});

	register("api:invoices:getAll", (filters) => getInvoices(filters), {
		roles: ALL_ROLES,
	});
	register("api:invoices:getById", (payload) => getInvoiceById(payload.id), {
		roles: ALL_ROLES,
	});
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
		(payload) => updateInvoice(payload.id, payload.data),
		{ roles: ALL_ROLES },
	);
	register("api:invoices:delete", (payload) => deleteInvoice(payload.id), {
		roles: ADMIN_ONLY,
	});
	register(
		"api:invoices:updateStatus",
		(payload) => updateInvoiceStatus(payload.id, payload.status),
		{ roles: ALL_ROLES },
	);
	register(
		"api:invoices:generatePdf",
		(payload) => exportInvoicePdf(payload.id),
		{
			roles: ALL_ROLES,
		},
	);

	register("api:expenses:getAll", (filters) => getExpenses(filters), {
		roles: ADMIN_ONLY,
	});
	register(
		"api:expenses:pickReceiptImage",
		async () => {
			const openResult = await dialog.showOpenDialog(mainWindow, {
				title: "Select Expense Receipt Image",
				filters: [
					{
						name: "Images",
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
	register(
		"api:expenses:update",
		(payload) => updateExpense(payload.id, payload.data),
		{ roles: ADMIN_ONLY },
	);
	register("api:expenses:delete", (payload) => deleteExpense(payload.id), {
		roles: ADMIN_ONLY,
	});

	register(
		"api:reports:getIncomeReport",
		(payload) => getIncomeReport(payload.dateRange || {}),
		{ roles: ADMIN_ONLY },
	);
	register(
		"api:reports:getExpenseReport",
		(payload) => getExpenseReport(payload.dateRange || {}),
		{ roles: ADMIN_ONLY },
	);
	register(
		"api:reports:getProfitLoss",
		(payload) => getProfitLoss(payload.dateRange || {}),
		{
			roles: ADMIN_ONLY,
		},
	);
	register("api:reports:getInventoryReport", () => getInventoryReport(), {
		roles: ADMIN_ONLY,
	});
	register(
		"api:reports:getRepairPerformance",
		(payload) => getRepairPerformance(payload.dateRange || {}),
		{ roles: ADMIN_ONLY },
	);
	register(
		"api:reports:exportReport",
		(payload) =>
			exportReport(payload.type, payload.dateRange || {}, payload.format),
		{ roles: ADMIN_ONLY },
	);

	register("api:settings:get", () => getSettings(), { roles: ALL_ROLES });
	register("api:settings:update", (payload) => updateSettings(payload), {
		roles: ADMIN_ONLY,
	});
	register("api:appConfig:get", () => getAppConfig(), { authRequired: false });
	register("api:appConfig:update", (payload) => updateAppConfig(payload || {}), {
		roles: ADMIN_ONLY,
	});
	register(
		"api:settings:backupDatabase",
		async () => {
			const saveResult = await dialog.showSaveDialog(mainWindow, {
				title: "Backup Database",
				defaultPath: path.join(
					app.getPath("downloads"),
					"phonefixpro-backup.db",
				),
				filters: [{ name: "SQLite", extensions: ["db", "sqlite"] }],
			});
			if (saveResult.canceled || !saveResult.filePath) {
				return { cancelled: true };
			}
			await backupDatabaseTo(saveResult.filePath);
			return { cancelled: false, path: saveResult.filePath };
		},
		{ roles: ADMIN_ONLY },
	);
	register(
		"api:settings:restoreDatabase",
		async (payload) => {
			let sourcePath = payload?.filePath;
			if (!sourcePath) {
				const openResult = await dialog.showOpenDialog(mainWindow, {
					title: "Restore Database",
					filters: [{ name: "SQLite", extensions: ["db", "sqlite"] }],
					properties: ["openFile"],
				});
				if (openResult.canceled || openResult.filePaths.length < 1) {
					return { cancelled: true };
				}
				sourcePath = openResult.filePaths[0];
			}
			await restoreDatabaseFrom(sourcePath);
			currentSessionUser = null;
			return { cancelled: false, restoredFrom: sourcePath };
		},
		{ roles: ADMIN_ONLY },
	);

	register(
		"api:system:getDatabasePath",
		() => ({
			path: getDatabaseFilePath(),
		}),
		{ roles: ADMIN_ONLY },
	);
};

const createMenu = () => {
	const template = [
		{
			label: "File",
			submenu: [
				{
					label: "New Record",
					accelerator: "CmdOrCtrl+N",
					click: () => mainWindow?.webContents.send("menu:new-record"),
				},
				{
					label: "Focus Search",
					accelerator: "CmdOrCtrl+F",
					click: () => mainWindow?.webContents.send("menu:focus-search"),
				},
				{ type: "separator" },
				{
					label: "Quit",
					accelerator: process.platform === "darwin" ? "Cmd+Q" : "Ctrl+Q",
					click: () => app.quit(),
				},
			],
		},
		{
			label: "Edit",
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
			label: "View",
			submenu: [
				{ role: "reload" },
				{ role: "forceReload" },
				{ role: "toggleDevTools" },
				{ type: "separator" },
				{ role: "togglefullscreen" },
			],
		},
		{
			label: "Window",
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

const setupAutoUpdater = () => {
	if (!app.isPackaged) {
		return;
	}

	autoUpdater.on("error", (error) => {
		console.error("Auto-updater error:", error);
	});
	autoUpdater.on("update-available", () => {
		console.log("Update available.");
	});
	autoUpdater.on("update-downloaded", () => {
		console.log("Update downloaded. It will be applied on next restart.");
	});

	// Stub integration: this enables update checks without forcing installs.
	void autoUpdater.checkForUpdatesAndNotify().catch((error) => {
		console.error("Auto-updater check failed:", error);
	});
};

app
	.whenReady()
	.then(async () => {
		registerMediaProtocol();
		registerHandlers();
		await initializeDatabase();
		createWindow();
		createMenu();
		setupAutoUpdater();

		app.on("activate", () => {
			if (BrowserWindow.getAllWindows().length === 0) {
				createWindow();
			}
		});
	})
	.catch((error) => {
		const message = error instanceof Error ? error.message : String(error);
		console.error("Startup error:", message);
		dialog.showErrorBox("Startup Error", message);
		app.quit();
	});

app.on("window-all-closed", () => {
	if (process.platform !== "darwin") {
		app.quit();
	}
});

app.on("before-quit", async () => {
	await closeDatabase();
});
