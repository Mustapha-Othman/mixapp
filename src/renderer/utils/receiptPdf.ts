import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { formatHumanDateTime } from "../../lib/dateTime";
import { createTranslator, resolveInitialLanguage } from "../../lib/lang";
import type { AppSettings, Sale } from "../../types/database";

type AutoTableJsPDF = jsPDF & {
	lastAutoTable?: {
		finalY?: number;
	};
};

const asNumber = (value: number | string | null | undefined) => {
	const parsed = Number.parseFloat(`${value ?? ""}`);
	return Number.isFinite(parsed) ? parsed : 0;
};

export const exportSaleReceiptPdf = (sale: Sale, settings: AppSettings, translate?: (key: string) => string) => {
	const uiLanguage = resolveInitialLanguage();
	// const money = (value: number | string, currency = "EGP") =>
	// 	new Intl.NumberFormat(currency === "EGP" ? "en-EG" : "en-US", {
	// 		style: "currency",
	// 		currency,
	// 		maximumFractionDigits: 2,
	// 	}).format(asNumber(value));

	const money = (value: number | string, currency = "EGP") =>
		uiLanguage === "ar"
			? new Intl.NumberFormat("ar-EG", {
					style: "currency",
					currency: currency,
					currencyDisplay: "symbol",
					minimumFractionDigits: 0,
					maximumFractionDigits: 2,
					useGrouping: true,
					notation: "standard",
					compactDisplay: "short",
					numberingSystem: "latn",
				}).format(asNumber(value))
			: new Intl.NumberFormat("en-US", {
					style: "currency",
					currency: currency,
					currencyDisplay: "symbol",
					minimumFractionDigits: 0,
					maximumFractionDigits: 2,
					useGrouping: true,
					notation: "standard",
					compactDisplay: "short",
					numberingSystem: "latn",
				}).format(asNumber(value));

	const t = translate || createTranslator(uiLanguage);
	const doc = new jsPDF({
		unit: "mm",
		format: "a4",
	});

	doc.setFontSize(16);
	doc.text(settings.shopName || t("app.title"), 14, 15);
	doc.setFontSize(10);
	doc.text(`${t("pdf.saleNumber")}: ${sale.saleNumber}`, 14, 22);
	doc.text(`${t("pdf.date")}: ${formatHumanDateTime(sale.paidAt, uiLanguage)}`, 14, 27);
	doc.text(`${t("pdf.customer")}: ${sale.customer?.name || t("sales.walkInCustomer")}`, 14, 32);
	doc.text(`${t("pdf.payment")}: ${sale.paymentMethod}`, 14, 37);

	autoTable(doc, {
		startY: 42,
		head: [[t("pdf.item"), t("pdf.qty"), t("pdf.unitPrice"), t("pdf.total")]],
		body: (sale.items || []).map((item) => [
			item.inventoryItem?.name || `${t("pdf.item")} #${item.inventoryItemId}`,
			`${item.quantity}`,
			money(item.unitPrice),
			money(item.subtotal),
		]),
		theme: "grid",
		styles: {
			fontSize: 9,
		},
		headStyles: {
			fillColor: [26, 26, 31],
		},
	});

	const finalY = (doc as AutoTableJsPDF).lastAutoTable?.finalY || 60;
	doc.text(`${t("sales.subtotal")}: ${money(sale.totalAmount)}`, 14, finalY + 8);
	doc.text(`${t("sales.discount")}: ${money(sale.discountAmount)}`, 14, finalY + 13);
	doc.setFontSize(12);
	doc.text(`${t("sales.total")}: ${money(sale.finalAmount)}`, 14, finalY + 20);

	if (sale.notes) {
		doc.setFontSize(10);
		doc.text(`${t("common.notes")}: ${sale.notes}`, 14, finalY + 28);
	}

	const pdfFooter = ((import.meta.env as Record<string, string>).PDF_FOOTER ?? "").trim();
	if (pdfFooter) {
		const footerY = sale.notes ? finalY + 38 : finalY + 30;
		const pageWidth = doc.internal.pageSize.getWidth();
		doc.setFontSize(9);
		doc.setTextColor(107, 114, 128);
		doc.line(14, footerY - 3, pageWidth - 14, footerY - 3);
		doc.text(pdfFooter, pageWidth / 2, footerY + 2, { align: "center" });
		doc.setTextColor(0, 0, 0);
	}

	doc.save(`${sale.saleNumber}.pdf`);
};
